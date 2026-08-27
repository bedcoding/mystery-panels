import type { DemoPhase } from "./demo.js";

const previewPhases = new Set<DemoPhase>([
  "briefing",
  "scene",
  "interview",
  "board",
  "accusation",
]);
const SHOWCASE_CASE_ID = "closed_archive";

export type PreviewResolution = {
  enabled: boolean;
  phase: DemoPhase;
};

export function resolveGameView(requestedView: string | undefined): DemoPhase {
  return previewPhases.has(requestedView as DemoPhase)
    ? (requestedView as DemoPhase)
    : "briefing";
}

/**
 * Demo checkpoints are a local capture aid, not a production game feature.
 * Keep this decision on the server so a query string alone cannot enable them.
 */
export function resolveDemoPreview(
  requestedPhase: string | undefined,
  nodeEnv: string | undefined,
  requestedCaseId?: string | undefined,
): PreviewResolution {
  if (
    nodeEnv !== "development" ||
    (requestedCaseId !== undefined && requestedCaseId !== SHOWCASE_CASE_ID) ||
    !previewPhases.has(requestedPhase as DemoPhase)
  ) {
    return { enabled: false, phase: "briefing" };
  }

  return { enabled: true, phase: resolveGameView(requestedPhase) };
}
