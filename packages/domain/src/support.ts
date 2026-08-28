import type { InvestigationState, SupportRef } from "./types.js";

export function sameSupportRef(
  left: SupportRef,
  right: SupportRef,
): boolean {
  return left.kind === right.kind && left.id === right.id;
}

export function hasAcquiredSupport(
  state: InvestigationState,
  reference: SupportRef,
): boolean {
  switch (reference.kind) {
    case "finding":
      return state.learnedFindingIds.includes(reference.id);
    case "statement":
      return state.obtainedStatementIds.includes(reference.id);
    case "contradiction":
      return state.identifiedContradictionIds.includes(reference.id);
  }
}
