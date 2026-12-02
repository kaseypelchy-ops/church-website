"use client";

import {useCallback,useEffect,useMemo,useState,type FormEvent} from "react";
import Link from "next/link";
import {inventoryCategories,inventoryStarterItems,inventoryNeeded,inventoryNeedsPurchasing,inventoryStatus,type InventoryItem,type InventoryMovement,type InventoryCategory} from "@/lib/hospitality-inventory";

type Editor={name:string;category:InventoryCategory;unit:string;minimum_quantity:number;target_quantity:number;storage_location:string;notes:string;active:boolean};
type StockEditor={id:string;name:string;mode:"add"|"use"|"correct";amount:string;note:string};
type View="all"|"shopping"|"low"|"inactive";
const blank=():Editor=>({name:"",category:"Coffee & Drinks",unit:"each",minimum_quantity:0,target_quantity:0,storage_location:"",notes:"",active:true});
async function request<T>(url:string,init?:RequestInit):Promise<T>{
 const res=await fetch(url,{...init,credentials:"same-origin",cache:"no-store"});
 const body=await res.json().catch(()=>({error:"The server did not return a valid response."}));
 if(!res.ok)throw new Error(body.error||"Unable to complete this request.");
 return body as T;
}
export function HospitalityInventory(){
 const [items,setItems]=useState<InventoryItem[]>([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [view,setView]=useState<View>("all"),[search,setSearch]=useState(""),[category,setCategory]=useState("all");
 const [editingId,setEditingId]=useState<string|null>(null),[editor,setEditor]=useState<Editor|null>(null);
 const [stock,setStock]=useState<StockEditor|null>(null);
 const [history,setHistory]=useState<InventoryMovement[]>([]);
 const [historyId,setHistoryId]=useState<string|null>(null);
 const [starting,setStarting]=useState(false);
 const refresh=useCallback(async()=>{setItems(await request<InventoryItem[]>("/api/admin/hospitality-inventory"));},[]);
 useEffect(()=>{let alive=true;request<InventoryItem[]>("/api/admin/hospitality-inventory").then(data=>{if(alive)setItems(data);}).catch(e=>{if(alive)setError(e instanceof Error?e.message:"Unable to load supplies.");}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false};},[]);
 const active=items.filter(i=>i.active);
 const low=active.filter(i=>i.quantity<=i.minimum_quantity);
 const shopping=active.filter(inventoryNeedsPurchasing);
 const shown=items.filter(i=>{
  if(view==="inactive"?i.active:!i.active)return false;
  if(view==="low"&&i.quantity>i.minimum_quantity)return false;
  if(view==="shopping"&&!inventoryNeedsPurchasing(i))return false;
  if(category!=="all"&&i.category!==category)return false;
  return (i.name+" "+i.storage_location+" "+i.category).toLowerCase().includes(search.trim().toLowerCase());
 }).sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
 const groups=useMemo(()=>[...new Set(shown.map(i=>i.category))], [shown]);
 const setMessage=(message:string)=>{setError("");setNotice(message);};
 const startEdit=(i?:InventoryItem)=>{setEditingId(i?.id||null);setEditor(i?{name:i.name,category:i.category,unit:i.unit,minimum_quantity:i.minimum_quantity,target_quantity:i.target_quantity,storage_location:i.storage_location,notes:i.notes,active:i.active}:blank());setStock(null);setError("");};
 async function saveItem(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!editor||busy)return;setBusy(true);setError("");setNotice("");
  try{
   await request("/api/admin/hospitality-inventory"+(editingId?"?id="+editingId:""),{method:editingId?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(editor)});
   await refresh();setEditor(null);setEditingId(null);setMessage(editingId?"Supply details saved.":"Supply added. Record your starting quantity using Add stock.");
  }catch(e){setError(e instanceof Error?e.message:"Could not save supply.");}finally{setBusy(false);}
 }
 async function saveStock(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!stock||busy)return;
  const amount=Number(stock.amount),item=items.find(i=>i.id===stock.id);if(!item)return;
  if(!Number.isSafeInteger(amount)||amount<0||amount>100000){setError("Enter a valid whole number.");return;}
  const delta=stock.mode==="correct"?amount-item.quantity:stock.mode==="use"?-amount:amount;
  if(delta===0){setError("Stock did not change. Enter a different number.");return;}
  if(item.quantity+delta<0){setError("You cannot use more than is currently recorded.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   await request("/api/admin/hospitality-inventory?id="+stock.id,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({delta,note:stock.note|| (stock.mode==="add"?"Restocked":stock.mode==="use"?"Used supplies":"Corrected stock count")})});
   await refresh();setStock(null);setMessage("Quantity updated and recorded in stock history.");
  }catch(e){setError(e instanceof Error?e.message:"Could not adjust stock.");}finally{setBusy(false);}
 }
 async function viewHistory(i:InventoryItem){
  setHistoryId(i.id);setHistory([]);setError("");
  try{setHistory(await request<InventoryMovement[]>("/api/admin/hospitality-inventory?type=history&item_id="+i.id));}catch(e){setError(e instanceof Error?e.message:"Unable to load history.");}
 }
 async function addStarterItems(){
  if(starting||busy)return;
  const existing=new Set(items.filter(i=>i.active).map(i=>i.name.trim().toLowerCase()));
  const missing=inventoryStarterItems.filter(i=>!existing.has(i.name.toLowerCase()));
  if(!missing.length){setMessage("All starter supplies are already listed.");return;}
  setStarting(true);setError("");setNotice("");
  let created=0;
  try{
   for(const item of missing){
    await request("/api/admin/hospitality-inventory",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...blank(),...item})});
    created++;
   }
   setMessage(created+" starter supplies added. Quantities start at zero until counted.");
  }catch(e){setError("Added "+created+" items, then stopped: "+(e instanceof Error?e.message:"Request failed."));}
  finally{await refresh().catch(()=>{});setStarting(false);}
 }
 const stockAction=(i:InventoryItem,mode:StockEditor["mode"])=>{setEditor(null);setHistoryId(null);setStock({id:i.id,name:i.name,mode,amount:mode==="correct"?String(i.quantity):"",note:""});setError("");};
 const formatDate=(iso:string)=>new Date(iso).toLocaleString("en-US",{dateStyle:"medium",timeStyle:"short"});
 const exportShopping=()=>{
  const rows=shopping.sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
  if(!rows.length){setMessage("No supplies currently need purchasing.");return;}
  const csv=[["Category","Supply","Current","Minimum","Target","To buy","Unit","Storage location"],...rows.map(i=>[i.category,i.name,String(i.quantity),String(i.minimum_quantity),String(i.target_quantity),i.target_quantity===0?"Set target":String(inventoryNeeded(i)),i.unit,i.storage_location])].map(row=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(",")).join("\r\n");
  const blob=new Blob([csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="hospitality-shopping-list.csv";a.click();URL.revokeObjectURL(url);
 };
 return <div className="church-admin-wrap hospitality-inventory">
  <header className="church-admin-header"><p className="eyebrow dark">CHURCH OFFICE · HOSPITALITY</p><h1>Hospitality Supplies</h1><p>Know what is on hand, what is running low, and what needs to be purchased before the next gathering.</p></header>
  <div className="church-admin-toolbar"><Link href="/admin">← Church Office Home</Link><button type="button" disabled={busy||loading} onClick={()=>void refresh().then(()=>setMessage("Inventory refreshed.")).catch(e=>setError(String(e)))}>Refresh</button></div>
  {error&&<p className="church-admin-error" role="alert">{error}</p>}
  {notice&&<p className="church-admin-notice" role="status">{notice}</p>}
  {loading?<section className="church-admin-panel"><p role="status">Loading hospitality inventory…</p></section>:<>
   <section className="hospitality-metrics" aria-label="Supply summary">
    <button type="button" onClick={()=>setView("all")}><span>Active supplies</span><strong>{active.length}</strong><small>Track what we keep in stock</small></button>
    <button type="button" onClick={()=>setView("low")}><span>Low or empty</span><strong>{low.length}</strong><small>At or below minimum</small></button>
    <button type="button" onClick={()=>setView("shopping")}><span>Needs purchasing</span><strong>{shopping.length}</strong><small>Out of stock or below target</small></button>
   </section>
   <section className="church-admin-panel hospitality-inventory-controls">
    <div className="hospitality-inventory-heading"><div><h2>Supply inventory</h2><p>Choose a supply to add stock, record what was used, or correct its quantity.</p></div>
     <div className="hospitality-inventory-top-actions"><button type="button" className="hospitality-primary" onClick={()=>startEdit()}>+ Add supply</button><button type="button" disabled={starting||busy} onClick={()=>void addStarterItems()}>{starting?"Adding supplies…":"Add common supplies"}</button><button type="button" onClick={exportShopping}>Export shopping list</button></div>
    </div>
    <div className="hospitality-inventory-filters">
     <label>View<select value={view} onChange={e=>setView(e.target.value as View)}><option value="all">All active supplies</option><option value="low">Low or empty</option><option value="shopping">Needs purchasing</option><option value="inactive">Archived supplies</option></select></label>
     <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All categories</option>{inventoryCategories.map(c=><option key={c}>{c}</option>)}</select></label>
     <label className="hospitality-search">Find a supply<input type="search" value={search} placeholder="Coffee, cups, toilet paper…" onChange={e=>setSearch(e.target.value)}/></label>
    </div>
   </section>
   {editor&&<section className="church-admin-panel hospitality-editor" aria-label="Supply editor">
    <div className="hospitality-inventory-heading"><h2>{editingId?"Edit supply":"Add a supply"}</h2><button type="button" onClick={()=>setEditor(null)}>Close</button></div>
    <form className="church-event-form" onSubmit={saveItem}>
     <div className="hospitality-form-grid">
      <label>Supply name <input required maxLength={120} minLength={2} value={editor.name} placeholder="Example: Coffee cups" onChange={e=>setEditor({...editor,name:e.target.value})}/></label>
      <label>Category <select value={editor.category} onChange={e=>setEditor({...editor,category:e.target.value as InventoryCategory})}>{inventoryCategories.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Counting unit <input required maxLength={30} value={editor.unit} placeholder="rolls, boxes, cases…" onChange={e=>setEditor({...editor,unit:e.target.value})}/></label>
      <label>Minimum quantity <input type="number" min="0" max="1000000" required value={editor.minimum_quantity} onChange={e=>setEditor({...editor,minimum_quantity:Number(e.target.value),target_quantity:Math.max(editor.target_quantity,Number(e.target.value))})}/></label>
      <label>Target quantity <input type="number" min={editor.minimum_quantity} max="1000000" required value={editor.target_quantity} onChange={e=>setEditor({...editor,target_quantity:Number(e.target.value)})}/></label>
      <label>Where is it stored? <input maxLength={120} value={editor.storage_location} placeholder="Kitchen cabinet, supply closet…" onChange={e=>setEditor({...editor,storage_location:e.target.value})}/></label>
     </div>
     <label>Notes (optional) <textarea maxLength={600} rows={2} value={editor.notes} placeholder="Brand, package size, or purchasing instructions" onChange={e=>setEditor({...editor,notes:e.target.value})}/></label>
     {editingId&&<label className="hospitality-archive-check"><input type="checkbox" checked={editor.active} onChange={e=>setEditor({...editor,active:e.target.checked})}/> Keep this supply active</label>}
     <p className="church-form-hint">Minimum is when the supply needs attention. Target is how much you want on hand after purchasing. Starting quantities are entered separately so every stock change has a history.</p>
     <button type="submit" disabled={busy} className="hospitality-primary">{busy?"Saving…":"Save supply"}</button>
    </form>
   </section>}
   {stock&&<section className="church-admin-panel hospitality-editor" aria-label="Adjust stock">
    <div className="hospitality-inventory-heading"><div><h2>{stock.mode==="add"?"Add stock":stock.mode==="use"?"Record supplies used":"Correct stock count"} — {stock.name}</h2><p>Current quantity: {items.find(i=>i.id===stock.id)?.quantity} {items.find(i=>i.id===stock.id)?.unit}</p></div><button type="button" onClick={()=>setStock(null)}>Close</button></div>
    <form className="church-event-form" onSubmit={saveStock}>
     <label>{stock.mode==="correct"?"Actual quantity counted":"Quantity "+(stock.mode==="add"?"received":"used")}<input type="number" required min={stock.mode==="correct"?"0":"1"} max="100000" step="1" value={stock.amount} onChange={e=>setStock({...stock,amount:e.target.value})}/></label>
     <label>Note (optional)<input maxLength={250} value={stock.note} onChange={e=>setStock({...stock,note:e.target.value})} placeholder="Sunday service, received delivery, shelf count…"/></label>
     <button className="hospitality-primary" type="submit" disabled={busy}>{busy?"Saving…":"Save stock change"}</button>
    </form>
   </section>}
   {shown.length===0?<section className="church-admin-panel hospitality-empty"><h2>{items.length===0?"Start your hospitality inventory":"No matching supplies"}</h2><p>{items.length===0?"Use Add common supplies to create the starter list, then count the supplies you have and set reorder levels.":"Try another category, search term, or inventory view."}</p></section>:
    <div className="hospitality-category-list">{groups.map(group=><section key={group} className="church-admin-panel hospitality-group"><h2>{group}</h2><div className="hospitality-items">{shown.filter(i=>i.category===group).map(i=><article key={i.id} className="hospitality-item">
      <div className="hospitality-item-main"><div className="hospitality-item-title"><strong>{i.name}</strong><span className={"hospitality-status status-"+inventoryStatus(i).toLowerCase().replaceAll(" ","-")}>{i.active?inventoryStatus(i):"Archived"}</span></div>
       <p>{i.storage_location||"Storage location not set"} · Minimum {i.minimum_quantity} · Target {i.target_quantity} {i.unit}</p>{i.notes&&<small>{i.notes}</small>}</div>
      <div className="hospitality-quantity"><strong>{i.quantity}</strong><span>{i.unit}</span>{i.active&&inventoryNeedsPurchasing(i)&&<small>{i.target_quantity===0?"Set target quantity":"Buy "+inventoryNeeded(i)}</small>}</div>
      <div className="hospitality-item-actions">{i.active&&<><button type="button" onClick={()=>stockAction(i,"add")}>+ Add stock</button><button type="button" onClick={()=>stockAction(i,"use")}>− Used</button><button type="button" onClick={()=>stockAction(i,"correct")}>Correct count</button></>}<button type="button" onClick={()=>startEdit(i)}>Edit</button><button type="button" onClick={()=>void viewHistory(i)}>History</button></div>
     </article>)}</div></section>)}</div>}
   {historyId&&<section className="church-admin-panel hospitality-history"><div className="hospitality-inventory-heading"><h2>Stock history — {items.find(i=>i.id===historyId)?.name}</h2><button type="button" onClick={()=>setHistoryId(null)}>Close</button></div>
    {!history.length?<p>No stock changes recorded yet.</p>:<div className="hospitality-history-scroll"><table><thead><tr><th>Date</th><th>Change</th><th>Quantity afterward</th><th>Note</th></tr></thead><tbody>{history.map(h=><tr key={h.id}><td>{formatDate(h.created_at)}</td><td>{h.change_amount>0?"+":""}{h.change_amount}</td><td>{h.quantity_after}</td><td>{h.note||"—"}</td></tr>)}</tbody></table></div>}
   </section>}
   <p className="church-form-hint">Inventory counts are private to signed-in Church Office staff. Adjusting quantities records a history. Out-of-stock supplies without targets appear in Needs purchasing, marked Set target quantity. Shopping quantities use your configured target stock levels.</p>
  </>}
 </div>;
}
