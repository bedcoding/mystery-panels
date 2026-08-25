# `@mystery-panels/web`

`@mystery-panels/domain`의 실제 command/event 상태를 사용하는 추리게임 플레이 UI다.

```bash
npm run dev
# http://localhost:3300
```

브리핑, 현장 조사와 증거 수집, 용의자 심문, 모순 확정과 추궁, 구조화된 최종 고발과 100점 판정을 포함한다. 우측 상단의 `01`부터 `05` 버튼은 개발과 캡처용 실제 엔진 상태 프리셋이며 정적인 화면 목업이 아니다.

장면별 URL:

- `/?demo=briefing`
- `/?demo=scene`
- `/?demo=interview`
- `/?demo=board`
- `/?demo=accusation`

현재 상태는 메모리에만 있으며 새로고침 영속화와 서버측 비공개 판정 번들은 후속 작업이다.
