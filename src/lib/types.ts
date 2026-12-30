export const STATUSES = ["Not contacted", "Email sent", "Applied", "Follow-up needed", "Interview scheduled", "Accepted", "Rejected"] as const;
export type Status = (typeof STATUSES)[number];
export type Verification = "verified" | "third-party" | "unverified";
/** The id of one of the tracks in the profile. */
export type Track = string;
export type OppType = "internship" | "junior";
export type ContactRole = "Recruiting inbox" | "General inbox" | "Founder" | "CTO / technical lead" | "HR / recruiter" | "Team member";

export type Company = {
  id: string; name: string; domain: string | null; website: string | null; careers_url: string | null; linkedin_url: string | null; linkedin_verified: number; country: string | null; city: string | null;
  region: string; remote: number; size: number | null; description: string | null; skills: string[]; spontaneous_url: string | null; interns_url: string | null; discovered_via: string | null;
  score: number; score_detail: ScoreDetail; track: Track; verification: Verification; last_verified: string | null; duplicate_of: string | null;
};
export type Opportunity = {
  id: string; company_id: string; title: string; type: OppType; url: string; country: string | null; location: string | null; remote: number; skills: string[]; start_date: string | null; months: string | null;
  deadline: string | null; paid: string | null; level: string | null; note: string | null; warnings: string[]; posted: string | null; source_url: string; snippet: string | null; verification: Verification; last_verified: string | null; active: number;
};
export type Contact = { id: string; company_id: string; kind: "person" | "inbox"; role: ContactRole; name: string | null; title: string | null; email: string | null; linkedin_url: string | null; country: string | null; city: string | null; source_url: string; snippet: string | null; verification: Verification; last_verified: string | null };
export type Source = { id: string; company_id: string; url: string; label: string; snippet: string | null; checked_at: string };
export type Application = { company_id: string; status: Status; favorite: number; notes: string; contacted_at: string | null; follow_up_at: string | null; updated_at: string | null };
export type ScorePart = { key: string; label: string; points: number; max: number; why: string };
export type ScoreDetail = { parts: ScorePart[]; cap?: { at: number; why: string }; warnings: string[]; bestOpportunity?: string };
export type Row = Company & { app: Application; opportunities: Opportunity[]; contacts: Contact[] };
