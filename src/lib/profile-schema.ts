import { z } from "zod";

/** Everything that depends on the person. The code itself holds no name, skill, school or country preference. */
const regex = z.string().min(1).refine((s) => { try { new RegExp(s, "i"); return true; } catch { return false; } }, "is not a valid search pattern (write C++ as c\\+\\+)");
const words = z.array(regex);
const text = z.strictObject({ en: z.string().min(1), fr: z.string().min(1).optional() });
const month = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/, "must look like 2027-03");
/** none: no visa. agreement: visa plus a signed internship agreement. moderate or hard: visa. sponsor: the employer must sponsor it. */
const visa = z.enum(["none", "agreement", "moderate", "hard", "sponsor"]);

const track = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/), label: z.string().min(1),
  /** Skill name to weight, 0.5 (a plus) to 4 (central). Weights adding up to 9 in one company or role give full points. */
  weights: z.record(z.string(), z.number().positive().max(5)),
  titles: z.array(z.strictObject({ match: words.min(1), points: z.number().positive().max(3) })).min(1),
  /** How the field is named in "a … internship". */
  subject: text,
  /** One sentence fragment, used after "I study at …;". */
  short: text,
  /** The paragraph that proves the skill. Team work must read as team work. */
  proof: text,
});

export const profileSchema = z.strictObject({
  name: z.string().min(2), firstName: z.string().min(1), email: z.email(), phone: z.string().nullable().default(null),
  links: z.array(z.strictObject({ label: z.string(), url: z.url(), show: z.boolean().default(true) })).default([]),
  cv: z.array(z.strictObject({ file: z.string(), lang: z.enum(["en", "fr"]).optional(), tracks: z.array(z.string()).optional() })).min(1),
  languages: z.array(z.string()).min(1),
  messageLanguages: z.array(z.enum(["en", "fr"])).min(1),
  school: z.strictObject({ name: z.string(), kind: z.enum(["school", "university"]), finalYear: z.boolean(), accepts: words.default([]) }),
  intro: text, shortIntro: text,
  availability: z.strictObject({ label: text, from: month, by: month, months: z.tuple([z.int().min(1), z.int().max(24)]) }),
  /** The school signs internship agreements (convention de stage). */
  agreement: z.boolean(),
  location: z.strictObject({
    home: z.string(),
    /** Country names, or "European Union" for every member not listed by name. Points go from 0 to 15. */
    places: z.array(z.strictObject({ place: z.string(), points: z.number().min(0).max(15), visa, why: z.string().optional() })).min(1),
    remote: z.number().min(0).max(15), remoteNorthAmerica: z.number().min(0).max(15), other: z.strictObject({ points: z.number().min(0).max(15), visa }),
  }),
  skills: z.strictObject({ strong: z.array(z.string()).min(1), known: z.array(z.string()).default([]), key: z.array(z.string()).min(1), patterns: z.record(z.string(), regex).default({}) }),
  tracks: z.array(track).min(1).max(6),
  roles: z.strictObject({
    want: words.min(1), best: words.min(1), focus: words.min(1), less: words.default([]), avoid: words.default([]),
    /** Kept even if the general filter would drop the title, for example "data" or "design". */
    allow: words.default([]),
    /** Titles built on other technology: the skills part of the score is reduced. */
    foreign: words.default([]),
    simplifyCategories: words.default(["Software"]),
  }),
  startups: z.strictObject({ best: words, good: words, regions: words }),
}).superRefine((p, ctx) => {
  const bad = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  if (p.availability.from > p.availability.by) bad(["availability", "by"], "is earlier than from");
  if (p.availability.months[0] > p.availability.months[1]) bad(["availability", "months"], "must be [shortest, longest]");
  if (!p.location.places.some((x) => x.place === p.location.home)) bad(["location", "places"], `must include the home country, ${p.location.home}`);
  if (new Set(p.tracks.map((t) => t.id)).size !== p.tracks.length) bad(["tracks"], "two tracks have the same id");
  if (p.messageLanguages.includes("fr")) {
    const all = { intro: p.intro, shortIntro: p.shortIntro, "availability.label": p.availability.label, ...Object.fromEntries(p.tracks.flatMap((t) => (["subject", "short", "proof"] as const).map((k) => [`tracks.${t.id}.${k}`, t[k]]))) };
    for (const [k, v] of Object.entries(all)) if (!v.fr) bad([k], "needs a French text, or remove fr from messageLanguages");
  }
});
export type Profile = z.infer<typeof profileSchema>;
export type Text = z.infer<typeof text>;
