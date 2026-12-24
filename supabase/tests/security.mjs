import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
await db.exec(`create role anon; create role authenticated; create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.uid'))$$;
grant usage on schema auth to authenticated;`)
await db.exec(readFileSync(new URL('../migrations/202612220001_dominion.sql',import.meta.url),'utf8'))
await db.exec(readFileSync(new URL('../migrations/202612230001_first_administrator.sql',import.meta.url),'utf8'))
await db.exec(readFileSync(new URL('../migrations/202612240001_xauusd247.sql',import.meta.url),'utf8'))
for (let i=1;i<=4;i++)await db.exec(`insert into auth.users values('${id(i)}','test${i}@example.invalid',null,null,null);insert into auth.sessions values('${id(i)}','${id(i)}',null)`)
await db.exec(`insert into dx_private.first_admin(nominated,email_digest) select id,sha256(convert_to(lower(email),'UTF8')) from profiles where id='${id(1)}';
update auth.users set email_confirmed_at=now() where id!='${id(1)}'; insert into dx_private.worker values(sha256(convert_to('test-only','UTF8')))`)
const as=n=>db.exec(`reset role;set role authenticated; set test.uid='${id(n)}'`)
const count=async(table,n)=>assert.equal((await db.query('select * from '+table)).rows.length,n)
await as(1);await count('profiles',0)
await assert.rejects(db.exec('select * from dx_private.first_admin'))
await db.exec('reset role')
assert.equal((await db.query("select count(*)::int n from profiles where role='admin'")).rows[0].n,0)
await db.exec(`update auth.users set email_confirmed_at=now() where id='${id(1)}'`)
await count('dx_private.first_admin',0)
assert.equal((await db.query("select id from profiles where role='admin' and status='approved'")).rows[0].id,id(1))
await as(2);await count('profiles',1)
await assert.rejects(db.exec("update profiles set role='admin'"))
await assert.rejects(db.exec("insert into workspaces(body) values('{}')"))
await db.exec("update profiles set status='approved'")
await assert.rejects(db.exec("insert into workspaces(body) values('{}')"))
await as(1);await count('profiles',4);await db.exec("update profiles set status='approved' where role='member'")
await as(2);await db.exec(`insert into workspaces(body) values('{}');insert into shares(kind,title,body) values('layout','test','{}');
insert into alerts(symbol,frame,source,period,direction,level) values('XAUUSD','1m','Price',14,'above',100)`)
await count('workspaces',1);await as(3);await count('workspaces',0);await count('alerts',0);await count('shares',1)
await db.exec("delete from shares");await count('shares',1)
await db.exec('reset role; set role anon')
await assert.rejects(db.exec("select * from profiles"))
await assert.rejects(db.exec("select alert_worker('wrong')"))
const [a]=(await db.query("select alert_worker('test-only') rules")).rows[0].rules
for(let i=0;i<2;i++)await db.query("select alert_worker('test-only',$1,$2,1,'test')",[a.id,a.version])
await as(2);await count('notifications',1)
assert.equal((await db.query('select enabled from alerts')).rows[0].enabled,false)
await db.exec("insert into alerts(symbol,frame,source,period,direction,level) values('XAUUSD247','1m','Price',14,'above',100)")
await assert.rejects(db.exec("insert into alerts(symbol,frame,source,period,direction,level) values('OTHER','1m','Price',14,'above',100)"))
await count('alerts',2);await as(3);await count('alerts',0)
await as(1);await db.exec(`update profiles set status='suspended' where id='${id(2)}'`)
await as(2);await count('workspaces',0);await count('shares',0);await count('notifications',0)
await db.exec("reset role;delete from auth.sessions")
await as(1);await count('profiles',0)
console.log('PostgreSQL policies OK — ownership, roles, approval, suspension, session expiry, alerts and duplicate rejection')
await db.close()
