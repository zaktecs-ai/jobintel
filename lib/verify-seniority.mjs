import { inferSeniority, effectiveSeniority, matchesSeniority, LEVEL_NAMES } from './seniority.js';

let pass = 0; const fails = [];
const check = (n, c, d = '') => { if (c) { pass++; console.log(`  ✓ ${n}`); } else { fails.push(n + ' ' + d); console.log(`  ✗ ${n} ${d}`); } };

console.log('\n── inferSeniority from the title');
check('intern -> Internship', inferSeniority('Marketing Intern') === 'Internship');
check('trainee -> Internship', inferSeniority('Data Trainee') === 'Internship');
check('junior -> Entry level', inferSeniority('Junior Python Developer') === 'Entry level');
check('senior -> Mid-Senior', inferSeniority('Senior Backend Engineer') === 'Mid-Senior level');
check('lead -> Mid-Senior', inferSeniority('Lead Data Engineer') === 'Mid-Senior level');
check('architect -> Mid-Senior', inferSeniority('Cloud Architect') === 'Mid-Senior level');
check('director -> Executive', inferSeniority('Director of Engineering') === 'Executive');
check('plain title -> unknown', inferSeniority('Python Developer') === '', inferSeniority('Python Developer'));

console.log('\n── effectiveSeniority prefers the detail-page value');
check('detail wins', effectiveSeniority({ title: 'Junior Dev', seniority: 'Mid-Senior level' }) === 'mid-senior level');
check('falls back to title', effectiveSeniority({ title: 'Senior Dev', seniority: '' }) === 'mid-senior level');

console.log('\n── matchesSeniority');
check('no request passes', matchesSeniority('Entry level', []) === true);
check('entry matches entry', matchesSeniority('Entry level', [2]) === true);
check('mid-senior fails an entry request', matchesSeniority('Mid-Senior level', [2]) === false);
check('unknown level passes (cannot prove it wrong)', matchesSeniority('', [2]) === true);
check('N/A passes only a broad ask', matchesSeniority('Not applicable', [2]) === false);
check('N/A passes when 5 tiers requested', matchesSeniority('Not applicable', [1, 2, 3, 4, 5]) === true);

console.log(`\nSENIORITY: ${pass} passed, ${fails.length} failed`);
if (fails.length) { fails.forEach(f => console.log(' - ' + f)); process.exit(1); }
