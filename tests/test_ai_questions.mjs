// Comprehensive AI test harness — runs browser-ai.js against real corpus with many questions
// Usage: node tests/test_ai_questions.mjs

import { readFileSync } from 'fs';
import { createServer } from 'http';

// Serve the DAWAH X corpus from /tmp/dawahx-upstream locally
const CORPUS_ROOT = '/tmp/dawahx-upstream';

const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  if (path === '/live.json') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ texts: [], videos: [], names: {} }));
    return;
  }
  try {
    const filePath = CORPUS_ROOT + path;
    const data = readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(data);
  } catch (_) {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise((resolve) => server.listen(0, '0.0.0.0', resolve));
const port = server.address().port;
console.log(`Local corpus server on port ${port}`);

// Load browser-ai.js source
const src = readFileSync('./browser-ai.js', 'utf8');

// Create a global scope with fetch pointed to local server
const sandbox = {
  fetch: async (url) => {
    // Handle relative paths like "search/titles.json" and full URLs like
    // "https://ebrahim-ead.github.io/DAWAH-X/search/meta.json" — strip the /DAWAH-X prefix
    let path;
    if (url.startsWith('http')) {
      const u = new URL(url);
      path = u.pathname.replace(/^\/DAWAH-X/, '').replace(/^\/Ebrahim-ead\/DAWAH-X\/main/, '');
    } else {
      path = url;
    }
    const localUrl = `http://localhost:${port}/${path.replace(/^\/+/, '')}`;
    const r = await fetch(localUrl);
    return r;
  },
  performance: { now: () => Date.now() },
  atob: (b) => Buffer.from(b, 'base64').toString('binary'),
  btoa: (b) => Buffer.from(b, 'binary').toString('base64'),
  console,
  URL,
  Set,
  Map,
  Float32Array,
  Int32Array,
  Array,
  Object,
  String,
  Number,
  Boolean,
  RegExp,
  Error,
  Promise,
  Date,
  JSON,
  Math,
  parseInt,
  parseFloat,
  isNaN,
  encodeURIComponent,
  decodeURIComponent,
};

const vm = await import('vm');
const context = vm.createContext(sandbox);
vm.runInContext(src, context, { filename: 'browser-ai.js' });

const engine = sandbox.DawahXBrowserAI;

// Initialize the engine
await engine.init();
console.log('Engine initialized. Corpus:', engine.meta?.n || 'unknown');

// Test questions — covering various topics, languages, and edge cases
const testQuestions = [
  // Bengali core topics
  { q: 'রোজা কী কি করব', expect: 'রোজা', desc: 'রোজা কী' },
  { q: 'নামাজ কি কি করব', expect: 'নামাজ', desc: 'নামাজ কি' },
  { q: 'ওযু কি করব', expect: 'ওযু', desc: 'ওযু কি' },
  { q: 'কুরআন কি', expect: 'কুরআন', desc: 'কুরআন কি' },
  { q: 'হাদিস কি', expect: 'হাদিস', desc: 'হাদিস কি' },
  { q: 'দোয়া কি', expect: 'দোয়া', desc: 'দোয়া কি' },
  { q: 'যাকাত কি', expect: 'যাকাত', desc: 'যাকাত কি' },
  { q: 'হজ্জ কি', expect: 'হজ্জ', desc: 'হজ্জ কি' },
  { q: 'তালাক কি', expect: 'তালাক', desc: 'তালাক কি' },
  { q: 'বিয়ে কি', expect: 'বিয়ে', desc: 'বিয়ে কি' },
  { q: 'ফতোয়া কি', expect: 'ফতোয়া', desc: 'ফতোয়া কি' },
  { q: 'শিরক কি', expect: 'শিরক', desc: 'শিরক কি' },
  { q: 'তাকওয়া কি', expect: 'তাকওয়া', desc: 'তাকওয়া কি' },
  { q: 'তাওবা কি', expect: 'তাওবা', desc: 'তাওবা কি' },
  { q: 'আল্লাহ কি', expect: 'আল্লাহ', desc: 'আল্লাহ কি' },

  // Typo variants
  { q: 'রোয়া কি', expect: 'রোজা', desc: 'typo: রোয়া → রোজা' },
  { q: 'নামায কি', expect: 'নামাজ', alt: ['ছালাত'], desc: 'typo: নামায → নামাজ' },
  { q: 'ওয়ু কি', expect: 'ওজু', alt: ['ওযূ', 'ওযু'], desc: 'typo: ওয়ু → ওযু' },
  { q: 'কোরান কি', expect: 'কুরআন', desc: 'typo: কোরান → কুরআন' },
  { q: 'নবি কি', expect: 'নবী', desc: 'typo: নবি → নবী' },

  // Banglish
  { q: 'namaz ki', expect: 'নামাজ', alt: ['ছালাত'], desc: 'Banglish: namaz' },
  { q: 'roja ki', expect: 'রোজা', desc: 'Banglish: roja' },
  { q: 'dua ki', expect: 'দোয়া', alt: ['দু', 'দু‘আ', 'মুনাজাত'], desc: 'Banglish: dua' },
  { q: 'zakat ki', expect: 'যাকাত', desc: 'Banglish: zakat' },

  // Arabic
  { q: 'صلاة الفجر ما هي', expect: 'নামাজ', alt: ['ছালাত'], desc: 'Arabic: صلاة → নামাজ' },
  { q: 'صيام رمضان كيف', expect: 'রোজা', desc: 'Arabic: صيام → রোজা' },
  { q: 'الله موجود', expect: 'আল্লাহ', desc: 'Arabic: الله → আল্লাহ' },

  // Urdu
  { q: 'نماز کسے پڑھیں', expect: 'নামাজ', alt: ['ছালাত'], desc: 'Urdu: نماز → নামাজ' },
  { q: 'روزہ رکھنے کا طریقہ', expect: 'রোজা', desc: 'Urdu: روزہ → রোজা' },
  { q: 'حج کے مراحل', expect: 'হজ্জ', desc: 'Urdu: حج → হজ্জ' },

  // Multi-concept
  { q: 'রোজা রাতে কি করব', expect: 'রোজা', desc: 'রোজা in context' },
  { q: 'সালাত কি', expect: 'নামাজ', alt: ['ছালাত'], desc: 'সালাত → নামাজ' },
  { q: 'সিয়াম রোজা', expect: 'রোজা', desc: 'সিয়াম → রোজা' },
  { q: 'উজু কি', expect: 'ওযু', alt: ['ওযূ', 'ওজু'], desc: 'উজু → ওযু' },

  // Hadith-specific
  { q: 'হাদিস কি বলে', expect: 'হাদিস', desc: 'হাদিস details' },
  { q: 'সহীহ হাদিস কি', expect: 'হাদিস', desc: 'সহীহ হাদিস' },
  { q: 'বুখারী হাদিস', expect: 'হাদিস', desc: 'বুখারী হাদিস' },

  // Quran-specific
  { q: 'সূরা বাকারা কি', expect: 'বাকারা', desc: 'সূরা বাকারা' },
  { q: 'আয়াতুল কুরসী', expect: 'কুরসী', desc: 'আয়াতুল কুরসী' },
  { q: 'সূরা ইখলাস', expect: 'ইখলাস', desc: 'সূরা ইখলাস' },
];

let pass = 0, fail = 0, notFound = 0;
const failures = [];

console.log(`\n${'='.repeat(60)}`);
console.log(`Testing ${testQuestions.length} questions`);
console.log('='.repeat(60) + '\n');

for (const tc of testQuestions) {
  let result;
  try {
    result = await engine.ask(tc.q, 'all', 5, []);
  } catch (e) {
    result = { status: 'error', error: String(e) };
  }

  const status = result?.status || 'unknown';
  const headline = result?.headline || '';
  const sources = (result?.sources || []).map(s => s.title || s.key || '');
  const ragContext = result?.rag_context || [];
  const allText = JSON.stringify(result || {});

  let verdict;
  if (status === 'error') {
    verdict = '❌ ERROR';
    fail++;
    failures.push({ q: tc.q, desc: tc.desc, status, error: result.error, headline });
  } else if (status === 'not_found' || (status === 'answered' && !headline && !sources.length)) {
    verdict = '⚠️ NOT_FOUND';
    notFound++;
    failures.push({ q: tc.q, desc: tc.desc, status, headline, sources: sources.slice(0,2) });
  } else if (allText.includes(tc.expect) || (tc.alt && tc.alt.some(a => allText.includes(a)))) {
    verdict = '✅ PASS';
    pass++;
  } else {
    verdict = '❌ MISMATCH';
    fail++;
    failures.push({ q: tc.q, desc: tc.desc, status, expect: tc.expect, headline: headline.slice(0, 80), sources: sources.slice(0,2) });
  }

  console.log(`${verdict} | ${tc.q}`);
  console.log(`    expect: ${tc.expect} | status: ${status} | ${tc.desc}`);
  if (headline) console.log(`    headline: ${headline.slice(0, 100)}`);
  if (sources.length) console.log(`    sources: ${sources.slice(0, 3).join(' | ').slice(0, 120)}`);
}

console.log(`\n${'='.repeat(60)}`);
console.log(`RESULTS: ${pass} PASS / ${fail} FAIL / ${notFound} NOT_FOUND`);
console.log('='.repeat(60));

if (failures.length) {
  console.log('\n--- FAILURES DETAILED ---');
  for (const f of failures) {
    console.log(`\nQ: ${f.q} (${f.desc})`);
    console.log(`  status: ${f.status}`);
    if (f.expect) console.log(`  expect: ${f.expect}`);
    if (f.headline) console.log(`  headline: ${f.headline}`);
    if (f.sources) console.log(`  sources: ${f.sources.join(' | ')}`);
    if (f.error) console.log(`  error: ${f.error}`);
  }
}

server.close();
process.exit(fail > 0 ? 1 : 0);
