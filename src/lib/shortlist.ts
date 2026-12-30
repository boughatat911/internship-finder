import { bestOf } from "./filters";
import type { Row } from "./types";

/** Four groups that never overlap: act on dates first, then on confirmed roles, then on companies without one. */
export function groupShortlist(rows: Row[], now = new Date()) {
  const used = new Set<string>(), limit = new Date(+now + 21 * 864e5).toISOString().slice(0, 10), today = now.toISOString().slice(0, 10);
  const take = (f: (r: Row) => boolean, n: number) => { const l = rows.filter((r) => !used.has(r.id) && !/Rejected|Accepted/.test(r.app.status) && f(r)).slice(0, n); l.forEach((r) => used.add(r.id)); return l; };
  const intern = (r: Row) => { const o = bestOf(r); return o?.type === "internship" ? o : null; };
  return [
    { title: "Apply first: a deadline is close", why: "Published deadline within three weeks.", rows: take((r) => { const o = intern(r); return !!o?.deadline && o.deadline >= today && o.deadline <= limit; }, 10).sort((a, b) => bestOf(a)!.deadline!.localeCompare(bestOf(b)!.deadline!)) },
    { title: "Best open internships", why: "The role was read on the employer’s page or on a job site.", rows: take((r) => { const o = intern(r); return !!o && o.verification !== "unverified" && r.score >= 60; }, 20) },
    { title: "Write spontaneously", why: "No internship is published, but the technology fits and there is a published contact or an open invitation to apply.", rows: take((r) => !intern(r) && r.score >= 55 && (!!r.spontaneous_url || r.contacts.some((c) => c.email && c.verification !== "unverified")), 15) },
    { title: "Confirm before you apply", why: "These roles appeared in search results, on pages this tool may not read.", rows: take((r) => intern(r)?.verification === "unverified", 10) },
  ].filter((g) => g.rows.length);
}
