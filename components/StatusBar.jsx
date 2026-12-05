'use client';

/**
 * StatusBar — the honest progress line.
 *
 * `fetched` is how many postings the crawler scanned; `kept` is how many survived the relevance
 * tier. Showing only the kept count made the app look broken during a filtered run, so the bar
 * tracks the scan (real work done) and the kept count sits beside it as the result.
 */
export default function StatusBar({ status, progress, stats, jobs, onStop }) {
  const busy = status === 'running' || status === 'paused';
  const goal = Number(progress.goal) > 0 ? Number(progress.goal) : 0;
  const scanned = Number(progress.fetched) || 0;
  const pct = goal ? Math.min(100, Math.round((Math.min(scanned, goal) / goal) * 100)) : 0;
  const inDetail = progress.phase === 'detail';

  const copy = {
    idle: { label: 'Ready', tone: 'text-ink-400', dot: 'bg-ink-300' },
    running: { label: inDetail ? 'Reading postings' : 'Scanning LinkedIn', tone: 'text-ink-900', dot: 'bg-moss-500 animate-pulsedot' },
    paused: { label: 'Resuming…', tone: 'text-accent-700', dot: 'bg-accent-500 animate-pulsedot' },
    done: { label: 'Complete', tone: 'text-moss-500', dot: 'bg-moss-500' },
    error: { label: 'Interrupted', tone: 'text-ember-500', dot: 'bg-ember-500' },
    stopped: { label: 'Stopped', tone: 'text-ink-500', dot: 'bg-ink-400' },
  }[status] || { label: status, tone: 'text-ink-400', dot: 'bg-ink-300' };

  const explain = (() => {
    if (status === 'idle') return '';
    if (status === 'running' && inDetail) return '';
    if (status === 'running' && scanned === 0) {
      return progress.gap > 1800 ? `LinkedIn is pacing us — next request in ~${Math.ceil(progress.gap / 1000)}s` : 'Fetching the first page';
    }
    if (status === 'done' || status === 'stopped' || status === 'error') {
      if (stats?.fetched && stats?.delivered === 0) {
        return `${stats.fetched} postings scanned, none matched your keywords closely`;
      }
      if (stats?.stopReason === 'blocked' || stats?.stopReason === 'blocked_or_empty') {
        return 'LinkedIn throttled this IP — try again in a few minutes or slower pacing';
      }
      if (stats?.stopReason === 'time_budget') {
        return 'Time budget reached — narrow the search or lower the result count';
      }
    }
    return '';
  })();

  return (
    <div className="card sticky top-3 z-20 overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${copy.dot}`} />
          <span className={`text-sm font-semibold ${copy.tone}`}>{copy.label}</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-2xs text-ink-400">
          {inDetail ? (
            <span className={progress.waitMs ? 'text-amber-600' : 'text-accent-700'}>
              {progress.waitMs ? (
                <>
                  cooling down <span className="text-ink-900">{Math.max(1, Math.ceil(progress.waitMs / 1000))}s</span>
                  <span className="text-ink-300"> · {progress.enriched || 0}/{progress.enrichTotal || 0}</span>
                </>
              ) : (
                <>
                  posting <span className="text-ink-900">{progress.enriched || 0}</span>
                  <span className="text-ink-300"> / {progress.enrichTotal || 0}</span>
                </>
              )}
            </span>
          ) : (
            <>
              {/* Matched is the number the user cares about: give it weight, keep the rest quiet. */}
              <span className="inline-flex items-baseline gap-1.5 text-xs" title="Postings that matched your keywords">
                <span className={`font-semibold ${jobs ? 'text-moss-500' : 'text-ink-900'}`}>{jobs}</span>
                <span className="text-2xs text-ink-400">matched</span>
              </span>
              <span className="text-ink-300" title="Postings scanned so far">
                of {scanned} scanned
              </span>
            </>
          )}
          {progress.requests ? <span className="hidden sm:inline">{progress.requests} req</span> : null}
          {progress.throttled ? (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-ember-100/70 px-1.5 py-0.5 text-[0.6875rem] text-ember-500"
              title="LinkedIn is slowing us down; the crawler backs off automatically"
            >
              throttled ×{progress.throttled}
            </span>
          ) : null}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {busy ? (
            <button type="button" onClick={onStop} className="btn-ghost !min-h-[34px] !px-3 text-2xs">
              Stop
            </button>
          ) : null}
        </div>
      </div>

      {explain ? <p className="px-4 pb-2 text-2xs leading-relaxed text-ink-400">{explain}</p> : null}

      <div
        className="h-0.5 w-full bg-surface-200"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={goal || 100}
        aria-valuenow={goal ? Math.min(scanned, goal) : 0}
        aria-label="Crawl progress"
      >
        <div className="h-full bg-ink-900 transition-all duration-500 ease-out" style={{ width: `${status === 'idle' ? 0 : pct}%` }} />
      </div>
    </div>
  );
}
