import type { Profile, Text } from "../profile-schema";
import type { Company, Contact, Opportunity, Track } from "../types";

export const MESSAGE_TYPES = {
  cold: "Cold internship email", linkedin: "LinkedIn connection request", recruiter: "Recruiter message", followup: "Follow-up after 7 days", spontaneous: "Spontaneous application",
} as const;
export type MessageType = keyof typeof MESSAGE_TYPES;
export type Lang = "en" | "fr";
export type Draft = { subject: string; body: string };
type Ctx = { company: Pick<Company, "name" | "country" | "track" | "region">; opp?: Pick<Opportunity, "title" | "type" | "url" | "verification"> | null; contact?: Pick<Contact, "name" | "kind"> | null; sentOn?: string | null };

const DEFAULT_FR = ["Morocco", "France", "Belgium", "Luxembourg", "Tunisia", "Senegal"];
const say = (t: Text, l: Lang) => t[l] ?? t.en;
export const defaultLang = (country: string | null, p: Profile): Lang => { const l = DEFAULT_FR.includes(country ?? "") ? "fr" : "en"; return p.messageLanguages.includes(l) ? l : p.messageLanguages[0]; };
/** The first CV whose language and tracks fit; a CV without them fits everything. */
export const cvFor = (track: Track, lang: Lang, p: Profile) => (p.cv.find((c) => (!c.lang || c.lang === lang) && (!c.tracks || c.tracks.includes(track))) ?? p.cv[0]).file;
const first = (n?: string | null) => n?.trim().split(/\s+/)[0] ?? null;
const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");

/** Every sentence about the person comes from the profile; this file only arranges them. */
export function render(type: MessageType, lang: Lang, c: Ctx, p: Profile): Draft {
  const { company: co, contact } = c;
  const opp = c.opp?.type === "internship" ? c.opp : null;
  const fr = lang === "fr", track = p.tracks.find((t) => t.id === co.track) ?? p.tracks[0];
  const subject = say(track.subject, lang), proof = say(track.proof, lang), short = say(track.short, lang);
  const [lo, hi2] = p.availability.months, span = lo === hi2 ? `${lo}` : fr ? `${lo} à ${hi2}` : `${lo} to ${hi2}`, a = /^(8|11|18)\b/.test(span) ? "an" : "a";
  const when = say(p.availability.label, lang), still = /^(now|dès maintenant)$/.test(when) ? "" : ` ${when}`;
  const who = contact?.kind === "person" ? first(contact.name) : null;
  const hi = fr ? (who ? `Bonjour ${who},` : "Bonjour,") : who ? `Hello ${who},` : `Hello ${co.name} team,`;
  const school = fr ? (p.school.kind === "university" ? "Mon université" : "Mon école") : p.school.kind === "university" ? "My university" : "My school";
  // Mentioned only where it removes a doubt for the employer.
  const agreement = !p.agreement ? "" : co.country === "Morocco" || co.country === "France" ? (fr ? ` ${school} peut signer une convention de stage.` : ` ${school} can sign the internship agreement (convention de stage).`) : co.region === "EU" || co.country === p.location.home ? (fr ? ` ${school} peut signer une convention de stage.` : ` ${school} can sign an internship agreement.`) : "";
  const links = p.links.filter((l) => l.show).map((l) => `${l.label}: ${l.url}`).join("\n") || p.email;
  const sign = [fr ? "Cordialement," : "Best regards,", p.name, p.phone].filter(Boolean).join("\n");
  const intro = say(p.intro, lang);
  const avail = fr ? `Je suis disponible ${when} pour un stage de ${span} mois.${agreement}` : `I am available ${when} for ${a} ${span} month internship.${agreement}`;
  const title = opp ? clip(opp.title, 90) : "";

  if (type === "linkedin") {
    const body = fr
      ? `Bonjour${who ? " " + who : ""}, ${say(p.shortIntro, lang)} : ${short}. Je cherche un stage de ${span} mois et ${clip(co.name, 30)} m’intéresse. Au plaisir d’échanger. ${p.firstName}`
      : `Hi${who ? " " + who : ""}, ${say(p.shortIntro, lang)}; ${short}. I am looking for ${a} ${span} month internship and ${clip(co.name, 30)} interests me. I would be glad to connect. ${p.firstName}`;
    return { subject: "", body: clip(body, 299) };
  }
  if (type === "followup") {
    const on = c.sentOn ? new Date(c.sentOn).toLocaleDateString(fr ? "fr-FR" : "en-GB", { day: "numeric", month: "long" }) : null;
    return fr
      ? { subject: `Relance : candidature de stage ${subject} – ${p.name}`, body: `${hi}\n\nJe me permets de revenir vers vous au sujet de ma candidature de stage${opp ? ` (${title})` : ""}, envoyée ${on ? `le ${on}` : "la semaine dernière"}. Je suis toujours disponible${still} pour un stage de ${span} mois.\n\nSi une autre personne suit ces candidatures, pourriez-vous m’indiquer qui contacter ?\n\n${links}\n\n${sign}` }
      : { subject: `Following up: ${subject} internship – ${p.name}`, body: `${hi}\n\nI am following up on the internship application${opp ? ` (${title})` : ""} I sent ${on ? `on ${on}` : "last week"}. I am still available${still} for ${span} months.\n\nIf someone else handles internships, could you tell me who to contact?\n\n${links}\n\n${sign}` };
  }
  if (type === "recruiter") {
    return fr
      ? { subject: opp ? `${title} – ${p.name}` : `Stage ${subject} – ${p.name}`, body: `${hi}\n\n${intro} ${opp ? `L’offre « ${title} » correspond à ce que je cherche.` : `Je cherche un stage ${subject} et j’aimerais savoir si ${co.name} accueille des stagiaires.`}\n\nEn bref : ${short}. ${avail}\n\n${links}\n\nPuis-je vous envoyer mon CV ?\n\n${sign}` }
      : { subject: opp ? `${title} – ${p.name}` : `${subject} internship – ${p.name}`, body: `${hi}\n\n${intro} ${opp ? `Your "${title}" role matches what I am looking for.` : `I am looking for a ${subject} internship and would like to know whether ${co.name} takes interns.`}\n\nIn short: ${short}. ${avail}\n\n${links}\n\nMay I send you my CV?\n\n${sign}` };
  }
  if (type === "spontaneous") {
    return fr
      ? { subject: `Candidature spontanée : stage ${subject} – ${p.name}`, body: `${hi}\n\n${intro} Je vous adresse une candidature spontanée pour un stage ${subject} chez ${co.name}.\n\n${proof}\n\n${avail} Même sans offre ouverte, je serais heureux d’échanger avec un membre de votre équipe technique.\n\n${links}\n\nMon CV est joint à cet e-mail.\n\n${sign}` }
      : { subject: `Spontaneous application: ${subject} internship – ${p.name}`, body: `${hi}\n\n${intro} I am writing to ask whether ${co.name} would consider an intern in ${subject}, even without an open position.\n\n${proof}\n\n${avail} I would be glad to talk with someone from your engineering team.\n\n${links}\n\nMy CV is attached.\n\n${sign}` };
  }
  return fr
    ? { subject: opp ? `Candidature : ${title} – ${p.name}` : `Stage ${subject} chez ${co.name} – ${p.name}`, body: `${hi}\n\n${intro} ${opp ? `Je vous écris au sujet de votre offre « ${title} ».` : `Je cherche un stage ${subject} et je souhaite vous proposer ma candidature.`}\n\n${proof}\n\n${avail}\n\n${links}\n\nMon CV est joint. Seriez-vous disponible pour un court échange ?\n\n${sign}` }
    : { subject: opp ? `Application: ${title} – ${p.name}` : `${subject} internship at ${co.name} – ${p.name}`, body: `${hi}\n\n${intro} ${opp ? `I am writing about your "${title}" role.` : `I am looking for a ${subject} internship and would like to apply at ${co.name}.`}\n\n${proof}\n\n${avail}\n\n${links}\n\nMy CV is attached. Would you be open to a short call?\n\n${sign}` };
}
