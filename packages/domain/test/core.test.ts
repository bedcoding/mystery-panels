import {
  deepStrictEqual,
  equal,
  fail,
  match,
  ok as assertOk,
} from "node:assert/strict";
import { describe, test } from "node:test";

import {
  createInitialState,
  decide,
  execute,
  replay,
} from "../src/engine.js";
import { caseLibrary } from "../src/case-library.js";
import { closedArchiveCase } from "../src/sample-case.js";
import { compileCase, validateCase } from "../src/validator.js";
import type {
  CompiledCase,
  DomainError,
  DomainEvent,
  ExecutionResult,
  InvestigationCommand,
  InvestigationState,
  Result,
  SupportRef,
} from "../src/types.js";

function unwrap<T>(
  result: Result<T, DomainError>,
  context: string,
): T {
  if (!result.ok) {
    fail(`${context}: ${result.error.code} ${result.error.message}`);
  }
  return result.value;
}

function compiledFixture(): CompiledCase {
  const result = compileCase(closedArchiveCase);
  if (!result.ok) {
    fail(
      `closedArchiveCase must compile:\n${result.issues
        .map((issue) => `${issue.code} ${issue.path}: ${issue.message}`)
        .join("\n")}`,
    );
  }
  return result.value;
}

function executeOk(
  compiled: CompiledCase,
  state: InvestigationState,
  command: InvestigationCommand,
): ExecutionResult {
  return unwrap(execute(compiled, state, command), command.type);
}

function supportAcquired(
  state: InvestigationState,
  reference: SupportRef,
): boolean {
  switch (reference.kind) {
    case "finding":
      return state.learnedFindingIds.includes(reference.id);
    case "statement":
      return state.obtainedStatementIds.includes(reference.id);
    case "contradiction":
      return state.identifiedContradictionIds.includes(reference.id);
  }
}

function stateProgressKey(state: InvestigationState): string {
  return JSON.stringify({
    visited: state.visitedLocationIds,
    actions: state.performedActionIds,
    discovered: state.discoveredEvidenceIds,
    collected: state.collectedEvidenceIds,
    analyses: state.completedAnalysisIds,
    findings: state.learnedFindingIds,
    statements: state.obtainedStatementIds,
    contradictions: state.identifiedContradictionIds,
    confrontations: state.confrontations,
  });
}

/**
 * Exhausts every currently legal authored action. This is deliberately a
 * deterministic, non-AI walkthrough: the fixture must remain solvable through
 * the same public commands available to a player.
 */
function exhaustReachableCommands(compiled: CompiledCase): InvestigationState {
  let state = createInitialState(compiled);
  let commandSequence = 0;
  const nextCommandId = (prefix: string): string =>
    `walkthrough-${prefix}-${++commandSequence}`;

  const attempt = (command: InvestigationCommand): void => {
    const result = execute(compiled, state, command);
    if (result.ok && !result.value.duplicate) state = result.value.state;
  };

  for (let pass = 0; pass < 50; pass += 1) {
    const before = stateProgressKey(state);

    for (const location of compiled.definition.locations) {
      if (!state.visitedLocationIds.includes(location.id)) {
        attempt({
          type: "VisitLocation",
          commandId: nextCommandId("visit"),
          locationId: location.id,
        });
      }
    }

    for (const action of compiled.definition.actions) {
      if (!state.performedActionIds.includes(action.id)) {
        attempt({
          type: "PerformAction",
          commandId: nextCommandId("action"),
          actionId: action.id,
        });
      }
    }

    for (const evidence of compiled.definition.evidence) {
      if (!state.collectedEvidenceIds.includes(evidence.id)) {
        attempt({
          type: "CollectEvidence",
          commandId: nextCommandId("collect"),
          evidenceId: evidence.id,
        });
      }
    }

    for (const analysis of compiled.definition.analyses) {
      if (!state.completedAnalysisIds.includes(analysis.id)) {
        attempt({
          type: "AnalyzeEvidence",
          commandId: nextCommandId("analyze"),
          analysisId: analysis.id,
        });
      }
    }

    for (const person of compiled.definition.persons) {
      for (const topic of compiled.definition.topics) {
        const command: InvestigationCommand = {
          type: "AskQuestion",
          commandId: nextCommandId("question"),
          personId: person.id,
          topicId: topic.id,
        };
        const decision = decide(compiled, state, command);
        const obtainsNewStatement =
          decision.ok &&
          decision.value.some(
            (event) =>
              event.type === "StatementObtained" &&
              !state.obtainedStatementIds.includes(event.statementId),
          );
        if (obtainsNewStatement) attempt(command);
      }
    }

    for (const contradiction of compiled.definition.contradictions) {
      if (!state.identifiedContradictionIds.includes(contradiction.id)) {
        attempt({
          type: "IdentifyContradiction",
          commandId: nextCommandId("contradiction"),
          contradictionId: contradiction.id,
        });
      }
      if (
        contradiction.confrontation &&
        state.identifiedContradictionIds.includes(contradiction.id) &&
        !state.confrontations.some(
          (entry) =>
            entry.personId === contradiction.confrontation?.personId &&
            entry.contradictionId === contradiction.id,
        )
      ) {
        attempt({
          type: "ConfrontPerson",
          commandId: nextCommandId("confront"),
          personId: contradiction.confrontation.personId,
          contradictionId: contradiction.id,
        });
      }
    }

    if (stateProgressKey(state) === before) return state;
  }

  fail("closedArchiveCase walkthrough did not reach a fixed point");
}

describe("mystery panels domain core", () => {
  test("the 12 generated drafts compile, expose authored proof, and score their expected answers", () => {
    equal(caseLibrary.length, 12);

    for (const entry of caseLibrary) {
      const compilation = compileCase(entry.definition);
      if (!compilation.ok) {
        fail(
          `${entry.id} must compile:\n${compilation.issues
            .map((issue) => `${issue.code} ${issue.path}: ${issue.message}`)
            .join("\n")}`,
        );
      }

      const compiled = compilation.value;
      let state = exhaustReachableCommands(compiled);
      const supportRefs: SupportRef[] = compiled.definition.adjudication.proofGroups.flatMap(
        (group) => [...group.allOf, ...group.anyOf.slice(0, 1)],
      );
      equal(
        supportRefs.length,
        3,
        `${entry.id} should fit the authored three-card accusation limit`,
      );
      for (const reference of supportRefs) {
        assertOk(
          supportAcquired(state, reference),
          `${entry.id} walkthrough missed ${reference.kind}:${reference.id}`,
        );
      }

      state = executeOk(compiled, state, {
        type: "SubmitAccusation",
        commandId: `bulk-${entry.id}-accusation`,
        submission: {
          ...compiled.definition.adjudication.expected,
          supportRefs,
        },
      }).state;

      equal(state.status, "solved", `${entry.id} did not solve`);
      equal(state.accusationResult?.score, 100, `${entry.id} did not score 100`);
      equal(state.accusationResult?.tier, "solved-complete");
    }
  });

  test("an analyzed clue unlocks a higher-priority second interview response", () => {
    const firstEntry = caseLibrary[0];
    assertOk(firstEntry);
    const compilation = compileCase(firstEntry.definition);
    if (!compilation.ok) fail(JSON.stringify(compilation.issues, null, 2));
    const compiled = compilation.value;
    let state = createInitialState(compiled);

    state = executeOk(compiled, state, {
      type: "AskQuestion",
      commandId: "branch-initial-question",
      personId: "suspect_1",
      topicId: "topic_bell_gap",
    }).state;
    assertOk(state.obtainedStatementIds.includes("st_bell_gap"));
    equal(state.obtainedStatementIds.includes("st_bell_gap_pressed"), false);

    for (const [commandId, locationId] of [
      ["branch-visit-entry", "loc_1"],
      ["branch-visit-bell", "loc_2"],
    ] as const) {
      state = executeOk(compiled, state, {
        type: "VisitLocation",
        commandId,
        locationId,
      }).state;
    }
    state = executeOk(compiled, state, {
      type: "PerformAction",
      commandId: "branch-find-log",
      actionId: "act_bell_gap",
    }).state;
    state = executeOk(compiled, state, {
      type: "CollectEvidence",
      commandId: "branch-collect-log",
      evidenceId: "ev_bell_gap",
    }).state;
    state = executeOk(compiled, state, {
      type: "AnalyzeEvidence",
      commandId: "branch-analyze-log",
      analysisId: "an_bell_gap",
    }).state;
    state = executeOk(compiled, state, {
      type: "AskQuestion",
      commandId: "branch-second-question",
      personId: "suspect_1",
      topicId: "topic_bell_gap",
    }).state;

    assertOk(state.obtainedStatementIds.includes("st_bell_gap_pressed"));
    const initial = compiled.indexes.statements.get("st_bell_gap");
    const pressed = compiled.indexes.statements.get("st_bell_gap_pressed");
    assertOk(initial?.content.kind === "claim");
    assertOk(pressed?.content.kind === "claim");
    equal(initial.content.polarity, "deny");
    equal(pressed.content.polarity, "affirm");
  });

  test("evidence follows visit -> action -> discovery -> collection -> analysis lifecycle", () => {
    const compiled = compiledFixture();
    const evidence = compiled.indexes.evidence.get("ev_time_window");
    const analysis = compiled.indexes.analyses.get("an_time_window");
    assertOk(evidence);
    assertOk(analysis);

    let state = createInitialState(compiled);
    equal(state.status, "investigating");
    deepStrictEqual(state.events, []);

    let execution = executeOk(compiled, state, {
      type: "VisitLocation",
      commandId: "lifecycle-visit",
      locationId: evidence.locationId,
    });
    state = execution.state;
    deepStrictEqual(execution.events.map((event) => event.type), [
      "LocationVisited",
    ]);

    execution = executeOk(compiled, state, {
      type: "PerformAction",
      commandId: "lifecycle-action",
      actionId: evidence.discoveryActionId,
    });
    state = execution.state;
    assertOk(state.performedActionIds.includes(evidence.discoveryActionId));
    assertOk(state.discoveredEvidenceIds.includes(evidence.id));

    execution = executeOk(compiled, state, {
      type: "CollectEvidence",
      commandId: "lifecycle-collect",
      evidenceId: evidence.id,
    });
    state = execution.state;
    assertOk(state.collectedEvidenceIds.includes(evidence.id));

    execution = executeOk(compiled, state, {
      type: "AnalyzeEvidence",
      commandId: "lifecycle-analyze",
      analysisId: analysis.id,
    });
    state = execution.state;
    assertOk(state.completedAnalysisIds.includes(analysis.id));

    const analysisFindingIds = compiled.definition.findings
      .filter(
        (finding) =>
          finding.source.kind === "analysis" &&
          finding.source.analysisId === analysis.id,
      )
      .map((finding) => finding.id);
    assertOk(analysisFindingIds.length > 0, "fixture should reveal an analysis finding");
    for (const findingId of analysisFindingIds) {
      assertOk(state.learnedFindingIds.includes(findingId));
    }
  });

  test("a rejected command is atomic and does not consume its command id", () => {
    const compiled = compiledFixture();
    const state = createInitialState(compiled);
    const snapshot = structuredClone(state);
    const result = execute(compiled, state, {
      type: "PerformAction",
      commandId: "atomic-failure",
      actionId: "act_scene_report",
    });

    equal(result.ok, false);
    if (result.ok) fail("action before visiting its location must fail");
    equal(result.error.code, "INVALID_LIFECYCLE");
    deepStrictEqual(state, snapshot);
    equal(state.processedCommandIds.includes("atomic-failure"), false);
  });

  test("repeating a successful command id is idempotent", () => {
    const compiled = compiledFixture();
    const command: InvestigationCommand = {
      type: "VisitLocation",
      commandId: "same-command",
      locationId: "loc_records",
    };
    const first = executeOk(compiled, createInitialState(compiled), command);
    const snapshot = structuredClone(first.state);
    const duplicate = executeOk(compiled, first.state, command);

    equal(first.duplicate, false);
    equal(duplicate.duplicate, true);
    deepStrictEqual(duplicate.events, []);
    deepStrictEqual(duplicate.state, snapshot);
    equal(
      duplicate.state.processedCommandIds.filter((id) => id === command.commandId)
        .length,
      1,
    );
  });

  test("event replay exactly reconstructs an investigation state", () => {
    const compiled = compiledFixture();
    const evidence = compiled.indexes.evidence.get("ev_time_window");
    const analysis = compiled.indexes.analyses.get("an_time_window");
    assertOk(evidence);
    assertOk(analysis);

    let state = createInitialState(compiled);
    for (const command of [
      {
        type: "VisitLocation",
        commandId: "replay-visit",
        locationId: evidence.locationId,
      },
      {
        type: "PerformAction",
        commandId: "replay-action",
        actionId: evidence.discoveryActionId,
      },
      {
        type: "CollectEvidence",
        commandId: "replay-collect",
        evidenceId: evidence.id,
      },
      {
        type: "AnalyzeEvidence",
        commandId: "replay-analyze",
        analysisId: analysis.id,
      },
    ] satisfies InvestigationCommand[]) {
      state = executeOk(compiled, state, command).state;
    }

    const serializedEvents = JSON.parse(JSON.stringify(state.events)) as DomainEvent[];
    const replayed = unwrap(replay(compiled, serializedEvents), "replay");
    deepStrictEqual(replayed, state);
  });

  test("event replay rejects events recorded for another case", () => {
    const compiled = compiledFixture();
    const source = executeOk(compiled, createInitialState(compiled), {
      type: "VisitLocation",
      commandId: "cross-case-visit",
      locationId: "loc_records",
    });
    const otherEntry = caseLibrary[0];
    assertOk(otherEntry);
    const otherCompilation = compileCase(otherEntry.definition);
    if (!otherCompilation.ok) fail(JSON.stringify(otherCompilation.issues, null, 2));

    const result = replay(otherCompilation.value, source.events);

    equal(result.ok, false);
    if (result.ok) fail("another case's events must not replay");
    equal(result.error.code, "CASE_MISMATCH");
    equal(result.error.details.eventCaseId, compiled.definition.meta.id);
    equal(
      result.error.details.definitionCaseId,
      otherCompilation.value.definition.meta.id,
    );
  });

  test("event replay rejects an event that names an unknown entity", () => {
    const compiled = compiledFixture();
    const result = replay(compiled, [
      {
        type: "LocationVisited",
        caseId: compiled.definition.meta.id,
        caseRevision: compiled.definition.meta.revision,
        commandId: "unknown-location",
        locationId: "loc_does_not_exist",
      },
    ]);

    equal(result.ok, false);
    if (result.ok) fail("an unknown replay entity must fail");
    equal(result.error.code, "UNKNOWN_ENTITY");
  });

  test("event replay enforces authored lifecycle order", () => {
    const compiled = compiledFixture();
    const result = replay(compiled, [
      {
        type: "ActionPerformed",
        caseId: compiled.definition.meta.id,
        caseRevision: compiled.definition.meta.revision,
        commandId: "action-before-visit",
        actionId: "act_scene_report",
      },
    ]);

    equal(result.ok, false);
    if (result.ok) fail("an action before its location visit must fail replay");
    equal(result.error.code, "INVALID_LIFECYCLE");
  });

  test("event replay rejects a standalone AccusationEvaluated event", () => {
    const compiled = compiledFixture();
    const result = replay(compiled, [
      {
        type: "AccusationEvaluated",
        caseId: compiled.definition.meta.id,
        caseRevision: compiled.definition.meta.revision,
        commandId: "standalone-evaluation",
        result: {
          score: 999,
          maxScore: 100,
          tier: "solved-complete",
          solved: true,
          correctSlots: {
            suspect: true,
            method: true,
            time: true,
            motive: true,
          },
          satisfiedProofGroupIds: [],
          missingRequiredProofGroupIds: [],
        },
      },
    ]);

    equal(result.ok, false);
    if (result.ok) fail("an evaluation without its submitted command must fail");
    equal(result.error.code, "INVALID_EVENT_STREAM");
  });

  test("event replay rejects a malformed submitted accusation without throwing", () => {
    const compiled = compiledFixture();
    const malformed = {
      type: "AccusationSubmitted",
      caseId: compiled.definition.meta.id,
      caseRevision: compiled.definition.meta.revision,
      commandId: "malformed-submission",
      submission: null,
    } as unknown as DomainEvent;

    const result = replay(compiled, [malformed]);

    equal(result.ok, false);
    if (result.ok) fail("a malformed submitted accusation must fail replay");
    equal(result.error.code, "INVALID_EVENT_STREAM");
  });

  test("event replay rejects an unknown FindingLearned event", () => {
    const compiled = compiledFixture();
    let state = createInitialState(compiled);
    state = executeOk(compiled, state, {
      type: "VisitLocation",
      commandId: "unknown-finding-visit",
      locationId: "loc_records",
    }).state;
    state = executeOk(compiled, state, {
      type: "PerformAction",
      commandId: "unknown-finding-action",
      actionId: "act_scene_report",
    }).state;
    const events = structuredClone(state.events);
    events.push({
      type: "FindingLearned",
      caseId: compiled.definition.meta.id,
      caseRevision: compiled.definition.meta.revision,
      commandId: "unknown-finding-action",
      findingId: "finding_does_not_exist",
    });

    const result = replay(compiled, events);

    equal(result.ok, false);
    if (result.ok) fail("an unauthored derived finding must fail replay");
    equal(result.error.code, "INVALID_EVENT_STREAM");
  });

  test("event replay recomputes and rejects a forged accusation result", () => {
    const compiled = compiledFixture();
    const execution = executeOk(compiled, createInitialState(compiled), {
      type: "SubmitAccusation",
      commandId: "forged-evaluation",
      submission: {
        ...compiled.definition.adjudication.expected,
        supportRefs: [],
      },
    });
    const events = structuredClone(execution.events);
    const evaluated = events.find(
      (event) => event.type === "AccusationEvaluated",
    );
    assertOk(evaluated?.type === "AccusationEvaluated");
    evaluated.result.score = 999;
    evaluated.result.solved = true;
    evaluated.result.tier = "solved-complete";

    const result = replay(compiled, events);

    equal(result.ok, false);
    if (result.ok) fail("a forged accusation result must fail replay");
    equal(result.error.code, "INVALID_EVENT_STREAM");
    equal(result.error.details.commandId, "forged-evaluation");
  });

  test("interview rules expose only an authored person/topic pairing", () => {
    const compiled = compiledFixture();
    const state = createInitialState(compiled);
    const blocked = execute(compiled, state, {
      type: "AskQuestion",
      commandId: "interview-blocked",
      personId: "sus_mira",
      topicId: "topic_lab_work",
    });

    equal(blocked.ok, false);
    if (blocked.ok) fail("an unauthored person/topic pair must not invent a reply");
    equal(blocked.error.code, "NO_INTERVIEW_RESPONSE");
    deepStrictEqual(state.obtainedStatementIds, []);

    const allowed = executeOk(compiled, state, {
      type: "AskQuestion",
      commandId: "interview-allowed",
      personId: "sus_mira",
      topicId: "topic_whereabouts",
    });
    assertOk(allowed.state.obtainedStatementIds.includes("st_mira_01"));
    assertOk(
      allowed.events.some(
        (event) =>
          event.type === "QuestionAsked" &&
          event.personId === "sus_mira" &&
          event.topicId === "topic_whereabouts" &&
          event.matchedRuleId !== null,
      ),
    );
  });

  test("a contradiction cannot be identified before all authored sources are acquired", () => {
    const compiled = compiledFixture();
    const contradictionId = "cx_mira_presence";
    const result = execute(compiled, createInitialState(compiled), {
      type: "IdentifyContradiction",
      commandId: "missing-contradiction-sources",
      contradictionId,
    });

    equal(result.ok, false);
    if (result.ok) fail("an unsupported contradiction must fail");
    equal(result.error.code, "CONTRADICTION_SOURCES_MISSING");
    equal(result.error.details.contradictionId, contradictionId);
  });

  test("an accusation cannot cite proof the player has not acquired", () => {
    const compiled = compiledFixture();
    const proof = compiled.definition.adjudication.proofGroups
      .flatMap((group) => [...group.allOf, ...group.anyOf])[0];
    assertOk(proof, "fixture needs at least one authored proof reference");

    const result = execute(compiled, createInitialState(compiled), {
      type: "SubmitAccusation",
      commandId: "unacquired-proof",
      submission: {
        ...compiled.definition.adjudication.expected,
        supportRefs: [proof],
      },
    });

    equal(result.ok, false);
    if (result.ok) fail("unacquired accusation proof must fail");
    equal(result.error.code, "SUPPORT_NOT_ACQUIRED");
    deepStrictEqual(result.error.details.reference, proof);
  });

  test("exhausting reachable commands supplies the authored proof for the expected accusation", () => {
    const compiled = compiledFixture();
    let state = exhaustReachableCommands(compiled);
    const supportRefs: SupportRef[] = [];
    const seen = new Set<string>();
    const add = (reference: SupportRef): void => {
      const key = `${reference.kind}:${reference.id}`;
      if (!seen.has(key)) {
        assertOk(
          supportAcquired(state, reference),
          `walkthrough did not acquire required support ${key}`,
        );
        seen.add(key);
        supportRefs.push(reference);
      }
    };

    const groups = [...compiled.definition.adjudication.proofGroups].sort(
      (left, right) => Number(right.required) - Number(left.required),
    );
    for (const group of groups) {
      const candidate: SupportRef[] = [...group.allOf];
      if (group.anyOf.length > 0) {
        const alternative = group.anyOf.find((reference) =>
          supportAcquired(state, reference),
        );
        assertOk(alternative, `no acquired alternative for proof group ${group.id}`);
        candidate.push(alternative);
      }
      const newCount = candidate.filter(
        (reference) => !seen.has(`${reference.kind}:${reference.id}`),
      ).length;
      if (
        supportRefs.length + newCount <=
        compiled.definition.accusationForm.maxSupportRefs
      ) {
        for (const reference of candidate) add(reference);
      } else if (group.required) {
        fail(`required proof group ${group.id} exceeds maxSupportRefs`);
      }
    }

    const accusation = executeOk(compiled, state, {
      type: "SubmitAccusation",
      commandId: "correct-accusation",
      submission: {
        ...compiled.definition.adjudication.expected,
        supportRefs,
      },
    });
    state = accusation.state;

    equal(state.status, "solved");
    assertOk(state.accusationResult?.solved);
    equal(state.accusationResult?.score, 100);
    equal(state.accusationResult?.tier, "solved-complete");
    deepStrictEqual(state.accusationResult?.missingRequiredProofGroupIds, []);
    deepStrictEqual(state.accusationResult?.correctSlots, {
      suspect: true,
      method: true,
      time: true,
      motive: true,
    });
  });

  test("validator and compiler reject a dangling evidence location reference", () => {
    const broken = structuredClone(closedArchiveCase);
    const firstEvidence = broken.evidence[0];
    assertOk(firstEvidence);
    firstEvidence.locationId = "loc_does_not_exist";

    const issues = validateCase(broken);
    const dangling = issues.find(
      (issue) =>
        issue.severity === "error" &&
        issue.code === "DANGLING_REFERENCE" &&
        issue.path.includes("locationId"),
    );
    assertOk(dangling, JSON.stringify(issues, null, 2));
    match(dangling.path, /^evidence\[\d+\]\.locationId$/);

    const compilation = compileCase(broken);
    equal(compilation.ok, false);
  });
});
