"use client";

import Image from "next/image";
import {
  conditionMet,
  type CompiledCase,
  type InvestigationState,
} from "@mystery-panels/domain";
import type { CaseVisualSet } from "../../lib/case-visuals";
import { InvestigationGlyph } from "./InvestigationGlyph";

export interface SceneEpisodeProps {
  compiledCase: CompiledCase;
  state: InvestigationState;
  selectedLocationId: string;
  visuals?: CaseVisualSet | undefined;
  onSelectLocation: (locationId: string) => void;
  onOpenInterview: () => void;
  onPerformAction: (actionId: string, actionLabel: string) => void;
  onCollectEvidence: (evidenceId: string, evidenceName: string) => void;
  onAnalyzeEvidence: (analysisId: string, analysisLabel: string) => void;
}

export function SceneEpisode({
  compiledCase,
  state,
  selectedLocationId,
  visuals,
  onSelectLocation,
  onOpenInterview,
  onPerformAction,
  onCollectEvidence,
  onAnalyzeEvidence,
}: SceneEpisodeProps) {
  const definition = compiledCase.definition;
  const selectedLocation = compiledCase.indexes.locations.get(selectedLocationId);
  const locationVisual = visuals?.locations[selectedLocationId];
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
          <span className="status-pill">
            증거 {state.collectedEvidenceIds.length}/{definition.evidence.length}
          </span>
          <button className="button ghost" type="button" onClick={onOpenInterview}>
            심문실로 →
          </button>
        </div>
      </header>

      <div
        className={`toon-panel scene-opening-panel ${locationVisual ? "with-case-visual" : ""}`}
      >
        <div
          className={`scene-reconstruction ${locationVisual ? "with-case-visual" : ""}`}
          role="img"
          aria-label={locationVisual?.alt ?? "기록실 현장 재구성 컷"}
        >
          {locationVisual ? (
            <Image
              className="scene-location-art"
              src={locationVisual.src}
              alt=""
              fill
              sizes="(max-width: 860px) 100vw, 80vw"
              style={{ objectPosition: locationVisual.objectPosition }}
              loading="eager"
            />
          ) : (
            <>
              <span className="scene-window" />
              <span className="scene-shelf left" />
              <span className="scene-shelf right" />
              <span className="scene-table" />
              <span className="evidence-marker scene-a">A</span>
              <span className="evidence-marker scene-b">B</span>
            </>
          )}
        </div>
        <Image
          className="scene-detective"
          src="/characters/lead-detective-thinking.png"
          alt="턱에 손을 얹고 고민하는 탐정"
          width={320}
          height={372}
          loading="eager"
        />
        <div className="speech-bubble scene-bubble">
          <strong>탐정</strong>
          <p>
            보이는 것부터 믿지 마.
            <br />
            기록은 거짓말하지 않으니까.
          </p>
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
                onClick={() => onSelectLocation(location.id)}
              >
                <span className="location-index">0{index + 1}</span>
                <span>
                  <strong>{location.name}</strong>
                  <small>
                    {visitedLocation ? "조사 가능" : available ? "미방문" : "잠김"}
                  </small>
                </span>
                <span className={`location-dot ${visitedLocation ? "done" : ""}`} />
              </button>
            );
          })}
        </aside>

        <div className="scene-workspace">
          <div className="panel action-panel">
            <div className="panel-heading">
              <div>
                <p className="panel-label">조사 행동</p>
                <h2>무엇을 확인할까?</h2>
              </div>
              <span>
                {
                  actions.filter((action) =>
                    state.performedActionIds.includes(action.id),
                  ).length
                }
                /{actions.length}
              </span>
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
                  <article
                    key={action.id}
                    className={`action-card ${done ? "acquired" : ""} ${!available ? "locked" : ""}`}
                  >
                    <div className="card-icon">
                      <InvestigationGlyph name={available ? "scene" : "lock"} />
                    </div>
                    <div className="card-copy">
                      <h3>{action.label}</h3>
                      <p>{action.description}</p>
                      <small>
                        {done
                          ? "조사 완료"
                          : available
                            ? `관련 자료 ${reveals}건`
                            : "추가 단서 필요"}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="icon-button"
                      disabled={done || !available}
                      aria-label={`${action.label} 실행`}
                      onClick={() => onPerformAction(action.id, action.label)}
                    >
                      {done ? "✓" : "→"}
                    </button>
                  </article>
                );
              })}
            </div>
          </div>

          <div className="panel evidence-panel">
            <div className="panel-heading">
              <div>
                <p className="panel-label">증거 보관함</p>
                <h2>발견된 자료</h2>
              </div>
              <span className="chain-label">CHAIN OF CUSTODY</span>
            </div>
            <div className="evidence-grid">
              {evidence.map((item, index) => {
                const discovered = state.discoveredEvidenceIds.includes(item.id);
                const collectedEvidence = state.collectedEvidenceIds.includes(item.id);
                const analysis = definition.analyses.find(
                  (entry) => entry.evidenceId === item.id,
                );
                const analyzedEvidence = analysis
                  ? state.completedAnalysisIds.includes(analysis.id)
                  : false;
                const canAnalyze = Boolean(
                  analysis &&
                    collectedEvidence &&
                    conditionMet(state, analysis.requires),
                );
                return (
                  <article
                    key={item.id}
                    className={`evidence-card ${collectedEvidence ? "acquired" : ""} ${!discovered ? "locked" : ""}`}
                  >
                    <div className="evidence-number">
                      E-{String(index + 1).padStart(2, "0")}
                    </div>
                    <div className="evidence-icon">
                      <InvestigationGlyph name={discovered ? "evidence" : "lock"} />
                    </div>
                    <h3>{discovered ? item.name : "미확인 자료"}</h3>
                    <p>
                      {discovered
                        ? item.description
                        : "현장 조사를 진행하면 확인할 수 있습니다."}
                    </p>
                    <div className="evidence-footer">
                      <span>
                        {analyzedEvidence
                          ? "분석 완료"
                          : collectedEvidence
                            ? "수집 완료"
                            : discovered
                              ? "발견"
                              : "잠김"}
                      </span>
                      {discovered && !collectedEvidence && (
                        <button
                          type="button"
                          onClick={() => onCollectEvidence(item.id, item.name)}
                        >
                          수집
                        </button>
                      )}
                      {collectedEvidence && analysis && !analyzedEvidence && (
                        <button
                          type="button"
                          disabled={!canAnalyze}
                          onClick={() => onAnalyzeEvidence(analysis.id, analysis.label)}
                        >
                          분석
                        </button>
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
}
