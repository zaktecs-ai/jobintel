'use client';

import { formatAge } from './freshness.js';
import { workplaceOf, WORKPLACE_LABEL } from './workplace.js';
import { effectiveSeniority } from './seniority.js';

const COLUMNS = [
  ['title', 'Title'],
  ['company', 'Company'],
  ['location', 'Location'],
  ['workplace', 'Workplace'],
  ['postedAt', 'Posted date'],
  ['postedLabel', 'Posted'],
  ['seniority', 'Seniority'],
  ['employmentType', 'Employment type'],
  ['industry', 'Industry'],
  ['salary', 'Salary'],
  ['matchScore', 'Match score'],
  ['earlyApplicant', 'Early applicant'],
  ['url', 'URL'],
  ['description', 'Description'],
];

function cellValue(job, key) {
  if (key === 'workplace') {
    const w = workplaceOf(job);
    return w ? WORKPLACE_LABEL[w] : 'Not stated';
  }
  if (key === 'seniority') return job.seniority || effectiveSeniority(job);
  const v = job[key];
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  return v == null ? '' : String(v);
}

/**
 * CSV escaping that also defuses formula injection: a title starting with `=`, `+`, `-`, `@`,
 * tab or CR is executed as a formula by Excel/Sheets, and job titles are attacker-controlled
 * text from a third-party site. Prefix with a single quote and keep the value readable.
 */
function escapeCSV(value) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(jobs) {
  const head = COLUMNS.map(([, label]) => escapeCSV(label)).join(',');
  const body = jobs.map((j) => COLUMNS.map(([key]) => escapeCSV(cellValue(j, key))).join(',')).join('\r\n');
  return `${head}\r\n${body}`;
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadCSV(jobs, filename) {
  saveBlob(new Blob([`\uFEFF${toCSV(jobs)}`], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function downloadJSON(jobs, filename) {
  saveBlob(new Blob([JSON.stringify(jobs, null, 2)], { type: 'application/json' }), filename);
}

/* ------------------------------------------------------------------ PDF */

const PDF_UNIT = 1; // A4 page in points: 595 × 842 (1/72 inch).
const SIZE = { pageW: 595, pageH: 842, margin: 48 };
/** Helvetica advance width ≈ 0.5 × font size, so chars per line ≈ usable width / (size × 0.5). */
const charsFor = (size) => Math.floor(((SIZE.pageW - 2 * SIZE.margin) * 1.0) / (size * 0.5));

function pdfEscape(s) {
  // PDF uses WinAnsi; anything above that becomes a transliteration or a dot.
  return String(s || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrap(text, maxChars) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if (!w) continue;
    if ((line + (line ? ' ' : '') + w).length > maxChars) {
      if (line) lines.push(line);
      line = w.length > maxChars ? `${w.slice(0, maxChars - 1)}…` : w;
    } else {
      line += (line ? ' ' : '') + w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * A minimal, dependency-free PDF writer (Helvetica, A4). Enough for a readable job list that
 * opens in every viewer — no CDN script, no 300 kB library.
 */
export function downloadPDF(jobs, filename, meta = {}) {
  const pageH = SIZE.pageH;
  const pageW = SIZE.pageW;
  const margin = SIZE.margin;
  const pages = [];
  let ops = [];
  let y = pageH - margin;

  const text = (str, size, x, color = '0 0 0') => {
    ops.push(`BT /F1 ${(size * (size >= 10 ? 1 : 1)).toFixed(1)} Tf ${color} rg ${Math.round(x)} ${Math.round(y)} Td (${pdfEscape(str)}) Tj ET`);
  };
  const line = () => {
    ops.push(`0.85 0.86 0.9 RG 0.7 w ${margin} ${Math.round(y)} m ${pageW - margin} ${Math.round(y)} l S`);
  };
  const newPage = () => {
    pages.push(ops);
    ops = [];
    y = pageH - margin;
  };

  text('JobIntel — job export', 10, margin, '0.55 0.57 0.63');
  y -= 20 * PDF_UNIT;
  text(meta.keywords ? `Search: ${meta.keywords}` : 'Saved jobs', 18, margin);
  y -= 16 * PDF_UNIT;
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  text(`${jobs.length} postings · exported ${stamp} UTC`, 9, margin, '0.55 0.57 0.63');
  y -= 14 * PDF_UNIT;
  line();
  y -= 18 * PDF_UNIT;

  for (const job of jobs) {
    if (y < margin + 90 * PDF_UNIT) newPage();
    const titleLines = wrap(job.title, charsFor(11.5));
    text(titleLines[0] || 'Untitled', 12, margin);
    y -= 14 * PDF_UNIT;
    for (const extra of titleLines.slice(1)) {
      text(extra, 12, margin);
      y -= 14 * PDF_UNIT;
    }
    const bits = [job.company, job.location, formatAge(job)].filter(Boolean).join('  ·  ');
    text(bits, 9, margin, '0.36 0.39 0.46');
    y -= 11 * PDF_UNIT;
    const w = workplaceOf(job);
    const tags = [w ? WORKPLACE_LABEL[w] : '', job.salary || '', job.employmentType || ''].filter(Boolean).join('  ·  ');
    if (tags) {
      text(tags, 9, margin, '0.21 0.32 0.62');
      y -= 11 * PDF_UNIT;
    }
    text(job.url || '', 8, margin, '0.21 0.32 0.62');
    y -= 12 * PDF_UNIT;
    if (job.description) {
      const snippet = wrap(job.description, charsFor(8.5)).slice(0, 3);
      for (const l of snippet) {
        if (y < margin + 20 * PDF_UNIT) break;
        text(l, 9, margin, '0.38 0.4 0.45');
        y -= 10 * PDF_UNIT;
      }
    }
    y -= 6 * PDF_UNIT;
    line();
    y -= 14 * PDF_UNIT;
  }
  pages.push(ops);

  // ---- assemble ----
  const objects = [];
  const add = (body) => {
    objects.push(body);
    return objects.length;
  };

  const fontId = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const pagesId = objects.length + 1 + pages.length * 2; // placeholder, fixed below
  const pageIds = [];
  const contentIds = [];
  for (const pageOps of pages) {
    const stream = pageOps.join('\n');
    contentIds.push(add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`));
  }
  const realPagesId = objects.length + pages.length + 1;
  for (let i = 0; i < pages.length; i++) {
    pageIds.push(
      add(
        `<< /Type /Page /Parent ${realPagesId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentIds[i]} 0 R >>`
      )
    );
  }
  const pagesObjId = add(`<< /Type /Pages /Kids [${pageIds.map((p) => `${p} 0 R`).join(' ')}] /Count ${pageIds.length} >>`);
  const catalogId = add(`<< /Type /Catalog /Pages ${pagesObjId} 0 R >>`);
  void pagesId;

  let out = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF`;

  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  saveBlob(new Blob([bytes], { type: 'application/pdf' }), filename);
}
