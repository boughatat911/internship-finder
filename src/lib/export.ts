import writeXlsx from "write-excel-file/node";
import type { Row } from "./types";

export const COLUMNS = ["Company", "Match score", "Best track", "Country", "Role country", "City", "Remote", "Status", "Favorite", "Follow-up date", "Best role", "Role type", "Role link", "Start", "Months", "Deadline", "Pay", "Level asked", "Warnings", "Contact name", "Contact title", "Contact role", "Email", "Contact LinkedIn", "Contact source", "Contact verification", "Website", "Careers page", "Company LinkedIn", "Skills", "Why this score", "Company verification", "Last verified", "Notes"] as const;
type Cell = string | number;
/** One line per contact, so every published address is usable from the spreadsheet. */
export function toRecords(rows: Row[]): Record<(typeof COLUMNS)[number], Cell>[] {
  return rows.flatMap((r) => {
    const o = r.opportunities.find((x) => x.id === r.score_detail.bestOpportunity) ?? r.opportunities[0];
    return (r.contacts.length ? r.contacts : [null]).map((c) => ({
      Company: r.name, "Match score": r.score, "Best track": r.track, Country: r.country ?? "", "Role country": o?.country ?? "", City: r.city ?? "", Remote: r.remote || o?.remote ? "Yes" : "No", Status: r.app.status, Favorite: r.app.favorite ? "Yes" : "No", "Follow-up date": r.app.follow_up_at ?? "",
      "Best role": o?.title ?? "", "Role type": o?.type ?? "", "Role link": o?.url ?? "", Start: o?.start_date ?? "", Months: o?.months ?? "", Deadline: o?.deadline ?? "", Pay: o?.paid ?? "", "Level asked": o?.level ?? "", Warnings: r.score_detail.warnings.join("; "),
      "Contact name": c?.name ?? "", "Contact title": c?.title ?? "", "Contact role": c?.role ?? "", Email: c?.email ?? "", "Contact LinkedIn": c?.linkedin_url ?? "", "Contact source": c?.source_url ?? "", "Contact verification": c?.verification ?? "",
      Website: r.website ?? "", "Careers page": r.careers_url ?? "", "Company LinkedIn": r.linkedin_url ?? "", Skills: r.skills.join(", "), "Why this score": r.score_detail.parts.map((p) => `${p.label} ${p.points}/${p.max}: ${p.why}`).join(" | "), "Company verification": r.verification, "Last verified": r.last_verified?.slice(0, 10) ?? "", Notes: r.app.notes,
    }));
  });
}
/** Scraped text could start a spreadsheet formula; a leading quote keeps it as text. */
export const neutral = (v: Cell): Cell => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? "'" + v : v);
export function toCsv(rows: Row[]): string {
  const q = (v: Cell) => { const s = String(neutral(v)); return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "\uFEFF" + [COLUMNS.join(","), ...toRecords(rows).map((r) => COLUMNS.map((c) => q(r[c])).join(","))].join("\r\n") + "\r\n";
}
export const toJson = (rows: Row[]) => JSON.stringify({ exported_at: new Date().toISOString(), count: rows.length, companies: rows }, null, 2);
export async function toXlsx(rows: Row[]): Promise<Buffer> {
  const wide: Record<string, number> = { Company: 26, "Best role": 46, "Role link": 34, Warnings: 40, Email: 30, "Why this score": 60, Skills: 34, Notes: 30, "Contact LinkedIn": 34, "Contact source": 34, Website: 26, "Careers page": 34 };
  const head = COLUMNS.map((value) => ({ value, fontWeight: "bold" as const, backgroundColor: "#E6EEF0" }));
  const body = toRecords(rows).map((r) => COLUMNS.map((c) => { const v = neutral(r[c]); return typeof v === "number" ? { type: Number, value: v } : { type: String, value: v.slice(0, 32000) }; }));
  const out = writeXlsx([head, ...body] as never, { columns: COLUMNS.map((c) => ({ width: wide[c] ?? 16 })), stickyRowsCount: 1, sheet: "Internships" } as never) as unknown as { toBuffer?: () => Promise<Buffer> };
  return typeof out.toBuffer === "function" ? out.toBuffer() : ((await out) as unknown as Buffer);
}
