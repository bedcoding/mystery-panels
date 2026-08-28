import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { describe, test } from "node:test";

import {
  compileCase,
  createInitialState,
  execute,
} from "@mystery-panels/domain";
import { closedArchiveCase } from "@mystery-panels/domain/sample-case";

import {
  ACCUSATION_DRAFT_STORAGE_SCHEMA_VERSION,
  MAX_STORED_ACCUSATION_DRAFT_UTF16_BYTES,
  clearStoredAccusationDraft,
  decideAccusationDraftStorageUpdate,
  loadStoredAccusationDraft,
  parseSerializedAccusationDraft,
  saveStoredAccusationDraft,
  serializeAccusationDraft,
  storedAccusationDraftKey,
} from "../.storage-test-dist/accusation-draft-storage.js";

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

function progressedState(compiled) {
  const initial = createInitialState(compiled);
  const locationId = compiled.definition.entryLocationIds[0];
  ok(locationId);
  const result = execute(compiled, initial, {
    type: "VisitLocation",
    commandId: "draft-visit",
    locationId,
  });
  equal(result.ok, true);
  if (!result.ok) throw new Error("fixture visit failed");
  return result.value.state;
}

function validDraft(compiled) {
  const suspect = compiled.definition.persons.find(
    (person) => person.role === "suspect",
  );
  const method = compiled.definition.accusationForm.methods[0];
  ok(suspect);
  ok(method);
  return {
    accusation: {
      suspectId: suspect.id,
      methodId: method.id,
      timeId: "",
      motiveId: "",
    },
    supportRefs: [],
  };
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

describe("accusation draft storage", () => {
  test("round-trips a draft and accepts a later state on the same event branch", () => {
    const compiled = compiledFixture();
    const state = progressedState(compiled);
    const draft = validDraft(compiled);
    const storage = new FakeStorage();

    deepStrictEqual(
      saveStoredAccusationDraft(storage, compiled, state, draft),
      { ok: true },
    );
    deepStrictEqual(loadStoredAccusationDraft(storage, compiled, state), {
      status: "restored",
      draft,
    });

    const action = compiled.definition.actions.find(
      (candidate) =>
        candidate.locationId === compiled.definition.entryLocationIds[0],
    );
    ok(action);
    const advanced = execute(compiled, state, {
      type: "PerformAction",
      commandId: "draft-action",
      actionId: action.id,
    });
    equal(advanced.ok, true);
    if (!advanced.ok) throw new Error("fixture action failed");
    deepStrictEqual(
      loadStoredAccusationDraft(storage, compiled, advanced.value.state),
      { status: "restored", draft },
    );
  });

  test("removes an empty draft without touching another case", () => {
    const compiled = compiledFixture();
    const state = progressedState(compiled);
    const ownKey = storedAccusationDraftKey(state.caseId, state.caseRevision);
    const otherKey = storedAccusationDraftKey("other-case", 1);
    const storage = new FakeStorage([
      [ownKey, "old draft"],
      [otherKey, "untouched"],
    ]);
    const emptyDraft = {
      accusation: {
        suspectId: "",
        methodId: "",
        timeId: "",
        motiveId: "",
      },
      supportRefs: [],
    };

    deepStrictEqual(
      saveStoredAccusationDraft(storage, compiled, state, emptyDraft),
      { ok: true },
    );
    equal(storage.entries.has(ownKey), false);
    equal(storage.entries.get(otherKey), "untouched");
    deepStrictEqual(storage.removeCalls, [ownKey]);
  });

  test("fails closed when storage is blocked and ignores drafts after submission", () => {
    const compiled = compiledFixture();
    const state = progressedState(compiled);
    const draft = validDraft(compiled);

    deepStrictEqual(loadStoredAccusationDraft(null, compiled, state), {
      status: "unavailable",
    });
    deepStrictEqual(
      loadStoredAccusationDraft(storageThatThrows("getItem"), compiled, state),
      { status: "unavailable" },
    );
    deepStrictEqual(
      saveStoredAccusationDraft(null, compiled, state, draft),
      { ok: false },
    );
    deepStrictEqual(
      saveStoredAccusationDraft(
        storageThatThrows("setItem"),
        compiled,
        state,
        draft,
      ),
      { ok: false },
    );
    deepStrictEqual(
      clearStoredAccusationDraft(
        storageThatThrows("removeItem"),
        state.caseId,
        state.caseRevision,
      ),
      { ok: false },
    );
    const mismatchedStorage = new FakeStorage();
    deepStrictEqual(
      saveStoredAccusationDraft(
        mismatchedStorage,
        compiled,
        { ...state, caseId: "another-case" },
        draft,
      ),
      { ok: false },
    );
    equal(mismatchedStorage.setCalls.length, 0);

    state.accusation = {
      ...draft.accusation,
      timeId: compiled.definition.accusationForm.times[0].id,
      motiveId: compiled.definition.accusationForm.motives[0].id,
      supportRefs: [],
    };
    const storage = new FakeStorage([
      [
        storedAccusationDraftKey(state.caseId, state.caseRevision),
        "not read after submission",
      ],
    ]);
    deepStrictEqual(loadStoredAccusationDraft(storage, compiled, state), {
      status: "empty",
    });
    equal(storage.getCalls.length, 0);
  });

  test("rejects malformed, oversized, and unsupported snapshots", () => {
    const compiled = compiledFixture();
    const state = progressedState(compiled);
    const serialized = serializeAccusationDraft(
      compiled,
      state,
      validDraft(compiled),
    );
    ok(serialized);

    deepStrictEqual(
      parseSerializedAccusationDraft("{bad json", compiled, state),
      { status: "invalid", reason: "invalid-json" },
    );
    deepStrictEqual(
      parseSerializedAccusationDraft(
        "x".repeat(MAX_STORED_ACCUSATION_DRAFT_UTF16_BYTES / 2 + 1),
        compiled,
        state,
      ),
      { status: "invalid", reason: "draft-too-large" },
    );

    const withExtraKey = JSON.parse(serialized);
    withExtraKey.extra = true;
    deepStrictEqual(
      parseSerializedAccusationDraft(
        JSON.stringify(withExtraKey),
        compiled,
        state,
      ),
      { status: "invalid", reason: "invalid-shape" },
    );

    const future = JSON.parse(serialized);
    future.storageSchemaVersion =
      ACCUSATION_DRAFT_STORAGE_SCHEMA_VERSION + 1;
    deepStrictEqual(
      parseSerializedAccusationDraft(JSON.stringify(future), compiled, state),
      { status: "invalid", reason: "unsupported-version" },
    );
  });

  test("binds a draft to its case revision and event-history prefix", () => {
    const compiled = compiledFixture();
    const state = progressedState(compiled);
    const action = compiled.definition.actions.find(
      (candidate) =>
        candidate.locationId === compiled.definition.entryLocationIds[0],
    );
    ok(action);
    const advanced = execute(compiled, state, {
      type: "PerformAction",
      commandId: "draft-prefix-action",
      actionId: action.id,
    });
    equal(advanced.ok, true);
    if (!advanced.ok) throw new Error("fixture action failed");
    const advancedState = advanced.value.state;
    ok(advancedState.events.length > 1);
    const serialized = serializeAccusationDraft(
      compiled,
      advancedState,
      validDraft(compiled),
    );
    ok(serialized);

    const wrongCase = JSON.parse(serialized);
    wrongCase.caseId = "another-case";
    deepStrictEqual(
      parseSerializedAccusationDraft(
        JSON.stringify(wrongCase),
        compiled,
        advancedState,
      ),
      { status: "invalid", reason: "case-mismatch" },
    );

    const wrongRevision = JSON.parse(serialized);
    wrongRevision.caseRevision += 1;
    deepStrictEqual(
      parseSerializedAccusationDraft(
        JSON.stringify(wrongRevision),
        compiled,
        advancedState,
      ),
      { status: "invalid", reason: "case-mismatch" },
    );

    const divergentState = structuredClone(advancedState);
    divergentState.events[0] = {
      ...divergentState.events[0],
      commandId: "different-earlier-command",
    };
    deepStrictEqual(
      parseSerializedAccusationDraft(
        serialized,
        compiled,
        divergentState,
      ),
      { status: "invalid", reason: "investigation-history-mismatch" },
    );
  });

  test("requires an observed base before replacing another tab's draft", () => {
    const localValue = "local-draft";

    equal(
      decideAccusationDraftStorageUpdate({
        localValue,
        remoteValue: null,
        hasPersistedBase: true,
        persistedBase: null,
      }),
      "write",
    );
    equal(
      decideAccusationDraftStorageUpdate({
        localValue,
        remoteValue: "other-tab-draft",
        hasPersistedBase: true,
        persistedBase: null,
      }),
      "conflict",
    );
    equal(
      decideAccusationDraftStorageUpdate({
        localValue: null,
        remoteValue: "old-draft",
        hasPersistedBase: true,
        persistedBase: "old-draft",
      }),
      "remove",
    );
    equal(
      decideAccusationDraftStorageUpdate({
        localValue,
        remoteValue: "other-tab-draft",
        hasPersistedBase: false,
        persistedBase: null,
      }),
      "conflict",
    );
    equal(
      decideAccusationDraftStorageUpdate({
        localValue,
        remoteValue: "other-tab-draft",
        hasPersistedBase: false,
        persistedBase: null,
        force: true,
      }),
      "write",
    );
  });

  test("validates accusation options and every acquired support reference", () => {
    const compiled = compiledFixture();
    const state = progressedState(compiled);
    const serialized = serializeAccusationDraft(
      compiled,
      state,
      validDraft(compiled),
    );
    ok(serialized);

    const unknownOption = JSON.parse(serialized);
    unknownOption.accusation.suspectId = "unknown-suspect";
    deepStrictEqual(
      parseSerializedAccusationDraft(
        JSON.stringify(unknownOption),
        compiled,
        state,
      ),
      { status: "invalid", reason: "unknown-accusation-option" },
    );

    const finding = compiled.definition.findings[0];
    ok(finding);
    const unavailableSupport = JSON.parse(serialized);
    unavailableSupport.supportRefs = [{ kind: "finding", id: finding.id }];
    deepStrictEqual(
      parseSerializedAccusationDraft(
        JSON.stringify(unavailableSupport),
        compiled,
        state,
      ),
      { status: "invalid", reason: "support-not-acquired" },
    );

    state.learnedFindingIds.push(finding.id);
    const acquiredDraft = {
      ...validDraft(compiled),
      supportRefs: [{ kind: "finding", id: finding.id }],
    };
    const acquiredSerialized = serializeAccusationDraft(
      compiled,
      state,
      acquiredDraft,
    );
    ok(acquiredSerialized);
    deepStrictEqual(
      parseSerializedAccusationDraft(acquiredSerialized, compiled, state),
      { status: "restored", draft: acquiredDraft },
    );

    const duplicate = JSON.parse(acquiredSerialized);
    duplicate.supportRefs.push({ ...duplicate.supportRefs[0] });
    deepStrictEqual(
      parseSerializedAccusationDraft(
        JSON.stringify(duplicate),
        compiled,
        state,
      ),
      { status: "invalid", reason: "duplicate-support" },
    );
  });

  test("rejects more support references than the authored form allows", () => {
    const compiled = compiledFixture();
    const state = progressedState(compiled);
    state.learnedFindingIds = compiled.definition.findings.map(({ id }) => id);
    state.obtainedStatementIds = compiled.definition.statements.map(({ id }) => id);
    state.identifiedContradictionIds = compiled.definition.contradictions.map(
      ({ id }) => id,
    );
    const serialized = serializeAccusationDraft(
      compiled,
      state,
      validDraft(compiled),
    );
    ok(serialized);

    const tooMany = JSON.parse(serialized);
    const candidates = [
      ...state.learnedFindingIds.map((id) => ({ kind: "finding", id })),
      ...state.obtainedStatementIds.map((id) => ({ kind: "statement", id })),
      ...state.identifiedContradictionIds.map((id) => ({
        kind: "contradiction",
        id,
      })),
    ];
    tooMany.supportRefs = candidates.slice(
      0,
      compiled.definition.accusationForm.maxSupportRefs + 1,
    );
    equal(
      tooMany.supportRefs.length,
      compiled.definition.accusationForm.maxSupportRefs + 1,
    );
    deepStrictEqual(
      parseSerializedAccusationDraft(
        JSON.stringify(tooMany),
        compiled,
        state,
      ),
      { status: "invalid", reason: "too-many-supports" },
    );
  });
});
