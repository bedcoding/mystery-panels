"use client";

import type {
  AccusationOption,
  AccusationSubmission,
  CompiledCase,
  InvestigationState,
  SupportRef,
} from "@mystery-panels/domain";
import { investigationFactLabel } from "./investigation-fact-label";

export type AccusationDraft = Omit<AccusationSubmission, "supportRefs">;
export type AccusationField = keyof AccusationDraft;

export interface AccusationEpisodeProps {
  compiledCase: CompiledCase;
  state: InvestigationState;
  progress: number;
  accusation: AccusationDraft;
  supportRefs: SupportRef[];
  onSelectOption: (field: AccusationField, optionId: string) => void;
  onToggleSupport: (reference: SupportRef) => void;
  onSubmit: () => void;
}

function includesSupport(
  references: SupportRef[],
  candidate: SupportRef,
): boolean {
  return references.some(
    (reference) =>
      reference.kind === candidate.kind && reference.id === candidate.id,
  );
}

export function AccusationEpisode({
  compiledCase,
  state,
  progress,
  accusation,
  supportRefs,
  onSelectOption,
  onToggleSupport,
  onSubmit,
}: AccusationEpisodeProps) {
  const definition = compiledCase.definition;
  const suspects = definition.persons
    .filter((person) => person.role === "suspect")
    .map((person) => ({ id: person.id, label: person.name }));
  const supportCandidates: SupportRef[] = [
    ...state.identifiedContradictionIds.map((id) => ({
      kind: "contradiction" as const,
      id,
    })),
    ...state.learnedFindingIds.map((id) => ({
      kind: "finding" as const,
      id,
    })),
  ].filter(
    (reference, index, references) =>
      references.findIndex(
        (candidate) =>
          candidate.kind === reference.kind && candidate.id === reference.id,
      ) === index,
  );
  const canSubmit = Boolean(
    accusation.suspectId &&
      accusation.methodId &&
      accusation.timeId &&
      accusation.motiveId,
  );

  const supportAcquired = (reference: SupportRef): boolean => {
    if (reference.kind === "finding") {
      return state.learnedFindingIds.includes(reference.id);
    }
    if (reference.kind === "statement") {
      return state.obtainedStatementIds.includes(reference.id);
    }
    return state.identifiedContradictionIds.includes(reference.id);
  };

  const renderOptions = (
    label: string,
    field: AccusationField,
    options: AccusationOption[],
  ) => (
    <fieldset className="form-group">
      <legend>{label}</legend>
      <div className="option-grid">
        {options.map((option, index) => (
          <button
            type="button"
            key={option.id}
            className={`option-card ${accusation[field] === option.id ? "selected" : ""}`}
            onClick={() => onSelectOption(field, option.id)}
          >
            <span>{String.fromCharCode(65 + index)}</span>
            <strong>{option.label}</strong>
            <i>{accusation[field] === option.id ? "✓" : ""}</i>
          </button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <section>
      <header className="scene-header accusation-header">
        <div>
          <p className="eyebrow">FINAL REPORT, 제출 후 수정 불가</p>
          <h1>최종 고발</h1>
          <p className="scene-subtitle">
            범인, 수단, 시각, 동기를 선택하고 직접 확보한 근거로 논리를
            완성하세요.
          </p>
        </div>
        <div className="case-readiness">
          <span>사건 준비도</span>
          <strong>{progress}%</strong>
          <div>
            <i style={{ width: `${progress}%` }} />
          </div>
        </div>
      </header>
      <div className="accusation-layout">
        <div className="accusation-form panel">
          {renderOptions("01. 누구를 고발합니까?", "suspectId", suspects)}
          {renderOptions(
            "02. 범행 수단",
            "methodId",
            definition.accusationForm.methods,
          )}
          {renderOptions(
            "03. 범행 시각",
            "timeId",
            definition.accusationForm.times,
          )}
          {renderOptions(
            "04. 범행 동기",
            "motiveId",
            definition.accusationForm.motives,
          )}
        </div>
        <aside className="evidence-summary-panel panel">
          <div className="panel-heading">
            <div>
              <p className="panel-label">입증 자료</p>
              <h2>근거 선택</h2>
            </div>
            <span>
              {supportRefs.length}/{definition.accusationForm.maxSupportRefs}
            </span>
          </div>
          <p className="proof-help">
            고발 내용을 직접 뒷받침하는 조사 결과와 모순을 고르세요.
          </p>
          <div className="proof-list">
            {supportCandidates.map((reference) => {
              const selected = includesSupport(supportRefs, reference);
              return (
                <button
                  type="button"
                  key={`${reference.kind}:${reference.id}`}
                  className={`proof-card ${selected ? "selected" : ""}`}
                  disabled={!supportAcquired(reference)}
                  onClick={() => onToggleSupport(reference)}
                >
                  <span>
                    {reference.kind === "contradiction" ? "모순" : "결과"}
                  </span>
                  <p>{investigationFactLabel(compiledCase, reference)}</p>
                  <i>{selected ? "✓" : "+"}</i>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="button danger submit-accusation"
            disabled={!canSubmit || state.status !== "investigating"}
            onClick={onSubmit}
          >
            고발 보고서 제출 <span>→</span>
          </button>
          <small className="terminal-warning">
            제출하면 사건이 종결되며 답안을 수정할 수 없습니다.
          </small>
        </aside>
      </div>
    </section>
  );
}
