# Room For

같은 방이 "누구의 방인가"에 따라 어떻게 달라지는지 3D로 비교하는 집보기 웹입니다.
기획은 [docs/README.md](docs/README.md), 구조와 기술 결정은 [ARCHITECTURE.md](ARCHITECTURE.md)를 보세요.

## 실행

Node.js 22 이상이 필요합니다.

```bash
npm ci
npm run dev
```

http://localhost:3000 을 엽니다.

| 명령 | 내용 |
|---|---|
| `npm run check` | lint, 타입, 단위 테스트와 커버리지 |
| `npm run e2e` | 프로덕션 빌드 후 Playwright (설치된 Chrome 사용) |
| `npm run build` | 프로덕션 빌드 |
