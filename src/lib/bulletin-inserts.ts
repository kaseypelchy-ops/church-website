import {bulletinKinds,type BulletinKind} from "@/lib/bulletins";
export const insertSizes=["full","half","quarter"] as const;
export type InsertSize=typeof insertSizes[number];
export type InsertSide="front"|"back";
export type InsertBlock={id:string;kind:BulletinKind;title:string;body:string;url:string;side:InsertSide};
export type BulletinInsert={id:string;bulletin_id:string|null;is_template:boolean;title:string;size:InsertSize;sides:1|2;status:"draft"|"published";blocks:InsertBlock[];created_at:string;updated_at:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isInsertId=(x:unknown):x is string=>typeof x==="string"&&uuid.test(x);
export function createInsertBlock(kind:BulletinKind,side:InsertSide="front"):InsertBlock{
 return {id:crypto.randomUUID(),kind,side,title:kind==="heading"?"Special Announcement":"",body:kind==="text"?"Add your announcement here.":"",url:""};
}
export function validateInsert(input:unknown){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const v=input as Record<string,unknown>;
 const title=typeof v.title==="string"?v.title.trim():"";
 if(title.length<2||title.length>150||!insertSizes.includes(v.size as InsertSize)||![1,2].includes(v.sides as number)||!["draft","published"].includes(v.status as string)||typeof v.is_template!=="boolean")return null;
 if((v.is_template&&v.bulletin_id!==null)||(!v.is_template&&!isInsertId(v.bulletin_id)))return null;
 if(!Array.isArray(v.blocks)||v.blocks.length>30)return null;
 const blocks:InsertBlock[]=[],seen=new Set<string>();
 for(const raw of v.blocks){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const b=raw as Record<string,unknown>;
  if(!isInsertId(b.id)||seen.has(b.id)||!bulletinKinds.includes(b.kind as BulletinKind)||!["front","back"].includes(b.side as string))return null;
  if(typeof b.title!=="string"||b.title.length>180||typeof b.body!=="string"||b.body.length>3000||typeof b.url!=="string"||b.url.length>500)return null;
  if(b.url){try{const u=new URL(b.url);if(u.protocol!=="https:"&&u.protocol!=="http:")return null;}catch{return null;}}
  if(v.sides===1&&b.side==="back")return null;
  seen.add(b.id);blocks.push({id:b.id,kind:b.kind as BulletinKind,title:b.title.trim(),body:b.body.trim(),url:b.url.trim(),side:b.side as InsertSide});
 }
 return {title,size:v.size as InsertSize,sides:v.sides as 1|2,status:v.status as "draft"|"published",is_template:v.is_template,bulletin_id:v.bulletin_id as string|null,blocks};
}
