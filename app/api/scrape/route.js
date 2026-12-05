/**
 * GET /api/scrape — Server-Sent Events job stream.
 *
 * Why SSE and not a single JSON response:
 *   Vercel Hobby kills a function at 300s and caps the response body at 4.5 MB. A streaming
 *   response starts sending immediately (so no gateway timeout), keeps the connection warm, and
 *   lets the browser render cards while the crawler is still working.
 *
 * Contract (what the client can rely on):
 *   init          -> query echo + budget
 *   fetched       -> postings scanned by the crawler (NOT matches)
 *   kept          -> postings that survived the relevance tier (a subset of `fetched`)
 *   done          -> final counts, stopReason, resume cursor
 *
 * The crawl advances on postings scanned, so a query whose titles are all off-topic still
 * finishes quickly and says so plainly instead of wandering through offsets and timing out.
 */

import { runSearch, fetchDetails, EXPERIENCE_LEVELS, WORKPLACE_BY_CODE } from '@/lib/scraper';
import { scoreTitle, TIERS } from '@/lib/relevance';
import { buildQueryPlans } from '@/lib/queryplan';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const MAX_RESULTS_CAP = 200;
const MAX_PAGES = 20;
const BASE_BUDGET_MS = 235_000;

function int(v, fallback, min, max) {
  const n = Number.parseInt(v, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clean(s, max = 120) {
  return String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}

/** Base64url JSON encode/decode that also works in the Edge/Node runtimes. */
function encodeCursor(obj) {
  return globalThis.Buffer
    ? Buffer.from(JSON.stringify(obj)).toString('base64url')
    : btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeCursor(raw) {
  try {
    const json = globalThis.Buffer
      ? Buffer.from(raw, 'base64url').toString('utf8')
      : atob(String(raw).replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export async function GET(request) {
  const startedAt = Date.now();
  const { searchParams } = new URL(request.url);

  const keywords = clean(searchParams.get('keywords'), 100);
  const location = clean(searchParams.get('location'), 100) || 'Pakistan';
  const maxResults = int(searchParams.get('maxResults'), 50, 10, MAX_RESULTS_CAP);
  const maxPages = int(searchParams.get('maxPages'), Math.min(MAX_PAGES, Math.ceil(maxResults / 10) + 6), 1, MAX_PAGES);
  const details = searchParams.get('details') === '1' || searchParams.get('details') === 'true';
  const remote = clean(searchParams.get('remote'), 20);
  const datePosted = clean(searchParams.get('datePosted'), 20);
  const experience = (searchParams.get('experience') || '')
    .split(',')
    .map((x) => Number.parseInt(x, 10))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 6);
  const pace = int(searchParams.get('pace'), 1400, 700, 6000);
  const relevance = searchParams.get('relevance') || 'strict';
  const tier = TIERS.find((t) => t.id === relevance) || TIERS[0];

  const noStore = {
    'content-type': 'application/json',
    'cache-control': 'no-store, no-cache, must-revalidate',
    pragma: 'no-cache',
  };

  if (!keywords) {
    return new Response(JSON.stringify({ error: 'keywords required' }), { status: 400, headers: noStore });
  }

  let cursor = { planIndex: 0, pageIndex: 0, seen: [], seenCount: 0, retried: [] };
  const rawCursor = searchParams.get('cursor');
  if (rawCursor) {
    const parsed = decodeCursor(rawCursor);
    if (parsed) {
      cursor = {
        planIndex: Math.max(0, Math.min(8, Number(parsed.planIndex) || 0)),
        pageIndex: Math.max(0, Math.min(200, Number(parsed.pageIndex) || 0)),
        seen: Array.isArray(parsed.seen) ? parsed.seen.filter((x) => /^\d{6,}$/.test(String(x))).slice(-4000) : [],
        seenCount: Math.max(0, Number(parsed.seenCount) || 0),
        retried: Array.isArray(parsed.retried) ? parsed.retried.map(String).slice(-50) : [],
      };
    }
  }

  const plans = buildQueryPlans(keywords);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (obj) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch {
          closed = true;
        }
      };
      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };

      const ac = new AbortController();
      request.signal?.addEventListener?.('abort', () => ac.abort(), { once: true });

      const heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: ping ${Date.now()}\n\n`));
        } catch {
          closed = true;
        }
      }, 12000);

      // Kept postings keyed by id so detail updates replace rather than duplicate.
      const kept = new Map();
      const seenIds = new Set(cursor.seen);
      let fetched = 0;
      let rejected = 0;
      let planIndex = cursor.planIndex;
      let pagesDone = 0;
      let lastStop = 'done';
      try {
        send({
          type: 'init',
          query: { keywords, location, maxResults, details, remote, datePosted, experience },
          relevance: tier.id,
          plans: plans.map((p) => p.query),
          levels: EXPERIENCE_LEVELS,
          budgetMs: BASE_BUDGET_MS,
        });

        let guard = 0;
        while (planIndex < plans.length && pagesDone < maxPages && guard < 12) {
          guard += 1;
          const plan = plans[planIndex];
          const remainingPages = Math.max(1, maxPages - pagesDone);
          const remainingBudget = BASE_BUDGET_MS - (Date.now() - startedAt) - (details ? 75_000 : 8_000);
          if (remainingBudget < 12000) {
            lastStop = 'time_budget';
            break;
          }

          send({ type: 'plan', query: plan.query, kind: plan.kind, index: planIndex, reason: plan.reason });

          const searchRes = await runSearch({
            query: { keywords: plan.query, location, experience, remote, datePosted, paceMs: pace },
            maxResults,
            maxPages: Math.min(remainingPages, 4),
            startedAt,
            budgetMs: remainingBudget,
            // First plan resumes from the saved cursor; every broadening plan starts at offset 0.
            cursor: planIndex === cursor.planIndex ? { pageIndex: cursor.pageIndex, seen: [...seenIds], retried: cursor.retried } : { pageIndex: 0, seen: [] },
            signal: ac.signal,
            onEvent: (e) => {
              if (e.type === 'progress') {
                // `scanned` is per plan; the route keeps the running total across plans.
                send({ ...e, type: 'progress', fetched, kept: kept.size });
              } else {
                send(e);
              }
            },
            onBatch: async (cards, meta) => {
              // Score every title against the USER's words, not the plan's: a "web scraping"
              // plan only exists to surface candidates, the promise is still about "data scraper".
              cards.forEach((c) => seenIds.add(c.id));
              const scored = cards.map((c) => {
                const s = scoreTitle(c.title, keywords);
                return {
                  ...c,
                  matchScore: Number(s.score.toFixed(2)),
                  matchTier: s.tier,
                  matchPlan: plan.query,
                  // f_WT was applied upstream, so this is a fact about the posting, not a guess.
                  ...(WORKPLACE_BY_CODE[remote] ? { workplace: WORKPLACE_BY_CODE[remote] } : {}),
                  ...(remote === 'remote' ? { matchedRemoteFilter: true } : {}),
                };
              });
              const pass = scored.filter((c) => c.matchScore >= tier.threshold);
              rejected += scored.length - pass.length;
              fetched += cards.length;
              pagesDone += 1;

              // First: the raw page, so the UI never looks empty while scoring runs.
              send({ type: 'fetched', scanned: cards.length, scraped: fetched, kept: kept.size, pageIndex: meta.pageIndex });
              if (rejected) send({ type: 'filtered', rejected, total: fetched, tier: tier.id });

              const next = [];
              for (const job of pass) {
                if (kept.has(job.id)) continue;
                if (kept.size + next.length >= maxResults) break;
                next.push(job);
              }
              if (next.length) {
                next.forEach((j) => kept.set(j.id, j));
                send({ type: 'kept', jobs: next, meta: { ...meta, fetched, keptTotal: kept.size } });
              }
            },
          });

          pagesDone += Math.max(1, searchRes.cursor.pageIndex || 1);
          lastStop = searchRes.stopReason;
          planIndex += 1;
          // Only a full result set or a dead endpoint ends the walk; a thin first query moves on
          // to the broadening plans instead of loading page after page of near-misses.
          if (kept.size >= maxResults) break;
          if (searchRes.stopReason === 'time_budget' || searchRes.stopReason === 'aborted') break;
        }

        const collected = [...kept.values()];

        // Detail enrichment only when asked, and only for the time we have left.
        if (details && collected.length) {
          const remaining = BASE_BUDGET_MS - (Date.now() - startedAt) - 4000;
          if (remaining > 8000) {
            send({ type: 'enrich_start', total: collected.length, budgetMs: remaining });
            const enriched = await fetchDetails(collected, {
              startedAt: Date.now(),
              budgetMs: remaining,
              paceMs: Math.max(900, pace - 200),
              signal: ac.signal,
              onJob: async (job, meta) => {
                send({ type: 'detail', job, meta });
              },
              onWait: (info) => send({ type: 'detail_wait', ...info }),
            });
            send({ type: 'enrich_done', done: enriched.jobs.length, total: collected.length, stats: enriched.stats });
          } else {
            send({ type: 'enrich_skipped', reason: 'not enough time budget left' });
          }
        }

        const cursorOut = encodeCursor({
          planIndex,
          pageIndex: 0,
          seenCount: seenIds.size,
          seen: [...seenIds].slice(-800),
        });

        send({
          type: 'done',
          fetched,
          delivered: collected.length,
          rejected,
          relevance: tier.id,
          stopReason: lastStop,
          plansRun: planIndex,
          stats: { elapsedMs: Date.now() - startedAt },
          cursor: cursorOut,
          resumable: collected.length < maxResults && lastStop === 'time_budget',
        });
      } catch (err) {
        // Never leave the client guessing: log server-side and close the stream with a reason.
        console.error('[scrape] run failed:', err);
        send({
          type: 'error',
          message: err?.message || 'Unexpected server error',
          recovered: kept.size > 0,
          collected: kept.size,
        });
      } finally {
        clearInterval(heartbeat);
        close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  });
}
