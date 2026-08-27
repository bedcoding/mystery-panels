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
| `Person` | 인물과 역할. 용의자는 `role: "suspect"`로 표현 |
| `Location` | 조사 가능한 장소와 행동 |
| `InvestigationAction` | 장소에서 실행하는 조사 행동 |
| `Proposition` | 시간과 행동을 원자 단위로 표현한 주장 |
| `Evidence`, `Analysis`, `Finding` | 발견, 수집, 감식, 해석 단계와 출처 |
| `Statement` | 인물이 주장하거나 부인한 내용 |
| `Contradiction` | 진술과 기록 사이의 충돌 |
| `InterviewTopic`, `InterviewRule` | 질문 항목과 조건별 진술 공개 규칙 |
| `AccusationForm`, `Adjudication`, `ProofGroup` | 고발 선택지, 정답, 필수 근거와 채점 규칙 |

플레이 상태는 문자열 플래그가 아니라 명령이 만든 이벤트를 누적해 계산합니다.

```text
InvestigationCommand
  VisitLocation / PerformAction
  CollectEvidence / AnalyzeEvidence
  AskQuestion / IdentifyContradiction
  ConfrontPerson / SubmitAccusation
        ↓
execute
        ↓
DomainEvent[]
        ↓
evolve
        ↓
InvestigationState
```

각 `DomainEvent`에는 사건 ID와 리비전이 들어갑니다. `replay`는 이벤트를 그대로 상태에 적용하지 않습니다. 같은 `commandId`의 이벤트 배치에서 명령을 복원해 다시 실행하고, 생성된 이벤트 전체와 저장된 배치를 대조합니다. 따라서 교차 사건과 리비전, 존재하지 않는 개체, 순서 위반, 누락되거나 추가된 이벤트, 조작된 고발 점수를 거부합니다.

일반 플레이의 브라우저 저장도 이 경계를 우회하지 않습니다.

```text
InvestigationState.events
  → 버전·사건·리비전 envelope 생성
  → 사건·리비전별 localStorage 슬롯
  → 크기 제한과 정확한 런타임 JSON 검증
  → replay 재실행과 이벤트 전체 대조
  → InvestigationState 복원
```

저장 스키마 버전과 replay 의미론 버전을 따로 관리합니다. 현재 지원 버전은 각각 v1이며 알 수 없는 버전, 손상 데이터, 다른 사건 또는 리비전의 데이터는 실패로 닫습니다. 자동 마이그레이션은 아직 필요하지 않으며 실제 v2 계약을 정의할 때 추가합니다. 브라우저 저장소가 막히면 현재 탭의 메모리 상태를 유지하고, 같은 사건을 여러 탭에서 바꾸면 자동 덮어쓰기 대신 충돌 해결 화면을 표시합니다. 개발 프리뷰는 이 저장 흐름을 사용하지 않습니다.

현재 모순은 작가가 `sourceRefs`로 연결한 `Contradiction` 개체입니다. 엔진이 `propositionTruth`에서 충돌을 자동 추론하거나 플레이어가 임의의 두 사실을 조합하는 구조는 아직 아닙니다.

## 대화 기능의 경계

핵심 사건은 미리 작성된 대사와 선택지만으로 끝까지 해결할 수 있어야 합니다. 자유 질문 기능을 추가하더라도 질문을 제한된 `InterviewIntent`로 해석하는 역할만 맡깁니다. `InterviewIntent`는 현재 구현된 타입이 아니라 향후 경계입니다. 증거 생성, 단서 해금, 정답 결정, 고발 채점은 도메인 엔진만 수행합니다.

해석 신뢰도가 낮거나 외부 모델을 사용할 수 없으면 질문 카테고리와 사전 작성 대사를 그대로 사용합니다.

## 공개 데이터와 비공개 진상

호스팅 버전은 브라우저에 필요한 정보와 정답 판정용 정보를 분리하는 것을 목표로 합니다. 아래 이름은 현재 코드가 아니라 계획 중인 구성입니다.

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
3. 수작업 쇼케이스 1건
4. 같은 생성 구조를 사용하는 합성 허구 사건 초안 12건
5. 사건 브리핑, 현장 조사, 심문, 추리 보드, 고발, 판정 화면
6. 전체 사건의 참조 무결성, 명령 도달성, 저작된 정답의 100점 채점 회귀 테스트
7. 버전이 분리된 조사 기록 envelope, 엄격한 런타임 검증, 이벤트 수 제한
8. 검증된 replay 기반 브라우저 자동 저장과 복원, 초기화, 탭 충돌 처리

이 테스트는 가능한 명령을 소진한 뒤 `adjudication.expected`를 제출합니다. 사람의 추리 가능성, 실제 UI 완주, 재미와 공정성은 아직 검증하지 않습니다.

남은 범위는 다음과 같습니다.

1. 저장 스키마 v2가 생길 때 명시적 마이그레이션
2. 플레이어 시간선 편집과 실제 사실 연결형 추리 보드
3. 자유 질문 해석과 안전한 대사 표현 계층
4. 사건 저작 도구와 사건별 사람 플레이테스트
5. 공개 번들과 비공개 판정 데이터 분리
6. 배포 구성
