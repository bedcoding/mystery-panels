import DetectiveRunner from "./DetectiveRunner";
import { resolveDemoPreview } from "../lib/preview";

export default async function DetectivePage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string; case?: string }>;
}) {
  const { demo, case: caseId } = await searchParams;
  const preview = resolveDemoPreview(demo, process.env.NODE_ENV);
  return (
    <DetectiveRunner
      initialPhase={preview.phase}
      initialCaseId={caseId}
      previewMode={preview.enabled}
    />
  );
}
