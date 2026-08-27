export const GAME_VIEWS = [
  "briefing",
  "scene",
  "interview",
  "board",
  "accusation",
] as const;

export type GameView = (typeof GAME_VIEWS)[number];

export type GameRoute = Readonly<{
  caseId: string;
  view: GameView;
}>;

export type GameRouteAction =
  | Readonly<{ type: "select-case"; caseId: string }>
  | Readonly<{ type: "select-view"; view: GameView }>
  | Readonly<{ type: "reset-case" }>;

const gameViewSet = new Set<string>(GAME_VIEWS);

export function resolveGameRoute({
  requestedCaseId,
  requestedView,
  knownCaseIds,
  fallbackCaseId,
}: {
  requestedCaseId?: string | undefined;
  requestedView?: string | undefined;
  knownCaseIds: readonly string[];
  fallbackCaseId: string;
}): GameRoute {
  const caseId =
    requestedCaseId === fallbackCaseId ||
    (requestedCaseId !== undefined && knownCaseIds.includes(requestedCaseId))
      ? requestedCaseId
      : fallbackCaseId;
  const view = gameViewSet.has(requestedView ?? "")
    ? (requestedView as GameView)
    : "briefing";

  return { caseId, view };
}

export function transitionGameRoute(
  route: GameRoute,
  action: GameRouteAction,
): GameRoute {
  switch (action.type) {
    case "select-case":
      return { caseId: action.caseId, view: "briefing" };
    case "select-view":
      return { caseId: route.caseId, view: action.view };
    case "reset-case":
      return { caseId: route.caseId, view: "briefing" };
  }
}

/**
 * Returns the same path/query/hash shape expected by history.replaceState.
 * The demo checkpoint is deliberately removed when entering the normal game.
 */
export function buildGameHref(currentHref: string, route: GameRoute): string {
  const url = new URL(currentHref);
  url.searchParams.set("case", route.caseId);
  url.searchParams.set("view", route.view);
  url.searchParams.delete("demo");
  return `${url.pathname}${url.search}${url.hash}`;
}
