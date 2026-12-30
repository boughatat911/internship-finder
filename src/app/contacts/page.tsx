import Link from "next/link";
import type { Metadata } from "next";
import { FilterBar } from "@/components/controls";
import { ContactLine, day, Out, place, Verified } from "@/components/ui";
import { allRows } from "@/lib/queries";

export const metadata: Metadata = { title: "Contacts" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
export default async function Contacts({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await searchParams, f = Object.fromEntries(["q", "country", "role", "kind", "verification", "email"].map((k) => [k, one(p[k])])) as Record<string, string | undefined>;
  const all = allRows().flatMap((r) => r.contacts.map((c) => ({ r, c }))), q = (f.q ?? "").toLowerCase();
  const list = all.filter(({ r, c }) => (!f.country || (c.country ?? r.country) === f.country) && (!f.role || c.role === f.role) && (!f.kind || c.kind === f.kind) && (!f.verification || c.verification === f.verification) && (!f.email || c.email) && (!q || `${r.name} ${c.name ?? ""} ${c.title ?? ""} ${c.email ?? ""} ${c.city ?? ""}`.toLowerCase().includes(q)));
  const uniq = (l: (string | null)[]) => [...new Set(l)].filter((x): x is string => !!x).sort().map((v) => ({ value: v, label: v }));
  return (
    <div className="grid gap-4">
      <h1>{list.length === all.length ? `${all.length} contacts` : `${list.length} of ${all.length} contacts`}</h1>
      <FilterBar base="/contacts" values={f} checks={[{ key: "email", label: "Has email" }]} fields={[{ key: "country", label: "Any country", options: uniq(all.map(({ r, c }) => c.country ?? r.country)) }, { key: "role", label: "Any role", options: uniq(all.map((x) => x.c.role)) }, { key: "kind", label: "People and inboxes", options: [{ value: "person", label: "People only" }, { value: "inbox", label: "Shared inboxes only" }] }, { key: "verification", label: "Any source type", options: uniq(all.map((x) => x.c.verification)) }]} />
      {list.length ? <ul className="panel">{list.map(({ r, c }) => (
        <li key={c.id} className="grid gap-x-6 gap-y-2 border-t border-line p-4 first:border-t-0 md:grid-cols-[13rem_minmax(0,1fr)_16rem]">
          <div><Link className="font-semibold hover:underline" href={`/companies/${r.id}`}>{r.name}</Link><div className="text-sm text-mute">{place(c.city, c.country ?? r.country) || "Country not found"}, match {r.score}</div></div>
          <ContactLine c={c} />
          <div className="text-sm text-mute"><Verified v={c.verification} /><br />Checked {day(c.last_verified)}. <Out href={c.source_url}>Source</Out></div>
        </li>))}</ul> : <p className="panel p-8 text-center">No contact matches these filters.</p>}
    </div>
  );
}
