import {
  deepStrictEqual,
  equal,
  match,
  ok,
} from "node:assert/strict";
import { describe, test } from "node:test";

import {
  compileCase,
  createInitialState,
  execute,
  MAX_INVESTIGATION_SNAPSHOT_EVENTS,
} from "@mystery-panels/domain";
import { closedArchiveCase } from "@mystery-panels/domain/sample-case";

import {
  MAX_STORED_INVESTIGATION_UTF16_BYTES,
  clearStoredInvestigation,
  comparableStoredInvestigationValue,
  decideInvestigationStorageUpdate,
  getBrowserInvestigationStorage,
  loadStoredInvestigation,
  saveStoredInvestigation,
  serializeInvestigationState,
  storedInvestigationKey,
} from "../.storage-test-dist/investigation-storage.js";
import { resolveDemoPreview } from "../.storage-test-dist/preview.js";

class FakeStorage {
  constructor(entries = []) {
    this.entries = new Map(entries);
    this.getCalls = [];
    this.setCalls = [];
    this.removeCalls = [];
  }

  getItem(key) {
    this.getCalls.push(key);
    return this.entries.get(key) ?? null;
  }

  setItem(key, value) {
    this.setCalls.push([key, value]);
    this.entries.set(key, value);
  }

  removeItem(key) {
    this.removeCalls.push(key);
    this.entries.delete(key);
  }
}

function compiledFixture() {
  const result = compileCase(closedArchiveCase);
  equal(result.ok, true, "the sample case must compile");
  if (!result.ok) throw new Error("sample case did not compile");
  return result.value;
}

function storageThatThrows(method) {
  return {
    getItem() {
      if (method === "getItem") throw new Error("getItem blocked");
      return null;
    },
    setItem() {
      if (method === "setItem") throw new Error("setItem blocked");
    },
    removeItem() {
      if (method === "removeItem") throw new Error("removeItem blocked");
    },
  };
}

describe("investigation storage", () => {
  test("returns empty when the selected case has no saved investigation", () => {
    const storage = new FakeStorage();
    const compiled = compiledFixture();

    deepStrictEqual(loadStoredInvestigation(storage, compiled), {
      status: "empty",
    });
    deepStrictEqual(storage.getCalls, [
      storedInvestigationKey(
        compiled.definition.meta.id,
        compiled.definition.meta.revision,
      ),
    ]);
  });

  test("round-trips a canonical investigation snapshot", () => {
    const storage = new FakeStorage();
    const compiled = compiledFixture();
    const state = createInitialState(compiled);

    deepStrictEqual(saveStoredInvestigation(storage, state), { ok: true });
    const serialized = serializeInvestigationState(state);
    ok(serialized !== null);
    equal(
      storage.entries.get(storedInvestigationKey(state.caseId, state.caseRevision)),
      serialized,
    );

    deepStrictEqual(loadStoredInvestigation(storage, compiled), {
      status: "restored",
      state,
    });
  });

  test("treats an absent key and a zero-event snapshot as the same CAS value", () => {
    const compiled = compiledFixture();
    const emptyState = createInitialState(compiled);
    equal(comparableStoredInvestigationValue(emptyState), null);

    const storage = new FakeStorage();
    deepStrictEqual(saveStoredInvestigation(storage, emptyState), { ok: true });
    const loaded = loadStoredInvestigation(storage, compiled);
    equal(loaded.status, "restored");
    if (loaded.status !== "restored") throw new Error("expected empty snapshot");
    equal(comparableStoredInvestigationValue(loaded.state), null);

    equal(
      decideInvestigationStorageUpdate({
        localValue: null,
        remoteValue: null,
        hasPersistedBase: false,
        persistedBase: null,
      }),
      "unchanged",
    );
  });

  test("requires a matching observed base before replacing remote progress", () => {
    const compiled = compiledFixture();
    const initial = createInitialState(compiled);
    const firstLocationId = compiled.definition.entryLocationIds[0];
    ok(firstLocationId);
    const execution = execute(compiled, initial, {
      type: "VisitLocation",
      commandId: "storage-cas-progress",
      locationId: firstLocationId,
    });
    equal(execution.ok, true);
    if (!execution.ok) throw new Error("fixture command failed");
    const localValue = comparableStoredInvestigationValue(execution.value.state);
    ok(typeof localValue === "string");

    equal(
      decideInvestigationStorageUpdate({
        localValue,
        remoteValue: null,
        hasPersistedBase: true,
        persistedBase: null,
      }),
      "write",
    );
    equal(
      decideInvestigationStorageUpdate({
        localValue,
        remoteValue: null,
        hasPersistedBase: false,
        persistedBase: null,
      }),
      "conflict",
    );
    equal(
      decideInvestigationStorageUpdate({
        localValue,
        remoteValue: "other-tab-progress",
        hasPersistedBase: true,
        persistedBase: null,
      }),
      "conflict",
    );
    equal(
      decideInvestigationStorageUpdate({
        localValue: null,
        remoteValue: localValue,
        hasPersistedBase: false,
        persistedBase: null,
        force: true,
      }),
      "remove",
    );
  });

  test("safely obtains browser storage even when the getter throws", () => {
    const storage = new FakeStorage();
    equal(getBrowserInvestigationStorage(), null);
    equal(getBrowserInvestigationStorage({ localStorage: storage }), storage);
    equal(getBrowserInvestigationStorage(null), null);

    const blockedSource = {};
    Object.defineProperty(blockedSource, "localStorage", {
      get() {
        throw new Error("localStorage blocked");
      },
    });
    equal(getBrowserInvestigationStorage(blockedSource), null);
  });

  test("turns storage method failures and nullable storage into result values", () => {
    const compiled = compiledFixture();
    const state = createInitialState(compiled);

    deepStrictEqual(loadStoredInvestigation(null, compiled), {
      status: "unavailable",
    });
    deepStrictEqual(
      loadStoredInvestigation(storageThatThrows("getItem"), compiled),
      { status: "unavailable" },
    );
    deepStrictEqual(saveStoredInvestigation(null, state), { ok: false });
    deepStrictEqual(
      saveStoredInvestigation(storageThatThrows("setItem"), state),
      { ok: false },
    );
    deepStrictEqual(
      clearStoredInvestigation(null, state.caseId, state.caseRevision),
      { ok: false },
    );
    deepStrictEqual(
      clearStoredInvestigation(
        storageThatThrows("removeItem"),
        state.caseId,
        state.caseRevision,
      ),
      { ok: false },
    );
  });

  test("rejects oversized strings before parsing or writing storage", () => {
    const compiled = compiledFixture();
    const key = storedInvestigationKey(
      compiled.definition.meta.id,
      compiled.definition.meta.revision,
    );
    const oversized = "x".repeat(
      MAX_STORED_INVESTIGATION_UTF16_BYTES / 2 + 1,
    );
    const loadStorage = new FakeStorage([[key, oversized]]);

    const loaded = loadStoredInvestigation(loadStorage, compiled);
    equal(loaded.status, "invalid");
    if (loaded.status !== "invalid") throw new Error("expected invalid save");
    equal(loaded.error.code, "INVALID_SAVE_DATA");
    equal(loaded.error.details.reason, "save-data-too-large");
    equal(
      loaded.error.details.actualUtf16Bytes,
      MAX_STORED_INVESTIGATION_UTF16_BYTES + 2,
    );

    const state = createInitialState(compiled);
    state.events = Array.from(
      { length: MAX_INVESTIGATION_SNAPSHOT_EVENTS },
      (_, index) => ({
        type: "LocationVisited",
        commandId: `size-${String(index).padStart(4, "0")}-${"x".repeat(110)}`,
        caseId: state.caseId,
        caseRevision: state.caseRevision,
        locationId: "loc_records",
      }),
    );
    const saveStorage = new FakeStorage();
    equal(serializeInvestigationState(state), null);
    deepStrictEqual(saveStoredInvestigation(saveStorage, state), { ok: false });
    equal(saveStorage.setCalls.length, 0);
  });

  test("reports corrupt JSON and removes only the requested case key", () => {
    const compiled = compiledFixture();
    const key = storedInvestigationKey(
      compiled.definition.meta.id,
      compiled.definition.meta.revision,
    );
    const otherKey = storedInvestigationKey("another-case", 1);
    const storage = new FakeStorage([
      [key, "{not valid JSON"],
      [otherKey, "untouched"],
    ]);

    const loaded = loadStoredInvestigation(storage, compiled);
    equal(loaded.status, "invalid");
    if (loaded.status !== "invalid") throw new Error("expected invalid save");
    equal(loaded.error.code, "INVALID_SAVE_DATA");
    match(loaded.error.message, /JSON/);

    deepStrictEqual(
      clearStoredInvestigation(
        storage,
        compiled.definition.meta.id,
        compiled.definition.meta.revision,
      ),
      { ok: true },
    );
    equal(storage.entries.has(key), false);
    equal(storage.entries.get(otherKey), "untouched");
    deepStrictEqual(storage.removeCalls, [key]);
  });
});

describe("demo preview isolation", () => {
  test("enables capture checkpoints only for the development showcase", () => {
    deepStrictEqual(
      resolveDemoPreview("accusation", "development", "closed_archive"),
      { enabled: true, phase: "accusation" },
    );
    deepStrictEqual(
      resolveDemoPreview("accusation", "development", "case_blackout"),
      { enabled: false, phase: "briefing" },
    );
    deepStrictEqual(
      resolveDemoPreview("accusation", "production", "closed_archive"),
      { enabled: false, phase: "briefing" },
    );
  });
});
