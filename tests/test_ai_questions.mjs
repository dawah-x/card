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

  // More Bengali topics — daily life, worship, beliefs
  { q: 'তিলাওয়াত কি', expect: 'তিলাওয়াত', desc: 'তিলাওয়াত কি' },
  { q: 'দিকর কি', expect: 'দিকর', alt: ['যিকর'], desc: 'দিকর কি' },
  { q: 'ইবাদত কি', expect: 'ইবাদত', desc: 'ইবাদত কি' },
  { q: 'নবী কি', expect: 'নবী', desc: 'নবী কি' },
  { q: 'রাসূল কি', expect: 'রাসূল', desc: 'রাসূল কি' },
  { q: 'কিরায়াত কি', expect: 'কিরায়াত', desc: 'কিরায়াত কি' },
  { q: 'তাসবিহ কি', expect: 'তাসবিহ', desc: 'তাসবিহ কি' },
  { q: 'সিজদা কি', expect: 'সিজদা', desc: 'সিজদা কি' },
  { q: 'রুকু কি', expect: 'রুকু', desc: 'রুকু কি' },
  { q: 'আদাব কি', expect: 'আদব', alt: ['আদাব'], desc: 'আদাব কি' },
  { q: 'নিয়া কি', expect: 'নিয়া', desc: 'নিয়া কি' },
  { q: 'খিলাফত কি', expect: 'খিলাফত', desc: 'খিলাফত কি' },
  { q: 'জিহাদ কি', expect: 'জিহাদ', desc: 'জিহাদ কি' },
  { q: 'কাব্র কি', expect: 'কাব্র', desc: 'কাব্র কি' },
  { q: 'আখিরাত কি', expect: 'আখিরাত', desc: 'আখিরাত কি' },
  { q: 'কিয়ামত কি', expect: 'কিয়ামত', desc: 'কিয়ামত কি' },
  { q: 'জান্নাত কি', expect: 'জান্নাত', desc: 'জান্নাত কি' },
  { q: 'জাহান্নাম কি', expect: 'জাহান্নাম', desc: 'জাহান্নাম কি' },
  { q: 'মৃত্যু কি', expect: 'মৃত্যু', desc: 'মৃত্যু কি' },
  { q: 'রোজা রামাঁয়ান কি', expect: 'রোজা', desc: 'রোজা রামাঁয়ান' },
  { q: 'শবে কদর কি', expect: 'কদর', desc: 'শবে কদর কি' },
  { q: 'ঈদ কি', expect: 'ঈদ', desc: 'ঈদ কি' },
  { q: 'মিলাদুন্নবী কি', expect: 'মিলাদ', desc: 'মিলাদুন্নবী কি' },
  { q: 'কুরবানি কি', expect: 'কুরবানি', desc: 'কুরবানি কি' },
  { q: 'ঈদুল ফিতর কি', expect: 'ঈদ', desc: 'ঈদুল ফিতর কি' },
  { q: 'নবীর জীবন', expect: 'নবী', desc: 'নবীর জীবন' },
  { q: 'রাসূলের হাদিস', expect: 'হাদিস', desc: 'রাসূলের হাদিস' },
  { q: 'কুরআনের নাযিল', expect: 'কুরআন', desc: 'কুরআনের নাযিল' },
  { q: 'হাদিসের রেওয়ায়', expect: 'হাদিস', desc: 'হাদিসের রেওয়ায়' },
  { q: 'তাওহিদ কি', expect: 'তাওহিদ', desc: 'তাওহিদ কি' },
  { q: 'শরীয়ত কি', expect: 'শরীয়ত', desc: 'শরীয়ত কি' },
  { q: 'ফিকহ কি', expect: 'ফিকহ', desc: 'ফিকহ কি' },
  { q: 'ইসলাম কি', expect: 'ইসলাম', desc: 'ইসলাম কি' },
  { q: 'মুসলমান কি', expect: 'মুসলমান', desc: 'মুসলমান কি' },
  { q: 'মুহাম্মদ কি', expect: 'মুহাম্মদ', desc: 'মুহাম্মদ কি' },

  // Typo variants
  { q: 'রোয়া কি', expect: 'রোজা', alt: ['ছিয়াম', 'সিয়াম'], desc: 'typo: রোয়া → রোজা' },
  { q: 'নামায কি', expect: 'নামাজ', alt: ['ছালাত'], desc: 'typo: নামায → নামাজ' },
  { q: 'ওয়ু কি', expect: 'ওজু', alt: ['ওযূ', 'ওযু'], desc: 'typo: ওয়ু → ওযু' },
  { q: 'কোরান কি', expect: 'কুরআন', desc: 'typo: কোরান → কুরআন' },
  { q: 'নবি কি', expect: 'নবী', desc: 'typo: নবি → নবী' },
  { q: 'রজা কি', expect: 'রোজা', alt: ['রোযা', 'রোজ', 'ছিয়াম', 'ছিয়াম'], desc: 'typo: রজা → রোজা' },
  { q: 'দুয়া কি', expect: 'দোয়া', alt: ['দু', 'দু‘আ', 'মুনাজাত'], desc: 'typo: দুয়া → দোয়া' },
  { q: 'জাকাত কি', expect: 'যাকাত', desc: 'typo: জাকাত → যাকাত' },
  { q: 'হজ কি', expect: 'হজ্জ', desc: 'typo: হজ → হজ্জ' },
  { q: 'তাওবা কি', expect: 'তাওবা', desc: 'typo check: তাওবা' },
  { q: 'কুরান কি', expect: 'কুরআন', desc: 'typo: কুরান → কুরআন' },
  { q: 'হাদিস কি বল', expect: 'হাদিস', desc: 'typo: হাদিস' },

  // Banglish
  { q: 'namaz ki', expect: 'নামাজ', alt: ['ছালাত'], desc: 'Banglish: namaz' },
  { q: 'roja ki', expect: 'রোজা', desc: 'Banglish: roja' },
  { q: 'dua ki', expect: 'দোয়া', alt: ['দু', 'দু‘আ', 'মুনাজাত'], desc: 'Banglish: dua' },
  { q: 'zakat ki', expect: 'যাকাত', desc: 'Banglish: zakat' },
  { q: 'hajj ki', expect: 'হজ্জ', desc: 'Banglish: hajj' },
  { q: 'quran ki', expect: 'কুরআন', desc: 'Banglish: quran' },
  { q: 'hadis ki', expect: 'হাদিস', alt: ['হাদীছ', 'হাদীস'], desc: 'Banglish: hadis' },
  { q: 'taqwa ki', expect: 'তাকওয়া', alt: ['তাক্বওয়া', 'তাক্বওয়া'], desc: 'Banglish: taqwa' },
  { q: 'tawba ki', expect: 'তাওবা', desc: 'Banglish: tawba' },
  { q: 'shirk ki', expect: 'শিরক', desc: 'Banglish: shirk' },

  // Arabic
  { q: 'صلاة الفجر ما هي', expect: 'নামাজ', alt: ['ছালাত'], desc: 'Arabic: صلاة → নামাজ' },
  { q: 'صيام رمضان كيف', expect: 'রোজা', desc: 'Arabic: صيام → রোজা' },
  { q: 'الله موجود', expect: 'আল্লাহ', desc: 'Arabic: الله → আল্লাহ' },
  { q: 'الصلاة ما هي', expect: 'নামাজ', alt: ['ছালাত'], desc: 'Arabic: الصلاة → নামাজ' },
  { q: 'الزكاة حكمها', expect: 'যাকাত', desc: 'Arabic: الزكاة → যাকাত' },
  { q: 'الحج فريضة', expect: 'হজ্জ', desc: 'Arabic: الحج → হজ্জ' },
  { q: 'القرآن كتاب', expect: 'কুরআন', desc: 'Arabic: القرآن → কুরআন' },
  { q: 'الحديث شرح', expect: 'হাদিস', alt: ['হাদীস', 'হাদীছ'], desc: 'Arabic: الحديث → হাদিস' },
  { q: 'التوبة شروط', expect: 'তাওবা', desc: 'Arabic: التوبة → তাওবা' },

  // Urdu
  { q: 'نماز کسے پڑھیں', expect: 'নামাজ', alt: ['ছালাত'], desc: 'Urdu: نماز → নামাজ' },
  { q: 'روزہ رکھنے کا طریقہ', expect: 'রোজা', desc: 'Urdu: روزہ → রোজা' },
  { q: 'حج کے مراحل', expect: 'হজ্জ', desc: 'Urdu: حج → হজ্জ' },
  { q: 'زکوہ کی کتنی ہوتی ہے', expect: 'যাকাত', alt: ['নিসাব'], desc: 'Urdu: زکوہ → যাকাত' },
  { q: 'قرآن کی تلاوت', expect: 'কুরআন', desc: 'Urdu: قرآن → কুরআﻥ' },
  { q: 'حديث کے قسم', expect: 'হাদিস', alt: ['হাদীস', 'হাদীছ'], desc: 'Urdu: حديث → হাদিস' },
  { q: 'دعا کیسے مانگیں', expect: 'দোয়া', alt: ['দু', 'দু‘আ', 'মুনাজাত', 'দুআ'], desc: 'Urdu: دعا → দোয়া' },
  { q: 'توبہ کے شروط', expect: 'তাওবা', desc: 'Urdu: توبہ → তাওবা' },
  { q: 'شرک کیا ہے', expect: 'শিরক', desc: 'Urdu: شرک → শিরক' },

  // Multi-concept / longer questions
  { q: 'রোজা রাতে কি করব', expect: 'রোজা', desc: 'রোজা in context' },
  { q: 'সালাত কি', expect: 'নামাজ', alt: ['ছালাত'], desc: 'সালাত → নামাজ' },
  { q: 'সিয়াম রোজা', expect: 'রোজা', desc: 'সিয়াম → রোজা' },
  { q: 'উজু কি', expect: 'ওযু', alt: ['ওযূ', 'ওজু'], desc: 'উজু → ওযু' },
  { q: 'ফরয কি', expect: 'ফরয', alt: ['ফরজ'], desc: 'ফরয → ফরজ' },
  { q: 'নাফল কি', expect: 'নাফল', alt: ['নফল'], desc: 'নাফল কি' },
  { q: 'ইস্তিখার কি', expect: 'ইস্তিখার', desc: 'ইস্তিখার কি' },
  { q: 'তাহাজ্জুদ কি', expect: 'তাহাজ্জুদ', desc: 'তাহাজ্জুদ কি' },
  { q: 'ঈশা নামাজ কি', expect: 'নামাজ', alt: ['ছালাত'], desc: 'ঈশা নামাজ' },
  { q: 'জুমা নামাজ কি', expect: 'নামাজ', alt: ['ছালাত'], desc: 'জুমা নামাজ' },
  { q: 'ফজর নামাজ কি', expect: 'নামাজ', alt: ['ছালাত'], desc: 'ফজর নামাজ' },
  { q: 'মাগরিব নামাজ কি', expect: 'নামাজ', alt: ['ছালাত'], desc: 'মাগরিব নামাজ' },
  { q: 'আছর নামাজ কি', expect: 'নামাজ', alt: ['ছালাত'], desc: 'আছর নামাজ' },
  { q: 'শুক্রবার কি', expect: 'জুমা', alt: ['জুমু', 'জুমুআ'], desc: 'শুক্রবার' },
  { q: 'রমজান মাস', expect: 'রমজান', desc: 'রমজান মাস' },
  { q: 'লাইলাতুল কদর কি', expect: 'কদর', desc: 'লাইলাতুল কদর' },
  { q: 'সূরা বাকারা কি', expect: 'বাকারা', desc: 'সূরা বাকারা' },
  { q: 'আয়াতুল কুরসী', expect: 'কুরসী', desc: 'আয়াতুল কুরসী' },
  { q: 'সূরা ইখলাস', expect: 'ইখলাস', desc: 'সূরা ইখলাস' },
  { q: 'সূরা ফালাহ', expect: 'ফালাহ', desc: 'সূরা ফালাহ' },
  { q: 'সূরা নাস', expect: 'নাস', desc: 'সূরা নাস' },
  { q: 'সূরা আরাফ', expect: 'আরাফ', desc: 'সূরা আরাফ' },
  { q: 'সূরা আলে ইমরান', expect: 'ইমরান', desc: 'সূরা আলে ইমরান' },

  // Hadith-specific
  { q: 'হাদিস কি বলে', expect: 'হাদিস', desc: 'হাদিস details' },
  { q: 'সহীহ হাদিস কি', expect: 'হাদিস', desc: 'সহীহ হাদিস' },
  { q: 'বুখারী হাদিস', expect: 'হাদিস', desc: 'বুখারী হাদিস' },
  { q: 'মুসলিম হাদিস', expect: 'হাদিস', desc: 'মুসলিম হাদিস' },
  { q: 'তিরমিজি হাদিস', expect: 'হাদিস', desc: 'তিরমিজি হাদিস' },
  { q: 'নববী হাদিস', expect: 'হাদিস', desc: 'নববী হাদিস' },
  { q: 'হাদিসের দলীল', expect: 'হাদিস', desc: 'হাদিসের দলীল' },
  { q: 'হাদিস শিক্ষা', expect: 'হাদিস', desc: 'হাদিস শিক্ষা' },

  // Fatwa / practical
  { q: 'রোজা ভাঙার নিয়ম', expect: 'রোজা', desc: 'রোজা ভাঙার নিয়ম' },
  { q: 'নামাজ বাদ করা', expect: 'নামাজ', alt: ['ছালাত'], desc: 'নামাজ বাদ করা' },
  { q: 'যাকাত দেওয়া', expect: 'যাকাত', desc: 'যাকাত দেওয়া' },
  { q: 'তালাক দেওয়া', expect: 'তালাক', desc: 'তালাক দেওয়া' },
  { q: 'ফতোয়া নেওয়া', expect: 'ফতোয়া', desc: 'ফতোয়া নেওয়া' },
  { q: 'নবীর বিদায় হাদিস', expect: 'হাদিস', desc: 'নবীর বিদায় হাদিস' },

  // v24.7 — New content coverage: hadith science, Arabic/Urdu terms, fiqh terminology
  { q: 'ইসনাদ কি', expect: 'ইসনাদ', desc: 'ইসনাদ (hadith science)' },
  { q: 'মাতন কি', expect: 'মাতন', desc: 'মাতন (hadith science)' },
  { q: 'মুরসাল হাদিস', expect: 'হাদিস', desc: 'মুরসাল হাদিস' },
  { q: 'মুনকাতিল হাদিস', expect: 'হাদিস', desc: 'মুনকাতিল হাদিস' },
  { q: 'মুওকুফ হাদিস', expect: 'হাদিস', desc: 'মুওকুফ হাদিস' },
  { q: 'হাকিম হাদিস', expect: 'হাদিস', desc: 'হাকিম হাদিস' },
  { q: 'হাসান হাদিস', expect: 'হাদিস', desc: 'হাসান হাদিস' },
  { q: 'জাইব হাদিস', expect: 'হাদিস', desc: 'জাইব হাদিস' },
  { q: 'মুনকার হাদিস', expect: 'হাদিস', desc: 'মুনকার হাদিস' },
  { q: 'মুওজুজ হাদিস', expect: 'হাদিস', desc: 'মুওজুজ হাদিস' },
  { q: 'হাদিস কুদসি কি', expect: 'হাদিস', desc: 'হাদিস কুদসি' },
  { q: 'তাফসীর কি', expect: 'তাফসীর', desc: 'তাফসীর (Quran commentary)' },
  { q: 'হাদিস শাস্ত্র কি', expect: 'হাদিস', desc: 'হাদিস শাস্ত্র' },
  { q: 'নাসিহ কি', expect: 'নাসিহ', desc: 'নাসিহ (hadith)' },
  { q: 'ফরয কি', expect: 'ফরয', desc: 'ফরয (obligatory)' },
  { q: 'নফল কি', expect: 'নফল', desc: 'নফল (supererogatory)' },
  { q: 'ওয়াজিব কি', expect: 'ওয়াজিব', desc: 'ওয়াজিব (obligatory)' },
  { q: 'মুবাহ কি', expect: 'মুবাহ', desc: 'মুবাহ (permissible)' },
  { q: 'মাকরূহ কি', expect: 'মাকরূহ', desc: 'মাকরূহ (disliked)' },
  { q: 'ফাসিদ কি', expect: 'ফাসিদ', desc: 'ফাসিদ (invalid)' },
  { q: 'সুন্নাহ মুঅক্কাদাহ কি', expect: 'সুন্নাহ', desc: 'সুন্নাহ মুঅক্কাদাহ' },
  { q: 'গায়রি মুঅক্কাদাহ কি', expect: 'গায়রি', desc: 'গায়রি মুঅক্কাদাহ' },
  { q: 'কারাহ কি', expect: 'কারাহ', desc: 'কারাহ (detestation)' },
  { q: 'তানাহু কি', expect: 'তানাহু', desc: 'তানাহু (hadith)' },
  { q: 'তাহরীম কি', expect: 'তাহরীম', desc: 'তাহরীম (prohibition)' },
  { q: 'তাহলীল কি', expect: 'তাহলীল', desc: 'তাহলীল (authorization)' },
  { q: 'ইস্তিহাল কি', expect: 'ইস্তিহাল', desc: 'ইস্তিহাল (hadith)' },
  { q: 'ইস্তিক্বার কি', expect: 'ইস্তিক্বার', desc: 'ইস্তিক্বার (hadith)' },
  { q: 'ইস্তদ্দাল কি', expect: 'ইস্তদ্দাল', desc: 'ইস্তদ্দাল (hadith)' },
  { q: 'ইস্তিনা কি', expect: 'ইস্তিনা', desc: 'ইস্তিনা (hadith)' },
  { q: 'ইস্তিখার কি', expect: 'ইস্তিখার', desc: 'ইস্তিখার (istikhara)' },
  { q: 'ইজারা কি', expect: 'ইজারা', desc: 'ইজারা (hadith)' },
  { q: 'কালিমা কি', expect: 'কালিমা', desc: 'কালিমা (kalimah)' },
  { q: 'ঈদের নামাজ', expect: 'ঈদ', desc: 'ঈদের নামাজ' },
  { q: 'জুমআর নামাজ', expect: 'জুমআ', desc: 'জুমআর নামাজ' },
  { q: 'জানাযার নামাজ', expect: 'জানাযা', desc: 'জানাযার নামাজ' },
  { q: 'আকিকা কি', expect: 'আকিকা', desc: 'আকিকা' },
  { q: 'নিয়াহ কি', expect: 'নিয়াহ', desc: 'নিয়াহ (nikah)' },
  { q: 'হিজরত কি', expect: 'হিজরত', desc: 'হিজরত (hijrah)' },
  { q: 'সহাবা কি', expect: 'সহাবা', desc: 'সহাবা (sahaba)' },
  { q: 'তাবেঈ কি', expect: 'তাবেঈ', desc: 'তাবেঈ (tabeein)' },
  { q: 'ইমাম কি', expect: 'ইমাম', desc: 'ইমাম' },
  { q: 'আবু হানিফা কি', expect: 'হানিফা', desc: 'আবু হানিফা' },
  { q: 'শাফেয়ী কি', expect: 'শাফেয়ী', desc: 'শাফেয়ী' },
  { q: 'হাম্বলি কি', expect: 'হাম্বলি', desc: 'হাম্বলি' },
  { q: 'মালিকি কি', expect: 'মালিকি', desc: 'মালিকি' },
  { q: 'তাকদির কি', expect: 'তাকদির', desc: 'তাকদির (qadar)' },
  { q: 'তাকলীদ কি', expect: 'তাকলীদ', desc: 'তাকলীদ (taqleed)' },
  { q: 'ইজতিহাদ কি', expect: 'ইজতিহাদ', desc: 'ইজতিহাদ (ijtihad)' },
  { q: 'রিয়া কি', expect: 'রিয়া', desc: 'রিয়া (riya)' },
  { q: 'নিয়াত কি', expect: 'নিয়াত', desc: 'নিয়াত (niyyah)' },
  { q: 'তাওহীদ কি', expect: 'তাওহীদ', desc: 'তাওহীদ (tawhid)' },
  { q: 'কুরবানি কি', expect: 'কুরবানি', desc: 'কুরবানি (qurbani)' },
  { q: 'রমজান কি', expect: 'রমজান', desc: 'রমজান (ramadan)' },
  { q: 'শবে কদর কি', expect: 'কদর', desc: 'শবে কদর' },
  { q: 'সাহরী কি', expect: 'সাহরী', desc: 'সাহরী (sehri)' },
  { q: 'ইফতার কি', expect: 'ইফতার', desc: 'ইফতার (iftar)' },
  { q: 'কাযা রোজা', expect: 'কাযা', desc: 'কাযা রোজা' },
  { q: 'ইস্তিগফার কি', expect: 'ইস্তিগফার', desc: 'ইস্তিগফার (istighfar)' },
  { q: 'তাহাজ্জুদ কি', expect: 'তাহাজ্জুদ', desc: 'তাহাজ্জুদ (tahajjud)' },
  { q: 'তারাবীহ কি', expect: 'তারাবীহ', desc: 'তারাবীহ (taraweeh)' },
  { q: 'বিতর কি', expect: 'বিতর', desc: 'বিতর (witr)' },
  { q: 'ফারাইদ কি', expect: 'ফারাইদ', desc: 'ফারাইদ (faraid)' },
  { q: 'ওয়াজিবাত কি', expect: 'ওয়াজিবাত', desc: 'ওয়াজিবাত (wajibat)' },
  { q: 'ইসরারিলিয়াহ কি', expect: 'ইসরারিলিয়াহ', desc: 'ইসরারিলিয়াহ (isra\'iliyyat)' },
  { q: 'মুখলিস কি', expect: 'মুখলিস', desc: 'মুখলিস (mukhlis)' },
  { q: 'সাদক কি', expect: 'সাদক', desc: 'সাদক (sadaqah)' },
  { q: 'ইখলাস কি', expect: 'ইখলাস', desc: 'ইখলাস (ikhlas)' },
  { q: 'মুমিন কি', expect: 'মুমিন', desc: 'মুমিন (mumin)' },
  { q: 'মুনাফিক কি', expect: 'মুনাফিক', desc: 'মুনাফিক (munafiq)' },
  { q: 'কাফির কি', expect: 'কাফির', desc: 'কাফির (kafir)' },
  { q: 'ফেরেশতা কি', expect: 'ফেরেশতা', desc: 'ফেরেশতা (angel)' },
  { q: 'শয়তান কি', expect: 'শয়তান', desc: 'শয়তান (shaytan)' },
  { q: 'জান্নাত কি', expect: 'জান্নাত', desc: 'জান্নাত (jannah)' },
  { q: 'জাহান্নাম কি', expect: 'জাহান্নাম', desc: 'জাহান্নাম (jahannam)' },
  { q: 'কিয়ামত কি', expect: 'কিয়ামত', desc: 'কিয়ামত (qiyamah)' },
  { q: 'আখিরাত কি', expect: 'আখিরাত', desc: 'আখিরাত (akhirah)' },
  { q: 'মৃত্যু কি', expect: 'মৃত্যু', desc: 'মৃত্যু (death)' },
  { q: 'কবর কি', expect: 'কবর', desc: 'কবর (grave)' },
  { q: 'মসজিদ কি', expect: 'মসজিদ', desc: 'মসজিদ (masjid)' },
  { q: 'আযান কি', expect: 'আযান', desc: 'আযান (adhan)' },
  { q: 'ইকামত কি', expect: 'ইকামত', desc: 'ইকামত (iqamah)' },
  { q: 'রাকআত কি', expect: 'রাকআত', desc: 'রাকআত (rakat)' },
  { q: 'দরূদ কি', expect: 'দরূদ', desc: 'দরূদ (durud)' },
  { q: 'শরীয়ত কি', expect: 'শরীয়ত', desc: 'শরীয়ত (shariat)' },
  { q: 'ফিকহ কি', expect: 'ফিকহ', desc: 'ফিকহ (fiqh)' },
  { q: 'হালাল কি', expect: 'হালাল', desc: 'হালাল (halal)' },
  { q: 'হারাম কি', expect: 'হারাম', desc: 'হারাম (haram)' },
  // v24.9: New questions covering expanded topic coverage
  { q: 'শির্ক কি', expect: 'শির্ক', desc: 'Shirk (polytheism)' },
  { q: 'নিফাক কি', expect: 'নিফাক', desc: 'Nifaq (hypocrisy)' },
  { q: 'হিজব কি', expect: 'হিজব', desc: 'Hijab (veil)' },
  { q: 'হিজাব কি', expect: 'হিজাব', desc: 'Hijab (Arabic spelling)' },
  { q: 'সীরাত কি', expect: 'সীরাত', desc: 'Sirah (biography)' },
  { q: 'সীরাতুন্নবী কি', expect: 'সীরাত', desc: 'Sirah of the Prophet' },
  { q: 'ইব্রাহিম কি', expect: 'ইব্রাহিম', desc: 'Ibrahim (Abraham)' },
  { q: 'ইসমাঈল কি', expect: 'ইসমাঈল', desc: 'Ismail (Ishmael)' },
  { q: 'ইসহাক কি', expect: 'ইসহাক', desc: 'Ishaq (Isaac)' },
  { q: 'ইউসুফ কি', expect: 'ইউসুফ', desc: 'Yusuf (Joseph)' },
  { q: 'আইয়ুব কি', expect: 'আইয়ুব', desc: 'Ayyub (Job)' },
  { q: 'মাহদি কি', expect: 'মাহদি', desc: 'Mahdi (guided one)' },
  { q: 'দাজ্জাল কি', expect: 'দাজ্জাল', desc: 'Dajjal (deceiver)' },
  { q: 'ফিতনা কি', expect: 'ফিতনা', desc: 'Fitna (trial)' },
  { q: 'তাকদীর কি', expect: 'তাকদীর', desc: 'Taqdir (divine decree)' },
  { q: 'কিয়ামত কি', expect: 'কিয়ামত', desc: 'Qiyamah (judgment day)' },
  { q: 'কালিমা কি', expect: 'কালিমা', desc: 'Kalima (declaration of faith)' },
  { q: 'তাশাহহুদ কি', expect: 'তাশাহহুদ', desc: 'Tashahhud (testification)' },
  { q: 'রুকু কি', expect: 'রুকু', desc: 'Ruku (bowing)' },
  { q: 'সাজদা কি', expect: 'সাজদা', desc: 'Sajda (prostration)' },
  { q: 'রাকআত কি', expect: 'রাকআত', desc: 'Rakat (unit of prayer)' },
  { q: 'কসর কি', expect: 'কসর', desc: 'Qasr (shortening prayer)' },
  { q: 'আয়ান কি', expect: 'আয়ান', desc: 'Azan (call to prayer)' },
  { q: 'ইকামত কি', expect: 'ইকামত', desc: 'Iqamah (second call)' },
  { q: 'তাহাজ্জুদ কি', expect: 'তাহাজ্জুদ', desc: 'Tahajjud (night prayer)' },
  { q: 'তিলাওয়াত কি', expect: 'তিলাওয়াত', desc: 'Tilawat (recitation)' },
  { q: 'দরূদ শরীফ কি', expect: 'দরূদ', desc: 'Durood Sharif' },
  { q: 'গোসল কি', expect: 'গোসল', desc: 'Ghusl (ritual bath)' },
  { q: 'ওয়ু কি', expect: 'ওয়ু', desc: 'Wudu (ablution)' },
  { q: 'নিয়াহ কি', expect: 'নিয়াহ', desc: 'Niyyah (intention)' },
  { q: 'তাওবা কি', expect: 'তাওবা', desc: 'Tawba (repentance)' },
  { q: 'ইস্তিগফার কি', expect: 'ইস্তিগফার', desc: 'Istigfar (seeking forgiveness)' },
  { q: 'ইখলাস কি', expect: 'ইখলাস', desc: 'Ikhlas (sincerity)' },
  { q: 'রিয়া কি', expect: 'রিয়া', desc: 'Riya (showing off)' },
  { q: 'মুশরিক কি', expect: 'মুশরিক', desc: 'Mushrik (polytheist)' },
  { q: 'মুনাফিক কি', expect: 'মুনাফিক', desc: 'Munafiq (hypocrite)' },
  { q: 'মুমিন কি', expect: 'মুমিন', desc: 'Momin (believer)' },
  { q: 'কাফির কি', expect: 'কাফির', desc: 'Kafir (disbeliever)' },
  { q: 'কুফর কি', expect: 'কুফর', desc: 'Kufr (disbelief)' },
  { q: 'তাওহীদ কি', expect: 'তাওহীদ', desc: 'Tawhid (oneness of Allah)' },
  { q: 'দুআ কি', expect: 'দুআ', desc: 'Dua (supplication)' },
  { q: 'শিফাআত কি', expect: 'শিফাআত', desc: 'Shafafat (intercession)' },
  { q: 'মিযান কি', expect: 'মিযান', desc: 'Mizan (scale on judgment day)' },
  { q: 'সিরাত কি', expect: 'সিরাত', desc: 'Sirat (bridge)' },
  { q: 'জাহান্নাম কি', expect: 'জাহান্নাম', desc: 'Jahannam (hell)' },
  { q: 'জান্নাত কি', expect: 'জান্নাত', desc: 'Jannat (paradise)' },
  { q: 'সুফি কি', expect: 'সুফি', desc: 'Sufi (mystic)' },
  { q: 'তসাউফ কি', expect: 'তসাউফ', desc: 'Tasawwuf (mysticism)' },
  { q: 'আদব কি', expect: 'আদব', desc: 'Adab (manners)' },
  { q: 'আখলাক কি', expect: 'আখলাক', desc: 'Akhlaq (morals)' },
  { q: 'তারবিয়াহ কি', expect: 'তারবিয়াহ', desc: 'Tarbiyah (education)' },
  { q: 'জিহাদ কি', expect: 'জিহাদ', desc: 'Jihad (struggle)' },
  { q: 'খিলাফত কি', expect: 'খিলাফত', desc: 'Khilafat (caliphate)' },
  { q: 'খলিফা কি', expect: 'খলিফা', desc: 'Khalifah (caliph)' },
  { q: 'সহাবা কি', expect: 'সহাবা', desc: 'Sahaba (companions)' },
  { q: 'তাবিআন কি', expect: 'তাবিআন', desc: 'Tabiin (successors)' },
  { q: 'ইবাদত কি', expect: 'ইবাদত', desc: 'Ibadat (worship)' },
  { q: 'কাফারাহ কি', expect: 'কাফারাহ', desc: 'Kaffarah (expiation)' },
  { q: 'ওয়াকফ কি', expect: 'ওয়াকফ', desc: 'Waqf (endowment)' },
  { q: 'মিরাস কি', expect: 'মিরাস', desc: 'Miras (inheritance)' },
  { q: 'নুশুজ কি', expect: 'নুশুজ', desc: 'Nushuz (marital discord)' },
  { q: 'জিহার কি', expect: 'জিহার', desc: 'Zihar (illegal oath)' },
  { q: 'লিআন কি', expect: 'লিআন', desc: 'Lian (mutual oath)' },
  { q: 'শব ক্বদর কি', expect: 'শব', desc: 'Shab e Qadar' },
  { q: 'আখিরাহ কি', expect: 'আখিরাহ', desc: 'Akhirah (hereafter)' },
  { q: 'গাইব কি', expect: 'গাইব', desc: 'Ghaib (unseen)' },
  { q: 'রুহ কি', expect: 'রুহ', desc: 'Ruh (soul)' },
  { q: 'ওহি কি', expect: 'ওহি', desc: 'Wahy (revelation)' },
  { q: 'হিকমাহ কি', expect: 'হিকমাহ', desc: 'Hikmah (wisdom)' },
  { q: 'ফকিহ কি', expect: 'ফকিহ', desc: 'Faqih (jurist)' },
  { q: 'হাফিজ কি', expect: 'হাফিজ', desc: 'Hafiz (memorizer)' },
  { q: 'মুহাদ্দিস কি', expect: 'মুহাদ্দিস', desc: 'Muhaddis (hadith scholar)' },
  { q: 'রাওয়ি কি', expect: 'রাওয়ি', desc: 'Rawi (narrator)' },
  { q: 'সানাদ কি', expect: 'সানাদ', desc: 'Sanad (chain of narration)' },
  { q: 'মাতন কি', expect: 'মাতন', desc: 'Matn (text of hadith)' },
  { q: 'হাসন হাদিস কি', expect: 'হাসন', desc: 'Hasan hadith' },
  { q: 'দাইফ হাদিস কি', expect: 'দাইফ', desc: 'Daif hadith' },
  { q: 'মাওদু হাদিস কি', expect: 'মাওদু', desc: 'Mawdu hadith (fabricated)' },
  { q: 'মুরসাল হাদিস কি', expect: 'মুরসাল', desc: 'Mursal hadith' },
  { q: 'মুসনাদ কি', expect: 'মুসনাদ', desc: 'Musnad (hadith collection)' },
  { q: 'মুনকার হাদিস কি', expect: 'মুনকার', desc: 'Munkar hadith' },
  { q: 'গরীব হাদিস কি', expect: 'গরীব', desc: 'Gharib hadith' },
  { q: 'মারুফ হাদিস কি', expect: 'মারুফ', desc: 'Maruf hadith' },
  { q: 'ইজমা কি', expect: 'ইজমা', desc: 'Ijma (consensus)' },
  { q: 'কিয়াস কি', expect: 'কিয়াস', desc: 'Qiyas (analogy)' },
  { q: 'আহলুস সুন্নাহ কি', expect: 'আহলুস সুন্নাহ', desc: 'Ahlul Sunnah' },
  { q: 'সালাফে সালেহীন কি', expect: 'সালাফ', desc: 'Salaf e Salehin' },
  { q: 'মুজ্তাহিদ কি', expect: 'মুজ্তাহিদ', desc: 'Mujtahid (independent jurist)' },
  { q: 'তাকলীদ কি', expect: 'তাকলীদ', desc: 'Taqlid (following a scholar)' },
  { q: 'ফতোয়া দিন কি', expect: 'ফতোয়া', desc: 'Fatwa (verdict)' },
  { q: 'নাফাকাহ কি', expect: 'নাফাকাহ', desc: 'Nafaqah (maintenance)' },
  { q: 'বাইআহ কি', expect: 'বাইআহ', desc: 'Baiat (allegiance)' },
  { q: 'রাদাআহ কি', expect: 'রাদাআহ', desc: 'Raddah (weaning)' },
  { q: 'ওসিয়াহ কি', expect: 'ওসিয়াহ', desc: 'Wasiyya (will)' },
  { q: 'সবর কি', expect: 'সবর', desc: 'Sabr (patience)' },
  { q: 'শুকর কি', expect: 'শুকর', desc: 'Shukr (gratitude)' },
  { q: 'যিকর কি', expect: 'যিকর', desc: 'Zikr (remembrance)' },
  { q: 'রহমত কি', expect: 'রহমত', desc: 'Rahmat (mercy)' },
  { q: 'আযাব কি', expect: 'আযাব', desc: 'Azab (punishment)' },
  { q: 'মাগফিরাহ কি', expect: 'মাগফিরাহ', desc: 'Magfirah (forgiveness)' },
  { q: 'খোফ কি', expect: 'খোফ', desc: 'Khof (fear of Allah)' },
  { q: 'রাজা কি', expect: 'রাজা', desc: 'Raja (hope in Allah)' },
  { q: 'মুহাবাহ কি', expect: 'মুহাবাহ', desc: 'Muhabbah (love for Allah)' },
  { q: 'সিদ্দিক কি', expect: 'সিদ্দিক', desc: 'Siddiq (truthful)' },
  { q: 'কুজব কি', expect: 'কুজব', desc: 'Kudhub (lying)' },
  { q: 'শরীআহ কি', expect: 'শরীআহ', desc: 'Shariah (Islamic law)' },
  { q: 'হুকুম কি', expect: 'হুকুম', desc: 'Hukum (ruling)' },
  { q: 'রিসালাহ কি', expect: 'রিসালাহ', desc: 'Risalat (message)' },
  { q: 'নবুয়াহ কি', expect: 'নবুয়াহ', desc: 'Nubuwah (prophethood)' },
  { q: 'মালাইকাহ কি', expect: 'মালাইকাহ', desc: 'Malaikah (angels)' },
  { q: 'জিবরাইল কি', expect: 'জিবরাইল', desc: 'Jibril (Gabriel)' },
  { q: 'কাআবাহ কি', expect: 'কাআবাহ', desc: 'Kaaba' },
  { q: 'মসজিদ কি', expect: 'মসজিদ', desc: 'Masjid (mosque)' },
  { q: 'মক্কা কি', expect: 'মক্কা', desc: 'Makkah' },
  { q: 'মদীনা কি', expect: 'মদীনা', desc: 'Madinah' },
  { q: 'উমরাহ কি', expect: 'উমরাহ', desc: 'Umrah (lesser pilgrimage)' },
  { q: 'সাদাকাহ কি', expect: 'সাদাকাহ', desc: 'Sadaqah (charity)' },
  { q: 'সাদাকা কি', expect: 'সাদাকা', desc: 'Sadaqa (charity)' },
  { q: 'আমানাহ কি', expect: 'আমানাহ', desc: 'Amana (trust)' },
  { q: 'ওফা কি', expect: 'ওফা', desc: 'Wafa (fulfilling promises)' },
  { q: 'তাওয়া কি', expect: 'তাওয়া', desc: 'Tawa (returning to Allah)' },
  { q: 'ইবরাহ কি', expect: 'ইবরাহ', desc: 'Ibraha (lesson)' },
  { q: 'তাদাবুর কি', expect: 'তাদাবুর', desc: 'Tadabur (contemplation)' },
  { q: 'তাফক্কুর কি', expect: 'তাফক্কুর', desc: 'Tafakkur (reflection)' },
  { q: 'ইজাজ কি', expect: 'ইজাজ', desc: 'Ijaz (inimitability of Quran)' },
  { q: 'কাসাস কি', expect: 'কাসাস', desc: 'Qisas (stories/narration)' },
  { q: 'মাতল কি', expect: 'মাতল', desc: 'Matsal (parable)' },
  { q: 'মওঈজাহ কি', expect: 'মওঈজাহ', desc: 'Mauizah (admonition)' },
  { q: 'দরস কি', expect: 'দরস', desc: 'Dars (lesson)' },
  { q: 'মুহাদরাহ কি', expect: 'মুহাদরাহ', desc: 'Muhadrah (lecture)' },
  { q: 'হালকাহ কি', expect: 'হালকাহ', desc: 'Halqah (study circle)' },
  { q: 'জামিআহ কি', expect: 'জামিআহ', desc: 'Jamiah (university)' },
  { q: 'মদরাসাহ কি', expect: 'মদরাসাহ', desc: 'Madrasah (school)' },
  { q: 'মুআধিন কি', expect: 'মুআধিন', desc: 'Muadhin (caller to prayer)' },
  { q: 'খতিব কি', expect: 'খতিব', desc: 'Khatib (preacher)' },
  { q: 'কারি কি', expect: 'কারি', desc: 'Qari (reciter)' },
  { q: 'শাইখ কি', expect: 'শাইখ', desc: 'Shaikh (scholar)' },
  { q: 'তালিব কি', expect: 'তালিব', desc: 'Talib (student)' },
  { q: 'দালিল কি', expect: 'দালিল', desc: 'Dalil (evidence)' },
  { q: 'আথর কি', expect: 'আথর', desc: 'Athar (trace/narration)' },
  { q: 'ইসনাদ কি', expect: 'ইসনাদ', desc: 'Isnad (chain)' },
  { q: 'ইল্লাহ কি', expect: 'ইল্লাহ', desc: 'Illa (defect in hadith)' },
  { q: 'শাধুদ কি', expect: 'শাধুদ', desc: 'Shadhud (anomaly)' },
  { q: 'ইতবার কি', expect: 'ইতবার', desc: 'Itibar (consideration)' },
  { q: 'শাহিদ কি', expect: 'শাহিদ', desc: 'Shahid (supporting narrator)' },
  { q: 'তারক কি', expect: 'তারক', desc: 'Tark (leaving out)' },
  { q: 'জিওয়াজ কি', expect: 'জিওয়াজ', desc: 'Jawaz (permissibility)' },
  { q: 'ওজুব কি', expect: 'ওজুব', desc: 'Wajib (obligatory)' },
  { q: 'তাহরীম কি', expect: 'তাহরীম', desc: 'Tahrim (prohibition)' },
  { q: 'তাহলীল কি', expect: 'তাহলীল', desc: 'Tahlil (making permissible)' },
  { q: 'মুফতি কি', expect: 'মুফতি', desc: 'Mufti (issuer of fatwa)' },
  { q: 'ইফতা কি', expect: 'ইফতা', desc: 'Ifta (issuing fatwa)' },
  { q: 'ফারাইদ কি', expect: 'ফারাইদ', desc: 'Faraid (obligations)' },
  { q: 'গায়রি মুঅক্কাদাহ কি', expect: 'গায়রি', desc: 'Ghair Muakkadah' },
  { q: 'মুঅক্কাদাহ কি', expect: 'মুঅক্কাদাহ', desc: 'Muakkadah (emphasized)' },
  { q: 'ইস্তিখার কি', expect: 'ইস্তিখার', desc: 'Istikhara (seeking guidance)' },
  { q: 'মাহদি আল্লাহ কি', expect: 'মাহদি', desc: 'Mahdi' },
  { q: 'দাজ্জালের আলামত কি', expect: 'দাজ্জাল', desc: 'Signs of Dajjal' },
  { q: 'ইসমাঈল ও ইব্রাহিম কি', expect: 'ইসমাঈল', desc: 'Ismail and Ibrahim' },
  { q: 'ইউসুফ ও তার পরিবার কি', expect: 'ইউসুফ', desc: 'Yusuf and family' },
  { q: 'আইয়ুব এর কথা কি', expect: 'আইয়ুব', desc: 'Story of Ayyub' },
  { q: 'ঈদুল ফিতর কি', expect: 'ঈদ', desc: 'Eid ul Fitr' },
  { q: 'ঈদুল আজহা কি', expect: 'ঈদ', desc: 'Eid ul Adha' },
  { q: 'রোজার ফজিলত কি', expect: 'রোজা', desc: 'Virtues of fasting' },
  { q: 'তারাবীহ সালাত কি', expect: 'তারাবীহ', desc: 'Taraweeh prayer' },
  { q: 'নাফল সালাত কি', expect: 'নফল', desc: 'Nafl prayer' },
  { q: 'ফরয সালাত কি', expect: 'ফরয', desc: 'Fardh prayer' },
  { q: 'সুন্নাহ সালাত কি', expect: 'সুন্নাহ', desc: 'Sunnah prayer' },
  { q: 'মুসাফির কি', expect: 'মুসাফির', desc: 'Musafer (traveler)' },
  { q: 'মাসবূক কি', expect: 'মাসবূক', desc: 'Masbuq (latecomer)' },
  { q: 'ইমাম কি', expect: 'ইমাম', desc: 'Imam (leader)' },
  { q: 'তাকবীর কি', expect: 'তাকবীর', desc: 'Takbir (saying Allahu Akbar)' },
  { q: 'তাসমিউ কি', expect: 'তাসমিউ', desc: 'Tasmi (saying SamiAllahu)' },
  { q: 'তাকাব্বুর কি', expect: 'তাকাব্বুর', desc: 'Takabbur (arrogance)' },
  { q: 'তানাহু কি', expect: 'তানাহু', desc: 'Tanahu (hadith classification)' },
  { q: 'ইস্তিহাল কি', expect: 'ইস্তিহাল', desc: 'Istihla (hadith terminology)' },
  { q: 'ইস্তিক্বার কি', expect: 'ইস্তিক্বার', desc: 'Istikhabar (hadith type)' },
  { q: 'ইস্তদ্দাল কি', expect: 'ইস্তদ্দাল', desc: 'Istidlal (reasoning)' },
  { q: 'ইস্তিনা কি', expect: 'ইস্তিনা', desc: 'Istina (chain)' },
  { q: 'মুওজুজ ও যাজুজ কি', expect: 'মুওজুজ', desc: 'Gog and Magog' },
  { q: 'মুনকাতিল কি', expect: 'মুনকাতিল', desc: 'Munqatil (broken chain)' },
  { q: 'ফারাইদ ও ফরয কি', expect: 'ফারাইদ', desc: 'Faraid and Fardh' },
  { q: 'সুন্নাহ মুঅক্কাদাহ কি', expect: 'মুঅক্কাদাহ', desc: 'Sunnah Muakkadah' },
  { q: 'গায়রি মুঅক্কাদাহ সুন্নাহ কি', expect: 'গায়রি', desc: 'Ghair Muakkadah Sunnah' },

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
