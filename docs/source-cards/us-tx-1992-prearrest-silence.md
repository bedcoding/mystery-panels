# SRC-US-TX-1992-01 : 비구금 질문에서의 침묵

| 필드 | 값 |
|---|---|
| 내부 사건명 | `prearrest-silence` |
| 관할, 연도 | 텍사스, 미국 연방대법원, 1992 사건 / 2013 판결 |
| 종결 상태 | 2013 판결 및 2022 공개 후속 판결 확인. 출시 직접 소재로는 사용하지 않음 |
| 확인일 | 2026-08-24 |
| 민감도 / 용도 | `high / legal_rule_only` |

## 공식 출처

- S1: U.S. Supreme Court/GovInfo, [Salinas v. Texas 판결 PDF](https://www.govinfo.gov/content/pkg/USREPORTS-570/pdf/USREPORTS-570-178.pdf)
- S2: Texas Court of Criminal Appeals, [2022 공개 후속 판결](https://law.justia.com/cases/texas/court-of-criminal-appeals/2022/wr-90-982-01.html) : 공식 원문 대조 필요

## 추출한 메커니즘

- 질문 장소, 구금 여부, 고지, 답변과 침묵을 별도 필드로 둔다.
- 침묵 자체를 거짓 진술이나 범행 증명으로 변환하지 않는다.
- 경찰 보고서, 재판 증언, 상급심이 전제한 사실의 차이를 보존한다.

## 금지와 합성

실제 질문, 신원, 범행 현장, 탄도 등 고유 사실을 쓰지 않는다. `침묵 뒤의 한마디`의 안전장치에만 참고했다.

판정: **시스템 참고 전용**
