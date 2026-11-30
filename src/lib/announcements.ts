export const categories=["general","worship","ministry","missions","community","volunteers"] as const;
export type AnnouncementCategory=typeof categories[number];
export type Announcement={
 id:string;title:string;body:string;category:AnnouncementCategory;status:"draft"|"published";
 show_website:boolean;show_bulletin:boolean;starts_on:string;ends_on:string|null;
 event_starts_on:string|null;event_ends_on:string|null;
 link_url:string;image_url:string;created_at:string;updated_at:string;
};
export type AnnouncementInput=Omit<Announcement,"id"|"created_at"|"updated_at">;
const date=/^\d{4}-\d{2}-\d{2}$/;
const safeDate=(v:unknown)=>typeof v==="string"&&date.test(v)&&!Number.isNaN(Date.parse(v+"T12:00:00Z"))&&new Date(v+"T12:00:00Z").toISOString().slice(0,10)===v;
export function validateAnnouncement(input:unknown):AnnouncementInput|null {
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const a=input as Record<string,unknown>;
 if(typeof a.title!=="string"||a.title.trim().length<2||a.title.length>160)return null;
 if(typeof a.body!=="string"||a.body.trim().length<2||a.body.length>2500)return null;
 if(!categories.includes(a.category as AnnouncementCategory)||!(a.status==="draft"||a.status==="published"))return null;
 if(typeof a.show_website!=="boolean"||typeof a.show_bulletin!=="boolean")return null;
 if(!safeDate(a.starts_on)||!(a.ends_on===null||safeDate(a.ends_on)))return null;
 if(a.ends_on&&String(a.ends_on)<String(a.starts_on))return null;
 if(!(a.event_starts_on===null||safeDate(a.event_starts_on)))return null;
 if(!(a.event_ends_on===null||safeDate(a.event_ends_on)))return null;
 if(a.event_ends_on&&(!a.event_starts_on||String(a.event_ends_on)<String(a.event_starts_on)))return null;
 if(typeof a.link_url!=="string"||a.link_url.length>500||typeof a.image_url!=="string"||a.image_url.length>500)return null;
 const url=a.link_url.trim();
 if(url){try{const p=new URL(url);if(p.protocol!=="https:"&&p.protocol!=="http:")return null;}catch{return null;}}
 const image=a.image_url.trim();
 if(image){try{const url=new URL(image);if(url.protocol!=="https:")return null;}catch{return null;}}
 return {title:a.title.trim(),body:a.body.trim(),category:a.category as AnnouncementCategory,
 status:a.status,show_website:a.show_website,show_bulletin:a.show_bulletin,
 starts_on:a.starts_on as string,ends_on:a.ends_on as string|null,event_starts_on:a.event_starts_on as string|null,event_ends_on:a.event_ends_on as string|null,link_url:url,image_url:image};
}
export function availableForBulletin(a:Announcement,day:string){
 return a.status==="published"&&a.show_bulletin&&a.starts_on<=day&&(!a.ends_on||a.ends_on>=day);
}
export function todayChurchDate(){
 return new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}

export function announcementEventDate(a:Pick<Announcement,"event_starts_on"|"event_ends_on">){
 if(!a.event_starts_on)return "";
 const f=(d:string)=>new Intl.DateTimeFormat("en-US",{month:"long",day:"numeric",year:"numeric",timeZone:"UTC"}).format(new Date(d+"T12:00:00Z"));
 return a.event_starts_on===a.event_ends_on||!a.event_ends_on?f(a.event_starts_on):f(a.event_starts_on)+" – "+f(a.event_ends_on);
}
