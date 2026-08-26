# `@mystery-panels/web`

`@mystery-panels/domain`의 실제 command/event 상태를 사용하는 추리게임 플레이 UI 프로토타입이다.

```bash
npm run dev
# http://localhost:3300
```

브리핑, 현장 조사와 증거 수집, 용의자 심문, 모순 확정과 추궁, 구조화된 최종 고발과 판정을 포함한다. 일반 플레이 URL(`/`)은 빈 수사 상태에서 시작하며 개발용 상태 프리셋을 노출하지 않는다.

로컬 개발 서버에서 캡처 및 UI 점검을 위한 명시적 프리뷰 URL:

- `/?demo=briefing`
- `/?demo=scene`
- `/?demo=interview`
- `/?demo=board`
- `/?demo=accusation`

`NODE_ENV=development`인 개발 서버에서 유효한 `demo` 값으로 진입했을 때만 `PREVIEW MODE`와 `01`~`05` 전환 버튼이 표시된다. 프로덕션 빌드는 `demo` 쿼리를 무시하고 빈 브리핑 상태로 시작한다. 프리뷰 버튼은 공개 도메인 명령을 재생해 조사 상태와 최종 고발 입력을 미리 채우므로 실제 플레이나 사건 풀이 가능성을 검증하는 용도가 아니다.

현재 진행 상태는 브라우저 메모리에만 있으며 새로고침하면 초기화된다. 영속 저장과 서버측 비공개 판정 번들은 후속 작업이다.
