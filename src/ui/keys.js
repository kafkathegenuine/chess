/** 입력칸에 타이핑 중이면 단축키를 무시한다 (target이 document일 수도 있다) */
export function isTyping(e) {
  return e.target instanceof Element && Boolean(e.target.closest('input, textarea, select, [contenteditable]'));
}
