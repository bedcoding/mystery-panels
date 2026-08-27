# `@mystery-panels/domain`

추리게임 Case V2의 순수 TypeScript 규칙 엔진이다. UI, 데이터베이스, LLM에 의존하지 않는다.

## 책임

- JSON으로 저작 가능한 사건 정의와 컴파일 인덱스
- 장소 방문, 조사, 증거 수집, 분석, 심문, 모순 확인, 고발 상태 전이
- 실패 시 이벤트가 하나도 생기지 않는 원자적 command 처리
- command ID 중복 처리와 사건, 리비전, 실행 결과를 재검증하는 이벤트 replay
- 확보한 근거만 받는 결정론적 고발 채점
- 끊긴 참조와 도달 불가능한 필수 근거 검사

`Evidence`는 휴대전화나 출입 기록 같은 원물과 기록이고, `Finding`은 그것을 조사해 얻은 원자적 사실이다. 최종 고발에는 원물 ID를 직접 제출할 수 없으며 `Finding`, `Statement`, `Contradiction`만 인용한다.

각 `DomainEvent`에는 사건 ID와 리비전이 포함된다. replay는 command 단위 이벤트 배치에서 명령을 복원해 다시 실행하고 전체 이벤트 payload를 대조하므로 교차 사건, 순서 위반, 알 수 없는 개체, 누락 및 추가 이벤트, 조작된 판정 결과를 거부한다.

이 패키지는 `storageSchemaVersion`과 `replaySemanticsVersion`이 있는 조사 기록 envelope도 정의한다. 외부 JSON은 모든 이벤트와 중첩 payload의 정확한 필드, command ID, 사건과 리비전, 이벤트 수 제한을 런타임에 검사하고 정규화한 뒤 replay한다. 현재 스키마는 v1뿐이므로 지원하지 않는 저장 또는 replay 버전은 실패로 닫으며, 실제 구버전 마이그레이션은 다음 버전이 생길 때 추가해야 한다. `localStorage` 접근과 탭 충돌 처리는 웹 패키지의 책임이다.

## 개발 명령

```bash
npm run check
```

샘플 사건 `closedArchiveCase`는 특정 사건을 옮기지 않은 완전한 허구다. 신체 훼손을 묘사하지 않고 시간, 행동, 기록의 모순으로 해결하도록 구성했다.
