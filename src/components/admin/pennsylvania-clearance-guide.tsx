"use client";

import type {ClearanceType} from "@/lib/volunteer-clearances";

const governmentSources=[
 {type:"child_abuse" as const,heading:"PA Child Abuse History",office:"Department of Human Services · CWIS",
  url:"https://www.compass.dhs.pa.gov/cwis/",action:"Open Child Welfare Portal",
  detail:"Applicants request their certificate through CWIS. Authorized church organization users can issue payment codes and access results for applications using eligible organization-issued codes.",
  checklist:["Confirm the applicant is the correct person.","Review the official certificate or organization-accessible result.","Record the verification date and applicable expiration date."]},
 {type:"criminal" as const,heading:"PA State Police Criminal History",office:"Pennsylvania State Police · PATCH",
  url:"https://epatch.pa.gov/loginpage",action:"Open PATCH",
  detail:"Use PATCH to request a volunteer record check or verify the status of an existing record check. Review the official outcome before recording verification.",
  checklist:["Obtain the official PATCH response from the authorized process.","Validate the certificate using the PATCH record-check status function.","Record verification metadata; do not copy criminal-history details."]},
 {type:"fbi" as const,heading:"FBI Fingerprint Check",office:"PA DHS · IdentoGO",
  url:"https://www.pa.gov/services/dhs/apply-for-an-fbi-criminal-history-background-check",action:"Open Pennsylvania FBI guidance",
  detail:"Check whether FBI screening is required for this role before directing the applicant to the appropriate IdentoGO registration process.",
  checklist:["Confirm whether this check is required for the volunteer and activity.","Review the official result or eligibility documentation through an authorized channel.","Record review and expiration dates only; do not attach investigation reports."]},
];
const cwRegistration="https://www.pa.gov/content/dam/copapwp-pagov/en/dhs/documents/keepkidssafe/resources/documents/2025-11-04-user-guide-cwis-business-partner.pdf";
export function PennsylvaniaClearanceGuide({onSelect}:{onSelect:(type:ClearanceType)=>void}){
 return <section className="church-admin-panel pa-clearance-guide" aria-labelledby="pa-clearance-guide-title">
  <p className="pa-clearance-kicker">PENNSYLVANIA CLEARANCE DESK</p>
  <h2 id="pa-clearance-guide-title">Government verification &amp; organization setup</h2>
  <p className="church-form-hint">Open the official government portal in a separate tab, complete the required review there, then record the result under Background checks above. The church system does not log in to government sites or retrieve results automatically.</p>
  <div className="pa-clearance-guide-grid">
  {governmentSources.map(source=><article key={source.type} className="pa-clearance-source">
   <p className="pa-clearance-office">{source.office}</p>
   <h3>{source.heading}</h3>
   <p>{source.detail}</p>
   <ol>{source.checklist.map(step=><li key={step}>{step}</li>)}</ol>
   <div className="pa-clearance-links">
    <a href={source.url} target="_blank" rel="noopener noreferrer">{source.action} ↗</a>
    <button type="button" onClick={()=>{onSelect(source.type);document.getElementById("volunteer-clearance-form")?.scrollIntoView({behavior:"smooth",block:"start"});}}>Record staff verification</button>
   </div>
  </article>)}
  </div>
  <div className="pa-clearance-organization">
   <h3>Set up the church&apos;s CWIS organization account</h3>
   <p>Church leadership must authorize an account administrator. That person registers as a CWIS Organization Business Partner, reviews payment-code and result-access procedures, and limits access to designated screening staff. The government account is separate from Church Office.</p>
   <ol>
    <li>Assign a church clearance coordinator and a backup; decide who can view restricted results.</li>
    <li>Open the Child Welfare Portal and select the <strong>Organization Business Partners</strong> account registration or login option.</li>
    <li>Follow DHS registration instructions and determine whether the church will distribute organization payment codes.</li>
    <li>Set an internal procedure for receiving, reviewing, and securely retaining any required certificate documentation.</li>
    <li>Record only completion, review dates, expiry, and a non-sensitive reference on the congregation record.</li>
   </ol>
   <a href={cwRegistration} target="_blank" rel="noopener noreferrer">Read official CWIS Business Partner User Guide ↗</a>
  </div>
  <p className="church-form-hint">A verified screening entry is not, by itself, a decision that a volunteer is eligible for every ministry. Leadership must establish required checks and any applicable legal or denominational criteria. If government integrations become available, they should require separately approved access and verification.</p>
 </section>;
}
