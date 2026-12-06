import { toCSV } from './export.js';
let pass = 0; const fails = [];
const check = (n, c, d='') => { if (c) { pass++; console.log('  ✓ '+n); } else { fails.push(n+' '+d); console.log('  ✗ '+n+' '+d); } };

const jobs = [
  { title: 'DevOps Engineer', company: 'Acme, Inc.', location: 'Lahore', postedLabel: '1 days ago', url: 'https://x/1', workplace: 'remote' },
  { title: '=HYPERLINK("http://evil")', company: '+cmd|calc', location: 'Remote', url: 'https://x/2' },
  { title: '@SUM(A1:A9)', company: '-2+3', location: 'X', url: 'https://x/3' },
];
const csv = toCSV(jobs);
const lines = csv.split('\r\n');
check('header has Workplace column', lines[0].includes('Workplace'));
check('CRLF line endings', csv.includes('\r\n'));
check('quotes a value containing a comma', lines[1].includes('"Acme, Inc."'));
check('formula = neutralised', lines[2].includes("'=HYPERLINK"));
check('formula + neutralised', lines[2].includes("'+cmd"));
check('formula @ neutralised', lines[3].includes("'@SUM"));
check('formula - neutralised', lines[3].includes("'-2+3"));
check('one line per row', lines.length === 4, String(lines.length));

console.log(`\nEXPORT: ${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
