import {
  deepStrictEqual,
  equal,
  fail,
  match,
  ok as assertOk,
  throws,
} from "node:assert/strict";
import { describe, test } from "node:test";

import {
  createInitialState,
  decide,
  execute,
  MAX_COMMAND_ID_LENGTH,
  replay,
} from "../src/engine.js";
import {
  createInvestigationSnapshot,
  INVESTIGATION_REPLAY_SEMANTICS_VERSION,
  INVESTIGATION_STORAGE_SCHEMA_VERSION,
  MAX_INVESTIGATION_SNAPSHOT_EVENTS,
  parseInvestigationSnapshot,
  restoreInvestigationSnapshot,
} from "../src/index.js";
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

function solveExpectedAccusation(compiled: CompiledCase): InvestigationState {
  let state = exhaustReachableCommands(compiled);
  const supportRefs: SupportRef[] = [];
  const seen = new Set<string>();
  const add = (reference: SupportRef): void => {
    const key = `${reference.kind}:${reference.id}`;
    if (!seen.has(key)) {
      assertOk(supportAcquired(state, reference));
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
      assertOk(alternative);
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

  state = executeOk(compiled, state, {
    type: "SubmitAccusation",
    commandId: "snapshot-solved-accusation",
    submission: {
      ...compiled.definition.adjudication.expected,
      supportRefs,
    },
  }).state;
  return state;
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

  test("commands, replay, and snapshot parsing share one command id policy", () => {
    const compiled = compiledFixture();
    const initial = createInitialState(compiled);

    for (const commandId of ["", "   ", "x".repeat(MAX_COMMAND_ID_LENGTH + 1)]) {
      const command: InvestigationCommand = {
        type: "VisitLocation",
        commandId,
        locationId: "loc_records",
      };
      for (const result of [
        decide(compiled, initial, command),
        execute(compiled, initial, command),
      ]) {
        equal(result.ok, false);
        if (result.ok) fail("an invalid command id must be rejected");
        equal(result.error.code, "INVALID_COMMAND_ID");
      }

      const event: DomainEvent = {
        type: "LocationVisited",
        commandId,
        caseId: initial.caseId,
        caseRevision: initial.caseRevision,
        locationId: "loc_records",
      };
      const replayResult = replay(compiled, [event]);
      equal(replayResult.ok, false);
      if (replayResult.ok) fail("replay must reject an invalid command id");
      equal(replayResult.error.code, "INVALID_COMMAND_ID");

      const parseResult = parseInvestigationSnapshot({
        storageSchemaVersion: INVESTIGATION_STORAGE_SCHEMA_VERSION,
        replaySemanticsVersion: INVESTIGATION_REPLAY_SEMANTICS_VERSION,
        caseId: initial.caseId,
        caseRevision: initial.caseRevision,
        events: [event],
      });
      equal(parseResult.ok, false);
      if (parseResult.ok) fail("snapshot parsing must reject an invalid command id");
      equal(parseResult.error.code, "INVALID_COMMAND_ID");
    }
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

  test("a solved JSON snapshot round-trip covers every event payload", () => {
    const compiled = compiledFixture();
    const state = solveExpectedAccusation(compiled);
    const snapshot = createInvestigationSnapshot(state);
    const jsonInput: unknown = JSON.parse(JSON.stringify(snapshot));

    const eventTypes = new Set(state.events.map((event) => event.type));
    deepStrictEqual(
      [...eventTypes].sort(),
      [
        "AccusationEvaluated",
        "AccusationSubmitted",
        "ActionPerformed",
        "AnalysisCompleted",
        "ContradictionIdentified",
        "EvidenceCollected",
        "EvidenceDiscovered",
        "FindingLearned",
        "LocationVisited",
        "PersonConfronted",
        "QuestionAsked",
        "StatementObtained",
      ].sort(),
    );

    equal(
      snapshot.storageSchemaVersion,
      INVESTIGATION_STORAGE_SCHEMA_VERSION,
    );
    equal(
      snapshot.replaySemanticsVersion,
      INVESTIGATION_REPLAY_SEMANTICS_VERSION,
    );
    deepStrictEqual(
      unwrap(parseInvestigationSnapshot(jsonInput), "parse snapshot"),
      snapshot,
    );
    deepStrictEqual(
      unwrap(
        restoreInvestigationSnapshot(compiled, jsonInput),
        "restore snapshot",
      ),
      state,
    );
  });

  test("snapshot restore rejects old and future schema versions", () => {
    const compiled = compiledFixture();
    const snapshot = createInvestigationSnapshot(createInitialState(compiled));

    for (const storageSchemaVersion of [0, 2]) {
      const result = restoreInvestigationSnapshot(compiled, {
        ...snapshot,
        storageSchemaVersion,
      });
      equal(result.ok, false);
      if (result.ok) {
        fail(`storage schema version ${storageSchemaVersion} must be rejected`);
      }
      equal(result.error.code, "UNSUPPORTED_SAVE_VERSION");
      equal(
        result.error.details.savedStorageSchemaVersion,
        storageSchemaVersion,
      );
    }
  });

  test("snapshot restore fails closed for unsupported replay semantics", () => {
    const compiled = compiledFixture();
    const snapshot = createInvestigationSnapshot(createInitialState(compiled));

    for (const replaySemanticsVersion of [0, 2]) {
      const result = restoreInvestigationSnapshot(compiled, {
        ...snapshot,
        replaySemanticsVersion,
      });
      equal(result.ok, false);
      if (result.ok) fail("unsupported replay semantics must be rejected");
      equal(result.error.code, "UNSUPPORTED_REPLAY_VERSION");
      equal(
        result.error.details.savedReplaySemanticsVersion,
        replaySemanticsVersion,
      );
    }
  });

  test("snapshot restore rejects malformed JSON shapes without throwing", () => {
    const compiled = compiledFixture();
    const snapshot = createInvestigationSnapshot(createInitialState(compiled));
    const malformedInputs: unknown[] = [
      null,
      [],
      {},
      { ...snapshot, storageSchemaVersion: "1" },
      { ...snapshot, caseRevision: 0 },
      { ...snapshot, events: {} },
      { ...snapshot, events: [null] },
      { ...snapshot, unexpected: true },
      {
        ...snapshot,
        events: [
          {
            type: "UnknownEvent",
            commandId: "unknown-event",
            caseId: snapshot.caseId,
            caseRevision: snapshot.caseRevision,
          },
        ],
      },
    ];

    for (const input of malformedInputs) {
      const result = restoreInvestigationSnapshot(compiled, input);
      equal(result.ok, false);
      if (result.ok) fail("malformed snapshot must be rejected");
      equal(result.error.code, "INVALID_SAVE_DATA");
    }

    const hostile = Object.defineProperty({}, "storageSchemaVersion", {
      get(): never {
        throw new Error("unreadable property");
      },
    });
    const hostileResult = restoreInvestigationSnapshot(compiled, hostile);
    equal(hostileResult.ok, false);
    if (hostileResult.ok) fail("unreadable snapshot must be rejected");
    equal(hostileResult.error.code, "INVALID_SAVE_DATA");
  });

  test("snapshot parsing enforces the event limit before replay", () => {
    const compiled = compiledFixture();
    const state = executeOk(compiled, createInitialState(compiled), {
      type: "VisitLocation",
      commandId: "oversized-seed",
      locationId: "loc_records",
    }).state;
    const snapshot = createInvestigationSnapshot(state);
    const firstEvent = snapshot.events[0];
    assertOk(firstEvent);
    const oversizedEvents = Array.from(
      { length: MAX_INVESTIGATION_SNAPSHOT_EVENTS + 1 },
      () => structuredClone(firstEvent),
    );

    const parsed = parseInvestigationSnapshot({
      ...snapshot,
      events: oversizedEvents,
    });
    equal(parsed.ok, false);
    if (parsed.ok) fail("an oversized snapshot must not parse");
    equal(parsed.error.code, "INVALID_SAVE_DATA");
    equal(
      parsed.error.details.maximumEvents,
      MAX_INVESTIGATION_SNAPSHOT_EVENTS,
    );

    throws(
      () => createInvestigationSnapshot({ ...state, events: oversizedEvents }),
      RangeError,
    );
  });

  test("snapshot parsing validates every event payload and rejects unknown keys", () => {
    const compiled = compiledFixture();
    const snapshot = createInvestigationSnapshot(solveExpectedAccusation(compiled));
    const requiredPayloadKey: Record<DomainEvent["type"], string> = {
      LocationVisited: "locationId",
      ActionPerformed: "actionId",
      EvidenceDiscovered: "evidenceId",
      EvidenceCollected: "evidenceId",
      AnalysisCompleted: "analysisId",
      FindingLearned: "findingId",
      QuestionAsked: "matchedRuleId",
      StatementObtained: "statementId",
      ContradictionIdentified: "contradictionId",
      PersonConfronted: "personId",
      AccusationSubmitted: "submission",
      AccusationEvaluated: "result",
    };

    for (const [type, payloadKey] of Object.entries(requiredPayloadKey)) {
      const candidate = structuredClone(snapshot) as unknown as {
        events: Array<Record<string, unknown>>;
      };
      const event = candidate.events.find((entry) => entry.type === type);
      assertOk(event, `fixture must contain ${type}`);
      delete event[payloadKey];
      const result = parseInvestigationSnapshot(candidate);
      equal(result.ok, false, `${type} accepted a missing ${payloadKey}`);
      if (result.ok) fail(`${type} payload must be exact`);
      equal(result.error.code, "INVALID_SAVE_DATA");
    }

    const extraEventKey = structuredClone(snapshot) as unknown as {
      events: Array<Record<string, unknown>>;
    };
    const firstEvent = extraEventKey.events[0];
    assertOk(firstEvent);
    firstEvent.unexpected = true;
    const extraEventResult = parseInvestigationSnapshot(extraEventKey);
    equal(extraEventResult.ok, false);
    if (extraEventResult.ok) fail("unknown event keys must be rejected");
    equal(extraEventResult.error.code, "INVALID_SAVE_DATA");

    const nested = structuredClone(snapshot);
    const submitted = nested.events.find(
      (event) => event.type === "AccusationSubmitted",
    );
    const evaluated = nested.events.find(
      (event) => event.type === "AccusationEvaluated",
    );
    assertOk(submitted?.type === "AccusationSubmitted");
    assertOk(evaluated?.type === "AccusationEvaluated");
    const firstReference = submitted.submission.supportRefs[0];
    assertOk(firstReference);
    (firstReference as SupportRef & { unexpected?: boolean }).unexpected = true;
    const nestedSupportResult = parseInvestigationSnapshot(nested);
    equal(nestedSupportResult.ok, false);
    if (nestedSupportResult.ok) fail("unknown support-ref keys must be rejected");
    equal(nestedSupportResult.error.code, "INVALID_SAVE_DATA");

    const nestedResult = structuredClone(snapshot);
    const nestedEvaluation = nestedResult.events.find(
      (event) => event.type === "AccusationEvaluated",
    );
    assertOk(nestedEvaluation?.type === "AccusationEvaluated");
    (
      nestedEvaluation.result.correctSlots as typeof nestedEvaluation.result.correctSlots & {
        unexpected?: boolean;
      }
    ).unexpected = true;
    const nestedResultParse = parseInvestigationSnapshot(nestedResult);
    equal(nestedResultParse.ok, false);
    if (nestedResultParse.ok) fail("unknown result keys must be rejected");
    equal(nestedResultParse.error.code, "INVALID_SAVE_DATA");
  });

  test("created and parsed snapshots do not alias caller-owned event objects", () => {
    const compiled = compiledFixture();
    const state = solveExpectedAccusation(compiled);
    const originalState = structuredClone(state);
    const snapshot = createInvestigationSnapshot(state);
    const snapshotSubmission = snapshot.events.find(
      (event) => event.type === "AccusationSubmitted",
    );
    assertOk(snapshotSubmission?.type === "AccusationSubmitted");
    snapshotSubmission.submission.suspectId = "mutated-snapshot-suspect";
    const snapshotReference = snapshotSubmission.submission.supportRefs[0];
    assertOk(snapshotReference);
    snapshotReference.id = "mutated-snapshot-reference";
    deepStrictEqual(state, originalState);

    const raw = JSON.parse(JSON.stringify(createInvestigationSnapshot(state))) as {
      events: DomainEvent[];
    };
    const parsed = unwrap(parseInvestigationSnapshot(raw), "parse detached snapshot");
    const rawSubmission = raw.events.find(
      (event) => event.type === "AccusationSubmitted",
    );
    const parsedSubmission = parsed.events.find(
      (event) => event.type === "AccusationSubmitted",
    );
    assertOk(rawSubmission?.type === "AccusationSubmitted");
    assertOk(parsedSubmission?.type === "AccusationSubmitted");
    const parsedSuspectId = parsedSubmission.submission.suspectId;
    rawSubmission.submission.suspectId = "mutated-input-suspect";
    equal(parsedSubmission.submission.suspectId, parsedSuspectId);
  });

  test("snapshot restore binds both its envelope and events to one case revision", () => {
    const compiled = compiledFixture();
    const initial = createInitialState(compiled);
    const snapshot = createInvestigationSnapshot(initial);

    for (const input of [
      { ...snapshot, caseId: "case_elsewhere" },
      { ...snapshot, caseRevision: snapshot.caseRevision + 1 },
    ]) {
      const result = restoreInvestigationSnapshot(compiled, input);
      equal(result.ok, false);
      if (result.ok) fail("a snapshot for another case revision must be rejected");
      equal(result.error.code, "CASE_MISMATCH");
    }

    const state = executeOk(compiled, initial, {
      type: "VisitLocation",
      commandId: "mismatched-event-visit",
      locationId: "loc_records",
    }).state;
    const eventMismatch = JSON.parse(
      JSON.stringify(createInvestigationSnapshot(state)),
    ) as { events: DomainEvent[] };
    const firstEvent = eventMismatch.events[0];
    assertOk(firstEvent);
    firstEvent.caseRevision += 1;

    const eventResult = restoreInvestigationSnapshot(compiled, eventMismatch);
    equal(eventResult.ok, false);
    if (eventResult.ok) fail("event metadata must match its snapshot envelope");
    equal(eventResult.error.code, "CASE_MISMATCH");
  });

  test("snapshot restore rejects injected and malformed event payloads", () => {
    const compiled = compiledFixture();
    const state = executeOk(compiled, createInitialState(compiled), {
      type: "VisitLocation",
      commandId: "tampered-snapshot-visit",
      locationId: "loc_records",
    }).state;
    const tampered = JSON.parse(
      JSON.stringify(createInvestigationSnapshot(state)),
    ) as {
      caseId: string;
      caseRevision: number;
      events: DomainEvent[];
    };
    const firstEvent = tampered.events[0];
    const firstFinding = compiled.definition.findings[0];
    assertOk(firstEvent);
    assertOk(firstFinding);
    tampered.events.push({
      type: "FindingLearned",
      commandId: firstEvent.commandId,
      caseId: tampered.caseId,
      caseRevision: tampered.caseRevision,
      findingId: firstFinding.id,
    });

    const tamperedResult = restoreInvestigationSnapshot(compiled, tampered);
    equal(tamperedResult.ok, false);
    if (tamperedResult.ok) fail("an injected derived event must be rejected");
    equal(tamperedResult.error.code, "INVALID_EVENT_STREAM");

    const malformedSubmission = {
      storageSchemaVersion: INVESTIGATION_STORAGE_SCHEMA_VERSION,
      replaySemanticsVersion: INVESTIGATION_REPLAY_SEMANTICS_VERSION,
      caseId: compiled.definition.meta.id,
      caseRevision: compiled.definition.meta.revision,
      events: [
        {
          type: "AccusationSubmitted",
          commandId: "malformed-snapshot-accusation",
          caseId: compiled.definition.meta.id,
          caseRevision: compiled.definition.meta.revision,
          submission: null,
        },
      ],
    };
    const malformedResult = restoreInvestigationSnapshot(
      compiled,
      malformedSubmission,
    );
    equal(malformedResult.ok, false);
    if (malformedResult.ok) fail("malformed accusation payload must be rejected");
    equal(malformedResult.error.code, "INVALID_SAVE_DATA");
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
