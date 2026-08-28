"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CompiledCase,
  InvestigationState,
} from "@mystery-panels/domain";
import {
  clearStoredAccusationDraft,
  decideAccusationDraftStorageUpdate,
  isAccusationDraftEmpty,
  parseSerializedAccusationDraft,
  readStoredAccusationDraftValue,
  saveStoredAccusationDraft,
  serializeAccusationDraft,
  storedAccusationDraftKey,
  type AccusationDraftState,
} from "./accusation-draft-storage";
import { getBrowserInvestigationStorage } from "./investigation-storage";

export type AccusationDraftPersistenceStatus =
  | "ready"
  | "unavailable"
  | "conflict"
  | "preview";

type Notice = {
  kind: "info" | "error" | "success";
  message: string;
};

function draftFromSerializedValue(
  serialized: string | null,
  compiled: CompiledCase,
  state: InvestigationState,
): AccusationDraftState | null | undefined {
  if (serialized === null) return null;
  const parsed = parseSerializedAccusationDraft(serialized, compiled, state);
  return parsed.status === "restored" ? parsed.draft : undefined;
}

export function useAccusationDraftPersistence({
  previewMode,
  onNotice,
}: {
  previewMode: boolean;
  onNotice: (notice: Notice) => void;
}) {
  const [status, setStatus] = useState<AccusationDraftPersistenceStatus>(
    previewMode ? "preview" : "ready",
  );
  const [activeConflict, setActiveConflict] = useState(false);

  // A null value is an intentional in-tab tombstone. It must remain distinct
  // from a missing entry so a failed removeItem cannot resurrect an old draft.
  const memoryByCaseRef = useRef(new Map<string, string | null>());
  const persistedBaseByCaseRef = useRef(new Map<string, string | null>());
  const conflictByCaseRef = useRef(new Map<string, string | null>());
  const reportedUnavailableRef = useRef(new Set<string>());
  const reportedConflictRef = useRef(new Set<string>());
  const activeDraftKeysRef = useRef(new Set<string>());
  const activeKeyRef = useRef<string | null>(null);
  const statusRef = useRef(status);
  const onNoticeRef = useRef(onNotice);
  statusRef.current = status;
  onNoticeRef.current = onNotice;

  const markReady = useCallback((key: string) => {
    conflictByCaseRef.current.delete(key);
    reportedConflictRef.current.delete(key);
    reportedUnavailableRef.current.delete(key);
    if (activeKeyRef.current === key) {
      setActiveConflict(false);
      setStatus("ready");
    }
  }, []);

  const markUnavailable = useCallback((key: string, message: string) => {
    if (activeKeyRef.current === key) setStatus("unavailable");
    if (reportedUnavailableRef.current.has(key)) return;
    reportedUnavailableRef.current.add(key);
    onNoticeRef.current({ kind: "error", message });
  }, []);

  const markConflict = useCallback(
    (key: string, remoteValue: string | null) => {
      conflictByCaseRef.current.set(key, remoteValue);
      if (activeKeyRef.current === key) {
        setActiveConflict(true);
        setStatus("conflict");
      }
      if (reportedConflictRef.current.has(key)) return;
      reportedConflictRef.current.add(key);
      onNoticeRef.current({
        kind: "error",
        message:
          "다른 탭에서 고발 초안이 바뀌어 자동 저장을 멈췄습니다.",
      });
    },
    [],
  );

  const persist = useCallback(
    (
      compiled: CompiledCase,
      state: InvestigationState,
      draft: AccusationDraftState,
      force: boolean,
    ): boolean => {
      if (previewMode) return false;
      const key = storedAccusationDraftKey(state.caseId, state.caseRevision);
      activeKeyRef.current = key;
      if (
        state.status !== "investigating" ||
        state.accusation !== null ||
        state.caseId !== compiled.definition.meta.id ||
        state.caseRevision !== compiled.definition.meta.revision
      ) {
        activeDraftKeysRef.current.delete(key);
        return false;
      }
      activeDraftKeysRef.current.add(key);

      let localValue: string | null;
      if (isAccusationDraftEmpty(draft)) {
        localValue = null;
      } else {
        localValue = serializeAccusationDraft(compiled, state, draft);
        if (localValue === null) return false;
      }
      memoryByCaseRef.current.set(key, localValue);

      const storage = getBrowserInvestigationStorage();
      const remote = readStoredAccusationDraftValue(
        storage,
        state.caseId,
        state.caseRevision,
      );
      if (remote.status === "unavailable") {
        markUnavailable(
          key,
          "고발 초안을 저장하지 못했습니다. 현재 탭에서는 선택을 유지합니다.",
        );
        return false;
      }

      const bases = persistedBaseByCaseRef.current;
      const decision = decideAccusationDraftStorageUpdate({
        localValue,
        remoteValue: remote.value,
        hasPersistedBase: bases.has(key),
        persistedBase: bases.get(key) ?? null,
        force,
      });
      if (decision === "conflict") {
        markConflict(key, remote.value);
        return false;
      }
      if (decision === "unchanged") {
        bases.set(key, localValue);
        markReady(key);
        return true;
      }

      const saved =
        decision === "remove"
          ? clearStoredAccusationDraft(
              storage,
              state.caseId,
              state.caseRevision,
            )
          : saveStoredAccusationDraft(storage, compiled, state, draft);
      if (!saved.ok) {
        markUnavailable(
          key,
          "고발 초안을 저장하지 못했습니다. 현재 탭에서는 선택을 유지합니다.",
        );
        return false;
      }

      bases.set(key, localValue);
      markReady(key);
      return true;
    },
    [markConflict, markReady, markUnavailable, previewMode],
  );

  const restore = useCallback(
    (
      compiled: CompiledCase,
      state: InvestigationState,
    ): AccusationDraftState | null => {
      if (previewMode) return null;
      const key = storedAccusationDraftKey(state.caseId, state.caseRevision);
      activeKeyRef.current = key;
      setActiveConflict(conflictByCaseRef.current.has(key));

      const storage = getBrowserInvestigationStorage();
      if (state.status !== "investigating" || state.accusation !== null) {
        activeDraftKeysRef.current.delete(key);
        memoryByCaseRef.current.set(key, null);
        const cleared = clearStoredAccusationDraft(
          storage,
          state.caseId,
          state.caseRevision,
        );
        if (cleared.ok) {
          persistedBaseByCaseRef.current.set(key, null);
          markReady(key);
        } else {
          markUnavailable(
            key,
            "제출이 끝난 고발 초안을 브라우저 저장소에서 정리하지 못했습니다.",
          );
        }
        return null;
      }
      activeDraftKeysRef.current.add(key);

      const remote = readStoredAccusationDraftValue(
        storage,
        state.caseId,
        state.caseRevision,
      );
      if (remote.status === "unavailable") {
        markUnavailable(
          key,
          "브라우저 저장소를 사용할 수 없어 고발 초안을 현재 탭에서만 유지합니다.",
        );
        if (!memoryByCaseRef.current.has(key)) return null;
        const remembered = memoryByCaseRef.current.get(key) ?? null;
        return draftFromSerializedValue(remembered, compiled, state) ?? null;
      }

      const memory = memoryByCaseRef.current;
      const bases = persistedBaseByCaseRef.current;
      if (memory.has(key)) {
        const localValue = memory.get(key) ?? null;
        const localDraft = draftFromSerializedValue(
          localValue,
          compiled,
          state,
        );
        if (localDraft !== undefined) {
          if (remote.value === localValue) {
            bases.set(key, localValue);
            markReady(key);
            return localDraft;
          }

          if (bases.has(key) && remote.value === (bases.get(key) ?? null)) {
            const saved =
              localValue === null
                ? clearStoredAccusationDraft(
                    storage,
                    state.caseId,
                    state.caseRevision,
                  )
                : saveStoredAccusationDraft(
                    storage,
                    compiled,
                    state,
                    localDraft!,
                  );
            if (saved.ok) {
              bases.set(key, localValue);
              markReady(key);
            } else {
              markUnavailable(
                key,
                "고발 초안을 다시 저장하지 못했습니다. 현재 탭에서는 선택을 유지합니다.",
              );
            }
            return localDraft;
          }

          markConflict(key, remote.value);
          return localDraft;
        }

        memory.delete(key);
        bases.delete(key);
      }

      if (remote.value === null) {
        memory.set(key, null);
        bases.set(key, null);
        markReady(key);
        return null;
      }

      const loaded = parseSerializedAccusationDraft(
        remote.value,
        compiled,
        state,
      );
      if (loaded.status === "restored") {
        memory.set(key, remote.value);
        bases.set(key, remote.value);
        markReady(key);
        return loaded.draft;
      }

      memory.set(key, null);
      const cleared = clearStoredAccusationDraft(
        storage,
        state.caseId,
        state.caseRevision,
      );
      if (cleared.ok) {
        bases.set(key, null);
        markReady(key);
      } else {
        bases.delete(key);
        markUnavailable(
          key,
          "유효하지 않은 고발 초안을 브라우저 저장소에서 정리하지 못했습니다.",
        );
      }
      onNoticeRef.current({
        kind: "error",
        message:
          "저장된 고발 초안이 현재 조사 기록과 맞지 않아 사용하지 않았습니다.",
      });
      return null;
    },
    [markConflict, markReady, markUnavailable, previewMode],
  );

  const save = useCallback(
    (
      compiled: CompiledCase,
      state: InvestigationState,
      draft: AccusationDraftState,
    ): boolean => persist(compiled, state, draft, false),
    [persist],
  );

  const clearForCase = useCallback(
    (compiled: CompiledCase, remainActive: boolean): boolean => {
      if (previewMode) return true;
      const definition = compiled.definition;
      const key = storedAccusationDraftKey(
        definition.meta.id,
        definition.meta.revision,
      );
      activeKeyRef.current = key;
      if (remainActive) activeDraftKeysRef.current.add(key);
      else activeDraftKeysRef.current.delete(key);
      memoryByCaseRef.current.set(key, null);
      const cleared = clearStoredAccusationDraft(
        getBrowserInvestigationStorage(),
        definition.meta.id,
        definition.meta.revision,
      );
      if (cleared.ok) {
        persistedBaseByCaseRef.current.set(key, null);
        markReady(key);
        return true;
      }
      markUnavailable(
        key,
        "현재 탭의 고발 초안은 초기화했지만 브라우저 저장 기록은 삭제하지 못했습니다.",
      );
      return false;
    },
    [markReady, markUnavailable, previewMode],
  );

  const clear = useCallback(
    (compiled: CompiledCase): boolean => clearForCase(compiled, true),
    [clearForCase],
  );

  const retire = useCallback(
    (compiled: CompiledCase): boolean => clearForCase(compiled, false),
    [clearForCase],
  );

  const prepareCaseChange = useCallback((): boolean => {
    const key = activeKeyRef.current;
    if (
      key !== null &&
      (statusRef.current === "conflict" ||
        conflictByCaseRef.current.has(key))
    ) {
      onNoticeRef.current({
        kind: "error",
        message: "고발 초안 충돌을 먼저 해결한 뒤 사건을 바꿔 주세요.",
      });
      return false;
    }
    return true;
  }, []);

  const loadOtherTab = useCallback(
    (
      compiled: CompiledCase,
      state: InvestigationState,
    ): AccusationDraftState | null | undefined => {
      const key = storedAccusationDraftKey(state.caseId, state.caseRevision);
      if (!conflictByCaseRef.current.has(key)) return undefined;
      const remote = readStoredAccusationDraftValue(
        getBrowserInvestigationStorage(),
        state.caseId,
        state.caseRevision,
      );
      if (remote.status === "unavailable") {
        markUnavailable(
          key,
          "다른 탭의 고발 초안을 다시 읽지 못했습니다.",
        );
        return undefined;
      }
      const draft = draftFromSerializedValue(remote.value, compiled, state);
      if (draft === undefined) {
        onNoticeRef.current({
          kind: "error",
          message: "다른 탭의 고발 초안이 현재 조사 기록과 맞지 않습니다.",
        });
        return undefined;
      }
      memoryByCaseRef.current.set(key, remote.value);
      persistedBaseByCaseRef.current.set(key, remote.value);
      markReady(key);
      return draft;
    },
    [markReady, markUnavailable],
  );

  const overwriteWithCurrentTab = useCallback(
    (
      compiled: CompiledCase,
      state: InvestigationState,
      draft: AccusationDraftState,
    ): boolean => persist(compiled, state, draft, true),
    [persist],
  );

  const retry = useCallback(
    (
      compiled: CompiledCase,
      state: InvestigationState,
      draft: AccusationDraftState,
    ): boolean => persist(compiled, state, draft, false),
    [persist],
  );

  useEffect(() => {
    if (previewMode) {
      setStatus("preview");
      return;
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key === null) {
        const key = activeKeyRef.current;
        if (
          key !== null &&
          activeDraftKeysRef.current.has(key) &&
          memoryByCaseRef.current.has(key)
        ) {
          const localValue = memoryByCaseRef.current.get(key) ?? null;
          if (localValue === null) markReady(key);
          else markConflict(key, null);
        }
        return;
      }
      if (
        !activeDraftKeysRef.current.has(event.key) ||
        !memoryByCaseRef.current.has(event.key)
      ) {
        return;
      }

      const localValue = memoryByCaseRef.current.get(event.key) ?? null;
      if (event.newValue === localValue) {
        persistedBaseByCaseRef.current.set(event.key, localValue);
        markReady(event.key);
        return;
      }
      markConflict(event.key, event.newValue);
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [markConflict, markReady, previewMode]);

  return {
    status,
    restore,
    save,
    clear,
    retire,
    retry,
    prepareCaseChange,
    loadOtherTab,
    overwriteWithCurrentTab,
    canLoadOtherTab: activeConflict,
  };
}
