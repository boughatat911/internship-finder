import { get, getJsonList, getList, pool } from "./http";
import { placeOf, reachable } from "../src/lib/places";
import { any, getProfile } from "../src/lib/profile";
import { countryOf, isRemote } from "./geo";
import { allowed, decode, isInternTitle, isTechTitle, skillsIn, snippet, textOf } from "./text";
import { startMonth } from "../src/lib/scoring";
import { emailKind } from "./enrich";

/** Lists and feeds that surface companies beyond the seed list. */
export type Lead = {
  name: string; domain: string | null; country: string | null; city?: string; remote?: boolean; description?: string; skills: string[]; size?: number | null; via: string; sourceUrl: string; snippet: string;
  opps: { title: string; url: string; location: string; country: string | null; remote: boolean; posted: string | null; text: string; start?: string }[];
  contacts: { name?: string; title?: string; email?: string; linkedin?: string; kind: "recruiting" | "general" | "person?" | "person"; source: string; snippet: string }[];
};
export const clean = (s: string) => decode(s.replace(/<[^>]+>/g, " ")).replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();

/* ---------- Hacker News "Who is hiring?" : employers posting about themselves ---------- */
const AGG = /ashbyhq|greenhouse|lever\.co|workable|ycombinator|github\.com|linkedin|notion\.(so|site)|google|twitter|x\.com|bamboohr|breezy|youtube|apple\.com|medium|techcrunch|wellfound|rippling|gem\.com|dover|calendly|recruitee|smartrecruiters|teamtailor|personio|wikipedia|arxiv|news\.|bit\.ly|forms\.|typeform|airtable|pinpoint|join\.com/i;
export const rootDomain = (h: string) => { const p = h.replace(/^www\./, "").toLowerCase().split("."); return /^(co|com|org|net|ac)$/.test(p.at(-2) ?? "") && p.length > 2 ? p.slice(-3).join(".") : p.slice(-2).join("."); };
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
export function sameName(name: string, domain: string): boolean {
  const n = slug(name), d = slug(domain.split(".")[0]);
  return n.length > 1 && d.length > 1 && (n.includes(d) || d.includes(n) || (n.length > 4 && d.startsWith(n.slice(0, 5))) || slug(domain) === n);
}
/** An address in a hiring post is where the employer wants applications; short first names are people. */
const hnKind = (e: string) => { const k = emailKind(e), l = e.split("@")[0]; return k === "general" ? "recruiting" as const : k === "person?" && /engineer|business|intern|dev|tech|ops|work|apply|hire|cv|^hn|yc/i.test(l) ? "recruiting" as const : k; };
export function parseHn(html: string, id: number, created: string): Lead | null {
  const text = textOf(html);
  const head = textOf(html.split(/<p>/i)[0]);
  const parts = head.split("|").map((s) => s.trim());
  if (parts.length < 3) return null;
  const name = parts[0].replace(/\(.*?\)/g, "").replace(/https?:\S+/g, "").replace(/\s[-–—:].*$/, "").trim();
  if (!name || name.length > 45 || /hiring|remote|engineer|seeking|looking for|freelanc/i.test(name)) return null;
  const urls = [...html.matchAll(/href="([^"]+)"/g)].flatMap((m) => { try { return [new URL(decode(m[1]))]; } catch { return []; } }).filter((u) => !AGG.test(u.host));
  const emails = [...new Set(text.match(/[a-z0-9][\w.+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,10}\b/gi) ?? [])].map((e) => e.toLowerCase()).filter((e) => !/example|news\.yc/.test(e));
  const domain = urls[0] ? rootDomain(urls[0].host) : emails[0] && !/gmail|proton|outlook/.test(emails[0]) ? rootDomain(emails[0].split("@")[1]) : null;
  if (!domain || !sameName(name, domain)) return null; // the first link in a post is not always the employer's site
  const src = `https://news.ycombinator.com/item?id=${id}`;
  return {
    name, domain, country: countryOf(parts.slice(1).join(" | ")), remote: /remote/i.test(head), skills: skillsIn(text), via: "Hacker News: Who is hiring?", sourceUrl: src, snippet: head.slice(0, 220),
    description: text.slice(head.length, head.length + 260).trim(),
    opps: /\bintern(s|ships?)?\b/i.test(head) ? [{ title: parts.find((p) => /intern/i.test(p))!.slice(0, 120), url: src, location: parts.slice(1).join(" | ").slice(0, 120), country: countryOf(head), remote: isRemote(head) && !/on-?site|hybrid/i.test(head), posted: created.slice(0, 10), text }] : [],
    contacts: emails.slice(0, 2).map((e) => ({ email: e, kind: hnKind(e), source: src, snippet: snippet(text, text.toLowerCase().indexOf(e), e.length, 80) })),
  };
}
export async function hackerNews(months = 3): Promise<Lead[]> {
  const s = await getJsonList<{ hits: { title: string; objectID: string }[] }>("https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=12", { maxAgeH: 24, timeout: 20000 });
  const threads = s.hits.filter((h) => /who is hiring/i.test(h.title)).slice(0, months);
  const all = (await Promise.all(threads.map((t) => getJsonList<{ children: { id: number; text: string | null; created_at: string }[] }>(`https://hn.algolia.com/api/v1/items/${t.objectID}`, { maxAgeH: 24, timeout: 40000 })))).flatMap((t) => t.children ?? []);
  const seen = new Map<string, Lead>();
  for (const c of all) { const l = c.text ? parseHn(c.text, c.id, c.created_at) : null; if (l && !seen.has(l.domain!)) seen.set(l.domain!, l); }
  const me = getProfile(), american = placeOf("United States", me).visa === "none";
  return [...seen.values()].filter((l) => {
    if (!allowed(l.snippet) && /commission|business develop|\bsales\b|marketing|account exec|recruiter/i.test(l.snippet) && !/engineer|software|full-?stack|back-?end|devops|intern\b/i.test(l.snippet)) return false; // not a technical post
    const usOnly = /us[- ]only|remote \((us|usa|u\.s\.)|remote us\b|us citizen|only us/i.test(l.snippet);
    const reach = l.remote || reachable(l.country, me);
    return l.opps.length > 0 || (reach && (american || !usOnly) && l.contacts.length > 0 && l.skills.some((k) => me.skills.key.includes(k)));
  });
}

/* ---------- Community list of EMEA internships (links go to the employers) ---------- */
export const DOMAINS: Record<string, string> = Object.fromEntries(`Netatmo=netatmo.com|Inbolt=inbolt.com|Snowflake=snowflake.com|Cognex=cognex.com|eBay=ebayinc.com|Accenture=accenture.com|Hitachi=hitachi.com|Cisco=cisco.com|Airbus=airbus.com|Superhuman=superhuman.com|Amazon=amazon.jobs|Rivian=rivian.com|Microsoft=microsoft.com|Thales=thalesgroup.com|Motorola Solutions=motorolasolutions.com|Intel=intel.com|Dow Jones=dowjones.com|Damen Shiprepair Harlingen=damen.com|Asana=asana.com|Murex=murex.com|Sia=sia-partners.com|HyLight=hylight.aero|Hewlett Packard Enterprise=hpe.com|Graphcore=graphcore.ai|NVIDIA=nvidia.com|Cadence=cadence.com|Silicon Labs=silabs.com|Arago=arago.inc|AEM=aem.eco|Apple=apple.com|Sanovio=sanovio.com|SQLI=sqli.com|Visa=visa.com|Criteo=criteo.com|Analog Devices=analog.com|Marvell=marvell.com|Amadeus=amadeus.com|Pernod Ricard=pernod-ricard.com|Viridien=viridiengroup.com|Agile Robots=agile-robots.com|NXP Semiconductors=nxp.com|Squarepoint Capital=squarepoint-capital.com|Cloudflare=cloudflare.com|Cerved=cerved.com|Pinterest=pinterestcareers.com|Databricks=databricks.com|Logitech=logitech.com|Datadog=datadoghq.com|Stripe=stripe.com|Virtu Financial=virtu.com|Palantir=palantir.com|DRW=drw.com|Nexthink=nexthink.com|MongoDB=mongodb.com|Versigent=versigent.com|Qover=qover.com|Uncountable=uncountable.com|Arm=arm.com|Bloomberg=bloomberg.com|Figma=figma.com|Wayve=wayve.ai|G-Research=gresearch.com|Jane Street=janestreet.com|IMC=imc.com|Optiver=optiver.com|Susquehanna=sig.com|Roku=roku.com|Barclays=barclays.com|Speechmatics=speechmatics.com|Helsing=helsing.ai|Google=google.com|Meta=meta.com|ByteDance=bytedance.com|TikTok=tiktok.com|Schneider Electric=se.com|Siemens=siemens.com|Bosch=bosch.com|SAP=sap.com|Red Hat=redhat.com|IBM=ibm.com|Oracle=oracle.com|Ericsson=ericsson.com|Nokia=nokia.com|Synopsys=synopsys.com|STMicroelectronics=st.com|Doctolib=doctolib.fr|Mistral AI=mistral.ai|Scandit=scandit.com|ABB=abb.com|Spotify=spotify.com|Palo Alto Networks=paloaltonetworks.com|Trail of Bits=trailofbits.com|Waabi=waabi.ai|XTX Markets=xtxmarkets.com|Quantinuum=quantinuum.com|Snap=snap.com|Roblox=roblox.com|Revolut=revolut.com|Monzo=monzo.com|Tower Research Capital=tower-research.com|Marshall Wace=mwam.com|Citadel Securities=citadelsecurities.com|Expedia=expediagroup.com|Expedia Group=expediagroup.com|Garmin=garmin.com|Infineon=infineon.com|ASML=asml.com|Philips=philips.com|Booking.com=booking.com|Adyen=adyen.com|Celonis=celonis.com|Trade Republic=traderepublic.com|Wavestone=wavestone.com`.split("|").map((x) => x.split("=") as [string, string]));
export function parseList(md: string): { company: string; role: string; loc: string; url: string }[] {
  return [...md.matchAll(/^\| \*\*(.+?)\*\* \| (.+?) \| (.+?) \| \[Apply\]\((.+?)\) \|/gm)].map((m) => ({ company: clean(m[1]), role: clean(m[2]), loc: clean(m[3]), url: decode(m[4]) }));
}
/** The list groups nearby cities; the employer URL often names the real one. */
const CITY: [RegExp, string][] = [[/Krakow/i, "Kraków, Poland"], [/Gdansk/i, "Gdańsk, Poland"], [/\/Nice\//i, "Nice, France"], [/Gr.?noble/i, "Grenoble, France"], [/Rennes/i, "Rennes, France"], [/Massy/i, "Massy, France"], [/Pavia/i, "Pavia, Italy"], [/Mannheim/i, "Mannheim, Germany"], [/Aachen/i, "Aachen, Germany"], [/Gratkorn/i, "Gratkorn, Austria"], [/Gorinche/i, "Gorinchem, Netherlands"], [/Ei(nd)?hoven/i, "Eindhoven, Netherlands"], [/Bolzano/i, "Bolzano, Italy"]];
export async function emeaList(): Promise<Lead[]> {
  const url = "https://github.com/ademismkv/Internships-in-APAC-EMEA-2027";
  const md = await getList("https://raw.githubusercontent.com/ademismkv/Internships-in-APAC-EMEA-2027/main/README.md", { maxAgeH: 24, timeout: 40000 });
  const me = getProfile(), by = new Map<string, Lead>();
  for (const r of parseList(md)) {
    const location = CITY.find(([re]) => re.test(r.url))?.[1] ?? r.loc;
    const country = countryOf(location);
    if (!reachable(country, me) && !isRemote(location)) continue;
    if (!isTechTitle(r.role) || (!allowed(r.role) && /analyst|phd|\bhpi\b|machine learning|data scien|specialist|consult|strategist|marketing/i.test(r.role)) || !DOMAINS[r.company]) continue;
    const l = by.get(r.company) ?? { name: r.company, domain: DOMAINS[r.company], country, skills: [], via: "EMEA internship list (GitHub)", sourceUrl: url, snippet: `${r.company} | ${r.role} | ${r.loc}`, opps: [], contacts: [] };
    if (l.opps.length < 5 && !l.opps.some((o) => o.title === r.role)) l.opps.push({ title: r.role, url: r.url, location, country, remote: isRemote(location), posted: null, text: r.role });
    l.skills = [...new Set([...l.skills, ...skillsIn(r.role)])];
    by.set(r.company, l);
  }
  return [...by.values()];
}

/* ---------- Y Combinator: startups that say they are hiring ---------- */
type Founder = { full_name?: string; title?: string; linkedin_url?: string; is_active?: boolean };
export function founders(html: string): Founder[] {
  const i = html.indexOf('"founders":[');
  if (i < 0) return [];
  let depth = 0, str = false;
  const from = i + 11;
  for (let k = from; k < html.length; k++) {
    const ch = html[k];
    if (str) { if (ch === "\\") k++; else if (ch === '"') str = false; continue; }
    if (ch === '"') str = true;
    else if (ch === "[") depth++;
    else if (ch === "]" && --depth === 0) { try { return JSON.parse(html.slice(from, k + 1)); } catch { return []; } }
  }
  return [];
}
type Yc = { name: string; website: string; all_locations: string; one_liner: string; long_description: string; team_size: number | null; tags: string[]; regions: string[]; url: string; slug: string; status: string };
export async function yCombinator(max = 70): Promise<Lead[]> {
  const j = await getJsonList<Yc[]>("https://yc-oss.github.io/api/companies/hiring.json", { maxAgeH: 72, timeout: 40000 });
  const { best, good, regions } = getProfile().startups, B = any(best), G = any(good), R = any(regions);
  const tech = /developer tools|infrastructure|devops|open source|api|saas|b2b|fintech|e-commerce|retail|payments|security|cloud|robotics|hardware|web dev/i;
  const scored = j.filter((c) => c.website && c.team_size && c.team_size >= 3 && c.team_size <= 250 && c.status === "Active").map((c) => {
    const r = c.regions.join(" "), t = c.tags.join(" ");
    const score = (/Fully Remote/.test(r) ? 4 : /Remote/.test(r) ? 2 : 0) + (R.test(r) ? 4 : 0) + (B.test(t) ? 2 : 0) + (G.test(t) ? 1 : 0) + (tech.test(t) || B.test(t) ? 1 : 0);
    return { c, score };
  }).filter((x) => x.score >= 5).sort((a, b) => b.score - a.score || (a.c.team_size! - b.c.team_size!)).slice(0, max);
  return pool(scored, 6, async ({ c }) => {
    const page = await get(c.url, { maxAgeH: 24 * 14 });
    const contacts: Lead["contacts"] = [];
    // YC publishes founders (name, title, LinkedIn) as page data on each company's profile.
    for (const f of founders(decode(page.body))) if (f.is_active !== false && f.full_name && contacts.length < 3) {
      const li = /^https?:\/\/([a-z]+\.)?linkedin\.com\/in\//.test(f.linkedin_url ?? "") ? f.linkedin_url!.split("?")[0] : undefined;
      contacts.push({ name: f.full_name, title: f.title || "Founder", linkedin: li, kind: "person", source: c.url, snippet: `${f.full_name}, ${f.title || "Founder"} (Y Combinator company profile)` });
    }
    return { name: c.name, domain: rootDomain(new URL(c.website).host), country: countryOf(c.all_locations), city: c.all_locations?.split(";")[0], remote: c.regions.some((r) => /Fully Remote|^Remote$/.test(r)), description: c.one_liner, skills: skillsIn(c.long_description ?? ""), size: c.team_size, via: "Y Combinator directory", sourceUrl: c.url, snippet: c.one_liner, opps: [], contacts };
  });
}

/* ---------- SimplifyJobs: mostly US internships; only starts and fields that fit the profile ---------- */
export async function simplify(max = 30): Promise<Lead[]> {
  type S = { company_name: string; title: string; active: boolean; terms: string[]; url: string; locations: string[]; company_url: string; date_posted: number; sponsorship: string; category: string; degrees?: string[] };
  const j = await getJsonList<S[]>("https://raw.githubusercontent.com/SimplifyJobs/Summer2027-Internships/dev/.github/scripts/listings.json", { maxAgeH: 24, timeout: 60000 });
  const me = getProfile(), { from, by: until } = me.availability, F = any(me.roles.focus), K = any(me.roles.simplifyCategories), local = placeOf("United States", me).visa === "none";
  const recent = Date.now() / 1000 - 75 * 86400;
  const by = new Map<string, Lead>();
  for (const x of j.filter((x) => x.active && x.date_posted > recent && K.test(x.category) && isInternTitle(x.title) && isTechTitle(x.title) && (local || !/Citizenship|Does Not Offer/.test(x.sponsorship)) && !(me.school.finalYear ? /phd|mba/i : /phd|master|mba/i).test(x.title)).sort((a, b) => b.date_posted - a.date_posted)) {
    const loc = x.locations.join("; ");
    const sooner = x.terms?.some((t) => { const m = startMonth(t, me); return !!m && m >= from && m <= until; });
    const fit = F.test(x.title);
    if (!((sooner && fit) || (isRemote(loc) && fit))) continue;
    if (by.has(x.company_name)) continue;
    by.set(x.company_name, { name: x.company_name, domain: DOMAINS[x.company_name] ?? null, country: countryOf(loc) ?? "United States", remote: isRemote(loc), skills: skillsIn(x.title), via: "SimplifyJobs internship list", sourceUrl: "https://github.com/SimplifyJobs/Summer2027-Internships", snippet: `${x.company_name} | ${x.title} | ${loc}`.slice(0, 220), opps: [{ title: x.title, url: x.url.replace(/[?&]utm_source=[^&]*(&ref=[^&]*)?/, ""), location: loc, country: countryOf(loc) ?? "United States", remote: isRemote(loc), posted: new Date(x.date_posted * 1000).toISOString().slice(0, 10), text: x.title, start: x.terms.join(", ") }], contacts: [] });
    if (by.size >= max) break;
  }
  return [...by.values()];
}
