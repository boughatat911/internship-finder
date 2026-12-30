import { mkdirSync, writeFileSync } from "node:fs";
import { toCsv, toJson, toXlsx } from "../src/lib/export";
import { bestOf } from "../src/lib/filters";
import { allRows, getMessages } from "../src/lib/queries";
import { groupShortlist } from "../src/lib/shortlist";
/** npm run export: writes the full database and the shortlist to exports/. */
const rows = allRows(), groups = groupShortlist(rows);
mkdirSync("exports", { recursive: true });
writeFileSync("exports/internships.csv", toCsv(rows));
writeFileSync("exports/internships.json", toJson(rows));
writeFileSync("exports/internships.xlsx", await toXlsx(rows));
const esc = (s: string) => s.replace(/([[\]|])/g, "\\$1");
const md = [`# Internship shortlist\n\nGenerated ${new Date().toISOString().slice(0, 10)} from ${rows.length} companies. Scores and sources are explained in the app.\n`];
for (const g of groups) {
  md.push(`## ${g.title}\n\n${g.why}\n`);
  g.rows.forEach((r, i) => {
    const o = bestOf(r), c = r.contacts.find((x) => x.email && x.verification !== "unverified") ?? r.contacts[0], written = getMessages(r.id).length;
    md.push(`${i + 1}. **${r.name}** (${r.score}/100), ${[r.city, r.country].filter(Boolean).join(", ") || "country not found"}`);
    md.push(o ? `   - Role: [${esc(o.title)}](${o.url})${o.verification === "verified" ? "" : `, ${o.verification} source`}${o.deadline ? `, **apply by ${o.deadline}**` : ""}` : `   - No open internship found${r.spontaneous_url ? `; [spontaneous applications accepted](${r.spontaneous_url})` : ""}`);
    md.push(`   - Contact: ${c ? [c.name ?? c.role, c.title, c.email, c.linkedin_url].filter(Boolean).join(", ") : "application page only"}`);
    if (r.score_detail.warnings.length) md.push(`   - Check first: ${r.score_detail.warnings.join("; ")}`);
    if (written) md.push("   - An individual email is ready in the app.");
  });
  md.push("");
}
writeFileSync("exports/shortlist.md", md.join("\n"));
console.log(`exports/: ${rows.length} companies, ${groups.reduce((a, g) => a + g.rows.length, 0)} shortlisted`);
