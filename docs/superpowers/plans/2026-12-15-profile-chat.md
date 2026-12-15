# 프로필 페이지·로비 채팅창 다듬기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 프로필 페이지를 '큰 머리 + 도록식 본문'으로, 로비 채팅창을 말풍선·접속자 얼굴로 바꾼다. 기능은 그대로 둔다.

**Architecture:** 화면 구성은 `src/screens/profile.js`, `src/ui/profile-editor.js`, `src/ui/game-history.js`, `src/ui/settings-panel.js`, `src/ui/lobby-popover.js`가 맡는다. 판단이 들어가는 부분(기록 한 줄 글자, 메시지 묶기)은 순수 함수로 빼서 Vitest(node)로 테스트한다. 모양은 `src/styles/app.css`에 둔다.

**Tech Stack:** Vite, vanilla ES modules, Vitest(node 환경, DOM 없음)

**Spec:** `docs/superpowers/specs/2026-12-15-profile-chat-design.md`
**시안:** `.superpowers/mock3d/profile.html` (간격·글자 크기·그림자 값의 기준. 단, 3D 머리와 대국·승패 줄은 빼기로 함)

## Global Constraints

- 지금 되던 것이 하나라도 안 되면 실패다: 닉네임·사진 바꾸기, 설정, PGN 가져오기·내보내기, 전체 삭제, 로그인·로그아웃, 기록에서 복기·이어 두기, 채팅 보내기, 안 읽음 점.
- 대국 중 보드 옆 온라인 채팅(`.chat-log`)은 건드리지 않는다.
- 프로필 머리에 3D 기물, 대국 수·승패·'손님' 줄을 넣지 않는다.
- 로그인 버튼: 구글 'G' 아이콘(4색 공식 모양, 인라인 SVG)과 글자 `Login`. 손님이고 `cloudEnabled`일 때만 보인다.
- 기록은 처음 8개만, 나머지는 '모두 보기'.
- 화면 글자는 한국어(버튼 글자 `Login`만 영어).

## Review Focus

- 동기화가 꺼진 빌드(`cloudEnabled === false`): 로그인 버튼, 계정 섹션, 목차의 계정 줄이 모두 숨겨진다.
- 로그인/로그아웃 하는 순간(`sync-changed`): 머리의 Login 버튼과 계정 섹션·목차 줄이 새로고침 없이 바뀐다.
- 기록이 0개, 8개 이하, 9개 이상: 빈 문구 / '모두 보기' 없음 / '모두 보기'를 누르면 전부 펼쳐짐.
- 채팅 보낸 사람이 이미 나감: 얼굴은 로고, 이름은 메시지의 `name`.
- 좁은 화면(375px): 목차가 숨고 본문이 넘치지 않는다. 채팅 팝업의 접속자 칸이 좁아져도 말풍선이 넘치지 않는다.

---

### Task 1: 기록 한 줄 글자와 '모두 보기'

**Files:**
- Modify: `src/ui/game-history.js`
- Modify: `src/styles/app.css` (`.history*`)
- Test: `tests/ui/game-history.test.js`

**Interfaces:**
- Produces: `historyMeta(g): string` (export, `game-history.js`), `HISTORY_PREVIEW = 8` (export)

- [ ] **Step 1: 실패하는 테스트**

```js
import { historyMeta, HISTORY_PREVIEW } from '../../src/ui/game-history.js';
describe('historyMeta', () => {
  it('날짜 · 끝난 방식 · 수', () => {
    const g = { status: 'finished', createdAt: '2026-12-09T05:05:00Z', termination: 'checkmate', evals: new Array(62) };
    expect(historyMeta(g)).toMatch(/^2026\.12\.\d\d \d\d:\d\d · 체크메이트 · 31수$/);
  });
  it('진행 중이면 끝난 방식 없이 날짜 · 수', () => {
    expect(historyMeta({ status: 'ongoing', createdAt: '2026-12-09T05:05:00Z', evals: [0] })).toMatch(/^2026\.12\.\d\d \d\d:\d\d · 0수$/);
  });
  it('처음 보이는 개수는 8', () => expect(HISTORY_PREVIEW).toBe(8));
});
```
(끝난 방식 글자는 `TERMINATION_LABEL.checkmate`의 실제 값으로 맞춘다. 수는 `moveCountLabel(evals.length - 1)`.)

- [ ] **Step 2:** `npx vitest run tests/ui/game-history.test.js` → `historyMeta is not a function`으로 실패.
- [ ] **Step 3: 구현**
  - `historyMeta`를 `formatDateTime`, `TERMINATION_LABEL`, `moveCountLabel`로 만든다(`termination`이 없으면 그 칸 생략).
  - 행 마크업은 `초상화 / .history-match(상대 이름 + 아래 <small class="history-meta">) / .history-result`로 바꾼다. 기존 `a.title`은 지운다.
  - 9개 이상이면 처음 8개만 그리고, 아래에 `.history-more` 링크 버튼 '모두 보기'를 둔다. 누르면 전부 그린다. 다시 그려도 펼친 상태는 유지한다.
  - CSS: `max-height`·안쪽 스크롤 제거. 행 높이 58px, 얇은 줄. 상대 이름 15px/600, meta 11px 회색. 결과 12px/700이고 `win`은 검정(`var(--text)`), 나머지는 옅게(`#b5b5b2`), `live`는 검정.
- [ ] **Step 4:** 같은 테스트 통과 + `npm test` 전체 통과.
- [ ] **Step 5: 커밋** `프로필 대전 기록: 날짜·끝난 방식·수 한 줄, 8개 뒤 모두 보기`

### Task 2: 설정과 데이터를 따로, 행 모양 맞추기

**Files:**
- Modify: `src/ui/settings-panel.js`
- Modify: `src/styles/app.css` (`.settings`, `.set-row`, `.set-actions`)

**Interfaces:**
- Produces: `mountSettingsPanel(host)`(보드·플레이·형세 막대만), `mountDataPanel(host)`(PGN 가져오기·모두 내보내기·기록 전체 삭제, export). 동작 코드는 옮기기만 한다.

- [ ] **Step 1:** 데이터 섹션 마크업과 핸들러(import/export/clear, 파일 입력)를 `mountDataPanel`로 옮긴다. 하위 제목(`h3`)은 시안의 캡션(11px, 자간 넓게, 회색)으로 바꾼다.
- [ ] **Step 2:** 데이터 버튼 셋을 `.set-row` 행 모양으로 바꾼다. 왼쪽 이름, 오른쪽 작은 동작 글자(`파일 고르기` / `PGN 받기` / `삭제`)이고, 삭제 행만 동작 글자를 `var(--loss)`로 둔다. 버튼 요소와 `data-*` 속성은 그대로 둔다.
- [ ] **Step 3:** `npm test` 통과, `npm run build` 성공.
- [ ] **Step 4: 커밋** `설정에서 데이터를 따로 떼고 행 모양 맞춤`

### Task 3: 프로필 머리(큰 그림·이름·그림 고르기·Login 버튼)

**Files:**
- Modify: `src/ui/profile-editor.js`
- Modify: `src/ui/icons.js` (`google` 추가: 4색 G, 색이 박힌 SVG라 `currentColor`를 쓰지 않음)
- Modify: `src/styles/app.css` (`.profile-editor` 등)

**Interfaces:**
- Consumes: `cloudEnabled`, `signInWithGoogle` (`net/cloud.js`), `getSyncState` (`net/cloud-sync.js`)
- Produces: `mountProfileEditor(host)`는 그대로(반환은 해제 함수)

- [ ] **Step 1:** 마크업을 세로 가운데 정렬로 바꾼다. 순서는 큰 그림(`--pt: 88px`) → 닉네임 입력(가운데 정렬, 34px/700, 밑줄 없음, 초점일 때만 얇은 밑줄) → 그림 고르기 줄(지금 버튼들, 34px로 작게) → `<button class="login-btn">${icon('google')}<span>Login</span></button>`.
- [ ] **Step 2:** Login 버튼은 `cloudEnabled && !getSyncState().user`일 때만 보이고, `sync-changed`로 다시 판단한다(해제 때 리스너 제거). 누르면 지금 `profile.js`의 로그인 코드를 그대로 옮긴다(누르는 동안 비활성, 실패하면 토스트 '로그인 화면을 열지 못했어요. 잠시 뒤에 다시 해 주세요.').
- [ ] **Step 3:** `.login-btn`은 알약 모양이다. 높이 44px, 흰 바탕, 얇은 테두리·그림자, G 18px, 글자 15px/600, 마우스를 올리면 살짝 확대(홈 알약과 같은 느낌).
- [ ] **Step 4:** `npm test`, `npm run build`. 브라우저에서 닉네임 Enter/Esc/비우기, 그림 고르기, 사진 올리기 버튼이 그대로 되는지 확인한다.
- [ ] **Step 5: 커밋** `프로필 머리: 큰 그림·이름 가운데, 구글 Login 버튼`

### Task 4: 프로필 페이지 틀(목차 + 섹션)

**Files:**
- Modify: `src/screens/profile.js`
- Modify: `src/styles/app.css` (`.profile-page`, `.pf-*`)

**Interfaces:**
- Consumes: Task 1 `mountGameHistory`, Task 2 `mountSettingsPanel`·`mountDataPanel`, Task 3 `mountProfileEditor`

- [ ] **Step 1:** 마크업: `.pf-hero`(편집기) 다음에 `.pf-body` 2열(왼쪽 `nav.pf-index` 180px, 오른쪽 520px 이하). 섹션은 `대전 기록`(`#pf-history`), `설정`, `데이터`, `계정`(로그인했을 때만)이고, 계정 아래에 '만든 것들'을 작은 글씨로 둔다. 각 섹션 제목은 26px/700. 대전 기록 제목 옆에는 기록 개수를 캡션으로 둔다(Task 1에서 개수를 알려 주는 콜백 대신 `games-changed` 후 `ul` 자식 수가 아니라 `listGames()` 결과 길이로 쓴다. 구현은 `mountGameHistory(host, { onCount })` 옵션 하나 추가로).
- [ ] **Step 2:** 목차: `01 대전 기록 / 02 설정 / 03 데이터 / 04 계정`. 누르면 `scrollIntoView({behavior:'smooth'})`(해시 라우터를 건드리지 않게 `preventDefault`). `IntersectionObserver`로 보이는 섹션에 `.on`을 붙인다. 계정이 숨으면 목차 줄도 숨긴다. `position: sticky; top: 104px`. 760px 이하에서는 목차를 숨기고 1열.
- [ ] **Step 3:** 계정 섹션: 로그인했을 때만 보이고 메일, 동기화 상태, 로그아웃(지금 코드 그대로). 손님 분기(구글 로그인 버튼)는 지운다(Task 3의 머리 버튼이 대신함). `cloudEnabled`가 거짓이면 늘 숨긴다.
- [ ] **Step 4:** 해제 함수에서 옵저버·리스너를 모두 푼다.
- [ ] **Step 5:** `npm test`, `npm run build`. 브라우저 1440·375에서 목차 이동, 표시, 로그아웃 상태 화면, 넘침 없음을 확인한다.
- [ ] **Step 6: 커밋** `프로필 페이지: 목차와 큰 제목 섹션`

### Task 5: 로비 채팅 말풍선

**Files:**
- Create: `src/ui/chat-groups.js`
- Test: `tests/ui/chat-groups.test.js`
- Modify: `src/ui/lobby-popover.js`
- Modify: `src/styles/app.css` (`.lobby-*`)

**Interfaces:**
- Produces: `groupChat(messages, selfId, gapMs = 10 * 60 * 1000): Array<{kind:'time', at:number} | {kind:'msg', msg, mine:boolean, first:boolean}>`

- [ ] **Step 1: 실패하는 테스트**

```js
import { groupChat } from '../../src/ui/chat-groups.js';
const m = (from, at, text = 'x') => ({ from, name: from, text, at });
it('같은 사람이 이어 쓰면 첫 글만 first', () => {
  const r = groupChat([m('a', 0), m('a', 1000), m('b', 2000)], 'me').filter((x) => x.kind === 'msg');
  expect(r.map((x) => x.first)).toEqual([true, false, true]);
});
it('내 글은 mine', () => {
  expect(groupChat([m('me', 0)], 'me').find((x) => x.kind === 'msg').mine).toBe(true);
});
it('맨 앞과 10분 넘게 빈 뒤에 시간 줄, 시간 줄 뒤 첫 글은 다시 first', () => {
  const r = groupChat([m('a', 0), m('a', 11 * 60 * 1000)], 'me');
  expect(r.map((x) => x.kind)).toEqual(['time', 'msg', 'time', 'msg']);
  expect(r[3].first).toBe(true);
});
it('빈 목록은 빈 배열', () => expect(groupChat([], 'me')).toEqual([]));
```

- [ ] **Step 2:** `npx vitest run tests/ui/chat-groups.test.js` → 모듈이 없어 실패.
- [ ] **Step 3:** `groupChat`을 구현한다.
- [ ] **Step 4:** 테스트 통과.
- [ ] **Step 5: 팝업 반영**
  - 머리 `<div class="lobby-head"><b>로비</b><span>N명 접속</span></div>`.
  - 로그는 `groupChat` 결과로 그린다. 시간 줄은 `li.lobby-time`(timeFmt, 가운데 작은 회색). 메시지는 `li.lobby-msg(.mine)(.cont)` 안에 얼굴(`avatarPortrait`, 24px, 남의 첫 글만 보이고 이어진 글은 자리만 차지) + `.lobby-name`(남의 첫 글만) + `.lobby-bubble`.
  - 얼굴은 `people`에서 `id === msg.from`으로 찾고, 없으면 `{type:'logo'}`. (`onPeopleChange`가 주는 항목에 id가 있는지 `net/lobby.js:60` 근처에서 확인하고, 없으면 id를 함께 넘기게 거기를 고친다.)
  - 마우스를 올리면 보이는 시간(`li.title`)은 유지한다.
  - 입력: 폼 안에 입력칸과 `button.lobby-send`(위 화살표 아이콘, 검은 원). Enter도 그대로 된다. 비활성일 때는 버튼도 비활성.
  - 접속자: `li`마다 얼굴 26px + 초록 점(`#34c759`) + 이름. '나'는 굵게, 내 얼굴은 `getProfile().avatar`.
  - CSS: 남의 말풍선은 흰 유리(`rgba(255,255,255,.85)`, 얇은 테두리, 왼쪽 아래 모서리 6px), 내 말풍선은 검은 유광 그라데이션에 흰 글자(오른쪽 아래 모서리 6px). 최대 폭 86%, `overflow-wrap: anywhere`. 600px 이하에서 접속자 칸 104px.
- [ ] **Step 6:** `npm test`, `npm run build`. 브라우저에서 팝업 모양, Esc·바깥 누름 닫기, 안 읽음 점이 그대로인지 확인한다.
- [ ] **Step 7: 커밋** `로비 채팅: 말풍선, 이어 쓰기 묶기, 접속자 얼굴`

### Task 6: 문서

- [ ] `docs/design.md`에 프로필(머리·목차·Login 버튼)과 로비 채팅(말풍선) 줄을 고치거나 더한다. 커밋 `design.md: 프로필·로비 채팅 새 모양`.
