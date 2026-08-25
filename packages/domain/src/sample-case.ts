import type { CaseDefinition } from "./types.js";

const always = { kind: "always" } as const;

const visited = (locationId: string) =>
  ({ kind: "visited-location", locationId }) as const;

const collected = (evidenceId: string) =>
  ({ kind: "collected-evidence", evidenceId }) as const;

const analyzed = (analysisId: string) =>
  ({ kind: "completed-analysis", analysisId }) as const;

const obtained = (statementId: string) =>
  ({ kind: "obtained-statement", statementId }) as const;

/**
 * A compact, fully fictional vertical-slice case for the deterministic domain
 * engine. It combines familiar mystery structures without reproducing a real
 * person, place, crime, or investigation.
 */
export const closedArchiveCase: CaseDefinition = {
  meta: {
    schemaVersion: 2,
    id: "case_closed_archive",
    revision: 1,
    title: "닫힌 기록실의 17분",
    summary:
      "시민기록관의 야간 전시 준비 중 관장이 숨진다. 세 용의자의 거짓말은 모두 드러나지만, 범행 시간과 맞닿은 거짓말은 하나뿐이다.",
    briefing:
      "20시 30분, 시민기록관 기록실에서 관장 백서진이 숨진 채 발견되었다. 기록관은 외부인 출입이 통제된 상태였고 현장에 있던 성인은 운영실장 윤미라, 보존사 한도현, 취재 기자 정소라뿐이었다. 현장과 전자 기록을 조사하고 진술의 모순을 가려, 범인, 수단, 시각, 동기를 증거와 함께 제시하라. 이 사건과 모든 인물, 단체, 장소, 대화는 완전한 허구이며 특정 실제 사건을 재현하지 않는다. 사망과 사인은 비그래픽 수사 정보로만 표현된다.",
    fictional: true,
    contentWarnings: [
      "성인의 사망 사건(비그래픽)",
      "회계 부정",
      "거짓 진술과 누명 시도",
      "특정 실제 사건과 무관한 합성 허구",
    ],
  },

  entryLocationIds: ["loc_records"],

  persons: [
    {
      id: "vic_seojin",
      name: "백서진",
      role: "victim",
      description:
        "시민기록관 관장. 다음 날 이사회에 회계 감사 결과를 보고할 예정이었다.",
    },
    {
      id: "sus_mira",
      name: "윤미라",
      role: "suspect",
      description:
        "기록관 운영실장. 회계, 출입키, 보안 토큰을 관리한다.",
    },
    {
      id: "sus_dohyun",
      name: "한도현",
      role: "suspect",
      description:
        "기록물 보존사. 전시 일정 문제로 피해자와 언쟁한 적이 있다.",
    },
    {
      id: "sus_sora",
      name: "정소라",
      role: "suspect",
      description:
        "전시를 취재하던 기자. 제한 문서에 관심을 보였다.",
    },
  ],

  locations: [
    {
      id: "loc_records",
      name: "기록실",
      description:
        "사건 현장. 피해자의 책상, 기록물 서가, 출입구 쪽 반납 카트가 있다.",
      requires: always,
    },
    {
      id: "loc_lab",
      name: "보존실",
      description:
        "온습도 교정 장비와 작업 일지가 있는 한도현의 작업 공간이다.",
      requires: visited("loc_records"),
    },
    {
      id: "loc_service",
      name: "서비스 홀",
      description:
        "방문자 대기 구역과 직원용 보안 콘솔이 불투명 칸막이로 나뉜 공간이다.",
      requires: visited("loc_records"),
    },
  ],

  actions: [
    {
      id: "act_scene_report",
      locationId: "loc_records",
      label: "현장, 검시 요약 확인",
      description: "현장 상태와 비그래픽 검시 요약으로 범행 시간대를 좁힌다.",
      requires: visited("loc_records"),
    },
    {
      id: "act_search_shelves",
      locationId: "loc_records",
      label: "서가와 반납 카트 대조",
      description:
        "서가의 빈 자국과 출입구 반납 카트에서 발견된 물건을 대조한다.",
      requires: visited("loc_records"),
    },
    {
      id: "act_check_phone",
      locationId: "loc_records",
      label: "피해자 휴대전화 보존",
      description: "메시지를 변경하지 않고 발송 메타데이터를 보존한다.",
      requires: visited("loc_records"),
    },
    {
      id: "act_search_desk",
      locationId: "loc_records",
      label: "피해자 책상 조사",
      description: "다음 날 보고 예정이던 감사 자료를 확인한다.",
      requires: visited("loc_records"),
    },
    {
      id: "act_check_lab_console",
      locationId: "loc_lab",
      label: "교정 장비 기록 보존",
      description: "자동 기록과 사람이 직접 입력한 교정 기록을 구분해 보존한다.",
      requires: visited("loc_lab"),
    },
    {
      id: "act_check_security_console",
      locationId: "loc_service",
      label: "보안 콘솔 감사 기록 확인",
      description: "카메라 중단과 복구가 발생한 방식과 시각을 확인한다.",
      requires: visited("loc_service"),
    },
    {
      id: "act_check_token_log",
      locationId: "loc_service",
      label: "보안 토큰 인계 기록 대조",
      description: "카메라 제어에 사용된 토큰의 지급, 회수 기록을 대조한다.",
      requires: {
        kind: "all",
        conditions: [visited("loc_service"), analyzed("an_camera_audit")],
      },
    },
    {
      id: "act_check_key_log",
      locationId: "loc_service",
      label: "마스터키 기록 확인",
      description: "기록실 출입에 사용된 전자키의 식별 번호를 확인한다.",
      requires: visited("loc_service"),
    },
    {
      id: "act_search_shred_bin",
      locationId: "loc_service",
      label: "감사 문서 접근 기록 대조",
      description:
        "문서, 프린터 감사 로그와 운영실장 전용 보안함의 파쇄 봉투를 대조한다.",
      requires: {
        kind: "all",
        conditions: [visited("loc_service"), analyzed("an_invoice_audit")],
      },
    },
    {
      id: "act_request_call_record",
      locationId: "loc_service",
      label: "영상 통화 기록 요청",
      description:
        "정소라의 진술에 따라 편집자가 보존한 통화 기록을 제출받는다.",
      requires: {
        kind: "all",
        conditions: [visited("loc_service"), obtained("st_sora_02")],
      },
    },
    {
      id: "act_recover_footage",
      locationId: "loc_service",
      label: "중단 직전 영상 복원",
      description: "카메라가 꺼지기 직전의 보존 프레임을 복원한다.",
      requires: {
        kind: "all",
        conditions: [visited("loc_service"), analyzed("an_camera_audit")],
      },
    },
    {
      id: "act_review_sora_media",
      locationId: "loc_service",
      label: "기자 기기 기록 확인",
      description:
        "정소라가 동의해 제출한 기기에서 사건 당일 촬영 시각과 대상만 확인한다.",
      requires: {
        kind: "all",
        conditions: [visited("loc_service"), obtained("st_sora_04")],
      },
    },
  ],

  evidence: [
    {
      id: "ev_time_window",
      name: "현장, 검시 시간대 보고",
      description:
        "사망은 19시 50분에서 20시 05분 사이이며, 장시간의 충돌은 없었다.",
      locationId: "loc_records",
      discoveryActionId: "act_scene_report",
    },
    {
      id: "ev_bookend_match",
      name: "황동 북엔드 대조 기록",
      description:
        "한 쌍 중 사라진 북엔드와 반납 카트 회수품의 형태, 서가 먼지 자국이 일치한다. 회수품은 최근 닦인 상태다.",
      locationId: "loc_records",
      discoveryActionId: "act_search_shelves",
    },
    {
      id: "ev_scheduled_mail",
      name: "20시 17분 이메일 메타데이터",
      description:
        "이메일은 20시 01분 피해자 휴대전화에서 작성되어 20시 17분 예약 발송되었다.",
      locationId: "loc_records",
      discoveryActionId: "act_check_phone",
    },
    {
      id: "ev_invoice_audit",
      name: "중복 지급 감사표",
      description:
        "중복 지급 승인에 윤미라의 계정이 사용되었고, 피해자는 '미라 소명, 내일 이사회'라고 적었다.",
      locationId: "loc_records",
      discoveryActionId: "act_search_desk",
    },
    {
      id: "ev_lab_calibration",
      name: "보존 장비 수동 입력 기록",
      description:
        "한도현은 19시 43분부터 47분까지 자리를 비웠지만 19시 48분부터 20시 07분까지 90초 간격으로 교정값을 직접 입력했다.",
      locationId: "loc_lab",
      discoveryActionId: "act_check_lab_console",
    },
    {
      id: "ev_camera_audit",
      name: "복도 카메라 감사 로그",
      description:
        "카메라는 19시 51분 수동 중단되어 20시 07분 복구되었고, 작업 계정은 윤미라였다.",
      locationId: "loc_service",
      discoveryActionId: "act_check_security_console",
    },
    {
      id: "ev_token_custody",
      name: "보안 토큰 인계 기록",
      description:
        "제어 작업에 필요한 토큰은 윤미라에게 지급됐으며 사건 후 그의 열쇠고리에서 회수됐다.",
      locationId: "loc_service",
      discoveryActionId: "act_check_token_log",
    },
    {
      id: "ev_master_key_log",
      name: "기록실 마스터키 로그",
      description:
        "윤미라에게 배정된 M-02 키가 19시 54분 기록실 문을 열었다.",
      locationId: "loc_service",
      discoveryActionId: "act_check_key_log",
    },
    {
      id: "ev_audit_access",
      name: "감사 파일 접근, 출력 기록",
      description:
        "윤미라는 19시 05분 감사 파일을 열어 출력했다. 출력물 일부는 그의 전용 보안함에 든 파쇄 봉투에서 발견됐다.",
      locationId: "loc_service",
      discoveryActionId: "act_search_shred_bin",
    },
    {
      id: "ev_video_call",
      name: "편집자 영상 통화 기록",
      description:
        "정소라는 19시 50분부터 20시 06분까지 고정된 서비스 홀 방문자 좌석을 배경으로 끊김 없이 통화했다.",
      locationId: "loc_service",
      discoveryActionId: "act_request_call_record",
    },
    {
      id: "ev_blue_folder",
      name: "파란 파일 이동 기록",
      description:
        "19시 46분 윤미라가 서비스 홀 카운터에서 정소라의 파란 파일을 가져가는 모습이 남았고, 파일은 기록실 현장에서 발견됐다.",
      locationId: "loc_service",
      discoveryActionId: "act_recover_footage",
    },
    {
      id: "ev_restricted_photo",
      name: "제한 문서 촬영 기록",
      description:
        "정소라는 인터뷰 직후인 19시 33분 제한된 회계 요약표를 촬영했다.",
      locationId: "loc_service",
      discoveryActionId: "act_review_sora_media",
    },
  ],

  analyses: [
    {
      id: "an_time_window",
      evidenceId: "ev_time_window",
      label: "범행 시간 확정",
      description: "사망 시각의 공통 범위를 19시 50분~20시 05분으로 확정한다.",
      requires: collected("ev_time_window"),
    },
    {
      id: "an_bookend_match",
      evidenceId: "ev_bookend_match",
      label: "북엔드 형태 대조",
      description: "서가 자국과 회수품을 비교해 범행 수단을 특정한다.",
      requires: collected("ev_bookend_match"),
    },
    {
      id: "an_scheduled_mail",
      evidenceId: "ev_scheduled_mail",
      label: "이메일 예약 발송 판별",
      description: "작성 시각과 실제 전송 시각을 분리한다.",
      requires: collected("ev_scheduled_mail"),
    },
    {
      id: "an_invoice_audit",
      evidenceId: "ev_invoice_audit",
      label: "감사표 승인 경로 검토",
      description: "중복 지급과 다음 날 이사회 보고 대상을 확인한다.",
      requires: collected("ev_invoice_audit"),
    },
    {
      id: "an_lab_calibration",
      evidenceId: "ev_lab_calibration",
      label: "자동, 수동 장비 기록 분리",
      description: "사람이 장비 앞에 있어야 했던 입력 구간을 확정한다.",
      requires: collected("ev_lab_calibration"),
    },
    {
      id: "an_camera_audit",
      evidenceId: "ev_camera_audit",
      label: "카메라 중단 원인 분석",
      description: "장애가 아닌 인증된 수동 조작임을 확인한다.",
      requires: collected("ev_camera_audit"),
    },
    {
      id: "an_token_custody",
      evidenceId: "ev_token_custody",
      label: "토큰 사용 주체 대조",
      description: "감사 로그의 인증 정보와 토큰 인계 기록을 대조한다.",
      requires: collected("ev_token_custody"),
    },
    {
      id: "an_master_key_log",
      evidenceId: "ev_master_key_log",
      label: "키 배정자 확인",
      description: "범행 시간대 출입키를 배정 장부와 대조한다.",
      requires: collected("ev_master_key_log"),
    },
    {
      id: "an_audit_access",
      evidenceId: "ev_audit_access",
      label: "감사 자료 인지 여부 확인",
      description: "접근, 출력, 파쇄 기록으로 윤미라의 사전 인지 여부를 확인한다.",
      requires: collected("ev_audit_access"),
    },
    {
      id: "an_video_call",
      evidenceId: "ev_video_call",
      label: "통화 연속성과 배경 검증",
      description: "녹화 누락과 배경 전환이 없었는지 확인한다.",
      requires: collected("ev_video_call"),
    },
    {
      id: "an_blue_folder",
      evidenceId: "ev_blue_folder",
      label: "파일 이동 경로 복원",
      description: "카운터에서 현장까지 파란 파일이 이동한 경로를 복원한다.",
      requires: collected("ev_blue_folder"),
    },
    {
      id: "an_restricted_photo",
      evidenceId: "ev_restricted_photo",
      label: "촬영 시각 확인",
      description: "촬영 시각이 범행 시간 전인지 확인한다.",
      requires: collected("ev_restricted_photo"),
    },
  ],

  findings: [
    {
      id: "fd_time_window",
      label: "범행 시간대",
      description: "범행은 19시 50분에서 20시 05분 사이에 일어났다.",
      source: { kind: "analysis", analysisId: "an_time_window" },
      propositionIds: ["prop_crime_window_1950_2005"],
    },
    {
      id: "fd_bookend_match",
      label: "범행 수단",
      description: "기록실의 황동 북엔드가 범행에 사용됐다.",
      source: { kind: "analysis", analysisId: "an_bookend_match" },
      propositionIds: ["prop_bookend_was_method", "prop_bookends_present_1800"],
    },
    {
      id: "fd_mail_scheduled",
      label: "예약 이메일",
      description: "20시 17분 수신 시각은 피해자의 생존 시각을 뜻하지 않는다.",
      source: { kind: "analysis", analysisId: "an_scheduled_mail" },
      propositionIds: ["prop_victim_alive_2017"],
    },
    {
      id: "fd_invoice_exposure",
      label: "드러날 예정이던 회계 부정",
      description: "윤미라는 다음 날 이사회에서 중복 지급 문제를 소명해야 했다.",
      source: { kind: "analysis", analysisId: "an_invoice_audit" },
      propositionIds: ["prop_invoice_exposure", "prop_mira_unaware_audit"],
    },
    {
      id: "fd_lab_timeline",
      label: "보존실 작업 시간",
      description:
        "한도현의 초기 진술에는 빈틈이 있지만 실제 범행 시간에는 장비 앞에 있었다.",
      source: { kind: "analysis", analysisId: "an_lab_calibration" },
      propositionIds: ["prop_dohyun_never_left", "prop_dohyun_calibrating"],
    },
    {
      id: "fd_camera_manual",
      label: "수동 카메라 중단",
      description: "윤미라 계정으로 범행 시간대 카메라를 고의로 중단했다.",
      source: { kind: "analysis", analysisId: "an_camera_audit" },
      propositionIds: ["prop_mira_no_console"],
    },
    {
      id: "fd_token_mira",
      label: "윤미라가 보유한 보안 토큰",
      description: "수동 조작에 필요한 물리 토큰도 윤미라가 계속 보유했다.",
      source: { kind: "analysis", analysisId: "an_token_custody" },
      propositionIds: ["prop_mira_no_console"],
    },
    {
      id: "fd_key_mira",
      label: "범행 시간대 기록실 출입",
      description: "윤미라의 키가 19시 54분 기록실을 열었다.",
      source: { kind: "analysis", analysisId: "an_master_key_log" },
      propositionIds: ["prop_mira_service_only"],
    },
    {
      id: "fd_audit_access",
      label: "감사 자료 사전 인지",
      description: "윤미라는 사건 전 감사 자료의 내용과 보고 계획을 알고 있었다.",
      source: { kind: "analysis", analysisId: "an_audit_access" },
      propositionIds: ["prop_mira_unaware_audit"],
    },
    {
      id: "fd_sora_videocall",
      label: "정소라의 범행 시간대 위치",
      description: "정소라는 범행 시간 내내 서비스 홀 방문자 좌석에 있었다.",
      source: { kind: "analysis", analysisId: "an_video_call" },
      propositionIds: ["prop_sora_videocall"],
    },
    {
      id: "fd_folder_moved",
      label: "파란 파일을 옮긴 사람",
      description: "윤미라가 정소라의 파일을 가져가 현장에 놓았다.",
      source: { kind: "analysis", analysisId: "an_blue_folder" },
      propositionIds: ["prop_mira_no_folder", "prop_sora_left_folder"],
    },
    {
      id: "fd_sora_photo",
      label: "정소라의 제한 문서 촬영",
      description: "정소라는 범행 전에 회계 문서를 촬영하고 이를 숨겼다.",
      source: { kind: "analysis", analysisId: "an_restricted_photo" },
      propositionIds: ["prop_sora_no_finance_photo"],
    },
  ],

  propositions: [
    {
      id: "prop_crime_window_1950_2005",
      text: "범행은 19시 50분에서 20시 05분 사이에 일어났다.",
    },
    {
      id: "prop_bookend_was_method",
      text: "기록실의 황동 북엔드가 범행 수단이었다.",
    },
    {
      id: "prop_mira_service_only",
      text: "윤미라는 19시 45분 이후 서비스 홀에만 있었다.",
    },
    {
      id: "prop_mira_no_console",
      text: "윤미라는 사건 당일 보안 콘솔에 접근하지 않았다.",
    },
    {
      id: "prop_mira_no_folder",
      text: "윤미라는 정소라의 파란 파일을 만지지 않았다.",
    },
    {
      id: "prop_victim_alive_2017",
      text: "피해자는 이메일이 도착한 20시 17분에도 살아 있었다.",
    },
    {
      id: "prop_mira_unaware_audit",
      text: "윤미라는 중복 지급 감사와 이사회 보고를 몰랐다.",
    },
    {
      id: "prop_dohyun_never_left",
      text: "한도현은 19시 30분 이후 보존실을 한 번도 떠나지 않았다.",
    },
    {
      id: "prop_dohyun_calibrating",
      text: "한도현은 19시 48분부터 20시 07분까지 교정 작업을 직접 수행했다.",
    },
    {
      id: "prop_dohyun_heard_woman",
      text: "한도현은 19시 52분경 피해자와 여성의 언쟁을 들었다.",
    },
    {
      id: "prop_bookends_present_1800",
      text: "18시에는 기록실 서가에 황동 북엔드 한 쌍이 있었다.",
    },
    {
      id: "prop_dispute_resolved",
      text: "한도현과 피해자의 전시 일정 분쟁은 저녁 전에 정리됐다.",
    },
    {
      id: "prop_sora_interview_ended",
      text: "정소라의 인터뷰는 19시 32분에 끝났다.",
    },
    {
      id: "prop_sora_videocall",
      text: "정소라는 19시 50분부터 20시 06분까지 서비스 홀에서 영상 통화했다.",
    },
    {
      id: "prop_sora_left_folder",
      text: "정소라는 19시 40분경 파란 파일을 서비스 홀 카운터에 두었다.",
    },
    {
      id: "prop_sora_no_finance_photo",
      text: "정소라는 회계, 재무 문서를 촬영하지 않았다.",
    },
    {
      id: "prop_sora_mail_after_exit",
      text: "정소라는 퇴장 후 20시 17분 이메일을 받았다.",
    },
    {
      id: "prop_invoice_exposure",
      text: "윤미라는 다음 날 이사회에서 중복 지급 문제를 소명할 예정이었다.",
    },
  ],

  topics: [
    { id: "topic_whereabouts", label: "사건 전후 행적" },
    { id: "topic_security", label: "카메라와 보안 콘솔" },
    { id: "topic_folder", label: "파란 파일" },
    { id: "topic_email", label: "20시 17분 이메일" },
    { id: "topic_audit", label: "중복 지급 감사" },
    { id: "topic_lab_work", label: "보존실 교정 작업" },
    { id: "topic_argument", label: "언쟁과 전시 일정" },
    { id: "topic_exhibit", label: "전시 일정 분쟁" },
    { id: "topic_bookends", label: "황동 북엔드" },
    { id: "topic_interview", label: "관장 인터뷰" },
    { id: "topic_photos", label: "제한 문서 촬영" },
  ],

  statements: [
    {
      id: "st_mira_01",
      personId: "sus_mira",
      topicId: "topic_whereabouts",
      text: "19시 45분부터 발견 때까지 서비스 홀 운영석에 있었고 기록실 쪽에는 가지 않았어요.",
      content: {
        kind: "claim",
        propositionId: "prop_mira_service_only",
        polarity: "affirm",
      },
    },
    {
      id: "st_mira_02",
      personId: "sus_mira",
      topicId: "topic_security",
      text: "카메라 장애는 자동으로 난 겁니다. 저는 보안 콘솔에 접속하지 않았어요.",
      content: {
        kind: "claim",
        propositionId: "prop_mira_no_console",
        polarity: "affirm",
      },
    },
    {
      id: "st_mira_03",
      personId: "sus_mira",
      topicId: "topic_folder",
      text: "소라 씨의 파란 파일은 만진 적 없습니다. 20시쯤 기록실 앞에서 본 것뿐이에요.",
      content: {
        kind: "claim",
        propositionId: "prop_mira_no_folder",
        polarity: "affirm",
      },
    },
    {
      id: "st_mira_04",
      personId: "sus_mira",
      topicId: "topic_email",
      text: "20시 17분에 관장 이메일이 왔으니 그때까지 살아 있었던 거죠.",
      content: {
        kind: "claim",
        propositionId: "prop_victim_alive_2017",
        polarity: "affirm",
      },
    },
    {
      id: "st_mira_05",
      personId: "sus_mira",
      topicId: "topic_audit",
      text: "중복 지급 감사는 전혀 몰랐고 관장에게 관련 말을 들은 적도 없습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_mira_unaware_audit",
        polarity: "affirm",
      },
    },
    {
      id: "st_dohyun_01",
      personId: "sus_dohyun",
      topicId: "topic_whereabouts",
      text: "19시 30분 이후에는 한 번도 보존실을 떠나지 않았습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_dohyun_never_left",
        polarity: "affirm",
      },
    },
    {
      id: "st_dohyun_02",
      personId: "sus_dohyun",
      topicId: "topic_lab_work",
      text: "19시 48분부터 20시 07분까지는 교정 작업을 직접 하고 있었습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_dohyun_calibrating",
        polarity: "affirm",
      },
    },
    {
      id: "st_dohyun_03",
      personId: "sus_dohyun",
      topicId: "topic_argument",
      text: "19시 52분쯤 기록실 방향에서 관장과 여성의 언쟁이 들렸습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_dohyun_heard_woman",
        polarity: "affirm",
      },
    },
    {
      id: "st_dohyun_04",
      personId: "sus_dohyun",
      topicId: "topic_bookends",
      text: "18시에는 기록실 서가에 황동 북엔드 한 쌍이 있었습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_bookends_present_1800",
        polarity: "affirm",
      },
    },
    {
      id: "st_dohyun_05",
      personId: "sus_dohyun",
      topicId: "topic_exhibit",
      text: "오후에 전시 일정으로 다퉜지만 저녁 전에 지연을 승인받았습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_dispute_resolved",
        polarity: "affirm",
      },
    },
    {
      id: "st_sora_01",
      personId: "sus_sora",
      topicId: "topic_interview",
      text: "인터뷰는 19시 32분에 끝났고 이후 서비스 홀에서 기다렸어요.",
      content: {
        kind: "claim",
        propositionId: "prop_sora_interview_ended",
        polarity: "affirm",
      },
    },
    {
      id: "st_sora_02",
      personId: "sus_sora",
      topicId: "topic_whereabouts",
      text: "19시 50분부터 20시 06분까지 편집자와 영상 통화 중이었습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_sora_videocall",
        polarity: "affirm",
      },
    },
    {
      id: "st_sora_03",
      personId: "sus_sora",
      topicId: "topic_folder",
      text: "파란 파일은 19시 40분쯤 서비스 홀 카운터에 두었습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_sora_left_folder",
        polarity: "affirm",
      },
    },
    {
      id: "st_sora_04",
      personId: "sus_sora",
      topicId: "topic_photos",
      text: "회계나 재무 문서는 촬영하지 않았습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_sora_no_finance_photo",
        polarity: "affirm",
      },
    },
    {
      id: "st_sora_05",
      personId: "sus_sora",
      topicId: "topic_email",
      text: "20시 17분 이메일은 퇴장 후 받았고 인터뷰에서 오간 내용도 아니었습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_sora_mail_after_exit",
        polarity: "affirm",
      },
    },
    {
      id: "st_mira_admit_entry",
      personId: "sus_mira",
      topicId: "topic_whereabouts",
      text: "기록실에 잠깐 들어간 건 맞아요. 하지만 관장은 살아 있었습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_mira_service_only",
        polarity: "deny",
      },
    },
    {
      id: "st_mira_admit_console",
      personId: "sus_mira",
      topicId: "topic_security",
      text: "카메라를 끈 것은 인정해요. 전시 장비 간섭을 확인하려던 겁니다.",
      content: {
        kind: "claim",
        propositionId: "prop_mira_no_console",
        polarity: "deny",
      },
    },
    {
      id: "st_mira_admit_folder",
      personId: "sus_mira",
      topicId: "topic_folder",
      text: "파일을 옮기기는 했어요. 분실되지 않게 보관하려던 것뿐입니다.",
      content: {
        kind: "claim",
        propositionId: "prop_mira_no_folder",
        polarity: "deny",
      },
    },
    {
      id: "st_mira_admit_audit",
      personId: "sus_mira",
      topicId: "topic_audit",
      text: "감사 자료를 본 것은 맞지만 충분히 설명할 수 있는 문제였습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_mira_unaware_audit",
        polarity: "deny",
      },
    },
    {
      id: "st_dohyun_admit_break",
      personId: "sus_dohyun",
      topicId: "topic_whereabouts",
      text: "19시 43분에 잠깐 나갔다가 47분에 돌아왔습니다. 규정 위반을 숨기려 했습니다.",
      content: {
        kind: "claim",
        propositionId: "prop_dohyun_never_left",
        polarity: "deny",
      },
    },
    {
      id: "st_sora_admit_photo",
      personId: "sus_sora",
      topicId: "topic_photos",
      text: "인터뷰 직후 회계 요약표를 촬영했습니다. 취재 기회를 잃을까 봐 숨겼어요.",
      content: {
        kind: "claim",
        propositionId: "prop_sora_no_finance_photo",
        polarity: "deny",
      },
    },
  ],

  interviewRules: [
    {
      id: "ir_mira_whereabouts",
      personId: "sus_mira",
      topicId: "topic_whereabouts",
      statementId: "st_mira_01",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_mira_security",
      personId: "sus_mira",
      topicId: "topic_security",
      statementId: "st_mira_02",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_mira_folder",
      personId: "sus_mira",
      topicId: "topic_folder",
      statementId: "st_mira_03",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_mira_email",
      personId: "sus_mira",
      topicId: "topic_email",
      statementId: "st_mira_04",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_mira_audit",
      personId: "sus_mira",
      topicId: "topic_audit",
      statementId: "st_mira_05",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_dohyun_whereabouts",
      personId: "sus_dohyun",
      topicId: "topic_whereabouts",
      statementId: "st_dohyun_01",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_dohyun_lab",
      personId: "sus_dohyun",
      topicId: "topic_lab_work",
      statementId: "st_dohyun_02",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_dohyun_argument",
      personId: "sus_dohyun",
      topicId: "topic_argument",
      statementId: "st_dohyun_03",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_dohyun_bookends",
      personId: "sus_dohyun",
      topicId: "topic_bookends",
      statementId: "st_dohyun_04",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_dohyun_dispute",
      personId: "sus_dohyun",
      topicId: "topic_exhibit",
      statementId: "st_dohyun_05",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_sora_interview",
      personId: "sus_sora",
      topicId: "topic_interview",
      statementId: "st_sora_01",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_sora_whereabouts",
      personId: "sus_sora",
      topicId: "topic_whereabouts",
      statementId: "st_sora_02",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_sora_folder",
      personId: "sus_sora",
      topicId: "topic_folder",
      statementId: "st_sora_03",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_sora_photos",
      personId: "sus_sora",
      topicId: "topic_photos",
      statementId: "st_sora_04",
      priority: 10,
      requires: always,
    },
    {
      id: "ir_sora_email",
      personId: "sus_sora",
      topicId: "topic_email",
      statementId: "st_sora_05",
      priority: 10,
      requires: always,
    },
  ],

  contradictions: [
    {
      id: "cx_mira_presence",
      label: "범행 시간대 기록실 출입",
      description:
        "윤미라는 기록실에 가지 않았다고 했지만 그의 키가 범행 시간대 기록실을 열었다.",
      sourceRefs: [
        { kind: "statement", id: "st_mira_01" },
        { kind: "finding", id: "fd_time_window" },
        { kind: "finding", id: "fd_key_mira" },
      ],
      materiality: "core",
      overlapsCrimeWindow: true,
      confrontation: {
        personId: "sus_mira",
        revealsStatementIds: ["st_mira_admit_entry"],
      },
    },
    {
      id: "cx_mira_camera",
      label: "카메라 수동 중단",
      description:
        "윤미라는 콘솔 접근을 부인했지만 계정 기록과 물리 토큰이 모두 그를 가리킨다.",
      sourceRefs: [
        { kind: "statement", id: "st_mira_02" },
        { kind: "finding", id: "fd_camera_manual" },
        { kind: "finding", id: "fd_token_mira" },
      ],
      materiality: "core",
      overlapsCrimeWindow: true,
      confrontation: {
        personId: "sus_mira",
        revealsStatementIds: ["st_mira_admit_console"],
      },
    },
    {
      id: "cx_mira_staging",
      label: "생존 시각과 용의자 조작",
      description:
        "예약 이메일은 피해자의 생존을 증명하지 않으며, 윤미라는 정소라가 범행 장소에 있는 듯 보이도록 그의 파일을 옮겼다.",
      sourceRefs: [
        { kind: "statement", id: "st_mira_03" },
        { kind: "statement", id: "st_mira_04" },
        { kind: "finding", id: "fd_mail_scheduled" },
        { kind: "finding", id: "fd_sora_videocall" },
        { kind: "finding", id: "fd_folder_moved" },
      ],
      materiality: "core",
      overlapsCrimeWindow: true,
      confrontation: {
        personId: "sus_mira",
        revealsStatementIds: ["st_mira_admit_folder"],
      },
    },
    {
      id: "cx_mira_motive",
      label: "감사 자료 사전 인지",
      description:
        "윤미라는 감사를 몰랐다고 했지만 직접 문서를 열고 출력한 뒤 파쇄했다.",
      sourceRefs: [
        { kind: "statement", id: "st_mira_05" },
        { kind: "finding", id: "fd_invoice_exposure" },
        { kind: "finding", id: "fd_audit_access" },
      ],
      materiality: "core",
      overlapsCrimeWindow: true,
      confrontation: {
        personId: "sus_mira",
        revealsStatementIds: ["st_mira_admit_audit"],
      },
    },
    {
      id: "cx_dohyun_side_lie",
      label: "범행 전의 짧은 이탈",
      description:
        "한도현은 계속 보존실에 있었다고 했지만 범행 시간 전 4분 동안 자리를 비웠다. 실제 범행 시간에는 수동 작업 중이었다.",
      sourceRefs: [
        { kind: "statement", id: "st_dohyun_01" },
        { kind: "finding", id: "fd_lab_timeline" },
      ],
      materiality: "peripheral",
      overlapsCrimeWindow: false,
      confrontation: {
        personId: "sus_dohyun",
        revealsStatementIds: ["st_dohyun_admit_break"],
      },
    },
    {
      id: "cx_sora_side_lie",
      label: "제한 문서 촬영 은폐",
      description:
        "정소라는 문서를 촬영하지 않았다고 했지만 범행 시간 전에 찍은 사진이 확인됐다.",
      sourceRefs: [
        { kind: "statement", id: "st_sora_04" },
        { kind: "finding", id: "fd_sora_photo" },
      ],
      materiality: "peripheral",
      overlapsCrimeWindow: false,
      confrontation: {
        personId: "sus_sora",
        revealsStatementIds: ["st_sora_admit_photo"],
      },
    },
  ],

  accusationForm: {
    methods: [
      { id: "method_bookend", label: "기록실의 황동 북엔드" },
      { id: "method_poison", label: "음료에 섞인 독성 물질" },
      { id: "method_staged_accident", label: "시설 사고로 위장" },
    ],
    times: [
      { id: "time_before_1945", label: "19시 45분 이전" },
      { id: "time_1950_2005", label: "19시 50분~20시 05분" },
      { id: "time_after_2017", label: "20시 17분 이후" },
    ],
    motives: [
      { id: "motive_audit_exposure", label: "회계 부정의 이사회 공개 저지" },
      { id: "motive_exhibit_dispute", label: "전시 일정 분쟁에 대한 보복" },
      { id: "motive_restricted_scoop", label: "제한 문서 특종 확보" },
    ],
    maxSupportRefs: 14,
  },

  adjudication: {
    expected: {
      suspectId: "sus_mira",
      methodId: "method_bookend",
      timeId: "time_1950_2005",
      motiveId: "motive_audit_exposure",
    },
    slotPoints: {
      suspect: 25,
      method: 10,
      time: 5,
      motive: 10,
    },
    proofGroups: [
      {
        id: "pg_method",
        label: "범행 수단 특정",
        points: 10,
        required: true,
        allOf: [{ kind: "finding", id: "fd_bookend_match" }],
        anyOf: [],
      },
      {
        id: "pg_opportunity",
        label: "범행 시간대 현장 접근",
        points: 12,
        required: true,
        allOf: [
          { kind: "finding", id: "fd_time_window" },
          { kind: "finding", id: "fd_key_mira" },
          { kind: "contradiction", id: "cx_mira_presence" },
        ],
        anyOf: [],
      },
      {
        id: "pg_blackout",
        label: "카메라 중단 통제",
        points: 10,
        required: true,
        allOf: [
          { kind: "finding", id: "fd_camera_manual" },
          { kind: "finding", id: "fd_token_mira" },
          { kind: "contradiction", id: "cx_mira_camera" },
        ],
        anyOf: [],
      },
      {
        id: "pg_motive",
        label: "회계 감사 은폐 동기",
        points: 8,
        required: true,
        allOf: [
          { kind: "finding", id: "fd_invoice_exposure" },
          { kind: "finding", id: "fd_audit_access" },
          { kind: "contradiction", id: "cx_mira_motive" },
        ],
        anyOf: [],
      },
      {
        id: "pg_staging",
        label: "생존 시각 또는 용의자 조작",
        points: 5,
        required: true,
        allOf: [{ kind: "contradiction", id: "cx_mira_staging" }],
        anyOf: [
          { kind: "finding", id: "fd_mail_scheduled" },
          { kind: "finding", id: "fd_folder_moved" },
        ],
      },
      {
        id: "pg_alternatives",
        label: "다른 두 용의자의 범행 시간대 배제",
        points: 5,
        required: false,
        allOf: [
          { kind: "finding", id: "fd_lab_timeline" },
          { kind: "finding", id: "fd_sora_videocall" },
        ],
        anyOf: [],
      },
    ],
    passScore: 80,
    completeScore: 100,
    propositionTruth: {
      prop_crime_window_1950_2005: true,
      prop_bookend_was_method: true,
      prop_mira_service_only: false,
      prop_mira_no_console: false,
      prop_mira_no_folder: false,
      prop_victim_alive_2017: false,
      prop_mira_unaware_audit: false,
      prop_dohyun_never_left: false,
      prop_dohyun_calibrating: true,
      prop_dohyun_heard_woman: true,
      prop_bookends_present_1800: true,
      prop_dispute_resolved: true,
      prop_sora_interview_ended: true,
      prop_sora_videocall: true,
      prop_sora_left_folder: true,
      prop_sora_no_finance_photo: false,
      prop_sora_mail_after_exit: true,
      prop_invoice_exposure: true,
    },
  },
};
