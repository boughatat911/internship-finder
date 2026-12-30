import { describe, expect, it } from "vitest";
import { getProfile, type Profile } from "../src/lib/profile";
import { scoreCompany, startMonth } from "../src/lib/scoring";
const me = getProfile(); // the invented data student in profile/example
const co = { skills: ["Python", "Machine Learning", "Pandas"], country: "Portugal", region: "Portugal", remote: 0, careers_url: "https://x.example/c", spontaneous_url: null, interns_url: null };
const opp = { id: "o", title: "Machine learning intern", type: "internship" as const, skills: ["Python", "Machine Learning", "PyTorch"], country: "Portugal", remote: 0, location: "Lisbon", start_date: null as string | null, months: "3-6", deadline: null as string | null, level: null as string | null, warnings: [] as string[], posted: null, verification: "verified" as const, active: 1 };
const inbox = { kind: "inbox" as const, role: "Recruiting inbox" as const, email: "jobs@example.com", linkedin_url: null, name: null, verification: "verified" as const };
const total = (o: Partial<typeof opp>, c: Partial<typeof co> = {}, p: Profile = me) => scoreCompany({ ...co, ...c }, [{ ...opp, ...o } as never], [inbox], p);
const part = (s: ReturnType<typeof total>, key: string) => s.detail.parts.find((x) => x.key === key)!;
describe("match score", () => {
  it("adds up its parts and explains each of them", () => { const s = total({}); expect(s.score).toBe(s.detail.parts.reduce((a, p) => a + p.points, 0)); expect(s.detail.parts.reduce((a, p) => a + p.max, 0)).toBe(100); expect(s.detail.parts.every((p) => p.why.length > 5)).toBe(true); expect(s.score).toBeGreaterThan(85); expect(s.track).toBe("ml"); });
  it("follows the location order of the profile", () => { const [pt, fr, uk, us] = ["Portugal", "France", "United Kingdom", "United States"].map((country) => total({ country }, { country }).score); expect(pt).toBeGreaterThan(fr); expect(fr).toBeGreaterThan(uk); expect(uk).toBeGreaterThanOrEqual(us); });
  it("limits roles with hard blockers", () => {
    expect(total({ warnings: ["Citizenship or security clearance required"] }).score).toBeLessThanOrEqual(25);
    expect(total({ deadline: "2020-01-01" }).score).toBeLessThanOrEqual(74);
    expect(total({ verification: "unverified" as never }).score).toBeLessThanOrEqual(75);
    expect(total({ level: "Final year (Bac+5)" }).score).toBeLessThanOrEqual(78);
  });
  it("does not warn when the level is accepted or the student is in the final year", () => { expect(total({ level: "Bac+3 to Bac+5" }).detail.warnings).toEqual([]); expect(total({ level: "Final year (Bac+5)" }, {}, { ...me, school: { ...me.school, finalYear: true } }).detail.warnings).toEqual([]); });
  it("does not count an unverified email as a contact route", () => { const s = scoreCompany(co, [], [{ ...inbox, verification: "unverified" }], me); expect(part(s, "contact").points).toBe(3); });
  it("does not present a company without an internship as a top match", () => expect(scoreCompany(co, [], [inbox], me).score).toBeLessThanOrEqual(74));
  it("compares start dates with the dates in the profile", () => {
    expect(startMonth("Summer 2027", me)).toBe("2027-06"); expect(startMonth("2027-01-06", me)).toBe("2027-01"); expect(startMonth("soon", me)).toBeNull();
    expect(part(total({ start_date: "Summer 2027" }), "feasibility").why).toContain("starts Summer 2027"); expect(total({ start_date: "2027-02" }).score).toBeLessThanOrEqual(60); expect(total({ start_date: "2027-11" }).score).toBeLessThanOrEqual(60);
  });
  it("applies a visa limit only to people who need a visa", () => {
    const american: Profile = { ...me, location: { ...me.location, home: "United States", places: [{ place: "United States", points: 15, visa: "none" }] } };
    const us = { country: "United States" };
    expect(total(us, us).score).toBeLessThanOrEqual(60); expect(total(us, us, american).score).toBeGreaterThan(85); expect(total({ ...us, remote: 1 }, us, american).detail.cap).toBeUndefined();
  });
  it("asks for a local language only when the profile lacks it", () => { const w = { warnings: ["German probably required"] }; expect(part(total(w), "feasibility").why).toContain("local language"); expect(part(total(w, {}, { ...me, languages: ["German"] }), "feasibility").why).not.toContain("local language"); });
});
