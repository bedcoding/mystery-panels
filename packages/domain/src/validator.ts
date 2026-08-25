import type {
  CaseDefinition,
  CaseIndexes,
  CompileResult,
  Condition,
  EntityId,
  FactRef,
  SupportRef,
  ValidationIssue,
  ValidationSeverity,
} from "./types.js";

type EntityKind = keyof CaseIndexes;

interface IdCollection {
  kind: string;
  entries: ReadonlyArray<{ id: EntityId }>;
  path: string;
}

interface Reachability {
  locations: Set<EntityId>;
  actions: Set<EntityId>;
  discoveredEvidence: Set<EntityId>;
  collectedEvidence: Set<EntityId>;
  analyses: Set<EntityId>;
  findings: Set<EntityId>;
  statements: Set<EntityId>;
  contradictions: Set<EntityId>;
}

const ENTITY_LABELS: Record<EntityKind, string> = {
  persons: "person",
  locations: "location",
  actions: "action",
  evidence: "evidence",
  analyses: "analysis",
  findings: "finding",
  propositions: "proposition",
  topics: "topic",
  statements: "statement",
  interviewRules: "interview rule",
  contradictions: "contradiction",
};

function addIssue(
  issues: ValidationIssue[],
  severity: ValidationSeverity,
  code: string,
  path: string,
  message: string,
): void {
  issues.push({ severity, code, path, message });
}

function isValidId(id: EntityId): boolean {
  return typeof id === "string" && id.trim().length > 0;
}

function supportRefKey(ref: SupportRef): string {
  return `${ref.kind}:${ref.id}`;
}

function factRefKey(ref: FactRef): string {
  return `${ref.kind}:${ref.id}`;
}

function conditionIsReachable(condition: Condition, reachable: Reachability): boolean {
  switch (condition.kind) {
    case "always":
      return true;
    case "all":
      return condition.conditions.every((item) => conditionIsReachable(item, reachable));
    case "any":
      return condition.conditions.some((item) => conditionIsReachable(item, reachable));
    case "visited-location":
      return reachable.locations.has(condition.locationId);
    case "performed-action":
      return reachable.actions.has(condition.actionId);
    case "discovered-evidence":
      return reachable.discoveredEvidence.has(condition.evidenceId);
    case "collected-evidence":
      return reachable.collectedEvidence.has(condition.evidenceId);
    case "completed-analysis":
      return reachable.analyses.has(condition.analysisId);
    case "learned-finding":
      return reachable.findings.has(condition.findingId);
    case "obtained-statement":
      return reachable.statements.has(condition.statementId);
    case "identified-contradiction":
      return reachable.contradictions.has(condition.contradictionId);
  }
}

function factRefIsReachable(ref: FactRef, reachable: Reachability): boolean {
  return ref.kind === "finding"
    ? reachable.findings.has(ref.id)
    : reachable.statements.has(ref.id);
}

function supportRefIsReachable(ref: SupportRef, reachable: Reachability): boolean {
  switch (ref.kind) {
    case "finding":
      return reachable.findings.has(ref.id);
    case "statement":
      return reachable.statements.has(ref.id);
    case "contradiction":
      return reachable.contradictions.has(ref.id);
  }
}

function addToSet(set: Set<EntityId>, id: EntityId): boolean {
  const size = set.size;
  set.add(id);
  return set.size !== size;
}

/**
 * Computes what a player can eventually acquire if every currently available
 * deterministic action is taken. This deliberately does not guess player intent:
 * asking every available interview topic and identifying every supported
 * contradiction are both considered possible.
 */
function computeReachability(definition: CaseDefinition): Reachability {
  const reachable: Reachability = {
    locations: new Set<EntityId>(),
    actions: new Set<EntityId>(),
    discoveredEvidence: new Set<EntityId>(),
    collectedEvidence: new Set<EntityId>(),
    analyses: new Set<EntityId>(),
    findings: new Set<EntityId>(),
    statements: new Set<EntityId>(),
    contradictions: new Set<EntityId>(),
  };

  let changed = true;
  while (changed) {
    changed = false;

    for (const location of definition.locations) {
      if (conditionIsReachable(location.requires, reachable)) {
        changed = addToSet(reachable.locations, location.id) || changed;
      }
    }

    for (const action of definition.actions) {
      if (
        reachable.locations.has(action.locationId) &&
        conditionIsReachable(action.requires, reachable)
      ) {
        changed = addToSet(reachable.actions, action.id) || changed;
      }
    }

    for (const evidence of definition.evidence) {
      if (reachable.actions.has(evidence.discoveryActionId)) {
        changed = addToSet(reachable.discoveredEvidence, evidence.id) || changed;
        // Collection is always available after discovery in the current contract.
        changed = addToSet(reachable.collectedEvidence, evidence.id) || changed;
      }
    }

    for (const analysis of definition.analyses) {
      if (
        reachable.collectedEvidence.has(analysis.evidenceId) &&
        conditionIsReachable(analysis.requires, reachable)
      ) {
        changed = addToSet(reachable.analyses, analysis.id) || changed;
      }
    }

    for (const finding of definition.findings) {
      let sourceReachable = false;
      switch (finding.source.kind) {
        case "action":
          sourceReachable = reachable.actions.has(finding.source.actionId);
          break;
        case "collection":
          sourceReachable = reachable.collectedEvidence.has(finding.source.evidenceId);
          break;
        case "analysis":
          sourceReachable = reachable.analyses.has(finding.source.analysisId);
          break;
      }
      if (sourceReachable) {
        changed = addToSet(reachable.findings, finding.id) || changed;
      }
    }

    for (const rule of definition.interviewRules) {
      if (conditionIsReachable(rule.requires, reachable)) {
        changed = addToSet(reachable.statements, rule.statementId) || changed;
      }
    }

    for (const contradiction of definition.contradictions) {
      if (
        contradiction.sourceRefs.length >= 2 &&
        contradiction.sourceRefs.every((ref) => factRefIsReachable(ref, reachable))
      ) {
        changed = addToSet(reachable.contradictions, contradiction.id) || changed;
      }
    }

    for (const contradiction of definition.contradictions) {
      if (!reachable.contradictions.has(contradiction.id) || !contradiction.confrontation) {
        continue;
      }
      for (const statementId of contradiction.confrontation.revealsStatementIds) {
        changed = addToSet(reachable.statements, statementId) || changed;
      }
    }
  }

  return reachable;
}

function validateCondition(
  condition: Condition,
  path: string,
  indexes: CaseIndexes,
  issues: ValidationIssue[],
): void {
  const check = (id: EntityId, kind: EntityKind, refPath: string): void => {
    if (!indexes[kind].has(id)) {
      addIssue(
        issues,
        "error",
        "DANGLING_REFERENCE",
        refPath,
        `Unknown ${ENTITY_LABELS[kind]} id \"${id}\".`,
      );
    }
  };

  switch (condition.kind) {
    case "always":
      return;
    case "all":
    case "any":
      if (condition.conditions.length === 0) {
        addIssue(
          issues,
          "warning",
          "EMPTY_CONDITION_GROUP",
          `${path}.conditions`,
          `${condition.kind} condition has no children.`,
        );
      }
      condition.conditions.forEach((child, index) => {
        validateCondition(child, `${path}.conditions[${index}]`, indexes, issues);
      });
      return;
    case "visited-location":
      check(condition.locationId, "locations", `${path}.locationId`);
      return;
    case "performed-action":
      check(condition.actionId, "actions", `${path}.actionId`);
      return;
    case "discovered-evidence":
    case "collected-evidence":
      check(condition.evidenceId, "evidence", `${path}.evidenceId`);
      return;
    case "completed-analysis":
      check(condition.analysisId, "analyses", `${path}.analysisId`);
      return;
    case "learned-finding":
      check(condition.findingId, "findings", `${path}.findingId`);
      return;
    case "obtained-statement":
      check(condition.statementId, "statements", `${path}.statementId`);
      return;
    case "identified-contradiction":
      check(condition.contradictionId, "contradictions", `${path}.contradictionId`);
  }
}

function validateFactRef(
  ref: FactRef,
  path: string,
  indexes: CaseIndexes,
  issues: ValidationIssue[],
): void {
  const target = ref.kind === "finding" ? indexes.findings : indexes.statements;
  if (!target.has(ref.id)) {
    addIssue(
      issues,
      "error",
      "DANGLING_REFERENCE",
      `${path}.id`,
      `Unknown ${ref.kind} id \"${ref.id}\".`,
    );
  }
}

function validateSupportRef(
  ref: SupportRef,
  path: string,
  indexes: CaseIndexes,
  issues: ValidationIssue[],
): void {
  const target =
    ref.kind === "finding"
      ? indexes.findings
      : ref.kind === "statement"
        ? indexes.statements
        : indexes.contradictions;
  if (!target.has(ref.id)) {
    addIssue(
      issues,
      "error",
      "DANGLING_REFERENCE",
      `${path}.id`,
      `Unknown ${ref.kind} id \"${ref.id}\".`,
    );
  }
}

function makeIndexes(definition: CaseDefinition): CaseIndexes {
  return {
    persons: new Map(definition.persons.map((entity) => [entity.id, entity])),
    locations: new Map(definition.locations.map((entity) => [entity.id, entity])),
    actions: new Map(definition.actions.map((entity) => [entity.id, entity])),
    evidence: new Map(definition.evidence.map((entity) => [entity.id, entity])),
    analyses: new Map(definition.analyses.map((entity) => [entity.id, entity])),
    findings: new Map(definition.findings.map((entity) => [entity.id, entity])),
    propositions: new Map(definition.propositions.map((entity) => [entity.id, entity])),
    topics: new Map(definition.topics.map((entity) => [entity.id, entity])),
    statements: new Map(definition.statements.map((entity) => [entity.id, entity])),
    interviewRules: new Map(definition.interviewRules.map((entity) => [entity.id, entity])),
    contradictions: new Map(definition.contradictions.map((entity) => [entity.id, entity])),
  };
}

function validateIds(definition: CaseDefinition, issues: ValidationIssue[]): void {
  const collections: IdCollection[] = [
    { kind: "person", entries: definition.persons, path: "persons" },
    { kind: "location", entries: definition.locations, path: "locations" },
    { kind: "action", entries: definition.actions, path: "actions" },
    { kind: "evidence", entries: definition.evidence, path: "evidence" },
    { kind: "analysis", entries: definition.analyses, path: "analyses" },
    { kind: "finding", entries: definition.findings, path: "findings" },
    { kind: "proposition", entries: definition.propositions, path: "propositions" },
    { kind: "topic", entries: definition.topics, path: "topics" },
    { kind: "statement", entries: definition.statements, path: "statements" },
    { kind: "interview rule", entries: definition.interviewRules, path: "interviewRules" },
    { kind: "contradiction", entries: definition.contradictions, path: "contradictions" },
    { kind: "method option", entries: definition.accusationForm.methods, path: "accusationForm.methods" },
    { kind: "time option", entries: definition.accusationForm.times, path: "accusationForm.times" },
    { kind: "motive option", entries: definition.accusationForm.motives, path: "accusationForm.motives" },
    { kind: "proof group", entries: definition.adjudication.proofGroups, path: "adjudication.proofGroups" },
  ];

  const global = new Map<EntityId, { kind: string; path: string }>();
  if (!isValidId(definition.meta.id)) {
    addIssue(issues, "error", "INVALID_ID", "meta.id", "Case id must not be blank.");
  } else {
    global.set(definition.meta.id, { kind: "case", path: "meta.id" });
  }

  for (const collection of collections) {
    const local = new Map<EntityId, string>();
    collection.entries.forEach((entry, index) => {
      const path = `${collection.path}[${index}].id`;
      if (!isValidId(entry.id)) {
        addIssue(
          issues,
          "error",
          "INVALID_ID",
          path,
          `${collection.kind} id must not be blank.`,
        );
        return;
      }

      const firstLocalPath = local.get(entry.id);
      if (firstLocalPath) {
        addIssue(
          issues,
          "error",
          "DUPLICATE_ID",
          path,
          `Duplicate ${collection.kind} id \"${entry.id}\"; first declared at ${firstLocalPath}.`,
        );
      } else {
        local.set(entry.id, path);
      }

      const firstGlobal = global.get(entry.id);
      if (firstGlobal) {
        addIssue(
          issues,
          "error",
          "DUPLICATE_GLOBAL_ID",
          path,
          `Id \"${entry.id}\" is already used by ${firstGlobal.kind} at ${firstGlobal.path}.`,
        );
      } else {
        global.set(entry.id, { kind: collection.kind, path });
      }
    });
  }
}

function validateScore(
  value: number,
  path: string,
  issues: ValidationIssue[],
  options: { allowZero: boolean } = { allowZero: true },
): boolean {
  const minimum = options.allowZero ? 0 : 1;
  if (!Number.isSafeInteger(value) || value < minimum) {
    addIssue(
      issues,
      "error",
      "INVALID_SCORE",
      path,
      `Score must be a safe integer greater than or equal to ${minimum}.`,
    );
    return false;
  }
  return true;
}

function validateRequiredProofReachability(
  definition: CaseDefinition,
  issues: ValidationIssue[],
): void {
  const reachable = computeReachability(definition);

  definition.adjudication.proofGroups.forEach((group, groupIndex) => {
    const allReachable = group.allOf.every((ref) => supportRefIsReachable(ref, reachable));
    const anyReachable =
      group.anyOf.length === 0 || group.anyOf.some((ref) => supportRefIsReachable(ref, reachable));
    if (allReachable && anyReachable) return;

    const missing = [
      ...group.allOf.filter((ref) => !supportRefIsReachable(ref, reachable)),
      ...(group.anyOf.length > 0 && !anyReachable ? group.anyOf : []),
    ].map(supportRefKey);
    addIssue(
      issues,
      group.required ? "error" : "warning",
      group.required ? "UNREACHABLE_REQUIRED_PROOF" : "UNREACHABLE_PROOF_GROUP",
      `adjudication.proofGroups[${groupIndex}]`,
      `Proof group \"${group.id}\" cannot be satisfied; unreachable support: ${missing.join(", ")}.`,
    );
  });
}

/** Validate referential integrity and semantic constraints of a Case V2 definition. */
export function validateCase(definition: CaseDefinition): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (definition.meta.schemaVersion !== 2) {
    addIssue(
      issues,
      "error",
      "UNSUPPORTED_SCHEMA_VERSION",
      "meta.schemaVersion",
      `Unsupported schema version ${String(definition.meta.schemaVersion)}; expected 2.`,
    );
  }
  if (!Number.isSafeInteger(definition.meta.revision) || definition.meta.revision < 1) {
    addIssue(
      issues,
      "error",
      "INVALID_REVISION",
      "meta.revision",
      "Case revision must be a positive safe integer.",
    );
  }

  validateIds(definition, issues);
  const indexes = makeIndexes(definition);

  const checkRef = (id: EntityId, kind: EntityKind, path: string): void => {
    if (!indexes[kind].has(id)) {
      addIssue(
        issues,
        "error",
        "DANGLING_REFERENCE",
        path,
        `Unknown ${ENTITY_LABELS[kind]} id \"${id}\".`,
      );
    }
  };

  if (definition.entryLocationIds.length === 0) {
    addIssue(
      issues,
      "error",
      "MISSING_ENTRY_LOCATION",
      "entryLocationIds",
      "At least one entry location is required.",
    );
  }
  const entryIds = new Set<EntityId>();
  definition.entryLocationIds.forEach((locationId, index) => {
    checkRef(locationId, "locations", `entryLocationIds[${index}]`);
    if (entryIds.has(locationId)) {
      addIssue(
        issues,
        "warning",
        "DUPLICATE_ENTRY_LOCATION",
        `entryLocationIds[${index}]`,
        `Entry location \"${locationId}\" is listed more than once.`,
      );
    }
    entryIds.add(locationId);
  });

  definition.locations.forEach((location, index) => {
    validateCondition(location.requires, `locations[${index}].requires`, indexes, issues);
  });

  definition.actions.forEach((action, index) => {
    checkRef(action.locationId, "locations", `actions[${index}].locationId`);
    validateCondition(action.requires, `actions[${index}].requires`, indexes, issues);
  });

  definition.evidence.forEach((evidence, index) => {
    checkRef(evidence.locationId, "locations", `evidence[${index}].locationId`);
    checkRef(evidence.discoveryActionId, "actions", `evidence[${index}].discoveryActionId`);
    const discoveryAction = indexes.actions.get(evidence.discoveryActionId);
    if (discoveryAction && discoveryAction.locationId !== evidence.locationId) {
      addIssue(
        issues,
        "error",
        "DISCOVERY_LOCATION_MISMATCH",
        `evidence[${index}].discoveryActionId`,
        `Discovery action \"${discoveryAction.id}\" belongs to location \"${discoveryAction.locationId}\", not \"${evidence.locationId}\".`,
      );
    }
  });

  definition.analyses.forEach((analysis, index) => {
    checkRef(analysis.evidenceId, "evidence", `analyses[${index}].evidenceId`);
    validateCondition(analysis.requires, `analyses[${index}].requires`, indexes, issues);
  });

  definition.findings.forEach((finding, findingIndex) => {
    switch (finding.source.kind) {
      case "action":
        checkRef(finding.source.actionId, "actions", `findings[${findingIndex}].source.actionId`);
        break;
      case "collection":
        checkRef(
          finding.source.evidenceId,
          "evidence",
          `findings[${findingIndex}].source.evidenceId`,
        );
        break;
      case "analysis":
        checkRef(
          finding.source.analysisId,
          "analyses",
          `findings[${findingIndex}].source.analysisId`,
        );
        break;
    }

    const propositionIds = new Set<EntityId>();
    finding.propositionIds.forEach((propositionId, propositionIndex) => {
      checkRef(
        propositionId,
        "propositions",
        `findings[${findingIndex}].propositionIds[${propositionIndex}]`,
      );
      if (propositionIds.has(propositionId)) {
        addIssue(
          issues,
          "warning",
          "DUPLICATE_REFERENCE",
          `findings[${findingIndex}].propositionIds[${propositionIndex}]`,
          `Proposition \"${propositionId}\" is listed more than once.`,
        );
      }
      propositionIds.add(propositionId);
    });
  });

  definition.statements.forEach((statement, index) => {
    checkRef(statement.personId, "persons", `statements[${index}].personId`);
    checkRef(statement.topicId, "topics", `statements[${index}].topicId`);
    if (statement.content.kind === "claim") {
      checkRef(
        statement.content.propositionId,
        "propositions",
        `statements[${index}].content.propositionId`,
      );
    }
  });

  definition.interviewRules.forEach((rule, index) => {
    checkRef(rule.personId, "persons", `interviewRules[${index}].personId`);
    checkRef(rule.topicId, "topics", `interviewRules[${index}].topicId`);
    checkRef(rule.statementId, "statements", `interviewRules[${index}].statementId`);
    validateCondition(rule.requires, `interviewRules[${index}].requires`, indexes, issues);

    if (!Number.isSafeInteger(rule.priority)) {
      addIssue(
        issues,
        "error",
        "INVALID_INTERVIEW_PRIORITY",
        `interviewRules[${index}].priority`,
        "Interview priority must be a safe integer.",
      );
    }

    const statement = indexes.statements.get(rule.statementId);
    if (statement && statement.personId !== rule.personId) {
      addIssue(
        issues,
        "error",
        "INTERVIEW_RULE_PERSON_MISMATCH",
        `interviewRules[${index}].statementId`,
        `Statement \"${statement.id}\" belongs to person \"${statement.personId}\", not \"${rule.personId}\".`,
      );
    }
    if (statement && statement.topicId !== rule.topicId) {
      addIssue(
        issues,
        "error",
        "INTERVIEW_RULE_TOPIC_MISMATCH",
        `interviewRules[${index}].statementId`,
        `Statement \"${statement.id}\" belongs to topic \"${statement.topicId}\", not \"${rule.topicId}\".`,
      );
    }
  });

  definition.contradictions.forEach((contradiction, contradictionIndex) => {
    if (contradiction.sourceRefs.length < 2) {
      addIssue(
        issues,
        "error",
        "INVALID_CONTRADICTION_SOURCE_COUNT",
        `contradictions[${contradictionIndex}].sourceRefs`,
        "A contradiction requires at least two fact sources.",
      );
    }

    const sources = new Set<string>();
    contradiction.sourceRefs.forEach((ref, sourceIndex) => {
      const path = `contradictions[${contradictionIndex}].sourceRefs[${sourceIndex}]`;
      validateFactRef(ref, path, indexes, issues);
      const key = factRefKey(ref);
      if (sources.has(key)) {
        addIssue(
          issues,
          "error",
          "DUPLICATE_CONTRADICTION_SOURCE",
          path,
          `Contradiction source \"${key}\" is listed more than once.`,
        );
      }
      sources.add(key);
    });

    const confrontation = contradiction.confrontation;
    if (!confrontation) return;
    checkRef(
      confrontation.personId,
      "persons",
      `contradictions[${contradictionIndex}].confrontation.personId`,
    );
    if (confrontation.revealsStatementIds.length === 0) {
      addIssue(
        issues,
        "warning",
        "EMPTY_CONFRONTATION",
        `contradictions[${contradictionIndex}].confrontation.revealsStatementIds`,
        "Confrontation reveals no statements.",
      );
    }
    const revealed = new Set<EntityId>();
    confrontation.revealsStatementIds.forEach((statementId, statementIndex) => {
      const path = `contradictions[${contradictionIndex}].confrontation.revealsStatementIds[${statementIndex}]`;
      checkRef(statementId, "statements", path);
      if (revealed.has(statementId)) {
        addIssue(
          issues,
          "warning",
          "DUPLICATE_REFERENCE",
          path,
          `Statement \"${statementId}\" is revealed more than once.`,
        );
      }
      revealed.add(statementId);

      const statement = indexes.statements.get(statementId);
      if (statement && statement.personId !== confrontation.personId) {
        addIssue(
          issues,
          "error",
          "CONFRONTATION_STATEMENT_PERSON_MISMATCH",
          path,
          `Statement \"${statement.id}\" belongs to person \"${statement.personId}\", not confrontation target \"${confrontation.personId}\".`,
        );
      }
    });
  });

  const methodIds = new Set(definition.accusationForm.methods.map((option) => option.id));
  const timeIds = new Set(definition.accusationForm.times.map((option) => option.id));
  const motiveIds = new Set(definition.accusationForm.motives.map((option) => option.id));

  checkRef(definition.adjudication.expected.suspectId, "persons", "adjudication.expected.suspectId");
  const expectedPerson = indexes.persons.get(definition.adjudication.expected.suspectId);
  if (expectedPerson && expectedPerson.role !== "suspect") {
    addIssue(
      issues,
      "error",
      "EXPECTED_PERSON_NOT_SUSPECT",
      "adjudication.expected.suspectId",
      `Expected person \"${expectedPerson.id}\" does not have the suspect role.`,
    );
  }
  if (!methodIds.has(definition.adjudication.expected.methodId)) {
    addIssue(
      issues,
      "error",
      "DANGLING_REFERENCE",
      "adjudication.expected.methodId",
      `Unknown method option id \"${definition.adjudication.expected.methodId}\".`,
    );
  }
  if (!timeIds.has(definition.adjudication.expected.timeId)) {
    addIssue(
      issues,
      "error",
      "DANGLING_REFERENCE",
      "adjudication.expected.timeId",
      `Unknown time option id \"${definition.adjudication.expected.timeId}\".`,
    );
  }
  if (!motiveIds.has(definition.adjudication.expected.motiveId)) {
    addIssue(
      issues,
      "error",
      "DANGLING_REFERENCE",
      "adjudication.expected.motiveId",
      `Unknown motive option id \"${definition.adjudication.expected.motiveId}\".`,
    );
  }

  if (
    !Number.isSafeInteger(definition.accusationForm.maxSupportRefs) ||
    definition.accusationForm.maxSupportRefs < 0
  ) {
    addIssue(
      issues,
      "error",
      "INVALID_MAX_SUPPORT_REFS",
      "accusationForm.maxSupportRefs",
      "Maximum support references must be a non-negative safe integer.",
    );
  }

  const slotPointEntries = Object.entries(definition.adjudication.slotPoints) as Array<
    [keyof typeof definition.adjudication.slotPoints, number]
  >;
  let scoreComponentsValid = true;
  for (const [slot, points] of slotPointEntries) {
    scoreComponentsValid =
      validateScore(points, `adjudication.slotPoints.${slot}`, issues) && scoreComponentsValid;
  }

  definition.adjudication.proofGroups.forEach((group, groupIndex) => {
    scoreComponentsValid =
      validateScore(group.points, `adjudication.proofGroups[${groupIndex}].points`, issues) &&
      scoreComponentsValid;

    if (group.allOf.length === 0 && group.anyOf.length === 0) {
      addIssue(
        issues,
        "error",
        "EMPTY_PROOF_GROUP",
        `adjudication.proofGroups[${groupIndex}]`,
        "Proof group must contain at least one support reference.",
      );
    }

    const refs = new Set<string>();
    const validateRefs = (items: SupportRef[], field: "allOf" | "anyOf"): void => {
      items.forEach((ref, refIndex) => {
        const path = `adjudication.proofGroups[${groupIndex}].${field}[${refIndex}]`;
        validateSupportRef(ref, path, indexes, issues);
        const key = supportRefKey(ref);
        if (refs.has(key)) {
          addIssue(
            issues,
            "warning",
            "DUPLICATE_PROOF_REFERENCE",
            path,
            `Support reference \"${key}\" is repeated in the proof group.`,
          );
        }
        refs.add(key);
      });
    };
    validateRefs(group.allOf, "allOf");
    validateRefs(group.anyOf, "anyOf");
  });

  const passScoreValid = validateScore(definition.adjudication.passScore, "adjudication.passScore", issues);
  const completeScoreValid = validateScore(
    definition.adjudication.completeScore,
    "adjudication.completeScore",
    issues,
  );
  const maximumScore =
    slotPointEntries.reduce((sum, [, points]) => sum + points, 0) +
    definition.adjudication.proofGroups.reduce((sum, group) => sum + group.points, 0);

  if (
    scoreComponentsValid &&
    passScoreValid &&
    completeScoreValid &&
    (definition.adjudication.passScore > definition.adjudication.completeScore ||
      definition.adjudication.completeScore > maximumScore)
  ) {
    addIssue(
      issues,
      "error",
      "INVALID_SCORE_RANGE",
      "adjudication",
      `Scores must satisfy 0 <= passScore <= completeScore <= maximum score (${maximumScore}).`,
    );
  }

  const truthIds = new Set(Object.keys(definition.adjudication.propositionTruth));
  for (const [propositionId, truth] of Object.entries(definition.adjudication.propositionTruth)) {
    if (!indexes.propositions.has(propositionId)) {
      addIssue(
        issues,
        "error",
        "DANGLING_REFERENCE",
        `adjudication.propositionTruth.${propositionId}`,
        `Truth assignment refers to unknown proposition id \"${propositionId}\".`,
      );
    }
    if (typeof truth !== "boolean") {
      addIssue(
        issues,
        "error",
        "INVALID_TRUTH_VALUE",
        `adjudication.propositionTruth.${propositionId}`,
        "Proposition truth value must be boolean.",
      );
    }
  }
  definition.propositions.forEach((proposition, index) => {
    if (!truthIds.has(proposition.id)) {
      addIssue(
        issues,
        "error",
        "MISSING_PROPOSITION_TRUTH",
        `propositions[${index}].id`,
        `Proposition \"${proposition.id}\" has no adjudicated truth value.`,
      );
    }
  });

  // Reachability is meaningful only after reference checks. Running it with
  // dangling references is safe, but skipping avoids secondary diagnostics that
  // obscure the primary authoring error.
  if (!issues.some((issue) => issue.severity === "error" && issue.code === "DANGLING_REFERENCE")) {
    validateRequiredProofReachability(definition, issues);
  }

  return issues;
}

/** Validate and index a Case V2 definition for deterministic runtime use. */
export function compileCase(definition: CaseDefinition): CompileResult {
  const issues = validateCase(definition);
  if (issues.some((issue) => issue.severity === "error")) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    value: {
      definition,
      indexes: makeIndexes(definition),
    },
    issues,
  };
}
