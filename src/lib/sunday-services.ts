export type ServiceOrderItem={id:string;label:string;notes:string};
export type SundayService={id:string;sunday_date:string;service_time:string;sermon_title:string;sermon_series:string;speaker:string;scripture:string;summary:string;service_notes:string;order_of_service:ServiceOrderItem[];livestream_url:string;recording_url:string;audio_url:string;include_in_bulletin:boolean;status:"draft"|"ready";created_at:string;updated_at:string};
export type SundayServiceInput=Omit<SundayService,"id"|"created_at"|"updated_at">;
export const defaultService=(date:string):SundayServiceInput=>({sunday_date:date,service_time:"10:00 AM",sermon_title:"",sermon_series:"",speaker:"",scripture:"",summary:"",service_notes:"",order_of_service:[{id:crypto.randomUUID(),label:"Welcome & announcements",notes:""},{id:crypto.randomUUID(),label:"Opening prayer",notes:""},{id:crypto.randomUUID(),label:"Worship",notes:""},{id:crypto.randomUUID(),label:"Scripture reading",notes:""},{id:crypto.randomUUID(),label:"Sermon",notes:""},{id:crypto.randomUUID(),label:"Closing prayer",notes:""}],livestream_url:"",recording_url:"",audio_url:"",include_in_bulletin:true,status:"draft"});
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+"T12:00:00Z"));
function safe(value:unknown,length:number){return typeof value==="string"&&value.length<=length?value.trim():null;}
export function validateSundayService(value:unknown):SundayServiceInput|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const r=value as Record<string,unknown>,date=safe(r.sunday_date,10);
 if(!date||!validDate(date))return null;
 const limits={service_time:60,sermon_title:180,sermon_series:150,speaker:150,scripture:400,summary:5000,service_notes:5000,livestream_url:500,recording_url:500,audio_url:500} as const;
 const strings={} as Record<keyof typeof limits,string>;
 for(const [key,max] of Object.entries(limits) as [keyof typeof limits,number][]){const result=safe(r[key],max);if(result===null)return null;strings[key]=result;}
 for(const key of ["livestream_url","recording_url","audio_url"] as const){if(strings[key]){try{const url=new URL(strings[key]);if(url.protocol!=="https:")return null;}catch{return null;}}}
 if(r.status!=="draft"&&r.status!=="ready"||typeof r.include_in_bulletin!=="boolean"||!Array.isArray(r.order_of_service)||r.order_of_service.length>35)return null;
 const items:ServiceOrderItem[]=[];const ids=new Set<string>();
 for(const item of r.order_of_service){if(!item||typeof item!=="object"||Array.isArray(item))return null;const row=item as Record<string,unknown>;const id=safe(row.id,36),label=safe(row.label,150),notes=safe(row.notes,750);if(!id||!/^[-0-9a-f]{36}$/i.test(id)||ids.has(id)||!label||notes===null)return null;ids.add(id);items.push({id,label,notes});}
 return {sunday_date:date,...strings,include_in_bulletin:r.include_in_bulletin,status:r.status,order_of_service:items};
}
export function serviceBulletinText(service:SundayServiceInput){
 const sermon=[service.sermon_title,service.speaker?"Speaker: "+service.speaker:"",service.scripture?"Scripture: "+service.scripture:"",service.sermon_series?"Series: "+service.sermon_series:"",service.summary].filter(Boolean).join("\n");
 const order=service.order_of_service.map((item,index)=>(index+1)+". "+item.label+(item.notes?" — "+item.notes:"")).join("\n");
 return {sermon,order};
}
