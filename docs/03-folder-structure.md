# 03. 폴더 구조

> **설계 결정권자: Claude Opus** (사용자 지시에 따라 폴더 구조는 전적으로 위임).
> 아래 "파트 B" 본문은 Opus가 설계한 **원문 그대로**이며, GPT-6.3-Astra의 검토 결과 "폴더 구조를 유지하는 데 치명적인 문제는 없음, 전면 재설계 불필요"로 확인되었습니다.
> 문서 끝의 [교차 검토 참고 메모](#교차-검토-참고-메모-gpt-63-astra)는 구조 변경이 아닌 **보완 의견**입니다.

> 현재 레포에는 `README.md`만 있습니다. 아래는 **목표 구조**이며, `[출시]` 표시는 자리만 정한 것이므로 **빈 폴더를 미리 만들지 않습니다**.
> `docs/`의 문서는 `00~06` 번호 문서, `README.md`, 시안 이미지 폴더 `design/`으로 구성됩니다.

---

## 파트 B. 최종 폴더 구조

**결정: 모노레포 없는 단일 Next.js 앱 + 단방향 레이어 구조입니다.** 배포 대상이 하나라 패키지 분리는 비용만 늘립니다. 대신 `domain`을 순수 TypeScript로 유지해 필요할 때 그대로 떼어낼 수 있게 합니다.

## B-1. 디렉터리 트리

`[출시]` 항목은 **자리만 정해둔 것**입니다. 필요해질 때 만들고 빈 폴더를 미리 만들지 마세요.

```text
Room_for/
├─ docs/                              # 기획 문서 전용
│
├─ content/                           # 제품 데이터(JSON)
│  ├─ floorplans/
│  │  └─ studio-6py.json
│  ├─ presets/
│  │  ├─ wfh.json
│  │  ├─ cat.json
│  │  └─ home-cafe.json
│  ├─ layouts/                        # 도면 × 프리셋
│  │  └─ studio-6py/
│  │     ├─ wfh.json
│  │     ├─ cat.json
│  │     └─ home-cafe.json
│  ├─ assets/                         # GLB 메타데이터 + 라이선스
│  │  └─ desk-120.json
│  └─ content.test.ts                 # 전체 JSON의 형태·의미 검증
│
├─ assets-raw/                        # 원본 GLB (gitignore, 별도 백업)
│
├─ public/
│  ├─ models/                         # 최적화된 GLB (커밋 대상)
│  ├─ textures/
│  └─ og/
│
├─ scripts/
│  ├─ optimize-models.mjs             # assets-raw → public/models
│  └─ capture-og.mjs                  # 프리셋별 OG 이미지 캡처
│
├─ e2e/
│  └─ room-viewer.spec.ts
│
├─ src/
│  ├─ app/                            # 라우팅과 조립만
│  │  ├─ layout.tsx
│  │  ├─ page.tsx
│  │  ├─ globals.css
│  │  ├─ sitemap.ts
│  │  ├─ rooms/[floorplanId]/
│  │  │  ├─ page.tsx                  # 기본 프리셋 주소로 이동
│  │  │  ├─ [presetId]/page.tsx       # 데이터 조회 + generateMetadata
│  │  │  ├─ error.tsx
│  │  │  └─ not-found.tsx
│  │  ├─ credits/page.tsx
│  │  ├─ s/[shareId]/page.tsx         # [출시] 저장된 방 공유
│  │  ├─ (account)/                   # [출시] 로그인, 내 방
│  │  └─ api/                         # [출시] og, webhooks
│  │
│  ├─ features/                       # 사용자 기능 단위
│  │  ├─ room-viewer/
│  │  │  ├─ room-viewer.tsx           # 공개 진입점 (Client)
│  │  │  ├─ viewer-canvas.tsx         # Canvas, 스토어와 scene 연결
│  │  │  ├─ viewer-store.ts
│  │  │  ├─ url-state.ts
│  │  │  ├─ url-state.test.ts
│  │  │  └─ components/
│  │  │     ├─ preset-switcher.tsx
│  │  │     ├─ view-mode-toggle.tsx
│  │  │     ├─ time-toggle.tsx
│  │  │     ├─ item-inspector.tsx
│  │  │     ├─ share-button.tsx
│  │  │     └─ floorplan-svg.tsx
│  │  ├─ room-editor/                 # [출시] 드래그, 치수 편집
│  │  ├─ preset-compare/              # [출시] A/B 비교
│  │  ├─ saved-rooms/                 # [출시]
│  │  └─ commerce/                    # [출시] 상품·매물 링크
│  │
│  ├─ scene/                          # 재사용 R3F 부품. props로만 동작
│  │  ├─ architecture/
│  │  │  ├─ room-shell.tsx            # 벽, 바닥, 천장 조립
│  │  │  ├─ wall.tsx
│  │  │  ├─ wall-geometry.ts          # 계산 결과 → BufferGeometry
│  │  │  ├─ wall-geometry.test.ts
│  │  │  └─ use-wall-cutaway.ts
│  │  ├─ furniture/
│  │  │  ├─ furniture-item.tsx        # GLB + 박스 폴백
│  │  │  └─ furniture-layer.tsx       # 등장, 이동, 퇴장
│  │  ├─ camera/
│  │  ├─ lighting/                    # 시간대별 값 포함
│  │  ├─ materials/
│  │  └─ annotations/                 # 치수 배지
│  │
│  ├─ domain/                         # 순수 TS. React/three/Next 금지
│  │  ├─ schema/                      # Zod 스키마 + 추론 타입
│  │  │  ├─ floorplan.ts
│  │  │  ├─ asset.ts
│  │  │  ├─ preset.ts
│  │  │  ├─ layout.ts
│  │  │  └─ room-bundle.ts
│  │  ├─ floorplan/                   # 코너, 외벽, 법선, 면적
│  │  ├─ placement/                   # mount 해석, footprint, 충돌, 간격
│  │  └─ validation/                  # 의미 검증
│  │
│  ├─ server/                         # 서버 전용 (import "server-only")
│  │  ├─ catalog.ts                   # content 조회 → RoomBundle
│  │  ├─ db/                          # [출시] 클라이언트, 스키마, 마이그레이션
│  │  ├─ auth/                        # [출시]
│  │  └─ commerce/                    # [출시] 외부 API
│  │
│  ├─ ui/                             # 도메인을 모르는 공용 UI
│  └─ lib/                            # 도메인을 모르는 소형 유틸
│
├─ ARCHITECTURE.md                    # 레이어 규칙, 좌표계, 기술 결정
├─ README.md
├─ eslint.config.mjs
├─ next.config.ts
├─ playwright.config.ts
├─ vitest.config.ts
├─ tsconfig.json
└─ package.json
```

## B-2. 디렉터리별 책임

| 디렉터리 | 책임 | 두지 않는 것 |
|---|---|---|
| `docs/` | 기획, 리서치, 정책 문서 | 기술 규칙 (`ARCHITECTURE.md`에 작성) |
| `content/` | 코드 수정 없이 추가하는 제품 데이터 | 로직, 사용자 데이터 |
| `assets-raw/` | 재가공용 원본 | 커밋 대상 파일 |
| `public/` | 브라우저가 URL로 받는 최종 파일 | 원본, 메타데이터 |
| `scripts/` | 개발자가 직접 실행하는 도구 | 런타임 코드 |
| `src/app/` | 라우트, 메타데이터, 조립 | 비즈니스 로직, 3D 코드 |
| `src/features/` | 기능별 상태, UI, 흐름 | 다른 기능과 공유하는 코드 |
| `src/scene/` | 3D 부품 | 스토어, URL, 데이터 조회 |
| `src/domain/` | 스키마, 기하, 배치 규칙 | React, three, 브라우저 API |
| `src/server/` | 데이터 조회, DB, 인증, 비밀 키 | UI |
| `src/ui/` | 버튼, 시트, 토글 | 가구나 도면을 아는 컴포넌트 |
| `src/lib/` | 범용 유틸 | 도메인 규칙 |

## B-3. Import 의존성 규칙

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

\* 유일한 예외는 출시 단계의 Server Action입니다. `features/*/actions.ts`(`"use server"`)만 `server`를 import할 수 있습니다.

**추가 규칙**
- `app`은 각 feature의 진입 파일만 import합니다. 배럴 `index.ts`는 만들지 않습니다.
- 두 feature가 같은 코드를 필요로 하면 성격에 따라 `scene`, `domain`, `ui`로 내립니다.
- `content` JSON은 `server/catalog.ts`와 `content.test.ts`에서만 읽습니다.

별도 플러그인 없이 ESLint 기본 규칙으로 강제할 수 있습니다.

```js
// eslint.config.mjs (발췌)
const deny = (files, group) => ({
  files,
  rules: { "no-restricted-imports": ["error", { patterns: [{ group }] }] },
});

export default [
  deny(["src/domain/**"], ["react", "react-dom", "three", "three/**", "@react-three/*",
    "next", "next/**", "zustand", "@/app/**", "@/features/**", "@/scene/**",
    "@/server/**", "@/ui/**", "@/lib/**"]),
  deny(["src/scene/**"], ["next", "next/**", "zustand", "@/app/**",
    "@/features/**", "@/server/**", "@/ui/**"]),
  // feature 내부는 상대 경로, 다른 feature의 @/features/** 는 차단
  deny(["src/features/**"], ["@/app/**", "@/features/**", "@/server/**", "**/content/**"]),
  deny(["src/server/**"], ["@/app/**", "@/features/**", "@/scene/**", "@/ui/**"]),
  deny(["src/ui/**", "src/lib/**"], ["@/app/**", "@/features/**", "@/scene/**",
    "@/server/**", "@/domain/**"]),
];
```

## B-4. 파일 배치 기준

| 추가하려는 것 | 위치 |
|---|---|
| 새 도면 | `content/floorplans/{id}.json` + `content/layouts/{id}/` |
| 새 프리셋 | `content/presets/{id}.json` + 도면별 layout |
| 새 가구 | `assets-raw/{id}.glb` → 스크립트 → `public/models/`, 메타데이터는 `content/assets/{id}.json` |
| 치수, 충돌, 면적 계산 | `src/domain/` |
| `useFrame`이나 mesh가 있는 코드 | `src/scene/` |
| 스토어를 읽는 컴포넌트 | `src/features/{기능}/` |
| 비밀 키나 DB를 쓰는 코드 | `src/server/` |
| 단위 테스트 | 대상 파일 옆 `*.test.ts` |
| 데이터 검증 | `content/content.test.ts` |
| 브라우저 테스트 | `e2e/` |
| 기획 문서 / 기술 결정 | `docs/` / `ARCHITECTURE.md` |

- **이름**: 파일은 `kebab-case`, 컴포넌트는 `PascalCase`, JSON 파일명은 `id`와 일치시킵니다.
- **캐시**: GLB 파일명에 내용 해시(`desk-120.a1b2c3.glb`)를 넣고 `next.config.ts`에서 장기 캐시 헤더를 설정합니다.
- **Git**: 최적화된 GLB는 총 5MB 안팎이라 LFS 없이 커밋합니다. 원본은 출처에서 삭제될 수 있으니 반드시 백업하세요.

## B-5. 출시 확장 시 변경 지점

| 확장 | 추가되는 곳 | 그대로인 곳 |
|---|---|---|
| DB 전환 | `server/db`, `catalog.ts` 내부 | `features`, `scene`, `domain` |
| 인증 | `server/auth`, `app/(account)` | 뷰어 전체 |
| 동적 OG | `app/api/og` | 페이지 구조 |
| 가구 드래그 | `features/room-editor` | `domain/placement` 재사용 |
| A/B 비교 | `features/preset-compare` | `scene` 재사용 |
| 커머스 | `features/commerce`, `server/commerce` | 에셋 스키마 |
| GLB CDN 이전 | 에셋 JSON의 `src` | 로딩 코드 |

---


---

## 교차 검토 참고 메모 (GPT-6.3-Astra)

구조 변경 요청이 아니라 **규칙·책임 명시** 수준의 보완 의견입니다. 새 디렉터리를 미리 만들 필요는 없습니다.

| 위치 | 보완 의견 | 처리 |
|---|---|---|
| `src/domain/floorplan/` | **위상 검증**(노드·벽·방 연결 계약)과 **벽 형상 계산**(오프셋 교차, 마이터)의 책임을 파일 단위로 명시적으로 구분 | 구현 시 반영 |
| `scripts/optimize-models.mjs` | 모델별 정규화 입력(축 변환·스케일·피벗 보정값)과 최종 산출물 검증 방법(독립 목표 치수 대비 ±2%)을 명시 | 구현 시 반영 |
| `e2e/` | Vitest 수집 대상에서 **명시적으로 제외**(`vitest.config.ts`의 `include`/`exclude`)하고 WebGL 복구 시나리오 추가 | 구현 시 반영 |

## 시안 반영 메모

구조 변경은 없으며 `features/room-viewer/components/`의 파일만 달라집니다 ([06](06-design-spec.md)).

| 파일 | 처리 |
|---|---|
| `placement-list.tsx` (가구 배치 표), `room-info-bar.tsx` (정보 바) | P0로 추가 |
| `floorplan-svg.tsx` | 전환 화면이 아니라 상시 표시. 폴백에서도 재사용 |
| `view-mode-toggle.tsx`, `time-toggle.tsx` | 시안에 없음. 1인칭·시간대를 만드는 P2까지 만들지 않음 |
| `scene/annotations/` | P0 이름 라벨, P1 치수 배지 |

## 추가 메모

- **ESLint 레이어 경계**: B-3에 있는 ESLint 발췌와 [04-coding-rules.md](04-coding-rules.md) §3-4의 설정은 **import 경로 문자열 검사**라서 상대 경로 우회·같은 레이어 절대 경로·`import()` 동적 호출을 완전히 막지 못합니다. 규칙(의존성 방향)은 그대로 유지하되, 실제 강제는 **경로 해석 기반 검사 + 허용/금지 fixture로 lint 설정 자체 테스트**를 병행하세요 (04 부록 A-1).
- **Opus 권고 (레포 위치)**: `node_modules`·`.next` 동기화 문제를 피하기 위해 `OneDrive` 밖(예: `C:\dev\Room_for`)으로 옮기기를 권장합니다. ([01 문서](01-service-plan.md) D6)
- **스키마 용어**: 04 문서 일부 예시가 `mount.kind`, `asset.size`를 쓰지만 스키마 기준 이름은 `mount.type`, `dimensions`입니다 (04 부록 A-12).
- **`app` → `scene` 직접 사용 금지** 규칙과 `app`이 import 가능한 feature 진입 파일(`room-viewer.tsx`, `url-state.ts`)은 04 §3-3/§3-4 기준입니다.
