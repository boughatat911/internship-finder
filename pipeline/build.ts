import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { openDb, tx } from "../src/lib/db/index";
import { normalizeDomain, similarPairs } from "../src/lib/dedupe";
import { placeOf } from "../src/lib/places";
import { any, getProfile, personal } from "../src/lib/profile";
import { scoreCompany } from "../src/lib/scoring";
import type { Contact, ContactRole, Opportunity, Verification } from "../src/lib/types";
import { boardPage, jobText, type Job } from "./boards";
import type { Found } from "./discover";
import { enrich, type SiteInfo } from "./enrich";
import { factsOf } from "./facts";
import { countryOf, region } from "./geo";
import { get, pool } from "./http";
import type { Lead } from "./sources";
import { isInternTitle, skillsIn, snippet, textOf } from "./text";

const id = (...p: (string | null | undefined)[]) => createHash("sha1").update(p.join("|")).digest("hex").slice(0, 14);
const day = (s?: string | null) => (s ? s.slice(0, 10) : null);
type O = Omit<Opportunity, "company_id">;
type Ct = Omit<Contact, "company_id">;
export type Draft = {
  id: string; name: string; domain: string | null; website: string | null; careers: string | null; linkedin: string | null; country: string | null; city: string | null; remote: boolean; size: number | null; description: string | null; skills: string[];
  spontaneous: string | null; interns: string | null; via: string; opps: O[]; contacts: Ct[]; software: boolean; sources: { url: string; label: string; snippet: string | null; at: string }[]; reachable: boolean; curated: boolean;
};

/* Which of a board's roles suit the profile. These titles are never an internship to write to, whatever the field. */
const NOISE = /\bconsult|\bpmo\b|chef|projet et|business|\bcao\b|\bcvc\b|hvac|costing|avioni|baliti|balisti|certification|commission|sourcer|recrut|strat[ée]gi|gouvern|^comment |transformation|enjeux|onboarding|forward deployed|gas turbine|naval|\bphd\b|s[ée]nior|confirm[ée]|\blead\b|manager/i;
export function roleRank(title: string, { want, best, less, avoid } = getProfile().roles): number {
  let n = any(want).test(title) ? 2 : 0;
  if (any(best).test(title)) n += 3;
  if (any(less).test(title)) n -= 1.5;
  if (NOISE.test(title) || any(avoid).test(title)) n -= 4;
  return n;
}

async function fromBoard(jobs: Job[], source: string): Promise<O[]> {
  const cut = Date.now() - 5 * 365 * 864e5;
  const seen = new Set<string>();
  const ranked = jobs.map((j) => ({ j, intern: isInternTitle(j.title) || /intern(?!a)|stage|praktik|werkstud/i.test(j.employment ?? ""), r: roleRank(j.title) })).filter((x) => x.r > 0 && (!x.j.posted || +new Date(x.j.posted) > cut))
    .sort((a, b) => b.r - a.r || (b.j.posted ?? "").localeCompare(a.j.posted ?? "")).filter((x) => { const k = x.j.title.toLowerCase().replace(/[^a-z]/g, "").slice(0, 60) + x.j.country; return seen.has(k) ? false : (seen.add(k), true); });
  const interns = ranked.filter((x) => x.intern).slice(0, 6);
  const pick = interns.length ? interns : ranked.filter((x) => !x.intern && (x.j.country !== "United States" || x.j.remote || placeOf("United States", getProfile()).visa === "none")).slice(0, 2);
  return Promise.all(pick.map(async ({ j, intern }) => {
    const text = await jobText(j), f = factsOf(j.title, text), at = new Date().toISOString();
    const stack = skillsIn(j.title + " , " + text);
    const m = text.search(/typescript|node\.?js|c\+\+|docker|linux|react|intern|stage/i);
    return { id: id(j.url), title: j.title.slice(0, 180), type: intern ? "internship" : "junior", url: j.url, country: j.country, location: j.location.slice(0, 120), remote: j.remote ? 1 : 0, skills: stack, start_date: f.start, months: f.months, deadline: null, paid: f.paid, level: f.level, note: null, warnings: f.warnings, posted: j.posted, source_url: source, snippet: text ? snippet(text, Math.max(0, m), 0, 130) : j.title, verification: "verified" as Verification, last_verified: at, active: 1 } satisfies O;
  }));
}
const roleOf = (kind: string, title = ""): ContactRole =>
  /\bcto\b|chief tech|tech(nical)? (lead|director)|directeur technique|head of eng|vp (of )?eng|engineering manager|director of (software|engineering)/i.test(title) ? "CTO / technical lead" : /founder|ceo/i.test(title) ? "Founder" : /recruit|talent|\bhr\b|people|\brh\b/i.test(title) ? "HR / recruiter" : kind === "recruiting" ? "Recruiting inbox" : kind === "general" ? "General inbox" : "Team member";
const contact = (o: { email?: string | null; name?: string | null; title?: string | null; linkedin?: string | null; kind: string; source: string; snippet: string | null; verification: Verification; at: string; country?: string | null; city?: string | null }): Ct => ({
  id: id(o.email ?? o.linkedin ?? o.name ?? "", o.source), kind: o.kind === "recruiting" || o.kind === "general" ? "inbox" : "person", role: roleOf(o.kind, o.title ?? ""), name: o.name ?? null, title: o.title ?? null, email: o.email ?? null, linkedin_url: o.linkedin ?? null, country: o.country ?? null, city: o.city ?? null, source_url: o.source, snippet: o.snippet, verification: o.verification, last_verified: o.at,
});

function applySite(d: Draft, s: SiteInfo) {
  if (!s.reachable) return;
  d.reachable = true;
  d.software ||= s.software;
  d.website = s.website; d.careers ??= s.careersUrl; d.linkedin ??= s.linkedin;
  d.description = s.description || d.description || s.title || null;
  d.skills = [...new Set([...d.skills, ...s.skills])];
  d.spontaneous ??= s.spontaneous?.url ?? null; d.interns ??= s.internSource;
  d.sources.push({ url: s.website!, label: "Company website", snippet: s.description || s.title || null, at: s.checkedAt });
  if (s.spontaneous) d.sources.push({ url: s.spontaneous.url, label: "Spontaneous applications", snippet: s.spontaneous.snippet, at: s.checkedAt });
  if (s.internSource) d.sources.push({ url: s.internSource, label: "Mentions interns", snippet: s.internSnippet, at: s.checkedAt });
  const order = { recruiting: 0, "person?": 1, general: 2 };
  for (const e of [...s.emails].sort((a, b) => order[a.kind] - order[b.kind]).slice(0, 4))
  {
    if (d.contacts.some((c) => c.email === e.email)) continue;
    if (e.kind === "person?") {
      // A mailbox counts as a person only if it reads as first.last, or matches someone already named from another source.
      const local = e.email.split("@")[0];
      // Product screenshots contain invented people, so the page must be about contacting or joining the company.
      if (!/contact|career|carri|recru|jobs?\b|join|team|equipe|about|a-propos|emploi/i.test(e.source)) continue;
      if (/press|presse|media|m[ée]dia|investor|legal|handicap|disab|vulnerab|adjustment/i.test(e.snippet)) continue;
      const match = d.contacts.filter((c) => c.name && !c.email && [fold(c.name.split(" ")[0]), fold(c.name.replace(/\s+/g, "."))].includes(fold(local)));
      if (match.length === 1) { match[0].email = e.email; match[0].snippet += `; ${e.email} is published on ${e.source}`; continue; }
      const named = /^[a-z]{2,}\.[a-z-]{2,}$/.test(local) ? nameNear(e.snippet, local) : null;
      if (!named) continue;
      d.contacts.push(contact({ email: e.email, name: named.name, title: named.title, kind: "person", source: e.source, snippet: e.snippet, verification: "verified", at: e.fetchedAt }));
      continue;
    }
    d.contacts.push(contact({ email: e.email, kind: e.kind, source: e.source, snippet: e.snippet, verification: "verified", at: e.fetchedAt }));
  }
}
/** "Jane Sample Recruitment Specialist jane.sample@…" gives the name as printed, and the title when one follows it. */
export function nameNear(text: string, local: string): { name: string; title: string | null } | null {
  const [a, b] = local.split("."), words = text.split(/\s+/);
  for (let i = 0; i < words.length - 1; i++) {
    if (fold(words[i]) !== a || !fold(words[i + 1]).startsWith(b)) continue;
    const after = words.slice(i + 2).join(" ").split(/\bTel\b|\S+@|\bEmail\b|[|:+]/)[0].trim(), before = words[i - 1] ?? "";
    const title = /specialist|manager|director|recruit|head|lead|officer|engineer|responsable|directeur|partner/i.test(after) && after.length < 60 ? after : /^(CEO|CTO|COO|CHRO)$/.test(before) ? before : null;
    return { name: `${words[i]} ${words[i + 1]}`, title };
  }
  return null;
}
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const draft = (name: string, domain: string | null, country: string | null, via: string): Draft => ({ id: domain ? domain.replace(/[^a-z0-9]+/g, "-") : "x-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, domain, website: null, careers: null, linkedin: null, country, city: null, remote: false, size: null, description: null, skills: [], spontaneous: null, interns: null, via, opps: [], contacts: [], software: false, sources: [], reachable: false, curated: false });

type Curated = { name: string; domain: string | null; country: string; city?: string; remote?: boolean; spontaneous?: string; opps?: any[]; contacts?: { email?: string; name?: string; title?: string; linkedin?: string; kind: string; source: string; quote?: string; unverified?: boolean }[] };
/** Re-reads every cited page and keeps the claim's status honest: quote found, page unreadable, or quote missing. */
async function check(url: string, quote: string | null | undefined, domain: string | null): Promise<{ v: Verification; at: string; found: boolean; text: string }> {
  const p = await get(url, { maxAgeH: 48 });
  const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ");
  const text = p.status === 200 ? textOf(p.body) : "";
  const found = !!quote && (norm(text).includes(norm(quote)) || norm(p.body).includes(norm(quote)));
  const own = !!domain && new URL(url).host.endsWith(domain);
  return { v: found ? (own ? "verified" : "third-party") : "unverified", at: p.fetchedAt, found, text };
}

export async function build(found: Found[], leads: Lead[]) {
  const log: string[] = [], { home } = getProfile().location;
  const map = new Map<string, Draft>();
  const key = (n: string, d: string | null) => d ?? "name:" + n.toLowerCase();
  const of = (name: string, domain: string | null, country: string | null, via: string) => { const dom = normalizeDomain(domain), k = key(name, dom); if (!map.has(k)) map.set(k, draft(name, dom, country, via)); return map.get(k)!; };

  // 1. Seed companies: their own website and job board
  await pool(found, 12, async (f) => {
    const d = of(f.name, f.domain, f.country, "Seed list");
    applySite(d, f.site);
    if (f.board) {
      const b = f.board;
      d.careers ??= b.url;
      d.skills = [...new Set([...b.skills, ...d.skills])];
      d.remote = b.techJobs > 2 && b.remoteTech / b.techJobs >= 0.4;
      d.sources.push({ url: b.url, label: "Official job board", snippet: `${b.jobs} open roles read, ${b.techJobs} technical${b.countries.includes(home) ? `; includes roles in ${home}` : ""}`, at: f.site.checkedAt });
      d.opps.push(...(await fromBoard(f.jobs, b.url)));
      d.reachable = true;
    }
  });
  // 2. Leads from lists and feeds; read the website of the new ones
  const fresh = leads.filter((l) => l.domain && !map.has(normalizeDomain(l.domain)!));
  const sites = new Map<string, SiteInfo>();
  await pool([...new Set(fresh.map((l) => normalizeDomain(l.domain)!))], 24, async (dom) => { sites.set(dom, await enrich(dom)); });
  for (const l of leads) {
    if (!l.domain) continue;
    const d = of(l.name, l.domain, l.country, l.via), now = new Date().toISOString();
    d.city ??= l.city ?? null; d.size ??= l.size ?? null; d.country ??= l.country; d.remote ||= !!l.remote; d.skills = [...new Set([...d.skills, ...l.skills])]; d.description ??= l.description ?? null;
    d.sources.push({ url: l.sourceUrl, label: l.via, snippet: l.snippet, at: now });
    const own = l.via.startsWith("Hacker News"); // employers post there themselves
    for (const c of l.contacts) if (!d.contacts.some((x) => (c.email && x.email === c.email) || (c.name && x.name === c.name))) d.contacts.push(contact({ ...c, verification: "verified", at: now, country: l.country }));
    for (const o of l.opps) if (!d.opps.some((x) => x.url === o.url || x.title.toLowerCase() === o.title.toLowerCase()) && d.opps.length < 7 && roleRank(o.title) > -1) {
      const f = factsOf(o.title, o.text);
      d.opps.push({ id: id(o.url, o.title), title: o.title, type: "internship", url: o.url, country: o.country, location: o.location, remote: o.remote ? 1 : 0, skills: skillsIn(o.text), start_date: f.start ?? o.start ?? null, months: f.months, deadline: null, paid: f.paid, level: f.level, note: null, warnings: f.warnings, posted: o.posted, source_url: l.sourceUrl, snippet: l.snippet, verification: own ? "verified" : "third-party", last_verified: now, active: 1 });
    }
    const s = sites.get(normalizeDomain(l.domain)!);
    if (s) { applySite(d, s); sites.delete(normalizeDomain(l.domain)!); }
  }
  // 3. Hand-researched records, each re-checked against its page
  const cur: Curated[] = personal("curated.json", []);
  await pool(cur, 10, async (c) => {
    const d = of(c.name, c.domain, c.country, "Manual research");
    d.name = c.name; d.country = c.country; d.city = c.city ?? d.city; d.remote ||= !!c.remote; d.curated = true; d.spontaneous ??= c.spontaneous ?? null;
    for (const o of c.opps ?? []) {
      const k = o.quote ? await check(o.source, o.quote, d.domain) : { v: "unverified" as Verification, at: new Date().toISOString(), found: false, text: "" };
      const f = k.found ? factsOf(o.title, k.text) : null;
      if (o.quote && !k.found) log.push(`quote not found: ${c.name} | ${o.title}`);
      d.opps = d.opps.filter((x) => x.url !== o.url || x.title === o.title);
      const quoteAt = o.quote ? k.text.toLowerCase().indexOf(o.quote.toLowerCase()) : -1;
      d.opps.unshift({ id: id(o.url, o.title), title: o.title, type: "internship", url: o.url, country: c.country, location: o.city ?? c.city ?? null, remote: o.remote ? 1 : 0, skills: o.skills ?? [], start_date: o.start ?? null, months: o.months ?? null, deadline: o.deadline ?? null, paid: o.paid ?? null, level: o.level ?? f?.level ?? null, note: o.note ?? null, warnings: o.stale ? ["Post is about a year old: ask if it is still open"] : [], posted: o.posted ?? null, source_url: o.source, snippet: quoteAt >= 0 ? snippet(k.text, quoteAt, o.quote.length, 110) : o.quote ?? "Seen in web search results; page not readable by this tool", verification: k.v, last_verified: k.at, active: 1 });
      d.sources.push({ url: o.source, label: "Internship post", snippet: o.quote ?? null, at: k.at });
    }
    for (const p of c.contacts ?? []) {
      const k = await check(p.source, p.quote ?? p.email ?? p.name, d.domain);
      if (!k.found && !p.unverified) log.push(`contact not found on its page: ${c.name} | ${p.email ?? p.name}`);
      const at = p.email ? k.text.toLowerCase().indexOf(p.email) : p.name ? k.text.indexOf(p.name) : -1;
      d.contacts = d.contacts.filter((x) => !(p.email && x.email === p.email));
      d.contacts.unshift(contact({ ...p, snippet: at >= 0 ? snippet(k.text, at, 20, 80) : k.found && p.email ? `${p.email} (in the page's published contact data)` : p.quote ?? null, verification: p.unverified ? "unverified" : k.v, at: k.at, country: c.country, city: c.city }));
    }
  });

  // Named people found on team pages, each re-checked against that page
  const people: { domain: string; name: string; title: string; linkedin?: string; email?: string; source: string; quote?: string }[] = personal("people.json", []);
  await pool(people, 12, async (p) => {
    const d = map.get(p.domain);
    if (!d) return void log.push(`person without a company: ${p.name} (${p.domain})`);
    const k = await check(p.source, p.quote ?? p.name, d.domain), hn = p.source.startsWith("https://news.ycombinator.com");
    if (!k.found) return void log.push(`name not found on its page, left out: ${p.name} (${p.source})`);
    const at = k.text.toLowerCase().indexOf((p.quote ?? p.name).toLowerCase());
    d.contacts = d.contacts.filter((x) => !(p.email && x.email === p.email) && x.name !== p.name);
    d.contacts.unshift(contact({ name: p.name, title: p.title, linkedin: p.linkedin, email: p.email, kind: "person", source: p.source, snippet: at >= 0 ? snippet(k.text, at, p.name.length, 80) : p.title, verification: hn ? "verified" : k.v, at: k.at }));
  });

  // 4. Quality gate: relevant technology or role, a way to apply, and a source
  const owner = new Map<string, string>(); // one job URL belongs to one company
  for (const d of map.values()) d.opps = d.opps.filter((o) => { const w = owner.get(o.id); if (w && w !== d.id) return false; owner.set(o.id, d.id); return true; });
  const all = [...map.values()], kept: Draft[] = [], dropped: string[] = [];
  for (const d of all) {
    const route = d.careers || d.contacts.length || d.opps.length || d.spontaneous;
    const tech = d.skills.length > 0 || d.opps.length > 0 || d.software;
    const direct = d.opps.some((o) => o.type === "internship"); // the list links straight to the employer's posting
    if (!d.curated && ((!d.reachable && !direct) || !route || !tech)) dropped.push(`${d.name}: ${!d.reachable ? "website not readable" : !route ? "no contact route" : "no technology evidence"}`); else kept.push(d);
  }
  writeFileSync("data/dropped.txt", dropped.sort().join("\n"));
  return { kept, dropped, log };
}

export type Written = { id: string; type: string; lang: string; subject: string; body: string };
export function save(kept: Draft[], started: string, file?: string, written: Written[] = []) {
  const db = openDb(file), now = new Date().toISOString();
  const { home } = getProfile().location;
  const V = { verified: 0, "third-party": 1, unverified: 2 };
  const stats = { companies: kept.length, opportunities: 0, contacts: 0, created: 0, removed: 0 };
  tx(db, () => {
    const upC = db.prepare(`INSERT INTO companies (id,name,domain,website,careers_url,linkedin_url,linkedin_verified,country,city,region,remote,size,description,skills,spontaneous_url,interns_url,discovered_via,score,score_detail,track,verification,last_verified)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,domain=excluded.domain,website=excluded.website,careers_url=excluded.careers_url,linkedin_url=excluded.linkedin_url,linkedin_verified=excluded.linkedin_verified,country=excluded.country,city=excluded.city,region=excluded.region,remote=excluded.remote,size=excluded.size,description=excluded.description,skills=excluded.skills,spontaneous_url=excluded.spontaneous_url,interns_url=excluded.interns_url,discovered_via=excluded.discovered_via,score=excluded.score,score_detail=excluded.score_detail,track=excluded.track,verification=excluded.verification,last_verified=excluded.last_verified`);
    const has = db.prepare("SELECT 1 FROM companies WHERE id=?");
    const insO = db.prepare(`INSERT OR REPLACE INTO opportunities (id,company_id,title,type,url,country,location,remote,skills,start_date,months,deadline,paid,level,note,warnings,posted,source_url,snippet,verification,last_verified,active) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`);
    const insK = db.prepare(`INSERT OR REPLACE INTO contacts (id,company_id,kind,role,name,title,email,linkedin_url,country,city,source_url,snippet,verification,last_verified) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    const insS = db.prepare(`INSERT OR REPLACE INTO sources (id,company_id,url,label,snippet,checked_at) VALUES (?,?,?,?,?,?)`);
    const insA = db.prepare(`INSERT OR IGNORE INTO applications (company_id,updated_at,notes) VALUES (?,?,?)`);
    const prior: Record<string, string> = personal("prior-applications.json", {});
    for (const d of kept) {
      const s = scoreCompany({ skills: d.skills, country: d.country, region: region(d.country, home), remote: d.remote ? 1 : 0, careers_url: d.careers, spontaneous_url: d.spontaneous, interns_url: d.interns }, d.opps, d.contacts);
      const best = d.opps.find((o) => o.id === s.detail.bestOpportunity);
      const v = [...d.sources.some((x) => x.label === "Company website" || x.label === "Official job board") ? ["verified" as const] : [], ...d.opps.map((o) => o.verification)].sort((a, b) => V[a] - V[b])[0] ?? "unverified";
      if (!has.get(d.id)) stats.created++;
      upC.run(d.id, d.name, d.domain, d.website, d.careers, d.linkedin, d.linkedin ? 1 : 0, d.country ?? best?.country ?? null, d.city, region(best?.country ?? d.country, home), d.remote ? 1 : 0, d.size, d.description?.slice(0, 400) ?? null, JSON.stringify(d.skills), d.spontaneous, d.interns, d.via, s.score, JSON.stringify(s.detail), s.track, v, now);
      for (const t of ["opportunities", "contacts", "sources"]) db.prepare(`DELETE FROM ${t} WHERE company_id=?`).run(d.id);
      for (const o of d.opps) { insO.run(o.id, d.id, o.title, o.type, o.url, o.country, o.location, o.remote, JSON.stringify(o.skills), o.start_date, o.months, o.deadline, o.paid, o.level, o.note, JSON.stringify(o.warnings), o.posted, o.source_url, o.snippet, o.verification, o.last_verified); stats.opportunities++; }
      for (const c of d.contacts) { insK.run(c.id, d.id, c.kind, c.role, c.name, c.title, c.email, c.linkedin_url, c.country ?? d.country, c.city ?? d.city, c.source_url, c.snippet, c.verification, c.last_verified); stats.contacts++; }
      const seen = new Set<string>();
      for (const x of d.sources) { const k = id(d.id, x.url, x.label); if (!seen.has(k)) { seen.add(k); insS.run(k, d.id, x.url, x.label, x.snippet?.slice(0, 400) ?? null, x.at); } }
      insA.run(d.id, now, prior[d.id] ?? "");
    }
    // A company missing from this run is removed, unless the user has worked on it: then it stays, and its roles are closed.
    // A run that found far fewer companies than before probably had a network problem, so it removes nothing.
    const ids = new Set(kept.map((d) => d.id)), gone = (db.prepare("SELECT id FROM companies").all() as { id: string }[]).filter((c) => !ids.has(c.id));
    if (kept.length >= (kept.length + gone.length) * 0.8) for (const { id: c } of gone) {
      const used = db.prepare("SELECT 1 FROM applications WHERE company_id=? AND (status<>'Not contacted' OR favorite=1 OR notes<>'' OR follow_up_at IS NOT NULL) UNION SELECT 1 FROM messages WHERE company_id=? AND origin='user'").get(c, c);
      if (used) db.prepare("UPDATE opportunities SET active=0 WHERE company_id=?").run(c);
      else { for (const t of ["companies WHERE id", "applications WHERE company_id", "messages WHERE company_id"]) db.prepare(`DELETE FROM ${t}=?`).run(c); stats.removed++; }
    } else console.log(`  ${gone.length} known companies were not found this time; kept, because the run looks incomplete`);
    const insD = db.prepare("INSERT OR IGNORE INTO duplicate_reviews (a,b,reason) VALUES (?,?,?)");
    for (const p of similarPairs(kept)) insD.run(p.a, p.b, p.reason);
    // Hand-written messages are refreshed, but a version the user saved is never replaced.
    const insM = db.prepare("INSERT INTO messages (company_id,type,lang,subject,body,origin,updated_at) VALUES (?,?,?,?,?,'written',?) ON CONFLICT DO UPDATE SET subject=excluded.subject, body=excluded.body, updated_at=excluded.updated_at WHERE messages.origin<>'user'");
    for (const m of written) if (has.get(m.id)) insM.run(m.id, m.type, m.lang, m.subject, m.body, now); else console.log(`  message without a company: ${m.id}`);
    db.prepare("INSERT INTO pipeline_runs (started_at,finished_at,summary) VALUES (?,?,?)").run(started, now, JSON.stringify(stats));
  });
  db.close();
  return stats;
}
export { boardPage, countryOf, day };
