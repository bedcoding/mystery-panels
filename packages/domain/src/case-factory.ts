import type {
  AccusationOption,
  CaseDefinition,
  Condition,
  Person,
} from "./types.js";

const always = { kind: "always" } as const;

export interface MysteryPersonBlueprint {
  name: string;
  description: string;
}

export interface MysteryLocationBlueprint {
  name: string;
  description: string;
}

export interface MysteryContradictionBlueprint {
  suspect: 0 | 1 | 2;
  topic: string;
  statement: string;
  label: string;
  description: string;
  materiality: "core" | "peripheral";
  overlapsCrimeWindow: boolean;
  pressureResponse?: string;
  confrontation?: string;
}

export interface MysteryClueBlueprint {
  id: string;
  location: 0 | 1 | 2;
  actionLabel: string;
  actionDescription: string;
  evidenceName: string;
  evidenceDescription: string;
  analysisLabel: string;
  analysisDescription: string;
  findingLabel: string;
  findingDescription: string;
  proposition: string;
  contradiction?: MysteryContradictionBlueprint;
  proofRole?: "method" | "motive";
}

export interface MysteryAnswerSet {
  method: { correct: string; alternatives: [string, string] };
  time: { correct: string; alternatives: [string, string] };
  motive: { correct: string; alternatives: [string, string] };
}

/**
 * Compact authoring format for the repeatable investigation loop. The factory
 * expands one blueprint into a complete Case V2 graph with lifecycle,
 * interviews, contradictions, accusation options, and a 100-point proof model.
 */
export interface MysteryCaseBlueprint {
  id: string;
  title: string;
  summary: string;
  briefing: string;
  contentWarnings?: string[];
  victim: MysteryPersonBlueprint;
  suspects: [
    MysteryPersonBlueprint,
    MysteryPersonBlueprint,
    MysteryPersonBlueprint,
  ];
  culprit: 0 | 1 | 2;
  locations: [
    MysteryLocationBlueprint,
    MysteryLocationBlueprint,
    MysteryLocationBlueprint,
  ];
  clues: MysteryClueBlueprint[];
  answers: MysteryAnswerSet;
}

function visited(locationId: string): Condition {
  return { kind: "visited-location", locationId };
}

function collected(evidenceId: string): Condition {
  return { kind: "collected-evidence", evidenceId };
}

function analyzed(analysisId: string): Condition {
  return { kind: "completed-analysis", analysisId };
}

function obtained(statementId: string): Condition {
  return { kind: "obtained-statement", statementId };
}

function all(...conditions: Condition[]): Condition {
  return { kind: "all", conditions };
}

function options(
  kind: "method" | "time" | "motive",
  answer: { correct: string; alternatives: [string, string] },
): AccusationOption[] {
  return [
    { id: `${kind}_correct`, label: answer.correct },
    { id: `${kind}_alternative_1`, label: answer.alternatives[0] },
    { id: `${kind}_alternative_2`, label: answer.alternatives[1] },
  ];
}

function assertBlueprint(blueprint: MysteryCaseBlueprint): void {
  if (!/^[a-z0-9_]+$/.test(blueprint.id)) {
    throw new Error(`Invalid mystery blueprint id: ${blueprint.id}`);
  }
  if (blueprint.clues.length < 5) {
    throw new Error(`${blueprint.id} needs at least five independent clues.`);
  }

  const clueIds = new Set<string>();
  for (const clue of blueprint.clues) {
    if (!/^[a-z0-9_]+$/.test(clue.id) || clueIds.has(clue.id)) {
      throw new Error(`${blueprint.id} has an invalid or duplicate clue id: ${clue.id}`);
    }
    clueIds.add(clue.id);
  }

  const core = blueprint.clues.filter(
    (clue) =>
      clue.contradiction?.materiality === "core" &&
      clue.contradiction.overlapsCrimeWindow &&
      clue.contradiction.suspect === blueprint.culprit,
  );
  if (core.length !== 1) {
    throw new Error(`${blueprint.id} needs exactly one culprit crime-window contradiction.`);
  }
  for (const role of ["method", "motive"] as const) {
    if (blueprint.clues.filter((clue) => clue.proofRole === role).length !== 1) {
      throw new Error(`${blueprint.id} needs exactly one ${role} proof clue.`);
    }
  }
  if (blueprint.clues.filter((clue) => clue.contradiction).length < 3) {
    throw new Error(`${blueprint.id} needs at least three interview contradictions.`);
  }
}

/** Expand a compact, fictional blueprint into a validated Case V2 shape. */
export function createMysteryCase(blueprint: MysteryCaseBlueprint): CaseDefinition {
  assertBlueprint(blueprint);

  const locationIds = blueprint.locations.map((_, index) => `loc_${index + 1}`);
  const suspectIds = blueprint.suspects.map((_, index) => `suspect_${index + 1}`);
  const persons: Person[] = [
    {
      id: "victim",
      name: blueprint.victim.name,
      role: "victim",
      description: blueprint.victim.description,
    },
    ...blueprint.suspects.map((person, index): Person => ({
      id: suspectIds[index] ?? `suspect_${index + 1}`,
      name: person.name,
      role: "suspect",
      description: person.description,
    })),
  ];

  const contradictionClues = blueprint.clues.filter(
    (clue): clue is MysteryClueBlueprint & {
      contradiction: MysteryContradictionBlueprint;
    } => clue.contradiction !== undefined,
  );
  const coreClue = contradictionClues.find(
    (clue) => clue.contradiction.materiality === "core",
  );
  const methodClue = blueprint.clues.find((clue) => clue.proofRole === "method");
  const motiveClue = blueprint.clues.find((clue) => clue.proofRole === "motive");
  if (!coreClue || !methodClue || !motiveClue) {
    throw new Error(`${blueprint.id} failed proof-clue selection.`);
  }

  const propositionTruth = Object.fromEntries(
    blueprint.clues.map((clue) => [`prop_${clue.id}`, true]),
  );

  return {
    meta: {
      schemaVersion: 2,
      id: `case_${blueprint.id}`,
      revision: 1,
      title: blueprint.title,
      summary: blueprint.summary,
      briefing:
        `${blueprint.briefing} 모든 인물, 단체, 장소, 대화는 합성된 허구이며, ` +
        "공개된 종결 사건에서는 일반적인 수사 메커니즘만 참고했다.",
      fictional: true,
      contentWarnings: [
        "성인의 사망 사건(비그래픽)",
        "거짓 진술과 용의자 심문",
        ...(blueprint.contentWarnings ?? []),
      ],
    },
    entryLocationIds: [locationIds[0] ?? "loc_1"],
    persons,
    locations: blueprint.locations.map((location, index) => ({
      id: locationIds[index] ?? `loc_${index + 1}`,
      name: location.name,
      description: location.description,
      requires: index === 0 ? always : visited(locationIds[0] ?? "loc_1"),
    })),
    actions: blueprint.clues.map((clue) => ({
      id: `act_${clue.id}`,
      locationId: locationIds[clue.location] ?? "loc_1",
      label: clue.actionLabel,
      description: clue.actionDescription,
      requires: visited(locationIds[clue.location] ?? "loc_1"),
    })),
    evidence: blueprint.clues.map((clue) => ({
      id: `ev_${clue.id}`,
      name: clue.evidenceName,
      description: clue.evidenceDescription,
      locationId: locationIds[clue.location] ?? "loc_1",
      discoveryActionId: `act_${clue.id}`,
    })),
    analyses: blueprint.clues.map((clue) => ({
      id: `an_${clue.id}`,
      evidenceId: `ev_${clue.id}`,
      label: clue.analysisLabel,
      description: clue.analysisDescription,
      requires: collected(`ev_${clue.id}`),
    })),
    findings: blueprint.clues.map((clue) => ({
      id: `finding_${clue.id}`,
      label: clue.findingLabel,
      description: clue.findingDescription,
      source: { kind: "analysis" as const, analysisId: `an_${clue.id}` },
      propositionIds: [`prop_${clue.id}`],
    })),
    propositions: blueprint.clues.map((clue) => ({
      id: `prop_${clue.id}`,
      text: clue.proposition,
    })),
    topics: contradictionClues.map((clue) => ({
      id: `topic_${clue.id}`,
      label: clue.contradiction.topic,
    })),
    statements: contradictionClues.flatMap((clue) => {
      const suspectId = suspectIds[clue.contradiction.suspect] ?? "suspect_1";
      const base = {
        id: `st_${clue.id}`,
        personId: suspectId,
        topicId: `topic_${clue.id}`,
        text: clue.contradiction.statement,
        content: {
          kind: "claim" as const,
          propositionId: `prop_${clue.id}`,
          polarity: "deny" as const,
        },
      };
      const pressed = {
        id: `st_${clue.id}_pressed`,
        personId: suspectId,
        topicId: `topic_${clue.id}`,
        text:
          clue.contradiction.pressureResponse ??
          `그 기록이 있다는 건 인정합니다. 하지만 ${clue.contradiction.topic}만으로 사건과 연결할 수는 없습니다.`,
        content: {
          kind: "claim" as const,
          propositionId: `prop_${clue.id}`,
          polarity: "affirm" as const,
        },
      };
      return clue.contradiction.confrontation
        ? [
            base,
            pressed,
            {
              id: `st_${clue.id}_confronted`,
              personId: suspectId,
              topicId: `topic_${clue.id}`,
              text: clue.contradiction.confrontation,
              content: { kind: "non-answer" as const, behavior: "refuse" as const },
            },
          ]
        : [base, pressed];
    }),
    interviewRules: contradictionClues.flatMap((clue) => {
      const suspectId = suspectIds[clue.contradiction.suspect] ?? "suspect_1";
      return [
        {
          id: `rule_${clue.id}`,
          personId: suspectId,
          topicId: `topic_${clue.id}`,
          statementId: `st_${clue.id}`,
          priority: 10,
          requires: always,
        },
        {
          id: `rule_${clue.id}_pressed`,
          personId: suspectId,
          topicId: `topic_${clue.id}`,
          statementId: `st_${clue.id}_pressed`,
          priority: 20,
          requires: all(
            obtained(`st_${clue.id}`),
            analyzed(`an_${clue.id}`),
          ),
        },
      ];
    }),
    contradictions: contradictionClues.map((clue) => ({
      id: `con_${clue.id}`,
      label: clue.contradiction.label,
      description: clue.contradiction.description,
      sourceRefs: [
        { kind: "finding" as const, id: `finding_${clue.id}` },
        { kind: "statement" as const, id: `st_${clue.id}` },
      ],
      materiality: clue.contradiction.materiality,
      overlapsCrimeWindow: clue.contradiction.overlapsCrimeWindow,
      confrontation: clue.contradiction.confrontation
        ? {
            personId: suspectIds[clue.contradiction.suspect] ?? "suspect_1",
            revealsStatementIds: [`st_${clue.id}_confronted`],
          }
        : null,
    })),
    accusationForm: {
      methods: options("method", blueprint.answers.method),
      times: options("time", blueprint.answers.time),
      motives: options("motive", blueprint.answers.motive),
      maxSupportRefs: 3,
    },
    adjudication: {
      expected: {
        suspectId: suspectIds[blueprint.culprit] ?? "suspect_1",
        methodId: "method_correct",
        timeId: "time_correct",
        motiveId: "motive_correct",
      },
      slotPoints: { suspect: 15, method: 15, time: 15, motive: 15 },
      proofGroups: [
        {
          id: "proof_crime_window",
          label: "범행 시간과 맞닿은 거짓말",
          points: 20,
          required: true,
          allOf: [{ kind: "contradiction", id: `con_${coreClue.id}` }],
          anyOf: [],
        },
        {
          id: "proof_method",
          label: "범행 수단의 물적 근거",
          points: 10,
          required: true,
          allOf: [{ kind: "finding", id: `finding_${methodClue.id}` }],
          anyOf: [],
        },
        {
          id: "proof_motive",
          label: "동기의 독립 근거",
          points: 10,
          required: true,
          allOf: [{ kind: "finding", id: `finding_${motiveClue.id}` }],
          anyOf: [],
        },
      ],
      passScore: 80,
      completeScore: 100,
      propositionTruth,
    },
  };
}
