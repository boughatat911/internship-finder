"use client";
import { useState, useTransition } from "react";
import { resetMessage, storeMessage } from "@/app/actions";
import { cvFor, defaultLang, MESSAGE_TYPES, render, type Draft, type Lang, type MessageType } from "@/lib/messages";
import type { Profile } from "@/lib/profile-schema";
import type { SavedMessage } from "@/lib/queries";
import type { Company, Contact, Opportunity } from "@/lib/types";
import { Copy } from "./controls";

type Props = { profile: Profile; company: Pick<Company, "id" | "name" | "country" | "track" | "region">; opportunities: Opportunity[]; contacts: Contact[]; saved: SavedMessage[]; sentOn: string | null; start?: MessageType };
export function MessageEditor({ profile, company, opportunities, contacts, saved, sentOn, start }: Props) {
  const interns = opportunities.filter((o) => o.type === "internship");
  const [type, setType] = useState<MessageType>(start ?? (interns.length ? "cold" : "spontaneous"));
  const [lang, setLang] = useState<Lang>(() => (saved.find((m) => m.type === (start ?? (interns.length ? "cold" : "spontaneous")))?.lang ?? defaultLang(company.country, profile)));
  const [who, setWho] = useState((contacts.find((c) => c.email) ?? contacts[0])?.id ?? "");
  const [role, setRole] = useState(interns[0]?.id ?? "");
  const [edits, setEdits] = useState<Record<string, Draft>>({});
  const [busy, go] = useTransition();
  const key = `${type}:${lang}`, contact = contacts.find((c) => c.id === who) ?? null;
  const stored = saved.find((m) => m.type === type && m.lang === lang);
  const base: Draft = stored ?? render(type, lang, { company, opp: interns.find((o) => o.id === role) ?? null, contact, sentOn }, profile);
  const draft = edits[key] ?? base, dirty = !!edits[key] && (edits[key].subject !== base.subject || edits[key].body !== base.body);
  const edit = (p: Partial<Draft>) => setEdits((e) => ({ ...e, [key]: { subject: draft.subject, body: draft.body, ...p } }));
  const drop = () => setEdits((e) => { const n = { ...e }; delete n[key]; return n; });
  const li = type === "linkedin", over = li && draft.body.length > 300;
  const mailto = `mailto:${contact?.email ?? ""}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body.replace(/\n/g, "\r\n"))}`;
  return (
    <section className="panel grid gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2>Message</h2><div role="group" aria-label="Language" className="flex gap-1">{profile.messageLanguages.map((l) => <button key={l} type="button" aria-pressed={lang === l} className={`btn ${lang === l ? "btn-main" : ""}`} onClick={() => setLang(l)}>{l === "en" ? "English" : "Français"}</button>)}</div></div>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="grid min-w-0 gap-1 text-sm">Type<select className="field w-full text-[1rem]" value={type} onChange={(e) => setType(e.target.value as MessageType)}>{Object.entries(MESSAGE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="grid min-w-0 gap-1 text-sm">To<select className="field w-full text-[1rem]" value={who} onChange={(e) => setWho(e.target.value)}>{contacts.length ? contacts.map((c) => <option key={c.id} value={c.id}>{[c.name ?? c.role, c.email].filter(Boolean).join(", ")}</option>) : <option value="">No contact found</option>}</select></label>
        <label className="grid min-w-0 gap-1 text-sm">About<select className="field w-full text-[1rem]" value={role} onChange={(e) => setRole(e.target.value)}>{interns.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}<option value="">No specific role</option></select></label>
      </div>
      {stored ? <p className="text-sm text-mute">{stored.origin === "user" ? "Your saved version." : "Written for this company."} Changing “To” or “About” does not rewrite it; reset it to use the template.</p> : null}
      {li ? null : <label className="grid gap-1 text-sm">Subject<input className="field w-full text-[1rem]" value={draft.subject} onChange={(e) => edit({ subject: e.target.value })} /></label>}
      <label className="grid gap-1 text-sm">Text<textarea lang={lang} className={`field text-[1rem] leading-relaxed ${li ? "min-h-32" : "min-h-[24rem]"}`} value={draft.body} onChange={(e) => edit({ body: e.target.value })} /></label>
      {li ? <p className={`text-sm ${over ? "font-semibold text-bad" : "text-mute"}`}>{draft.body.length} of 300 characters</p> : <p className="text-sm text-mute">Attach {cvFor(company.track, lang, profile)} before sending. Mail links cannot attach files.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-main" disabled={busy || !dirty} onClick={() => go(async () => { await storeMessage(company.id, type, lang, draft.subject, draft.body); drop(); })}>{busy ? "Saving" : "Save changes"}</button>
        <Copy label="Copy text" text={draft.body} />
        {li ? (contact?.linkedin_url ? <a className="btn" href={contact.linkedin_url} target="_blank" rel="noreferrer noopener">Open LinkedIn profile</a> : null) : <><Copy label="Copy subject" text={draft.subject} />{contact?.email ? <a className="btn" href={mailto}>Open in mail app</a> : null}</>}
        {dirty ? <button type="button" className="btn" onClick={drop}>Undo edits</button> : stored ? <button type="button" className="btn" disabled={busy} onClick={() => { if (confirm("Delete this version and go back to the template?")) go(() => resetMessage(company.id, type, lang)); }}>Reset to template</button> : null}
      </div>
    </section>
  );
}
