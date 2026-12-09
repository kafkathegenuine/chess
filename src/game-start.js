import { GameSession } from './core/game-session.js';
import { recordFromSession, sessionFromRecord } from './core/record.js';
import { saveGame, deleteGame, getOngoingGame } from './storage/games-repo.js';
import { confirmDialog } from './ui/dialog.js';
import { MODE_LABEL, moveCountLabel } from './ui/labels.js';

/**
 * 진행 중 게임은 하나만 둔다. 새 게임 전에 기존 게임을 정리한다.
 * - 수가 없으면 조용히 지운다
 * - 있으면 확인 후 로컬은 '중단', 봇·코치는 내 기권으로 끝낸다
 * @returns {Promise<boolean>} 계속해도 되면 true, 사용자가 취소하면 false
 */
export async function closeOngoingGame() {
  const ongoing = await getOngoingGame();
  if (!ongoing) return true;
  const plies = ongoing.evals.length - 1;
  if (plies === 0) {
    await deleteGame(ongoing.id);
    return true;
  }
  const session = sessionFromRecord(ongoing);
  const isLocal = session.mode === 'local' || !session.myColor;
  const ok = await confirmDialog({
    title: '진행 중인 게임이 있어요',
    message: `${MODE_LABEL[session.mode]} 게임(${moveCountLabel(plies)})을 끝내고 새로 시작할까요? 기존 게임은 기록에 ${isLocal ? "'중단'" : "'기권'"}으로 남아요.`,
    okText: '새로 시작',
  });
  if (!ok) return false;
  if (isLocal) session.abandon();
  else session.resign(session.myColor);
  await saveGame(recordFromSession(session, ongoing));
  return true;
}

/**
 * 새 게임을 만들어 저장한다.
 * @param {{ mode: string, myColor?: string|null, botElo?: number|null }} opts
 * @returns {Promise<string>} 게임 id
 */
export async function createGame(opts) {
  const session = new GameSession(opts);
  await saveGame(recordFromSession(session));
  return session.id;
}

/**
 * 진행 중 게임을 정리한 뒤 새 게임을 만든다.
 * @returns {Promise<string|null>} 새 게임 id, 사용자가 취소하면 null
 */
export async function startGame(opts) {
  if (!(await closeOngoingGame())) return null;
  return createGame(opts);
}
