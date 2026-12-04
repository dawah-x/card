// Standalone test: verify typo variant + synonym expansion finds correct corpus terms
// Extracted dependencies from browser-ai.js

// --- bnToEnDigits ---
function bnToEnDigits(s) {
  return String(s).replace(/[০১২৩৪৫৬৭৮৯]/g, (d) => String(parseInt(d, 10)));
}

// --- FOLD_MAP ---
const FOLD_MAP = { 'ী':'ি', 'ূ':'ু', 'ঈ':'ই', 'ঊ':'উ', 'ঋ':'ঋ', 'ছ':'চ', 'শ':'শ', 'ষ':'শ', 'য':'য', 'ণ':'ন', 'ত':'ত', 'ৎ':'' };

// --- foldBn ---
function foldBn(v) {
  return bnToEnDigits(String(v || '').normalize('NFC').toLowerCase())
    .replace(/[​-‍­﻿ঀ]/g, '')
    .replace(/([ঃ'ʼ`ʻ](?=[a-zA-Z]))/gu, '$1')
    .replace(/য়/g, 'য')
    .replace(/ড়/g, 'ড')
    .replace(/ড়/g, 'ড')
    .replace(/([কত])া/g, '$1')
    .replace(/[ীূঈঊছশষয়ণৎ]/g, (c) => FOLD_MAP[c]);
}

// --- stemBn (simplified: strip trailing common suffixes) ---
function stemBn(tok) {
  if (!tok) return tok;
  const suffixes = ['গুলোর','গুলোকে','গুলোতে','গুলোয়','গুলো','গুলি','সমূহের','সমূহকে','সমূহে','সমূহ','দেরকে','দেরই','দের','টাকেই','টাকে','টিকে','টির','টার','টিতে','টাতে','র','কে','তে','তের','তের','এ','য়','তে','ে','া','ি','ী','ু','ূ','ঋ','ের','ের','গুলো','গুলি','র','কে','তে','এ','য়','ে','া','ি','ী','ু','ূ','ঋ'];
  let t = tok;
  for (const suf of suffixes) {
    if (t.length > suf.length + 2 && t.endsWith(suf)) { t = t.slice(0, -suf.length); break; }
  }
  return t;
}

// --- BN_TYPO_SUBS + typoVariantsBn (copied from browser-ai.js) ---
const BN_TYPO_SUBS = [
  ['য', 'ই'], ['য', 'জ'], ['য়', 'য'], ['য়', 'ই'], ['য়', 'জ'],
  ['ড়', 'ড'], ['ঢ়', 'ঢ'], ['ঝ', 'য'], ['ঝ', 'জ'], ['ঝ়', 'য'],
  ['ঘ', 'গ'], ['চ', 'ছ'], ['ছ', 'চ'], ['জ', 'য'], ['ঞ', 'ন'],
  ['ট', 'ঠ'], ['ড', 'ঢ'], ['ঢ', 'ড'], ['ণ', 'ন'], ['ত', 'থ'],
  ['দ', 'ধ'], ['প', 'ফ'], ['ফ', 'প'], ['ব', 'ভ'], ['ম', 'ব'],
  ['শ', 'ষ'], ['ষ', 'শ'], ['স', 'শ'], ['ি', 'ী'], ['ু', 'ূ'], ['ঋ', 'ঊ'],
];
function typoVariantsBn(token) {
  const out = new Set();
  const t = String(token || '');
  if (t.length < 3) return out;
  const chars = [...t];
  for (let i = 0; i < chars.length; i++) {
    for (const sub of BN_TYPO_SUBS) {
      if (chars[i] === sub[0]) {
        const v = chars.slice(0, i).concat([sub[1]], chars.slice(i + 1)).join('');
        if (/[\u0980-\u09FF]/.test(v) && v.length >= 3) out.add(v);
      }
    }
  }
  return out;
}

// --- tokenizeFolded ---
function tokenizeFolded(text, doStem = true) {
  const folded = foldBn(text).replace(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+/g, ' ');
  const raw = folded.match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const out = [];
  for (const tok of raw) {
    const cpLen = [...tok].length;
    if (cpLen < 2 || cpLen > 30) continue;
    if (/^\d{5,}$/.test(tok)) continue;
    out.push(doStem ? stemBn(tok) : tok);
  }
  return out;
}

// --- SYNONYM_MAP (from RAW_SYNONYM_GROUPS) ---
const RAW_SYNONYM_GROUPS = [
  ['নামাজ', 'নামায', 'সালাত', 'ছালাত'],
  ['রোজা', 'রোয়া', 'সিয়াম', 'ছিয়াম', 'সাওম', 'ছাওম'],
  ['কোরআন', 'কুরআন', 'কোরান', 'কুরান'],
  ['হাদিস', 'হাদীস', 'হাদীছ', 'সুন্নাহ', 'সুন্নাত'],
  ['অজু', 'ওজু', 'উজু', 'ওযু', 'ওযূ'],
  ['গোসল', 'জানাবাত', 'নাপাকি'],
  ['দোয়া', 'দোআ', 'দুআ', 'দুয়া', 'মুনাজাত', 'মোনাজাত'],
  ['জুমা', 'জুমআ', 'জুমুআ'],
  ['কুরবানি', 'কোরবানি', 'কুরবানী'],
  ['আকিকা', 'আকীকা'],
  ['যাকাত', 'জাকাত'],
  ['নিসাব', 'নিছাব'],
  ['ফিতরা', 'ফেতরা'],
  ['সদকা', 'সাদাকাহ', 'দান'],
  ['ওহি', 'অহি', 'ওয়াহী'],
  ['জয়িফ', 'জইফ', 'যঈফ'],
  ['সহিহ', 'সহীহ', 'ছহীহ'],
  ['বিদআত', 'বেদাত', 'বিদআহ'],
  ['শিরক', 'শিরিক'],
  ['কুফর', 'কাফের', 'কাফির'],
  ['তাওহীদ', 'তৌহিদ', 'তাওহিদ', 'একত্ববাদ'],
  ['আকিদা', 'আকীদা', 'ঈমান', 'বিশ্বাস'],
  ['ফেরেসতা', 'ফিরিসতা', 'ফেরেশতা'],
  ['রাসুল', 'রসুল', 'রাসূল', 'নবী', 'মুহাম্মদ', 'মুহাম্মাদ', 'মোহাম্মদ'],
  ['রাকাত', 'রাকআত'],
  ['সিজদা', 'সেজদা', 'সাজদা'],
  ['হজ্জ', 'হজ', 'হজ্ব'],
  ['ওমরা', 'উমরা', 'উমরাহ'],
  ['মসজিদ', 'মাসজিদ'],
  ['তাহাজ্জুদ', 'কিয়ামুল'],
  ['সেহরি', 'সাহরি', 'সাহারি', 'সাহরী'],
  ['বিয়ে', 'বিবাহ', 'নিকাহ'],
  ['তালাক', 'ডিভোর্স', 'বিবাহবিচ্ছেদ'],
  ['খুলা', 'খোলা'],
  ['মোহর', 'দেনমোহর', 'মাহর'],
  ['পর্দা', 'হিজাব', 'নিকাব', 'বোরকা', 'মাহরাম'],
  ['ফতোয়া', 'ফিতাওয়া', 'মাসআলা', 'মাসায়েল'],
  ['তাকওয়া', 'তাক্বা', 'তাক্বীর'],
  ['তাওবা', 'তাওবাহ', 'ইসতিগফার', 'স্বীকার'],
  ['হালাল', 'হারাম', 'হারাম'],
  ['নবী', 'নবি', 'রাসূল', 'রাসুল', 'রসুল', 'রাসূলুল্লাহ'],
  ['আল্লাহ', 'রাব্ব', 'খোদা', 'মালিক', 'রব'],
  ['সূরা', 'সুরা', 'আয়াত', 'আয়াতে কুরআন'],
  ['ইবাদত', 'আবাদত', 'প্রতিপালন'],
  ['সাদাকাহ', 'সদকা', 'জাকাত', 'যাকাত'],
  ['শিরক', 'শিরিক', 'মুশরিক', 'মুসরিক'],
  ['তালাক', 'তালাকাহ', 'ডিভোর্স', 'বিবাহবিচ্ছেদ'],
  ['খুলা', 'খোলা', 'খুলাহ'],
];
const SYNONYM_MAP = new Map();
for (const group of RAW_SYNONYM_GROUPS) {
  const roots = [...new Set(group.map(foldBn))];
  for (const r of roots) {
    const set = SYNONYM_MAP.get(r) || new Set();
    for (const member of roots) set.add(member);
    SYNONYM_MAP.set(r, set);
  }
}

// --- Simulate ask() concept-group building ---
function buildConceptGroups(query) {
  const rawStems = [...new Set(tokenizeFolded(query, true))];
  const STOP = new Set(["কি","কে","তে","করব","হব","না","দে","তা","তার","কার","মা","এ","য","এক","কর","যা","এটা","টা","গুলো","আ","ই","উ","ও","মানে","বল","বলো","হয়","হল","হবে","করে","করা","গে","যাব","দেখ","দি","নে","নাকি","কী","সাথে","মাঝে","কিন্তু","আর","অথবা","অনেক","কত","কতক","একটি","একটা","দুই","তিন","চার","বা","হলে","হয়ে","গেলে","করলে","করতে","করত","হতে","হত","গেছে","আছে","ছিল","দিল","দিতে","পার","পারে","পারব","পারবে","চাই","চাইলে","চাইল","জান","জানা","জিজ্ঞ","জিজ্ঞেস","বল","বলুন","শোন","শোনো","শুন","শুনো","এই","সে","সেটা","সেটি","নিয়ে","এখন","সময়","জীবন","ব্যাপার","দেখ","দেখা","যে","যা","যার","যেটা","যেটি","তা","তার","তারা","তাদের","সব","সবকিছু","সবার","কারো","কেন","কিন্তু","কি","কী","কে","কে","আর","অথবা","না","হয়","হল","হবে","হব","হতে","গে","গেছে","গেলে","গেল","গে"]);
  const core = rawStems.filter(t => t.length >= 2 && !/^\d+$/.test(t) && !STOP.has(t));
  const groups = [];
  for (const cs of core) {
    const terms = new Set([cs]);
    for (const baseTerm of [...terms]) {
      if (SYNONYM_MAP.has(baseTerm)) {
        for (const syn of SYNONYM_MAP.get(baseTerm)) {
          terms.add(syn);
          terms.add(stemBn(syn));
        }
      }
    }
    // typo variants
    for (const baseTerm of [...terms]) {
      for (const tv of typoVariantsBn(baseTerm)) {
        terms.add(tv);
        terms.add(stemBn(tv));
      }
    }
    groups.push({ root: cs, terms: [...terms] });
  }
  return { rawStems, core, groups };
}

// --- Test cases ---
// Note: corpus keys are stemmed by stemBn during shard lookup, so we check the
// stemmed form of the expected term (e.g., রোজা → রোজ).
const testCases = [
  { q: "রোয়া কি", expect: "রোজ", desc: "misspelled রোয়া → stemmed corpus রোজ" },
  { q: "নামায কি", expect: "নামাজ", desc: "misspelled নামায → corpus নামাজ" },
  { q: "ওয়ু কি", expect: "ওযু", desc: "misspelled ওয়ু → corpus ওযু" },
  { q: "হজ্জ করার নিয়ম", expect: "হজ্জ", desc: "correct হজ্জ" },
  { q: "কোরান কি", expect: "কুরআন", desc: "misspelled কোরান → কুরআন" },
  { q: "নবি কি", expect: "নবী", desc: "misspelled নবি → নবী" },
  { q: "তাকওয়া কি", expect: "তকওয", desc: "তাকওয়া → stemmed তকওয" },
  { q: "ফতোয়া কি", expect: "ফতোয", desc: "ফতোয়া → stemmed ফতোয" },
  { q: "রোজা রাতে কি করব", expect: "রোজ", desc: "রোজা in context → stemmed রোজ" },
  { q: "সালাত কি", expect: "নামাজ", desc: "সালাত synonym → নামাজ" },
  { q: "সিয়াম রোজা", expect: "রোজ", desc: "সিয়াম synonym → রোজ" },
  { q: "উজু কি", expect: "ওযু", desc: "উজু synonym → ওযু" },
];

let pass = 0, fail = 0;
console.log("=== Typo + Synonym Variant Expansion Tests ===\n");
for (const tc of testCases) {
  const r = buildConceptGroups(tc.q);
  const allTerms = r.groups.flatMap(g => g.terms);
  const found = allTerms.includes(tc.expect);
  console.log((found ? "✅ PASS" : "❌ FAIL") + " | " + tc.q + " → expect " + tc.expect + " | " + tc.desc);
  console.log("     terms: " + allTerms.slice(0, 15).join(", "));
  if (found) pass++; else fail++;
}
console.log("\n=== Typo+Synonym: " + pass + " PASS / " + fail + " FAIL ===");

// --- Arabic/Urdu translation tests ---
const AR_UR_BN_MAP = {
  'صلاة': 'নামাজ সালাত', 'صيام': 'রোজা সিয়াম', 'صوم': 'রোজা সিয়াম',
  'الله': 'আল্লাহ স্রষ্টা', 'حج': 'হজ্জ হজ', 'قرآن': 'কুরআন আয়াত',
  'نماز': 'নামাজ সালাত', 'روزہ': 'রোজা সিয়াম', 'اللہ': 'আল্লাহ স্রষ্টা',
  'زکوۃ': 'যাকাত নিসাব',
};

function translateArabicUrdu(rawQuery) {
  let out = String(rawQuery || '');
  for (const [ar, bn] of Object.entries(AR_UR_BN_MAP)) {
    if (out.includes(ar)) out = out.split(ar).join(' ' + bn + ' ');
  }
  return out;
}

const arUrTests = [
  { q: 'صلاة الفجر ما هي', expect: 'নামাজ', desc: 'Arabic صلاة → নামাজ' },
  { q: 'صيام رمضان كيف', expect: 'রোজা', desc: 'Arabic صيام → রোজা' },
  { q: 'الله موجود', expect: 'আল্লাহ', desc: 'Arabic الله → আল্লাহ' },
  { q: 'نماز کسے پڑھیں', expect: 'নামাজ', desc: 'Urdu نماز → নামাজ' },
  { q: 'روزہ رکھنے کا طریقہ', expect: 'রোজা', desc: 'Urdu روزہ → রোজা' },
  { q: 'حج کے مراحل', expect: 'হজ্জ', desc: 'Urdu/Arabic حج → হজ্জ' },
  { q: 'قرآن کی تلاوت', expect: 'কুরআন', desc: 'Urdu قرآن → কুরআন' },
  { q: 'زکوۃ کی کتنی ہوتی ہے', expect: 'যাকাত', desc: 'Urdu زکوۃ → যাকাত' },
];

let arPass = 0, arFail = 0;
console.log("\n=== Arabic/Urdu Translation Tests ===\n");
for (const tc of arUrTests) {
  const translated = translateArabicUrdu(tc.q);
  const found = translated.includes(tc.expect);
  console.log((found ? "✅ PASS" : "❌ FAIL") + " | " + tc.q + " → " + tc.desc);
  console.log("     translated: " + translated);
  if (found) arPass++; else arFail++;
}

console.log("\n=== Arabic/Urdu: " + arPass + " PASS / " + arFail + " FAIL ===");
process.exit((fail + arFail) > 0 ? 1 : 0);
