import { any, getProfile, type Profile } from "../src/lib/profile";

export function decode(s: string): string {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é", egrave: "è", agrave: "à", ecirc: "ê", ccedil: "ç", rsquo: "’", ndash: "–", mdash: "—", uuml: "ü", ouml: "ö", auml: "ä", szlig: "ß" };
  return s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") { const c = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : " "; }
    return named[e] ?? m;
  });
}
export function textOf(html: string): string {
  return decode(html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}
/** A short quote around a match, kept as evidence for a record. */
export function snippet(text: string, at: number, len = 0, pad = 90): string {
  return text.slice(Math.max(0, at - pad), at + len + pad).replace(/\s+/g, " ").trim();
}
const SKILLS: [string, RegExp][] = [
  ["TypeScript", /\btypescript\b/i], ["JavaScript", /\bjavascript\b/i], ["Node.js", /\bnode(\.?js)?\b/i], ["NestJS", /\bnest\.?js\b/i],
  ["React", /\breact(\.?js)?\b(?! native| to\b)/i], ["Next.js", /\bnext\.?js\b/i], ["PostgreSQL", /\bpostgres(ql)?\b/i], ["SQL", /\b(my)?sql\b/i],
  ["REST APIs", /\brest(ful)?[ -]?apis?\b|\bapi rest\b/i], ["Docker", /\bdocker\b/i], ["Kubernetes", /\bkubernetes\b|\bk8s\b/i], ["Linux", /\blinux\b/i],
  ["C++", /\bc\+\+/i], ["C", /(?:^|[\s,/(])C(?=[,/)]| and C\+\+| or C\+\+|\s*\/\s*C\+\+)/], ["Networking", /\btcp\/?ip\b|\bnetwork(ing)? (protocols?|programming|stack)|\bsockets?\b/i],
  ["Python", /\bpython\b/i], ["Go", /\bgolang\b|\bGo\b(?=[,/)]| and | or )/], ["Rust", /\brust\b(?=[,/).]| and | or |$)/i], ["Java", /\bjava\b/i],
  ["PHP", /\bphp\b|\blaravel\b|\bsymfony\b/i], ["Redis", /\bredis\b/i], ["GitHub Actions", /\bgithub actions\b/i], ["CI/CD", /\bci\/?cd\b/i],
  ["AWS", /\baws\b/i], ["Embedded", /\bembedded (software|systems?|linux|c)\b|\bembarqu[ée]e?s?\b|\bfirmware\b/i], ["DevOps", /\bdevops\b|\bsite reliability\b/i],
  ["Tailwind CSS", /\btailwind\b/i], ["Vue", /\bvue\.?js\b|\bvue\b(?=[,/)])/i], ["Angular", /\bangular\b/i], ["Solidity", /\bsolidity\b/i],
];
/** Read only when the profile uses the skill, so each person's list stays about their own field. */
const EXTRA: [string, RegExp][] = [
  ["Pandas", /\bpandas\b/i], ["NumPy", /\bnumpy\b/i], ["PyTorch", /\bpytorch\b/i], ["TensorFlow", /\btensorflow\b|\bkeras\b/i], ["scikit-learn", /\bscikit[- ]?learn\b|\bsklearn\b/i],
  ["Machine Learning", /\bmachine[- ]learning\b|\bapprentissage automatique\b|\bML (models?|engineer|pipelines?)\b/i], ["Deep Learning", /\bdeep[- ]learning\b|\bneural networks?\b/i], ["LLMs", /\bLLMs?\b|\blarge language models?\b|\bgenerative ai\b|\bgenai\b|\bia g[ée]n[ée]rative\b/i],
  ["NLP", /\bnlp\b|\bnatural language processing\b/i], ["Computer Vision", /\bcomputer vision\b|\bopencv\b|\bvision par ordinateur\b/i], ["MLOps", /\bmlops\b/i], ["Statistics", /\bstatisti(cs|cal|ques?)\b/i],
  ["Data Engineering", /\bdata engineer(ing|s)?\b|\bdata pipelines?\b|\betl\b/i], ["Data Analysis", /\bdata analy(sis|tics|sts?)\b|\banalyse de donn[ée]es\b/i], ["Spark", /\b(apache |py)spark\b|\bspark\b(?=[,/)])/i], ["Airflow", /\bairflow\b/i], ["dbt", /\bdbt\b/],
  ["Kafka", /\bkafka\b/i], ["Snowflake", /\bsnowflake\b/i], ["BigQuery", /\bbigquery\b/i], ["Power BI", /\bpower ?bi\b/i], ["Tableau", /\bTableau\b(?! de)/], ["Excel", /\b(ms |microsoft )?Excel\b/], ["R", /(?:^|[\s,/(])R(?=[,/)]| and Python| or Python| et Python)/], ["MATLAB", /\bmatlab\b/i],
  ["iOS", /\bios\b(?! ?xe)/i], ["Swift", /\bswift(ui)?\b(?=[\s,/).])/i], ["Android", /\bandroid\b/i], ["Kotlin", /\bkotlin\b/i], ["Flutter", /\bflutter\b/i], ["React Native", /\breact[- ]native\b/i],
  ["Cybersecurity", /\bcyber ?-?s[ée]curit(y|[ée])\b|\binformation security\b|\binfosec\b/i], ["Penetration Testing", /\bpen(etration)?[- ]?test(ing|s|er)?\b|\btests? d.intrusion\b/i], ["SIEM", /\bsiem\b|\bsplunk\b/i], ["SOC", /\bSOC\b(?! ?[12])/], ["Cryptography", /\bcryptograph(y|ie)\b/i],
  ["Figma", /\bfigma\b/i], ["UX/UI Design", /\bux\b|\bui design\b|\bproduct design(er)?\b/i], ["C#", /\bc#|\bcsharp\b/i], [".NET", /(^|\W)\.net\b|\bdotnet\b/i], ["Unity", /\bunity( ?3d)?\b(?=[,/).]| engine)/i], ["Unreal Engine", /\bunreal\b/i], ["ROS", /\bROS ?2?\b/], ["FPGA", /\bfpga\b|\bvhdl\b|\bverilog\b/i],
  ["Spring", /\bspring ?boot\b|\bspring framework\b/i], ["Django", /\bdjango\b/i], ["FastAPI", /\bfastapi\b/i], ["Flask", /\bflask\b/i], ["MongoDB", /\bmongo(db)?\b/i], ["MySQL", /\bmysql\b/i], ["GraphQL", /\bgraphql\b/i], ["Terraform", /\bterraform\b/i], ["Ansible", /\bansible\b/i], ["Azure", /\bazure\b/i], ["GCP", /\bgcp\b|\bgoogle cloud\b/i], ["Ruby", /\bruby\b/i], ["Scala", /\bscala\b/i],
];
let memo: { p: Profile; list: [string, RegExp][] } | null = null;
export const skillsUsed = (p: Profile) => new Set([...p.skills.strong, ...p.skills.known, ...p.skills.key, ...p.tracks.flatMap((t) => Object.keys(t.weights))]);
export function dictionary(p: Profile = getProfile()): [string, RegExp][] {
  if (memo?.p === p) return memo.list;
  const own = Object.entries(p.skills.patterns).map(([n, r]): [string, RegExp] => [n, new RegExp(r, "i")]), used = skillsUsed(p);
  const list = [...own, ...[...SKILLS, ...EXTRA.filter(([n]) => used.has(n))].filter(([n]) => !(n in p.skills.patterns))];
  memo = { p, list };
  return list;
}
export const skillsIn = (t: string) => dictionary().filter(([, r]) => r.test(t)).map(([n]) => n);
/** Titles the profile keeps although a general filter would drop them. */
export const allowed = (t: string) => any(getProfile().roles.allow).test(t);

const INTERN = /\bintern(s|ship|ships)?\b|\bstages?\b|\bstagiaires?\b|\bpfe\b|\bpraktik(um|ant)|\bwerkstud|\bworking student\b|\bpasante\b|\bprácticas\b|\btirocinio\b|\bstage\w*\b|\bplacement\b/i;
const NOT_INTERN = /\bearly[- ]stage\b|\b(late|growth|seed)[- ]stage\b|\binternal\b|\binternational\b|\bstage manager\b|\bbackstage\b/i;
export const isInternTitle = (t: string) => INTERN.test(t.replace(new RegExp(NOT_INTERN, "gi"), " "));
const TECH = /software|d[ée]velopp|developer|engineer|ing[ée]nieur|back-?end|full-?stack|front-?end|devops|sre\b|infrastructure|cloud|embedded|embarqu|firmware|system|syst[èe]me|r[ée]seau|network|linux|\bc\+\+|platform|security|s[ée]curit|cyber|\bweb\b|entwickl|informati|\bit\b|node|typescript|python|kernel|compiler|robot/i;
const NOT_TECH = /\b(sales|marketing|recruit|account|legal|finance|hr\b|human res|mechanical|m[ée]canique|civil|chemical|electrical engineer|process engineer|product design|solutions? engineer|customer|commercial|communication|supply|qualit[ée] produit|manufactur|industrial engineer|hardware|thermal|structur|propulsion|analog|rf\b|asic|optical|achats|content|social media|graphic|business dev|event|office|payroll|tax)/i;
/** A role in the person's field: technical in general, or wanted by the profile. */
export const isTechTitle = (t: string) => allowed(t) || ((TECH.test(t) || any(getProfile().roles.want).test(t)) && !NOT_TECH.test(t));
export const isJuniorTitle = (t: string) => /\bjunior\b|\bgraduate\b|\bentry[- ]level\b|\bnew grad|\bearly[- ]career\b|\bapprenti/i.test(t);
