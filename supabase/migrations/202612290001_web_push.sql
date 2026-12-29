-- Private opt-in devices and a durable, leased notification outbox.
create table dx_private.push_devices (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.profiles on delete cascade,
 endpoint text not null unique check(length(endpoint) <= 2048),
 p256dh text not null check(length(p256dh) between 86 and 88),
 auth_key text not null check(length(auth_key) between 21 and 24),
 last_test timestamptz,
 test_state text not null default 'Not tested'
);
create index push_devices_owner on dx_private.push_devices(owner);
create table dx_private.push_outbox (
 id bigint generated always as identity primary key,
 device uuid not null references dx_private.push_devices on delete cascade,
 notification bigint references public.notifications on delete cascade,
 body text not null check(length(body)<=180),
 created timestamptz not null default now(),
 due timestamptz not null default now(),
 attempts integer not null default 0,
 lease uuid,
 unique(device,notification)
);
create index push_outbox_due on dx_private.push_outbox(due);
alter table dx_private.push_devices enable row level security;
alter table dx_private.push_outbox enable row level security;
revoke all on dx_private.push_devices,dx_private.push_outbox from public,anon,authenticated;

create function dx_private.enqueue_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into dx_private.push_outbox(device,notification,body)
 select d.id,new.id,new.message from dx_private.push_devices d
 where d.owner=new.owner on conflict do nothing;
 return new;
end $$;
revoke all on function dx_private.enqueue_push() from public,anon,authenticated;
create trigger enqueue_push after insert on public.notifications
for each row execute function dx_private.enqueue_push();

-- The Railway API verifies the user's signed-in account before any device
-- operation. Only the existing secret-authenticated worker can invoke this RPC.
create function dx_private.push_dispatch(secret text, action text, actor uuid,
 device jsonb, job_id bigint, lease_id uuid, outcome text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d dx_private.push_devices; j dx_private.push_outbox; result jsonb;
begin
 if not exists(select 1 from dx_private.worker where digest=sha256(convert_to(secret,'UTF8'))) then
  raise exception 'denied' using errcode='42501';
 end if;
 if action in ('status','enable','disable','test') then
  if actor is null or not exists(select 1 from public.profiles p where p.id=actor and p.status='approved' and p.can_alert) then
   raise exception 'denied' using errcode='42501';
  end if;
  select * into d from dx_private.push_devices where endpoint=device->>'endpoint' for update;
  if action='enable' then
   if d.id is not null and d.owner<>actor then
    -- A new account must first unsubscribe and generate its own endpoint.
    return jsonb_build_object('active',false,'conflict',true);
   end if;
   if d.id is null then
    if (select count(*) from dx_private.push_devices where owner=actor)>=10 then
     return jsonb_build_object('active',false,'limit',true);
    end if;
    insert into dx_private.push_devices(owner,endpoint,p256dh,auth_key)
    values(actor,device->>'endpoint',device->'keys'->>'p256dh',device->'keys'->>'auth')
    on conflict(endpoint) do nothing returning * into d;
   else
    update dx_private.push_devices set p256dh=device->'keys'->>'p256dh',auth_key=device->'keys'->>'auth'
    where id=d.id returning * into d;
   end if;
  end if;
  if d.id is null or d.owner<>actor then return jsonb_build_object('active',false); end if;
  if action='disable' then
   delete from dx_private.push_devices where id=d.id;
   return jsonb_build_object('active',false);
  elsif action='test' then
   if d.last_test is not null and d.last_test>now()-interval '60 seconds' then
    return jsonb_build_object('active',true,'testState',d.test_state,'limited',true);
   end if;
   update dx_private.push_devices set last_test=now(),test_state='Queued' where id=d.id returning * into d;
   insert into dx_private.push_outbox(device,body,due) values(d.id,'Test notification · Dominion X Web Push is working.',now()+interval '15 seconds');
  end if;
  return jsonb_build_object('active',true,'testState',d.test_state);
 elsif action='claim' then
  delete from dx_private.push_outbox where created<now()-interval '24 hours';
  with picked as (
   select q.id from dx_private.push_outbox q
   join dx_private.push_devices pd on pd.id=q.device
   join public.profiles p on p.id=pd.owner
   where q.due<=now() and p.status='approved' and p.can_alert
   order by q.due,q.id limit 8 for update of q skip locked
  ), claimed as (
   update dx_private.push_outbox q set lease=gen_random_uuid(),due=now()+interval '2 minutes',attempts=q.attempts+1
   from picked where q.id=picked.id returning q.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'lease',c.lease,'attempts',c.attempts,
    'notification',c.notification,'body',c.body,'subscription',jsonb_build_object(
    'endpoint',pd.endpoint,'keys',jsonb_build_object('p256dh',pd.p256dh,'auth',pd.auth_key)))),'[]'::jsonb)
  into result from claimed c join dx_private.push_devices pd on pd.id=c.device;
  return result;
 elsif action='ack' then
  select * into j from dx_private.push_outbox where id=job_id and lease=lease_id for update;
  if j.id is null then return 'false'::jsonb; end if;
  if outcome='gone' then
   delete from dx_private.push_devices where id=j.device;
  elsif outcome='sent' or outcome='failed' or j.attempts>=8 then
   if j.notification is null then
    update dx_private.push_devices set test_state=case when outcome='sent' then 'Accepted by push service' else 'Delivery failed' end where id=j.device;
   end if;
   delete from dx_private.push_outbox where id=j.id;
  elsif outcome='retry' then
   update dx_private.push_outbox set lease=null,due=now()+make_interval(secs=>least(1800,15*power(2,j.attempts-1)::integer)) where id=j.id;
   if j.notification is null then update dx_private.push_devices set test_state='Retrying' where id=j.device; end if;
  else raise exception 'Invalid outcome';
  end if;
  return 'true'::jsonb;
 end if;
 raise exception 'Invalid action';
end $$;
create function public.push_worker(secret text, action text, actor uuid default null,
 device jsonb default null, job_id bigint default null, lease_id uuid default null, outcome text default null)
returns jsonb language sql security invoker set search_path='' as $$
 select dx_private.push_dispatch(secret,action,actor,device,job_id,lease_id,outcome)
$$;
revoke all on function dx_private.push_dispatch(text,text,uuid,jsonb,bigint,uuid,text),
 public.push_worker(text,text,uuid,jsonb,bigint,uuid,text) from public,authenticated;
grant execute on function dx_private.push_dispatch(text,text,uuid,jsonb,bigint,uuid,text),
 public.push_worker(text,text,uuid,jsonb,bigint,uuid,text) to anon;
