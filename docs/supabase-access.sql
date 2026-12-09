begin;

create table if not exists public.siduper_sessions (
  id text primary key,
  payload jsonb not null,
  revoked boolean not null default false,
  expires_at timestamptz not null
);
create index if not exists siduper_sessions_expiry on public.siduper_sessions (expires_at);
alter table public.siduper_sessions enable row level security;
revoke all on public.siduper_sessions from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.siduper_sessions to service_role;

create or replace function public.siduper_prevent_session_reopen()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.revoked and not new.revoked then
    raise exception 'Session revoked';
  end if;
  return new;
end;
$$;
revoke all on function public.siduper_prevent_session_reopen() from public, anon, authenticated;
drop trigger if exists siduper_session_revocation on public.siduper_sessions;
create trigger siduper_session_revocation before update on public.siduper_sessions
for each row execute function public.siduper_prevent_session_reopen();

create table if not exists public.siduper_audit (
  id uuid primary key,
  at timestamptz not null,
  actor text not null,
  role text not null,
  action text not null,
  target text not null,
  result text not null
);
create index if not exists siduper_audit_recent on public.siduper_audit (at desc);
alter table public.siduper_audit enable row level security;
revoke all on public.siduper_audit from public, anon, authenticated, service_role;
grant select, insert on public.siduper_audit to service_role;

create table if not exists public.siduper_directory_lock (
  name text primary key,
  owner uuid not null,
  expires_at timestamptz not null
);
alter table public.siduper_directory_lock enable row level security;
revoke all on public.siduper_directory_lock from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.siduper_directory_lock to service_role;

create or replace function public.siduper_acquire_directory_lock(requester uuid)
returns boolean language sql set search_path = '' as $$
  with acquired as (
    insert into public.siduper_directory_lock as locks (name, owner, expires_at)
    values ('directory', requester, now() + interval '3 minutes')
    on conflict (name) do update set owner = excluded.owner, expires_at = excluded.expires_at
      where locks.expires_at <= now()
    returning 1
  ) select exists (select 1 from acquired);
$$;

create or replace function public.siduper_release_directory_lock(requester uuid)
returns boolean language sql set search_path = '' as $$
  with released as (
    delete from public.siduper_directory_lock where name = 'directory' and owner = requester returning 1
  ) select exists (select 1 from released);
$$;

revoke all on function public.siduper_acquire_directory_lock(uuid) from public, anon, authenticated, service_role;
revoke all on function public.siduper_release_directory_lock(uuid) from public, anon, authenticated, service_role;
grant execute on function public.siduper_acquire_directory_lock(uuid) to service_role;
grant execute on function public.siduper_release_directory_lock(uuid) to service_role;

commit;

