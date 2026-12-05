/**
 * Seniority matching.
 *
 * LinkedIn's server-side f_E filter is loose: asking for Entry level still returns a large share of
 * Mid-Senior postings. The server filter is a recall mechanism, not a guarantee, so requested
 * levels are enforced here against the seniority we read from each posting.
 *
 * Seniority now comes from two places, in this order:
 *   1. the detail page's "Seniority level" field (only fetched when "Deep detail" is on)
 *   2. the title itself, via `inferSeniority`, so the filter still works with detail off
 *
 * Rules:
 *   - no levels requested      -> everything passes
 *   - posting has no signal    -> passes, and is visibly marked "level unknown" in the UI
 *   - "Not Applicable" / "N/A" -> passes only when the user asked for a broad set, because
 *                                 LinkedIn uses that value for postings with no defined level
 *   - otherwise                -> must be one of the requested tiers
 */

export const LEVEL_NAMES = {
  1: 'Internship',
  2: 'Entry level',
  3: 'Associate',
  4: 'Mid-Senior level',
  5: 'Director',
  6: 'Executive',
};

const NO_LEVEL = /^(not applicable|n\/a|none|-)$/i;

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Best guess at a posting's level from its title alone. Only high-confidence signals are used;
 * anything ambiguous returns '' rather than a wrong label.
 */
export function inferSeniority(title) {
  const t = String(title || '').toLowerCase();
  if (/\b(director|vp|vice president|head of|chief|cto|ceo|coo|cfo)\b/.test(t)) return 'Executive';
  if (/\b(principal|staff engineer|distinguished|architect)\b/.test(t)) return 'Mid-Senior level';
  if (/\b(intern|internship|trainee|apprentice)\b/.test(t)) return 'Internship';
  if (/\b(fresher|graduate program|fresh graduate)\b/.test(t)) return 'Entry level';
  if (/\b(senior|sr\.?|lead)\b/.test(t)) return 'Mid-Senior level';
  if (/\b(junior|jr\.?|entry level|entry-level|associate)\b/.test(t)) return 'Entry level';
  return '';
}

/** The level we will filter on: the detail page value when present, else the title guess. */
export function effectiveSeniority(job) {
  return normalize(job?.seniority) || normalize(inferSeniority(job?.title));
}

/**
 * Does a posting's seniority satisfy the requested levels?
 * @param {string} seniority  detail-page value or title-derived guess
 * @param {number[]} wanted   requested f_E codes (1..6)
 */
export function matchesSeniority(seniority, wanted) {
  if (!wanted?.length) return true;
  const got = normalize(seniority);
  if (!got) return true; // unknown -> do not hide a real job we cannot classify
  if (NO_LEVEL.test(got)) return wanted.length >= 5; // "N/A" only satisfies a broad ask
  const targets = wanted.map((n) => normalize(LEVEL_NAMES[n])).filter(Boolean);
  return targets.includes(got);
}

/** Human summary of the requested levels, for the status bar and the log. */
export function describeLevels(wanted) {
  if (!wanted?.length) return 'any level';
  return wanted.map((n) => LEVEL_NAMES[n] || String(n)).join(', ');
}
