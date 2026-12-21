import assert from "node:assert/strict";
import {test} from "node:test";
import {createRequire} from "node:module";
import {loadTypeScript} from "./load-typescript.mjs";
const {NextRequest}=createRequire(import.meta.url)("next/server");
const site="https://church.example.test";
const user="10000000-0000-4000-8000-000000000001";
const fakeDb={
 publicApiUrl:p=>new URL(p,"https://database.example.test").toString(),
 publicHeaders:token=>({Authorization:"Bearer "+(token||"public-key"),"Content-Type":"application/json"}),
 supabaseConfigured:()=>true,
};
const substitutes={"@/lib/church-events":fakeDb};
const admin=()=>loadTypeScript("src/app/api/admin/pastoral-care/route.ts",substitutes);
const prayer=()=>loadTypeScript("src/app/api/prayer/route.ts",substitutes);
function req(method,body,token=true,origin=site){
 const headers={"Content-Type":"application/json",Origin:origin};if(token)headers.Cookie="salt_event_access=test-token";
 return new NextRequest(site+"/api/test",{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
}
test("pastoral API fails closed for unauthenticated, unrostered, and cross-origin writes",async t=>{
 const fetch=t.mock.method(globalThis,"fetch",async url=>new URL(url).pathname==="/auth/v1/user"?Response.json({id:user}):Response.json([]));
 const route=admin();
 assert.equal((await route.GET(req("GET",undefined,false))).status,403);assert.equal(fetch.mock.callCount(),0);
 assert.equal((await route.POST(req("POST",{kind:"case"},true,"https://other.example"))).status,403);assert.equal(fetch.mock.callCount(),0);
 assert.equal((await route.GET(req("GET"))).status,403);assert.equal(fetch.mock.callCount(),2);
});
test("caregiver cannot POST private notes or PATCH prayer state even with valid session",async t=>{
 const fetch=t.mock.method(globalThis,"fetch",async url=>new URL(url).pathname==="/auth/v1/user"?Response.json({id:user}):new URL(url).pathname.endsWith("/church_office_access")?Response.json([{user_id:user,role:"caregiver",active:true,pastoral_test_access:false}]):Response.json([{role:"caregiver"}]));
 const route=admin();
 assert.equal((await route.POST(req("POST",{kind:"note",case_id:user,body:"private"}))).status,400);
 assert.equal((await route.PATCH(req("PATCH",{kind:"prayer",id:user,status:"closed"}))).status,400);
 assert.equal(fetch.mock.callCount(),6);
});
test("prayer submission uses only allowlisted fields and never returns request data",async t=>{
 const fetch=t.mock.method(globalThis,"fetch",async (url,options)=>{
  assert.equal(new URL(url).pathname,"/rest/v1/pastoral_prayer_requests");
  assert.equal(options.headers.Authorization,"Bearer public-key");
  assert.equal(options.headers.Prefer,"return=minimal");
  assert.deepEqual(JSON.parse(options.body),{full_name:"",email:"",message:"Test prayer",sharing_preference:"pastor"});
  return new Response(null,{status:201});
 });
 const route=prayer();
 const response=await route.POST(req("POST",{full_name:"",email:"",message:"Test prayer",sharing_preference:"pastor",status:"closed"},false));
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true});
 assert.equal((await route.POST(req("POST",{website:"bot"},false))).status,200);
 assert.equal(fetch.mock.callCount(),1);
});
