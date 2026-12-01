import {Suspense} from "react";
import {PersonProfile} from "@/components/admin/person-profile";
export const metadata={title:"Person Profile | Church Office",robots:{index:false,follow:false}};
async function ProfileContent({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 return <PersonProfile id={id}/>;
}
export default function Page({params}:{params:Promise<{id:string}>}){
 return <main className="church-admin-page"><Suspense fallback={<div className="church-admin-wrap"><p role="status">Loading person profile…</p></div>}><ProfileContent params={params}/></Suspense></main>;
}
