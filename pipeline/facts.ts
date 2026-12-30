import { getProfile } from "../src/lib/profile";

/** Pulls eligibility facts out of a job description. Returns only what the text states. */
export function factsOf(title: string, text: string): { months: string | null; start: string | null; level: string | null; paid: string | null; warnings: string[] } {
  const t = (title + " . " + text).replace(/\s+/g, " ");
  const W: Record<string, string> = { three: "3", four: "4", five: "5", six: "6", twelve: "12", trois: "3", quatre: "4", cinq: "5" };
  const num = (s: string) => W[s.toLowerCase()] ?? s;
  const N = "(\\d{1,2}|three|four|five|six|twelve|trois|quatre|cinq)";
  const range = t.match(new RegExp(`\\b${N}\\s*(?:-|–|to|à|ou|or|/)\\s*${N}[\\s-]*(?:months?|mois|Monate)`, "i"));
  const one = t.match(new RegExp(`(?:internship|stage|dur[ée]e|duration|period|minimum|for|de|of|:)\\D{0,30}?\\b${N}[\\s-]*(?:months?|mois|Monate)\\b`, "i"));
  let months = range ? `${num(range[1])}-${num(range[2])}` : one ? num(one[1]) : null;
  if (months && Math.max(...months.split("-").map(Number)) > 12) months = null;

  const M: Record<string, string> = { january: "01", janvier: "01", february: "02", "février": "02", fevrier: "02", march: "03", mars: "03", april: "04", avril: "04", may: "05", mai: "05", june: "06", juin: "06", july: "07", juillet: "07", september: "09", septembre: "09", october: "10", octobre: "10" };
  // August, November and December are left out: in job posts they are nearly always an end or graduation date.
  const Y = getProfile().availability.by.slice(0, 4);
  const s = t.match(new RegExp(`\\b(january|janvier|february|f[ée]vrier|march|mars|april|avril|may|mai|june|juin|july|juillet|september|septembre|october|octobre)\\s+${Y}\\b`, "i"));
  const start = s ? `${Y}-${M[s[1].toLowerCase()]}` : new RegExp(`(summer|été) ${Y}`, "i").test(t) ? `Summer ${Y}` : new RegExp(`spring ${Y}`, "i").test(t) ? `Spring ${Y}` : null;

  const level = /bac\s?\+\s?2[^\d].{0,20}(à|to|-).{0,6}5/i.test(t) ? "Bac+2 to Bac+5" : /bac\s?\+\s?3/i.test(t) ? "Bac+3 or above" : /bac\s?\+\s?5|derni[eè]re ann[ée]e|fin d.[ée]tudes|final[- ]year|master.?s?.? (degree|student)|(engineering|ing[ée]nieur).{0,12}(school|student)|[ée]cole d.ing[ée]nieur/i.test(t) ? "Final year, Master or engineering school" : /graduat\w+ within (a|one|1) year/i.test(t) ? "Final year (graduating within a year)" : null;
  const pm = t.match(/(?:€|EUR)\s?\d[\d,. ]{2,6}(?:\s?(?:gross|brut))?\s?(?:\/|per|par)\s?(?:month|mois)|\d[\d,. ]{2,6}\s?(?:€|EUR|euros?)\s?(?:brut\w*|gross|net)?\s?(?:\/|per|par)\s?(?:month|mois)/i);

  const warnings: string[] = [];
  if (/(u\.?s\.? citizen(ship)?|security clearance|habilitation (secret|d[ée]fense)|nationalit[ée] fran[çc]aise|french nationality|must be .{0,20}citizens?)/i.test(t)) warnings.push("Citizenship or security clearance required");
  if (/\bph\.?d\b.{0,25}(student|candidate|program|level)|doctoral student/i.test(title)) warnings.push("PhD-level role");
  if (/fluent (in )?german|flie[ßs]end\w* deutsch|deutschkenntnisse|german \(?(b2|c1|c2|native)|sehr gute deutsch/i.test(t) || /m\/w\/d|werkstudent/i.test(title)) warnings.push("German probably required");
  if (/fluent (in )?dutch|vloeiend/i.test(t)) warnings.push("Dutch probably required");
  if (/fluent (in )?spanish|nivel nativo/i.test(t)) warnings.push("Spanish probably required");
  if (/(no|not|unable to|cannot|don.t|doesn.t)\b.{0,30}(visa|sponsor)/i.test(t)) warnings.push("No visa sponsorship");
  if (/(right to work|work authori[sz]ation|work permit|authorized to work|eligible to work|valid work)/i.test(t)) warnings.push("Existing right to work requested");
  if (/enrolled.{0,60}(university|degree|master|bachelor)|currently pursuing|convention de stage|internship agreement/i.test(t)) warnings.push("Must be enrolled as a student (convention de stage)");
  if (/12[- ]month|placement year|industrial placement/i.test(title)) warnings.push("12-month placement");
  return { months, start, level, paid: pm ? pm[0].trim() : null, warnings };
}
