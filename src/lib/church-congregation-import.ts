export const IMPORT_COLUMNS=[
 "first_name","last_name","email","phone","person_status","household_name","household_role",
 "household_email","household_phone","address_line1","address_line2","city","state","postal_code",
 "communication_opt_in","teams","team_category","team_role","participation_status"
] as const;
export type ImportColumn=typeof IMPORT_COLUMNS[number];
export type ImportRow=Record<ImportColumn,string>;
export type ImportSummary={
 dry_run:boolean;people_created:number;people_matched:number;people_updated:number;
 households_created:number;households_matched:number;teams_created:number;teams_matched:number;
 assignments_created:number;assignments_matched:number;
 rows:{row:number;name:string;person:string;household:string;teams:{name:string;action:string}[];assignments:number}[];
};
const fieldLimits:Partial<Record<ImportColumn,number>>={
 first_name:80,last_name:80,email:254,phone:40,person_status:12,household_name:120,
 household_role:16,household_email:254,household_phone:40,address_line1:180,address_line2:180,
 city:100,state:80,postal_code:20,communication_opt_in:5,teams:250,team_category:20,
 team_role:60,participation_status:12
};
const allowed={
 person_status:["visitor","regular","member","inactive"],
 household_role:["primary","spouse","member","other"],
 team_category:["hospitality","worship","events","missions","general"],
 participation_status:["interested","active","inactive"]
};
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const aliases:Record<string,ImportColumn>={
 firstname:"first_name",lastname:"last_name",fullname:"first_name",status:"person_status",
 household:"household_name",family:"household_name",ministry:"teams",ministries:"teams",
 worshipteam:"teams",team:"teams",volunteerteam:"teams",optin:"communication_opt_in",
 memberstatus:"person_status"
};
const headerName=(value:string)=>value.trim().toLowerCase().replace(/[^a-z0-9]/g,"");
function normalizedHeader(value:string):ImportColumn|null{
 const normalized=headerName(value);
 return IMPORT_COLUMNS.find(k=>headerName(k)===normalized)??aliases[normalized]??null;
}
export function parseChurchCsv(raw:string):{rows:ImportRow[];errors:string[]}{
 const errors:string[]=[];
 if(raw.length>160000)return {rows:[],errors:["CSV is larger than 160 KB. Split it into batches."]};
 const records:string[][]=[];let record:string[]=[];let field="";let quoted=false;
 const input=raw.replace(/^\uFEFF/,"");
 for(let i=0;i<input.length;i++){
  const ch=input[i];
  if(ch==='"'){
   if(quoted&&input[i+1]==='"'){field+='"';i++;continue;}
   if(quoted){quoted=false;continue;}
   if(!field){quoted=true;continue;}
   errors.push("Invalid quote in CSV.");return {rows:[],errors};
  }
  if(ch===","&&!quoted){record.push(field);field="";continue;}
  if((ch==="\n"||ch==="\r")&&!quoted){
   record.push(field);if(record.some(v=>v.trim()))records.push(record);
   record=[];field="";if(ch==="\r"&&input[i+1]==="\n")i++;continue;
  }
  field+=ch;
 }
 if(quoted)return {rows:[],errors:["Unclosed quoted CSV field."]};
 record.push(field);if(record.some(v=>v.trim()))records.push(record);
 if(records.length<2)return {rows:[],errors:["Add a header row and at least one congregation member."]};
 const header=records[0].map(normalizedHeader);
 const unknown=records[0].filter((h,i)=>h.trim()&&!header[i]);
 if(unknown.length)errors.push("Unrecognized columns: "+unknown.join(", ")+". Use the provided template.");
 const duplicates=header.filter((h,i)=>h&&header.indexOf(h)!==i);
 if(duplicates.length)errors.push("Duplicate column headings: "+duplicates.join(", ")+".");
 if(!header.includes("first_name")||!header.includes("last_name"))errors.push("First name and last name columns are required.");
 if(records.length>251)errors.push("Maximum 250 people per batch.");
 if(errors.length)return {rows:[],errors};
 const rows:ImportRow[]=records.slice(1).map((record,index)=>{
  const row=Object.fromEntries(IMPORT_COLUMNS.map(column=>[column,""])) as ImportRow;
  if(record.length>header.length)errors.push("CSV row "+(index+2)+" contains too many columns.");
  for(let i=0;i<header.length;i++){const column=header[i];if(column)row[column]=(record[i]??"").trim();}
  row.person_status=(row.person_status||"member").toLowerCase();
  row.household_role=(row.household_role||"other").toLowerCase();
  row.team_category=(row.team_category||"general").toLowerCase();
  row.team_role=(row.team_role||"volunteer").trim();
  row.participation_status=(row.participation_status||"active").toLowerCase();
  const opt=row.communication_opt_in.toLowerCase();
  row.communication_opt_in=opt==="true"||opt==="1"||opt==="yes"?"yes":opt==="false"||opt==="0"||opt==="no"?"no":opt;
  row.email=row.email.toLowerCase();row.household_email=row.household_email.toLowerCase();
  if(!row.first_name||!row.last_name)errors.push("CSV row "+(index+2)+": first and last name required.");
  if(!row.email&&!row.household_name)errors.push("CSV row "+(index+2)+": supply an email or household name for reliable matching.");
  for(const column of IMPORT_COLUMNS){if(row[column].length>(fieldLimits[column]??500))errors.push("CSV row "+(index+2)+": "+column+" is too long.");}
  for(const key of Object.keys(allowed) as (keyof typeof allowed)[]){
   if(!(allowed[key] as readonly string[]).includes(row[key]))errors.push("CSV row "+(index+2)+": invalid "+key+".");
  }
  for(const key of ["email","household_email"] as const){if(row[key]&&!emailPattern.test(row[key]))errors.push("CSV row "+(index+2)+": invalid "+key+".");}
  if(!["","yes","no"].includes(row.communication_opt_in))errors.push("CSV row "+(index+2)+": communication_opt_in must be yes or no.");
  if(row.teams){const teams=row.teams.split(";").map(s=>s.trim());if(teams.some(s=>s.length<2||s.length>100))errors.push("CSV row "+(index+2)+": invalid team name.");if(new Set(teams.map(x=>x.toLowerCase())).size!==teams.length)errors.push("CSV row "+(index+2)+": same team listed twice.");}
  return row;
 });
 const seen=new Set<string>();
 for(let i=0;i<rows.length;i++){
  const p=rows[i];const key=p.email?"email:"+p.email:"person:"+[p.first_name,p.last_name,p.household_name].map(v=>v.toLowerCase()).join("|");
  if(seen.has(key))errors.push("CSV row "+(i+2)+": duplicate person in this import.");
  seen.add(key);
 }
 return {rows:errors.length?[]:rows,errors:errors.slice(0,30)};
}
export const sampleCsv=()=>{
 const quote=(s:string)=>'"'+s.replaceAll('"','""')+'"';
 const first=["Jordan","Rivera","jordan@example.org","555-0101","member","Rivera Household","primary","","","42 Oak Street","","Port Allegany","PA","16743","no","Worship Team;Choir","worship","vocalist","active"];
 const second=["Morgan","Rivera","morgan@example.org","","member","Rivera Household","spouse","","","","","","","","no","Worship Team","worship","musician","active"];
 return [IMPORT_COLUMNS.map(quote).join(","),first.map(quote).join(","),second.map(quote).join(",")].join("\r\n")+"\r\n";
};
