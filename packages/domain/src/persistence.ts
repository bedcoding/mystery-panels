import {
  isValidCommandId,
  MAX_COMMAND_ID_LENGTH,
  replay,
} from "./engine.js";
import type {
  AccusationResult,
  AccusationSubmission,
  CompiledCase,
  DomainError,
  DomainEvent,
  EntityId,
  InvestigationState,
  Result,
  SupportRef,
} from "./types.js";

export const INVESTIGATION_STORAGE_SCHEMA_VERSION = 1 as const;
export const INVESTIGATION_REPLAY_SEMANTICS_VERSION = 1 as const;
export const MAX_INVESTIGATION_SNAPSHOT_EVENTS = 4_096 as const;

export interface InvestigationSnapshotV1 {
  readonly storageSchemaVersion: typeof INVESTIGATION_STORAGE_SCHEMA_VERSION;
  readonly replaySemanticsVersion: typeof INVESTIGATION_REPLAY_SEMANTICS_VERSION;
  readonly caseId: EntityId;
  readonly caseRevision: number;
  readonly events: readonly DomainEvent[];
}

export type InvestigationSnapshot = InvestigationSnapshotV1;

const SNAPSHOT_KEYS = [
  "storageSchemaVersion",
  "replaySemanticsVersion",
  "caseId",
  "caseRevision",
  "events",
] as const;

const COMMON_EVENT_KEYS = [
  "type",
  "commandId",
  "caseId",
  "caseRevision",
] as const;

const EVENT_KEYS = {
  LocationVisited: [...COMMON_EVENT_KEYS, "locationId"],
  ActionPerformed: [...COMMON_EVENT_KEYS, "actionId"],
  EvidenceDiscovered: [...COMMON_EVENT_KEYS, "evidenceId"],
  EvidenceCollected: [...COMMON_EVENT_KEYS, "evidenceId"],
  AnalysisCompleted: [...COMMON_EVENT_KEYS, "analysisId"],
  FindingLearned: [...COMMON_EVENT_KEYS, "findingId"],
  QuestionAsked: [
    ...COMMON_EVENT_KEYS,
    "personId",
    "topicId",
    "matchedRuleId",
  ],
  StatementObtained: [...COMMON_EVENT_KEYS, "statementId"],
  ContradictionIdentified: [...COMMON_EVENT_KEYS, "contradictionId"],
  PersonConfronted: [
    ...COMMON_EVENT_KEYS,
    "personId",
    "contradictionId",
  ],
  AccusationSubmitted: [...COMMON_EVENT_KEYS, "submission"],
  AccusationEvaluated: [...COMMON_EVENT_KEYS, "result"],
} as const satisfies Record<DomainEvent["type"], readonly string[]>;

const SUPPORT_REF_KEYS = ["kind", "id"] as const;
const SUBMISSION_KEYS = [
  "suspectId",
  "methodId",
  "timeId",
  "motiveId",
  "supportRefs",
] as const;
const ACCUSATION_RESULT_KEYS = [
  "score",
  "maxScore",
  "tier",
  "solved",
  "correctSlots",
  "satisfiedProofGroupIds",
  "missingRequiredProofGroupIds",
] as const;
const CORRECT_SLOT_KEYS = ["suspect", "method", "time", "motive"] as const;

function fail(
  code: DomainError["code"],
  message: string,
  details: Record<string, unknown> = {},
): Result<never, DomainError> {
  return { ok: false, error: { code, message, details } };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasExactKeys(
  value: Record<string, unknown>,
  expectedKeys: readonly string[],
): boolean {
  const actualKeys = Reflect.ownKeys(value);
  return (
    actualKeys.length === expectedKeys.length &&
    actualKeys.every(
      (key) => typeof key === "string" && expectedKeys.includes(key),
    )
  );
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isPositiveSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function normalizeEntityIdArray(value: unknown): EntityId[] | null {
  if (
    !Array.isArray(value) ||
    value.length > MAX_INVESTIGATION_SNAPSHOT_EVENTS
  ) {
    return null;
  }
  const normalized: EntityId[] = [];
  for (const entry of value) {
    if (!isNonEmptyString(entry)) return null;
    normalized.push(entry);
  }
  return normalized;
}

function normalizeSupportRef(value: unknown): SupportRef | null {
  if (!isPlainRecord(value) || !hasExactKeys(value, SUPPORT_REF_KEYS)) {
    return null;
  }
  if (
    (value.kind !== "finding" &&
      value.kind !== "statement" &&
      value.kind !== "contradiction") ||
    !isNonEmptyString(value.id)
  ) {
    return null;
  }
  return { kind: value.kind, id: value.id };
}

function normalizeAccusationSubmission(
  value: unknown,
): AccusationSubmission | null {
  if (!isPlainRecord(value) || !hasExactKeys(value, SUBMISSION_KEYS)) {
    return null;
  }
  if (
    !isNonEmptyString(value.suspectId) ||
    !isNonEmptyString(value.methodId) ||
    !isNonEmptyString(value.timeId) ||
    !isNonEmptyString(value.motiveId) ||
    !Array.isArray(value.supportRefs) ||
    value.supportRefs.length > MAX_INVESTIGATION_SNAPSHOT_EVENTS
  ) {
    return null;
  }

  const supportRefs: SupportRef[] = [];
  for (const reference of value.supportRefs) {
    const normalized = normalizeSupportRef(reference);
    if (normalized === null) return null;
    supportRefs.push(normalized);
  }
  return {
    suspectId: value.suspectId,
    methodId: value.methodId,
    timeId: value.timeId,
    motiveId: value.motiveId,
    supportRefs,
  };
}

function isAccusationTier(
  value: unknown,
): value is AccusationResult["tier"] {
  return (
    value === "wrong-accusation" ||
    value === "weak-case" ||
    value === "solved" ||
    value === "solved-complete"
  );
}

function normalizeAccusationResult(value: unknown): AccusationResult | null {
  if (!isPlainRecord(value) || !hasExactKeys(value, ACCUSATION_RESULT_KEYS)) {
    return null;
  }
  if (
    !isFiniteNumber(value.score) ||
    !isFiniteNumber(value.maxScore) ||
    !isAccusationTier(value.tier) ||
    typeof value.solved !== "boolean" ||
    !isPlainRecord(value.correctSlots) ||
    !hasExactKeys(value.correctSlots, CORRECT_SLOT_KEYS) ||
    typeof value.correctSlots.suspect !== "boolean" ||
    typeof value.correctSlots.method !== "boolean" ||
    typeof value.correctSlots.time !== "boolean" ||
    typeof value.correctSlots.motive !== "boolean"
  ) {
    return null;
  }

  const satisfiedProofGroupIds = normalizeEntityIdArray(
    value.satisfiedProofGroupIds,
  );
  const missingRequiredProofGroupIds = normalizeEntityIdArray(
    value.missingRequiredProofGroupIds,
  );
  if (
    satisfiedProofGroupIds === null ||
    missingRequiredProofGroupIds === null
  ) {
    return null;
  }

  return {
    score: value.score,
    maxScore: value.maxScore,
    tier: value.tier,
    solved: value.solved,
    correctSlots: {
      suspect: value.correctSlots.suspect,
      method: value.correctSlots.method,
      time: value.correctSlots.time,
      motive: value.correctSlots.motive,
    },
    satisfiedProofGroupIds,
    missingRequiredProofGroupIds,
  };
}

function invalidEvent(
  eventIndex: number,
  message = "저장 데이터에 형식이 올바르지 않은 이벤트가 있습니다.",
): Result<never, DomainError> {
  return fail("INVALID_SAVE_DATA", message, { eventIndex });
}

function assertNever(value: never): never {
  throw new Error(`Unhandled domain event type: ${String(value)}`);
}

function normalizeDomainEvent(
  value: unknown,
  eventIndex: number,
): Result<DomainEvent, DomainError> {
  if (!isPlainRecord(value) || !isNonEmptyString(value.type)) {
    return invalidEvent(eventIndex);
  }
  if (!Object.hasOwn(EVENT_KEYS, value.type)) {
    return invalidEvent(eventIndex, "저장 데이터에 알 수 없는 이벤트가 있습니다.");
  }

  const type = value.type as DomainEvent["type"];
  if (!hasExactKeys(value, EVENT_KEYS[type])) {
    return invalidEvent(
      eventIndex,
      "저장 이벤트의 필드 구성이 현재 스키마와 일치하지 않습니다.",
    );
  }
  if (!isValidCommandId(value.commandId)) {
    return fail("INVALID_COMMAND_ID", "이벤트 commandId가 올바르지 않습니다.", {
      eventIndex,
      commandIdLength:
        typeof value.commandId === "string" ? value.commandId.length : null,
      maximumLength: MAX_COMMAND_ID_LENGTH,
    });
  }
  if (
    !isNonEmptyString(value.caseId) ||
    !isPositiveSafeInteger(value.caseRevision)
  ) {
    return invalidEvent(eventIndex);
  }

  const context = {
    commandId: value.commandId,
    caseId: value.caseId,
    caseRevision: value.caseRevision,
  };

  switch (type) {
    case "LocationVisited":
      return isNonEmptyString(value.locationId)
        ? { ok: true, value: { type, ...context, locationId: value.locationId } }
        : invalidEvent(eventIndex);
    case "ActionPerformed":
      return isNonEmptyString(value.actionId)
        ? { ok: true, value: { type, ...context, actionId: value.actionId } }
        : invalidEvent(eventIndex);
    case "EvidenceDiscovered":
    case "EvidenceCollected":
      return isNonEmptyString(value.evidenceId)
        ? { ok: true, value: { type, ...context, evidenceId: value.evidenceId } }
        : invalidEvent(eventIndex);
    case "AnalysisCompleted":
      return isNonEmptyString(value.analysisId)
        ? { ok: true, value: { type, ...context, analysisId: value.analysisId } }
        : invalidEvent(eventIndex);
    case "FindingLearned":
      return isNonEmptyString(value.findingId)
        ? { ok: true, value: { type, ...context, findingId: value.findingId } }
        : invalidEvent(eventIndex);
    case "QuestionAsked":
      return isNonEmptyString(value.personId) &&
        isNonEmptyString(value.topicId) &&
        (value.matchedRuleId === null || isNonEmptyString(value.matchedRuleId))
        ? {
            ok: true,
            value: {
              type,
              ...context,
              personId: value.personId,
              topicId: value.topicId,
              matchedRuleId: value.matchedRuleId,
            },
          }
        : invalidEvent(eventIndex);
    case "StatementObtained":
      return isNonEmptyString(value.statementId)
        ? { ok: true, value: { type, ...context, statementId: value.statementId } }
        : invalidEvent(eventIndex);
    case "ContradictionIdentified":
      return isNonEmptyString(value.contradictionId)
        ? {
            ok: true,
            value: { type, ...context, contradictionId: value.contradictionId },
          }
        : invalidEvent(eventIndex);
    case "PersonConfronted":
      return isNonEmptyString(value.personId) &&
        isNonEmptyString(value.contradictionId)
        ? {
            ok: true,
            value: {
              type,
              ...context,
              personId: value.personId,
              contradictionId: value.contradictionId,
            },
          }
        : invalidEvent(eventIndex);
    case "AccusationSubmitted": {
      const submission = normalizeAccusationSubmission(value.submission);
      return submission === null
        ? invalidEvent(eventIndex)
        : { ok: true, value: { type, ...context, submission } };
    }
    case "AccusationEvaluated": {
      const result = normalizeAccusationResult(value.result);
      return result === null
        ? invalidEvent(eventIndex)
        : { ok: true, value: { type, ...context, result } };
    }
    default:
      return assertNever(type);
  }
}

function parseInvestigationSnapshotUnchecked(
  input: unknown,
): Result<InvestigationSnapshotV1, DomainError> {
  if (!isPlainRecord(input)) {
    return fail("INVALID_SAVE_DATA", "저장 데이터는 JSON 객체여야 합니다.");
  }

  const unknownKeys = Reflect.ownKeys(input)
    .filter(
      (key) =>
        typeof key !== "string" ||
        !(SNAPSHOT_KEYS as readonly string[]).includes(key),
    )
    .map(String);
  if (unknownKeys.length > 0) {
    return fail(
      "INVALID_SAVE_DATA",
      "저장 데이터에 현재 스키마가 정의하지 않은 필드가 있습니다.",
      { unknownKeys },
    );
  }

  if (
    typeof input.storageSchemaVersion === "number" &&
    Number.isSafeInteger(input.storageSchemaVersion) &&
    input.storageSchemaVersion !== INVESTIGATION_STORAGE_SCHEMA_VERSION
  ) {
    return fail(
      "UNSUPPORTED_SAVE_VERSION",
      "지원하지 않는 저장 데이터 버전입니다.",
      {
        savedStorageSchemaVersion: input.storageSchemaVersion,
        supportedStorageSchemaVersion: INVESTIGATION_STORAGE_SCHEMA_VERSION,
      },
    );
  }
  if (input.storageSchemaVersion !== INVESTIGATION_STORAGE_SCHEMA_VERSION) {
    return fail(
      "INVALID_SAVE_DATA",
      "저장 데이터의 storageSchemaVersion이 올바르지 않습니다.",
      { storageSchemaVersion: input.storageSchemaVersion },
    );
  }

  if (
    typeof input.replaySemanticsVersion === "number" &&
    Number.isSafeInteger(input.replaySemanticsVersion) &&
    input.replaySemanticsVersion !== INVESTIGATION_REPLAY_SEMANTICS_VERSION
  ) {
    return fail(
      "UNSUPPORTED_REPLAY_VERSION",
      "지원하지 않는 replay 의미론 버전입니다.",
      {
        savedReplaySemanticsVersion: input.replaySemanticsVersion,
        supportedReplaySemanticsVersion:
          INVESTIGATION_REPLAY_SEMANTICS_VERSION,
      },
    );
  }
  if (
    input.replaySemanticsVersion !== INVESTIGATION_REPLAY_SEMANTICS_VERSION
  ) {
    return fail(
      "INVALID_SAVE_DATA",
      "저장 데이터의 replaySemanticsVersion이 올바르지 않습니다.",
      { replaySemanticsVersion: input.replaySemanticsVersion },
    );
  }

  if (!isNonEmptyString(input.caseId)) {
    return fail("INVALID_SAVE_DATA", "저장 데이터의 caseId가 올바르지 않습니다.");
  }
  if (!isPositiveSafeInteger(input.caseRevision)) {
    return fail(
      "INVALID_SAVE_DATA",
      "저장 데이터의 caseRevision이 올바르지 않습니다.",
    );
  }
  if (!Array.isArray(input.events)) {
    return fail("INVALID_SAVE_DATA", "저장 데이터의 events는 배열이어야 합니다.");
  }
  if (input.events.length > MAX_INVESTIGATION_SNAPSHOT_EVENTS) {
    return fail(
      "INVALID_SAVE_DATA",
      "저장 데이터의 이벤트 수가 허용 범위를 초과했습니다.",
      {
        actualEvents: input.events.length,
        maximumEvents: MAX_INVESTIGATION_SNAPSHOT_EVENTS,
      },
    );
  }

  const events: DomainEvent[] = [];
  for (let eventIndex = 0; eventIndex < input.events.length; eventIndex += 1) {
    const normalized = normalizeDomainEvent(input.events[eventIndex], eventIndex);
    if (!normalized.ok) return normalized;
    const event = normalized.value;
    if (
      event.caseId !== input.caseId ||
      event.caseRevision !== input.caseRevision
    ) {
      return fail(
        "CASE_MISMATCH",
        "이벤트의 사건 또는 리비전이 저장 데이터와 일치하지 않습니다.",
        {
          eventIndex,
          eventCaseId: event.caseId,
          eventCaseRevision: event.caseRevision,
          savedCaseId: input.caseId,
          savedCaseRevision: input.caseRevision,
        },
      );
    }
    events.push(event);
  }

  return {
    ok: true,
    value: {
      storageSchemaVersion: INVESTIGATION_STORAGE_SCHEMA_VERSION,
      replaySemanticsVersion: INVESTIGATION_REPLAY_SEMANTICS_VERSION,
      caseId: input.caseId,
      caseRevision: input.caseRevision,
      events,
    },
  };
}

/**
 * Validates already-parsed JSON without trusting its static type and returns
 * a normalized copy detached from the caller-owned input.
 */
export function parseInvestigationSnapshot(
  input: unknown,
): Result<InvestigationSnapshotV1, DomainError> {
  try {
    return parseInvestigationSnapshotUnchecked(input);
  } catch {
    return fail(
      "INVALID_SAVE_DATA",
      "저장 데이터를 안전하게 읽을 수 없습니다.",
      { reason: "property-access-failed" },
    );
  }
}

/**
 * Creates a normalized JSON-ready envelope. It throws when a caller supplies
 * a forged or oversized state because such a value cannot be saved safely.
 */
export function createInvestigationSnapshot(
  state: InvestigationState,
): InvestigationSnapshotV1 {
  if (state.events.length > MAX_INVESTIGATION_SNAPSHOT_EVENTS) {
    throw new RangeError(
      `Investigation snapshots support at most ${MAX_INVESTIGATION_SNAPSHOT_EVENTS} events.`,
    );
  }
  const parsed = parseInvestigationSnapshot({
    storageSchemaVersion: INVESTIGATION_STORAGE_SCHEMA_VERSION,
    replaySemanticsVersion: INVESTIGATION_REPLAY_SEMANTICS_VERSION,
    caseId: state.caseId,
    caseRevision: state.caseRevision,
    events: state.events,
  });
  if (!parsed.ok) {
    throw new TypeError(
      `Cannot create an investigation snapshot: ${parsed.error.code}`,
    );
  }
  return parsed.value;
}

/**
 * Parses a save envelope, binds it to the selected case, then reconstructs
 * state through the domain replay rules instead of trusting persisted state.
 */
export function restoreInvestigationSnapshot(
  compiled: CompiledCase,
  input: unknown,
): Result<InvestigationState, DomainError> {
  const parsed = parseInvestigationSnapshot(input);
  if (!parsed.ok) return parsed;

  const expectedCaseId = compiled.definition.meta.id;
  const expectedCaseRevision = compiled.definition.meta.revision;
  if (
    parsed.value.caseId !== expectedCaseId ||
    parsed.value.caseRevision !== expectedCaseRevision
  ) {
    return fail(
      "CASE_MISMATCH",
      "저장 데이터가 선택한 사건 또는 리비전과 일치하지 않습니다.",
      {
        savedCaseId: parsed.value.caseId,
        savedCaseRevision: parsed.value.caseRevision,
        definitionCaseId: expectedCaseId,
        definitionCaseRevision: expectedCaseRevision,
      },
    );
  }

  return replay(compiled, parsed.value.events);
}
