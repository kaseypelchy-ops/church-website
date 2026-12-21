"use client";
import {useEffect,useState} from "react";
import type {OfficeAccess} from "@/lib/church-office-access";
export function useOfficeAccess(){
 const [access,setAccess]=useState<OfficeAccess|null>(null),[loading,setLoading]=useState(true);
 useEffect(()=>{
  let alive=true,request=0;
  async function refresh(){
   const id=++request;
   try{const res=await fetch("/api/admin/access",{credentials:"same-origin",cache:"no-store"});const value=res.ok?await res.json():null;if(alive&&id===request)setAccess(value);}
   catch{if(alive&&id===request)setAccess(null);}
   finally{if(alive&&id===request)setLoading(false);}
  }
  void refresh();
  window.addEventListener("church-office-access-changed",refresh);
  window.addEventListener("focus",refresh);
  return()=>{alive=false;window.removeEventListener("church-office-access-changed",refresh);window.removeEventListener("focus",refresh)};
 },[]);
 return {access,loading};
}
