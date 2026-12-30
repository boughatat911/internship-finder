import { EU } from "../src/lib/places";

const C: [string, string, RegExp][] = [
  ["Morocco", "MA", /\bmaroc|\bmorocco|casablanca|\brabat\b|\btanger|\btangier|marrakech|marrakesh|t[ée]touan|\bagadir|\boujda|b[ée]nguerir|k[ée]nitra|khouribga|sal[ée] technopolis|\bf[èe]s\b/i],
  ["France", "FR", /\bfrance\b|\bparis\b|\blyon\b|toulouse|\bnantes\b|\blille\b|bordeaux|grenoble|marseille|montpellier|rennes|strasbourg|sophia.antipolis|\bnice\b, |levallois|la d[ée]fense|puteaux|boulogne|issy|[îi]le-de-france|courbevoie|\bcaen\b|aix-en/i],
  ["Germany", "DE", /german|deutschland|berlin|munich|m[üu]nchen|hamburg|cologne|k[öo]ln|frankfurt|stuttgart|karlsruhe|leipzig|d[üu]sseldorf|dresden|freiburg|n[üu]rnberg|aachen/i],
  ["Netherlands", "NL", /netherlands|amsterdam|rotterdam|utrecht|eindhoven|delft|the hague|den haag/i],
  ["Belgium", "BE", /belgi|brussels|bruxelles|antwerp|ghent|\bgent\b|leuven|li[èe]ge/i],
  ["Spain", "ES", /\bspain|espa[ñn]a|barcelona|madrid|valencia|m[áa]laga|sevill|bilbao/i],
  ["Portugal", "PT", /portugal|lisbo|\bporto\b|\bbraga\b|coimbra/i], ["Italy", "IT", /\bital(y|ia)\b|\bmilan|\brome\b|\broma\b|\bturin|torino|bologna/i],
  ["Ireland", "IE", /\bireland|dublin|\bcork\b|galway/i], ["Poland", "PL", /poland|polska|warsaw|warszawa|krak[óo]w|wroc[łl]aw|gda[ńn]sk|pozna/i],
  ["Sweden", "SE", /sweden|stockholm|gothenburg|g[öo]teborg|malm[öo]/i], ["Denmark", "DK", /denmark|copenhagen|k[øo]benhavn|aarhus/i],
  ["Finland", "FI", /finland|helsinki|espoo|tampere/i], ["Austria", "AT", /austria|vienna|\bwien\b|\bgraz\b|\blinz\b/i],
  ["Czechia", "CZ", /czech|prague|praha|\bbrno\b/i], ["Romania", "RO", /romania|bucharest|bucure|cluj|timi[șs]oara|\bia[șs]i\b/i],
  ["Estonia", "EE", /estonia|tallinn|tartu/i], ["Lithuania", "LT", /lithuania|vilnius|kaunas/i], ["Latvia", "LV", /latvia|\briga\b/i],
  ["Greece", "GR", /greece|athens|thessaloniki/i], ["Hungary", "HU", /hungary|budapest/i], ["Croatia", "HR", /croatia|zagreb|\bsplit, /i],
  ["Bulgaria", "BG", /bulgaria|\bsofia\b/i], ["Luxembourg", "LU", /luxemb/i], ["Slovakia", "SK", /slovakia|bratislava/i], ["Cyprus", "CY", /cyprus|limassol|nicosia/i], ["Malta", "MT", /\bmalta\b/i], ["Slovenia", "SI", /slovenia|ljubljana/i],
  ["Switzerland", "CH", /switzerland|schweiz|suisse|z[üu]rich|geneva|gen[èe]ve|lausanne|\bbasel\b|\bbern\b/i], ["Norway", "NO", /norway|\boslo\b|trondheim/i],
  ["United Kingdom", "GB", /united kingdom|\buk\b|\bu\.k\.|london|england|scotland|manchester|cambridge, (uk|united|eng)|oxford|edinburgh|bristol|belfast|\bleeds\b|glasgow|cardiff/i],
  ["United States", "US", /united states|\busa?\b|\bu\.s\.|san francisco|new york|\bnyc\b|\bsf\b|seattle|boston|austin|palo alto|mountain view|los angeles|chicago|denver|atlanta|, [A-Z]{2}(\b|$)|california|texas|bay area/i],
  ["Canada", "CA", /canada|toronto|montr[ée]al|vancouver|ottawa|waterloo|qu[ée]bec/i], ["United Arab Emirates", "AE", /dubai|abu dhabi|emirates|\buae\b/i],
  ["Tunisia", "TN", /tunisi|\btunis\b/i], ["Senegal", "SN", /s[ée]n[ée]gal|dakar/i], ["Egypt", "EG", /egypt|cairo/i], ["India", "IN", /\bindia\b|bangalore|bengaluru|hyderabad|\bpune\b|mumbai|gurugram|delhi|chennai/i],
  ["Singapore", "SG", /singapore/i], ["Israel", "IL", /israel|tel aviv/i], ["Brazil", "BR", /brazil|brasil|s[ãa]o paulo/i], ["Australia", "AU", /australia|sydney|melbourne/i], ["Japan", "JP", /japan|tokyo/i], ["Turkey", "TR", /turkey|t[üu]rkiye|istanbul/i],
];
const byCode = new Map(C.map(([n, c]) => [c, n]));
export const countryFromCode = (c?: string | null) => (c ? byCode.get(c.toUpperCase()) ?? null : null);
export const codeOf = (name: string) => C.find(([n]) => n === name)?.[1] ?? null;
export const countryOf = (t?: string | null) => (t ? C.find(([, , r]) => r.test(t))?.[0] ?? null : null);
export const isRemote = (t: string) => /\bremote\b|t[ée]l[ée]travail complet|full remote|100% remote|\banywhere\b|\bworldwide\b/i.test(t);
/** The home country keeps its own name, so it stands apart from the rest of its region. */
export function region(country: string | null, home: string): string {
  if (!country) return "Unknown";
  return country === home ? home : EU.has(country) ? "EU" : country === "United Kingdom" ? "UK" : country === "United States" ? "US" : "Other";
}
