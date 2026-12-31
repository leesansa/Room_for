# 02. 아키텍처와 데이터 스키마

> 이 문서의 본문(A-2 ~ A-5)은 **Claude Opus의 검토 결과 원문**이며, 문서 끝의 **[교차 검토 반영 사항]** 은 GPT-6.3-Astra의 지적을 정리한 것입니다.
> 두 내용이 충돌하면 **교차 검토 반영 사항이 우선**합니다. 단, 표시된 `Phase 1 스파이크` 항목은 프로토타입으로 확정합니다.
> 폴더 구조는 [03-folder-structure.md](03-folder-structure.md), 코딩 규칙은 [04-coding-rules.md](04-coding-rules.md)를 보세요.

## 0. 기술 스택 요약

| 영역 | 선택 |
|---|---|
| 프레임워크 | Next.js (App Router) + TypeScript (strict) |
| 3D | three + `@react-three/fiber` + `@react-three/drei` |
| 상태 | Zustand (마운트별 스토어 + Context) |
| 스키마 검증 | Zod (**Zod 4 API 전제**) |
| 스타일 | Tailwind CSS |
| 테스트 | Vitest (단위·content), Playwright (e2e) |
| 에셋 | CC0/CC-BY GLB → `gltf-transform` (Meshopt + WebP 512px) |

### 버전 후보 (Opus가 npm 기준 조회. **실제 조합 동작은 Phase 0에서 검증 필요**)

| 패키지 | 후보 | 비고 |
|---|---|---|
| next | 16.5.3 | |
| react / react-dom | 19.3.1 | fiber 허용 범위가 `<19.4` — 자동 상향 금지 |
| @react-three/fiber | 9.8.2 | v10은 beta |
| @react-three/drei | 10.7.9 | |
| three | 정확한 버전으로 **고정** | 최신 0.188.0, 문제 시 0.187.0 |

> GPT-Astra 지적: peer dependency가 허용하는 조합과 **실제로 정상 렌더링되는 조합은 별개**입니다. 개발 서버만 확인하지 말고 `next build` 결과물에서 GLB 로드 / Meshopt 디코딩 / WebP 텍스처 / 그림자 / OrbitControls / demand 렌더링 / 동적 로딩을 검증하세요 (Phase 0 통과 기준).

---

## A-2. 데이터 스키마

| 초안의 문제 | 보완 |
|---|---|
| 벽 좌표가 각자 따로 존재해 코너가 부동소수 비교에 의존 | `nodes`를 공유하고 벽은 노드 ID를 참조. 치수 편집 시 연결된 벽이 함께 이동 |
| `floorPolygon`과 `walls` 중복 | `rooms.boundary`를 노드 ID로 정의 |
| `isExterior` 수동 입력 | 방 하나에만 접하면 외벽으로 계산 |
| 방 구분, 붙박이 설비 없음 | `rooms`, `fixtures` 추가 |
| 문 열림 방향 없음 | `hinge`, `swing` 추가 |
| 벽걸이, 탁상 소품 표현 불가 | `mount` 유니온 추가. Cutaway와 드래그에 모두 필요 |
| 프리셋이 도면에 종속 | `Preset`과 `Layout` 분리 |

```ts
// src/domain/schema: 실제 구현은 Zod로 하고 타입은 z.infer로 추출
type Vec2 = [x: number, z: number]; // m. +x 동쪽(화면 오른쪽), +z 화면 아래
type Id = string;

interface Floorplan {
  schemaVersion: 1;
  id: Id;
  name: string;
  nominalAreaSqm: number;          // 표기 면적. 실면적은 rooms에서 계산
  ceilingHeight: number;
  northAngleDeg?: number;
  nodes: Record<Id, Vec2>;         // 벽 중심선의 교점
  walls: Wall[];                   // 벽은 노드에서만 만남
  rooms: Room[];
  fixtures: PlacedItem[];          // 싱크대, 변기, 신발장 등
  viewpoints: { id: Id; label: string; at: Vec2; yawDeg: number }[]; // 눈높이는 상수
}

interface Wall { id: Id; from: Id; to: Id; thickness: number; openings: Opening[] }

interface OpeningBase { id: Id; offset: number; width: number; height: number } // from 노드 기준
type Opening =
  | (OpeningBase & { type: "window"; sillHeight: number })
  | (OpeningBase & { type: "door"; hinge: "start" | "end"; swing: "left" | "right" })
  | (OpeningBase & { type: "passage" });

interface Room {
  id: Id; name: string;
  kind: "main" | "bedroom" | "kitchen" | "bathroom" | "entrance" | "balcony";
  boundary: Id[];                  // 화면 기준 시계방향
  floorMaterial?: FloorMaterial;   // 욕실 타일처럼 고정된 경우만
}
type FloorMaterial = "oak" | "walnut" | "tile" | "linoleum";

interface FurnitureAsset {
  schemaVersion: 1;
  id: Id; name: string;
  category: "bed" | "desk" | "chair" | "table" | "storage" | "lighting"
          | "decor" | "pet" | "kitchen" | "bathroom";
  src: string;                     // 추후 CDN URL로 교체 가능
  dimensions: { w: number; d: number; h: number }; // 정면 +Z, 원점은 바닥 중앙
  tintMaterials?: string[];        // accentColor를 적용할 머티리얼 이름
  license: {
    type: "CC0" | "CC-BY-4.0"; title: string; author: string;
    sourceUrl: string; retrievedAt: string; modifications?: string;
  };
}

interface PlacedItem {
  id: Id;                          // 프리셋 간 같은 id + 같은 asset이면 이동 애니메이션
  assetId: Id;
  mount:
    | { type: "floor"; at: Vec2 }
    | { type: "wall"; wallId: Id; offset: number; height: number; side: "left" | "right" }
    | { type: "surface"; itemId: Id; at: Vec2; height?: number }; // 부모 로컬 좌표
  rotationDeg: number;
  tip?: string;
}

interface Preset {                 // "누구를 위한 방인가"
  schemaVersion: 1;
  id: Id; title: string; subtitle: string;
  palette: { wallColor: string; floorMaterial: FloorMaterial; accentColor: string };
  defaultTime: TimeOfDay;
}
type TimeOfDay = "morning" | "sunset" | "night";

interface Layout {                 // 도면 × 프리셋
  schemaVersion: 1;
  floorplanId: Id; presetId: Id;
  items: PlacedItem[];
  callouts: { id: Id; label: string; between: [Anchor, Anchor] }[]; // 숫자는 계산
}
type Anchor = { itemId: Id } | { wallId: Id };
```

**검증은 두 단계로 나눕니다.**
- **형태(Zod)**: 타입, 양수, HEX 색상, 허용 라이선스
- **의미(순수 함수)**: 참조 무결성, 개구부의 벽 이탈 및 겹침, 방 폴리곤의 자기 교차, 가구 충돌과 방 이탈, 문 열림 반경 침범, 시점과 가구 겹침

의미 검증용 `footprint`와 `collision` 함수는 나중에 드래그 기능에서 그대로 사용합니다.

**DB 이관**: 도면과 배치는 정규화하지 말고 `jsonb` 한 컬럼에 저장하고, 조회용 `id`, `floorplan_id`, `owner_id`만 컬럼으로 둡니다. 마이그레이션 함수는 버전 2가 생길 때 만드세요. 상품 링크는 에셋에 넣지 말고 별도 매핑으로 두어야 가격과 품절 변화가 3D 데이터를 건드리지 않습니다.

## A-3. 절차적 생성과 Wall Cutaway

| 리스크 | 해결책 |
|---|---|
| **문을 hole로 처리** | 문은 바닥선에 닿아 hole이 외곽선과 겹치고 삼각분할이 깨질 수 있음. **창문만 hole, 문과 통로는 외곽선을 파낸 형태**로 생성 |
| **좌우 반전** | 바닥 Shape는 `(x, -z)`로 만들고 `rotateX(-π/2)` 적용. 비대칭 도면으로 테스트 |
| **코너 틈과 겹침** | 벽을 압출한 뒤 양 끝 정점만 인접 벽 두께만큼 이동해 마이터 처리 |
| **T자 접합** | 일직선인 두 벽은 그대로 두고 세 번째 벽은 벽면에서 끊음 |
| **비직각 벽** | MVP는 **90도만 허용**하고 검증에서 거부 |
| **UV** | Extrude 기본 UV는 미터 단위이므로 `texture.repeat = 1 / 타일 크기(m)`로 통일 |
| **그림자 빛샘** | 천장을 그림자 전용으로 유지하고, 섀도 카메라를 방 크기에 맞춘 뒤 `normalBias` 조정 |

**계산과 렌더를 분리하세요.** `domain`은 벽 외곽선, 구멍, 마이터를 숫자로 반환하고, `scene`은 이를 `BufferGeometry`로 바꿉니다. SVG 평면도, 치수, 충돌 판정도 같은 결과를 사용합니다.

### Cutaway 규칙

"앞쪽 벽 1~2개"로 제한하면 L자형에서 실패합니다. 개수가 아니라 **카메라가 벽의 바깥쪽에 있는지**로 판정하세요.

```ts
// n: 바깥 법선(수평), d: 벽 평면에서 카메라까지의 부호 있는 거리(m)
const d = (cam.x - mid.x) * n.x + (cam.z - mid.z) * n.z;
if (!hidden && d > 0.3) hidden = true;        // 히스테리시스로 경계 깜빡임 방지
else if (hidden && d < 0.1) hidden = false;
```

- **내벽**: 주 공간의 반대 방향을 바깥으로 보면 같은 코드로 처리됩니다.
- **종속 요소**: 창틀, 문, 걸레받이, 벽걸이 소품을 벽과 같은 그룹에 넣어 함께 숨깁니다.
- **그림자**: 숨긴 벽을 `visible=false`로 만들면 햇빛이 방 전체로 쏟아집니다. 페이드가 끝나면 `colorWrite=false`, `depthWrite=false`로 두어 그림자만 남기세요.
- **머티리얼과 클릭**: 벽마다 머티리얼 인스턴스가 필요하고, 숨긴 벽은 raycast에서 제외해야 합니다.
- **천장**: 아래를 향한 단면으로 만들면 위에서는 보이지 않고 1인칭에서만 보입니다. `shadowSide`는 `DoubleSide`로 설정합니다.

## A-4. GLB 파이프라인과 메모리

**가장 큰 위험은 용량이 아니라 스타일 불일치입니다.** Poly Haven의 사실적인 모델과 Kenney의 로우폴리는 한 방에서 어울리지 않습니다. 주 출처를 하나로 정하고, 나머지는 텍스처를 줄여 프로젝트 팔레트로 재질을 통일하세요. 찾기 어려운 캣타워나 선반은 기본 도형으로 만드는 편이 빠를 수 있습니다.

**압축은 Meshopt + WebP로 확정하는 것을 권합니다.**
- Draco는 별도 디코더가 필요하고, drei 기본 설정은 이를 외부 CDN에서 받습니다.
- WebP는 전송량만 줄입니다. GPU에서는 1024px 텍스처 한 장이 밉맵 포함 약 5.6MB, 512px은 약 1.4MB입니다.
- 가구 15개가 1024px 맵을 3장씩 쓰면 약 250MB이므로 **512px, baseColor 위주**를 기본으로 합니다. 실기기 예산을 넘으면 그때 KTX2를 도입합니다.

**처리 순서**: 원본 → 미터 스케일과 정면(+Z) 보정 → 바닥 중앙 원점 → 최적화 → 치수 오차(±2%)·용량·라이선스 검사 → `public/models`

`optimize`의 메시 병합이나 팔레트화는 `tintMaterials`의 이름을 없앨 수 있으므로, 색을 바꿀 모델에서는 해당 단계를 끄세요.

**프리셋 전환**
1. 버튼 hover, focus 또는 첫 화면 유휴 시간에 다음 프리셋을 preload합니다.
2. 같은 `id`와 `assetId`는 이동하고, 나머지는 퇴장과 등장으로 처리합니다.
3. **가구마다 Suspense**를 두고 폴백은 `dimensions` 크기의 박스로 합니다. 방 전체가 깜빡이지 않습니다.

**캐시와 dispose**: 총 15종이면 세션 동안 모두 캐시하는 것이 가장 단순합니다. 복제본은 지오메트리와 머티리얼을 공유하므로 개별 언마운트 때 dispose하면 안 됩니다. LRU는 에셋이 크게 늘 때 추가하세요.

**iOS Safari**
- 페이지당 Canvas 1개, DPR 상한 1.5~2, 섀도맵 1024
- `webglcontextlost` 발생 시 SVG 평면도와 "다시 불러오기" 표시
- 데스크톱 에뮬레이션이 아닌 실기기에서 프리셋을 20회 연속 전환해 확인

**조명**
- drei `Environment`의 `preset`은 외부에서 HDR을 받으므로 `Lightformer`나 자체 호스팅 파일을 사용합니다.
- `ContactShadows`는 매 프레임이 아니라 배치가 바뀔 때만 갱신합니다.
- ACES는 흰 벽을 회색으로 눌러 보이게 할 수 있습니다. Phase 1에서 Neutral 톤매핑과 한 번 비교하세요.

## A-5. Next.js와 R3F 경계

```
page.tsx (Server)          params/searchParams 검증, 데이터 조회, 메타데이터
 └ RoomViewer (Client)     스토어 Provider, 프리셋/뷰/시간 UI
    ├ FloorplanSvg         서버 HTML에 포함: 로딩 화면, 2D 뷰, 폴백
    └ dynamic(ssr:false) → ViewerCanvas   three 번들은 여기부터
```

- `dynamic({ ssr: false })`는 Server Component에서 쓸 수 없으므로 Client Component인 `RoomViewer` 안에서 호출합니다.
- 서버는 도면, 프리셋, 배치, 사용 에셋을 `RoomBundle` 하나로 전달합니다. JSON을 DB로 바꿔도 클라이언트는 그대로입니다.

**상태와 URL**
- URL은 초깃값이고, 이후에는 Zustand가 단일 원본입니다. 변경 시 `history.replaceState`로 URL에 반영합니다. `replace`만 쓰면 뒤로 가기 동기화가 필요 없습니다.
- 잘못된 쿼리는 오류 대신 기본값으로 처리합니다.
- 전역 스토어 대신 **마운트별 스토어 + Context**를 사용합니다. 서버 요청 간 상태 공유를 막고 A/B 비교 때 스토어를 두 개 만들 수 있습니다.
- 카메라 위치나 페이드 진행률 같은 프레임 단위 값은 스토어가 아닌 ref에 둡니다.

**frameloop**: `demand`를 사용합니다. 전환 중에는 `invalidate()`를 이어서 호출하고 끝나면 멈춥니다. 유휴 후 첫 프레임의 `delta`가 클 수 있으니 1/30초로 제한하세요.

**SEO와 OG**
- `opengraph-image.tsx`는 `searchParams`를 받지 못합니다. 프리셋별 이미지는 `generateMetadata`에서 URL을 지정해야 합니다.
- MVP는 미리 캡처한 `public/og/{floorplan}-{preset}.jpg`로 충분하고, 사용자 저장본이 생기면 Route Handler를 추가합니다.
- 프리셋별 검색 유입이 중요하다면 출시 전에 `/rooms/studio-6py/wfh` 경로를 검토하세요. 쿼리 방식은 보통 canonical이 한 페이지로 모입니다.

**버전 (오늘 npm 기준)**

| 패키지 | 권장 | 비고 |
|---|---|---|
| next | 16.5.3 | |
| react / react-dom | 19.3.1 | fiber의 허용 범위가 `<19.4`이므로 자동 상향 금지 |
| @react-three/fiber | 9.8.2 | v10은 아직 beta |
| @react-three/drei | 10.7.9 | |
| three | **정확한 버전으로 고정** | 최신 0.188.0은 12월 21일 출시. 문제가 있으면 0.187.0 사용 |


---

# 교차 검토 반영 사항 (GPT-6.3-Astra) — 위 본문보다 우선

## X-1. 도면 계약 (MVP에서 강제할 불변 조건)

노드를 공유하는 것만으로는 위상이 보장되지 않습니다. 예: 벽이 `A-B`, `B-C`로 나뉘어 있는데 방 경계가 `A-C`로만 기록되면 외벽·법선·개구부 위치가 어긋납니다. 아래 계약을 `domain/validation`에서 **검증 실패 시 입력을 거부**하는 방식으로 강제합니다.

| 항목 | 허용 범위 |
|---|---|
| 벽 방향 | X축 또는 Z축 평행(직교)만 |
| 벽 길이 | 0보다 크고 최소 유효 길이 이상 |
| 벽 교차 | 공유 노드에서만 허용 |
| T자 접합 | 관통하는 벽을 접합점에서 **분할** |
| 동일 구간 중복 벽 | 금지 |
| 방 경계 | 모든 연속 노드 쌍에 실제 벽이 **정확히 하나** 존재 |
| 벽에 접한 방 수 | 1개 또는 2개 |
| 내부 홀·샤프트, 독립 파티션 | MVP 제외 (외벽 판정 오류 방지) |
| 방 사이 면적 중첩 | 금지 |
| 개구부 | `offset`은 **벽 시작 노드 기준 개구부 시작점**. `offset ~ offset+width`가 마이터·접합부를 침범하면 거부. 개구부끼리 접촉·겹침 금지. 바닥/천장에 닿는 창문은 거부(또는 외곽선 처리) |

추가 정정:
- **면적/치수**: 벽 중심선 영역과 **벽 내측 마감선 영역을 분리**합니다. 가구 배치·내부 치수·치수 배지는 내측 경계 기준입니다.
- **허용 오차**: 길이·면적·각도에 같은 epsilon을 쓰지 않습니다. 직교 도면의 좌표는 필요하면 정수 mm로 정규화합니다.
- **마이터**: "압출 후 정점을 인접 벽 두께만큼 이동"하는 방식은 일반 식으로 성립하지 않습니다. **압출 전에 벽의 좌우 오프셋 선을 계산하고, 인접 벽의 오프셋 선과 교차**시켜 코너를 구합니다.
- **압출**: `ExtrudeGeometry`는 bevel이 기본 활성입니다. 반드시 `bevelEnabled: false`로 명시합니다.
- **UV/텍스처**: `texture.repeat`는 숫자가 아니라 `Vector2`이며 `wrapS/wrapT = RepeatWrapping`이 필요합니다. 벽 정면·후면·상단·개구부 측면의 UV 기준을 정의하고, 바닥은 월드 좌표 기반 UV를 씁니다. 색상 텍스처만 sRGB 색 공간을 지정합니다.
- **바닥**: 여러 방의 바닥 메시를 만들 때 문턱 영역의 소유권과 재질 경계를 정합니다.

## X-2. 벽 생성 방식 (Phase 1 스파이크)

| 비교 | Shape + Extrude (Opus 안) | 직사각형 구간 분할 (GPT 제안) |
|---|---|---|
| 문·창문 | 외곽선/hole 분기 필요 | 비어 있는 구간만 제외 |
| 삼각분할 오류 | 입력 형상에 영향 | 직교형에서 단순 |
| UV 제어 | 별도 검토 | 면별 지정이 쉬움 |
| 비정형 개구부 | 유리 | 불리 |
| 드로우콜 | 하나로 구성 용이 | 병합 안 하면 증가 (하나의 `BufferGeometry`로 병합 가능) |

→ **결정**: 창문 1개 + 문 1개가 있는 벽을 두 방식으로 제작해 비교한 뒤 확정합니다. 어느 쪽이든 코너·접합부 처리는 별도로 풀어야 합니다.

## X-3. Cutaway 정정

- 문서의 "카메라가 벽 바깥쪽 반평면에 있으면 숨김" 규칙은 **벽이 실제로 실내를 가린다는 조건과 동치가 아닙니다**. 오목한 L자형에서 먼 벽도 사라질 수 있습니다.
  - MVP: **검증된 카메라 구간별 숨김 벽 목록**을 쓰거나, 평면 판정 후 **시선과 유한 벽면의 교차 여부**를 추가 검사합니다.
- 거리(`d`, 미터)와 내적(`dot`, 무차원)은 **같은 임계값을 쓸 수 없습니다**. 상수 이름에 단위를 분리하세요.
- 시안 기본 각도(남동쪽)의 숨김 목록: 남쪽 벽, 동쪽 벽의 침대 구간. 욕실 구간은 표시 ([06 §4~5](06-design-spec.md)).
- 카메라별 판정: Perspective = 카메라 위치와 벽 평면 / Orthographic = 시선 방향과 벽 법선 / 고정 각도 = 구간별 숨김 목록 / **1인칭 = Cutaway 비활성**.
- **권장 (Phase 1 스파이크로 확정)**: 회전 범위를 제한한 직교 돌하우스 카메라.
- 천장: 뷰 모드별 표시 정책을 명시합니다 (낮은 카메라에서 천장 안쪽이 보일 수 있음).
- 그림자: `colorWrite=false`/`depthWrite=false`는 **그림자 전용 렌더링 모드가 아닙니다**(메인 패스 비용 잔존). `castShadow`, 그림자 패스, 메인 패스, 포인터 판정을 독립적으로 정의하고, 숨김 상태에서 그림자 유지가 꼭 필요한지부터 비교합니다.
- **머티리얼 소유권**: 공유 머티리얼의 `opacity`/`colorWrite`를 바꾸면 다른 벽도 영향받습니다. 공유 원본은 **불변**으로 두고, Cutaway 대상 벽은 벽별 인스턴스(또는 상태별 불변 머티리얼)를 씁니다.
- **포인터**: 불투명한 벽에 이벤트가 없으면 벽 뒤 가구가 선택됩니다. **보이는 벽은 선택 차단 대상**, 숨겨진 벽과 종속 요소는 제외합니다.
- 테스트할 상황: L자 오목 코너 / 벽과 거의 평행한 카메라 / 수직에 가까운 탑다운 / 내벽 양쪽 가구 / 창틀·벽걸이 선반이 달린 숨김 벽 / 히스테리시스 경계를 반복 통과하는 회전.

## X-4. 프리셋 전환 정의

"사용자가 선택한 프리셋"과 "화면에 표시 중인 배치"는 다른 순간이 존재합니다.

```text
A 표시 중 → B 선택 → B 필수 에셋 준비 → 배치 전환 → B 표시 완료
```

MVP 정책(복잡한 상태 머신은 도입하지 않음):
1. **최신 요청만 유효** — 전환 ID를 두고 오래된 로드·퇴장 콜백은 무시 (A→B→C 연타 시 C만 표시)
2. 전환 중 처리는 "이전 화면 유지" 또는 "박스 대체" **중 하나를 일관 적용**
3. GLB 재시도: 캐시 제거(`useGLTF.clear`)와 **ErrorBoundary 리셋(재시도 key 변경)** 을 함께 수행
4. URL 갱신 시점(선택 즉시 / 전환 완료), 선택된 가구 해제 시점, 스크린리더 완료 안내 시점을 구현 전에 정함
5. `Canvas`의 key에 프리셋을 넣지 않음 (WebGL 리소스 재초기화 방지)

## X-5. 데이터 스키마 보완

| 항목 | 보완 |
|---|---|
| `PlacedItem.mount.surface` | 순환 참조 거부. MVP는 **바닥 가구 위 소품 한 단계까지만** |
| 충돌 | 수평 footprint와 **수직 점유 구간 분리**. 책상 아래 의자, 러그 위 테이블, 벽걸이는 예외 규칙 정의 |
| `Anchor`(치수 배지) | 측정 축·기준 면이 없음 → MVP는 **최단 수평 유효 간격만** 지원 |
| ID 범위 | `fixtures`와 `layout.items`가 합쳐 유일. 프리셋 간 같은 id는 **같은 논리적 가구에만** 사용 |
| 의미 검증 | CI뿐 아니라 **사용자 저장 데이터는 서버 저장 시 동일 검증** (출시 단계) |
| 버전 | `schemaVersion`(구조)과 콘텐츠 개정(내용)을 구분. MVP 공유 링크는 "최신 버전을 보여준다"는 정책 명시 |
| 조합 | 모든 도면×프리셋 레이아웃을 **강제하지 않음**. 존재하는 Layout이 지원 조합의 기준, 기본 프리셋 존재만 필수 |
| 용어 통일 | `dimensions`(not `size`), `mount.type`(not `kind`) — 04 문서 예시와 일치시킬 것 |
| 라이선스 | 식별자 `CC0-1.0` / `CC-BY-4.0`로 통일 (자세한 내용은 04 부록 A) |

### 시안 반영 추가 필드 ([06](06-design-spec.md))

```ts
// Preset
icon: "laptop" | "cat" | "cup";  // 프리셋 버튼 아이콘. 새 프리셋을 추가할 때 확장

// Layout
labels: { itemId: Id; text: string }[];                       // 3D 이름 라벨 (예: "창가 데스크")
placements: { itemId: Id; name: string; location: string }[]; // 가구 배치 표 (예: "책장", "침대 발치")
```

- 의미 검증: `labels`와 `placements`의 `itemId`가 같은 Layout의 `items`에 있어야 합니다.
- `location`은 사람이 쓰는 문구라 좌표와의 일치는 자동 검증하지 못합니다. 배치를 바꾸면 문구도 확인합니다.
- `callouts`는 계산된 **간격 치수**(P1) 전용으로 유지합니다. 도면의 가로·세로 전체 치수는 `nodes` 외곽에서 계산하며 벽 중심선 기준입니다.

## X-6. 모바일 메모리 예산 (RGBA8 + 밉맵 가정)

| 텍스처 구성 | GPU 메모리 |
|---|---:|
| 512² 한 장 | 1.33 MiB |
| 1024² 한 장 | 5.33 MiB |
| 512² × 15종 × 1장 | 20 MiB |
| 512² × 15종 × 3장 | 60 MiB |
| 1024² × 15종 × 3장 | 240 MiB |

- 512px 제한만으로 모바일 안정성이 확보되지 않습니다. 벽·바닥 텍스처, 환경맵, 그림자맵, 렌더 버퍼, 안티앨리어싱, GLB 디코딩 임시 메모리, **프리셋 전환 중 두 프리셋 동시 존재**가 추가됩니다.
- "15종 전부 캐시" 정책은 모바일 예산과 충돌할 수 있습니다 → **초기 프리셋 / 전체 세션 예산을 분리**하고, 실기기 검증 전에는 모든 프리셋 자동 preload를 제한합니다.
- 초기 권장(실측 전 제안값): 드로우콜 ≤100, 삼각형 ≤100k, DPR 1~1.5, 섀도맵 1024², 광원 1개, 첫 프리셋 GLB 2.5MB 목표, 조작 중 30fps.
- 병목 조사 순서: 불필요한 렌더 패스 → 그림자 → DPR → 중복 재질/텍스처 → 드로우콜 → (필요 시) KTX2. 삼각형만 줄이는 최적화는 병목과 무관할 수 있습니다.
- 측정: `gl.info.render`는 다중 패스에서 호출마다 초기화되므로 `info.autoReset=false`로 프레임 단위 누적. `gl.info.memory`는 **객체 수**이며 GPU 바이트가 아닙니다 (64MB 예산 판정에 사용 불가).

## X-7. GLB 파이프라인 보완

- 자동 스크립트가 임의 무료 GLB의 정면·피벗·크기를 모두 추론할 수 없습니다 → **에셋별 축 변환/스케일/피벗 보정값을 기록**하고 자동/수동 경계를 명시.
- ±2% 치수 검증은 **독립적으로 지정한 목표 치수**와 최종 월드 변환 적용 후 bounding box를 비교 (최적화된 모델 자기 자신과 비교하면 검증이 아님).
- `flatten → join → weld`는 **정적 단일 가구만** 대상으로 제한. 최적화 후 필요한 노드·재질 존재(예: `tintMaterials`) 검증.
- 용량 기준 통일: **고유 URL별 다운로드 바이트**로 "초기 프리셋 한도"와 "전체 카탈로그 한도"를 따로 정의 (현재 5MB/2.5MB 혼재).
- 라이선스: 개별 모델 페이지 확인만으로는 **포함된 외부 텍스처·제3자 권리**가 해결되지 않음 → 원본 페이지 증빙, 원본 파일, 별도 텍스처 출처를 함께 보관. CC0도 상표권·제3자 권리는 해결하지 않음.
- 배포: 새 해시 파일 배포 시 **이전 해시 파일을 즉시 삭제하면 열려 있는 탭이 404**를 받을 수 있음 → 일정 기간 유지(플랫폼 정책 확인).
- CDN 이전: `src`만 바꾸면 끝나지 않음(CORS, 외부 리소스 URI, 캐시 헤더) → 자체 포함형 GLB 요구 + 배포 테스트에 CORS/캐시 헤더 포함.

## X-8. Next.js / R3F 통합 보완

- `"use client"` 파일도 초기 HTML 생성 시 서버에서 실행될 수 있음 → 브라우저 API(`matchMedia` 등)는 effect 또는 SSR-safe 구독으로 읽고, 서버와 첫 클라이언트 렌더 상태를 일치시킬 것.
- **WebGL 초기화 실패**는 `webglcontextlost`로 잡히지 않음 → `<Canvas fallback>` + Canvas 바깥 ErrorBoundary 병행. SVG 폴백은 WebGL 컴포넌트가 실패해도 독립 동작해야 함.
- **Context lost**: `restored` 후 `invalidate()`만으로 모든 GPU 상태가 복구된다고 가정하지 말 것. 렌더 타깃·그림자 데이터 재준비, 복원 후 첫 정상 렌더 확인, 실패 시 SVG 전환. 3초 제한 시간은 근거가 없는 잠정값.
- **demand 렌더링**: 가구 이동·카메라 감쇠·조명 변경·그림자 갱신이 서로 다른 시점에 끝남 → 각 애니메이션이 자신의 완료 조건과 `invalidate()`를 책임지고, 최종 GLB 교체 후 그림자 갱신도 포함.
- **URL 동기화**: 같은 `floorplanId`에서 외부 이동으로 쿼리만 바뀌면 `useState(() => createViewerStore(initial))`는 재초기화되지 않음 → 외부 URL 변경과 내부 상태 반영을 구분해 처리. 프리셋을 Canvas key에 넣어 해결하지 말 것.
- **StrictMode**: `useMemo` 생성 + effect cleanup `dispose()`는 개발 모드의 추가 cleanup/재설정과 충돌할 수 있음. 렌더 단계 생성은 순수하게 유지, 가능하면 R3F 선언형 소유권 사용, `dispose={null}`은 캐시 소유 리소스가 있는 최소 범위에만 적용.

## X-9. 추가 필수 테스트 시나리오

| 우선순위 | 시나리오 | 기대 결과 |
|---|---|---|
| P0 | T자 접합에서 방 경계가 중간 노드 생략 | 입력 거부 |
| P0 | 서로 다른 두께의 90도 벽 | 틈·중첩·잘못된 마이터 없음 |
| P0 | 문이 코너 접합부 침범 / 바닥에 닿는 창문 | 입력 거부 (또는 명시적 외곽선 처리) |
| P0 | L자형 오목 코너에서 카메라 회전 | 필요한 벽만 숨김 |
| P0 | 벽 하나 숨김 후 다른 벽 검사 | 공유 머티리얼 오염 없음 |
| P0 | 프리셋 A→B→C 빠른 연속 선택 / 이전 GLB 늦게 로드 | 최종 C만 표시, 현재 화면을 덮어쓰지 않음 |
| P0 | WebGL2 초기화 실패 | SVG + 프리셋 UI 사용 가능 |
| P0 | GLB 실패 후 동일 URL 재시도 | ErrorBoundary 초기화 및 복구 |
| P0 | 불투명 벽 뒤 가구 클릭 | 가구 선택되지 않음 |
| P1 | 동일 도면의 다른 공유 URL로 이동 | URL과 스토어 일치 |
| P1 | Context lost 후 복구 / StrictMode 마운트 반복 | 첫 정상 렌더 또는 2D 폴백 / 구독 중복 없음 |
| P1 | 책상 위 소품, 부모 가구 순환 참조 | 정상 지지 판정 / 거부 |
| P1 | 프리셋 변경 직후 유휴 | 최종 그림자 표시 후 렌더 중단 |
| P1 | 이전 배포를 연 탭에서 새 프리셋 요청 | 이전 GLB 접근 가능 |

**기하학 불변 조건 추가**: 모든 정점·법선이 유한 / 삼각형 면적이 허용 오차 초과 / 벽 두께가 지정값과 일치 / 개구부를 관통하는 광선이 벽면에 맞지 않음 / 반대쪽 면은 반대 법선 / 동일 입력에서 결정적 결과 / **SVG 도면의 문 위치와 3D 개구부 위치 일치**.
