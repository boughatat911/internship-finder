import { describe, expect, it, vi } from "vitest";
import { nameNear, roleRank } from "../pipeline/build";
import { emailKind, emailsIn } from "../pipeline/enrich";
import { factsOf } from "../pipeline/facts";
import { countryOf, region } from "../pipeline/geo";
import { getList, parseRobots, robotsAllows } from "../pipeline/http";
import { parseHn } from "../pipeline/sources";
import { isTechTitle, skillsIn } from "../pipeline/text";
describe("emails", () => {
  const found = (h: string, d = "acme.com") => emailsIn(h, d).map((e) => e.email);
  it("reads links and text, for the company's own domain only", () => expect(found('<a href="mailto:jobs@acme.com">Write</a> or hr@acme.com, partner@other.com')).toEqual(["jobs@acme.com", "hr@acme.com"]));
  it("skips an address cut by an accent", () => expect(found("<p>intégration.ecom@acme.com</p>")).toEqual([]));
  it("tells recruiting, general and personal boxes apart", () => { expect(emailKind("careers@acme.com")).toBe("recruiting"); expect(emailKind("dl.talentacquisition@acme.com")).toBe("recruiting"); expect(emailKind("contact@acme.com")).toBe("general"); expect(emailKind("jane.sample@acme.com")).toBe("person?"); });
  it("takes a name only when it is printed next to the address", () => { expect(nameNear("questions. Jane Sample Recruitment Specialist jane.sample@acme.com", "jane.sample")).toEqual({ name: "Jane Sample", title: "Recruitment Specialist" }); expect(nameNear("write to jane.sample@acme.com", "jane.sample")).toBeNull(); });
});
describe("job facts", () => {
  it("reads duration, level and pay", () => { const f = factsOf("Stage développeur", "Stage de 4 à 6 mois, Bac+2 à Bac+5, 900 € brut par mois"); expect(f.months).toBe("4-6"); expect(f.level).toBe("Bac+2 to Bac+5"); expect(f.paid).toContain("900"); });
  it("flags blockers", () => { expect(factsOf("Intern", "U.S. citizenship and security clearance are required").warnings.join()).toMatch(/clearance/); expect(factsOf("Intern", "We cannot offer visa sponsorship").warnings).toContain("No visa sponsorship"); });
  it("says nothing when the text says nothing", () => expect(factsOf("Intern", "Join us")).toEqual({ months: null, start: null, level: null, paid: null, warnings: [] }));
  it("ranks relevant roles above others", () => { expect(roleRank("Data engineer internship")).toBeGreaterThan(3); expect(roleRank("Front-end internship")).toBe(0); expect(roleRank("Senior machine learning manager")).toBeLessThan(2); expect(roleRank("Data center technician")).toBeLessThan(0); expect(isTechTitle("Data Scientist Intern")).toBe(true); expect(isTechTitle("Sales intern")).toBe(false); });
});
describe("sources", () => {
  it("parses a hiring post and ignores job seekers", () => { const p = parseHn('Acme | Backend Engineer | Remote (EU) | Full-time | <a href="https://acme.com">https://acme.com</a><p>TypeScript and PostgreSQL. Email jobs@acme.com', 1, "2026-12-01T00:00:00Z"); expect(p?.name).toBe("Acme"); expect(p?.domain).toBe("acme.com"); expect(p?.contacts[0].email).toBe("jobs@acme.com"); expect(parseHn("SEEKING WORK | Remote | me@mail.com", 2, "2026-12-01T00:00:00Z")).toBeNull(); });
  it("maps places to countries", () => { expect(countryOf("Casablanca, Maroc")).toBe("Morocco"); expect(region("Poland", "Morocco")).toBe("EU"); expect(countryOf("Mars")).toBeNull(); });
  it("does not read C or Java into other words", () => { expect(skillsIn("JavaScript and Section C of the contract")).not.toContain("Java"); expect(skillsIn("C++ and Linux")).toEqual(expect.arrayContaining(["C++", "Linux"])); });
  it("obeys robots.txt", () => { const r = parseRobots("User-agent: *\nDisallow: /private\nAllow: /private/jobs"); expect(robotsAllows(r, "/private/x")).toBe(false); expect(robotsAllows(r, "/private/jobs")).toBe(true); expect(robotsAllows(r, "/")).toBe(true); });
});
describe("lists the run depends on", () => {
  const opt = { maxAgeH: 0, timeout: 1000 }, url = () => `https://hn.algolia.com/test-${Math.random()}`;
  it("tries again after a dropped connection", async () => { const f = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(new Response("ok")); expect(await getList(url(), opt, 1)).toBe("ok"); expect(f).toHaveBeenCalledTimes(2); f.mockRestore(); });
  it("uses the last good copy, and otherwise fails instead of reporting an empty list", async () => { const u = url(), f = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("old copy")); await getList(u, opt, 1); f.mockRejectedValue(new Error("timeout")); expect(await getList(u, opt, 1)).toBe("old copy"); await expect(getList(url(), opt, 1)).rejects.toThrow("did not answer"); f.mockRestore(); });
});
