# Room For ___ — 기획 문서

라이프스타일 프리셋형 3D 집보기 웹 「Room For ___」의 기획·설계 문서 모음입니다.
**2D 도면(JSON) → 3D 자동 생성**, **Cozy Stylized 톤**, **Next.js + React Three Fiber** 기반이며, 지금은 컨셉 검증 MVP 단계이고 추후 출시까지 확장할 수 있게 설계합니다.

## 문서 목록

| 문서 | 내용 | 작성/검토 |
|---|---|---|
| **[00-master-plan.md](00-master-plan.md)** | **검토 총평(조건부 착수) + 충돌을 정리한 통합 기준. 가장 먼저 읽을 대표 문서** | Antigravity 통합 (Opus + GPT 반영) |
| [01-service-plan.md](01-service-plan.md) | 서비스 기획서: 컨셉, MVP 범위·우선순위, 로드맵, **미결정 사항(D1~D9)** | Antigravity 초안 + Opus/GPT 반영 |
| [02-architecture-and-schema.md](02-architecture-and-schema.md) | 아키텍처, 데이터 스키마, 2D→3D 생성·Cutaway, GLB 파이프라인, **교차 검토 반영 사항** | Claude Opus + GPT-6.3-Astra |
| [03-folder-structure.md](03-folder-structure.md) | 폴더 구조, 레이어 의존성 규칙, 파일 배치 기준 | **Claude Opus 전권 설계** |
| [04-coding-rules.md](04-coding-rules.md) | 코딩 규칙·컨벤션, **부록 A: 교차 검토 정정 사항** | Claude Opus + GPT-6.3-Astra 정정 |
| [05-cross-model-review-log.md](05-cross-model-review-log.md) | 멀티모델 검토 과정, 의견 충돌 처리, 반영 매트릭스 | Antigravity 정리 |
| [06-design-spec.md](06-design-spec.md) | **디자인 명세**: 데스크톱·모바일 시안 기준의 화면 구성, 색상, 6평 도면 수치, 시안 불일치 조정 | Claude Opus (시안 반영) |

## 읽는 순서

0. **[00](00-master-plan.md) — 총평과 통합 기준 (여기서 시작)**
1. [01](01-service-plan.md) — 무엇을 만드는지, 지금 결정할 것
2. [02](02-architecture-and-schema.md) — 어떻게 만드는지 (문서 끝 "교차 검토 반영 사항"이 본문보다 우선)
3. [03](03-folder-structure.md) → [04](04-coding-rules.md) — 구현 전 규칙 (**04 부록 A를 먼저 확인**)
4. [06](06-design-spec.md) — 화면이 어떻게 보이는지
5. [05](05-cross-model-review-log.md) — 근거와 충돌 처리 이력

## 검토 프로세스

```text
Antigravity 초안 → Claude Opus (기획 검토 + 폴더 구조 설계 + 코딩 규칙)
               → GPT-6.3-Astra (교차 검토, 폴더 구조는 보완 의견만)
               → Antigravity (docs 통합)
```

## 현재 상태와 주의

- 레포에는 아직 **코드가 없습니다.** 문서는 설계 단계 결과물입니다.
- 외부 모델 검토는 읽기 전용이었고 **코드 실행·패키지 설치·실기기 테스트는 수행되지 않았습니다.** 버전 조합, 모바일 성능, 에셋 확보는 Phase 0~1에서 검증해야 합니다.
- Claude Opus 권고: 레포를 `OneDrive` 밖(예: `C:\dev\Room_for`)으로 옮긴 뒤 개발을 시작하세요.
