import { CLOUD_URL, CLOUD_KEY } from './cloud-config.js';

/** 로그인 서버(Supabase)가 설정돼 있는지 */
export const cloudEnabled = Boolean(CLOUD_URL && CLOUD_KEY);

let clientPromise = null;

/**
 * Supabase 클라이언트. 필요할 때 처음 불러온다. 설정이 없으면 null
 * 로그인은 구글(implicit): 구글에서 돌아오면 주소가 #access_token=... 이고, 클라이언트가 읽어 로그인한다.
 * 로그인하면 대전 기록과 프로필이 계정에 저장돼 다른 기기와 맞춰진다(cloud-sync.js).
 */
export function getClient() {
  if (!cloudEnabled) return Promise.resolve(null);
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(CLOUD_URL, CLOUD_KEY, {
      auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'chess.cloudAuth' },
    }),
  );
  return clientPromise;
}

/** 주소가 로그인에서 돌아온 것인지(#access_token=… 또는 #error=…) */
export function isAuthReturn(hash = location.hash) {
  return /^#(access_token|error|error_code|error_description)=|[#&](access_token|error_description)=/.test(hash);
}

/**
 * 로그인에서 돌아왔을 때: 클라이언트가 주소를 읽고 로그인을 끝낼 때까지 기다린다.
 * @returns {Promise<'ok' | 'error'>}
 */
export async function finishLogin() {
  const failed = /error/.test(location.hash);
  const client = await getClient();
  if (!client) return 'error';
  const { data } = await client.auth.getSession(); // 초기화(주소 읽기)가 끝나야 돌아온다
  return !failed && data.session ? 'ok' : 'error';
}

/** 구글 로그인 화면으로 보낸다. 끝나면 이 페이지(해시 빼고)로 돌아온다 */
export async function signInWithGoogle() {
  const client = await getClient();
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname },
  });
  if (error) throw error;
}

export async function signOut() {
  const client = await getClient();
  await client?.auth.signOut();
}
