import Link from "next/link";
import { Bars, CompanyRow, day } from "@/components/ui";
import { BANDS, bandOf, bestOf, count } from "@/lib/filters";
import { allRows, lastRun, today } from "@/lib/queries";
import { getProfile } from "@/lib/profile";
import { STATUSES } from "@/lib/types";

export default function Overview() {
  const rows = allRows(), now = today();
  const interns = rows.flatMap((r) => r.opportunities.filter((o) => o.type === "internship"));
  const emails = rows.flatMap((r) => r.contacts.filter((c) => c.email));
  const people = rows.flatMap((r) => r.contacts.filter((c) => c.kind === "person"));
  const due = rows.filter((r) => r.app.follow_up_at && r.app.follow_up_at <= now).sort((a, b) => a.app.follow_up_at!.localeCompare(b.app.follow_up_at!));
  const soon = rows.flatMap((r) => r.opportunities.filter((o) => o.deadline && o.deadline >= now).map((o) => ({ r, o }))).sort((a, b) => a.o.deadline!.localeCompare(b.o.deadline!)).slice(0, 6);
  const next = rows.filter((r) => r.app.status === "Not contacted").slice(0, 8);
  const by = (m: Map<string, number>, href: (k: string) => string, order?: readonly string[]) => (order ? order.map((k) => [k, m.get(k) ?? 0] as const) : [...m].sort((a, b) => b[1] - a[1])).map(([label, n]) => ({ label, n, href: href(label) }));
  const countries = by(count(rows, (r) => r.country ?? "Not found"), (k) => (k === "Not found" ? "/companies" : `/companies?country=${encodeURIComponent(k)}`));
  const rest = countries.slice(10).reduce((a, c) => a + c.n, 0), run = lastRun();
  const tracks = count(rows, (r) => r.track);
  return (
    <div className="grid gap-6">
      <div>
        <h1>{due.length ? `${due.length} follow-up${due.length > 1 ? "s" : ""} due` : soon.length ? `Next deadline: ${soon[0].r.name}, ${day(soon[0].o.deadline)}` : "Nothing due today"}</h1>
        <p className="mt-1 text-mute">{run ? `Company data checked ${day(run)}. Run “npm run research” before a new round of applications.` : "No data yet. Run “npm run research”."}</p>
      </div>
      <dl className="panel grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
        {([["Companies", rows.length, "/companies"], ["Open internships", interns.length, "/companies?type=internship"], ["Published emails", emails.length, "/contacts?email=1"], ["Named people", people.length, "/contacts?kind=person"]] as const).map(([l, n, h]) => <Link key={l} href={h} className="block p-4 hover:bg-tint"><dt className="text-mute">{l}</dt><dd className="text-3xl font-semibold tracking-tight">{n}</dd></Link>)}
      </dl>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section>
          <div className="mb-2 flex items-baseline justify-between"><h2>Contact next</h2><Link className="link" href="/shortlist">Full shortlist</Link></div>
          <ul className="panel">{next.map((r) => <CompanyRow key={r.id} r={r} />)}</ul>
        </section>
        <div className="grid gap-6">
          {due.length ? <section className="panel p-4"><h2 className="mb-2">Follow-ups due</h2><ul className="grid gap-2">{due.slice(0, 6).map((r) => <li key={r.id}><Link className="link" href={`/companies/${r.id}?type=followup`}>{r.name}</Link> <span className="text-mute">{day(r.app.follow_up_at)}</span></li>)}</ul></section> : null}
          <section className="panel p-4"><h2 className="mb-2">Deadlines</h2>{soon.length ? <ul className="grid gap-2.5">{soon.map(({ r, o }) => <li key={o.id}><div className="font-semibold">{day(o.deadline)}</div><Link className="link" href={`/companies/${r.id}`}>{r.name}</Link><div className="text-sm text-mute">{o.title}{o.verification === "unverified" ? " (unverified)" : ""}</div></li>)}</ul> : <p className="text-mute">No published deadlines ahead.</p>}</section>
        </div>
      </div>
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Bars title="Application status" rows={by(count(rows, (r) => r.app.status), (k) => `/companies?status=${encodeURIComponent(k)}`, STATUSES)} />
        <Bars title="Match score" rows={by(count(rows, (r) => bandOf(r.score)), (k) => `/companies?band=${encodeURIComponent(k)}`, BANDS)} />
        <Bars title="Best-fitting track" rows={getProfile().tracks.map((t) => ({ label: t.label, n: tracks.get(t.id) ?? 0, href: `/companies?track=${t.id}` }))} />
        <Bars title="Country" rows={[...countries.slice(0, 10), ...(rest ? [{ label: `${countries.length - 10} others`, n: rest }] : [])]} />
        <Bars title="Internship evidence" unit="internships" rows={["verified", "third-party", "unverified"].map((v) => ({ label: v === "verified" ? "Employer’s page" : v === "third-party" ? "Job site or list" : "Unverified", n: interns.filter((o) => o.verification === v).length }))} />
        <Bars title="Best contact route" rows={by(count(rows, (r) => { const c = r.contacts; return c.some((x) => x.kind === "person" && x.email) ? "Person’s email" : c.some((x) => x.role === "Recruiting inbox") ? "Recruiting inbox" : c.some((x) => x.email) ? "General inbox" : c.some((x) => x.kind === "person") ? "Named person" : bestOf(r) ? "Application form" : "Careers page"; }), () => "/contacts").map(({ label, n }) => ({ label, n }))} />
      </div>
    </div>
  );
}
