import { describe, it, expect, vi, beforeEach } from 'vitest';

// Web Locks 흉내: 이름마다 한 명만 쥐고, 기다리는 요청은 순서대로 받는다
function fakeLocks() {
  let held = false;
  const queue = [];
  const grant = (cb) => {
    held = true;
    return Promise.resolve(cb({ name: 'x' })).finally(() => {
      held = false;
      const next = queue.shift();
      if (next) next();
    });
  };
  return {
    request(name, opts, cb) {
      if (typeof opts === 'function') [cb, opts] = [opts, {}];
      if (!held) return grant(cb);
      if (opts.ifAvailable) return Promise.resolve(cb(null));
      return new Promise((res) => queue.push(() => res(grant(cb))));
    },
  };
}

async function loadTab() {
  vi.resetModules();
  return import('../../src/net/online-tab.js');
}

beforeEach(() => {
  globalThis.location ??= { search: '', reload: () => {} };
  globalThis.window ??= new EventTarget();
});

describe('온라인 탭', () => {
  it('먼저 연 탭이 온라인을 쓰고, 다음 탭은 다른 탭에서 쓰는 중이 된다', async () => {
    const locks = fakeLocks();
    vi.stubGlobal('navigator', { locks });
    const a = await loadTab();
    const startA = vi.fn();
    a.claimOnlineTab(startA);
    await Promise.resolve();
    expect(a.onlineTabState()).toBe('active');
    expect(startA).toHaveBeenCalledTimes(1);

    const b = await loadTab();
    const startB = vi.fn();
    b.claimOnlineTab(startB);
    await new Promise((r) => setTimeout(r, 0));
    expect(b.onlineTabState()).toBe('elsewhere');
    expect(startB).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('잠금을 못 쓰는 브라우저는 그냥 이 탭에서 쓴다', async () => {
    vi.stubGlobal('navigator', {});
    const t = await loadTab();
    const start = vi.fn();
    t.claimOnlineTab(start);
    expect(t.onlineTabState()).toBe('active');
    expect(start).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
