import { placeOf, remoteLocked } from "./places";
import { any, getProfile, type Profile } from "./profile";
import type { Company, Contact, Opportunity, ScoreDetail, ScorePart, Track } from "./types";

const FULL = 9;
const ASKS = /final|last year|master|bac\+5|engineering school|engineering students/i;
type C = Pick<Company, "skills" | "country" | "region" | "remote" | "careers_url" | "spontaneous_url" | "interns_url">;
type Opp = Pick<Opportunity, "id" | "title" | "type" | "skills" | "country" | "remote" | "location" | "start_date" | "months" | "deadline" | "level" | "warnings" | "posted" | "verification" | "active">;
type Ct = Pick<Contact, "kind" | "role" | "email" | "linkedin_url" | "name" | "verification">;

/** Month a role starts, as 2027-03. Seasons count from their first month; without a year, the last year of the search. */
export function startMonth(s: string, p: Profile): string | null {
  const iso = s.match(/(20\d\d)-(\d\d)/);
  if (iso) return `${iso[1]}-${iso[2]}`;
  const season = s.match(/\b(winter|spring|summer|fall|autumn)\b/i)?.[1].toLowerCase();
  if (!season) return null;
  return `${s.match(/20\d\d/)?.[0] ?? p.availability.by.slice(0, 4)}-${({ winter: "01", spring: "03", summer: "06" } as Record<string, string>)[season] ?? "09"}`;
}
const fitsLevel = (level: string | null, p: Profile) => p.school.finalYear ? ASKS.test(level ?? "") || any(p.school.accepts).test(level ?? "") : any(p.school.accepts).test(level ?? "");

function skills(c: C, o: Opp | null, p: Profile): { part: ScorePart; track: Track } {
  let best = { track: p.tracks[0].id, raw: -1, hits: [] as string[] };
  for (const t of p.tracks) {
    let raw = 0;
    const hits: string[] = [];
    const roleSkills = new Set(o?.skills ?? []);
    for (const [s, v] of Object.entries(t.weights)) {
      if (roleSkills.has(s)) { raw += v; hits.push(s); }
      else if (c.skills.includes(s)) { raw += o && roleSkills.size ? v * 0.35 : v * 0.7; hits.push(s); }
    }
    if (o) raw += Math.max(0, ...t.titles.filter((x) => any(x.match).test(o.title)).map((x) => x.points));
    if (raw > best.raw) best = { track: t.id, raw, hits };
  }
  // A role built on another technology is a weaker match even when the company also uses familiar tools.
  const foreign = o && best.raw < 7 ? any(p.roles.foreign).test(o.title) : false;
  const known = best.hits.length > 0 || best.raw > 0;
  const points = Math.round(Math.min(1, Math.max(known ? 0.2 : 0.15, best.raw / FULL)) * 40 * (foreign ? 0.6 : 1));
  const shown = best.hits.filter((h) => [...p.skills.strong, ...p.skills.known].includes(h)).slice(0, 6);
  return { track: best.track, part: { key: "skills", label: "Skills match", points, max: 40, why: (shown.length ? `Shared: ${shown.join(", ")}` : "No tech stack found on the pages read") + (foreign ? "; the role itself centres on other technology" : "") } };
}
function internship(c: C, o: Opp | null): ScorePart {
  const p = (points: number, why: string): ScorePart => ({ key: "internship", label: "Internship evidence", points, max: 20, why });
  if (o?.type === "internship") {
    const old = o.posted && Date.now() - +new Date(o.posted) > 300 * 864e5;
    if (o.verification === "verified") return old ? p(16, "Open on the employer's own board, first posted long ago") : p(20, "Open internship on the employer's own page or job board");
    if (o.verification === "third-party") return old ? p(9, "Internship on a job site, but the post is old") : p(17, "Open internship reported by a job site");
    return p(9, "Internship seen in search results only; not confirmed");
  }
  if (c.spontaneous_url) return p(11, "Accepts spontaneous applications");
  if (c.interns_url) return p(10, "Mentions interns on its website; no open role found");
  if (o?.type === "junior") return p(8, "Open junior role; ask about an internship");
  return p(c.careers_url ? 4 : 1, c.careers_url ? "Has a careers page; no internship found" : "No internship or careers page found");
}
function location(c: C, o: Opp | null, p: Profile): ScorePart {
  const country = o?.country ?? c.country, remote = !!(o ? o.remote : c.remote), here = placeOf(country, p), { home, remote: far, remoteNorthAmerica } = p.location;
  const part = (points: number, why: string): ScorePart => ({ key: "location", label: "Location", points, max: 15, why });
  if (remote && country !== home) {
    if (remoteLocked(country, p)) return part(remoteNorthAmerica, "Remote, probably limited to North America");
    if (far > here.points) return part(far, `Remote; confirm that ${home} is eligible`);
  }
  return part(here.points, here.why);
}
function feasibility(c: C, o: Opp | null, p: Profile): ScorePart {
  let n = 8;
  const why: string[] = [];
  const country = o?.country ?? c.country, remote = !!(o ? o.remote : c.remote), { from, by, months: [short, long] } = p.availability;
  if (o) {
    const nums = (o.months ?? "").match(/\d+/g)?.map(Number) ?? [];
    if (nums.length) { const lo = Math.min(...nums), hi = Math.max(...nums); if (hi >= short && lo <= long) { n += 3; why.push(`${o.months} months fits`); } else { n -= 3; why.push(`${o.months} months does not match ${short === long ? short : `${short}–${long}`}`); } }
    const start = startMonth(o.start_date ?? "", p), named = startMonth(o.title, p);
    if ((start && start > by) || (named && named > by)) { n -= 5; why.push("starts later than you want"); }
    else if (start && start < from) { n -= 5; why.push("starts before you are free"); }
    else if (start) { n += 3; why.push(`starts ${o.start_date}`); }
    if (fitsLevel(o.level, p)) { n += 3; why.push(`open to your level (${o.level})`); }
    else if (ASKS.test(o.level ?? "")) { n -= 3; why.push(`asks for: ${o.level}`); }
  }
  const { visa } = placeOf(country, p);
  if (country && visa === "none") { n += 2; why.push("no visa needed"); }
  else if (!remote && country && visa === "agreement") why.push("visa and convention needed");
  else if (!remote && country) { n -= visa === "moderate" ? 1 : 3; why.push("visa needed"); }
  const foreignLanguage = o?.warnings.some((w) => { const l = w.match(/^(German|Dutch|Spanish|Italian|Polish|French)\b.*required/)?.[1]; return !!l && !p.languages.includes(l); });
  if (foreignLanguage) { n -= 4; why.push("local language required"); }
  return { key: "feasibility", label: "Feasibility", points: Math.max(0, Math.min(15, n)), max: 15, why: why.join("; ") || "No dates or requirements published" };
}
function contact(c: C, o: Opp | null, cs: Ct[]): ScorePart {
  const p = (points: number, why: string): ScorePart => ({ key: "contact", label: "Contact route", points, max: 10, why });
  const ok = cs.filter((x) => x.verification !== "unverified");
  if (ok.some((x) => x.kind === "person" && x.email)) return p(10, "Published email of a named person");
  if (ok.some((x) => x.role === "Recruiting inbox" && x.email)) return p(9, "Published recruiting email");
  if (ok.some((x) => x.kind === "person" && x.linkedin_url)) return p(8, "Named person with a LinkedIn profile");
  if (ok.some((x) => x.email)) return p(6, "Published general email");
  if (o) return p(5, "Application form only");
  return c.careers_url ? p(3, "Careers page only") : p(0, "No contact route found");
}
function evaluate(c: C, o: Opp | null, cs: Ct[], p: Profile) {
  const s = skills(c, o, p);
  const parts = [s.part, internship(c, o), location(c, o, p), feasibility(c, o, p), contact(c, o, cs)];
  const warnings = [...(o?.warnings ?? [])];
  const caps: { at: number; why: string }[] = [];
  if (warnings.some((w) => /citizenship|security clearance/i.test(w))) caps.push({ at: 25, why: "Citizenship or clearance required" });
  if (warnings.some((w) => /PhD/i.test(w))) caps.push({ at: 35, why: "PhD-level role" });
  if (warnings.some((w) => /current students of a specific/i.test(w))) caps.push({ at: 35, why: "Reserved for another school" });
  if (o?.deadline && +new Date(o.deadline) + 864e5 < Date.now()) { caps.push({ at: 40, why: "Deadline has passed" }); warnings.push(`Deadline passed on ${o.deadline}`); }
  if (o && ASKS.test(o.level ?? "") && !fitsLevel(o.level, p)) { caps.push({ at: 78, why: `Asks for: ${o.level}` }); warnings.push(`Asks for final-year or Master's students: confirm that your ${p.school.name} level is accepted`); }
  if (o?.type === "junior" && !c.spontaneous_url) caps.push({ at: 60, why: "Junior job, not an internship" });
  const where = o?.country ?? c.country, remote = !!(o ? o.remote : c.remote);
  const begins = o?.type === "internship" ? [startMonth(o.start_date ?? "", p), startMonth(o.title, p)].filter((x): x is string => !!x) : [];
  if (begins.some((x) => x > p.availability.by)) caps.push({ at: 60, why: `Starts after ${p.availability.by}, the latest start you chose` });
  else if (begins[0] && begins[0] < p.availability.from) caps.push({ at: 60, why: `Starts before ${p.availability.from}, when you become free` });
  const { visa } = placeOf(where, p);
  if (remote ? remoteLocked(where, p) : visa === "sponsor") caps.push({ at: 60, why: remote ? `Remote within ${where}: ${p.location.home} is probably not eligible` : `On-site in ${where!.startsWith("United") ? "the " : ""}${where}: the employer would have to sponsor a visa` });
  if (o && (visa !== "none" || !where) && warnings.some((w) => /right to work|No visa/i.test(w))) caps.push({ at: 68, why: `Asks for an existing right to work: ${p.agreement ? "check whether a convention de stage is enough" : "check which work permit you could get"}` });
  if (!o || o.type !== "internship") caps.push({ at: 74, why: "No open internship found; this would be a spontaneous application" });
  if (o?.verification === "unverified") caps.push({ at: 75, why: "Role not confirmed on a page this tool could read" });
  const cap = caps.sort((a, b) => a.at - b.at)[0];
  let total = parts.reduce((a, x) => a + x.points, 0);
  if (caps.some((x) => x.why.startsWith("Asks for:"))) total = Math.round(total * 0.9);
  return { score: cap ? Math.min(total, cap.at) : total, track: s.track, detail: { parts, cap: cap && total > cap.at ? cap : undefined, warnings: [...new Set(warnings)], bestOpportunity: o?.id } satisfies ScoreDetail };
}
/** Scores the company on its best open role, or on its general profile when it has none. */
export function scoreCompany(c: C, opps: Opp[], contacts: Ct[], p: Profile = getProfile()) {
  const all = [...opps.filter((o) => o.active).map((o) => evaluate(c, o, contacts, p)), ...(opps.some((o) => o.active && o.type === "internship") ? [] : [evaluate(c, null, contacts, p)])];
  return all.sort((a, b) => b.score - a.score || b.detail.parts.reduce((x, p) => x + p.points, 0) - a.detail.parts.reduce((x, p) => x + p.points, 0))[0];
}
