import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { before, after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { loadTypeScript } from "./load-typescript.mjs";
const db=new PGlite();
const [pastor,caregiver,other,ordinary,member,person,household,shared,privateCase]=Array.from({length:9},(_,i)=>"10000000-0000-4000-8000-"+String(i+1).padStart(12,"0"));
const q=async(sql,args=[])=> (await db.query(sql,args)).rows;
async function as(role,id,fn){
 await db.exec("set role "+role);
 try{await q("select set_config('request.jwt.claim.sub',$1,false)",[id||""]);return await fn();}
 finally{await db.exec("reset role");await q("select set_config('request.jwt.claim.sub','',false)");}
}
const migration=async(name)=>readFile(new URL("../supabase/migrations/"+name,import.meta.url),"utf8");
before(async()=>{
 await db.exec(`create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema public,auth to anon,authenticated,service_role;`);
 await db.exec((await migration("001_church_events.sql")).replace("create extension if not exists pgcrypto;",""));
 await db.exec(await migration("011_church_people_households.sql"));
 await db.exec(await migration("20261221145445_pastoral_care.sql"));
 for(const id of [pastor,caregiver,other,ordinary,member])await q("insert into auth.users values($1)",[id]);
 for(const id of [pastor,caregiver,other,ordinary])await q("insert into public.event_admins values($1)",[id]);
 for(const [id,name,role] of [[pastor,"Pastor","pastor"],[caregiver,"Caregiver","caregiver"],[other,"Other","caregiver"],[member,"Not an office user","pastor"]])await q("insert into public.pastoral_care_users values($1,$2,$3)",[id,name,role]);
 await q("insert into public.church_households(id,name) values($1,'Test family')",[household]);
 await q("insert into public.church_people(id,household_id,first_name,last_name) values($1,$2,'Test','Person')",[person,household]);
 await as("authenticated",pastor,async()=>{
  await q("insert into public.pastoral_care_cases(id,person_id,household_id,title,category,assigned_to,confidentiality) values($1,$2,$3,'Shared case','general',$4,'assigned'),($5,$2,$3,'Private case','general',$4,'pastor')",[shared,person,household,caregiver,privateCase]);
  await q("insert into public.pastoral_care_notes(case_id,body) values($1,'Private note')",[shared]);
  await q("insert into public.pastoral_care_tasks(case_id,title,due_date) values($1,'Call','2026-12-22'),($2,'Private call','2026-12-22')",[shared,privateCase]);
  await q("insert into public.pastoral_care_visits(case_id,visit_date,kind) values($1,'2026-12-22','home'),($2,'2026-12-22','hospital')",[shared,privateCase]);
 });
});
after(async()=>db.close());
test("pastor sees all; caregiver sees only assigned shared case and its child rows, never notes",async()=>{
 await as("authenticated",pastor,async()=>{assert.equal((await q("select * from public.pastoral_care_cases")).length,2);assert.equal((await q("select * from public.pastoral_care_notes")).length,1)});
 await as("authenticated",caregiver,async()=>{assert.deepEqual((await q("select id from public.pastoral_care_cases")).map(r=>r.id),[shared]);assert.equal((await q("select * from public.pastoral_care_notes")).length,0);assert.equal((await q("select * from public.pastoral_care_tasks")).length,1);assert.equal((await q("select * from public.pastoral_care_visits")).length,1);});
});
test("ordinary admins, unassigned caregivers and non-office pastor roster accounts cannot read cases",async()=>{
 for(const id of [ordinary,other,member])await as("authenticated",id,async()=>assert.equal((await q("select * from public.pastoral_care_cases")).length,0));
 await as("anon",null,async()=>assert.rejects(q("select * from public.pastoral_care_cases")));
});
test("caregiver cannot escalate role, change cases, access private child records, or forge a note",async()=>{
 await as("authenticated",caregiver,async()=>{
  await assert.rejects(q("update public.pastoral_care_users set role='pastor'"));
  assert.equal((await q("update public.pastoral_care_cases set confidentiality='assigned' returning id")).length,0);
  await assert.rejects(q("insert into public.pastoral_care_notes(case_id,body) values($1,'Not permitted')",[shared]));
  await assert.rejects(q("insert into public.pastoral_care_tasks(case_id,title,due_date) values($1,'Not permitted','2026-12-22')",[privateCase]));
  assert.equal((await q("update public.pastoral_care_tasks set status='done' returning id")).length,1);
  await assert.rejects(q("update public.pastoral_care_tasks set case_id=$1",[privateCase]));
 });
});
test("public prayer submission is insert-only, cannot set review status; only pastor can read",async()=>{
 await as("anon",null,async()=>{
  await q("insert into public.pastoral_prayer_requests(message,sharing_preference) values('Test request','pastor')");
  await assert.rejects(q("select * from public.pastoral_prayer_requests"));
  await assert.rejects(q("insert into public.pastoral_prayer_requests(message,status) values('Test','closed')"));
 });
 await as("authenticated",ordinary,async()=>assert.equal((await q("select * from public.pastoral_prayer_requests")).length,0));
 await as("authenticated",caregiver,async()=>assert.equal((await q("select * from public.pastoral_prayer_requests")).length,0));
 await as("authenticated",pastor,async()=>assert.equal((await q("update public.pastoral_prayer_requests set status='reviewed' returning id")).length,1));
});
test("reassignment and revocation remove child access immediately",async()=>{
 await as("authenticated",pastor,()=>q("update public.pastoral_care_cases set assigned_to=$1 where id=$2",[other,shared]));
 await as("authenticated",caregiver,async()=>assert.equal((await q("select * from public.pastoral_care_tasks")).length,0));
 await as("authenticated",other,async()=>assert.equal((await q("select * from public.pastoral_care_tasks")).length,1));
 await q("delete from public.event_admins where user_id=$1",[other]);
 await as("authenticated",other,async()=>assert.equal((await q("select * from public.pastoral_care_tasks")).length,0));
});
test("input validation restricts actions, strips unexpected fields and checks dates",()=>{
 const {validateCareMutation,validatePrayer}=loadTypeScript("src/lib/pastoral-care.ts");
 assert.equal(validateCareMutation({kind:"note",case_id:shared,body:"test"},"caregiver","POST"),null);
 assert.equal(validateCareMutation({kind:"task",case_id:shared,title:"test",due_date:"2026-02-31"},"pastor","POST"),null);
 assert.deepEqual(validateCareMutation({kind:"task",id:shared,status:"done",case_id:privateCase,created_by:pastor},"caregiver","PATCH").body,{status:"done"});
 assert.equal(validatePrayer({full_name:"",email:"invalid",message:"test",sharing_preference:"pastor"}),null);
 assert.deepEqual(validatePrayer({full_name:"",email:"",message:"test",sharing_preference:"pastor",status:"closed"}),{full_name:"",email:"",message:"test",sharing_preference:"pastor"});
});
