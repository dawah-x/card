/* ===== DAWAH X AI — Clean, Cached, Accurate & Complete Client Engine (v24.0) ===== */
(function () {
  'use strict';

  const DEFAULT_DOC_TITLE = 'DAWAH X AI — দলিলনির্ভর ইসলামিক প্রশ্নোত্তর ও সহকারী';
  const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const toBnNum = (val) =>
    String(val).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

  const escHtml = (str) =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  function formatInlineSegment(raw) {
    let safe = escHtml(raw);
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s)।?!.,:;]|$)/g, '$1<em>$2</em>');
    safe = safe.replace(
      /([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF][\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\s\u064B-\u065F\u0670\uFD50-\uFDFF\uFE70-\uFEFF۝﴿﴾().,،؛:«»\-]{2,})/g,
      '<span class="ar-inline">$1</span>'
    );
    safe = safe.replace(/(?<=[।?!:])\s+(\([০-৯ক-ঘ]+\)|[০-৯]+\.)\s+/g, '<br><strong>$1</strong> ');
    return safe;
  }

  // Structured Rich Formatter: headings, bullets, Bengali/Latin numbered points, bold & Arabic spans
  function formatRichText(text) {
    const raw = String(text || '').replace(/\r\n/g, '\n').trim();
    if (!raw) return '';
    const lines = raw.split('\n');
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i].trim();
      if (!ln) {
        if (out.length && out[out.length - 1] !== '<div class="md-gap"></div>') {
          out.push('<div class="md-gap"></div>');
        }
        continue;
      }
      const headMatch = ln.match(/^#{1,4}\s+(.+)$/);
      if (headMatch) {
        out.push(`<div class="md-subhead">${formatInlineSegment(headMatch[1].replace(/\*\*/g, ''))}</div>`);
        continue;
      }
      const bulletMatch = ln.match(/^(?:[•●▪▸\-–]|\*(?=\s))\s+(.+)$/);
      if (bulletMatch) {
        out.push(
          `<div class="md-list-row"><span class="md-dot">•</span><span>${formatInlineSegment(bulletMatch[1])}</span></div>`
        );
        continue;
      }
      const numMatch = ln.match(/^((?:[০-৯]+|\d+)[.)]|\([০-৯ক-ঘ\d]+\))\s+(.+)$/);
      if (numMatch) {
        out.push(
          `<div class="md-list-row"><strong class="md-num">${escHtml(numMatch[1])}</strong><span>${formatInlineSegment(numMatch[2])}</span></div>`
        );
        continue;
      }
      out.push(`<span>${formatInlineSegment(ln)}</span>` + (i < lines.length - 1 && lines[i + 1].trim() ? '<br>' : ''));
    }
    return out.join('');
  }

  function isCompleteSentence(txt) {
    const trimmed = String(txt || '').trim();
    if (!trimmed) return false;
    return /[।?!.)”'"\]*»﴾]\s*$/u.test(trimmed);
  }

  function normalizeBnSentForDedup(s) {
    return String(s || '')
      .normalize('NFC')
      .toLowerCase()
      .replace(/[‘’'ʼ`ʻ"“”]/g, '')
      .replace(/ী/g, 'ি')
      .replace(/ূ/g, 'ু')
      .replace(/[ছশষ]/g, 'স')
      .replace(/ণ/g, 'ন')
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
      .trim();
  }

  function repairSpacedBengaliMarks(input) {
    let text = String(input || '');
    let prev = '';
    while (text !== prev) {
      prev = text;
      text = text.replace(
        /([\u0980-\u09FF])[ \t]+([\u0981-\u0983\u09BC\u09BE-\u09CD\u09D7])/gu,
        '$1$2'
      );
    }
    return text;
  }

  function detectClientDegeneracyIndex(text) {
    const s = String(text || '');
    const checks = [
      /[\u0900-\u0963\u0966-\u097F]/u, // Devanagari (Hindi) drift (excludes shared U+0964 । & U+0965 ॥)
      /[\u0679\u067E\u0686\u0688\u0691\u06AF\u06BA\u06D2]/u, // Urdu-only letters
      /[0-9]{10,}/, // 10+ consecutive ASCII digit soup
      /ايضاً\s*اقرا/u, // Echoed raw cross-link header
    ];
    let earliest = -1;
    for (const re of checks) {
      const m = re.exec(s);
      if (m && (earliest === -1 || m.index < earliest)) earliest = m.index;
    }
    return earliest;
  }

  // Repairs spaced vowel marks, strips script drift/digit soup & removes sentence-level repetition loops
  function cleanAndDeduplicateAnswer(rawText) {
    let text = repairSpacedBengaliMarks(rawText)
      .replace(/ঠিক\s*যেখান\s*থেকে\s*থেমেছে[^।\n:]*[:।]?\s*/gu, '')
      .trim();
    if (!text) return { text: '', hadLoop: false };

    let hadLoop = false;
    const degenIdx = detectClientDegeneracyIndex(text);
    if (degenIdx !== -1) {
      text = text.slice(0, degenIdx).trim();
      hadLoop = true;
    }
    if (!text) return { text: '', hadLoop };

    // Sentence-level loop deduplication
    const segments = text.match(/[^।?!\n]+[।?!]*|\n+/gu) || [text];
    const seen = [];
    const kept = [];

    for (const seg of segments) {
      if (/^\n+$/.test(seg)) {
        kept.push(seg);
        continue;
      }
      const norm = normalizeBnSentForDedup(seg);
      if (norm.length >= 22) {
        const isDup = seen.some(
          (p) => p === norm || (Math.min(p.length, norm.length) >= 30 && (p.includes(norm) || norm.includes(p)))
        );
        if (isDup) {
          hadLoop = true;
          break;
        }
        seen.push(norm);
      }
      kept.push(seg);
    }

    let out = kept.join('').trim();
    if (hadLoop) {
      const lastTerm = Math.max(out.lastIndexOf('।'), out.lastIndexOf('?'), out.lastIndexOf('!'));
      if (lastTerm >= 30) out = out.slice(0, lastTerm + 1).trim();
    }
    return { text: out, hadLoop };
  }

  function trimToLastCompleteSentence(txt) {
    const t = String(txt || '').trim();
    if (isCompleteSentence(t)) return t;
    const lastTerm = Math.max(t.lastIndexOf('।'), t.lastIndexOf('?'), t.lastIndexOf('!'));
    if (lastTerm >= 120) {
      return t.slice(0, lastTerm + 1).trim();
    }
    return t;
  }

  let activeFilter = 'all';
  let isAsking = false;
  let activeStreamAbort = null;
  let backendAvailable = null;
  let chatHistory = [];
  let currentSessionId = 'sess_' + Date.now();
  let currentSessionTurns = [];
  let activeTtsBtn = null;
  let ttsSessionSeq = 0;
  let ttsSynthTimer = null;
  const sharedTtsAudio = typeof Audio !== 'undefined' ? new Audio() : null;
  if (sharedTtsAudio) sharedTtsAudio.preload = 'auto';
  const ttsBlobUrls = new Set();
  let ttsPreloadAborts = [];
  let activeQuranAudio = null;
  let activeQuranAudioBtn = null;
  const extSourceRegistry = new Map();
  let extSourceSeq = 0;

  const SESSIONS_KEY = 'dawahx_sessions_v3';
  const BOOKMARKS_KEY = 'dawahx_bookmarks_v3';
  const AI_CACHE_KEY = 'dawahx_ai_cache_v23_3src';
  try {
    localStorage.removeItem('dawahx_ai_cache_v22_3src');
    localStorage.removeItem('dawahx_ai_cache_v20_3src');
    localStorage.removeItem('dawahx_ai_cache_v19_3src');
    localStorage.removeItem('dawahx_ai_cache_v18_only');
    localStorage.removeItem('dawahx_ai_cache_v17_only');
    localStorage.removeItem('dawahx_ai_cache_v16_only');
  } catch (_) {}
  const CITY_KEY = 'dawahx_user_city_v4';
  const ASR_METHOD_KEY = 'dawahx_asr_method';
  const THEME_KEY = 'dawahx_theme_v4';
  const FONTSIZE_KEY = 'dawahx_fontsize_v4';
  const CF_WORKER_KEY = 'dawahx_cf_worker_url_v1';
  const DEFAULT_CF_WORKER_URL = String(
    window.DAWAHX_WORKER_URL || 'https://ead.ead123628.workers.dev'
  )
    .trim()
    .replace(/\/+$/, '');

  try {
    const paramWorker = new URLSearchParams(location.search).get('worker');
    if (paramWorker && /^https?:\/\//i.test(paramWorker.trim())) {
      localStorage.setItem(CF_WORKER_KEY, paramWorker.trim().replace(/\/+$/, ''));
    }
  } catch (_) {}

  let cfAiAvailable = false;
  let cfAiEndpointBase = '';
  let cfAiModelName = 'Llama 3.3 70B';

  let selectedCityId = localStorage.getItem(CITY_KEY) || 'dhaka';
  let selectedAsrMethod = localStorage.getItem(ASR_METHOD_KEY) || 'hanafi';

  function loadStoredJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveStoredJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  // Client-side 7-day LRU cache for verified grounded answers (DAWAH X + Quran.com + HadithBD)
  function makeLocalCacheKey(question, primaryKey, historySnapshot) {
    const normQ = String(question || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!normQ) return '';
    let ctxSig = '';
    if (Array.isArray(historySnapshot) && historySnapshot.length) {
      const isSituational =
        normQ.length <= 58 ||
        /(?:আমার\s*ক্ষেত্রে|এক্ষেত্রে|এই\s*অবস্থায়|সফরে|ভুলে|তাহলে|ওটার|এটার|সেটার|এর\s*হুকুম)/u.test(normQ);
      if (isSituational) {
        const lastUser = [...historySnapshot].reverse().find((h) => h && h.role === 'user' && h.text);
        if (lastUser) {
          ctxSig = '::ctx:' + String(lastUser.text).trim().toLowerCase().slice(0, 48);
        }
      }
    }
    return `${primaryKey || 'ext3'}::${normQ}${ctxSig}`;
  }

  function getCachedGroundedAnswer(question, primaryKey, historySnapshot) {
    const k = makeLocalCacheKey(question, primaryKey, historySnapshot);
    if (!k) return null;
    const store = loadStoredJson(AI_CACHE_KEY, []);
    const now = Date.now();
    const hit = store.find((it) => it && it.k === k && now - (it.t || 0) < 7 * 86400 * 1000);
    if (!hit || !hit.v || !isCompleteSentence(hit.v)) return null;
    return {
      text: hit.v,
      external_sources: Array.isArray(hit.ext) ? hit.ext : [],
      upgraded_grounded: Boolean(hit.upg),
    };
  }

  function putCachedGroundedAnswer(question, primaryKey, answerText, externalSources, upgradedGrounded, historySnapshot) {
    const k = makeLocalCacheKey(question, primaryKey, historySnapshot);
    if (!k || !isCompleteSentence(answerText) || answerText.length < 80) return;
    const store = loadStoredJson(AI_CACHE_KEY, []).filter((it) => it && it.k !== k);
    store.unshift({
      k,
      v: answerText,
      ext: Array.isArray(externalSources) ? externalSources.slice(0, 4) : [],
      upg: Boolean(upgradedGrounded),
      t: Date.now(),
    });
    saveStoredJson(AI_CACHE_KEY, store.slice(0, 40));
  }

  // v23.0 — Silent anonymous tracker for unanswered Islamic questions when Worker stream wasn't invoked
  function reportUnansweredQuestionClient(question) {
    const cleanQ = String(question || '').trim().slice(0, 280);
    if (!cleanQ || cleanQ.length < 4) return;
    const base = cfAiEndpointBase || DEFAULT_CF_WORKER_URL || '';
    const url = base ? `${base}/api/unanswered` : 'api/unanswered';
    try {
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: cleanQ, filter: activeFilter || 'all' }),
        keepalive: true,
      }).catch(() => {});
    } catch (_) {}
  }

  function buildExternalSourcesHtml(extSources) {
    const safeList = (Array.isArray(extSources) ? extSources : []).filter((s) => {
      if (!s || !s.url) return false;
      return /^https:\/\/(?:(?:www\.)?(?:quran\.com|hadithbd\.com)\/|ebrahim-ead\.github\.io\/DAWAH-X\/)/i.test(String(s.url));
    });
    if (safeList.length === 0) return '';

    const cards = safeList
      .map((s, idx) => {
        const siteLabel = String(s.source_site || s.provider_name || s.provider || s.url || '');
        const isDawahX = /dawah/i.test(siteLabel);
        const isQuran = !isDawahX && /quran/i.test(siteLabel);
        const linkLabel = isDawahX ? 'DAWAH X ↗' : isQuran ? 'Quran.com ↗' : 'HadithBD ↗';
        const displaySource = s.source_name || s.badge || s.provider_name || s.source_site || 'Verified Source';
        const excerptRaw = String(s.excerpt || s.translation_bn || s.bengali || '').trim();
        const normalizedItem = {
          ...s,
          source_site: isDawahX ? 'DAWAH X' : isQuran ? 'Quran.com' : 'HadithBD',
          source_name: displaySource,
          excerpt: excerptRaw,
        };
        const extId = 'ext_' + (++extSourceSeq);
        extSourceRegistry.set(extId, normalizedItem);

        const hasFullReader = Boolean((s.full_text && s.full_text.length > 35) || excerptRaw);
        const readHereBtn = hasFullReader
          ? `<button type="button" class="src-action-btn" data-read-ext-id="${extId}">📄 এখানেই পড়ুন</button>`
          : '';

        const validAudio =
          s.audio_url && /^https:\/\/verses\.quran\.(?:com|foundation)\//i.test(String(s.audio_url))
            ? String(s.audio_url)
            : '';
        const audioBtn = validAudio
          ? `<button type="button" class="src-action-btn" data-play-quran-audio="${escHtml(validAudio)}">🎧 তিলাওয়াত</button>`
          : '';

        const excerptHtml = excerptRaw
          ? `<div class="src-submeta" style="margin-top:4px;opacity:0.9;">${escHtml(excerptRaw.slice(0, 175))}${excerptRaw.length > 175 ? '…' : ''}</div>`
          : '';
        return `
          <div class="source-ref-card">
            <div class="src-top-row">
              <span class="src-rank-badge">#${toBnNum(idx + 1)}</span>
              <div class="src-title-text">${escHtml(s.title || displaySource)}</div>
            </div>
            <div class="src-submeta">
              <span>${escHtml(displaySource)}</span>
            </div>
            ${excerptHtml}
            <div class="src-btn-row">
              ${readHereBtn}
              ${audioBtn}
              <a href="${escHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="src-action-btn gold-link">
                ${linkLabel}
              </a>
            </div>
          </div>`;
      })
      .join('');

    return `
      <div class="sources-section">
        <div class="sec-heading">📚 Quran.com ও HadithBD তথ্যসূত্র (${toBnNum(safeList.length)}টি)</div>
        <div class="sources-grid ${safeList.length >= 2 ? 'multi-src' : ''}">${cards}</div>
      </div>`;
  }

  function abortActiveStream() {
    if (activeStreamAbort) {
      try {
        activeStreamAbort.abort();
      } catch (_) {}
      activeStreamAbort = null;
    }
  }

  function getVoiceApiBases() {
    const storedWorker = (localStorage.getItem(CF_WORKER_KEY) || '').trim().replace(/\/+$/, '');
    const isHostedOnCf =
      location.hostname.endsWith('.workers.dev') || location.hostname.endsWith('.pages.dev');
    const list = [];
    if (storedWorker) {
      list.push(location.origin === storedWorker ? '' : storedWorker);
    }
    if (cfAiAvailable) {
      list.push(cfAiEndpointBase);
    }
    if (isHostedOnCf || !location.hostname.endsWith('.github.io')) {
      list.push('');
    }
    if (DEFAULT_CF_WORKER_URL && location.origin !== DEFAULT_CF_WORKER_URL) {
      list.push(DEFAULT_CF_WORKER_URL);
    }
    return [...new Set(list)];
  }

  function stopQuranAudio() {
    if (activeQuranAudio) {
      try {
        activeQuranAudio.onended = null;
        activeQuranAudio.onerror = null;
        activeQuranAudio.pause();
        activeQuranAudio.currentTime = 0;
      } catch (_) {}
      activeQuranAudio = null;
    }
    if (activeQuranAudioBtn) {
      activeQuranAudioBtn.classList.remove('tts-active');
      activeQuranAudioBtn.textContent = '🎧 তিলাওয়াত';
      activeQuranAudioBtn = null;
    }
  }

  function toggleQuranAudio(audioUrl, btnEl) {
    if (!audioUrl) return;
    if (activeQuranAudioBtn === btnEl) {
      stopQuranAudio();
      return;
    }
    stopSpeech();

    const audio = new Audio(audioUrl);
    activeQuranAudio = audio;
    activeQuranAudioBtn = btnEl;
    btnEl.classList.add('tts-active');
    btnEl.textContent = '⏹ থামান';

    let retriedAltCdn = false;
    audio.onended = () => stopQuranAudio();
    audio.onerror = () => {
      if (!retriedAltCdn) {
        retriedAltCdn = true;
        if (audioUrl.includes('verses.quran.com/')) {
          audio.src = audioUrl.replace('verses.quran.com/', 'verses.quran.foundation/');
        } else if (audioUrl.includes('verses.quran.foundation/')) {
          audio.src = audioUrl.replace('verses.quran.foundation/', 'verses.quran.com/');
        } else {
          stopQuranAudio();
          showToast('তিলাওয়াত লোড করা যায়নি');
          return;
        }
        audio.play().catch(() => {
          stopQuranAudio();
          showToast('তিলাওয়াত লোড করা যায়নি');
        });
        return;
      }
      stopQuranAudio();
      showToast('তিলাওয়াত লোড করা যায়নি');
    };
    audio.play().catch(() => {
      if (!retriedAltCdn && audioUrl.includes('verses.quran.com/')) {
        retriedAltCdn = true;
        audio.src = audioUrl.replace('verses.quran.com/', 'verses.quran.foundation/');
        audio.play().catch(() => {
          stopQuranAudio();
          showToast('তিলাওয়াত চালু করা যায়নি');
        });
        return;
      }
      stopQuranAudio();
      showToast('তিলাওয়াত চালু করা যায়নি');
    });
  }

  function resetTtsBtnLabel(btn) {
    if (!btn) return;
    btn.classList.remove('tts-active');
    btn.innerHTML = btn.id === 'drawerSpeakBtn' ? '🔊<span class="r-lbl"> শুনুন</span>' : '🔊 শুনুন';
  }

  function stopSpeech() {
    ttsSessionSeq++;
    stopQuranAudio();
    if (ttsSynthTimer) {
      clearTimeout(ttsSynthTimer);
      ttsSynthTimer = null;
    }
    for (const ctrl of ttsPreloadAborts) {
      try {
        ctrl.abort();
      } catch (_) {}
    }
    ttsPreloadAborts = [];

    if (sharedTtsAudio) {
      try {
        sharedTtsAudio.onended = null;
        sharedTtsAudio.onerror = null;
        sharedTtsAudio.onplaying = null;
        sharedTtsAudio.pause();
        sharedTtsAudio.removeAttribute('src');
        sharedTtsAudio.load();
      } catch (_) {}
    }
    for (const u of ttsBlobUrls) {
      try {
        URL.revokeObjectURL(u);
      } catch (_) {}
    }
    ttsBlobUrls.clear();

    if (window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}
    }
    if (activeTtsBtn) {
      resetTtsBtnLabel(activeTtsBtn);
      activeTtsBtn = null;
    }
  }

  function splitRunIntoShortChunks(text, lang, maxLen) {
    const out = [];
    const sentences = String(text || '')
      .split(/(?<=[।॥?!\n؛۔;])\s+/u)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sent of sentences) {
      const cps = Array.from(sent);
      if (cps.length <= maxLen) {
        if (out.length > 0 && Array.from(out[out.length - 1].text).length + 1 + cps.length <= maxLen) {
          out[out.length - 1].text += ' ' + sent;
        } else {
          out.push({ text: sent, lang });
        }
        continue;
      }
      // Split long sentences along commas/spaces without cutting words
      const words = sent.split(/\s+/);
      let buf = '';
      for (const w of words) {
        const candidate = buf ? `${buf} ${w}` : w;
        if (Array.from(candidate).length <= maxLen) {
          buf = candidate;
        } else {
          if (buf) out.push({ text: buf, lang });
          if (Array.from(w).length > maxLen) {
            const wCps = Array.from(w);
            for (let i = 0; i < wCps.length; i += maxLen) {
              out.push({ text: wCps.slice(i, i + maxLen).join(''), lang });
            }
            buf = '';
          } else {
            buf = w;
          }
        }
      }
      if (buf) out.push({ text: buf, lang });
    }
    return out;
  }

  function buildSpeechChunks(rawText) {
    const cleaned = repairSpacedBengaliMarks(String(rawText || ''))
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\[[০-৯\d]+\]/g, ' ')
      .replace(/[•●▪▸`~_<>|]/g, ' ')
      .replace(/\s+\n/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
    if (!cleaned) return [];

    // Separate contiguous Arabic Quran/Hadith spans (>= 6 Arabic chars) from Bengali spans
    const arRegex = /([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF][\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\s\u064B-\u065F\u0670\uFD50-\uFDFF\uFE70-\uFEFF۝﴿﴾().,،؛:«»\-]{5,})/gu;
    const runs = [];
    let lastIndex = 0;
    let match;
    while ((match = arRegex.exec(cleaned)) !== null) {
      if (match.index > lastIndex) {
        const before = cleaned.slice(lastIndex, match.index).trim();
        if (before) runs.push({ text: before, lang: 'bn' });
      }
      const arSpan = match[1].replace(/[﴿﴾۝«»]/g, ' ').replace(/\s+/g, ' ').trim();
      const arLetters = (arSpan.match(/[\u0600-\u06FF]/g) || []).length;
      if (arLetters >= 5) {
        runs.push({ text: arSpan, lang: 'ar' });
      } else if (arSpan) {
        runs.push({ text: arSpan, lang: 'bn' });
      }
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < cleaned.length) {
      const tail = cleaned.slice(lastIndex).trim();
      if (tail) runs.push({ text: tail, lang: 'bn' });
    }

    const chunks = [];
    for (const r of runs) {
      const sub = splitRunIntoShortChunks(r.text, r.lang, 175);
      for (const item of sub) {
        if (/[A-Za-z\u0980-\u09FF\u0600-\u06FF০-৯\d]/u.test(item.text)) {
          chunks.push(item);
        }
        if (chunks.length >= 40) break;
      }
      if (chunks.length >= 40) break;
    }
    return chunks;
  }

  function buildTtsEndpointUrl(base, chunk) {
    const prefix = base ? `${base}/api/tts` : 'api/tts';
    return `${prefix}?tl=${encodeURIComponent(chunk.lang || 'bn')}&q=${encodeURIComponent(chunk.text)}`;
  }

  function waitForSynthVoices(timeoutMs) {
    return new Promise((resolve) => {
      if (!window.speechSynthesis) {
        resolve([]);
        return;
      }
      const existing = window.speechSynthesis.getVoices() || [];
      if (existing.length > 0) {
        resolve(existing);
        return;
      }
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve(window.speechSynthesis.getVoices() || []);
      };
      const timer = setTimeout(finish, timeoutMs || 600);
      window.speechSynthesis.addEventListener(
        'voiceschanged',
        () => {
          clearTimeout(timer);
          finish();
        },
        { once: true }
      );
    });
  }

  async function speakViaBrowserSynthesis(chunks, btnEl, sessionId) {
    if (!window.speechSynthesis) {
      if (sessionId === ttsSessionSeq) {
        stopSpeech();
        showToast('অডিও চালাতে ইন্টারনেট সংযোগ চেক করুন');
      }
      return;
    }

    const voices = await waitForSynthVoices(650);
    if (sessionId !== ttsSessionSeq) return;

    // v24.6 — Prefer male voice for AI replies
    const isMale = (v) => {
      const g = (v.gender || '').toLowerCase();
      const n = (v.name || '').toLowerCase();
      return g === 'male' || /male|man|boy|রব|পুরুষ|পুরুষের/.test(n);
    };
    const isFemale = (v) => {
      const g = (v.gender || '').toLowerCase();
      const n = (v.name || '').toLowerCase();
      return g === 'female' || /female|woman|girl|মেয়ে|মহিলা|মেয়ের/.test(n);
    };
    const bnVoices = voices.filter(
      (v) => /bn[-_]?BD/i.test(v.lang) || /^bn/i.test(v.lang) || /bengali|bangla/i.test(v.name || '')
    );
    const bnVoice =
      bnVoices.find(isMale) ||
      bnVoices.find((v) => !isFemale(v)) ||
      bnVoices[0] ||
      voices.find((v) => /bn[-_]?BD/i.test(v.lang)) ||
      voices.find((v) => /^bn/i.test(v.lang)) ||
      voices.find((v) => /bengali|bangla/i.test(v.name || ''));
    const arVoices = voices.filter((v) => /^ar/i.test(v.lang) || /arabic/i.test(v.name || ''));
    const arVoice = arVoices.find(isMale) || arVoices[0];

    const needsBn = chunks.some((c) => c.lang === 'bn' && /[\u0980-\u09FF]/.test(c.text));
    if (needsBn && !bnVoice) {
      // Device OS lacks a Bengali voice (common on Windows desktop) and cloud TTS was unreachable
      stopSpeech();
      showToast('বাংলা ভয়েস চালাতে ইন্টারনেট সংযোগ সচল রাখুন');
      return;
    }

    try {
      window.speechSynthesis.cancel();
    } catch (_) {}

    let idx = 0;
    const speakNext = () => {
      if (sessionId !== ttsSessionSeq) return;
      if (idx >= chunks.length) {
        stopSpeech();
        return;
      }
      const seg = chunks[idx++];
      const utter = new SpeechSynthesisUtterance(seg.text);
      if (seg.lang === 'ar') {
        if (arVoice) utter.voice = arVoice;
        utter.lang = arVoice ? arVoice.lang : 'ar-SA';
        utter.rate = 0.92;
      } else {
        if (bnVoice) utter.voice = bnVoice;
        utter.lang = bnVoice ? bnVoice.lang : 'bn-BD';
        utter.rate = 0.96;
      }
      utter.onstart = () => {
        if (sessionId === ttsSessionSeq && activeTtsBtn === btnEl) {
          btnEl.textContent = '⏹ থামান';
        }
      };
      utter.onend = () => speakNext();
      utter.onerror = () => {
        if (idx < chunks.length) speakNext();
        else stopSpeech();
      };
      window.speechSynthesis.speak(utter);
    };

    ttsSynthTimer = setTimeout(speakNext, 65);
  }

  // v23.0 — Unlock shared HTMLAudioElement during user's microphone tap gesture so hands-free auto-reply plays smoothly on iOS/Android
  function unlockSharedAudioGesture() {
    if (!sharedTtsAudio) return;
    try {
      const prevMuted = sharedTtsAudio.muted;
      sharedTtsAudio.muted = true;
      sharedTtsAudio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      const p = sharedTtsAudio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          sharedTtsAudio.pause();
          sharedTtsAudio.currentTime = 0;
          sharedTtsAudio.muted = prevMuted;
        }).catch(() => {
          sharedTtsAudio.muted = prevMuted;
        });
      } else {
        sharedTtsAudio.muted = prevMuted;
      }
    } catch (_) {}
  }

  function autoSpeakCardAnswer(cardEl) {
    if (!cardEl) return;
    const speakBtn = cardEl.querySelector('[data-speak-text]');
    if (!speakBtn) return;
    let payload = speakBtn.getAttribute('data-speak-text') || '';
    const headTxt = cardEl.querySelector('.ai-headline')?.textContent?.trim() || '';
    const streamBodyEl = cardEl.querySelector('.ai-stream-body');
    const slotEl = cardEl.querySelector('[data-llm-slot]');
    const liveBody = (streamBodyEl ? streamBodyEl.innerText : slotEl ? slotEl.innerText : '').trim();
    if (liveBody && (!payload.trim() || liveBody.length > payload.length * 0.7)) {
      payload = headTxt ? `${headTxt}। ${liveBody}` : liveBody;
    }
    if (payload.trim()) {
      toggleSpeakText(payload, speakBtn);
    }
  }

  // v23.0 — Build clean Dawah-formatted share message (Question + concise verdict + citation + deep link)
  function buildFormattedSharePayload(cardEl, fallbackQ) {
    const data = cardEl && cardEl._cardData ? cardEl._cardData : null;
    const q = String((data && data.query) || fallbackQ || '').trim();
    const filterParam = activeFilter && activeFilter !== 'all' ? `&f=${encodeURIComponent(activeFilter)}` : '';
    const shareUrl = `${location.origin}${location.pathname}?q=${encodeURIComponent(q)}${filterParam}`;

    let rawAnswer = '';
    if (cardEl) {
      const streamBodyEl = cardEl.querySelector('.ai-stream-body');
      if (streamBodyEl && streamBodyEl.innerText.trim()) {
        rawAnswer = streamBodyEl.innerText.trim();
      }
    }
    if (!rawAnswer && data) {
      rawAnswer = String(data.ai_generated || data.direct_answer || '').trim();
    }
    const cleanSummary = rawAnswer
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    const shortSummary =
      cleanSummary.length > 320 ? cleanSummary.slice(0, 317).replace(/\s+\S*$/, '') + '…' : cleanSummary;

    const srcName =
      (data && (data.primary_source_name || data.sources?.[0]?.source_name || data.external_sources?.[0]?.source_name)) ||
      'DAWAH X · কুরআন ও সহীহ সুন্নাহ';

    const lines = [];
    if (q) lines.push(`🕌 *প্রশ্ন:* ${q}`);
    if (shortSummary) lines.push(`✅ *সংক্ষিপ্ত উত্তর:* ${shortSummary}`);
    lines.push(`📚 *সূত্র:* ${srcName}`);
    lines.push(`🔗 *সম্পূর্ণ দলিলসহ দেখুন:*\n${shareUrl}`);

    return {
      question: q,
      shareUrl,
      formattedText: lines.join('\n\n'),
    };
  }

  function toggleSpeakText(rawText, btnEl) {
    if (activeTtsBtn === btnEl) {
      stopSpeech();
      return;
    }
    stopSpeech();

    const chunks = buildSpeechChunks(rawText);
    if (!chunks.length) {
      showToast('শোনার মতো কোনো লেখা পাওয়া যায়নি');
      return;
    }

    const sessionId = ttsSessionSeq;
    activeTtsBtn = btnEl;
    btnEl.classList.add('tts-active');
    btnEl.textContent = '⏳ লোড...';

    const bases = getVoiceApiBases();
    if (!sharedTtsAudio || !bases.length) {
      speakViaBrowserSynthesis(chunks, btnEl, sessionId);
      return;
    }

    let baseIdx = 0;
    let chunkIdx = 0;
    const preloadedMap = new Map();

    const preloadChunk = (targetIdx, base) => {
      if (targetIdx >= chunks.length || preloadedMap.has(targetIdx)) return;
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      if (ctrl) ttsPreloadAborts.push(ctrl);
      const url = buildTtsEndpointUrl(base, chunks[targetIdx]);
      fetch(url, { mode: 'cors', signal: ctrl ? ctrl.signal : undefined })
        .then((res) => {
          if (!res.ok) throw new Error('tts_http_' + res.status);
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (ct && !ct.includes('audio') && !ct.includes('octet-stream')) {
            throw new Error('tts_not_audio');
          }
          return res.blob();
        })
        .then((blob) => {
          if (sessionId !== ttsSessionSeq || !blob || blob.size < 200) return;
          const objUrl = URL.createObjectURL(blob);
          ttsBlobUrls.add(objUrl);
          preloadedMap.set(targetIdx, objUrl);
        })
        .catch(() => {});
    };

    const playCurrentChunk = () => {
      if (sessionId !== ttsSessionSeq) return;
      if (chunkIdx >= chunks.length) {
        stopSpeech();
        return;
      }

      const activeBase = bases[baseIdx];
      const readyBlobUrl = preloadedMap.get(chunkIdx);
      const srcUrl = readyBlobUrl || buildTtsEndpointUrl(activeBase, chunks[chunkIdx]);

      sharedTtsAudio.onplaying = () => {
        if (sessionId !== ttsSessionSeq) return;
        if (activeTtsBtn === btnEl) {
          btnEl.textContent = '⏹ থামান';
        }
        preloadChunk(chunkIdx + 1, activeBase);
        if (chunkIdx + 2 < chunks.length) {
          preloadChunk(chunkIdx + 2, activeBase);
        }
      };

      sharedTtsAudio.onended = () => {
        if (sessionId !== ttsSessionSeq) return;
        chunkIdx++;
        playCurrentChunk();
      };

      sharedTtsAudio.onerror = () => {
        if (sessionId !== ttsSessionSeq) return;
        if (chunkIdx === 0 && baseIdx + 1 < bases.length) {
          baseIdx++;
          preloadedMap.clear();
          playCurrentChunk();
          return;
        }
        if (chunkIdx === 0) {
          speakViaBrowserSynthesis(chunks, btnEl, sessionId);
          return;
        }
        chunkIdx++;
        playCurrentChunk();
      };

      sharedTtsAudio.src = srcUrl;
      sharedTtsAudio.playbackRate = 1.0;
      const playPromise = sharedTtsAudio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
          if (sessionId !== ttsSessionSeq) return;
          if (err && err.name === 'AbortError') return;
          if (chunkIdx === 0 && baseIdx + 1 < bases.length) {
            baseIdx++;
            preloadedMap.clear();
            playCurrentChunk();
            return;
          }
          if (chunkIdx === 0) {
            speakViaBrowserSynthesis(chunks, btnEl, sessionId);
          } else {
            stopSpeech();
          }
        });
      }
    };

    // Trigger Chunk 0 synchronously inside user gesture so mobile Safari/Chrome unlock sharedTtsAudio
    playCurrentChunk();
  }

  function updateLivePrayerBadge() {
    if (!window.DawahXBrowserAI || !window.DawahXBrowserAI.getPrayerTimes) return;
    try {
      const p = window.DawahXBrowserAI.getPrayerTimes(selectedCityId, new Date(), selectedAsrMethod);
      const label = `🕌 ${p.city} · ${p.next_waqt_name}: ${p.next_waqt_time}`;
      const tip = `${p.city} — বর্তমান: ${p.current_waqt} | পরবর্তী (${p.next_waqt_name}): ${p.next_waqt_time} (${p.countdown_bn} বাকি)`;
      const btn = document.getElementById('livePrayerBtn');
      if (btn) {
        btn.textContent = label;
        btn.title = tip;
      }
    } catch (_) {}
  }

  // DOM References
  const sidebar = document.getElementById('sidebar');
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const closeSidebarBtn = document.getElementById('closeSidebarBtn');
  const newChatBtn = document.getElementById('newChatBtn');
  const filterList = document.getElementById('filterList');
  const chatScroll = document.getElementById('chatScroll');
  const chatContainer = document.getElementById('chatContainer');
  const welcomeHero = document.getElementById('welcomeHero');
  const askForm = document.getElementById('askForm');
  const questionInput = document.getElementById('questionInput');
  const sendBtn = document.getElementById('sendBtn');
  const voiceBtn = document.getElementById('voiceBtn');
  const backdrop = document.getElementById('backdrop');
  const readerDrawer = document.getElementById('readerDrawer');
  const closeDrawerBtn = document.getElementById('closeDrawerBtn');
  const prayerModal = document.getElementById('prayerModal');
  const videoModal = document.getElementById('videoModal');
  const videoModalIframe = document.getElementById('videoModalIframe');
  const suggestDropdown = document.getElementById('suggestDropdown');
  const pubSourceSelect = document.getElementById('pubSourceSelect');
  const scrollBottomBtn = document.getElementById('scrollBottomBtn');
  const appShell = document.querySelector('.app-shell');
  const appToast = document.getElementById('appToast');

  let activeSuggestItems = [];
  let activeSuggestIdx = -1;
  let activeReaderDoc = null;
  let activeReaderBaseHtml = '';
  let toastTimer = null;

  function showToast(msg) {
    if (!appToast) return;
    appToast.textContent = msg;
    appToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => appToast.classList.remove('show'), 2200);
  }

  function hideSuggestions() {
    activeSuggestItems = [];
    activeSuggestIdx = -1;
    if (suggestDropdown) {
      suggestDropdown.style.display = 'none';
      suggestDropdown.innerHTML = '';
    }
  }

  function renderSuggestions(items) {
    if (!suggestDropdown || !items.length) {
      hideSuggestions();
      return;
    }
    activeSuggestItems = items;
    activeSuggestIdx = -1;
    suggestDropdown.innerHTML = items
      .map(
        (it, idx) => `
        <button type="button" class="suggest-item" role="option" data-suggest-idx="${idx}">
          <span class="suggest-icon">🔍</span>
          <span>${escHtml(it)}</span>
        </button>`
      )
      .join('');
    suggestDropdown.style.display = 'block';
  }

  function closeOverlays() {
    if (readerDrawer?.classList.contains('open') && activeTtsBtn?.id === 'drawerSpeakBtn') {
      stopSpeech();
    }
    sidebar?.classList.remove('open');
    readerDrawer?.classList.remove('open');
    prayerModal?.classList.remove('open');
    if (videoModal) {
      videoModal.classList.remove('open');
      if (videoModalIframe) videoModalIframe.src = '';
    }
    hideSuggestions();
    backdrop?.classList.remove('open');
  }

  mobileMenuBtn?.addEventListener('click', () => {
    sidebar?.classList.add('open');
    backdrop?.classList.add('open');
  });
  closeSidebarBtn?.addEventListener('click', closeOverlays);
  closeDrawerBtn?.addEventListener('click', closeOverlays);
  backdrop?.addEventListener('click', closeOverlays);

  // Auto-resize textarea, Smart Typeahead & Enter-to-send
  questionInput.addEventListener('input', () => {
    questionInput.style.height = 'auto';
    questionInput.style.height = Math.min(questionInput.scrollHeight, 150) + 'px';
    const val = questionInput.value.trim();
    if (val.length >= 2 && val.length <= 65 && window.DawahXBrowserAI && window.DawahXBrowserAI.suggest) {
      renderSuggestions(window.DawahXBrowserAI.suggest(val, 5));
    } else {
      hideSuggestions();
    }
  });

  questionInput.addEventListener('keydown', (e) => {
    if (activeSuggestItems.length > 0 && suggestDropdown && suggestDropdown.style.display !== 'none') {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeSuggestIdx = (activeSuggestIdx + 1) % activeSuggestItems.length;
        suggestDropdown.querySelectorAll('.suggest-item').forEach((el, i) => el.classList.toggle('active', i === activeSuggestIdx));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeSuggestIdx = (activeSuggestIdx - 1 + activeSuggestItems.length) % activeSuggestItems.length;
        suggestDropdown.querySelectorAll('.suggest-item').forEach((el, i) => el.classList.toggle('active', i === activeSuggestIdx));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        hideSuggestions();
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && activeSuggestIdx >= 0) {
        e.preventDefault();
        const chosen = activeSuggestItems[activeSuggestIdx];
        hideSuggestions();
        questionInput.value = '';
        questionInput.style.height = 'auto';
        submitQuestion(chosen);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      hideSuggestions();
      askForm.requestSubmit();
    }
  });

  suggestDropdown?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-suggest-idx]');
    if (!btn) return;
    const chosen = activeSuggestItems[Number(btn.getAttribute('data-suggest-idx'))];
    hideSuggestions();
    if (chosen) {
      questionInput.value = '';
      questionInput.style.height = 'auto';
      submitQuestion(chosen);
    }
  });

  function renderSidebarLists() {
    const sessions = loadStoredJson(SESSIONS_KEY, []);
    const sBlock = document.getElementById('sessionsBlock');
    const sList = document.getElementById('sessionList');
    if (sBlock && sList) {
      if (!sessions.length) {
        sBlock.style.display = 'none';
      } else {
        sBlock.style.display = '';
        sList.innerHTML = sessions
          .slice(0, 8)
          .map(
            (s) => `
            <div class="session-row">
              <button type="button" class="session-item-btn ${s.id === currentSessionId ? 'active' : ''}" data-load-session="${escHtml(s.id)}" title="${escHtml(s.title)}">
                💬 ${escHtml(s.title)}
              </button>
              <button type="button" class="session-del-btn" data-del-session="${escHtml(s.id)}" title="মুছুন">✕</button>
            </div>`
          )
          .join('');
      }
    }

    const bookmarks = loadStoredJson(BOOKMARKS_KEY, []);
    const bBlock = document.getElementById('bookmarksBlock');
    const bList = document.getElementById('bookmarkList');
    if (bBlock && bList) {
      if (!bookmarks.length) {
        bBlock.style.display = 'none';
      } else {
        bBlock.style.display = '';
        bList.innerHTML = bookmarks
          .slice(0, 8)
          .map(
            (b) => `
            <div class="session-row">
              <button type="button" class="session-item-btn" data-read-key="${escHtml(b.key)}" title="${escHtml(b.title)}">
                🔖 ${escHtml(b.title)}
              </button>
              <button type="button" class="session-del-btn" data-del-bookmark="${escHtml(b.key)}" title="সরান">✕</button>
            </div>`
          )
          .join('');
      }
    }
  }

  function persistCurrentSession() {
    if (!currentSessionTurns.length) return;
    const sessions = loadStoredJson(SESSIONS_KEY, []);
    const firstUserQ = currentSessionTurns[0]?.question || 'কথোপকথন';
    const entry = {
      id: currentSessionId,
      title: firstUserQ.slice(0, 48),
      updatedAt: Date.now(),
      turns: currentSessionTurns.slice(-12),
      history: chatHistory.slice(-14),
    };
    const filtered = sessions.filter((s) => s.id !== currentSessionId);
    filtered.unshift(entry);
    saveStoredJson(SESSIONS_KEY, filtered.slice(0, 12));
    renderSidebarLists();
  }

  function loadSessionById(sessId) {
    const sessions = loadStoredJson(SESSIONS_KEY, []);
    const found = sessions.find((s) => s.id === sessId);
    if (!found) return;
    abortActiveStream();
    stopSpeech();
    currentSessionId = found.id;
    currentSessionTurns = found.turns || [];
    chatHistory = found.history || [];

    chatContainer.querySelectorAll('.msg-user, .msg-ai-card, .msg-ai-chat, .thinking-card').forEach((el) => el.remove());
    welcomeHero.style.display = 'none';
    for (const t of currentSessionTurns) {
      const ub = document.createElement('div');
      ub.className = 'msg-user';
      ub.textContent = t.question;
      chatContainer.appendChild(ub);
      chatContainer.appendChild(renderAnswerCard(t.data));
    }
    if (found.title) {
      document.title = `${found.title} — DAWAH X AI`;
    }
    renderSidebarLists();
    closeOverlays();
    chatScroll.scrollTop = chatScroll.scrollHeight;
  }

  // New Chat / Reset
  newChatBtn?.addEventListener('click', () => {
    abortActiveStream();
    stopSpeech();
    chatContainer.querySelectorAll('.msg-user, .msg-ai-card, .msg-ai-chat, .thinking-card').forEach((el) => el.remove());
    chatHistory = [];
    currentSessionTurns = [];
    currentSessionId = 'sess_' + Date.now();
    welcomeHero.style.display = '';
    questionInput.value = '';
    questionInput.style.height = 'auto';
    document.title = DEFAULT_DOC_TITLE;
    if (location.search.includes('q=')) {
      try {
        history.replaceState(null, '', location.pathname);
      } catch (_) {}
    }
    renderSidebarLists();
    closeOverlays();
    questionInput.focus();
  });

  // Source filter selection
  filterList?.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    filterList.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    if (pubSourceSelect) pubSourceSelect.value = '';
    activeFilter = btn.dataset.filter || 'all';
    if (window.innerWidth <= 900) closeOverlays();
  });

  pubSourceSelect?.addEventListener('change', () => {
    const val = pubSourceSelect.value;
    if (val) {
      filterList?.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      activeFilter = val;
    } else {
      const allBtn = filterList?.querySelector('[data-filter="all"]');
      if (allBtn) allBtn.classList.add('active');
      activeFilter = 'all';
    }
    if (window.innerWidth <= 900) closeOverlays();
  });

  // Delegate clicks across cards & controls
  document.body.addEventListener('click', (e) => {
    const stopStreamBtn = e.target.closest('[data-stop-stream]');
    if (stopStreamBtn) {
      abortActiveStream();
      showToast('⏹ উত্তর তৈরি থামানো হয়েছে');
      return;
    }

    const qTrigger = e.target.closest('[data-q]');
    if (qTrigger) {
      const q = qTrigger.getAttribute('data-q');
      if (q) {
        closeOverlays();
        submitQuestion(q);
      }
      return;
    }

    const readBtn = e.target.closest('[data-read-key]');
    if (readBtn) {
      e.preventDefault();
      openInlineReader(readBtn.getAttribute('data-read-key'));
      return;
    }

    const readExtBtn = e.target.closest('[data-read-ext-id]');
    if (readExtBtn) {
      e.preventDefault();
      openExternalSourceReader(readExtBtn.getAttribute('data-read-ext-id'));
      return;
    }

    const quranAudioBtn = e.target.closest('[data-play-quran-audio]');
    if (quranAudioBtn) {
      e.preventDefault();
      toggleQuranAudio(quranAudioBtn.getAttribute('data-play-quran-audio'), quranAudioBtn);
      return;
    }

    const regenBtn = e.target.closest('[data-regenerate-card]');
    if (regenBtn) {
      e.preventDefault();
      const parentCard = regenBtn.closest('.msg-ai-card, .msg-ai-chat');
      if (parentCard && parentCard._regenCtx) {
        const ctx = parentCard._regenCtx;
        showToast('🔄 নতুনভাবে উত্তর তৈরি হচ্ছে...');
        maybeEnhanceWithBrowserLLM(ctx.question, ctx.data, ctx.slot, parentCard, ctx.historySnapshot, true);
      }
      return;
    }

    const copyBtn = e.target.closest('[data-copy-answer]');
    if (copyBtn) {
      const payload = copyBtn.getAttribute('data-copy-answer');
      navigator.clipboard.writeText(payload).then(() => {
        showToast('✓ কপি করা হয়েছে!');
        const orig = copyBtn.textContent;
        copyBtn.textContent = '✓ কপি!';
        setTimeout(() => (copyBtn.textContent = orig), 1600);
      });
      return;
    }

    const waShareBtn = e.target.closest('[data-whatsapp-share]');
    if (waShareBtn) {
      e.preventDefault();
      const cardEl = waShareBtn.closest('.msg-ai-card, .msg-ai-chat');
      const qFallback = waShareBtn.getAttribute('data-whatsapp-share') || '';
      const { formattedText } = buildFormattedSharePayload(cardEl, qFallback);
      const waUrl = `https://wa.me/?text=${encodeURIComponent(formattedText)}`;
      window.open(waUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    const shareQBtn = e.target.closest('[data-share-q]');
    if (shareQBtn) {
      const cardEl = shareQBtn.closest('.msg-ai-card, .msg-ai-chat');
      const qText = shareQBtn.getAttribute('data-share-q') || '';
      const { shareUrl, formattedText } = buildFormattedSharePayload(cardEl, qText);
      if (navigator.share && window.matchMedia('(max-width: 900px)').matches) {
        navigator.share({ title: `DAWAH X AI — ${qText}`, text: formattedText }).catch(() => {});
      } else {
        navigator.clipboard.writeText(formattedText).then(() => {
          showToast('✓ দলিলসহ উত্তর ও সরাসরি লিংক কপি হয়েছে!');
        }).catch(() => {
          navigator.clipboard.writeText(shareUrl).catch(() => {});
          showToast('✓ প্রশ্নের লিংক কপি হয়েছে!');
        });
      }
      return;
    }

    const speakBtn = e.target.closest('[data-speak-text]');
    if (speakBtn) {
      let payload = speakBtn.getAttribute('data-speak-text') || '';
      const cardEl = speakBtn.closest('.msg-ai-card, .msg-ai-chat');
      if (cardEl) {
        const headTxt = cardEl.querySelector('.ai-headline')?.textContent?.trim() || '';
        const streamBodyEl = cardEl.querySelector('.ai-stream-body');
        const slotEl = cardEl.querySelector('[data-llm-slot]');
        const liveBody = (streamBodyEl ? streamBodyEl.innerText : slotEl ? slotEl.innerText : '').trim();
        if (liveBody && (!payload.trim() || liveBody.length > payload.length * 0.75)) {
          payload = headTxt ? `${headTxt}। ${liveBody}` : liveBody;
        }
      }
      toggleSpeakText(payload, speakBtn);
      return;
    }

    const bmBtn = e.target.closest('[data-bookmark-key]');
    if (bmBtn) {
      const key = bmBtn.getAttribute('data-bookmark-key');
      const title = bmBtn.getAttribute('data-bookmark-title') || 'সংরক্ষিত উত্তর';
      const cardEl = bmBtn.closest('.msg-ai-card, .msg-ai-chat');
      const cData = cardEl && cardEl._cardData ? cardEl._cardData : null;
      const bookmarks = loadStoredJson(BOOKMARKS_KEY, []);
      const exists = bookmarks.some((b) => b.key === key);
      let next;
      if (exists) {
        next = bookmarks.filter((b) => b.key !== key);
        bmBtn.classList.remove('bookmarked');
        bmBtn.textContent = '🔖 সংরক্ষণ';
      } else {
        const offlineSnap = cData
          ? {
              headline: cData.headline || title,
              source_name: cData.primary_source_name || cData.sources?.[0]?.source_name || 'DAWAH X',
              url: cData.primary_url || cData.sources?.[0]?.dawahx_url || '',
              body: cData.ai_generated || [cData.direct_answer, ...(cData.explanation_paragraphs || [])].filter(Boolean).join('\n\n'),
              evidences: (cData.evidences || []).slice(0, 4),
            }
          : null;
        next = [{ key, title: title.slice(0, 75), savedAt: Date.now(), offlineSnap }, ...bookmarks].slice(0, 20);
        bmBtn.classList.add('bookmarked');
        bmBtn.textContent = '✓ সংরক্ষিত';
      }
      saveStoredJson(BOOKMARKS_KEY, next);
      renderSidebarLists();
      return;
    }

    const loadSessBtn = e.target.closest('[data-load-session]');
    if (loadSessBtn) {
      loadSessionById(loadSessBtn.getAttribute('data-load-session'));
      return;
    }

    const delSessBtn = e.target.closest('[data-del-session]');
    if (delSessBtn) {
      const id = delSessBtn.getAttribute('data-del-session');
      const next = loadStoredJson(SESSIONS_KEY, []).filter((s) => s.id !== id);
      saveStoredJson(SESSIONS_KEY, next);
      renderSidebarLists();
      return;
    }

    const delBmBtn = e.target.closest('[data-del-bookmark]');
    if (delBmBtn) {
      const key = delBmBtn.getAttribute('data-del-bookmark');
      const next = loadStoredJson(BOOKMARKS_KEY, []).filter((b) => b.key !== key);
      saveStoredJson(BOOKMARKS_KEY, next);
      renderSidebarLists();
      return;
    }

    const closeModalTrigger = e.target.closest('[data-close-modal]');
    if (closeModalTrigger) {
      closeOverlays();
      return;
    }

    const openPrayerTrigger = e.target.closest('[data-open-prayer-modal]');
    if (openPrayerTrigger) {
      openPrayerModal();
      return;
    }

    const playVidTrigger = e.target.closest('[data-play-video]');
    if (playVidTrigger) {
      e.preventDefault();
      openVideoModal(
        playVidTrigger.getAttribute('data-play-video'),
        playVidTrigger.getAttribute('data-video-title') || 'DAWAH X Video'
      );
      return;
    }
  });

  askForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = questionInput.value.trim();
    if (!q || isAsking) return;
    questionInput.value = '';
    questionInput.style.height = 'auto';
    submitQuestion(q);
  });

  async function initCorpusWarmup() {
    try {
      if (backendAvailable !== false && !location.hostname.endsWith('.github.io') && !location.hostname.endsWith('.workers.dev')) {
        try {
          const res = await fetch('api/stats');
          const ctype = res.headers.get('content-type') || '';
          backendAvailable = Boolean(res.ok && ctype.includes('application/json'));
        } catch (_) {
          backendAvailable = false;
        }
      } else {
        backendAvailable = false;
      }
      if (!backendAvailable && window.DawahXBrowserAI) {
        await window.DawahXBrowserAI.init();
      }
    } catch (_) {}
  }

  function updateCfStatusUI() {
    const pill = document.getElementById('headerAiPill');
    if (pill) {
      pill.classList.toggle('cf-live', cfAiAvailable);
      pill.title = cfAiAvailable
        ? `Cloudflare Workers AI সক্রিয় (${cfAiModelName})`
        : 'DAWAH X AI ইঞ্জিন';
    }
  }

  async function detectCloudflareAI(explicitUrl) {
    const storedWorker = (localStorage.getItem(CF_WORKER_KEY) || '').trim().replace(/\/+$/, '');
    const isHostedOnCf =
      location.hostname.endsWith('.workers.dev') || location.hostname.endsWith('.pages.dev');

    // When opened on any Cloudflare Worker/Pages URL (e.g. dawahx-assistant.*.workers.dev or ead.*.workers.dev),
    // always prefer same-origin /api/ai first so that Worker uses its own 10,000 daily Neurons!
    const candidates = [];
    if (explicitUrl !== undefined) {
      const cleanExp = String(explicitUrl || '').trim().replace(/\/+$/, '');
      candidates.push(location.origin === cleanExp ? '' : cleanExp);
    } else if (storedWorker) {
      candidates.push(location.origin === storedWorker ? '' : storedWorker);
      if (isHostedOnCf) candidates.push('');
    } else if (isHostedOnCf) {
      candidates.push('');
      if (location.origin !== DEFAULT_CF_WORKER_URL) candidates.push(DEFAULT_CF_WORKER_URL);
    } else {
      if (!location.hostname.endsWith('.github.io')) candidates.push('');
      if (DEFAULT_CF_WORKER_URL) candidates.push(DEFAULT_CF_WORKER_URL);
    }

    for (const base of [...new Set(candidates)]) {
      const healthUrl = base ? `${base}/api/health` : 'api/health';
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 4500) : null;
      try {
        const res = await fetch(healthUrl, {
          method: 'GET',
          cache: 'no-store',
          signal: ctrl ? ctrl.signal : undefined,
        });
        const ctype = res.headers.get('content-type') || '';
        if (res.ok && ctype.includes('application/json')) {
          const info = await res.json();
          if (info && info.ok) {
            cfAiAvailable = true;
            cfAiEndpointBase = base;
            cfAiModelName = String(info.primary_model || '').includes('70b') ? 'Llama 3.3 70B' : 'Cloudflare AI';
            updateCfStatusUI();
            return true;
          }
        }
      } catch (_) {
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    cfAiAvailable = false;
    cfAiEndpointBase = '';
    updateCfStatusUI();
    return false;
  }

  function applyGeneratedAnswerToCard(answerCard, data, generatedText) {
    data.ai_generated = generatedText;
    for (let i = chatHistory.length - 1; i >= 0; i--) {
      if (chatHistory[i].role === 'assistant') {
        chatHistory[i].text = generatedText.slice(0, 1400);
        break;
      }
    }
    persistCurrentSession();

    const speakBtn = answerCard?.querySelector('[data-speak-text]');
    if (speakBtn) {
      speakBtn.setAttribute('data-speak-text', `${data.headline ? data.headline + '। ' : ''}${generatedText}`);
    }
    const mainCopyBtn = answerCard?.querySelector('.card-actions-bar [data-copy-answer]');
    if (mainCopyBtn) {
      const primaryUrl = data.sources?.[0]?.dawahx_url || data.external_sources?.[0]?.url || '';
      const srcLine = primaryUrl ? `\n\nসূত্র: ${primaryUrl}` : '';
      mainCopyBtn.setAttribute(
        'data-copy-answer',
        `${data.headline ? data.headline + '\n\n' : ''}${generatedText}${srcLine}`
      );
    }
  }

  // Stream a single SSE pass with AbortController, external_sources meta, replace_text loop-guard & UTF-8 tail flush
  async function streamCloudflarePass(aiUrl, payloadBody, signal, onToken, onReplace, onMeta) {
    const res = await fetch(aiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadBody),
      signal,
    });
    if (!res.ok || !res.body) throw new Error('Stream unavailable');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let sseBuf = '';
    let passText = '';
    let hadStreamError = false;
    let replacedByLoopGuard = false;

    const processLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      try {
        const evt = JSON.parse(payload);
        if (evt.error) {
          hadStreamError = true;
          return;
        }
        if ((Array.isArray(evt.external_sources) || evt.upgraded_grounded) && typeof onMeta === 'function') {
          onMeta(evt);
        }
        if (typeof evt.replace_text === 'string') {
          passText = evt.replace_text;
          replacedByLoopGuard = true;
          if (typeof onReplace === 'function') onReplace(evt.replace_text);
          return;
        }
        if (typeof evt.token === 'string' && evt.token) {
          passText += evt.token;
          onToken(evt.token);
        }
      } catch (_) {}
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuf += decoder.decode(value, { stream: true });
      const lines = sseBuf.split(/\r?\n/);
      sseBuf = lines.pop() || '';
      for (const ln of lines) processLine(ln);
    }

    sseBuf += decoder.decode();
    for (const ln of sseBuf.split(/\r?\n/)) {
      if (ln.trim()) processLine(ln);
    }

    return { passText, hadStreamError, replacedByLoopGuard };
  }

  // Browser-direct CORS fallback to official api.quran.com when Worker is offline & DAWAH X has not_found
  async function tryBrowserDirectQuranFallback(question, data, targetEl, answerCard, applyExternalMetaToCard) {
    try {
      const cleanQ = String(question || '')
        .replace(/[?!।,.;:'"()[\]{}]+/g, ' ')
        .replace(/(?:^|\s)(?:কীভাবে|কিভাবে|কী|কি|বলুন|জানতে চাই|অর্থ|ব্যাখ্যা|সম্পর্কে)(?=$|\s)/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!cleanQ || cleanQ.length < 2) return false;

      const url = `https://api.quran.com/api/v4/search?q=${encodeURIComponent(cleanQ)}&language=bn&size=3`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return false;
      const json = await res.json();
      const hits = Array.isArray(json?.search?.results) ? json.search.results : [];
      if (!hits.length) return false;

      const extList = [];
      const summaryLines = [];
      for (const h of hits.slice(0, 3)) {
        const vKey = String(h.verse_key || '');
        const [ch, ay] = vKey.split(':');
        if (!ch || !ay) continue;
        const ar = String(h.text || '').replace(/<[^>]+>/g, '').trim();
        const bnRaw = h.translations?.[0]?.text || '';
        const bn = String(bnRaw).replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, '').replace(/<[^>]+>/g, '').trim();
        if (!bn && !ar) continue;
        const audioUrl = `https://verses.quran.foundation/Alafasy/mp3/${ch.padStart(3, '0')}${ay.padStart(3, '0')}.mp3`;
        const qUrl = `https://quran.com/${ch}/${ay}`;
        const vKeyBn = toBnNum(vKey);
        extList.push({
          rank: extList.length + 1,
          source_site: 'Quran.com',
          source_name: 'Quran.com · আল-কুরআন',
          title: `আল-কুরআন (${vKeyBn})`,
          url: qUrl,
          audio_url: audioUrl,
          arabic: ar,
          excerpt: bn.slice(0, 240),
          full_text: `${ar}\n\nবাংলা অনুবাদ:\n${bn}`,
        });
        summaryLines.push(`• **সূরা ও আয়াত (${vKeyBn}):** ${ar ? ar + '\n' : ''}${bn}`);
      }
      if (!extList.length) return false;

      applyExternalMetaToCard(extList, true);
      const renderedText = `**Quran.com** থেকে প্রাসঙ্গিক কুরআনের আয়াত ও বাংলা অনুবাদ নিচে তুলে ধরা হলো:\n\n${summaryLines.join('\n\n')}`;
      targetEl.innerHTML =
        `<div class="ai-stream-box">` +
        `<div class="ai-stream-head"><span>✓ আল-কুরআনের প্রাসঙ্গিক আয়াত</span><small>Quran.com যাচাইকৃত</small></div>` +
        `<div class="ai-stream-body">${formatRichText(renderedText)}</div>` +
        `</div>`;
      applyGeneratedAnswerToCard(answerCard, data, renderedText);
      return true;
    } catch (_) {
      return false;
    }
  }

  async function maybeEnhanceWithBrowserLLM(
    question,
    data,
    targetEl,
    answerCard,
    historySnapshot,
    bypassCache = false,
    autoSpeak = false
  ) {
    if (!targetEl || data.is_deterministic_tool) {
      if (autoSpeak) autoSpeakCardAnswer(answerCard);
      return;
    }
    if (data.is_verbatim_card && !bypassCache) {
      if (answerCard) {
        answerCard._regenCtx = { question, data, slot: targetEl, historySnapshot };
      }
      if (autoSpeak) autoSpeakCardAnswer(answerCard);
      return;
    }

    if (answerCard && !answerCard._origFallbackHtml) {
      answerCard._origFallbackHtml = targetEl.innerHTML;
    }
    const fallbackHtml = (answerCard && answerCard._origFallbackHtml) || targetEl.innerHTML;
    if (answerCard) {
      answerCard._regenCtx = { question, data, slot: targetEl, historySnapshot };
    }

    const hasRag = Array.isArray(data.rag_context) && data.rag_context.length > 0;
    const isBubble = Boolean(
      data.is_chat ||
        data.status === 'conversational' ||
        data.status === 'not_found' ||
        data.status === 'offline' ||
        data.status === 'grounded_external'
    );
    const mode =
      data.status === 'not_found' ||
      data.status === 'offline' ||
      data.status === 'grounded_external'
        ? 'not_found_islamic'
        : hasRag && !data.is_chat
          ? 'grounded'
          : 'chat';

    const extSlotEl = answerCard ? answerCard.querySelector('[data-ext-sources-slot]') : null;
    const notFoundActionEl = answerCard ? answerCard.querySelector('[data-notfound-action]') : null;

    const applyExternalMetaToCard = (extList, upgradedGrounded) => {
      if (Array.isArray(extList) && extList.length > 0) {
        const merged = [...(Array.isArray(data.external_sources) ? data.external_sources : [])];
        const seenUrls = new Set(merged.map((x) => x && x.url).filter(Boolean));
        for (const item of extList) {
          if (item && item.url && !seenUrls.has(item.url)) {
            seenUrls.add(item.url);
            merged.push(item);
          }
        }
        data.external_sources = merged.slice(0, 5);
        if (extSlotEl) {
          extSlotEl.innerHTML = buildExternalSourcesHtml(data.external_sources);
        }
      }
      if (upgradedGrounded) {
        data.upgraded_grounded = true;
        if (data.status === 'not_found') {
          data.status = 'grounded_external';
        }
        if (notFoundActionEl) {
          notFoundActionEl.style.display = 'none';
        }
      }
    };

    // 1. Instant Client Cache Hit for grounded queries (unless regenerating)
    if (!bypassCache && (mode === 'grounded' || mode === 'not_found_islamic')) {
      const cached = getCachedGroundedAnswer(question, data.primary_key, historySnapshot);
      if (cached && cached.text) {
        applyExternalMetaToCard(cached.external_sources, cached.upgraded_grounded);
        const srcTag =
          cached.external_sources && cached.external_sources.length > 0
            ? hasRag
              ? 'DAWAH X · Quran.com · HadithBD'
              : 'Quran.com · HadithBD'
            : 'DAWAH X দলিলভিত্তিক';
        targetEl.innerHTML =
          `<div class="ai-stream-box">` +
          `<div class="ai-stream-head"><span>✓ দলিলভিত্তিক বিস্তারিত বিশ্লেষণ</span><small>${escHtml(srcTag)}</small></div>` +
          `<div class="ai-stream-body">${formatRichText(cached.text)}</div>` +
          `</div>` +
          (!isBubble && fallbackHtml.trim()
            ? `<details class="verbatim-details"><summary>📜 মূল ফতোয়ার হুবহু অংশ দেখুন</summary>${fallbackHtml}</details>`
            : '');
        applyGeneratedAnswerToCard(answerCard, data, cached.text);
        if (autoSpeak) autoSpeakCardAnswer(answerCard);
        return;
      }
    }

    if (!cfAiAvailable) {
      if (mode === 'not_found_islamic') {
        const recovered = await tryBrowserDirectQuranFallback(
          question,
          data,
          targetEl,
          answerCard,
          applyExternalMetaToCard
        );
        if (!recovered) {
          reportUnansweredQuestionClient(question);
        }
      }
      if (autoSpeak) autoSpeakCardAnswer(answerCard);
      return;
    }

    abortActiveStream();
    const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeStreamAbort = abortCtrl;
    const signal = abortCtrl ? abortCtrl.signal : undefined;

    const aiUrl = cfAiEndpointBase ? `${cfAiEndpointBase}/api/ai` : 'api/ai';
    let streamBody = null;
    let statusSpan = null;
    let srcTagEl = null;
    let stopBtn = null;

    if (isBubble) {
      targetEl.innerHTML = `<div class="ai-stream-body" data-stream-body><span class="stream-cursor"></span></div>`;
      streamBody = targetEl.querySelector('[data-stream-body]');
    } else {
      targetEl.innerHTML =
        `<div class="ai-stream-box">` +
        `<div class="ai-stream-head">` +
        `<span data-stream-status>✦ বিস্তারিত ব্যাখ্যা তৈরি হচ্ছে...</span>` +
        `<div class="stream-head-right">` +
        `<button type="button" class="stream-stop-btn" data-stop-stream="1">⏹ থামান</button>` +
        `<small data-stream-srctag>DAWAH X দলিলভিত্তিক</small>` +
        `</div>` +
        `</div>` +
        `<div class="ai-stream-body" data-stream-body><span class="stream-cursor"></span></div>` +
        `</div>` +
        (fallbackHtml.trim()
          ? `<details class="verbatim-details"><summary>📜 মূল ফতোয়ার হুবহু অংশ দেখুন</summary>${fallbackHtml}</details>`
          : '');
      streamBody = targetEl.querySelector('[data-stream-body]');
      statusSpan = targetEl.querySelector('[data-stream-status]');
      srcTagEl = targetEl.querySelector('[data-stream-srctag]');
      stopBtn = targetEl.querySelector('[data-stop-stream]');
    }

    let fullText = '';
    let loopStoppedClientSide = false;
    let receivedExtSources = [];
    let wasUpgradedGrounded = false;
    try {
      let rafScheduled = false;

      const onStreamMeta = (metaEvt) => {
        if (Array.isArray(metaEvt.external_sources) && metaEvt.external_sources.length > 0) {
          receivedExtSources = metaEvt.external_sources;
        }
        if (metaEvt.upgraded_grounded) {
          wasUpgradedGrounded = true;
        }
        applyExternalMetaToCard(receivedExtSources, wasUpgradedGrounded);
        if (srcTagEl && receivedExtSources.length > 0) {
          srcTagEl.textContent = hasRag ? 'DAWAH X · Quran.com · HadithBD' : 'Quran.com · HadithBD';
        }
        if (isBubble && wasUpgradedGrounded && streamBody && !targetEl.querySelector('.ai-stream-box')) {
          targetEl.innerHTML =
            `<div class="ai-stream-box">` +
            `<div class="ai-stream-head"><span data-stream-status>✦ যাচাইকৃত দলিল থেকে উত্তর তৈরি হচ্ছে...</span><small data-stream-srctag>Quran.com · HadithBD</small></div>` +
            `<div class="ai-stream-body" data-stream-body>${formatRichText(repairSpacedBengaliMarks(fullText).trim())}<span class="stream-cursor"></span></div>` +
            `</div>`;
          streamBody = targetEl.querySelector('[data-stream-body]');
          statusSpan = targetEl.querySelector('[data-stream-status]');
          srcTagEl = targetEl.querySelector('[data-stream-srctag]');
        }
      };

      const flushRender = (doneNow) => {
        rafScheduled = false;
        if (!streamBody) return;
        if (!fullText && !doneNow) return;
        const displayTxt = repairSpacedBengaliMarks(fullText).trim();
        streamBody.innerHTML =
          formatRichText(displayTxt) + (doneNow ? '' : '<span class="stream-cursor"></span>');
      };

      const onChunk = (incomingTok) => {
        const hasDegeneracy =
          incomingTok &&
          (detectClientDegeneracyIndex(incomingTok) !== -1 || detectClientDegeneracyIndex(fullText) !== -1);
        if (hasDegeneracy || (incomingTok && /[।?!\n]/.test(incomingTok) && fullText.length >= 100)) {
          const check = cleanAndDeduplicateAnswer(fullText);
          if (check.hadLoop) {
            fullText = check.text;
            loopStoppedClientSide = true;
            if (abortCtrl && !abortCtrl.signal.aborted) {
              abortCtrl.abort('deduped_complete');
            }
          }
        }
        if (!rafScheduled) {
          rafScheduled = true;
          requestAnimationFrame(() => flushRender(false));
        }
      };

      const onReplaceText = (cleanTxt) => {
        fullText = cleanTxt;
        loopStoppedClientSide = true;
        onChunk('');
      };

      const basePayload = {
        question,
        mode,
        stream: true,
        bypass_cache: Boolean(bypassCache),
        headline: data.headline || '',
        primary_verdict: hasRag ? data.direct_answer || '' : '',
        history: (historySnapshot || chatHistory.slice(0, -2)).slice(-6),
        rag_context: hasRag ? data.rag_context.slice(0, 4) : [],
        evidences: Array.isArray(data.evidences) ? data.evidences.slice(0, 4) : [],
      };

      let activeAiUrl = aiUrl;
      const backupBase = String(window.DAWAHX_BACKUP_WORKER_URL || DEFAULT_CF_WORKER_URL || '')
        .trim()
        .replace(/\/+$/, '');
      const backupAiUrl =
        backupBase && location.origin !== backupBase && activeAiUrl !== `${backupBase}/api/ai`
          ? `${backupBase}/api/ai`
          : '';

      let firstPass;
      try {
        firstPass = await streamCloudflarePass(
          activeAiUrl,
          basePayload,
          signal,
          (tok) => {
            fullText += tok;
            onChunk(tok);
          },
          onReplaceText,
          onStreamMeta
        );
      } catch (primaryErr) {
        if (loopStoppedClientSide) {
          firstPass = { passText: fullText, hadStreamError: false, replacedByLoopGuard: true };
        } else if (backupAiUrl && !fullText && !(signal && signal.aborted)) {
          activeAiUrl = backupAiUrl;
          firstPass = await streamCloudflarePass(
            activeAiUrl,
            basePayload,
            signal,
            (tok) => {
              fullText += tok;
              onChunk(tok);
            },
            onReplaceText,
            onStreamMeta
          );
        } else {
          throw primaryErr;
        }
      }

      if (firstPass.hadStreamError && !fullText && backupAiUrl && activeAiUrl !== backupAiUrl && !(signal && signal.aborted)) {
        activeAiUrl = backupAiUrl;
        firstPass = await streamCloudflarePass(
          activeAiUrl,
          basePayload,
          signal,
          (tok) => {
            fullText += tok;
            onChunk(tok);
          },
          onReplaceText,
          onStreamMeta
        );
      }

      if (firstPass.hadStreamError && fullText.trim().length < 140) {
        targetEl.innerHTML = fallbackHtml;
        return;
      }

      // Deduplicate Pass 1 before deciding whether continuation is genuinely needed
      const pass1Dedup = cleanAndDeduplicateAnswer(fullText);
      fullText = pass1Dedup.text;
      const stoppedForRepetition = Boolean(
        pass1Dedup.hadLoop || loopStoppedClientSide || firstPass.replacedByLoopGuard
      );

      // Seamless Auto-Continuation ONLY when genuinely cut off mid-sentence (never after a repetition loop!)
      if (
        !stoppedForRepetition &&
        fullText.length >= 90 &&
        !isCompleteSentence(fullText) &&
        !(signal && signal.aborted)
      ) {
        try {
          // Trim any dangling broken half-word back to the last space before continuing
          const lastCompleteEnd = Math.max(
            fullText.lastIndexOf('।'),
            fullText.lastIndexOf('?'),
            fullText.lastIndexOf('!')
          );
          const lastSpace = fullText.lastIndexOf(' ');
          if (lastSpace > lastCompleteEnd && fullText.length - lastSpace <= 18) {
            fullText = fullText.slice(0, lastSpace).trimEnd();
          }

          let isFirstContToken = true;
          await streamCloudflarePass(
            activeAiUrl,
            {
              ...basePayload,
              mode: 'continue',
              partial_answer: fullText,
            },
            signal,
            (tok) => {
              if (isFirstContToken) {
                isFirstContToken = false;
                // ONLY check space on the very first token, and NEVER before combining marks (\p{M}) or punctuation!
                const needsSpace =
                  fullText &&
                  !/\s$/.test(fullText) &&
                  !/^[\s\p{M}।?!.,:;)\]”'"—–-]/u.test(tok);
                fullText += (needsSpace ? ' ' : '') + tok;
              } else {
                fullText += tok;
              }
              onChunk(tok);
            },
            onReplaceText
          );
        } catch (_) {}
      }

      if (stopBtn) stopBtn.remove();
      const finalCheck = cleanAndDeduplicateAnswer(fullText);
      const cleaned = trimToLastCompleteSentence(finalCheck.text);
      if (cleaned && isCompleteSentence(cleaned)) {
        fullText = cleaned;
        flushRender(true);
        if (statusSpan) statusSpan.textContent = '✓ দলিলভিত্তিক বিস্তারিত বিশ্লেষণ';
        applyGeneratedAnswerToCard(answerCard, data, cleaned);
        if ((mode === 'grounded' && data.primary_key) || wasUpgradedGrounded) {
          putCachedGroundedAnswer(
            question,
            data.primary_key,
            cleaned,
            receivedExtSources,
            wasUpgradedGrounded,
            historySnapshot
          );
        }
        return;
      }

      targetEl.innerHTML = fallbackHtml;
    } catch (err) {
      if (stopBtn) stopBtn.remove();
      if (loopStoppedClientSide || (err && err.name === 'AbortError' && fullText.trim().length >= 100)) {
        const cleanPartial = cleanAndDeduplicateAnswer(fullText).text;
        const partialDone = trimToLastCompleteSentence(cleanPartial);
        if (partialDone.length >= 80) {
          const finalTxt = isCompleteSentence(partialDone) ? partialDone : partialDone + '।';
          if (streamBody) streamBody.innerHTML = formatRichText(finalTxt);
          if (statusSpan) statusSpan.textContent = '✓ দলিলভিত্তিক বিস্তারিত বিশ্লেষণ';
          applyGeneratedAnswerToCard(answerCard, data, finalTxt);
          if (
            loopStoppedClientSide &&
            ((mode === 'grounded' && data.primary_key) || wasUpgradedGrounded) &&
            isCompleteSentence(finalTxt)
          ) {
            putCachedGroundedAnswer(
              question,
              data.primary_key,
              finalTxt,
              receivedExtSources,
              wasUpgradedGrounded,
              historySnapshot
            );
          }
          return;
        }
      }
      if (mode === 'not_found_islamic') {
        const recovered = await tryBrowserDirectQuranFallback(
          question,
          data,
          targetEl,
          answerCard,
          applyExternalMetaToCard
        );
        if (recovered) return;
        reportUnansweredQuestionClient(question);
      }
      targetEl.innerHTML = fallbackHtml;
    } finally {
      if (activeStreamAbort === abortCtrl) {
        activeStreamAbort = null;
      }
      if (autoSpeak && !(abortCtrl && abortCtrl.signal.aborted && !loopStoppedClientSide)) {
        autoSpeakCardAnswer(answerCard);
      }
    }
  }

  function renderAnswerCard(data) {
    const card = document.createElement('article');
    card.className = 'msg-ai-card';

    let statusBadgeHtml = '';
    if (data.status === 'not_found') {
      statusBadgeHtml = `<span class="badge-notfound">⚠ সরাসরি উত্তর পাওয়া যায়নি</span>`;
    } else if (data.status === 'offline') {
      statusBadgeHtml = `<span class="badge-notfound">⚠ নেটওয়ার্ক ছাড়া অবস্থান</span>`;
    } else if (data.status === 'conversational') {
      statusBadgeHtml = `<span class="badge-verified">✓ DAWAH X AI</span>`;
    } else {
      statusBadgeHtml = `<span class="badge-verified">✓ DAWAH X যাচাইকৃত দলিলভিত্তিক উত্তর</span>`;
    }

    const srcBadgeHtml = data.primary_source_name
      ? `<span class="badge-source">${escHtml(data.primary_source_name)}</span>`
      : '';

    if (data.ai_generated) {
      const cleanedSaved = trimToLastCompleteSentence(cleanAndDeduplicateAnswer(data.ai_generated).text);
      data.ai_generated = cleanedSaved.length >= 60 ? cleanedSaved : '';
    }

    const hasSavedExt = Array.isArray(data.external_sources) && data.external_sources.length > 0;
    const savedSrcLabel = hasSavedExt
      ? data.sources && data.sources.length > 0
        ? 'DAWAH X · Quran.com · HadithBD'
        : 'Quran.com · HadithBD'
      : 'DAWAH X দলিলভিত্তিক';

    const rawExplanationHtml = (data.explanation_paragraphs || [])
      .map((p) => `<p>${formatRichText(p)}</p>`)
      .join('');

    // ===== v23.1 Contextual Citations (প্রসঙ্গ উদ্ধৃতি) =====
    // Build inline [১][২] markers in the answer and a citation strip showing
    // the exact source + short context quote behind each claim.
    const citationSources = (data.sources || []).slice(0, 4).map((s, i) => ({
      n: i + 1,
      title: s.title || s.clean_title || `উৎস ${i + 1}`,
      sourceName: s.source_name || s.source_site || 'DAWAH X',
      url: s.dawahx_url || s.url || s.share_url || '',
      excerpt: s.excerpt || s.full_text || '',
    }));
    const hasCitations = citationSources.length > 0;
    // Inline-cite: mark the first N source titles inside the direct answer so
    // each claim visibly points to its source.
    const citeInline = (text) => {
      if (!hasCitations || !text) return text;
      let out = String(text);
      citationSources.forEach((c) => {
        if (!c.title) return;
        const re = new RegExp(`(\\b${c.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b)`, 'u');
        if (re.test(out) && !out.includes(`[${c.n}]`)) {
          out = out.replace(re, `$1 [${c.n}]`);
        }
      });
      return out;
    };
    const citationStripHtml = hasCitations
      ? `
        <div class="citation-strip">
          <div class="citation-head">📜 প্রসঙ্গ উদ্ধৃতি — উত্তরের প্রতিটি দাবির মূল উৎস</div>
          <ol class="citation-list">
            ${citationSources
              .map(
                (c) => `
              <li>
                <span class="cite-num">[${c.n}]</span>
                <div class="cite-body">
                  <a href="${escHtml(c.url)}" target="_blank" rel="noopener noreferrer" class="cite-link">${escHtml(c.sourceName)}: ${escHtml(c.title)} ↗</a>
                  ${
                    c.excerpt
                      ? `<p class="cite-excerpt">“${escHtml(String(c.excerpt).slice(0, 160))}${String(c.excerpt).length > 160 ? '…' : ''}”</p>`
                      : ''
                  }
                </div>
              </li>`
              )
              .join('')}
          </ol>
        </div>`
      : '';

    const explanationHtml = data.ai_generated
      ? data.is_chat || data.status === 'conversational' || data.status === 'not_found' || data.status === 'offline'
        ? `<div class="ai-stream-body">${formatRichText(data.ai_generated)}</div>`
        : `<div class="ai-stream-box"><div class="ai-stream-head"><span>✓ দলিলভিত্তিক বিস্তারিত বিশ্লেষণ</span><small>${escHtml(savedSrcLabel)}</small></div><div class="ai-stream-body">${formatRichText(data.ai_generated)}</div></div>` +
          (rawExplanationHtml
            ? `<details class="verbatim-details"><summary>📜 মূল ফতোয়ার হুবহু অংশ দেখুন</summary>${rawExplanationHtml}</details>`
            : '')
      : rawExplanationHtml;

    // Dalil / Quran & Hadith Evidences
    let dalilHtml = '';
    if (data.evidences && data.evidences.length > 0) {
      const items = data.evidences
        .map(
          (ev) => `
          <li class="dalil-item">
            <div>${formatRichText(ev.text)}</div>
            <div class="dalil-item-head">
              <small>সূত্র: <a href="${escHtml(ev.dawahx_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--gold)">${escHtml(ev.source_name)} ↗</a></small>
              <button type="button" class="dalil-copy-btn" data-copy-answer="${escHtml(ev.text + ' — ' + ev.source_name)}">📋 কপি</button>
            </div>
          </li>`
        )
        .join('');
      dalilHtml = `
        <div class="dalil-box">
          <div class="dalil-title">📖 কুরআন ও সহীহ হাদীসের উদ্ধৃত দলিল</div>
          <ul class="dalil-list">${items}</ul>
        </div>`;
    }

    // Cited DAWAH X Reference Cards
    let sourcesHtml = '';
    if (data.sources && data.sources.length > 0) {
      const sCards = data.sources
        .map((s) => {
          const metaParts = [s.source_name];
          if (s.category && s.category !== s.source_name) metaParts.push(s.category);
          if (s.author) metaParts.push('লেখক: ' + s.author);
          if (s.pub_date) metaParts.push(s.pub_date);

          const isHexArticleKey = /^[0-9a-f]{14}$/i.test(String(s.key || ''));
          let inlineReadBtn = '';
          if (isHexArticleKey) {
            inlineReadBtn = `<button type="button" class="src-action-btn" data-read-key="${escHtml(s.key)}">📄 সম্পূর্ণ লেখা পড়ুন</button>`;
          } else if (s.full_text && String(s.full_text).length > 30) {
            const dxInlineId = 'ext_' + (++extSourceSeq);
            extSourceRegistry.set(dxInlineId, {
              source_site: 'DAWAH X',
              source_name: s.source_name || 'DAWAH X',
              title: s.title || s.clean_title,
              url: s.dawahx_url,
              audio_url: s.audio_url || '',
              excerpt: s.excerpt || '',
              full_text: s.full_text,
            });
            inlineReadBtn = `<button type="button" class="src-action-btn" data-read-ext-id="${dxInlineId}">📄 এখানেই পড়ুন</button>`;
          }

          const validAudio =
            s.audio_url && /^https:\/\/verses\.quran\.(?:com|foundation)\//i.test(String(s.audio_url))
              ? String(s.audio_url)
              : '';
          const audioBtn = validAudio
            ? `<button type="button" class="src-action-btn" data-play-quran-audio="${escHtml(validAudio)}">🎧 তিলাওয়াত</button>`
            : '';

          const extLabel = s.doc_type === 'book' ? '📖 বইটি পড়ুন ↗' : 'মূল সাইটে দেখুন ↗';

          return `
            <div class="source-ref-card">
              <div class="src-top-row">
                <span class="src-rank-badge">#${toBnNum(s.rank)}</span>
                <div class="src-title-text">${escHtml(s.title)}</div>
              </div>
              <div class="src-submeta">
                <span>${escHtml(metaParts.join(' · '))}</span>
              </div>
              <div class="src-btn-row">
                ${inlineReadBtn}
                ${audioBtn}
                <a href="${escHtml(s.dawahx_url)}" target="_blank" rel="noopener noreferrer" class="src-action-btn gold-link">
                  ${extLabel}
                </a>
              </div>
            </div>`;
        })
        .join('');
      sourcesHtml = `
        <div class="sources-section">
          <div class="sec-heading">🔗 DAWAH X তথ্যসূত্র (${toBnNum(data.sources.length)}টি)</div>
          <div class="sources-grid ${data.sources.length >= 2 ? 'multi-src' : ''}">${sCards}</div>
        </div>`;
    }

    // Related DAWAH X Videos
    let videosHtml = '';
    if (data.videos && data.videos.length > 0) {
      const vCards = data.videos
        .map(
          (v) => `
          <button type="button" class="video-ref-card" data-play-video="${escHtml(v.video_id || '')}" data-video-title="${escHtml(v.title)}" style="text-align:left;cursor:pointer;width:100%;">
            <div class="vid-play-icon">▶</div>
            <div class="vid-info">
              <b>${escHtml(v.title)}</b>
              <small>${escHtml(v.channel_title || 'DAWAH X Video')}</small>
            </div>
          </button>`
        )
        .join('');
      videosHtml = `
        <div class="sources-section">
          <div class="sec-heading">🎬 প্রাসঙ্গিক ভিডিও আলোচনা</div>
          <div class="videos-grid">${vCards}</div>
        </div>`;
    }

    const extSourcesHtml = buildExternalSourcesHtml(data.external_sources);

    // Conversational / Tool Bubble Mode
    if (
      data.is_chat ||
      data.status === 'conversational' ||
      data.status === 'not_found' ||
      data.status === 'offline' ||
      data.status === 'grounded_external'
    ) {
      const wrap = document.createElement('article');
      wrap.className = 'msg-ai-chat';
      wrap._cardData = data;

      const quickChips = (data.follow_ups || [])
        .map((fq) => `<button type="button" class="followup-chip" data-q="${escHtml(fq)}">${escHtml(fq)}</button>`)
        .join('');
      const quickHtml = quickChips ? `<div class="chat-quick-replies">${quickChips}</div>` : '';

      const notFoundAction =
        data.status === 'not_found'
          ? `<div data-notfound-action="1" style="margin-top:6px;"><a href="${escHtml(data.ask_team_url || 'https://ebrahim-ead.github.io/DAWAH-X/ask.html')}" target="_blank" rel="noopener noreferrer" class="src-action-btn gold-link">✉ শরঈ প্রশ্ন হলে DAWAH X টিমে পাঠান ↗</a></div>`
          : '';

      // v23.1 Auto-response rephrase chips for unanswered questions
      const rephraseChips =
        data.status === 'not_found' && Array.isArray(data.rephrase_suggestions) && data.rephrase_suggestions.length
          ? `<div class="rephrase-suggestions">
              <div class="rephrase-label">🔄 প্রশ্নটি একটু ভিন্নভাবে আবার চেষ্টা করুন:</div>
              <div class="rephrase-chips">${data.rephrase_suggestions
                .map((rs) => `<button type="button" class="followup-chip rephrase-chip" data-q="${escHtml(rs)}" title="এই প্রস্তাব দিয়ে আবার খুঁজুন">${escHtml(rs)}</button>`)
                .join('')}</div>
            </div>`
          : '';

      const ttsChatPayload = data.ai_generated || [data.direct_answer, ...(data.explanation_paragraphs || [])].join(' ');
      const showShareOnBubble =
        Boolean(data.query) &&
        (data.status === 'grounded_external' ||
          (Array.isArray(data.external_sources) && data.external_sources.length > 0) ||
          (Array.isArray(data.sources) && data.sources.length > 0));
      const bubbleShareBtns = showShareOnBubble
        ? `<button type="button" class="mini-btn src-action-btn wa-share-btn" style="padding:3px 9px;font-size:12px;" data-whatsapp-share="${escHtml(data.query)}">📲 WhatsApp</button>` +
          `<button type="button" class="mini-btn" style="padding:3px 9px;font-size:12px;" data-share-q="${escHtml(data.query)}">🔗 শেয়ার</button>`
        : '';
      wrap.innerHTML = `
        <div class="ai-avatar-dot" title="DAWAH X AI">
          <img src="logo-icon.webp" alt="DX" />
        </div>
        <div class="ai-chat-bubble">
          <div data-llm-slot>
            ${data.ai_generated ? explanationHtml : `<p>${formatRichText(citeInline(data.direct_answer))}</p>${explanationHtml}`}
          </div>
          ${citationStripHtml}
          ${dalilHtml}
          ${sourcesHtml}
          <div data-ext-sources-slot>${extSourcesHtml}</div>
          ${videosHtml}
          ${notFoundAction}
          ${rephraseChips}
          ${quickHtml}
          <div class="chat-bubble-tools">
            <button type="button" class="mini-btn" style="padding:3px 9px;font-size:12px;" data-speak-text="${escHtml(ttsChatPayload)}">🔊 শুনুন</button>
            <button type="button" class="mini-btn" style="padding:3px 9px;font-size:12px;" data-regenerate-card="1">🔄 পুনরায়</button>
            ${bubbleShareBtns}
          </div>
        </div>
      `;
      return wrap;
    }

    let scenarioHtml = '';
    if (data.reader_scenario && data.reader_scenario.length > 180 && data.reader_scenario !== data.headline) {
      scenarioHtml = `
        <details class="scenario-details">
          <summary>📋 মূল প্রশ্ন ও প্রেক্ষাপট দেখুন</summary>
          <p>${escHtml(data.reader_scenario)}</p>
        </details>`;
    }

    let seriesHtml = '';
    if (data.series_info && Array.isArray(data.series_info.parts) && data.series_info.parts.length > 1) {
      const partBtns = data.series_info.parts
        .map(
          (pt) => `
          <button type="button" class="series-part-btn ${pt.is_current ? 'current' : ''}" data-read-key="${escHtml(pt.key)}">
            পর্ব ${toBnNum(pt.part_no)}${pt.is_current ? ' (বর্তমান)' : ''}
          </button>`
        )
        .join('');
      seriesHtml = `
        <div class="series-box">
          <div class="sec-heading" style="color:var(--gold-bright);margin:0;">📚 ধারাবাহিক সিরিজ: ${escHtml(data.series_info.title)}</div>
          <div class="series-parts-row">${partBtns}</div>
        </div>`;
    }

    const topicChips = (data.follow_ups || [])
      .slice(0, 4)
      .map((fq) => `<button type="button" class="followup-chip" data-q="${escHtml(fq)}">↳ ${escHtml(fq)}</button>`)
      .join('');
    const followUpHtml = topicChips
      ? `
        <div class="sources-section">
          <div class="sec-heading">💡 প্রাসঙ্গিক অন্যান্য প্রশ্ন</div>
          <div class="followup-wrap">${topicChips}</div>
        </div>`
      : '';

    const plainCopyText = [
      `প্রশ্ন: ${data.query}`,
      `উত্তর (${data.primary_source_name || 'DAWAH X'}): ${data.ai_generated || data.direct_answer}`,
      ...(data.ai_generated ? [] : data.explanation_paragraphs || []),
      data.primary_url ? `সূত্র: ${data.primary_url}` : `ওয়েবসাইট: https://ebrahim-ead.github.io/DAWAH-X/`,
    ].join('\n\n');

    card._cardData = data;
    const ttsFullText = [data.headline, data.ai_generated || data.direct_answer, ...(data.ai_generated ? [] : data.explanation_paragraphs || [])].join('। ');
    const bmKey = data.primary_key || data.sources?.[0]?.key || '';
    const isBookmarked = bmKey && loadStoredJson(BOOKMARKS_KEY, []).some((b) => b.key === bmKey);
    const bookmarkBtnHtml = bmKey
      ? `<button type="button" class="mini-btn ${isBookmarked ? 'bookmarked' : ''}" data-bookmark-key="${escHtml(bmKey)}" data-bookmark-title="${escHtml(data.headline || data.query || 'সংরক্ষিত উত্তর')}">${isBookmarked ? '✓ সংরক্ষিত' : '🔖 সংরক্ষণ'}</button>`
      : '';

    card.innerHTML = `
      <div class="ai-meta-top">
        ${statusBadgeHtml}
        ${srcBadgeHtml}
      </div>
      <h3 class="ai-headline">${escHtml(data.headline)}</h3>
      ${scenarioHtml}
      <div class="ai-direct-verdict">
        <strong class="verdict-lbl">মূল সিদ্ধান্ত:</strong>
        <span>${formatRichText(citeInline(data.direct_answer))}</span>
      </div>
      <div class="ai-explanation" data-llm-slot>${explanationHtml}</div>
      ${citationStripHtml}
      ${seriesHtml}
      ${dalilHtml}
      ${sourcesHtml}
      <div data-ext-sources-slot>${extSourcesHtml}</div>
      ${videosHtml}
      ${followUpHtml}
      <div class="card-actions-bar">
        <button type="button" class="mini-btn" data-speak-text="${escHtml(ttsFullText)}">🔊 শুনুন</button>
        ${bookmarkBtnHtml}
        <button type="button" class="mini-btn" data-copy-answer="${escHtml(plainCopyText)}">📋 কপি</button>
        <button type="button" class="mini-btn" data-regenerate-card="1">🔄 পুনরায়</button>
        <button type="button" class="mini-btn src-action-btn wa-share-btn" data-whatsapp-share="${escHtml(data.query || data.headline || '')}">📲 WhatsApp</button>
        <button type="button" class="mini-btn" data-share-q="${escHtml(data.query || data.headline || '')}">🔗 শেয়ার</button>
      </div>
    `;

    return card;
  }

  async function submitQuestion(question, opts = {}) {
    if (isAsking) return;
    // v24.6 — Voice is opt-in only: never auto-play. User must click "শুনুন" explicitly.
    const autoSpeakReply = false;
    abortActiveStream();
    stopSpeech();
    isAsking = true;
    sendBtn.disabled = true;
    welcomeHero.style.display = 'none';

    const userBubble = document.createElement('div');
    userBubble.className = 'msg-user';
    userBubble.textContent = question;
    chatContainer.appendChild(userBubble);

    const loader = document.createElement('div');
    loader.className = 'thinking-card';
    loader.innerHTML = `<div class="spinner"></div><span>উত্তর খোঁজা হচ্ছে...</span>`;
    chatContainer.appendChild(loader);
    chatScroll.scrollTop = chatScroll.scrollHeight;

    const historySnapshot = chatHistory.slice(-10);

    try {
      let data = null;
      if (backendAvailable === true) {
        try {
          const res = await fetch('api/ask', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question,
              source_filter: activeFilter,
              top_k: 5,
              history: historySnapshot,
            }),
          });
          if (res.ok) data = await res.json();
        } catch (_) {}
      }
      if (!data && window.DawahXBrowserAI) {
        data = await window.DawahXBrowserAI.ask(question, activeFilter, 5, historySnapshot);
      }
      if (!data) throw new Error('No AI response');

      if (data.headline) {
        document.title = `${data.headline.slice(0, 62)} — DAWAH X AI`;
      } else {
        document.title = `${question.slice(0, 52)} — DAWAH X AI`;
      }

      chatHistory.push({ role: 'user', text: question });
      chatHistory.push({
        role: 'assistant',
        text: data.direct_answer || '',
        primary_title: data.headline || '',
        quiz_id: typeof data.quiz_id === 'number' ? data.quiz_id : undefined,
        extra_body: data.extra_body || '',
        evidences: data.evidences || [],
        sources: data.sources || [],
        videos: data.videos || [],
      });
      if (chatHistory.length > 16) chatHistory = chatHistory.slice(-16);
      currentSessionTurns.push({ question, data });
      persistCurrentSession();

      loader.remove();
      const answerCard = renderAnswerCard(data);
      chatContainer.appendChild(answerCard);
      answerCard.scrollIntoView({ behavior: 'smooth', block: 'start' });

      const slot = answerCard.querySelector('[data-llm-slot]');
      maybeEnhanceWithBrowserLLM(question, data, slot, answerCard, historySnapshot, false, autoSpeakReply);
    } catch (_) {
      loader.remove();
      const errCard = document.createElement('div');
      errCard.className = 'msg-ai-card';
      errCard.innerHTML = `<p style="color:#f87171;">দুঃখিত, তথ্যভাণ্ডারের সাথে সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।</p>`;
      chatContainer.appendChild(errCard);
    } finally {
      isAsking = false;
      sendBtn.disabled = false;
    }
  }

  // Inline Slide-Over Reader for Quran.com & HadithBD Verified Sources
  function openExternalSourceReader(extId) {
    const item = extSourceRegistry.get(extId);
    if (!item || !readerDrawer) return;
    stopSpeech();
    readerDrawer.classList.add('open');
    backdrop?.classList.add('open');

    const brandLbl = readerDrawer.querySelector('.drawer-brand-lbl');
    if (brandLbl) {
      const siteTag = String(item.source_site || item.url || '').toLowerCase();
      brandLbl.textContent = siteTag.includes('dawah')
        ? 'DAWAH X — মূল গ্রন্থ ও দলিল'
        : siteTag.includes('quran')
          ? 'Quran.com — মূল আয়াত ও তাফসীর'
          : 'HadithBD — মূল হাদীস ও দলিল';
    }

    const titleEl = document.getElementById('drawerTitle');
    const metaEl = document.getElementById('drawerMeta');
    const contentEl = document.getElementById('drawerContent');
    const extUrlEl = document.getElementById('drawerExternalUrl');
    const rSearchInput = document.getElementById('readerSearchInput');
    const rMatchBadge = document.getElementById('readerMatchBadge');
    const rReadTime = document.getElementById('readerReadTimeBadge');

    if (rSearchInput) rSearchInput.value = '';
    if (rMatchBadge) rMatchBadge.style.display = 'none';

    activeReaderDoc = {
      title: item.title || item.source_name,
      source_name: item.source_name || item.source_site,
      dawahx_url: item.url,
      share_url: item.url,
    };

    if (titleEl) titleEl.textContent = item.title || item.source_name;
    if (metaEl) metaEl.textContent = item.source_name || item.source_site || '';
    if (extUrlEl) extUrlEl.href = item.url || '#';

    const audioBanner =
      item.audio_url && /^https:\/\/verses\.quran\.(?:com|foundation)\//i.test(String(item.audio_url))
        ? `<div style="margin-bottom:14px;"><button type="button" class="src-action-btn gold-link" data-play-quran-audio="${escHtml(item.audio_url)}">🎧 কুরআন তিলাওয়াত শুনুন (Mishary Alafasy)</button></div>`
        : '';

    const rawBody = String(item.full_text || item.excerpt || '').trim();
    const formattedHtml = `${audioBanner}<div style="line-height:1.9;">${formatRichText(rawBody)}</div>`;
    activeReaderBaseHtml = formattedHtml;
    if (contentEl) contentEl.innerHTML = formattedHtml;

    const wordCount = rawBody.split(/\s+/).filter(Boolean).length;
    const mins = Math.max(1, Math.round(wordCount / 160));
    if (rReadTime) rReadTime.textContent = `⏱ ~${toBnNum(mins)} মিনিট পাঠ`;
  }

  // Inline Full-Article Reader Drawer
  async function openInlineReader(key) {
    if (!key || !readerDrawer) return;
    stopSpeech();
    readerDrawer.classList.add('open');
    backdrop?.classList.add('open');
    const brandLbl = readerDrawer.querySelector('.drawer-brand-lbl');
    if (brandLbl) brandLbl.textContent = 'DAWAH X — মূল লেখা';
    const titleEl = document.getElementById('drawerTitle');
    const metaEl = document.getElementById('drawerMeta');
    const contentEl = document.getElementById('drawerContent');
    const extUrlEl = document.getElementById('drawerExternalUrl');
    const rSearchInput = document.getElementById('readerSearchInput');
    const rMatchBadge = document.getElementById('readerMatchBadge');
    const rReadTime = document.getElementById('readerReadTimeBadge');

    activeReaderDoc = null;
    activeReaderBaseHtml = '';
    if (rSearchInput) rSearchInput.value = '';
    if (rMatchBadge) rMatchBadge.style.display = 'none';
    if (rReadTime) rReadTime.textContent = '';

    titleEl.textContent = 'মূল লেখা লোড হচ্ছে...';
    metaEl.textContent = '';
    contentEl.innerHTML = '<div class="spinner"></div>';
    extUrlEl.href = `https://ebrahim-ead.github.io/DAWAH-X/read.html?k=${encodeURIComponent(key)}`;

    const renderOfflineBookmarkSnap = () => {
      const bmList = loadStoredJson(BOOKMARKS_KEY, []);
      const foundBm = bmList.find((b) => b && b.key === key && b.offlineSnap);
      if (!foundBm || !foundBm.offlineSnap) return false;
      const snap = foundBm.offlineSnap;
      activeReaderDoc = {
        title: snap.headline || foundBm.title,
        source_name: snap.source_name || 'DAWAH X',
        dawahx_url: snap.url || `https://ebrahim-ead.github.io/DAWAH-X/`,
        share_url: snap.url || location.href,
      };
      titleEl.textContent = snap.headline || foundBm.title;
      metaEl.textContent = `${snap.source_name || 'DAWAH X'} · অফলাইনে সংরক্ষিত`;
      if (snap.url) extUrlEl.href = snap.url;
      const evHtml =
        Array.isArray(snap.evidences) && snap.evidences.length
          ? `<div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--line);"><strong>📖 দলিলসমূহ:</strong><ul>${snap.evidences
              .map((ev) => `<li>${formatRichText(ev.text)} <small>(${escHtml(ev.source_name || '')})</small></li>`)
              .join('')}</ul></div>`
          : '';
      const formatted = `<div style="line-height:1.9;">${formatRichText(snap.body || '')}</div>${evHtml}`;
      activeReaderBaseHtml = formatted;
      contentEl.innerHTML = formatted;
      const mins = Math.max(1, Math.round(String(snap.body || '').split(/\s+/).length / 165));
      if (rReadTime) rReadTime.textContent = `⏱ ~${toBnNum(mins)} মিনিট পাঠ`;
      return true;
    };

    if (!/^[0-9a-f]{14}$/i.test(String(key || '')) && renderOfflineBookmarkSnap()) {
      return;
    }

    try {
      let doc = null;
      if (backendAvailable === true) {
        try {
          const res = await fetch(`api/document/${encodeURIComponent(key)}`);
          if (res.ok) doc = await res.json();
        } catch (_) {}
      }
      if (!doc && window.DawahXBrowserAI) {
        doc = await window.DawahXBrowserAI.getDocument(key);
      }
      if (!doc) throw new Error('Not found');

      activeReaderDoc = doc;
      titleEl.textContent = doc.title;
      const parts = [doc.source_name];
      if (doc.category && doc.category !== doc.source_name) parts.push(doc.category);
      if (doc.author) parts.push('লেখক: ' + doc.author);
      if (doc.pub_date) parts.push(doc.pub_date);
      metaEl.textContent = parts.join(' · ');
      extUrlEl.href = doc.dawahx_url;

      const cleanHtml = String(doc.raw_html || '')
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/\son\w+\s*=\s*["'][^"']*["']/gi, '');
      activeReaderBaseHtml = cleanHtml;
      contentEl.innerHTML = cleanHtml;

      const wordCount = (contentEl.textContent || '').trim().split(/\s+/).filter(Boolean).length;
      const mins = Math.max(1, Math.round(wordCount / 185));
      if (rReadTime) rReadTime.textContent = `⏱ ~${toBnNum(mins)} মিনিট পাঠ`;
    } catch (_) {
      if (renderOfflineBookmarkSnap()) return;
      titleEl.textContent = 'লেখাটি লোড করা যায়নি';
      contentEl.innerHTML = `<p>সরাসরি পড়তে <a href="https://ebrahim-ead.github.io/DAWAH-X/read.html?k=${encodeURIComponent(key)}" target="_blank">DAWAH X সাইটে যান ↗</a></p>`;
    }
  }

  // Reader Drawer Search Highlighter & Audio / Font / Link Controls
  document.getElementById('readerSearchInput')?.addEventListener('input', (e) => {
    const contentEl = document.getElementById('drawerContent');
    const badgeEl = document.getElementById('readerMatchBadge');
    if (!contentEl || !activeReaderBaseHtml) return;
    const term = String(e.target.value || '').trim();
    contentEl.innerHTML = activeReaderBaseHtml;
    if (term.length < 2) {
      if (badgeEl) badgeEl.style.display = 'none';
      return;
    }
    const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(${escapedTerm})`, 'giu');
    let matchCount = 0;
    const walker = document.createTreeWalker(contentEl, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    for (const tn of textNodes) {
      const val = tn.nodeValue || '';
      if (!re.test(val)) continue;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      let m;
      while ((m = re.exec(val)) !== null) {
        if (m.index > lastIdx) frag.appendChild(document.createTextNode(val.slice(lastIdx, m.index)));
        const mark = document.createElement('mark');
        mark.className = 'reader-hl';
        mark.textContent = m[1];
        frag.appendChild(mark);
        matchCount++;
        lastIdx = m.index + m[1].length;
      }
      if (lastIdx < val.length) frag.appendChild(document.createTextNode(val.slice(lastIdx)));
      tn.parentNode.replaceChild(frag, tn);
    }
    if (badgeEl) {
      badgeEl.style.display = 'inline-flex';
      badgeEl.textContent = matchCount > 0 ? `${toBnNum(matchCount)}টি মিল` : '০টি মিল';
    }
    const firstMark = contentEl.querySelector('mark.reader-hl');
    if (firstMark) firstMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  document.getElementById('drawerSpeakBtn')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const contentEl = document.getElementById('drawerContent');
    const titleTxt = document.getElementById('drawerTitle')?.textContent || '';
    const bodyTxt = contentEl?.textContent || '';
    if (!bodyTxt.trim()) return;
    toggleSpeakText(`${titleTxt}। ${bodyTxt}`, btn);
  });

  document.getElementById('drawerCopyLinkBtn')?.addEventListener('click', () => {
    const url = activeReaderDoc?.share_url || activeReaderDoc?.dawahx_url || document.getElementById('drawerExternalUrl')?.href;
    if (!url) return;
    navigator.clipboard.writeText(url).then(() => showToast('✓ লেখার লিংক কপি হয়েছে!'));
  });

  const fontSizeBtn = document.getElementById('fontSizeBtn');
  document.getElementById('drawerFontBtn')?.addEventListener('click', () => {
    fontSizeBtn?.click();
    showToast('✓ লেখার আকার পরিবর্তন হয়েছে');
  });

  const drawerBodyEl = document.getElementById('drawerBody');
  const readerProgressEl = document.getElementById('readerProgressBar');
  drawerBodyEl?.addEventListener('scroll', () => {
    if (!readerProgressEl) return;
    const maxScroll = drawerBodyEl.scrollHeight - drawerBodyEl.clientHeight;
    const pct = maxScroll > 10 ? Math.min(100, Math.round((drawerBodyEl.scrollTop / maxScroll) * 100)) : 100;
    readerProgressEl.style.width = pct + '%';
  });

  // ===== Dual-Engine Voice Speech-to-Text (Browser SpeechRecognition + Cloudflare Workers AI Whisper) =====
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canMediaRecord = Boolean(
    navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof window.MediaRecorder !== 'undefined'
  );

  if (voiceBtn && (SpeechRec || canMediaRecord)) {
    const DEFAULT_PLACEHOLDER =
      questionInput?.getAttribute('placeholder') || 'আপনার ইসলামিক প্রশ্ন বা বার্তা লিখুন...';
    let voiceState = 'idle'; // 'idle' | 'recording_web' | 'recording_whisper' | 'transcribing'
    let preferCloudStt = !SpeechRec;
    let activeRecInstance = null;
    let activeMediaRecorder = null;
    let activeMediaStream = null;
    let activeAudioCtx = null;
    let silenceRafId = 0;
    let maxRecordTimer = null;

    function setVoiceUiState(state) {
      voiceState = state;
      voiceBtn.classList.toggle('recording', state === 'recording_web' || state === 'recording_whisper');
      voiceBtn.classList.toggle('transcribing', state === 'transcribing');
      askForm?.classList.toggle('voice-listening', state === 'recording_web' || state === 'recording_whisper');

      if (state === 'recording_web' || state === 'recording_whisper') {
        voiceBtn.textContent = '⏹';
        voiceBtn.title = 'বলা শেষ হলে থামাতে চাপুন';
        if (questionInput) {
          questionInput.setAttribute('placeholder', '🎙 শুনছি... বাংলায় আপনার প্রশ্ন বলুন (থামাতে ⏹ চাপুন)');
        }
      } else if (state === 'transcribing') {
        voiceBtn.textContent = '⏳';
        voiceBtn.title = 'কণ্ঠ থেকে বাংলায় লেখা হচ্ছে...';
        if (questionInput) {
          questionInput.setAttribute('placeholder', '⏳ কণ্ঠ থেকে বাংলায় রূপান্তর হচ্ছে...');
        }
      } else {
        voiceBtn.textContent = '🎙';
        voiceBtn.title = 'কণ্ঠে বলুন (বাংলা)';
        if (questionInput) {
          questionInput.setAttribute('placeholder', DEFAULT_PLACEHOLDER);
        }
      }
    }

    function commitVoiceTranscript(baseText, newText) {
      const cleaned = repairSpacedBengaliMarks(String(newText || '')).replace(/\s+/g, ' ').trim();
      if (!cleaned || !questionInput) return false;
      questionInput.value = baseText ? `${baseText} ${cleaned}`.trim() : cleaned;
      questionInput.dispatchEvent(new Event('input'));
      questionInput.focus();
      return true;
    }

    function cleanupWhisperMedia() {
      if (silenceRafId) {
        cancelAnimationFrame(silenceRafId);
        silenceRafId = 0;
      }
      if (maxRecordTimer) {
        clearTimeout(maxRecordTimer);
        maxRecordTimer = null;
      }
      if (activeAudioCtx) {
        try {
          activeAudioCtx.close();
        } catch (_) {}
        activeAudioCtx = null;
      }
      if (activeMediaStream) {
        try {
          activeMediaStream.getTracks().forEach((t) => t.stop());
        } catch (_) {}
        activeMediaStream = null;
      }
      activeMediaRecorder = null;
    }

    function blobToDataUrl(blob) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('read_failed'));
        reader.readAsDataURL(blob);
      });
    }

    async function sendAudioToWhisperStt(blob, mimeType, baseText) {
      setVoiceUiState('transcribing');
      try {
        const dataUrl = await blobToDataUrl(blob);
        const bases = getVoiceApiBases();
        let lastError = null;

        for (const base of bases) {
          const sttUrl = base ? `${base}/api/stt` : 'api/stt';
          const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer = ctrl ? setTimeout(() => ctrl.abort(), 18000) : null;
          try {
            const res = await fetch(sttUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audio: dataUrl,
                mimeType: mimeType || blob.type || 'audio/webm',
                language: 'bn',
              }),
              signal: ctrl ? ctrl.signal : undefined,
            });
            if (timer) clearTimeout(timer);
            if (!res.ok) continue;
            const ctype = (res.headers.get('content-type') || '').toLowerCase();
            if (!ctype.includes('application/json')) continue;
            const data = await res.json();
            if (data && data.ok) {
              setVoiceUiState('idle');
              if (data.text && commitVoiceTranscript(baseText, data.text)) {
                const spokenFinal = (questionInput?.value || '').trim();
                if (!baseText && spokenFinal.length >= 2 && !isAsking) {
                  showToast('🎙 প্রশ্ন পাঠানো হচ্ছে ও উত্তর পড়ে শোনানো হবে...');
                  questionInput.value = '';
                  questionInput.style.height = 'auto';
                  submitQuestion(spokenFinal, { fromVoice: true });
                } else {
                  showToast('✓ কণ্ঠ থেকে বাংলায় লেখা হয়েছে');
                }
              } else {
                showToast('কোনো কথা শোনা যায়নি — মাইক্রোফোনের কাছে স্পষ্টভাবে বলুন');
              }
              return;
            }
          } catch (err) {
            if (timer) clearTimeout(timer);
            lastError = err;
          }
        }

        setVoiceUiState('idle');
        showToast(
          lastError
            ? 'কণ্ঠ রূপান্তর সার্ভারে সংযোগ করা যায়নি — ইন্টারনেট চেক করুন'
            : 'কণ্ঠ থেকে লেখা তৈরি করা যায়নি — আবার চেষ্টা করুন'
        );
      } catch (_) {
        setVoiceUiState('idle');
        showToast('কণ্ঠ রেকর্ডিং প্রক্রিয়া করা যায়নি');
      }
    }

    async function startCloudWhisperRecording() {
      if (!canMediaRecord) {
        setVoiceUiState('idle');
        showToast('দুঃখিত, এই ব্রাউজারে মাইক্রোফোন রেকর্ডিং সাপোর্ট নেই');
        return;
      }

      const baseText = (questionInput?.value || '').trim();
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (err) {
        setVoiceUiState('idle');
        const name = String(err?.name || '');
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
          showToast('⚠ ব্রাউজারের অ্যাড্রেস বার থেকে মাইক্রোফোন (Microphone) অনুমতি দিন');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          showToast('⚠ আপনার ডিভাইসে কোনো মাইক্রোফোন পাওয়া যায়নি');
        } else {
          showToast('⚠ মাইক্রোফোন চালু করা যায়নি — অনুমতি চেক করুন');
        }
        return;
      }

      activeMediaStream = stream;
      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      let chosenMime = '';
      if (typeof MediaRecorder.isTypeSupported === 'function') {
        chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      }

      const chunks = [];
      let recorder;
      try {
        recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
      } catch (_) {
        recorder = new MediaRecorder(stream);
      }
      activeMediaRecorder = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || chosenMime || 'audio/webm';
        cleanupWhisperMedia();
        const blob = new Blob(chunks, { type: finalMime });
        if (!blob || blob.size < 350) {
          setVoiceUiState('idle');
          showToast('কোনো কথা রেকর্ড হয়নি — একটু স্পষ্টভাবে বলুন');
          return;
        }
        sendAudioToWhisperStt(blob, finalMime, baseText);
      };

      recorder.onerror = () => {
        cleanupWhisperMedia();
        setVoiceUiState('idle');
        showToast('রেকর্ডিং চলাকালে ত্রুটি হয়েছে');
      };

      setVoiceUiState('recording_whisper');
      showToast('🎙 শুনছি... বলা শেষে ⏹ চাপুন');
      recorder.start(250);

      // Automatic post-speech silence stop (1.85s quiet after speech detected) + 25s max cap
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const actx = new AudioCtx();
          activeAudioCtx = actx;
          const src = actx.createMediaStreamSource(stream);
          const analyser = actx.createAnalyser();
          analyser.fftSize = 512;
          src.connect(analyser);
          const buf = new Uint8Array(analyser.fftSize);
          let heardSpeech = false;
          let speechStartAt = 0;
          let quietSince = 0;
          const startedAt = performance.now();

          const monitorSilence = () => {
            if (voiceState !== 'recording_whisper' || !activeMediaRecorder) return;
            analyser.getByteTimeDomainData(buf);
            let sumSq = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i] - 128) / 128;
              sumSq += v * v;
            }
            const rms = Math.sqrt(sumSq / buf.length);
            const now = performance.now();

            if (rms > 0.028) {
              if (!heardSpeech) {
                heardSpeech = true;
                speechStartAt = now;
              }
              quietSince = 0;
            } else if (heardSpeech && now - speechStartAt > 750) {
              if (!quietSince) quietSince = now;
              else if (now - quietSince > 1850 && now - startedAt > 1600) {
                if (activeMediaRecorder && activeMediaRecorder.state === 'recording') {
                  activeMediaRecorder.stop();
                }
                return;
              }
            }
            silenceRafId = requestAnimationFrame(monitorSilence);
          };
          silenceRafId = requestAnimationFrame(monitorSilence);
        }
      } catch (_) {}

      maxRecordTimer = setTimeout(() => {
        if (activeMediaRecorder && activeMediaRecorder.state === 'recording') {
          activeMediaRecorder.stop();
        }
      }, 25000);
    }

    function startBrowserSpeechRecognition() {
      const baseText = (questionInput?.value || '').trim();
      const recognition = new SpeechRec();
      activeRecInstance = recognition;
      recognition.lang = 'bn-BD';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let gotAnyTranscript = false;
      let switchedToWhisper = false;

      recognition.onstart = () => {
        setVoiceUiState('recording_web');
        showToast('🎙 শুনছি... বাংলায় বলুন');
      };

      recognition.onresult = (event) => {
        let finalPart = '';
        let interimPart = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = event.results[i]?.[0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalPart += piece + ' ';
          } else {
            interimPart += piece;
          }
        }
        const combined = repairSpacedBengaliMarks(`${finalPart} ${interimPart}`).replace(/\s+/g, ' ').trim();
        if (combined && questionInput) {
          gotAnyTranscript = true;
          questionInput.value = baseText ? `${baseText} ${combined}`.trim() : combined;
          questionInput.dispatchEvent(new Event('input'));
          questionInput.focus();
        }
      };

      recognition.onerror = (event) => {
        const code = String(event?.error || '');
        activeRecInstance = null;

        // Brave / Chromium without Google Speech API / Firefox forks / blocked speech service -> seamlessly switch to Cloudflare Whisper!
        if (
          canMediaRecord &&
          (code === 'network' || code === 'service-not-allowed' || code === 'language-not-supported')
        ) {
          preferCloudStt = true;
          switchedToWhisper = true;
          try {
            recognition.abort();
          } catch (_) {}
          startCloudWhisperRecording();
          return;
        }

        setVoiceUiState('idle');
        if (code === 'not-allowed' || code === 'permission-denied') {
          showToast('⚠ ব্রাউজারের অ্যাড্রেস বার থেকে মাইক্রোফোন (Microphone) অনুমতি দিন');
        } else if (code === 'audio-capture') {
          showToast('⚠ আপনার ডিভাইসে কোনো মাইক্রোফোন পাওয়া যায়নি');
        } else if (code === 'no-speech') {
          showToast('কোনো কথা শোনা যায়নি — মাইক্রোফোনের কাছে আবার বলুন');
        } else if (code && code !== 'aborted') {
          if (canMediaRecord) {
            preferCloudStt = true;
            switchedToWhisper = true;
            startCloudWhisperRecording();
          } else {
            showToast('কণ্ঠ শনাক্ত করা যায়নি — আবার চেষ্টা করুন');
          }
        }
      };

      recognition.onend = () => {
        if (switchedToWhisper) return;
        activeRecInstance = null;
        if (voiceState === 'recording_web') {
          setVoiceUiState('idle');
          if (gotAnyTranscript) {
            const spokenFinal = (questionInput?.value || '').trim();
            if (!baseText && spokenFinal.length >= 2 && !isAsking) {
              showToast('🎙 প্রশ্ন পাঠানো হচ্ছে ও উত্তর পড়ে শোনানো হবে...');
              questionInput.value = '';
              questionInput.style.height = 'auto';
              submitQuestion(spokenFinal, { fromVoice: true });
            } else {
              showToast('✓ কণ্ঠ থেকে বাংলায় লেখা হয়েছে');
            }
          }
        }
      };

      try {
        setVoiceUiState('recording_web');
        recognition.start();
      } catch (_) {
        activeRecInstance = null;
        if (canMediaRecord) {
          preferCloudStt = true;
          startCloudWhisperRecording();
        } else {
          setVoiceUiState('idle');
          showToast('মাইক্রোফোন চালু করা যায়নি');
        }
      }
    }

    voiceBtn.addEventListener('click', () => {
      if (voiceState === 'transcribing') return;
      stopSpeech();
      unlockSharedAudioGesture();

      if (voiceState === 'recording_web') {
        if (activeRecInstance) {
          try {
            activeRecInstance.stop();
          } catch (_) {
            setVoiceUiState('idle');
          }
        } else {
          setVoiceUiState('idle');
        }
        return;
      }

      if (voiceState === 'recording_whisper') {
        if (activeMediaRecorder && activeMediaRecorder.state === 'recording') {
          try {
            activeMediaRecorder.stop();
          } catch (_) {
            cleanupWhisperMedia();
            setVoiceUiState('idle');
          }
        } else {
          cleanupWhisperMedia();
          setVoiceUiState('idle');
        }
        return;
      }

      if (!preferCloudStt && SpeechRec) {
        startBrowserSpeechRecognition();
      } else {
        startCloudWhisperRecording();
      }
    });
  } else if (voiceBtn) {
    voiceBtn.style.display = 'none';
  }

  // ===== 64-District Prayer, Sehri, Iftar, Tahajjud & Prohibited Times Modal =====
  const prayerCitySelect = document.getElementById('prayerCitySelect');
  const prayerAsrSelect = document.getElementById('prayerAsrSelect');
  const detectLocationBtn = document.getElementById('detectLocationBtn');

  function renderPrayerModalBody() {
    if (!window.DawahXBrowserAI || !prayerModal) return;
    if (prayerCitySelect && !prayerCitySelect.options.length && Array.isArray(window.DawahXBrowserAI.cities)) {
      prayerCitySelect.innerHTML = window.DawahXBrowserAI.cities
        .map((c) => `<option value="${escHtml(c.id)}">${escHtml(c.bn)} জেলা</option>`)
        .join('');
    }
    if (prayerCitySelect) prayerCitySelect.value = selectedCityId;
    if (prayerAsrSelect) prayerAsrSelect.value = selectedAsrMethod;

    const sched = window.DawahXBrowserAI.getPrayerTimes(selectedCityId, new Date(), selectedAsrMethod);
    const hj = window.DawahXBrowserAI.getHijriDate ? window.DawahXBrowserAI.getHijriDate() : { label: '' };
    const hjEl = document.getElementById('prayerHijriLabel');
    if (hjEl) hjEl.textContent = `${sched.date_label_bn || ''} · ${hj.label}`;

    const bannerEl = document.getElementById('prayerCountdownBanner');
    if (bannerEl) {
      bannerEl.innerHTML = `
        <span>🕌 বর্তমান ওয়াক্ত: <strong>${escHtml(sched.current_waqt)}</strong></span>
        <span>⏳ পরবর্তী (<strong>${escHtml(sched.next_waqt_name)}</strong>): <strong>${escHtml(sched.next_waqt_time)}</strong> (${escHtml(sched.countdown_bn)} বাকি)</span>
      `;
    }

    const tm = sched.times;
    const isShafi = selectedAsrMethod === 'shafi';
    const rows = [
      ['সেহরির শেষ সময় (সতর্কতামূলক)', tm.sehriEnd.label, false],
      ['ফজর শুরু', tm.fajr.label, sched.next_waqt_name === 'ফজর' || sched.next_waqt_name === 'আগামীকাল ফজর'],
      ['সূর্যোদয় ও ইশরাক', `${tm.sunrise.label} (ইশরাক: ${tm.ishraq ? tm.ishraq.short : ''})`, sched.next_waqt_name === 'সূর্যোদয়'],
      ['যোহর', tm.dhuhr.label, sched.next_waqt_name === 'যোহর'],
      ['আসর (শাফেঈ / আহলে হাদীস — ১ ছায়া)', tm.asr.label, isShafi && sched.next_waqt_name === 'আসর'],
      ['আসর (হানাফী / ই.ফা. — ২ ছায়া)', tm.asrHanafi.label, !isShafi && sched.next_waqt_name === 'আসর'],
      ['মাগরিব / ইফতার (সূর্যাস্ত)', `${tm.maghrib.label}${tm.iftarIfb ? ` (ই.ফা.: ${tm.iftarIfb.short})` : ''}`, sched.next_waqt_name === 'মাগরিব / ইফতার'],
      ['এশা ও তাহাজ্জুদ (শেষ তৃতীয়াংশ)', `${tm.isha.label}${tm.tahajjud ? ` · তাহাজ্জুদ: ${tm.tahajjud.short}` : ''}`, sched.next_waqt_name === 'এশা'],
    ];
    const gridEl = document.getElementById('prayerGridTable');
    if (gridEl) {
      gridEl.innerHTML = rows
        .map(
          ([lbl, val, hi]) => `
          <div class="prayer-cell ${hi ? 'highlight' : ''}">
            <span>${escHtml(lbl)}</span>
            <strong>${escHtml(val)}</strong>
          </div>`
        )
        .join('');
    }

    const prohibEl = document.getElementById('prayerProhibitedBox');
    if (prohibEl && Array.isArray(sched.prohibited)) {
      prohibEl.innerHTML =
        `<strong>⚠ সালাতের নিষিদ্ধ সময়সমূহ:</strong> ` +
        sched.prohibited.map((p) => `${escHtml(p.label)}: <b>${escHtml(p.range)}</b>`).join(' · ');
    }
  }

  function openPrayerModal() {
    closeOverlays();
    renderPrayerModalBody();
    if (prayerModal) {
      prayerModal.classList.add('open');
      backdrop?.classList.add('open');
    }
  }

  document.getElementById('livePrayerBtn')?.addEventListener('click', openPrayerModal);
  prayerCitySelect?.addEventListener('change', () => {
    selectedCityId = prayerCitySelect.value || 'dhaka';
    localStorage.setItem(CITY_KEY, selectedCityId);
    updateLivePrayerBadge();
    renderPrayerModalBody();
  });
  prayerAsrSelect?.addEventListener('change', () => {
    selectedAsrMethod = prayerAsrSelect.value || 'hanafi';
    localStorage.setItem(ASR_METHOD_KEY, selectedAsrMethod);
    updateLivePrayerBadge();
    renderPrayerModalBody();
  });

  detectLocationBtn?.addEventListener('click', () => {
    if (!navigator.geolocation || !window.DawahXBrowserAI?.findNearestCity) {
      showToast('দুঃখিত, লোকেশন সার্ভিস পাওয়া যায়নি');
      return;
    }
    const origTxt = detectLocationBtn.textContent;
    detectLocationBtn.textContent = '⏳ খোঁজা হচ্ছে...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nearest = window.DawahXBrowserAI.findNearestCity(pos.coords.latitude, pos.coords.longitude);
        if (nearest && nearest.id) {
          selectedCityId = nearest.id;
          localStorage.setItem(CITY_KEY, selectedCityId);
          updateLivePrayerBadge();
          renderPrayerModalBody();
          showToast(`✓ আপনার নিকটস্থ জেলা: ${nearest.bn}`);
        }
        detectLocationBtn.textContent = origTxt;
      },
      () => {
        detectLocationBtn.textContent = origTxt;
        showToast('লোকেশন অনুমতি পাওয়া যায়নি — তালিকা থেকে জেলা বেছে নিন');
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 600000 }
    );
  });

  window.addEventListener('dawahx:city-changed', (e) => {
    const cid = e?.detail?.cityId;
    if (cid) {
      selectedCityId = cid;
      updateLivePrayerBadge();
    }
  });

  // In-App YouTube Cinema Lightbox & Live Broadcast Poller
  function openVideoModal(videoId, title) {
    if (!videoId || !videoModal || !videoModalIframe) return;
    closeOverlays();
    document.getElementById('videoModalTitle').textContent = title || 'DAWAH X Video';
    document.getElementById('videoExternalLink').href = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
    videoModalIframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`;
    videoModal.classList.add('open');
    backdrop?.classList.add('open');
  }

  async function checkLiveBroadcast() {
    const liveBtn = document.getElementById('liveStreamBtn');
    if (!liveBtn || !window.DawahXBrowserAI || !window.DawahXBrowserAI.getLiveStreams) return;
    const streams = await window.DawahXBrowserAI.getLiveStreams();
    if (streams && streams.length > 0) {
      const s = streams[0];
      liveBtn.style.display = 'inline-flex';
      liveBtn.dataset.playVideo = s.id;
      liveBtn.dataset.videoTitle = `${s.channel || 'DAWAH X'} — ${s.title || 'লাইভ সম্প্রচার'}`;
      liveBtn.title = liveBtn.dataset.videoTitle;
    } else {
      liveBtn.style.display = 'none';
    }
  }

  // Theme Toggle & Font Size Cycler
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    if (themeToggleBtn) themeToggleBtn.textContent = theme === 'light' ? '🌙' : '☀️';
    const metaTheme = document.getElementById('metaThemeColor');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'light' ? '#f6f4ee' : '#071419');
  }
  applyTheme(localStorage.getItem(THEME_KEY) || 'dark');
  themeToggleBtn?.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    localStorage.setItem(THEME_KEY, cur);
    applyTheme(cur);
  });

  const FONT_MODES = ['normal', 'font-lg', 'font-xl'];
  function applyFontMode(mode) {
    document.body.classList.remove('font-lg', 'font-xl');
    if (mode === 'font-lg' || mode === 'font-xl') document.body.classList.add(mode);
    if (fontSizeBtn) fontSizeBtn.textContent = mode === 'font-xl' ? 'অ-' : mode === 'font-lg' ? 'অ++' : 'অ+';
  }
  applyFontMode(localStorage.getItem(FONTSIZE_KEY) || 'normal');
  fontSizeBtn?.addEventListener('click', () => {
    const cur = localStorage.getItem(FONTSIZE_KEY) || 'normal';
    const next = FONT_MODES[(FONT_MODES.indexOf(cur) + 1) % FONT_MODES.length];
    localStorage.setItem(FONTSIZE_KEY, next);
    applyFontMode(next);
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && window.innerWidth > 900) {
      e.preventDefault();
      toggleDesktopSidebar();
      return;
    }
    if (e.key === 'Escape') {
      stopSpeech();
      closeOverlays();
    } else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      questionInput.focus();
    }
  });

  // Collapsible Sidebar, Mobile Header New Chat, Scroll-to-Bottom & Touch Swipe Gestures
  const SIDEBAR_COLLAPSED_KEY = 'dawahx_sidebar_collapsed_v6';
  function toggleDesktopSidebar(forceVal) {
    if (!appShell) return;
    const next = typeof forceVal === 'boolean' ? forceVal : !appShell.classList.contains('sidebar-collapsed');
    appShell.classList.toggle('sidebar-collapsed', next);
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
  }
  if (localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1' && window.innerWidth > 900) {
    appShell?.classList.add('sidebar-collapsed');
  }
  document.getElementById('desktopSidebarToggleBtn')?.addEventListener('click', () => toggleDesktopSidebar());
  document.getElementById('mobileNewChatBtn')?.addEventListener('click', () => {
    newChatBtn?.click();
    showToast('নতুন আলোচনা শুরু হয়েছে');
  });

  chatScroll.addEventListener('scroll', () => {
    if (!scrollBottomBtn) return;
    const distFromBottom = chatScroll.scrollHeight - chatScroll.scrollTop - chatScroll.clientHeight;
    scrollBottomBtn.style.display = distFromBottom > 260 ? 'inline-flex' : 'none';
  });
  scrollBottomBtn?.addEventListener('click', () => {
    chatScroll.scrollTo({ top: chatScroll.scrollHeight, behavior: 'smooth' });
  });

  let touchStartX = 0;
  let touchStartY = 0;
  document.addEventListener(
    'touchstart',
    (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );
  document.addEventListener(
    'touchend',
    (e) => {
      if (!e.changedTouches || e.changedTouches.length !== 1 || window.innerWidth > 900) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) < 62 || Math.abs(dy) > Math.abs(dx) * 0.65) return;

      if (dx > 62 && touchStartX <= 26 && !sidebar?.classList.contains('open') && !readerDrawer?.classList.contains('open')) {
        sidebar?.classList.add('open');
        backdrop?.classList.add('open');
      } else if (dx < -62 && sidebar?.classList.contains('open')) {
        closeOverlays();
      } else if (dx > 75 && readerDrawer?.classList.contains('open')) {
        closeOverlays();
      }
    },
    { passive: true }
  );

  // PWA Service Worker
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  renderSidebarLists();
  updateLivePrayerBadge();
  setInterval(updateLivePrayerBadge, 45000);
  checkLiveBroadcast();
  setInterval(checkLiveBroadcast, 120000);

  const cfReadyPromise = detectCloudflareAI();
  const startupParams = new URLSearchParams(location.search);
  const startupFilter = (startupParams.get('f') || '').trim();
  if (
    startupFilter &&
    ['all', 'quran', 'hadith', 'fatwa', 'dawah', 'article', 'at', 'ai', 'ik', 'fm', 'ra', 'iz', 'ia'].includes(
      startupFilter
    )
  ) {
    activeFilter = startupFilter;
    const matchBtn = filterList?.querySelector(`[data-filter="${startupFilter}"]`);
    if (matchBtn) {
      filterList.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      matchBtn.classList.add('active');
    } else if (pubSourceSelect) {
      filterList?.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      pubSourceSelect.value = startupFilter;
    }
  }

  const urlQ = startupParams.get('q');
  if (urlQ && urlQ.trim()) {
    // Fast deep-link startup: do NOT block on full corpus index warmup before opening shared question
    cfReadyPromise.finally(() => {
      submitQuestion(urlQ.trim());
    });
  } else {
    // v23.0 — Slow Mobile Network Optimization: lazy-load index shards during browser idle time
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const isSlowOrSaveData = Boolean(conn && (conn.saveData || /(?:^|slow-)2g/i.test(String(conn.effectiveType || ''))));
    let warmedUp = false;
    const triggerLazyWarmup = () => {
      if (warmedUp) return;
      warmedUp = true;
      initCorpusWarmup();
    };
    questionInput?.addEventListener('focus', triggerLazyWarmup, { once: true });
    if (!isSlowOrSaveData) {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => triggerLazyWarmup(), { timeout: 1400 });
      } else {
        setTimeout(triggerLazyWarmup, 650);
      }
    }
  }
})();
