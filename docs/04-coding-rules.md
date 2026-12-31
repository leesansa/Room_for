> **문서 지위**: 본문은 **Claude Opus가 작성한 코딩 규칙 원문**입니다. 이후 GPT-6.3-Astra 교차 검토에서 **사실 오류·실행 불가능한 규칙·내부 모순**이 발견되어, 문서 맨 끝 **[부록 A. 교차 검토 정정 사항]** 에 정리했습니다.
> **본문과 부록 A가 충돌하면 부록 A가 우선**합니다. 구현 시작 전에 부록 A를 먼저 읽으세요.
> 경로·레이어 이름은 [03-folder-structure.md](03-folder-structure.md), 스키마는 [02-architecture-and-schema.md](02-architecture-and-schema.md)와 일치합니다. `*(잠정)*`은 실측 후 확정할 초기 수치입니다.

---

# 「Room For ___」 코딩 규칙 및 개발 컨벤션

**목적**: 구현 판단을 일관되게 만들고, 리뷰에서 같은 논쟁을 반복하지 않기 위한 기준입니다.

**적용 범위**: `src/`, `content/`, `scripts/`, `e2e/`, `public/models/`에 적용합니다. 기획 문서(`docs/`)에는 13·14장만 적용합니다.

**표기법**

| 표기 | 의미 |
|---|---|
| **[필수]** | 위반하면 머지하지 않습니다. 예외는 1장의 절차를 따릅니다. |
| **[권장]** | 기본값입니다. 따르지 않으면 PR 설명에 이유를 한 줄 적습니다. |
| **[자동화]** | ESLint, TypeScript, Vitest, CI로 강제할 수 있습니다. |
| *(잠정)* | 이 문서에서 제안한 초기 수치입니다. 파트 A에 확정값이 있으면 그 값이 우선하며, Phase 0~1 실측 후 확정합니다. |

예시 코드의 스키마 필드명과 상태값은 설명용입니다. 실제 이름은 `src/domain/schema/`가 기준입니다.

---

## 1. 원칙과 우선순위

1. **[필수]** 충돌하면 **정확성 > 가독성 > 성능** 순으로 판단합니다.
   - 정확성: 치수, 좌표, 라이선스, 데이터 무결성이 맞아야 합니다.
   - 성능: 5장의 예산을 넘었을 때 **측정값을 근거로** 최적화합니다. 단, 5장의 [필수] 규칙은 처음부터 지킵니다.
2. **[필수]** 지금 필요한 것만 만듭니다. `[출시]` 항목의 빈 폴더, 미사용 옵션, 구현체가 하나뿐인 추상화는 추가하지 않습니다.
3. **[필수]** 같은 규칙과 상수는 한 곳에만 정의합니다.
4. **[필수]** 새 의존성은 PR에 용도, 번들 영향, 기존 의존성으로 해결할 수 없는 이유를 적습니다.

**예외 처리**
- 한 줄 단위로만 비활성화하고 이유를 적습니다. 파일 전체 비활성화는 금지합니다.
- 같은 규칙의 예외가 3번 생기면 규칙 자체를 재검토합니다.
- 레이어 경계(3장)와 라이선스(9장)에는 예외를 두지 않습니다. 필요하면 설계를 바꾸고 `ARCHITECTURE.md`를 갱신합니다.

```ts
// 좋음
// eslint-disable-next-line no-console -- 개발 모드에서만 실행되는 성능 로그

// 나쁨
/* eslint-disable */
```

**[자동화]** `--report-unused-disable-directives`, `--max-warnings 0`

---

## 2. TypeScript strict 규칙

### 2-1. tsconfig 핵심 옵션 [필수]

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,   // 벽, 코너 배열 접근의 undefined 방지
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "verbatimModuleSyntax": true,       // import type 강제
    "isolatedModules": true,
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "paths": { "@/*": ["./src/*"] }
  }
}
```

`exactOptionalPropertyTypes`는 Zod의 optional 및 R3F props 타입과 마찰이 커서 켜지 않습니다.

### 2-2. 타입 안전성

- **[필수]** `any`와 `@ts-ignore`를 쓰지 않습니다. 모르는 값은 `unknown`으로 받아 좁힙니다.
- **[필수]** 라이브러리 타입 결함은 `@ts-expect-error -- 이유`로만 처리합니다.
- **[필수]** `as`는 `as const`만 자유롭게 씁니다. 그 외에는 런타임 검사 직후이거나 라이브러리 타입의 한계일 때만 쓰고 이유를 적습니다. `as unknown as T`는 금지합니다.
- **[필수]** non-null 단언(`!`)을 쓰지 않습니다. `useRef<Mesh>(null)`은 사용 전에 `if (!ref.current) return;`으로 확인합니다.
- **[권장]** `export`하는 함수는 반환 타입을 명시합니다. 컴포넌트는 생략해도 됩니다.
- **[권장]** `enum` 대신 문자열 리터럴 유니언을 씁니다.

### 2-3. Zod가 타입의 원천

- **[필수]** 스키마가 있는 데이터의 타입은 `z.infer`로만 만듭니다. 같은 모양의 `interface`를 따로 선언하지 않습니다.
- **[필수]** 외부 입력(JSON, URL 쿼리, 저장소, 네트워크 응답)은 경계에서 한 번 `safeParse`합니다. 통과한 값은 내부에서 다시 검증하지 않습니다.
- **[필수]** 실패 처리는 출처에 따라 다릅니다.

| 입력 | 실패 시 |
|---|---|
| `content/` JSON | 파일 경로와 Zod 이슈를 담아 `throw` (개발자 실수) |
| URL 쿼리 | 기본값으로 폴백 (사용자 입력) |
| 외부 API 응답 `[출시]` | 오류 결과를 반환하고 UI에서 처리 |

```ts
// 좋음
export const PresetSchema = z.object({ id: IdSchema, label: z.string().min(1) });
export type Preset = z.infer<typeof PresetSchema>;

// 나쁨
const preset = JSON.parse(text) as Preset;
```

### 2-4. Discriminated union

- **[필수]** 종류에 따라 필드가 달라지면 optional 필드를 나열하지 말고 판별 필드로 나눕니다.
- **[필수]** `switch`는 모든 경우를 처리하고 `default`에서 `never`를 확인합니다.

```ts
// 좋음
type Mount =
  | { kind: "floor"; position: Vec2 }
  | { kind: "wall"; wallId: string; offset: number; elevation: number };

function resolveMount(mount: Mount): ResolvedMount {
  switch (mount.kind) {
    case "floor": return resolveFloorMount(mount);
    case "wall": return resolveWallMount(mount);
    default: {
      const unreachable: never = mount;
      throw new Error(`알 수 없는 mount: ${JSON.stringify(unreachable)}`);
    }
  }
}

// 나쁨: position과 wallId가 모두 없는 상태가 허용됨
type LooseMount = { position?: Vec2; wallId?: string; offset?: number };
```

### 2-5. Id와 단위

- **[필수]** 모든 id는 공용 `IdSchema`(`/^[a-z0-9]+(-[a-z0-9]+)*$/`)로 검증합니다.
- **[권장]** Id는 `string`으로 두고 변수명으로 구분합니다(`floorplanId`, `assetId`). 브랜드 타입은 쓰지 않습니다. 잘못된 참조는 8장의 무결성 테스트로 잡습니다.
- **[필수]** 길이의 기본 단위는 미터이며 접미사를 붙이지 않습니다. 그 외 단위는 접미사가 필수입니다.

| 값 | 표기 | 예 |
|---|---|---|
| 길이(m) | 접미사 없음 | `width`, `wallHeight` |
| 각도 | `Deg` / `Rad` | `rotationDeg`, `yawRad` |
| 시간 | `Ms` / `S` | `fadeDurationMs`, `deltaS` |
| 화면 길이 | `Px` | `badgeOffsetPx` |
| 용량 | `Bytes` | `maxModelBytes` |

**[자동화]** `no-explicit-any`, `ban-ts-comment`(설명 필수), `no-non-null-assertion`, `consistent-type-imports`, `switch-exhaustiveness-check`, `tsc --noEmit`

---

## 3. 레이어 구조와 Import 경계

### 3-1. 의존성 방향 [필수]

```text
app ──→ features ──→ scene ──→ domain
 │          └──────→ ui
 └────→ server ──→ domain, content
```

| 레이어 | import 가능 | 금지 |
|---|---|---|
| `app` | `features`, `server`, `ui`, `domain`, `lib` | `scene` 직접 사용 |
| `features` | `scene`, `domain`, `ui`, `lib` | **다른 feature**, `app`, `content`, `server`* |
| `scene` | `domain`, `lib`, three, R3F | `features`, `ui`, `server`, `next`, `zustand` |
| `server` | `domain`, `content`, `lib` | `features`, `scene`, `ui`, `app` |
| `ui` | `lib` | 그 외 모든 내부 레이어 |
| `domain` | `zod`, `domain` 내부 | 그 외 전부 |
| `lib` | 외부 패키지 | 모든 내부 레이어 |

\* 출시 단계의 `features/*/actions.ts`(`"use server"`)만 `server`를 import할 수 있습니다.

### 3-2. 경로 규칙

- **[필수]** **같은 레이어 안은 상대 경로, 다른 레이어는 `@/` 절대 경로**를 씁니다.
- **[필수]** 배럴 `index.ts`와 `export *`를 만들지 않습니다.
- **[필수]** `content` JSON은 `server/catalog.ts`와 `content/content.test.ts`에서만 읽습니다.
- **[필수]** 두 feature가 같은 코드를 필요로 하면 `scene`, `domain`, `ui` 중 성격에 맞는 곳으로 내립니다.

```ts
// 좋음: src/features/room-viewer/components/preset-switcher.tsx
import { Button } from "@/ui/button";
import { useViewerStore } from "../viewer-store";

// 나쁨
import { Button } from "../../../ui/button";
import { useEditorStore } from "@/features/room-editor/editor-store";
```

### 3-3. Feature 내부 규칙

- **[필수]** feature는 평평하게 유지하고, 하위 폴더는 `components/`만 둡니다.
- **[필수]** `app`은 feature의 진입 파일만 import합니다. `room-viewer`의 진입 파일은 두 개입니다.
  - `room-viewer.tsx`: Client Component
  - `url-state.ts`: 서버와 클라이언트가 함께 쓰는 순수 함수. `"use client"` 파일에서 내보낸 함수는 서버에서 호출할 수 없으므로 분리합니다.
- **[필수]** feature에서 `@react-three/fiber`를 import하는 파일은 `viewer-canvas.tsx`뿐입니다. mesh와 `useFrame`은 `scene`에 둡니다.
- **[필수]** `scene` 컴포넌트는 props와 콜백으로만 동작합니다. 스토어, URL, fetch를 알지 못합니다.

### 3-4. ESLint 설정

파트 B 발췌본에 `app` 규칙, `lib → ui` 차단, 상대 경로 우회 차단을 보완한 버전입니다. flat config에서는 같은 파일에 같은 규칙을 두 번 지정하면 **병합되지 않고 뒤의 것이 덮어쓰므로**, 레이어마다 블록 하나에 모두 적습니다.

```js
// eslint.config.mjs (발췌)
const LAYERS = "app|features|scene|server|ui|lib|domain";
const crossLayerRelative = {
  regex: `^(\\.\\./)+(${LAYERS})/`,
  message: "다른 레이어는 @/ 경로로 import하세요.",
};
const content = { regex: "(^|/)content/", message: "content는 server/catalog.ts에서만 읽습니다." };
const internal = (names) => ({ regex: `^@/(${names})/`, message: "레이어 경계 위반입니다." });
const packages = (names) => ({ regex: `^(${names})(/|$)`, message: "이 레이어에서 금지된 패키지입니다." });

const layer = (files, patterns, ignores = []) => ({
  files,
  ignores: ["**/*.test.ts", ...ignores],
  rules: { "no-restricted-imports": ["error", { patterns: [crossLayerRelative, ...patterns] }] },
});

export default [
  layer(["src/domain/**"], [
    { regex: "^(?!zod$|\\.|@/domain/)", message: "domain은 zod와 domain 내부만 import합니다." },
  ]),
  layer(["src/scene/**"], [
    internal("app|features|server|ui"), packages("next|zustand"), content,
  ]),
  layer(["src/features/**"], [
    internal("app|features|server"), content,
    { regex: "^(\\.\\./)+[a-z0-9-]+/", message: "다른 feature를 import할 수 없습니다." },
  ], ["src/features/*/actions.ts"]),
  layer(["src/server/**"], [internal("app|features|scene|ui")]),
  layer(["src/ui/**"], [internal("app|features|scene|server|domain"), content]),
  layer(["src/lib/**"], [internal(LAYERS), content]),
  layer(["src/app/**"], [
    internal("scene"), content,
    {
      regex: "^@/features/(?!room-viewer/(room-viewer|url-state)$)",
      message: "feature의 진입 파일만 import하세요.",
    },
  ]),
];
```

> `no-restricted-imports`는 동적 `import()`를 검사하지 않습니다. 동적 import는 4-2의 위치에서만 허용하고 리뷰에서 확인합니다.

**[자동화]** 위 설정, `no-restricted-syntax`(`ExportAllDeclaration`)

---

## 4. Next.js App Router 규칙

### 4-1. Server / Client 경계

- **[필수]** `page.tsx`와 `layout.tsx`는 Server Component로 유지합니다.
- **[필수]** `"use client"`는 **경계 진입점에만** 선언합니다. 현재 대상은 `room-viewer.tsx`와 `error.tsx`입니다. 그 아래로 import되는 `scene/`과 `components/`에는 붙이지 않습니다.
- **[필수]** 서버에서 클라이언트로는 `RoomBundle` 하나를 전달합니다. 함수, 클래스 인스턴스, three 객체는 넣지 않습니다.
- **[필수]** `RoomBundle`에는 해당 도면과 그 도면에서 쓰는 프리셋, 레이아웃, 에셋만 담습니다.

### 4-2. 3D 로딩 위치

- **[필수]** `dynamic(..., { ssr: false })`는 `room-viewer.tsx`에서 `viewer-canvas.tsx`를 불러올 때만 씁니다. Server Component에서는 `ssr: false`를 쓸 수 없습니다.

```tsx
// src/features/room-viewer/room-viewer.tsx
"use client";
import dynamic from "next/dynamic";
import { FloorplanSvg } from "./components/floorplan-svg";

const ViewerCanvas = dynamic(
  () => import("./viewer-canvas").then((m) => m.ViewerCanvas),
  { ssr: false, loading: () => <ViewerSkeleton /> },
);
```

### 4-3. params와 searchParams

- **[필수]** `params`와 `searchParams`는 `Promise`이므로 `await`합니다.
- **[필수]** 존재하지 않는 `floorplanId`는 `notFound()`, 잘못된 쿼리는 **항목별로** 기본값 폴백합니다. 쿼리 오류로 페이지를 깨뜨리지 않습니다.
- **[필수]** URL에서 받은 id를 파일 경로에 바로 붙이지 않습니다. `IdSchema`를 통과하고 카탈로그 목록에 있는 id만 조회합니다.

```ts
// src/features/room-viewer/url-state.ts
const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);

const QuerySchema = z.object({
  preset: z.preprocess(first, IdSchema.optional().catch(undefined)),
  time: z.preprocess(first, z.enum(["day", "night"]).catch("day")),
});

export function parseViewerQuery(
  raw: Record<string, string | string[] | undefined>,
  presetIds: readonly string[],
  defaultPresetId: string,
): ViewerQuery {
  const { preset, time } = QuerySchema.parse(raw); // 모든 필드에 catch가 있어 던지지 않음
  return { presetId: preset && presetIds.includes(preset) ? preset : defaultPresetId, time };
}
```

```tsx
// src/app/rooms/[floorplanId]/page.tsx
type Props = {
  params: Promise<{ floorplanId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function RoomPage({ params, searchParams }: Props) {
  const bundle = await getRoomBundle((await params).floorplanId);
  if (!bundle) notFound();

  const presetIds = bundle.presets.map((p) => p.id);
  const initial = parseViewerQuery(await searchParams, presetIds, bundle.defaultPresetId);
  return <RoomViewer bundle={bundle} initial={initial} />;
}
```

### 4-4. 메타데이터, 서버 코드, 환경변수

- **[필수]** `generateMetadata`는 페이지와 같은 `parseViewerQuery`를 써서 화면과 OG 정보를 일치시킵니다.
- **[필수]** `src/server/`의 모든 모듈은 첫 줄에 `import "server-only"`를 둡니다.
- **[권장]** `generateMetadata`와 `page`가 함께 쓰는 조회는 React `cache()`로 감쌉니다.
- **[필수]** `catalog.ts`가 런타임에 `fs`로 JSON을 읽으면 `next.config.ts`의 `outputFileTracingIncludes`에 `./content/**/*.json`을 추가합니다. 빠지면 로컬은 되고 서버리스 배포에서 실패할 수 있습니다.
- **[필수]** `NEXT_PUBLIC_` 접두사는 공개되어도 되는 값에만 씁니다. 비밀 키는 `src/server/`에서만 읽습니다.
- **[필수]** 환경변수를 추가하면 `.env.example`도 함께 갱신합니다.

### 4-5. 오류 처리

| 상황 | 처리 |
|---|---|
| 없는 도면 | `not-found.tsx` + 도면 목록 링크 |
| 예상하지 못한 렌더 오류 | `error.tsx` + 다시 시도 버튼 |
| WebGL 미지원 또는 복구 실패 | `floorplan-svg.tsx` 2D 도면 |
| 가구 GLB 1개 실패 | 해당 가구만 박스 폴백 |

**[자동화]** `eslint-config-next`, `url-state.test.ts`, `next build`

---

## 5. React Three Fiber / Three.js 규칙

### 5-1. 좌표계, 단위, 회전

- **[필수]** 1 unit = 1 m, Y-up입니다. 도면 `Vec2 = [x, z]`이며 +x는 동쪽, +z는 화면 아래입니다.
- **[필수]** `Vec2`의 두 번째 값은 **z**입니다. 구조 분해할 때 `[x, y]`로 쓰지 않습니다.
- **[필수]** 저장과 전달은 도(deg)로 합니다. 라디안 변환은 `src/domain/placement/rotation.ts`의 `degToRad`만 씁니다. `domain`은 three를 import할 수 없으므로 `scene`이 이 함수를 가져다 씁니다.
- **[필수]** 양의 회전은 three의 +Y 회전과 같으며, **위에서 볼 때 반시계 방향**입니다. 에셋 정면은 +Z이므로 정면 벡터는 `[sin θ, cos θ]`입니다. *(잠정)*

```ts
// src/domain/placement/rotation.ts
export const degToRad = (deg: number): number => (deg * Math.PI) / 180;

/** three의 rotation.y와 같은 방향. [x, z], 미터 */
export function rotateVec2([x, z]: Vec2, deg: number): Vec2 {
  const rad = degToRad(deg);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [x * cos + z * sin, -x * sin + z * cos];
}
```

부호가 어긋나면 충돌 판정과 화면이 조용히 달라집니다. `rotateVec2([0, 1], 90) ≈ [1, 0]` 테스트를 반드시 둡니다.

### 5-2. useFrame

- **[필수]** `useFrame` 안에서 `setState`, 스토어 쓰기, 객체·배열·클로저 생성을 하지 않습니다.
- **[필수]** 임시 벡터는 모듈 스코프에서 재사용합니다. 프레임을 넘겨 보존할 값은 컴포넌트별 `useRef`에 둡니다.
- **[필수]** `delta`는 `MAX_FRAME_DELTA_S`(1/30) *(잠정)* 로 제한합니다. demand 모드에서는 유휴 상태 이후 첫 delta가 매우 클 수 있습니다.
- **[필수]** 감쇠는 프레임레이트에 독립적인 `MathUtils.damp`를 씁니다. 고정 비율 `lerp(a, b, 0.1)`은 금지합니다.
- **[권장]** 상태 전환이 필요하면 임계값을 넘는 순간에만 콜백을 호출합니다.

### 5-3. frameloop="demand"와 invalidate

- **[필수]** `Canvas`는 `frameloop="demand"`를 유지합니다. `"always"`로 바꿔 문제를 해결하지 않습니다.
- **[필수]** ref로 three 객체를 직접 바꾸면 `invalidate()`를 호출합니다. JSX props 변경은 R3F가 처리합니다.
- **[필수]** 애니메이션은 **수렴 전까지만** `invalidate()`하고, 수렴하면 목표값으로 고정한 뒤 멈춥니다.

```tsx
// 좋음
export function SlidingItem({ targetX, children }: SlidingItemProps) {
  const ref = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);

  // targetX는 useFrame에서만 쓰여 JSX props가 바뀌지 않으므로 직접 깨운다
  useEffect(() => invalidate(), [targetX, invalidate]);

  useFrame((state, delta) => {
    const group = ref.current;
    if (!group || group.position.x === targetX) return;
    const dt = Math.min(delta, MAX_FRAME_DELTA_S);
    const next = MathUtils.damp(group.position.x, targetX, MOVE_DAMPING, dt);
    const isSettled = Math.abs(next - targetX) < SETTLE_EPSILON;
    group.position.x = isSettled ? targetX : next;
    if (!isSettled) state.invalidate();
  });

  return <group ref={ref}>{children}</group>;
}

// 나쁨: 매 프레임 할당 + 리렌더
useFrame(() => {
  const target = new Vector3(targetX, 0, 0);
  setPosition(position.clone().lerp(target, 0.1));
});
```

### 5-4. 벽 생성과 Cutaway

- **[필수]** 코너(마이터), 외벽 판정, 법선 계산은 `domain/floorplan/`에서 합니다. `wall-geometry.ts`는 결과를 `BufferGeometry`로 바꾸기만 합니다.
- **[필수]** 문은 외곽선을 파내고, 창문은 `Shape.holes`로 처리합니다. 바닥에 닿는 문을 hole로 만들면 외곽선과 변이 겹쳐 삼각분할이 깨질 수 있습니다.
- **[필수]** CSG 라이브러리를 추가하지 않습니다.
- **[필수]** Cutaway는 숨김과 표시 임계값을 분리한 히스테리시스를 씁니다. 판정 상태는 ref에 두고, 바뀔 때만 적용합니다.

```ts
if (!isHidden.current && facing > CUTAWAY_HIDE_DOT) isHidden.current = true;
else if (isHidden.current && facing < CUTAWAY_SHOW_DOT) isHidden.current = false;
// CUTAWAY_SHOW_DOT < CUTAWAY_HIDE_DOT 이어야 경계에서 깜빡이지 않는다
```

### 5-5. 리소스 소유권과 dispose

**원칙 [필수]: 만든 쪽이 해제하고, 빌린 쪽은 해제하지 않습니다.**

| 리소스 | 소유자 | 해제 |
|---|---|---|
| JSX로 선언한 geometry, material | R3F | 자동 |
| `useMemo`로 만든 geometry, texture | 해당 컴포넌트 | `useEffect` cleanup에서 `dispose()` |
| `useGLTF`의 geometry, material, texture | 로더 캐시 | **개별 dispose 금지** |
| `scene/materials/`의 공유 머티리얼 | 모듈 | **dispose 금지** |
| 페이드용으로 clone한 material | clone한 컴포넌트 | material만 해제, 텍스처는 공유이므로 제외 |

```tsx
const geometry = useMemo(() => buildWallGeometry(wall), [wall]);
useEffect(() => () => geometry.dispose(), [geometry]);

return <mesh geometry={geometry} material={wallMaterial} dispose={null} />;
```

### 5-6. GLB 로딩

- **[필수]** 모든 GLB는 `useGLTF`로 읽습니다. `GLTFLoader`를 직접 만들지 않습니다.
- **[필수]** 가구마다 `ErrorBoundary`와 `Suspense`를 **둘 다** 둡니다. Suspense는 로딩만 처리하고 실패는 잡지 못합니다.
- **[필수]** 박스 폴백은 메타데이터의 실제 크기를 사용해 로딩 전후 배치가 달라지지 않게 합니다.
- **[필수]** 같은 GLB를 여러 번 배치할 때는 drei `<Clone>`을 씁니다. 하나의 `scene` 객체를 두 곳에 마운트하면 마지막 위치에만 나타납니다.
- **[필수]** 캐시된 원본의 transform과 material을 변경하지 않습니다.
- **[권장]** 현재 프리셋을 먼저 로드하고, 다른 프리셋은 첫 화면 표시 이후나 버튼 hover/focus 때 `useGLTF.preload`합니다.
- **[권장]** 실패한 로드를 재시도할 때는 `useGLTF.clear(src)`를 먼저 호출합니다.

```tsx
<group position={[x, elevation, z]} rotation-y={degToRad(rotationDeg)}>
  <ModelErrorBoundary fallback={<BoxFallback size={asset.size} />}>
    <Suspense fallback={<BoxFallback size={asset.size} />}>
      <FurnitureModel src={asset.src} />
    </Suspense>
  </ModelErrorBoundary>
</group>
```

### 5-7. 머티리얼

- **[필수]** 벽, 바닥, 천장, 폴백 머티리얼은 `scene/materials/`의 공유 인스턴스를 씁니다.
- **[필수]** 개별 투명도처럼 인스턴스별 변화가 필요할 때만 clone하고, 효과가 끝나면 공유 머티리얼로 되돌립니다.
- **[권장]** `transparent`는 페이드 중에만 켭니다. 상시 투명은 정렬 오류와 오버드로우를 만듭니다.

### 5-8. 포인터와 raycast

- **[필수]** 이벤트 핸들러는 가구의 **단순 히트 박스**에만 붙입니다. R3F는 핸들러가 있는 객체와 그 자손을 검사하므로, GLB를 감싼 group에 붙이면 모든 삼각형이 검사 대상이 됩니다.
- **[필수]** 벽, 바닥, 조명, 치수 배지에는 핸들러를 붙이지 않습니다. 핸들러가 있는 group 안의 장식 mesh는 `raycast={() => null}`로 제외합니다.
- **[필수]** `visible={false}`로 raycast가 제외된다고 가정하지 않습니다. three의 Raycaster는 `visible`을 검사하지 않습니다.
- **[권장]** 카메라 드래그가 선택으로 처리되지 않도록 `event.delta`로 이동량을 확인합니다.

### 5-9. StrictMode와 context lost

- **[필수]** `reactStrictMode`를 끄지 않습니다. 모든 effect는 `설정 → 해제 → 설정`을 반복해도 같은 결과여야 합니다.
- **[필수]** 렌더 중에 구독, 타이머, 씬 변경을 하지 않습니다.
- **[필수]** `webglcontextlost`와 `webglcontextrestored`를 구독하고 cleanup에서 해제합니다.

| 시점 | 동작 |
|---|---|
| lost | "3D 화면을 복구하는 중" 오버레이 |
| restored | 오버레이 제거 + `invalidate()` |
| 3초 *(잠정)* 내 미복구 | 2D 도면과 "다시 불러오기" 버튼(`Canvas`의 key 변경) |

### 5-10. 상수 위치

- **[필수]** 의미 있는 숫자는 이름을 붙입니다. `0`, `1`, `2`, `0.5`처럼 문맥이 명확한 산술은 예외입니다.
- **[필수]** 상수는 사용하는 파일 상단에 두고, 두 파일 이상이 쓰면 해당 폴더의 `constants.ts`로 올립니다. 전역 상수 파일은 만들지 않습니다.
- **[필수]** 시간대별 조명값은 `scene/lighting/`에, 도면별 값은 `content/`에 둡니다.

### 5-11. 성능 예산 *(잠정)*

| 항목 | 모바일 | 데스크톱 |
|---|---|---|
| 드로우콜 | ≤ 150 | ≤ 250 |
| 삼각형 | ≤ 150k | ≤ 300k |
| 가구 1개 삼각형 | ≤ 10k | 동일 |
| 텍스처 GPU 메모리 | ≤ 64MB | ≤ 128MB |
| DPR | `[1, 1.5]` | `[1, 2]` |
| 섀도맵 | 1024², 그림자 광원 1개 | 2048², 1개 |
| 카메라 조작 중 | ≥ 30fps | ≥ 60fps |
| 유휴 상태 | 렌더 프레임 0 | 동일 |

- 드로우콜과 삼각형은 `gl.info.render`로 측정합니다.
- 512² RGBA 텍스처는 밉맵을 포함해 약 1.4MB를 씁니다. **WebP는 다운로드 크기만 줄이고 GPU 메모리는 줄이지 않습니다.**

**[자동화]**

```js
"no-restricted-syntax": ["error",
  { selector: "CallExpression[callee.name='useFrame'] NewExpression",
    message: "useFrame 안에서 객체를 생성하지 마세요." },
  { selector: "CallExpression[callee.name='useFrame'] CallExpression[callee.name=/^set[A-Z]/]",
    message: "useFrame 안에서 setState를 호출하지 마세요." },
]
```

그 외 `react-hooks/rules-of-hooks`, `react-hooks/exhaustive-deps`, `rotation.test.ts`, `wall-geometry.test.ts`로 검사합니다.

---

## 6. domain 순수 함수 규칙

- **[필수]** 같은 입력에는 같은 출력을 냅니다. `Date.now()`, `Math.random()`, 전역 상태, I/O, `console`을 쓰지 않습니다.
- **[필수]** 입력을 변경하지 않습니다. 배열과 튜플 매개변수는 `readonly`로 받습니다.
- **[필수]** 결과 순서도 결정적이어야 합니다. 입력 배열 순서를 따르거나 id로 정렬합니다.
- **[필수]** 예상 가능한 문제는 예외 대신 `ValidationIssue[]`로 반환합니다. 예외는 호출자의 계약 위반에만 씁니다.
- **[필수]** 계산된 실수는 `===`로 비교하지 않고 허용 오차 상수를 씁니다.
- **[필수]** `domain`은 숫자와 일반 객체만 반환합니다. `BufferGeometry` 변환은 `scene`이 맡습니다.

```ts
// src/domain/floorplan/tolerance.ts (잠정)
export const LENGTH_EPSILON = 1e-4; // 0.1mm, 미터
export const ANGLE_EPSILON_DEG = 0.01;

export const nearlyEqual = (a: number, b: number, eps = LENGTH_EPSILON): boolean =>
  Math.abs(a - b) <= eps;
```

```ts
// 좋음
export function polygonArea(points: readonly Vec2[]): number { /* ... */ }

// 나쁨: 입력 변경 + three 의존
export function buildRoom(points: Vec2[]): THREE.Mesh { points.reverse(); /* ... */ }
```

**테스트 필수 대상**

| 영역 | 최소 케이스 |
|---|---|
| 마이터 코너 | 90°, 예각, 둔각, 일직선, 두께가 다른 벽 |
| 외벽·법선 | 시계/반시계 입력, 오목한 방 |
| 면적 | 직사각형, L자형 |
| 개구부 | 벽 끝에 접함, 벽 범위 초과, 서로 겹침 |
| mount 해석 | 바닥, 벽, 4방향 회전 |
| 충돌·간격 | 떨어짐, 맞닿음, 겹침, 회전된 footprint |

맞닿은 상태(거리 0)는 충돌이 아닙니다.

**[자동화]** 3장의 import 제한, `no-restricted-globals`(`window`, `document`), `no-restricted-properties`(`Math.random`, `Date.now`), 커버리지 기준(12장)

---

## 7. 상태 관리 규칙 (Zustand)

### 7-1. 스토어 생성과 구독

- **[필수]** 스토어는 `createStore`로 **마운트마다** 만들어 Context로 전달합니다. 모듈 전역 `create()`는 서버 요청이나 방 사이에 상태가 섞일 수 있어 금지합니다.
- **[필수]** 컴포넌트는 필요한 값만 selector로 구독합니다. 객체를 새로 만드는 selector에는 `useShallow`를 씁니다.
- **[필수]** `floorplanId`가 바뀌면 `key={floorplanId}`로 뷰어를 새로 마운트합니다.

```tsx
const [store] = useState(() => createViewerStore(initial));

// 좋음
const presetId = useViewerStore((s) => s.presetId);

// 나쁨: 모든 변경에 리렌더
const state = useViewerStore((s) => s);
```

### 7-2. 값의 위치

| 값 | 위치 |
|---|---|
| 프리셋, 뷰 모드, 시간대, 선택한 가구 | 스토어 |
| 카메라 위치, 애니메이션 진행도, Cutaway 판정 | `useRef` |
| 시트 열림처럼 한 컴포넌트만 쓰는 값 | `useState` |
| 선택한 가구 정보, 면적, 현재 레이아웃 | 저장하지 않고 계산 |
| `RoomBundle` | props 또는 Context (변하지 않으므로 스토어에 넣지 않음) |

- **[필수]** 다른 상태로 계산할 수 있는 값은 저장하지 않습니다.
- **[필수]** 상태 변경은 `selectPreset`처럼 의도를 드러내는 액션으로 합니다. 프리셋 전환 시 선택 해제 같은 연쇄 변경은 한 번의 `set`으로 처리합니다.

### 7-3. 3D 루프와 스토어

- **[필수]** 프레임 루프에서 최신 스토어 값이 필요하면 구독 대신 `getState()`로 읽습니다.
- **[필수]** `scene`은 `zustand`를 모르므로 `features`가 getter를 props로 넘깁니다.

```tsx
// features/room-viewer/viewer-canvas.tsx
const getSelectedId = useCallback(() => store.getState().selectedItemId, [store]);
<SelectionOutline getSelectedId={getSelectedId} />

// scene: useFrame 안에서 getSelectedId() 호출
```

값이 드물게 바뀌면 getter 대신 일반 props를 씁니다. getter 방식은 값 변경만으로 프레임이 그려지지 않으므로 `invalidate()`가 별도로 필요합니다.

### 7-4. URL 동기화

- **[필수]** 초기값은 `URL → 서버 파싱 → 스토어`, 이후에는 `스토어 → URL` **단방향**으로 흐릅니다.
- **[필수]** `window.history.replaceState`를 사용합니다. `router.replace`는 서버 렌더를 다시 요청하고, `pushState`는 프리셋을 바꿀 때마다 뒤로 가기 기록을 쌓습니다.
- **[필수]** 동기화 구독은 `room-viewer.tsx` 한 곳에만 둡니다.
- **[필수]** 공유할 가치가 있는 값만 URL에 넣습니다. 카메라 좌표와 패널 열림 상태는 제외합니다.
- **[필수]** 관련 없는 쿼리(`utm_*` 등)는 보존합니다.

```ts
useEffect(() => store.subscribe((state, prev) => {
  if (state.presetId === prev.presetId && state.time === prev.time) return;
  const url = new URL(window.location.href);
  url.searchParams.set("preset", state.presetId);
  url.searchParams.set("time", state.time);
  window.history.replaceState(null, "", url);
}), [store]);
```

**[자동화]** `no-restricted-imports`로 `zustand`의 `create` 차단(3장의 `features` 블록에 `paths`로 추가), `url-state.test.ts` 왕복 테스트

---

## 8. 데이터(content) 및 스키마 규칙

### 8-1. 파일 규칙

- **[필수]** JSON 파일명은 내부 `id`와 같아야 합니다. 레이아웃은 `layouts/{floorplanId}/{presetId}.json`이며 경로와 내부 참조가 일치해야 합니다.
- **[필수]** 모든 JSON에 `schemaVersion`을 둡니다. 호환되지 않는 변경은 버전을 올리고 **같은 PR에서 전체 JSON을 이전**합니다. 저장된 사용자 데이터가 생기기 전에는 구버전 호환 코드를 만들지 않습니다.
- **[필수]** 객체 스키마는 `z.strictObject`를 써서 오타 필드를 오류로 처리합니다.
- **[필수]** 파생값(면적, 외벽 여부, 법선)은 JSON에 넣지 않습니다.
- **[필수]** 공개된 id는 URL의 일부이므로 바꾸지 않습니다.
- **[권장]** 좌표는 소수점 3자리(1mm)까지만 씁니다.

### 8-2. 형태 검증과 의미 검증

| 구분 | 위치 | 예 | 실행 시점 |
|---|---|---|---|
| 형태 | `domain/schema/` (Zod) | 필수 필드, 양수, enum | 로드 시 + 테스트 |
| 의미 | `domain/validation/` | 문이 벽 안에 있는가, 가구가 겹치는가 | 테스트 |

- **[필수]** 여러 파일이나 기하 계산이 필요한 검사를 Zod `refine`에 넣지 않습니다.
- **[필수]** 이슈는 `error`와 `warning`으로 구분합니다. `error`는 테스트를 실패시킵니다.

### 8-3. content.test.ts 검증 항목 [필수]

1. 모든 JSON이 스키마를 통과합니다.
2. 파일명과 id가 일치하고 중복이 없습니다.
3. 참조가 유효합니다: layout → floorplan, preset, asset / opening → wall / item → wall
4. 도면과 프리셋의 모든 조합에 레이아웃이 있습니다.
5. 방 외곽이 닫혀 있고, 개구부가 벽 범위 안에 있으며 서로 겹치지 않습니다.
6. 가구가 방 안에 있고, 서로 충돌하거나 문을 막지 않습니다.
7. 에셋의 GLB 파일이 존재하고 용량 한도를 지킵니다.
8. 라이선스 필수 필드가 채워져 있습니다.

`server/catalog.ts`는 `server-only` 때문에 Vitest에서 바로 import할 수 없습니다. 이 테스트는 JSON을 직접 읽습니다.

### 8-4. 추가 절차 체크리스트

**새 도면**
- [ ] `content/floorplans/{id}.json`을 미터 단위로 작성했다
- [ ] 모든 프리셋의 `content/layouts/{id}/{presetId}.json`을 추가했다
- [ ] 2D 도면(SVG)과 3D의 방향, 문 위치가 원본 도면과 같다
- [ ] 출처 도면의 사용 권한을 확인했다

**새 프리셋**
- [ ] `content/presets/{id}.json`을 작성했다
- [ ] 모든 도면의 레이아웃을 추가했다
- [ ] 프리셋별 GLB 총용량이 한도 이내다
- [ ] OG 이미지를 생성했다

**새 가구**
- [ ] 라이선스를 원본 페이지에서 직접 확인했다
- [ ] 원본을 `assets-raw/{id}.glb`에 넣고 백업했다
- [ ] `optimize-models`를 실행했다
- [ ] `content/assets/{id}.json`에 크기와 라이선스를 기록했다
- [ ] 뷰어에서 정면, 크기, 바닥 접촉, 재질 톤을 확인했다

**[자동화]** `content/content.test.ts`

---

## 9. GLB 에셋 및 라이선스 규칙

### 9-1. 원본과 최적화 파이프라인

- **[필수]** 원본은 `assets-raw/`에 두고 커밋하지 않습니다. 출처에서 사라질 수 있으므로 별도 저장소에 백업합니다.
- **[필수]** `public/models/`의 파일은 스크립트로만 생성합니다. 수동으로 편집하거나 복사하지 않습니다.
- **[필수]** 처리 순서는 다음과 같습니다.

```text
1. 검사      원본 크기, 삼각형, 텍스처 확인
2. 정규화    스케일(m), 정면(+Z), 피벗(바닥 중심), 재질 톤
3. 정리      dedup → flatten → join → weld
4. 단순화    simplify (삼각형 예산 초과 시에만)
5. 제거      prune (미사용 노드, 재질, 텍스처)
6. 텍스처    512px 이하 리사이즈 → WebP
7. 압축      Meshopt (항상 마지막)
8. 검증      크기 ±2%, 용량, 삼각형
9. 출력      내용 해시를 붙여 저장
```

### 9-2. 모델 기준

| 항목 | 기준 |
|---|---|
| 스케일 | 1 unit = 1 m. 런타임 `scale` 보정 금지 |
| 피벗 | 바닥 중심, 최저점 y = 0. 벽걸이는 뒷면 중심 *(잠정)* |
| 정면 | +Z |
| 크기 | 메타데이터의 가로·높이·깊이 대비 축별 ±2% |
| 텍스처 | 기본 512px, 최대 1024px(승인 필요) |
| 가구 1개 용량 | ≤ 300KB *(잠정)* |
| 프리셋 총합 | ≤ 2.5MB *(잠정)* |
| `public/models/` 전체 | 5MB 안팎 |
| 포함 금지 | 카메라, 조명, 미사용 애니메이션 |

### 9-3. 파일명과 캐시

- **[필수]** 파일명은 `{id}.{hash}.glb`입니다(예: `desk-120.a1b2c3.glb`).
- **[필수]** `/models/*`에는 `public, max-age=31536000, immutable`을 설정합니다. 같은 파일명으로 내용을 바꾸지 않습니다.
- **[필수]** 새 해시 파일을 추가하면 이전 파일을 같은 PR에서 삭제합니다.

### 9-4. 라이선스

- **[필수]** CC0를 우선하고, CC-BY는 대체할 에셋이 없을 때만 씁니다. NC, ND, SA, 출처 불명은 사용하지 않습니다.
- **[필수]** 사이트 전체 설명이 아니라 **개별 모델 페이지**의 라이선스를 확인합니다.
- **[필수]** 실제 브랜드의 로고나 식별 가능한 제품명이 있으면 제거하거나 사용하지 않습니다.

```ts
const licenseBase = {
  author: z.string().min(1),
  sourceUrl: z.url(),
  verifiedAt: z.iso.date(),          // 라이선스를 확인한 날짜
};

export const LicenseSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("CC0-1.0"), ...licenseBase }),
  z.strictObject({
    type: z.literal("CC-BY-4.0"),
    ...licenseBase,
    title: z.string().min(1),
    licenseUrl: z.url(),
    modifications: z.string().min(1), // 예: "텍스처 축소, 재질 조정"
  }),
]);
```

- **[필수]** `/credits`는 에셋 메타데이터에서 자동 생성합니다. 수기 목록을 관리하지 않습니다.
- **[필수]** CC-BY 항목에는 작품명, 저작자, 출처 링크, 라이선스 링크, 변경 사항을 표시합니다.
- **[권장]** CC0 에셋도 `/credits`에 표기합니다.

### 9-5. 스타일 통일

- **[권장]** 가구는 가능한 한 한 제작자나 한 컬렉션에서 가져옵니다.
- **[필수]** 재질 차이는 런타임이 아니라 정규화 단계에서 맞춥니다. 금속 외 재질은 `metalness = 0`, `roughness ≥ 0.6` *(잠정)* 입니다.
- **[필수]** 새 가구는 기존 가구와 한 화면에 놓은 스크린샷을 PR에 첨부합니다.

**[자동화]** `optimize-models.mjs`의 검증 실패 시 종료 코드 1, `content.test.ts`의 용량·파일·라이선스 검사

---

## 10. 네이밍 컨벤션

| 대상 | 규칙 | 예 |
|---|---|---|
| 파일, 폴더 | `kebab-case` | `wall-geometry.ts` |
| 컴포넌트 | `PascalCase`, 파일명과 대응 | `room-shell.tsx` → `RoomShell` |
| 훅 | `use` + 동작, 파일은 `use-` | `use-wall-cutaway.ts` → `useWallCutaway` |
| 타입, 인터페이스 | `PascalCase`, `I`/`T` 접두사 금지 | `PlacedItem` |
| Props | `{컴포넌트}Props` | `FurnitureItemProps` |
| Zod 스키마 | `{타입}Schema` | `FloorplanSchema` |
| 모듈 상수 | `UPPER_SNAKE_CASE` | `MAX_FRAME_DELTA_S` |
| 불리언 | `is`, `has`, `can`, `should` | `isExterior`, `hasWindow` |
| 이벤트 prop / 구현 | `on~` / `handle~` | `onSelect` / `handleSelect` |
| 변환 함수 | `to~`, `resolve~`, `build~` | `buildWallGeometry` |
| 스토어 액션 | 동사 + 목적어 | `selectPreset` |
| 에셋 ID | `{종류}-{특징 또는 cm}` | `desk-120`, `sofa-2seat` |
| 도면 ID | `{유형}-{평수}py` | `studio-6py` |
| 단위 테스트 / e2e | `{대상}.test.ts` / `{기능}.spec.ts` | `url-state.test.ts` |

- **[필수]** `export default`는 Next.js 규약 파일과 설정 파일에만 쓰고, 나머지는 named export를 씁니다.
- **[필수]** `data`, `info`, `temp`, `utils`, `helpers`처럼 뜻이 없는 이름과 파일명을 쓰지 않습니다.

**언어 기준 [필수]**

| 영어 | 한국어 |
|---|---|
| 코드 식별자, 파일명, id, 커밋 type/scope | 주석, UI 문구, 문서, 커밋 제목, 테스트 설명, 개발자용 오류 메시지 |

도메인 용어는 `floorplan`(도면), `wall`(벽), `opening`(개구부), `room`(방), `layout`(배치), `preset`(프리셋)으로 통일합니다.

**[자동화]** `@typescript-eslint/naming-convention`, `import/no-default-export`(규약 파일 제외)

---

## 11. UI / Tailwind / 접근성 규칙

### 11-1. Tailwind

- **[필수]** 색, 글꼴, 반경, 그림자는 `globals.css`의 토큰을 씁니다. 컴포넌트에 hex 값을 직접 쓰지 않습니다.
- **[필수]** 토큰은 색 이름이 아니라 역할로 짓습니다(`surface`, `ink`, `accent`).
- **[필수]** `bg-${color}` 같은 동적 클래스 조합을 쓰지 않습니다. 빌드 시 감지되지 않습니다. 완성된 클래스명을 객체로 매핑합니다.
- **[권장]** 임의값(`w-[37px]`)은 피하고, 반복되는 스타일은 `@apply`가 아니라 `ui/` 컴포넌트로 추출합니다.
- **[필수]** 3D 색상은 `scene/materials/`에서 관리합니다. CSS 토큰과 값을 맞춰야 하면 양쪽에 주석으로 표시합니다.

```tsx
// 좋음
const toneClass = { active: "bg-accent text-white", idle: "bg-surface text-ink" } as const;
<button className={toneClass[isActive ? "active" : "idle"]} />
```

### 11-2. 3D 위 오버레이

- **[필수]** UI는 `Canvas` 밖의 DOM으로 만듭니다. drei `<Html>`은 3D 위치를 따라가는 `scene/annotations/`에서만 씁니다.
- **[필수]** 오버레이 컨테이너는 `pointer-events-none`, 실제 컨트롤은 `pointer-events-auto`로 둡니다.
- **[필수]** 전체 높이는 `100vh` 대신 `100dvh`를 쓰고 `env(safe-area-inset-*)`를 반영합니다.
- **[권장]** 3D 위의 `backdrop-blur`는 저사양 모바일에서 비용이 크므로 반투명 단색을 우선합니다.

### 11-3. 접근성

- **[필수]** 모든 기능은 키보드로 쓸 수 있어야 합니다. 3D 가구 선택은 **DOM 가구 목록**으로도 제공합니다.
- **[필수]** `div onClick` 대신 `button`과 `a`를 씁니다. 프리셋 선택은 라디오 그룹 의미를 갖습니다.
- **[필수]** 포커스 표시를 제거하지 않습니다. 시트를 닫으면 열었던 버튼으로 포커스를 돌려줍니다. `Esc`는 시트와 선택을 닫습니다.
- **[필수]** 아이콘 버튼에는 `aria-label`을, 캔버스 영역에는 현재 도면과 프리셋을 설명하는 레이블을 둡니다.
- **[필수]** 프리셋 변경 완료는 `aria-live="polite"`로 한 번만 알립니다.
- **[필수]** 터치 영역은 44×44px 이상, 본문 텍스트 대비는 4.5:1 이상입니다.
- **[필수]** `prefers-reduced-motion`이면 카메라 이동과 가구 등장·퇴장을 즉시 적용합니다. 사용자가 직접 하는 카메라 조작은 유지합니다. 설정은 `features`가 읽어 `scene`에 props로 넘깁니다.

### 11-4. 로딩과 폴백

1. 서버 HTML로 제목, 프리셋 이름, 2D 도면을 먼저 표시합니다.
2. 방 구조(벽, 바닥)는 GLB를 기다리지 않고 표시합니다.
3. 가구는 박스 폴백에서 준비되는 순서대로 교체합니다.
4. 프리셋을 전환하는 동안 전체 화면 스피너를 띄우지 않습니다.

**[자동화]** `eslint-plugin-jsx-a11y`, `prettier-plugin-tailwindcss`

---

## 12. 테스트 규칙

### 12-1. 범위

| 종류 | 대상 | 기준 |
|---|---|---|
| Vitest 단위 | `domain/**` | **필수**, 라인 90% / 브랜치 85% |
| Vitest 단위 | `wall-geometry.ts`, `url-state.ts` | **필수**, 라인 90% |
| Vitest 데이터 | `content/**` | **필수**, 전체 파일 |
| Playwright | 핵심 사용자 흐름 | **필수**, 아래 목록 |
| 실기기 수동 | iOS Safari, Android Chrome | 3D·에셋 변경 PR과 배포 전 |

전체 커버리지 목표는 두지 않습니다. R3F 컴포넌트의 JSX 구조는 단위 테스트하지 않습니다.

### 12-2. 작성 규칙

- **[필수]** 버그 수정 PR에는 수정 전에 실패하는 테스트를 포함합니다. 자동 재현이 어려우면 수동 절차를 PR에 적습니다.
- **[필수]** 실수 비교는 `toBeCloseTo`를 씁니다.
- **[필수]** 테스트 이름은 기대 동작을 한국어로 적습니다.
- **[필수]** 지오메트리는 스냅샷 대신 경계 상자, 면적, 법선 방향, `NaN` 없음을 검증합니다.
- **[필수]** `.only`를 커밋하지 않습니다. `.skip`에는 이슈 번호를 적습니다.

```ts
it("창문이 있는 벽의 앞면 면적은 창문 면적만큼 줄어든다", () => {
  expect(frontFaceArea(buildWallGeometry(wallWithWindow))).toBeCloseTo(10 - 1.2, 4);
});
```

### 12-3. Playwright 범위

1. 기본 URL에서 캔버스가 나타나고 콘솔 오류가 없습니다.
2. 프리셋을 바꾸면 URL과 가구 목록이 바뀝니다.
3. 공유 URL로 접속하면 같은 상태가 복원됩니다.
4. 잘못된 쿼리는 기본값으로 열리고, 없는 도면은 404를 표시합니다.
5. GLB 요청 하나를 차단해도 나머지 화면이 동작합니다.
6. 키보드만으로 프리셋 전환과 가구 선택이 가능합니다.

- **[필수]** `waitForTimeout` 대신 DOM 상태를 기다립니다.
- **[권장]** GPU 환경마다 결과가 달라지는 3D 픽셀 비교는 CI에서 하지 않습니다.

### 12-4. 실기기 체크리스트 (iOS Safari)

Playwright의 WebKit은 실제 iOS의 메모리 제한을 재현하지 못하므로 이 항목을 대신할 수 없습니다.

- [ ] 프리셋을 **20회 연속 전환**해도 새로고침, 검은 화면, context lost가 없다
- [ ] 같은 동작에서 `gl.info.memory`의 geometry와 texture 수가 계속 늘지 않는다
- [ ] 백그라운드로 1분 보낸 뒤 돌아와도 화면이 정상이다
- [ ] 가로·세로 회전 후 비율과 오버레이가 정상이다
- [ ] 한 손가락 회전, 두 손가락 확대가 페이지 스크롤과 충돌하지 않는다
- [ ] 주소창과 홈 인디케이터가 컨트롤을 가리지 않는다
- [ ] 저전력 모드에서도 조작할 수 있다
- [ ] 3분 사용 후 과도한 발열이 없고, 유휴 상태에서 렌더링이 멈춘다

**[자동화]** Vitest `coverage.thresholds`(경로별), `no-only-tests`, Playwright `forbidOnly`

---

## 13. 주석·문서화 규칙

- **[필수]** 주석은 한국어로, **왜** 그렇게 했는지 적습니다. 코드가 이미 말하는 내용은 쓰지 않습니다.
- **[필수]** 좌표나 회전을 다루는 `export` 함수에는 축 순서, 단위, 기준점을 JSDoc으로 적습니다.
- **[필수]** 외부 버그 우회 코드에는 이슈 링크와 제거 조건을 적습니다.
- **[필수]** 주석 처리된 코드를 커밋하지 않습니다.

```ts
// 좋음
// 유휴 상태 이후 첫 delta가 수 초일 수 있어 가구가 순간이동하는 것을 막는다
const dt = Math.min(delta, MAX_FRAME_DELTA_S);

/** 벽 시작점 기준 거리로 월드 좌표를 구한다. @returns [x, z], 미터 */

// 나쁨
// delta와 상수 중 작은 값을 구한다
```

**문서 역할**

| 문서 | 내용 |
|---|---|
| `README.md` | 설치, 실행, 주요 명령 |
| `ARCHITECTURE.md` | 레이어 규칙, 좌표계, 기술 결정과 이유 |
| 이 문서 | 코드 작성·리뷰 규칙 |
| `docs/` | 기획, 리서치, 정책 |

- **[필수]** 같은 내용을 두 문서에 복사하지 않고 링크합니다.
- **[필수]** 레이어, 좌표계, 스키마를 바꾸는 PR은 `ARCHITECTURE.md`도 함께 갱신합니다.
- **[필수]** TODO는 `// TODO(#이슈번호): 할 일 — 완료 조건` 형식만 허용합니다.

**[자동화]** `no-warning-comments` 또는 CI grep으로 이슈 번호 없는 TODO 검사

---

## 14. Git 규칙

### 14-1. 브랜치와 커밋

- **[필수]** `main`은 항상 배포 가능한 상태를 유지하고 직접 push하지 않습니다.
- **[필수]** 짧게 유지되는 작업 브랜치를 만들고 **squash merge**합니다. `develop` 브랜치는 두지 않습니다.
- **[필수]** 브랜치 이름은 `{type}/{설명}`입니다(예: `feat/preset-switcher`).
- **[필수]** 커밋과 PR 제목은 Conventional Commits를 따릅니다.

```text
{type}({scope}): {한국어 제목}

feat(room-viewer): 프리셋 전환 시 가구 등장 애니메이션 추가
fix(domain): 예각 코너에서 마이터 길이가 발산하는 문제 수정
content(presets): 홈카페 프리셋 추가
```

- **type**: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `content`, `chore`, `ci`
- **scope**

| 영역 | scope |
|---|---|
| `src/` | `app`, `room-viewer`(feature 이름), `scene`, `domain`, `server`, `ui`, `lib` |
| `content/` | `floorplans`, `presets`, `layouts`, `assets` |
| 그 외 | `scripts`, `e2e`, `docs`, `config`, `deps` |

### 14-2. PR

- **[권장]** 하나의 목적만 다루고, 생성 파일과 JSON을 제외해 400줄 이내로 유지합니다.
- **[필수]** 리팩터링과 동작 변경을 같은 PR에 섞지 않습니다.

**PR 체크리스트**
- [ ] 변경 이유와 확인 방법을 적었다
- [ ] `npm run check`가 통과했다
- [ ] 화면 변경이면 전후 스크린샷이나 영상을 첨부했다
- [ ] 3D·에셋 변경이면 드로우콜, 삼각형, 용량을 적었다
- [ ] 새 에셋이면 라이선스 출처를 적었다
- [ ] 필요한 문서를 갱신했다

### 14-3. 커밋 전 검사와 대용량 파일

```jsonc
"scripts": {
  "lint": "eslint . --max-warnings 0 --report-unused-disable-directives",
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "check": "npm run lint && npm run typecheck && npm run test"
}
```

- **[필수]** push 전에 `check`를 실행합니다. 최종 강제는 로컬 hook이 아니라 **CI**가 맡습니다.
- **[필수]** `assets-raw/`, `.env*`(`.env.example` 제외), `.blend`, `.psd`를 커밋하지 않습니다.
- **[필수]** 1MB를 넘는 파일은 커밋하지 않습니다. 최적화된 GLB는 LFS 없이 커밋합니다.
- **[필수]** 비밀 키를 커밋했다면 기록 삭제보다 **키 폐기와 재발급을 먼저** 합니다.

**[자동화]** GitHub 브랜치 보호, CI의 `check` + `build` + `e2e`, PR 제목 검사, 파일 크기 검사

---

## 15. 성능·품질 게이트 체크리스트

| 구분 | 확인 항목 | 기준 | 방법 | 적용 |
|---|---|---|---|---|
| 정적 검사 | lint, 타입 | 오류·경고 0 | CI **[자동화]** | 모든 PR |
| 테스트 | 단위, content | 전체 통과 | CI **[자동화]** | 모든 PR |
| 빌드 | `next build` | 성공 | CI **[자동화]** | 모든 PR |
| e2e | 12-3 흐름 | 전체 통과 | CI **[자동화]** | 모든 PR |
| 에셋 | 용량, 크기 ±2%, 라이선스 | 9장 기준 | 스크립트·Vitest **[자동화]** | 에셋 PR |
| 렌더 | 드로우콜, 삼각형 | 5-11 예산 | `gl.info.render` | 3D·에셋 PR |
| 유휴 | 조작 종료 후 렌더 | 0프레임 | 프레임 카운터 | 3D PR |
| 메모리 | 프리셋 20회 전환 | 지속 증가 없음 | `gl.info.memory` | 3D·에셋 PR |
| 초기 로딩 | LCP | ≤ 2.5초 *(잠정)* | Lighthouse 모바일 | 배포 전 |
| 접근성 | 키보드, 레이블, 대비 | 11-3 충족 | 수동 + Lighthouse | UI PR |
| 실기기 | iOS Safari | 12-4 통과 | 수동 | 3D·에셋 PR, 배포 전 |

예산을 넘기면 줄이거나, PR에 **측정값, 이유, 후속 이슈**를 남기고 승인을 받습니다.

---

## 16. 금지 목록 요약표

| # | 하지 말 것 | 이유 | 대신 | 장 |
|---|---|---|---|---|
| 1 | `any`, `@ts-ignore`, `as unknown as T` | 오류를 숨김 | `unknown` + 좁히기, `safeParse` | 2 |
| 2 | 스키마와 별도로 타입 선언 | 두 정의가 어긋남 | `z.infer` | 2 |
| 3 | `domain`에서 React·three import | 재사용과 테스트가 어려워짐 | 숫자 반환, `scene`에서 변환 | 3, 6 |
| 4 | feature 간 import, 배럴 `index.ts` | 결합과 번들 증가 | 하위 레이어로 이동, 직접 import | 3 |
| 5 | Server Component에서 `ssr: false` | 빌드 오류 | `room-viewer.tsx`에서 dynamic import | 4 |
| 6 | URL 값을 검증 없이 사용 | 오류, 경로 조작 위험 | `parseViewerQuery`, 카탈로그 확인 | 4 |
| 7 | `useFrame`에서 `setState`, `new` | 리렌더와 GC 끊김 | ref, 모듈 스코프 벡터 | 5 |
| 8 | `frameloop="always"`로 전환 | 배터리 소모와 발열 | 필요한 시점에 `invalidate()` | 5 |
| 9 | `useGLTF`·공유 리소스 dispose | 다른 가구가 깨지거나 재업로드됨 | 만든 쪽만 해제 | 5 |
| 10 | 도/라디안 혼용, 임의 변환 | 방향 오류 | `Deg`/`Rad` 접미사, `degToRad` | 5 |
| 11 | 모듈 전역 Zustand 스토어 | 요청·방 사이 상태 혼합 | 마운트별 스토어 + Context | 7 |
| 12 | 파생값을 상태나 JSON에 저장 | 값 불일치 | 사용할 때 계산 | 7, 8 |
| 13 | 런타임 `scale`로 가구 크기 보정 | 충돌·치수와 화면 불일치 | 파이프라인에서 정규화 | 9 |
| 14 | 라이선스가 불명확한 에셋 사용 | 법적 위험 | 개별 페이지 확인 후 메타데이터 기록 | 9 |
| 15 | 3D로만 가능한 조작 | 키보드·스크린리더 사용 불가 | DOM 목록과 버튼 제공 | 11 |


---

# 부록 A. 교차 검토 정정 사항 (GPT-6.3-Astra) — 본문보다 우선

> 각 항목은 `원문 위치 → 정정`입니다. 검증 한계: GPT-Astra는 읽기 전용으로 공식 문서를 근거로 검토했고 ESLint 실행·패키지 설치·WebGL 렌더링은 수행하지 않았습니다. **"확인 필요"** 항목은 Phase 0에서 실제로 검증하세요.

## A-1. ESLint 레이어 경계 (심각도 Critical) — §3-4

`no-restricted-imports`는 **import 문자열**만 검사하며 파일 경로를 해석하지 않습니다. §3-4 설정의 반례:

| 코드 | 의도 | 현재 결과 |
|---|---|---|
| `domain`에서 `../../../content/assets/a.json` | 금지 | 상대 경로로 통과 |
| `domain`에서 `@/domain/schema/asset` (같은 레이어 절대 경로) | 금지 | 허용 |
| `server/db/a.ts`에서 `../../../content/...` | `catalog.ts`만 허용 | 통과 |
| `features/x/actions.ts`에서 `@/app/...` | 금지 | 블록 전체 제외로 통과 |
| `features/x/components/a.tsx`에서 `../components/b` | 내부 참조 허용 | **잘못 차단** |
| 일반 feature 컴포넌트에서 `@react-three/fiber` | `viewer-canvas.tsx`만 허용 | 통과 |
| `*.test.ts`에서 금지 레이어 참조 | 정책 불명확 | 블록 전체 제외 |
| `import("./forbidden")` | 지정 위치에서만 허용 | 검사 안 함 |

**정정**
- "별도 플러그인 없이 ESLint 기본 규칙으로 강제할 수 있다"는 설명을 **"기본 규칙으로 대표적 위반을 차단한다"** 로 바꿉니다.
- 상대 경로의 실제 해석이 필요한 경계는 **경로 해석 기반 검사**(예: `eslint-plugin-boundaries`, `import/no-restricted-paths` 같은 방식) 또는 별도 검증 테스트로 보완합니다. *(도구 선택은 Phase 0에서 결정 — 확인 필요)*
- `actions.ts`는 `server` import만 예외로 하고 나머지 제한은 유지합니다.
- 허용/금지 사례를 **fixture 파일**로 만들어 lint 설정 자체를 테스트하고, `eslint --print-config`로 `.ts`/`.tsx`/테스트 파일의 최종 설정을 확인합니다.
- 정규식을 더 길게 만드는 방향은 권장하지 않습니다.

## A-2. `verbatimModuleSyntax` + `consistent-type-imports` — §2-1, §2 자동화

두 기능은 목적이 겹치며 함께 쓰면 진단이 중복/충돌할 수 있습니다.
→ `verbatimModuleSyntax: true`를 기준으로 하고, `consistent-type-imports`는 충돌 여부를 검증한 경우에만 추가합니다.
→ `switch-exhaustiveness-check`는 **타입 정보 기반 규칙**이라 typescript-eslint의 type-aware 설정이 필요합니다.

## A-3. Zod URL 파싱 — §2-3, §4-3

문제: (1) "항상 `safeParse`" 규칙인데 예시는 `.parse()` 사용, (2) 필드별 `.catch()`가 모든 실패를 처리하지는 않음, (3) 예시의 시간대가 `day | night`인데 스키마는 `morning | sunset | night`, (4) 시간대 생략 시 `Preset.defaultTime`을 무시.

```ts
const TimeSchema = z.enum(["morning", "sunset", "night"]);

const QuerySchema = z.object({
  preset: z.preprocess(first, IdSchema.optional().catch(undefined)),
  time: z.preprocess(first, TimeSchema.optional().catch(undefined)),
});

const result = QuerySchema.safeParse(raw);
const query = result.success ? result.data : { preset: undefined, time: undefined };

const preset = presets.find((p) => p.id === query.preset) ?? defaultPreset;
return { presetId: preset.id, time: query.time ?? preset.defaultTime };
```

또한 `z.strictObject`, `z.url()`, `z.iso.date()`를 쓰므로 **Zod 4 전제를 문서·package.json에 명시**합니다.

## A-4. URL 동기화 / Zustand 초기화 — §7-1, §7-4, A-5(02 문서)

- "`replace`만 쓰면 뒤로 가기 동기화가 필요 없다"는 설명을 **"프리셋 변경 이력을 쌓지 않기 위해 `replaceState`를 쓴다. 같은 도면에서 외부 탐색으로 URL이 바뀌면 스토어를 다시 동기화한다"** 로 정정.
- `useState(() => createViewerStore(initial))`는 최초 `initial`만 사용합니다. `?preset=wfh → ?preset=cat`처럼 **같은 `floorplanId`에서 URL만 바뀌면** `key={floorplanId}` 재마운트가 일어나지 않으므로 별도 동기화가 필요합니다.
- 해결책으로 프리셋을 Canvas `key`에 넣지 마세요 (전환마다 WebGL 리소스 재초기화).

## A-5. 머티리얼 정책 — §5-7

원문 "벽, 바닥, 천장, 폴백 머티리얼은 공유 인스턴스를 쓴다"는 Cutaway의 벽별 상태 변경과 충돌합니다.
→ **동일한 렌더 상태를 갖는 머티리얼만 공유하고, 공유 머티리얼은 생성 후 변경하지 않는다. 벽별 가시성·페이드·tint가 필요하면 독립 인스턴스를 쓴다.**

| 리소스 | 공유 |
|---|---|
| 동일 바닥 재질 | 공유 가능 |
| 벽 기본 머티리얼 | 불변 원본 공유 가능 |
| 개별 벽 페이드 머티리얼 | **벽별 소유** |
| GLB 원본 머티리얼 | 캐시 공유 |
| 개별 가구 tint 머티리얼 | 변경 대상만 복제 |
| 텍스처 | 변경하지 않는 한 공유 (머티리얼 복제 시 텍스처까지 복제된다고 가정 금지) |
| 폴백 박스 재질 | 공유 가능 |

## A-6. dispose / StrictMode — §5-5, §5-9

- 렌더 단계 생성(`useMemo`) + effect cleanup `dispose()` 조합은 개발 모드의 추가 cleanup·재설정과 충돌할 수 있습니다. 렌더 단계 생성은 순수하게 유지하고, cleanup 후 같은 객체가 다시 쓰여도 안전한지 검증합니다.
- `dispose={null}`은 **캐시 소유 리소스가 있는 최소 범위에만** 적용하고, 수동 해제 대상과 자동 해제 대상을 중복 지정하지 않습니다.
- `geometry.dispose()` 후에도 재사용은 가능하나 GPU 재업로드 비용이 듭니다.

## A-7. WebGL 컨텍스트 — §5-9, §4-5

- `webglcontextlost`는 **실행 중 손실**만 다룹니다. **컨텍스트 생성 실패**는 별도로 `<Canvas fallback>` + Canvas 바깥 ErrorBoundary로 처리하고, WebGL2 생성 실패 테스트를 추가합니다.
- `restored` 후 `invalidate()`만으로 GPU 상태 전체가 복구된다고 가정하지 않습니다. 렌더 타깃·그림자 데이터를 다시 준비하고 **복원 후 첫 정상 렌더를 확인한 뒤** 오버레이를 제거합니다. 실패하면 SVG로 전환.
- 이벤트는 실제 canvas 요소에서 처리하고, 이벤트 `preventDefault()` 처리는 사용 three 버전에서 확인(확인 필요). 복구 타이머는 복원·언마운트 시 해제, Canvas 재생성은 사용자 재시도 또는 횟수 제한 정책. **3초는 근거 없는 잠정값.**
- 에러 복구: `useGLTF.clear(src)`만으로는 이미 오류 상태인 **ErrorBoundary가 초기화되지 않음** → 재시도 key 변경(또는 boundary reset)을 함께 호출 (§5-6).

## A-8. 텍스처 타일링 — 02 문서 A-3

`texture.repeat = 1 / tileSize`는 **오류**입니다. `repeat`는 `Vector2`입니다.

```ts
texture.wrapS = THREE.RepeatWrapping;
texture.wrapT = THREE.RepeatWrapping;
texture.repeat.set(1 / tileWidth, 1 / tileHeight);
```

UV 자체가 미터 단위일 때만 성립합니다. 이미 업로드된 텍스처의 wrapping을 바꿨다면 `needsUpdate`를 확인하고, 색상 텍스처만 색 공간을 지정합니다(normal·roughness 등 데이터 텍스처와 구분).

## A-9. `useFrame` 자동화 범위 — §5-11

제시된 `no-restricted-syntax` 두 줄은 다음을 **잡지 못합니다**: `const p = [x,y,z]`, `{ x, y, z }` 리터럴, `target.clone()`, `store.setState(...)`. 반대로 `set`으로 시작하는 무관한 함수는 오탐합니다.
→ "대표적 직접 할당·상태 변경 패턴을 ESLint로 차단하고, 간접 호출은 코드 리뷰·프로파일링으로 확인한다"로 정정 (자동화 과장 금지).

## A-10. 성능 측정 — §5-11, §15

- `gl.info.render`는 렌더 호출마다 초기화됩니다. 다중 패스에서는 `info.autoReset=false`로 두고 프레임 종료 후 한 번 초기화합니다.
- `gl.info.memory`의 `textures`/`geometries`는 **개수**입니다. GPU 바이트·전체 브라우저 메모리(CPU 이미지, JS 객체)·다운로드 용량은 별도 지표이며 **`gl.info.memory`만으로 모바일 64MB 예산 준수를 판정할 수 없습니다**.
- 모바일 예산은 02 문서 X-6의 초기 권장값(드로우콜 ≤100, 삼각형 ≤100k)을 기준으로 시작합니다.

## A-11. Vitest 커버리지 / CI — §12-1, §14-3

`vitest run`만으로는 커버리지 기준이 강제되지 않습니다(기본 비활성).

```jsonc
"scripts": {
  "test": "vitest run",
  "test:coverage": "vitest run --coverage",
  "check": "npm run lint && npm run typecheck && npm run test:coverage"
}
```
- 커버리지 provider 설치, `coverage.include`로 미테스트 파일 포함, 경로별 `coverage.thresholds` 지정
- **Vitest가 Playwright의 `e2e/*.spec.ts`를 수집하지 않도록 범위 분리** (초기 셋업에서 흔한 충돌)
- §14-3/§15의 CI는 `build`·`e2e`를 요구하지만 `scripts`에 해당 명령이 없음 → 실제 CI 명령과 실행 환경을 명시
- §13의 `no-warning-comments`는 TODO 형식(`TODO(#이슈): ...`) 검증이 불가능 → 정규식 기반 CI 검사로 수행

## A-12. 라이선스 스키마 / 용어 / 수치 통일

| 항목 | 정정 |
|---|---|
| 라이선스 식별자 | 02 A-2는 `CC0`, §9-4는 `CC0-1.0` → **`CC0-1.0`, `CC-BY-4.0`으로 통일**. 날짜 필드는 다운로드일(`retrievedAt`)과 권리 확인일(`verifiedAt`)이 모두 필요하면 별도 필드 유지 |
| CC-BY 4.0 | 원저작자가 제공한 경우 저작권·면책 고지, 기존 변경 사항 유지가 필요할 수 있음 → 스키마로 모두 표현 어렵다는 점을 인지 |
| `/credits` | 법적 필수 **경로**가 아니라 표시 의무를 이행하기 위한 **프로젝트 정책** |
| `asset.size` / `dimensions` | **`dimensions`로 통일** |
| `mount.kind` / `mount.type` | 스키마의 **`mount.type`으로 통일** (§2-4, §5-6 예시 수정) |
| 프리셋 GLB 용량 | 02 A-6(5MB) vs §9-2(2.5MB) → **고유 URL별 다운로드 바이트** 기준으로 "초기 프리셋 한도"와 "전체 카탈로그 한도" 분리 정의 (초기 목표 2.5MB) |
| 텍스처 해상도 | §9-1 "512px 이하 강제" vs §9-2 "승인 시 1024px" → 최적화 스크립트에 **승인된 예외 목록** 반영 |
| `noUncheckedIndexedAccess` | "undefined 방지"가 아니라 **배열 접근 결과에 `undefined` 가능성을 타입에 반영** |
| 마이터 테스트(§6) | 직교만 지원하므로 "예각·둔각 마이터"는 **예각·둔각 입력이 거부되는지** 테스트 |
| `RoomBundle` / `initial` (§4-1, §4-3) | "RoomBundle 하나만 전달"이 아니라 **서버에서 전달하는 직렬화 가능한 props**(`bundle`, `initial`)로 정의 |
| getter (§7-3) | getter 방식은 값 변경만으로 프레임이 그려지지 않음 → **변경 시 렌더를 예약(`invalidate`)하는 책임을 명시** |
| 콘텐츠 조합 (§8-3, §8-4) | "모든 도면×프리셋 조합에 레이아웃 필수"를 **"존재하는 Layout이 지원 조합 기준, 기본 프리셋 존재만 필수"** 로 완화 |
| 라이선스 확인 (§9-4) | 개별 모델 페이지 확인에 더해 **원본 페이지 증빙, 원본 파일, 별도 텍스처 출처**를 함께 보관 |
| 배포 캐시 (§9-3) | "새 해시 파일 추가 시 이전 파일을 같은 PR에서 삭제" → **이전 배포 에셋을 일정 기간 유지** (열린 탭 404 방지) |
| SSR (§11-3) | `prefers-reduced-motion`은 effect/SSR-safe 구독으로 읽고 서버·첫 클라이언트 렌더 상태를 일치 |
| 도면 개구부 (§5-4) | 문은 외곽선 파냄, 창문은 hole 원칙 유지. 단 **`sillHeight=0`/천장 접촉 창문은 hole로 처리 불가** → MVP에서 거부 |
| `ExtrudeGeometry` | `bevelEnabled: false` 명시 (§5-4에 추가) |

## A-13. 추가 규칙 제안

- 프리셋 전환: **최신 요청만 유효**(전환 ID 확인), 오래된 로드·퇴장 콜백 무시 → 02 문서 X-4
- 포인터: 보이는 벽은 선택 차단 대상에 포함 (§5-8 보완) → 02 문서 X-3
- 에셋 정규화: 에셋별 축 변환·스케일·피벗 보정값 기록, 독립 목표 치수 대비 ±2% 검증 → 02 문서 X-7
- 버전 조합: Phase 0에서 `npm ci` / `npm ls` / `typecheck` / `lint` / `build` + 최소 R3F 장면 검증 → 02 문서 0장
