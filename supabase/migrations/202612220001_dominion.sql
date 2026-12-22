create schema if not exists dx_private;
revoke all on schema dx_private from public, anon, authenticated;
grant usage on schema dx_private to authenticated, anon;

create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 email text not null,
 registered timestamptz not null default now(),
 role text not null default 'member' check(role in ('admin','member')),
 status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')),
 can_share boolean not null default true,
 can_alert boolean not null default true
);
create index profiles_status on public.profiles(status,registered);
create function dx_private.register() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.email is not null then
  insert into public.profiles(id,email) values(new.id,new.email)
    on conflict(id) do update set email=excluded.email;
 end if;
 return new;
end $$;
revoke all on function dx_private.register() from public,anon,authenticated;
create trigger register_member after insert or update of email on auth.users for each row execute function dx_private.register();

create function dx_private.active_session() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id
 where s.user_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid
 and u.email_confirmed_at is not null and (s.not_after is null or s.not_after>now())
 and (u.banned_until is null or u.banned_until<=now()))
$$;
create function dx_private.allowed(cap text default 'view') returns boolean language sql stable security definer set search_path='' as $$
 select dx_private.active_session() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='approved'
 and case cap when 'admin' then p.role='admin' when 'share' then p.can_share when 'alert' then p.can_alert else cap='view' end)
$$;
revoke all on function dx_private.active_session(),dx_private.allowed(text) from public,anon;
grant execute on function dx_private.active_session(),dx_private.allowed(text) to authenticated;

create table public.workspaces(
 owner uuid primary key default auth.uid() references public.profiles on delete cascade,
 revision integer not null default 1 check(revision>0),
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=1500000),
 modified timestamptz not null default now()
);
create function dx_private.revise() returns trigger language plpgsql set search_path='' as $$
begin new.modified=now(); new.revision=old.revision+1; return new; end $$;
revoke all on function dx_private.revise() from public,anon,authenticated;
create trigger bump_revision before update on public.workspaces for each row execute function dx_private.revise();
create table public.shares(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references public.profiles on delete cascade,
 kind text not null check(kind in ('layout','indicators','drawing')),
 title text not null check(length(title) between 1 and 64),
 body jsonb not null check(octet_length(body::text)<=32000),
 created timestamptz not null default now()
);
create index shares_by_owner on public.shares(owner);
create index shares_recent on public.shares(created desc);
create table public.alerts(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references public.profiles on delete cascade,
 symbol text not null check(symbol in ('XAUUSD','XAGUSD','BTCUSD','ETHUSD','EURUSD','GBPUSD','USDJPY','USDCHF','USDCAD','AUDUSD','NZDUSD')),
 frame text not null check(frame ~ '^[1-9][0-9]{0,3}[smhdwM]$'),
 source text not null check(length(source) between 1 and 32),
 period integer not null check(period between 2 and 500),
 direction text not null check(direction in ('above','below','touch','crossOver','crossUnder')),
 level double precision not null check(abs(level)<1e12),
 recurring boolean not null default false,
 enabled boolean not null default true,
 version uuid not null default gen_random_uuid()
);
create function dx_private.change_rule() returns trigger language plpgsql set search_path='' as $$
begin new.version=gen_random_uuid(); return new; end $$;
revoke all on function dx_private.change_rule() from public,anon,authenticated;
create trigger change_rule before update on public.alerts for each row execute function dx_private.change_rule();
create index alerts_owner on public.alerts(owner);
create index alerts_enabled on public.alerts(symbol) where enabled;
create table public.notifications(
 id bigint generated always as identity primary key,
 owner uuid not null references public.profiles on delete cascade,
 rule uuid not null,
 stamp bigint not null,
 message text not null check(length(message)<=180),
 created timestamptz not null default now(),
 unique(rule,stamp)
);
create index notifications_recent on public.notifications(owner,created desc);

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.shares enable row level security;
alter table public.alerts enable row level security;
alter table public.notifications enable row level security;
revoke all on public.profiles,public.workspaces,public.shares,public.alerts,public.notifications from public,anon,authenticated;
grant select on public.profiles,public.workspaces,public.shares,public.alerts,public.notifications to authenticated;
grant update(status,can_share,can_alert) on public.profiles to authenticated;
grant insert(body),update(body) on public.workspaces to authenticated;
grant insert(kind,title,body),delete on public.shares to authenticated;
grant insert(symbol,frame,source,period,direction,level,recurring,enabled),update(symbol,frame,source,period,direction,level,recurring,enabled),delete on public.alerts to authenticated;
create policy read_profiles on public.profiles for select to authenticated using(
 (id=(select auth.uid()) and (select dx_private.active_session())) or (select dx_private.allowed('admin')));
create policy manage_members on public.profiles for update to authenticated using(
 role='member' and (select dx_private.allowed('admin'))) with check(role='member' and (select dx_private.allowed('admin')));
create policy workspace on public.workspaces for all to authenticated using(
 owner=(select auth.uid()) and (select dx_private.allowed())) with check(owner=(select auth.uid()) and (select dx_private.allowed()));
create policy read_shares on public.shares for select to authenticated using((select dx_private.allowed()));
create policy add_share on public.shares for insert to authenticated with check(owner=(select auth.uid()) and (select dx_private.allowed('share')));
create policy unshare on public.shares for delete to authenticated using(owner=(select auth.uid()) and (select dx_private.allowed()));
create policy manage_alerts on public.alerts for all to authenticated using(owner=(select auth.uid()) and (select dx_private.allowed('alert')))
 with check(owner=(select auth.uid()) and (select dx_private.allowed('alert')));
create policy read_events on public.notifications for select to authenticated using(owner=(select auth.uid()) and (select dx_private.allowed()));

-- An independent worker credential grants only these two operations. No service role in Railway.
create table dx_private.worker(digest bytea primary key);
alter table dx_private.worker enable row level security;
revoke all on dx_private.worker from public,anon,authenticated;
create function dx_private.dispatch(secret text, rule_id uuid, ver uuid, ts bigint, note text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare r public.alerts; result jsonb;
begin
 if not exists(select 1 from dx_private.worker where digest=sha256(convert_to(secret,'UTF8'))) then
  raise exception 'denied' using errcode='42501';
 end if;
 if rule_id is null then
  select coalesce(jsonb_agg(to_jsonb(a)-'owner'),'[]'::jsonb) into result from public.alerts a
  join public.profiles p on p.id=a.owner where p.status='approved' and p.can_alert and a.enabled;
  return result;
 end if;
 select a.* into r from public.alerts a join public.profiles p on p.id=a.owner
 where a.id=rule_id and a.version=ver and p.status='approved' and p.can_alert and a.enabled for update of a;
 if found then
  insert into public.notifications(owner,rule,stamp,message) values(r.owner,r.id,ts,note) on conflict do nothing;
  if found and not r.recurring then update public.alerts set enabled=false where id=r.id; end if;
 end if;
 return '[]'::jsonb;
end $$;
create function public.alert_worker(secret text,rule_id uuid default null,ver uuid default null,ts bigint default null,note text default null)
 returns jsonb language sql security invoker set search_path='' as $$
 select dx_private.dispatch(secret,rule_id,ver,ts,note)
$$;
revoke all on function dx_private.dispatch(text,uuid,uuid,bigint,text),public.alert_worker(text,uuid,uuid,bigint,text) from public,authenticated;
grant execute on function dx_private.dispatch(text,uuid,uuid,bigint,text),public.alert_worker(text,uuid,uuid,bigint,text) to anon;
