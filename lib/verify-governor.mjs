import { Governor, runSearch } from './scraper.js';
let pass = 0; const fails = [];
const check = (n, c, d='') => { if (c) { pass++; console.log('  ✓ '+n); } else { fails.push(n+' '+d); console.log('  ✗ '+n+' '+d); } };

console.log('\n── Governor bounds (the 14s-death-spiral regression)');
const g = new Governor({ minGapMs: 1400 });
for (let i = 0; i < 40; i++) g.on429();
check('gap ceiling holds under a 429 storm', g.gapMs <= g.maxGapMs, String(g.gapMs));
check('ceiling is under the worst UI pacing', g.maxGapMs <= 8000, String(g.maxGapMs));
check('block also obeys the ceiling', (() => { for (let i = 0; i < 20; i++) g.onBlock(); return g.gapMs <= g.maxGapMs; })());
check('success recovers the gap', (() => { const h = new Governor({ minGapMs: 1400 }); h.on429(); for (let i=0;i<50;i++) h.onSuccess(); return h.gapMs === 1400; })());
const retry = new Governor({ minGapMs: 1000 });
retry.on429(5);
check('honours Retry-After', retry.waitFor() >= 4500, String(retry.waitFor()));

console.log('\n── runSearch contract (mock fetch, zero network)');
const realFetch = globalThis.fetch;
const mkCard = (id) => `<li><div data-entity-urn="urn:li:jobPosting:${id}"><a href="https://x/${id}"></a><h3 class="base-search-card__title">React Developer ${id}</h3><h4 class="base-search-card__subtitle">Co</h4><span class="job-search-card__location">Lahore</span><time datetime="2026-12-01">1 day ago</time></div></li>`;
// Job ids are numeric in real LinkedIn markup; the parser (rightly) rejects anything else.
const page = (start, n) => `<ul>${Array.from({length:n},(_,i)=>mkCard(4000000000 + start + i)).join('')}</ul>`;

try {
  // Every page yields cards, none are "kept" by the caller: the crawl must still finish fast
  // on scanned count, not stall waiting for matches.
  let calls = 0;
  globalThis.fetch = async (url) => { calls++; const start = Number(new URL(url).searchParams.get('start')) / 25; return new Response(page(start * 10, 10), { status: 200 }); };
  const t0 = Date.now();
  const res = await runSearch({ query: { keywords: 'x', paceMs: 0 }, maxResults: 30, maxPages: 3, budgetMs: 20000, onEvent: () => {} });
  check('advances on scanned, not kept', res.scanned >= 30, String(res.scanned));
  check('stops at max_results', res.stopReason === 'max_results', res.stopReason);
  check('does not overshoot the page cap', calls <= 6, String(calls));
  check('finishes quickly with no matches', Date.now() - t0 < 5000, String(Date.now()-t0));

  // A persistent 429 must stop with "blocked", never loop forever or look like "no results".
  calls = 0;
  // Each fetchWithRetry makes 3 attempts, and runSearch gives up after 5 failed pages, so a
  // persistent 429 must surface as `blocked` well inside a generous budget.
  globalThis.fetch = async () => { calls++; return new Response('', { status: 429 }); };
  const res2 = await runSearch({ query: { keywords: 'x', paceMs: 0 }, maxResults: 10, maxPages: 2, budgetMs: 120000, onEvent: () => {} });
  check('429 storm ends as blocked', res2.stopReason === 'blocked', res2.stopReason);
  check('429 storm is bounded', calls < 20, String(calls));

  // An empty offset is retried once, then skipped — never retried forever across resumes.
  calls = 0;
  const retried = new Set();
  globalThis.fetch = async (url) => {
    calls++;
    const start = Number(new URL(url).searchParams.get('start'));
    if (start === 0 && !retried.has('s')) { retried.add('s'); return new Response('<ul></ul>', { status: 200 }); }
    return new Response(page(start, 10), { status: 200 });
  };
  const res3 = await runSearch({ query: { keywords: 'x', paceMs: 0 }, maxResults: 20, maxPages: 2, budgetMs: 12000, onEvent: () => {} });
  check('retries an empty offset once, then continues', res3.scanned > 0, String(res3.scanned));
  check('resume state carries retried offsets', Array.isArray(res3.cursor.retried));
} finally {
  globalThis.fetch = realFetch;
}

console.log(`\nGOVERNOR: ${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
