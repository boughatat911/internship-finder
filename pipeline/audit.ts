import { openDb } from "../src/lib/db/index";
/** npm run audit: rules every record must satisfy. Reads the database only. */
const db = openDb(process.argv[2]);
const bad = (label: string, sql: string) => ({ label, rows: db.prepare(sql).all() as Record<string, unknown>[] });
const checks = [
  bad("Email without a source page", "SELECT email FROM contacts WHERE email IS NOT NULL AND source_url NOT LIKE 'http%'"),
  bad("Malformed email", "SELECT email FROM contacts WHERE email IS NOT NULL AND (email NOT LIKE '%_@_%.__%' OR email LIKE '% %' OR email GLOB '*[^a-z0-9._%+@-]*')"),
  bad("Verified email missing from its source text", "SELECT email, source_url FROM contacts WHERE email IS NOT NULL AND verification<>'unverified' AND (snippet IS NULL OR instr(lower(snippet), email)=0)"),
  bad("Verified person missing from the source text", "SELECT name, source_url FROM contacts WHERE name IS NOT NULL AND source_url NOT LIKE '%ycombinator%' AND verification<>'unverified' AND instr(lower(snippet), lower(substr(name,1,instr(name||' ',' ')-1)))=0"),
  bad("Record without a verification date", "SELECT id FROM companies WHERE last_verified IS NULL UNION ALL SELECT id FROM contacts WHERE last_verified IS NULL UNION ALL SELECT id FROM opportunities WHERE last_verified IS NULL"),
  bad("Two companies with the same domain", "SELECT domain FROM companies WHERE domain IS NOT NULL GROUP BY lower(domain) HAVING count(*)>1"),
  bad("Same address listed twice for a company", "SELECT company_id, email FROM contacts WHERE email IS NOT NULL GROUP BY 1,2 HAVING count(*)>1"),
  bad("Company without a source", "SELECT name FROM companies c WHERE NOT EXISTS (SELECT 1 FROM sources s WHERE s.company_id=c.id) AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.company_id=c.id AND a.notes<>'')"),
  bad("Role without a link or source", "SELECT title FROM opportunities WHERE url NOT LIKE 'http%' OR source_url NOT LIKE 'http%'"),
  bad("Score outside 0–100", "SELECT name, score FROM companies WHERE score NOT BETWEEN 0 AND 100"),
];
const urls = db.prepare("SELECT website u FROM companies UNION SELECT careers_url FROM companies UNION SELECT linkedin_url FROM companies UNION SELECT url FROM opportunities UNION SELECT source_url FROM opportunities UNION SELECT source_url FROM contacts UNION SELECT linkedin_url FROM contacts UNION SELECT url FROM sources").all() as { u: string | null }[];
checks.push({ label: "Invalid URL", rows: urls.filter((x) => x.u && !URL.canParse(x.u)) });
let failed = 0;
for (const c of checks) { console.log(`${c.rows.length ? "✗" : "✓"} ${c.label}${c.rows.length ? `: ${c.rows.length} ${JSON.stringify(c.rows.slice(0, 5))}` : ""}`); failed += c.rows.length ? 1 : 0; }
const n = (t: string) => (db.prepare(`SELECT count(*) n FROM ${t}`).get() as { n: number }).n;
console.log(`\n${n("companies")} companies, ${n("opportunities")} roles, ${n("contacts")} contacts, ${n("contacts WHERE email IS NOT NULL")} emails, ${urls.length - 1} distinct links`);
process.exitCode = failed ? 1 : 0;
