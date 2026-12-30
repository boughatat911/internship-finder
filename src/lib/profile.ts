import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { profileSchema, type Profile } from "./profile-schema";

export type { Profile } from "./profile-schema";
export const profileDir = () => path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.FINDER_PROFILE ?? "profile");
export const profileFile = (name: string) => path.join(profileDir(), name);
export class ProfileError extends Error {}

let memo: { key: string; profile: Profile } | null = null;
/** The person this copy works for. Read again when the file changes. */
export function getProfile(): Profile {
  const file = profileFile("profile.json");
  if (!existsSync(file)) throw new ProfileError("No profile yet. Open this folder in Claude Code and type /setup, then give it your CV and GitHub username.");
  const key = file + statSync(file).mtimeMs;
  if (memo?.key === key) return memo.profile;
  let raw: unknown;
  try { raw = JSON.parse(readFileSync(file, "utf8")); } catch (e) { throw new ProfileError(`${file} is not valid JSON: ${(e as Error).message}`); }
  const r = profileSchema.safeParse(raw);
  if (!r.success) throw new ProfileError(`${file} needs a correction:\n${r.error.issues.map((i) => `  ${i.path.join(".") || "profile"}: ${i.message}`).join("\n")}`);
  memo = { key, profile: r.data };
  return r.data;
}
/** Null when the profile is ready, otherwise what to do about it. */
export function profileProblem(): string | null { try { getProfile(); return null; } catch (e) { if (e instanceof ProfileError) return e.message; throw e; } }
/** Optional companion files: emails.json, curated.json, people.json, prior-applications.json. */
export const personal = <T>(name: string, none: T): T => (existsSync(profileFile(name)) ? (JSON.parse(readFileSync(profileFile(name), "utf8")) as T) : none);
export const trackLabel = (id: string) => getProfile().tracks.find((t) => t.id === id)?.label ?? id;
export const any = (list: string[]) => (list.length ? new RegExp(list.join("|"), "i") : /(?!)/);
