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
| `node scripts/capture-og.mjs` | 공유 이미지 다시 만들기. 가구나 배치를 바꾼 뒤 `npm run dev`를 켜고 실행 |

## 배포

Vercel 기본 설정 그대로 배포됩니다. 환경 변수는 없습니다. 방문 통계는 Vercel 프로젝트의 Analytics 메뉴에서 켜야 쌓입니다.
