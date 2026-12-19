import { getClient, cloudEnabled } from './cloud.js';
import { decideRemote, decideProfile } from './cloud-merge.js';
import { getGame, listOutbox, clearOutbox, queueAllGames, applyRemote } from '../storage/games-repo.js';
import { getWallet, setWallet, mergeWallet, sameWallet } from '../stars.js';
import { getProfile, setProfile, resetProfile, getProfileOwner, setProfileOwner, profileOwnerUnknown, DEFAULT_PROFILE } from '../profile.js';

/**
 * 기기 동기화. 로그인하면 대전 기록과 프로필을 Supabase와 맞춘다.
 * - 기록은 늘 이 기기(IndexedDB)에 먼저 저장하고, 바뀐 것만 주고받는다(오프라인에서도 그대로 쓸 수 있다)
 * - 순서: 서버의 새 변경 받기 → 이 기기의 변경 보내기 → 프로필 맞추기 → 스타 지갑 맞추기
 * - 언제: 시작할 때, 로그인할 때, 기록·프로필이 바뀌고 잠시 뒤, 창으로 돌아왔을 때, 온라인이 됐을 때, 1분마다
 * 상태가 바뀌면 window에 'sync-changed'를 보낸다.
 *
 * 서버 테이블(docs/supabase.sql):
 *   games(user_id, id, data jsonb, deleted, updated_at)  updated_at은 서버가 찍는다
 *   profiles(user_id, data jsonb, updated_at)  data.wallet에 스타 지갑(stars.js)도 싣는다
 */
const META_KEY = 'chess.sync'; // { user, cursor }: 마지막으로 받은 서버 시각
const OVERLAP_MS = 60_000; // 서버 시각이 겹치는 경우를 위해 조금 앞부터 다시 받는다(받은 걸 또 받아도 결과는 같다)
const PAGE = 500;
const PUSH_CHUNK = 50;
const DEBOUNCE_MS = 2000;
const INTERVAL_MS = 60_000;

const state = { user: null, status: 'off', lastSyncAt: null, error: null }; // status: off | syncing | ok | error
let client = null;
let running = null;
let again = false;
let timer = null;

const readMeta = () => {
  try {
    return JSON.parse(localStorage.getItem(META_KEY) ?? '{}');
  } catch {
    return {};
  }
};
const writeMeta = (m) => localStorage.setItem(META_KEY, JSON.stringify(m));

function setState(patch) {
  Object.assign(state, patch);
  window.dispatchEvent(new Event('sync-changed'));
}

/** 지금 상태 { user: { id, email } | null, status, lastSyncAt, error } */
export function getSyncState() {
  return { ...state, enabled: cloudEnabled };
}

/** 앱 시작 때 한 번 */
export async function startCloudSync() {
  client = await getClient();
  if (!client) return;

  client.auth.onAuthStateChange((event, session) => {
    const user = session?.user ?? null;
    // 이 기능 전에 로그인했다가 로그아웃한 기기: 남아 있는 계정 프로필을 걷는다
    if (event === 'INITIAL_SESSION' && !user && profileOwnerUnknown() && readMeta().user) resetProfile();
    // 콜백 안에서 Supabase를 다시 부르면 막힐 수 있어 다음 틱으로 미룬다
    setTimeout(() => onUser(user), 0);
  });

  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(syncNow, DEBOUNCE_MS);
  };
  window.addEventListener('games-changed', (e) => e.detail?.source !== 'cloud' && soon());
  window.addEventListener('profile-changed', (e) => e.detail?.source !== 'cloud' && soon());
  window.addEventListener('stars-changed', (e) => e.detail?.source !== 'cloud' && soon());
  window.addEventListener('online', () => syncNow());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncNow());
  setInterval(() => document.visibilityState === 'visible' && syncNow(), INTERVAL_MS);
}

async function onUser(user) {
  if ((user?.id ?? null) === (state.user?.id ?? null)) return;
  if (!user) {
    // 로그아웃: 계정 프로필을 이 기기에서 걷는다(기록은 남긴다)
    if (getProfileOwner()) resetProfile();
    setState({ user: null, status: 'off', error: null });
    return;
  }
  setState({ user: { id: user.id, email: user.email }, status: 'ok', error: null });
  const meta = readMeta();
  if (meta.user !== user.id) {
    // 이 기기에서 이 계정으로 처음: 서버의 기록을 처음부터 받고, 이 기기의 기록을 모두 올린다
    await queueAllGames();
    writeMeta({ user: user.id, cursor: null });
  }
  syncNow();
}

/** 지금 맞춘다. 이미 도는 중이면 끝난 뒤 한 번 더 */
export function syncNow() {
  if (!client || !state.user) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    setState({ status: 'syncing' });
    try {
      do {
        again = false;
        await pull();
        await push();
        await syncProfile();
        await syncWallet();
      } while (again);
      setState({ status: 'ok', lastSyncAt: new Date().toISOString(), error: null });
    } catch (err) {
      console.error('동기화 실패', err);
      setState({ status: 'error', error: err?.message ?? String(err) });
    } finally {
      running = null;
    }
  })();
  return running;
}

async function pull() {
  const meta = readMeta();
  const since = meta.cursor ? new Date(Date.parse(meta.cursor) - OVERLAP_MS).toISOString() : null;
  let cursor = meta.cursor ?? null;
  const pending = new Set((await listOutbox()).map((e) => e.id));
  for (let from = 0; ; from += PAGE) {
    let q = client.from('games').select('id, data, deleted, updated_at').order('updated_at').range(from, from + PAGE - 1);
    if (since) q = q.gt('updated_at', since);
    const { data: rows, error } = await q;
    if (error) throw error;
    const put = [];
    const remove = [];
    for (const row of rows) {
      const decision = decideRemote(row, await getGame(row.id), pending.has(row.id));
      if (decision === 'put') put.push(row.data);
      else if (decision === 'remove') remove.push(row.id);
      if (!cursor || row.updated_at > cursor) cursor = row.updated_at;
    }
    await applyRemote({ put, remove });
    if (rows.length < PAGE) break;
  }
  writeMeta({ ...readMeta(), cursor });
}

async function push() {
  const entries = await listOutbox();
  for (let i = 0; i < entries.length; i += PUSH_CHUNK) {
    const chunk = entries.slice(i, i + PUSH_CHUNK);
    const rows = await Promise.all(
      chunk.map(async (e) => {
        const game = await getGame(e.id);
        return { user_id: state.user.id, id: e.id, data: game, deleted: !game };
      }),
    );
    const { error } = await client.from('games').upsert(rows, { onConflict: 'user_id,id' });
    if (error) throw error;
    await clearOutbox(chunk);
  }
}

async function syncProfile() {
  const { data: row, error } = await client.from('profiles').select('data').eq('user_id', state.user.id).maybeSingle();
  if (error) throw error;
  const local = getProfile();
  if (getProfileOwner() !== state.user.id) {
    // 손님일 때의 프로필이다: 계정 프로필이 있으면 그것을 쓰고, 없으면 지금 프로필로 계정 프로필을 만든다
    if (row?.data) setProfile(row.data, { source: 'cloud' });
    else {
      const { error: e3 } = await client.from('profiles').upsert({ user_id: state.user.id, data: { ...local, updatedAt: new Date().toISOString() } }); // 지갑은 바로 뒤 syncWallet이 싣는다
      if (e3) throw e3;
    }
    setProfileOwner(state.user.id);
    return;
  }
  const isDefault = local.nickname === DEFAULT_PROFILE.nickname && local.avatar?.type === 'logo';
  const decision = decideProfile(local, row?.data, isDefault);
  if (decision === 'pull') setProfile(row.data, { source: 'cloud' });
  else if (decision === 'push') {
    // 바꾼 시각이 없으면 가장 이른 시각으로: 다른 기기에서 바꾼 프로필이 이긴다
    // 프로필만 바꾸고 같은 줄의 스타 지갑은 그대로 둔다(다른 기기가 올린 기록을 지우지 않게)
    const data = { ...local, updatedAt: local.updatedAt ?? new Date(0).toISOString(), ...(row?.data?.wallet ? { wallet: row.data.wallet } : {}) };
    const { error: e2 } = await client.from('profiles').upsert({ user_id: state.user.id, data });
    if (e2) throw e2;
  }
}

/**
 * 스타 지갑: 서버(프로필 줄의 data.wallet)와 이 기기의 기록을 합쳐 양쪽에 둔다.
 * 합치기만 하므로 어느 기기에서 벌거나 샀든 사라지지 않는다(stars.js mergeWallet).
 */
async function syncWallet() {
  const { data: row, error } = await client.from('profiles').select('data').eq('user_id', state.user.id).maybeSingle();
  if (error) throw error;
  const local = getWallet();
  const remote = row?.data?.wallet ?? null;
  const merged = mergeWallet(local, remote);
  if (!sameWallet(merged, local)) setWallet(merged, 'cloud');
  if (remote && sameWallet(merged, remote)) return;
  const { error: e2 } = await client.from('profiles').upsert({ user_id: state.user.id, data: { ...(row?.data ?? getProfile()), wallet: merged } });
  if (e2) throw e2;
}
