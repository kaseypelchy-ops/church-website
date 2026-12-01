export type PersonInput={first_name:string;last_name:string;email:string;phone:string;person_status:"visitor"|"regular"|"member"|"inactive";household_role:"primary"|"spouse"|"member"|"other";household_id:string|null;communication_opt_in:boolean;archived:boolean};
export type HouseholdInput={name:string;email:string;phone:string;address_line1:string;address_line2:string;city:string;state:string;postal_code:string;active:boolean};
const validEmail=(s:string)=>!s||(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)&&s.length<=254);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validatePerson(input:unknown):PersonInput|null{
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const v=input as Record<string,unknown>;
 const str=(k:string,n:number)=>typeof v[k]==="string"&&v[k].trim().length<=n?v[k].trim() as string:null;
 const first=str("first_name",80),last=str("last_name",80),email=str("email",254),phone=str("phone",40);
 if(!first||!last||email===null||phone===null||!validEmail(email))return null;
 if(!["visitor","regular","member","inactive"].includes(String(v.person_status))||!["primary","spouse","member","other"].includes(String(v.household_role)))return null;
 if(v.household_id!==null&&!(typeof v.household_id==="string"&&uuid.test(v.household_id)))return null;
 if(typeof v.communication_opt_in!=="boolean"||typeof v.archived!=="boolean")return null;
 return {first_name:first,last_name:last,email,phone,person_status:v.person_status as PersonInput["person_status"],household_role:v.household_role as PersonInput["household_role"],household_id:v.household_id as string|null,communication_opt_in:v.communication_opt_in,archived:v.archived};
}
export function validateHousehold(input:unknown):HouseholdInput|null{
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const v=input as Record<string,unknown>;
 const limits={name:120,email:254,phone:40,address_line1:180,address_line2:180,city:100,state:80,postal_code:20};
 const data:Record<string,string>={};
 for(const [key,length] of Object.entries(limits)){
  if(typeof v[key]!=="string"||v[key].trim().length>length)return null;
  data[key]=v[key].trim() as string;
 }
 if(data.name.length<2||!validEmail(data.email)||typeof v.active!=="boolean")return null;
 return {...data,active:v.active} as HouseholdInput;
}
export function validRecordId(id:string){return uuid.test(id)}
