import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Favorite, FollowUp, Notes, StatusSelect } from "@/components/controls";
import { MessageEditor } from "@/components/MessageEditor";
import { ContactLine, day, Out, place, Score, Verified } from "@/components/ui";
import { MESSAGE_TYPES, type MessageType } from "@/lib/messages";
import { getMessages, getRow, getSources } from "@/lib/queries";
import { getProfile, trackLabel } from "@/lib/profile";

type P = { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { return { title: getRow(decodeURIComponent((await params).id))?.name ?? "Company" }; }

export default async function CompanyPage({ params, searchParams }: P) {
  const r = getRow(decodeURIComponent((await params).id)), { type } = await searchParams;
  if (!r) notFound();
  const d = r.score_detail, start = type && type in MESSAGE_TYPES ? (type as MessageType) : undefined;
  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1"><h1>{r.name}</h1><Favorite id={r.id} name={r.name} on={!!r.app.favorite} /></div>
          <p className="text-mute">{place(r.city, r.country) || "Country not found"}{r.remote ? ", hires remotely" : ""}{r.size ? `, about ${r.size} people` : ""}</p>
          {r.description ? <p className="mt-2 max-w-[68ch]">{r.description}</p> : null}
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{r.website ? <Out href={r.website}>Website</Out> : <span className="text-mute">Website not found</span>}{r.careers_url ? <Out href={r.careers_url}>Careers page</Out> : null}{r.spontaneous_url ? <Out href={r.spontaneous_url}>Spontaneous application</Out> : null}{r.linkedin_url ? <Out href={r.linkedin_url}>Company LinkedIn</Out> : null}</p>
        </div>
        <div className="grid gap-1.5"><span className="font-semibold">Application status</span><StatusSelect id={r.id} name={r.name} status={r.app.status} />{r.app.contacted_at ? <span className="text-sm text-mute">Contacted {day(r.app.contacted_at)}</span> : null}</div>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid min-w-0 gap-6">
          <MessageEditor key={r.id} profile={getProfile()} company={{ id: r.id, name: r.name, country: r.country, track: r.track, region: r.region }} opportunities={r.opportunities} contacts={r.contacts} saved={getMessages(r.id)} sentOn={r.app.contacted_at} start={start} />
          <section><h2 className="mb-2">Roles</h2>{r.opportunities.length ? <ul className="panel">{r.opportunities.map((o) => (
            <li key={o.id} className="grid gap-1 border-t border-line p-4 first:border-t-0">
              <div className="font-semibold"><Out href={o.url}>{o.title}</Out></div>
              <div className="text-mute">{[o.type === "junior" ? "Junior job, not an internship" : null, o.location || o.country, o.remote ? "remote possible" : null, o.months ? `${o.months} months` : null, o.start_date ? `starts ${day(o.start_date)}` : null, o.paid, o.posted ? `posted ${day(o.posted)}` : null].filter(Boolean).join(", ")}</div>
              {o.deadline ? <div className="font-semibold text-warn">Apply by {day(o.deadline)}</div> : null}
              {o.level ? <div>Asks for: {o.level}</div> : null}{o.note ? <div>{o.note}</div> : null}
              {o.warnings.map((w) => <div key={w} className="text-warn">⚠ {w}</div>)}
              {o.skills.length ? <div className="text-sm text-mute">{o.skills.join(", ")}</div> : null}
              <div className="text-sm"><Verified v={o.verification} />, checked {day(o.last_verified)}. <Out href={o.source_url}>Source</Out></div>
            </li>))}</ul> : <p className="text-mute">No open role found. Use the spontaneous application message.</p>}</section>
          <section><h2 className="mb-2">Contacts</h2>{r.contacts.length ? <ul className="panel">{r.contacts.map((c) => <li key={c.id} className="grid gap-1.5 border-t border-line p-4 first:border-t-0"><ContactLine c={c} /><div className="text-sm text-mute"><Verified v={c.verification} />, checked {day(c.last_verified)}. <Out href={c.source_url}>Source</Out>{c.snippet ? <span className="mt-1 block break-words">“{c.snippet}”</span> : null}</div></li>)}</ul> : <p className="text-mute">No published contact found. Apply through the careers page.</p>}</section>
        </div>
        <aside className="grid gap-6">
          <section className="panel p-4">
            <h2>Match score</h2><Score n={r.score} big /><p className="text-mute">Best track: {trackLabel(r.track)}</p>
            <ul className="mt-3 grid gap-3">{d.parts.map((p) => <li key={p.key}><div className="flex justify-between font-semibold"><span>{p.label}</span><span className="tabular-nums">{p.points}/{p.max}</span></div><div className="my-1 h-1.5 rounded bg-tint"><div className="h-full rounded bg-bar" style={{ width: `${(p.points / p.max) * 100}%` }} /></div><p className="text-sm text-mute">{p.why}</p></li>)}</ul>
            {d.cap ? <p className="mt-3 rounded bg-warn-bg p-2 text-sm">Limited to {d.cap.at}: {d.cap.why}</p> : null}
            {d.warnings.length ? <ul className="mt-3 grid gap-1 rounded bg-warn-bg p-2 text-sm">{d.warnings.map((w) => <li key={w}>⚠ {w}</li>)}</ul> : null}
          </section>
          <section className="panel grid gap-4 p-4"><FollowUp id={r.id} date={r.app.follow_up_at} /><Notes key={r.app.notes} id={r.id} notes={r.app.notes} /></section>
          <section className="panel p-4"><h2 className="mb-2">Skills found</h2><p>{r.skills.join(", ") || "None on the pages read"}</p></section>
          <details className="panel p-4"><summary className="font-semibold">Sources ({getSources(r.id).length})</summary><ul className="mt-3 grid gap-3 text-sm">{getSources(r.id).map((s) => <li key={s.id}><Out href={s.url}>{s.label}</Out> <span className="text-mute">checked {day(s.checked_at)}</span>{s.snippet ? <p className="break-words text-mute">“{s.snippet}”</p> : null}</li>)}</ul></details>
        </aside>
      </div>
    </div>
  );
}
