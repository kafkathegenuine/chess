/**
 * 기기 동기화 서버(Supabase) 주소와 공개 키.
 * 공개 키(publishable/anon)는 브라우저에 그대로 실리는 값이라 저장소에 넣어도 된다.
 * 데이터는 행 단위 보안(RLS)으로 로그인한 본인 것만 읽고 쓸 수 있다. docs/supabase.sql 참고.
 * 비어 있으면 동기화 기능이 꺼진다.
 */
export const CLOUD_URL = 'https://kxmttstwobmkgzsctvmi.supabase.co';
export const CLOUD_KEY = 'sb_publishable_iWI2fAlEXpr-r6arBk4p2Q_dgyZLllF';
