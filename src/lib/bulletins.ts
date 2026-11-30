export const bulletinKinds=["heading","text","event","image","divider","link","qr"] as const;
export const bulletinPanels=["cover","inside-left","inside-right","back"] as const;
export type BulletinPanel=typeof bulletinPanels[number];
export type BulletinKind=typeof bulletinKinds[number];
export type BulletinLayout="folded"|"letter";
export type BulletinStatus="draft"|"published";
export type BulletinBlock={id:string;kind:BulletinKind;title:string;body:string;url:string;panel?:BulletinPanel};
export type Bulletin={id:string;title:string;sunday_date:string;layout:BulletinLayout;status:BulletinStatus;blocks:BulletinBlock[];created_at:string;updated_at:string};
export const createBlock=(kind:BulletinKind,panel:BulletinPanel="inside-left"):BulletinBlock=>({id:crypto.randomUUID(),kind,panel,title:kind==="heading"?"Section heading":kind==="event"?"Church event":kind==="link"?"Connect with us":kind==="qr"?"Scan to connect":"",body:kind==="text"?"Add your announcement or service information.":"",url:kind==="qr"?"https://saltlightchurch.vercel.app":""});
export const initialBlocks=():BulletinBlock[]=>[
 {id:crypto.randomUUID(),kind:"heading",title:"Welcome to Worship",body:"",url:""},
 {id:crypto.randomUUID(),kind:"text",title:"",body:"We're glad you've joined us this Sunday.",url:""},
 {id:crypto.randomUUID(),kind:"heading",title:"This Week at Church",body:"",url:""},
 {id:crypto.randomUUID(),kind:"text",title:"",body:"Add upcoming events and announcements here.",url:""}
];
const validId=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const safe=(v:unknown,max:number)=>typeof v==="string"&&v.length<=max?v.trim():null;
export function validateBulletin(input:unknown){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const r=input as Record<string,unknown>;const title=safe(r.title,150),date=safe(r.sunday_date,10);
 if(!title||title.length<2||!date||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)||Number.isNaN(Date.parse(date+"T12:00:00Z")))return null;
 if(r.layout!=="letter"&&r.layout!=="folded"||r.status!=="draft"&&r.status!=="published"||!Array.isArray(r.blocks)||r.blocks.length>35)return null;
 const blocks:BulletinBlock[]=[];const seen=new Set<string>();
 for(const raw of r.blocks){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const b=raw as Record<string,unknown>,id=safe(b.id,36),kind=safe(b.kind,20),heading=safe(b.title,180),body=safe(b.body,3000),url=safe(b.url,500);
  if(!id||!validId.test(id)||seen.has(id)||!kind||!bulletinKinds.includes(kind as BulletinKind)||heading===null||body===null||url===null)return null;
  seen.add(id);
  if(url){try{const parsed=new URL(url);if(!["https:","http:"].includes(parsed.protocol))return null;}catch{return null;}}
  const panel=b.panel===undefined?undefined:bulletinPanels.includes(b.panel as BulletinPanel)?b.panel as BulletinPanel:null;
  if(panel===null)return null;
  blocks.push({id,kind:kind as BulletinKind,title:heading,body,url,...(panel?{panel}:{})});
 }
 return {title,sunday_date:date,layout:r.layout as BulletinLayout,status:r.status as BulletinStatus,blocks};
}
export function nextSunday(from=new Date()){const d=new Date(from.getFullYear(),from.getMonth(),from.getDate());d.setDate(d.getDate()+((7-d.getDay())%7));return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
export function longDate(date:string){return new Intl.DateTimeFormat("en-US",{dateStyle:"full",timeZone:"UTC"}).format(new Date(date+"T12:00:00Z"));}

export function normalizePanels(blocks:BulletinBlock[]):BulletinBlock[]{
 const half=Math.ceil(blocks.length/2);
 return blocks.map((b,index)=>({...b,panel:b.panel??(index<half?"inside-left":"inside-right")}));
}
export function panelBlocks(blocks:BulletinBlock[],panel:BulletinPanel){
 return normalizePanels(blocks).filter(b=>b.panel===panel);
}
