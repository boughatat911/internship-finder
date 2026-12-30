import { STATUSES, type Row } from "./types";

export type Filters = Partial<Record<"q" | "country" | "skill" | "type" | "role" | "status" | "verification" | "track" | "band" | "remote" | "fav" | "email" | "sort", string>>;
export const FILTER_KEYS = ["q", "country", "skill", "type", "role", "status", "verification", "track", "band", "remote", "fav", "email", "sort"] as const;
export const TYPES = { internship: "Open internship", spontaneous: "Spontaneous application", junior: "Open junior role", none: "Nothing published" } as const;
export const BANDS = ["80–100", "65–79", "50–64", "35–49", "0–34"] as const;
export const SORTS = { score: "Best match", deadline: "Nearest deadline", name: "Name", updated: "Recently updated" } as const;

export const bandOf = (n: number) => (n >= 80 ? BANDS[0] : n >= 65 ? BANDS[1] : n >= 50 ? BANDS[2] : n >= 35 ? BANDS[3] : BANDS[4]);
export const typeOf = (r: Row): keyof typeof TYPES => (r.opportunities.some((o) => o.type === "internship") ? "internship" : r.spontaneous_url ? "spontaneous" : r.opportunities.length ? "junior" : "none");
export const bestOf = (r: Row) => r.opportunities.find((o) => o.id === r.score_detail.bestOpportunity) ?? null;
/** A company can hire outside its home country, so both places count. */
export const countriesOf = (r: Row) => [...new Set([r.country, ...r.opportunities.map((o) => o.country)].filter((x): x is string => !!x))];
const isRemote = (r: Row) => !!r.remote || r.opportunities.some((o) => o.remote);
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function readFilters(p: Record<string, string | string[] | undefined>): Filters {
  const f: Filters = {};
  for (const k of FILTER_KEYS) { const v = p[k]; const s = Array.isArray(v) ? v[0] : v; if (s) f[k] = s; }
  return f;
}
export function applyFilters(rows: Row[], f: Filters): Row[] {
  const words = plain(f.q ?? "").split(/\s+/).filter(Boolean);
  const out = rows.filter((r) => {
    if (f.country && !countriesOf(r).includes(f.country)) return false;
    if (f.skill && !r.skills.includes(f.skill) && !r.opportunities.some((o) => o.skills.includes(f.skill!))) return false;
    if (f.type && typeOf(r) !== f.type) return false;
    if (f.role && !r.contacts.some((c) => c.role === f.role)) return false;
    if (f.status && r.app.status !== f.status) return false;
    if (f.verification && r.verification !== f.verification) return false;
    if (f.track && r.track !== f.track) return false;
    if (f.band && bandOf(r.score) !== f.band) return false;
    if (f.remote && !isRemote(r)) return false;
    if (f.fav && !r.app.favorite) return false;
    if (f.email && !r.contacts.some((c) => c.email)) return false;
    if (!words.length) return true;
    const hay = plain([r.name, r.domain, r.city, r.description, r.app.notes, ...countriesOf(r), ...r.skills, ...r.opportunities.map((o) => `${o.title} ${o.location ?? ""}`), ...r.contacts.map((c) => `${c.name ?? ""} ${c.title ?? ""} ${c.email ?? ""}`)].filter(Boolean).join(" "));
    return words.every((w) => hay.includes(w));
  });
  const dl = (r: Row) => bestOf(r)?.deadline ?? "9999";
  if (f.sort === "name") out.sort((a, b) => a.name.localeCompare(b.name));
  else if (f.sort === "deadline") out.sort((a, b) => dl(a).localeCompare(dl(b)) || b.score - a.score);
  else if (f.sort === "updated") out.sort((a, b) => (b.app.updated_at ?? "").localeCompare(a.app.updated_at ?? ""));
  return out;
}
export const count = <T extends string>(rows: Row[], of: (r: Row) => T) => { const m = new Map<T, number>(); for (const r of rows) m.set(of(r), (m.get(of(r)) ?? 0) + 1); return m; };
export { STATUSES };
