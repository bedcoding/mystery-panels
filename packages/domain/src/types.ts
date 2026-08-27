export type EntityId = string;

export type Condition =
  | { kind: "always" }
  | { kind: "all"; conditions: Condition[] }
  | { kind: "any"; conditions: Condition[] }
  | { kind: "visited-location"; locationId: EntityId }
  | { kind: "performed-action"; actionId: EntityId }
  | { kind: "discovered-evidence"; evidenceId: EntityId }
  | { kind: "collected-evidence"; evidenceId: EntityId }
  | { kind: "completed-analysis"; analysisId: EntityId }
  | { kind: "learned-finding"; findingId: EntityId }
  | { kind: "obtained-statement"; statementId: EntityId }
  | { kind: "identified-contradiction"; contradictionId: EntityId };

export interface CaseMeta {
  schemaVersion: 2;
  id: EntityId;
  revision: number;
  title: string;
  summary: string;
  briefing: string;
  fictional: true;
  contentWarnings: string[];
}

export interface Person {
  id: EntityId;
  name: string;
  role: "victim" | "suspect" | "witness" | "other";
  description: string;
}

export interface Location {
  id: EntityId;
  name: string;
  description: string;
  requires: Condition;
}

export interface InvestigationAction {
  id: EntityId;
  locationId: EntityId;
  label: string;
  description: string;
  requires: Condition;
}

export interface Evidence {
  id: EntityId;
  name: string;
  description: string;
  locationId: EntityId;
  discoveryActionId: EntityId;
}

export interface Analysis {
  id: EntityId;
  evidenceId: EntityId;
  label: string;
  description: string;
  requires: Condition;
}

export type FindingSource =
  | { kind: "action"; actionId: EntityId }
  | { kind: "collection"; evidenceId: EntityId }
  | { kind: "analysis"; analysisId: EntityId };

export interface Finding {
  id: EntityId;
  label: string;
  description: string;
  source: FindingSource;
  propositionIds: EntityId[];
}

export interface Proposition {
  id: EntityId;
  text: string;
}

export interface InterviewTopic {
  id: EntityId;
  label: string;
}

export type StatementContent =
  | {
      kind: "claim";
      propositionId: EntityId;
      polarity: "affirm" | "deny";
    }
  | {
      kind: "non-answer";
      behavior: "uncertain" | "refuse";
    };

export interface Statement {
  id: EntityId;
  personId: EntityId;
  topicId: EntityId;
  text: string;
  content: StatementContent;
}

export interface InterviewRule {
  id: EntityId;
  personId: EntityId;
  topicId: EntityId;
  statementId: EntityId;
  priority: number;
  requires: Condition;
}

export type FactRef =
  | { kind: "finding"; id: EntityId }
  | { kind: "statement"; id: EntityId };

export interface Contradiction {
  id: EntityId;
  label: string;
  description: string;
  sourceRefs: FactRef[];
  materiality: "core" | "peripheral";
  overlapsCrimeWindow: boolean;
  confrontation:
    | {
        personId: EntityId;
        revealsStatementIds: EntityId[];
      }
    | null;
}

export type SupportRef =
  | { kind: "finding"; id: EntityId }
  | { kind: "statement"; id: EntityId }
  | { kind: "contradiction"; id: EntityId };

export interface AccusationOption {
  id: EntityId;
  label: string;
}

export interface AccusationForm {
  methods: AccusationOption[];
  times: AccusationOption[];
  motives: AccusationOption[];
  maxSupportRefs: number;
}

export interface AccusationSubmission {
  suspectId: EntityId;
  methodId: EntityId;
  timeId: EntityId;
  motiveId: EntityId;
  supportRefs: SupportRef[];
}

export interface ProofGroup {
  id: EntityId;
  label: string;
  points: number;
  required: boolean;
  allOf: SupportRef[];
  anyOf: SupportRef[];
}

export interface Adjudication {
  expected: {
    suspectId: EntityId;
    methodId: EntityId;
    timeId: EntityId;
    motiveId: EntityId;
  };
  slotPoints: {
    suspect: number;
    method: number;
    time: number;
    motive: number;
  };
  proofGroups: ProofGroup[];
  passScore: number;
  completeScore: number;
  propositionTruth: Record<EntityId, boolean>;
}

export interface CaseDefinition {
  meta: CaseMeta;
  entryLocationIds: EntityId[];
  persons: Person[];
  locations: Location[];
  actions: InvestigationAction[];
  evidence: Evidence[];
  analyses: Analysis[];
  findings: Finding[];
  propositions: Proposition[];
  topics: InterviewTopic[];
  statements: Statement[];
  interviewRules: InterviewRule[];
  contradictions: Contradiction[];
  accusationForm: AccusationForm;
  adjudication: Adjudication;
}

export interface CaseIndexes {
  persons: ReadonlyMap<EntityId, Person>;
  locations: ReadonlyMap<EntityId, Location>;
  actions: ReadonlyMap<EntityId, InvestigationAction>;
  evidence: ReadonlyMap<EntityId, Evidence>;
  analyses: ReadonlyMap<EntityId, Analysis>;
  findings: ReadonlyMap<EntityId, Finding>;
  propositions: ReadonlyMap<EntityId, Proposition>;
  topics: ReadonlyMap<EntityId, InterviewTopic>;
  statements: ReadonlyMap<EntityId, Statement>;
  interviewRules: ReadonlyMap<EntityId, InterviewRule>;
  contradictions: ReadonlyMap<EntityId, Contradiction>;
}

export interface CompiledCase {
  definition: CaseDefinition;
  indexes: CaseIndexes;
}

export type InvestigationCommand =
  | { type: "VisitLocation"; commandId: string; locationId: EntityId }
  | { type: "PerformAction"; commandId: string; actionId: EntityId }
  | { type: "CollectEvidence"; commandId: string; evidenceId: EntityId }
  | { type: "AnalyzeEvidence"; commandId: string; analysisId: EntityId }
  | {
      type: "AskQuestion";
      commandId: string;
      personId: EntityId;
      topicId: EntityId;
    }
  | {
      type: "IdentifyContradiction";
      commandId: string;
      contradictionId: EntityId;
    }
  | {
      type: "ConfrontPerson";
      commandId: string;
      personId: EntityId;
      contradictionId: EntityId;
    }
  | {
      type: "SubmitAccusation";
      commandId: string;
      submission: AccusationSubmission;
    };

export interface AccusationResult {
  score: number;
  maxScore: number;
  tier: "wrong-accusation" | "weak-case" | "solved" | "solved-complete";
  solved: boolean;
  correctSlots: {
    suspect: boolean;
    method: boolean;
    time: boolean;
    motive: boolean;
  };
  satisfiedProofGroupIds: EntityId[];
  missingRequiredProofGroupIds: EntityId[];
}

type CommandEvent<T extends string, P extends object = Record<string, never>> = {
  type: T;
  commandId: string;
  caseId: EntityId;
  caseRevision: number;
} & P;

export type DomainEvent =
  | CommandEvent<"LocationVisited", { locationId: EntityId }>
  | CommandEvent<"ActionPerformed", { actionId: EntityId }>
  | CommandEvent<"EvidenceDiscovered", { evidenceId: EntityId }>
  | CommandEvent<"EvidenceCollected", { evidenceId: EntityId }>
  | CommandEvent<"AnalysisCompleted", { analysisId: EntityId }>
  | CommandEvent<"FindingLearned", { findingId: EntityId }>
  | CommandEvent<
      "QuestionAsked",
      { personId: EntityId; topicId: EntityId; matchedRuleId: EntityId | null }
    >
  | CommandEvent<"StatementObtained", { statementId: EntityId }>
  | CommandEvent<"ContradictionIdentified", { contradictionId: EntityId }>
  | CommandEvent<
      "PersonConfronted",
      { personId: EntityId; contradictionId: EntityId }
    >
  | CommandEvent<"AccusationSubmitted", { submission: AccusationSubmission }>
  | CommandEvent<"AccusationEvaluated", { result: AccusationResult }>;

export interface InvestigationState {
  caseId: EntityId;
  caseRevision: number;
  status: "investigating" | "solved" | "failed";
  visitedLocationIds: EntityId[];
  performedActionIds: EntityId[];
  discoveredEvidenceIds: EntityId[];
  collectedEvidenceIds: EntityId[];
  completedAnalysisIds: EntityId[];
  learnedFindingIds: EntityId[];
  obtainedStatementIds: EntityId[];
  identifiedContradictionIds: EntityId[];
  confrontations: Array<{ personId: EntityId; contradictionId: EntityId }>;
  processedCommandIds: string[];
  accusation: AccusationSubmission | null;
  accusationResult: AccusationResult | null;
  events: DomainEvent[];
}

export type DomainErrorCode =
  | "CASE_MISMATCH"
  | "CASE_CLOSED"
  | "INVALID_COMMAND_ID"
  | "INVALID_SAVE_DATA"
  | "INVALID_EVENT_STREAM"
  | "UNSUPPORTED_SAVE_VERSION"
  | "UNSUPPORTED_REPLAY_VERSION"
  | "UNKNOWN_ENTITY"
  | "PREREQUISITE_NOT_MET"
  | "INVALID_LIFECYCLE"
  | "NO_INTERVIEW_RESPONSE"
  | "CONTRADICTION_SOURCES_MISSING"
  | "INVALID_CONFRONTATION"
  | "INVALID_ACCUSATION"
  | "SUPPORT_NOT_ACQUIRED";

export interface DomainError {
  code: DomainErrorCode;
  message: string;
  details: Record<string, unknown>;
}

export type Result<T, E> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export interface ExecutionResult {
  state: InvestigationState;
  events: DomainEvent[];
  duplicate: boolean;
}

export type ValidationSeverity = "error" | "warning";

export interface ValidationIssue {
  severity: ValidationSeverity;
  code: string;
  path: string;
  message: string;
}

export type CompileResult =
  | { ok: true; value: CompiledCase; issues: ValidationIssue[] }
  | { ok: false; issues: ValidationIssue[] };
