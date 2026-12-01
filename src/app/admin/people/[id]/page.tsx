import {PersonProfile} from "@/components/admin/person-profile";
export const metadata={title:"Person Profile | Church Office",robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 return <main className="church-admin-page"><PersonProfile id={id}/></main>;
}
