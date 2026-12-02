export const clearanceTypes={
 general:"General background screening",criminal:"Criminal history clearance",
 child_abuse:"Child abuse clearance",fbi:"FBI fingerprint clearance",other:"Other required clearance"
} as const;
export const clearanceStatuses={
 not_started:"Not started",submitted:"Submitted",pending_review:"Pending review",
 verified:"Verified",expired:"Expired",not_approved:"Not approved"
} as const;
export type ClearanceType=keyof typeof clearanceTypes;
export type ClearanceStatus=keyof typeof clearanceStatuses;
export type ClearanceRecord={id:string;person_id:string;check_type:ClearanceType;status:ClearanceStatus;
 submitted_on:string|null;verified_on:string|null;expires_on:string|null;provider:string;external_reference:string;
 reviewed_by:string|null;updated_at:string;created_at:string};
export type ClearanceInput={
 person_id:string;check_type:ClearanceType;status:ClearanceStatus;
 submitted_on:string|null;verified_on:string|null;expires_on:string|null;provider:string;external_reference:string
};
const validDate=(s:unknown)=>s===null||(typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s)));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateClearance(input:unknown):ClearanceInput|null{
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const v=input as Record<string,unknown>;
 if(typeof v.person_id!=="string"||!uuid.test(v.person_id))return null;
 if(typeof v.check_type!=="string"||!(v.check_type in clearanceTypes))return null;
 if(typeof v.status!=="string"||!(v.status in clearanceStatuses))return null;
 if(!validDate(v.submitted_on)||!validDate(v.verified_on)||!validDate(v.expires_on))return null;
 if(v.status==="verified"&&!v.verified_on)return null;
 if(v.verified_on&&v.expires_on&&String(v.expires_on)<String(v.verified_on))return null;
 if(typeof v.provider!=="string"||v.provider.trim().length>120)return null;
 if(typeof v.external_reference!=="string"||v.external_reference.trim().length>120)return null;
 return {person_id:v.person_id,check_type:v.check_type as ClearanceType,status:v.status as ClearanceStatus,
 submitted_on:v.submitted_on as string|null,verified_on:v.verified_on as string|null,expires_on:v.expires_on as string|null,
 provider:v.provider.trim(),external_reference:v.external_reference.trim()};
}
export function effectiveClearanceStatus(item:Pick<ClearanceRecord,"status"|"expires_on">,today:string){
 if(item.status==="verified"&&item.expires_on&&item.expires_on<today)return "expired";
 return item.status;
}
