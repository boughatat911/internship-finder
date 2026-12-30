import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Polite HTTP client: robots.txt, per-host spacing, disk cache, and no retry once a host blocks us. */
const CACHE = process.env.FINDER_CACHE ?? path.join(process.cwd(), "data", "cache");
const UA = "InternshipFinder/1.0 (personal job research tool)";
const UA_TOKEN = "internshipfinder";
mkdirSync(CACHE, { recursive: true });

/** Documented public job APIs, meant for programmatic use. Everything else goes through robots.txt. */
const PUBLIC_APIS = new Set([
  "boards-api.greenhouse.io", "api.lever.co", "api.eu.lever.co", "api.ashbyhq.com", "api.smartrecruiters.com",
  "hn.algolia.com", "yc-oss.github.io", "remotive.com", "www.arbeitnow.com", "raw.githubusercontent.com",
]);
const spacing = (host: string) => (PUBLIC_APIS.has(host) ? 150 : 1000);

export type Page = { url: string; status: number; body: string; fetchedAt: string; error?: string };
const nextSlot = new Map<string, number>();
const blocked = new Set<string>();
export const blockedHosts = () => [...blocked];

let active = 0;
const waiting: (() => void)[] = [];
const MAX = 24;
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX) await new Promise<void>((r) => waiting.push(r));
  else active++;
  try { return await fn(); } finally { const n = waiting.shift(); if (n) n(); else active--; }
}

async function raw(url: string, timeout = 10000): Promise<Page> {
  const host = new URL(url).host;
  const now = Date.now();
  const at = Math.max(now, nextSlot.get(host) ?? 0);
  nextSlot.set(host, at + spacing(host));
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
  return slot(async () => {
    const fetchedAt = new Date().toISOString();
    try {
      const r = await fetch(url, {
        headers: { "user-agent": UA, accept: "text/html,application/json,application/xml;q=0.9,*/*;q=0.5", "accept-language": "en,fr;q=0.8" },
        redirect: "follow", signal: AbortSignal.timeout(timeout),
      });
      return { url: r.url || url, status: r.status, body: await r.text(), fetchedAt };
    } catch (e) {
      return { url, status: 0, body: "", fetchedAt, error: String((e as Error).cause ?? e).slice(0, 200) };
    }
  });
}

type Rule = { allow: boolean; pattern: string };
export function parseRobots(txt: string): Rule[] {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let cur: { agents: string[]; rules: Rule[] } | null = null;
  let lastAgent = false;
  for (const line of txt.split(/\r?\n/)) {
    const m = line.replace(/#.*/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const k = m[1].toLowerCase();
    if (k === "user-agent") {
      if (!cur || !lastAgent) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(m[2].toLowerCase());
      lastAgent = true;
    } else {
      lastAgent = false;
      if (cur && (k === "allow" || k === "disallow") && m[2]) cur.rules.push({ allow: k === "allow", pattern: m[2] });
    }
  }
  const own = groups.filter((g) => g.agents.includes(UA_TOKEN));
  return (own.length ? own : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
}
export function robotsAllows(rules: Rule[], pathname: string): boolean {
  let best: Rule | null = null;
  for (const r of rules) {
    const re = new RegExp("^" + r.pattern.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\?\$$/, "$"));
    if (!re.test(pathname)) continue;
    if (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}
const robots = new Map<string, Promise<Rule[] | "down">>();
function robotsFor(origin: string, maxAge: number) {
  if (!robots.has(origin))
    robots.set(origin, cached(origin + "/robots.txt", maxAge, 8000).then((p) => {
      if (p.status === 200 && !/^\s*</.test(p.body)) return parseRobots(p.body);
      return p.status === 0 || p.status >= 500 ? "down" : [];
    }));
  return robots.get(origin)!;
}

async function cached(url: string, maxAgeH: number, timeout?: number): Promise<Page> {
  const f = path.join(CACHE, createHash("sha1").update(url).digest("hex") + ".json");
  try {
    const age = (Date.now() - statSync(f).mtimeMs) / 3600e3;
    if (age < maxAgeH) { const p = JSON.parse(readFileSync(f, "utf8")) as Page; if (p.status !== 0 || age < 1) return p; }
  } catch { /* not cached yet */ }
  let p = await raw(url, timeout);
  if (p.status === 0) p = await raw(url, timeout); // one retry for a dropped connection
  if (p.status !== 429) writeFileSync(f, JSON.stringify(p)); // an unreachable host is only remembered for an hour
  return p;
}

export async function get(url: string, opt: { maxAgeH?: number; timeout?: number } = {}): Promise<Page> {
  const u = new URL(url);
  const age = opt.maxAgeH ?? 72;
  const no = (error: string): Page => ({ url, status: 0, body: "", fetchedAt: new Date().toISOString(), error });
  if (blocked.has(u.host)) return no("host blocked us earlier in this run");
  if (!PUBLIC_APIS.has(u.host)) {
    const r = await robotsFor(u.origin, age);
    if (r === "down") return no("host unreachable");
    if (!robotsAllows(r, u.pathname + u.search)) return no("disallowed by robots.txt");
  }
  const p = await cached(url, age, opt.timeout);
  if (p.status === 403 || p.status === 429) blocked.add(u.host);
  return p;
}
export async function getJson<T>(url: string, opt?: { maxAgeH?: number; timeout?: number }): Promise<T | null> {
  const p = await get(url, opt);
  if (p.status !== 200) return null;
  try { return JSON.parse(p.body) as T; } catch { return null; }
}
/** For the few lists the whole run depends on: tries again after a pause, falls back to the last good copy, and fails loudly. */
export async function getList(url: string, opt: { maxAgeH: number; timeout: number }, pause = 3000): Promise<string> {
  const f = path.join(CACHE, createHash("sha1").update(url).digest("hex") + ".json");
  let old: Page | null = null;
  try { old = JSON.parse(readFileSync(f, "utf8")) as Page; if (old.status !== 200) old = null; else if (Date.now() - statSync(f).mtimeMs < opt.maxAgeH * 3600e3) return old.body; } catch { /* not cached yet */ }
  let why = "";
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((r) => setTimeout(r, pause * i));
    const p = await raw(url, opt.timeout);
    if (p.status === 200) { writeFileSync(f, JSON.stringify(p)); return p.body; }
    why = p.error ?? `HTTP ${p.status}`;
    if (p.status === 403 || p.status === 404 || p.status === 429) break; // refused or gone: asking again is pointless
  }
  if (old) { console.warn(`  ${new URL(url).host} did not answer; using the copy from ${old.fetchedAt.slice(0, 10)}`); return old.body; }
  throw new Error(`${new URL(url).host} did not answer (${why})`);
}
export const getJsonList = async <T>(url: string, opt: { maxAgeH: number; timeout: number }) => JSON.parse(await getList(url, opt)) as T;
export async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}
