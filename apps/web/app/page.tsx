import DetectiveRunner from "./DetectiveRunner";
import { resolveDemoPreview, resolveGameView } from "../lib/preview";

export default async function DetectivePage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string; case?: string; view?: string }>;
}) {
  const { demo, case: caseId, view } = await searchParams;
  const preview = resolveDemoPreview(demo, process.env.NODE_ENV, caseId);
  return (
    <DetectiveRunner
      initialPhase={preview.enabled ? preview.phase : resolveGameView(view)}
      initialCaseId={caseId}
      previewMode={preview.enabled}
    />
  );
}
