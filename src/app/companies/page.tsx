import Link from "next/link";
import type { Metadata } from "next";
import { FilterBar } from "@/components/controls";
import { CompanyRow, Exports } from "@/components/ui";
import { applyFilters, BANDS, countriesOf, readFilters, SORTS, STATUSES, TYPES } from "@/lib/filters";
import { allRows } from "@/lib/queries";
import { getProfile } from "@/lib/profile";

export const metadata: Metadata = { title: "Companies" };
const PER = 40;
const opts = (list: readonly string[]) => list.map((v) => ({ value: v, label: v }));
const pairs = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
const uniq = (l: string[]) => opts([...new Set(l)].sort((a, b) => a.localeCompare(b)));

export default async function Companies({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await searchParams, f = readFilters(p), all = allRows(), rows = applyFilters(all, f);
  const pages = Math.max(1, Math.ceil(rows.length / PER)), page = Math.min(pages, Math.max(1, Number(p.page) || 1));
  const query = new URLSearchParams(f as Record<string, string>).toString(), at = (n: number) => `/companies?${query ? query + "&" : ""}page=${n}`;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1>{rows.length === all.length ? `${all.length} companies` : `${rows.length} of ${all.length} companies`}</h1><Exports query={query} /></div>
      <FilterBar base="/companies" values={f} checks={[{ key: "remote", label: "Remote" }, { key: "email", label: "Has email" }, { key: "fav", label: "Favorites" }]} fields={[
        { key: "country", label: "Any country", options: uniq(all.flatMap(countriesOf)) },
        { key: "skill", label: "Any skill", options: uniq(all.flatMap((r) => [...r.skills, ...r.opportunities.flatMap((o) => o.skills)])) },
        { key: "type", label: "Any internship type", options: pairs(TYPES) },
        { key: "role", label: "Any contact role", options: uniq(all.flatMap((r) => r.contacts.map((c) => c.role))) },
        { key: "status", label: "Any status", options: opts(STATUSES) },
        { key: "track", label: "Any track", options: getProfile().tracks.map((t) => ({ value: t.id, label: t.label })) },
        { key: "band", label: "Any score", options: opts(BANDS) },
        { key: "sort", label: "Sort: best match", options: pairs(SORTS).slice(1).map((o) => ({ ...o, label: `Sort: ${o.label.toLowerCase()}` })) },
      ]} />
      {rows.length ? <ul className="panel">{rows.slice((page - 1) * PER, page * PER).map((r) => <CompanyRow key={r.id} r={r} />)}</ul> : <p className="panel p-8 text-center">No company matches these filters. Remove one, or clear them all.</p>}
      {pages > 1 ? <nav aria-label="Pages" className="flex items-center justify-center gap-3">{page > 1 ? <Link className="btn" href={at(page - 1)}>Previous</Link> : null}<span>Page {page} of {pages}</span>{page < pages ? <Link className="btn" href={at(page + 1)}>Next</Link> : null}</nav> : null}
    </div>
  );
}
