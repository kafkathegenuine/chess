# Archess — 작업 규칙

개인용 체스 웹앱. vanilla JS + Vite, chess.js, chessground, Stockfish(Web Worker), Supabase(기기 동기화, 온라인 로비·대국은 실시간 채널).
자세한 설계·결정 기록은 `docs/design.md`(날짜별 기록이라 옛 내용이 섞여 있다. 이 파일과 다르면 이 파일이 맞다).

## 대화·작업 습관

- 사용자에게는 **한국어**로 설명한다. 코드 주석도 한국어.
- **push 전에 지금 브랜치를 확인한다** (`git branch --show-current`). 사이트(GitHub Pages)는 `main`에 push될 때만 배포된다. 다른 브랜치에 있으면 사용자에게 알리고 어떻게 할지 묻는다.
- 커밋·push는 사용자가 말할 때만. 여러 작업을 모아 한 번에 커밋하길 좋아한다.
- `.claude/`, `theme/`(사용자가 원본 그림을 넣어 두는 곳)는 커밋하지 않는다.
- 끝내기 전에 `npm test`(vitest)와 `npx vite build`. 화면을 바꿨으면 브라우저에서 직접 본다: **PC와 모바일(900px 미만), 밝은 배경과 어두운 배경(맥 테마 등)** 둘 다.
- 사용자가 거절한 것: 아이콘 옆 글자 라벨, 보드 뒤집기 버튼, 온라인 무르기 단축키(Ctrl+Z). 다시 제안하지 않는다.
- chess.com 등 남의 서비스를 참고할 때는 동작만 본뜨고 문구·그림·브랜드는 새로 만든다.

## 디자인 규칙 (자주 틀리는 것)

### 유리(리퀴드 글라스)
- 떠 있는 판(패널·카드·버튼 줄·팝업·결과 창·네비게이션 바)은 **모두 리퀴드 글라스**다. CSS 흐림(`backdrop-filter: blur()`)만 걸고 끝내지 않는다.
- 방법: 요소에 `.glass` 클래스(+ `position: relative` 이상) **그리고** JS에서 `refractGlass(el)`(`src/ui/glass-refraction.js`)를 건다. 화면을 떠날 때 `destroy()`.
  - 예: 대국 패널 `src/screens/play.js`의 `side-panel glass` + `refractGlass($('[data-panel]'))`.
  - 굴절(SVG 필터)은 크롬 계열만 그린다. 사파리 등은 자동으로 `html.glass-css`가 붙어 CSS '맑은 유리'로 보인다 — 따로 처리할 것 없음.
- 홈은 WebGL 장면(`<liquid-glass>`, `src/vendor/liquid-glass.js`)이 굴절을 맡는다. 홈에 붙는 유리는 장면 안으로 넣는다(`src/screens/home.js` 참고).
- 어두운 배경에서는 유리도 어두운 톤: `.bg-dark .xxx.glass`에 옅은 흰 그라데이션과 진한 그림자(`.bg-dark .nav-bar.glass` 참고).

### 배경 테마
- 배경은 모든 화면 뒤 한 층(`#bg.app-bg`, `src/ui/app-backdrop.js`)에 깔린다. 새 화면은 **불투명한 흰 바탕을 깔지 않는다** — 배경이 비쳐야 한다.
- 어두운 배경이면 `body.bg-dark`가 붙는다. 새로 만드는 글자·아이콘·카드는 `.bg-dark` 짝을 꼭 만든다(글자 밝게, 카드 바탕은 흰색 8% 안팎).
- 목록은 `src/ui/home-backgrounds.js`(id·이름·tone·base·미리보기), 그림은 `.app-bg[data-bg='…']`(`app.css`), 홈 WebGL용은 `src/home3d/liquid-backdrop.js`의 `IMAGES`. **배경을 더하거나 빼면 세 곳 + 테스트(`tests/ui/home-backgrounds.test.js`) + `assets/backgrounds/CREDITS.md`를 같이 고친다.**
- 이미 있는 id는 바꾸지 않는다(저장된 설정이 따라오게). 예: 맥 테마의 id는 예전 이름 `golden`.
- 사진은 WebP(긴 변 최대 3200px), 미리보기 `-thumb.webp`는 가로 240px.

### 프로필 그림
- 나·봇·코치·온라인 상대 모두 **볼록한 사각형**(초타원, `:root --squircle` 마스크). 원(`border-radius: 50%`)이나 그냥 둥근 모서리 사각형으로 만들지 않는다. `.portrait` 클래스를 쓰면 자동.
- 크기는 CSS 변수 `--pt`.
- 코치는 **프리렌 한 명**(`src/assets/avatars/coach.png`), 레벨마다 실력만 다르다. 봇은 레벨마다 캐릭터 한 명(낮은 순 슈타르크·아이젠·하이터·자인·페른·힘멜): 이름·대사는 `src/bot/bots.js`, 그림 `bot-{elo}.webp`(240px, 흰 바탕). 대사는 캐릭터 말투로, 수를 평가하는 말은 넣지 않는다.

### 아이콘·버튼·글자
- 아이콘은 `src/ui/icons.js`의 1.6px 선 아이콘(24 그리드). 버튼에는 `aria-label`. 아이콘 옆에 글자 라벨을 붙이지 않는다.
- 기본 버튼: 검은 `.btn-primary`, 보조는 알약 버튼. 토글은 `.switch`.
- 글꼴 Pretendard. 글자색 `--text #111` / `--caption #3a3a3a` / `--soft #8a8a8a`, 선 `--line`.
- 수 등급 아이콘(?!, ??, ★ 등)은 `src/ui/grade-icons.js`의 `gradeIcon()`만 쓴다.
- 로딩은 빈 칸으로 두지 않는다: 자리 모양 그대로 스켈레톤(+진행률). 예: 결과 창 칩(`result-card.js`).

### 레이아웃
- 기준 폭 900px: 이상은 PC(큰 보드 + 오른쪽 유리 패널), 미만은 모바일(보드를 좌우 끝까지).
- 층: 보드(`.board`)는 `isolation`으로 자기 안에서만 쌓는다. 메뉴 200, 모달 300, 토스트 400.
- 화면 아래 가운데 네비게이션 바(홈·프로필). 대국·복기 화면에서는 숨기고(`body.no-nav`) 버튼 줄이 그 자리에 온다.

## 게임 규칙 (자주 틀리는 것)

- **봇전은 대국 중에 등급을 보여 주지 않는다**(기보·보드 표시 없음). 평가는 뒤에서 미리 해 기록에 저장한다(결과 창 칩·복기용).
- 코치전은 수마다 말풍선(내 수 반응 + 코치 수 설명, `src/coach/coach-talk.js`)과 보드 위 등급 아이콘. 큰 실수면 코치가 멈추고 '계속 두기 / 다시 두기'를 묻는다.
- 분석 엔진(`getAnalysisEngine()`)을 두 곳에서 동시에 부르면 서로 탐색을 취소한다. 봇·코치전은 형세 막대·힌트도 코치 분석기(`createCoachAnalyzer`)의 평가를 쓴다.
- 온라인: 같은 브라우저에서 온라인 기능은 한 탭만(`src/net/online-tab.js`). 개발 중에는 `lobby-dev` 방, `?newid`로 탭마다 다른 사람.
- 시계: 봇·로컬·온라인만(코치전은 없음). 시간 설정은 `'3+2'` 글자 하나, `null`이면 제한 없음(`src/core/time-control.js`). 시계는 `GameSession`이 들고(`src/core/clock.js`) 백의 첫 수부터 흐른다. 무르기·힌트를 써도 시간은 계속 흐르고 쓴 시간은 돌아오지 않는다. 온라인은 자기 남은 시간을 수와 함께 보내고, 시간 초과는 다 쓴 쪽이 스스로 알린다(`src/net/online-game.js`의 `watchClock`).
