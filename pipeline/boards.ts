import { getJson } from "./http";
import { getProfile } from "../src/lib/profile";
import { codeOf, countryFromCode, countryOf, isRemote } from "./geo";
import { textOf } from "./text";

/** Readers for employers' own public job boards. */
export type Job = { title: string; url: string; location: string; country: string | null; remote: boolean; text: string; employment: string; posted: string | null };
export type Ats = "greenhouse" | "lever" | "lever-eu" | "ashby" | "smartrecruiters" | "recruitee";
type J = Record<string, any>; // third-party payloads; every field is read defensively
const d = (x: unknown) => { const t = new Date(x as string); return x && !isNaN(+t) ? t.toISOString().slice(0, 10) : null; };
const mk = (title: string, url: string, location: string, text: string, o: Partial<Job> = {}): Job => ({
  title: (title ?? "").trim(), url, location, text, country: o.country ?? countryOf(location), remote: o.remote ?? isRemote(location + " " + title), employment: o.employment ?? "", posted: o.posted ?? null,
});

export const parsers: Record<Ats, (j: J) => Job[]> = {
  greenhouse: (j) => (j.jobs ?? []).map((x: J) => mk(x.title, x.absolute_url, x.location?.name ?? "", textOf(textOf(x.content ?? "")), { posted: d(x.first_published ?? x.updated_at) })),
  lever: (j) => (Array.isArray(j) ? j : []).map((x: J) => mk(x.text, x.hostedUrl, (x.categories?.allLocations ?? [x.categories?.location]).filter(Boolean).join("; "),
    [x.descriptionPlain, ...(x.lists ?? []).map((l: J) => l.text + " " + textOf(l.content ?? "")), x.additionalPlain].join(" "), { country: countryFromCode(x.country) ?? undefined, remote: x.workplaceType === "remote", employment: x.categories?.commitment, posted: d(x.createdAt) })),
  "lever-eu": (j) => parsers.lever(j),
  ashby: (j) => (j.jobs ?? []).map((x: J) => mk(x.title, x.jobUrl, [x.location, ...(x.secondaryLocations ?? []).map((l: J) => l.location)].filter(Boolean).join("; "), x.descriptionPlain ?? "", { remote: !!x.isRemote, employment: x.employmentType, posted: d(x.publishedAt), country: countryOf(x.address?.postalAddress?.addressCountry) ?? undefined })),
  smartrecruiters: (j) => (j.content ?? []).map((x: J) => mk(x.name, `https://jobs.smartrecruiters.com/${x.company?.identifier}/${x.id}`, [x.location?.city, countryFromCode(x.location?.country) ?? x.location?.country].filter(Boolean).join(", "), "", { country: countryFromCode(x.location?.country), remote: !!x.location?.remote, employment: x.typeOfEmployment?.label, posted: d(x.releasedDate) })),
  recruitee: (j) => (j.offers ?? []).map((x: J) => mk(x.title, x.careers_url, x.location ?? x.city ?? "", textOf((x.description ?? "") + " " + (x.requirements ?? "")), { country: countryFromCode(x.country_code), remote: !!x.remote, employment: x.employment_type_code, posted: d(x.created_at) })),
};
const urls: Record<Ats, (s: string) => string[]> = {
  greenhouse: (s) => [`https://boards-api.greenhouse.io/v1/boards/${s}/jobs?content=true`],
  lever: (s) => [`https://api.lever.co/v0/postings/${s}?mode=json`],
  "lever-eu": (s) => [`https://api.eu.lever.co/v0/postings/${s}?mode=json`],
  ashby: (s) => [`https://api.ashbyhq.com/posting-api/job-board/${s}`],
  smartrecruiters: (s) => ["intern", "stage", "stagiaire", "PFE", "junior"].map((q) => `https://api.smartrecruiters.com/v1/companies/${s}/postings?limit=100&q=${q}`),
  recruitee: (s) => [`https://${s.toLowerCase()}.recruitee.com/api/offers/`],
};
export const boardPage: Record<Ats, (s: string) => string> = {
  greenhouse: (s) => `https://job-boards.greenhouse.io/${s}`, lever: (s) => `https://jobs.lever.co/${s}`, "lever-eu": (s) => `https://jobs.eu.lever.co/${s}`,
  ashby: (s) => `https://jobs.ashbyhq.com/${s}`, smartrecruiters: (s) => `https://careers.smartrecruiters.com/${s}`, recruitee: (s) => `https://${s.toLowerCase()}.recruitee.com`,
};
export async function readBoard(ats: Ats, slug: string): Promise<Job[] | null> {
  const seen = new Map<string, Job>();
  let ok = false;
  let list = urls[ats](slug);
  if (ats === "smartrecruiters") {
    // One cheap request tells whether the board exists and whether it fits on one page.
    const all = `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100`;
    const home = codeOf(getProfile().location.home);
    const first = await getJson<J>(all, { maxAgeH: 24 });
    if (!first?.totalFound) return null;
    list = first.totalFound <= 100 ? [all] : [all, ...(home ? [`${all}&country=${home.toLowerCase()}`] : []), ...list];
  }
  for (const u of list) {
    const j = await getJson<J>(u, { maxAgeH: 24, timeout: 25000 });
    if (!j) { if (ats !== "smartrecruiters") return null; continue; }
    ok = true;
    for (const x of parsers[ats](j)) if (x.title && x.url) seen.set(x.url, x);
  }
  return ok && (seen.size || ats !== "smartrecruiters") ? [...seen.values()] : null;
}
/** Board links found in a company's own pages: the strongest proof that a board belongs to it. */
export function boardLinks(html: string): { ats: Ats; slug: string }[] {
  const out = new Map<string, { ats: Ats; slug: string }>();
  const add = (ats: Ats, slug: string) => { if (!["embed", "v1", "api", "js", "www", "job-board"].includes(slug.toLowerCase())) out.set(ats + slug, { ats, slug }); };
  for (const m of html.matchAll(/greenhouse\.io\/(?:embed\/job_board(?:\/js)?\?for=|v1\/boards\/)?([\w-]+)/gi)) add("greenhouse", m[1]);
  for (const m of html.matchAll(/jobs\.(eu\.)?lever\.co\/([\w-]+)/gi)) add(m[1] ? "lever-eu" : "lever", m[2]);
  for (const m of html.matchAll(/jobs\.ashbyhq\.com\/([\w.%-]+)/gi)) add("ashby", m[1]);
  for (const m of html.matchAll(/(?:careers|jobs)\.smartrecruiters\.com\/([\w-]+)/gi)) add("smartrecruiters", m[1]);
  for (const m of html.matchAll(/([\w-]+)\.recruitee\.com/gi)) add("recruitee", m[1]);
  return [...out.values()];
}

/** SmartRecruiters lists omit the description; fetch it for the few roles worth keeping. */
export async function jobText(job: Job): Promise<string> {
  const m = job.url.match(/^https:\/\/jobs\.smartrecruiters\.com\/([^/]+)\/(\d+)/);
  if (job.text || !m) return job.text;
  const j = await getJson<J>(`https://api.smartrecruiters.com/v1/companies/${m[1]}/postings/${m[2]}`, { maxAgeH: 24 * 7 });
  const s = j?.jobAd?.sections ?? {};
  return textOf([s.jobDescription?.text, s.qualifications?.text, s.additionalInformation?.text].filter(Boolean).join(" "));
}
