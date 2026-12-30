import { toCsv, toJson, toXlsx } from "@/lib/export";
import { applyFilters, readFilters } from "@/lib/filters";
import { allRows, today } from "@/lib/queries";

export async function GET(req: Request) {
  const p = Object.fromEntries(new URL(req.url).searchParams), rows = applyFilters(allRows(), readFilters(p));
  const file = (ext: string, type: string) => ({ headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="internships-${today()}.${ext}"`, "Cache-Control": "no-store" } });
  if (p.format === "json") return new Response(toJson(rows), file("json", "application/json; charset=utf-8"));
  if (p.format === "xlsx") return new Response(new Uint8Array(await toXlsx(rows)), file("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
  if (p.format === "csv") return new Response(toCsv(rows), file("csv", "text/csv; charset=utf-8"));
  return new Response("Use format=csv, json or xlsx", { status: 400 });
}
