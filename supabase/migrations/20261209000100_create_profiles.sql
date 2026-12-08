begin;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 60),
  department text not null default '' check (char_length(department) <= 80),
  grade text not null default '' check (char_length(grade) <= 30),
  avatar text not null default 'initial',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

revoke all privileges on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (full_name, department, grade) on table public.profiles to authenticated;

create policy profiles_select_own
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy profiles_update_own
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create function public.campusbuy_set_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

revoke all on function public.campusbuy_set_profile_updated_at() from public, anon, authenticated;

create trigger campusbuy_profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.campusbuy_set_profile_updated_at();

create function public.campusbuy_create_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.campusbuy_create_user_profile() from public, anon, authenticated;

create trigger campusbuy_auth_user_created
  after insert on auth.users
  for each row execute function public.campusbuy_create_user_profile();

-- Fill gaps for existing users without changing any existing profile row.
insert into public.profiles (id)
select id from auth.users
on conflict (id) do nothing;

commit;
