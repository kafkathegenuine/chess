import { CLOUD_URL, CLOUD_KEY } from './cloud-config.js';

/** 동기화 서버가 설정돼 있는지 */
export const cloudEnabled = Boolean(CLOUD_URL && CLOUD_KEY);

let clientPromise = null;

/**
 * Supabase 클라이언트. 필요할 때 처음 불러온다(동기화를 안 쓰면 받지 않음). 설정이 없으면 null
 * 로그인은 메일 링크(implicit): 링크를 누르면 주소 #access_token=... 으로 돌아오고, 클라이언트가 읽어 로그인한다.
 * implicit을 쓰는 이유: 링크를 요청한 브라우저가 아니어도(메일 앱 안 브라우저 등) 로그인된다.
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

/** 주소가 메일 링크 로그인에서 돌아온 것인지(#access_token=… 또는 #error=…) */
export function isAuthReturn(hash = location.hash) {
  return /^#(access_token|error|error_code|error_description)=|[#&](access_token|error_description)=/.test(hash);
}

/**
 * 메일 링크에서 돌아왔을 때: 클라이언트가 주소를 읽고 로그인을 끝낼 때까지 기다린다.
 * @returns {Promise<'ok' | 'error'>}
 */
export async function finishLinkLogin() {
  const failed = /error/.test(location.hash);
  const client = await getClient();
  if (!client) return 'error';
  const { data } = await client.auth.getSession(); // 초기화(주소 읽기)가 끝나야 돌아온다
  return !failed && data.session ? 'ok' : 'error';
}

/** 이 페이지 주소(해시 빼고): 메일 링크가 여기로 돌아온다 */
function returnUrl() {
  return location.origin + location.pathname;
}

/** 이메일로 로그인 링크를 보낸다(처음이면 계정이 만들어진다) */
export async function sendLoginLink(email) {
  const client = await getClient();
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true, emailRedirectTo: returnUrl() },
  });
  if (error) throw error;
}

export async function signOut() {
  const client = await getClient();
  await client?.auth.signOut();
}
