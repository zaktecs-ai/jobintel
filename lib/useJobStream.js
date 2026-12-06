'use client';

/**
 * useJobStream — drives the SSE crawl.
 *
 * Contract with /api/scrape:
 *   init     -> query echo, planned queries
 *   plan     -> which planned query is running ("data scraper", then "web scraping", …)
 *   fetched  -> postings scanned (the honest denominator)
 *   kept     -> postings that survived the relevance tier
 *   detail   -> one posting upgraded with full description
 *   done     -> final counts + resume cursor
 *
 * The stream never reconnects on its own: `EventSource` retries automatically, which used to
 * re-run the whole crawl and double the load on an already throttled IP. We close on every
 * terminal event and only resume deliberately, with the server's cursor.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_RESUMES = 2;

const EMPTY_PROGRESS = {
  fetched: 0,
  kept: 0,
  goal: 0,
  gap: 0,
  requests: 0,
  throttled: 0,
  phase: 'search',
  plan: '',
  plans: [],
};

export function useJobStream() {
  const [status, setStatus] = useState('idle'); // idle | running | paused | done | error | stopped
  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [log, setLog] = useState([]);
  const [progress, setProgress] = useState(EMPTY_PROGRESS);

  const esRef = useRef(null);
  const stopRef = useRef(false);
  const resumeCount = useRef(0);
  const queryRef = useRef(null);

  const pushLog = useCallback((entry) => {
    setLog((prev) => [...prev.slice(-40), { ...entry, at: Date.now() }]);
  }, []);

  const close = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
  }, []);

  const merge = useCallback((incoming) => {
    if (!incoming?.length) return;
    setJobs((prev) => {
      const index = new Map(prev.map((j, i) => [j.id, i]));
      const next = prev.slice();
      for (const job of incoming) {
        const at = index.get(job.id);
        if (at === undefined) {
          index.set(job.id, next.length);
          next.push(job);
        } else {
          next[at] = { ...next[at], ...job };
        }
      }
      return next;
    });
  }, []);

  const open = useCallback(
    (query, cursor = null, isResume = false) => {
      close();
      const params = new URLSearchParams({
        keywords: (query.keywords || '').trim(),
        location: (query.location || '').trim(),
        maxResults: String(query.maxResults || 50),
        details: query.details ? '1' : '0',
        remote: query.remote || '',
        datePosted: query.datePosted || '',
        experience: (query.experience || []).join(','),
        pace: String(query.pace || 1400),
        relevance: query.relevance || 'strict',
      });
      if (cursor) params.set('cursor', cursor);

      if (!isResume) {
        setJobs([]);
        setStats(null);
        setError(null);
        setLog([]);
        resumeCount.current = 0;
        setProgress({ ...EMPTY_PROGRESS, goal: query.maxResults || 50 });
      }
      setStatus('running');

      const es = new EventSource(`/api/scrape?${params.toString()}`);
      esRef.current = es;

      const terminal = () => {
        // We never want EventSource's built-in reconnect: it would restart the crawl.
        try {
          es.close();
        } catch {
          /* noop */
        }
        if (esRef.current === es) esRef.current = null;
      };

      es.onmessage = (evt) => {
        let msg;
        try {
          msg = JSON.parse(evt.data);
        } catch {
          return;
        }
        switch (msg.type) {
          case 'init':
            setProgress((p) => ({
              ...p,
              goal: msg.query?.maxResults || p.goal,
              plans: msg.plans || [],
            }));
            pushLog({ kind: 'start', text: `Search started · ${msg.query?.keywords} · ${msg.query?.location}` });
            if (msg.plans?.length > 1) {
              pushLog({ kind: 'page', text: `Backup queries ready: ${msg.plans.slice(1).join(', ')}` });
            }
            break;
          case 'plan':
            setProgress((p) => ({ ...p, plan: msg.query }));
            if (msg.index > 0) pushLog({ kind: 'page', text: `Broadening: “${msg.query}”` });
            break;
          case 'fetched':
            setProgress((p) => ({ ...p, fetched: msg.scraped, kept: msg.kept ?? p.kept }));
            break;
          case 'kept':
            merge(msg.jobs);
            setProgress((p) => ({
              ...p,
              kept: msg.meta?.keptTotal ?? p.kept,
              fetched: msg.meta?.fetched ?? p.fetched,
              gap: msg.meta?.gap ?? p.gap,
              requests: msg.meta?.requests ?? p.requests,
              throttled: msg.meta?.throttled ?? p.throttled,
            }));
            pushLog({ kind: 'ok', text: `+${msg.jobs.length} matching · page ${(msg.meta?.pageIndex ?? 0) + 1}` });
            break;
          case 'progress':
            setProgress((p) => ({
              ...p,
              fetched: Math.max(p.fetched, msg.fetched ?? 0),
              kept: msg.kept ?? p.kept,
              gap: msg.gap ?? p.gap,
              requests: msg.requests ?? p.requests,
              throttled: msg.throttled ?? p.throttled,
            }));
            break;
          case 'page_error':
            pushLog({ kind: 'warn', text: `Page ${msg.pageIndex} ${msg.status || ''} ${msg.error || ''} — pacing at ${msg.gap}ms` });
            break;
          case 'page_empty':
            pushLog({ kind: 'warn', text: `Offset ${msg.pageIndex} came back empty${msg.retry ? ' — retrying once' : ' — moving on'}` });
            break;
          case 'filtered':
            setProgress((p) => ({ ...p, rejected: msg.rejected }));
            break;
          case 'detail':
            merge([msg.job]);
            setProgress((p) => ({
              ...p,
              enriched: (p.enriched || 0) + 1,
              waitMs: 0,
              gap: msg.meta?.gap ?? p.gap,
              requests: msg.meta?.requests ?? p.requests,
              throttled: msg.meta?.throttled ?? p.throttled,
            }));
            break;
          case 'detail_wait':
            setProgress((p) => ({ ...p, phase: 'detail', waitMs: msg.waitMs, enriched: msg.done, enrichTotal: msg.total }));
            break;
          case 'enrich_start':
            setProgress((p) => ({ ...p, phase: 'detail', enrichTotal: msg.total, enriched: 0, waitMs: 0 }));
            pushLog({ kind: 'page', text: `Reading ${msg.total} full postings` });
            break;
          case 'enrich_done':
            setProgress((p) => ({ ...p, phase: 'search', waitMs: 0 }));
            break;
          case 'enrich_skipped':
            pushLog({ kind: 'warn', text: `Detail skipped: ${msg.reason}` });
            break;
          case 'done': {
            terminal();
            setStats({
              ...msg.stats,
              stopReason: msg.stopReason,
              delivered: msg.delivered,
              fetched: msg.fetched,
              rejected: msg.rejected || 0,
              relevance: msg.relevance,
              plansRun: msg.plansRun,
            });
            if (msg.resumable && !stopRef.current && resumeCount.current < MAX_RESUMES) {
              resumeCount.current += 1;
              setStatus('paused');
              pushLog({ kind: 'warn', text: 'Time budget reached — resuming where it stopped' });
              setTimeout(() => {
                if (!stopRef.current) open(queryRef.current, msg.cursor, true);
              }, 800);
            } else {
              setStatus('done');
              pushLog({
                kind: 'ok',
                text: `Finished · ${msg.delivered} kept of ${msg.fetched ?? 0} scanned · ${msg.stopReason}`,
              });
            }
            break;
          }
          case 'error':
            terminal();
            setError(msg.message || 'Stream error');
            setStatus(msg.recovered ? 'done' : 'error');
            pushLog({ kind: 'err', text: msg.message || 'Stream error' });
            break;
          default:
            break;
        }
      };

      es.onerror = () => {
        terminal();
        if (stopRef.current) {
          setStatus('stopped');
          return;
        }
        // Only a network-level failure lands here now (a clean `done` closes the socket first).
        setError('Connection dropped before the crawl finished. Press “Scrape jobs” to retry — it backs off for a few seconds first.');
        setStatus('error');
        pushLog({ kind: 'err', text: 'Stream connection dropped' });
      };
    },
    [close, merge, pushLog]
  );

  const start = useCallback(
    (query) => {
      stopRef.current = false;
      queryRef.current = query;
      open(query, null, false);
    },
    [open]
  );

  const stop = useCallback(() => {
    stopRef.current = true;
    close();
    setStatus('stopped');
    pushLog({ kind: 'warn', text: 'Stopped by you — results kept' });
  }, [close, pushLog]);

  useEffect(() => () => close(), [close]);

  return { status, jobs, stats, error, log, progress, start, stop };
}
