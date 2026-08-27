# 조사 자료와 제작 원칙

이 디렉터리는 Mystery Panels의 사건 조사 자료, 각색 기준, 설계 기록을 보관합니다. 실제 사건 원문은 참고자료로만 다루며 게임에 들어가는 사건은 여러 자료에서 추출한 일반적인 수사 메커니즘을 합성한 허구로 제작합니다.

현재 도메인 패키지에는 수작업 쇼케이스 `닫힌 기록실의 17분`과 개발 중인 합성 허구 사건 초안 12건이 들어 있습니다. 초안들은 단서 분석 뒤 진술이 바뀌는 2차 심문과 구조화된 최종 고발을 포함합니다. 자동 테스트는 참조 무결성, 명령의 기계적 도달성, 저작된 정답의 채점 회귀를 검사할 뿐 사람의 추리 가능성이나 플레이 품질을 보장하지 않습니다.

## 문서 안내

| 문서 | 내용 |
| --- | --- |
| [PROJECT_PLAN.md](PROJECT_PLAN.md) | 다음 작업자를 위한 제품 방향, 구현 순서, 인수인계 |
| [CASE_CANDIDATES.md](CASE_CANDIDATES.md) | 공식 원문이 충분한 종결 사건 후보와 사용 여부 |
| [DATA_SOURCES.md](DATA_SOURCES.md) | FBI, DOJ, 법원, NARA, NIJ 자료원과 수집 순서 |
| [LEGAL_AND_ETHICS.md](LEGAL_AND_ETHICS.md) | 가명 처리, 고지 문구, 명예훼손, 프라이버시, 저작권 기준 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 플레이 루프, 도메인 경계, 구현 단계 |
| [BATCH_001.md](BATCH_001.md) | 첫 사건 배치 12건과 자동 검증 결과 |
| [SOURCE_TEMPLATE.md](SOURCE_TEMPLATE.md) | 새 조사 카드를 작성할 때 사용하는 템플릿 |
| [source-cards](source-cards/README.md) | 사건별 상세 조사 카드 |

## 자료 저장 규칙

새 조사는 `source-cards`에 `SOURCE_TEMPLATE.md`를 복제해 추가합니다.

```text
docs/
  README.md
  CASE_CANDIDATES.md
  DATA_SOURCES.md
  LEGAL_AND_ETHICS.md
  ARCHITECTURE.md
  SOURCE_TEMPLATE.md
  source-cards/
    <jurisdiction>-<year>-<slug>.md
```

1. 파일명에는 실제 피해자 이름 대신 관할, 연도, 내부 슬러그를 사용합니다.
2. 원문 PDF, 사진, 음성은 저장소에 복제하지 않고 공식 URL과 확인일만 기록합니다.
3. 수사기관 주장, 검찰 주장, 피고 주장, 증거채택, 법원 인정, 평결을 구분합니다.
4. 제품 번들에는 원사건 식별정보와 내부 출처대장을 포함하지 않습니다.
5. 사건 상태, URL, 이용조건은 실제 콘텐츠 제작 직전에 다시 확인합니다.

## 다음 작업

1. 사람 플레이테스트와 사건별 대사, 단서 순서, 추리 구조 보강
2. `DetectiveRunner`의 조사, 심문, 추리 보드, 최종 고발 화면 분리와 UI 회귀 테스트 확대
3. 플레이어 시간선 편집
4. 사건 저작 도구와 공개 데이터, 비공개 판정 데이터 분리
5. 저장 스키마 v2가 필요해질 때 명시적 마이그레이션 추가
