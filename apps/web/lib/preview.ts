import type { DemoPhase } from "./demo";

const previewPhases = new Set<DemoPhase>([
  "briefing",
  "scene",
  "interview",
  "board",
  "accusation",
]);

export type PreviewResolution = {
  enabled: boolean;
  phase: DemoPhase;
};

/**
 * Demo checkpoints are a local capture aid, not a production game feature.
 * Keep this decision on the server so a query string alone cannot enable them.
 */
export function resolveDemoPreview(
  requestedPhase: string | undefined,
  nodeEnv: string | undefined,
): PreviewResolution {
  if (
    nodeEnv !== "development" ||
    !previewPhases.has(requestedPhase as DemoPhase)
  ) {
    return { enabled: false, phase: "briefing" };
  }

  return { enabled: true, phase: requestedPhase as DemoPhase };
}
