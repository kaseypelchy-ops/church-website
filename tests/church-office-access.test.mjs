import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {before,after,test} from "node:test";
import {PGlite} from "@electric-sql/pglite";
import {loadTypeScript} from "./load-typescript.mjs";
const db=new PGlite();
const roles=["system_admin","pastor","caregiver","office_staff","ministry_lead","hospitality","worship","finance"];
const account=Object.fromEntries(roles.map((r,i)=>[r,"10000000-0000-4000-8000-"+String(i+1).padStart(12,"0")]));
const id="20000000-0000-4000-8000-000000000001";
const outsider="10000000-0000-4000-8000-000000000099";
const sql=async(s,args=[]) => (await db.query(s,args)).rows;
async function as(role,user,fn){
 await db.exec("set role "+role);
 try{await sql("select set_config('request.jwt.claim.sub',$1,false)",[user||""]);return await fn();}
 finally{await db.exec("reset role");await sql("select set_config('request.jwt.claim.sub','',false)");}
}
before(async()=>{
 await db.exec(`create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
 create schema auth;create table auth.users(id uuid primary key,email text unique,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text);alter table storage.objects enable row level security;
 grant usage on schema public,auth,storage to anon,authenticated,service_role;
 grant select,insert,delete on storage.objects to authenticated;
 `);
 const root=new URL("../supabase/migrations/",import.meta.url);
 for(const file of (await readdir(root)).sort()){
  if(!file.endsWith(".sql")||file.startsWith("010_"))continue;
  if(file.endsWith("_church_office_roles.sql")){
   for(const [role,user] of Object.entries(account))await sql("insert into auth.users values($1,$2,now())",[user,role+"@example.test"]);
   await sql("insert into auth.users values($1,'outsider@example.test',now())",[outsider]);
   await sql("insert into public.event_admins values($1)",[account.system_admin]);
   await sql("insert into public.pastoral_care_users values($1,'Shared test administrator','pastor')",[account.system_admin]);
  }
  const source=(await readFile(new URL(file,root),"utf8")).replace("create extension if not exists pgcrypto;","");
  try{await db.exec(source)}catch(e){throw new Error(file+" : "+e.message,{cause:e})}
 }
 await db.exec(await readFile(new URL("../supabase/drafts/church_office_multi_roles.sql",import.meta.url),"utf8"));
 await as("authenticated",account.system_admin,async()=>{
  for(const role of roles.filter(r=>r!=="system_admin"))await sql("select public.church_office_assign_staff($1,$2,$3,true)",[role+"@example.test",role,role]);
  await sql("insert into public.church_people(id,first_name,last_name) values($1,'Fictional','Person')",[id]);
  await sql("insert into public.church_events(title,starts_at,status) values('Draft',now(),'draft')");
  await sql("insert into public.hospitality_inventory_items(name,unit) values('Test cups','each')");
  await sql("insert into public.church_inquiries(full_name,email,subject,message) values('Test Person','test@example.test','Test subject','Test message example')").catch(()=>{});
 });
 await as("authenticated",account.pastor,async()=>{
  await sql("insert into public.pastoral_care_cases(id,person_id,title,category,assigned_to,confidentiality) values($1,$1,'Case','general',$2,'assigned')",[id,account.caregiver]);
  await sql("insert into public.pastoral_care_notes(case_id,body) values($1,'Synthetic confidential note')",[id]);
 });
});
after(async()=>db.close());
test("database and server permission maps agree for every role",async()=>{
 const {rolePermissions,allowed}=loadTypeScript("src/lib/church-office-access.ts");
 const permissions=["office","admin","finance","pastoral",...new Set(Object.values(rolePermissions).flat())];
 for(const role of roles)await as("authenticated",account[role],async()=>{
  for(const permission of permissions){
   const dbPermission=(await sql("select office_private.has_permission($1) as allowed",[permission]))[0].allowed;
   assert.equal(dbPermission,allowed({role,active:true,pastoral_test_access:role==="system_admin"},permission),role+" / "+permission);
  }
 });
});
test("new staff are not legacy event administrators; direct API RLS isolates modules",async()=>{
 await as("authenticated",account.hospitality,async()=>{
  assert.equal((await sql("select * from public.hospitality_inventory_items")).length,1);
  assert.equal((await sql("select * from public.church_people")).length,0);
  assert.equal((await sql("select * from public.pastoral_care_notes")).length,0);
  assert.equal((await sql("select * from public.church_events")).length,0);
  await assert.rejects(sql("insert into public.church_people(first_name,last_name) values('No','Permission')"));
  assert.equal((await sql("select public.is_event_admin($1) as result",[account.hospitality]))[0].result,false);
 });
 await as("authenticated",account.ministry_lead,async()=>{
  assert.equal((await sql("select * from public.church_people")).length,1);
  assert.equal((await sql("update public.church_people set first_name='No' returning id")).length,0);
  assert.equal((await sql("select * from public.pastoral_care_notes")).length,0);
 });
 await as("authenticated",account.caregiver,async()=>{
  assert.equal((await sql("select * from public.pastoral_care_cases")).length,1);
  assert.equal((await sql("select * from public.pastoral_care_notes")).length,0);
  assert.equal((await sql("select * from public.church_people")).length,1);
 });
 await as("authenticated",account.pastor,async()=>assert.equal((await sql("select * from public.pastoral_care_notes")).length,1));
 await as("authenticated",account.finance,async()=>assert.equal((await sql("select * from public.church_people")).length,0));
});
test("staff list and role mutations restricted; self changes and unverified accounts denied",async()=>{
 await as("authenticated",account.office_staff,async()=>{
  assert.equal((await sql("select * from public.church_office_access")).length,1);
  await assert.rejects(sql("select * from public.church_office_list_staff()"));
  await assert.rejects(sql("select public.church_office_assign_staff('outsider@example.test','Outsider','system_admin',true)"));
  await assert.rejects(sql("update public.church_office_access set role='system_admin'"));
 });
 await as("authenticated",account.system_admin,async()=>{
  assert.equal((await sql("select * from public.church_office_list_staff()")).length,8);
  await assert.rejects(sql("select public.church_office_assign_staff('system_admin@example.test','Admin','caregiver',false)"));
  await assert.rejects(sql("select public.church_office_assign_staff('missing@example.test','Missing','caregiver',true)"));
 });
 await as("authenticated",outsider,async()=>assert.equal((await sql("select * from public.church_office_access")).length,0));
});
test("revocation takes effect for existing sessions, test access can be disabled",async()=>{
 await as("authenticated",account.system_admin,async()=>{
  await sql("select public.church_office_assign_staff('caregiver@example.test','Caregiver','caregiver',false)");
  await sql("select public.church_office_revoke_test_access($1)",[account.system_admin]);
  assert.equal((await sql("select * from public.pastoral_care_notes")).length,0);
 });
 await as("authenticated",account.caregiver,async()=>{
  assert.equal((await sql("select * from public.church_office_access")).length,0);
  assert.equal((await sql("select * from public.pastoral_care_cases")).length,0);
 });
});
test("path authorization denies access to unrecognized routes and separate sensitive tools",()=>{
 const {routePermission,allowed}=loadTypeScript("src/lib/church-office-access.ts");
 const role={role:"hospitality",active:true,pastoral_test_access:false};
 assert.equal(allowed(role,routePermission("/api/admin/hospitality-inventory","PUT")),true);
 assert.equal(allowed(role,routePermission("/api/admin/people","GET")),false);
 assert.equal(routePermission("/api/admin/unknown","POST"),null);
 assert.equal(allowed({role:"system_admin",active:true,pastoral_test_access:false},"pastoral"),false);
});
test("access changes are recorded and immutable to office users",async()=>{
 await as("authenticated",account.system_admin,async()=>{
  const history=await sql("select * from public.church_office_access_log");
  assert.ok(history.some(x=>x.target_id===account.caregiver&&x.previous_active===true&&x.new_active===false&&x.actor_id===account.system_admin));
  assert.ok(history.some(x=>x.target_id===account.system_admin&&x.previous_pastoral_test_access===true&&x.new_pastoral_test_access===false));
  await assert.rejects(sql("delete from public.church_office_access_log"));
 });
 await as("authenticated",account.office_staff,async()=>assert.equal((await sql("select * from public.church_office_access_log")).length,0));
});

test("combined roles grant only their union, can remove secondary access and audit it",async()=>{
 const {allowed}=loadTypeScript("src/lib/church-office-access.ts");
 await as("authenticated",account.system_admin,async()=>{
  await sql("select public.church_office_assign_staff_v2('hospitality@example.test','Hospitality and worship',array['hospitality','worship'],true)");
  await assert.rejects(sql("select public.church_office_assign_staff('hospitality@example.test','No','hospitality',true)"));
 });
 await as("authenticated",account.hospitality,async()=>{
  const a=(await sql("select * from public.church_office_access"))[0];
  for(const p of ["hospitality","sunday","media","finance","admin","pastoral","people_read"]){
   assert.equal((await sql("select office_private.has_permission($1) as ok",[p]))[0].ok,allowed(a,p));
  }
  assert.equal(allowed(a,"sunday"),true);assert.equal(allowed(a,"pastoral"),false);
  assert.equal((await sql("select * from public.pastoral_care_notes")).length,0);
  await assert.rejects(sql("select public.church_office_assign_staff_v2('hospitality@example.test','No',array['system_admin'],true)"));
 });
 await as("authenticated",account.system_admin,async()=>{
  await sql("select public.church_office_assign_staff_v2('hospitality@example.test','Hospitality',array['hospitality'],true)");
  const log=await sql("select * from public.church_office_access_log where target_id=$1",[account.hospitality]);
  assert.ok(log.some(x=>x.previous_additional_roles?.includes("worship")&&x.new_additional_roles.length===0));
  await assert.rejects(sql("select public.church_office_assign_staff_v2('hospitality@example.test','No',array['hospitality','hospitality'],true)"));
  await assert.rejects(sql("select public.church_office_assign_staff_v2('hospitality@example.test','No',array['unknown'],true)"));
  await assert.rejects(sql("select public.church_office_assign_staff_v2('hospitality@example.test','No',array[]::text[],true)"));
  await assert.rejects(sql("select public.church_office_assign_staff_v2('system_admin@example.test','No',array['pastor'],true)"));
 });
 await as("authenticated",account.hospitality,async()=>{
  assert.equal((await sql("select office_private.has_permission('sunday') as ok"))[0].ok,false);
 });
});
test("secondary pastoral roles explicitly grant and revoke confidential access",async()=>{
 await as("authenticated",account.system_admin,async()=>{
  await sql("select public.church_office_assign_staff_v2('office_staff@example.test','Office and care',array['office_staff','caregiver'],true)");
 });
 await as("authenticated",account.office_staff,async()=>{
  assert.equal((await sql("select pastoral_private.care_role() as role"))[0].role,"caregiver");
  assert.equal((await sql("select * from public.pastoral_care_notes")).length,0);
 });
 await as("authenticated",account.system_admin,async()=>{
  await sql("select public.church_office_assign_staff_v2('office_staff@example.test','Office and pastor',array['office_staff','caregiver','pastor'],true)");
 });
 await as("authenticated",account.office_staff,async()=>{
  assert.equal((await sql("select pastoral_private.care_role() as role"))[0].role,"pastor");
  assert.equal((await sql("select * from public.pastoral_care_notes")).length,1);
 });
 await as("authenticated",account.system_admin,async()=>{
  await sql("select public.church_office_assign_staff_v2('office_staff@example.test','Office staff',array['office_staff'],true)");
 });
 await as("authenticated",account.office_staff,async()=>{
  assert.equal((await sql("select pastoral_private.care_role() as role"))[0].role,null);
  assert.equal((await sql("select * from public.pastoral_care_notes")).length,0);
 });
});
