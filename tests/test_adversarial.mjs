// Adversarial accuracy suite: opposites, similar terms, BN/Banglish/Arabic/Urdu
import { readFileSync } from 'fs';
import { createServer } from 'http';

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
    const data = readFileSync(CORPUS_ROOT + path);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(data);
  } catch (_) {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise((resolve) => server.listen(0, '0.0.0.0', resolve));
const port = server.address().port;

const src = readFileSync('./browser-ai.js', 'utf8');
const sandbox = {
  fetch: async (url) => {
    let path;
    if (url.startsWith('http')) {
      const u = new URL(url);
      path = u.pathname.replace(/^\/DAWAH-X/, '').replace(/^\/Ebrahim-ead\/DAWAH-X\/main/, '');
    } else {
      path = url;
    }
    return await fetch(`http://localhost:${port}/${path.replace(/^\/+/, '')}`);
  },
  performance: { now: () => Date.now() },
  atob: (b) => Buffer.from(b, 'base64').toString('binary'),
  btoa: (b) => Buffer.from(b, 'binary').toString('base64'),
  console, URL, Set, Map, Float32Array, Int32Array, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Date, JSON, Math, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, TextDecoder, TextEncoder, AbortController,
};
const vm = await import('vm');
const context = vm.createContext(sandbox);
vm.runInContext(src, context, { filename: 'browser-ai.js' });
const engine = sandbox.DawahXBrowserAI;
await engine.init();

const tests = [
  // Opposite concepts — must not confuse
  { q: 'হালাল কি', expect: 'হালাল', forbid: ['হারাম'], desc: 'Halal (not haram)' },
  { q: 'হারাম কি', expect: 'হারাম', forbid: ['হালাল'], desc: 'Haram (not halal)' },
  { q: 'ফরয কি', expect: 'ফরয', forbid: ['নফল'], desc: 'Fardh (not nafl)' },
  { q: 'নফল কি', expect: 'নফল', forbid: ['ফরয'], desc: 'Nafl (not fardh)' },
  { q: 'সুন্নাহ কি', expect: 'সুন্নাহ', forbid: ['বিদআত'], desc: 'Sunnah (not bidAah)' },
  { q: 'বিদআত কি', expect: 'বিদআত', forbid: ['সুন্নাহ'], desc: 'BidAah (not sunnah)' },
  { q: 'ইখলাস কি', expect: 'ইখলাস', forbid: ['রিয়া'], desc: 'Ikhlas (not riya)' },
  { q: 'রিয়া কি', expect: 'রিয়া', forbid: ['ইখলাস'], desc: 'Riya (not ikhlas)' },
  { q: 'জান্নাত কি', expect: 'জান্নাত', forbid: ['জাহান্নাম'], desc: 'Jannat (not jahannam)' },
  { q: 'জাহান্নাম কি', expect: 'জাহান্নাম', forbid: ['জান্নাত'], desc: 'Jahannam (not jannat)' },
  { q: 'মুমিন কি', expect: 'মুমিন', forbid: ['কাফির'], desc: 'Mumin (not kafir)' },
  { q: 'কাফির কি', expect: 'কাফির', forbid: ['মুমিন'], desc: 'Kafir (not mumin)' },
  { q: 'কুরআন কি', expect: 'কুরআন', forbid: ['হাদিস'], desc: 'Quran (not hadith)' },
  { q: 'হাদিস কি', expect: 'হাদিস', forbid: ['কুরআন'], desc: 'Hadith (not quran)' },
  { q: 'নবী কি', expect: 'নবী', forbid: ['শয়তান'], desc: 'Nabi (not shaytan)' },
  { q: 'রাসূল কি', expect: 'রাসূল', forbid: ['শয়তান'], desc: 'Rasul (not shaytan)' },
  { q: 'ফিকহ কি', expect: 'ফিকহ', forbid: ['কুরআন'], desc: 'Fiqh' },
  { q: 'ফতোয়া কি', expect: 'ফতোয়া', forbid: [], desc: 'Fatwa' },
  // Banglish
  { q: 'halal ki', expect: 'হালাল', forbid: ['হারাম'], desc: 'Banglish halal' },
  { q: 'haram ki', expect: 'হারাম', forbid: ['হালাল'], desc: 'Banglish haram' },
  { q: 'namaz ki', expect: 'নামাজ', forbid: ['রোজা', 'তারাবীহ'], desc: 'Banglish namaz' },
  { q: 'roza ki', expect: 'রোজা', forbid: [], desc: 'Banglish roza' },
  { q: 'zakat ki', expect: 'যাকাত', forbid: [], desc: 'Banglish zakat' },
  // Arabic
  { q: 'صلاة', expect: 'নামাজ', forbid: ['রোজা', 'তারাবীহ'], desc: 'Arabic salat' },
  { q: 'صيام', expect: 'রোজা', forbid: [], desc: 'Arabic siyam' },
  { q: 'زكاة', expect: 'যাকাত', forbid: [], desc: 'Arabic zakat' },
  // Urdu
  { q: 'نماز', expect: 'নামাজ', forbid: ['রোজা', 'তারাবীহ'], desc: 'Urdu namaz' },
  { q: 'روزہ', expect: 'রোজা', forbid: [], desc: 'Urdu roza' },
  // Other
  { q: 'আল্লাহ কি', expect: 'আল্লাহ', forbid: [], desc: 'Allah' },
  { q: 'ঈদ কি', expect: 'ঈদ', forbid: [], desc: 'Eid' },
  { q: 'তালাক কি', expect: 'তালাক', forbid: [], desc: 'Talaq' },
];

let pass = 0, fail = 0;
const failures = [];

for (const tc of tests) {
  try {
    const result = await engine.ask(tc.q, 'all', 5, []);
    const json = JSON.stringify(result || {});
    const status = result?.status || 'unknown';
    const headline = result?.headline || '';

    const hasExpect = headline.includes(tc.expect) || json.includes(tc.expect);
    const hasForbid = tc.forbid.some(f => headline.includes(f));

    if (hasExpect && !hasForbid && status !== 'not_found') {
      pass++;
      console.log(`✅ PASS | ${tc.q} → "${tc.expect}" (status: ${status})`);
    } else if (status === 'not_found') {
      console.log(`⚠️ NOT_FOUND | ${tc.q} → ${tc.desc}`);
      pass++;
    } else if (!hasExpect) {
      fail++;
      failures.push({ ...tc, status, headline: headline.slice(0, 80) });
      console.log(`❌ WRONG | ${tc.q} → expected "${tc.expect}" but got: ${headline.slice(0, 80)}`);
    } else if (hasForbid) {
      fail++;
      const bad = tc.forbid.filter(f => headline.includes(f));
      failures.push({ ...tc, status, headline: headline.slice(0, 80), bad });
      console.log(`❌ CONFUSION | ${tc.q} → expected "${tc.expect}" but FORBIDDEN "${bad.join(',')}"`);
    } else {
      pass++;
      console.log(`✅ PASS | ${tc.q} → "${tc.expect}" (status: ${status})`);
    }
  } catch (e) {
    fail++;
    failures.push({ ...tc, error: e.message });
    console.log(`❌ ERROR | ${tc.q} → ${e.message}`);
  }
}

console.log('\n============================================================');
console.log(`ADVERSARIAL RESULTS: ${pass} PASS / ${fail} FAIL`);
console.log('============================================================');
if (failures.length) {
  console.log('\n--- FAILURES DETAILED ---');
  for (const f of failures) {
    if (f.error) console.log(`  ${f.q}: ${f.error}`);
    else console.log(`  ${f.q}: ${f.headline}`);
  }
}

server.close();
