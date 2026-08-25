import {
  closedArchiveCase,
  compileCase,
  createInitialState,
  execute,
  type CompiledCase,
  type InvestigationCommand,
  type InvestigationState,
} from "@mystery-panels/domain";

export type DemoPhase =
  | "briefing"
  | "scene"
  | "interview"
  | "board"
  | "accusation";

/**
 * Keep the compiler result visible to the demo UI and diagnostics. A broken
 * authored case should fail loudly instead of rendering a plausible but
 * internally inconsistent mock screen.
 */
export const demoCompileResult = compileCase(closedArchiveCase);

function unwrapCompiledCase(): CompiledCase {
  if (demoCompileResult.ok) return demoCompileResult.value;

  const diagnostics = demoCompileResult.issues
    .map(
      (issue) =>
        `${issue.severity.toUpperCase()} ${issue.code} ${issue.path}: ${issue.message}`,
    )
    .join("\n");
  throw new Error(`데모 사건 컴파일에 실패했습니다.\n${diagnostics}`);
}

export const compiledDemoCase = unwrapCompiledCase();

function runCommands(
  initialState: InvestigationState,
  commands: readonly InvestigationCommand[],
): InvestigationState {
  let state = initialState;

  for (const command of commands) {
    const result = execute(compiledDemoCase, state, command);
    if (!result.ok) {
      throw new Error(
        [
          `데모 명령 ${command.commandId}(${command.type})이 거절되었습니다.`,
          `${result.error.code}: ${result.error.message}`,
          JSON.stringify(result.error.details),
        ].join(" "),
      );
    }
    if (result.value.duplicate) {
      throw new Error(`데모 명령 ID가 중복되었습니다: ${command.commandId}`);
    }
    state = result.value.state;
  }

  return state;
}

function investigationCommands(
  prefix: string,
  actionId: string,
  evidenceId: string,
  analysisId: string,
): InvestigationCommand[] {
  return [
    {
      type: "PerformAction",
      commandId: `${prefix}-action`,
      actionId,
    },
    {
      type: "CollectEvidence",
      commandId: `${prefix}-collect`,
      evidenceId,
    },
    {
      type: "AnalyzeEvidence",
      commandId: `${prefix}-analyze`,
      analysisId,
    },
  ];
}

const sceneCommands: readonly InvestigationCommand[] = [
  {
    type: "VisitLocation",
    commandId: "demo-scene-visit-records",
    locationId: "loc_records",
  },
  ...investigationCommands(
    "demo-scene-time-window",
    "act_scene_report",
    "ev_time_window",
    "an_time_window",
  ),
  ...investigationCommands(
    "demo-scene-bookend",
    "act_search_shelves",
    "ev_bookend_match",
    "an_bookend_match",
  ),
];

const interviewCommands: readonly InvestigationCommand[] = [
  {
    type: "VisitLocation",
    commandId: "demo-interview-visit-lab",
    locationId: "loc_lab",
  },
  {
    type: "VisitLocation",
    commandId: "demo-interview-visit-service",
    locationId: "loc_service",
  },
  {
    type: "AskQuestion",
    commandId: "demo-interview-mira-whereabouts",
    personId: "sus_mira",
    topicId: "topic_whereabouts",
  },
  {
    type: "AskQuestion",
    commandId: "demo-interview-mira-security",
    personId: "sus_mira",
    topicId: "topic_security",
  },
  {
    type: "AskQuestion",
    commandId: "demo-interview-mira-audit",
    personId: "sus_mira",
    topicId: "topic_audit",
  },
  {
    type: "AskQuestion",
    commandId: "demo-interview-dohyun-whereabouts",
    personId: "sus_dohyun",
    topicId: "topic_whereabouts",
  },
  {
    type: "AskQuestion",
    commandId: "demo-interview-sora-whereabouts",
    personId: "sus_sora",
    topicId: "topic_whereabouts",
  },
  {
    type: "AskQuestion",
    commandId: "demo-interview-sora-folder",
    personId: "sus_sora",
    topicId: "topic_folder",
  },
  {
    type: "AskQuestion",
    commandId: "demo-interview-sora-photos",
    personId: "sus_sora",
    topicId: "topic_photos",
  },
  ...investigationCommands(
    "demo-interview-scheduled-mail",
    "act_check_phone",
    "ev_scheduled_mail",
    "an_scheduled_mail",
  ),
  ...investigationCommands(
    "demo-interview-invoice-audit",
    "act_search_desk",
    "ev_invoice_audit",
    "an_invoice_audit",
  ),
  ...investigationCommands(
    "demo-interview-lab-calibration",
    "act_check_lab_console",
    "ev_lab_calibration",
    "an_lab_calibration",
  ),
  ...investigationCommands(
    "demo-interview-camera-audit",
    "act_check_security_console",
    "ev_camera_audit",
    "an_camera_audit",
  ),
  ...investigationCommands(
    "demo-interview-master-key",
    "act_check_key_log",
    "ev_master_key_log",
    "an_master_key_log",
  ),
  ...investigationCommands(
    "demo-interview-token-custody",
    "act_check_token_log",
    "ev_token_custody",
    "an_token_custody",
  ),
  ...investigationCommands(
    "demo-interview-audit-access",
    "act_search_shred_bin",
    "ev_audit_access",
    "an_audit_access",
  ),
  ...investigationCommands(
    "demo-interview-video-call",
    "act_request_call_record",
    "ev_video_call",
    "an_video_call",
  ),
  ...investigationCommands(
    "demo-interview-blue-folder",
    "act_recover_footage",
    "ev_blue_folder",
    "an_blue_folder",
  ),
  ...investigationCommands(
    "demo-interview-restricted-photo",
    "act_review_sora_media",
    "ev_restricted_photo",
    "an_restricted_photo",
  ),
];

const boardCommands: readonly InvestigationCommand[] = [
  {
    type: "AskQuestion",
    commandId: "demo-board-mira-folder",
    personId: "sus_mira",
    topicId: "topic_folder",
  },
  {
    type: "AskQuestion",
    commandId: "demo-board-mira-email",
    personId: "sus_mira",
    topicId: "topic_email",
  },
  {
    type: "AskQuestion",
    commandId: "demo-board-dohyun-lab",
    personId: "sus_dohyun",
    topicId: "topic_lab_work",
  },
  {
    type: "AskQuestion",
    commandId: "demo-board-dohyun-argument",
    personId: "sus_dohyun",
    topicId: "topic_argument",
  },
  {
    type: "AskQuestion",
    commandId: "demo-board-dohyun-bookends",
    personId: "sus_dohyun",
    topicId: "topic_bookends",
  },
  {
    type: "AskQuestion",
    commandId: "demo-board-dohyun-exhibit",
    personId: "sus_dohyun",
    topicId: "topic_exhibit",
  },
  {
    type: "AskQuestion",
    commandId: "demo-board-sora-interview",
    personId: "sus_sora",
    topicId: "topic_interview",
  },
  {
    type: "AskQuestion",
    commandId: "demo-board-sora-email",
    personId: "sus_sora",
    topicId: "topic_email",
  },
  {
    type: "IdentifyContradiction",
    commandId: "demo-board-identify-mira-presence",
    contradictionId: "cx_mira_presence",
  },
  {
    type: "ConfrontPerson",
    commandId: "demo-board-confront-mira-presence",
    personId: "sus_mira",
    contradictionId: "cx_mira_presence",
  },
  {
    type: "IdentifyContradiction",
    commandId: "demo-board-identify-mira-camera",
    contradictionId: "cx_mira_camera",
  },
  {
    type: "ConfrontPerson",
    commandId: "demo-board-confront-mira-camera",
    personId: "sus_mira",
    contradictionId: "cx_mira_camera",
  },
  {
    type: "IdentifyContradiction",
    commandId: "demo-board-identify-mira-staging",
    contradictionId: "cx_mira_staging",
  },
  {
    type: "ConfrontPerson",
    commandId: "demo-board-confront-mira-staging",
    personId: "sus_mira",
    contradictionId: "cx_mira_staging",
  },
];

const accusationCommands: readonly InvestigationCommand[] = [
  {
    type: "IdentifyContradiction",
    commandId: "demo-accusation-identify-mira-motive",
    contradictionId: "cx_mira_motive",
  },
  {
    type: "ConfrontPerson",
    commandId: "demo-accusation-confront-mira-motive",
    personId: "sus_mira",
    contradictionId: "cx_mira_motive",
  },
  {
    type: "IdentifyContradiction",
    commandId: "demo-accusation-identify-dohyun-side-lie",
    contradictionId: "cx_dohyun_side_lie",
  },
  {
    type: "ConfrontPerson",
    commandId: "demo-accusation-confront-dohyun-side-lie",
    personId: "sus_dohyun",
    contradictionId: "cx_dohyun_side_lie",
  },
  {
    type: "IdentifyContradiction",
    commandId: "demo-accusation-identify-sora-side-lie",
    contradictionId: "cx_sora_side_lie",
  },
  {
    type: "ConfrontPerson",
    commandId: "demo-accusation-confront-sora-side-lie",
    personId: "sus_sora",
    contradictionId: "cx_sora_side_lie",
  },
];

/**
 * Build a screenshot/demo checkpoint by replaying only public domain commands.
 * No arrays are patched and no facts are injected directly into state.
 */
export function buildDemoState(phase: DemoPhase): InvestigationState {
  let state = createInitialState(compiledDemoCase);
  if (phase === "briefing") return state;

  state = runCommands(state, sceneCommands);
  if (phase === "scene") return state;

  state = runCommands(state, interviewCommands);
  if (phase === "interview") return state;

  state = runCommands(state, boardCommands);
  if (phase === "board") return state;

  return runCommands(state, accusationCommands);
}
