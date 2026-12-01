export const ministryKinds=["teams","participation","shifts"] as const;
export type MinistryKind=typeof ministryKinds[number];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
export function validateMinistry(kind:MinistryKind,input:unknown):Record<string,unknown>|null{
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const v=input as Record<string,unknown>;
 if(kind==="teams"){
  const name=typeof v.name==="string"?v.name.trim():"";
  const description=typeof v.description==="string"?v.description.trim():"";
  if(name.length<2||name.length>100||description.length>1200||!["hospitality","worship","events","missions","general"].includes(String(v.category))||typeof v.active!=="boolean")return null;
  return {name,description,category:v.category,active:v.active};
 }
 if(kind==="participation"){
  const role=typeof v.team_role==="string"?v.team_role.trim():"";
  if(!isUuid(v.person_id)||!isUuid(v.team_id)||role.length<2||role.length>60||!["interested","active","inactive"].includes(String(v.status)))return null;
  return {person_id:v.person_id,team_id:v.team_id,team_role:role,status:v.status};
 }
 if(!isUuid(v.participation_id)||typeof v.starts_at!=="string"||typeof v.ends_at!=="string")return null;
 const start=Date.parse(v.starts_at),end=Date.parse(v.ends_at);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>24*60*60*1000)return null;
 const location=typeof v.location==="string"?v.location.trim():"";
 if(location.length>120||!["assigned","confirmed","declined","completed","cancelled"].includes(String(v.status)))return null;
 return {participation_id:v.participation_id,starts_at:new Date(start).toISOString(),ends_at:new Date(end).toISOString(),location,status:v.status};
}
