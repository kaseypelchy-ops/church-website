export const officeRoles={
 system_admin:"System administrator",pastor:"Pastor",caregiver:"Care team",office_staff:"Office staff",ministry_lead:"Ministry lead",hospitality:"Hospitality",worship:"Worship",finance:"Finance",
} as const;
export type OfficeRole=keyof typeof officeRoles;
export type OfficeAccess={user_id:string;display_name:string;role:OfficeRole;additional_roles?:OfficeRole[];active:boolean;pastoral_test_access:boolean};
export type StaffAccess=OfficeAccess&{email:string};
export type Permission="office"|"admin"|"finance"|"pastoral"|"people_read"|"people_write"|"events"|"registration_read"|"inquiries"|"communications"|"sunday"|"sermons"|"media"|"ministries"|"volunteers"|"clearances"|"hospitality"|"tasks";
const ordinary:Permission[]=["people_read","people_write","events","registration_read","inquiries","communications","sunday","sermons","media","ministries","volunteers","clearances","hospitality","tasks"];
export const rolePermissions:Record<OfficeRole,readonly Permission[]>={
 system_admin:["admin",...ordinary],
 office_staff:ordinary.filter(p=>p!=="sermons"),
 pastor:["pastoral","people_read","sunday","sermons","media"],
 caregiver:["pastoral"],
 ministry_lead:["people_read","registration_read","ministries","volunteers"],
 hospitality:["hospitality"],
 worship:["sunday","media"],
 finance:["finance"],
};
export function validOfficeRole(value:unknown):value is OfficeRole{return typeof value==="string"&&Object.hasOwn(officeRoles,value)}
export function rolesFor(access:Pick<OfficeAccess,"role"|"additional_roles">):OfficeRole[]{return [access.role,...(access.additional_roles??[])];}
export function validRoleList(value:unknown):value is OfficeRole[]{return Array.isArray(value)&&value.length>=1&&value.length<=8&&value.every(validOfficeRole)&&new Set(value).size===value.length;}
export function roleLabel(access:OfficeAccess){return rolesFor(access).map(r=>officeRoles[r]).join(" · ");}
export function allowed(access:OfficeAccess|null,permission:Permission){return !!access?.active&&validRoleList(rolesFor(access))&&(permission==="office"||rolesFor(access).some(role=>rolePermissions[role].includes(permission)||permission==="pastoral"&&role==="system_admin"&&access.pastoral_test_access));}
export function routePermission(path:string,method:string):Permission|null{
 const segment=path.replace(/^\/api\/admin\//,"").split("/");
 switch(segment[0]){
  case "login":case "overview":case "workspace":case "access":return "office";
  case "staff-access":return "admin";
  case "people":
   if(segment[1]==="clearances")return "clearances";
   if(segment[1]==="links")return method==="GET"?"ministries":"ministries";
   return method==="GET"?"people_read":"people_write";
  case "congregation-import":return "people_write";
  case "announcements":return "communications";
  case "bulletins":case "bulletin-inserts":case "sunday-services":return "sunday";
  case "sermon-manuscripts":case "sermon-revisions":return "sermons";
  case "ministries":case "ministry-handoffs":return "ministries";
  case "events":return "events";
  case "inquiries":return "inquiries";
  case "volunteers":return "volunteers";
  case "hospitality-inventory":return "hospitality";
  case "media":return "media";
  case "tasks":return "tasks";
  case "pastoral-care":return "pastoral";
  case "giving":return "finance";
  default:return null;
 }
}
export function pagePermission(href:string):Permission|null{
 if(href==="/admin"||href==="/admin/help")return "office";
 if(href.startsWith("/admin/staff-access"))return "admin";
 if(href.startsWith("/admin/pastoral-care"))return "pastoral";
 if(href.startsWith("/admin/people/import"))return "people_write";
 if(href.startsWith("/admin/people")||href.startsWith("/admin/households"))return "people_read";
 if(href.startsWith("/admin/sunday/service/write"))return "sermons";
 if(href.startsWith("/admin/sunday")||href.startsWith("/admin/bulletins"))return "sunday";
 if(href.startsWith("/admin/volunteer-planner")||href.startsWith("/admin/ministry-handoffs")||href.startsWith("/admin/ministries"))return "ministries";
 return routePermission(href.replace(/^\/admin/,"/api/admin"),"GET");
}
export function canOpen(access:OfficeAccess|null,href:string){const permission=pagePermission(href);return permission!==null&&allowed(access,permission);}
