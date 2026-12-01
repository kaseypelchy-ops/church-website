import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadTypeScript} from "./load-typescript.mjs";

const kinds=["heading","text","event","image","divider","link","qr"];
const {insertStarters,starterBlocks}=loadTypeScript("src/lib/bulletin-insert-starters.ts",{
 "@/lib/bulletins":{bulletinKinds:kinds}
});
const {validateInsert}=loadTypeScript("src/lib/bulletin-inserts.ts",{
 "@/lib/bulletins":{bulletinKinds:kinds}
});
const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("Announcement starters contain unique templates and valid editable content",()=>{
 const unique=new Set(insertStarters.map(t=>t.key));
 assert.equal(unique.size,insertStarters.length);
 assert.ok(insertStarters.length>=4);
 for(const template of insertStarters){
  assert.ok(["full","half","quarter"].includes(template.size));
  assert.ok(template.blocks.length>=2);
  assert.ok(template.blocks.some(b=>b.kind==="heading"));
  let i=0;
  const blocks=starterBlocks(template.key,()=> "00000000-0000-4000-8000-"+String(++i).padStart(12,"0"));
  assert.equal(blocks.length,template.blocks.length);
  assert.equal(new Set(blocks.map(b=>b.id)).size,blocks.length);
  assert.ok(blocks.every(b=>b.side==="front"));
  const valid=validateInsert({title:template.name,size:template.size,sides:template.sides,status:"draft",
   bulletin_id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",is_template:false,blocks});
  assert.ok(valid,template.name+" must be accepted by the real API validator");
 }
});

test("Full, half and quarter prints are actual Letter sheets with fit checks",()=>{
 const css=read("src/app/admin/bulletins/inserts/print/print.css");
 const component=read("src/components/bulletins/bulletin-insert-print.tsx");
 assert.match(css,/@page\{size:letter portrait;margin:0\}/);
 assert.match(css,/width:8\.5in!important;height:11in!important/);
 assert.match(css,/insert-print-sheet--half\{grid-template-rows:repeat\(2/);
 assert.match(css,/insert-print-sheet--quarter\{grid-template-columns:repeat\(2/);
 assert.match(component,/block\.scrollHeight>block\.clientHeight/);
 assert.match(component,/img\.naturalWidth===0/);
 assert.match(component,/fit!=="fits"/);
 assert.match(css,/is-print-blocked \.insert-print-sheets\{display:none!important\}/);
});
