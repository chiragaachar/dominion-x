-- The project owner may nominate a specific existing profile before it confirms
-- its email. No public function or client role can read or change this grant.
create table dx_private.first_admin (
  singleton boolean primary key default true check(singleton),
  nominated uuid not null references public.profiles(id) on delete cascade,
  email_digest bytea not null
);
alter table dx_private.first_admin enable row level security;
revoke all on dx_private.first_admin from public,anon,authenticated;
create function dx_private.activate_first_admin() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.email_confirmed_at is null or old.email_confirmed_at is not null
    or new.email is null or new.deleted_at is not null
    or (new.banned_until is not null and new.banned_until>now()) then
    return new;
 end if;
 delete from dx_private.first_admin where nominated=new.id
    and email_digest=sha256(convert_to(lower(new.email),'UTF8'));
 if found then
  update public.profiles set role='admin',status='approved'
    where id=new.id and lower(email)=lower(new.email) and role='member' and status='pending'
    and not exists(select 1 from public.profiles where role='admin');
 end if;
 return new;
end $$;
revoke all on function dx_private.activate_first_admin() from public,anon,authenticated;
create trigger dx_confirm_first_admin after update of email_confirmed_at on auth.users
for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
execute function dx_private.activate_first_admin();
