"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { changeFavorite, changeFollowUp, changeNotes, changeStatus, decide, restore, snooze } from "@/app/actions";
import { STATUSES } from "@/lib/types";

export function StatusSelect({ id, name, status }: { id: string; name: string; status: string }) {
  const [busy, go] = useTransition();
  return <select aria-label={`Status for ${name}`} className="field" disabled={busy} value={status} onChange={(e) => { const v = e.target.value; go(() => changeStatus(id, v)); }}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>;
}
export function Favorite({ id, name, on }: { id: string; name: string; on: boolean }) {
  const [busy, go] = useTransition();
  return <button type="button" disabled={busy} aria-pressed={on} aria-label={`${on ? "Remove" : "Add"} ${name} ${on ? "from" : "to"} favorites`} title={on ? "Remove from favorites" : "Add to favorites"} onClick={() => go(() => changeFavorite(id, !on))} className={`grid size-9 shrink-0 place-items-center rounded-md text-xl leading-none hover:bg-tint ${on ? "text-warn" : "text-mute"}`}>{on ? "★" : "☆"}</button>;
}
/** Browsers only offer navigator.clipboard on localhost or https, so a phone on the local network needs the older method. */
async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* use the fallback */ }
  const el = document.createElement("textarea");
  el.value = text; el.readOnly = true; el.style.cssText = "position:fixed;top:0;opacity:0";
  document.body.append(el); el.select(); el.setSelectionRange(0, text.length);
  try { return document.execCommand("copy"); } catch { return false; } finally { el.remove(); }
}
export function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, set] = useState<"" | "ok" | "fail">("");
  useEffect(() => { if (state) { const t = setTimeout(() => set(""), 1800); return () => clearTimeout(t); } }, [state]);
  return <button type="button" className="btn" onClick={async () => { set((await copyText(text)) ? "ok" : "fail"); }}><span aria-live="polite">{state === "ok" ? "Copied" : state === "fail" ? "Copy blocked" : label}</span></button>;
}
export function Notes({ id, notes }: { id: string; notes: string }) {
  const [v, set] = useState(notes), [busy, go] = useTransition();
  return (
    <div className="grid gap-2">
      <label htmlFor="notes" className="font-semibold">Notes</label>
      <textarea id="notes" className="field min-h-24 w-full" value={v} onChange={(e) => set(e.target.value)} />
      <button type="button" className="btn justify-self-start" disabled={busy || v === notes} onClick={() => go(() => changeNotes(id, v))}>{busy ? "Saving" : v === notes ? "Notes saved" : "Save notes"}</button>
    </div>
  );
}
export function FollowUp({ id, date }: { id: string; date: string | null }) {
  const [busy, go] = useTransition();
  return (
    <div className="grid gap-1.5">
      <label htmlFor="fu" className="font-semibold">Follow-up reminder</label>
      <div className="flex flex-wrap gap-2">
        <input id="fu" type="date" className="field" disabled={busy} value={date ?? ""} onChange={(e) => { const v = e.target.value || null; go(() => changeFollowUp(id, v)); }} />
        {date ? <button type="button" className="btn" disabled={busy} onClick={() => go(() => changeFollowUp(id, null))}>Clear</button> : null}
      </div>
    </div>
  );
}
export function Snooze({ id }: { id: string }) {
  const [busy, go] = useTransition();
  return <><button type="button" className="btn" disabled={busy} onClick={() => go(() => snooze(id, 7))}>Remind me in 7 days</button><button type="button" className="btn" disabled={busy} onClick={() => go(() => changeFollowUp(id, null))}>Clear reminder</button></>;
}
export function Decide({ a, b, aName, bName }: { a: string; b: string; aName: string; bName: string }) {
  const [busy, go] = useTransition();
  return <div className="flex flex-wrap gap-2"><button type="button" className="btn" disabled={busy} onClick={() => go(() => decide(a, b, a))}>Same company, keep {aName}</button><button type="button" className="btn" disabled={busy} onClick={() => go(() => decide(a, b, b))}>Same company, keep {bName}</button><button type="button" className="btn" disabled={busy} onClick={() => go(() => decide(a, b, null))}>Different companies</button></div>;
}
export function Restore({ id }: { id: string }) { const [busy, go] = useTransition(); return <button type="button" className="btn" disabled={busy} onClick={() => go(() => restore(id))}>Show again</button>; }

type Opt = { value: string; label: string };
export type FilterField = { key: string; label: string; options: Opt[] };
export function FilterBar({ base, values, fields, checks }: { base: string; values: Record<string, string | undefined>; fields: FilterField[]; checks: { key: string; label: string }[] }) {
  const router = useRouter(), [busy, go] = useTransition(), [q, setQ] = useState(values.q ?? ""), latest = useRef(values);
  latest.current = values;
  const push = (patch: Record<string, string>) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries({ ...latest.current, ...patch })) if (v) p.set(k, v); go(() => router.replace(`${base}${p.size ? "?" + p : ""}`, { scroll: false })); };
  const pushRef = useRef(push); pushRef.current = push;
  useEffect(() => { if (q === (latest.current.q ?? "")) return; const t = setTimeout(() => pushRef.current({ q }), 250); return () => clearTimeout(t); }, [q]);
  const active = Object.entries(values).some(([k, v]) => v && k !== "sort");
  return (
    <form role="search" aria-busy={busy} className="grid gap-2" onSubmit={(e) => { e.preventDefault(); push({ q }); }}>
      <div className="flex flex-wrap gap-2">
        <input type="search" aria-label="Search" placeholder="Search name, skill, city, role or email" className="field min-w-0 flex-[1_1_18rem]" value={q} onChange={(e) => setQ(e.target.value)} />
        {checks.map((c) => <label key={c.key} className="field inline-flex items-center gap-2"><input type="checkbox" checked={!!values[c.key]} onChange={(e) => push({ [c.key]: e.target.checked ? "1" : "" })} />{c.label}</label>)}
        {active ? <button type="button" className="btn" onClick={() => { setQ(""); go(() => router.replace(base, { scroll: false })); }}>Clear filters</button> : null}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8">
        {fields.map((f) => <select key={f.key} aria-label={f.label} className={`field w-full ${values[f.key] ? "border-accent font-semibold" : ""}`} value={values[f.key] ?? ""} onChange={(e) => push({ [f.key]: e.target.value })}><option value="">{f.label}</option>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>)}
      </div>
    </form>
  );
}
