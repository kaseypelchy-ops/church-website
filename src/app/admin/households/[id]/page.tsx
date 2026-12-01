import {Suspense} from "react";
import {HouseholdProfile} from "@/components/admin/household-profile";
export const metadata={title:"Household Profile | Church Office",robots:{index:false,follow:false}};
async function Content({params}:{params:Promise<{id:string}>}){const {id}=await params;return <HouseholdProfile id={id}/>;}
export default function Page({params}:{params:Promise<{id:string}>}){
 return <main className="church-admin-page"><Suspense fallback={<div className="church-admin-wrap"><p role="status">Loading household…</p></div>}><Content params={params}/></Suspense></main>;
}
