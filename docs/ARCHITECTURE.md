# Mystery Panels 아키텍처

> 상태: 프로토타입
>
> 기준일: 2026-08-25

## 저장소 구조

```text
apps/web        Next.js 플레이 화면
packages/domain Case V2 규칙 엔진과 검증기
docs            조사 출처와 제작 원칙
```

플레이 화면은 사건을 표현하고 명령을 전달합니다. 도메인 패키지는 사건 진상, 조사 상태, 증거 공개 조건, 모순 판정, 최종 고발 점수를 관리합니다. 화면 코드가 정답을 직접 판정하지 않도록 두 영역을 분리합니다.

## 플레이 루프

```text
사건 브리핑
  ↓
장소 조사
  ↓
증거 수집과 분석
  ↓
용의자 심문
  ↓
진술과 기록 비교
  ↓
모순 제시
  ↓
최종 고발
  ↓
결과 판정
```

## 도메인 구성

저작 데이터는 다음 개체로 구성합니다.

| 개체 | 책임 |
| --- | --- |
| `CaseDefinition` | 사건 메타데이터와 전체 구성 |
| `Person`, `Suspect` | 인물, 관계, 지식과 이해관계 |
| `Location` | 조사 가능한 장소와 행동 |
| `Proposition` | 시간과 행동을 원자 단위로 표현한 주장 |
| `TruthEvent` | 작가만 아는 실제 사건 시간표 |
| `Evidence`, `Finding` | 발견, 수집, 감식, 해석 단계와 출처 |
| `Statement` | 인물이 주장하거나 부인한 내용 |
| `Contradiction` | 진술과 기록 사이의 충돌 |
| `InterviewPolicy` | 질문 조건과 진술 공개 규칙 |
| `AccusationRubric` | 범인, 수단, 시각, 동기와 필수 근거 채점표 |

플레이 상태는 문자열 플래그가 아니라 명령이 만든 이벤트를 누적해 계산합니다.

```text
Command
  inspectLocation
  collectEvidence
  analyzeEvidence
  askQuestion
  presentEvidence
  submitAccusation
        ↓
deterministic reducer
        ↓
InvestigationEvent + InvestigationState
```

## 대화 기능의 경계

핵심 사건은 미리 작성된 대사와 선택지만으로 끝까지 해결할 수 있어야 합니다. 자유 질문 기능을 추가하더라도 질문을 제한된 `InterviewIntent`로 해석하는 역할만 맡깁니다. 증거 생성, 단서 해금, 정답 결정, 고발 채점은 도메인 엔진만 수행합니다.

해석 신뢰도가 낮거나 외부 모델을 사용할 수 없으면 질문 카테고리와 사전 작성 대사를 그대로 사용합니다.

## 공개 데이터와 비공개 진상

호스팅 버전은 브라우저에 필요한 정보와 정답 판정용 정보를 분리하는 것을 목표로 합니다.

```text
CaseDraft
  ↓
Case Compiler
  ├─ PublicBundle
  └─ AdjudicationBundle
```

`PublicBundle`에는 현재 장면에 필요한 인물, 장소, 공개된 증거와 진술만 넣습니다. `AdjudicationBundle`에는 실제 시간표, 거짓 진술 표시, 정답표와 채점 기준을 둡니다.

## 구현 현황

완료된 범위는 다음과 같습니다.

1. Case V2 타입과 순수 상태 전이 엔진
2. 참조 무결성과 도달 가능성 검증기
3. 수작업 기준 사건 1건
4. 합성 허구 사건 12건과 자동 생성기
5. 사건 브리핑, 현장 조사, 심문, 추리 보드, 고발, 판정 화면
6. 전체 사건 자동 완주와 100점 해결 회귀 테스트

남은 범위는 다음과 같습니다.

1. 조사 이벤트와 진술 영속화
2. 플레이어 시간선 편집
3. 자유 질문 해석과 안전한 대사 표현 계층
4. 사건 저작 도구
5. 공개 번들과 비공개 판정 데이터 분리
6. 배포 구성
