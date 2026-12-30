import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { dictionary } from "../pipeline/text";
import { cvFor, defaultLang, render } from "../src/lib/messages";
import { placeOf, reachable, remoteLocked } from "../src/lib/places";
import { getProfile, profileProblem } from "../src/lib/profile";
const EXAMPLE = "profile/example", raw = () => JSON.parse(readFileSync(EXAMPLE + "/profile.json", "utf8"));
const use = (x: unknown) => { const d = mkdtempSync(path.join(tmpdir(), "profile-")); if (x !== undefined) writeFileSync(path.join(d, "profile.json"), typeof x === "string" ? x : JSON.stringify(x)); process.env.FINDER_PROFILE = d; };
afterEach(() => { process.env.FINDER_PROFILE = EXAMPLE; });
describe("profile", () => {
  it("accepts the example", () => expect(profileProblem()).toBeNull());
  it("says what to do when it is missing or broken", () => {
    use(undefined); expect(profileProblem()).toContain("/setup");
    use("{ nope"); expect(profileProblem()).toContain("not valid JSON");
    const p = raw(); p.location.home = "Spain"; p.roles.want = ["c++("]; p.messageLanguages = ["en", "fr"]; delete p.tracks[0].proof.fr; use(p);
    const m = profileProblem()!; expect(m).toContain("roles.want.0"); p.roles.want = ["data"]; use(p); expect(profileProblem()).toMatch(/home country, Spain/); expect(profileProblem()).toMatch(/tracks.ml.proof: needs a French text/);
  });
  it("reads a corrected file again", () => { const p = raw(); use(p); expect(getProfile().name).toBe("Alex Example"); p.name = "Sam Example"; use(p); expect(getProfile().name).toBe("Sam Example"); });
  it("adds only the skills this person uses to the dictionary", () => { const n = dictionary().map(([x]) => x); expect(n).toContain("Pandas"); expect(n).not.toContain("Figma"); const p = raw(); p.skills.known.push("Qlik"); p.skills.patterns = { Qlik: "\\bqlik" }; use(p); expect(dictionary().find(([x]) => x === "Qlik")![1].test("QlikView")).toBe(true); });
});
describe("places", () => {
  const p = getProfile();
  it("uses the country first, then the European Union, then the default", () => { expect(placeOf("Portugal", p)).toMatchObject({ points: 15, visa: "none" }); expect(placeOf("France", p).why).toBe("European Union (France)"); expect(placeOf("Japan", p)).toMatchObject({ points: 3, visa: "hard" }); expect(placeOf(null, p).why).toBe("Location not published"); });
  it("knows which countries are worth reading and where remote work is locked", () => { expect(reachable("France", p)).toBe(true); expect(reachable("Japan", p)).toBe(false); expect(remoteLocked("United States", p)).toBe(true); expect(remoteLocked("France", p)).toBe(false); });
});
describe("messages follow the profile", () => {
  const p = getProfile(), ctx = { company: { name: "Acme", country: "Portugal", region: "Portugal", track: "data" } };
  it("uses its dates, school and projects", () => { const { body } = render("cold", "en", ctx, p); expect(body).toContain("available from June 2027 for a 3 to 6 month internship. My university can sign an internship agreement."); expect(body).toContain("team of three"); expect(body.endsWith("Alex Example")).toBe(true); });
  it("does not promise an agreement the school does not sign", () => expect(render("cold", "en", ctx, { ...p, agreement: false }).body).not.toMatch(/agreement|convention/));
  it("offers only the languages of the profile", () => { expect(defaultLang("France", p)).toBe("fr"); expect(defaultLang("France", { ...p, messageLanguages: ["en"] })).toBe("en"); });
  it("picks the CV by language and track", () => { const cv = [{ file: "fr-data.pdf", lang: "fr" as const, tracks: ["data"] }, { file: "all.pdf" }]; expect(cvFor("data", "fr", { ...p, cv })).toBe("fr-data.pdf"); expect(cvFor("ml", "fr", { ...p, cv })).toBe("all.pdf"); });
});
