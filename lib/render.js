'use strict';

const fs = require('fs');
const path = require('path');

const GU = require('./gu.json');
const AREAS = require('./areas');
const { STR, LANGS, LANG_META, translate, tr, pageUrl } = require('./i18n');

const NAMES = GU.map((g) => g.name).sort();
const BY_NAME = Object.fromEntries(GU.map((g) => [g.name, g]));
const view = (f) => fs.readFileSync(path.join(__dirname, '..', 'views', f), 'utf8');

const publicTpl = view('public.html');
const areaTpl = view('area.html');
const adminTpl = view('admin.html');
const adminScript = view('admin.script.js');
const pageTpl = view('page.html');

function fill(tpl, map) {
  let out = tpl;
  for (const [key, value] of Object.entries(map)) out = out.split(key).join(value);
  return out;
}

/** Contact details of the business in one language. */
/** One branch as "name: desc · bizNo" (any missing part is skipped); every part HTML-escaped. */
function branchLine(b) {
  const extra = [b.desc, b.bizNo].filter(Boolean).map((t) => AREAS.esc(t)).join(' · ');
  return extra ? `${AREAS.esc(b.name)}: ${extra}` : AREAS.esc(b.name);
}

/** Full-width footer block listing every branch, one per line, grouped under its region. */
function branchesFooterHtml(regions, label) {
  if (!regions || !regions.length) return '';
  const groups = regions.map((r) => {
    const lines = r.branches.length
      ? r.branches.map((b) => `<p>${branchLine(b)}</p>`).join('')
      : `<p>${AREAS.esc(r.note || '')}</p>`;
    return `<div class="ft-branch-group"><h4>${AREAS.esc(r.title)}</h4>${lines}</div>`;
  }).join('');
  return `<div class="ft-branches"><h3>${label}</h3><div class="ft-branch-groups">${groups}</div></div>`;
}

/** One line per region under the inquiry form: just its name and whether it's open yet. */
function branchesStatusHtml(regions) {
  if (!regions || !regions.length) return '';
  return regions.map((r) => {
    const status = r.branches.length ? '(운영중)' : AREAS.esc(r.note || '(준비 중)');
    return `<span>${AREAS.esc(r.title)} ${status}</span>`;
  }).join('');
}

function biz(cfg, lang) {
  const hours = (cfg.hoursByLang && cfg.hoursByLang[lang]) || (lang === 'ko' ? cfg.hours : cfg.hoursEn);
  return lang === 'ko'
    ? { hours, bizName: cfg.bizName, owner: cfg.owner, bizNo: cfg.bizNo }
    : { hours, bizName: cfg.bizNameEn, owner: cfg.ownerEn || cfg.owner, bizNo: cfg.bizNo };
}

/** Text of one language for an admin-written item; Chinese / Japanese fall back to English, then Korean. */
function trPick(obj, field, lang) {
  if (lang === 'ko') return obj[field];
  const t = obj.tr || {};
  return (t[lang] && t[lang][field]) || (t.en && t.en[field]) || obj[field];
}

const paragraphs = (txt) => String(txt || '').split(/\n{2,}/).filter((p) => p.trim()).map((p) => `<p>${AREAS.esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');

const FONT_BASE = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700';
const FONT_URL = {
  ko: FONT_BASE + '&display=swap',
  en: FONT_BASE + '&display=swap',
  zh: FONT_BASE + '&family=Noto+Sans+SC:wght@400;500;700;800&display=swap',
  ja: FONT_BASE + '&family=Noto+Sans+JP:wght@400;500;700;800&display=swap',
};

const FOOTER_CSS = `
  .ft { width: 100%; max-width: 1040px; margin: 40px auto 0; padding-top: 26px; border-top: 1px solid var(--border); text-align: left; }
  .ft-grid { display: grid; grid-template-columns: 1fr 1fr 1.4fr 1fr 1.2fr 1.2fr; gap: 26px 32px; }
  @media (max-width: 900px) { .ft-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 480px) { .ft-grid { grid-template-columns: 1fr; gap: 20px; } }
  .ft-col h3 { margin: 0 0 8px; font-size: 0.82rem; font-weight: 700; color: #555555; letter-spacing: -0.005em; }
  .ft-col p { margin: 0; font-size: 0.78rem; line-height: 1.75; color: var(--muted); }
  .ft-col a:hover { color: var(--accent); text-decoration: underline; }
  .ft-col .sep { margin: 0 3px; opacity: 0.6; }
  .ft-branches { margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--border); }
  .ft-branches > h3 { margin: 0 0 12px; font-size: 0.82rem; font-weight: 700; color: #555555; letter-spacing: -0.005em; }
  .ft-branch-groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 18px 28px; }
  .ft-branch-group h4 { margin: 0 0 6px; font-size: 0.76rem; font-weight: 700; color: var(--muted); }
  .ft-branch-group p { margin: 0 0 4px; font-size: 0.76rem; line-height: 1.6; color: var(--muted); }
  .ft-copy { margin-top: 28px; font-size: 0.72rem; color: var(--muted-2); }
  .brand-mark { -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }

  html[lang|="zh"] { --font: "Noto Sans SC", "PingFang SC", "Microsoft YaHei", "IBM Plex Sans KR", sans-serif; }
  html[lang="ja"] { --font: "Noto Sans JP", "Hiragino Sans", "Yu Gothic", "IBM Plex Sans KR", sans-serif; }
  html[lang|="zh"] body, html[lang="ja"] body { word-break: normal; overflow-wrap: break-word; line-break: strict; }
  [id="areas"], #inquiry { scroll-margin-top: 84px; }

  .gnb { position: sticky; top: 0; z-index: 45; background: rgba(255, 255, 255, 0.9); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
  .gnb-top { border-bottom: 1px solid var(--border); }
  .gnb-top-in { max-width: 1120px; margin: 0 auto; padding: 0 20px; height: 60px; display: flex; align-items: center; gap: 14px; }
  .gnb-brand { display: inline-flex; align-items: center; gap: 8px; font-weight: 700; font-size: 1.02rem; letter-spacing: -0.01em; white-space: nowrap; }
  .gnb-brand svg { width: 20px; height: 20px; color: var(--accent); flex-shrink: 0; }
  .gnb-right { margin-left: auto; display: flex; align-items: center; gap: 10px; }
  .gnb-lang { position: relative; }
  .gnb-lang summary { list-style: none; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; box-sizing: border-box; height: 40px; padding: 0 16px; border: 1px solid var(--border); border-radius: 999px; background: #fff; font-size: 0.88rem; font-weight: 700; white-space: nowrap; }
  .gnb-lang summary::-webkit-details-marker { display: none; }
  .gnb-lang summary svg { width: 15px; height: 15px; color: var(--muted); }
  .gnb-lang summary::after { content: ""; width: 6px; height: 6px; border-right: 2px solid var(--muted); border-bottom: 2px solid var(--muted); transform: rotate(45deg) translateY(-2px); margin-left: 2px; }
  .gnb-lang[open] summary { border-color: var(--accent); }
  .gnb-lang ul { position: absolute; right: 0; top: calc(100% + 8px); margin: 0; padding: 6px; list-style: none; min-width: 150px; background: #fff; border: 1px solid var(--border); border-radius: 14px; box-shadow: 0 20px 40px -16px rgba(31, 41, 82, 0.28); }
  .gnb-lang li a { display: block; padding: 9px 12px; border-radius: 9px; font-size: 0.88rem; font-weight: 600; white-space: nowrap; }
  .gnb-lang li a:hover { background: #f4f5fb; }
  .gnb-lang li a[aria-current="true"] { color: var(--accent); font-weight: 700; }
  .gnb-burger { display: none; width: 40px; height: 40px; border: 1px solid var(--border); border-radius: 50%; background: #fff; cursor: pointer; align-items: center; justify-content: center; padding: 0; color: var(--ink); }
  .gnb-burger svg { width: 18px; height: 18px; }
  .gnb-burger .x { display: none; }
  .gnb.open .gnb-burger .bars { display: none; }
  .gnb.open .gnb-burger .x { display: block; }
  /* Second row: the page links, on their own line below the brand/language row. */
  .gnb-navbar { background: #fafbfd; border-bottom: 1px solid var(--border); }
  .gnb-nav { max-width: 1120px; margin: 0 auto; padding: 0 16px; height: 46px; display: flex; align-items: center; gap: 2px; overflow-x: auto; }
  .gnb-nav a { position: relative; flex-shrink: 0; height: 100%; display: inline-flex; align-items: center; padding: 0 12px; font-size: 0.85rem; font-weight: 700; color: #454a5e; white-space: nowrap; transition: color 0.15s ease; }
  .gnb-nav a:hover { color: var(--accent); }
  .gnb-nav a[aria-current="page"] { color: var(--ink); font-weight: 700; }
  .gnb-nav a[aria-current="page"]::after { content: ""; position: absolute; left: 12px; right: 12px; bottom: 0; height: 2px; border-radius: 2px 2px 0 0; background: var(--accent); }
  @media (max-width: 900px) {
    .gnb-top-in { height: 58px; gap: 10px; }
    .gnb-burger { display: inline-flex; }
    .gnb-navbar { display: none; position: absolute; top: 100%; left: 0; right: 0; background: #fff; border-bottom: 1px solid var(--border); box-shadow: 0 24px 40px -24px rgba(31, 41, 82, 0.3); }
    .gnb.open .gnb-navbar { display: block; }
    .gnb-nav { height: auto; padding: 8px 16px 16px; flex-direction: column; align-items: stretch; gap: 2px; overflow: visible; }
    .gnb-nav a { height: auto; padding: 14px 14px; border-radius: 12px; font-size: 1rem; }
    .gnb-nav a[aria-current="page"] { background: var(--accent-soft); }
    .gnb-nav a[aria-current="page"]::after { display: none; }
  }
  @media (max-width: 480px) { .gnb-brand { font-size: 0.96rem; } }
  @media print { .gnb { display: none; } }

  /* Chat-widget-style floating buttons, bottom-right, stacked: call (secondary) above inquire (primary). */
  .dock { position: fixed; right: 22px; bottom: 22px; z-index: 40; display: flex; flex-direction: column; align-items: flex-end; gap: 12px; }
  .dock a { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border-radius: 999px; box-shadow: 0 14px 30px -12px rgba(20, 23, 31, 0.45); transition: transform 0.12s ease, background 0.15s ease; }
  .dock a:active { transform: scale(0.94); }
  .dock svg { flex-shrink: 0; }
  .dock .label { display: none; }
  .dock .d-call { width: 54px; height: 54px; background: #fff; color: var(--ink); border: 1.5px solid var(--border); }
  .dock .d-call svg { width: 23px; height: 23px; }
  .dock .d-call:hover { border-color: var(--accent); color: var(--accent); }
  .dock .d-ask { width: 54px; height: 54px; background: var(--accent); color: #fff; }
  .dock .d-ask svg { width: 23px; height: 23px; }
  .dock .d-ask:hover { background: var(--accent-hover); }
  @media (max-width: 800px) {
    body { padding-bottom: 84px; }
    .dock { left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); flex-direction: row; align-items: stretch; gap: 8px; }
    .dock a { width: auto; height: auto; flex: 1; padding: 15px 12px; font-size: 0.98rem; font-weight: 700; white-space: nowrap; border-radius: 16px; }
    .dock .d-ask { flex: 1; }
    .dock .d-call { flex: 0.8; }
    .dock .d-call svg, .dock .d-ask svg { width: 18px; height: 18px; }
    .dock .label { display: inline; }
  }
  .dock { transition: opacity 0.2s ease, transform 0.2s ease; }
  .dock.dock-hide { opacity: 0; transform: translateY(14px); pointer-events: none; }
  @media print { .dock { display: none; } }
`;

function footerHtml(cfg, lang) {
  const b = biz(cfg, lang);
  const T = STR[lang];
  const ext = (key, label) =>
    cfg.links && cfg.links[key]
      ? `<a href="${AREAS.esc(cfg.links[key])}" target="_blank" rel="noopener noreferrer">${label}</a>`
      : '';
  const channels = [ext('naver', T.linkNaver), ext('daangn', T.linkDaangn), ext('google', T.linkGoogle)]
    .filter(Boolean)
    .join('<span class="sep">·</span>');
  // None of these have a reliable public deep link from a search id alone, so they stay plain text to search for.
  const waId = (cfg.links && cfg.links.whatsapp) || '';
  const lineId = (cfg.links && cfg.links.line) || '';
  const kakaoId = (cfg.links && cfg.links.kakao) || '';
  const global = [
    waId ? `<span class="ft-txt">${T.linkWhatsapp} @${AREAS.esc(waId)}</span>` : '',
    lineId ? `<span class="ft-txt">${T.linkLine} @${AREAS.esc(lineId)}</span>` : '',
    kakaoId ? `<span class="ft-txt">${T.linkKakao} @${AREAS.esc(kakaoId)}</span>` : '',
  ].filter(Boolean).join('<span class="sep">·</span>');
  const col = (title, lines) => `<div class="ft-col"><h3>${title}</h3>${lines.map((l) => `<p>${l}</p>`).join('')}</div>`;
  return `<footer class="ft">
    <div class="ft-grid">
      ${col(`<span id="brandMark" class="brand-mark">${T.brand}</span>`, [T.ftBrandLine])}
      ${col(T.ftContact, [`<a href="tel:${cfg.phone.replace(/[^0-9+]/g, '')}">${cfg.phone}</a>`, AREAS.esc(b.hours)])}
      ${col(T.ftServices, [T.ftSvcList])}
      ${col(T.ftRep, [AREAS.esc(b.owner), AREAS.esc(b.bizName)].concat(b.bizNo ? [`${T.labelBizNo} ${AREAS.esc(b.bizNo)}`] : []))}
      ${channels ? col(T.ftChannels, [channels]) : ''}
      ${global ? col(T.ftGlobal, [global]) : ''}
    </div>
    ${branchesFooterHtml(cfg.branchRegions, T.ftBranches)}
    <div class="ft-copy">© ${new Date().getFullYear()} ${T.brand}</div>
  </footer>
  ${cfg.show && cfg.show.dock === false ? '' : dockHtml(cfg, lang)}`;
}

function dockHtml(cfg, lang) {
  const T = STR[lang];
  const tel = cfg.phone.replace(/[^0-9+]/g, '');
  const callIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92Z"/></svg>';
  // Chat-bubble icon, the way a chatbot widget button usually looks.
  const chatIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-4.7 7.6 8.5 8.5 0 0 1-9.4-1l-4.4 1.4 1.4-4.4a8.5 8.5 0 0 1 1-9.4 8.38 8.38 0 0 1 7.6-4.7h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';
  return `<nav class="dock" aria-label="${T.dockAria}">` +
    `<a class="d-call" href="tel:${tel}" aria-label="${T.dockCall}">${callIcon}<span class="label">${T.dockCall}</span></a>` +
    `<a class="d-ask" href="${pageUrl(lang, '/')}#inquiry" aria-label="${T.dockInquire}">${chatIcon}<span class="label">${T.dockInquire}</span></a>` +
    `</nav>`;
}

function commonFill(cfg, lang) {
  const b = biz(cfg, lang);
  return {
    '@@PHONE_TEL@@': cfg.phone.replace(/[^0-9+]/g, ''),
    '@@PHONE@@': cfg.phone,
    '@@HOURS@@': AREAS.esc(b.hours),
    '@@BIZ_NAME@@': AREAS.esc(b.bizName),
    '@@OWNER@@': AREAS.esc(b.owner),
    '@@BIZ_NO@@': AREAS.esc(b.bizNo || ''),
    '@@BRANCHES_STATUS@@': branchesStatusHtml(cfg.branchRegions),
    '@@YEAR@@': String(new Date().getFullYear()),
    '@@HOME_URL@@': pageUrl(lang, '/'),
    '@@FOOTER@@': footerHtml(cfg, lang),
    '@@FOOTER_CSS@@': FOOTER_CSS,
    '@@GTM_NOSCRIPT@@': AREAS.gtmNoscript(cfg.gtmId),
    '@@FONT_URL@@': FONT_URL[lang] || FONT_URL.ko,
  };
}

const GLOBE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>';

/** Top navigation (GNB): brand, page links, language menu and the inquiry button. `current` marks the active link. */
function gnbHtml(cfg, lang, current, path) {
  const T = STR[lang];
  const home = pageUrl(lang, '/');
  const link = (key, href, label) => `<a href="${href}"${current === key ? ' aria-current="page"' : ''}>${label}</a>`;
  const langs = LANGS.map((l) => `<li><a href="${pageUrl(l, path || '/')}" hreflang="${LANG_META[l].hreflang}" lang="${LANG_META[l].hreflang}"${l === lang ? ' aria-current="true"' : ''}>${LANG_META[l].label}</a></li>`).join('');
  return `<header class="gnb" id="gnb">
  <div class="gnb-top"><div class="gnb-top-in">
    <a class="gnb-brand" href="${home}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>${T.brand}</a>
    <div class="gnb-right">
      <details class="gnb-lang"><summary aria-label="${T.langAria}">${GLOBE}${LANG_META[lang].label}</summary><ul>${langs}</ul></details>
      <button type="button" class="gnb-burger" aria-label="${T.menuOpen}" aria-expanded="false" aria-controls="gnbNav" data-open="${T.menuOpen}" data-close="${T.menuClose}">
        <svg class="bars" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        <svg class="x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </div>
  </div></div>
  <div class="gnb-navbar"><nav class="gnb-nav" id="gnbNav" aria-label="${T.navAria}">
      ${link('areas', home + '#areas', T.navAreas)}
      ${link('products', pageUrl(lang, '/products'), T.navProducts)}
      ${link('reviews', pageUrl(lang, '/reviews'), T.navReviews)}
      ${link('locations', pageUrl(lang, '/locations'), T.navLocations)}
      ${link('blog', pageUrl(lang, '/blog'), T.navBlog)}
      ${link('care', pageUrl(lang, '/care'), T.navCare)}
      ${link('guide', pageUrl(lang, '/guide'), T.navGuide)}
      ${link('faq', pageUrl(lang, '/faq'), T.navFaq)}
      ${link('contact', pageUrl(lang, '/contact'), T.navContact)}
  </nav></div>
</header>
<script>
  (function () {
    var g = document.getElementById('gnb');
    if (!g) return;
    var b = g.querySelector('.gnb-burger');
    var lang = g.querySelector('.gnb-lang');
    function setOpen(on) {
      g.classList.toggle('open', on);
      b.setAttribute('aria-expanded', on ? 'true' : 'false');
      b.setAttribute('aria-label', b.getAttribute(on ? 'data-close' : 'data-open'));
    }
    b.addEventListener('click', function () { setOpen(!g.classList.contains('open')); if (lang) lang.open = false; });
    g.querySelector('.gnb-nav').addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('click', function (e) {
      if (lang && lang.open && !lang.contains(e.target)) lang.open = false;
      if (g.classList.contains('open') && !g.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { setOpen(false); if (lang) lang.open = false; } });

    // Remember which channel this visit came from (referrer or ?utm_source), so a later tel: click can report it.
    var SRC_KEY = 'yj_src', SRC_WINDOW_MS = 24 * 60 * 60 * 1000;
    function classifySource(refHost, utm) {
      if (utm) {
        var u = utm.toLowerCase();
        if (u.indexOf('instagram') > -1) return '인스타그램';
        if (u.indexOf('naver') > -1) return '네이버';
        if (u.indexOf('google') > -1) return '구글';
        if (u.indexOf('kakao') > -1) return '카카오';
        if (u.indexOf('facebook') > -1 || u === 'fb') return '페이스북';
        if (u.indexOf('daangn') > -1 || u.indexOf('karrot') > -1) return '당근마켓';
        return utm;
      }
      if (!refHost) return '';
      if (/(^|\.)naver\.com$/.test(refHost)) return '네이버';
      if (/(^|\.)google\.[a-z.]+$/.test(refHost)) return '구글';
      if (/(^|\.)instagram\.com$/.test(refHost)) return '인스타그램';
      if (/(^|\.)facebook\.com$/.test(refHost)) return '페이스북';
      if (/(^|\.)daum\.net$/.test(refHost)) return '다음';
      if (/(^|\.)kakao\.com$/.test(refHost)) return '카카오';
      if (/(^|\.)daangn\.com$/.test(refHost)) return '당근마켓';
      return refHost;
    }
    try {
      var utm = new URLSearchParams(location.search).get('utm_source');
      var refHost = '';
      if (document.referrer) { try { refHost = new URL(document.referrer).hostname; } catch (e2) {} }
      if (refHost === location.hostname) refHost = '';
      var label = classifySource(refHost, utm);
      if (label) localStorage.setItem(SRC_KEY, JSON.stringify({ s: label, t: Date.now() }));
    } catch (e3) { /* localStorage disabled or blocked - attribution is best-effort only */ }

    document.addEventListener('click', function (e) {
      if (!e.target.closest('a[href^="tel:"]')) return;
      var source = '';
      try {
        var raw = localStorage.getItem(SRC_KEY);
        if (raw) {
          var obj = JSON.parse(raw);
          if (obj && obj.s && Date.now() - obj.t < SRC_WINDOW_MS) source = obj.s;
        }
      } catch (e4) { /* ignore */ }
      var payload = JSON.stringify({ source: source, path: location.pathname });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/call-click', new Blob([payload], { type: 'application/json' }));
      else fetch('/api/call-click', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(function () {});
    });
  })();
</script>`;
}

function fmtDate(str, lang) {
  const d = new Date(str + 'T00:00:00Z');
  if (isNaN(d)) return '';
  return d.toLocaleDateString(LANG_META[lang].date, { year: 'numeric', month: lang === 'en' ? 'short' : 'long', day: 'numeric', timeZone: 'UTC' });
}

function reviewText(rv, lang) {
  return { title: trPick(rv, 'title', lang), body: trPick(rv, 'body', lang) };
}

function reviewTags(rv, lang) {
  const tags = [];
  if (rv.service && STR[lang]['svc_' + rv.service]) tags.push(`<span class="rv-tag">${AREAS.esc(STR[lang]['svc_' + rv.service])}</span>`);
  const g = AREAS.BY_NAME[rv.region];
  if (g) tags.push(`<span class="rv-tag gray">${AREAS.esc(AREAS.nm(g, lang))}</span>`);
  return tags.join('');
}

function pageShell(cfg, lang, seo, content, backUrl, langPath, current) {
  const html = translate(pageTpl, lang);
  // the content is inserted first so the shared placeholders inside it get filled too
  return fill(fill(html, { '@@CONTENT@@': content }), Object.assign(commonFill(cfg, lang), {
    '@@TITLE@@': AREAS.esc(seo.title),
    '@@HEAD@@': seo.head,
    '@@GNB@@': gnbHtml(cfg, lang, current, langPath),
    '@@BACK_URL@@': backUrl,
  }));
}

function renderReviews(items, cfg, lang) {
  lang = lang || 'ko';
  const cards = items.map((rv) => {
    const t = reviewText(rv, lang);
    const first = rv.photos[0];
    const thumb = first
      ? `<div class="rv-thumb"><img src="/uploads/${first}" alt="${AREAS.esc(t.title)}" loading="lazy">${rv.photos.length > 1 ? `<span class="pc">${tr(lang, 'photoCount', { N: rv.photos.length })}</span>` : ''}</div>`
      : '<div class="rv-thumb"></div>';
    const excerpt = t.body.replace(/\s+/g, ' ').slice(0, 140);
    return `    <a class="rv-card" href="${pageUrl(lang, '/reviews/' + rv.id)}">${thumb}` +
      `<div class="rv-body"><div class="rv-tags">${reviewTags(rv, lang)}</div><h2>${AREAS.esc(t.title)}</h2>` +
      (excerpt ? `<p class="rv-excerpt">${AREAS.esc(excerpt)}</p>` : '') +
      `<div class="rv-date">${fmtDate(rv.postedAt, lang)}</div></div></a>`;
  });
  const content = `  <section class="head"><h1>${tr(lang, 'reviewsTitle')}</h1><p>${tr(lang, 'reviewsSub')}</p></section>\n` +
    (items.length ? `  <section class="rv-grid">\n${cards.join('\n')}\n  </section>` : `  <p class="rv-empty">${tr(lang, 'reviewsEmpty')}</p>`);
  const title = `${tr(lang, 'reviewsTitle')} | ${AREAS.SITE_NAME[lang]}`;
  const seo = { title, head: AREAS.seoHead(cfg, lang, '/reviews', title, tr(lang, 'reviewsDesc'), '') };
  return pageShell(cfg, lang, seo, content, pageUrl(lang, '/'), '/reviews', 'reviews');
}

function renderReview(rv, cfg, lang) {
  lang = lang || 'ko';
  const t = reviewText(rv, lang);
  const text = paragraphs(t.body);
  const gallery = rv.photos.length
    ? `<div class="gallery">${rv.photos.map((f, i) => `<button type="button" data-full="/uploads/${f}" aria-label="${AREAS.esc(t.title)} ${i + 1}"><img src="/uploads/${f}" alt="${AREAS.esc(t.title)} ${i + 1}"${i ? ' loading="lazy"' : ''}></button>`).join('')}</div>`
    : '';
  const content = `  <main class="card">\n    <div class="rv-tags">${reviewTags(rv, lang)}</div>\n    <h1>${AREAS.esc(t.title)}</h1>\n    <div class="meta">${fmtDate(rv.postedAt, lang)}</div>\n    ${gallery}\n    <div class="text">${text}</div>\n` +
    `    <a class="back-list" href="${pageUrl(lang, '/reviews')}">${tr(lang, 'reviewsBack')}</a>\n` +
    `    <section class="cta"><p>@@HOURS@@</p><a class="btn btn-primary" href="tel:@@PHONE_TEL@@">${tr(lang, 'ctaCall')}</a></section>\n  </main>`;
  const desc = t.body.replace(/\s+/g, ' ').slice(0, 150) || tr(lang, 'reviewsDesc');
  const title = `${t.title} | ${tr(lang, 'reviewsTitle')} | ${AREAS.SITE_NAME[lang]}`;
  const ld = AREAS.ldScript({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: t.title,
    datePublished: rv.postedAt,
    inLanguage: LANG_META[lang].hreflang,
    image: rv.photos.map((f) => `${cfg.siteUrl}/uploads/${f}`),
    author: { '@type': 'Organization', name: lang === 'ko' ? '열쇠지킴이24시' : 'Yeolsoe Jikimi 24' },
  });
  const seo = { title, head: AREAS.seoHead(cfg, lang, '/reviews/' + rv.id, title, desc, ld) };
  return pageShell(cfg, lang, seo, content, pageUrl(lang, '/reviews'), '/reviews/' + rv.id, 'reviews');
}

function productText(pd, lang) {
  return { name: trPick(pd, 'name', lang), description: trPick(pd, 'description', lang), price: trPick(pd, 'price', lang) };
}

function productTags(pd, lang) {
  return pd.category && STR[lang]['cat_' + pd.category]
    ? `<span class="rv-tag">${AREAS.esc(STR[lang]['cat_' + pd.category])}</span>`
    : '';
}

function renderProducts(items, cfg, lang) {
  lang = lang || 'ko';
  const cards = items.map((pd) => {
    const t = productText(pd, lang);
    const first = pd.photos[0];
    const thumb = first
      ? `<div class="rv-thumb sq"><img src="/uploads/${first}" alt="${AREAS.esc(t.name)}" loading="lazy">${pd.photos.length > 1 ? `<span class="pc">${tr(lang, 'photoCount', { N: pd.photos.length })}</span>` : ''}</div>`
      : '<div class="rv-thumb sq"></div>';
    const excerpt = t.description.replace(/\s+/g, ' ').slice(0, 100);
    return `    <a class="rv-card" href="${pageUrl(lang, '/products/' + pd.id)}">${thumb}` +
      `<div class="rv-body"><div class="rv-tags">${productTags(pd, lang)}</div><h2>${AREAS.esc(t.name)}</h2>` +
      (excerpt ? `<p class="rv-excerpt">${AREAS.esc(excerpt)}</p>` : '') +
      (t.price ? `<div class="pd-price">${AREAS.esc(t.price)}</div>` : '') +
      `</div></a>`;
  });
  const content = `  <section class="head"><h1>${tr(lang, 'productsTitle')}</h1><p>${tr(lang, 'productsSub')}</p></section>\n` +
    (items.length ? `  <section class="rv-grid">\n${cards.join('\n')}\n  </section>` : `  <p class="rv-empty">${tr(lang, 'productsEmpty')}</p>`);
  const title = `${tr(lang, 'productsTitle')} | ${AREAS.SITE_NAME[lang]}`;
  const seo = { title, head: AREAS.seoHead(cfg, lang, '/products', title, tr(lang, 'productsDesc'), '') };
  return pageShell(cfg, lang, seo, content, pageUrl(lang, '/'), '/products', 'products');
}

function renderProduct(pd, cfg, lang) {
  lang = lang || 'ko';
  const t = productText(pd, lang);
  const text = paragraphs(t.description);
  const gallery = pd.photos.length
    ? `<div class="gallery sq">${pd.photos.map((f, i) => `<button type="button" data-full="/uploads/${f}" aria-label="${AREAS.esc(t.name)} ${i + 1}"><img src="/uploads/${f}" alt="${AREAS.esc(t.name)} ${i + 1}"${i ? ' loading="lazy"' : ''}></button>`).join('')}</div>`
    : '';
  const content = `  <main class="card">\n    <div class="rv-tags">${productTags(pd, lang)}</div>\n    <h1>${AREAS.esc(t.name)}</h1>\n` +
    (t.price ? `    <div class="pd-price big">${AREAS.esc(t.price)}</div>\n` : '') +
    `    ${gallery}\n    <div class="text">${text}</div>\n` +
    `    <a class="back-list" href="${pageUrl(lang, '/products')}">${tr(lang, 'productsBack')}</a>\n` +
    `    <section class="cta"><p>${tr(lang, 'productAsk')}<br><span style="font-weight:500;font-size:0.85rem">@@HOURS@@</span></p><a class="btn btn-primary" href="tel:@@PHONE_TEL@@">${tr(lang, 'ctaCall')}</a></section>\n  </main>`;
  const desc = t.description.replace(/\s+/g, ' ').slice(0, 150) || tr(lang, 'productsDesc');
  const title = `${t.name} | ${tr(lang, 'productsTitle')} | ${AREAS.SITE_NAME[lang]}`;
  const ld = AREAS.ldScript({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: t.name,
    description: desc,
    image: pd.photos.map((f) => `${cfg.siteUrl}/uploads/${f}`),
    inLanguage: LANG_META[lang].hreflang,
  });
  const seo = { title, head: AREAS.seoHead(cfg, lang, '/products/' + pd.id, title, desc, ld) };
  return pageShell(cfg, lang, seo, content, pageUrl(lang, '/products'), '/products/' + pd.id, 'products');
}

/** Bottom call-to-action shared by the FAQ and checklist pages. */
function helpCta(lang) {
  return `    <section class="cta"><p>${tr(lang, 'needHelp')}<br><span style="font-weight:500;font-size:0.85rem">@@HOURS@@</span></p>` +
    `<div class="cta-actions"><a class="btn btn-primary" href="tel:@@PHONE_TEL@@">${tr(lang, 'ctaCall')}</a><a class="btn btn-ghost" href="${pageUrl(lang, '/')}#inquiry">${tr(lang, 'ctaInquiry')}</a></div></section>`;
}

function renderFaq(items, cfg, lang) {
  lang = lang || 'ko';
  const rows = items.map((it) => {
    const q = trPick(it, 'question', lang);
    const a = trPick(it, 'answer', lang);
    return `    <details class="faq-item"><summary>${AREAS.esc(q)}</summary><div class="faq-a">${paragraphs(a)}</div></details>`;
  });
  const content = `  <section class="head"><h1>${tr(lang, 'faqTitle')}</h1><p>${tr(lang, 'faqSub')}</p></section>\n` +
    (items.length ? `  <section class="faq">\n${rows.join('\n')}\n  </section>` : `  <p class="rv-empty">${tr(lang, 'faqEmpty')}</p>`) +
    `\n  <div class="page-cta">\n${helpCta(lang)}\n  </div>`;
  const title = `${tr(lang, 'faqTitle')} | ${AREAS.SITE_NAME[lang]}`;
  const ld = items.length ? AREAS.ldScript({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: LANG_META[lang].hreflang,
    mainEntity: items.map((it) => ({ '@type': 'Question', name: trPick(it, 'question', lang), acceptedAnswer: { '@type': 'Answer', text: trPick(it, 'answer', lang) } })),
  }) : '';
  const seo = { title, head: AREAS.seoHead(cfg, lang, '/faq', title, tr(lang, 'faqDesc'), ld) };
  return pageShell(cfg, lang, seo, content, pageUrl(lang, '/'), '/faq', 'faq');
}

function renderGuide(items, cfg, lang) {
  lang = lang || 'ko';
  const rows = items.map((it, i) =>
    `    <li><span class="g-n">${i + 1}</span><div><h2>${AREAS.esc(trPick(it, 'question', lang))}</h2>${paragraphs(trPick(it, 'answer', lang))}</div></li>`);
  const content = `  <section class="head"><h1>${tr(lang, 'guideTitle')}</h1><p>${tr(lang, 'guideSub')}</p></section>\n` +
    (items.length ? `  <ol class="guide">\n${rows.join('\n')}\n  </ol>` : `  <p class="rv-empty">${tr(lang, 'guideEmpty')}</p>`) +
    `\n  <div class="page-cta">\n${helpCta(lang)}\n  </div>`;
  const title = `${tr(lang, 'guideTitle')} | ${AREAS.SITE_NAME[lang]}`;
  const seo = { title, head: AREAS.seoHead(cfg, lang, '/guide', title, tr(lang, 'guideDesc'), '') };
  return pageShell(cfg, lang, seo, content, pageUrl(lang, '/'), '/guide', 'guide');
}

function renderCare(items, cfg, lang) {
  lang = lang || 'ko';
  const rows = items.map((it, i) =>
    `    <li><span class="g-n">${i + 1}</span><div><h2>${AREAS.esc(trPick(it, 'question', lang))}</h2>${paragraphs(trPick(it, 'answer', lang))}</div></li>`);
  const content = `  <section class="head"><h1>${tr(lang, 'careTitle')}</h1><p>${tr(lang, 'careSub')}</p></section>\n` +
    (items.length ? `  <ol class="guide">\n${rows.join('\n')}\n  </ol>` : `  <p class="rv-empty">${tr(lang, 'careEmpty')}</p>`) +
    `\n  <div class="page-cta">\n${helpCta(lang)}\n  </div>`;
  const title = `${tr(lang, 'careTitle')} | ${AREAS.SITE_NAME[lang]}`;
  const seo = { title, head: AREAS.seoHead(cfg, lang, '/care', title, tr(lang, 'careDesc'), '') };
  return pageShell(cfg, lang, seo, content, pageUrl(lang, '/'), '/care', 'care');
}

/** Branch/office locations with a Naver-map link where one is set; an empty region shows its note instead. */
function renderLocations(regions, cfg, lang) {
  lang = lang || 'ko';
  regions = regions || [];
  const groups = regions.map((r) => {
    const rows = r.branches.length
      ? r.branches.map((b) => {
          const bits = [b.desc, b.bizNo].filter(Boolean).join(' · ');
          const mapLink = b.map ? `<a class="loc-map" href="${AREAS.esc(b.map)}" target="_blank" rel="noopener noreferrer">${tr(lang, 'locMap')}</a>` : '';
          return `<li><div class="loc-name">${AREAS.esc(b.name)}</div>` +
            (b.address ? `<div class="loc-addr">${AREAS.esc(b.address)}</div>` : '') +
            (bits ? `<div class="loc-desc">${AREAS.esc(bits)}</div>` : '') +
            mapLink + '</li>';
        }).join('')
      : `<li><div class="loc-name">${tr(lang, 'locComing')}</div>${r.note ? `<div class="loc-desc">${AREAS.esc(r.note)}</div>` : ''}</li>`;
    return `  <section class="loc-group"><h2>${AREAS.esc(r.title)}</h2><ul class="loc-list">${rows}</ul></section>`;
  });
  const content = `  <section class="head"><h1>${tr(lang, 'locTitle')}</h1><p>${tr(lang, 'locSub')}</p></section>\n` +
    (groups.length ? groups.join('\n') : `  <p class="rv-empty">${tr(lang, 'locEmpty')}</p>`) +
    `\n  <div class="page-cta">\n${helpCta(lang)}\n  </div>`;
  const title = `${tr(lang, 'locTitle')} | ${AREAS.SITE_NAME[lang]}`;
  const seo = { title, head: AREAS.seoHead(cfg, lang, '/locations', title, tr(lang, 'locDesc'), '') };
  return pageShell(cfg, lang, seo, content, pageUrl(lang, '/'), '/locations', 'locations');
}

const blogThumbSrc = (b) => (/^https:\/\//i.test(b.thumbnail) ? b.thumbnail : (b.thumbnail ? `/uploads/${b.thumbnail}` : ''));

/** Blog post cards linking to each post's own page on our domain, with an excerpt teaser; an empty list shows a short notice. */
function renderBlog(items, cfg, lang) {
  lang = lang || 'ko';
  const cards = items.map((b) => {
    const thumbSrc = blogThumbSrc(b);
    const title = trPick(b, 'title', lang);
    const excerpt = trPick(b, 'excerpt', lang);
    const thumb = thumbSrc
      ? `<div class="rv-thumb sq"><img src="${AREAS.esc(thumbSrc)}" alt="${AREAS.esc(title)}" loading="lazy" referrerpolicy="no-referrer"></div>`
      : '<div class="rv-thumb sq"></div>';
    return `    <a class="rv-card" href="${pageUrl(lang, '/blog/' + b.id)}">${thumb}` +
      `<div class="rv-body">${b.category ? `<div class="rv-tags"><span class="rv-tag gray">${AREAS.esc(b.category)}</span></div>` : ''}<h2>${AREAS.esc(title)}</h2>` +
      (excerpt ? `<p class="rv-excerpt">${AREAS.esc(excerpt)}</p>` : '') + '</div></a>';
  });
  const content = `  <section class="head"><h1>${tr(lang, 'blogTitle')}</h1><p>${tr(lang, 'blogSub')}</p></section>\n` +
    (items.length ? `  <section class="rv-grid">\n${cards.join('\n')}\n  </section>` : `  <p class="rv-empty">${tr(lang, 'blogEmpty')}</p>`) +
    `\n  <div class="page-cta">\n${helpCta(lang)}\n  </div>`;
  const title = `${tr(lang, 'blogTitle')} | ${AREAS.SITE_NAME[lang]}`;
  const seo = { title, head: AREAS.seoHead(cfg, lang, '/blog', title, tr(lang, 'blogDesc'), '') };
  return pageShell(cfg, lang, seo, content, pageUrl(lang, '/'), '/blog', 'blog');
}

/**
 * One post's own page: real excerpt text pulled from the author's Naver RSS feed (never the full body - Naver's
 * RSS doesn't expose that), plus a link out to the original post on Naver for the complete write-up and photos.
 */
function renderBlogPost(b, cfg, lang) {
  lang = lang || 'ko';
  const title = trPick(b, 'title', lang);
  const excerpt = trPick(b, 'excerpt', lang);
  const thumbSrc = blogThumbSrc(b);
  const tags = (b.tags || []).map((t) => `<span class="rv-tag gray">#${AREAS.esc(t)}</span>`).join('');
  const image = thumbSrc
    ? `<div class="gallery sq"><button type="button" data-full="${AREAS.esc(thumbSrc)}" aria-label="${AREAS.esc(title)}"><img src="${AREAS.esc(thumbSrc)}" alt="${AREAS.esc(title)}" referrerpolicy="no-referrer"></button></div>`
    : '';
  const content = `  <main class="card">\n` +
    (b.category || tags ? `    <div class="rv-tags">${b.category ? `<span class="rv-tag">${AREAS.esc(b.category)}</span>` : ''}${tags}</div>\n` : '') +
    `    <h1>${AREAS.esc(title)}</h1>\n    ${image}\n` +
    (excerpt ? `    <div class="text"><p>${AREAS.esc(excerpt)}</p></div>\n` : '') +
    (b.url ? `    <a class="back-list" href="${AREAS.esc(b.url)}" target="_blank" rel="noopener noreferrer">${tr(lang, 'blogViewOriginal')}</a><br>\n` : '') +
    `    <a class="back-list" href="${pageUrl(lang, '/blog')}">${tr(lang, 'blogPostBack')}</a>\n` +
    `    <section class="cta"><p>${tr(lang, 'productAsk')}<br><span style="font-weight:500;font-size:0.85rem">@@HOURS@@</span></p><a class="btn btn-primary" href="tel:@@PHONE_TEL@@">${tr(lang, 'ctaCall')}</a></section>\n  </main>`;
  const desc = (excerpt || '').replace(/\s+/g, ' ').slice(0, 150) || tr(lang, 'blogDesc');
  const pageTitle = `${title} | ${tr(lang, 'blogTitle')} | ${AREAS.SITE_NAME[lang]}`;
  const ld = AREAS.ldScript({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: title,
    description: desc,
    image: thumbSrc ? [thumbSrc] : undefined,
    datePublished: b.publishedAt ? new Date(b.publishedAt).toISOString() : undefined,
    inLanguage: LANG_META[lang].hreflang,
    mainEntityOfPage: cfg.siteUrl + pageUrl(lang, '/blog/' + b.id),
  });
  const seo = { title: pageTitle, head: AREAS.seoHead(cfg, lang, '/blog/' + b.id, pageTitle, desc, ld) };
  return pageShell(cfg, lang, seo, content, pageUrl(lang, '/blog'), '/blog/' + b.id, 'blog');
}

const CT_ICONS = {
  call: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92Z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-4.7 7.6 8.5 8.5 0 0 1-9.4-1l-4.4 1.4 1.4-4.4a8.5 8.5 0 0 1 1-9.4 8.38 8.38 0 0 1 7.6-4.7h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
};

/** One card on the /contact page: an icon, title, description, and a button (external link) or a plain badge (no reliable link, e.g. KakaoTalk). */
function ctCard(icon, title, desc, action) {
  return `    <div class="ct-card"><div class="ct-ic">${CT_ICONS[icon]}</div><h2>${title}</h2><p>${desc}</p>${action}</div>`;
}

/** Every way to reach the business in one place: phone, the on-site inquiry form, and (where configured) WhatsApp / LINE / KakaoTalk for customers abroad. */
function renderContact(cfg, lang) {
  lang = lang || 'ko';
  const links = cfg.links || {};
  const waId = links.whatsapp || '';
  const lineId = links.line || '';
  const kakaoId = links.kakao || '';
  const cards = [
    ctCard('call', tr(lang, 'ctCallTitle'), tr(lang, 'ctCallDesc'),
      `<a class="btn btn-primary" href="tel:@@PHONE_TEL@@">${tr(lang, 'ctCallBtn')}</a>`),
    ctCard('mail', tr(lang, 'ctOnlineTitle'), tr(lang, 'ctOnlineDesc'),
      `<a class="btn btn-primary" href="${pageUrl(lang, '/')}#inquiry">${tr(lang, 'ctOnlineBtn')}</a>`),
  ];
  // None of these have a reliable public deep link from a search id alone, so each shows a plain badge to search for.
  if (waId) cards.push(ctCard('chat', tr(lang, 'ctWaTitle'), tr(lang, 'ctWaDesc'), `<span class="ct-badge">@${AREAS.esc(waId)}</span>`));
  if (lineId) cards.push(ctCard('chat', tr(lang, 'ctLineTitle'), tr(lang, 'ctLineDesc'), `<span class="ct-badge">@${AREAS.esc(lineId)}</span>`));
  if (kakaoId) cards.push(ctCard('chat', tr(lang, 'ctKakaoTitle'), tr(lang, 'ctKakaoDesc'), `<span class="ct-badge">@${AREAS.esc(kakaoId)}</span>`));
  const content = `  <section class="head"><h1>${tr(lang, 'ctTitle')}</h1><p>${tr(lang, 'ctSub')}</p></section>\n` +
    `  <section class="ct-grid">\n${cards.join('\n')}\n  </section>`;
  const title = `${tr(lang, 'ctTitle')} | ${AREAS.SITE_NAME[lang]}`;
  const seo = { title, head: AREAS.seoHead(cfg, lang, '/contact', title, tr(lang, 'ctDesc'), '') };
  return pageShell(cfg, lang, seo, content, pageUrl(lang, '/'), '/contact', 'contact');
}

/** Product and work-review teasers shown on the home page (between the banner and the map); an empty list shows a short notice. */
function homeSections(extra, lang) {
  const out = [];
  const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const head = (id, title, path, label) =>
    `<div class="hm-head"><h2 id="${id}">${title}</h2><a class="hm-arrow" href="${pageUrl(lang, path)}" aria-label="${label}">${arrow}</a></div>`;
  const more = (path, label) => `<div class="hm-more"><a class="hm-more-btn" href="${pageUrl(lang, path)}">${label}</a></div>`;
  if (extra.showProducts !== false) {
    const cards = (extra.products || []).map((pd) => {
      const t = productText(pd, lang);
      const first = pd.photos[0];
      const img = first ? `<img src="/uploads/${first}" alt="${AREAS.esc(t.name)}" loading="lazy" decoding="async">` : '';
      return `      <a class="hm-card" href="${pageUrl(lang, '/products/' + pd.id)}"><div class="hm-pimg">${img}</div>` +
        `<div class="hm-ptext"><h3>${AREAS.esc(t.name)}</h3>` +
        (t.price ? `<div class="hm-price">${AREAS.esc(t.price)}</div>` : '') + '</div></a>';
    });
    out.push(`  <section class="hm-sec" aria-labelledby="hmProducts">\n    ${head('hmProducts', tr(lang, 'productsTitle'), '/products', tr(lang, 'moreProducts'))}\n` +
      (cards.length
        ? `    <div class="hm-grid hm-prod">\n${cards.join('\n')}\n    </div>\n    ${more('/products', tr(lang, 'moreProducts'))}\n`
        : `    <p class="hm-empty">${tr(lang, 'productsEmpty')}</p>\n`) + '  </section>');
  }
  if (extra.showReviews !== false) {
    const cards = (extra.reviews || []).map((rv) => {
      const t = reviewText(rv, lang);
      const first = rv.photos[0];
      const img = first ? `<img src="/uploads/${first}" alt="${AREAS.esc(t.title)}" loading="lazy" decoding="async">` : '';
      const excerpt = t.body.replace(/\s+/g, ' ').trim().slice(0, 120);
      return `      <a class="hm-rcard${first ? '' : ' no-photo'}" href="${pageUrl(lang, '/reviews/' + rv.id)}">${img}` +
        `<div class="hm-rover"><h3>${AREAS.esc(t.title)}</h3>` +
        (excerpt ? `<p class="hm-rtext">${AREAS.esc(excerpt)}</p>` : '') + '</div></a>';
    });
    out.push(`  <section class="hm-sec" aria-labelledby="hmReviews">\n    ${head('hmReviews', tr(lang, 'reviewsTitle'), '/reviews', tr(lang, 'moreReviews'))}\n` +
      (cards.length
        ? `    <div class="hm-grid hm-rev">\n${cards.join('\n')}\n    </div>\n    ${more('/reviews', tr(lang, 'moreReviews'))}\n`
        : `    <p class="hm-empty">${tr(lang, 'reviewsEmpty')}</p>\n`) + '  </section>');
  }
  return out.join('\n\n');
}

function heroSub(activeGs, lang) {
  const n = activeGs.length;
  if (lang === 'zh') {
    if (n === 0) return '我们正在筹备服务区域。留言后，我们会告知能否上门。';
    let tail;
    if (n === NAMES.length) tail = '目前首尔全区域均可上门服务。';
    else if (n === 1) tail = `目前主要在${AREAS.nm(activeGs[0], 'zh')}上门服务。`;
    else if (n <= 5) tail = `目前在${activeGs.map((g) => AREAS.nm(g, 'zh')).join('、')}上门服务。`;
    else tail = `目前在首尔${n}个区上门服务。`;
    return `${tail} 在一张地图上查看服务内容与区域。`;
  }
  if (lang === 'ja') {
    if (n === 0) return 'サービスエリアを準備中です。お問い合わせいただければ、訪問の可否をご案内します。';
    let tail;
    if (n === NAMES.length) tail = '現在、ソウル全域に出張しています。';
    else if (n === 1) tail = `現在は${AREAS.nm(activeGs[0], 'ja')}を中心に出張しています。`;
    else if (n <= 5) tail = `現在は${activeGs.map((g) => AREAS.nm(g, 'ja')).join('・')}で出張しています。`;
    else tail = `現在はソウル${n}区で出張しています。`;
    return `${tail} サービス内容と対応エリアを地図一枚でご覧いただけます。`;
  }
  if (lang === 'en') {
    if (n === 0) return "We're preparing our service areas. Send us a message and we'll let you know whether we can visit.";
    let tail;
    if (n === NAMES.length) tail = 'We currently serve all of Seoul.';
    else if (n === 1) tail = `We currently serve ${activeGs[0].nameEn}.`;
    else if (n <= 5) tail = `We currently serve ${activeGs.map((g) => g.nameEn).join(', ')}.`;
    else tail = `We currently serve ${n} districts in Seoul.`;
    return `${tail} See our services and coverage on a single map.`;
  }
  if (n === 0) return '서비스 지역을 준비하고 있어요. 문의를 남겨주시면 가능 여부를 안내해 드립니다.';
  let tail;
  if (n === NAMES.length) tail = '서울 전 지역에서 출장을 나가고 있어요.';
  else if (n === 1) tail = `지금은 ${activeGs[0].name} 위주로 출장을 나가고 있어요.`;
  else if (n <= 5) tail = `지금은 ${activeGs.map((g) => g.name).join(' · ')} 지역에서 출장을 나가고 있어요.`;
  else tail = `지금은 서울 ${n}개 구에서 출장을 나가고 있어요.`;
  return `${tail} 필요한 서비스와 진행 상황을 지도 한 장으로 보여드립니다.`;
}

function chips(gs, isActive, lang) {
  if (isActive) {
    return gs
      .map((g) => `            <button type="button" class="chip active" data-slug="${g.slug}" aria-expanded="false" aria-controls="detail-${g.slug}"><span class="dot"></span>${AREAS.esc(AREAS.nm(g, lang))}</button>`)
      .join('\n');
  }
  return gs.map((g) => `            <div class="chip"><span class="dot"></span>${AREAS.esc(AREAS.nm(g, lang))}</div>`).join('\n');
}

function labelText(g, lang) {
  if (lang === 'en') return g.nameEn.replace(/-gu$/, '');
  const name = AREAS.nm(g, lang);
  return name.length > 2 ? name.replace(/[구区]$/, '') : name;
}

/** Banner texts the admin has changed (escaped); anything left empty keeps the built-in text. */
function heroOverrides(cfg, lang) {
  const h = cfg.hero && cfg.hero[lang];
  const o = {};
  if (h) {
    if (h.l1) o.heroL1 = AREAS.esc(h.l1).replace(/\n/g, '<br>');
    if (h.l2) o.heroL2 = AREAS.esc(h.l2).replace(/\n/g, '<br>');
    if (h.sub) o.heroSub = AREAS.esc(h.sub).replace(/\n/g, '<br>');
  }
  return o;
}

function renderPublic(activeInput, cfg, contentMap, lang, extra) {
  lang = lang || 'ko';
  extra = extra || {};
  contentMap = contentMap || {};
  const activeSet = new Set(activeInput);
  const active = NAMES.filter((n) => activeSet.has(n)).map((n) => AREAS.BY_NAME[n]);
  const inactive = NAMES.filter((n) => !activeSet.has(n)).map((n) => AREAS.BY_NAME[n]);

  const groups = [];
  groups.push(
    '        <div class="group">\n' +
    `          <div class="group-head"><b>${tr(lang, 'groupOn')}</b><span>${tr(lang, 'districtCount', { N: active.length })}</span></div>\n` +
    (active.length
      ? `          <div class="chip-grid">\n${chips(active, true, lang)}\n          </div>\n          <div class="area-details">\n${active.map((g) => AREAS.detailCard(g, contentMap[g.name], lang)).join('\n')}\n          </div>\n`
      : `          <div class="chip-empty">${tr(lang, 'groupEmpty')}</div>\n`) +
    '        </div>'
  );
  if (inactive.length) {
    groups.push(
      '        <div class="group is-dim">\n' +
      `          <div class="group-head"><b>${tr(lang, 'groupOff')}</b><span>${tr(lang, 'districtCount', { N: inactive.length })}</span></div>\n` +
      `          <div class="chip-grid">\n${chips(inactive, false, lang)}\n          </div>\n` +
      '        </div>'
    );
  }

  const off = tr(lang, 'legendOff');
  const on = tr(lang, 'legendOn');
  const paths = [];
  for (const g of GU) {
    if (!activeSet.has(g.name)) {
      const a = AREAS.BY_NAME[g.name];
      paths.push(`          <path class="gu" tabindex="0" data-name="${g.name}" data-status="${off}" d="${g.d}"><title>${AREAS.nm(a, lang)} · ${off}</title></path>`);
    }
  }
  for (const g of GU) {
    if (activeSet.has(g.name)) {
      const a = AREAS.BY_NAME[g.name];
      paths.push(`          <path class="gu gu-active" tabindex="0" role="button" data-slug="${a.slug}" data-name="${g.name}" data-status="${on}" d="${g.d}" filter="url(#liftShadow)"><title>${AREAS.nm(a, lang)} · ${on}</title></path>`);
    }
  }

  const labels = active
    .map((a) => {
      const g = BY_NAME[a.name];
      const text = labelText(a, lang);
      const per = lang === 'en' ? 0.6 : 1;
      const font = Math.max(lang === 'en' ? 8 : 9, Math.min(14, (g.r * 2 * 0.92) / (text.length * per)));
      return `        <text class="gu-label" style="font-size:${font.toFixed(1)}px" x="${g.lx}" y="${g.ly}" text-anchor="middle" dominant-baseline="central">${AREAS.esc(text)}</text>`;
    })
    .join('\n');

  const seo = AREAS.homeSeo(cfg, active, lang);
  if (extra && extra.faq && extra.faq.length) {
    seo.head += '\n' + AREAS.ldScript({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      inLanguage: LANG_META[lang].hreflang,
      mainEntity: extra.faq.map((it) => ({ '@type': 'Question', name: trPick(it, 'question', lang), acceptedAnswer: { '@type': 'Answer', text: trPick(it, 'answer', lang) } })),
    });
  }
  const i18n = { sending: STR[lang].jsSending, success: STR[lang].jsSuccess, error: STR[lang].jsError, phone: STR[lang].jsPhone, rate: STR[lang].jsRate, submit: STR[lang].submit };
  const html = translate(publicTpl, lang, heroOverrides(cfg, lang));
  return fill(html, Object.assign(commonFill(cfg, lang), {
    '@@TITLE@@': AREAS.esc(seo.title),
    '@@SEO@@': seo.head,
    '@@GNB@@': gnbHtml(cfg, lang, 'areas', '/'),
    '@@HOME_SECTIONS@@': homeSections(extra, lang),
    '@@I18N_JSON@@': JSON.stringify(i18n).replace(/</g, '\\u003c'),
    '@@HERO_SUB@@': AREAS.esc(heroSub(active, lang)).replace(/\n/g, '<br>'),
    '@@GROUPS@@': groups.join('\n\n'),
    '@@GU_PATHS@@': paths.join('\n'),
    '@@GU_LABELS@@': labels,
  }));
}

function renderAdmin() {
  const adminPaths = GU
    .map((g) => `            <path class="gu" tabindex="0" data-name="${g.name}" d="${g.d}"><title>${g.name}</title></path>`)
    .join('\n');
  const script = '<script>\n' + adminScript.split('@@GU_NAMES@@').join(JSON.stringify(NAMES)) + '\n</script>';
  return fill(adminTpl, { '@@GU_PATHS@@': adminPaths, '@@ADMIN_SCRIPT@@': script });
}

function renderArea(slug, activeInput, cfg, contentMap, lang) {
  lang = lang || 'ko';
  contentMap = contentMap || {};
  const g = AREAS.BY_SLUG[slug];
  const activeSet = new Set(activeInput);
  if (!g || !activeSet.has(g.name)) return null;
  const X = AREAS.nm(g, lang);
  const D = AREAS.dongsOf(g, lang);
  const custom = contentMap[g.name];
  const text = AREAS.content(g, custom, cfg, lang);
  const seo = AREAS.areaSeo(g, cfg, custom, lang);
  const bodyHtml = text.body
    ? `<h2>${tr(lang, 'h2Body', { AREA_NAME: AREAS.esc(X) })}</h2>\n    <div class="body">${text.body.split(/\n{2,}/).map((p) => `<p>${AREAS.esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('')}</div>`
    : '';
  const services = AREAS.services(g, lang)
    .map((s) => `      <li><b>${AREAS.esc(s.title)}</b><span>${AREAS.esc(s.text)}</span></li>`)
    .join('\n');
  const neighbors = g.neighbors
    .map((n) => {
      const ng = AREAS.BY_NAME[n];
      const label = AREAS.nm(ng, lang);
      return activeSet.has(n)
        ? `<a href="${pageUrl(lang, '/area/' + ng.slug)}">${AREAS.esc(tr(lang, 'neighborLink', { NAME: label }))}</a>`
        : `<span>${AREAS.esc(label)} ${tr(lang, 'neighborSoon')}</span>`;
    })
    .join('');

  const common = commonFill(cfg, lang);
  const vars = { AREA_NAME: AREAS.esc(X), DONG_COUNT: String(D.length) };
  // translate tokens first, then substitute the page values they contain
  let html = translate(areaTpl, lang);
  html = fill(html, Object.assign({}, common, {
    '@@AREA_NAME@@': vars.AREA_NAME,
    '@@DONG_COUNT@@': vars.DONG_COUNT,
  }));
  return fill(html, {
    '@@TITLE@@': AREAS.esc(seo.title),
    '@@HEAD@@': seo.head,
    '@@GNB@@': gnbHtml(cfg, lang, 'areas', '/area/' + g.slug),
    '@@HEADLINE@@': AREAS.esc(text.headline),
    '@@INTRO@@': AREAS.esc(text.intro),
    '@@BODY@@': bodyHtml,
    '@@SERVICES@@': services,
    '@@DONG_CHIPS@@': D.map((d) => `<span>${AREAS.esc(d)}</span>`).join(''),
    '@@NEIGHBORS@@': neighbors,
  });
}

function renderSitemap(activeInput, cfg, reviewIds, productIds, blogIds) {
  const activeSet = new Set(activeInput);
  const paths = ['/', '/reviews', '/products', '/faq', '/guide', '/care', '/locations', '/blog', '/contact']
    .concat(NAMES.filter((n) => activeSet.has(n)).map((n) => '/area/' + AREAS.BY_NAME[n].slug))
    .concat((reviewIds || []).map((id) => '/reviews/' + id))
    .concat((productIds || []).map((id) => '/products/' + id))
    .concat((blogIds || []).map((id) => '/blog/' + id));
  const hint = (p) => {
    if (p === '/') return ['weekly', '1.0'];
    if (p === '/reviews' || p === '/products') return ['weekly', '0.7'];
    if (p.startsWith('/area/')) return ['weekly', '0.8'];
    return ['monthly', '0.6'];
  };
  const entry = (lang, p) => {
    const alts = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${cfg.siteUrl}${pageUrl(l, p)}"/>`).join('\n');
    const [freq, prio] = hint(p);
    return `  <url>\n    <loc>${cfg.siteUrl}${pageUrl(lang, p)}</loc>\n${alts}\n    <changefreq>${freq}</changefreq>\n    <priority>${prio}</priority>\n  </url>`;
  };
  const body = paths.flatMap((p) => LANGS.map((l) => entry(l, p))).join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + body + '\n</urlset>\n';
}

module.exports = { NAMES, renderPublic, renderAdmin, renderArea, renderSitemap, renderReviews, renderReview, renderProducts, renderProduct, renderFaq, renderGuide, renderCare, renderLocations, renderBlog, renderBlogPost, renderContact };
