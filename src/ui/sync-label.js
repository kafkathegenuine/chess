const timeFmt = new Intl.DateTimeFormat('ko', { hour: '2-digit', minute: '2-digit', hour12: false });

/**
 * 프로필 계정 섹션의 동기화 상태 글자.
 * lastSyncAt은 ISO 글자로 저장된다: Intl.format에 글자를 그대로 주면 RangeError가 나서
 * (예전엔 그 때문에 로그인하면 프로필이 중간에 멈춰 로그아웃 줄·배경이 안 그려졌다) Date로 바꿔 쓴다.
 * @param {{ status: string, lastSyncAt: string | null }} state
 */
export function syncLabel({ status, lastSyncAt }) {
  if (status === 'syncing') return '맞추는 중';
  if (status === 'error') return '동기화하지 못했어요';
  const at = lastSyncAt ? new Date(lastSyncAt) : null;
  return at && !Number.isNaN(at.getTime()) ? `${timeFmt.format(at)}에 맞춤` : '동기화 켜짐';
}
