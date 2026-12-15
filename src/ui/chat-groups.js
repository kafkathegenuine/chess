/**
 * 채팅 목록을 그릴 순서로 묶는다: 맨 앞과 gapMs보다 오래 빈 뒤에는 시간 줄,
 * 같은 사람이 이어 쓴 글은 첫 글만 first(얼굴·이름을 붙일 글). 시간 줄 뒤 첫 글은 다시 first.
 * @param {Array<{ from: string, name: string, text: string, at: number }>} messages 오래된 것부터
 * @param {string | null} selfId
 * @returns {Array<{ kind: 'time', at: number } | { kind: 'msg', msg: object, mine: boolean, first: boolean }>}
 */
export function groupChat(messages, selfId, gapMs = 10 * 60 * 1000) {
  const out = [];
  let prev = null;
  for (const msg of messages) {
    const gap = !prev || msg.at - prev.at > gapMs;
    if (gap) out.push({ kind: 'time', at: msg.at });
    out.push({ kind: 'msg', msg, mine: msg.from === selfId, first: gap || prev.from !== msg.from });
    prev = msg;
  }
  return out;
}
