'use client';

import { useMemo } from 'react';
import { effectiveSeniority } from '@/lib/seniority';
import { workplaceOf, WORKPLACE_LABEL } from '@/lib/workplace';

export function Toolbar({ jobs, total, keyword, onExport, rejected, fetched }) {
  return (
    <div className="card flex flex-wrap items-center gap-2 px-4 py-3">
      <div className="mr-auto flex min-w-0 flex-wrap items-baseline gap-2">
        <h2 className="text-sm font-semibold text-ink-900">Results</h2>
        <span className="font-mono text-2xs text-ink-400">
          {jobs.length}
          {total ? ` / ${total}` : ''}
        </span>
        {keyword ? (
          <span className="hidden max-w-[200px] truncate rounded-full bg-surface-100 px-2 py-0.5 text-2xs text-ink-500 sm:inline">
            {keyword}
          </span>
        ) : null}
        {fetched ? (
          <span className="text-2xs text-ink-300" title="Postings scanned vs postings that matched">
            {fetched} scanned
          </span>
        ) : null}
        {rejected ? (
          <span
            className="rounded-full bg-amber-50 px-2 py-0.5 text-2xs text-amber-700"
            title="Postings LinkedIn returned for these keywords whose titles do not describe the role"
          >
            {rejected} off-topic hidden
          </span>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onExport('csv')}
        disabled={!jobs.length}
        className="btn-ghost !min-h-[34px] !px-3 text-2xs disabled:opacity-40"
      >
        CSV
      </button>
      <button
        type="button"
        onClick={() => onExport('json')}
        disabled={!jobs.length}
        className="btn-ghost !min-h-[34px] !px-3 text-2xs disabled:opacity-40"
      >
        JSON
      </button>
      <button
        type="button"
        onClick={() => onExport('pdf')}
        disabled={!jobs.length}
        className="btn-ghost !min-h-[34px] !px-3 text-2xs disabled:opacity-40"
      >
        PDF
      </button>
    </div>
  );
}

const SORTS = [
  { id: 'relevance', label: 'Best match' },
  { id: 'newest', label: 'Newest' },
  { id: 'company', label: 'Company' },
];

export function FilterBar({
  jobs,
  filtered,
  query,
  setQuery,
  seniority,
  setSeniority,
  workplace,
  setWorkplace,
  onlyFresh,
  setOnlyFresh,
  sort,
  setSort,
}) {
  const levels = useMemo(() => {
    const s = new Set();
    for (const j of jobs) {
      const l = effectiveSeniority(j);
      if (l) s.add(l);
    }
    return Array.from(s).sort().slice(0, 8);
  }, [jobs]);

  const places = useMemo(() => {
    const s = new Set();
    for (const j of jobs) {
      const p = workplaceOf(j);
      if (p) s.add(p);
    }
    return Array.from(s);
  }, [jobs]);

  return (
    <div className="card space-y-2.5 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <svg
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-300"
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
            <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter results by title or company"
            aria-label="Filter results by title or company"
            className="field !py-1.5 !pl-8 text-xs"
          />
        </div>
        <span className="font-mono text-2xs text-ink-400">{filtered} shown</span>
      </div>

      {levels.length ? (
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setSeniority('')} aria-pressed={seniority === ''} className={`chip !text-2xs ${seniority === '' ? 'chip-on' : ''}`}>
            All levels
          </button>
          {levels.map((l) => (
            <button
              type="button"
              key={l}
              onClick={() => setSeniority(seniority === l ? '' : l)}
              aria-pressed={seniority === l}
              className={`chip !text-2xs ${seniority === l ? 'chip-on' : ''}`}
            >
              {l}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setOnlyFresh(!onlyFresh)}
          aria-pressed={onlyFresh}
          className={`chip !text-2xs ${onlyFresh ? 'chip-on' : ''}`}
        >
          Posted last 3 days
        </button>
        {places.map((p) => (
          <button
            type="button"
            key={p}
            onClick={() => setWorkplace(workplace === p ? '' : p)}
            aria-pressed={workplace === p}
            className={`chip !text-2xs ${workplace === p ? 'chip-on' : ''}`}
          >
            {WORKPLACE_LABEL[p]}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1">
          <span className="label">Sort</span>
          {SORTS.map((s) => (
            <button
              type="button"
              key={s.id}
              onClick={() => setSort(s.id)}
              aria-pressed={sort === s.id}
              className={`inline-flex h-7 min-h-[34px] items-center rounded-md px-2 text-2xs font-medium transition ${
                sort === s.id ? 'bg-ink-900 text-white' : 'text-ink-400 hover:bg-surface-100 hover:text-ink-700'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
