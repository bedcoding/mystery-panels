"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createInitialState,
  type CompiledCase,
  type DomainError,
  type InvestigationState,
} from "@mystery-panels/domain";
import {
  clearStoredInvestigation,
  comparableStoredInvestigationValue,
  decideInvestigationStorageUpdate,
  getBrowserInvestigationStorage,
  loadStoredInvestigation,
  saveStoredInvestigation,
  storedInvestigationKey,
  type InvestigationStorage,
  type StoredInvestigationLoad,
} from "./investigation-storage";

export type PersistenceStatus =
  | "restoring"
  | "ready"
  | "saved"
  | "invalid"
  | "unavailable"
  | "conflict"
  | "preview";

export type PersistenceNotice = {
  kind: "info" | "error" | "success";
  message: string;
};

type PendingConflict =
  | { kind: "restored"; state: InvestigationState }
  | { kind: "empty"; state: InvestigationState }
  | { kind: "invalid"; error: DomainError };

type PersistResult = "saved" | "unchanged" | "unavailable" | "conflict";

function stateBelongsToCase(
  state: InvestigationState,
  compiled: CompiledCase,
): boolean {
  return (
    state.caseId === compiled.definition.meta.id &&
    state.caseRevision === compiled.definition.meta.revision
  );
}

function serializedLoadedState(
  loaded: StoredInvestigationLoad,
): string | null | undefined {
  if (loaded.status === "empty") return null;
  if (loaded.status === "restored") {
    return comparableStoredInvestigationValue(loaded.state);
  }
  return undefined;
}

export function useInvestigationPersistence({
  previewMode,
  compiledCase,
  state,
  onStateLoaded,
  onNotice,
}: {
  previewMode: boolean;
  compiledCase: CompiledCase;
  state: InvestigationState;
  onStateLoaded: (state: InvestigationState) => void;
  onNotice: (notice: PersistenceNotice) => void;
}) {
  const caseKey = storedInvestigationKey(
    compiledCase.definition.meta.id,
    compiledCase.definition.meta.revision,
  );
  const [status, setStatus] = useState<PersistenceStatus>(
    previewMode ? "preview" : "restoring",
  );
  const [error, setError] = useState<DomainError | null>(null);
  const [pendingConflict, setPendingConflict] =
    useState<PendingConflict | null>(null);

  const storageRef = useRef<InvestigationStorage | null>(null);
  const memoryByCaseRef = useRef(new Map<string, InvestigationState>());
  const persistedBaseByCaseRef = useRef(new Map<string, string | null>());
  const conflictRef = useRef(false);
  const loadedTokenRef = useRef<string | null>(null);
  const stateRef = useRef(state);
  const compiledRef = useRef(compiledCase);
  const statusRef = useRef(status);
  const onStateLoadedRef = useRef(onStateLoaded);
  const onNoticeRef = useRef(onNotice);

  stateRef.current = state;
  compiledRef.current = compiledCase;
  statusRef.current = status;
  onStateLoadedRef.current = onStateLoaded;
  onNoticeRef.current = onNotice;

  const markConflict = useCallback(
    (loaded: StoredInvestigationLoad, compiled: CompiledCase) => {
      conflictRef.current = true;
      if (loaded.status === "restored") {
        setPendingConflict({ kind: "restored", state: loaded.state });
        setError(null);
      } else if (loaded.status === "empty") {
        setPendingConflict({
          kind: "empty",
          state: createInitialState(compiled),
        });
        setError(null);
      } else if (loaded.status === "invalid") {
        setPendingConflict({ kind: "invalid", error: loaded.error });
        setError(loaded.error);
      }
      setStatus("conflict");
    },
    [],
  );

  const markUnavailable = useCallback((message: string) => {
    storageRef.current = null;
    setStatus("unavailable");
    onNoticeRef.current({ kind: "error", message });
  }, []);

  const persistStateSafely = useCallback(
    (
      current: InvestigationState,
      compiled: CompiledCase,
      key: string,
      force: boolean,
    ): PersistResult => {
      const localStoredValue = comparableStoredInvestigationValue(current);
      if (localStoredValue === undefined) {
        markUnavailable(
          "조사 기록이 저장 한도를 넘었거나 직렬화할 수 없습니다. 현재 탭의 기록은 유지됩니다.",
        );
        return "unavailable";
      }

      if (
        storageRef.current === null ||
        statusRef.current === "unavailable"
      ) {
        storageRef.current = getBrowserInvestigationStorage();
      }
      const storage = storageRef.current;
      if (storage === null) {
        markUnavailable(
          "브라우저 저장소를 사용할 수 없습니다. 현재 탭의 기록은 유지됩니다.",
        );
        return "unavailable";
      }

      if (!force) {
        const remote = loadStoredInvestigation(storage, compiled);
        if (remote.status === "unavailable") {
          markUnavailable(
            "조사 기록을 저장하지 못했습니다. 현재 탭의 기록은 유지됩니다.",
          );
          return "unavailable";
        }
        if (remote.status === "invalid") {
          markConflict(remote, compiled);
          return "conflict";
        }

        const remoteStoredValue = serializedLoadedState(remote);
        if (remoteStoredValue === undefined) {
          markConflict(remote, compiled);
          return "conflict";
        }

        const bases = persistedBaseByCaseRef.current;
        const decision = decideInvestigationStorageUpdate({
          localValue: localStoredValue,
          remoteValue: remoteStoredValue,
          hasPersistedBase: bases.has(key),
          persistedBase: bases.get(key) ?? null,
        });
        if (decision === "unchanged") {
          bases.set(key, localStoredValue);
          setStatus(current.events.length > 0 ? "saved" : "ready");
          return "unchanged";
        }
        if (decision === "conflict") {
          markConflict(remote, compiled);
          return "conflict";
        }
      }

      const decision = decideInvestigationStorageUpdate({
        localValue: localStoredValue,
        remoteValue: localStoredValue,
        hasPersistedBase: true,
        persistedBase: localStoredValue,
        force: true,
      });
      const saved =
        decision === "remove"
          ? clearStoredInvestigation(
              storage,
              compiled.definition.meta.id,
              compiled.definition.meta.revision,
            )
          : saveStoredInvestigation(storage, current);
      if (!saved.ok) {
        markUnavailable(
          "조사 기록을 저장하지 못했습니다. 현재 탭의 기록은 유지됩니다.",
        );
        return "unavailable";
      }

      persistedBaseByCaseRef.current.set(key, localStoredValue);
      setStatus(current.events.length > 0 ? "saved" : "ready");
      return "saved";
    },
    [markConflict, markUnavailable],
  );

  /**
   * Domain commands call this before publishing their next React state. Since
   * Web Storage is synchronous, a successful return from the CAS path means
   * the render that contains the new investigation state is already durable.
   */
  const persistBeforeStateChange = useCallback(
    (nextState: InvestigationState): PersistResult | "skipped" => {
      if (previewMode) return "skipped";

      const compiled = compiledRef.current;
      if (!stateBelongsToCase(nextState, compiled)) {
        markUnavailable(
          "현재 사건과 일치하지 않는 조사 상태는 저장하지 않았습니다. 현재 탭의 기록은 유지됩니다.",
        );
        return "unavailable";
      }

      const key = storedInvestigationKey(
        compiled.definition.meta.id,
        compiled.definition.meta.revision,
      );
      memoryByCaseRef.current.set(key, nextState);
      if (conflictRef.current || statusRef.current === "conflict") {
        return "conflict";
      }
      if (
        statusRef.current === "restoring" ||
        statusRef.current === "invalid"
      ) return "skipped";

      return persistStateSafely(nextState, compiled, key, false);
    },
    [markUnavailable, persistStateSafely, previewMode],
  );

  useEffect(() => {
    const loadToken = `${previewMode ? "preview" : "play"}:${caseKey}`;
    if (loadedTokenRef.current === loadToken) return;
    loadedTokenRef.current = loadToken;
    conflictRef.current = false;
    setPendingConflict(null);
    setError(null);

    if (previewMode) {
      setStatus("preview");
      return;
    }

    setStatus("restoring");
    const storage = getBrowserInvestigationStorage();
    storageRef.current = storage;
    const loaded = loadStoredInvestigation(storage, compiledCase);
    const memoryState = memoryByCaseRef.current.get(caseKey);

    if (loaded.status === "unavailable") {
      const nextState = memoryState ?? createInitialState(compiledCase);
      memoryByCaseRef.current.set(caseKey, nextState);
      onStateLoadedRef.current(nextState);
      markUnavailable(
        "브라우저 저장소를 사용할 수 없어 사건별 기록을 현재 탭에서만 유지합니다.",
      );
      return;
    }

    if (memoryState) {
      if (loaded.status === "invalid") {
        onStateLoadedRef.current(memoryState);
        markConflict(loaded, compiledCase);
        return;
      }

      const remoteSerialized = serializedLoadedState(loaded);
      const memorySerialized = comparableStoredInvestigationValue(memoryState);
      const bases = persistedBaseByCaseRef.current;
      if (
        memorySerialized !== undefined &&
        remoteSerialized !== undefined &&
        remoteSerialized === memorySerialized
      ) {
        bases.set(caseKey, remoteSerialized);
        onStateLoadedRef.current(memoryState);
        setStatus(memoryState.events.length > 0 ? "saved" : "ready");
        return;
      }
      if (
        remoteSerialized !== undefined &&
        bases.has(caseKey) &&
        remoteSerialized === bases.get(caseKey)
      ) {
        onStateLoadedRef.current(memoryState);
        setStatus("ready");
        return;
      }

      onStateLoadedRef.current(memoryState);
      markConflict(loaded, compiledCase);
      return;
    }

    if (loaded.status === "invalid") {
      onStateLoadedRef.current(createInitialState(compiledCase));
      setError(loaded.error);
      setStatus("invalid");
      return;
    }

    const nextState =
      loaded.status === "restored"
        ? loaded.state
        : createInitialState(compiledCase);
    memoryByCaseRef.current.set(caseKey, nextState);
    persistedBaseByCaseRef.current.set(
      caseKey,
      serializedLoadedState(loaded) ?? null,
    );
    onStateLoadedRef.current(nextState);
    setStatus(nextState.events.length > 0 ? "saved" : "ready");
    if (loaded.status === "restored" && nextState.events.length > 0) {
      onNoticeRef.current({
        kind: "info",
        message: `${compiledCase.definition.meta.title}의 저장된 조사 기록을 이어갑니다.`,
      });
    }
  }, [caseKey, compiledCase, markConflict, markUnavailable, previewMode]);

  useEffect(() => {
    if (
      previewMode ||
      status === "restoring" ||
      status === "invalid" ||
      !stateBelongsToCase(state, compiledCase)
    ) {
      return;
    }

    memoryByCaseRef.current.set(caseKey, state);
    if (
      status === "conflict" ||
      state.events.length === 0 ||
      conflictRef.current
    ) {
      return;
    }

    const result = persistStateSafely(state, compiledCase, caseKey, false);
    if (
      status === "unavailable" &&
      (result === "saved" || result === "unchanged")
    ) {
      onNoticeRef.current({
        kind: "success",
        message: "브라우저 저장소가 다시 연결되어 현재 조사 기록을 저장했습니다.",
      });
    }
  }, [caseKey, compiledCase, persistStateSafely, previewMode, state, status]);

  useEffect(() => {
    if (previewMode) return;

    const onStorage = (event: StorageEvent) => {
      if (event.key !== caseKey && event.key !== null) return;
      const storage = storageRef.current ?? getBrowserInvestigationStorage();
      storageRef.current = storage;
      const remote = loadStoredInvestigation(storage, compiledCase);
      if (remote.status === "unavailable") {
        markUnavailable(
          "다른 탭의 저장 변경을 확인할 수 없습니다. 현재 탭의 기록은 유지됩니다.",
        );
        return;
      }

      const current = stateRef.current;
      const localSerialized = comparableStoredInvestigationValue(current);
      const remoteSerialized = serializedLoadedState(remote);
      if (
        remote.status !== "invalid" &&
        localSerialized !== undefined &&
        remoteSerialized !== undefined &&
        remoteSerialized === localSerialized
      ) {
        persistedBaseByCaseRef.current.set(caseKey, remoteSerialized);
        conflictRef.current = false;
        setPendingConflict(null);
        setError(null);
        setStatus(current.events.length > 0 ? "saved" : "ready");
        return;
      }

      markConflict(remote, compiledCase);
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [caseKey, compiledCase, markConflict, markUnavailable, previewMode]);

  const prepareCaseChange = useCallback((): boolean => {
    if (previewMode) return true;
    if (conflictRef.current || statusRef.current === "conflict") {
      onNoticeRef.current({
        kind: "error",
        message: "다른 탭의 기록과 충돌을 먼저 해결한 뒤 사건을 바꿔 주세요.",
      });
      return false;
    }

    const current = stateRef.current;
    const compiled = compiledRef.current;
    const currentKey = storedInvestigationKey(
      compiled.definition.meta.id,
      compiled.definition.meta.revision,
    );
    if (
      statusRef.current !== "invalid" &&
      stateBelongsToCase(current, compiled)
    ) {
      memoryByCaseRef.current.set(currentKey, current);
      if (current.events.length > 0) {
        const result = persistStateSafely(current, compiled, currentKey, false);
        if (result === "conflict") return false;
        if (result === "unavailable") {
          onNoticeRef.current({
            kind: "error",
            message:
              "저장하지 못한 진행은 현재 탭의 사건별 메모리에 보관했습니다.",
          });
        }
      }
    }
    setStatus("restoring");
    return true;
  }, [persistStateSafely, previewMode]);

  const retry = useCallback(() => {
    const compiled = compiledRef.current;
    const key = storedInvestigationKey(
      compiled.definition.meta.id,
      compiled.definition.meta.revision,
    );
    const storage = getBrowserInvestigationStorage();
    storageRef.current = storage;
    const loaded = loadStoredInvestigation(storage, compiled);
    if (loaded.status === "unavailable") {
      markUnavailable(
        "브라우저 저장소를 사용할 수 없어 현재 탭의 기록만 유지합니다.",
      );
      return;
    }
    if (loaded.status === "invalid") {
      setError(loaded.error);
      setStatus("invalid");
      return;
    }

    const nextState =
      loaded.status === "restored" ? loaded.state : createInitialState(compiled);
    memoryByCaseRef.current.set(key, nextState);
    persistedBaseByCaseRef.current.set(
      key,
      serializedLoadedState(loaded) ?? null,
    );
    conflictRef.current = false;
    setPendingConflict(null);
    setError(null);
    setStatus(nextState.events.length > 0 ? "saved" : "ready");
    onStateLoadedRef.current(nextState);
    onNoticeRef.current({
      kind: "success",
      message:
        nextState.events.length > 0
          ? "저장된 조사 기록을 다시 불러왔습니다."
          : "저장 기록이 없어 새 조사로 시작합니다.",
    });
  }, [markUnavailable]);

  const retrySave = useCallback((): boolean => {
    if (previewMode || conflictRef.current) return false;

    const current = stateRef.current;
    const compiled = compiledRef.current;
    if (!stateBelongsToCase(current, compiled)) {
      markUnavailable(
        "현재 사건과 일치하지 않는 조사 상태는 저장하지 않았습니다. 현재 탭의 기록은 유지됩니다.",
      );
      return false;
    }

    const key = storedInvestigationKey(
      compiled.definition.meta.id,
      compiled.definition.meta.revision,
    );
    memoryByCaseRef.current.set(key, current);
    storageRef.current = getBrowserInvestigationStorage();
    const result = persistStateSafely(current, compiled, key, false);
    if (result !== "saved" && result !== "unchanged") return false;

    onNoticeRef.current({
      kind: "success",
      message:
        current.events.length > 0
          ? "현재 탭의 조사 기록을 안전하게 저장했습니다."
          : "저장소와 현재의 빈 조사 상태를 다시 확인했습니다.",
    });
    return true;
  }, [markUnavailable, persistStateSafely, previewMode]);

  const reset = useCallback(
    (freshState: InvestigationState): boolean => {
      if (previewMode) return false;
      const compiled = compiledRef.current;
      const key = storedInvestigationKey(
        compiled.definition.meta.id,
        compiled.definition.meta.revision,
      );
      const storage = storageRef.current ?? getBrowserInvestigationStorage();
      storageRef.current = storage;
      const cleared = clearStoredInvestigation(
        storage,
        compiled.definition.meta.id,
        compiled.definition.meta.revision,
      );

      memoryByCaseRef.current.set(key, freshState);
      conflictRef.current = false;
      setPendingConflict(null);
      setError(null);
      if (cleared.ok) {
        persistedBaseByCaseRef.current.set(key, null);
        setStatus("ready");
      } else {
        persistedBaseByCaseRef.current.delete(key);
        markUnavailable(
          "현재 탭의 조사는 초기화했지만 브라우저 저장 기록은 삭제하지 못했습니다.",
        );
      }
      return cleared.ok;
    },
    [markUnavailable, previewMode],
  );

  const loadOtherTab = useCallback((): boolean => {
    if (!pendingConflict || pendingConflict.kind === "invalid") return false;
    const compiled = compiledRef.current;
    const key = storedInvestigationKey(
      compiled.definition.meta.id,
      compiled.definition.meta.revision,
    );
    const nextState = pendingConflict.state;
    const serialized = comparableStoredInvestigationValue(nextState);
    if (serialized === undefined) {
      markUnavailable(
        "다른 탭의 조사 기록을 현재 저장 형식으로 직렬화할 수 없습니다.",
      );
      return false;
    }
    memoryByCaseRef.current.set(key, nextState);
    persistedBaseByCaseRef.current.set(key, serialized);
    conflictRef.current = false;
    setPendingConflict(null);
    setError(null);
    setStatus(nextState.events.length > 0 ? "saved" : "ready");
    onStateLoadedRef.current(nextState);
    onNoticeRef.current({
      kind: "success",
      message: "다른 탭의 조사 기록을 불러왔습니다.",
    });
    return true;
  }, [markUnavailable, pendingConflict]);

  const overwriteWithCurrentTab = useCallback((): boolean => {
    const current = stateRef.current;
    const compiled = compiledRef.current;
    const key = storedInvestigationKey(
      compiled.definition.meta.id,
      compiled.definition.meta.revision,
    );
    const result = persistStateSafely(current, compiled, key, true);
    if (result !== "saved" && result !== "unchanged") return false;
    conflictRef.current = false;
    setPendingConflict(null);
    setError(null);
    setStatus(current.events.length > 0 ? "saved" : "ready");
    onNoticeRef.current({
      kind: "success",
      message:
        current.events.length > 0
          ? "현재 탭의 조사 기록으로 저장소를 덮어썼습니다."
          : "현재 탭의 빈 조사 상태에 맞춰 저장 기록을 삭제했습니다.",
    });
    return true;
  }, [persistStateSafely]);

  return {
    status,
    error,
    persistBeforeStateChange,
    prepareCaseChange,
    retry,
    retrySave,
    reset,
    loadOtherTab,
    overwriteWithCurrentTab,
    canLoadOtherTab:
      pendingConflict !== null && pendingConflict.kind !== "invalid",
  };
}
