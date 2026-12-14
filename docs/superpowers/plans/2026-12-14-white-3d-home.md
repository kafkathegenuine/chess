# 흰 3D 홈과 사이드바 없는 앱 — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 사이드바를 없애고, 흰 배경에 검은 3D 기물 회전판이 있는 홈, 대전 기록·설정·계정을 모은 프로필 페이지, 흰 톤의 나머지 화면과 새 마우스 포인터를 만든다.

**Architecture:**
- 3D 홈은 `src/home3d/`에 둔다. 이 폴더는 순수 계산 모듈(회전판 수학, 기물 모양 인코딩)과 three.js 렌더러로 나뉜다. 홈 화면이 `import()`로 불러오므로 다른 화면은 three.js를 받지 않는다.
- 기물 모양은 개발할 때 한 번 돌리는 스크립트로 원본 glTF에서 뽑는다. 결과는 작은 바이너리로 저장소에 넣는다.
- 앱 틀은 사이드바 대신 모든 화면에 공통인 상단 막대(캡션 로고와 로그인·사진)를 쓴다. 대전 기록·설정·계정은 `#/profile` 한 화면으로 옮긴다.

**Tech Stack:** Vite 8, 순수 JS(ES modules), three.js(새로 추가), chessground, Vitest(node 환경), Supabase·trystero(기존)

**Spec:** `docs/superpowers/specs/2026-12-14-white-3d-home-design.md` (실행하는 사람은 이 문서와 스펙을 함께 읽는다)

**확정 시안(참고용, git 제외):** `.superpowers/brainstorm/3722-1797225928/content/home-pieces-v12.html`. 렌더링, 회전판, 포인터의 동작 코드가 들어 있다. 구현할 때 그대로 옮겨 쓰면 된다.

## Global Constraints

- 작업 브랜치: `feat/white-3d-home` (main에서 분기). 각 Task 끝에 커밋한다.
- 배경은 페이지(`html`)가 `#fff`로 칠한다. WebGL은 `alpha: true`이고 clear alpha는 0이다. 톤 보정(Neutral)이 배경에 닿으면 안 된다.
- 옆 기물 흐림은 기물별 2D 캔버스에 CSS `filter: blur()`를 거는 방식으로만 한다. BokehPass나 EffectComposer는 쓰지 않는다.
- 회전판 수치: 가운데 배율 1.15, 옆 0.5배, 간격 1.75, 두 칸 넘게 떨어지면 0.6배로 좁힘, 뒤로 물러남 1.6, 흐림 최대 1.6px, 경계 고무줄 0.3, 보간 `1 - 0.0008^dt`, 고개 돌림 ±0.45rad, 누름 0.35초에 높이 0.1.
- 카메라: FOV 26, 위치 (0, 2.3, 10.5), 바라보는 점 (0, 0.8, 0). 재질: `MeshPhysicalMaterial` 색 `#0a0a0b`, roughness 0.16, clearcoat 1, clearcoatRoughness 0.03.
- 기물 순서와 모드: 0 폰=local, 1 나이트=bot, 2 비숍=coach, 3 룩=online. 처음 선택은 1(나이트)이다.
- 기물 모양 출처: Khronos glTF-Sample-Assets `Models/ABeautifulGame` (CC-BY 4.0). 노드는 `Pawn_Body_B1`(자식 포함), `Knight_B1`, `Bishop_B1`, `Castle_B1`이다. 나이트 키는 1.8, 폰은 1.35배, 기준점은 받침 바닥 가운데다. 원본 법선을 그대로 쓴다.
- 캡션 글자: 로고 11px/600/자간 0.34em/대문자/`#3a3a3a`, 로고 이미지는 `src/assets/logo.png`에 `filter: brightness(0)`과 높이 22px. `로그인` 12px/500/자간 0.08em/`#3a3a3a`, 마우스를 올리면 `#000`. 사진 28px 원형. 모드 이름 20px/700.
- 로비: 얼굴 22px, 6px 겹침, 1.5px 흰 테두리, 최대 3개. 녹색 점 `#34c759` 8px. 팝업 모서리 26px, 반투명 흰색과 `backdrop-filter: blur`.
- 쓰면 안 되는 것: 유광 캡슐 버튼, 광택 그라데이션 글자, 카드, 장식용 구분선, 설명 글, 손 모양이나 주먹 모양 커서.
- 글꼴은 Pretendard만, `color-scheme: light`, 다크 모드 없음.
- 대국 중 이동은 반드시 `go()`(`src/router.js`)를 거친다(leave guard 유지).
- 기존 테스트 194개를 포함해 `npm test` 전체가 통과해야 한다. `npm run build`도 성공해야 한다.

## Review Focus

1. **WebGL을 못 쓰거나 기물 파일을 못 불러올 때:** 홈이 비면 안 된다. 네 모드가 글자 버튼으로 보이고, 눌러서 시작할 수 있어야 한다. (Task 6 브라우저 확인 6-d)
2. **가운데 기물을 빠르게 두 번 누를 때:** 대국이 두 개 만들어지거나 찾기가 꼬이면 안 된다. 진행 중인 동작이 있으면 두 번째 누름은 무시한다. (Task 6 브라우저 확인 6-c)
3. **홈을 여러 번 오갈 때:** WebGL 컨텍스트, 지오메트리, 리스너가 쌓이면 안 된다. 홈을 떠나면 찾기도 멈춘다. (Task 5 `destroy()`, Task 6 브라우저 확인 6-e)
4. **탭이 안 보일 때나 창 크기를 바꿀 때:** 안 보이면 그리기를 멈추고, 크기를 바꾸면 캔버스와 카메라가 따라가야 한다. 좁은 폭(375px)에서도 네 기물이 화면 밖으로 크게 잘리면 안 된다. (Task 5 브라우저 확인)
5. **로비 기록 동기화로 옛 메시지가 들어올 때:** 녹색 점이 켜지면 안 된다. 내 메시지에도 켜지면 안 된다. (Task 6 `hasUnreadSince` 테스트)

---

### Task 1: 회전판 계산 (순수 함수)

**Files:**
- Create: `src/home3d/carousel.js`
- Test: `tests/home3d/carousel.test.js`

**Interfaces:**
- Produces:
  - `export const PIECE_COUNT = 4`
  - `layoutPiece(index: number, offset: number) → { scale: number, x: number, z: number, blur: number, near: number }`. `scale`은 1.15가 곱해진 최종 배율, `blur`는 px, `near`는 0..1로 고개 돌림 세기(가운데 1, |d|≥0.5이면 0).
  - `rubberBand(offset: number, count = PIECE_COUNT) → number`. 0 미만과 count-1 초과 구간을 0.3배로 줄인다.
  - `settleIndex(offset: number, velocity: number, count = PIECE_COUNT) → number`. velocity는 px/ms이고, 오른쪽으로 끌면 양수다. 결과는 `round(clamp(offset - clamp(velocity*0.6, -1, 1), 0, count-1))`이다.
  - `approach(current: number, target: number, dt: number) → number`. 값은 `current + (target-current)*(1 - 0.0008**dt)`이다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```js
import { describe, it, expect } from 'vitest';
import { layoutPiece, rubberBand, settleIndex, approach } from '../../src/home3d/carousel.js';

describe('layoutPiece', () => {
  it('centers the selected piece at full size, sharp', () => {
    const p = layoutPiece(1, 1);
    for (const [k, v] of Object.entries({ scale: 1.15, x: 0, z: 0, blur: 0, near: 1 })) expect(p[k]).toBeCloseTo(v);
  });
  it('puts a neighbour at half size, pushed back and blurred', () => {
    const p = layoutPiece(2, 1);
    expect(p.scale).toBeCloseTo(0.575);
    expect(p.x).toBeCloseTo(1.75);
    expect(p.z).toBeCloseTo(-1.6);
    expect(p.blur).toBeCloseTo(1.6);
    expect(p.near).toBe(0);
  });
  it('tightens spacing beyond one slot', () => {
    expect(layoutPiece(3, 1).x).toBeCloseTo(1.75 + 1.75 * 0.6);
    expect(layoutPiece(0, 3).x).toBeCloseTo(-(1.75 + 2 * 1.75 * 0.6));
  });
  it('eases size between slots (smoothstep)', () => {
    expect(layoutPiece(1, 1.5).scale).toBeCloseTo(1.15 * 0.75);
  });
});

describe('rubberBand', () => {
  it('leaves the valid range alone and resists past the ends', () => {
    expect(rubberBand(2.2)).toBe(2.2);
    expect(rubberBand(-1)).toBeCloseTo(-0.3);
    expect(rubberBand(4)).toBeCloseTo(3.3);
  });
});

describe('settleIndex', () => {
  it('snaps to the nearest slot when released slowly', () => {
    expect(settleIndex(1.4, 0)).toBe(1);
  });
  it('moves at most one extra slot for a fast flick', () => {
    expect(settleIndex(1.1, -50)).toBe(2);
    expect(settleIndex(1.1, 50)).toBe(0);
  });
  it('never leaves the ends', () => {
    expect(settleIndex(-0.3, 10)).toBe(0);
    expect(settleIndex(3.3, -10)).toBe(3);
  });
});

describe('approach', () => {
  it('moves part of the way and lands on target over time', () => {
    const a = approach(0, 1, 0.1);
    expect(a).toBeGreaterThan(0.4);
    expect(a).toBeLessThan(0.6);
    let v = 0;
    for (let i = 0; i < 120; i++) v = approach(v, 1, 1 / 60);
    expect(v).toBeCloseTo(1, 3);
  });
});
```

- [ ] **Step 2: 실패하는지 확인**

Run: `npx vitest run tests/home3d/carousel.test.js`
Expected: FAIL (모듈 없음)

- [ ] **Step 3: `src/home3d/carousel.js` 구현**

시안 v12의 `layout()`과 같은 식을 쓴다. `ad = min(|i-offset|, 1)`, `k = ad²(3-2ad)`, `scale = (1 - 0.5k)·1.15`, `x = sign(d)·(ad·1.75 + max(|d|-1, 0)·1.75·0.6)`, `z = -k·1.6`, `blur = k·1.6`, `near = max(0, 1-|d|·2)`이다. 상수는 파일 위에 이름을 붙여 둔다.

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run tests/home3d/carousel.test.js`
Expected: PASS

- [ ] **Step 5: 커밋**

```bash
git add src/home3d/carousel.js tests/home3d/carousel.test.js
git commit -m "3D 홈 회전판 계산 추가"
```

---

### Task 2: 기물 모양 파일 (인코딩, 추출 스크립트, 결과물)

**Files:**
- Create: `src/home3d/piece-codec.js`, `scripts/build-pieces.js`, `src/assets/pieces/pieces.bin`, `src/assets/pieces/pieces.json`, `src/assets/pieces/LICENSE.md`
- Test: `tests/home3d/piece-codec.test.js`

**Interfaces:**
- Produces:
  - `encodePieces(pieces: Array<{ name: string, positions: Float32Array, normals: Float32Array, indices: Uint32Array }>) → { manifest: object, buffer: ArrayBuffer }`
  - `decodePieces(manifest: object, buffer: ArrayBuffer) → Array<{ name, positions: Float32Array, normals: Float32Array, indices: Uint16Array|Uint32Array }>`
  - 형식은 위치를 전체 bbox 기준 Int16으로 양자화하고, 법선은 Int8, 인덱스는 정점이 65535개 이하면 Uint16을 쓴다. manifest에는 각 기물의 이름, 개수, 바이트 오프셋, 양자화 min/scale을 담는다. 오프셋은 4바이트로 정렬한다.
  - 이름은 `pawn`, `knight`, `bishop`, `rook` 순서로 고정이다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```js
import { describe, it, expect } from 'vitest';
import { encodePieces, decodePieces } from '../../src/home3d/piece-codec.js';

const tri = (name, s) => ({
  name,
  positions: new Float32Array([0, 0, 0, s, 0, 0, 0, s * 2, -0.5]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0.6, 0, 0.8]),
  indices: new Uint32Array([0, 1, 2]),
});

describe('piece codec', () => {
  it('round-trips names, indices and geometry within quantization error', () => {
    const src = [tri('pawn', 1), tri('knight', 1.8)];
    const { manifest, buffer } = encodePieces(src);
    const out = decodePieces(JSON.parse(JSON.stringify(manifest)), buffer);
    expect(out.map((p) => p.name)).toEqual(['pawn', 'knight']);
    expect([...out[1].indices]).toEqual([0, 1, 2]);
    out[1].positions.forEach((v, i) => expect(v).toBeCloseTo(src[1].positions[i], 3));
    out[1].normals.forEach((v, i) => expect(v).toBeCloseTo(src[1].normals[i], 1));
  });
  it('is much smaller than raw float data for big meshes', () => {
    const n = 30000;
    const big = { name: 'rook', positions: new Float32Array(n * 3).map(Math.random), normals: new Float32Array(n * 3), indices: new Uint32Array(n).map((_, i) => i) };
    const { buffer } = encodePieces([big]);
    expect(buffer.byteLength).toBeLessThan(n * 3 * 4 * 2 * 0.6);
  });
});
```

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/home3d/piece-codec.test.js` → FAIL

- [ ] **Step 3: `piece-codec.js` 구현** (DOM·three 의존 없음, node와 브라우저 공용)

- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS

- [ ] **Step 5: `scripts/build-pieces.js` 작성** (node 스크립트, 의존성 없이 `fetch` 사용)

원본 `ABeautifulGame.gltf`와 `.bin`을 GitHub raw에서 받는다(`https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ABeautifulGame/glTF/`). 받은 파일은 메모리에서만 쓰고 저장소에 넣지 않는다. 처리는 다음과 같다.
1. 노드 4개(Global Constraints 참고)와 그 자식의 mesh primitive에서 POSITION, NORMAL, indices를 읽는다.
2. 조상까지 이어지는 노드 변환(matrix 또는 TRS)을 곱해서 적용한다. 법선은 회전만 적용하고 정규화한다.
3. 기물마다 하나로 합친다.
4. 받침 기준으로 맞춘다. 맨 아래 5% 높이에 있는 정점들의 x·z 평균을 원점으로 옮기고, 최소 y를 0으로 맞춘다.
5. 배율을 정한다. 나이트 키가 1.8이 되는 배율 하나를 네 기물에 똑같이 쓰고, 폰은 거기에 1.35배를 더한다.
6. `encodePieces`로 인코딩해 `src/assets/pieces/`에 쓴다.

스크립트 맨 위 주석에 출처와 CC-BY 4.0을 적고, `LICENSE.md`에 출처, 저작자 표기, 라이선스 링크를 적는다. 저작자 표기는 원본 저장소의 LICENSE·README를 그대로 옮긴다. `package.json`에는 `"build:pieces": "node scripts/build-pieces.js"`를 추가한다.

- [ ] **Step 6: 스크립트 실행 — 실행 전에 사용자에게 다운로드 허락을 받는다** (GitHub raw에서 약 11MB를 받음)

Run: `npm run build:pieces`
Expected: `src/assets/pieces/pieces.bin`(수백 KB 이하)과 `pieces.json`이 생기고, 콘솔에 네 기물의 정점 수와 키(knight 1.8)가 찍힌다.

- [ ] **Step 7: 커밋**

```bash
git add src/home3d/piece-codec.js tests/home3d/piece-codec.test.js scripts/build-pieces.js src/assets/pieces package.json
git commit -m "3D 기물 모양 파일과 추출 스크립트 추가 (A Beautiful Game, CC-BY 4.0)"
```

---

### Task 3: 프로필 페이지와 경로

**Files:**
- Create: `src/screens/profile.js`, `src/ui/game-history.js`, `src/ui/profile-editor.js`, `src/ui/settings-panel.js`
- Modify: `src/router.js` (redirect 표), `src/main.js` (경로), `src/screens/settings.js` → 내용을 `settings-panel.js`로 옮기고 파일 삭제, `src/ui/profile-dialog.js` → 내용을 `profile-editor.js`로 옮기고 파일 삭제, `src/ui/sidebar.js`(프로필 메뉴의 "프로필 수정"과 "설정"이 `go('#/profile')`로 가게. 사이드바 자체는 Task 4에서 지운다)
- Test: `tests/router.test.js`, `tests/ui/game-history.test.js`

**Interfaces:**
- Produces:
  - `router.js`: `export const REDIRECTS = { '#/settings': '#/profile', '#/history': '#/profile' }`, `export function resolveRedirect(hash: string) → string|null`
  - `game-history.js`: `sortHistory(games: Record[]) → Record[]` (진행 중인 게임이 먼저, 그다음 `createdAt` 최신순, 원본 배열은 그대로), `mountGameHistory(host: HTMLElement) → () => void`. 행 모양과 링크 규칙은 지금 `sidebar.js`의 `renderGames`와 같고, 진행 중 행은 '두는 중'이다. `games-changed` 이벤트를 받으면 다시 그린다.
  - `profile-editor.js`: `mountProfileEditor(host) → () => void` (지금 `openProfileDialog`의 아바타 선택, 사진 올리기, 닉네임을 모달 없이 페이지 안에 그린다)
  - `settings-panel.js`: `mountSettingsPanel(host) → void` (지금 `settings.mount`의 내용 그대로)
  - `profile.js`: 화면 모듈 `mount(container) → unmount`
- 섹션 순서: 손님이면 ① 계정(구글 로그인 버튼, `cloudEnabled`가 false면 섹션 숨김) ② 내 프로필 ③ 대전 기록 ④ 설정 ⑤ 만든 것들. 로그인했으면 ① 내 프로필 ② 대전 기록 ③ 설정 ④ 계정(동기화 상태, 로그아웃) ⑤ 만든 것들. `sync-changed` 이벤트를 받으면 다시 그린다.
- "만든 것들": `3D 기물: "A Beautiful Game" — Khronos Group glTF Sample Assets, CC BY 4.0` 한 줄과 라이선스 링크.

- [ ] **Step 1: 실패하는 테스트 쓰기**

`tests/router.test.js`에 추가:
```js
import { resolveRedirect } from '../src/router.js';
describe('resolveRedirect', () => {
  it('sends old settings and history paths to the profile page', () => {
    expect(resolveRedirect('#/settings')).toBe('#/profile');
    expect(resolveRedirect('#/history')).toBe('#/profile');
    expect(resolveRedirect('#/profile')).toBeNull();
  });
});
```
`tests/ui/game-history.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { sortHistory } from '../../src/ui/game-history.js';
describe('sortHistory', () => {
  it('puts the ongoing game first, then newest first, without mutating', () => {
    const games = [
      { id: 'a', status: 'finished', createdAt: '2026-12-01T00:00:00Z' },
      { id: 'b', status: 'ongoing', createdAt: '2026-11-01T00:00:00Z' },
      { id: 'c', status: 'finished', createdAt: '2026-12-10T00:00:00Z' },
    ];
    expect(sortHistory(games).map((g) => g.id)).toEqual(['b', 'c', 'a']);
    expect(games[0].id).toBe('a');
  });
});
```
`game-history.js`가 import 하는 모듈이 node 테스트에서 문제를 일으키면(DOM, trystero), `sortHistory`를 `src/ui/history-order.js`로 분리하고 테스트도 그 파일을 import 한다.

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/router.test.js tests/ui/game-history.test.js` → FAIL

- [ ] **Step 3: 구현**

`main.js`에서 `#/history`와 `#/settings` 경로를 지우고 `{ pattern: '#/profile', screen: profile }`를 추가한다. 라우터 `render`가 `resolveRedirect`의 결과가 있으면 `location.replace`로 보내게 한다. 기존 `redirect()` 헬퍼는 지운다. 화면 스타일은 지금 앱 CSS 변수로 둔다. 흰 톤은 Task 4에서 바꾼다.

- [ ] **Step 4: 통과 확인** — Run: `npm test` → 전부 PASS

- [ ] **Step 5: 브라우저 확인** (`npm run dev`)
  - `#/profile`에서 닉네임과 아바타를 바꾸면 반영되는지 본다.
  - 기록 행을 누르면 대국이나 복기로 가는지 본다.
  - 보드 색을 바꾸고, PGN을 내보내고 가져와 본다.
  - `#/settings`를 열면 `#/profile`로 바뀌는지 본다.

- [ ] **Step 6: 커밋** — `git commit -m "프로필 페이지에 대전 기록·설정·계정 모으기"`

---

### Task 4: 사이드바 없는 흰 앱 틀과 포인터

**Files:**
- Create: `src/ui/topbar.js`, `src/styles/cursor.css`
- Modify: `index.html`, `src/main.js`, `src/styles/app.css`, `src/screens/play.js`·`src/screens/review.js`(로고와 겹치는 부분만)
- Delete: `src/ui/sidebar.js`

**Interfaces:**
- Consumes: `go()` (`src/router.js`), `avatarPortrait()` (`src/ui/portrait.js`), `getSyncState()`, `cloudEnabled`
- Produces: `createTopbar(host: HTMLElement) → void`. 왼쪽 로고를 누르면 `go('#/')`, 오른쪽은 손님이면 `로그인` 글자, 로그인했으면 28px 사진을 두고 둘 다 `go('#/profile')`로 간다. `profile-changed`와 `sync-changed` 이벤트를 받으면 다시 그린다. 막대는 `position: fixed`이고 배경이 없으며 모든 화면에 하나뿐이다.

- [ ] **Step 1: `index.html`** — `.shell`과 `#sidebar`를 지우고 `<div id="topbar"></div><div id="app"></div>`로 바꾼다.

- [ ] **Step 2: `main.js`**
  - `createSidebar`를 지우고 `createTopbar(document.getElementById('topbar'))`를 부른다.
  - 앱을 열 때 진행 중인 게임으로 보내던 블록(`getOngoingGame` 사용)을 지운다.
  - 구글 로그인에서 돌아오는 처리는 그대로 둔다.

- [ ] **Step 3: `app.css` 흰 톤**
  - `:root` 변수를 바꾼다: `--bg:#fff`, `--surface:#f5f5f4`, `--surface-hover:#ececeb`, `--line:rgba(0,0,0,.08)`, `--text:#111`, `--soft:#8a8a8a`, `color-scheme: light`. `--win`과 `--loss`는 흰 배경에서 읽히게 진하게 조정한다.
  - 사이드바 관련 규칙(`.sidebar`, `.sb-*`, `.shell`, `sb-collapsed`, `sb-open`, `--sidebar-w`)을 모두 지운다.
  - `--board-size`에서 `--sidebar-w`를 빼고, 상단 막대 높이(약 64px)를 위아래 여백에 반영한다.
  - 캡션 클래스(`.caption`, `.logo`)를 Global Constraints 값으로 추가한다.

- [ ] **Step 4: `cursor.css`** — 시안 v12의 `--cur`, `--cur-down` 값과 적용 규칙을 그대로 옮기고 `main.js`에서 import 한다. 입력칸(`input`, `textarea`)은 `cursor: text`, 비활성 버튼은 같은 포인터다.

- [ ] **Step 5: 대국·복기 화면** — 배치는 그대로 두고, 왼쪽 위 로고가 플레이어 줄이나 보드와 겹치지 않는지만 고친다. 기존 다크 전용 색(하드코딩된 hex)이 흰 배경에서 안 보이면 변수로 바꾼다.

- [ ] **Step 6: 테스트와 빌드** — Run: `npm test && npm run build` → 모두 성공

- [ ] **Step 7: 브라우저 확인**
  - 모든 화면에 사이드바가 없는지, 로고와 `로그인`이 보이는지 본다.
  - 대국 중 로고를 누르면 "대전이 진행 중입니다. 저장하시겠습니까?"가 뜨는지 본다.
  - 앱을 새로 열면 진행 중인 게임이 있어도 홈이 뜨는지 본다.
  - 포인터가 버튼과 보드에서 화살표로 나오는지, 입력칸에서는 세로 막대인지 본다.
  - 375px 폭에서 보드가 잘리지 않는지 본다.

- [ ] **Step 8: 커밋** — `git commit -m "사이드바를 없애고 흰 톤 앱 틀과 새 포인터 적용"`

---

### Task 5: 3D 회전판 컴포넌트

**Files:**
- Create: `src/home3d/scene.js`, `src/home3d/pieces.js`
- Modify: `package.json` (`npm install three`)

**Interfaces:**
- Consumes: Task 1 `layoutPiece`, `rubberBand`, `settleIndex`, `approach`, `PIECE_COUNT`. Task 2 `decodePieces`, `src/assets/pieces/pieces.json`, `pieces.bin`(Vite `?url`로 import 해서 fetch).
- Produces:
  - `pieces.js`: `loadPieceGeometries() → Promise<THREE.BufferGeometry[]>` (순서는 pawn, knight, bishop, rook. 법선은 다시 계산하지 않는다)
  - `scene.js`: `mountCarousel(host: HTMLElement, opts: { index: number, onChange(index: number): void, onActivate(index: number): void }) → Promise<{ select(index: number): void, press(): void, destroy(): void }>`
    - 기물을 다 불러온 뒤에 resolve 한다. WebGL이 없거나 불러오기에 실패하면 reject 한다(홈이 대체 화면으로 바꾼다).
    - `onChange`는 가운데 칸이 바뀔 때마다(반올림한 offset 기준) 부른다. `onActivate`는 가운데 기물을 누르면 0.35초 들림이 끝난 뒤 부른다.
    - `press()`는 들림 애니메이션만 실행한다. 키보드 Enter용이다.
    - `destroy()`는 rAF, 리스너(pointer, key, resize, visibilitychange), 캔버스 5장, 렌더러(`dispose` + `forceContextLoss`), 지오메트리, 재질, 환경맵, 그림자 텍스처를 모두 해제한다.

- [ ] **Step 1: three 추가** — Run: `npm install three` → `package.json` dependencies에 추가됐는지 확인

- [ ] **Step 2: `pieces.js` 구현** — `decodePieces` 결과로 `BufferGeometry`를 만든다. Int16과 Int8을 normalized 속성으로 쓰거나 Float32로 풀어도 된다. 양자화 min과 scale을 되돌리는 변환을 적용한다.

- [ ] **Step 3: `scene.js` 구현** — 시안 v12의 렌더링 부분을 옮긴다.
  - 스튜디오 환경맵: 어두운 방과 소프트박스 다섯 개, PMREM sigma 0.015.
  - 그림자 판: 원형 그라데이션 1.9×1.9.
  - 기물별 2D 캔버스 4장과 입력용 투명 WebGL 캔버스. 2D 캔버스의 z 순서는 음수로 둬서 홈의 글자와 버튼 아래에 오게 한다.
  - 끌기, 누르기, ←→ 키. 매 프레임 `layoutPiece`로 배치한다.
  - 기물별 바라보는 방향: 폰 0.4, 나이트 π+0.45, 비숍 0.4, 룩 0.15. 고개 돌림은 `face + sin(t·0.35)·0.45·near`다.
  - `document.hidden`이면 rAF를 멈추고, 다시 보이면 이어 간다.
  - `host` 크기 기준으로 resize를 처리한다.

- [ ] **Step 4: 브라우저 확인용 임시 연결** — 홈은 Task 6에서 바꾸므로, 개발 중에만 `#/` 화면 위에 `mountCarousel(document.body, …)`을 임시로 붙여 확인한다. 커밋 전에 지운다. 확인할 것:
  - 배경이 순백인지 본다(개발자 도구로 픽셀 `#ffffff`).
  - 옆 기물의 흐림이 부드러운지 본다.
  - 끌기, 누르기, 키보드가 되는지 본다.
  - 탭을 숨겼다 돌아오면 다시 그려지는지 본다.
  - 창 크기를 바꾸면 따라가는지, 375px 폭도 본다.
  - `destroy()` 뒤에 캔버스가 사라지고 콘솔 오류가 없는지 본다.

- [ ] **Step 5: 테스트와 빌드** — Run: `npm test && npm run build` → 성공. three가 홈 청크에만 들어가는지 빌드 출력에서 확인한다. 이 시점에는 아직 import 하는 곳이 없으니 Task 6에서 다시 본다.

- [ ] **Step 6: 커밋** — `git commit -m "3D 기물 회전판 컴포넌트 추가"`

---

### Task 6: 새 홈 화면 (모드 시작, 온라인 찾기, 로비)

**Files:**
- Create: `src/net/lobby-unread.js`, `src/ui/lobby-popover.js`
- Modify: `src/screens/home.js` (새로 씀), `src/styles/app.css` (옛 홈 스타일 `.home*`, `.mode*`, `.resume*`, `.hall*` 제거, 새 스타일 추가)
- Test: `tests/net/lobby-unread.test.js`

**Interfaces:**
- Consumes: Task 5 `mountCarousel` (`import('../home3d/scene.js')`로 불러옴), `startGame`(`src/game-start.js`), `startSeek`/`stopSeek`/`seekingSince`/`onOnlineChange`(`src/net/online-game.js`), `getStatus`/`onPeopleChange`/`getSelfId`(`src/net/lobby.js`), `onLobbyChat`/`sendLobbyChat`/`canLobbyChat`(`src/net/lobby-chat.js`), `avatarPortrait`
- Produces:
  - `lobby-unread.js`: `hasUnreadSince(messages: {from: string, at: number}[], since: number, selfId: string|null) → boolean`. `at > since`이고 `from !== selfId`인 메시지가 하나라도 있으면 true다.
  - `lobby-popover.js`: `mountLobby(host: HTMLElement) → () => void`. 얼굴 묶음 버튼, 녹색 점, 유리 팝업(채팅과 접속자 목록)이다. 채팅과 접속자 렌더링은 옛 `home.js`의 `renderChat`, `renderPeople`, `renderChatInput`을 옮기되 닉네임 고치기는 뺀다(프로필 페이지로 옮겼음). `since`는 마운트한 시각으로 시작하고, 팝업을 열 때마다 `Date.now()`로 갱신한다. 팝업 바깥을 누르거나 Esc를 누르면 닫힌다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```js
import { describe, it, expect } from 'vitest';
import { hasUnreadSince } from '../../src/net/lobby-unread.js';
const m = (from, at) => ({ from, at, id: `${from}${at}`, text: 'x', name: from });
describe('hasUnreadSince', () => {
  it('is true for a message from someone else after the mark', () => {
    expect(hasUnreadSince([m('bob', 200)], 100, 'me')).toBe(true);
  });
  it('ignores history older than the mark (synced on connect)', () => {
    expect(hasUnreadSince([m('bob', 50), m('ann', 99)], 100, 'me')).toBe(false);
  });
  it('ignores my own messages', () => {
    expect(hasUnreadSince([m('me', 200)], 100, 'me')).toBe(false);
  });
  it('is false for no messages', () => {
    expect(hasUnreadSince([], 100, 'me')).toBe(false);
  });
});
```

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/net/lobby-unread.test.js` → FAIL

- [ ] **Step 3: `lobby-unread.js` 구현** (import 없음) → 같은 명령으로 PASS 확인

- [ ] **Step 4: `home.js` 새로 쓰기**
  - 마크업: 회전판 자리, 기물 아래 모드 이름(`로컬`·`봇`·`코치`·`온라인`), 왼쪽 아래 로비(`mountLobby`). 로고와 로그인은 Task 4의 상단 막대가 맡는다.
  - `onActivate(i)`의 동작:
    - 0: `startGame({ mode: 'local' })` 후 `navigate('#/game/'+id)`
    - 1, 2: `navigate('#/setup/bot')`, `navigate('#/setup/coach')`
    - 3: 찾는 중이면 `stopSeek()`, 아니면 로비 상태가 `'ready'`일 때만 `startSeek()`
    - 진행 중인 동작(`busy`)이 있으면 무시한다.
  - 이름 자리 상태:
    - 룩이 가운데에 있고 찾는 중이면 경과 시간 `m:ss`를 1초마다 갱신한다.
    - 룩이 가운데에 있고 로비가 `'connecting'`이면 이름 아래에 작게 `연결하는 중`, `'error'`이면 `연결하지 못했어요`를 띄운다.
    - 그 밖에는 모드 이름만 둔다.
  - `mountCarousel`이 reject 하면 같은 자리에 글자 버튼 네 개(`로컬 봇 코치 온라인`, 캡션 스타일)를 두고, 같은 `onActivate`를 쓴다.
  - 불러오는 동안에는 빈 자리로 둔다(손으로 깎은 모양을 보이지 않음).
  - unmount할 때: `stopSeek()`, 회전판 `destroy()`, 로비 해제, 타이머와 리스너 해제. 회전판을 불러오는 중에 화면을 떠나면 resolve된 뒤 바로 `destroy()` 한다.

- [ ] **Step 5: 테스트와 빌드** — Run: `npm test && npm run build` → 성공. 빌드 출력에서 three.js가 홈 전용 청크에 있고 진입 청크에는 없는지 확인한다.

- [ ] **Step 6: 브라우저 확인**
  - a. 네 기물로 각 모드에 들어가는지 본다. 로컬은 바로 대국, 봇·코치는 설정 화면이다.
  - b. 진행 중인 게임이 있을 때 폰을 누르면 기존 확인 창이 뜨는지 본다.
  - c. 가운데 기물을 빠르게 두 번 눌러도 대국이 하나만 생기는지 본다.
  - d. 개발자 도구에서 WebGL을 끄거나 `pieces.bin` 요청을 막으면 글자 버튼이 나오고 동작하는지 본다.
  - e. 홈과 다른 화면을 10번 오간 뒤 WebGL 컨텍스트 경고가 없는지, 찾던 중에 떠나면 찾기가 멈추는지 본다.
  - f. 브라우저 두 개로 온라인 짝짓기와 취소가 되는지 본다.
  - g. 다른 쪽에서 채팅을 보내면 녹색 점이 켜지고, 팝업을 열면 꺼지는지 본다. 새로고침 직후에는 점이 없는지 본다.

- [ ] **Step 7: 커밋** — `git commit -m "흰 3D 홈: 기물 회전판, 온라인 찾기, 로비 팝업"`

---

### Task 7: 봇·코치 설정 화면 흰 톤

**Files:**
- Modify: `src/screens/setup.js`, `src/styles/app.css` (`.setup*`)

- [ ] **Step 1: 다시 칠하기** — 기능은 그대로 두고 캡션 스타일로 바꾼다. 색 선택(백·랜덤·흑), 레벨이나 코치 선택, 시작 버튼이 있다. 시작 버튼은 진한 글자의 평평한 버튼이나 글자 링크로 하고, 유광 캡슐, 카드, 장식 구분선, 설명 글은 쓰지 않는다. 봇·코치 초상화는 그대로 쓴다.

- [ ] **Step 2: 테스트와 빌드** — Run: `npm test && npm run build` → 성공

- [ ] **Step 3: 사용자 확인 (필수)** — 봇과 코치 설정 화면 캡처를 사용자에게 보여 주고 승인을 받는다. 수정 요청이 있으면 반영하고 다시 보여 준다.

- [ ] **Step 4: 커밋** — `git commit -m "봇·코치 설정 화면을 흰 톤으로"`

---

### Task 8: 마무리 확인

- [ ] **Step 1:** Run: `npm test && npm run build` → 전부 통과. 테스트 수는 기존 194개에 새 테스트를 더한 값이다.
- [ ] **Step 2:** 스펙 2장의 "실패로 볼 것" 목록을 한 줄씩 브라우저에서 확인하고 결과를 적는다.
- [ ] **Step 3:** `docs/design.md`의 화면 구성 절에 이번 변경을 짧게 적고, 이 스펙으로 가는 링크를 단다.
- [ ] **Step 4:** 커밋 — `git commit -m "흰 3D 홈 개편 마무리와 문서 갱신"`
