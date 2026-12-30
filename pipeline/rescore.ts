import { openDb, tx } from "../src/lib/db/index";
import { getProfile, personal, profileProblem } from "../src/lib/profile";
import { scoreCompany } from "../src/lib/scoring";
import type { Company, Contact, Opportunity } from "../src/lib/types";
import type { Written } from "./build";

/** npm run rescore: applies a changed profile and new emails to the stored data, without reading the web again. */
const problem = profileProblem();
if (problem) { console.error(problem); process.exit(1); }
const db = openDb(), p = getProfile(), now = new Date().toISOString();
type Raw = Record<string, unknown>;
const all = (sql: string, ...a: string[]) => db.prepare(sql).all(...a) as Raw[];
let changed = 0, emails = 0;
tx(db, () => {
  const up = db.prepare("UPDATE companies SET score=?, score_detail=?, track=? WHERE id=?");
  const companies = all("SELECT * FROM companies");
  for (const c of companies) {
    const id = c.id as string;
    const opps = all("SELECT * FROM opportunities WHERE company_id=?", id).map((o) => ({ ...o, skills: JSON.parse(o.skills as string), warnings: JSON.parse(o.warnings as string) }) as unknown as Opportunity);
    const s = scoreCompany({ ...c, skills: JSON.parse(c.skills as string) } as unknown as Company, opps, all("SELECT * FROM contacts WHERE company_id=?", id) as unknown as Contact[], p);
    if (s.score !== c.score || s.track !== c.track) changed++;
    up.run(s.score, JSON.stringify(s.detail), s.track, id);
  }
  const ids = new Set(companies.map((c) => c.id));
  const ins = db.prepare("INSERT INTO messages (company_id,type,lang,subject,body,origin,updated_at) VALUES (?,?,?,?,?,'written',?) ON CONFLICT DO UPDATE SET subject=excluded.subject, body=excluded.body, updated_at=excluded.updated_at WHERE messages.origin<>'user'");
  for (const m of personal<Written[]>("emails.json", [])) if (ids.has(m.id)) { ins.run(m.id, m.type, m.lang, m.subject, m.body, now); emails++; } else console.log(`  email without a company: ${m.id}`);
});
console.log(`${changed} scores changed. ${emails} individual emails loaded.`);
