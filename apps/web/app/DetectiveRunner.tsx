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
  type FactRef,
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
import {
  buildGameHref,
  resolveGameRoute,
  transitionGameRoute,
  type GameRoute,
} from "../lib/game-navigation";
import { BriefingEpisode } from "./components/BriefingEpisode";
import {
  CaseResultDialog,
  ResetConfirmationDialog,
} from "./components/CaseDialogs";
import { PersistenceBlockingState } from "./components/PersistenceBlockingState";
import { SceneEpisode } from "./components/SceneEpisode";
import { InterviewEpisode } from "./components/InterviewEpisode";
import { InvestigationGlyph as Glyph } from "./components/InvestigationGlyph";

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

function includesSupport(references: SupportRef[], candidate: SupportRef): boolean {
  return references.some(
    (reference) => reference.kind === candidate.kind && reference.id === candidate.id,
  );
}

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
  return "사건별 조사 이벤트를 이 브라우저에 저장합니다. 계정 간 동기화는 지원하지 않습니다.";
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
    (restoredState: InvestigationState) => {
      setState(restoredState);
      setSelectedLocationId(
        restoredState.visitedLocationIds.at(-1) ??
          definition.entryLocationIds[0] ??
          "",
      );
      setSelectedPersonId(
        definition.persons.find((person) => person.role === "suspect")?.id ?? "",
      );
      setAccusation(accusationFromState(restoredState));
      setSupportRefs(
        restoredState.accusation
          ? restoredState.accusation.supportRefs.map((reference) => ({
              ...reference,
            }))
          : [],
      );
      setResultDialogDismissed(false);
    },
    [definition],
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
    if (fullCommand.type === "SubmitAccusation") {
      setResultDialogDismissed(false);
    }
    setState(result.value.state);
    if (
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
    const parts: Array<readonly [number, number]> = [
      [state.performedActionIds.length, definition.actions.length],
      [state.collectedEvidenceIds.length, definition.evidence.length],
      [state.completedAnalysisIds.length, definition.analyses.length],
      [state.obtainedStatementIds.length, definition.statements.length],
      [state.identifiedContradictionIds.length, definition.contradictions.length],
    ];
    const current = parts.reduce((sum, [value]) => sum + value, 0);
    const total = parts.reduce((sum, [, value]) => sum + value, 0);
    return Math.round((current / total) * 100);
  }, [definition, state]);

  const factLabel = (reference: FactRef | SupportRef): string => {
    if (reference.kind === "finding") {
      return compiledCase.indexes.findings.get(reference.id)?.label ?? reference.id;
    }
    if (reference.kind === "statement") {
      const statement = compiledCase.indexes.statements.get(reference.id);
      const person = statement
        ? compiledCase.indexes.persons.get(statement.personId)
        : undefined;
      return statement ? `${person?.name ?? "인물"}: “${statement.text}”` : reference.id;
    }
    return compiledCase.indexes.contradictions.get(reference.id)?.label ?? reference.id;
  };

  const supportAcquired = (reference: SupportRef): boolean => {
    if (reference.kind === "finding") return state.learnedFindingIds.includes(reference.id);
    if (reference.kind === "statement") return state.obtainedStatementIds.includes(reference.id);
    return state.identifiedContradictionIds.includes(reference.id);
  };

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

      if (!persistence.prepareCaseChange()) {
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
  }, [activeCaseId, persistence.prepareCaseChange, previewMode, view]);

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
    applyInvestigationState(freshState);
    const nextRoute = transitionGameRoute(
      { caseId: activeCaseId, view },
      { type: "reset-case" },
    );
    setView(nextRoute.view);
    closeResetDialog();
    if (persistentRecordCleared) {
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
    <section>
      <header className="scene-header">
        <div><p className="eyebrow">추리 보드, 모순 {state.identifiedContradictionIds.length}/{definition.contradictions.length}</p><h1>진술과 기록을 연결하라</h1><p className="scene-subtitle">양쪽 출처가 모두 확보된 연결만 모순으로 확정할 수 있습니다.</p></div>
        <div className="scene-actions"><button className="button ghost" type="button" onClick={() => changeView("accusation")}>최종 고발로 →</button></div>
      </header>
      <div className="board-summary panel">
        <div><span>핵심 모순</span><strong>{definition.contradictions.filter((item) => item.materiality === "core" && state.identifiedContradictionIds.includes(item.id)).length}<small>/{definition.contradictions.filter((item) => item.materiality === "core").length}</small></strong></div>
        <div><span>주변 진술</span><strong>{definition.contradictions.filter((item) => item.materiality === "peripheral" && state.identifiedContradictionIds.includes(item.id)).length}<small>/{definition.contradictions.filter((item) => item.materiality === "peripheral").length}</small></strong></div>
        <p><i /> 거짓말의 수가 아니라 <b>범행 시간대와의 연결</b>을 보세요.</p>
      </div>
      <div className="board-grid">
        {definition.contradictions.map((contradiction, index) => {
          const sourcesReady = contradiction.sourceRefs.every((reference) =>
            reference.kind === "finding"
              ? state.learnedFindingIds.includes(reference.id)
              : state.obtainedStatementIds.includes(reference.id),
          );
          const identified = state.identifiedContradictionIds.includes(contradiction.id);
          const confronted = state.confrontations.some((entry) => entry.contradictionId === contradiction.id);
          return (
            <article key={contradiction.id} className={`contradiction-card ${contradiction.materiality} ${identified ? "identified" : ""} ${!sourcesReady ? "locked" : ""}`}>
              <header><span className="contradiction-index">C-{String(index + 1).padStart(2, "0")}</span><span className="materiality">{contradiction.materiality === "core" ? "핵심" : "주변"}</span>{contradiction.overlapsCrimeWindow && <span className="crime-window">범행 시간</span>}</header>
              <h2>{sourcesReady || identified ? contradiction.label : "미확인 연결"}</h2>
              <p>{sourcesReady || identified ? contradiction.description : "연결에 필요한 진술 또는 조사 결과가 부족합니다."}</p>
              <div className="source-list">
                {contradiction.sourceRefs.map((reference) => {
                  const acquired = reference.kind === "finding" ? state.learnedFindingIds.includes(reference.id) : state.obtainedStatementIds.includes(reference.id);
                  return <div key={`${reference.kind}:${reference.id}`} className={acquired ? "acquired" : "missing"}><span>{acquired ? "✓" : "?"}</span><p>{acquired ? factLabel(reference) : "아직 확보하지 못한 출처"}</p></div>;
                })}
              </div>
              <footer>
                {!identified ? (
                  <button type="button" className="button primary small" disabled={!sourcesReady} onClick={() => run({ type: "IdentifyContradiction", contradictionId: contradiction.id }, `${contradiction.label} 모순을 확정했습니다.`)}>모순 확정</button>
                ) : contradiction.confrontation && !confronted ? (
                  <button type="button" className="button danger small" onClick={() => run({ type: "ConfrontPerson", personId: contradiction.confrontation?.personId ?? "", contradictionId: contradiction.id }, "모순을 제시해 추가 진술을 확보했습니다.")}>당사자 추궁</button>
                ) : <span className="resolved-mark">{confronted ? "추궁 완료" : "연결 완료"} ✓</span>}
              </footer>
            </article>
          );
        })}
      </div>
    </section>
  );

  const supportCandidates = useMemo<SupportRef[]>(() => {
    const refs: SupportRef[] = [
      ...state.identifiedContradictionIds.map((id) => ({ kind: "contradiction" as const, id })),
      ...state.learnedFindingIds.map((id) => ({ kind: "finding" as const, id })),
    ];
    return refs.filter((reference, index) =>
      refs.findIndex((candidate) => candidate.kind === reference.kind && candidate.id === reference.id) === index,
    );
  }, [state.identifiedContradictionIds, state.learnedFindingIds]);

  const toggleSupport = (reference: SupportRef) => {
    if (includesSupport(supportRefs, reference)) {
      setSupportRefs((current) => current.filter((item) => item.kind !== reference.kind || item.id !== reference.id));
      return;
    }
    if (supportRefs.length >= definition.accusationForm.maxSupportRefs) {
      setToast({ kind: "error", message: `근거는 최대 ${definition.accusationForm.maxSupportRefs}개까지 제출할 수 있습니다.` });
      return;
    }
    setSupportRefs((current) => [...current, reference]);
  };

  const renderOptions = (
    label: string,
    field: "suspectId" | "methodId" | "timeId" | "motiveId",
    options: Array<{ id: string; label: string }>,
  ) => (
    <fieldset className="form-group">
      <legend>{label}</legend>
      <div className="option-grid">
        {options.map((option, index) => (
          <button type="button" key={option.id} className={`option-card ${accusation[field] === option.id ? "selected" : ""}`} onClick={() => setAccusation((current) => ({ ...current, [field]: option.id }))}>
            <span>{String.fromCharCode(65 + index)}</span><strong>{option.label}</strong><i>{accusation[field] === option.id ? "✓" : ""}</i>
          </button>
        ))}
      </div>
    </fieldset>
  );

  const renderAccusation = () => {
    const suspects = definition.persons.filter((person) => person.role === "suspect").map((person) => ({ id: person.id, label: person.name }));
    const canSubmit = Boolean(accusation.suspectId && accusation.methodId && accusation.timeId && accusation.motiveId);
    return (
      <section>
        <header className="scene-header accusation-header">
          <div><p className="eyebrow">FINAL REPORT, 제출 후 수정 불가</p><h1>최종 고발</h1><p className="scene-subtitle">범인, 수단, 시각, 동기를 선택하고 직접 확보한 근거로 논리를 완성하세요.</p></div>
          <div className="case-readiness"><span>사건 준비도</span><strong>{progress}%</strong><div><i style={{ width: `${progress}%` }} /></div></div>
        </header>
        <div className="accusation-layout">
          <div className="accusation-form panel">
            {renderOptions("01. 누구를 고발합니까?", "suspectId", suspects)}
            {renderOptions("02. 범행 수단", "methodId", definition.accusationForm.methods)}
            {renderOptions("03. 범행 시각", "timeId", definition.accusationForm.times)}
            {renderOptions("04. 범행 동기", "motiveId", definition.accusationForm.motives)}
          </div>
          <aside className="evidence-summary-panel panel">
            <div className="panel-heading"><div><p className="panel-label">입증 자료</p><h2>근거 선택</h2></div><span>{supportRefs.length}/{definition.accusationForm.maxSupportRefs}</span></div>
            <p className="proof-help">고발 내용을 직접 뒷받침하는 조사 결과와 모순을 고르세요.</p>
            <div className="proof-list">
              {supportCandidates.map((reference) => {
                const selected = includesSupport(supportRefs, reference);
                return (
                  <button type="button" key={`${reference.kind}:${reference.id}`} className={`proof-card ${selected ? "selected" : ""}`} disabled={!supportAcquired(reference)} onClick={() => toggleSupport(reference)}>
                    <span>{reference.kind === "contradiction" ? "모순" : "결과"}</span><p>{factLabel(reference)}</p><i>{selected ? "✓" : "+"}</i>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="button danger submit-accusation"
              disabled={!canSubmit || state.status !== "investigating"}
              onClick={() => run({ type: "SubmitAccusation", submission: { ...accusation, supportRefs } }, "고발 보고서를 제출했습니다.")}
            >고발 보고서 제출 <span>→</span></button>
            <small className="terminal-warning">제출하면 사건이 종결되며 답안을 수정할 수 없습니다.</small>
          </aside>
        </div>
      </section>
    );
  };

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
            className={`autosave storage-${persistenceStatus}`}
            role="status"
            aria-live="polite"
            title={persistenceTitle(persistenceStatus)}
          >
            <i /> {persistenceLabel(persistenceStatus)}
          </span>
          {!previewMode && (
            <button
              ref={topResetButtonRef}
              type="button"
              className="progress-reset"
              disabled={persistenceStatus === "restoring"}
              onClick={openResetDialog}
              aria-label={`${definition.meta.title} 진행 기록 초기화`}
            >
              진행 초기화
            </button>
          )}
          {!previewMode && persistenceStatus === "unavailable" && (
            <button
              type="button"
              className="progress-reset persistence-retry"
              onClick={persistence.retrySave}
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
          onOverwrite={persistence.overwriteWithCurrentTab}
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
