export type ChurchMedia={name:string;url:string;created_at:string|null;size:number|null};
export const MAX_MEDIA_BYTES=4194304;
export const BUCKET="church-media";
export const validName=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;
export function mediaUrl(name:string){
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
 return base&&validName.test(name)?new URL("/storage/v1/object/public/"+BUCKET+"/"+name,base).toString():null;
}
export function fileMime(b:Uint8Array){
 if(b.length>=8&&b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10)return "image/png";
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return "image/jpeg";
 if(b.length>=12&&String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP")return "image/webp";
 return null;
}
