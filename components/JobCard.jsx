'use client';

import { useState } from 'react';
import { formatAge } from '@/lib/freshness';
import { WORKPLACE_LABEL, workplaceOf } from '@/lib/workplace';
import { effectiveSeniority } from '@/lib/seniority';

/**
 * Highlight query words in a title.
 *
 * The regex must be created fresh for each test — a `/g` regex carries `lastIndex` between calls,
 * so reusing one for both `split` and `test` highlights every other occurrence and skips the rest.
 */
function Highlight({ text, term }) {
  const value = String(text || '');
  const words = String(term || '')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 2)
    .slice(0, 4);
  if (!words.length) return value;

  const source = `(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`;
  const matcher = new RegExp(source, 'i');
  const parts = value.split(new RegExp(source, 'gi'));
  return parts.map((part, i) =>
    i % 2 === 1 || matcher.test(part) ? (
      <mark key={i} className="rounded bg-accent-50 px-0.5 text-accent-700">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export default function JobCard({ job, index = 0, keyword }) {
  const [open, setOpen] = useState(false);
  const description = String(job.description || '');
  const hasDetail = description.length > 0;
  const workplace = workplaceOf(job);
  const level = effectiveSeniority(job);

  return (
    <article
      className="card group animate-rise overflow-hidden transition duration-200 hover:shadow-lift"
      style={{ animationDelay: `${Math.min(index, 12) * 22}ms` }}
    >
      <div className="flex gap-3.5 p-4">
        <div className="shrink-0">
          {job.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={job.logo}
              alt=""
              width={40}
              height={40}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-lg border border-surface-200 bg-white object-contain p-1"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                if (e.currentTarget.nextElementSibling) {
                  e.currentTarget.nextElementSibling.style.display = 'flex';
                }
              }}
            />
          ) : null}
          <div
            className="h-10 w-10 items-center justify-center rounded-lg border border-surface-200 bg-surface-50 text-sm font-semibold text-ink-400"
            style={{ display: job.logo ? 'none' : 'flex' }}
            aria-hidden="true"
          >
            {(job.company || '?').slice(0, 1).toUpperCase()}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-[0.9375rem] font-semibold leading-snug text-ink-900" title={job.title}>
                <Highlight text={job.title} term={keyword} />
              </h3>
              <p className="mt-0.5 truncate text-sm text-ink-500">{job.company}</p>
            </div>
            <a
              href={job.applyUrl || job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[32px] shrink-0 items-center rounded-md border border-surface-300 px-2.5 text-2xs font-medium text-ink-500 transition hover:border-ink-300 hover:text-ink-900"
            >
              Apply ↗
            </a>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-400">
            <span className="inline-flex min-w-0 items-center gap-1" title={job.location}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z" stroke="currentColor" strokeWidth="2" />
                <circle cx="12" cy="10" r="2.4" stroke="currentColor" strokeWidth="2" />
              </svg>
              <span className="max-w-[22ch] truncate">{job.location || 'Location not stated'}</span>
            </span>
            <span className="inline-flex items-center gap-1" title="Posted">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
                <path d="M12 7v5l3.5 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              {formatAge(job)}
            </span>
            {workplace ? (
              <span className="rounded-full border border-surface-200 bg-surface-50 px-2 py-0.5 text-2xs font-medium text-ink-500">
                {WORKPLACE_LABEL[workplace]}
              </span>
            ) : null}
            {job.earlyApplicant ? (
              <span className="rounded-full bg-moss-100 px-2 py-0.5 text-2xs font-medium text-moss-500">Early applicant</span>
            ) : null}
            {job.applicants ? (
              <span className="inline-flex items-center gap-1" title="Applicants reported by LinkedIn">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="9" cy="8" r="3.2" stroke="currentColor" strokeWidth="2" />
                  <path d="M3.5 19c.6-3 2.9-4.6 5.5-4.6s4.9 1.6 5.5 4.6M16 5.6a3 3 0 0 1 0 5.8M17.5 14.6c2 .5 3.3 2 3.8 4.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                {job.applicants}
              </span>
            ) : null}
            {job.matchTier ? (
              <span
                className={`rounded-full px-2 py-0.5 text-2xs font-medium tabular-nums ${
                  job.matchTier === 'exact' || job.matchTier === 'strong'
                    ? 'bg-accent-50 text-accent-700'
                    : 'bg-surface-100 text-ink-500'
                }`}
                title={job.matchPlan && job.matchPlan !== keyword ? `Found via the query “${job.matchPlan}”` : 'How well the title matches your keywords'}
              >
                {job.matchTier === 'exact' ? 'Exact title match' : job.matchTier === 'strong' ? 'Title match' : 'Related title'}
              </span>
            ) : null}
            {job.salary ? (
              <span className="rounded-full bg-accent-50 px-2 py-0.5 text-2xs font-medium text-accent-700">{job.salary}</span>
            ) : null}
          </div>

          {level || job.employmentType || job.industry || job.applicants ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
            {level ? (
              <span
                className="rounded border border-surface-200 bg-surface-50 px-1.5 py-0.5 font-mono text-2xs text-ink-500"
                title={job.seniority ? 'Seniority level reported by LinkedIn' : 'Level inferred from the job title'}
              >
                {job.seniority ? level : `~${level}`}
              </span>
            ) : null}
              {job.employmentType ? (
                <span className="rounded border border-surface-200 bg-surface-50 px-1.5 py-0.5 font-mono text-2xs text-ink-500">
                  {job.employmentType}
                </span>
              ) : null}
              {job.industry ? (
                <span className="max-w-[20ch] truncate rounded border border-surface-200 bg-surface-50 px-1.5 py-0.5 font-mono text-2xs text-ink-500" title={job.industry}>
                  {job.industry}
                </span>
              ) : null}
              {job.applicants ? (
                <span className="rounded border border-surface-200 bg-surface-50 px-1.5 py-0.5 font-mono text-2xs text-ink-500">
                  {job.applicants}
                </span>
              ) : null}
            </div>
          ) : null}

          {hasDetail ? (
            <div className="mt-3">
              <p className={`whitespace-pre-line text-[0.8125rem] leading-relaxed text-ink-500 ${open ? '' : 'line-clamp-3'}`}>
                {description}
              </p>
              {description.length > 260 ? (
                <button
                  type="button"
                  onClick={() => setOpen((v) => !v)}
                  aria-expanded={open}
                  className="mt-1.5 text-2xs font-medium text-accent-600 transition hover:text-accent-700"
                >
                  {open ? 'Show less' : 'Show full description'}
                </button>
              ) : null}
            </div>
          ) : job.detailStatus === 'error' || job.detailStatus === 'throttled' ? (
            <p className="mt-3 text-2xs text-ink-300">Full description unavailable — LinkedIn throttled the detail fetch</p>
          ) : (
            <p className="mt-3 text-2xs text-ink-300">
              Short listing · enable <span className="font-medium text-ink-400">Deep detail</span> for the full description
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
