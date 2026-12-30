import type { Profile } from "./profile-schema";

export const EU = new Set(["France", "Germany", "Netherlands", "Belgium", "Spain", "Portugal", "Italy", "Ireland", "Poland", "Sweden", "Denmark", "Finland", "Austria", "Czechia", "Romania", "Estonia", "Lithuania", "Latvia", "Greece", "Hungary", "Croatia", "Bulgaria", "Luxembourg", "Slovakia", "Cyprus", "Malta", "Slovenia"]);
export const NORTH_AMERICA = new Set(["United States", "Canada"]);
type Place = { points: number; visa: Profile["location"]["other"]["visa"]; why: string };
/** What a country means for this person: how attractive it is and what paperwork it takes. */
export function placeOf(country: string | null, p: Profile): Place {
  const { home, places, other } = p.location;
  if (!country) return { points: other.points, visa: "none", why: "Location not published" };
  const own = places.find((x) => x.place === country), eu = EU.has(country) ? places.find((x) => x.place === "European Union") : undefined, hit = own ?? eu;
  if (!hit) return { ...other, why: country };
  return { points: hit.points, visa: hit.visa, why: hit.why ?? (country === home ? `In ${country}` : hit === eu ? `European Union (${country})` : hit.visa === "sponsor" ? `${country}; visa sponsorship needed` : country) };
}
/** Worth reading in worldwide lists: at least a third of the location points. */
export const reachable = (country: string | null, p: Profile) => !!country && placeOf(country, p).points >= 5;
/** Remote roles in the US or Canada are normally limited to people who may work there. */
export const remoteLocked = (country: string | null, p: Profile) => !!country && NORTH_AMERICA.has(country) && placeOf(country, p).visa !== "none";
