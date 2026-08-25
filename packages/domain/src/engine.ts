import { conditionMet } from "./conditions.js";
import type {
  AccusationResult,
  AccusationSubmission,
  CompiledCase,
  Contradiction,
  DomainError,
  DomainEvent,
  ExecutionResult,
  FindingSource,
  InvestigationCommand,
  InvestigationState,
  Result,
  SupportRef,
} from "./types.js";

function ok<T>(value: T): Result<T, DomainError> {
  return { ok: true, value };
}

function fail(
  code: DomainError["code"],
  message: string,
  details: Record<string, unknown> = {},
): Result<never, DomainError> {
  return { ok: false, error: { code, message, details } };
}

function addUnique<T>(items: readonly T[], item: T): T[] {
  return items.includes(item) ? [...items] : [...items, item];
}

function sameSupportRef(left: SupportRef, right: SupportRef): boolean {
  return left.kind === right.kind && left.id === right.id;
}

function supportKey(reference: SupportRef): string {
  return `${reference.kind}:${reference.id}`;
}

function findingSourceMatches(
  source: FindingSource,
  event: DomainEvent,
): boolean {
  switch (source.kind) {
    case "action":
      return event.type === "ActionPerformed" && source.actionId === event.actionId;
    case "collection":
      return (
        event.type === "EvidenceCollected" && source.evidenceId === event.evidenceId
      );
    case "analysis":
      return (
        event.type === "AnalysisCompleted" && source.analysisId === event.analysisId
      );
  }
}

function findingsRevealedBy(
  compiled: CompiledCase,
  state: InvestigationState,
  event: DomainEvent,
  commandId: string,
): DomainEvent[] {
  return compiled.definition.findings
    .filter(
      (finding) =>
        !state.learnedFindingIds.includes(finding.id) &&
        findingSourceMatches(finding.source, event),
    )
    .map((finding) => ({
      type: "FindingLearned" as const,
      commandId,
      findingId: finding.id,
    }));
}

function hasFact(state: InvestigationState, reference: SupportRef): boolean {
  switch (reference.kind) {
    case "finding":
      return state.learnedFindingIds.includes(reference.id);
    case "statement":
      return state.obtainedStatementIds.includes(reference.id);
    case "contradiction":
      return state.identifiedContradictionIds.includes(reference.id);
  }
}

function allContradictionSourcesAcquired(
  state: InvestigationState,
  contradiction: Contradiction,
): boolean {
  return contradiction.sourceRefs.every((reference) => {
    if (reference.kind === "finding") {
      return state.learnedFindingIds.includes(reference.id);
    }
    return state.obtainedStatementIds.includes(reference.id);
  });
}

function scoreAccusation(
  compiled: CompiledCase,
  submission: AccusationSubmission,
): AccusationResult {
  const { adjudication } = compiled.definition;
  const correctSlots = {
    suspect: submission.suspectId === adjudication.expected.suspectId,
    method: submission.methodId === adjudication.expected.methodId,
    time: submission.timeId === adjudication.expected.timeId,
    motive: submission.motiveId === adjudication.expected.motiveId,
  };

  let score = 0;
  for (const slot of Object.keys(correctSlots) as Array<keyof typeof correctSlots>) {
    if (correctSlots[slot]) score += adjudication.slotPoints[slot];
  }

  const satisfiedProofGroupIds: string[] = [];
  const missingRequiredProofGroupIds: string[] = [];
  for (const group of adjudication.proofGroups) {
    const hasAll = group.allOf.every((required) =>
      submission.supportRefs.some((provided) => sameSupportRef(provided, required)),
    );
    const hasAny =
      group.anyOf.length === 0 ||
      group.anyOf.some((alternative) =>
        submission.supportRefs.some((provided) =>
          sameSupportRef(provided, alternative),
        ),
      );
    if (hasAll && hasAny) {
      satisfiedProofGroupIds.push(group.id);
      score += group.points;
    } else if (group.required) {
      missingRequiredProofGroupIds.push(group.id);
    }
  }

  const maxScore =
    Object.values(adjudication.slotPoints).reduce((total, points) => total + points, 0) +
    adjudication.proofGroups.reduce((total, group) => total + group.points, 0);
  const passedRequiredProof = missingRequiredProofGroupIds.length === 0;
  const solved =
    correctSlots.suspect &&
    passedRequiredProof &&
    score >= adjudication.passScore;

  let tier: AccusationResult["tier"];
  if (!correctSlots.suspect) {
    tier = "wrong-accusation";
  } else if (!solved) {
    tier = "weak-case";
  } else if (score >= adjudication.completeScore) {
    tier = "solved-complete";
  } else {
    tier = "solved";
  }

  return {
    score,
    maxScore,
    tier,
    solved,
    correctSlots,
    satisfiedProofGroupIds,
    missingRequiredProofGroupIds,
  };
}

function validateSubmission(
  compiled: CompiledCase,
  state: InvestigationState,
  submission: AccusationSubmission,
): Result<true, DomainError> {
  const { definition, indexes } = compiled;
  const suspect = indexes.persons.get(submission.suspectId);
  if (suspect?.role !== "suspect") {
    return fail("INVALID_ACCUSATION", "고발 대상은 사건의 용의자여야 합니다.", {
      suspectId: submission.suspectId,
    });
  }

  const optionGroups = [
    ["methodId", submission.methodId, definition.accusationForm.methods],
    ["timeId", submission.timeId, definition.accusationForm.times],
    ["motiveId", submission.motiveId, definition.accusationForm.motives],
  ] as const;
  for (const [field, value, options] of optionGroups) {
    if (!options.some((option) => option.id === value)) {
      return fail("INVALID_ACCUSATION", "고발 선택지가 사건 정의에 없습니다.", {
        field,
        value,
      });
    }
  }

  if (submission.supportRefs.length > definition.accusationForm.maxSupportRefs) {
    return fail("INVALID_ACCUSATION", "허용된 최대 근거 수를 초과했습니다.", {
      actual: submission.supportRefs.length,
      maximum: definition.accusationForm.maxSupportRefs,
    });
  }

  const uniqueSupport = new Set(submission.supportRefs.map(supportKey));
  if (uniqueSupport.size !== submission.supportRefs.length) {
    return fail("INVALID_ACCUSATION", "같은 근거를 중복 인용할 수 없습니다.");
  }

  for (const reference of submission.supportRefs) {
    const exists =
      (reference.kind === "finding" && indexes.findings.has(reference.id)) ||
      (reference.kind === "statement" && indexes.statements.has(reference.id)) ||
      (reference.kind === "contradiction" &&
        indexes.contradictions.has(reference.id));
    if (!exists) {
      return fail("INVALID_ACCUSATION", "사건 정의에 없는 근거입니다.", {
        reference,
      });
    }
    if (!hasFact(state, reference)) {
      return fail("SUPPORT_NOT_ACQUIRED", "아직 확보하지 않은 근거입니다.", {
        reference,
      });
    }
  }
  return ok(true);
}

export function createInitialState(compiled: CompiledCase): InvestigationState {
  return {
    caseId: compiled.definition.meta.id,
    caseRevision: compiled.definition.meta.revision,
    status: "investigating",
    visitedLocationIds: [],
    performedActionIds: [],
    discoveredEvidenceIds: [],
    collectedEvidenceIds: [],
    completedAnalysisIds: [],
    learnedFindingIds: [],
    obtainedStatementIds: [],
    identifiedContradictionIds: [],
    confrontations: [],
    processedCommandIds: [],
    accusation: null,
    accusationResult: null,
    events: [],
  };
}

export function decide(
  compiled: CompiledCase,
  state: InvestigationState,
  command: InvestigationCommand,
): Result<DomainEvent[], DomainError> {
  if (
    state.caseId !== compiled.definition.meta.id ||
    state.caseRevision !== compiled.definition.meta.revision
  ) {
    return fail("CASE_MISMATCH", "저장 상태와 사건 리비전이 일치하지 않습니다.", {
      stateCaseId: state.caseId,
      stateRevision: state.caseRevision,
      definitionCaseId: compiled.definition.meta.id,
      definitionRevision: compiled.definition.meta.revision,
    });
  }
  if (state.status !== "investigating") {
    return fail("CASE_CLOSED", "이미 종결된 사건은 변경할 수 없습니다.", {
      status: state.status,
    });
  }

  switch (command.type) {
    case "VisitLocation": {
      const location = compiled.indexes.locations.get(command.locationId);
      if (!location) {
        return fail("UNKNOWN_ENTITY", "존재하지 않는 장소입니다.", {
          locationId: command.locationId,
        });
      }
      if (!conditionMet(state, location.requires)) {
        return fail("PREREQUISITE_NOT_MET", "장소 방문 조건을 충족하지 못했습니다.", {
          locationId: command.locationId,
        });
      }
      return ok([
        {
          type: "LocationVisited",
          commandId: command.commandId,
          locationId: command.locationId,
        },
      ]);
    }

    case "PerformAction": {
      const action = compiled.indexes.actions.get(command.actionId);
      if (!action) {
        return fail("UNKNOWN_ENTITY", "존재하지 않는 조사 행동입니다.", {
          actionId: command.actionId,
        });
      }
      if (!state.visitedLocationIds.includes(action.locationId)) {
        return fail("INVALID_LIFECYCLE", "먼저 조사 장소를 방문해야 합니다.", {
          actionId: action.id,
          locationId: action.locationId,
        });
      }
      if (state.performedActionIds.includes(action.id)) {
        return fail("INVALID_LIFECYCLE", "이미 완료한 조사 행동입니다.", {
          actionId: action.id,
        });
      }
      if (!conditionMet(state, action.requires)) {
        return fail("PREREQUISITE_NOT_MET", "조사 행동 조건을 충족하지 못했습니다.", {
          actionId: action.id,
        });
      }
      const primary: DomainEvent = {
        type: "ActionPerformed",
        commandId: command.commandId,
        actionId: action.id,
      };
      const discovered: DomainEvent[] = compiled.definition.evidence
        .filter(
          (evidence) =>
            evidence.discoveryActionId === action.id &&
            !state.discoveredEvidenceIds.includes(evidence.id),
        )
        .map((evidence) => ({
          type: "EvidenceDiscovered" as const,
          commandId: command.commandId,
          evidenceId: evidence.id,
        }));
      return ok([
        primary,
        ...discovered,
        ...findingsRevealedBy(compiled, state, primary, command.commandId),
      ]);
    }

    case "CollectEvidence": {
      const evidence = compiled.indexes.evidence.get(command.evidenceId);
      if (!evidence) {
        return fail("UNKNOWN_ENTITY", "존재하지 않는 증거입니다.", {
          evidenceId: command.evidenceId,
        });
      }
      if (!state.discoveredEvidenceIds.includes(evidence.id)) {
        return fail("INVALID_LIFECYCLE", "증거를 발견한 뒤 수집해야 합니다.", {
          evidenceId: evidence.id,
        });
      }
      if (state.collectedEvidenceIds.includes(evidence.id)) {
        return fail("INVALID_LIFECYCLE", "이미 수집한 증거입니다.", {
          evidenceId: evidence.id,
        });
      }
      const primary: DomainEvent = {
        type: "EvidenceCollected",
        commandId: command.commandId,
        evidenceId: evidence.id,
      };
      return ok([
        primary,
        ...findingsRevealedBy(compiled, state, primary, command.commandId),
      ]);
    }

    case "AnalyzeEvidence": {
      const analysis = compiled.indexes.analyses.get(command.analysisId);
      if (!analysis) {
        return fail("UNKNOWN_ENTITY", "존재하지 않는 분석입니다.", {
          analysisId: command.analysisId,
        });
      }
      if (!state.collectedEvidenceIds.includes(analysis.evidenceId)) {
        return fail("INVALID_LIFECYCLE", "증거를 수집한 뒤 분석해야 합니다.", {
          analysisId: analysis.id,
          evidenceId: analysis.evidenceId,
        });
      }
      if (state.completedAnalysisIds.includes(analysis.id)) {
        return fail("INVALID_LIFECYCLE", "이미 완료한 분석입니다.", {
          analysisId: analysis.id,
        });
      }
      if (!conditionMet(state, analysis.requires)) {
        return fail("PREREQUISITE_NOT_MET", "분석 조건을 충족하지 못했습니다.", {
          analysisId: analysis.id,
        });
      }
      const primary: DomainEvent = {
        type: "AnalysisCompleted",
        commandId: command.commandId,
        analysisId: analysis.id,
      };
      return ok([
        primary,
        ...findingsRevealedBy(compiled, state, primary, command.commandId),
      ]);
    }

    case "AskQuestion": {
      if (!compiled.indexes.persons.has(command.personId)) {
        return fail("UNKNOWN_ENTITY", "존재하지 않는 인물입니다.", {
          personId: command.personId,
        });
      }
      if (!compiled.indexes.topics.has(command.topicId)) {
        return fail("UNKNOWN_ENTITY", "존재하지 않는 질문 주제입니다.", {
          topicId: command.topicId,
        });
      }
      const rule = compiled.definition.interviewRules
        .filter(
          (candidate) =>
            candidate.personId === command.personId &&
            candidate.topicId === command.topicId &&
            conditionMet(state, candidate.requires),
        )
        .sort((left, right) => right.priority - left.priority || left.id.localeCompare(right.id))[0];
      if (!rule) {
        return fail("NO_INTERVIEW_RESPONSE", "현재 조건에서 얻을 수 있는 진술이 없습니다.", {
          personId: command.personId,
          topicId: command.topicId,
        });
      }
      const events: DomainEvent[] = [
        {
          type: "QuestionAsked",
          commandId: command.commandId,
          personId: command.personId,
          topicId: command.topicId,
          matchedRuleId: rule.id,
        },
      ];
      if (!state.obtainedStatementIds.includes(rule.statementId)) {
        events.push({
          type: "StatementObtained",
          commandId: command.commandId,
          statementId: rule.statementId,
        });
      }
      return ok(events);
    }

    case "IdentifyContradiction": {
      const contradiction = compiled.indexes.contradictions.get(
        command.contradictionId,
      );
      if (!contradiction) {
        return fail("UNKNOWN_ENTITY", "존재하지 않는 모순입니다.", {
          contradictionId: command.contradictionId,
        });
      }
      if (state.identifiedContradictionIds.includes(contradiction.id)) {
        return fail("INVALID_LIFECYCLE", "이미 확인한 모순입니다.", {
          contradictionId: contradiction.id,
        });
      }
      if (!allContradictionSourcesAcquired(state, contradiction)) {
        return fail(
          "CONTRADICTION_SOURCES_MISSING",
          "모순을 구성하는 진술과 조사 결과를 먼저 확보해야 합니다.",
          { contradictionId: contradiction.id },
        );
      }
      return ok([
        {
          type: "ContradictionIdentified",
          commandId: command.commandId,
          contradictionId: contradiction.id,
        },
      ]);
    }

    case "ConfrontPerson": {
      const contradiction = compiled.indexes.contradictions.get(
        command.contradictionId,
      );
      if (!contradiction || !compiled.indexes.persons.has(command.personId)) {
        return fail("UNKNOWN_ENTITY", "추궁 대상 또는 모순이 존재하지 않습니다.", {
          personId: command.personId,
          contradictionId: command.contradictionId,
        });
      }
      if (!state.identifiedContradictionIds.includes(contradiction.id)) {
        return fail("INVALID_CONFRONTATION", "먼저 모순을 확인해야 합니다.", {
          contradictionId: contradiction.id,
        });
      }
      if (contradiction.confrontation?.personId !== command.personId) {
        return fail("INVALID_CONFRONTATION", "이 모순으로 추궁할 수 없는 인물입니다.", {
          personId: command.personId,
          contradictionId: contradiction.id,
        });
      }
      if (
        state.confrontations.some(
          (entry) =>
            entry.personId === command.personId &&
            entry.contradictionId === contradiction.id,
        )
      ) {
        return fail("INVALID_LIFECYCLE", "이미 이 모순으로 추궁한 인물입니다.", {
          personId: command.personId,
          contradictionId: contradiction.id,
        });
      }
      const events: DomainEvent[] = [
        {
          type: "PersonConfronted",
          commandId: command.commandId,
          personId: command.personId,
          contradictionId: contradiction.id,
        },
      ];
      for (const statementId of contradiction.confrontation.revealsStatementIds) {
        if (!state.obtainedStatementIds.includes(statementId)) {
          events.push({
            type: "StatementObtained",
            commandId: command.commandId,
            statementId,
          });
        }
      }
      return ok(events);
    }

    case "SubmitAccusation": {
      const validation = validateSubmission(compiled, state, command.submission);
      if (!validation.ok) return validation;
      const result = scoreAccusation(compiled, command.submission);
      return ok([
        {
          type: "AccusationSubmitted",
          commandId: command.commandId,
          submission: command.submission,
        },
        {
          type: "AccusationEvaluated",
          commandId: command.commandId,
          result,
        },
      ]);
    }
  }
}

export function evolve(
  state: InvestigationState,
  event: DomainEvent,
): InvestigationState {
  const next: InvestigationState = {
    ...state,
    visitedLocationIds: [...state.visitedLocationIds],
    performedActionIds: [...state.performedActionIds],
    discoveredEvidenceIds: [...state.discoveredEvidenceIds],
    collectedEvidenceIds: [...state.collectedEvidenceIds],
    completedAnalysisIds: [...state.completedAnalysisIds],
    learnedFindingIds: [...state.learnedFindingIds],
    obtainedStatementIds: [...state.obtainedStatementIds],
    identifiedContradictionIds: [...state.identifiedContradictionIds],
    confrontations: state.confrontations.map((entry) => ({ ...entry })),
    processedCommandIds: addUnique(state.processedCommandIds, event.commandId),
    events: [...state.events, event],
  };

  switch (event.type) {
    case "LocationVisited":
      next.visitedLocationIds = addUnique(next.visitedLocationIds, event.locationId);
      break;
    case "ActionPerformed":
      next.performedActionIds = addUnique(next.performedActionIds, event.actionId);
      break;
    case "EvidenceDiscovered":
      next.discoveredEvidenceIds = addUnique(
        next.discoveredEvidenceIds,
        event.evidenceId,
      );
      break;
    case "EvidenceCollected":
      next.collectedEvidenceIds = addUnique(next.collectedEvidenceIds, event.evidenceId);
      break;
    case "AnalysisCompleted":
      next.completedAnalysisIds = addUnique(
        next.completedAnalysisIds,
        event.analysisId,
      );
      break;
    case "FindingLearned":
      next.learnedFindingIds = addUnique(next.learnedFindingIds, event.findingId);
      break;
    case "StatementObtained":
      next.obtainedStatementIds = addUnique(
        next.obtainedStatementIds,
        event.statementId,
      );
      break;
    case "ContradictionIdentified":
      next.identifiedContradictionIds = addUnique(
        next.identifiedContradictionIds,
        event.contradictionId,
      );
      break;
    case "PersonConfronted":
      next.confrontations.push({
        personId: event.personId,
        contradictionId: event.contradictionId,
      });
      break;
    case "AccusationSubmitted":
      next.accusation = {
        ...event.submission,
        supportRefs: event.submission.supportRefs.map((reference) => ({
          ...reference,
        })),
      };
      break;
    case "AccusationEvaluated":
      next.accusationResult = {
        ...event.result,
        correctSlots: { ...event.result.correctSlots },
        satisfiedProofGroupIds: [...event.result.satisfiedProofGroupIds],
        missingRequiredProofGroupIds: [
          ...event.result.missingRequiredProofGroupIds,
        ],
      };
      next.status = event.result.solved ? "solved" : "failed";
      break;
    case "QuestionAsked":
      break;
  }
  return next;
}

export function execute(
  compiled: CompiledCase,
  state: InvestigationState,
  command: InvestigationCommand,
): Result<ExecutionResult, DomainError> {
  if (state.processedCommandIds.includes(command.commandId)) {
    return ok({ state, events: [], duplicate: true });
  }
  const decision = decide(compiled, state, command);
  if (!decision.ok) return decision;
  const nextState = decision.value.reduce(evolve, state);
  return ok({ state: nextState, events: decision.value, duplicate: false });
}

export function replay(
  compiled: CompiledCase,
  events: readonly DomainEvent[],
): Result<InvestigationState, DomainError> {
  let state = createInitialState(compiled);
  for (const event of events) {
    state = evolve(state, event);
  }
  if (
    state.caseId !== compiled.definition.meta.id ||
    state.caseRevision !== compiled.definition.meta.revision
  ) {
    return fail("CASE_MISMATCH", "이벤트를 사건 리비전에 재생할 수 없습니다.");
  }
  return ok(state);
}
