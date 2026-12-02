export const backgroundCheckSelfReports={not_provided:"Prefer not to say",not_started:"Not started",in_progress:"In progress",submitted:"Submitted for review",previously_completed:"Previously completed"} as const;
export const volunteerCategories = {
 hospitality: "Hospitality & welcome",
 children: "Children's ministry",
 worship: "Worship & music",
 events: "Events & setup",
 missions: "Missions & outreach",
 other: "Other / not sure yet",
} as const;
export const volunteerStatuses = {
 new: "New",
 contacted: "Contacted",
 connected: "Connected",
 closed: "Closed",
} as const;
export type VolunteerCategory = keyof typeof volunteerCategories;
export type VolunteerStatus = keyof typeof volunteerStatuses;
export type VolunteerInterest = {
 id: string; person_id: string|null; full_name: string; email: string; interest: VolunteerCategory;
 availability: string; message: string; status: VolunteerStatus;
 staff_notes: string; background_check_self_report: keyof typeof backgroundCheckSelfReports; created_at: string; updated_at: string;
};
const emailCheck = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function validateVolunteer(input: unknown) {
 if(!input || typeof input !== "object" || Array.isArray(input)) return null;
 const data=input as Record<string,unknown>;
 const full_name=typeof data.full_name==="string"?data.full_name.trim():"";
 const email=typeof data.email==="string"?data.email.trim().toLowerCase():"";
 const interest=typeof data.interest==="string"?data.interest:"";
 const availability=typeof data.availability==="string"?data.availability.trim():"";
 const message=typeof data.message==="string"?data.message.trim():"";
 const selfReport=typeof data.background_check_self_report==="string"?data.background_check_self_report:"not_provided";
 if(full_name.length<2 || full_name.length>120 || email.length<5 || email.length>254 ||
 !emailCheck.test(email) || !(interest in volunteerCategories) || !(selfReport in backgroundCheckSelfReports) || availability.length>250 || message.length>2000) return null;
 return {full_name,email,interest:interest as VolunteerCategory,availability,message,background_check_self_report:selfReport};
}
export function filterVolunteers(items: VolunteerInterest[], query:string, status:VolunteerStatus|"all",interest:VolunteerCategory|"all"){
 const needle=query.trim().toLowerCase();
 return items.filter(item=>(status==="all"||item.status===status)&&(interest==="all"||item.interest===interest)
 && (!needle||[item.full_name,item.email,item.message,item.availability].some(t=>t.toLowerCase().includes(needle))));
}
