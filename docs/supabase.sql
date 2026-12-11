-- Archess 기기 동기화용 테이블. Supabase 대시보드 → SQL Editor에 붙여 넣고 Run 한 번.
-- 로그인한 본인 행만 읽고 쓸 수 있다(RLS).

-- 서버가 바뀐 시각을 찍는다(기기 시계와 상관없이 "어디까지 받았는지"를 정하는 기준)
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- 대전 기록: data에 앱의 기록(JSON) 그대로. 지운 게임은 deleted = true, data = null로 남긴다
create table if not exists public.games (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists games_user_updated on public.games (user_id, updated_at);
create or replace trigger games_touch before insert or update on public.games
  for each row execute function public.touch_updated_at();

alter table public.games enable row level security;
drop policy if exists "own games" on public.games;
create policy "own games" on public.games for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 프로필: 닉네임·프로필 이미지
create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create or replace trigger profiles_touch before insert or update on public.profiles
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.games, public.profiles to authenticated;
