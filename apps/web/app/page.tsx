import DetectiveRunner from "./DetectiveRunner";
import type { DemoPhase } from "../lib/demo";

const phases = new Set<DemoPhase>([
  "briefing",
  "scene",
  "interview",
  "board",
  "accusation",
]);

export default async function DetectivePage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string; case?: string }>;
}) {
  const { demo, case: caseId } = await searchParams;
  const initialPhase: DemoPhase = phases.has(demo as DemoPhase)
    ? (demo as DemoPhase)
    : "briefing";
  return <DetectiveRunner initialPhase={initialPhase} initialCaseId={caseId} />;
}
