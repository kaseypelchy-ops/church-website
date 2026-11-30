export type InquiryStatus = "new" | "in_progress" | "resolved";
export type ChurchInquiry = {
 id: string; full_name: string; email: string; subject: string; message: string;
 status: InquiryStatus; staff_notes: string; created_at: string; updated_at: string;
};
export const statusLabels: Record<InquiryStatus, string> = {
 new: "New", in_progress: "In progress", resolved: "Resolved",
};
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function validateInquiry(input: unknown): { full_name: string; email: string; subject: string; message: string } | null {
 if (!input || typeof input !== "object" || Array.isArray(input)) return null;
 const row = input as Record<string, unknown>;
 const full_name = typeof row.full_name === "string" ? row.full_name.trim() : "";
 const email = typeof row.email === "string" ? row.email.trim().toLowerCase() : "";
 const subject = typeof row.subject === "string" ? row.subject.trim() : "";
 const message = typeof row.message === "string" ? row.message.trim() : "";
 if (full_name.length < 2 || full_name.length > 120 || email.length < 5 || email.length > 254
   || !emailPattern.test(email) || subject.length < 2 || subject.length > 160
   || message.length < 10 || message.length > 5000) return null;
 return { full_name, email, subject, message };
}
export function inquirySearch(items: ChurchInquiry[], query: string, status: InquiryStatus | "all") {
 const needle = query.trim().toLocaleLowerCase();
 return items.filter(item => (status === "all" || item.status === status)
  && (!needle || [item.full_name, item.email, item.subject, item.message].some(s => s.toLocaleLowerCase().includes(needle))));
}
