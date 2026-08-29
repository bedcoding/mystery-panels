export interface CaseVisualAsset {
  src: string;
  alt: string;
  objectPosition?: string;
}

export interface CaseVisualSet {
  briefing: CaseVisualAsset;
  locations: Readonly<Record<string, CaseVisualAsset>>;
  suspects: Readonly<Record<string, CaseVisualAsset>>;
  solved: CaseVisualAsset;
}

export const CASE_VISUALS: Readonly<Partial<Record<string, CaseVisualSet>>> = {
  witness_zero: {
    briefing: {
      src: "/cases/witness-zero/briefing.png",
      alt: "심야 도시기록센터와 익명 신고 전화를 둘러싼 세 용의자",
      objectPosition: "center",
    },
    locations: {
      loc_1: {
        src: "/cases/witness-zero/locations/city-records-room.png",
        alt: "열린 지도 서랍과 분리된 금속 레일이 남은 도시기록실",
        objectPosition: "center 54%",
      },
      loc_2: {
        src: "/cases/witness-zero/locations/public-reading-room.png",
        alt: "불투명 지도 서가가 목격자의 시야를 가리는 시민 열람실",
        objectPosition: "center 48%",
      },
      loc_3: {
        src: "/cases/witness-zero/locations/security-office.png",
        alt: "전화기와 순찰표, 감시 화면이 놓인 보안 사무실",
        objectPosition: "center 48%",
      },
    },
    suspects: {
      suspect_1: {
        src: "/cases/witness-zero/suspects/security-guard.png",
        alt: "시설 보안원 강시온",
      },
      suspect_2: {
        src: "/cases/witness-zero/suspects/legal-manager-rabbit.png",
        alt: "개발사 법무팀장 노지후",
      },
      suspect_3: {
        src: "/cases/witness-zero/suspects/records-contractor.png",
        alt: "기록센터 계약직 천미령",
      },
    },
    solved: {
      src: "/cases/witness-zero/ending/complete.png",
      alt: "분리된 지도 서랍 레일과 조작된 순찰표로 궁지에 몰린 강시온",
      objectPosition: "center 44%",
    },
  },
};
