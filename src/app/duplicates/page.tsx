import Link from "next/link";
import type { Metadata } from "next";
import { Decide, Restore } from "@/components/controls";
import { allRows, reviews } from "@/lib/queries";

export const metadata: Metadata = { title: "Duplicates" };
export default function Duplicates() {
  const all = new Map(allRows(true).map((r) => [r.id, r])), open = reviews().filter((x) => all.has(x.a) && all.has(x.b)), hidden = [...all.values()].filter((r) => r.duplicate_of);
  return (
    <div className="grid gap-6">
      <div><h1>{open.length ? `${open.length} possible duplicate${open.length > 1 ? "s" : ""}` : "No possible duplicates"}</h1><p className="mt-1 max-w-[68ch] text-mute">Records with the same website are merged automatically. Similar names are listed here for you to decide.</p></div>
      {open.length ? <ul className="panel">{open.map((x) => { const a = all.get(x.a)!, b = all.get(x.b)!; return <li key={x.a + x.b} className="grid gap-2 border-t border-line p-4 first:border-t-0"><div>{[a, b].map((r, i) => <span key={r.id}>{i ? " and " : ""}<Link className="font-semibold hover:underline" href={`/companies/${r.id}`}>{r.name}</Link> <span className="text-mute">({r.domain ?? "no website"})</span></span>)}</div><div className="text-sm text-mute">{x.reason}</div><Decide a={a.id} b={b.id} aName={a.name} bName={b.name} /></li>; })}</ul> : null}
      {hidden.length ? <section><h2 className="mb-2">Hidden duplicates</h2><ul className="panel">{hidden.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-4 first:border-t-0"><span>{r.name} <span className="text-mute">hidden behind {all.get(r.duplicate_of!)?.name}</span></span><Restore id={r.id} /></li>)}</ul></section> : null}
    </div>
  );
}
