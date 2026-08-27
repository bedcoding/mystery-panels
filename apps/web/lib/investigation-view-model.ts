import {
  conditionMet,
  type CaseDefinition,
  type CompiledCase,
  type FactRef,
  type InvestigationState,
  type SupportRef,
} from "@mystery-panels/domain";

export interface InterviewTopicViewModel {
  topicId: string;
  label: string;
  obtained: boolean;
  hasNewResponse: boolean;
  successMessage: string;
}

export interface ContradictionSourceViewModel {
  reference: FactRef;
  acquired: boolean;
}

export interface ContradictionViewModel {
  contradiction: CaseDefinition["contradictions"][number];
  sources: ContradictionSourceViewModel[];
  sourcesReady: boolean;
  identified: boolean;
  confronted: boolean;
}

export interface SupportSelectionResult {
  refs: SupportRef[];
  limitReached: boolean;
}

export function includesSupport(
  references: readonly SupportRef[],
  candidate: SupportRef,
): boolean {
  return references.some(
    (reference) =>
      reference.kind === candidate.kind && reference.id === candidate.id,
  );
}

export function calculateInvestigationProgress(
  definition: CaseDefinition,
  state: InvestigationState,
): number {
  const parts: Array<readonly [number, number]> = [
    [state.performedActionIds.length, definition.actions.length],
    [state.collectedEvidenceIds.length, definition.evidence.length],
    [state.completedAnalysisIds.length, definition.analyses.length],
    [state.obtainedStatementIds.length, definition.statements.length],
    [
      state.identifiedContradictionIds.length,
      definition.contradictions.length,
    ],
  ];
  const current = parts.reduce((sum, [value]) => sum + value, 0);
  const total = parts.reduce((sum, [, value]) => sum + value, 0);
  return total === 0 ? 0 : Math.round((current / total) * 100);
}

export function isFactAcquired(
  state: InvestigationState,
  reference: FactRef,
): boolean {
  return reference.kind === "finding"
    ? state.learnedFindingIds.includes(reference.id)
    : state.obtainedStatementIds.includes(reference.id);
}

export function isSupportAcquired(
  state: InvestigationState,
  reference: SupportRef,
): boolean {
  if (reference.kind === "contradiction") {
    return state.identifiedContradictionIds.includes(reference.id);
  }
  return isFactAcquired(state, reference);
}

export function buildSupportCandidates(
  state: InvestigationState,
): SupportRef[] {
  const candidates: SupportRef[] = [
    ...state.identifiedContradictionIds.map((id) => ({
      kind: "contradiction" as const,
      id,
    })),
    ...state.learnedFindingIds.map((id) => ({
      kind: "finding" as const,
      id,
    })),
  ];
  return candidates.filter(
    (reference, index) =>
      candidates.findIndex(
        (candidate) =>
          candidate.kind === reference.kind && candidate.id === reference.id,
      ) === index,
  );
}

export function toggleSupportSelection(
  current: readonly SupportRef[],
  candidate: SupportRef,
  maximum: number,
): SupportSelectionResult {
  if (includesSupport(current, candidate)) {
    return {
      refs: current.filter(
        (reference) =>
          reference.kind !== candidate.kind || reference.id !== candidate.id,
      ),
      limitReached: false,
    };
  }
  if (current.length >= maximum) {
    return { refs: [...current], limitReached: true };
  }
  return { refs: [...current, { ...candidate }], limitReached: false };
}

export function buildInterviewTopicViewModels(
  compiledCase: CompiledCase,
  state: InvestigationState,
  personId: string,
): InterviewTopicViewModel[] {
  const definition = compiledCase.definition;
  const topicIds = Array.from(
    new Set(
      definition.interviewRules
        .filter((rule) => rule.personId === personId)
        .map((rule) => rule.topicId),
    ),
  );

  return topicIds.map((topicId) => {
    const topic = compiledCase.indexes.topics.get(topicId);
    const rules = definition.interviewRules.filter(
      (rule) => rule.personId === personId && rule.topicId === topicId,
    );
    const obtained = rules.some((rule) =>
      state.obtainedStatementIds.includes(rule.statementId),
    );
    const matchedRule = [...rules]
      .filter((rule) => conditionMet(state, rule.requires))
      .sort((left, right) => right.priority - left.priority)[0];
    const hasNewResponse = Boolean(
      obtained &&
        matchedRule &&
        !state.obtainedStatementIds.includes(matchedRule.statementId),
    );
    const label = topic?.label ?? topicId;
    return {
      topicId,
      label,
      obtained,
      hasNewResponse,
      successMessage: hasNewResponse
        ? `${topic?.label ?? "질문"}: 진술이 바뀌었습니다.`
        : obtained
          ? "진술을 다시 확인했습니다."
          : `${topic?.label ?? "질문"}에 관한 진술을 확보했습니다.`,
    };
  });
}

export function buildContradictionViewModels(
  compiledCase: CompiledCase,
  state: InvestigationState,
): ContradictionViewModel[] {
  return compiledCase.definition.contradictions.map((contradiction) => {
    const sources = contradiction.sourceRefs.map((reference) => ({
      reference,
      acquired: isFactAcquired(state, reference),
    }));
    return {
      contradiction,
      sources,
      sourcesReady: sources.every((source) => source.acquired),
      identified: state.identifiedContradictionIds.includes(contradiction.id),
      confronted: state.confrontations.some(
        (entry) => entry.contradictionId === contradiction.id,
      ),
    };
  });
}
