import type {BulletinKind} from "@/lib/bulletins";
import type {InsertBlock,InsertSide,InsertSize} from "@/lib/bulletin-inserts";

export type InsertStarter={key:string;name:string;description:string;size:InsertSize;sides:1|2;blocks:Omit<InsertBlock,"id">[]};
const block=(kind:BulletinKind,title:string,body="",url="",side:InsertSide="front"):Omit<InsertBlock,"id">=>({kind,title,body,url,side});
export const insertStarters:InsertStarter[]=[
 {key:"church-event",name:"Church event",description:"Service, dinner, Bible study, or special gathering",size:"half",sides:1,blocks:[
   block("heading","You're Invited"),
   block("text","","Join us for our upcoming church event.\n\nDate: [Sunday / Month Day]\nTime: [Time]\nLocation: [Location]"),
   block("divider",""),
   block("text","","Bring a friend! Contact the church office for details.")
 ]},
 {key:"community-outreach",name:"Community outreach",description:"Food drive, clothing collection, and service projects",size:"half",sides:1,blocks:[
   block("heading","Serving Our Community"),
   block("text","","Help us make a difference.\n\nWhat we're collecting: [Items]\nDrop-off: [Location]\nDeadline: [Date]"),
   block("divider",""),
   block("text","","Questions? Reach out to the church office.")
 ]},
 {key:"missions",name:"Missions update",description:"Share a ministry need or upcoming mission project",size:"full",sides:1,blocks:[
   block("heading","Missions & Ministry"),
   block("text","","Our next outreach opportunity:\n\n[Describe the mission and its purpose]"),
   block("heading","How You Can Help"),
   block("text","","Pray · Volunteer · Get involved\n\n[Add next steps and contact information]")
 ]},
 {key:"special-service",name:"Special worship service",description:"Holiday, baptism, or community worship announcement",size:"quarter",sides:1,blocks:[
   block("heading","Special Worship Service"),
   block("text","","[Date] · [Time]\nSalt & Light Church"),
   block("divider",""),
   block("text","","All are welcome. Invite family and friends!")
 ]}
];
export function starterBlocks(key:string,makeId:()=>string){
 const starter=insertStarters.find(t=>t.key===key);
 return starter?starter.blocks.map(block=>({...block,id:makeId()})):[];
}
