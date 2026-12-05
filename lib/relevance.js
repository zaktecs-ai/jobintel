/**
 * Title relevance — the core promise of the tool.
 *
 * LinkedIn's keyword search matches the query anywhere in the posting body, so a "Data Scraper"
 * query returns "Virtual Assistant", "Google Ads Executive" and "Senior Data Analyst". That is
 * fine for recall but wrong for a board whose whole job is "show me Data Scraper roles".
 *
 * Three rules keep this honest:
 *   1. Tokens are compared as whole words after light folding, never as substrings. Short words
 *      ("sql", "qa", "go", "c#") are first-class — they are exactly what people search for.
 *   2. ".js" / ".net" style suffixes and "+"/"#" are preserved; only a real plural is folded.
 *   3. A title is scored in bands, and a band is only as good as its worst required word, so
 *      "Java Developer" can never reach the strict tier for "react developer".
 */

const STOPWORDS = new Set([
  'a', 'an', 'and', 'or', 'the', 'of', 'for', 'in', 'on', 'at', 'to', 'with', 'by', 'from',
  'job', 'jobs', 'role', 'roles', 'position', 'opening', 'vacancy', 'required', 'wanted',
  'hiring', 'opportunity', 'career', 'full', 'time', 'part', 'remote', 'onsite', 'hybrid',
]);

/**
 * Seniority and other title noise that says nothing about the role itself. Dropped from BOTH
 * sides of the comparison so "Junior Python Developer" matches the query "python developer" and
 * "Senior Developer" matches "developer" — the seniority is a separate filter, not a keyword.
 */
const NOISE = new Set([
  'senior', 'sr', 'junior', 'jr', 'lead', 'principal', 'staff', 'mid', 'associate', 'entry',
  'intern', 'internship', 'trainee', 'graduate', 'fresher', 'head', 'chief', 'director', 'vp',
  'avp', 'executive', 'manager', 'i', 'ii', 'iii', 'iv', 'v',
]);

/** Families that must compare equal even though their spellings differ. */
const FAMILY = {
  scraper: 'scrape', scrapers: 'scrape', scraping: 'scrape', scraped: 'scrape', scrapes: 'scrape',
  developer: 'develop', developers: 'develop', development: 'develop', developing: 'develop',
  engineer: 'engineer', engineers: 'engineer', engineering: 'engineer',
  analyst: 'analyst', analysts: 'analyst', analysis: 'analyst', analytics: 'analyst',
  managerial: 'manage', managing: 'manage', management: 'manage', manager: 'manager',
  designer: 'design', designers: 'design', designing: 'design', design: 'design',
  tester: 'test', testers: 'test', testing: 'test', qa: 'qa', qc: 'qa',
  devops: 'devops', 'dev-ops': 'devops', sysadmin: 'sysadmin', sre: 'sre',
  frontend: 'frontend', 'front-end': 'frontend', backend: 'backend', 'back-end': 'backend',
  fullstack: 'fullstack', 'full-stack': 'fullstack',
  programmer: 'develop', programmers: 'develop', programming: 'develop',
  admin: 'admin', administrator: 'admin', administrators: 'admin', administration: 'admin',
  consultant: 'consult', consultants: 'consult', consulting: 'consult',
  specialist: 'specialist', specialists: 'specialist', expert: 'specialist', experts: 'specialist',
  architect: 'architect', architects: 'architect', architecture: 'architect',
};

/**
 * Fold a word to a comparable key.
 *
 * The plural rule is deliberately narrow — it only runs on a plain alphabetic word, so "node.js"
 * and "react.js" keep their extension, and "-ist / -ous / -us / -ss / -is / -as" words are left
 * alone ("specialist" must not become "specialis").
 */
export function normalizeToken(word) {
  const raw = String(word || '')
    .toLowerCase()
    .replace(/^[^a-z0-9+#.]+|[^a-z0-9+#.]+$/g, '');
  if (!raw) return '';
  const key = raw.replace(/\.$/, ''); // "Sr." / "developer." -> "sr" / "developer"
  if (!key) return '';
  if (FAMILY[key]) return FAMILY[key];
  if (FAMILY[raw]) return FAMILY[raw];
  // "react.js" / "node.js" / "vue.js" compare equal to "react" / "node" / "vue".
  const ext = key.match(JS_EXT);
  if (ext) return FAMILY[ext[1]] || ext[1];
  if (!/^[a-z]+$/.test(key)) return key; // sql, c#, c++, .net
  if (key.length > 3 && key.endsWith('ies')) return `${key.slice(0, -3)}y`;
  if (key.length > 3 && key.endsWith('s') && !/(?:ist|ous|us|ss|is|as|JS)$/i.test(key)) {
    const singular = key.slice(0, -1);
    // `vues` -> `vue`, but `aws`/`sas`/`ios` are words, not plurals.
    if (singular.length >= 3 && !/(?:aw|sa|io|do|we)$/.test(singular)) return FAMILY[singular] || singular;
  }
  return key;
}

/** Compound tech words that must survive hyphen splitting ("DevOps", "Full-Stack", "Front-End"). */
const COMPOUND = /(dev[\s-]?ops|front[\s-]?end|back[\s-]?end|full[\s-]?stack|site[\s-]?reliability|data[\s-]?science)/gi;

/** File-extension noise on tech names: react.js === react, node.js === node. */
const JS_EXT = /^([a-z][a-z0-9+#]*)\.[a-z]{1,4}$/;

/** Split a title or query into comparable tokens (noise + stopwords removed). */
export function tokenize(value) {
  return String(value || '')
    .replace('iOS', 'ios')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2') // camelCase -> camel Case
    .replace(COMPOUND, (m) => m.replace(/[\s-]+/g, ''))
    .split(/[\s,/|()\[\]{}·•—–-]+/)
    .map(normalizeToken)
    .filter((t) => t.length > 0 && !STOPWORDS.has(t) && !NOISE.has(t));
}

/** Tokens kept for display/explanation (noise retained) — used by the "why" line. */
export function allTokens(value) {
  return String(value || '')
    .split(/[\s,/|()\[\]{}·•—–\-]+/)
    .map(normalizeToken)
    .filter(Boolean);
}

const isSubset = (subset, superset) => [...subset].every((t) => superset.has(t));

/** Sibling acronyms that mean the same job: SQA is a QA engineer, SDET is QA automation. */
const ACRONYM_FAMILY = { sqa: 'qa', sdet: 'qa', qa: 'qa' };

const expand = (set) => {
  const out = new Set(set);
  for (const t of set) if (ACRONYM_FAMILY[t]) out.add(ACRONYM_FAMILY[t]);
  return out;
};

/**
 * Score a job title against the search query.
 * @returns {{score:number, tier:'exact'|'strong'|'partial'|'weak'|'none', matched:string[], missing:string[]}}
 */
export function scoreTitle(title, keywords) {
  const titleTokens = tokenize(title);
  const queryTokens = tokenize(keywords);
  if (!queryTokens.length) return { score: 1, tier: 'exact', matched: [], missing: [] };
  if (!titleTokens.length) return { score: 0, tier: 'none', matched: [], missing: queryTokens };

  const titleSet = expand(new Set(titleTokens));
  const matched = queryTokens.filter((t) => titleSet.has(t));
  const missing = queryTokens.filter((t) => !titleSet.has(t));
  const ratio = matched.length / queryTokens.length;

  // 1. Exact: the query appears as a contiguous phrase in the title.
  const hay = ` ${titleTokens.join(' ')} `;
  if (queryTokens.length > 1 && hay.includes(` ${queryTokens.join(' ')} `)) {
    return { score: 1, tier: 'exact', matched, missing };
  }
  // 2. Every query token present, in any order.
  if (!missing.length) {
    return { score: queryTokens.length > 1 ? 0.95 : 1, tier: 'strong', matched, missing };
  }
  // 3. The title's own words are a subset of the query: "Developer" for "python developer",
  //    "Frontend Developer" for "react developer". A real but partial match, never strict.
  if (isSubset(titleTokens, new Set(queryTokens))) {
    return { score: 0.62, tier: 'partial', matched, missing };
  }
  // 4. Most tokens present and the last (head) word lands in the title.
  if (ratio >= 0.6 && titleSet.has(queryTokens[queryTokens.length - 1])) {
    return { score: 0.5 + ratio * 0.1, tier: 'partial', matched, missing };
  }
  // 5. Two-word query, one distinctive token matched and it is the head noun:
  //    "Web Scraper" for "Data Scraper".
  if (matched.length === 1 && queryTokens.length === 2 && titleSet.has(queryTokens[1])) {
    return { score: 0.55, tier: 'partial', matched, missing };
  }
  // 6. Any overlap at all is weak — visible in "all results" mode only.
  return { score: ratio > 0 ? Math.min(0.45, ratio * 0.4) : 0, tier: ratio > 0 ? 'weak' : 'none', matched, missing };
}

/** Minimum score a posting needs to be shown for a query. */
export const DEFAULT_THRESHOLD = 0.9;

export function isRelevant(title, keywords, threshold = DEFAULT_THRESHOLD) {
  return scoreTitle(title, keywords).score >= threshold;
}

/**
 * Relaxation ladder. A narrow query ("senior python data scraper engineer") can match nothing at
 * the strict threshold; rather than showing unrelated jobs we step the threshold down in stages
 * and report which stage was used, so the UI can say "showing 80% matches" honestly.
 */
export const TIERS = [
  { id: 'strict', threshold: 0.9, label: 'closely matching titles' },
  { id: 'broad', threshold: 0.55, label: 'related titles' },
  { id: 'any', threshold: 0, label: 'all LinkedIn results' },
];

/** A short, honest explanation of why a title did or did not match. */
export function explain(title, keywords) {
  const s = scoreTitle(title, keywords);
  if (s.tier === 'exact' || s.tier === 'strong') return 'matches your keywords';
  if (s.tier === 'partial') return s.missing.length ? `related — missing ${s.missing.join(', ')}` : 'related role';
  return 'not a title match';
}
