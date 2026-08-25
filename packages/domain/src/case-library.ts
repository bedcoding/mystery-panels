import { createMysteryCase } from "./case-factory.js";
import type {
  MysteryCaseBlueprint,
  MysteryClueBlueprint,
  MysteryContradictionBlueprint,
} from "./case-factory.js";
import type { CaseDefinition } from "./types.js";

interface ClueSeed {
  id: string;
  location: 0 | 1 | 2;
  name: string;
  evidence: string;
  conclusion: string;
  proposition: string;
  contradiction?: MysteryContradictionBlueprint;
  proofRole?: "method" | "motive";
}

function clue(seed: ClueSeed): MysteryClueBlueprint {
  return {
    id: seed.id,
    location: seed.location,
    actionLabel: `${seed.name} 확보`,
    actionDescription: seed.evidence,
    evidenceName: seed.name,
    evidenceDescription: seed.evidence,
    analysisLabel: `${seed.name} 교차분석`,
    analysisDescription: "원본의 시각, 작성 주체, 변경 이력을 다른 독립 기록과 대조한다.",
    findingLabel: `${seed.name} 분석 결론`,
    findingDescription: seed.conclusion,
    proposition: seed.proposition,
    ...(seed.contradiction ? { contradiction: seed.contradiction } : {}),
    ...(seed.proofRole ? { proofRole: seed.proofRole } : {}),
  };
}

function lie(
  suspect: 0 | 1 | 2,
  topic: string,
  statement: string,
  label: string,
  description: string,
  materiality: "core" | "peripheral",
  overlapsCrimeWindow: boolean,
  confrontation?: string,
  pressureResponse?: string,
): MysteryContradictionBlueprint {
  return {
    suspect,
    topic,
    statement,
    label,
    description,
    materiality,
    overlapsCrimeWindow,
    ...(pressureResponse ? { pressureResponse } : {}),
    ...(confrontation ? { confrontation } : {}),
  };
}

interface AuthoredBatchEntry {
  blueprint: MysteryCaseBlueprint;
  sourceCardIds: string[];
  mechanics: string[];
}

const authoredBatch: AuthoredBatchEntry[] = [
  {
    sourceCardIds: ["SRC-US-FED-1933-01", "SRC-US-FED-1950-01"],
    mechanics: ["감각 기억과 외부 기록의 교차검증", "오보 배제", "알리바이 시간창 비교"],
    blueprint: {
      id: "silent_bell",
      title: "울리지 않은 종의 9분",
      summary: "야간 미술관에서 관장이 숨진다. 멈춘 종소리를 들었다는 세 사람의 기억 중 하나만 서버 시각과 맞지 않는다.",
      briefing: "21시 12분, 폐관 준비 중인 해솔미술관 수장고에서 관장 강태욱이 숨진 채 발견되었다. 날씨와 종탑 자동기록, 직원들의 감각 기억을 대조해 9분의 공백을 복원하라.",
      victim: { name: "강태욱", description: "해솔미술관 관장. 다음 주 기증품 감사를 예고했다." },
      suspects: [
        { name: "문해진", description: "운영팀장. 시설 서버와 종탑 예약표를 관리한다." },
        { name: "이도겸", description: "복원사. 훼손된 작품의 책임 문제로 관장과 다퉜다." },
        { name: "서유라", description: "후원회 간사. 기증자 명단 비공개를 요구했다." },
      ],
      culprit: 0,
      locations: [
        { name: "수장고", description: "사건 현장과 비상 조명 제어판이 있는 밀폐 구역." },
        { name: "종탑 제어실", description: "자동 타종 서버와 정비용 수동 스위치가 있다." },
        { name: "후원회 라운지", description: "행사 영수증과 직원 우산 보관대가 남아 있다." },
      ],
      clues: [
        clue({ id: "bell_gap", location: 1, name: "종탑 서버 원본 로그", evidence: "21시 정각 타종은 실행되지 않았고 20시 58분 운영팀장 계정으로 수동 중지되었다.", conclusion: "문해진은 범행 시간대 종탑 제어실에서 서버를 직접 조작했다.", proposition: "문해진은 20시 58분 종탑 제어실에 있었다.", contradiction: lie(0, "정각 종소리", "라운지에서 정각 종을 분명히 들었어요. 제어실에는 가지 않았습니다.", "존재하지 않은 종소리", "서버 원본에는 타종이 없고 문해진 계정의 현장 조작만 남아 있다.", "core", true, "종을 들었다는 말은 취소하죠. 하지만 서버에 간 이유는 말하지 않겠습니다.", "서버 기록이 제 계정인 건 맞아요. 정각 행사를 취소하라는 관장 지시가 있어서 잠깐 올라갔을 뿐입니다.") }),
        clue({ id: "lamp_weight", location: 0, name: "넘어진 비상등", evidence: "비상등 받침의 미세한 도장 조각과 현장 바닥의 눌림 자국을 비그래픽 방식으로 보존했다.", conclusion: "현장에서 옮겨진 비상등이 치명적 충격을 일으킨 둔중한 물체와 일치한다.", proposition: "비상등은 사건에 사용된 뒤 원래 자리에서 옮겨졌다.", proofRole: "method" }),
        clue({ id: "donation_audit", location: 2, name: "기증품 감사 초안", evidence: "가공 기증자 세 명과 운영팀장 승인 계정이 연결된 감사표다.", conclusion: "피해자는 다음 날 문해진의 기증금 전용 의혹을 이사회에 보고하려 했다.", proposition: "문해진은 감사 공개를 막을 직접적인 이해관계가 있었다.", proofRole: "motive" }),
        clue({ id: "restorer_boot", location: 0, name: "젖은 작업화 자국", evidence: "수장고 입구 자국은 이도겸 작업화와 맞지만 빗물이 마르기 시작한 시각은 20시 35분 전이다.", conclusion: "이도겸은 일찍 수장고에 들어온 사실을 숨겼지만 범행 시간의 흔적은 아니다.", proposition: "이도겸은 20시 35분 전에 수장고에 들어왔다.", contradiction: lie(1, "수장고 출입", "오늘은 수장고 문턱도 넘지 않았습니다.", "너무 이른 작업화 자국", "거짓말은 드러나지만 자국은 범행 시간보다 훨씬 이르다.", "peripheral", false, undefined, "자국이 제 것인 건 인정합니다. 훼손된 작품 상태를 몰래 확인했어요. 관장에게 또 들키고 싶지 않았습니다.") }),
        clue({ id: "lounge_receipt", location: 2, name: "행사 영수증 묶음", evidence: "서유라 서명이 있는 취소 영수증은 20시 20분 라운지 단말에서 출력됐다.", conclusion: "서유라는 후원 행사를 몰래 취소하고 그 사실을 숨겼다.", proposition: "서유라는 20시 20분 라운지에서 행사를 취소했다.", contradiction: lie(2, "후원 행사", "행사 일정은 손댄 적 없어요.", "숨긴 행사 취소", "사건과 별개인 평판 문제 때문에 한 거짓말이다.", "peripheral", false, undefined, "취소 서명을 한 건 맞아요. 후원자가 빠진 걸 감추려고 했습니다. 하지만 그건 8시 20분 일이에요.") }),
        clue({ id: "rain_sensor", location: 1, name: "옥상 강우 센서", evidence: "20시 51분부터 폭우가 시작됐고 종탑 계단 창문 개방 센서는 계속 닫혀 있었다.", conclusion: "외부 계단 침입설은 날씨와 창문 센서 양쪽에서 배제된다.", proposition: "범행 시간에 외부인이 종탑 계단으로 들어오지 않았다." }),
      ],
      answers: {
        method: { correct: "수장고 비상등을 이용한 둔중한 충격", alternatives: ["약물이 든 음료", "계단 추락 위장"] },
        time: { correct: "20시 58분부터 21시 07분", alternatives: ["20시 30분 이전", "21시 12분 이후"] },
        motive: { correct: "기증금 전용 감사 공개 저지", alternatives: ["복원 일정에 대한 보복", "후원 행사 취소 은폐"] },
      },
    },
  },
  {
    sourceCardIds: ["SRC-US-FED-1950-01", "SRC-US-FED-2009-01"],
    mechanics: ["도주 수단의 분해된 부품 연결", "지나치게 완벽한 알리바이", "거짓 신고 서사 붕괴"],
    blueprint: {
      id: "third_gate",
      title: "세 번째 출입문",
      summary: "보세창고 경비 책임자의 죽음과 사라진 보석 상자. 열리지 않았다는 세 번째 문이 모든 알리바이를 무너뜨린다.",
      briefing: "새벽 2시, 백람항 보세창고에서 경비 책임자 오명석이 숨지고 봉인 화물이 사라졌다. 출입문 세 곳과 해체된 운반차 부품, 세 용의자의 맞물린 알리바이를 검증하라.",
      contentWarnings: ["절도와 내부 공모"],
      victim: { name: "오명석", description: "야간 경비 책임자. 비정상 출고를 발견해 보고하려 했다." },
      suspects: [
        { name: "배준호", description: "창고 반장. 화물 동선과 지게차 키를 관리한다." },
        { name: "유세린", description: "통관 대행사 직원. 문제의 봉인번호를 조회했다." },
        { name: "차원석", description: "운송업체 기사. 도박 빚 때문에 급전이 필요했다." },
      ],
      culprit: 2,
      locations: [
        { name: "3번 게이트", description: "기록상 폐쇄됐지만 바닥에 새 바퀴 자국이 남은 현장." },
        { name: "정비고", description: "운반차 부품과 공구 대여 기록이 보관된다." },
        { name: "통관 사무실", description: "봉인번호 조회와 출고 승인 로그를 확인할 수 있다." },
      ],
      clues: [
        clue({ id: "gate_clock", location: 0, name: "게이트 모터 전류 기록", evidence: "1시 34분 3번 게이트 모터가 48초 작동했고 차원석 차량 단말이 바로 옆 중계기에 접속했다.", conclusion: "차원석은 범행 시간에 폐쇄됐다고 주장한 3번 게이트에 있었다.", proposition: "차원석은 1시 34분 3번 게이트 앞에 있었다.", contradiction: lie(2, "3번 게이트", "밤새 휴게소에 있었고 3번 게이트 근처에는 가지 않았습니다.", "폐쇄문 앞의 차량 단말", "게이트 전류와 차량 접속 시각이 같은 48초를 가리킨다.", "core", true, "차량이 거기 있었던 건 인정합니다. 왜 갔는지는 답하지 않겠습니다.") }),
        clue({ id: "cart_axle", location: 1, name: "분리된 운반차 축", evidence: "정비고 고철함의 축 번호와 3번 게이트 바퀴 자국 간격이 일치한다.", conclusion: "창고 운반차는 화물 이동 뒤 축을 교체해 흔적을 숨겼다.", proposition: "해체된 창고 운반차가 범행에 사용됐다.", proofRole: "method" }),
        clue({ id: "debt_transfer", location: 2, name: "가상계좌 상환 내역", evidence: "차원석의 연체 채무가 사건 다음 날 제3자 선불계정에서 일괄 상환됐다.", conclusion: "차원석에게 절도 대가로 보이는 급격한 자금 유입이 있었다.", proposition: "차원석은 화물을 빼낼 금전적 동기와 사후 이익이 있었다.", proofRole: "motive" }),
        clue({ id: "forklift_key", location: 1, name: "지게차 키 대여표", evidence: "배준호가 23시 10분 키를 반납한 뒤 23시 40분 몰래 다시 빌렸다.", conclusion: "배준호는 재고를 개인적으로 옮긴 사실을 숨겼지만 새벽 범행 전 키를 다시 반납했다.", proposition: "배준호는 23시 40분 지게차 키를 다시 빌렸다.", contradiction: lie(0, "지게차 키", "첫 반납 뒤에는 키를 다시 만지지 않았습니다.", "두 번째 키 대여", "숨긴 규정 위반은 사실이나 범행 시간과 떨어져 있다.", "peripheral", false) }),
        clue({ id: "seal_query", location: 2, name: "봉인번호 조회 이력", evidence: "유세린 계정이 전날 오후 문제 화물의 신고 가격을 세 차례 조회했다.", conclusion: "유세린은 고객 부탁으로 가격을 조회하고도 이해충돌을 숨겼다.", proposition: "유세린은 전날 문제 화물의 봉인번호를 조회했다.", contradiction: lie(1, "봉인번호", "그 화물 번호는 사건 뒤 처음 봤어요.", "사건 전 세 번의 조회", "의심스럽지만 야간 현장 접근을 증명하지는 않는다.", "peripheral", false) }),
        clue({ id: "false_report", location: 0, name: "외부 침입 신고 녹취 요약", evidence: "신고자가 말한 절단 흔적은 실제 문에 없고 내부 비상해제만 작동했다.", conclusion: "외부 침입 신고는 현장을 보지 못한 사람이 만든 서사다.", proposition: "3번 게이트는 외부에서 파손되지 않았다." }),
      ],
      answers: {
        method: { correct: "창고 운반차로 화물을 옮긴 뒤 부품 교체", alternatives: ["외벽 절단 후 크레인 반출", "통관 차량으로 정상 출고"] },
        time: { correct: "1시 34분 전후", alternatives: ["23시 40분 전후", "2시 20분 이후"] },
        motive: { correct: "채무 상환을 위한 절도 대가", alternatives: ["재고 규정 위반 은폐", "고객 정보 유출 은폐"] },
      },
    },
  },
  {
    sourceCardIds: ["SRC-US-DE-1996-01", "SRC-US-FED-2009-01"],
    mechanics: ["시신 없는 초기 수사", "구매, 통행, 통신 기록의 분산 타임라인", "변하는 설명"],
    blueprint: {
      id: "glasshouse_empty_chair",
      title: "유리온실의 빈 의자",
      summary: "식물원 연구원이 사라진 뒤 빈 온실에서 혈흔이 발견된다. 세 개 도시의 전자 기록이 마지막 동선을 다시 쓴다.",
      briefing: "다온식물원 연구원 신가람이 실종된 지 사흘 뒤 외곽 수로에서 숨진 채 발견되었다. 비그래픽 현장 자료와 통행, 구매, 통신 기록을 연결해 온실의 빈 시간을 복원하라.",
      victim: { name: "신가람", description: "희귀종 연구원. 연구비 사용 내역을 내부 감사에 넘겼다." },
      suspects: [
        { name: "최우진", description: "연구소 부소장. 연구비 집행 권한을 가진다." },
        { name: "남예린", description: "원예 기사. 피해자와 품종 소유권 분쟁이 있었다." },
        { name: "고민재", description: "납품업체 대표. 허위 납품 의혹을 받았다." },
      ],
      culprit: 0,
      locations: [
        { name: "유리온실", description: "마지막 목격 장소. 세척된 작업대와 빈 운반 카트가 있다." },
        { name: "연구동 주차장", description: "차량번호 인식기와 충전기 접속 기록이 남는다." },
        { name: "회계 자료실", description: "연구비 결재와 납품 검수 원본을 보존한다." },
      ],
      clues: [
        clue({ id: "charger_gap", location: 1, name: "전기차 충전 세션", evidence: "최우진 차량은 충전 중이었다는 주장과 달리 19시 06분 분리돼 19시 42분 다시 연결됐다.", conclusion: "최우진의 차량과 본인은 범행 시간대 주차장을 벗어날 수 있었다.", proposition: "최우진 차량의 충전은 19시 06분부터 19시 42분까지 끊겼다.", contradiction: lie(0, "차량 충전", "차가 계속 충전 중이어서 온실을 떠날 수 없었습니다.", "36분의 충전 공백", "충전기 원본과 번호 인식 기록이 같은 공백을 보인다.", "core", true, "충전선을 뺀 건 맞지만 단지 차를 옮겼을 뿐입니다.") }),
        clue({ id: "cart_fiber", location: 0, name: "운반 카트 섬유", evidence: "세척된 카트 경첩에 피해자 작업복과 같은 배치의 합성섬유가 남아 있다.", conclusion: "온실 운반 카트가 피해자를 외부로 옮기는 데 사용됐다.", proposition: "빈 운반 카트는 사건 뒤 세척됐다.", proofRole: "method" }),
        clue({ id: "grant_sheet", location: 2, name: "연구비 이중 장부", evidence: "가공 장비 대금이 최우진 승인 계정에서 반복 결재됐고 피해자가 감사 메모를 남겼다.", conclusion: "최우진은 연구비 유용 적발을 막을 이유가 있었다.", proposition: "최우진은 연구비 감사로 직위와 자금을 잃을 상황이었다.", proofRole: "motive" }),
        clue({ id: "seed_box", location: 0, name: "개봉된 종자 상자", evidence: "남예린 지문과 서명이 전날 17시 개봉 기록에 남아 있다.", conclusion: "남예린은 금지된 샘플을 먼저 확인한 사실을 숨겼다.", proposition: "남예린은 전날 종자 상자를 개봉했다.", contradiction: lie(1, "종자 상자", "봉인이 풀린 뒤에야 상자를 봤어요.", "전날의 개봉 서명", "품종 분쟁과 관련된 거짓말이지만 사망 시간과 겹치지 않는다.", "peripheral", false) }),
        clue({ id: "vendor_call", location: 2, name: "삭제된 납품 통화기록", evidence: "고민재와 피해자가 사건 당일 오전 11분간 통화한 메타데이터가 복구됐다.", conclusion: "고민재는 허위 납품 정정을 요구받은 통화를 숨겼다.", proposition: "고민재는 사건 당일 오전 피해자와 통화했다.", contradiction: lie(2, "피해자와의 연락", "그날은 한 번도 연락하지 않았습니다.", "숨긴 오전 통화", "동기는 의심되지만 저녁 현장 부재 기록과 충돌하지 않는다.", "peripheral", false) }),
        clue({ id: "toll_sequence", location: 1, name: "익명 차량 통행 묶음", evidence: "차종, 손상 위치, 통행 시각을 합치면 최우진 차량과 일치하지만 번호 자체는 사용하지 않았다.", conclusion: "차량은 온실에서 외곽 수로 방향으로 이동했다가 돌아왔다.", proposition: "최우진 차량과 일치하는 차량이 외곽 수로를 왕복했다." }),
      ],
      answers: {
        method: { correct: "온실 운반 카트와 차량을 이용한 현장 이동", alternatives: ["수로에서의 우발 사고", "납품 상자 속 독성 물질"] },
        time: { correct: "19시 06분부터 19시 42분", alternatives: ["오전 통화 직후", "실종 다음 날 새벽"] },
        motive: { correct: "연구비 유용 감사 저지", alternatives: ["희귀 품종 소유권 다툼", "허위 납품 계약 정정"] },
      },
    },
  },
  {
    sourceCardIds: ["SRC-US-FED-2009-01", "SRC-US-FED-1950-01"],
    mechanics: ["하나의 조작 서사를 독립 증거로 분해", "접근 토큰과 수동 중단", "오보 제거"],
    blueprint: {
      id: "camera_blackout",
      title: "정전된 카메라의 8분",
      summary: "방송국 편집실의 8분 정전. 피해자의 제보 파일을 노린 사람은 정전을 외부 침입처럼 꾸몄다.",
      briefing: "심야 방송을 앞둔 누리방송 편집실에서 탐사PD 박소현이 숨진 채 발견되었다. 카메라 중단, 출입 토큰, 파일 복제 이력을 분리해 검증하라.",
      victim: { name: "박소현", description: "탐사PD. 사내 광고비 리베이트 제보를 취재 중이었다." },
      suspects: [
        { name: "정하윤", description: "기술감독. 카메라와 편집 서버 권한을 가진다." },
        { name: "김태성", description: "보도국장. 문제의 방송 보류를 지시했다." },
        { name: "라은비", description: "프리랜서 작가. 제보 파일 원본을 마지막으로 전달했다." },
      ],
      culprit: 1,
      locations: [
        { name: "편집실", description: "사건 현장. 전원은 정상인데 카메라만 중단됐다." },
        { name: "주조정실", description: "수동 중단 감사 로그와 관리자 토큰 보관함이 있다." },
        { name: "보도국장실", description: "방송 보류 문서와 외부 광고대행사 연락 기록이 있다." },
      ],
      clues: [
        clue({ id: "token_window", location: 1, name: "관리자 토큰 감사 로그", evidence: "22시 14분 김태성에게 대여된 토큰으로 편집실 카메라만 8분 중단됐다.", conclusion: "김태성은 범행 시간에 주조정실 토큰을 직접 사용했다.", proposition: "김태성은 22시 14분 관리자 토큰을 사용했다.", contradiction: lie(1, "관리자 토큰", "정전 때 국장실에 있었고 토큰은 본 적도 없습니다.", "국장에게 대여된 8분", "대여 서명, 토큰 식별자, 수동 중단 로그가 같은 사용자를 가리킨다.", "core", true, "토큰을 쓴 건 인정하지만 방송 사고를 막으려던 조치였습니다.") }),
        clue({ id: "boom_arm", location: 0, name: "이동식 붐 암 잠금쇠", evidence: "잠금쇠가 해제된 붐 암의 충돌 흔적과 현장 위치가 일치한다.", conclusion: "편집실 장비가 범행 수단으로 쓰인 뒤 사고처럼 접혀 있었다.", proposition: "이동식 붐 암은 사건 중 고정 위치에서 풀렸다.", proofRole: "method" }),
        clue({ id: "rebate_mail", location: 2, name: "광고비 정산 메일", evidence: "김태성 개인 계정과 연계된 업체로 리베이트가 흘러간 정산표가 첨부돼 있다.", conclusion: "방송이 나가면 김태성의 리베이트가 드러날 예정이었다.", proposition: "김태성은 제보 방송을 막을 금전적 동기가 있었다.", proofRole: "motive" }),
        clue({ id: "patch_note", location: 1, name: "긴급 패치 메모", evidence: "정하윤이 카메라 펌웨어를 몰래 되돌린 기록은 사건 전날 작성됐다.", conclusion: "정하윤은 승인 없는 패치를 숨겼지만 8분 중단 명령과는 별개다.", proposition: "정하윤은 사건 전날 카메라 펌웨어를 되돌렸다.", contradiction: lie(0, "카메라 패치", "최근 장비 설정을 바꾼 적 없습니다.", "숨긴 롤백", "기술 과실을 감추려 한 주변부 거짓말이다.", "peripheral", false) }),
        clue({ id: "writer_copy", location: 0, name: "제보 파일 복제 기록", evidence: "라은비가 오후에 개인 저장장치로 원본을 복제한 이력이 남았다.", conclusion: "라은비는 계약 분쟁에 대비해 사본을 만들고 이를 숨겼다.", proposition: "라은비는 사건 당일 제보 파일을 복제했다.", contradiction: lie(2, "제보 파일", "원본을 전달하고 어떤 사본도 남기지 않았어요.", "남겨 둔 사본", "저작권 분쟁과 관련된 거짓말이며 야간 범행 시각과 무관하다.", "peripheral", false) }),
        clue({ id: "power_grid", location: 1, name: "층별 전력 계측", evidence: "건물 전력은 한 번도 끊기지 않았고 편집실 조명도 정상 소비량을 유지했다.", conclusion: "외부 정전이라는 최초 신고는 거짓 서사다.", proposition: "22시 14분 건물 전체 정전은 발생하지 않았다." }),
      ],
      answers: {
        method: { correct: "편집실 붐 암을 풀어 충격 후 장비 사고로 위장", alternatives: ["전체 정전을 이용한 외부 침입", "편집 서버의 감전 사고"] },
        time: { correct: "22시 14분부터 22시 22분", alternatives: ["패치가 적용된 전날", "방송 종료 뒤 23시"] },
        motive: { correct: "광고비 리베이트 제보 방송 저지", alternatives: ["펌웨어 과실 은폐", "제보 파일 저작권 확보"] },
      },
    },
  },
  {
    sourceCardIds: ["SRC-US-FED-1989-01", "SRC-US-OR-1966-01"],
    mechanics: ["감정 결론의 강도와 수정 이력", "미량 흔적의 제한적 해석", "복수 사건 패턴 비교"],
    blueprint: {
      id: "sealed_report",
      title: "봉인된 감정서",
      summary: "법과학 연구소장이 숨지고, 누군가 감정서의 '일치 가능'을 '동일'로 고쳤다. 확실해 보이는 단어가 함정이다.",
      briefing: "새벽, 세온감정연구소 자료실에서 소장 황지수가 숨진 채 발견되었다. 원시 측정값과 수정 이력, 감정 표현의 한계를 구분해 과장된 결론 뒤의 사람을 찾아라.",
      victim: { name: "황지수", description: "감정연구소장. 과장된 보고서의 정정 발표를 준비했다." },
      suspects: [
        { name: "임재경", description: "선임 감정관. 문제 보고서의 최초 작성자다." },
        { name: "조다인", description: "품질관리관. 수정 권한과 봉인함 키를 가진다." },
        { name: "백승우", description: "의뢰기관 연락관. 빠른 확정 결론을 압박했다." },
      ],
      culprit: 0,
      locations: [
        { name: "자료실", description: "사건 현장. 봉인함과 종이 보고서가 남아 있다." },
        { name: "기기 분석실", description: "원시 측정값과 장비 교정 이력을 확인한다." },
        { name: "품질관리실", description: "보고서 문구 변경과 승인 서명을 보존한다." },
      ],
      clues: [
        clue({ id: "revision_time", location: 2, name: "감정서 버전 이력", evidence: "0시 18분 임재경 계정이 현장 단말에서 결론을 '일치 가능'에서 '동일'로 바꿨다.", conclusion: "임재경은 범행 시간에 품질관리실에서 정정 대상 문서를 조작했다.", proposition: "임재경은 0시 18분 감정서 결론을 수정했다.", contradiction: lie(0, "감정서 수정", "퇴근 뒤 보고서에 접속한 적 없습니다.", "자정의 단어 교체", "현장 단말, 계정, 봉인 인쇄 시각이 모두 임재경의 진술을 반박한다.", "core", true, "문구를 바꾼 사실은 인정합니다. 나머지는 대답하지 않겠습니다.") }),
        clue({ id: "seal_press", location: 0, name: "휴대 봉인 프레스", evidence: "금속 프레스의 손잡이 위치와 현장 눌림 흔적이 일치하고 사건 뒤 닦인 흔적이 있다.", conclusion: "자료실의 휴대 봉인 프레스가 둔중한 범행 수단으로 사용됐다.", proposition: "휴대 봉인 프레스는 사건 뒤 세척됐다.", proofRole: "method" }),
        clue({ id: "discipline_draft", location: 2, name: "징계위원회 초안", evidence: "과장 감정의 책임자로 임재경을 지목하고 자격 정지를 예고했다.", conclusion: "정정 발표는 임재경의 경력과 과거 감정 전체를 위협했다.", proposition: "임재경은 정정 발표를 막을 직업적 동기가 있었다.", proofRole: "motive" }),
        clue({ id: "calibration_skip", location: 1, name: "교정 생략 기록", evidence: "조다인이 전주 장비 교정을 생략하고 정상으로 서명한 사실이 드러났다.", conclusion: "조다인은 품질 과실을 숨겼지만 사건 당일 원격 회의 기록이 이어진다.", proposition: "조다인은 전주 장비 교정을 생략했다.", contradiction: lie(1, "장비 교정", "모든 주간 교정을 직접 확인했습니다.", "생략된 주간 교정", "연구소 신뢰와 관련되지만 범행 시간의 모순은 아니다.", "peripheral", false) }),
        clue({ id: "pressure_mail", location: 2, name: "확정 표현 요구 메일", evidence: "백승우가 의뢰기관 일정 때문에 더 강한 결론을 요구한 메일을 삭제했다.", conclusion: "백승우는 부적절한 압박을 숨겼으나 현장 출입권한은 없었다.", proposition: "백승우는 감정 표현을 강하게 바꾸라고 요구했다.", contradiction: lie(2, "의뢰기관 요구", "표현 수위에 관여한 적은 없습니다.", "삭제된 압박 메일", "윤리 위반은 사실이나 직접 범행을 뒷받침하지 않는다.", "peripheral", false) }),
        clue({ id: "raw_values", location: 1, name: "원시 측정값 묶음", evidence: "여러 시료는 일부 특성이 겹칠 뿐 하나의 출처라고 단정할 수 없다.", conclusion: "게임에서 감정 결론은 가능성, 제한, 수정 이력과 함께 읽어야 한다.", proposition: "원시 측정값만으로 시료의 동일 기원을 확정할 수 없다." }),
      ],
      answers: {
        method: { correct: "휴대 봉인 프레스를 이용한 충격", alternatives: ["분석 시약 중독", "봉인함 질식 사고"] },
        time: { correct: "0시 18분 전후", alternatives: ["전주 교정 시간", "새벽 2시 이후"] },
        motive: { correct: "과장 감정 정정과 자격 정지 저지", alternatives: ["주간 교정 생략 은폐", "의뢰기관 일정 준수"] },
      },
    },
  },
  {
    sourceCardIds: ["SRC-US-OR-1966-01", "SRC-US-FED-1933-01"],
    mechanics: ["사라질 수 있는 미량 증거의 보전", "제한적 채취와 과잉해석 방지", "이동 설명 검증"],
    blueprint: {
      id: "vanishing_trace",
      title: "사라지는 손끝",
      summary: "도예 공방주가 숨진 밤, 씻겨 나가기 직전의 안료와 가마 온도 기록이 서로 다른 동선을 말한다.",
      briefing: "새벽비가 내린 청류도예촌에서 공방주 윤상필이 숨진 채 발견되었다. 곧 사라질 손끝의 안료, 가마 온도, 우비 대여 기록을 과장 없이 결합하라.",
      victim: { name: "윤상필", description: "공방주. 공동 브랜드의 위조 납품을 조사했다." },
      suspects: [
        { name: "한예주", description: "수석 도예가. 신작 소유권을 두고 다퉜다." },
        { name: "민경태", description: "판매 책임자. 납품 계약과 대금을 관리한다." },
        { name: "소인호", description: "가마 기사. 안전 규정 위반 징계를 앞뒀다." },
      ],
      culprit: 1,
      locations: [
        { name: "성형실", description: "사건 현장. 물레와 안료 선반이 있다." },
        { name: "가마실", description: "자동 온도 기록과 내열 공구가 보관된다." },
        { name: "판매 창고", description: "위조 납품 장부와 포장 재료를 확인한다." },
      ],
      clues: [
        clue({ id: "pigment_trace", location: 0, name: "보전된 손끝 안료", evidence: "민경태가 손을 씻기 직전 보전한 청색 안료는 성형실 제한 선반 배치와 일치한다.", conclusion: "민경태는 범행 시간대 성형실 안료 선반을 접촉했다.", proposition: "민경태의 손끝에는 성형실 제한 안료가 남아 있었다.", contradiction: lie(1, "성형실 출입", "오늘은 판매 창고에만 있었고 안료는 만지지 않았습니다.", "씻기 전 남은 안료", "소량 흔적만으로 유죄를 확정하지 않되 출입 부인은 명백히 무너진다.", "core", true, "안료를 만졌다는 것까지는 인정하겠습니다.") }),
        clue({ id: "kiln_paddle", location: 1, name: "가마 점검봉", evidence: "점검봉의 유약 전이와 성형실 작업대의 눌림 위치가 이어진다.", conclusion: "가마 점검봉이 사건에 사용된 뒤 제자리로 돌아갔다.", proposition: "가마 점검봉은 사건 시간에 가마실 밖으로 나왔다.", proofRole: "method" }),
        clue({ id: "fake_shipments", location: 2, name: "위조 납품 정산표", evidence: "민경태가 가짜 공동 브랜드 제품을 정품 가격으로 납품한 차액이 계산돼 있다.", conclusion: "피해자의 공개가 임박해 민경태에게 직접적인 금전 동기가 생겼다.", proposition: "민경태는 위조 납품 적발을 막을 이유가 있었다.", proofRole: "motive" }),
        clue({ id: "design_photo", location: 0, name: "신작 도면 촬영본", evidence: "한예주 휴대기기에 전날 몰래 찍은 도면 메타데이터가 남아 있다.", conclusion: "한예주는 소유권 분쟁을 위해 도면을 빼돌린 사실을 숨겼다.", proposition: "한예주는 전날 신작 도면을 촬영했다.", contradiction: lie(0, "신작 도면", "도면을 본 적도, 촬영한 적도 없어요.", "전날의 촬영본", "저작권 분쟁의 거짓말이며 범행 시간과 떨어져 있다.", "peripheral", false) }),
        clue({ id: "heat_override", location: 1, name: "가마 수동 과열 이력", evidence: "소인호가 이틀 전 경보를 끄고 온도를 올린 사실이 남았다.", conclusion: "소인호는 안전 징계를 피하려 과열 사실을 숨겼다.", proposition: "소인호는 이틀 전 가마 경보를 수동 해제했다.", contradiction: lie(2, "가마 경보", "경보를 수동으로 끈 적은 한 번도 없습니다.", "숨긴 과열", "위험한 규정 위반이지만 사건 당일 동선은 아니다.", "peripheral", false) }),
        clue({ id: "raincoat_log", location: 2, name: "우비 대여 기록", evidence: "사건 시간 민경태가 반납한 우비만 소매 안쪽이 마른 상태였다.", conclusion: "민경태는 빗속 외부 창고에 있었다는 설명과 달리 실내 통로를 이용했다.", proposition: "민경태의 우비 상태는 장시간 외부 이동과 맞지 않는다." }),
      ],
      answers: {
        method: { correct: "가마 점검봉을 이용한 충격", alternatives: ["가마 과열 사고", "안료에 섞인 독성 물질"] },
        time: { correct: "22시 40분부터 22시 55분", alternatives: ["전날 도면 촬영 때", "새벽비가 그친 뒤"] },
        motive: { correct: "위조 납품 차액과 계약 박탈 은폐", alternatives: ["신작 도면 소유권", "가마 안전 징계"] },
      },
    },
  },
  {
    sourceCardIds: ["SRC-US-OR-1964-01", "SRC-US-RI-1980-01"],
    mechanics: ["수사관이 제시한 정보와 검증 증거 분리", "자백이 아닌 독립 단서 우선", "은닉물 발견 경로"],
    blueprint: {
      id: "no_second_confession",
      title: "두 번째 자백은 없었다",
      summary: "수사관은 공범이 자백했다고 말하지만 실제 녹음에는 자백이 없다. 플레이어는 거짓 압박을 버리고 독립 증거로 사건을 세워야 한다.",
      briefing: "폐쇄된 극장 무대에서 투자자 도진혁이 숨진 채 발견되었다. 심문 메모의 '공범 자백' 표시를 사실로 취급하지 말고 소품 위치, 운송 기록, 원본 녹음을 검증하라.",
      victim: { name: "도진혁", description: "소극장 투자자. 제작비 횡령 계약을 회수하려 했다." },
      suspects: [
        { name: "장세미", description: "연출가. 공연 취소 책임을 피해자에게 돌렸다." },
        { name: "노강현", description: "무대감독. 소품 창고와 리프트를 관리한다." },
        { name: "심규리", description: "제작사 회계. 투자금 정산을 담당했다." },
      ],
      culprit: 2,
      locations: [
        { name: "무대", description: "사건 현장. 이동식 배경판과 리프트가 멈춰 있다." },
        { name: "소품 창고", description: "반출표와 위치 태그가 남아 있다." },
        { name: "제작사 사무실", description: "심문 녹음 원본과 투자금 장부를 확인한다." },
      ],
      clues: [
        clue({ id: "badge_route", location: 1, name: "소품 위치 태그 경로", evidence: "심규리 방문증이 부착된 상자가 20시 11분 창고에서 무대로 이동했다.", conclusion: "심규리는 범행 시간에 상자와 함께 무대로 이동했다.", proposition: "심규리 방문증은 20시 11분 무대로 이동했다.", contradiction: lie(2, "소품 창고", "사무실에서 한 발짝도 나가지 않았습니다.", "방문증이 따라간 상자", "위치 태그와 복도 게이트가 같은 이동을 독립적으로 기록했다.", "core", true, "방문증을 상자에 두고 온 건 맞지만 직접 옮기진 않았습니다.") }),
        clue({ id: "counterweight", location: 0, name: "분리된 무대 균형추", evidence: "이동식 배경판에서 분리된 균형추가 닦인 채 잘못된 랙에 걸려 있다.", conclusion: "균형추가 사건에 사용된 뒤 다른 랙으로 돌아갔다.", proposition: "분리된 무대 균형추는 사건 시간에 사용됐다.", proofRole: "method" }),
        clue({ id: "double_contract", location: 2, name: "이중 제작비 계약", evidence: "심규리 승인으로 같은 비용이 두 투자 계정에 중복 청구됐다.", conclusion: "피해자는 이중 청구 환수와 형사 고발을 예고했다.", proposition: "심규리는 이중 청구 적발을 막을 금전적 동기가 있었다.", proofRole: "motive" }),
        clue({ id: "director_rehearsal", location: 0, name: "비공개 리허설 영상", evidence: "장세미가 공연 취소 뒤에도 낮에 몰래 리허설한 장면이 남아 있다.", conclusion: "장세미는 계약 위반을 숨겼으나 야간 범행과 무관하다.", proposition: "장세미는 사건 당일 낮 비공개 리허설을 했다.", contradiction: lie(0, "취소 뒤 리허설", "공연 취소 뒤 무대에 오른 적 없어요.", "낮의 비공개 리허설", "평판을 위한 거짓말이지만 시간창 밖이다.", "peripheral", false) }),
        clue({ id: "lift_bypass", location: 1, name: "리프트 안전 우회표", evidence: "노강현 서명으로 전주 안전 센서가 임시 우회됐다.", conclusion: "노강현은 안전 위반을 숨겼지만 사건 밤 리프트는 움직이지 않았다.", proposition: "노강현은 전주 리프트 안전 센서를 우회했다.", contradiction: lie(1, "안전 센서", "안전장치를 우회한 적은 없습니다.", "전주의 우회 승인", "무대 사고처럼 보이게 하지만 범행 수단과는 다르다.", "peripheral", false) }),
        clue({ id: "interview_master", location: 2, name: "심문 녹음 원본", evidence: "수사관이 '다른 사람이 자백했다'고 말했지만 해당 인물은 실제로는 답변을 거부했다.", conclusion: "심문 중 제시된 자백 주장은 검증된 증거가 아니며 최종 고발 근거에서 제외해야 한다.", proposition: "실제 녹음에는 공범의 자백이 존재하지 않는다." }),
      ],
      answers: {
        method: { correct: "분리한 무대 균형추를 이용한 충격", alternatives: ["리프트 안전장치 조작", "무대 아래 추락 유도"] },
        time: { correct: "20시 11분 전후", alternatives: ["낮 비공개 리허설", "전주 안전 점검"] },
        motive: { correct: "이중 제작비 청구 적발 저지", alternatives: ["공연 취소에 대한 보복", "안전 위반 은폐"] },
      },
    },
  },
  {
    sourceCardIds: ["SRC-US-TX-1992-01", "SRC-US-MI-2000-01"],
    mechanics: ["침묵을 유죄 증거로 취급하지 않기", "짧은 답변과 전체 맥락 분리", "독립 물증으로 진술 검증"],
    blueprint: {
      id: "word_after_silence",
      title: "침묵 뒤의 한마디",
      summary: "40분 침묵 뒤 나온 한 문장이 수사를 지배한다. 하지만 정답은 침묵이 아니라 냉장 물류 기록에 있다.",
      briefing: "심야 푸드랩에서 품질책임자 허민서가 숨진 채 발견되었다. 편집된 심문 요약에 기대지 말고 원문 맥락과 냉장고 센서, 배송 기록을 독립적으로 연결하라.",
      victim: { name: "허민서", description: "식품 품질책임자. 원산지 조작 제품의 출고 중단을 명령했다." },
      suspects: [
        { name: "전수빈", description: "상품기획자. 신제품 출시 실패를 우려했다." },
        { name: "오재민", description: "물류팀장. 냉장창고 출입과 반품을 관리한다." },
        { name: "기현아", description: "분석 연구원. 시험 결과 일부를 다시 측정했다." },
      ],
      culprit: 1,
      locations: [
        { name: "시식실", description: "사건 현장. 이동식 냉장 카트와 깨진 시계가 있다." },
        { name: "냉장창고", description: "문 센서와 팔레트 중량 기록을 보존한다." },
        { name: "품질 사무실", description: "출고 중단 명령과 심문 녹음 원본이 있다." },
      ],
      clues: [
        clue({ id: "cold_door", location: 1, name: "냉장창고 문 센서", evidence: "23시 26분 오재민 태그로 문이 열렸고 시식실 카트의 온도계도 같은 시각 급락했다.", conclusion: "오재민은 범행 시간에 카트를 가지고 냉장창고와 시식실 사이를 이동했다.", proposition: "오재민 태그는 23시 26분 냉장창고 문을 열었다.", contradiction: lie(1, "냉장창고 출입", "그날 밤 냉장창고에는 들어가지 않았습니다.", "태그와 온도의 동시 변화", "침묵이 아니라 두 독립 센서가 출입 부인을 반박한다.", "core", true, "창고에 들어간 건 맞지만 민서를 만나지는 않았습니다.") }),
        clue({ id: "cart_handle", location: 0, name: "냉장 카트 손잡이", evidence: "분리 가능한 금속 손잡이가 재조립됐고 연결부에 사건 뒤 세척 흔적이 있다.", conclusion: "카트 손잡이가 범행 수단으로 사용된 뒤 다시 조립됐다.", proposition: "냉장 카트 손잡이는 사건 중 분리됐다.", proofRole: "method" }),
        clue({ id: "origin_orders", location: 2, name: "원산지 변경 지시", evidence: "오재민이 반품 제품 라벨을 교체해 다시 출고하도록 지시한 승인 내역이다.", conclusion: "출고 중단은 오재민의 조작과 성과급을 드러낼 예정이었다.", proposition: "오재민은 원산지 조작 적발을 막을 동기가 있었다.", proofRole: "motive" }),
        clue({ id: "launch_poll", location: 2, name: "비공개 출시 설문", evidence: "전수빈이 중단 명령 뒤에도 소비자 설문을 진행했다.", conclusion: "전수빈은 규정 위반 마케팅을 숨겼지만 밤에는 외부 행사 영상에 계속 나온다.", proposition: "전수빈은 출고 중단 뒤 비공개 출시 설문을 진행했다.", contradiction: lie(0, "출시 설문", "중단 지시 뒤에는 어떤 홍보도 하지 않았어요.", "숨긴 비공개 설문", "사업상 거짓말이지만 범행 시간의 물증은 아니다.", "peripheral", false) }),
        clue({ id: "retest_file", location: 2, name: "재측정 파일", evidence: "기현아가 오전 시험값을 삭제하지 않고 별도 폴더에서 재측정했다.", conclusion: "기현아는 절차 위반을 숨겼지만 원자료는 보존했다.", proposition: "기현아는 사건 당일 시험 결과를 재측정했다.", contradiction: lie(2, "시험 재측정", "결과를 다시 돌린 적은 없습니다.", "별도 폴더의 재측정", "전문적 과실에 대한 거짓말이며 야간 동선과 분리된다.", "peripheral", false) }),
        clue({ id: "full_interview", location: 2, name: "무편집 심문 타임라인", evidence: "40분의 침묵과 한 문장을 포함하지만 문장 자체는 장소, 수단을 특정하지 않는다.", conclusion: "침묵이나 짧은 반응을 독립적인 유죄 근거로 채택하지 않는다.", proposition: "편집된 한 문장만으로 범행 사실을 증명할 수 없다." }),
      ],
      answers: {
        method: { correct: "분리한 냉장 카트 손잡이를 이용한 충격", alternatives: ["오염 식품을 이용한 중독", "냉장창고 저체온 사고"] },
        time: { correct: "23시 26분 전후", alternatives: ["오전 시험 재측정 때", "자정 이후 심문 직전"] },
        motive: { correct: "원산지 조작과 성과급 박탈 은폐", alternatives: ["신제품 출시 실패 회피", "시험 절차 위반 은폐"] },
      },
    },
  },
  {
    sourceCardIds: ["SRC-US-FED-1979-01", "SRC-US-FED-1950-01"],
    mechanics: ["의뢰인, 중개인, 실행자 관계 그래프", "가명 구매와 자금 흐름", "희박한 단서의 연결"],
    blueprint: {
      id: "unmapped_courier",
      title: "지도에 없는 전달책",
      summary: "도시재생 심사위원이 숨지고, 작은 송금 여섯 건이 의뢰인과 전달책을 연결한다.",
      briefing: "공모 심사 전날 건축자료관에서 심사위원 문태호가 숨진 채 발견되었다. 가명 물품보관함, 쪼개진 송금, 배달 경로를 관계 그래프로 엮어라.",
      victim: { name: "문태호", description: "도시재생 공모 심사위원. 담합 증거를 위원회에 제출하려 했다." },
      suspects: [
        { name: "권지안", description: "설계사 대표. 탈락하면 회사 존립이 위태롭다." },
        { name: "배성훈", description: "행사 대행업자. 여러 참가사의 심부름을 맡았다." },
        { name: "임소율", description: "자료관 사서. 제한 도면 접근권한이 있다." },
      ],
      culprit: 0,
      locations: [
        { name: "건축자료관", description: "사건 현장. 모형 전시대와 보관함 열쇠가 있다." },
        { name: "지하 물품보관소", description: "가명 보관함과 출입 카메라 메타데이터가 남는다." },
        { name: "공모 사무국", description: "심사 점수와 참가사 송금 기록을 확인한다." },
      ],
      clues: [
        clue({ id: "locker_chain", location: 1, name: "가명 보관함 접속 기록", evidence: "권지안의 일회용 결제수단과 연결된 보관함이 범행 시간 직전 열렸다.", conclusion: "권지안은 중개인을 거치지 않고 보관함을 직접 확인했다.", proposition: "권지안은 범행 직전 가명 보관함에 접근했다.", contradiction: lie(0, "지하 보관함", "그 건물 지하에는 내려간 적도 없습니다.", "가명 뒤의 직접 접속", "결제 토큰과 입구 접속 시간이 범행 시간창 안에서 만난다.", "core", true, "보관함을 연 건 맞지만 내용물은 몰랐습니다.") }),
        clue({ id: "model_base", location: 0, name: "분리된 도시 모형 받침", evidence: "무거운 받침이 다른 전시대에 끼워졌고 체결 나사에는 최근 공구 자국이 있다.", conclusion: "도시 모형 받침이 범행 수단으로 쓰인 뒤 전시대가 바뀌었다.", proposition: "도시 모형 받침은 사건 시간에 분리됐다.", proofRole: "method" }),
        clue({ id: "split_payments", location: 2, name: "여섯 건의 분할 송금", evidence: "권지안 회사에서 중개 계정을 거쳐 배성훈 행사비 계정으로 흐른 금액이 공모 보증금과 맞물린다.", conclusion: "권지안은 담합 발각과 회사 퇴출을 막을 직접적 동기가 있었다.", proposition: "권지안은 담합 증거 공개를 막을 재정적 동기가 있었다.", proofRole: "motive" }),
        clue({ id: "courier_route", location: 1, name: "배달 경로 메타데이터", evidence: "배성훈은 오후에 보관함을 들렀지만 범행 시간에는 행사장 단말을 연속 사용했다.", conclusion: "배성훈은 전달책 역할을 숨겼으나 직접 범행 시간과는 겹치지 않는다.", proposition: "배성훈은 사건 당일 오후 가명 보관함에 들렀다.", contradiction: lie(1, "보관함 배달", "그런 보관함은 모릅니다.", "숨긴 오후 배달", "관계망의 한 연결이지만 범행 시간 알리바이는 별도로 검증된다.", "peripheral", false) }),
        clue({ id: "blueprint_copy", location: 0, name: "제한 도면 복사 이력", evidence: "임소율이 규정 밖 사본 한 부를 만들고 폐기하지 않았다.", conclusion: "임소율은 개인 연구용 사본을 숨겼다.", proposition: "임소율은 제한 도면을 무단 복사했다.", contradiction: lie(2, "제한 도면", "허가 없는 사본은 만든 적 없습니다.", "숨긴 연구용 사본", "자료 규정 위반이지만 살인 동선과는 분리된다.", "peripheral", false) }),
        clue({ id: "network_map", location: 2, name: "관계망 교차표", evidence: "송금, 보관함, 배달은 각각 약하지만 결합하면 권지안에서 배성훈으로 이어지는 경로가 드러난다.", conclusion: "하나의 희박한 단서가 아니라 독립 기록의 교집합으로 관계를 판단한다.", proposition: "분할 송금과 보관함 이용자는 공통 중개 계정으로 연결된다." }),
      ],
      answers: {
        method: { correct: "분리한 도시 모형 받침을 이용한 충격", alternatives: ["전문 실행자를 고용한 외부 침입", "도면 보관함 추락 사고"] },
        time: { correct: "21시 03분부터 21시 18분", alternatives: ["오후 배달 시간", "공모 심사 당일 아침"] },
        motive: { correct: "입찰 담합 공개와 회사 퇴출 저지", alternatives: ["행사비 미지급", "제한 도면 복사 은폐"] },
      },
    },
  },
  {
    sourceCardIds: ["SRC-US-FED-1933-01", "SRC-US-DE-1996-01"],
    mechanics: ["교통, 기상 기록으로 감각 기억 검증", "구매 기록과 이동 시간", "예약 발송의 함정"],
    blueprint: {
      id: "last_flight_receipt",
      title: "마지막 비행 전 영수증",
      summary: "섬 공항 관제사가 숨진 밤, 결항된 비행편 영수증과 예약 메시지가 거짓 출발 시각을 만든다.",
      briefing: "해무로 결항이 이어진 가람도 공항에서 관제지원팀장 진서후가 숨진 채 발견되었다. 비행 시각, 기상 관측, 구매 영수증, 예약 메시지를 하나의 시간축으로 맞춰라.",
      victim: { name: "진서후", description: "공항 관제지원팀장. 부품 납품 비리를 감사 중이었다." },
      suspects: [
        { name: "박유건", description: "항공사 지점장. 결항 보상과 정비비를 관리한다." },
        { name: "문채령", description: "기상 관측원. 관측값 정정 문제로 조사를 받았다." },
        { name: "안도윤", description: "부품 납품업체 기사. 반품 지시로 계약이 끊길 상황이었다." },
      ],
      culprit: 2,
      locations: [
        { name: "관제지원실", description: "사건 현장. 예약 메시지 단말과 이동식 표지판이 있다." },
        { name: "기상 관측실", description: "해무 센서와 활주로 가시거리 기록을 보존한다." },
        { name: "화물 접수대", description: "부품 반품표와 매점 영수증 시각을 확인한다." },
      ],
      clues: [
        clue({ id: "receipt_weather", location: 2, name: "결항편 매점 영수증", evidence: "안도윤은 18시 비행기로 떠났다고 했지만 결항 뒤인 18시 37분 보안구역 매점에서 결제했다.", conclusion: "안도윤은 범행 시간에도 섬 공항 안에 남아 있었다.", proposition: "안도윤은 18시 37분 공항 보안구역에 있었다.", contradiction: lie(2, "섬 출발 시각", "18시 비행기로 섬을 떠났습니다.", "결항 뒤의 영수증", "결항 기록, 보안구역 결제, 해무 관측이 출발 주장을 함께 무너뜨린다.", "core", true, "떠나지 못한 건 맞지만 지원실에는 가지 않았습니다.") }),
        clue({ id: "runway_sign", location: 0, name: "이동식 활주로 표지판", evidence: "지원실에 반입된 표지판 지지대가 풀렸다가 다시 체결된 흔적이 있다.", conclusion: "표지판 지지대가 범행 수단으로 사용됐다.", proposition: "이동식 표지판 지지대는 사건 시간에 분리됐다.", proofRole: "method" }),
        clue({ id: "parts_rejection", location: 2, name: "부품 전량 반품서", evidence: "피해자가 안도윤 업체의 재생 부품을 신품으로 속인 정황을 적고 전량 반품을 승인했다.", conclusion: "안도윤은 계약 해지와 손해배상 청구를 막을 동기가 있었다.", proposition: "안도윤은 부품 사기 적발을 막을 재정적 동기가 있었다.", proofRole: "motive" }),
        clue({ id: "forecast_edit", location: 1, name: "기상 관측 정정 이력", evidence: "문채령이 낮 관측값 하나를 사후 정정했지만 원시 센서는 보존됐다.", conclusion: "문채령은 절차 위반을 숨겼으나 저녁 해무 기록은 자동값과 일치한다.", proposition: "문채령은 낮 관측값을 사후 정정했다.", contradiction: lie(1, "관측값 정정", "오늘 관측치는 한 글자도 고치지 않았습니다.", "낮의 사후 정정", "절차상 거짓말이지만 범행 시간 가시거리와 별개다.", "peripheral", false) }),
        clue({ id: "compensation_sheet", location: 0, name: "결항 보상 임시표", evidence: "박유건이 보상 인원을 줄인 내부표를 만들었다.", conclusion: "박유건은 실적 조작을 숨겼지만 당시 승객 설명회 영상에 계속 등장한다.", proposition: "박유건은 결항 보상 인원을 축소한 표를 만들었다.", contradiction: lie(0, "결항 보상", "보상 명단을 수정한 적 없습니다.", "축소된 임시 명단", "금전 문제는 있으나 범행 시간의 현장 접근은 아니다.", "peripheral", false) }),
        clue({ id: "scheduled_text", location: 0, name: "예약 발송 메시지", evidence: "19시 05분 발송된 피해자 메시지는 18시 31분 작성돼 자동 예약됐다.", conclusion: "발송 시각을 생존 시각으로 사용할 수 없다.", proposition: "19시 05분 메시지는 예약 발송됐다." }),
      ],
      answers: {
        method: { correct: "이동식 활주로 표지판 지지대를 이용한 충격", alternatives: ["항공 부품 결함 사고", "해무 속 활주로 추락"] },
        time: { correct: "18시 37분부터 18시 55분", alternatives: ["18시 출발편 직전", "19시 05분 메시지 이후"] },
        motive: { correct: "재생 부품 사기와 계약 해지 은폐", alternatives: ["기상 관측 정정 은폐", "결항 보상액 축소"] },
      },
    },
  },
  {
    sourceCardIds: ["SRC-US-OK-1921-01", "SRC-US-DE-1996-01"],
    mechanics: ["상속, 보험 관계 그래프의 추상화", "조작 문서와 독립 원본", "역사적 피해 맥락 직접 재현 금지"],
    blueprint: {
      id: "red_ledger",
      title: "붉은 장부의 상속인",
      summary: "가족기업 회장이 숨진 뒤 세 개의 신탁 계약이 발견된다. 상속 관계보다 누가 문서를 바꿀 수 있었는지가 핵심이다.",
      briefing: "백년제과 기록관에서 회장 서정만이 숨진 채 발견되었다. 완전히 허구인 가족기업의 신탁, 보험, 결재 원본을 관계 그래프로 검증하되, 상속 자체를 유죄의 근거로 삼지 마라.",
      victim: { name: "서정만", description: "백년제과 회장. 비밀 신탁 변경과 내부 대출 감사를 준비했다." },
      suspects: [
        { name: "서은교", description: "장녀이자 재단 이사. 신탁 수익자 중 한 명이다." },
        { name: "권명진", description: "재무이사. 가족 신탁과 회사 대출을 함께 관리한다." },
        { name: "서태완", description: "조카이자 공장장. 상속에서 제외될 가능성이 있었다." },
      ],
      culprit: 1,
      locations: [
        { name: "기업 기록관", description: "사건 현장. 오래된 장부와 이동식 서가가 있다." },
        { name: "재무 금고실", description: "신탁 원본과 법인 인증서 접근 기록이 있다." },
        { name: "재단 회의실", description: "이사회 녹취 요약과 기부 결재를 보존한다." },
      ],
      clues: [
        clue({ id: "certificate_use", location: 1, name: "법인 인증서 사용기록", evidence: "권명진 전용 인증서가 20시 42분 금고실 단말에서 신탁 부속서를 다시 서명했다.", conclusion: "권명진은 범행 시간에 금고실에서 조작 문서를 처리했다.", proposition: "권명진 인증서는 20시 42분 금고실에서 사용됐다.", contradiction: lie(1, "신탁 부속서", "저녁에는 인증서도 금고실도 건드리지 않았습니다.", "자정 전의 재서명", "서명 시각과 물리 출입이 범행 시간창에서 일치한다.", "core", true, "인증서를 쓴 건 맞지만 회장 지시였다고만 하겠습니다.") }),
        clue({ id: "shelf_crank", location: 0, name: "이동식 서가 손잡이", evidence: "분리된 주철 손잡이가 반대쪽 서가에 다시 결합돼 있다.", conclusion: "무거운 서가 손잡이가 범행 수단으로 사용된 뒤 위치가 바뀌었다.", proposition: "이동식 서가 손잡이는 사건 시간에 분리됐다.", proofRole: "method" }),
        clue({ id: "hidden_loans", location: 1, name: "차명 내부대출 장부", evidence: "권명진이 관리하는 회사 자금이 차명 법인으로 반복 이동했고 피해자가 회수를 지시했다.", conclusion: "권명진은 감사와 대출 회수로 재산과 직위를 잃을 상황이었다.", proposition: "권명진은 차명 대출 감사 공개를 막을 동기가 있었다.", proofRole: "motive" }),
        clue({ id: "private_donation", location: 2, name: "비공개 재단 기부", evidence: "서은교가 이사회 승인 전 기부를 집행한 전표가 있다.", conclusion: "서은교는 절차 위반을 숨겼지만 범행 시간에는 공개 강연 중이었다.", proposition: "서은교는 이사회 승인 전 기부를 집행했다.", contradiction: lie(0, "재단 기부", "승인 전에 돈을 보낸 적 없어요.", "선집행된 기부", "가족 갈등을 만들지만 범행 시간 알리바이와 별개다.", "peripheral", false) }),
        clue({ id: "factory_sale", location: 2, name: "공장 매각 문의서", evidence: "서태완이 회장 몰래 경쟁사에 공장 매각 조건을 문의했다.", conclusion: "서태완은 경영권 행동을 숨겼지만 사건 당일 지방 공장 게이트에 기록됐다.", proposition: "서태완은 경쟁사에 공장 매각을 문의했다.", contradiction: lie(2, "공장 매각", "공장을 넘길 생각은 해본 적도 없습니다.", "경쟁사 문의서", "상속 배제 가능성과 섞인 주변부 거짓말이다.", "peripheral", false) }),
        clue({ id: "trust_original", location: 1, name: "공증 신탁 원본", evidence: "재서명된 부속서와 달리 공증 원본에는 권명진 관련 채무 면제 조항이 없다.", conclusion: "조작본은 원본을 대체하지 못하며 이해관계를 문서 버전별로 구분해야 한다.", proposition: "재서명 부속서는 공증 원본과 내용이 다르다." }),
      ],
      answers: {
        method: { correct: "분리한 이동식 서가 손잡이를 이용한 충격", alternatives: ["신탁 수익자를 통한 청부", "서가 압착 사고"] },
        time: { correct: "20시 42분 전후", alternatives: ["재단 강연 중", "지방 공장 교대 시간"] },
        motive: { correct: "차명 내부대출 감사와 회수 저지", alternatives: ["가족 상속 지분 확대", "공장 매각 계획 은폐"] },
      },
    },
  },
  {
    sourceCardIds: ["SRC-US-FED-2009-01", "SRC-US-FED-1950-01", "SRC-US-OR-1964-01"],
    mechanics: ["허위 목격 신고의 배제", "물증과 진술의 독립 검증", "공범 자백 주장에 의존하지 않기"],
    blueprint: {
      id: "witness_zero",
      title: "존재하지 않는 목격자",
      summary: "시청 기록실 살인사건의 유일한 목격자는 존재하지 않는다. 신고자가 알 수 없던 세부사항이 오히려 그를 가리킨다.",
      briefing: "도시기록센터에서 정보공개관 이유진이 숨진 채 발견되었다. 익명 목격 신고의 위치, 시각, 시야를 재현하고, 신고 내용이 현장 원본과 어떻게 다른지 확인하라.",
      victim: { name: "이유진", description: "정보공개관. 개발 인허가 문서의 누락을 발견했다." },
      suspects: [
        { name: "강시온", description: "시설 보안원. 야간 순찰표를 작성한다." },
        { name: "노지후", description: "개발사 법무팀장. 공개 청구 철회를 요구했다." },
        { name: "천미령", description: "기록센터 계약직. 정규직 채용에서 탈락했다." },
      ],
      culprit: 0,
      locations: [
        { name: "도시기록실", description: "사건 현장. 지도 서랍과 비상 호출기가 있다." },
        { name: "시민 열람실", description: "익명 신고자가 목격했다고 주장한 장소." },
        { name: "보안 사무실", description: "순찰표 원본과 신고 통화 메타데이터가 있다." },
      ],
      clues: [
        clue({ id: "impossible_view", location: 1, name: "목격 시야 재현", evidence: "불투명 지도 서가 때문에 열람실에서는 신고자가 묘사한 열린 서랍 번호를 볼 수 없다.", conclusion: "강시온은 현장 안에서만 알 수 있는 서랍 번호를 익명 신고에 포함했다.", proposition: "익명 신고의 서랍 번호는 기록실 내부에서만 볼 수 있었다.", contradiction: lie(0, "익명 목격 신고", "신고는 시민에게 들었을 뿐 내용은 몰랐습니다.", "밖에서 볼 수 없는 번호", "신고 음성 변조 전 메타데이터와 강시온 순찰 단말이 연결된다.", "core", true, "신고를 대신 넣은 건 맞지만 현장을 본 사람은 따로 있습니다.") }),
        clue({ id: "map_rail", location: 0, name: "지도 서랍 분리 레일", evidence: "한쪽 레일이 분리됐다가 다른 서랍에 거꾸로 체결돼 있다.", conclusion: "금속 지도 레일이 범행 수단으로 사용된 뒤 숨겨졌다.", proposition: "지도 서랍 레일은 사건 시간에 분리됐다.", proofRole: "method" }),
        clue({ id: "overtime_fraud", location: 2, name: "허위 순찰 수당표", evidence: "강시온이 존재하지 않는 순찰 인원을 등록해 수당을 수령했고 피해자가 환수를 요청했다.", conclusion: "공개될 수당 사기는 강시온에게 직접적인 금전 동기였다.", proposition: "강시온은 허위 순찰 수당 적발을 막을 동기가 있었다.", proofRole: "motive" }),
        clue({ id: "withdrawal_letter", location: 1, name: "공개청구 철회 초안", evidence: "노지후가 피해자 서명을 받기 전 철회서를 미리 작성했다.", conclusion: "노지후는 부당한 압박을 숨겼지만 사건 시간엔 기록된 법원 화상기일에 있었다.", proposition: "노지후는 정보공개 철회서를 미리 작성했다.", contradiction: lie(1, "공개청구 철회", "철회를 요구하거나 문서를 만든 적 없습니다.", "미리 만든 철회서", "강한 이해관계는 있지만 야간 현장 접근 증거는 아니다.", "peripheral", false) }),
        clue({ id: "application_copy", location: 0, name: "채용 평가표 사본", evidence: "천미령이 자신의 탈락 점수를 몰래 복사한 기록이 있다.", conclusion: "천미령은 개인정보 접근을 숨겼지만 범행보다 이른 오후 행동이다.", proposition: "천미령은 자신의 채용 평가표를 무단 복사했다.", contradiction: lie(2, "채용 평가표", "제 점수표를 본 적도 없습니다.", "오후의 무단 복사", "원망 동기처럼 보이지만 범행 시간과 겹치지 않는다.", "peripheral", false) }),
        clue({ id: "false_details", location: 2, name: "신고 내용 대조표", evidence: "신고의 옷 색과 도주 방향은 틀렸지만 공개되지 않은 서랍 번호만 정확하다.", conclusion: "신고는 실제 목격담이 아니라 현장을 아는 사람이 만든 오도 정보다.", proposition: "익명 신고는 실제 목격을 정확히 기술하지 않았다." }),
      ],
      answers: {
        method: { correct: "분리한 지도 서랍 레일을 이용한 충격", alternatives: ["익명 목격자의 외부 침입", "비상 호출기 감전"] },
        time: { correct: "21시 48분부터 22시 02분", alternatives: ["오후 채용 평가 복사 때", "법원 화상기일 종료 직후"] },
        motive: { correct: "허위 순찰 수당 사기 공개 저지", alternatives: ["개발 인허가 공개 방해", "채용 탈락에 대한 원망"] },
      },
    },
  },
];

export type CaseProductionStatus = "playable-prototype" | "dialogue-polish" | "release-ready";

export interface CaseLibraryEntry {
  id: string;
  season: 1;
  episode: number;
  productionStatus: CaseProductionStatus;
  sourceCardIds: readonly string[];
  mechanics: readonly string[];
  definition: CaseDefinition;
}

export const caseBlueprints: readonly MysteryCaseBlueprint[] = authoredBatch.map(
  (entry) => entry.blueprint,
);

export const caseLibrary: readonly CaseLibraryEntry[] = authoredBatch.map(
  (entry, index) => ({
    id: entry.blueprint.id,
    season: 1,
    episode: index + 1,
    productionStatus: "playable-prototype",
    sourceCardIds: entry.sourceCardIds,
    mechanics: entry.mechanics,
    definition: createMysteryCase(entry.blueprint),
  }),
);

export function findCase(caseId: string): CaseLibraryEntry | undefined {
  return caseLibrary.find(
    (entry) => entry.id === caseId || entry.definition.meta.id === caseId,
  );
}
