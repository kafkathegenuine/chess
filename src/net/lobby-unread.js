/**
 * 로비 녹색 점: since(페이지를 연 때, 또는 로비를 마지막으로 연 때) 뒤에 다른 사람이 보낸 메시지가 있는지.
 * 접속할 때 받아 오는 지난 대화와 내 메시지는 세지 않는다.
 * @param {{ from: string, at: number }[]} messages
 * @param {number} since
 * @param {string | null} selfId
 */
export function hasUnreadSince(messages, since, selfId) {
  return messages.some((msg) => msg.at > since && msg.from !== selfId);
}

// 녹색 점의 기준 시각. 페이지를 연 때에서 시작하고, 로비를 열거나 닫을 때만 앞으로 옮긴다.
// 홈을 다시 열 때마다 새로 시작하지 않도록 모듈에 둔다(저장하지는 않는다).
let mark = Date.now();
export const getUnreadMark = () => mark;
export function markLobbyRead(at = Date.now()) {
  mark = at;
}
