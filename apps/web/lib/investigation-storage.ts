import {
  createInvestigationSnapshot,
  restoreInvestigationSnapshot,
  type CompiledCase,
  type DomainError,
  type InvestigationState,
} from "@mystery-panels/domain";

export interface InvestigationStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface InvestigationStorageSource {
  readonly localStorage: InvestigationStorage;
}

export type StoredInvestigationLoad =
  | { status: "empty" }
  | { status: "restored"; state: InvestigationState }
  | { status: "invalid"; error: DomainError }
  | { status: "unavailable" };

export type StorageMutationResult = { ok: true } | { ok: false };

export type InvestigationStorageUpdateDecision =
  | "unchanged"
  | "write"
  | "remove"
  | "conflict";

const STORAGE_KEY_PREFIX = "mystery-panels:investigation";
const UTF16_BYTES_PER_CODE_UNIT = 2;

export const MAX_STORED_INVESTIGATION_UTF16_BYTES = 1024 * 1024;

function serializedUtf16ByteLength(serialized: string): number {
  return serialized.length * UTF16_BYTES_PER_CODE_UNIT;
}

function storedInvestigationTooLargeError(
  serialized: string,
): DomainError {
  return {
    code: "INVALID_SAVE_DATA",
    message: "저장 데이터가 허용된 크기를 초과했습니다.",
    details: {
      reason: "save-data-too-large",
      actualUtf16Bytes: serializedUtf16ByteLength(serialized),
      maxUtf16Bytes: MAX_STORED_INVESTIGATION_UTF16_BYTES,
    },
  };
}

function isWithinStoredInvestigationSizeLimit(serialized: string): boolean {
  return (
    serializedUtf16ByteLength(serialized) <=
    MAX_STORED_INVESTIGATION_UTF16_BYTES
  );
}

/**
 * Gets the browser storage without letting a blocked `localStorage` getter
 * escape as a SecurityError. Passing a source keeps this helper testable
 * without a browser global.
 */
export function getBrowserInvestigationStorage(
  source: InvestigationStorageSource | null | undefined =
    typeof window === "undefined" ? undefined : window,
): InvestigationStorage | null {
  try {
    return source?.localStorage ?? null;
  } catch {
    return null;
  }
}

export function storedInvestigationKey(
  caseId: string,
  caseRevision: number,
): string {
  return `${STORAGE_KEY_PREFIX}:${encodeURIComponent(caseId)}:r${caseRevision}`;
}

/** Returns the canonical persisted representation, or null when unsafe to save. */
export function serializeInvestigationState(
  state: InvestigationState,
): string | null {
  try {
    const serialized = JSON.stringify(createInvestigationSnapshot(state));
    return isWithinStoredInvestigationSizeLimit(serialized) ? serialized : null;
  } catch {
    return null;
  }
}

/**
 * Normalizes the two persisted representations of a fresh investigation.
 * A missing key and a valid zero-event snapshot both mean "no progress".
 * `undefined` is reserved for a state that cannot be serialized safely.
 */
export function comparableStoredInvestigationValue(
  state: InvestigationState,
): string | null | undefined {
  if (state.events.length === 0) return null;
  return serializeInvestigationState(state) ?? undefined;
}

/**
 * Pure compare-and-swap boundary used by the React persistence adapter.
 * A caller may replace remote data only when it still matches the base that
 * caller previously observed. Force is reserved for an explicit user choice.
 */
export function decideInvestigationStorageUpdate({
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
}): InvestigationStorageUpdateDecision {
  if (force) return localValue === null ? "remove" : "write";
  if (localValue === remoteValue) return "unchanged";
  if (!hasPersistedBase || remoteValue !== persistedBase) return "conflict";
  return localValue === null ? "remove" : "write";
}

export function loadStoredInvestigation(
  storage: InvestigationStorage | null,
  compiled: CompiledCase,
): StoredInvestigationLoad {
  if (storage === null) return { status: "unavailable" };

  let serialized: string | null;
  try {
    serialized = storage.getItem(
      storedInvestigationKey(
        compiled.definition.meta.id,
        compiled.definition.meta.revision,
      ),
    );
  } catch {
    return { status: "unavailable" };
  }

  if (serialized === null) return { status: "empty" };
  if (!isWithinStoredInvestigationSizeLimit(serialized)) {
    return {
      status: "invalid",
      error: storedInvestigationTooLargeError(serialized),
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized) as unknown;
  } catch {
    return {
      status: "invalid",
      error: {
        code: "INVALID_SAVE_DATA",
        message: "저장 데이터가 올바른 JSON이 아닙니다.",
        details: {},
      },
    };
  }

  const restored = restoreInvestigationSnapshot(compiled, parsed);
  if (!restored.ok) {
    return { status: "invalid", error: restored.error };
  }
  return { status: "restored", state: restored.value };
}

export function saveStoredInvestigation(
  storage: InvestigationStorage | null,
  state: InvestigationState,
): StorageMutationResult {
  if (storage === null) return { ok: false };

  const serialized = serializeInvestigationState(state);
  if (serialized === null) return { ok: false };

  try {
    storage.setItem(
      storedInvestigationKey(state.caseId, state.caseRevision),
      serialized,
    );
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export function clearStoredInvestigation(
  storage: InvestigationStorage | null,
  caseId: string,
  caseRevision: number,
): StorageMutationResult {
  if (storage === null) return { ok: false };

  try {
    storage.removeItem(storedInvestigationKey(caseId, caseRevision));
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
