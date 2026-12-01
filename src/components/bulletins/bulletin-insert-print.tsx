"use client";
import Image from "next/image";
import Link from "next/link";
import {Suspense,useCallback,useEffect,useRef,useState} from "react";
import {useSearchParams} from "next/navigation";
import type {InsertBlock,BulletinInsert} from "@/lib/bulletin-inserts";
const validId=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function Block({block}:{block:InsertBlock}){
 if(block.kind==="divider")return <hr className="insert-print-divider"/>;
 if(block.kind==="heading")return <h3>{block.title||"Announcement"}</h3>;
 if(block.kind==="text")return <p>{block.body}</p>;
 if(block.kind==="image")return block.url?<figure><Image unoptimized src={block.url} width={530} height={350} alt={block.title||"Insert illustration"}/>{block.title&&<figcaption>{block.title}</figcaption>}</figure>:null;
 if(block.kind==="qr")return block.url?<div className="insert-print-qr"><Image unoptimized width={100} height={100} src={"https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=6&data="+encodeURIComponent(block.url)} alt="QR code"/><span>{block.title||"Scan for details"}</span></div>:null;
 if(block.kind==="link")return <p><strong>{block.title}</strong> {block.body} {block.url&&<span>{block.url}</span>}</p>;
 if(block.kind==="event")return <div className="insert-print-event"><strong>{block.title}</strong><p>{block.body}</p></div>;
 return null;
}
function Sheet({item,side}:{item:BulletinInsert;side:"front"|"back"}){
 const count=item.size==="full"?1:item.size==="half"?2:4;
 return <div className={"insert-print-sheet insert-print-sheet--"+item.size} data-side={side} aria-label={side+" print sheet"}>
  {Array.from({length:count},(_,i)=><div className="insert-print-copy" key={i}>
   <div className="insert-print-brand">SALT &amp; LIGHT CHURCH</div>
   <h2>{item.title}</h2>
   <div className="insert-print-blocks">{item.blocks.filter(b=>b.side===side).map(b=><Block block={b} key={b.id}/>)}</div>
   <div className="insert-print-foot">WORSHIP · COMMUNITY · SERVICE</div>
  </div>)}
 </div>;
}
function PrintContents(){
 const id=useSearchParams().get("id");
 const [item,setItem]=useState<BulletinInsert|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(true);
 const sheetContainer=useRef<HTMLDivElement|null>(null);
 const [fit,setFit]=useState<"checking"|"fits"|"overflow">("checking");
 const [overflowSides,setOverflowSides]=useState<string[]>([]);
 const [measurementReady,setMeasurementReady]=useState(false);
 const measure=useCallback(()=>{
  const parent=sheetContainer.current;if(!parent)return;
  const copies=Array.from(parent.querySelectorAll<HTMLElement>(".insert-print-copy"));
  const images=Array.from(parent.querySelectorAll<HTMLImageElement>("img"));
  if(images.some(img=>!img.complete)){setFit("checking");return;}
  if(images.some(img=>img.naturalWidth===0)){setOverflowSides(["image failed to load"]);setFit("overflow");setMeasurementReady(true);return;}
  if(copies.length===0){setFit("checking");return;}
  const failed=new Set<string>();
  for(const copy of copies){
   const block=copy.querySelector<HTMLElement>(".insert-print-blocks");
   if(!block)continue;
   const side=copy.closest<HTMLElement>(".insert-print-sheet")?.dataset.side??"front";
   // Compare the actual printable content viewport with the laid-out content.
   // +2px accommodates fractional pixel rounding without hiding meaningful overflow.
   if(block.scrollHeight>block.clientHeight+2||block.scrollWidth>block.clientWidth+2||
      copy.scrollHeight>copy.clientHeight+2||copy.scrollWidth>copy.clientWidth+2)failed.add(side);
  }
  setOverflowSides([...failed]);
  setFit(failed.size?"overflow":"fits");
  setMeasurementReady(true);
 },[]);
 useEffect(()=>{
  if(!item)return;
  const root=sheetContainer.current;if(!root)return;
  let cancelled=false;
  const check=()=>{if(!cancelled)measure();};
  const observer=new ResizeObserver(check);
  observer.observe(root);
  root.querySelectorAll(".insert-print-copy,.insert-print-blocks").forEach(el=>observer.observe(el));
  const images=Array.from(root.querySelectorAll("img"));
  images.forEach(img=>img.addEventListener("load",check));
  images.forEach(img=>img.addEventListener("error",check));
  document.fonts.ready.then(check);
  window.addEventListener("resize",check);
  const timer=window.setTimeout(check,250);
  return()=>{cancelled=true;observer.disconnect();window.clearTimeout(timer);window.removeEventListener("resize",check);
   images.forEach(img=>img.removeEventListener("load",check));
   images.forEach(img=>img.removeEventListener("error",check));};
 },[item,measure]);
 useEffect(()=>{let active=true;if(!id||!validId.test(id)){return;}
  fetch("/api/admin/bulletin-inserts?id="+encodeURIComponent(id),{credentials:"same-origin",cache:"no-store"})
   .then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||"Cannot load insert.");return data as BulletinInsert[];})
   .then(list=>{if(active){if(!list[0])throw new Error("Insert not found.");setItem(list[0]);}})
   .catch(e=>{if(active)setError(e instanceof Error?e.message:"Cannot load insert.");})
   .finally(()=>{if(active)setBusy(false);});
  return()=>{active=false};
 },[id]);
 if(!id||!validId.test(id))return <p role="alert">Invalid print link.</p>;
 if(busy)return <p role="status">Preparing insert print sheets…</p>;
 if(error||!item)return <p role="alert">{error||"Insert not found."}</p>;
 return <main className={"church-insert-print"+(fit==="fits"?" is-print-ready":" is-print-blocked")}>
  <div className="insert-print-controls"><Link href="/admin/bulletins">← Return to Bulletin Studio</Link>
   <div><strong>{item.title}</strong><span>{item.size==="full"?"One":item.size==="half"?"Two":"Four"} copies per US Letter sheet · {item.sides===2?"Two-sided":"Single-sided"}</span></div>
   <button type="button" disabled={fit!=="fits"||!measurementReady} onClick={()=>{measure();if(fit==="fits")window.print();}}>Print / Save PDF</button>
  </div>
  <div className="insert-print-instructions"><strong>Printing instructions:</strong> Use US Letter paper, portrait orientation, 100% scaling, no browser headers or footers. For two-sided inserts, enable duplex printing (long-edge flip) and test alignment before printing a batch. Cut the resulting sheets as needed. QR codes use a third-party generator.</div>
  <div className={"insert-print-fit-status"+(fit==="overflow"?" is-overflow":"")} role="status" aria-live="polite">
   {fit==="checking"?"Measuring print fit…":fit==="overflow"
    ?"Printing is blocked: content exceeds the "+overflowSides.join(" and ")+" sheet area. Return to the editor and shorten text, reduce the number of blocks, or choose a larger insert size."
    :"Print fit verified in the browser's Letter-sheet layout. Review print preview and test a physical sheet before distributing."}
  </div>
  <div className="insert-print-sheets" ref={sheetContainer}>
   <Sheet item={item} side="front"/>
   {item.sides===2&&<Sheet item={item} side="back"/>}
  </div>
 </main>;
}
export function InsertPrintPage(){return <Suspense fallback={<p>Loading print setup…</p>}><PrintContents/></Suspense>;}
