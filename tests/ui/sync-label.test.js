import { describe, it, expect } from 'vitest';
import { syncLabel } from '../../src/ui/sync-label.js';

describe('syncLabel', () => {
  it('맞춘 시각이 ISO 글자여도 시:분으로 적는다(오류 없이)', () => {
    const at = new Date(2026, 11, 17, 18, 59).toISOString();
    expect(syncLabel({ status: 'ok', lastSyncAt: at })).toBe('18:59에 맞춤');
  });
  it('맞추는 중·오류·아직 안 맞춤', () => {
    expect(syncLabel({ status: 'syncing', lastSyncAt: null })).toBe('맞추는 중');
    expect(syncLabel({ status: 'error', lastSyncAt: null })).toBe('동기화하지 못했어요');
    expect(syncLabel({ status: 'ok', lastSyncAt: null })).toBe('동기화 켜짐');
  });
  it('읽을 수 없는 시각이면 시각 없이', () => {
    expect(syncLabel({ status: 'ok', lastSyncAt: 'nope' })).toBe('동기화 켜짐');
  });
});
