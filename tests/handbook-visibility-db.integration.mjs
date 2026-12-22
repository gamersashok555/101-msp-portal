import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const sql = filename => readFileSync(new URL("../supabase/manual/"+filename, import.meta.url), "utf8");
const id = {
 officer:"00000000-0000-4000-8000-000000000001",
 admin:"00000000-0000-4000-8000-000000000002",
 instructor:"00000000-0000-4000-8000-000000000003",
 blocked:"00000000-0000-4000-8000-000000000004",
 nonmember:"00000000-0000-4000-8000-000000000005",
};
await db.exec(`
create role anon; create role authenticated;
create schema auth; create schema storage;
grant usage on schema auth,public to anon,authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create table public.profiles(id uuid primary key, role text, is_blocked boolean, member boolean);
create function public.is_regiment_member() returns boolean language sql stable security definer set search_path='' as $$select coalesce((select member from public.profiles where id=auth.uid()), false)$$;
create table public.units(id bigint primary key, name text, is_active boolean);
create table public.positions(id bigint primary key, unit_id bigint references public.units, name text, is_active boolean);
create table public.personnel(id bigint primary key, position_id bigint references public.positions);
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
insert into public.profiles values
('${id.officer}','officer',false,true),('${id.admin}','admin',false,true),
('${id.instructor}','instructor',false,true),('${id.blocked}','officer',true,true),
('${id.nonmember}','admin',false,false);
insert into public.units values (1,'Командование полка',true),(2,'Рота',true),(3,'Неактивно',false);
insert into public.positions values (10,1,'Командир',true),(20,2,'Командир',true),(30,1,'Неактивная',false),(40,3,'Неактивное подразделение',true);
insert into public.personnel values (1,10);
`);
await db.exec(sql("04-reference-sections.sql"));
await db.exec(`
update public.portal_handbook_topics set overview='Описание звания' where topic_key='enlisted';
update public.portal_handbook_topics set overview='Описание службы' where topic_key='service';
insert into public.portal_handbook_position_notes(position_id,overview,duties) values (10,'Описание должности','Обязанности');
`);
await db.exec(sql("07-handbook-visibility.sql"));
const q = async (s,params=[]) => (await db.query(s,params)).rows;
const role = async (who) => {
 await db.exec("reset role");
 await q("select set_config('request.jwt.claim.sub',$1,false)",[id[who]??""]);
 await db.exec("set role "+(who==="anon"?"anon":"authenticated"));
};
const set = (key,target,hidden) => q("select public.set_portal_handbook_entry_hidden($1,$2,$3) as value",[key,target,hidden]);
const visibleTopics = () => q("select topic_key,overview from public.portal_handbook_topics order by topic_key");
const publicPositions = () => q("select * from public.get_public_handbook_positions()");
const managedPositions = () => q("select * from public.get_managed_handbook_positions()");
await role("officer");
assert.equal((await managedPositions()).length,2);
assert.equal((await set("enlisted",null,true))[0].value,true);
assert.equal((await set("service",null,true))[0].value,true);
assert.equal((await set(null,10,true))[0].value,true);
assert.equal((await managedPositions()).find(x=>x.position_id===10).overview,"Описание должности");
await assert.rejects(()=>set("enlisted",10,true), /exactly one/);
await assert.rejects(()=>set(null,30,true), /not active/);
await assert.rejects(()=>set(null,40,true), /not active/);
await assert.rejects(()=>set("unknown",null,true), /Unknown/);
await assert.rejects(()=>q("update public.portal_handbook_topics set is_hidden=false where topic_key='enlisted'"), /permission denied/);
await assert.rejects(()=>q("update public.portal_handbook_position_notes set is_hidden=false where position_id=10"), /permission denied/);
for (const who of ["anon","instructor","blocked","nonmember"]) {
 await role(who);
 assert.ok(!(await visibleTopics()).some(t=>["enlisted","service"].includes(t.topic_key)));
 assert.deepEqual((await publicPositions()).map(p=>p.position_id),[20]);
 await assert.rejects(()=>set("enlisted",null,false), /permission denied|access required/);
 await assert.rejects(()=>managedPositions(),/permission denied|access required/);
 console.log(who+": public filtering and denied management OK");
}
await role("admin");
assert.equal((await visibleTopics()).find(t=>t.topic_key==="enlisted").overview,"Описание звания");
assert.equal((await managedPositions()).find(t=>t.position_id===10).is_hidden,true);
await db.exec("reset role");
await db.exec(sql("07-handbook-visibility.sql"));
await role("admin");
assert.equal((await managedPositions()).find(t=>t.position_id===10).is_hidden,true);
await set("enlisted",null,false); await set("service",null,false); await set(null,10,false);
await set(null,20,true); await set(null,20,false); // empty/new position notes round trip
await q("insert into public.portal_handbook_position_notes (position_id,overview,duties,powers,subordination) values (10,'Edited','Обязанности','','') on conflict (position_id) do update set position_id=excluded.position_id, overview=excluded.overview,duties=excluded.duties,powers=excluded.powers,subordination=excluded.subordination returning position_id");
await role("anon");
assert.equal((await visibleTopics()).find(t=>t.topic_key==="enlisted").overview,"Описание звания");
assert.equal((await visibleTopics()).find(t=>t.topic_key==="service").overview,"Описание службы");
assert.equal((await publicPositions()).find(t=>t.position_id===10).overview,"Edited");
assert.deepEqual((await publicPositions()).map(p=>p.position_id),[10,20]);
await db.exec("reset role");
assert.equal((await q("select position_id from public.personnel"))[0].position_id,10);
assert.equal((await q("select count(*)::int as n from public.positions"))[0].n,4);
console.log("Officer/admin hide/restore all three tabs, existing text, duplicate titles, new notes, existing editor, inactive positions, idempotency, personnel and OShS preservation: OK");
await db.close();
