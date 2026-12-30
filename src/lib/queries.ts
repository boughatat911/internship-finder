import { db, tx } from "./db";
import type { Application, Company, Contact, Opportunity, Row, Source, Status } from "./types";
import type { MessageType, Lang } from "./messages";

const J = <T,>(s: unknown, d: T): T => { try { return JSON.parse(String(s)) as T; } catch { return d; } };
type Raw = Record<string, unknown>;
const company = (r: Raw) => ({ ...r, skills: J<string[]>(r.skills, []), score_detail: J(r.score_detail, { parts: [], warnings: [] }) }) as unknown as Company;
const opp = (r: Raw) => ({ ...r, skills: J<string[]>(r.skills, []), warnings: J<string[]>(r.warnings, []) }) as unknown as Opportunity;
const blank = (id: string): Application => ({ company_id: id, status: "Not contacted", favorite: 0, notes: "", contacted_at: null, follow_up_at: null, updated_at: null });

/** The user's own calendar day, not the UTC one. */
export const today = (plus = 0) => { const d = new Date(); d.setDate(d.getDate() + plus); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export function allRows(includeDuplicates = false): Row[] {
  const d = db();
  const group = <T extends { company_id: string }>(list: T[]) => { const m = new Map<string, T[]>(); for (const x of list) m.set(x.company_id, [...(m.get(x.company_id) ?? []), x]); return m; };
  const opps = group((d.prepare("SELECT * FROM opportunities WHERE active=1").all() as Raw[]).map(opp));
  const contacts = group(d.prepare("SELECT * FROM contacts ORDER BY kind='person' DESC, verification='unverified', role='General inbox', role='Team member'").all() as unknown as Contact[]);
  const apps = new Map((d.prepare("SELECT * FROM applications").all() as unknown as Application[]).map((a) => [a.company_id, { ...a }]));
  return (d.prepare(`SELECT * FROM companies ${includeDuplicates ? "" : "WHERE duplicate_of IS NULL"} ORDER BY score DESC, name COLLATE NOCASE`).all() as Raw[]).map((r) => {
    const c = company(r);
    const list = opps.get(c.id) ?? [], best = c.score_detail.bestOpportunity;
    return { ...c, app: apps.get(c.id) ?? blank(c.id), opportunities: list.sort((a, b) => Number(b.id === best) - Number(a.id === best) || a.type.localeCompare(b.type)), contacts: (contacts.get(c.id) ?? []).map((x) => ({ ...x })) };
  });
}
export const getRow = (id: string) => allRows(true).find((r) => r.id === id) ?? null;
export const getSources = (id: string) => db().prepare("SELECT * FROM sources WHERE company_id=? ORDER BY label").all(id).map((x) => ({ ...x })) as unknown as Source[];

export type SavedMessage = { company_id: string; type: MessageType; lang: Lang; subject: string; body: string; origin: string; updated_at: string };
export const getMessages = (id: string) => db().prepare("SELECT * FROM messages WHERE company_id=?").all(id).map((x) => ({ ...x })) as unknown as SavedMessage[];
export function saveMessage(id: string, type: string, lang: string, subject: string, body: string, origin = "user") {
  db().prepare("INSERT INTO messages (company_id,type,lang,subject,body,origin,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT DO UPDATE SET subject=excluded.subject, body=excluded.body, origin=excluded.origin, updated_at=excluded.updated_at").run(id, type, lang, subject, body, origin, new Date().toISOString());
}
export const deleteMessage = (id: string, type: string, lang: string) => { db().prepare("DELETE FROM messages WHERE company_id=? AND type=? AND lang=?").run(id, type, lang); };

const touch = (id: string) => db().prepare("INSERT OR IGNORE INTO applications (company_id,updated_at) VALUES (?,?)").run(id, new Date().toISOString());
/** "Email sent" starts the 7-day follow-up. Statuses that end the exchange clear the reminder. */
export function setStatus(id: string, status: Status) {
  touch(id);
  const now = new Date().toISOString();
  if (status === "Email sent") db().prepare("UPDATE applications SET status=?, contacted_at=?, follow_up_at=?, updated_at=? WHERE company_id=?").run(status, today(), today(7), now, id);
  else if (status === "Applied") db().prepare("UPDATE applications SET status=?, contacted_at=COALESCE(contacted_at,?), follow_up_at=COALESCE(follow_up_at,?), updated_at=? WHERE company_id=?").run(status, today(), today(7), now, id);
  else if (status === "Follow-up needed") db().prepare("UPDATE applications SET status=?, follow_up_at=COALESCE(follow_up_at,?), updated_at=? WHERE company_id=?").run(status, today(), now, id);
  else if (status === "Not contacted") db().prepare("UPDATE applications SET status=?, contacted_at=NULL, follow_up_at=NULL, updated_at=? WHERE company_id=?").run(status, now, id);
  else db().prepare("UPDATE applications SET status=?, follow_up_at=NULL, updated_at=? WHERE company_id=?").run(status, now, id);
}
export function setFavorite(id: string, on: boolean) { touch(id); db().prepare("UPDATE applications SET favorite=?, updated_at=? WHERE company_id=?").run(on ? 1 : 0, new Date().toISOString(), id); }
export function setNotes(id: string, notes: string) { touch(id); db().prepare("UPDATE applications SET notes=?, updated_at=? WHERE company_id=?").run(notes, new Date().toISOString(), id); }
export function setFollowUp(id: string, date: string | null) { touch(id); db().prepare("UPDATE applications SET follow_up_at=?, updated_at=? WHERE company_id=?").run(date, new Date().toISOString(), id); }

export type Review = { a: string; b: string; reason: string; state: string };
export const reviews = () => db().prepare("SELECT * FROM duplicate_reviews WHERE state='open'").all().map((x) => ({ ...x })) as unknown as Review[];
/** Hides one record behind the other. Nothing is deleted, so the decision can be undone. */
export function decideDuplicate(a: string, b: string, keep: string | null) {
  const d = db();
  tx(d, () => {
    if (keep === a || keep === b) d.prepare("UPDATE companies SET duplicate_of=? WHERE id=?").run(keep, keep === a ? b : a);
    d.prepare("UPDATE duplicate_reviews SET state=? WHERE a=? AND b=?").run(keep ? "merged" : "different", a, b);
  });
}
export function restoreDuplicate(id: string) { const d = db(); tx(d, () => { d.prepare("UPDATE companies SET duplicate_of=NULL WHERE id=?").run(id); d.prepare("UPDATE duplicate_reviews SET state='open' WHERE (a=? OR b=?) AND state='merged'").run(id, id); }); }
export const lastRun = () => { const r = db().prepare("SELECT finished_at, summary FROM pipeline_runs ORDER BY id DESC LIMIT 1").get() as { finished_at: string } | undefined; return r?.finished_at ?? null; };
