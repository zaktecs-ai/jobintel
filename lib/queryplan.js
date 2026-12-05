/**
 * Query planning — turn what the user typed into queries LinkedIn will actually answer.
 *
 * LinkedIn's guest keyword search matches the query anywhere in the posting body, so a niche title
 * ("Data Scraper") comes back as Sales Development Representatives and Data Engineers. Scoring
 * those titles correctly then leaves the user with an empty page. The fix is not to loosen the
 * score — it is to ask better questions.
 *
 * Rules:
 *   - The first plan is always the user's own words, unmodified. That is the most precise query.
 *   - If it under-delivers, add progressively broader plans built from role families: the head
 *     noun plus the most common sibling terms for that family ("data scraper" -> "web scraping",
 *     "data extraction", "python automation"). Each plan is scored with the SAME strict matcher,
 *     so broadening the query never means showing unrelated jobs.
 *   - Plans are deduped and capped; every plan is reported back so the UI can say what ran.
 */

const FAMILIES = [
  {
    test: /scrap|crawl|extract|harvest/i,
    terms: ['web scraping', 'web scraper', 'data extraction', 'data collection', 'python automation', 'crawler'],
  },
  {
    test: /frontend|front[- ]end|react|vue|angular|svelte|next\.?js/i,
    terms: ['frontend developer', 'react developer', 'full stack developer', 'javascript developer'],
  },
  {
    test: /backend|back[- ]end|node|django|laravel|php|java\b|spring|golang|go\b/i,
    terms: ['backend developer', 'software engineer', 'full stack developer', 'python developer'],
  },
  {
    test: /flutter|react native|mobile|android|ios/i,
    terms: ['mobile developer', 'mobile application developer', 'flutter developer', 'react native developer'],
  },
  {
    test: /devops|sre|platform engineer|infrastructure|cloud|kubernetes|terraform/i,
    terms: ['devops engineer', 'site reliability engineer', 'cloud engineer', 'platform engineer'],
  },
  {
    test: /data analyst|analytics|bi\b|business intelligence/i,
    terms: ['data analyst', 'business intelligence analyst', 'analytics engineer', 'reporting analyst'],
  },
  {
    test: /data engineer|etl|pipeline|warehouse|big data/i,
    terms: ['data engineer', 'etl developer', 'data platform engineer', 'analytics engineer'],
  },
  {
    test: /machine learning|ml\b|ai\b|artificial intelligence|nlp|llm|deep learning/i,
    terms: ['machine learning engineer', 'ai engineer', 'data scientist', 'python developer'],
  },
  {
    test: /qa\b|quality assurance|test(er|ing)?\b|sdet/i,
    terms: ['qa engineer', 'software tester', 'automation test engineer', 'quality assurance engineer'],
  },
  {
    test: /python/i,
    terms: ['python developer', 'python engineer', 'backend developer', 'software engineer'],
  },
  {
    test: /designer|ui\/ux|ux\b|ui\b|product design/i,
    terms: ['ui ux designer', 'product designer', 'graphic designer'],
  },
  {
    test: /market(ing)?|seo|content|social media/i,
    terms: ['digital marketing specialist', 'seo specialist', 'content writer'],
  },
  {
    test: /sales|business development|account executive|sdr/i,
    terms: ['sales executive', 'business development executive', 'account manager'],
  },
];

const MAX_PLANS = 6;

/**
 * @param {string} keywords  what the user typed
 * @returns {{query:string, kind:'exact'|'family'|'head', reason:string}[]}
 */
export function buildQueryPlans(keywords) {
  const typed = String(keywords || '').trim();
  if (!typed) return [];
  const plans = [{ query: typed, kind: 'exact', reason: 'your exact keywords' }];
  const seen = new Set([typed.toLowerCase()]);

  const push = (query) => {
    const q = String(query || '').trim();
    if (!q || q.length < 2) return;
    const key = q.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    plans.push({ query: q, kind: 'family', reason: 'role family' });
  };

  // Family terms first: they are the strongest guesses for what the person actually wants.
  for (const fam of FAMILIES) {
    if (!fam.test.test(typed)) continue;
    let added = 0;
    for (const term of fam.terms) {
      if (plans.length >= MAX_PLANS) break;
      const before = plans.length;
      push(term);
      if (plans.length > before) added += 1;
      if (added >= 3) break;
    }
  }

  // Head noun alone: "data scraper" -> "scraper". Broad, but scored strictly.
  const words = typed.split(/\s+/).filter((w) => w.length > 3);
  if (words.length > 1 && plans.length < MAX_PLANS) {
    const head = words[words.length - 1];
    const key = head.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      plans.push({ query: head, kind: 'head', reason: 'head word only' });
    }
  }

  return plans.slice(0, MAX_PLANS);
}
