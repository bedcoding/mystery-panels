# SRC-US-FED-1989-01 : 법과학 결론의 수정 이력

| 필드 | 값 |
|---|---|
| 내부 사건명 | `forensic-revision` |
| 관할, 연도 | 미국 연방, 1989 사건 |
| 종결 상태 | 형사절차 종료를 DOJ 자료로 확인. 출시 직전 재확인 |
| 확인일 | 2026-08-24 |
| 민감도 / 용도 | `high / mechanics_only` |

## 공식 출처

- S1: FBI, [Judge Vance Murder 사건사](https://www.fbi.gov/history/cases-and-criminals/judge-vance-murder)
- S2: DOJ OIG, [법과학 감정 재검토](https://oig.justice.gov/sites/default/files/archive/special/9704a/03amnewv.htm)
- S3: DOJ USAO-NDAL, [형사절차 종결 관련 발표](https://www.justice.gov/usao-ndal/pr/alabama-executes-man-1989-mail-bomb-murder-us-appeals-court-judge-robert-s-vance-0)

## 추출한 메커니즘

- 감정 결론을 `일치 / 일치 가능 / 배제 불가 / 불충분`처럼 강도별로 저장한다.
- 원시 관측값과 감정관의 해석, 사후 수정, 감사 결과를 분리한다.
- 여러 사건의 흔적을 비교할 때 동일 기원을 과장하지 않는다.

## 금지와 합성

실제 폭발물의 재료, 구조, 작동법, 우편 경로, 동기와 인물은 전면 제외한다. `봉인된 감정서`에는 보고서 문구와 수정 이력만 사용했다.

판정: **고위험 합성 전용**
