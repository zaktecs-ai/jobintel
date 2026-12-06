import { buildQueryPlans } from './queryplan.js';
import { scoreTitle } from './relevance.js';

let pass = 0; const fails = [];
const check = (n, c, d = '') => { if (c) { pass++; console.log(`  ✓ ${n}`); } else { fails.push(n + ' ' + d); console.log(`  ✗ ${n} ${d}`); } };

console.log('\n── Query plans');
const scraper = buildQueryPlans('data scraper');
check('first plan is the exact query', scraper[0].query === 'data scraper' && scraper[0].kind === 'exact');
check('adds scraping-family terms', scraper.some(p => /scrap|extract|collection|crawl/i.test(p.query)), scraper.map(p => p.query).join(', '));
check('slate is capped', scraper.length <= 6, String(scraper.length));
check('no duplicates', new Set(scraper.map(p => p.query.toLowerCase())).size === scraper.length);

const py = buildQueryPlans('python developer');
check('python family includes backend/software', py.some(p => /backend|software|python engineer/i.test(p.query)), py.map(p => p.query).join(', '));

const empty = buildQueryPlans('   ');
check('blank query -> no plans', empty.length === 0);

const single = buildQueryPlans('devops');
check('single word still gets family plans', single.length > 1, single.map(p => p.query).join(', '));

console.log('\n── Plans still honour the strict matcher');
const titleHit = ['Web Scraper', 'Data Scraper', 'Scraper Developer'];
const kept = titleHit.filter(t => scoreTitle(t, 'data scraper').score >= 0.9);
check('strict tier keeps only exact/strong', kept.length === 1 && kept[0] === 'Data Scraper', kept.join(', '));

console.log(`\nQUERYPLAN: ${pass} passed, ${fails.length} failed`);
if (fails.length) { fails.forEach(f => console.log(' - ' + f)); process.exit(1); }
