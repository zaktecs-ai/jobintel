/**
 * Workplace detection.
 *
 * LinkedIn does not return a workplace field on the guest card. Three signals, in order:
 *   1. `job.workplace` — set when the search itself was filtered server-side (f_WT). That is
 *      authoritative: every card returned under f_WT=2 is remote by definition.
 *   2. The location line ("Remote", "Anywhere in Pakistan", "Hybrid — Lahore").
 *   3. The title, which often carries it ("Senior Frontend Engineer (Remote, Anywhere)").
 *
 * Ambiguity is kept: a card with no signal returns '' and is NOT hidden by a workplace filter,
 * because guessing "on-site" from silence would drop real remote roles.
 */
const HYBRID_RE = /\bhybrid\b|\bpartially remote\b|\bpart[- ]remote\b/i;
const REMOTE_RE = /\bremote\b|\banywhere\b|\bwork\s*from\s*home\b|\bwfh\b|\bworldwide\b|\btelecommute\b|\bdistributed team\b/i;
const ONSITE_RE = /\bon[- ]?site\b|\bin[- ]?office\b|\boffice[- ]based\b/i;

export function workplaceOf(job) {
  const explicit = String(job?.workplace || '').toLowerCase();
  if (explicit === 'remote' || explicit === 'hybrid' || explicit === 'on_site') return explicit;
  const hay = `${job?.location || ''} ${job?.title || ''}`;
  if (HYBRID_RE.test(hay)) return 'hybrid';
  if (REMOTE_RE.test(hay)) return 'remote';
  if (ONSITE_RE.test(hay)) return 'on_site';
  return '';
}

export const WORKPLACE_LABEL = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  on_site: 'On-site',
  '': 'Not stated',
};

export function matchesWorkplace(job, want) {
  if (!want) return true;
  const got = workplaceOf(job);
  if (got) return got === want;
  // No signal at all: keep the card when the server already filtered for exactly this value.
  return job?.matchedRemoteFilter === true && want === 'remote';
}
