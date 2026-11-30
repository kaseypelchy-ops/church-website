"use client";
import Image from "next/image";
import Link from "next/link";
import {useEffect,useState} from "react";
import type {ChurchMedia} from "@/lib/church-media";
export function MediaPicker({value,onChoose}:{value:string;onChoose:(url:string)=>void}){
 const [images,setImages]=useState<ChurchMedia[]>([]),[error,setError]=useState("");
 useEffect(()=>{let live=true;fetch("/api/admin/media",{cache:"no-store",credentials:"same-origin"}).then(async r=>{if(!r.ok)throw new Error("Unable to list uploaded images.");return r.json();}).then((list:ChurchMedia[])=>{if(live)setImages(list);}).catch(()=>{if(live)setError("Media list unavailable.");});return()=>{live=false;};},[]);
 return <div className="church-media-picker"><div className="church-admin-toolbar"><strong>Media Library</strong><Link href="/admin/media" target="_blank" rel="noopener noreferrer">Upload images</Link></div>
 {error&&<p role="status">{error}</p>}{images.length===0?<p className="church-form-hint">No images yet. Upload an image in the Media Library, then reopen this editor.</p>:
 <div className="church-media-picker-grid">{images.map(item=><button type="button" key={item.name} aria-label="Use this image" aria-pressed={value===item.url} onClick={()=>onChoose(item.url)}><Image unoptimized src={item.url} width={160} height={100} alt="Uploaded church image"/></button>)}</div>}
 {value&&<button type="button" onClick={()=>onChoose("")}>Clear image</button>}
 </div>;
}
