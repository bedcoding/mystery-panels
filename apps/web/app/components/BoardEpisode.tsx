"use client";

import type {
  CompiledCase,
  InvestigationState,
} from "@mystery-panels/domain";
import { investigationFactLabel } from "./investigation-fact-label";

export interface BoardEpisodeProps {
  compiledCase: CompiledCase;
  state: InvestigationState;
  onOpenAccusation: () => void;
  onIdentifyContradiction: (
    contradictionId: string,
    contradictionLabel: string,
  ) => void;
  onConfrontPerson: (personId: string, contradictionId: string) => void;
}

export function BoardEpisode({
  compiledCase,
  state,
  onOpenAccusation,
  onIdentifyContradiction,
  onConfrontPerson,
}: BoardEpisodeProps) {
  const definition = compiledCase.definition;
  const coreContradictions = definition.contradictions.filter(
    (item) => item.materiality === "core",
  );
  const peripheralContradictions = definition.contradictions.filter(
    (item) => item.materiality === "peripheral",
  );

  return (
    <section>
      <header className="scene-header">
        <div>
          <p className="eyebrow">
            추리 보드, 모순 {state.identifiedContradictionIds.length}/
            {definition.contradictions.length}
          </p>
          <h1>진술과 기록을 연결하라</h1>
          <p className="scene-subtitle">
            양쪽 출처가 모두 확보된 연결만 모순으로 확정할 수 있습니다.
          </p>
        </div>
        <div className="scene-actions">
          <button
            className="button ghost"
            type="button"
            onClick={onOpenAccusation}
          >
            최종 고발로 →
          </button>
        </div>
      </header>
      <div className="board-summary panel">
        <div>
          <span>핵심 모순</span>
          <strong>
            {
              coreContradictions.filter((item) =>
                state.identifiedContradictionIds.includes(item.id),
              ).length
            }
            <small>/{coreContradictions.length}</small>
          </strong>
        </div>
        <div>
          <span>주변 진술</span>
          <strong>
            {
              peripheralContradictions.filter((item) =>
                state.identifiedContradictionIds.includes(item.id),
              ).length
            }
            <small>/{peripheralContradictions.length}</small>
          </strong>
        </div>
        <p>
          <i /> 거짓말의 수가 아니라 <b>범행 시간대와의 연결</b>을 보세요.
        </p>
      </div>
      <div className="board-grid">
        {definition.contradictions.map((contradiction, index) => {
          const sourcesReady = contradiction.sourceRefs.every((reference) =>
            reference.kind === "finding"
              ? state.learnedFindingIds.includes(reference.id)
              : state.obtainedStatementIds.includes(reference.id),
          );
          const identified = state.identifiedContradictionIds.includes(
            contradiction.id,
          );
          const confronted = state.confrontations.some(
            (entry) => entry.contradictionId === contradiction.id,
          );
          return (
            <article
              key={contradiction.id}
              className={`contradiction-card ${contradiction.materiality} ${identified ? "identified" : ""} ${!sourcesReady ? "locked" : ""}`}
            >
              <header>
                <span className="contradiction-index">
                  C-{String(index + 1).padStart(2, "0")}
                </span>
                <span className="materiality">
                  {contradiction.materiality === "core" ? "핵심" : "주변"}
                </span>
                {contradiction.overlapsCrimeWindow && (
                  <span className="crime-window">범행 시간</span>
                )}
              </header>
              <h2>
                {sourcesReady || identified
                  ? contradiction.label
                  : "미확인 연결"}
              </h2>
              <p>
                {sourcesReady || identified
                  ? contradiction.description
                  : "연결에 필요한 진술 또는 조사 결과가 부족합니다."}
              </p>
              <div className="source-list">
                {contradiction.sourceRefs.map((reference) => {
                  const acquired =
                    reference.kind === "finding"
                      ? state.learnedFindingIds.includes(reference.id)
                      : state.obtainedStatementIds.includes(reference.id);
                  return (
                    <div
                      key={`${reference.kind}:${reference.id}`}
                      className={acquired ? "acquired" : "missing"}
                    >
                      <span>{acquired ? "✓" : "?"}</span>
                      <p>
                        {acquired
                          ? investigationFactLabel(compiledCase, reference)
                          : "아직 확보하지 못한 출처"}
                      </p>
                    </div>
                  );
                })}
              </div>
              <footer>
                {!identified ? (
                  <button
                    type="button"
                    className="button primary small"
                    disabled={!sourcesReady}
                    onClick={() =>
                      onIdentifyContradiction(
                        contradiction.id,
                        contradiction.label,
                      )
                    }
                  >
                    모순 확정
                  </button>
                ) : contradiction.confrontation && !confronted ? (
                  <button
                    type="button"
                    className="button danger small"
                    onClick={() =>
                      onConfrontPerson(
                        contradiction.confrontation?.personId ?? "",
                        contradiction.id,
                      )
                    }
                  >
                    당사자 추궁
                  </button>
                ) : (
                  <span className="resolved-mark">
                    {confronted ? "추궁 완료" : "연결 완료"} ✓
                  </span>
                )}
              </footer>
            </article>
          );
        })}
      </div>
    </section>
  );
}
