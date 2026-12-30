import { get, pool } from "./http";
import { textOf } from "./text";
/** Research helper: npm exec tsx pipeline/peek.ts [-n chars] [-g regex] url... prints a page's text (robots.txt respected). */
const a = process.argv.slice(2);
let n = 1500, g: RegExp | null = null;
while (a[0]?.startsWith("-")) { const f = a.shift(); const v = a.shift()!; if (f === "-n") n = +v; if (f === "-g") g = new RegExp(v, "gi"); }
const out = await pool(a, 12, async (u) => {
  const p = await get(u);
  const t = textOf(p.body);
  const mail = [...new Set(p.body.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? [])].filter((e) => !/\.(png|jpg|svg|webp)$|sentry|example/.test(e)).slice(0, 12);
  const body = g ? [...t.matchAll(g)].slice(0, 6).map((m) => "… " + t.slice(Math.max(0, m.index! - 200), m.index! + 400)).join("\n") : t.slice(0, n);
  return `### ${u} → ${p.status} ${p.error ?? ""} (${t.length})\nMAIL ${mail.join(" ")}\n${body}`;
});
console.log(out.join("\n\n"));
