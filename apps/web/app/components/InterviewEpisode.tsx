"use client";

import Image from "next/image";
import {
  type CompiledCase,
  type InvestigationState,
} from "@mystery-panels/domain";
import { buildInterviewTopicViewModels } from "../../lib/investigation-view-model";
import type { CaseVisualSet } from "../../lib/case-visuals";
import { InvestigationGlyph } from "./InvestigationGlyph";

export interface InterviewEpisodeProps {
  compiledCase: CompiledCase;
  state: InvestigationState;
  selectedPersonId: string;
  visuals?: CaseVisualSet | undefined;
  onSelectPerson: (personId: string) => void;
  onOpenBoard: () => void;
  onAskQuestion: (
    personId: string,
    topicId: string,
    successMessage: string,
  ) => void;
}

export function InterviewEpisode({
  compiledCase,
  state,
  selectedPersonId,
  visuals,
  onSelectPerson,
  onOpenBoard,
  onAskQuestion,
}: InterviewEpisodeProps) {
  const definition = compiledCase.definition;
  const selectedPerson = compiledCase.indexes.persons.get(selectedPersonId);
  const suspects = definition.persons.filter((person) => person.role === "suspect");
  const topics = buildInterviewTopicViewModels(
    compiledCase,
    state,
    selectedPersonId,
  );
  const statements = state.obtainedStatementIds
    .map((id) => compiledCase.indexes.statements.get(id))
    .filter((statement) => statement?.personId === selectedPersonId);
  const latestStatement = statements.at(-1);
  const selectedPersonVisual = visuals?.suspects[selectedPersonId];

  return (
    <section className="webtoon-stage interview-episode">
      <header className="scene-header comic-section-header">
        <div>
          <p className="eyebrow">
            CHAPTER 03, 진술 {state.obtainedStatementIds.length}/
            {definition.statements.length}
          </p>
          <h1>용의자 심문</h1>
          <p className="scene-subtitle">
            대사를 읽고 질문을 선택하세요. 흔들리는 진술은 다음 컷에서 모순이
            됩니다.
          </p>
        </div>
        <div className="scene-actions">
          <button className="button ghost" type="button" onClick={onOpenBoard}>
            추리 보드로 →
          </button>
        </div>
      </header>
      <div className="interview-layout">
        <aside className="person-list panel">
          <p className="panel-label">조사 대상</p>
          {suspects.map((person, index) => {
            const personVisual = visuals?.suspects[person.id];
            const count = state.obtainedStatementIds.filter(
              (id) => compiledCase.indexes.statements.get(id)?.personId === person.id,
            ).length;
            return (
              <button
                type="button"
                key={person.id}
                className={`person-card ${selectedPersonId === person.id ? "active" : ""}`}
                aria-pressed={selectedPersonId === person.id}
                onClick={() => onSelectPerson(person.id)}
              >
                <span
                  className={`portrait-placeholder ${personVisual ? "with-person-visual" : ""}`}
                >
                  {personVisual ? (
                    <Image
                      className="person-portrait"
                      src={personVisual.src}
                      alt=""
                      fill
                      sizes="44px"
                    />
                  ) : (
                    person.name.slice(0, 1)
                  )}
                </span>
                <span>
                  <small>용의자 0{index + 1}</small>
                  <strong>{person.name}</strong>
                  <em>{person.description.split(".")[0]}</em>
                </span>
                <b>{count}</b>
              </button>
            );
          })}
        </aside>
        <div className="interview-room panel comic-interview-room">
          <div className="toon-panel interrogation-cut">
            <div
              className={`suspect-figure ${selectedPersonVisual ? "with-person-visual" : ""}`}
              role="img"
              aria-label={
                selectedPersonVisual?.alt ??
                `${selectedPerson?.name ?? "용의자"} 실루엣`
              }
            >
              {selectedPersonVisual ? (
                <Image
                  className="suspect-portrait"
                  src={selectedPersonVisual.src}
                  alt=""
                  fill
                  sizes="(max-width: 620px) 130px, 156px"
                />
              ) : (
                <span>{selectedPerson?.name.slice(0, 1)}</span>
              )}
            </div>
            <div className="suspect-caption">
              <small>용의자, 진술 중</small>
              <strong>{selectedPerson?.name}</strong>
              <p>{selectedPerson?.description.split(".")[0]}</p>
            </div>
            <div className="speech-bubble suspect-bubble">
              <p>{latestStatement?.text ?? "무엇이든 물어보세요. 숨길 것은 없습니다."}</p>
            </div>
            <Image
              className="interview-detective"
              src="/characters/lead-detective-listening.png"
              alt="진술을 듣는 탐정"
              width={320}
              height={320}
              loading="eager"
            />
            <span className="recording">
              <i /> REC 00:{String(statements.length * 7 + 12).padStart(2, "0")}
            </span>
            <span className="panel-number light">04</span>
          </div>
          <div className="dialogue-stack">
            {statements.length === 0 ? (
              <div className="empty-dialogue">
                <InvestigationGlyph name="interview" />
                <p>
                  아직 기록된 진술이 없습니다.
                  <br />
                  아래 질문 주제부터 선택하세요.
                </p>
              </div>
            ) : (
              statements.slice(-3).map(
                (statement, index) =>
                  statement && (
                    <article className="dialogue-card" key={statement.id}>
                      <span className="quote-mark">“</span>
                      <p>{statement.text}</p>
                      <footer>
                        <span>{selectedPerson?.name}</span>
                        <time>
                          진술 #
                          {String(
                            statements.length -
                              Math.min(3, statements.length) +
                              index +
                              1,
                          ).padStart(2, "0")}
                        </time>
                      </footer>
                    </article>
                  ),
              )
            )}
          </div>
          <div className="topic-drawer">
            <div className="panel-heading">
              <div>
                <p className="panel-label">질문 카드</p>
                <h3>확인할 주제</h3>
              </div>
              <span>{topics.length}개</span>
            </div>
            <div className="topic-grid">
              {topics.map((topic) => {
                return (
                  <button
                    type="button"
                    key={topic.topicId}
                    className={
                      topic.hasNewResponse
                        ? "reask-ready"
                        : topic.obtained
                          ? "asked"
                          : ""
                    }
                    title={
                      topic.hasNewResponse
                        ? "새 증거를 바탕으로 다시 물을 수 있습니다."
                        : undefined
                    }
                    onClick={() =>
                      onAskQuestion(
                        selectedPersonId,
                        topic.topicId,
                        topic.successMessage,
                      )
                    }
                  >
                    <span>
                      {topic.hasNewResponse ? "!" : topic.obtained ? "✓" : "+"}
                    </span>
                    {topic.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <aside className="statement-ledger panel">
          <p className="panel-label">진술 분석</p>
          <h3>확보된 명제</h3>
          {statements.map(
            (statement) =>
              statement && (
                <div className="ledger-entry" key={statement.id}>
                  <span>
                    {statement.content.kind === "claim"
                      ? statement.content.polarity === "affirm"
                        ? "주장"
                        : "부인"
                      : "회피"}
                  </span>
                  <p>{statement.text}</p>
                </div>
              ),
          )}
          {statements.length === 0 && (
            <p className="muted">질문을 시작하면 진술이 이곳에 정리됩니다.</p>
          )}
        </aside>
      </div>
    </section>
  );
}
