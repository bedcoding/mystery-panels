"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  caseLibrary,
  compileCase,
  createInitialState,
  execute,
  type CompiledCase,
  type DomainError,
  type InvestigationCommand,
  type InvestigationState,
  type SupportRef,
} from "@mystery-panels/domain";
import {
  buildDemoState,
  compiledDemoCase,
  type DemoPhase,
} from "../lib/demo";
import {
  useInvestigationPersistence,
  type PersistenceStatus,
} from "../lib/use-investigation-persistence";
import { useAccusationDraftPersistence } from "../lib/use-accusation-draft-persistence";
import {
  buildGameHref,
  resolveGameRoute,
  transitionGameRoute,
  type GameRoute,
} from "../lib/game-navigation";
import {
  calculateInvestigationProgress,
  includesSupport,
  toggleSupportSelection,
} from "../lib/investigation-view-model";
import { CASE_VISUALS } from "../lib/case-visuals";
import { BriefingEpisode } from "./components/BriefingEpisode";
import {
  CaseResultDialog,
  ResetConfirmationDialog,
} from "./components/CaseDialogs";
import { PersistenceBlockingState } from "./components/PersistenceBlockingState";
import { SceneEpisode } from "./components/SceneEpisode";
import { InterviewEpisode } from "./components/InterviewEpisode";
import { InvestigationGlyph as Glyph } from "./components/InvestigationGlyph";
import { BoardEpisode } from "./components/BoardEpisode";
import { AccusationEpisode } from "./components/AccusationEpisode";

type CommandInput = InvestigationCommand extends infer Command
  ? Command extends { commandId: string }
    ? Omit<Command, "commandId">
    : never
  : never;

type Toast = { kind: "info" | "error" | "success"; message: string } | null;

const SHOWCASE_CASE_ID = "closed_archive";
const KNOWN_CASE_IDS = caseLibrary.map((entry) => entry.id);

function resolveCase(caseId: string): CompiledCase {
  if (caseId === SHOWCASE_CASE_ID) return compiledDemoCase;
  const entry = caseLibrary.find((candidate) => candidate.id === caseId);
  if (!entry) return compiledDemoCase;
  const result = compileCase(entry.definition);
  if (result.ok) return result.value;
  throw new Error(
    `${entry.id} 사건 컴파일 실패:\n${result.issues
      .map((issue) => `${issue.code} ${issue.path}: ${issue.message}`)
      .join("\n")}`,
  );
}

const views: Array<{
  id: DemoPhase;
  number: string;
  label: string;
  description: string;
}> = [
  { id: "briefing", number: "01", label: "사건 개요", description: "브리핑" },
  { id: "scene", number: "02", label: "현장 조사", description: "증거 수집" },
  { id: "interview", number: "03", label: "용의자 심문", description: "진술 확보" },
  { id: "board", number: "04", label: "추리 보드", description: "모순 연결" },
  { id: "accusation", number: "05", label: "최종 고발", description: "사건 종결" },
];

function commandMessage(error: DomainError): string {
  const friendly: Partial<Record<DomainError["code"], string>> = {
    INVALID_LIFECYCLE: "먼저 앞 단계의 조사를 마쳐야 합니다.",
    PREREQUISITE_NOT_MET: "아직 이 조사를 시작할 조건이 갖춰지지 않았습니다.",
    NO_INTERVIEW_RESPONSE: "이 인물에게서 현재 확인할 수 있는 진술이 없습니다.",
    CONTRADICTION_SOURCES_MISSING: "모순의 양쪽 근거를 먼저 확보하세요.",
    INVALID_CONFRONTATION: "확인한 모순만 해당 인물에게 제시할 수 있습니다.",
    SUPPORT_NOT_ACQUIRED: "확보하지 않은 자료는 고발 근거로 제출할 수 없습니다.",
    INVALID_ACCUSATION: "고발 항목과 근거를 다시 확인하세요.",
    CASE_CLOSED: "이미 종결한 사건입니다.",
  };
  return friendly[error.code] ?? error.message;
}

function initialAccusation(
  compiled: CompiledCase,
  phase: DemoPhase,
  previewMode: boolean,
) {
  if (!previewMode || phase !== "accusation") {
    return { suspectId: "", methodId: "", timeId: "", motiveId: "" };
  }
  return { ...compiled.definition.adjudication.expected };
}

function initialSupport(
  compiled: CompiledCase,
  state: InvestigationState,
  phase: DemoPhase,
  previewMode: boolean,
): SupportRef[] {
  if (!previewMode || phase !== "accusation") return [];
  const collectedRefs: SupportRef[] = [];
  for (const group of compiled.definition.adjudication.proofGroups) {
    for (const reference of group.allOf) {
      if (!includesSupport(collectedRefs, reference)) collectedRefs.push(reference);
    }
    const alternative = group.anyOf.find((reference) => {
      if (reference.kind === "finding") return state.learnedFindingIds.includes(reference.id);
      if (reference.kind === "statement") return state.obtainedStatementIds.includes(reference.id);
      return state.identifiedContradictionIds.includes(reference.id);
    });
    if (alternative && !includesSupport(collectedRefs, alternative)) {
      collectedRefs.push(alternative);
    }
  }
  return collectedRefs.slice(0, compiled.definition.accusationForm.maxSupportRefs);
}

function accusationFromState(state: InvestigationState) {
  if (!state.accusation) {
    return { suspectId: "", methodId: "", timeId: "", motiveId: "" };
  }
  const { suspectId, methodId, timeId, motiveId } = state.accusation;
  return { suspectId, methodId, timeId, motiveId };
}

function persistenceLabel(status: PersistenceStatus): string {
  const labels: Record<PersistenceStatus, string> = {
    restoring: "저장 기록 확인 중",
    ready: "조사 기록 자동 저장",
    saved: "조사 기록 저장됨",
    invalid: "저장 기록 오류",
    unavailable: "저장 불가, 현재 탭만 유지",
    conflict: "다른 탭 기록과 충돌",
    preview: "프리뷰, 저장 안 함",
  };
  return labels[status];
}

function persistenceTitle(status: PersistenceStatus): string {
  if (status === "preview") return "프리뷰 기록은 저장하지 않습니다.";
  if (status === "unavailable") {
    return "브라우저 저장소를 사용할 수 없어 사건별 기록을 현재 탭에만 보관합니다.";
  }
  if (status === "conflict") {
    return "다른 탭에서 바뀐 기록을 확인한 뒤 저장 방향을 선택해야 합니다.";
  }
  return "사건별 조사 이벤트와 제출 전 고발 초안을 이 브라우저에 저장합니다. 계정 간 동기화는 지원하지 않습니다.";
}

function nextUiCommandId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `ui-${globalThis.crypto.randomUUID()}`;
  }
  return `ui-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function DetectiveRunner({
  initialPhase,
  initialCaseId,
  previewMode,
}: {
  initialPhase: DemoPhase;
  initialCaseId?: string | undefined;
  previewMode: boolean;
}) {
  const initialRoute = resolveGameRoute({
    requestedCaseId: initialCaseId,
    requestedView: initialPhase,
    knownCaseIds: KNOWN_CASE_IDS,
    fallbackCaseId: SHOWCASE_CASE_ID,
  });
  const firstCaseId = initialRoute.caseId;
  const initialPreviewActive = previewMode && firstCaseId === SHOWCASE_CASE_ID;
  const startingPhase: DemoPhase =
    previewMode
      ? initialPreviewActive
        ? initialPhase
        : "briefing"
      : initialRoute.view;
  const [activeCaseId, setActiveCaseId] = useState(firstCaseId);
  const compiledCase = useMemo(() => resolveCase(activeCaseId), [activeCaseId]);
  const definition = compiledCase.definition;
  const caseVisuals = CASE_VISUALS[activeCaseId];
  const isShowcase = activeCaseId === SHOWCASE_CASE_ID;
  const previewActive = previewMode && isShowcase;
  const activeLibraryEntry = caseLibrary.find((entry) => entry.id === activeCaseId);
  const episodeNumber = isShowcase
    ? "017"
    : String(activeLibraryEntry?.episode ?? 1).padStart(3, "0");
  const [view, setView] = useState<DemoPhase>(startingPhase);
  const [state, setState] = useState<InvestigationState>(() =>
    initialPreviewActive
      ? buildDemoState(startingPhase)
      : createInitialState(compiledCase),
  );
  const [selectedLocationId, setSelectedLocationId] = useState(
    definition.entryLocationIds[0] ?? "",
  );
  const [selectedPersonId, setSelectedPersonId] = useState(
    definition.persons.find((person) => person.role === "suspect")?.id ?? "",
  );
  const [toast, setToast] = useState<Toast>(null);
  const [accusation, setAccusation] = useState(() =>
    initialAccusation(compiledCase, startingPhase, initialPreviewActive),
  );
  const [supportRefs, setSupportRefs] = useState<SupportRef[]>(() => {
    const initialState = initialPreviewActive
      ? buildDemoState(startingPhase)
      : createInitialState(compiledCase);
    return initialSupport(
      compiledCase,
      initialState,
      startingPhase,
      initialPreviewActive,
    );
  });
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resultDialogDismissed, setResultDialogDismissed] = useState(false);
  const resetTriggerRef = useRef<HTMLButtonElement | null>(null);
  const topResetButtonRef = useRef<HTMLButtonElement | null>(null);
  const casePickerRef = useRef<HTMLSelectElement | null>(null);
  const {
    status: accusationDraftStatus,
    restore: restoreAccusationDraft,
    save: saveAccusationDraft,
    clear: clearAccusationDraft,
    retire: retireAccusationDraft,
    retry: retryAccusationDraft,
    prepareCaseChange: prepareAccusationDraftCaseChange,
    loadOtherTab: loadOtherAccusationDraft,
    overwriteWithCurrentTab: overwriteAccusationDraft,
    canLoadOtherTab: canLoadOtherAccusationDraft,
  } = useAccusationDraftPersistence({
    previewMode,
    onNotice: setToast,
  });

  const dismissResultDialog = useCallback(() => {
    setResultDialogDismissed(true);
    window.requestAnimationFrame(() => {
      if (topResetButtonRef.current?.isConnected) {
        topResetButtonRef.current.focus();
        return;
      }
      casePickerRef.current?.focus();
    });
  }, []);

  const applyInvestigationState = useCallback(
    (restoredState: InvestigationState, restoreDraft = true) => {
      const restoredDraft = restoreDraft
        ? restoreAccusationDraft(compiledCase, restoredState)
        : null;
      setState(restoredState);
      setSelectedLocationId(
        restoredState.visitedLocationIds.at(-1) ??
          definition.entryLocationIds[0] ??
          "",
      );
      setSelectedPersonId(
        definition.persons.find((person) => person.role === "suspect")?.id ?? "",
      );
      setAccusation(
        restoredDraft?.accusation ?? accusationFromState(restoredState),
      );
      setSupportRefs(
        restoredDraft
          ? restoredDraft.supportRefs.map((reference) => ({ ...reference }))
          : restoredState.accusation
          ? restoredState.accusation.supportRefs.map((reference) => ({
              ...reference,
            }))
          : [],
      );
      setResultDialogDismissed(false);
    },
    [compiledCase, definition, restoreAccusationDraft],
  );

  const persistence = useInvestigationPersistence({
    previewMode,
    compiledCase,
    state,
    onStateLoaded: applyInvestigationState,
    onNotice: setToast,
  });
  const persistenceStatus = persistence.status;
  const persistenceError = persistence.error;
  const displayedPersistenceStatus: PersistenceStatus =
    persistenceStatus === "restoring" ||
    persistenceStatus === "invalid" ||
    persistenceStatus === "conflict"
      ? persistenceStatus
      : accusationDraftStatus === "conflict"
        ? "conflict"
        : persistenceStatus === "unavailable" ||
            accusationDraftStatus === "unavailable"
          ? "unavailable"
          : persistenceStatus;
  const resultDialogOpen = Boolean(
    state.accusationResult &&
      !resultDialogDismissed &&
      !resetDialogOpen &&
      persistenceStatus !== "restoring" &&
      persistenceStatus !== "invalid" &&
      persistenceStatus !== "conflict",
  );

  const run = (command: CommandInput, successMessage?: string): boolean => {
    const fullCommand = {
      ...command,
      commandId: nextUiCommandId(),
    } as InvestigationCommand;
    const result = execute(compiledCase, state, fullCommand);
    if (!result.ok) {
      setToast({ kind: "error", message: commandMessage(result.error) });
      return false;
    }
    if (result.value.duplicate) {
      setToast({
        kind: "error",
        message: "명령 식별자가 충돌했습니다. 다시 시도해 주세요.",
      });
      return false;
    }
    const persistenceResult = persistence.persistBeforeStateChange(
      result.value.state,
    );
    let accusationDraftCleared = true;
    if (fullCommand.type === "SubmitAccusation") {
      setResultDialogDismissed(false);
      if (
        persistenceResult === "saved" ||
        persistenceResult === "unchanged"
      ) {
        accusationDraftCleared = retireAccusationDraft(compiledCase);
      }
    }
    setState(result.value.state);
    if (
      accusationDraftCleared &&
      persistenceResult !== "unavailable" &&
      persistenceResult !== "conflict"
    ) {
      setToast(
        successMessage ? { kind: "success", message: successMessage } : null,
      );
    }
    return true;
  };

  const syncUrl = (
    route: GameRoute,
    mode: "push" | "replace" = "push",
  ) => {
    const href = buildGameHref(window.location.href, route);
    if (mode === "replace") {
      window.history.replaceState(window.history.state, "", href);
      return;
    }
    window.history.pushState(window.history.state, "", href);
  };

  useEffect(() => {
    if (!resetDialogOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setResetDialogOpen(false);
      window.requestAnimationFrame(() => {
        const trigger = resetTriggerRef.current;
        if (trigger?.isConnected) trigger.focus();
        else topResetButtonRef.current?.focus();
      });
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [resetDialogOpen]);

  useEffect(() => {
    if (!resultDialogOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissResultDialog();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [dismissResultDialog, resultDialogOpen]);

  const progress = useMemo(() => {
    return calculateInvestigationProgress(definition, state);
  }, [definition, state]);

  const jumpToPreview = (phase: DemoPhase) => {
    if (!previewActive) return;
    setView(phase);
    setResultDialogDismissed(false);
    const nextState = buildDemoState(phase);
    setState(nextState);
    setToast(null);
    if (phase === "accusation") {
      setAccusation(initialAccusation(compiledCase, phase, true));
      setSupportRefs(initialSupport(compiledCase, nextState, phase, true));
    } else {
      setAccusation(initialAccusation(compiledCase, phase, true));
      setSupportRefs([]);
    }
    const url = new URL(window.location.href);
    url.searchParams.set("demo", phase);
    url.searchParams.delete("view");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  };

  const changeView = (phase: DemoPhase) => {
    if (previewActive) {
      jumpToPreview(phase);
      return;
    }
    if (phase === view) return;
    const nextRoute = transitionGameRoute(
      { caseId: activeCaseId, view },
      { type: "select-view", view: phase },
    );
    setView(nextRoute.view);
    if (!previewMode) syncUrl(nextRoute);
  };

  const changeCase = (caseId: string) => {
    if (caseId === activeCaseId) return;

    if (previewMode) {
      const url = new URL(window.location.href);
      url.searchParams.delete("demo");
      url.searchParams.set("case", caseId);
      url.searchParams.set("view", "briefing");
      window.location.assign(`${url.pathname}${url.search}${url.hash}`);
      return;
    }

    if (!prepareAccusationDraftCaseChange()) return;
    if (!persistence.prepareCaseChange()) return;

    const nextRoute = transitionGameRoute(
      { caseId: activeCaseId, view },
      { type: "select-case", caseId },
    );
    const nextCompiled = resolveCase(nextRoute.caseId);
    const nextDefinition = nextCompiled.definition;
    setActiveCaseId(nextRoute.caseId);
    setView(nextRoute.view);
    setResultDialogDismissed(false);
    setSelectedLocationId(nextDefinition.entryLocationIds[0] ?? "");
    setSelectedPersonId(
      nextDefinition.persons.find((person) => person.role === "suspect")?.id ?? "",
    );
    setAccusation(accusationFromState(createInitialState(nextCompiled)));
    setSupportRefs([]);
    setResetDialogOpen(false);
    setToast({
      kind: "info",
      message: `${nextDefinition.meta.title} 사건 파일을 확인하고 있습니다.`,
    });
    syncUrl(nextRoute);
  };

  useEffect(() => {
    if (previewMode) return;

    const restoreRouteFromHistory = () => {
      const url = new URL(window.location.href);
      const nextRoute = resolveGameRoute({
        requestedCaseId: url.searchParams.get("case") ?? undefined,
        requestedView: url.searchParams.get("view") ?? undefined,
        knownCaseIds: KNOWN_CASE_IDS,
        fallbackCaseId: SHOWCASE_CASE_ID,
      });

      if (nextRoute.caseId === activeCaseId) {
        setView(nextRoute.view);
        return;
      }

      if (
        !prepareAccusationDraftCaseChange() ||
        !persistence.prepareCaseChange()
      ) {
        // The traversal already moved onto the requested entry. Push the active
        // route back on top so the requested entry remains available after the
        // storage conflict is resolved.
        window.history.pushState(
          window.history.state,
          "",
          buildGameHref(window.location.href, {
            caseId: activeCaseId,
            view,
          }),
        );
        return;
      }

      const nextCompiled = resolveCase(nextRoute.caseId);
      const nextDefinition = nextCompiled.definition;
      setActiveCaseId(nextRoute.caseId);
      setView(nextRoute.view);
      setSelectedLocationId(nextDefinition.entryLocationIds[0] ?? "");
      setSelectedPersonId(
        nextDefinition.persons.find((person) => person.role === "suspect")?.id ??
          "",
      );
      setAccusation(accusationFromState(createInitialState(nextCompiled)));
      setSupportRefs([]);
      setResetDialogOpen(false);
      setResultDialogDismissed(false);
      setToast({
        kind: "info",
        message: `${nextDefinition.meta.title} 사건 파일을 확인하고 있습니다.`,
      });
    };

    window.addEventListener("popstate", restoreRouteFromHistory);
    return () => window.removeEventListener("popstate", restoreRouteFromHistory);
  }, [
    activeCaseId,
    persistence.prepareCaseChange,
    prepareAccusationDraftCaseChange,
    previewMode,
    view,
  ]);

  useEffect(() => {
    if (previewMode) return;
    const canonicalHref = buildGameHref(window.location.href, {
      caseId: activeCaseId,
      view,
    });
    const currentUrl = new URL(window.location.href);
    const currentHref = `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`;
    if (currentHref !== canonicalHref) {
      window.history.replaceState(window.history.state, "", canonicalHref);
    }
  }, [activeCaseId, previewMode, view]);

  const closeResetDialog = () => {
    setResetDialogOpen(false);
    window.requestAnimationFrame(() => {
      const trigger = resetTriggerRef.current;
      if (trigger?.isConnected) trigger.focus();
      else topResetButtonRef.current?.focus();
    });
  };

  const openResetDialog = (event: React.MouseEvent<HTMLButtonElement>) => {
    resetTriggerRef.current = event.currentTarget;
    setResetDialogOpen(true);
  };

  const resetCurrentCase = () => {
    if (previewMode) return;
    const freshState = createInitialState(compiledCase);
    const persistentRecordCleared = persistence.reset(freshState);
    const accusationDraftCleared = clearAccusationDraft(compiledCase);
    applyInvestigationState(freshState, false);
    const nextRoute = transitionGameRoute(
      { caseId: activeCaseId, view },
      { type: "reset-case" },
    );
    setView(nextRoute.view);
    closeResetDialog();
    if (persistentRecordCleared && accusationDraftCleared) {
      setToast({ kind: "success", message: "이 사건의 조사 기록을 초기화했습니다." });
    }
    syncUrl(nextRoute, "replace");
  };

  const renderBriefing = () => (
    <BriefingEpisode
      definition={definition}
      episodeNumber={episodeNumber}
      activeCaseId={activeCaseId}
      cases={caseLibrary}
      visuals={caseVisuals}
      onStart={() => {
        run(
          {
            type: "VisitLocation",
            locationId: definition.entryLocationIds[0] ?? "",
          },
          `${definition.locations[0]?.name ?? "사건 현장"}에 도착했습니다.`,
        );
        changeView("scene");
      }}
      onOpenCase={changeCase}
    />
  );

  const renderScene = () => (
    <SceneEpisode
      compiledCase={compiledCase}
      state={state}
      selectedLocationId={selectedLocationId}
      visuals={caseVisuals}
      onSelectLocation={(locationId) => {
        setSelectedLocationId(locationId);
        if (state.visitedLocationIds.includes(locationId)) return;
        const location = compiledCase.indexes.locations.get(locationId);
        run(
          { type: "VisitLocation", locationId },
          `${location?.name ?? "조사 구역"} 조사를 시작합니다.`,
        );
      }}
      onOpenInterview={() => changeView("interview")}
      onPerformAction={(actionId, actionLabel) =>
        run(
          { type: "PerformAction", actionId },
          `${actionLabel}: 새 자료를 확인했습니다.`,
        )
      }
      onCollectEvidence={(evidenceId, evidenceName) =>
        run(
          { type: "CollectEvidence", evidenceId },
          `${evidenceName}을 증거 보관함에 등록했습니다.`,
        )
      }
      onAnalyzeEvidence={(analysisId, analysisLabel) =>
        run(
          { type: "AnalyzeEvidence", analysisId },
          `${analysisLabel}을 완료했습니다.`,
        )
      }
    />
  );

  const renderInterview = () => (
    <InterviewEpisode
      compiledCase={compiledCase}
      state={state}
      selectedPersonId={selectedPersonId}
      visuals={caseVisuals}
      onSelectPerson={setSelectedPersonId}
      onOpenBoard={() => changeView("board")}
      onAskQuestion={(personId, topicId, successMessage) =>
        run(
          { type: "AskQuestion", personId, topicId },
          successMessage,
        )
      }
    />
  );

  const renderBoard = () => (
    <BoardEpisode
      compiledCase={compiledCase}
      state={state}
      onOpenAccusation={() => changeView("accusation")}
      onIdentifyContradiction={(contradictionId, contradictionLabel) =>
        run(
          { type: "IdentifyContradiction", contradictionId },
          `${contradictionLabel} 모순을 확정했습니다.`,
        )
      }
      onConfrontPerson={(personId, contradictionId) =>
        run(
          { type: "ConfrontPerson", personId, contradictionId },
          "모순을 제시해 추가 진술을 확보했습니다.",
        )
      }
    />
  );

  const toggleSupport = (reference: SupportRef) => {
    const result = toggleSupportSelection(
      supportRefs,
      reference,
      definition.accusationForm.maxSupportRefs,
    );
    if (result.limitReached) {
      setToast({ kind: "error", message: `근거는 최대 ${definition.accusationForm.maxSupportRefs}개까지 제출할 수 있습니다.` });
      return;
    }
    setSupportRefs(result.refs);
    saveAccusationDraft(compiledCase, state, {
      accusation,
      supportRefs: result.refs,
    });
  };

  const selectAccusationOption = (
    field: keyof typeof accusation,
    optionId: string,
  ) => {
    const nextAccusation = { ...accusation, [field]: optionId };
    setAccusation(nextAccusation);
    saveAccusationDraft(compiledCase, state, {
      accusation: nextAccusation,
      supportRefs,
    });
  };

  const retryCurrentStorage = () => {
    const investigationReady =
      persistenceStatus !== "unavailable" || persistence.retrySave();
    const draftReady =
      accusationDraftStatus !== "unavailable" ||
      (state.status !== "investigating" || state.accusation !== null
        ? retireAccusationDraft(compiledCase)
        : retryAccusationDraft(compiledCase, state, {
            accusation,
            supportRefs,
          }));
    if (investigationReady && draftReady) {
      setToast({
        kind: "success",
        message: "현재 탭의 조사 기록과 고발 초안을 다시 저장했습니다.",
      });
    }
  };

  const loadOtherTabAccusationDraft = () => {
    const draft = loadOtherAccusationDraft(compiledCase, state);
    if (draft === undefined) return;
    setAccusation(draft?.accusation ?? accusationFromState(state));
    setSupportRefs(
      draft?.supportRefs.map((reference) => ({ ...reference })) ?? [],
    );
    setToast({ kind: "success", message: "다른 탭의 고발 초안을 불러왔습니다." });
  };

  const overwriteWithCurrentAccusationDraft = () => {
    if (
      !overwriteAccusationDraft(compiledCase, state, {
        accusation,
        supportRefs,
      })
    ) {
      return;
    }
    setToast({
      kind: "success",
      message: "현재 탭의 고발 초안으로 저장소를 덮어썼습니다.",
    });
  };

  const overwriteInvestigationWithCurrentTab = () => {
    if (!persistence.overwriteWithCurrentTab()) return;
    if (state.status !== "investigating" || state.accusation !== null) {
      retireAccusationDraft(compiledCase);
    }
  };

  const renderAccusation = () => (
    <AccusationEpisode
      compiledCase={compiledCase}
      state={state}
      progress={progress}
      accusation={accusation}
      supportRefs={supportRefs}
      visuals={caseVisuals}
      onSelectOption={selectAccusationOption}
      onToggleSupport={toggleSupport}
      onSubmit={() =>
        run(
          {
            type: "SubmitAccusation",
            submission: { ...accusation, supportRefs },
          },
          "고발 보고서를 제출했습니다.",
        )
      }
    />
  );

  return (
    <main className="game-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"><Image src="/characters/assistant-neutral.png" alt="" width={96} height={96} /></span>
          <div><strong>Mystery Panels</strong><small>INTERACTIVE MYSTERY</small></div>
        </div>
        <div className="case-meta">
          <span>EP.{episodeNumber}</span>
          <label className="case-picker">
            <span className="sr-only">플레이할 사건 선택</span>
            <select
              ref={casePickerRef}
              value={activeCaseId}
              onChange={(event) => changeCase(event.target.value)}
            >
              <option value={SHOWCASE_CASE_ID}>쇼케이스, 닫힌 기록실의 17분</option>
              {caseLibrary.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  EP.{String(entry.episode).padStart(3, "0")}, {entry.definition.meta.title}
                </option>
              ))}
            </select>
          </label>
          <i />
        </div>
        <div className="topbar-actions">
          <span className="project-badge">{previewActive ? "PREVIEW MODE" : "PROTOTYPE"}</span>
          <span
            className={`autosave storage-${displayedPersistenceStatus}`}
            role="status"
            aria-live="polite"
            title={persistenceTitle(displayedPersistenceStatus)}
          >
            <i /> {persistenceLabel(displayedPersistenceStatus)}
          </span>
          {!previewMode && (
            <button
              ref={topResetButtonRef}
              type="button"
              className="progress-reset"
              disabled={displayedPersistenceStatus === "restoring"}
              onClick={openResetDialog}
              aria-label={`${definition.meta.title} 진행 기록 초기화`}
            >
              진행 초기화
            </button>
          )}
          {!previewMode && displayedPersistenceStatus === "unavailable" && (
            <button
              type="button"
              className="progress-reset persistence-retry"
              onClick={retryCurrentStorage}
              title="현재 탭의 진행을 버리지 않고 저장소 상태를 다시 확인합니다."
            >
              저장 다시 시도
            </button>
          )}
          {previewActive && (
            <div className="demo-switcher" aria-label="캡처용 장면 프리뷰">
              {views.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={view === item.id ? "active" : ""}
                  onClick={() => jumpToPreview(item.id)}
                  title={`${item.label} 프리뷰 상태 불러오기`}
                >
                  {item.number}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>
      <div className="progress-strip"><span style={{ width: `${progress}%` }} /></div>
      {persistenceStatus === "restoring" ? (
        <PersistenceBlockingState status="restoring" />
      ) : persistenceStatus === "invalid" ? (
        <PersistenceBlockingState
          status="invalid"
          errorCode={persistenceError?.code}
          onRetry={persistence.retry}
          onReset={resetCurrentCase}
        />
      ) : persistenceStatus === "conflict" ? (
        <PersistenceBlockingState
          status="conflict"
          errorCode={persistenceError?.code}
          canLoadOtherTab={persistence.canLoadOtherTab}
          onLoadOtherTab={persistence.loadOtherTab}
          onOverwrite={overwriteInvestigationWithCurrentTab}
        />
      ) : accusationDraftStatus === "conflict" ? (
        <PersistenceBlockingState
          status="conflict"
          subject="accusation-draft"
          canLoadOtherTab={canLoadOtherAccusationDraft}
          onLoadOtherTab={loadOtherTabAccusationDraft}
          onOverwrite={overwriteWithCurrentAccusationDraft}
        />
      ) : (
      <div className="game-body">
        <nav className="sidebar" aria-label="수사 단계">
          <div className="nav-rail" />
          {views.map((item) => (
            <button type="button" key={item.id} className={`nav-button ${view === item.id ? "active" : ""}`} onClick={() => changeView(item.id)}>
              <span className="nav-icon"><Glyph name={item.id} /></span><span className="nav-copy"><small>{item.number}. {item.description}</small><strong>{item.label}</strong></span><span className="nav-arrow">›</span>
            </button>
          ))}
          <div className="sidebar-guide">
            <Image src="/characters/case-guide.png" alt="사건 진행을 안내하는 도우미" width={128} height={128} />
            <p>대사를 읽고<br />직접 다음 컷을 여세요.</p>
          </div>
          <div className="sidebar-foot"><span>EPISODE PROGRESS</span><strong>{progress}%</strong><div><i style={{ width: `${progress}%` }} /></div><small>{state.events.length}개의 선택 기록</small></div>
        </nav>
        <div className="content">
          {view === "briefing" && renderBriefing()}
          {view === "scene" && renderScene()}
          {view === "interview" && renderInterview()}
          {view === "board" && renderBoard()}
          {view === "accusation" && renderAccusation()}
        </div>
      </div>
      )}
      {toast && <button type="button" className={`toast ${toast.kind}`} onClick={() => setToast(null)}><span>{toast.kind === "error" ? "!" : toast.kind === "success" ? "✓" : "i"}</span>{toast.message}</button>}
      {resultDialogOpen && state.accusationResult && (
        <CaseResultDialog
          result={state.accusationResult}
          visual={caseVisuals?.solved}
          primaryLabel={
            previewActive ? "보고서 프리뷰로 돌아가기" : "사건 다시 시작"
          }
          onDismiss={dismissResultDialog}
          onPrimaryClick={(event) =>
            previewActive
              ? jumpToPreview("accusation")
              : openResetDialog(event)
          }
        />
      )}
      {resetDialogOpen && !previewMode && (
        <ResetConfirmationDialog
          caseTitle={definition.meta.title}
          onCancel={closeResetDialog}
          onConfirm={resetCurrentCase}
        />
      )}
    </main>
  );
}
