import Link from "next/link";
import type { Metadata } from "next";
import { Snooze, StatusSelect } from "@/components/controls";
import { day } from "@/components/ui";
import { allRows, today } from "@/lib/queries";

export const metadata: Metadata = { title: "Follow-ups" };
export default function FollowUps() {
  const now = today(), rows = allRows().filter((r) => r.app.follow_up_at).sort((a, b) => a.app.follow_up_at!.localeCompare(b.app.follow_up_at!));
  const late = rows.filter((r) => r.app.follow_up_at! <= now), later = rows.filter((r) => r.app.follow_up_at! > now);
  const block = (title: string, list: typeof rows) => list.length ? <section><h2 className="mb-2">{title}</h2><ul className="panel">{list.map((r) => (
    <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line p-4 first:border-t-0"><div className="min-w-0 flex-[1_1_14rem]"><Link className="font-semibold hover:underline" href={`/companies/${r.id}`}>{r.name}</Link><div className="text-sm text-mute">Due {day(r.app.follow_up_at)}{r.app.contacted_at ? `, contacted ${day(r.app.contacted_at)}` : ""}</div></div><Link className="btn" href={`/companies/${r.id}?type=followup`}>Open follow-up message</Link><Snooze id={r.id} /><StatusSelect id={r.id} name={r.name} status={r.app.status} /></li>))}</ul></section> : null;
  return <div className="grid gap-6"><h1>{late.length ? `${late.length} follow-up${late.length > 1 ? "s" : ""} due` : "No follow-up due"}</h1>{rows.length ? <>{block("Due now", late)}{block("Coming up", later)}</> : <p className="panel p-8 text-center">Set a company to “Email sent” and a reminder appears here for 7 days later.</p>}</div>;
}
