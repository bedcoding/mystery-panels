# SRC-US-RI-1980-01 : 발견 정보와 채택 증거의 분리

| 필드 | 값 |
|---|---|
| 내부 사건명 | `transport-dialogue` |
| 관할, 연도 | 미국 연방대법원, 로드아일랜드, 1980~1981 |
| 종결 상태 | 공개된 최종 상급심 판결 확인 |
| 확인일 | 2026-08-24 |
| 민감도 / 용도 | `medium / legal_rule_only` |

## 공식 출처

- S1: U.S. Supreme Court/GovInfo, [Rhode Island v. Innis 판결 PDF](https://www.govinfo.gov/content/pkg/USREPORTS-446/pdf/USREPORTS-446-291.pdf)
- S2: Rhode Island Supreme Court, [후속 공개 판결](https://law.justia.com/cases/rhode-island/supreme-court/1981/433-a-2d-646.html) : 공식 원문 대조 필요

## 추출한 메커니즘

- 수사 중 알게 된 정보와 최종 고발에 제출 가능한 증거를 별도 상태로 관리한다.
- 유도 가능성이 있는 대화는 정확한 문구를 재연하지 않고 신뢰도 플래그만 남긴다.
- 은닉물 위치는 발견 경로와 독립적인 물적 검증을 함께 요구한다.

## 금지와 합성

실제 대화, 피해자 정보, 무기 위치와 이동 경로를 재현하지 않는다. `두 번째 자백은 없었다`의 증거 채택 설계에만 참고했다.

판정: **시스템 참고 전용**
