import Link from "next/link";
import type { Contact, Row, Verification } from "@/lib/types";
import { trackLabel } from "@/lib/profile";
import { bestOf } from "@/lib/filters";
import { Copy, Favorite, StatusSelect } from "./controls";

export const day = (s: string | null | undefined) => (s && /^\d{4}-\d\d-\d\d/.test(s) ? new Date(s.slice(0, 10) + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : (s ?? ""));
export const place = (city: string | null, country: string | null) => (city && country && city.includes(country) ? city : [city, country].filter(Boolean).join(", "));
const MARK: Record<Verification, [string, string, string]> = { verified: ["✓", "Verified", "text-good"], "third-party": ["◐", "Third-party source", "text-warn"], unverified: ["?", "Unverified", "text-bad"] };
export function Verified({ v }: { v: Verification }) { const [icon, label, color] = MARK[v]; return <span className="whitespace-nowrap"><span aria-hidden className={`font-bold ${color}`}>{icon}</span> {label}</span>; }
export function Out({ href, children }: { href: string; children: React.ReactNode }) { return /^https?:\/\//i.test(href) ? <a className="link" href={href} target="_blank" rel="noreferrer noopener">{children}</a> : <span>{children}</span>; }
export function Score({ n, big }: { n: number; big?: boolean }) { return <div className={big ? "text-5xl font-semibold tabular-nums tracking-tight" : "w-11 text-2xl font-semibold tabular-nums tracking-tight"} title="Match score out of 100">{n}<span className="sr-only"> out of 100</span></div>; }
export function ContactLine({ c }: { c: Contact }) {
  return (
    <div className="grid gap-1.5">
      <div><span className="font-semibold">{c.name ?? c.role}</span>{c.title ? <span className="text-mute">, {c.title}</span> : c.name ? <span className="text-mute">, {c.role}</span> : null}</div>
      <div className="flex flex-wrap items-center gap-2">
        {c.email ? <><a className="link" href={`mailto:${c.email}`}>{c.email}</a><Copy text={c.email} label="Copy email" /></> : null}
        {c.linkedin_url ? <Out href={c.linkedin_url}>LinkedIn profile</Out> : null}
        {!c.email && !c.linkedin_url ? <span className="text-mute">No published email or profile found</span> : null}
      </div>
    </div>
  );
}
export function CompanyRow({ r }: { r: Row }) {
  const o = bestOf(r), c = r.contacts.find((x) => x.email) ?? r.contacts[0];
  return (
    <li className="grid gap-x-4 gap-y-2 border-t border-line px-3 py-3.5 first:border-t-0 sm:px-4 md:grid-cols-[2.75rem_minmax(0,1.7fr)_minmax(0,1fr)_auto]">
      <div className="flex items-start justify-between md:block"><Score n={r.score} /><div className="md:hidden"><Favorite id={r.id} name={r.name} on={!!r.app.favorite} /></div></div>
      <div className="min-w-0">
        <Link href={`/companies/${r.id}`} className="text-[1.05rem] font-semibold hover:underline">{r.name}</Link>
        <span className="text-mute"> {place(r.city, r.country) || "Country not found"}{r.remote || o?.remote ? ", remote possible" : ""}</span>
        <div className="mt-0.5">{o ? <Out href={o.url}>{o.title}</Out> : <span className="text-mute">{r.spontaneous_url ? "Accepts spontaneous applications" : "No internship published"}</span>}</div>
        <div className="mt-0.5 text-sm text-mute">{trackLabel(r.track)}{o ? <>{(o.location ?? o.country) && o.location !== r.city ? `, ${(o.location ?? o.country)!.slice(0, 70)}` : ""}, role: <Verified v={o.verification} /></> : null}{o?.deadline ? <span className="font-semibold text-warn">, apply by {day(o.deadline)}</span> : null}</div>
      </div>
      <div className="min-w-0 text-sm">{c ? <><div>{c.name ? `${c.name}, ${c.title ?? c.role}` : c.role}</div>{c.email ? <a className="link" href={`mailto:${c.email}`}>{c.email}</a> : c.linkedin_url ? <Out href={c.linkedin_url}>LinkedIn profile</Out> : null}</> : o ? <Out href={o.url}>Application page</Out> : r.careers_url ? <Out href={r.careers_url}>Careers page</Out> : <span className="text-mute">No contact found</span>}</div>
      <div className="flex items-start gap-1"><StatusSelect id={r.id} name={r.name} status={r.app.status} /><div className="hidden md:block"><Favorite id={r.id} name={r.name} on={!!r.app.favorite} /></div></div>
    </li>
  );
}
export function Exports({ query }: { query: string }) {
  return <div className="flex flex-wrap gap-2">{[["csv", "CSV"], ["xlsx", "Excel"], ["json", "JSON"]].map(([f, l]) => <a key={f} className="btn" href={`/api/export?${query ? query + "&" : ""}format=${f}`} download>{l}</a>)}</div>;
}
export type Bar = { label: string; n: number; href?: string };
/** Horizontal bars in one hue: the job is comparing amounts. Every row prints its value, so it also reads as a table. */
export function Bars({ title, unit = "companies", rows }: { title: string; unit?: string; rows: Bar[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n)), total = rows.reduce((a, r) => a + r.n, 0);
  return (
    <section className="panel p-4">
      <h2 className="mb-3">{title}</h2>
      <table className="w-full border-separate border-spacing-y-1 text-sm"><thead className="sr-only"><tr><th>{title}</th><th>{unit}</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.label} className="group" title={`${r.label}: ${r.n} ${unit}${total ? ` (${Math.round((r.n / total) * 100)}%)` : ""}`}>
            <th scope="row" className="w-[8.5rem] pr-2 text-left font-normal">{r.href ? <Link className="hover:underline" href={r.href}>{r.label}</Link> : r.label}</th>
            <td><div className="flex items-center gap-2">{r.n ? <div className="h-4 min-w-0.5 rounded-r bg-bar group-hover:opacity-80" style={{ width: `calc((100% - 2.6rem) * ${r.n / max})` }} /> : null}<span className="tabular-nums">{r.n}</span></div></td>
          </tr>))}</tbody></table>
    </section>
  );
}
