import { get, type Page } from "./http";
import { boardLinks, type Ats } from "./boards";
import { decode, skillsIn, snippet, textOf } from "./text";

/** Reads a few pages of a company's own website. Records only what those pages publish. */
export type Email = { email: string; kind: "recruiting" | "general" | "person?"; source: string; snippet: string; fetchedAt: string };
export type SiteInfo = {
  domain: string; website: string | null; reachable: boolean; error?: string; title: string; description: string; software: boolean; careersUrl: string | null; linkedin: string | null;
  emails: Email[]; boards: { ats: Ats; slug: string }[]; skills: string[]; internSnippet: string | null; internSource: string | null; spontaneous: { url: string; snippet: string } | null; checkedAt: string; pages: string[];
};
const CAREER = /career|carri[eè]re|jobs?\b|join[-_ ]?us|joinus|recrut|rejoi(ndre|gnez)|karriere|work[-_ ]with[-_ ]us|hiring|talent|stage|intern(?!ation|et)|emploi|nous-rejoindre/i;
const CONTACT = /contact|about|a-propos|qui-sommes|team|equipe|[ée]quipe|impressum|company/i;
const SKIP = /privacy|dpo|gdpr|rgpd|abuse|security@|press|presse|media@|support|help|billing|invoice|factur|legal|investor|noreply|no-reply|sales|partner|unsubscribe|compliance|example|sentry|wixpress|domain|webmaster|accessib|ethic|whistle|complain|reclam|affiliat|feedback|marketing|commercial|dataprotect@|datenschutz|copyright|dmca|accommodation|csirt|\bpr@|prteam|servicedesk|tickets|^sav@|\.svc@|arinfo|analysts@|outreach|events@|esg@|website@|jira@|vente@|qualite@|formation@|lehrling/i;
const RECRUIT = /^(jobs?|careers?|career|recrut\w*|recruit\w*|rh|hr|drh|talents?|stages?|stagiaires?|people|hiring|join\w*|work|apply|candidat\w*|cv|emploi|karriere|bewerbung\w*|internships?|team|trainees?|employerbranding|\w*recruit\w*|[\w.]*talentacquisition|[\w.]+\.hr|intern-\w+)([._-]|$)/i;
const GENERAL = /^(contact|info|infos|hello|hi|hey|bonjour|office|team|mail|accueil|maroc|morocco|casablanca|rabat|paris|hola|ciao|welcome|ask|general|enquir\w*|inquir\w*|founders?)([._-]|$)/i;

export function emailsIn(html: string, domain: string): { email: string; at: number; text: string }[] {
  const base = domain.split(".").slice(-2, -1)[0];
  const text = textOf(html.replace(/<a\b[^>]*href=["']mailto:([^"'?]+)[^>]*>/gi, " $1 "));
  const out = new Map<string, { email: string; at: number; text: string }>();
  for (const m of text.matchAll(/[a-z0-9][\w.+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,12}\b/gi)) {
    const e = decode(m[0]).toLowerCase();
    const host = e.split("@")[1];
    if (SKIP.test(e) || /\.(png|jpe?g|svg|webp|gif)$/.test(e)) continue;
    if (/[\p{L}\p{N}\u00ad]/u.test(text[m.index! - 1] ?? " ")) continue; // the match starts mid-word: a cut-off address
    if (host !== domain && !host.endsWith("." + domain) && !(base.length > 3 && host.split(".").includes(base))) continue;
    if (!out.has(e)) out.set(e, { email: e, at: m.index!, text });
  }
  return [...out.values()];
}
export const emailKind = (e: string): Email["kind"] => { const l = e.split("@")[0]; return RECRUIT.test(l) ? "recruiting" : GENERAL.test(l) ? "general" : "person?"; };

export async function enrich(domain: string, extra: string[] = []): Promise<SiteInfo> {
  const info: SiteInfo = { domain, website: null, reachable: false, title: "", description: "", software: false, careersUrl: null, linkedin: null, emails: [], boards: [], skills: [], internSnippet: null, internSource: null, spontaneous: null, checkedAt: new Date().toISOString(), pages: [] };
  let home = await get(`https://${domain}/`);
  if (home.status !== 200) { const w = await get(`https://www.${domain}/`); if (w.status === 200) home = w; }
  if (home.status !== 200) { info.error = home.error ?? `HTTP ${home.status}`; return info; }
  info.reachable = true;
  info.website = new URL(home.url).origin;
  const meta = (n: string) => { const t = home.body.match(new RegExp(`<meta[^>]+(?:name|property)=["']${n}["'][^>]*>`, "i"))?.[0]; return decode(t?.match(/content=(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(Boolean) ?? "").trim(); };
  info.title = decode(home.body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
  info.description = (meta("description") || meta("og:description")).slice(0, 320);

  const root = domain.split(".").slice(-2).join(".");
  const linksOf = (p: Page) => [...p.body.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].flatMap((m) => {
    try { const u = new URL(decode(m[1]), p.url); return /^https?:$/.test(u.protocol) ? [{ u, label: textOf(m[2]).slice(0, 80) }] : []; } catch { return []; }
  });
  const queue: string[] = [...extra];
  const collect = (p: Page, depth: number) => {
    const ls = linksOf(p);
    for (const { u } of ls) {
      if (/(^|\.)linkedin\.com$/.test(u.host) && /^\/company\//.test(u.pathname) && !info.linkedin) info.linkedin = `https://www.linkedin.com${u.pathname.split("/").slice(0, 3).join("/")}/`;
    }
    const mine = ls.filter(({ u }) => u.host.endsWith(root) && !/\.(pdf|png|jpg|zip|docx?)$/i.test(u.pathname) && u.pathname.length < 90);
    const career = mine.filter(({ u, label }) => CAREER.test(u.pathname) || CAREER.test(u.host.replace(root, "")) || CAREER.test(label)).sort((a, b) => a.u.pathname.length - b.u.pathname.length);
    if (!info.careersUrl && career[0]) info.careersUrl = career[0].u.href.split("?")[0];
    queue.push(...career.slice(0, 3).map((x) => x.u.href), ...(depth ? [] : mine.filter(({ u }) => CONTACT.test(u.pathname)).slice(0, 3).map((x) => x.u.href)));
  };
  const read = (p: Page) => {
    info.pages.push(p.url);
    const t = textOf(p.body);
    for (const x of emailsIn(p.body, domain)) if (!info.emails.some((e) => e.email === x.email)) info.emails.push({ email: x.email, kind: emailKind(x.email), source: p.url, snippet: snippet(x.text, x.at, x.email.length, 70), fetchedAt: p.fetchedAt });
    for (const b of boardLinks(p.body)) if (!info.boards.some((y) => y.ats === b.ats && y.slug === b.slug)) info.boards.push(b);
    info.software ||= /\bsoftware\b|logiciel|\bsaas\b|\bapis?\b|plateforme (digitale|num[ée]rique|web|tech)|digital platform|d[ée]veloppement (web|informatique|d.applications)|cybers[ée]curit|\bcloud\b|fintech|paiement [ée]lectronique|\bstartup\b|application mobile/i.test(t);
    info.skills = [...new Set([...info.skills, ...skillsIn(t)])];
    const i = t.match(/\b(internships?|interns\b|stages? (?:de fin|pfe|d'|et )|stagiaires?|\bPFE\b|working students?|werkstudent)/i);
    if (i && !info.internSnippet) { info.internSnippet = snippet(t, i.index!, i[0].length); info.internSource = p.url; }
    const s = t.match(/candidatures? spontan[ée]es?|spontaneous (?:application|candidature)|open application|speculative application|initiativbewerbung|don.t see (?:a|the|your) (?:\w+ )?(?:role|position|job|fit)|general application/i);
    if (s && !info.spontaneous) info.spontaneous = { url: p.url, snippet: snippet(t, s.index!, s[0].length) };
  };
  collect(home, 0); read(home);
  const seen = new Set([home.url.replace(/\/$/, "")]);
  let n = 0;
  while (queue.length && n < 6) {
    const u = queue.shift()!.replace(/\/$/, "");
    if (seen.has(u)) continue;
    seen.add(u); n++;
    const p = await get(u, { timeout: 12000 });
    if (p.status !== 200) continue;
    collect(p, 1); read(p);
  }
  return info;
}
