export const normalizeDomain = (d: string | null | undefined) => (d ? d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0] || null : null);
export const normalizeName = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)/g, " ").replace(/\b(sarl|sas|sa|inc|ltd|gmbh|llc|group|groupe|technologies|technology|labs?|maroc|morocco|france|software)\b/g, " ").replace(/[^a-z0-9]/g, "");
function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
  return d[b.length];
}
/** Same domain = same company (merged on import). Similar names go to a review list for the user to decide. */
export function similarPairs(list: { id: string; name: string }[]): { a: string; b: string; reason: string }[] {
  const n = list.map((c) => ({ id: c.id, name: c.name, k: normalizeName(c.name) })).filter((c) => c.k.length > 2);
  const out: { a: string; b: string; reason: string }[] = [];
  for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) {
    const a = n[i], b = n[j];
    const same = a.k === b.k, close = Math.min(a.k.length, b.k.length) > 6 && Math.abs(a.k.length - b.k.length) < 2 && distance(a.k, b.k) === 1;
    if (same || close) { const [x, y] = [a, b].sort((p, q) => p.id.localeCompare(q.id)); out.push({ a: x.id, b: y.id, reason: same ? "Same name after removing suffixes" : "Names differ by one letter" }); }
  }
  return out;
}
