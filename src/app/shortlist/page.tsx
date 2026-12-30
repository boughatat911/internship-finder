import type { Metadata } from "next";
import { CompanyRow } from "@/components/ui";
import { allRows } from "@/lib/queries";
import { groupShortlist } from "@/lib/shortlist";

export const metadata: Metadata = { title: "Shortlist" };
export default function Shortlist() {
  return <div className="grid gap-7"><div><h1>Shortlist</h1><p className="mt-1 max-w-[68ch] text-mute">The best matches, in the order to contact them. Unverified roles are kept apart: confirm them before you write.</p></div>{groupShortlist(allRows()).map((g) => <section key={g.title}><h2>{g.title}</h2><p className="mb-2 text-mute">{g.why}</p><ul className="panel">{g.rows.map((r) => <CompanyRow key={r.id} r={r} />)}</ul></section>)}</div>;
}
