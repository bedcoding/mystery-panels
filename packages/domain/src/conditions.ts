import type { Condition, InvestigationState } from "./types.js";

export function conditionMet(
  state: InvestigationState,
  condition: Condition,
): boolean {
  switch (condition.kind) {
    case "always":
      return true;
    case "all":
      return condition.conditions.every((child) => conditionMet(state, child));
    case "any":
      return condition.conditions.some((child) => conditionMet(state, child));
    case "visited-location":
      return state.visitedLocationIds.includes(condition.locationId);
    case "performed-action":
      return state.performedActionIds.includes(condition.actionId);
    case "discovered-evidence":
      return state.discoveredEvidenceIds.includes(condition.evidenceId);
    case "collected-evidence":
      return state.collectedEvidenceIds.includes(condition.evidenceId);
    case "completed-analysis":
      return state.completedAnalysisIds.includes(condition.analysisId);
    case "learned-finding":
      return state.learnedFindingIds.includes(condition.findingId);
    case "obtained-statement":
      return state.obtainedStatementIds.includes(condition.statementId);
    case "identified-contradiction":
      return state.identifiedContradictionIds.includes(
        condition.contradictionId,
      );
  }
}
