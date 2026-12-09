# 1단계: 보드 + 로컬 플레이 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 한 화면에서 두 사람이 번갈아 두는 로컬 대국을 끝까지 둘 수 있는 웹앱.

**Architecture:** `core/game-session.js`가 chess.js를 감싸 상태·종료 판정을 맡고, `ui/board-view.js`가 chessground를 감싼다. `screens/*`는 해시 라우터로 바뀌며 둘을 조합한다. 저장소는 2단계 몫이라 1단계의 게임은 메모리(`src/state.js`)에만 있다.

**Tech Stack:** Vite, 순수 JS(ES 모듈), chessground 9.x, chess.js 1.x, Vitest

**Spec:** `docs/design.md`

## Global Constraints
- 프레임워크 없음, 순수 JS
- 브라우저 `alert/confirm/prompt` 금지 → `ui/dialog.js`
- `core/`는 DOM을 import하지 않는다
- 색 표기는 `"white" | "black"`, 종료 사유는 design.md 5장의 문자열 그대로
- 데스크톱 기준 레이아웃

## Review Focus
1. 승격 선택창을 취소 → 보드가 원래 위치로 돌아가고 수가 두어지지 않아야 함 (Task 3 수동 확인)
2. 게임 종료 후 보드 조작 → 기물이 움직이지 않아야 함 (Task 1 테스트 `move after game over returns null`)
3. 첫 수 전에 무르기 → 아무 일도 없어야 함 (Task 1 테스트 `undo at start returns null`)
4. 자동 뒤집기 켠 상태에서 무르기 → 보드 방향이 둘 차례 쪽으로 맞아야 함 (Task 4 수동 확인)
5. 체크메이트 후 무르기 → 결과가 지워지고 게임이 다시 진행 중이어야 함 (Task 1 테스트)

---

### Task 1: 프로젝트 골격 + GameSession

**Files:**
- Create: `package.json`, `vite.config.js`, `index.html`, `.gitignore`
- Create: `src/core/game-session.js`
- Test: `tests/core/game-session.test.js`

**Interfaces — Produces:**
```js
new GameSession({ id?, mode = "local", myColor = null, botElo = null, startFen = null })
session.id, mode, myColor, botElo, startFen, createdAt
session.fen: string
session.turn: "white" | "black"
session.history: Array<{ san, from, to, promotion?, color: "white"|"black", lan }>
session.lastMove: [from, to] | null
session.inCheck: boolean
session.status: "ongoing" | "finished"
session.result: "1-0" | "0-1" | "1/2-1/2" | "*"
session.termination: null | "checkmate" | "stalemate" | "threefold" | "fifty-move" | "insufficient" | "resign" | "draw-agreed"
session.legalDests(): Map<square, square[]>       // 종료 후엔 빈 Map
session.isPromotion(from, to): boolean
session.move(from, to, promotion?): move | null   // 불법·종료 후 null
session.undo(): move | null                        // 기권/합의 무승부로 끝났으면 null
session.resign(color): void
session.agreeDraw(): void
session.pgn(): string
session.on(fn): () => void                         // 변경마다 fn(session)
```

- [ ] 테스트 작성: 초기 상태, 합법/불법 수, `legalDests`, 승격 판정과 승격 수, 체크메이트(바보 메이트 → `0-1`), 스테일메이트(FEN), 3회 반복(Nf3 Nf6 Ng1 Ng8 ×2), 기물 부족(FEN), 50수(halfmove 99 FEN), 체크메이트 후 무르기, 첫 수 전 무르기, 종료 후 수, 기권, 합의 무승부, 기권 후 무르기 불가, `on` 리스너 호출
- [ ] 실패 확인 → 구현 → `npx vitest run` 통과

### Task 2: 라우터 + 앱 셸

**Files:** `src/router.js`, `src/main.js`, `src/state.js`, `src/styles/app.css`, `tests/router.test.js`

**Interfaces — Produces:**
```js
matchRoute(routes: Array<{ pattern: "#/game/:id", screen }>, hash) → { screen, params } | null
startRouter(container, routes, notFound)   // hashchange마다 이전 화면 unmount, 새 화면 mount
// 화면 모듈: export function mount(container, params) → unmount()
// state.js: setActiveGame(session), getActiveGame(id) → session | null
```
- [ ] `matchRoute` 테스트(정적 경로, 파라미터, 불일치, 빈 해시 → `#/`) → 구현 → 통과

### Task 3: 보드 뷰 + 승격 선택 + 확인창

**Files:** `src/ui/board-view.js`, `src/ui/promotion-dialog.js`, `src/ui/dialog.js`

**Interfaces — Produces:**
```js
createBoardView(el, { onMove(from, to) }) → { sync(session, { orientation, interactive }), setOrientation(color), destroy() }
choosePromotion(color) → Promise<"q"|"r"|"b"|"n"|null>   // null = 취소
confirmDialog({ title, message, okText, cancelText }) → Promise<boolean>
alertDialog({ title, message }) → Promise<void>
```
- 수동 확인: 승격 선택, 취소 시 원위치

### Task 4: 화면 (홈, 설정, 게임) + 수 목록

**Files:** `src/screens/home.js`, `src/screens/setup.js`, `src/screens/play.js`, `src/ui/move-list.js`

- 홈: 로컬 / 봇(준비 중) / 코치(준비 중) / 기록(준비 중)
- 설정(로컬): 자동 뒤집기 on/off → 시작 → `#/game/:id`
- 게임: 보드, 상태 문구, 수 목록, 무르기·뒤집기·자동 뒤집기·무승부·기권·새 게임. 종료 시 결과 확인창
- 메모리에 없는 id → "게임을 찾을 수 없어요" + 홈 링크
- 수동 확인: 끝까지 대국, Review Focus 1·4

### Task 5: 검증
- [ ] `npx vitest run` 전부 통과
- [ ] `npm run build` 성공
- [ ] 브라우저에서 로컬 대국 수동 확인
