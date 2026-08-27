import { deepStrictEqual, equal } from "node:assert/strict";
import { describe, test } from "node:test";

import {
  GAME_VIEWS,
  buildGameHref,
  resolveGameRoute,
  transitionGameRoute,
} from "../.storage-test-dist/game-navigation.js";

const fallbackCaseId = "closed_archive";
const knownCaseIds = ["case_blackout", "case_misdirection"];

describe("game route resolution", () => {
  test("accepts all five game views", () => {
    deepStrictEqual(GAME_VIEWS, [
      "briefing",
      "scene",
      "interview",
      "board",
      "accusation",
    ]);

    for (const view of GAME_VIEWS) {
      deepStrictEqual(
        resolveGameRoute({
          requestedCaseId: "case_blackout",
          requestedView: view,
          knownCaseIds,
          fallbackCaseId,
        }),
        { caseId: "case_blackout", view },
      );
    }
  });

  test("falls back for missing or invalid case and view parameters", () => {
    deepStrictEqual(
      resolveGameRoute({ knownCaseIds, fallbackCaseId }),
      { caseId: fallbackCaseId, view: "briefing" },
    );
    deepStrictEqual(
      resolveGameRoute({
        requestedCaseId: "unknown-case",
        requestedView: "ending",
        knownCaseIds,
        fallbackCaseId,
      }),
      { caseId: fallbackCaseId, view: "briefing" },
    );
  });

  test("accepts the fallback case even when it is not in the known-case list", () => {
    deepStrictEqual(
      resolveGameRoute({
        requestedCaseId: fallbackCaseId,
        requestedView: "board",
        knownCaseIds,
        fallbackCaseId,
      }),
      { caseId: fallbackCaseId, view: "board" },
    );
  });
});

describe("game route transitions", () => {
  test("selecting a case opens its briefing", () => {
    deepStrictEqual(
      transitionGameRoute(
        { caseId: "case_blackout", view: "accusation" },
        { type: "select-case", caseId: "case_misdirection" },
      ),
      { caseId: "case_misdirection", view: "briefing" },
    );
  });

  test("selecting a view keeps the current case", () => {
    deepStrictEqual(
      transitionGameRoute(
        { caseId: "case_blackout", view: "scene" },
        { type: "select-view", view: "interview" },
      ),
      { caseId: "case_blackout", view: "interview" },
    );
  });

  test("resetting keeps the current case and returns to briefing", () => {
    deepStrictEqual(
      transitionGameRoute(
        { caseId: "case_misdirection", view: "board" },
        { type: "reset-case" },
      ),
      { caseId: "case_misdirection", view: "briefing" },
    );
  });
});

describe("game route href", () => {
  test("updates case and view, removes only demo, and preserves the rest", () => {
    const href = buildGameHref(
      "https://example.test/play/archive?lang=ko&demo=board&case=old&view=scene&tag=one&tag=two#panel-4",
      { caseId: "case_blackout", view: "interview" },
    );
    const parsed = new URL(href, "https://example.test");

    equal(parsed.pathname, "/play/archive");
    equal(parsed.searchParams.get("case"), "case_blackout");
    equal(parsed.searchParams.get("view"), "interview");
    equal(parsed.searchParams.has("demo"), false);
    equal(parsed.searchParams.get("lang"), "ko");
    deepStrictEqual(parsed.searchParams.getAll("tag"), ["one", "two"]);
    equal(parsed.hash, "#panel-4");
  });
});
