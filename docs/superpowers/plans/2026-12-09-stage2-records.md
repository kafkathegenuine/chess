# 2단계: 기록 저장 + 기록 보기(복기) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 모든 게임을 IndexedDB에 자동 저장하고, 새로고침 후 이어하기, 기록 목록, 복기, PGN 내보내기·가져오기를 제공한다.

**Architecture:** `core/record.js`가 GameSession ↔ 기록 객체(design.md 5장)를 변환하고, `core/pgn.js`가 기록 ↔ PGN을 변환한다. `storage/games-repo.js`가 idb로 저장한다. 게임 화면은 변경마다 기록을 갱신해 순서대로 저장하고, 복기 화면은 기록을 국면 목록으로 펼쳐 보여준다.

**Tech Stack:** idb, fake-indexeddb(테스트), chess.js, 기존 UI 모듈

**Spec:** `docs/design.md` (5장 기록 형식, 7장 화면, 8-2절)

## Global Constraints
- 기록 스키마는 design.md 5장 그대로 + `termination: "abandoned"` (로컬 게임 중단, 결과 `*`)
- 진행 중 게임은 하나만. 새 게임 시작 시 확인 후 기존 게임을 중단(로컬)/기권(봇·코치) 처리
- 수가 0개인 채로 끝난 게임은 저장하지 않는다(삭제)
- `evals` 길이 = 수 + 1, `grades` 길이 = 수. 2단계에서는 모두 `null`
- PGN 내보내기는 `GameId, Mode, BotElo, MyColor, Termination, CreatedAt` 헤더와 `{ [%eval 0.31] }` 주석(값이 있을 때만)

## Review Focus
1. 무르기 후 다른 수 → 기록의 `evals`가 잘린 뒤 다시 늘어나야 함 (record 테스트 `slices evals after undo`)
2. 기권으로 끝난 게임을 다시 열기 → 결과·종료 사유가 유지되어야 함 (record 테스트 왕복)
3. 다른 앱(Lichess)의 PGN, 변화수가 들어간 PGN → 읽을 수 있는 것만 가져오고 실패 개수를 알려야 함 (pgn 테스트)
4. 같은 백업 파일을 두 번 가져오기 → 두 번째는 모두 건너뜀 (repo 테스트)
5. 저장 중 화면 이동 → 마지막 상태까지 저장되어야 함 (저장 체인, 수동 확인)

---

### Task 1: record.js
- `recordFromSession(session, prev?) → record` — prev의 `evals/grades`를 새 길이에 맞춰 자르거나 `null`로 늘린다
- `sessionFromRecord(record) → GameSession` — PGN을 다시 두고, resign/draw-agreed/abandoned를 복원
- `GameSession.abandon()` 추가
- 테스트: 새 기록 기본값, 왕복(수·결과·종료 사유·id·createdAt), evals 자르기/늘리기

### Task 2: pgn.js
- `exportPgn(record) → string`, `exportPgns(records) → string`
- `parsePgns(text) → { records, failed }`
- 테스트: 헤더, 수, eval 주석(cp/메이트), FEN 시작, 왕복, 여러 게임, Lichess PGN, 잘못된 게임

### Task 3: storage
- `db.js`: `openDb()` (DB `chess-app` v1, store `games` keyPath `id`, 인덱스 `createdAt`, `status`)
- `games-repo.js`: `saveGame, getGame, listGames(최신순), getOngoingGame, deleteGame, importGames → {added, skipped}`
- 테스트: fake-indexeddb

### Task 4: replay.js
- `buildPositions(record) → { history, positions: [{ fen, turn, inCheck, lastMove }] }` (길이 = 수 + 1)

### Task 5: 화면
- prefs.js(localStorage: autoFlip, showEvalBar), game-start.js(진행 중 게임 정리 + 새 게임 생성)
- play.js: 기록에서 불러오기, 변경마다 저장, 저장 실패 표시
- home.js: 이어하기(저장소), 기록 카드 활성화
- history.js: 목록, 삭제, 내보내기, 가져오기
- review.js: 보드(조작 불가), 수 목록 클릭, ←/→/Home/End, 평가 막대, 선수 줄, 이 게임 PGN 내보내기
- move-list.js: 현재 수 강조 + 클릭 선택
