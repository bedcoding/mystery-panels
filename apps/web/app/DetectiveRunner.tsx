"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  caseLibrary,
  compileCase,
  conditionMet,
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

type CommandInput = InvestigationCommand extends infer Command
  ? Command extends { commandId: string }
    ? Omit<Command, "commandId">
    : never
  : never;

type Toast = { kind: "info" | "error" | "success"; message: string } | null;

const SHOWCASE_CASE_ID = "closed_archive";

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

function validCaseId(caseId: string | undefined): string {
  if (caseId && caseLibrary.some((entry) => entry.id === caseId)) return caseId;
  return SHOWCASE_CASE_ID;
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

function Glyph({ name }: { name: DemoPhase | "pin" | "evidence" | "lock" }) {
  const paths: Record<string, React.ReactNode> = {
    briefing: <path d="M7 3.5h7l3 3V20.5H7zM14 3.5v3h3M10 11h4M10 14.5h4" />,
    scene: <path d="M4 19.5l5.7-5.7M14 4.5a5.5 5.5 0 11-3.9 1.6A5.5 5.5 0 0114 4.5z" />,
    interview: <path d="M5 6.5h14v9H11l-4 3v-3H5zM9 10h6M9 12.8h4" />,
    board: <path d="M6 7l5-3 7 3-2 6 2 6H8l-2-6zM11 4l2 9m-7 0h10" />,
    accusation: <path d="M5 19.5h14M8 17V8m8 9V8M6 8h12L12 3zM4 21h16" />,
    pin: <path d="M12 21s6-5.3 6-11a6 6 0 10-12 0c0 5.7 6 11 6 11zM12 7.5a2.5 2.5 0 110 5 2.5 2.5 0 010-5z" />,
    evidence: <path d="M7 3.5h10v17H7zM9.5 8h5M9.5 11.5h5M9.5 15h3" />,
    lock: <path d="M7 10h10v9H7zM9 10V7a3 3 0 016 0v3M12 13.5v2" />,
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="glyph">
      {paths[name]}
    </svg>
  );
}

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
  const firstCaseId = validCaseId(initialCaseId);
  const initialPreviewActive = previewMode && firstCaseId === SHOWCASE_CASE_ID;
  const startingPhase: DemoPhase =
    previewMode
      ? initialPreviewActive
        ? initialPhase
        : "briefing"
      : initialPhase;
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
  const resetTriggerRef = useRef<HTMLButtonElement | null>(null);
  const topResetButtonRef = useRef<HTMLButtonElement | null>(null);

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

  const syncUrl = (caseId: string, nextView: DemoPhase) => {
    const url = new URL(window.location.href);
    url.searchParams.set("case", caseId);
    url.searchParams.set("view", nextView);
    url.searchParams.delete("demo");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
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

  const selectedLocation = compiledCase.indexes.locations.get(selectedLocationId);
  const selectedPerson = compiledCase.indexes.persons.get(selectedPersonId);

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

  const changeView = (phase: DemoPhase) => {
    setView(phase);
    if (!previewMode) syncUrl(activeCaseId, phase);
  };

  const jumpToPreview = (phase: DemoPhase) => {
    if (!previewActive) return;
    setView(phase);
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

    const nextCompiled = resolveCase(caseId);
    const nextDefinition = nextCompiled.definition;
    setActiveCaseId(caseId);
    setView("briefing");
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
    syncUrl(caseId, "briefing");
  };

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
    setView("briefing");
    closeResetDialog();
    if (persistentRecordCleared) {
      setToast({ kind: "success", message: "이 사건의 조사 기록을 초기화했습니다." });
    }
    syncUrl(activeCaseId, "briefing");
  };

  const renderBriefing = () => (
    <section className="webtoon-stage briefing-episode" aria-labelledby="briefing-title">
      <div className="episode-heading">
        <div>
          <p className="eyebrow">INTERACTIVE MYSTERY TOON</p>
          <span>EP. {episodeNumber}</span>
        </div>
        <p>실제 사건의 수사 구조를 참고해<br />허구로 재구성한 미스터리입니다.</p>
      </div>

      <div className="toon-panel opening-panel">
        <div className="halftone" aria-hidden="true" />
        <div className="opening-copy">
          <span className="chapter-slug">합성 허구 사건 파일</span>
          <h1 id="briefing-title">{definition.meta.title}</h1>
          <p>{definition.meta.summary}</p>
        </div>
        <Image
          className="opening-duo"
          src="/characters/detective-duo-front.png"
          alt="사건 현장에 도착한 탐정과 조수"
          width={640}
          height={360}
          priority
        />
        <div className="speech-bubble opening-bubble">
          <strong>탐정</strong>
          <p>거짓말의 수가 아니라,<br />범행 시간과의 연결을 봐.</p>
        </div>
        <span className="panel-number">01</span>
      </div>

      <div className="toon-panel case-panel">
        <div className="case-copy">
          <p className="panel-caption">CASE FILE, EP. {episodeNumber}</p>
          <h2>세 사람의 진술과,<br />여섯 개의 독립 단서.</h2>
          <p>{definition.meta.briefing}</p>
          <div className="case-chips" aria-label="사건 핵심 정보">
            <span><small>장소</small>{definition.locations.length}곳</span>
            <span><small>단서</small>{definition.evidence.length}개</span>
            <span><small>용의자</small>{definition.persons.filter((person) => person.role === "suspect").length}명</span>
          </div>
        </div>
        <div className="record-room-art" aria-label="잠긴 기록실 재구성도">
          <span className="shelf shelf-one" />
          <span className="shelf shelf-two" />
          <span className="crime-door" />
          <span className="crime-table" />
          <span className="evidence-marker marker-one">A</span>
          <span className="evidence-marker marker-two">B</span>
          <span className="police-tape">DO NOT CROSS, CASE {episodeNumber}, DO NOT CROSS</span>
        </div>
        <span className="panel-number light">02</span>
      </div>

      <div className="episode-cta">
        <div>
          <span>플레이테스트용 프로토타입</span>
          <strong>당신의 선택이 다음 컷을 연다</strong>
        </div>
        <button
          className="button primary comic-cta"
          type="button"
          onClick={() => {
            run(
              { type: "VisitLocation", locationId: definition.entryLocationIds[0] ?? "" },
              `${definition.locations[0]?.name ?? "사건 현장"}에 도착했습니다.`,
            );
            changeView("scene");
          }}
        >
          수사 시작 <span aria-hidden="true">→</span>
        </button>
      </div>

      <section className="season-library" aria-labelledby="season-library-title">
        <header>
          <div>
            <p className="eyebrow">SEASON 01, CASE LIBRARY</p>
            <h2 id="season-library-title">사건은 기다리지 않는다</h2>
          </div>
          <span><strong>{caseLibrary.length}</strong> CASE DRAFTS, 개발 중</span>
        </header>
        <div className="season-case-grid">
          {caseLibrary.map((entry) => {
            const active = entry.id === activeCaseId;
            return (
              <button
                type="button"
                key={entry.id}
                className={`season-case-card ${active ? "active" : ""}`}
                aria-pressed={active}
                onClick={() => changeCase(entry.id)}
              >
                <span className="season-case-number">
                  EP.{String(entry.episode).padStart(3, "0")}
                </span>
                <strong>{entry.definition.meta.title}</strong>
                <p>{entry.mechanics[0]}</p>
                <small>{active ? "현재 사건" : "사건 열기"}<i>→</i></small>
              </button>
            );
          })}
        </div>
        <footer>
          <span>하루 제한 없음</span>
          <p>원하는 순서로 플레이할 수 있으며, 모든 사건은 실제 인물을 재현하지 않은 합성 허구입니다.</p>
        </footer>
      </section>
    </section>
  );

  const renderScene = () => {
    const actions = definition.actions.filter(
      (action) => action.locationId === selectedLocationId,
    );
    const evidence = definition.evidence.filter(
      (item) => item.locationId === selectedLocationId,
    );
    return (
      <section className="webtoon-stage scene-episode">
        <header className="scene-header comic-section-header">
          <div>
            <p className="eyebrow">CHAPTER 02, 현장 조사</p>
            <h1>{selectedLocation?.name ?? "조사 구역"}</h1>
            <p className="scene-subtitle">{selectedLocation?.description}</p>
          </div>
          <div className="scene-actions">
            <span className="status-pill">증거 {state.collectedEvidenceIds.length}/{definition.evidence.length}</span>
            <button className="button ghost" type="button" onClick={() => changeView("interview")}>심문실로 →</button>
          </div>
        </header>

        <div className="toon-panel scene-opening-panel">
          <div className="scene-reconstruction" aria-label="기록실 현장 재구성 컷">
            <span className="scene-window" />
            <span className="scene-shelf left" />
            <span className="scene-shelf right" />
            <span className="scene-table" />
            <span className="evidence-marker scene-a">A</span>
            <span className="evidence-marker scene-b">B</span>
          </div>
          <Image className="scene-detective" src="/characters/lead-detective-thinking.png" alt="현장을 살피는 탐정" width={320} height={320} loading="eager" />
          <div className="speech-bubble scene-bubble">
            <strong>탐정</strong>
            <p>보이는 것부터 믿지 마.<br />기록은 거짓말하지 않으니까.</p>
          </div>
          <span className="reconstruction-label">현장 재구성, 20:30</span>
          <span className="panel-number light">03</span>
        </div>

        <div className="investigation-layout">
          <aside className="location-list panel">
            <p className="panel-label">조사 구역</p>
            {definition.locations.map((location, index) => {
              const visitedLocation = state.visitedLocationIds.includes(location.id);
              const available = conditionMet(state, location.requires);
              return (
                <button
                  type="button"
                  key={location.id}
                  className={`location-item ${selectedLocationId === location.id ? "active" : ""}`}
                  disabled={!available}
                  onClick={() => {
                    setSelectedLocationId(location.id);
                    if (!visitedLocation) {
                      run({ type: "VisitLocation", locationId: location.id }, `${location.name} 조사를 시작합니다.`);
                    }
                  }}
                >
                  <span className="location-index">0{index + 1}</span>
                  <span><strong>{location.name}</strong><small>{visitedLocation ? "조사 가능" : available ? "미방문" : "잠김"}</small></span>
                  <span className={`location-dot ${visitedLocation ? "done" : ""}`} />
                </button>
              );
            })}
          </aside>

          <div className="scene-workspace">
            <div className="panel action-panel">
              <div className="panel-heading">
                <div><p className="panel-label">조사 행동</p><h2>무엇을 확인할까?</h2></div>
                <span>{actions.filter((action) => state.performedActionIds.includes(action.id)).length}/{actions.length}</span>
              </div>
              <div className="action-grid">
                {actions.map((action) => {
                  const done = state.performedActionIds.includes(action.id);
                  const available =
                    state.visitedLocationIds.includes(action.locationId) &&
                    conditionMet(state, action.requires);
                  const reveals = definition.evidence.filter(
                    (item) => item.discoveryActionId === action.id,
                  ).length;
                  return (
                    <article key={action.id} className={`action-card ${done ? "acquired" : ""} ${!available ? "locked" : ""}`}>
                      <div className="card-icon"><Glyph name={available ? "scene" : "lock"} /></div>
                      <div className="card-copy">
                        <h3>{action.label}</h3><p>{action.description}</p>
                        <small>{done ? "조사 완료" : available ? `관련 자료 ${reveals}건` : "추가 단서 필요"}</small>
                      </div>
                      <button
                        type="button"
                        className="icon-button"
                        disabled={done || !available}
                        aria-label={`${action.label} 실행`}
                        onClick={() => run({ type: "PerformAction", actionId: action.id }, `${action.label}: 새 자료를 확인했습니다.`)}
                      >{done ? "✓" : "→"}</button>
                    </article>
                  );
                })}
              </div>
            </div>

            <div className="panel evidence-panel">
              <div className="panel-heading">
                <div><p className="panel-label">증거 보관함</p><h2>발견된 자료</h2></div>
                <span className="chain-label">CHAIN OF CUSTODY</span>
              </div>
              <div className="evidence-grid">
                {evidence.map((item, index) => {
                  const discovered = state.discoveredEvidenceIds.includes(item.id);
                  const collectedEvidence = state.collectedEvidenceIds.includes(item.id);
                  const analysis = definition.analyses.find((entry) => entry.evidenceId === item.id);
                  const analyzedEvidence = analysis
                    ? state.completedAnalysisIds.includes(analysis.id)
                    : false;
                  const canAnalyze = Boolean(
                    analysis && collectedEvidence && conditionMet(state, analysis.requires),
                  );
                  return (
                    <article key={item.id} className={`evidence-card ${collectedEvidence ? "acquired" : ""} ${!discovered ? "locked" : ""}`}>
                      <div className="evidence-number">E-{String(index + 1).padStart(2, "0")}</div>
                      <div className="evidence-icon"><Glyph name={discovered ? "evidence" : "lock"} /></div>
                      <h3>{discovered ? item.name : "미확인 자료"}</h3>
                      <p>{discovered ? item.description : "현장 조사를 진행하면 확인할 수 있습니다."}</p>
                      <div className="evidence-footer">
                        <span>{analyzedEvidence ? "분석 완료" : collectedEvidence ? "수집 완료" : discovered ? "발견" : "잠김"}</span>
                        {discovered && !collectedEvidence && (
                          <button type="button" onClick={() => run({ type: "CollectEvidence", evidenceId: item.id }, `${item.name}을 증거 보관함에 등록했습니다.`)}>수집</button>
                        )}
                        {collectedEvidence && analysis && !analyzedEvidence && (
                          <button type="button" disabled={!canAnalyze} onClick={() => run({ type: "AnalyzeEvidence", analysisId: analysis.id }, `${analysis.label}을 완료했습니다.`)}>분석</button>
                        )}
                        {analyzedEvidence && <b aria-label="완료">✓</b>}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  };

  const renderInterview = () => {
    const suspects = definition.persons.filter((person) => person.role === "suspect");
    const topicIds = Array.from(
      new Set(
        definition.interviewRules
          .filter((rule) => rule.personId === selectedPersonId)
          .map((rule) => rule.topicId),
      ),
    );
    const statements = state.obtainedStatementIds
      .map((id) => compiledCase.indexes.statements.get(id))
      .filter((statement) => statement?.personId === selectedPersonId);
    const latestStatement = statements.at(-1);
    return (
      <section className="webtoon-stage interview-episode">
        <header className="scene-header comic-section-header">
          <div><p className="eyebrow">CHAPTER 03, 진술 {state.obtainedStatementIds.length}/{definition.statements.length}</p><h1>용의자 심문</h1><p className="scene-subtitle">대사를 읽고 질문을 선택하세요. 흔들리는 진술은 다음 컷에서 모순이 됩니다.</p></div>
          <div className="scene-actions"><button className="button ghost" type="button" onClick={() => changeView("board")}>추리 보드로 →</button></div>
        </header>
        <div className="interview-layout">
          <aside className="person-list panel">
            <p className="panel-label">조사 대상</p>
            {suspects.map((person, index) => {
              const count = state.obtainedStatementIds.filter(
                (id) => compiledCase.indexes.statements.get(id)?.personId === person.id,
              ).length;
              return (
                <button type="button" key={person.id} className={`person-card ${selectedPersonId === person.id ? "active" : ""}`} onClick={() => setSelectedPersonId(person.id)}>
                  <span className="portrait-placeholder">{person.name.slice(0, 1)}</span>
                  <span><small>용의자 0{index + 1}</small><strong>{person.name}</strong><em>{person.description.split(".")[0]}</em></span>
                  <b>{count}</b>
                </button>
              );
            })}
          </aside>
          <div className="interview-room panel comic-interview-room">
            <div className="toon-panel interrogation-cut">
              <div className="suspect-figure" aria-label={`${selectedPerson?.name ?? "용의자"} 실루엣`}>
                <span>{selectedPerson?.name.slice(0, 1)}</span>
              </div>
              <div className="suspect-caption">
                <small>용의자, 진술 중</small>
                <strong>{selectedPerson?.name}</strong>
                <p>{selectedPerson?.description.split(".")[0]}</p>
              </div>
              <div className="speech-bubble suspect-bubble">
                <p>{latestStatement?.text ?? "무엇이든 물어보세요. 숨길 것은 없습니다."}</p>
              </div>
              <Image className="interview-detective" src="/characters/lead-detective-interviewing.png" alt="진술을 듣는 탐정" width={320} height={320} loading="eager" />
              <span className="recording"><i /> REC 00:{String(statements.length * 7 + 12).padStart(2, "0")}</span>
              <span className="panel-number light">04</span>
            </div>
            <div className="dialogue-stack">
              {statements.length === 0 ? (
                <div className="empty-dialogue"><Glyph name="interview" /><p>아직 기록된 진술이 없습니다.<br />아래 질문 주제부터 선택하세요.</p></div>
              ) : (
                statements.slice(-3).map((statement, index) => statement && (
                  <article className="dialogue-card" key={statement.id}>
                    <span className="quote-mark">“</span><p>{statement.text}</p>
                    <footer><span>{selectedPerson?.name}</span><time>진술 #{String(statements.length - Math.min(3, statements.length) + index + 1).padStart(2, "0")}</time></footer>
                  </article>
                ))
              )}
            </div>
            <div className="topic-drawer">
              <div className="panel-heading"><div><p className="panel-label">질문 카드</p><h3>확인할 주제</h3></div><span>{topicIds.length}개</span></div>
              <div className="topic-grid">
                {topicIds.map((topicId) => {
                  const topic = compiledCase.indexes.topics.get(topicId);
                  const rules = definition.interviewRules.filter((rule) => rule.personId === selectedPersonId && rule.topicId === topicId);
                  const obtainedTopic = rules.some((rule) => state.obtainedStatementIds.includes(rule.statementId));
                  const matchedRule = [...rules]
                    .filter((rule) => conditionMet(state, rule.requires))
                    .sort((left, right) => right.priority - left.priority)[0];
                  const hasNewResponse = obtainedTopic && Boolean(
                    matchedRule && !state.obtainedStatementIds.includes(matchedRule.statementId),
                  );
                  return (
                    <button
                      type="button"
                      key={topicId}
                      className={hasNewResponse ? "reask-ready" : obtainedTopic ? "asked" : ""}
                      title={hasNewResponse ? "새 증거를 바탕으로 다시 물을 수 있습니다." : undefined}
                      onClick={() => run(
                        { type: "AskQuestion", personId: selectedPersonId, topicId },
                        hasNewResponse
                          ? `${topic?.label ?? "질문"}: 진술이 바뀌었습니다.`
                          : obtainedTopic
                            ? "진술을 다시 확인했습니다."
                            : `${topic?.label ?? "질문"}에 관한 진술을 확보했습니다.`,
                      )}
                    >
                      <span>{hasNewResponse ? "!" : obtainedTopic ? "✓" : "+"}</span>{topic?.label ?? topicId}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <aside className="statement-ledger panel">
            <p className="panel-label">진술 분석</p><h3>확보된 명제</h3>
            {statements.map((statement) => statement && (
              <div className="ledger-entry" key={statement.id}><span>{statement.content.kind === "claim" ? (statement.content.polarity === "affirm" ? "주장" : "부인") : "회피"}</span><p>{statement.text}</p></div>
            ))}
            {statements.length === 0 && <p className="muted">질문을 시작하면 진술이 이곳에 정리됩니다.</p>}
          </aside>
        </div>
      </section>
    );
  };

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
            <select value={activeCaseId} onChange={(event) => changeCase(event.target.value)}>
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
        <section className="storage-state" role="status" aria-live="polite">
          <p className="eyebrow">LOCAL SAVE, VERIFYING</p>
          <h1>저장된 조사 기록을 확인하고 있습니다.</h1>
          <p>검증이 끝나기 전에는 빈 사건 상태를 저장하지 않습니다.</p>
        </section>
      ) : persistenceStatus === "invalid" ? (
        <section className="storage-state storage-recovery" role="alert">
          <p className="eyebrow">LOCAL SAVE, RECOVERY REQUIRED</p>
          <h1>이 사건의 저장 기록을 읽을 수 없습니다.</h1>
          <p>
            손상되었거나 현재 사건 리비전과 맞지 않는 기록은 자동으로 덮어쓰지
            않습니다. 다시 확인하거나 이 사건 기록만 삭제한 뒤 처음부터 시작할 수
            있습니다.
          </p>
          <small>{persistenceError?.code ?? "INVALID_SAVE_DATA"}</small>
          <div className="storage-actions">
            <button className="button ghost" type="button" onClick={persistence.retry}>
              다시 확인
            </button>
            <button className="button danger" type="button" onClick={resetCurrentCase}>
              기록 삭제 후 처음부터
            </button>
          </div>
          <p className="storage-hint">다른 사건은 상단 사건 선택기에서 열 수 있습니다.</p>
        </section>
      ) : persistenceStatus === "conflict" ? (
        <section className="storage-state storage-conflict" role="alert">
          <p className="eyebrow">LOCAL SAVE, CONFLICT</p>
          <h1>다른 탭에서 이 사건의 조사 기록이 바뀌었습니다.</h1>
          <p>
            현재 탭은 자동 저장을 멈췄습니다. 다른 탭의 기록을 불러오거나 현재 탭의
            기록으로 명시적으로 덮어쓸 수 있습니다.
          </p>
          {persistenceError && <small>{persistenceError.code}</small>}
          <div className="storage-actions">
            <button
              className="button ghost"
              type="button"
              disabled={!persistence.canLoadOtherTab}
              onClick={persistence.loadOtherTab}
            >
              다른 탭 기록 불러오기
            </button>
            <button
              className="button danger"
              type="button"
              onClick={persistence.overwriteWithCurrentTab}
            >
              현재 탭 기록 덮어쓰기
            </button>
          </div>
          <p className="storage-hint">
            충돌을 해결하기 전에는 이 탭에서 사건을 전환하지 않습니다.
          </p>
        </section>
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
      {state.accusationResult &&
        !resetDialogOpen &&
        persistenceStatus !== "restoring" &&
        persistenceStatus !== "invalid" &&
        persistenceStatus !== "conflict" && (
        <div className="result-modal" role="dialog" aria-modal="true" aria-labelledby="result-title">
          <div className={`result-card ${state.accusationResult.solved ? "solved" : "failed"}`}>
            <p className="eyebrow">CASE CLOSED, 판정 완료</p>
            <div className="result-seal">{state.accusationResult.solved ? "✓" : "×"}</div>
            <h2 id="result-title">{state.accusationResult.tier === "solved-complete" ? "완전 입증" : state.accusationResult.solved ? "사건 해결" : state.accusationResult.tier === "weak-case" ? "입증 부족" : "잘못된 고발"}</h2>
            <p>{state.accusationResult.solved ? "모든 핵심 연결이 확보되었습니다. 고발 내용과 제출 근거가 사건의 진상을 입증합니다." : "지목과 근거 사이에 아직 설명되지 않은 틈이 있습니다."}</p>
            <div className="score-ring"><strong>{state.accusationResult.score}</strong><span>/ {state.accusationResult.maxScore}</span></div>
            <div className="result-stats"><span>범인 <b>{state.accusationResult.correctSlots.suspect ? "✓" : "×"}</b></span><span>수단 <b>{state.accusationResult.correctSlots.method ? "✓" : "×"}</b></span><span>시각 <b>{state.accusationResult.correctSlots.time ? "✓" : "×"}</b></span><span>동기 <b>{state.accusationResult.correctSlots.motive ? "✓" : "×"}</b></span></div>
            <button className="button primary" type="button" onClick={(event) => previewActive ? jumpToPreview("accusation") : openResetDialog(event)}>{previewActive ? "보고서 프리뷰로 돌아가기" : "사건 다시 시작"}</button>
          </div>
        </div>
      )}
      {resetDialogOpen && !previewMode && (
        <div className="result-modal reset-confirmation" role="dialog" aria-modal="true" aria-labelledby="reset-title" aria-describedby="reset-description">
          <div className="result-card">
            <p className="eyebrow">RESET LOCAL PROGRESS</p>
            <h2 id="reset-title">이 사건을 처음부터 시작할까요?</h2>
            <p id="reset-description">
              <strong>{definition.meta.title}</strong>의 이 브라우저 저장 기록만 삭제합니다.
              다른 사건의 진행 기록은 유지됩니다.
            </p>
            <div className="reset-actions">
              <button className="button ghost" type="button" autoFocus onClick={closeResetDialog}>
                취소
              </button>
              <button className="button danger" type="button" onClick={resetCurrentCase}>
                기록 삭제 후 처음부터
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
