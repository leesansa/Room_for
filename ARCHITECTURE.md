# 아키텍처

레이어와 폴더 규칙은 [docs/03](docs/03-folder-structure.md), 코딩 규칙은 [docs/04](docs/04-coding-rules.md)가 기준입니다. 여기에는 구현하면서 확정한 결정만 적습니다.

## 좌표계

1 unit = 1 m, Y-up. 도면 좌표는 `[x, z]`이고 +x 동쪽, +z 남쪽입니다. 벽의 왼쪽은 `from → to` 진행 방향 기준입니다. 양의 회전은 위에서 볼 때 반시계이고 에셋 정면은 +Z입니다.

## 확정한 결정

| 항목 | 결정 | 이유 |
|---|---|---|
| 벽 생성 | 직사각형 구간 분할. `buildWallShape`가 마이터와 개구부를 계산하고 3D 벽과 SVG 도면이 같은 결과를 씀 | 직교 벽에서는 삼각분할 오류가 없고 두 화면의 문·창문 위치가 항상 일치 |
| 카메라 (D2) | 직교, 고도 35°, 남동쪽 45° 기준 좌우 35° 회전 | 시안 구도와 같음 |
| Cutaway | 도면 JSON의 `cutawayWallIds`로 고정 | 회전 범위 안에서는 가리는 벽이 바뀌지 않아 프레임마다 판정할 필요가 없음 |
| 천장 | 화면에 그리지 않고 그림자만 드리움 | 햇빛이 창문으로만 들어와야 시안의 창틀 그림자가 생김 |
| 가구 | 기본 도형 부품(`scene/furniture/parts.ts`)을 조립하고, `model`이 있는 에셋은 GLB로 교체. 가구 하나가 드로우콜 하나 | 2D 도면 기호와 GLB 폴백을 같은 부품에서 만듦 |
| GLB 색 | 파일에는 색 이름(`PartColor`)만 재질 이름으로 넣고 실제 색은 런타임에 칠함 | 출처가 달라도 색감이 통일되고 프리셋 강조색이 적용됨 |
| 치수 배지 | 배치 JSON의 `clearances`에 두 가구만 적고 최단 수평 간격을 계산(cm 내림). 첫 번째만 3D에 표시 | 가구를 옮겨도 숫자가 맞음. 바닥이 가려진 간격은 3D에서 다른 가구의 치수로 읽힘 |
| 가구 인스펙터 | 3D에서 누르거나 목록에서 고르면 에셋의 가로·깊이·높이를 표시. 누름은 바깥 치수 상자로 판정 | 목록이 있어 키보드, 스크린리더, 2D 폴백에서도 같은 정보를 봄 |
| 방문 통계 | Vercel Web Analytics의 조회 수만 사용. 프리셋 전환은 주소가 바뀌어 조회로 잡힘 | 쿠키가 없고 무료 요금제에 포함됨. 공유와 3D 실패율은 유료인 사용자 이벤트가 필요해 세지 않음 |
| 프리셋 URL (D5) | 경로 `/rooms/{도면}/{프리셋}`. 예전 `?preset=` 링크는 새 주소로 넘김 | 빌드할 때 미리 만들어 캐시할 수 있고 프리셋마다 검색 주소가 생김 |
| 데이터 저장 | `content/` JSON. DB가 필요해지면 Neon(PostgreSQL) | 저장할 사용자 데이터가 없음. 읽는 코드는 `src/server/catalog.ts`에 모여 있음 |
| 모바일 제스처 | 가로 드래그는 회전, 세로 스와이프는 페이지 스크롤 | 확대는 스크롤과 충돌해 넣지 않음 |

## 가구 모델

대표 가구 8종(침대, 의자, 소파, 데스크, 책장, 모니터, 스툴, 커피머신)이 GLB입니다. 더 바꾸려면 `scripts/convert-models.mjs`의 `MODELS`에 추가합니다. 캣타워, 해먹, 캣스텝은 맞는 CC0 모델을 찾지 못해 도형으로 둡니다.

원본은 [Kenney Furniture Kit](https://poly.pizza/bundle/Furniture-Kit-NoG1sEUD1z)(CC0)의 GLTF 묶음입니다. `assets-raw/kenney-furniture-kit/`에 풀고 `node scripts/convert-models.mjs`를 실행합니다. 받은 zip의 SHA-256은 `bb69f485bf3fe9699d84543ebfaf0f118dffb216e58cc58821ec413ae5ae4e77`입니다.

## 문서와 다른 점

- 벽에도 누름 핸들러가 있습니다(docs/04 §5-8과 다름). 벽이 막지 않으면 벽 뒤에 가려진 가구가 선택됩니다. 벽은 삼각형이 적어 검사 비용이 작습니다.
- `@react-three/drei`는 설치하지 않았습니다. GLB는 fiber의 `useLoader`로 충분합니다.
- GLB에 Meshopt와 WebP를 쓰지 않습니다. 텍스처가 없고 파일 하나가 25KB 이하라 디코더 비용이 더 큽니다.
- `FurnitureAsset`은 `shape`가 필수이고 `src`와 `license`는 선택 항목인 `model`에 묶여 있습니다.
- URL의 `time`은 시간대 전환(P2)과 함께 추가합니다. 지금은 프리셋의 `defaultTime`이 조명을 정합니다.
- TypeScript는 typescript-eslint 지원 범위(`<6.1`) 때문에 6.0, ESLint는 9를 씁니다.
