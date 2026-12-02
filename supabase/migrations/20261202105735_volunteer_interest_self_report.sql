alter table public.volunteer_interests
 add column background_check_self_report text not null default 'not_provided'
 check(background_check_self_report in ('not_provided','not_started','in_progress','submitted','previously_completed'));
comment on column public.volunteer_interests.background_check_self_report is
 'Applicant self-report only. Never represents verified eligibility or clearance approval.';
