import { mkdirSync, writeFileSync } from "node:fs";
import { getProfile, personal, profileProblem } from "../src/lib/profile";
import { build, save, type Written } from "./build";
import { discover } from "./discover";
import { blockedHosts } from "./http";
import { emeaList, hackerNews, simplify, yCombinator, type Lead } from "./sources";

/** npm run research: discover, enrich, verify, score, import. Cached pages make reruns quick. */
const problem = profileProblem();
if (problem) { console.error(problem); process.exit(1); }
mkdirSync("data", { recursive: true });
const started = new Date().toISOString(), t = Date.now();
const lap = (m: string) => console.log(`[${String(Math.round((Date.now() - t) / 1000)).padStart(3)}s] ${m}`);
lap(`Reading company websites, job boards and lists for ${getProfile().name}`);
const missed: string[] = [];
const list = (n: string, p: Promise<Lead[]>) => p.then((r) => { lap(`${n}: ${r.length} companies`); return r; }, (e: Error) => { missed.push(`${n}: ${e.message}`); return [] as Lead[]; });
// The lists come first: hundreds of website requests at the same time can starve them on a slow connection.
const quick = Promise.all([list("Hacker News", hackerNews()), list("EMEA list", emeaList()), list("SimplifyJobs", simplify())]), yc = list("Y Combinator", yCombinator());
const first = await quick, found = await discover(), lists = [...first, await yc];
writeFileSync("data/found.json", JSON.stringify(found));
lap(`Seed list: ${found.length} companies, ${found.filter((f) => f.board).length} job boards`);
const { kept, dropped, log } = await build(found, lists.flat());
const s = save(kept, started, undefined, personal<Written[]>("emails.json", []));
lap(`Saved ${s.companies} companies (${s.created} new, ${s.removed} removed), ${s.opportunities} roles, ${s.contacts} contacts. ${dropped.length} did not pass the quality gate (data/dropped.txt).`);
if (log.length) console.log("Needs review:\n  " + log.join("\n  "));
if (blockedHosts().length) console.log("Refused automated access, skipped: " + blockedHosts().join(", "));
const silent = found.filter((f) => !f.site.reachable && !f.board).length;
if (silent) console.log(`${silent} company websites could not be read (refused, slow or offline).`);
if (missed.length) { console.error("\nINCOMPLETE: these lists could not be read, so their companies are missing. Run npm run research again later:\n  " + missed.join("\n  ")); process.exitCode = 1; }
