import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { profileFile } from "../src/lib/profile";
import { boardPage, readBoard, type Ats, type Job } from "./boards";
import { enrich, type SiteInfo } from "./enrich";
import { pool } from "./http";
import { isInternTitle, isJuniorTitle, isTechTitle, skillsIn } from "./text";

export type Found = { name: string; domain: string; country: string; site: SiteInfo; board: { ats: Ats; slug: string; url: string; confirmed: boolean; jobs: number; techJobs: number; skills: string[]; countries: string[]; remoteTech: number } | null; jobs: Job[] };
/** The shared list, then the companies added for this profile in profile/companies.txt. */
export const seeds = () => ["pipeline/seeds/companies.txt", profileFile("companies.txt")].filter((f) => existsSync(f)).flatMap((f) => readFileSync(f, "utf8").split("\n")).filter((l) => l && l[0] !== "#").map((l) => { const [name, domain, country, s] = l.split("|"); return { name, domain, country, slugs: s ? s.split(",") : [] }; }).filter((c, i, all) => c.domain && all.findIndex((x) => x.domain === c.domain) === i);
const ALL: Ats[] = ["greenhouse", "ashby", "lever", "lever-eu", "smartrecruiters", "recruitee"];

export async function discover(list = seeds()): Promise<Found[]> {
  let done = 0;
  return pool(list, 28, async (c) => {
    const site = await enrich(c.domain);
    // Boards linked from the company's own site first, then names worth trying.
    const tries = [...site.boards.map((b) => ({ ...b, confirmed: true })), ...ALL.flatMap((ats) => c.slugs.map((slug) => ({ ats, slug, confirmed: false })))];
    let best: Found["board"] = null, jobs: Job[] = [];
    for (const t of tries) {
      const r = await readBoard(t.ats, t.slug);
      if (!r || !r.length || r.length <= (best?.jobs ?? 0)) continue;
      const tech = r.filter((j) => isTechTitle(j.title));
      const count = new Map<string, number>();
      for (const j of tech) for (const s of skillsIn(j.text)) count.set(s, (count.get(s) ?? 0) + 1);
      best = { ats: t.ats, slug: t.slug, url: boardPage[t.ats](t.slug), confirmed: t.confirmed, jobs: r.length, techJobs: tech.length, skills: [...count].filter(([, n]) => n >= Math.max(1, tech.length * 0.08)).sort((a, b) => b[1] - a[1]).map(([s]) => s), countries: [...new Set(r.map((j) => j.country).filter((x): x is string => !!x))], remoteTech: tech.filter((j) => j.remote).length };
      jobs = r.filter((j) => (isInternTitle(j.title) || isJuniorTitle(j.title) || /intern|stage|praktik|werkstud/i.test(j.employment ?? "")) && isTechTitle(j.title));
      if (t.confirmed) break;
    }
    if (++done % 40 === 0) console.log(`  ${done}/${list.length} companies read`);
    return { name: c.name, domain: c.domain, country: c.country, site, board: best, jobs };
  });
}
if (process.argv[1]?.endsWith("discover.ts")) {
  const t = Date.now();
  const r = await discover();
  writeFileSync("data/found.json", JSON.stringify(r));
  console.log(`${r.length} companies, ${r.filter((x) => x.site.reachable).length} sites read, ${r.filter((x) => x.board).length} boards, ${r.reduce((a, x) => a + x.jobs.length, 0)} internship/junior tech roles, ${Math.round((Date.now() - t) / 1000)}s`);
}
