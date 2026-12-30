import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
process.env.FINDER_DB = path.join(mkdtempSync(path.join(tmpdir(), "finder-")), "t.db");
const q = await import("../src/lib/queries");
const { save } = await import("../pipeline/build");
const { applyFilters } = await import("../src/lib/filters");
const { neutral, toCsv, toJson, toRecords, toXlsx } = await import("../src/lib/export");
const { similarPairs, normalizeDomain } = await import("../src/lib/dedupe");
const { MESSAGE_TYPES, render } = await import("../src/lib/messages");
const { getProfile } = await import("../src/lib/profile");
const me = getProfile();
const at = "2026-12-30T10:00:00Z";
const draft = (id: string, name: string, x = {}) => ({ id, name, domain: `${id}.com`, website: `https://${id}.com`, careers: null, linkedin: null, country: "Morocco", city: "Rabat", remote: false, size: null, description: "=1+1", skills: ["NestJS"], spontaneous: null, interns: null, via: "test", opps: [], contacts: [{ id: "k" + id, kind: "inbox" as const, role: "Recruiting inbox" as const, name: null, title: null, email: `rh@${id}.com`, linkedin_url: null, country: null, city: null, source_url: `https://${id}.com`, snippet: `rh@${id}.com`, verification: "verified" as const, last_verified: at }], software: true, sources: [{ url: `https://${id}.com`, label: "Company website", snippet: null, at }], reachable: true, curated: false, ...x });
const five = () => ["alpha", "bravo", "carol", "delta", "echo"].map((n) => draft(n, n));

describe("pipeline and user data", () => {
  it("can run twice without duplicates or lost work", () => {
    save(five(), at, undefined, [{ id: "alpha", type: "cold", lang: "en", subject: "S", body: "written" }]);
    q.setStatus("alpha", "Email sent"); q.setFavorite("alpha", true); q.setNotes("alpha", "my note"); q.saveMessage("alpha", "cold", "en", "Mine", "my text");
    const s = save(five(), at, undefined, [{ id: "alpha", type: "cold", lang: "en", subject: "S", body: "written again" }]);
    expect(s.created).toBe(0); expect(q.allRows()).toHaveLength(5);
    const r = q.getRow("alpha")!;
    expect(r.app).toMatchObject({ status: "Email sent", favorite: 1, notes: "my note", contacted_at: q.today(), follow_up_at: q.today(7) }); expect(r.contacts).toHaveLength(1);
    expect(q.getMessages("alpha")[0]).toMatchObject({ body: "my text", origin: "user" });
  });
  it("removes vanished companies only when the user has not worked on them", () => {
    save([...five().slice(1, 5), draft("foxtrot", "foxtrot"), draft("golf", "golf"), draft("hotel", "hotel"), draft("india", "india")], at);
    expect(q.getRow("alpha")).not.toBeNull();
    save([...five().slice(2, 5), draft("foxtrot", "foxtrot"), draft("golf", "golf"), draft("hotel", "hotel"), draft("india", "india"), draft("juliet", "juliet")], at);
    expect(q.getRow("bravo")).toBeNull(); expect(q.getRow("alpha")).not.toBeNull();
    save([draft("carol", "carol")], at); expect(q.allRows().length).toBeGreaterThan(5);
  });
  it("clears the reminder when a company answers", () => { q.setStatus("carol", "Email sent"); q.setStatus("carol", "Rejected"); expect(q.getRow("carol")!.app.follow_up_at).toBeNull(); });
  it("hides a duplicate and can bring it back", () => { const n = q.allRows().length; q.decideDuplicate("carol", "delta", "carol"); expect(q.allRows()).toHaveLength(n - 1); q.restoreDuplicate("delta"); expect(q.allRows()).toHaveLength(n); });
});
describe("filters and exports", () => {
  it("combines filters and ignores accents", () => { const rows = q.allRows(); expect(applyFilters(rows, { q: "CAROL nestjs" })).toHaveLength(1); expect(applyFilters(rows, { country: "France" })).toHaveLength(0); expect(applyFilters(rows, { role: "Recruiting inbox", skill: "NestJS" })).toHaveLength(rows.length); });
  it("neutralises formulas", () => { expect(neutral("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)"); expect(neutral("+212")).toBe("'+212"); expect(neutral(5)).toBe(5); });
  it("exports every record in all three formats", async () => { const rows = q.allRows(); expect(toCsv(rows).trim().split("\r\n")).toHaveLength(toRecords(rows).length + 1); expect(JSON.parse(toJson(rows)).count).toBe(rows.length); const x = await toXlsx(rows); expect(x.subarray(0, 2).toString()).toBe("PK"); });
  it("detects similar names, not different ones", () => { expect(similarPairs([{ id: "a", name: "Acme Technologies" }, { id: "b", name: "Acme SARL" }, { id: "c", name: "Zenith" }])).toHaveLength(1); expect(normalizeDomain("https://www.Acme.com/x?y")).toBe("acme.com"); });
});
describe("messages", () => {
  const company = { name: "A Company With A Very Long Name For Testing Limits", country: "France", region: "EU" };
  const all = me.tracks.map((t) => t.id).flatMap((track) => (["en", "fr"] as const).flatMap((lang) => (Object.keys(MESSAGE_TYPES) as (keyof typeof MESSAGE_TYPES)[]).map((type) => ({ type, ...render(type, lang, { company: { ...company, track }, opp: null, contact: { name: "Maximiliana Longname", kind: "person" } }, me) }))));
  it("keeps LinkedIn requests within 300 characters", () => { for (const m of all.filter((x) => x.type === "linkedin")) expect(m.body.length).toBeLessThanOrEqual(300); });
  it("leaves no gap and signs every message", () => { for (const m of all) { expect(m.body).not.toMatch(/undefined|null|\{\{|\$\{/i); expect(m.body).toContain(me.firstName); } });
});
