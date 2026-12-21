export type OfficeDestination={name:string;href:string;category:string;description:string;keywords:string};
export const officeDestinations:OfficeDestination[]=[
 {name:"Task Center",href:"/admin/tasks",category:"Home",description:"See all pending church work and staff follow-ups.",keywords:"tasks to do work operations checklist due dates"},
 {name:"Home",href:"/admin",category:"Home",description:"Start your day, see updates, and find your next task.",keywords:"dashboard start overview"},
 {name:"People & Families",href:"/admin/people",category:"People",description:"Find a person, update details, and manage households.",keywords:"members directory contact household families"},
 {name:"Pastoral Care",href:"/admin/pastoral-care",category:"People",description:"Restricted pastoral care and prayer requests.",keywords:"pastor care prayer visits follow-up"},
 {name:"Import People",href:"/admin/people/import",category:"People",description:"Add multiple people from a spreadsheet.",keywords:"csv upload bulk import"},
 {name:"Volunteer Teams",href:"/admin/ministries",category:"Volunteers",description:"Manage ministries, team members, and assignments.",keywords:"ministries teams participation shifts"},
 {name:"Ministry Handoffs",href:"/admin/ministry-handoffs",category:"Volunteers",description:"Send welcome-card volunteer interests to ministry teams and track follow-up.",keywords:"welcome cards volunteer notification ministry handoff team follow up"},
 {name:"Volunteer Calendar",href:"/admin/volunteer-planner",category:"Volunteers",description:"Schedule people by month and print volunteer rosters.",keywords:"monthly planner calendar schedule pdf"},
 {name:"Hospitality Supplies",href:"/admin/hospitality-inventory",category:"Hospitality",description:"Track coffee, cups, restroom supplies, and shopping needs.",keywords:"hospitality inventory stock coffee cups lids toilet paper shopping supplies"},
 {name:"Volunteer Requests",href:"/admin/volunteers",category:"Volunteers",description:"Review people who have offered to volunteer.",keywords:"applications interests inquiries"},
 {name:"Events & Signups",href:"/admin/events",category:"Services & Events",description:"Plan church events, registrations, and attendance.",keywords:"event check in registration"},
 {name:"Sunday Service",href:"/admin/sunday",category:"Services & Events",description:"Prepare bulletins, printouts, and the Sunday service.",keywords:"bulletin publishing sermon worship sunday"},
 {name:"Announcements",href:"/admin/announcements",category:"Communication",description:"Create and manage church announcements.",keywords:"news notice calendar"},
 {name:"Messages",href:"/admin/inquiries",category:"Communication",description:"Respond to messages submitted from the website.",keywords:"contact visitor follow up inbox"},
 {name:"Media Library",href:"/admin/media",category:"Communication",description:"Find approved church images and uploads.",keywords:"pictures photos files"},
 {name:"Giving & Donations",href:"/admin/giving",category:"Administration",description:"Restricted finance area (giving setup is pending).",keywords:"finance giving donations treasurer"},
 {name:"Staff Access",href:"/admin/staff-access",category:"Administration",description:"Manage individual staff roles and access.",keywords:"roles users permissions staff access"},
 {name:"Help & How-To",href:"/admin/help",category:"Help",description:"Step-by-step instructions for common Church Office tasks.",keywords:"guide instructions training support"}
];
export const officeCategories=["Home","People","Volunteers","Hospitality","Services & Events","Communication","Administration","Help"] as const;
export function officeVisible(destination:OfficeDestination,allowed:readonly string[]){
 return destination.href==="/admin"||destination.href==="/admin/help"||allowed.includes(destination.href)||
 (destination.href==="/admin/people/import"&&allowed.includes("/admin/people"));
}

