# 대국·복기·설정 화면 흰 톤 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 대국·복기·봇/코치 설정·대국 결과 화면을 확정 시안대로 흰 3D 홈과 같은 재료로 다시 짜고, 보드가 창 크기에 맞춰 줄게 한다.

**Architecture:** 화면 로직(play.js·review.js의 상태와 이벤트)은 그대로 두고 마크업·UI 부품·CSS를 바꾼다. 새 순수 함수(기보 행, SAN 표기, 동작 링크 글자, 평가 그래프 좌표, 결과 카드 기물)는 Vitest로, 배치·CSS·3D는 브라우저에서 확인한다. 3D는 홈 회전판의 스튜디오 환경·재질을 공용 모듈로 빼서 기물 하나를 그리는 `mountPiece`를 새로 만든다.

**Tech Stack:** Vite 8, vanilla ES modules, chessground, three.js 0.187(동적 import), Vitest(node 환경, DOM 없음)

**Spec:** `docs/superpowers/specs/2026-12-14-white-tone-screens-design.md` (확정 시안 경로는 스펙 맨 위)

## Global Constraints

- 모든 대화·보고·커밋 메시지는 한국어. 커밋 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- 작업 브랜치 `feat/white-tone-screens`(main에서). push·병합은 사용자 선택 전까지 하지 않는다.
- 색: 바탕 #fff, 글자 #111, 캡션 #3a3a3a, 옅은 글자 #8a8a8a, 구분선 rgba(0,0,0,.08)·(.05), 호버 바탕 #f5f5f4, 비활성 #c8c8c6.
- 버튼은 두 종류뿐: 평평한 검정(높이 52, 모서리 14, 흰 글자 600) / 캡션 글자 링크(12px, 자간 .04em, 호버 #111 + 밑줄 offset 4px).
- 섹션 제목 캡션: 11px, 자간 .24em, #8a8a8a, 600.
- 회색 면 박스·알약·토글 스위치·⋯ 메뉴 버튼을 새로 만들지 않는다.
- 체스 규칙·엔진·분석·등급·온라인 동작은 바꾸지 않는다. 지금 있는 동작은 모두 남긴다(자리만 옮긴다).
- 보드 한 변: 넓은 창 `clamp(260px, min(100vh - 250px, 100vw - 480px), 760px)`, 900px 미만 `min(100vw - 48px, 100vh - 230px)`.
- three.js는 동적 import로만. 홈이 아닌 화면도 3D가 필요할 때만 불러온다.

## Review Focus

1. 창 크기를 바꾸는 중(넓은 ↔ 900px 미만)에도 보드 기물 위치가 칸과 어긋나지 않는다(chessground 다시 그리기) — Task 2에서 브라우저 확인 단계.
2. 무르기로 끝난 대국이 다시 열리면 결과 카드와 남은 결과 표시가 사라진다(지금 flashResult 정리 동작) — Task 9 확인 단계.
3. 3D가 안 되는 환경(WebGL 없음, 기물 파일 실패)에서 설정·결과 화면이 깨지지 않는다 — Task 8·9 확인 단계(pieces.bin 요청 막기).
4. 기보가 흑 차례에서 시작한 기록(startFen)도 첫 줄 백 칸을 비우고 번호가 맞다 — Task 3 테스트 `moveRows` 흑 시작 케이스.
5. 평가가 일부만 있는 기록(부분 분석, 메이트 평가)에서도 그래프가 그려지고 빈 수는 건너뛴다 — Task 5 테스트.

---

### Task 1: 브랜치와 공통 재료

**Files:**
- Modify: `src/styles/app.css` (`.btn`, `.btn-primary`, `.modal*`, `.toast`, `.switch*` 규칙), `src/ui/settings-panel.js:80-95` (`switchRow`)
- Create: `src/ui/action-links.js`
- Test: `tests/ui/action-links.test.js`

**Interfaces:**
- Produces: `linkLabel(item: { label: string, checked?: boolean }): string` — checked가 boolean이면 `${label} 켜짐`/`${label} 꺼짐`, 아니면 label.
- Produces: `createActionLinks(host: HTMLElement, getItems: () => Array<item|false|null>): { update(): void }` — item 모양은 지금 `createMenu`와 같다(`label, disabled?, checked?, onSelect(on?)`, `separator`는 무시). 각 항목은 캡션 링크 `<button type="button" class="link">`. checked 항목을 누르면 `onSelect(!checked)` 뒤 `update()`. disabled면 `disabled` 속성.

- [ ] **Step 1:** `git checkout -b feat/white-tone-screens` 후 이미 바뀐 `src/styles/cursor.css`(포인터 26px)를 `포인터 26px로 줄이기` 커밋.
- [ ] **Step 2: 실패하는 테스트** `tests/ui/action-links.test.js`
```js
import { linkLabel } from '../../src/ui/action-links.js';
test('켜고 끄는 항목은 상태 글자를 붙인다', () => {
  expect(linkLabel({ label: '형세 보기', checked: true })).toBe('형세 보기 켜짐');
  expect(linkLabel({ label: '형세 보기', checked: false })).toBe('형세 보기 꺼짐');
});
test('일반 항목은 이름 그대로', () => {
  expect(linkLabel({ label: '기권' })).toBe('기권');
});
```
- [ ] **Step 3:** `npx vitest run tests/ui/action-links.test.js` → FAIL(모듈 없음).
- [ ] **Step 4:** `src/ui/action-links.js`에 `linkLabel`, `createActionLinks` 구현. 링크 줄 CSS `.action-links`(flex, wrap, gap 8px 22px).
- [ ] **Step 5:** 같은 명령 → PASS.
- [ ] **Step 6:** CSS 공통 재료: `.btn-primary`를 평평한 검정 버튼으로, 일반 `.btn`을 캡션 링크 모양으로, `.modal`과 `.toast`를 유리(`background: rgba(255,255,255,.72)`, `backdrop-filter: blur(22px) saturate(1.2)`, 테두리 1px rgba(0,0,0,.06), 모서리 26px, 그림자 `0 30px 80px rgba(0,0,0,.12)`), `.modal-overlay` 바탕 rgba(255,255,255,.35).
- [ ] **Step 7:** `switchRow`를 캡션 링크 하나로: `role="switch"`·`aria-checked` 유지, 글자는 `linkLabel({label, checked})`. `.switch`·`.switch-btn` CSS 삭제.
- [ ] **Step 8:** `npm test` 통과, 브라우저 `#/profile`에서 설정 토글 글자 전환·확인 창 유리 모양 확인 후 커밋 `공통 재료: 평평한 버튼, 캡션 토글, 유리 창`.

### Task 2: 연회색 보드와 크기 맞춤

**Files:**
- Modify: `src/ui/board-themes.js:4-9`, `src/prefs.js:12`, `src/styles/app.css`(보드·`.table`·마지막 수 강조), 필요하면 `src/ui/board-view.js`
- Test: `tests/ui/board-themes.test.js`

**Interfaces:**
- Produces: `BOARD_THEMES[0] = { id: 'mono', name: '연회색', light: '#f3f3f1', dark: '#c9c9c6', lastLight: '#e3e3dc', lastDark: '#b5b5ae' }`. `applyBoardTheme`는 `lastLight/lastDark`가 있으면 `--sq-last-light/--sq-last-dark`도 설정(없는 테마는 지금 강조색 유지).
- Produces: CSS 변수 `--board`(보드 한 변) — Task 4·6의 배치가 쓴다.

- [ ] **Step 1: 실패하는 테스트**
```js
import { BOARD_THEMES } from '../../src/ui/board-themes.js';
test('연회색이 첫 테마', () => {
  expect(BOARD_THEMES[0]).toMatchObject({ id: 'mono', light: '#f3f3f1', dark: '#c9c9c6' });
});
```
그리고 prefs 기본값: `getPref('boardTheme')`가 저장값 없을 때 `'mono'`(tests/storage에 prefs 테스트가 있으면 거기, localStorage 대역은 기존 테스트 방식을 따른다).
- [ ] **Step 2:** FAIL 확인 → 테마 추가, DEFAULTS `boardTheme: 'mono'` → PASS.
- [ ] **Step 3:** CSS: `:root{--board: clamp(260px, min(100vh - 250px, 100vw - 480px), 760px)}`, `@media (max-width: 899px){:root{--board: min(100vw - 48px, 100vh - 230px)}}`. 보드 테두리 1px rgba(0,0,0,.08), 좌표 10px 600 불투명도 .55.
- [ ] **Step 4:** 브라우저에서 창 크기를 1440×900 → 1100×680 → 375×812로 바꾸며 기물이 칸에 맞는지 본다. 어긋나면 `createBoardView`에 `ResizeObserver(el)` → `cg.redrawAll()` 추가(정리 함수에서 disconnect).
- [ ] **Step 5:** `npm test` 통과 후 커밋 `연회색 기본 보드, 창 크기에 맞는 보드`.

### Task 3: 기보 표

**Files:**
- Modify: `src/ui/move-list.js` (전체), `src/styles/app.css`(`.move-list` 규칙)
- Test: `tests/ui/move-list.test.js`

**Interfaces:**
- Produces: `sanLabel(san: string): { role: 'pawn'|'knight'|'bishop'|'rook'|'queen'|'king'|null, text: string }`
- Produces: `moveRows(history: Array<{san, color}>): Array<{ no: number, white: number|null, black: number|null }>` — 값은 history 인덱스.
- `createMoveList(el).render(history, { current, onSelect, grades })` API는 그대로(Task 4·6이 지금처럼 부른다).

- [ ] **Step 1: 실패하는 테스트**
```js
test('기물 수는 기물 글자를 뺀다', () => {
  expect(sanLabel('Nf3')).toEqual({ role: 'knight', text: 'f3' });
  expect(sanLabel('Bxd2+')).toEqual({ role: 'bishop', text: 'xd2+' });
  expect(sanLabel('Kxe2')).toEqual({ role: 'king', text: 'xe2' });
});
test('폰 수는 그대로, 캐슬링은 그림 없음', () => {
  expect(sanLabel('exd5')).toEqual({ role: 'pawn', text: 'exd5' });
  expect(sanLabel('e8=Q+')).toEqual({ role: 'pawn', text: 'e8=Q+' });
  expect(sanLabel('O-O-O')).toEqual({ role: null, text: 'O-O-O' });
});
test('행은 번호|백|흑', () => {
  const h = [{ color: 'white' }, { color: 'black' }, { color: 'white' }];
  expect(moveRows(h)).toEqual([{ no: 1, white: 0, black: 1 }, { no: 2, white: 2, black: null }]);
});
test('흑부터 시작한 기록은 첫 줄 백 칸이 빈다', () => {
  const h = [{ color: 'black' }, { color: 'white' }];
  expect(moveRows(h)).toEqual([{ no: 1, white: null, black: 0 }, { no: 2, white: 1, black: null }]);
});
```
- [ ] **Step 2:** FAIL 확인.
- [ ] **Step 3:** 구현. 렌더: 행 `div.move-row`(grid 38px 1fr 1fr, 높이 31, 아래 선 rgba(0,0,0,.05)), 번호 11px #b0b0ad, 칸마다 `<span class="cg-wrap fig"><piece class="${role} ${color}"></piece></span>`(16px, chessground 기물 이미지 재사용) + 글자 + 등급 아이콘(`ICON_IN_MOVES`, 수 뒤 16px). 현재 수 `.current`: #111 700 + `box-shadow: inset 0 -2px #111`. aria-label·onSelect·목록 안 스크롤은 지금 코드 유지. 피규린 문자(FIGURINE)는 삭제.
- [ ] **Step 4:** PASS, `npm test` 통과 후 커밋 `기보를 번호·백·흑 표와 기물 그림으로`.

### Task 4: 대국 화면 배치

**Files:**
- Modify: `src/screens/play.js:84-138`(템플릿·아래 줄 버튼·메뉴), `menuItems`(270-315), 버튼 연결부(674-692 부근), `src/ui/player-strip.js`(마크업 클래스만), `src/styles/app.css`(`.play`, `.table`, `.side`, `.player-strip`, `.coach-card`, `.chat`, eval 막대)
- Delete use: `createMenu` 사용(파일은 다른 곳에서 쓰면 남긴다)

**Interfaces:**
- Consumes: `createActionLinks` (Task 1), `--board` (Task 2), `createMoveList` (Task 3).

- [ ] **Step 1:** 템플릿을 시안 play-v2 구조로: `.table` = `[data-eval]`(4px) + 보드 열(위 줄 / 보드 / 아래 줄), `.side`(폭 300, 높이 `calc(var(--board) + 104px)`) = `[data-result]` 결과 한 줄(처음엔 hidden) → 코치 글자 블록 → 캡션 `기보` → `[data-moves]`(flex 1, min-height 0) → 이동 줄(대국 중에는 `보드 뒤집기` 아이콘 하나 — 대국 중 이전 수 보기는 지금 없는 기능이라 추가하지 않는다) → 채팅(온라인) → `[data-links]`. 900px 미만은 세로로 쌓고 `.side` 폭 `var(--board)`, 기보 높이 240px.
- [ ] **Step 2:** 링크 항목: 지금 `menuItems()`가 돌려주는 것 앞에 — 끝났으면 `복기하기`(`#/review/${id}/game`로 go), `다시 하기`(지금 `newGame`); 온라인이 아니면 `무르기`(doUndo, disabled `!canUndo()`), `다시 두기`(redo, disabled `!canRedo()`); 온라인이면 끝에 `나가기`(지금 data-exit 핸들러 그대로). `보드 뒤집기`는 링크에서 빼고 이동 줄 아이콘으로. render 때마다 `links.update()`. 아래 줄의 무르기·힌트 아이콘과 `createMenu`·`menu.close()` 호출 제거, `top-exit` 버튼 제거. 지금 `[data-undo]`·`[data-redo]` disabled 갱신 코드는 `links.update()`로 대신한다. Ctrl+Z/Ctrl+Y·H 키는 그대로.
- [ ] **Step 3:** 코치 블록: 박스 없이 `[등급 아이콘] 등급이름  수` 한 줄(13px) + 설명(13px #3a3a3a, 행간 1.55), 그 아래 캡션 링크 `힌트`(showHint, disabled `!canHint()`)와 `다시 두기`(지금 data-retry: doUndo, 지금처럼 필요할 때만 보임). 코치 응답(reply)도 같은 모양.
- [ ] **Step 4:** 플레이어 줄 CSS: 높이 52, 초상 30px 원, 이름 14px 600, 보조(레이팅·색) 12px #8a8a8a, 잡은 기물·`+n`은 작은 회색 그대로, 차례 점 대신 차례인 쪽 이름만 #111(아닌 쪽 #3a3a3a). 시계는 앱에 없으므로 넣지 않는다.
- [ ] **Step 5:** 평가 막대 4px(흑 #111, 백 #e6e6e3, 끝 둥글게, 위아래 52px 여백). 채팅: 말풍선 없이 `이름  내용` 13px, 입력칸은 아래 선 한 줄, 보내기 버튼은 선 아이콘.
- [ ] **Step 6:** `npm test`·`npm run build` 통과. 브라우저: 로컬·봇·코치 대국에서 링크(무르기·다시 두기·무승부·기권·형세 보기·자동 뒤집기)가 지금 메뉴와 같은 일을 하고 disabled가 맞는지, 1100×680·375×812에서 잘리지 않는지 확인. 커밋 `대국 화면 배치: 보드와 오른쪽 기보 열, 캡션 링크`.

### Task 5: 평가 그래프

**Files:**
- Create: `src/ui/eval-graph.js`
- Test: `tests/ui/eval-graph.test.js`

**Interfaces:**
- Consumes: `evalToWhiteWin(ev)` (`src/analysis/winrate.js`, 백 승률 0–100).
- Produces: `graphPoints(evals: Array<object|null>, width: number, height: number): Array<{ ply: number, x: number, y: number }>` — `x = ply / (evals.length - 1) * width`, `y = height * (1 - win / 100)`, 평가가 null인 국면은 건너뛴다.
- Produces: `createEvalGraph(el, { onSelect(ply) }): { render(evals, { current, grades }) }` — SVG 300×56: 바탕 #dcdcd9, 점들 아래 영역 #fff, 선 1px #111, 가운데 기준선 rgba(0,0,0,.12), `grades[i]`가 mistake·miss·blunder면 그 수가 끝난 국면(ply = i + 1)에 등급 색 점 r=3.5(흰 테두리), `current`에 세로선. 누르면 가까운 ply로 `onSelect`. 점이 2개 미만이면 숨긴다.

- [ ] **Step 1: 실패하는 테스트**
```js
test('국면마다 x는 비율, y는 백 승률', () => {
  const ev = [{ cp: 0 }, { cp: 0 }, { cp: 0 }];
  const p = graphPoints(ev, 300, 56);
  expect(p.map((q) => q.x)).toEqual([0, 150, 300]);
  expect(p[0].y).toBeCloseTo(28);
});
test('평가가 없는 국면은 건너뛴다', () => {
  expect(graphPoints([{ cp: 0 }, null, { mate: 2 }], 300, 56).map((q) => q.ply)).toEqual([0, 2]);
});
test('백 메이트는 맨 위', () => {
  expect(graphPoints([{ mate: 3 }, { cp: 0 }], 300, 56)[0].y).toBeCloseTo(0);
});
```
(평가 객체의 실제 필드 이름은 `evalToWhiteWin`이 받는 모양을 따른다 — 다르면 테스트 값을 그 모양으로 맞춘다.)
- [ ] **Step 2:** FAIL → 구현 → PASS. 커밋 `복기 평가 그래프 부품`.

### Task 6: 복기 화면 배치

**Files:**
- Modify: `src/screens/review.js:70-160`(템플릿, 아래 줄 버튼, 메뉴, `renderAnalysis`, `renderCard`), `src/styles/app.css`

**Interfaces:**
- Consumes: Task 1 `createActionLinks`, Task 3 기보, Task 5 `createEvalGraph`, Task 4의 배치 CSS(같은 `.table`/`.side` 클래스).

- [ ] **Step 1:** 템플릿을 시안 review-v2로: `.side` = 결과(`[data-result-title]` 20px 700, 아래 `상대 · 날짜 · 오프닝` 12px #8a8a8a 한 줄로 — 지금 `data-result-sub`·`data-opening` 내용을 ` · `로 잇는다) → `[data-analysis]` → `[data-graph]` → 코치 글자 블록(Task 4 모양) → `기보` → `[data-moves]` → 이동 줄(처음·이전·다음·마지막·뒤집기 선 아이콘, 지금 data-nav 동작 그대로) → 읽기 전용 채팅(있으면) → `[data-links]`. 플레이어 줄은 대국 화면과 같은 모양. 위 `top-back`(게임으로) 버튼은 링크 `게임으로 돌아가기`로 옮긴다.
- [ ] **Step 2:** `renderAnalysis`: 분석 전 → 평평한 검정 `게임 분석하기`/`이어서 분석하기`; 분석 중 → `분석 중 37%` 캡션 + 1px 진행선(채움 #111) + `멈추기` 캡션 링크; 끝 → 정확도 두 숫자(28px 300 tabular, 아래 11px `백 정확도` `흑 정확도`), 박스 없음.
- [ ] **Step 3:** 링크: 지금 메뉴 항목(형세 보기, 최선의 수 화살표 → 라벨 `최선 수 보기`, PGN 내보내기, 게임으로 돌아가기, 이 게임 삭제 → `삭제`)을 `createActionLinks`로. `보드 뒤집기`는 이동 줄 아이콘. 메뉴 제거.
- [ ] **Step 4:** 그래프: `record.evals`로 render, `onSelect` = 지금 수 이동 함수, 수를 옮길 때마다 current 갱신, 분석 진행 중에도 갱신.
- [ ] **Step 5:** `npm test`·`npm run build`. 브라우저: 분석 전·중·후, 그래프 누르기, 등급 아이콘, PGN 내보내기 링크가 지금과 같은 일을 하는지(파일 저장은 실제로 누르지 않고 핸들러 연결만), 1100×680·375×812. 커밋 `복기 화면 배치와 평가 그래프`.

### Task 7: 3D 공용 모듈, 킹, 기물 하나 그리기

**Files:**
- Create: `src/home3d/studio.js`, `src/home3d/single.js`
- Modify: `src/home3d/scene.js`(환경·재질·그림자를 studio.js에서 가져오기, `geos.slice(0, PIECE_COUNT)`), `src/home3d/pieces.js`(캐시), `scripts/build-pieces.js:20-23`, `src/assets/pieces/pieces.bin`, `pieces.json`, `LICENSE.md`
- Test: `tests/home3d/piece-codec.test.js`는 그대로 통과해야 한다.

**Interfaces:**
- Produces (`studio.js`): `studioEnvironment(renderer): WebGLRenderTarget`, `pieceMaterial(): MeshPhysicalMaterial`(color 0x0a0a0b, roughness .16, clearcoat 1, clearcoatRoughness .03, specularIntensity 1), `shadowTexture(): CanvasTexture` — 지금 scene.js의 값 그대로 옮긴다.
- Produces (`pieces.js`): `loadPieceGeometries(): Promise<BufferGeometry[]>` 순서 pawn, knight, bishop, rook, king. 풀린 배열은 모듈 안에 한 번만 받아 두고(실패하면 캐시 비움) 부를 때마다 새 BufferGeometry를 만든다. `PIECE_INDEX = { pawn: 0, knight: 1, bishop: 2, rook: 3, king: 4 }`.
- Produces (`single.js`): `mountPiece(host: HTMLElement, { pieces: Array<'knight'|'bishop'|'king'>, face?: number, sway?: number }): Promise<{ destroy(): void }>` — 투명 WebGL 캔버스 하나, 기물이 여러 개면 가로로 나란히(간격 1.1), 바닥 그림자, `face + sin(t*0.5)*sway`로 고개 돌림(기본 sway 0.35), 카메라 FOV 24·위치 (0, 2.1, 7.2)·보는 점 (0, 0.85, 0)(여럿이면 뒤로 물림), host 크기 ResizeObserver, `visibilitychange`로 멈춤, destroy에서 renderer dispose + forceContextLoss + 캔버스 제거. WebGL·불러오기 실패면 reject(만든 것 정리).

- [ ] **Step 1:** studio.js로 옮기고 scene.js가 쓰게 한 뒤 `npm test` 통과·홈 회전판이 전과 같은지 브라우저 확인. 커밋 `3D 스튜디오 환경을 공용 모듈로`.
- [ ] **Step 2:** **사용자에게 먼저 묻는다**: build-pieces가 Khronos glTF(약 10.8MB)를 다시 받는다. 승인 뒤 `{ name: 'king', node: 'King_B1', extra: 1 }` 추가(노드 이름이 다르면 스크립트 실패 메시지로 확인해 맞춘다) → `npm run build:pieces` → 새 pieces.bin 크기를 커밋 메시지에 적는다. `piece-codec` 테스트 통과, 홈 회전판 그대로인지 확인.
- [ ] **Step 3:** pieces.js 캐시와 `single.js` 구현. 브라우저 확인: 임시로 콘솔에서 `mountPiece`를 불러 나이트·킹 두 개가 그려지고 destroy 뒤 캔버스가 남지 않는지, 홈 ↔ 다른 화면 왕복 때 pieces.bin 요청이 한 번뿐인지(network). 커밋 `킹 기물 추가, 기물 하나를 그리는 3D 부품`.

### Task 8: 봇·코치 설정 화면

**Files:**
- Modify: `src/screens/setup.js`, `src/styles/app.css`(`.setup*`)

**Interfaces:**
- Consumes: `mountPiece` (Task 7), 지금 setup.js의 선택 상태·시작 동작.

- [ ] **Step 1:** 시안 setup.html?v=bot|coach 구조: `.setup` = `.setup-stage`(520×600) + `.setup-form`(380px). 폼: 캡션 `BOT`/`COACH` → h1 30px 700 `봇과 플레이`/`코치와 플레이` → 캡션 `내 색` + `백 · 흑 · 무작위` 글자 라디오(선택: #111 700 + 아래 2px 줄, 킹 그림 삭제) → 캡션 `봇 레이팅` 3열 격자(칸 높이 62, 모서리 12, 숫자 17px 600 + 단계 이름 11px, 선택 칸 검정 채움) 또는 캡션 `코치` 목록(행 46px, 초상 26px + 이름 + 오른쪽 `1200 · 중급`, 선택 행 700) → 검정 `시작`. radiogroup·키보드 동작은 지금 그대로.
- [ ] **Step 2:** 무대: 봇 `mountPiece(stage, { pieces: ['knight'], face: Math.PI + 0.45 })`, 코치 `{ pieces: ['bishop'], face: 0.4 }`. 화면을 떠나면 destroy, 불러오는 중 떠나면 resolve 직후 destroy. 실패하면 무대를 비운다(폼은 그대로). 900px 미만: 무대가 위, 높이 260px.
- [ ] **Step 3:** `npm test`·`npm run build`. 브라우저: 두 화면, 시작 동작, 375×812, pieces.bin 요청을 막았을 때 폼만 보이는지. 커밋 `봇·코치 설정 화면: 3D 기물과 캡션 폼`.

### Task 9: 대국 결과 카드

**Files:**
- Create: `src/ui/result-card.js`
- Delete: `src/ui/result-overlay.js`
- Modify: `src/screens/play.js:540-556`(flashResult 자리), `[data-result]` 표시, `src/styles/app.css`
- Test: `tests/ui/result-card.test.js`

**Interfaces:**
- Produces: `resultPieces(result: '1-0'|'0-1'|'1/2-1/2'|string): Array<'king'>` — 승패면 `['king']`, 무승부면 `['king', 'king']`.
- Produces: `openResultCard(host: HTMLElement, { title, subtitle, result, onReview(), onAgain() }): () => void` — 유리 카드(폭 380, 모서리 26, 시안 값), 3D 자리 316×300에 `mountPiece(…, { pieces: resultPieces(result), sway: 0.25 })`, 제목 30px 700, 부제 캡션, 검정 `복기하기`, 캡션 링크 `다시 하기 · 홈으로`(홈은 `go('#/')`). 저절로 닫히지 않음, 바깥 누르기·Esc로 닫기(닫는 클릭이 보드로 가지 않게 로비 팝업과 같은 방식). 닫기 함수는 3D destroy 포함.

- [ ] **Step 1: 실패하는 테스트**
```js
test('이기고 지면 킹 하나, 무승부면 둘', () => {
  expect(resultPieces('1-0')).toEqual(['king']);
  expect(resultPieces('0-1')).toEqual(['king']);
  expect(resultPieces('1/2-1/2')).toEqual(['king', 'king']);
});
```
- [ ] **Step 2:** FAIL → 구현 → PASS.
- [ ] **Step 3:** play.js: `ended && !wasFinished`일 때 `clearFlash = openResultCard(…)`(상대가 나간 경우 제목·부제는 지금 문구 그대로), 무르기로 다시 열리면 지금처럼 `clearFlash?.()`. 남은 표시 `[data-result]`: 끝난 동안 결과 한 줄(`백 승 · 체크메이트`)을 보이고, 링크 줄의 `복기하기 · 다시 하기`(Task 4)와 함께 끝난 대국을 기록에서 다시 열었을 때도 보인다(카드는 그 자리에서 끝났을 때만). `result-overlay.js` 삭제, import 정리.
- [ ] **Step 4:** `npm test`·`npm run build`. 브라우저: 봇에게 기권해 카드 확인, 바깥 클릭·Esc로 닫힘(보드에 클릭이 안 감), 무르기로 카드 사라짐, 기록에서 다시 열면 카드 없음, pieces.bin을 막으면 기물 없이 카드만. 커밋 `대국 결과 유리 카드와 3D 킹`.

### Task 10: 문서와 마무리 확인

**Files:**
- Modify: `docs/design.md`(화면 설명에 이번 개편 메모), 메모리는 실행하는 쪽이 갱신

- [ ] **Step 1:** `docs/design.md`에 2026-12-14 화면 개편(기보 표, 캡션 링크, 결과 카드, 설정 3D, 보드 크기 규칙) 몇 줄 추가.
- [ ] **Step 2:** 전체 확인: `npm test`, `npm run build`(three가 홈·설정·결과에서만 쓰는 청크에 있는지), 브라우저에서 홈 → 봇 설정 → 대국 → 결과 → 복기 → 프로필을 1440×900·1100×680·375×812로 한 바퀴. 커밋 `화면 개편 문서`.
