import { dictionary, skillsUsed } from "../pipeline/text";
import { cvFor, MESSAGE_TYPES, render, type Lang, type MessageType } from "../src/lib/messages";
import { getProfile, profileDir, profileProblem } from "../src/lib/profile";

/** npm run profile:check: validates the profile and prints every claim the messages can make, for the person to approve. */
const problem = profileProblem();
if (problem) { console.error(problem); process.exit(1); }
const p = getProfile(), warn: string[] = [];
console.log(`Profile of ${p.name} (${profileDir()})\n\nSigns as: ${[p.name, p.phone].filter(Boolean).join(", ")}\nLinks: ${p.links.filter((l) => l.show).map((l) => l.url).join(", ") || "none, the email address is shown instead"}`);
console.log(`Available ${p.availability.label.en}, ${p.availability.months.join(" to ")} months, start between ${p.availability.from} and ${p.availability.by}\nInternship agreement: ${p.agreement ? "the messages say the school signs one" : "not mentioned"}\n\nEvery claim the messages can make. Check that each one is true:`);
for (const l of p.messageLanguages) {
  console.log(`\n[${l}] ${p.intro[l]}\n[${l}] ${p.shortIntro[l]}`);
  for (const t of p.tracks) console.log(`\n[${l}] ${t.label} (CV: ${cvFor(t.id, l, p)})\n  ${t.proof[l]}\n  Short: ${t.short[l]}`);
}
console.log(`\nSkills used for matching: ${[...skillsUsed(p)].join(", ")}`);
const known = new Set(dictionary(p).map(([n]) => n));
for (const s of skillsUsed(p)) if (!known.has(s)) warn.push(`"${s}" is not in the dictionary, so it is never found on a page. Rename it or add skills.patterns["${s}"].`);
for (const t of p.tracks) { const sum = Object.values(t.weights).reduce((a, b) => a + b, 0); if (sum < 9) warn.push(`Track "${t.label}" can never reach full skill points: its weights add up to ${sum}, and 9 are needed.`); }
for (const t of p.tracks) for (const l of p.messageLanguages) for (const type of Object.keys(MESSAGE_TYPES) as MessageType[]) {
  const m = render(type, l as Lang, { company: { name: "A Company With A Long Name", country: p.location.home, region: "Other", track: t.id }, opp: null, contact: { name: "Maximiliana Sample", kind: "person" } }, p);
  if (/undefined|null|\{\{|TODO|XXX/.test(m.body)) warn.push(`${type} (${l}, ${t.id}) has an unfinished part.`);
  if (type === "linkedin" && m.body.endsWith("…")) warn.push(`The LinkedIn request (${l}, ${t.id}) is longer than 300 characters and gets cut. Shorten "short" or "shortIntro".`);
}
console.log(warn.length ? `\nTo fix:\n${[...new Set(warn)].map((w) => "  - " + w).join("\n")}` : "\nNo problems found.");
process.exitCode = warn.length ? 1 : 0;
