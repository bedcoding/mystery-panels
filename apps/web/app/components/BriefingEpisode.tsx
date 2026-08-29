"use client";

import Image from "next/image";
import type { CaseDefinition, CaseLibraryEntry } from "@mystery-panels/domain";
import type { CaseVisualSet } from "../../lib/case-visuals";

export interface BriefingEpisodeProps {
  definition: CaseDefinition;
  episodeNumber: string;
  activeCaseId: string;
  cases: readonly CaseLibraryEntry[];
  visuals?: CaseVisualSet | undefined;
  onStart: () => void;
  onOpenCase: (caseId: string) => void;
}

export function BriefingEpisode({
  definition,
  episodeNumber,
  activeCaseId,
  cases,
  visuals,
  onStart,
  onOpenCase,
}: BriefingEpisodeProps) {
  const entryLocationVisual =
    visuals?.locations[definition.entryLocationIds[0] ?? ""];

  return (
    <section className="webtoon-stage briefing-episode" aria-labelledby="briefing-title">
      <div className="episode-heading">
        <div>
          <p className="eyebrow">INTERACTIVE MYSTERY TOON</p>
          <span>EP. {episodeNumber}</span>
        </div>
        <p>
          실제 사건의 수사 구조를 참고해
          <br />
          허구로 재구성한 미스터리입니다.
        </p>
      </div>

      <div
        className={`toon-panel opening-panel ${visuals ? "with-case-visual" : ""}`}
      >
        {visuals && (
          <Image
            className="case-briefing-art"
            src={visuals.briefing.src}
            alt={visuals.briefing.alt}
            fill
            sizes="(max-width: 860px) 100vw, 68vw"
            style={{ objectPosition: visuals.briefing.objectPosition }}
            priority
          />
        )}
        <div className="halftone" aria-hidden="true" />
        <div className="opening-copy">
          <span className="chapter-slug">합성 허구 사건 파일</span>
          <h1 id="briefing-title">{definition.meta.title}</h1>
          <p>{definition.meta.summary}</p>
        </div>
        {!visuals && (
          <Image
            className="opening-duo"
            src="/characters/detective-duo-front.png"
            alt="사건 현장에 도착한 탐정과 조수"
            width={640}
            height={360}
            priority
          />
        )}
        <div className="speech-bubble opening-bubble">
          <strong>탐정</strong>
          <p>
            거짓말의 수가 아니라,
            <br />
            범행 시간과의 연결을 봐.
          </p>
        </div>
        <span className="panel-number">01</span>
      </div>

      <div className="toon-panel case-panel">
        <div className="case-copy">
          <p className="panel-caption">CASE FILE, EP. {episodeNumber}</p>
          <h2>
            세 사람의 진술과,
            <br />
            여섯 개의 독립 단서.
          </h2>
          <p>{definition.meta.briefing}</p>
          <div className="case-chips" aria-label="사건 핵심 정보">
            <span>
              <small>장소</small>
              {definition.locations.length}곳
            </span>
            <span>
              <small>단서</small>
              {definition.evidence.length}개
            </span>
            <span>
              <small>용의자</small>
              {definition.persons.filter((person) => person.role === "suspect").length}명
            </span>
          </div>
        </div>
        <div
          className={`record-room-art ${entryLocationVisual ? "with-case-visual" : ""}`}
          role="img"
          aria-label={entryLocationVisual?.alt ?? "잠긴 기록실 재구성도"}
        >
          {entryLocationVisual ? (
            <Image
              className="case-location-preview"
              src={entryLocationVisual.src}
              alt=""
              fill
              sizes="(max-width: 860px) 100vw, 32vw"
              style={{ objectPosition: entryLocationVisual.objectPosition }}
            />
          ) : (
            <>
              <span className="shelf shelf-one" />
              <span className="shelf shelf-two" />
              <span className="crime-door" />
              <span className="crime-table" />
              <span className="evidence-marker marker-one">A</span>
              <span className="evidence-marker marker-two">B</span>
              <span className="police-tape">
                DO NOT CROSS, CASE {episodeNumber}, DO NOT CROSS
              </span>
            </>
          )}
        </div>
        <span className="panel-number light">02</span>
      </div>

      <div className="episode-cta">
        <div>
          <span>플레이테스트용 프로토타입</span>
          <strong>당신의 선택이 다음 컷을 연다</strong>
        </div>
        <button className="button primary comic-cta" type="button" onClick={onStart}>
          수사 시작 <span aria-hidden="true">→</span>
        </button>
      </div>

      <section className="season-library" aria-labelledby="season-library-title">
        <header>
          <div>
            <p className="eyebrow">SEASON 01, CASE LIBRARY</p>
            <h2 id="season-library-title">사건은 기다리지 않는다</h2>
          </div>
          <span>
            <strong>{cases.length}</strong> CASE DRAFTS, 개발 중
          </span>
        </header>
        <div className="season-case-grid">
          {cases.map((entry) => {
            const active = entry.id === activeCaseId;
            return (
              <button
                type="button"
                key={entry.id}
                className={`season-case-card ${active ? "active" : ""}`}
                aria-pressed={active}
                onClick={() => onOpenCase(entry.id)}
              >
                <span className="season-case-number">
                  EP.{String(entry.episode).padStart(3, "0")}
                </span>
                <strong>{entry.definition.meta.title}</strong>
                <p>{entry.mechanics[0]}</p>
                <small>
                  {active ? "현재 사건" : "사건 열기"}
                  <i>→</i>
                </small>
              </button>
            );
          })}
        </div>
        <footer>
          <span>하루 제한 없음</span>
          <p>
            원하는 순서로 플레이할 수 있으며, 모든 사건은 실제 인물을 재현하지
            않은 합성 허구입니다.
          </p>
        </footer>
      </section>
    </section>
  );
}
