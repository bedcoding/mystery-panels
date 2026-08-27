import {
  deepStrictEqual,
  equal,
  notStrictEqual,
  ok,
} from "node:assert/strict";
import { describe, test } from "node:test";

import {
  compileCase,
  createInitialState,
} from "@mystery-panels/domain";
import { closedArchiveCase } from "@mystery-panels/domain/sample-case";

import {
  buildContradictionViewModels,
  buildInterviewTopicViewModels,
  buildSupportCandidates,
  calculateInvestigationProgress,
  includesSupport,
  isSupportAcquired,
  toggleSupportSelection,
} from "../.storage-test-dist/investigation-view-model.js";

function compiledFixture(definition = closedArchiveCase) {
  const result = compileCase(definition);
  equal(result.ok, true, "the sample case must compile");
  if (!result.ok) throw new Error("sample case did not compile");
  return result.value;
}

describe("investigation view models", () => {
  test("calculates progress from completed investigation milestones", () => {
    const compiled = compiledFixture();
    const state = createInitialState(compiled);

    equal(calculateInvestigationProgress(compiled.definition, state), 0);

    state.performedActionIds = compiled.definition.actions.map(({ id }) => id);
    state.collectedEvidenceIds = compiled.definition.evidence.map(({ id }) => id);
    state.completedAnalysisIds = compiled.definition.analyses.map(({ id }) => id);
    state.obtainedStatementIds = compiled.definition.statements.map(({ id }) => id);
    state.identifiedContradictionIds = compiled.definition.contradictions.map(
      ({ id }) => id,
    );
    equal(calculateInvestigationProgress(compiled.definition, state), 100);

    const emptyDefinition = {
      ...compiled.definition,
      actions: [],
      evidence: [],
      analyses: [],
      statements: [],
      contradictions: [],
    };
    equal(calculateInvestigationProgress(emptyDefinition, state), 0);
  });

  test("deduplicates acquired accusation support while preserving order", () => {
    const compiled = compiledFixture();
    const state = createInitialState(compiled);
    state.identifiedContradictionIds = ["cx_one", "cx_one", "cx_two"];
    state.learnedFindingIds = ["fd_one", "fd_one", "fd_two"];
    state.obtainedStatementIds = ["st_one"];

    deepStrictEqual(buildSupportCandidates(state), [
      { kind: "contradiction", id: "cx_one" },
      { kind: "contradiction", id: "cx_two" },
      { kind: "finding", id: "fd_one" },
      { kind: "finding", id: "fd_two" },
    ]);
    equal(
      isSupportAcquired(state, { kind: "contradiction", id: "cx_two" }),
      true,
    );
    equal(isSupportAcquired(state, { kind: "finding", id: "fd_two" }), true);
    equal(isSupportAcquired(state, { kind: "statement", id: "st_one" }), true);
    equal(isSupportAcquired(state, { kind: "finding", id: "fd_missing" }), false);
  });

  test("adds, removes, and caps accusation support selections", () => {
    const first = { kind: "finding", id: "fd_one" };
    const second = { kind: "contradiction", id: "cx_two" };
    const added = toggleSupportSelection([], first, 1);

    deepStrictEqual(added, { refs: [first], limitReached: false });
    equal(includesSupport(added.refs, first), true);

    const capped = toggleSupportSelection(added.refs, second, 1);
    deepStrictEqual(capped, { refs: [first], limitReached: true });
    notStrictEqual(capped.refs, added.refs);

    deepStrictEqual(toggleSupportSelection(added.refs, first, 1), {
      refs: [],
      limitReached: false,
    });
  });

  test("derives contradiction source, identification, and confrontation states", () => {
    const compiled = compiledFixture();
    const state = createInitialState(compiled);
    const contradiction = compiled.definition.contradictions[0];
    ok(contradiction);

    const locked = buildContradictionViewModels(compiled, state)[0];
    ok(locked);
    equal(locked.sourcesReady, false);
    equal(locked.identified, false);
    equal(locked.confronted, false);

    for (const reference of contradiction.sourceRefs) {
      if (reference.kind === "finding") {
        state.learnedFindingIds.push(reference.id);
      } else {
        state.obtainedStatementIds.push(reference.id);
      }
    }
    state.identifiedContradictionIds.push(contradiction.id);
    state.confrontations.push({
      personId: contradiction.confrontation?.personId ?? "suspect",
      contradictionId: contradiction.id,
    });

    const resolved = buildContradictionViewModels(compiled, state)[0];
    ok(resolved);
    equal(resolved.sourcesReady, true);
    equal(resolved.sources.every(({ acquired }) => acquired), true);
    equal(resolved.identified, true);
    equal(resolved.confronted, true);
  });

  test("marks an interview topic when acquired evidence unlocks a new response", () => {
    const definition = structuredClone(closedArchiveCase);
    definition.interviewRules.push({
      id: "ir_mira_whereabouts_reveal",
      personId: "sus_mira",
      topicId: "topic_whereabouts",
      statementId: "st_mira_admit_entry",
      priority: 20,
      requires: { kind: "learned-finding", findingId: "fd_key_mira" },
    });
    const compiled = compiledFixture(definition);
    const state = createInitialState(compiled);

    const initialTopic = buildInterviewTopicViewModels(
      compiled,
      state,
      "sus_mira",
    ).find(({ topicId }) => topicId === "topic_whereabouts");
    ok(initialTopic);
    equal(initialTopic.obtained, false);
    equal(initialTopic.hasNewResponse, false);

    state.obtainedStatementIds.push("st_mira_01");
    const repeatedTopic = buildInterviewTopicViewModels(
      compiled,
      state,
      "sus_mira",
    ).find(({ topicId }) => topicId === "topic_whereabouts");
    ok(repeatedTopic);
    equal(repeatedTopic.obtained, true);
    equal(repeatedTopic.hasNewResponse, false);
    equal(repeatedTopic.successMessage, "진술을 다시 확인했습니다.");

    state.learnedFindingIds.push("fd_key_mira");
    const unlockedTopic = buildInterviewTopicViewModels(
      compiled,
      state,
      "sus_mira",
    ).find(({ topicId }) => topicId === "topic_whereabouts");
    ok(unlockedTopic);
    equal(unlockedTopic.obtained, true);
    equal(unlockedTopic.hasNewResponse, true);
    equal(
      unlockedTopic.successMessage,
      "사건 전후 행적: 진술이 바뀌었습니다.",
    );
  });
});
