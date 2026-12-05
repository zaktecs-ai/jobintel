import { scoreTitle, isRelevant, tokenize, normalizeToken, TIERS, DEFAULT_THRESHOLD } from './relevance.js';

let pass = 0;
const fails = [];
const check = (n, c, d = '') => {
  if (c) {
    pass += 1;
    console.log(`  ✓ ${n}`);
  } else {
    fails.push(`${n} ${d}`);
    console.log(`  ✗ ${n} ${d}`);
  }
};

console.log('\n── normalizeToken / tokenize');
check('plural folded to family key', normalizeToken('Scrapers') === 'scrape', normalizeToken('Scrapers'));
check('hyphen splits into two tokens', tokenize('Data-Scraper!').join(',') === 'data,scrape', tokenize('Data-Scraper!'));
check('punctuation stripped', normalizeToken('Scraper!') === 'scrape', normalizeToken('Scraper!'));
check('c++ kept', normalizeToken('C++') === 'c++');
check('c# kept', normalizeToken('C#') === 'c#');
check('react.js folds to react', normalizeToken('React.js') === 'react', normalizeToken('React.js'));
check('node.js folds to node', normalizeToken('Node.js') === 'node', normalizeToken('Node.js'));
check('specialist not truncated', normalizeToken('Specialist') === 'specialist', normalizeToken('Specialist'));
check('AWS is not a plural', normalizeToken('AWS') === 'aws', normalizeToken('AWS'));
check('stopwords removed', !tokenize('the job of a data scraper').includes('the'), tokenize('the job of a data scraper'));
check('seniority noise dropped', tokenize('Senior Python Developer').join(',') === 'python,develop', tokenize('Senior Python Developer'));
check('tokenize handles separators', tokenize('Data Scraper / Analyst').join(',') === 'data,scrape,analyst', tokenize('Data Scraper / Analyst'));

console.log('\n── REGRESSION: short queries are first-class');
for (const q of ['sql', 'qa', 'ios', 'go', 'ml', 'ai', 'ux', 'hr']) {
  check(`"${q}" tokenizes`, tokenize(q).length === 1, JSON.stringify(tokenize(q)));
}
check('"sql" matches SQL Developer', isRelevant('SQL Developer', 'sql'));
check('"qa" matches QA Engineer', isRelevant('QA Engineer', 'qa'));
check('"ios" matches iOS Developer', isRelevant('iOS Developer', 'ios'));

console.log('\n── REGRESSION: .js / compound tech names');
check('React.js Developer matches "react developer"', isRelevant('React.js Developer', 'react developer'), `${scoreTitle('React.js Developer', 'react developer').score}`);
check('Node.js Engineer matches "node"', isRelevant('Node.js Engineer', 'node'));
check('DevOps Engineer matches "devops"', isRelevant('DevOps Engineer', 'devops'), JSON.stringify(tokenize('DevOps Engineer')));
check('Full-Stack Developer matches "full stack"', isRelevant('Full-Stack Developer', 'full stack'), JSON.stringify(tokenize('Full-Stack Developer')));

console.log('\n── REGRESSION: seniority words no longer break a match');
check('Junior Python Developer matches "python developer"', isRelevant('Junior Python Developer', 'python developer'), `${scoreTitle('Junior Python Developer', 'python developer').score}`);
check('Senior Developer matches "developer"', isRelevant('Senior Developer', 'developer'));
check('Lead React Engineer matches "react engineer"', isRelevant('Lead React Engineer', 'react engineer'));

console.log('\n── THE original bug: "Data Scraper" query');
const Q = 'Data Scraper';
const actual = [
  'Vision-Language-Action (VLA) Annotator - Pakistan',
  'Google Ads Executive',
  'Zoho Developer',
  'Business Development Representative (6PM to 3AM PKT - Entry Level)',
  'Virtual Assistant',
  'Senior Data Analyst',
  'HR Coordinator - Recruitment & Employee Relations',
  'Accounting and Inventory Assistant',
  'Senior PHP Developer - OOP, MVC, RESTful APIs',
  'GoHighLevel Expert & Executive Assistant',
  'Sales Development Representative (SDR)',
  'Talent Sourcer',
  'Lead Acquisition Executive',
];
for (const title of actual) {
  const s = scoreTitle(title, Q);
  check(`reject unrelated: "${title.slice(0, 38)}"`, s.score < DEFAULT_THRESHOLD, `score=${s.score.toFixed(2)} tier=${s.tier}`);
}

for (const title of ['Data Scraper', 'Data Scrapers', 'Senior Data Scraper Engineer', 'Data Scraping Specialist']) {
  const s = scoreTitle(title, Q);
  check(`strict accept: "${title}"`, isRelevant(title, Q), `score=${s.score.toFixed(2)} tier=${s.tier}`);
}

for (const title of ['Web Scraper', 'Scraper Developer']) {
  const s = scoreTitle(title, Q);
  check(`broad accept: "${title}"`, s.score >= TIERS[1].threshold, `score=${s.score.toFixed(2)} tier=${s.tier}`);
  check(`strict reject: "${title}"`, !isRelevant(title, Q), `score=${s.score.toFixed(2)}`);
}

console.log('\n── Order matters: phrase beats scrambled tokens');
check('exact phrase = 1', scoreTitle('Data Scraper', Q).score === 1);
check('exact tier for phrase', scoreTitle('Senior Data Scraper', Q).tier === 'exact');
check('scrambled single-word title rejected', !isRelevant('Data Analyst', Q), `${scoreTitle('Data Analyst', Q).score.toFixed(2)}`);

console.log('\n── Single-token queries');
check('"python" matches Python Developer', isRelevant('Python Developer', 'python'));
check('"python" rejects Java Developer', !isRelevant('Java Developer', 'python'));
check('"react" matches React Native Lead', isRelevant('React Native Lead', 'react'));
check('"react" rejects Node Backend Engineer', !isRelevant('Node Backend Engineer', 'react'));

console.log('\n── Multi-token queries');
check('"python developer" -> Senior Python Developer', isRelevant('Senior Python Developer', 'python developer'));
check('"python developer" rejects "Python Data Analyst"', !isRelevant('Python Data Analyst', 'python developer'), `${scoreTitle('Python Data Analyst', 'python developer').score.toFixed(2)}`);
check('"qa engineer" -> SQA Engineer', isRelevant('SQA Engineer', 'qa engineer'));
check('"flutter developer" -> Flutter Developer', isRelevant('Flutter Developer', 'flutter developer'));
check('"react developer" rejects Java Developer', !isRelevant('Java Developer', 'react developer'), `${scoreTitle('Java Developer', 'react developer').score}`);
check('"devops" rejects Site Reliability Engineer', !isRelevant('Site Reliability Engineer', 'devops'));

console.log('\n── Robustness');
check('empty title scores 0', scoreTitle('', Q).score === 0);
check('null title safe', scoreTitle(null, Q).score === 0);
check('empty query passes everything', isRelevant('Anything At All', '') === true);
check('whitespace query passes', isRelevant('Anything', '   ') === true);
check('unicode title safe', Number.isFinite(scoreTitle('Développeur Données', Q).score));
check('very long title safe', Number.isFinite(scoreTitle('A '.repeat(200) + 'Data Scraper', Q).score));

console.log('\n── TIERS ladder');
check('3 tiers defined', TIERS.length === 3);
check('tiers descending', TIERS[0].threshold > TIERS[1].threshold && TIERS[1].threshold > TIERS[2].threshold);
check('any tier always passes', scoreTitle('Zoho Developer', Q).score >= TIERS[2].threshold);

console.log(`\n${'─'.repeat(50)}\nRELEVANCE: ${pass} passed, ${fails.length} failed`);
for (const f of fails) console.log('  -', f);
process.exit(fails.length ? 1 : 0);
