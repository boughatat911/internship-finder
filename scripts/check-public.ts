import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

/** npm run check:public: stops when a file git would publish holds private data. Run it before every push. */
const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { encoding: "utf8" }).split("\0").filter((f) => f && existsSync(f));
const secrets = new Map<string, string>(); // value to what it is
const add = (v: unknown, what: string) => { if (typeof v === "string" && v.trim().length > 3) secrets.set(v.trim().toLowerCase(), what); };
const json = (f: string) => (existsSync(`profile/${f}`) ? JSON.parse(readFileSync(`profile/${f}`, "utf8")) : null);
const p = json("profile.json");
if (p) {
  add(p.name, "your name"); add(p.firstName, "your first name"); for (const w of p.name.split(/\s+/)) add(w, "your name"); add(p.email, "your email");
  for (const l of p.links ?? []) { const u = new URL(l.url); add(u.pathname === "/" ? u.host : u.host.replace(/^www\./, "") + u.pathname.replace(/\/$/, ""), "your link"); add(u.pathname.split("/").filter(Boolean).at(-1), "your account name"); }
  for (const c of p.cv ?? []) add(c.file, "your CV file"); for (const t of p.tracks ?? []) for (const k of ["proof", "short"]) for (const v of Object.values(t[k])) add(v, "your project text");
}
for (const x of json("people.json") ?? []) { if (/\s/.test(x.name)) add(x.name, "a contact's name"); add(x.email, "a contact's email"); }
for (const m of json("emails.json") ?? []) add(m.subject, "an email subject");
if (existsSync("data/internships.db")) { const db = new DatabaseSync("data/internships.db", { readOnly: true }); for (const c of db.prepare("SELECT name, email FROM contacts").all() as { name: string | null; email: string | null }[]) { if (c.name && /\s/.test(c.name)) add(c.name, "a contact's name"); add(c.email, "a contact's email"); } }
const phone = p?.phone?.replace(/\D/g, "").slice(-8);
const found: string[] = [];
for (const f of files) {
  if (/\.(pdf|docx?|xlsx?|csv|db|sqlite)(-\w+)?$|(^|\/)\.env/i.test(f) || /^(data|exports|backups)\//.test(f) || /^profile\/(?!example\/)/.test(f)) { found.push(`${f}: this file must stay private`); continue; }
  readFileSync(f, "utf8").split("\n").forEach((line, i) => {
    const l = line.toLowerCase(), at = `${f}:${i + 1}`;
    for (const [s, what] of secrets) if (l.includes(s) && !(f === "LICENSE" && what === "your name")) found.push(`${at}: ${what}`);
    if (phone && line.replace(/[\s().-]/g, "").includes(phone)) found.push(`${at}: your phone number`);
    if (f === "package-lock.json") return;
    for (const m of line.matchAll(/[\w.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi)) if (!/@(example\.(com|org)|acme\.com|other\.com|mail\.com)$/i.test(m[0])) found.push(`${at}: email address ${m[0]}`);
    if (/(?<![\w.])(\+\d{2,3}|00\d{2,3})[ .-]?\d(?:[ .-]?\d){7,}/.test(line)) found.push(`${at}: looks like a phone number`);
    if (/\/Users\/\w|\/home\/\w|[A-Z]:\\Users\\/.test(line)) found.push(`${at}: a path from your computer`);
  });
}
if (found.length) { console.error(`Do not publish yet. ${found.length} problem(s):\n  ${[...new Set(found)].join("\n  ")}`); process.exit(1); }
console.log(`${files.length} files checked against ${secrets.size} private values. Nothing private found.`);
