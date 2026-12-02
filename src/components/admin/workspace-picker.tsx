"use client";
import {useEffect,useState} from "react";
import {workspaces,workspaceKeys,type ChurchWorkspace,isChurchWorkspace} from "@/lib/church-office-workspaces";

export function useChurchWorkspace(enabled:boolean){
 const [workspace,setWorkspace]=useState<ChurchWorkspace>("all");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!enabled){return;}
  let active=true;
  void fetch("/api/admin/workspace",{credentials:"same-origin",cache:"no-store"}).then(async res=>{
   if(!res.ok)throw new Error("Could not load your saved view.");
   return res.json() as Promise<{workspace:unknown}>;
  }).then(result=>{if(active&&isChurchWorkspace(result.workspace)){setWorkspace(result.workspace);setError("");}})
   .catch(()=>{if(active)setError("Saved view unavailable. Showing the full directory.");})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[enabled]);
 async function choose(next:ChurchWorkspace){
  if(saving)return;
  const previous=workspace;setWorkspace(next);setSaving(true);setError("");
  try{const res=await fetch("/api/admin/workspace",{method:"PUT",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({workspace:next})});if(!res.ok)throw new Error("Could not save this workspace.");
  }catch{setWorkspace(previous);setError("Your workspace preference could not be saved. Try again.");}
  finally{setSaving(false);}
 }
 return {workspace,choose,loading,saving,error};
}
export function WorkspacePicker({workspace,onChange,saving=false,compact=false}:{workspace:ChurchWorkspace;onChange:(next:ChurchWorkspace)=>void;saving?:boolean;compact?:boolean}){
 return <label className={"church-workspace-picker"+(compact?" church-workspace-picker--compact":"")}>
  <span>My workspace</span>
  <select value={workspace} disabled={saving} onChange={e=>{const selected=e.target.value;if(isChurchWorkspace(selected))onChange(selected);}} aria-label="Choose the Church Office workspace">
   {workspaceKeys.map(key=><option key={key} value={key}>{workspaces[key].label}</option>)}
  </select>
 </label>;
}
