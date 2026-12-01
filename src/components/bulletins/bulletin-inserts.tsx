"use client";
import {useCallback,useEffect,useState} from "react";
import {MediaPicker} from "@/components/admin/media-picker";
import {insertStarters,starterBlocks} from "@/lib/bulletin-insert-starters";
import {bulletinKinds,type BulletinKind} from "@/lib/bulletins";
import {type BulletinInsert,type InsertBlock,type InsertSide,type InsertSize,createInsertBlock} from "@/lib/bulletin-inserts";

type Draft=Omit<BulletinInsert,"id"|"created_at"|"updated_at"> & {id:string|null};
const kinds:Record<BulletinKind,string>={heading:"Heading",text:"Paragraph",event:"Event",image:"Image",divider:"Divider",link:"Link",qr:"QR code"};
const sizes:Record<InsertSize,string>={full:"Full page · 8.5 × 11",half:"Half page · 8.5 × 5.5",quarter:"Quarter page · 4.25 × 5.5"};
const example=(bulletinId:string):Draft=>({
 id:null,bulletin_id:bulletinId,is_template:false,title:"Special Announcement",size:"half",sides:1,status:"draft",
 blocks:[createInsertBlock("heading"),createInsertBlock("text")]
});
async function request(url:string,init?:RequestInit){
 const r=await fetch(url,{...init,credentials:"same-origin",cache:"no-store"});
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(data.error||"Request failed.");
 return data;
}
export function BulletinInsertStudio({bulletinId,sundayDate}:{bulletinId:string;sundayDate:string}){
 const [records,setRecords]=useState<BulletinInsert[]>([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [draft,setDraft]=useState<Draft|null>(null),[dirty,setDirty]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [activeSide,setActiveSide]=useState<InsertSide>("front"),[selected,setSelected]=useState<string|null>(null);
 const [dragged,setDragged]=useState<string|null>(null);
 const load=useCallback(async()=>{
  const list=await request("/api/admin/bulletin-inserts?bulletin_id="+encodeURIComponent(bulletinId)) as BulletinInsert[];
  setRecords(list);return list;
 },[bulletinId]);
 useEffect(()=>{let live=true;
  void Promise.resolve().then(()=>load()).catch(e=>{if(live)setError(e instanceof Error?e.message:"Unable to load inserts.");}).finally(()=>{if(live)setLoading(false)});
  return()=>{live=false};
 },[load]);
 const change=(fn:(v:Draft)=>Draft)=>{setDraft(v=>v?fn(v):v);setDirty(true);setNotice("");};
 const setBlock=(id:string,part:Partial<InsertBlock>)=>change(v=>({...v,blocks:v.blocks.map(b=>b.id===id?{...b,...part}:b)}));
 const start=()=>{if(dirty&&!window.confirm("Discard unsaved insert edits?"))return;setDraft(example(bulletinId));setDirty(true);setSelected(null);setActiveSide("front");setError("");setNotice("");};
 const startFromDesign=(key:string)=>{
  if(dirty&&!window.confirm("Discard unsaved insert edits?"))return;
  const template=insertStarters.find(t=>t.key===key);
  if(!template)return;
  setDraft({...example(bulletinId),title:template.name,size:template.size,sides:template.sides,blocks:starterBlocks(key,()=>crypto.randomUUID())});
  setDirty(true);setSelected(null);setActiveSide("front");setError("");setNotice("Starter loaded. Customize its wording and save the insert to this Sunday.");
 };
 const open=(v:BulletinInsert)=>{if(dirty&&!window.confirm("Discard unsaved insert edits?"))return;setDraft({...v});setDirty(false);setSelected(null);setActiveSide("front");setError("");setNotice("");};
 const fromTemplate=(v:BulletinInsert)=>{if(dirty&&!window.confirm("Discard unsaved insert edits?"))return;
  setDraft({id:null,bulletin_id:bulletinId,is_template:false,title:v.title,size:v.size,sides:v.sides,status:"draft",blocks:v.blocks.map(b=>({...b,id:crypto.randomUUID()}))});
  setDirty(true);setActiveSide("front");setNotice("Template copied. Save to attach it to this Sunday.");
 };
 const save=async(asTemplate=false)=>{
  if(!draft)return;setBusy(true);setError("");setNotice("");
  const payload={...draft,id:undefined,bulletin_id:asTemplate?null:bulletinId,is_template:asTemplate,status:asTemplate?"draft":draft.status};
  try{
   const endpoint=asTemplate||!draft.id?"/api/admin/bulletin-inserts":"/api/admin/bulletin-inserts?id="+draft.id;
   const response=await request(endpoint,{method:asTemplate||!draft.id?"POST":"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}) as BulletinInsert;
   await load();
   if(!asTemplate){setDraft({...response});setDirty(false);}
   setNotice(asTemplate?"Reusable template saved.":"Insert saved to this Sunday.");
  }catch(e){setError(e instanceof Error?e.message:"Save failed.");}finally{setBusy(false)}
 };
 const remove=async()=>{
  if(!draft?.id||!window.confirm("Delete this insert from this Sunday?"))return;
  setBusy(true);try{await request("/api/admin/bulletin-inserts?id="+draft.id,{method:"DELETE"});await load();setDraft(null);setDirty(false);setNotice("Insert deleted.");}
  catch(e){setError(e instanceof Error?e.message:"Delete failed.");}finally{setBusy(false)}
 };
 const move=(id:string,beforeId?:string,side?:InsertSide)=>{
  if(!draft)return;
  change(v=>{const blocks=[...v.blocks],index=blocks.findIndex(b=>b.id===id);
   if(index<0||id===beforeId)return v;
   const [block]=blocks.splice(index,1);if(side)block.side=side;
   const target=beforeId?blocks.findIndex(b=>b.id===beforeId):-1;
   if(target>=0)blocks.splice(target,0,block);else blocks.push(block);
   return {...v,blocks};});
 };
 const drop=(e:React.DragEvent<HTMLElement>,side:InsertSide,beforeId?:string)=>{
  e.preventDefault();e.stopPropagation();
  const kind=e.dataTransfer.getData("application/x-insert-kind") as BulletinKind;
  if(bulletinKinds.includes(kind)){const block=createInsertBlock(kind,side);change(v=>{const blocks=[...v.blocks];const pos=beforeId?blocks.findIndex(x=>x.id===beforeId):-1;if(pos>=0)blocks.splice(pos,0,block);else blocks.push(block);return {...v,blocks};});setSelected(block.id);return;}
  const id=e.dataTransfer.getData("application/x-insert-block")||dragged;
  if(id){move(id,beforeId,side);setDragged(null);}
 };
 const add=(kind:BulletinKind)=>{const b=createInsertBlock(kind,activeSide);change(v=>({...v,blocks:[...v.blocks,b]}));setSelected(b.id);};
 const sunday=records.filter(r=>!r.is_template),templates=records.filter(r=>r.is_template);
 const blocks= draft?.blocks.filter(b=>b.side===activeSide)??[];
 const selectedBlock=draft?.blocks.find(b=>b.id===selected);
 return <section className="church-admin-panel bulletin-inserts-studio bulletin-no-print" id="bulletin-inserts">
  <div className="insert-studio-heading"><div><p className="bulletin-library-kicker">OPTIONAL PRINTED EXTRAS</p><h2>Special Announcement Inserts</h2>
   <p>Prepare a separate announcement slick for {sundayDate}. Inserts stay attached to this bulletin but print independently of its four panels.</p></div>
   <button type="button" className="salt-button salt-button--dark" onClick={start}>+ New insert</button>
  </div>
  {error&&<p className="church-admin-error" role="alert">{error}</p>}
  {notice&&<p role="status" className="church-admin-notice">{notice}</p>}
  <div className="insert-starter-section">
   <div className="insert-starter-heading"><div><p className="bulletin-library-kicker">QUICK START</p><h3>Start from a design</h3><p>Choose a layout, personalize the wording, then save it to this Sunday. Each design is fully editable.</p></div><span className="insert-starter-count">{insertStarters.length} starter designs</span></div>
   <div className="insert-starter-grid">{insertStarters.map(starter=><button className="insert-starter-card" type="button" key={starter.key} disabled={busy} onClick={()=>startFromDesign(starter.key)}>
     <span className="insert-starter-card-top"><span className="insert-starter-icon" aria-hidden="true">{starter.key==="church-event"?"EV":starter.key==="community-outreach"?"CO":starter.key==="missions"?"MI":"WS"}</span><span className="insert-starter-size">{sizes[starter.size].split(" · ")[0]}</span></span>
     <strong className="insert-starter-name">{starter.name}</strong>
     <span className="insert-starter-description">{starter.description}</span>
     <span className="insert-starter-footer"><span>{sizes[starter.size].split(" · ")[1]} in</span><span className="insert-starter-use">Use design <span aria-hidden="true">→</span></span></span>
   </button>)}</div>
  </div>
  <div className="insert-library-grid">
   <div><div className="insert-library-heading"><h3>For this Sunday</h3><span>{sunday.length} saved</span></div>{loading?<p>Loading inserts…</p>:sunday.length===0?<p className="insert-empty">No inserts attached yet.</p>:
    <div className="insert-library-list">{sunday.map(r=><button type="button" key={r.id} onClick={()=>open(r)} aria-pressed={draft?.id===r.id}><strong>{r.title}</strong><span>{sizes[r.size]} · {r.sides===2?"Two-sided":"One-sided"} · {r.status==="published"?"Final":"Draft"}</span></button>)}</div>}</div>
   <div><div className="insert-library-heading"><h3>Saved templates</h3><span>{templates.length} templates</span></div>{templates.length===0?<p className="insert-empty">No reusable designs saved.</p>:
    <div className="insert-library-list">{templates.map(r=><button type="button" key={r.id} onClick={()=>fromTemplate(r)}><strong>{r.title}</strong><span>Use this reusable design →</span></button>)}</div>}</div>
  </div>
  {draft&&<div className="insert-editor">
   <div className="insert-editor-title"><div><p className="bulletin-library-kicker">YOUR CURRENT DESIGN</p><h3>{draft.title||"New insert"}</h3></div><span className={dirty?"insert-unsaved":"insert-saved"}>{dirty?"Unsaved changes":"Saved"}</span></div>
   <div className="insert-settings">
    <label>Insert title<input maxLength={150} value={draft.title} onChange={e=>change(v=>({...v,title:e.target.value}))}/></label>
    <label>Paper size<select value={draft.size} onChange={e=>change(v=>({...v,size:e.target.value as InsertSize}))}>{Object.entries(sizes).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
    <label>Printing<select value={draft.sides} onChange={e=>{const sides=Number(e.target.value) as 1|2;change(v=>({...v,sides,blocks:sides===1?v.blocks.map(b=>({...b,side:"front"})):v.blocks}));if(sides===1)setActiveSide("front");}}><option value={1}>Single-sided</option><option value={2}>Two-sided</option></select></label>
    <label>Approval status<select value={draft.status} onChange={e=>change(v=>({...v,status:e.target.value as "draft"|"published"}))}><option value="draft">Draft</option><option value="published">Final / approved</option></select></label>
   </div>
   <div className="insert-builder-heading"><h3>Visual insert builder</h3><p>Drag blocks within the canvas to rearrange them. Select any block to edit its contents.</p></div>
   <div className="insert-side-tabs" role="group" aria-label="Select insert side"><button type="button" aria-pressed={activeSide==="front"} onClick={()=>setActiveSide("front")}>Front</button>{draft.sides===2&&<button type="button" aria-pressed={activeSide==="back"} onClick={()=>setActiveSide("back")}>Back</button>}</div>
   <div className="insert-palette" aria-label="Add insert content">{bulletinKinds.map(kind=><button type="button" key={kind} draggable onDragStart={e=>{e.dataTransfer.setData("application/x-insert-kind",kind);e.dataTransfer.effectAllowed="copy";}} onClick={()=>add(kind)}>+ {kinds[kind]}</button>)}</div>
   <div className="insert-design-grid">
    <div className="insert-design-canvas">
     <div className={"insert-design-paper insert-design-paper--"+draft.size} onDragOver={e=>e.preventDefault()} onDrop={e=>drop(e,activeSide)}>
      <div className="insert-design-paper-head"><span>SALT &amp; LIGHT CHURCH</span><small>{activeSide==="front"?"FRONT":"BACK"}</small></div>
      {blocks.map((block,index)=><div key={block.id} className={"insert-canvas-block"+(selected===block.id?" is-selected":"")}
       draggable onDragStart={e=>{setDragged(block.id);e.dataTransfer.setData("application/x-insert-block",block.id);}}
       onDragEnd={()=>setDragged(null)} onDragOver={e=>{e.preventDefault();e.stopPropagation();}} onDrop={e=>drop(e,activeSide,block.id)}>
       <button type="button" className="insert-canvas-select" onClick={()=>setSelected(block.id)}>
        <small>{index+1} · {kinds[block.kind]}</small>
        <strong>{block.kind==="heading"?block.title||"Untitled heading":block.title|| (block.kind==="divider"?"────────────":block.body?.slice(0,85)||"Click to edit")}</strong>
       </button>
       <div className="insert-canvas-move"><button type="button" aria-label="Move up" disabled={index===0} onClick={()=>move(block.id,blocks[index-1].id)}>↑</button><button type="button" aria-label="Move down" disabled={index===blocks.length-1} onClick={()=>move(blocks[index+1].id,block.id)}>↓</button></div>
      </div>)}
      {blocks.length===0&&<div className="insert-design-placeholder">Drag a block here or choose one above.</div>}
     </div>
     <small>Canvas is a content layout guide. Use the print preview to verify exact paper output.</small>
    </div>
    <div className="insert-block-inspector"><h4>Selected content</h4>
    {!selectedBlock?<p>Select a block on the left to edit it.</p>:<>
     <p>{kinds[selectedBlock.kind]}</p>
     {selectedBlock.kind!=="divider"&&selectedBlock.kind!=="text"&&<label>{selectedBlock.kind==="image"?"Image caption":"Heading / title"}<input maxLength={180} value={selectedBlock.title} onChange={e=>setBlock(selectedBlock.id,{title:e.target.value})}/></label>}
     {["text","event","link"].includes(selectedBlock.kind)&&<label>Content<textarea rows={5} maxLength={3000} value={selectedBlock.body} onChange={e=>setBlock(selectedBlock.id,{body:e.target.value})}/></label>}
     {selectedBlock.kind==="image"&&<MediaPicker value={selectedBlock.url} onChoose={url=>setBlock(selectedBlock.id,{url})}/>}
     {["image","link","event","qr"].includes(selectedBlock.kind)&&<label>{selectedBlock.kind==="qr"?"QR destination URL":"Link / image URL"}<input type="url" maxLength={500} value={selectedBlock.url} placeholder="https://" onChange={e=>setBlock(selectedBlock.id,{url:e.target.value})}/></label>}
     <label>Side<select value={selectedBlock.side} onChange={e=>setBlock(selectedBlock.id,{side:e.target.value as InsertSide})}><option value="front">Front</option>{draft.sides===2&&<option value="back">Back</option>}</select></label>
     <button type="button" className="insert-remove" onClick={()=>{change(v=>({...v,blocks:v.blocks.filter(b=>b.id!==selectedBlock.id)}));setSelected(null);}}>Remove block</button>
    </>}
    </div>
   </div>
   <div className="insert-editor-actions"><button className="salt-button salt-button--dark" type="button" disabled={busy} onClick={()=>void save(false)}>{busy?"Saving…":"Save insert"}</button>
    <button type="button" disabled={busy||!draft.title.trim()} onClick={()=>void save(true)}>Save as reusable template</button>
    <button type="button" disabled={busy||!draft.id||dirty} onClick={()=>window.open("/admin/bulletins/inserts/print?id="+draft.id,"_blank","noopener,noreferrer")}>Print / Save PDF ↗</button>
    {draft.id&&<button type="button" className="insert-remove" disabled={busy} onClick={()=>void remove()}>Delete insert</button>}
   </div>
   <p className="church-form-hint">For half-page inserts, print two copies per letter sheet. For quarter-page inserts, print four copies per letter sheet and trim after printing. Two-sided inserts require duplex printing; verify the printer flip setting with a test sheet. The print view checks for content overflow before enabling printing.</p>
  </div>}
 </section>;
}
