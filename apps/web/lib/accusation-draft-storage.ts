import {
  hasAcquiredSupport,
  sameSupportRef,
  type AccusationSubmission,
  type CompiledCase,
  type InvestigationState,
  type SupportRef,
} from "@mystery-panels/domain";
import type { InvestigationStorage } from "./investigation-storage.js";

export type AccusationDraft = Omit<AccusationSubmission, "supportRefs">;

export interface AccusationDraftState {
  accusation: AccusationDraft;
  supportRefs: SupportRef[];
}

export type StoredAccusationDraftLoad =
  | { status: "empty" }
  | { status: "restored"; draft: AccusationDraftState }
  | { status: "invalid"; reason: string }
  | { status: "unavailable" };

interface StoredAccusationDraftV1 {
  storageSchemaVersion: 1;
  caseId: string;
  caseRevision: number;
  basedOnEventCount: number;
  basedOnEventFingerprint: string;
  accusation: AccusationDraft;
  supportRefs: SupportRef[];
}

export type AccusationDraftStorageUpdateDecision =
  | "unchanged"
  | "write"
  | "remove"
  | "conflict";

export type StoredAccusationDraftValueRead =
  | { status: "available"; value: string | null }
  | { status: "unavailable" };

const STORAGE_KEY_PREFIX = "mystery-panels:accusation-draft";
const UTF16_BYTES_PER_CODE_UNIT = 2;
const SNAPSHOT_KEYS = [
  "storageSchemaVersion",
  "caseId",
  "caseRevision",
  "basedOnEventCount",
  "basedOnEventFingerprint",
  "accusation",
  "supportRefs",
] as const;
const ACCUSATION_KEYS = [
  "suspectId",
  "methodId",
  "timeId",
  "motiveId",
] as const;
const SUPPORT_KEYS = ["kind", "id"] as const;

export const ACCUSATION_DRAFT_STORAGE_SCHEMA_VERSION = 1;
export const MAX_STORED_ACCUSATION_DRAFT_UTF16_BYTES = 64 * 1024;

const FNV_1A_64_OFFSET = 0xcbf29ce484222325n;
const FNV_1A_64_PRIME = 0x100000001b3n;

function eventHistoryFingerprint(
  state: InvestigationState,
  eventCount: number,
): string {
  const serialized = JSON.stringify(state.events.slice(0, eventCount));
  let hash = FNV_1A_64_OFFSET;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= BigInt(serialized.charCodeAt(index));
    hash = BigInt.asUintN(64, hash * FNV_1A_64_PRIME);
  }
  return hash.toString(16).padStart(16, "0");
}

function invalid(reason: string): StoredAccusationDraftLoad {
  return { status: "invalid", reason };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(
  value: Record<string, unknown>,
  expected: readonly string[],
): boolean {
  const keys = Object.keys(value);
  return (
    keys.length === expected.length &&
    expected.every((key) => Object.hasOwn(value, key))
  );
}

function isWithinSizeLimit(serialized: string): boolean {
  return (
    serialized.length * UTF16_BYTES_PER_CODE_UNIT <=
    MAX_STORED_ACCUSATION_DRAFT_UTF16_BYTES
  );
}

function isKnownSupport(
  compiled: CompiledCase,
  reference: SupportRef,
): boolean {
  switch (reference.kind) {
    case "finding":
      return compiled.indexes.findings.has(reference.id);
    case "statement":
      return compiled.indexes.statements.has(reference.id);
    case "contradiction":
      return compiled.indexes.contradictions.has(reference.id);
  }
}

function parseSnapshot(
  compiled: CompiledCase,
  state: InvestigationState,
  value: unknown,
): StoredAccusationDraftLoad {
  if (!isRecord(value) || !hasExactKeys(value, SNAPSHOT_KEYS)) {
    return invalid("invalid-shape");
  }
  if (
    value.storageSchemaVersion !== ACCUSATION_DRAFT_STORAGE_SCHEMA_VERSION
  ) {
    return invalid("unsupported-version");
  }

  const definition = compiled.definition;
  if (
    value.caseId !== definition.meta.id ||
    value.caseRevision !== definition.meta.revision
  ) {
    return invalid("case-mismatch");
  }
  if (
    state.caseId !== definition.meta.id ||
    state.caseRevision !== definition.meta.revision
  ) {
    return invalid("state-case-mismatch");
  }

  const eventCount = value.basedOnEventCount;
  if (
    !Number.isSafeInteger(eventCount) ||
    typeof eventCount !== "number" ||
    eventCount < 0 ||
    eventCount > state.events.length
  ) {
    return invalid("investigation-history-mismatch");
  }
  if (
    typeof value.basedOnEventFingerprint !== "string" ||
    !/^[0-9a-f]{16}$/.test(value.basedOnEventFingerprint) ||
    value.basedOnEventFingerprint !==
      eventHistoryFingerprint(state, eventCount)
  ) {
    return invalid("investigation-history-mismatch");
  }

  const accusationValue = value.accusation;
  if (
    !isRecord(accusationValue) ||
    !hasExactKeys(accusationValue, ACCUSATION_KEYS) ||
    !ACCUSATION_KEYS.every(
      (key) => typeof accusationValue[key] === "string",
    )
  ) {
    return invalid("invalid-accusation");
  }

  const accusation: AccusationDraft = {
    suspectId: accusationValue.suspectId as string,
    methodId: accusationValue.methodId as string,
    timeId: accusationValue.timeId as string,
    motiveId: accusationValue.motiveId as string,
  };
  const suspects = new Set(
    definition.persons
      .filter((person) => person.role === "suspect")
      .map((person) => person.id),
  );
  const methods = new Set(
    definition.accusationForm.methods.map((option) => option.id),
  );
  const times = new Set(
    definition.accusationForm.times.map((option) => option.id),
  );
  const motives = new Set(
    definition.accusationForm.motives.map((option) => option.id),
  );
  if (
    (accusation.suspectId !== "" && !suspects.has(accusation.suspectId)) ||
    (accusation.methodId !== "" && !methods.has(accusation.methodId)) ||
    (accusation.timeId !== "" && !times.has(accusation.timeId)) ||
    (accusation.motiveId !== "" && !motives.has(accusation.motiveId))
  ) {
    return invalid("unknown-accusation-option");
  }

  if (!Array.isArray(value.supportRefs)) {
    return invalid("invalid-support");
  }
  if (value.supportRefs.length > definition.accusationForm.maxSupportRefs) {
    return invalid("too-many-supports");
  }

  const supportRefs: SupportRef[] = [];
  for (const supportValue of value.supportRefs) {
    if (
      !isRecord(supportValue) ||
      !hasExactKeys(supportValue, SUPPORT_KEYS) ||
      typeof supportValue.id !== "string" ||
      (supportValue.kind !== "finding" &&
        supportValue.kind !== "statement" &&
        supportValue.kind !== "contradiction")
    ) {
      return invalid("invalid-support");
    }
    const reference: SupportRef = {
      kind: supportValue.kind,
      id: supportValue.id,
    };
    if (!isKnownSupport(compiled, reference)) {
      return invalid("unknown-support");
    }
    if (!hasAcquiredSupport(state, reference)) {
      return invalid("support-not-acquired");
    }
    if (supportRefs.some((candidate) => sameSupportRef(candidate, reference))) {
      return invalid("duplicate-support");
    }
    supportRefs.push(reference);
  }

  return {
    status: "restored",
    draft: { accusation, supportRefs },
  };
}

export function storedAccusationDraftKey(
  caseId: string,
  caseRevision: number,
): string {
  return `${STORAGE_KEY_PREFIX}:${encodeURIComponent(caseId)}:r${caseRevision}`;
}

export function decideAccusationDraftStorageUpdate({
  localValue,
  remoteValue,
  hasPersistedBase,
  persistedBase,
  force = false,
}: {
  localValue: string | null;
  remoteValue: string | null;
  hasPersistedBase: boolean;
  persistedBase: string | null;
  force?: boolean;
}): AccusationDraftStorageUpdateDecision {
  if (force) return localValue === null ? "remove" : "write";
  if (localValue === remoteValue) return "unchanged";
  if (!hasPersistedBase || remoteValue !== persistedBase) return "conflict";
  return localValue === null ? "remove" : "write";
}

export function readStoredAccusationDraftValue(
  storage: InvestigationStorage | null,
  caseId: string,
  caseRevision: number,
): StoredAccusationDraftValueRead {
  if (storage === null) return { status: "unavailable" };
  try {
    return {
      status: "available",
      value: storage.getItem(storedAccusationDraftKey(caseId, caseRevision)),
    };
  } catch {
    return { status: "unavailable" };
  }
}

export function isAccusationDraftEmpty(draft: AccusationDraftState): boolean {
  return (
    draft.accusation.suspectId === "" &&
    draft.accusation.methodId === "" &&
    draft.accusation.timeId === "" &&
    draft.accusation.motiveId === "" &&
    draft.supportRefs.length === 0
  );
}

export function serializeAccusationDraft(
  compiled: CompiledCase,
  state: InvestigationState,
  draft: AccusationDraftState,
): string | null {
  if (
    state.status !== "investigating" ||
    state.accusation !== null ||
    state.caseId !== compiled.definition.meta.id ||
    state.caseRevision !== compiled.definition.meta.revision
  ) {
    return null;
  }

  const snapshot: StoredAccusationDraftV1 = {
    storageSchemaVersion: ACCUSATION_DRAFT_STORAGE_SCHEMA_VERSION,
    caseId: state.caseId,
    caseRevision: state.caseRevision,
    basedOnEventCount: state.events.length,
    basedOnEventFingerprint: eventHistoryFingerprint(
      state,
      state.events.length,
    ),
    accusation: { ...draft.accusation },
    supportRefs: draft.supportRefs.map((reference) => ({ ...reference })),
  };
  if (parseSnapshot(compiled, state, snapshot).status !== "restored") {
    return null;
  }

  try {
    const serialized = JSON.stringify(snapshot);
    return isWithinSizeLimit(serialized) ? serialized : null;
  } catch {
    return null;
  }
}

export function parseSerializedAccusationDraft(
  serialized: string,
  compiled: CompiledCase,
  state: InvestigationState,
): StoredAccusationDraftLoad {
  if (!isWithinSizeLimit(serialized)) return invalid("draft-too-large");

  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized) as unknown;
  } catch {
    return invalid("invalid-json");
  }
  return parseSnapshot(compiled, state, parsed);
}

export function loadStoredAccusationDraft(
  storage: InvestigationStorage | null,
  compiled: CompiledCase,
  state: InvestigationState,
): StoredAccusationDraftLoad {
  if (storage === null) return { status: "unavailable" };
  if (state.status !== "investigating" || state.accusation !== null) {
    return { status: "empty" };
  }

  const stored = readStoredAccusationDraftValue(
    storage,
    state.caseId,
    state.caseRevision,
  );
  if (stored.status === "unavailable") return stored;
  const serialized = stored.value;
  if (serialized === null) return { status: "empty" };
  return parseSerializedAccusationDraft(serialized, compiled, state);
}

export function saveStoredAccusationDraft(
  storage: InvestigationStorage | null,
  compiled: CompiledCase,
  state: InvestigationState,
  draft: AccusationDraftState,
): { ok: boolean } {
  if (storage === null) return { ok: false };
  if (
    state.caseId !== compiled.definition.meta.id ||
    state.caseRevision !== compiled.definition.meta.revision
  ) {
    return { ok: false };
  }
  if (isAccusationDraftEmpty(draft)) {
    return clearStoredAccusationDraft(
      storage,
      state.caseId,
      state.caseRevision,
    );
  }

  const serialized = serializeAccusationDraft(compiled, state, draft);
  if (serialized === null) return { ok: false };
  try {
    storage.setItem(
      storedAccusationDraftKey(state.caseId, state.caseRevision),
      serialized,
    );
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export function clearStoredAccusationDraft(
  storage: InvestigationStorage | null,
  caseId: string,
  caseRevision: number,
): { ok: boolean } {
  if (storage === null) return { ok: false };
  try {
    storage.removeItem(storedAccusationDraftKey(caseId, caseRevision));
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
