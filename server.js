'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require('better-sqlite3');
const { STR, LANGS, pageUrl } = require('./lib/i18n');
const { NAMES, renderPublic, renderAdmin, renderArea, renderSitemap, renderReviews, renderReview, renderProducts, renderProduct, renderFaq, renderGuide, renderCare, renderLocations, renderBlog, renderBlogPost, renderContact } = require('./lib/render');
const AREAS = require('./lib/areas');
const { translateKo, translateKoToEn, primaryProvider } = require('./lib/translate');
const { createStore } = require('./lib/i18n-store');
const SEED_QA = require('./lib/seed-qa');
const SEED_CARE = require('./lib/seed-care');
const { notifyInquiry } = require('./lib/sms');
const { parseBranches, DEFAULT_BRANCHES_TEXT } = require('./lib/branches');
const { buildLlms } = require('./lib/llms');
const { parseBlogId, fetchNaverBlogPosts } = require('./lib/naver-blog');
const { buildCallStats, bySourceBreakdown } = require('./lib/call-stats');

const PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');

const ADMIN_USER = process.env.ADMIN_USER || 'admin';
let ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
let SESSION_SECRET = process.env.SESSION_SECRET;

const SITE = {
  phone: process.env.SITE_PHONE || '010-4555-6239',
  hours: process.env.SITE_HOURS || '연중무휴 24시간 상담',
  bizName: process.env.SITE_BIZ_NAME || '열쇠 지킴이, 열쇠지킴이24시',
  owner: process.env.SITE_OWNER || '이문술',
  bizNo: process.env.SITE_BIZ_NO || '120-09-12308',
  hoursEn: process.env.SITE_HOURS_EN || 'Open every day · 24-hour consultation',
  hoursByLang: {
    ko: process.env.SITE_HOURS || '연중무휴 24시간 상담',
    en: process.env.SITE_HOURS_EN || 'Open every day · 24-hour consultation',
    zh: '全年无休 · 24小时咨询',
    ja: '年中無休 · 24時間ご相談受付',
  },
  bizNameEn: process.env.SITE_BIZ_NAME_EN || 'Yeolsoe Jikimi 24 (열쇠지킴이24시)',
  ownerEn: process.env.SITE_OWNER_EN || '',
  links: {
    naver: process.env.SITE_LINK_NAVER || 'https://naver.me/GHLekCgj',
    daangn: process.env.SITE_LINK_DAANGN || 'https://www.daangn.com/kr/local-profile/hywk2pekt1xg/?referrer=share',
    google: process.env.SITE_LINK_GOOGLE || 'https://share.google/AgOHGXSDJYKfUwdaI',
    whatsapp: process.env.SITE_LINK_WHATSAPP || 'Yeolsoe_Jikimi_24h',
    line: process.env.SITE_LINK_LINE || 'Yeolsoe_Jikimi_24h',
    kakao: process.env.SITE_LINK_KAKAO || 'Yeolsoe_Jikimi_24h',
  },
  siteUrl: (process.env.SITE_URL || 'https://www.xn--2i4b2n54hnwa.com').replace(/\/+$/, ''),
  naverVerify: process.env.NAVER_SITE_VERIFICATION || 'fd368e75fcd75202ba1a187734be9ca69ba9f300',
  googleVerify: process.env.GOOGLE_SITE_VERIFICATION || '0LQ0XXaD3np-f8XKUl94gi6zI5A9nDaJTCO9VEVgg-k',
  metaPixelId: (process.env.META_PIXEL_ID || '1793694572116820').replace(/\D/g, ''),
  gtmId: /^GTM-[A-Z0-9]+$/.test(process.env.GTM_ID || 'GTM-W6LMVLWJ') ? (process.env.GTM_ID || 'GTM-W6LMVLWJ') : '',
};

const SITE_DEFAULTS = JSON.parse(JSON.stringify(SITE));

if (PROD && (!ADMIN_PASSWORD || !SESSION_SECRET)) {
  console.error('ADMIN_PASSWORD and SESSION_SECRET must be set in production.');
  process.exit(1);
}
if (!ADMIN_PASSWORD) {
  ADMIN_PASSWORD = 'admin1234';
  console.warn('[dev] ADMIN_PASSWORD not set - using the local default (admin / admin1234).');
}
if (!SESSION_SECRET) SESSION_SECRET = crypto.randomBytes(32).toString('hex');
if (PROD && !process.env.SITE_PHONE) console.warn('[warn] SITE_PHONE is not set - the site shows the placeholder number.');

/* ---------- database ---------- */

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, 'app.db'));
db.pragma('journal_mode = WAL');
db.exec(`
  CREATE TABLE IF NOT EXISTS inquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    region TEXT NOT NULL DEFAULT '',
    contact TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT '신규',
    source TEXT NOT NULL DEFAULT 'web',
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_inquiries_created ON inquiries(created_at DESC);
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS call_clicks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_call_clicks_created ON call_clicks(created_at DESC);
  CREATE TABLE IF NOT EXISTS area_content (
    name TEXT PRIMARY KEY,
    intro TEXT NOT NULL DEFAULT '',
    headline TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    intro_en TEXT NOT NULL DEFAULT '',
    headline_en TEXT NOT NULL DEFAULT '',
    body_en TEXT NOT NULL DEFAULT '',
    description_en TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL
  );
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    title_en TEXT NOT NULL DEFAULT '',
    body_en TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT '',
    service TEXT NOT NULL DEFAULT '',
    photos TEXT NOT NULL DEFAULT '[]',
    published INTEGER NOT NULL DEFAULT 1,
    posted_at TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_reviews_posted ON reviews(posted_at DESC, id DESC);
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    price TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    name_en TEXT NOT NULL DEFAULT '',
    price_en TEXT NOT NULL DEFAULT '',
    description_en TEXT NOT NULL DEFAULT '',
    photos TEXT NOT NULL DEFAULT '[]',
    published INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS qa_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    question TEXT NOT NULL DEFAULT '',
    answer TEXT NOT NULL DEFAULT '',
    question_en TEXT NOT NULL DEFAULT '',
    answer_en TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    published INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_qa_kind ON qa_items(kind, sort_order, id);
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS blog_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    thumbnail TEXT NOT NULL DEFAULT '',
    published INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS branches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    region TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    biz_no TEXT NOT NULL DEFAULT '',
    map_url TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    published INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_branches_sort ON branches(sort_order, id);
`);
const i18n = createStore(db);

/** Starter FAQ / "before we visit" content, inserted once so the pages are not empty on day one. */
(function seedQa() {
  if (db.prepare("SELECT value FROM settings WHERE key = 'qa_seeded'").get()) return;
  if (db.prepare('SELECT COUNT(*) AS n FROM qa_items').get().n === 0) {
    const ins = db.prepare(`INSERT INTO qa_items (kind, question, answer, question_en, answer_en, sort_order, published, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`);
    const order = { faq: 0, guide: 0 };
    const now = Date.now();
    for (const it of SEED_QA) {
      const id = ins.run(it.kind, it.ko.q, it.ko.a, it.en.q, it.en.a, ++order[it.kind], now, now).lastInsertRowid;
      for (const l of ['zh', 'ja']) {
        i18n.set('qa', id, 'question', l, it.ko.q, it[l].q);
        i18n.set('qa', id, 'answer', l, it.ko.a, it[l].a);
      }
    }
  }
  db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('qa_seeded', '1')").run();
})();

/** Starter "관리법" (care) content, seeded separately since it was added after the FAQ/guide seed already ran. */
(function seedCare() {
  if (db.prepare("SELECT value FROM settings WHERE key = 'care_seeded'").get()) return;
  if (db.prepare("SELECT COUNT(*) AS n FROM qa_items WHERE kind = 'care'").get().n === 0) {
    const ins = db.prepare(`INSERT INTO qa_items (kind, question, answer, question_en, answer_en, sort_order, published, created_at, updated_at)
      VALUES ('care', ?, ?, ?, ?, ?, 1, ?, ?)`);
    const now = Date.now();
    let order = 0;
    for (const it of SEED_CARE) {
      const id = ins.run(it.ko.q, it.ko.a, it.en.q, it.en.a, ++order, now, now).lastInsertRowid;
      for (const l of ['zh', 'ja']) {
        i18n.set('qa', id, 'question', l, it.ko.q, it[l].q);
        i18n.set('qa', id, 'answer', l, it.ko.a, it[l].a);
      }
    }
  }
  db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('care_seeded', '1')").run();
})();

/** Starter branch/office list, carried over from the old free-text "지사 안내" field so nothing is lost. */
(function seedBranches() {
  if (db.prepare("SELECT value FROM settings WHERE key = 'branches_seeded'").get()) return;
  if (db.prepare('SELECT COUNT(*) AS n FROM branches').get().n === 0) {
    const ins = db.prepare(`INSERT INTO branches (region, name, address, biz_no, map_url, description, sort_order, published, created_at, updated_at)
      VALUES (@region, @name, @address, @biz_no, @map_url, @description, @sort_order, 1, @now, @now)`);
    const now = Date.now();
    let order = 0;
    for (const r of parseBranches(DEFAULT_BRANCHES_TEXT)) {
      if (r.branches.length) {
        for (const b of r.branches) {
          ins.run({ region: r.title, name: b.name, address: '', biz_no: b.bizNo, map_url: b.map || '', description: b.desc, sort_order: ++order, now });
        }
      } else {
        ins.run({ region: r.title, name: '', address: '', biz_no: '', map_url: '', description: r.note, sort_order: ++order, now });
      }
    }
  }
  db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('branches_seeded', '1')").run();
})();

const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const contentCols = new Set(db.prepare('PRAGMA table_info(area_content)').all().map((c) => c.name));
for (const col of ['intro_en', 'headline_en', 'body_en', 'description_en']) {
  if (!contentCols.has(col)) db.exec(`ALTER TABLE area_content ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
}
const blogCols = new Set(db.prepare('PRAGMA table_info(blog_links)').all().map((c) => c.name));
for (const col of [
  "source TEXT NOT NULL DEFAULT 'manual'", "naver_log_no TEXT NOT NULL DEFAULT ''",
  "excerpt TEXT NOT NULL DEFAULT ''", "category TEXT NOT NULL DEFAULT ''", "tags TEXT NOT NULL DEFAULT ''",
  "naver_published_at INTEGER NOT NULL DEFAULT 0",
]) {
  const name = col.split(' ')[0];
  if (!blogCols.has(name)) db.exec(`ALTER TABLE blog_links ADD COLUMN ${col}`);
}
const callClickCols = new Set(db.prepare('PRAGMA table_info(call_clicks)').all().map((c) => c.name));
for (const col of ["source TEXT NOT NULL DEFAULT ''", "path TEXT NOT NULL DEFAULT ''", "ip TEXT NOT NULL DEFAULT ''"]) {
  const name = col.split(' ')[0];
  if (!callClickCols.has(name)) db.exec(`ALTER TABLE call_clicks ADD COLUMN ${col}`);
}
db.exec(`
  CREATE TABLE IF NOT EXISTS naver_excluded (
    log_no TEXT PRIMARY KEY,
    excluded_at INTEGER NOT NULL
  );
`);
db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('service_areas', ?)").run(JSON.stringify(['강남구']));

const STATUSES = ['신규', '연락함', '완료'];
const nameSet = new Set(NAMES);

const q = {
  insert: db.prepare('INSERT INTO inquiries (region, contact, message, source, created_at) VALUES (?, ?, ?, ?, ?)'),
  list: db.prepare('SELECT id, region, contact, message, note, status, source, created_at AS createdAt FROM inquiries ORDER BY created_at DESC, id DESC LIMIT 500'),
  setStatus: db.prepare('UPDATE inquiries SET status = ? WHERE id = ?'),
  setNote: db.prepare('UPDATE inquiries SET note = ? WHERE id = ?'),
  remove: db.prepare('DELETE FROM inquiries WHERE id = ?'),
  getSetting: db.prepare('SELECT value FROM settings WHERE key = ?'),
  reviewsAll: db.prepare('SELECT * FROM reviews ORDER BY posted_at DESC, id DESC'),
  reviewsPublished: db.prepare('SELECT * FROM reviews WHERE published = 1 ORDER BY posted_at DESC, id DESC LIMIT 100'),
  reviewById: db.prepare('SELECT * FROM reviews WHERE id = ?'),
  reviewInsert: db.prepare(`INSERT INTO reviews (title, body, title_en, body_en, region, service, photos, published, posted_at, created_at, updated_at)
    VALUES (@title, @body, @title_en, @body_en, @region, @service, @photos, @published, @posted_at, @created_at, @updated_at)`),
  reviewUpdate: db.prepare(`UPDATE reviews SET title = @title, body = @body, title_en = @title_en, body_en = @body_en, region = @region,
    service = @service, photos = @photos, published = @published, posted_at = @posted_at, updated_at = @updated_at WHERE id = @id`),
  reviewDelete: db.prepare('DELETE FROM reviews WHERE id = ?'),
  productsAll: db.prepare('SELECT * FROM products ORDER BY id DESC'),
  productsPublished: db.prepare('SELECT * FROM products WHERE published = 1 ORDER BY id DESC LIMIT 200'),
  productById: db.prepare('SELECT * FROM products WHERE id = ?'),
  productInsert: db.prepare(`INSERT INTO products (name, category, price, description, name_en, price_en, description_en, photos, published, created_at, updated_at)
    VALUES (@name, @category, @price, @description, @name_en, @price_en, @description_en, @photos, @published, @created_at, @updated_at)`),
  productUpdate: db.prepare(`UPDATE products SET name = @name, category = @category, price = @price, description = @description, name_en = @name_en,
    price_en = @price_en, description_en = @description_en, photos = @photos, published = @published, updated_at = @updated_at WHERE id = @id`),
  productDelete: db.prepare('DELETE FROM products WHERE id = ?'),
  blogAll: db.prepare('SELECT * FROM blog_links ORDER BY id DESC'),
  blogPublished: db.prepare('SELECT * FROM blog_links WHERE published = 1 ORDER BY id DESC LIMIT 100'),
  blogById: db.prepare('SELECT * FROM blog_links WHERE id = ?'),
  blogInsert: db.prepare(`INSERT INTO blog_links (title, url, thumbnail, published, created_at, updated_at)
    VALUES (@title, @url, @thumbnail, @published, @created_at, @updated_at)`),
  blogUpdate: db.prepare(`UPDATE blog_links SET title = @title, url = @url, thumbnail = @thumbnail, published = @published, updated_at = @updated_at WHERE id = @id`),
  blogDelete: db.prepare('DELETE FROM blog_links WHERE id = ?'),
  blogInsertSynced: db.prepare(`INSERT INTO blog_links (title, url, thumbnail, excerpt, category, tags, naver_published_at, published, source, naver_log_no, created_at, updated_at)
    VALUES (@title, @url, @thumbnail, @excerpt, @category, @tags, @naver_published_at, 1, 'naver', @log_no, @created_at, @updated_at)`),
  blogHasLogNo: db.prepare('SELECT 1 FROM blog_links WHERE naver_log_no = ? LIMIT 1'),
  blogThumbByLogNo: db.prepare('SELECT thumbnail FROM blog_links WHERE naver_log_no = ?'),
  blogSetThumbByLogNo: db.prepare(`UPDATE blog_links SET thumbnail = ? WHERE naver_log_no = ? AND thumbnail = ''`),
  blogSetExtraByLogNo: db.prepare(`UPDATE blog_links SET excerpt = ?, category = ?, tags = ?, naver_published_at = ?
    WHERE naver_log_no = ? AND excerpt = ''`),
  naverExcludedHas: db.prepare('SELECT 1 FROM naver_excluded WHERE log_no = ? LIMIT 1'),
  naverExclude: db.prepare('INSERT OR IGNORE INTO naver_excluded (log_no, excluded_at) VALUES (?, ?)'),
  branchesAll: db.prepare('SELECT * FROM branches ORDER BY sort_order, id'),
  branchesPublished: db.prepare('SELECT * FROM branches WHERE published = 1 ORDER BY sort_order, id'),
  branchById: db.prepare('SELECT * FROM branches WHERE id = ?'),
  branchMaxOrder: db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM branches'),
  branchInsert: db.prepare(`INSERT INTO branches (region, name, address, biz_no, map_url, description, sort_order, published, created_at, updated_at)
    VALUES (@region, @name, @address, @biz_no, @map_url, @description, @sort_order, @published, @created_at, @updated_at)`),
  branchUpdate: db.prepare(`UPDATE branches SET region = @region, name = @name, address = @address, biz_no = @biz_no, map_url = @map_url,
    description = @description, published = @published, updated_at = @updated_at WHERE id = @id`),
  branchSetOrder: db.prepare('UPDATE branches SET sort_order = ? WHERE id = ?'),
  branchDelete: db.prepare('DELETE FROM branches WHERE id = ?'),
  qaByKind: db.prepare('SELECT * FROM qa_items WHERE kind = ? ORDER BY sort_order, id'),
  qaPublished: db.prepare('SELECT * FROM qa_items WHERE kind = ? AND published = 1 ORDER BY sort_order, id'),
  qaById: db.prepare('SELECT * FROM qa_items WHERE id = ?'),
  qaMax: db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM qa_items WHERE kind = ?'),
  qaInsert: db.prepare(`INSERT INTO qa_items (kind, question, answer, question_en, answer_en, sort_order, published, created_at, updated_at)
    VALUES (@kind, @question, @answer, @question_en, @answer_en, @sort_order, @published, @created_at, @updated_at)`),
  qaUpdate: db.prepare(`UPDATE qa_items SET question = @question, answer = @answer, question_en = @question_en, answer_en = @answer_en,
    published = @published, updated_at = @updated_at WHERE id = @id`),
  qaSetOrder: db.prepare('UPDATE qa_items SET sort_order = ? WHERE id = ?'),
  qaDelete: db.prepare('DELETE FROM qa_items WHERE id = ?'),
  contentAll: db.prepare('SELECT * FROM area_content'),
  contentUpsert: db.prepare(`INSERT INTO area_content (name, intro, headline, body, description, intro_en, headline_en, body_en, description_en, updated_at)
    VALUES (@name, @intro, @headline, @body, @description, @intro_en, @headline_en, @body_en, @description_en, @updated_at)
    ON CONFLICT(name) DO UPDATE SET intro = @intro, headline = @headline, body = @body, description = @description,
      intro_en = @intro_en, headline_en = @headline_en, body_en = @body_en, description_en = @description_en, updated_at = @updated_at`),
  contentDelete: db.prepare('DELETE FROM area_content WHERE name = ?'),
  putSetting: db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'),
};

// Branches live in their own table (admin-managed); this makes SITE.branchRegions always read the current data,
// the same way footerHtml/renderLocations already expect it, with no caching to go stale.
Object.defineProperty(SITE, 'branchRegions', { get: () => getBranchRegions(), enumerable: true });

/** Published products and reviews for the home page (one row of the newest items; counts are totals). */
function homeExtra() {
  const reviews = q.reviewsPublished.all().map(rowToReview);
  const products = q.productsPublished.all().map(rowToProduct);
  return { faq: q.qaPublished.all('faq').map(rowToQa).slice(0, 8), reviewCount: reviews.length, productCount: products.length, reviews: reviews.slice(0, 3), products: products.slice(0, 5), showProducts: SITE.show.products, showReviews: SITE.show.reviews };
}

/* ---------- editable site settings (admin) ---------- */

const PHONE_RE = /^[0-9+\-\s()]{5,20}$/;
const URL_RE = /^https?:\/\/[^\s<>"']{3,300}$/i;
const emptyTr = () => ({ hours: '', l1: '', l2: '', sub: '' });
const emptySiteConfig = () => ({
  phone: '', hours: '', bizName: '', owner: '', bizNo: '',
  links: { naver: '', daangn: '', google: '', whatsapp: '', line: '', kakao: '' },
  hero: { l1: '', l2: '', sub: '' },
  tr: { en: emptyTr(), zh: emptyTr(), ja: emptyTr() },
  show: { products: true, reviews: true, dock: true },
});

function loadSiteConfig() {
  const c = emptySiteConfig();
  try {
    const row = q.getSetting.get('site_config');
    if (!row) return c;
    const saved = JSON.parse(row.value);
    Object.assign(c, saved);
    // settings saved before Chinese / Japanese existed kept their English text in hoursEn / heroEn
    c.tr = Object.assign({ en: emptyTr(), zh: emptyTr(), ja: emptyTr() }, saved.tr || {});
    if (!saved.tr && (saved.hoursEn || saved.heroEn)) {
      c.tr.en = { hours: saved.hoursEn || '', l1: (saved.heroEn || {}).l1 || '', l2: (saved.heroEn || {}).l2 || '', sub: (saved.heroEn || {}).sub || '' };
    }
    return c;
  } catch (e) {
    return c;
  }
}

/** Copies the saved admin settings over the built-in defaults on the shared SITE object. */
function applySiteConfig(c) {
  const D = SITE_DEFAULTS;
  const hero = c.hero || {};
  const t = c.tr || {};
  SITE.phone = c.phone || D.phone;
  SITE.hoursByLang = {
    ko: c.hours || D.hoursByLang.ko,
    en: (c.hours && t.en && t.en.hours) || D.hoursByLang.en,
    zh: (c.hours && t.zh && t.zh.hours) || D.hoursByLang.zh,
    ja: (c.hours && t.ja && t.ja.hours) || D.hoursByLang.ja,
  };
  SITE.hours = SITE.hoursByLang.ko;
  SITE.hoursEn = SITE.hoursByLang.en;
  SITE.bizName = c.bizName || D.bizName;
  SITE.owner = c.owner || D.owner;
  SITE.bizNo = c.bizNo || D.bizNo;
  SITE.links = {
    naver: (c.links && c.links.naver) || D.links.naver,
    daangn: (c.links && c.links.daangn) || D.links.daangn,
    google: (c.links && c.links.google) || D.links.google,
    whatsapp: (c.links && c.links.whatsapp) || D.links.whatsapp,
    line: (c.links && c.links.line) || D.links.line,
    kakao: (c.links && c.links.kakao) || D.links.kakao,
  };
  const pick = (o) => ({ l1: (o || {}).l1, l2: (o || {}).l2, sub: (o || {}).sub });
  SITE.hero = hero.l1 || hero.l2 || hero.sub
    ? { ko: pick(hero), en: pick(t.en), zh: pick(t.zh), ja: pick(t.ja) }
    : null;
  SITE.show = Object.assign({ products: true, reviews: true, dock: true }, c.show || {});
}

function siteConfigInput(body) {
  const b = body || {};
  const links = b.links || {};
  const link = (v) => { const t = str(v, 300); return URL_RE.test(t) ? t : ''; };
  const linkId = (v) => { const t = str(v, 40).replace(/^@/, '').trim(); return /^[A-Za-z0-9_.\-]{2,40}$/.test(t) ? t : ''; };
  const phone = str(b.phone, 20);
  if (phone && !PHONE_RE.test(phone)) return { error: '전화번호는 숫자와 - 만 입력해 주세요.' };
  const bizNo = str(b.bizNo, 20);
  if (bizNo && !/^[0-9-]{10,14}$/.test(bizNo)) return { error: '사업자등록번호는 숫자와 - 만 입력해 주세요. (예: 123-45-67890)' };
  const hero = b.hero || {};
  const show = b.show || {};
  return {
    config: Object.assign(emptySiteConfig(), {
      phone, hours: str(b.hours, 60), bizName: str(b.bizName, 80), owner: str(b.owner, 40), bizNo,
      links: {
        naver: link(links.naver), daangn: link(links.daangn), google: link(links.google),
        whatsapp: linkId(links.whatsapp), line: linkId(links.line), kakao: linkId(links.kakao),
      },
      hero: { l1: str(hero.l1, 60), l2: str(hero.l2, 60), sub: str(hero.sub, 160) },
      show: { products: show.products !== false, reviews: show.reviews !== false, dock: show.dock !== false },
    }),
  };
}

/** English / Chinese / Japanese versions of the changed Korean texts; unchanged ones reuse the saved translation. */
async function translateSiteConfig(prev, next) {
  let failed = false;
  const sources = { hours: next.hours, l1: next.hero.l1, l2: next.hero.l2, sub: next.hero.sub };
  const before = { hours: prev.hours, l1: (prev.hero || {}).l1, l2: (prev.hero || {}).l2, sub: (prev.hero || {}).sub };
  await Promise.all(['en', 'zh', 'ja'].map(async (lang) => {
    const old = (prev.tr && prev.tr[lang]) || emptyTr();
    for (const [field, now] of Object.entries(sources)) {
      if (!now) { next.tr[lang][field] = ''; continue; }
      if (before[field] === now && old[field]) { next.tr[lang][field] = old[field]; continue; }
      try { next.tr[lang][field] = (await translateKo(now, lang)).text; } catch (err) { console.warn('[translate] failed:', err.message); failed = true; }
    }
  }));
  return failed;
}

function siteDefaultsForAdmin() {
  return {
    phone: SITE_DEFAULTS.phone, hours: SITE_DEFAULTS.hours, bizName: SITE_DEFAULTS.bizName, owner: SITE_DEFAULTS.owner, bizNo: SITE_DEFAULTS.bizNo,
    links: SITE_DEFAULTS.links, hero: { l1: STR.ko.heroL1, l2: STR.ko.heroL2, sub: STR.ko.heroSub },
  };
}

applySiteConfig(loadSiteConfig());

function getAreas() {
  try {
    const raw = JSON.parse(q.getSetting.get('service_areas').value);
    return NAMES.filter((n) => raw.includes(n));
  } catch (e) {
    return [];
  }
}

const SERVICE_KEYS = ['install', 'key', 'repair', 'unlock', 'other'];
const PHOTO_RE = /^[a-f0-9]{24}\.jpg$/;

function rowToReview(row) {
  let photos = [];
  try { photos = JSON.parse(row.photos).filter((f) => PHOTO_RE.test(f)); } catch (e) { /* keep empty */ }
  return {
    id: row.id, title: row.title, body: row.body, titleEn: row.title_en, bodyEn: row.body_en,
    region: row.region, service: row.service, photos, published: !!row.published, postedAt: row.posted_at,
    tr: Object.assign({ en: { title: row.title_en, body: row.body_en } }, i18n.get('review', row.id)),
  };
}

const PRODUCT_CATEGORIES = ['lock', 'key', 'other'];

function rowToProduct(row) {
  let photos = [];
  try { photos = JSON.parse(row.photos).filter((f) => PHOTO_RE.test(f)); } catch (e) { /* keep empty */ }
  return {
    id: row.id, name: row.name, category: row.category, price: row.price, description: row.description,
    nameEn: row.name_en, priceEn: row.price_en, descriptionEn: row.description_en,
    photos, published: !!row.published,
    tr: Object.assign({ en: { name: row.name_en, price: row.price_en, description: row.description_en } }, i18n.get('product', row.id)),
  };
}

function productInput(body, prevPhotos) {
  const name = str(body.name, 120);
  if (!name) return { error: '제품 이름을 입력해 주세요.' };
  const photos = Array.isArray(body.photos)
    ? body.photos.filter((f, i, a) => typeof f === 'string' && PHOTO_RE.test(f) && a.indexOf(f) === i && fs.existsSync(path.join(UPLOAD_DIR, f))).slice(0, 8)
    : prevPhotos || [];
  return {
    name, category: PRODUCT_CATEGORIES.includes(body.category) ? body.category : '',
    price: str(body.price, 60), description: str(body.description, 8000), photos, published: body.published === false ? 0 : 1,
  };
}

function rowToBlog(row) {
  const thumb = row.thumbnail || '';
  return {
    id: row.id, title: row.title, url: row.url,
    thumbnail: PHOTO_RE.test(thumb) || /^https:\/\//i.test(thumb) ? thumb : '',
    published: !!row.published,
    source: row.source || 'manual', naverLogNo: row.naver_log_no || '',
    excerpt: row.excerpt || '', category: row.category || '',
    tags: row.tags ? row.tags.split(',').filter(Boolean) : [],
    publishedAt: row.naver_published_at || row.created_at || 0,
  };
}

function blogInput(body, prevThumbnail) {
  const title = str(body.title, 120);
  if (!title) return { error: '글 제목을 입력해 주세요.' };
  const url = str(body.url, 500);
  if (!URL_RE.test(url)) return { error: '링크 주소(https://로 시작)를 입력해 주세요.' };
  const thumbnail = typeof body.thumbnail === 'string' && PHOTO_RE.test(body.thumbnail) && fs.existsSync(path.join(UPLOAD_DIR, body.thumbnail))
    ? body.thumbnail
    : (prevThumbnail || '');
  return { title, url, thumbnail, published: body.published === false ? 0 : 1 };
}

/**
 * Hotlinking Naver's thumbnail CDN straight from our pages is unreliable - some URLs are already dead,
 * and live ones intermittently fail when every visitor's browser re-fetches them (Naver's CDN appears to
 * rate-limit or otherwise reject some of these cross-site requests). Downloading once server-side and
 * serving our own cached copy from /uploads/ avoids both. Returns '' on any failure (dead link, wrong
 * format, etc.) so the post just falls back to showing no thumbnail instead of a broken image.
 * Only JPEG is kept - that's the only format /uploads/ (and PHOTO_RE) can serve.
 */
async function downloadThumbnail(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100 || buf.length > 4 * 1024 * 1024) return '';
    if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return ''; // not a JPEG
    const file = crypto.randomBytes(12).toString('hex') + '.jpg';
    fs.writeFileSync(path.join(UPLOAD_DIR, file), buf);
    return file;
  } catch (e) {
    return '';
  }
}

/**
 * Pull the newest posts from the configured Naver blog and add any we haven't seen yet.
 * Skips posts the admin deliberately deleted (recorded in naver_excluded) so they don't come back.
 * Resolves to { added, total, error } and never throws - callers (startup timer, admin button) can ignore failures.
 */
async function syncNaverBlog() {
  const result = { added: 0, total: 0, error: null };
  const blogId = parseBlogId((q.getSetting.get('naver_blog_id') || {}).value || '');
  if (!blogId) { result.error = 'not-configured'; return result; }
  try {
    const posts = await fetchNaverBlogPosts(blogId);
    result.total = posts.length;
    for (const p of posts) {
      const existingRow = q.blogThumbByLogNo.get(p.logNo);
      if (p.thumbnail && existingRow && !existingRow.thumbnail) { // only the first time - avoid re-downloading on every poll
        const file = await downloadThumbnail(p.thumbnail);
        if (file) q.blogSetThumbByLogNo.run(file, p.logNo); // backfill posts synced before thumbnails were captured
      }
      q.blogSetExtraByLogNo.run(p.excerpt || '', p.category || '', (p.tags || []).join(','), p.publishedAt || 0, p.logNo); // ditto for excerpt/category/tags
    }
    const fresh = posts.filter((p) => !q.blogHasLogNo.get(p.logNo) && !q.naverExcludedHas.get(p.logNo));
    const now = Date.now();
    for (const p of fresh.reverse()) { // oldest-of-the-batch first, so id DESC still reads newest-first
      const thumbnail = p.thumbnail ? await downloadThumbnail(p.thumbnail) : '';
      q.blogInsertSynced.run({
        title: p.title, url: p.url, thumbnail, excerpt: p.excerpt || '', category: p.category || '',
        tags: (p.tags || []).join(','), naver_published_at: p.publishedAt || 0, log_no: p.logNo, created_at: now, updated_at: now,
      });
      result.added++;
    }
  } catch (err) {
    result.error = err.message;
  }
  q.putSetting.run('naver_blog_last_sync', JSON.stringify({ at: Date.now(), added: result.added, total: result.total, error: result.error }));
  return result;
}

/** One-time cleanup for posts synced before thumbnails were downloaded locally (they still hold a dead hotlinked URL). */
async function migrateHotlinkedThumbnails() {
  const rows = db.prepare("SELECT id, thumbnail FROM blog_links WHERE thumbnail LIKE 'http%'").all();
  for (const row of rows) {
    const file = await downloadThumbnail(row.thumbnail);
    db.prepare('UPDATE blog_links SET thumbnail = ? WHERE id = ?').run(file, row.id);
  }
}

function rowToBranch(row) {
  return {
    id: row.id, region: row.region, name: row.name, address: row.address,
    bizNo: row.biz_no, map: row.map_url, description: row.description,
    published: !!row.published, sortOrder: row.sort_order,
  };
}

function branchInput(body) {
  const region = str(body.region, 40);
  if (!region) return { error: '지사 이름을 입력해 주세요. (예: 서울 지사)' };
  const name = str(body.name, 60);
  const description = str(body.description, 300);
  if (!name && !description) return { error: '지점 이름 또는 안내 문구 중 하나는 입력해 주세요.' };
  const bizNo = str(body.bizNo, 20);
  if (bizNo && !/^[0-9-]{10,14}$/.test(bizNo)) return { error: '사업자등록번호는 숫자와 - 만 입력해 주세요. (예: 123-45-67890)' };
  const map = str(body.map, 500);
  if (map && !URL_RE.test(map)) return { error: '네이버 지도 링크는 https:// 로 시작하는 주소여야 해요.' };
  return {
    region, name, address: str(body.address, 200), biz_no: bizNo, map_url: map, description,
    published: body.published === false ? 0 : 1,
  };
}

/** Published branches grouped by region, in display order; a region with no named branches shows its first row's text as a note. */
function getBranchRegions() {
  const regions = [];
  for (const row of q.branchesPublished.all()) {
    let r = regions.find((x) => x.title === row.region);
    if (!r) { r = { title: row.region, note: '', branches: [] }; regions.push(r); }
    if (!row.name) { if (row.description) r.note = row.description; continue; }
    r.branches.push({ name: row.name, desc: row.description, bizNo: row.biz_no, map: row.map_url, address: row.address });
  }
  return regions;
}

/** Plain prices need no machine translation: 148,000원 -> 148,000 韩元 / 148,000 ウォン. */
function productPre(field, text, lang) {
  if (field !== 'price' || !/^[\d,.\s]+원?$/.test(text)) return null;
  const num = text.replace(/\s*원$/, '').trim();
  return lang === 'zh' ? `${num} 韩元` : `${num} ウォン`;
}

async function translateProduct(prev, next) {
  const out = { name_en: '', price_en: '', description_en: '' };
  let failed = false;
  for (const [src, dst] of [['name', 'name_en'], ['price', 'price_en'], ['description', 'description_en']]) {
    if (!next[src]) continue;
    if (prev && prev[src] === next[src] && prev[dst]) { out[dst] = prev[dst]; continue; }
    if (src === 'price' && /^[\d,.\s]+원?$/.test(next[src])) { out[dst] = 'KRW ' + next[src].replace(/\s*원$/, '').trim(); continue; }
    try { out[dst] = (await translateKoToEn(next[src])).text; } catch (err) { console.warn('[translate] failed:', err.message); failed = true; }
  }
  return { out, failed };
}

function removeUpload(file) {
  if (PHOTO_RE.test(file)) fs.unlink(path.join(UPLOAD_DIR, file), () => {});
}

function reviewInput(body, prevPhotos) {
  const title = str(body.title, 120);
  if (!title) return { error: '제목을 입력해 주세요.' };
  const region = typeof body.region === 'string' && nameSet.has(body.region) ? body.region : '';
  const service = SERVICE_KEYS.includes(body.service) ? body.service : '';
  const photos = Array.isArray(body.photos)
    ? body.photos.filter((f, i, a) => typeof f === 'string' && PHOTO_RE.test(f) && a.indexOf(f) === i && fs.existsSync(path.join(UPLOAD_DIR, f))).slice(0, 12)
    : prevPhotos || [];
  const postedAt = /^\d{4}-\d{2}-\d{2}$/.test(body.postedAt || '') && !isNaN(new Date(body.postedAt + 'T00:00:00Z'))
    ? body.postedAt
    : new Date().toISOString().slice(0, 10);
  return { title, body: str(body.body, 8000), region, service, photos, published: body.published === false ? 0 : 1, posted_at: postedAt };
}

async function translateReview(prev, next) {
  const out = { title_en: '', body_en: '' };
  let failed = false;
  for (const [src, dst] of [['title', 'title_en'], ['body', 'body_en']]) {
    if (!next[src]) continue;
    if (prev && prev[src] === next[src] && prev[dst]) { out[dst] = prev[dst]; continue; }
    try { out[dst] = (await translateKoToEn(next[src])).text; } catch (err) { console.warn('[translate] failed:', err.message); failed = true; }
  }
  return { out, failed };
}

/** Photos uploaded in an editor but never saved into a review or product are removed after a day. */
function cleanOrphanUploads() {
  const used = new Set();
  for (const row of q.reviewsAll.all()) rowToReview(row).photos.forEach((f) => used.add(f));
  for (const row of q.productsAll.all()) rowToProduct(row).photos.forEach((f) => used.add(f));
  for (const row of q.blogAll.all()) { const t = rowToBlog(row).thumbnail; if (t) used.add(t); }
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const f of fs.readdirSync(UPLOAD_DIR)) {
    if (!PHOTO_RE.test(f) || used.has(f)) continue;
    try { if (fs.statSync(path.join(UPLOAD_DIR, f)).mtimeMs < cutoff) fs.unlinkSync(path.join(UPLOAD_DIR, f)); } catch (e) { /* ignore */ }
  }
}

function readBuffer(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(httpError(413, '사진 용량이 너무 커요.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const CONTENT_FIELDS = ['intro', 'headline', 'body', 'description', 'intro_en', 'headline_en', 'body_en', 'description_en'];

/** Admin-written district text. Chinese / Japanese versions are added as intro_zh, intro_ja, ... */
function getContentMap() {
  const map = {};
  for (const row of q.contentAll.all()) {
    const m = Object.assign({}, row);
    const t = i18n.get('area', row.name);
    for (const l of ['zh', 'ja']) for (const f of ['intro', 'headline', 'body', 'description']) m[`${f}_${l}`] = t[l][f] || '';
    map[row.name] = m;
  }
  return map;
}

const QA_KINDS = ['faq', 'guide', 'care'];

function rowToQa(row) {
  return {
    id: row.id, kind: row.kind, question: row.question, answer: row.answer, published: !!row.published, sort: row.sort_order,
    tr: Object.assign({ en: { question: row.question_en, answer: row.answer_en } }, i18n.get('qa', row.id)),
  };
}

function qaInput(body) {
  const question = str(body.question, 200);
  if (!question) return { error: '제목(질문)을 입력해 주세요.' };
  return { question, answer: str(body.answer, 4000), published: body.published === false ? 0 : 1 };
}

/** English translation (columns) plus Chinese / Japanese (i18n store) for a FAQ or checklist item. */
async function translateQa(id, prev, next) {
  const out = { question_en: '', answer_en: '' };
  let failed = false;
  for (const [src, dst] of [['question', 'question_en'], ['answer', 'answer_en']]) {
    if (!next[src]) continue;
    if (prev && prev[src] === next[src] && prev[dst]) { out[dst] = prev[dst]; continue; }
    try { out[dst] = (await translateKoToEn(next[src])).text; } catch (err) { console.warn('[translate] failed:', err.message); failed = true; }
  }
  return { out, failed };
}

function setAreas(list) {
  const clean = NAMES.filter((n) => list.includes(n));
  q.putSetting.run('service_areas', JSON.stringify(clean));
  return clean;
}

/* ---------- helpers ---------- */

const adminHtml = renderAdmin();
const llmsTxt = fs.readFileSync(path.join(__dirname, 'static', 'llms.txt'), 'utf8');
const SITE_ASSETS = {};
for (const [route, file, type] of [
  ['/og-cover.png', 'og-cover.png', 'image/png'],
  ['/hero-doorlock.png', 'hero-doorlock.png', 'image/png'],
  ['/apple-touch-icon.png', 'apple-touch-icon.png', 'image/png'],
  ['/favicon-32.png', 'favicon-32.png', 'image/png'],
  ['/favicon-16.png', 'favicon-16.png', 'image/png'],
  ['/favicon.ico', 'favicon-32.png', 'image/png'],
]) SITE_ASSETS[route] = { body: fs.readFileSync(path.join(__dirname, 'static', file)), type };

function makeLimiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, arr] of hits) {
      const fresh = arr.filter((t) => now - t < windowMs);
      if (fresh.length) hits.set(k, fresh); else hits.delete(k);
    }
  }, 10 * 60 * 1000).unref();
  return (key) => {
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) { hits.set(key, arr); return false; }
    arr.push(now);
    hits.set(key, arr);
    return true;
  };
}

const loginLimit = makeLimiter(10, 10 * 60 * 1000);
const inquiryLimit = makeLimiter(5, 10 * 60 * 1000);
const inquiryGlobalLimit = makeLimiter(200, 60 * 60 * 1000);
const callClickLimit = makeLimiter(20, 10 * 60 * 1000);
const callClickGlobalLimit = makeLimiter(2000, 60 * 60 * 1000);

function clientIp(req) {
  const real = req.headers['x-real-ip'];
  if (real) return String(real);
  const xff = req.headers['x-forwarded-for'];
  if (xff) {
    const parts = String(xff).split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return req.socket.remoteAddress || 'unknown';
}

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (SITE.metaPixelId ? ' https://connect.facebook.net' : '') + (SITE.gtmId ? ' https://www.googletagmanager.com' : ''),
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data: blob: https://*.pstatic.net" + (SITE.metaPixelId ? ' https://www.facebook.com' : '') + (SITE.gtmId ? ' https://www.googletagmanager.com https://www.google-analytics.com https://www.google.com' : ''),
  "connect-src 'self'" + (SITE.metaPixelId ? ' https://www.facebook.com https://connect.facebook.net' : '') + (SITE.gtmId ? ' https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://www.google.com https://analytics.google.com' : ''),
].concat((SITE.gtmId || SITE.metaPixelId) ? [
  "frame-src 'self'" + (SITE.gtmId ? ' https://www.googletagmanager.com' : '') + (SITE.metaPixelId ? ' https://www.facebook.com' : ''),
] : []).concat([
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'" + (SITE.metaPixelId ? ' https://www.facebook.com' : ''),
]);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': CSP_DIRECTIVES.join('; '),
};

function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({}, SECURITY_HEADERS, headers));
  res.end(body);
}

function sendJson(res, status, obj, headers) {
  send(res, status, JSON.stringify(obj), Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers));
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(httpError(413, '내용이 너무 길어요.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJson(req) {
  if (!String(req.headers['content-type'] || '').includes('application/json')) throw httpError(415, 'JSON 요청만 받을 수 있어요.');
  const origin = req.headers.origin;
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch (e) { /* invalid origin */ }
    if (host !== req.headers.host) throw httpError(403, '허용되지 않은 요청이에요.');
  }
  const raw = await readBody(req, 32 * 1024);
  try { return JSON.parse(raw || '{}'); } catch (e) { throw httpError(400, '요청 형식이 올바르지 않아요.'); }
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/* ---------- sessions ---------- */

const COOKIE = 'yj_sid';
const SESSION_MS = 12 * 60 * 60 * 1000;

const sign = (s) => crypto.createHmac('sha256', SESSION_SECRET).update(s).digest('base64url');

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function makeSession(user) {
  const payload = Buffer.from(JSON.stringify({ u: user, exp: Date.now() + SESSION_MS })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function readSession(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.exp > Date.now() ? data : null;
  } catch (e) {
    return null;
  }
}

function cookieHeader(req, value, maxAgeSec) {
  const secure = PROD || String(req.headers['x-forwarded-proto'] || '').includes('https');
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure ? '; Secure' : ''}`;
}

/* ---------- routes ---------- */

const HTML_HEADERS = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' };
const PUBLIC_KO_RE = /^(\/|\/index\.html|\/(area|reviews|products|blog)\/[^/]+\/?|\/(reviews|products|faq|guide|care|locations|blog|contact)\/?)$/;

function notFoundPage(lang) {
  const msg = lang === 'ko' ? '페이지를 찾을 수 없어요.' : 'Page not found.';
  const back = lang === 'ko' ? '홈으로 가기' : 'Back to home';
  return { status: 404, html: `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>${msg}</title><p style="font-family:sans-serif;padding:40px">${msg} <a href="${pageUrl(lang, '/')}">${back}</a></p>` };
}

/** Renders one public page. `rest` is the path without the language prefix. Resolves { status, html } or null. */
function publicPage(lang, rest) {
  const clean = rest.length > 1 ? rest.replace(/\/+$/, '') : rest;
  const ok = (html) => ({ status: 200, html });
  let m;
  if (clean === '/' || (lang === 'ko' && clean === '/index.html')) return ok(renderPublic(getAreas(), SITE, getContentMap(), lang, homeExtra()));
  if ((m = clean.match(/^\/area\/([^/]+)$/))) {
    const html = renderArea(decodeURIComponent(m[1]), getAreas(), SITE, getContentMap(), lang);
    return html ? ok(html) : notFoundPage(lang);
  }
  if (clean === '/reviews') return ok(renderReviews(q.reviewsPublished.all().map(rowToReview), SITE, lang));
  if ((m = clean.match(/^\/reviews\/(\d+)$/))) {
    const row = q.reviewById.get(Number(m[1]));
    return row && row.published ? ok(renderReview(rowToReview(row), SITE, lang)) : notFoundPage(lang);
  }
  if (clean === '/products') return ok(renderProducts(q.productsPublished.all().map(rowToProduct), SITE, lang));
  if ((m = clean.match(/^\/products\/(\d+)$/))) {
    const row = q.productById.get(Number(m[1]));
    return row && row.published ? ok(renderProduct(rowToProduct(row), SITE, lang)) : notFoundPage(lang);
  }
  if (clean === '/faq') return ok(renderFaq(q.qaPublished.all('faq').map(rowToQa), SITE, lang));
  if (clean === '/guide') return ok(renderGuide(q.qaPublished.all('guide').map(rowToQa), SITE, lang));
  if (clean === '/care') return ok(renderCare(q.qaPublished.all('care').map(rowToQa), SITE, lang));
  if (clean === '/locations') return ok(renderLocations(SITE.branchRegions, SITE, lang));
  if (clean === '/blog') return ok(renderBlog(q.blogPublished.all().map(rowToBlog), SITE, lang));
  if ((m = clean.match(/^\/blog\/(\d+)$/))) {
    const row = q.blogById.get(Number(m[1]));
    return row && row.published ? ok(renderBlogPost(rowToBlog(row), SITE, lang)) : notFoundPage(lang);
  }
  if (clean === '/contact') return ok(renderContact(SITE, lang));
  return lang === 'ko' ? null : notFoundPage(lang);
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const method = req.method === 'HEAD' ? 'GET' : req.method;

  // uploaded photos
  if (method === 'GET' && p.startsWith('/uploads/')) {
    const file = p.slice(9);
    if (!PHOTO_RE.test(file)) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' });
    const full = path.join(UPLOAD_DIR, file);
    if (!fs.existsSync(full)) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' });
    return send(res, 200, fs.readFileSync(full), { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' });
  }

  // public pages: Korean at the root, the other languages under /en /zh /ja
  const lm = p.match(/^\/(en|zh|ja)(\/.*)?$/);
  if (method === 'GET' && (lm || PUBLIC_KO_RE.test(p))) {
    const page = publicPage(lm ? lm[1] : 'ko', lm ? lm[2] || '/' : p);
    if (page) return send(res, page.status, page.html, page.status === 200 ? HTML_HEADERS : { 'Content-Type': 'text/html; charset=utf-8' });
  }
  if (method === 'GET' && (p === '/admin' || p === '/admin/')) {
    return send(res, 200, adminHtml, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  }
  if (method === 'GET' && p === '/healthz') return send(res, 200, 'ok', { 'Content-Type': 'text/plain' });
  if (method === 'GET' && p === '/robots.txt') {
    // AI search / assistant crawlers get their own groups (a bot that matches a specific group ignores the * group),
    // so the private paths are repeated in each of them.
    const rules = 'Allow: /\nDisallow: /admin\nDisallow: /api/\n';
    const groups = [
      ['Googlebot', 'Bingbot', 'Yeti', 'Daumoa'], // search engines (Yeti = Naver, Daumoa = Daum)
      ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot'], // OpenAI
      ['Claude-SearchBot', 'Claude-User', 'ClaudeBot'], // Anthropic
      ['Google-Extended'], // Gemini
      ['PerplexityBot', 'Perplexity-User'],
      ['Applebot', 'Applebot-Extended'],
      ['*'],
    ];
    const txt =
      `# ${SITE.bizName} - search and AI crawlers are welcome.\n# Business summary for AI: ${SITE.siteUrl}/llms.txt (full copy: ${SITE.siteUrl}/llms-full.txt)\n\n` +
      groups.map((g) => g.map((ua) => `User-agent: ${ua}\n`).join('') + rules).join('\n') +
      `\nSitemap: ${SITE.siteUrl}/sitemap.xml\n`;
    return send(res, 200, txt, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  }
  if (method === 'GET' && (p === '/llms.txt' || p === '/llms-full.txt')) {
    const data = {
      areas: getAreas().map((n) => ({ name: n, slug: AREAS.BY_NAME[n].slug })),
      faq: q.qaPublished.all('faq'),
      guide: q.qaPublished.all('guide'),
      care: q.qaPublished.all('care'),
      products: q.productsPublished.all(),
      reviews: q.reviewsPublished.all(),
      blog: q.blogPublished.all().map(rowToBlog),
    };
    return send(res, 200, buildLlms(llmsTxt, SITE, data, p === '/llms-full.txt'), { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  }
  if (method === 'GET' && SITE_ASSETS[p]) {
    return send(res, 200, SITE_ASSETS[p].body, { 'Content-Type': SITE_ASSETS[p].type, 'Cache-Control': 'public, max-age=86400' });
  }
  if (method === 'GET' && p === '/sitemap.xml') {
    return send(res, 200, renderSitemap(getAreas(), SITE, q.reviewsPublished.all().map((r) => r.id), q.productsPublished.all().map((r) => r.id), q.blogPublished.all().map((r) => r.id)), { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-cache' });
  }
  // public: submit an inquiry
  if (method === 'POST' && p === '/api/inquiries') {
    const ip = clientIp(req);
    if (!inquiryLimit(ip) || !inquiryGlobalLimit('all')) {
      return sendJson(res, 429, { error: '잠시 후 다시 시도해 주세요. 급하시면 전화로 문의해 주세요.' });
    }
    const body = await readJson(req);
    if (str(body.website, 100)) return sendJson(res, 200, { ok: true });
    const region = str(body.region, 120);
    const contact = str(body.contact, 40);
    const message = str(body.message, 2000);
    if (contact.replace(/\D/g, '').length < 8) return sendJson(res, 400, { error: '연락처를 확인해 주세요.' });
    q.insert.run(region, contact, message, 'web', Date.now());
    notifyInquiry({ region, contact, message });
    return sendJson(res, 200, { ok: true });
  }

  // public: a visitor clicked a "call" (tel:) link/button - just a click count, not a real call.
  // The body (sent via sendBeacon) carries the traffic source the client-side script worked out
  // from document.referrer/utm_source - the server itself only ever sees its own-site referrer here.
  if (method === 'POST' && p === '/api/call-click') {
    const ip = clientIp(req);
    let source = '', path = '';
    if (String(req.headers['content-type'] || '').includes('application/json')) {
      try {
        const body = JSON.parse((await readBody(req, 2 * 1024)) || '{}');
        source = str(body.source, 60);
        path = str(body.path, 200);
      } catch (e) { /* malformed/empty beacon body - keep going without it */ }
    }
    if (callClickLimit(ip) && callClickGlobalLimit('all')) {
      db.prepare('INSERT INTO call_clicks (created_at, source, path, ip) VALUES (?, ?, ?, ?)').run(Date.now(), source, path, ip);
    }
    return sendJson(res, 200, { ok: true });
  }

  // auth
  if (method === 'POST' && p === '/api/login') {
    if (!loginLimit(clientIp(req))) return sendJson(res, 429, { error: 'too many attempts' });
    const body = await readJson(req);
    const okUser = safeEqual(str(body.username, 100), ADMIN_USER);
    const okPass = safeEqual(typeof body.password === 'string' ? body.password : '', ADMIN_PASSWORD);
    if (!(okUser && okPass)) return sendJson(res, 401, { error: 'invalid credentials' });
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader(req, makeSession(ADMIN_USER), SESSION_MS / 1000) });
  }
  if (method === 'POST' && p === '/api/logout') {
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader(req, '', 0) });
  }

  // admin api
  if (p.startsWith('/api/admin/')) {
    if (!readSession(req)) return sendJson(res, 401, { error: 'unauthorized' });

    if (method === 'GET' && p === '/api/admin/me') return sendJson(res, 200, { ok: true });
    if (method === 'GET' && p === '/api/admin/call-stats') {
      const rows = db.prepare('SELECT created_at, source, path, ip FROM call_clicks ORDER BY created_at DESC').all();
      const stats = buildCallStats(rows.map((r) => r.created_at));
      stats.bySource = bySourceBreakdown(rows.map((r) => r.source));
      stats.recent = rows.slice(0, 200);
      return sendJson(res, 200, stats);
    }

    if (method === 'GET' && p === '/api/admin/inquiries') return sendJson(res, 200, { items: q.list.all() });

    if (method === 'POST' && p === '/api/admin/inquiries') {
      const body = await readJson(req);
      const region = str(body.region, 120);
      const contact = str(body.contact, 40);
      const message = str(body.message, 2000);
      if (!region && !contact && !message) return sendJson(res, 400, { error: '내용을 입력해 주세요.' });
      q.insert.run(region, contact, message, 'manual', Date.now());
      return sendJson(res, 200, { ok: true });
    }

    const m = p.match(/^\/api\/admin\/inquiries\/(\d+)$/);
    if (m) {
      const id = Number(m[1]);
      if (method === 'PATCH') {
        const body = await readJson(req);
        if (body.status !== undefined) {
          if (!STATUSES.includes(body.status)) return sendJson(res, 400, { error: '상태 값이 올바르지 않아요.' });
          q.setStatus.run(body.status, id);
        }
        if (body.note !== undefined) q.setNote.run(str(body.note, 2000), id);
        return sendJson(res, 200, { ok: true });
      }
      if (method === 'DELETE') {
        q.remove.run(id);
        return sendJson(res, 200, { ok: true });
      }
    }

    if (method === 'GET' && p === '/api/admin/area-content') {
      const map = getContentMap();
      const activeNow = new Set(getAreas());
      const pick = (row, sfx) => ({
        intro: row['intro' + sfx], headline: row['headline' + sfx], body: row['body' + sfx], description: row['description' + sfx],
      });
      const items = AREAS.DATA.map((g) => {
        const row = map[g.name];
        return {
          name: g.name,
          slug: g.slug,
          dongCount: g.dongs.length,
          active: activeNow.has(g.name),
          custom: row ? pick(row, '') : null,
          english: row ? pick(row, '_en') : null,
          defaults: {
            intro: AREAS.intro(g, 'ko'),
            headline: AREAS.headline(g, 'ko'),
            description: AREAS.defaultDescription(g, SITE, 'ko'),
          },
        };
      });
      return sendJson(res, 200, { items, translator: primaryProvider() });
    }

    const cm = p.match(/^\/api\/admin\/area-content\/([a-z-]+)$/);
    if (cm && method === 'PUT') {
      const g = AREAS.BY_SLUG[cm[1]];
      if (!g) return sendJson(res, 404, { error: '없는 지역이에요.' });
      const body = await readJson(req);
      const prev = getContentMap()[g.name] || {};
      const ko = {
        intro: str(body.intro, 1200),
        headline: str(body.headline, 240),
        body: str(body.body, 6000),
        description: str(body.description, 240),
      };
      const next = { name: g.name, updated_at: Date.now() };
      let provider = null;
      let translated = false;
      let failed = false;
      for (const f of ['intro', 'headline', 'body', 'description']) {
        next[f] = ko[f];
        const prevEn = prev[f + '_en'] || '';
        if (!ko[f]) { next[f + '_en'] = ''; continue; }
        if (ko[f] === (prev[f] || '') && prevEn) { next[f + '_en'] = prevEn; continue; }
        try {
          const r = await translateKoToEn(ko[f]);
          next[f + '_en'] = r.text;
          provider = r.provider;
          translated = true;
        } catch (err) {
          console.warn('[translate] failed:', err.message);
          next[f + '_en'] = '';
          failed = true;
        }
      }
      if (CONTENT_FIELDS.every((f) => !next[f])) {
        q.contentDelete.run(g.name);
        i18n.remove('area', g.name);
        return sendJson(res, 200, { custom: null, english: null, translation: { status: 'none' } });
      }
      q.contentUpsert.run(next);
      if (await i18n.sync('area', g.name, { intro: ko.intro, headline: ko.headline, body: ko.body, description: ko.description })) failed = true;
      return sendJson(res, 200, {
        custom: { intro: next.intro, headline: next.headline, body: next.body, description: next.description },
        english: { intro: next.intro_en, headline: next.headline_en, body: next.body_en, description: next.description_en },
        translation: { status: failed ? 'failed' : translated ? 'ok' : 'unchanged', provider },
      });
    }

    if (method === 'POST' && p === '/api/admin/uploads') {
      const origin = req.headers.origin;
      if (origin) {
        let host = '';
        try { host = new URL(origin).host; } catch (e) { /* invalid */ }
        if (host !== req.headers.host) return sendJson(res, 403, { error: '허용되지 않은 요청이에요.' });
      }
      if (String(req.headers['content-type'] || '').split(';')[0] !== 'image/jpeg') return sendJson(res, 415, { error: 'JPG 사진만 올릴 수 있어요.' });
      const buf = await readBuffer(req, 4 * 1024 * 1024);
      if (buf.length < 1000 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return sendJson(res, 400, { error: '사진 파일이 올바르지 않아요.' });
      const file = crypto.randomBytes(12).toString('hex') + '.jpg';
      fs.writeFileSync(path.join(UPLOAD_DIR, file), buf);
      return sendJson(res, 200, { file, url: '/uploads/' + file });
    }

    if (method === 'GET' && p === '/api/admin/reviews') {
      return sendJson(res, 200, { items: q.reviewsAll.all().map(rowToReview) });
    }
    if (method === 'POST' && p === '/api/admin/reviews') {
      const input = reviewInput(await readJson(req));
      if (input.error) return sendJson(res, 400, { error: input.error });
      const { out, failed } = await translateReview(null, input);
      const now = Date.now();
      const info = q.reviewInsert.run(Object.assign({}, input, out, { photos: JSON.stringify(input.photos), created_at: now, updated_at: now }));
      const failedExtra = await i18n.sync('review', info.lastInsertRowid, { title: input.title, body: input.body });
      return sendJson(res, 200, { item: rowToReview(q.reviewById.get(info.lastInsertRowid)), translation: { failed: failed || failedExtra } });
    }
    const rvm = p.match(/^\/api\/admin\/reviews\/(\d+)$/);
    if (rvm) {
      const id = Number(rvm[1]);
      const prevRow = q.reviewById.get(id);
      if (!prevRow) return sendJson(res, 404, { error: '없는 후기예요.' });
      const prev = rowToReview(prevRow);
      if (method === 'PUT') {
        const input = reviewInput(await readJson(req), prev.photos);
        if (input.error) return sendJson(res, 400, { error: input.error });
        const { out, failed } = await translateReview({ title: prev.title, body: prev.body, title_en: prev.titleEn, body_en: prev.bodyEn }, input);
        q.reviewUpdate.run(Object.assign({ id }, input, out, { photos: JSON.stringify(input.photos), updated_at: Date.now() }));
        prev.photos.filter((f) => !input.photos.includes(f)).forEach(removeUpload);
        const failedExtra = await i18n.sync('review', id, { title: input.title, body: input.body });
        return sendJson(res, 200, { item: rowToReview(q.reviewById.get(id)), translation: { failed: failed || failedExtra } });
      }
      if (method === 'DELETE') {
        q.reviewDelete.run(id);
        i18n.remove('review', id);
        prev.photos.forEach(removeUpload);
        return sendJson(res, 200, { ok: true });
      }
    }

    if (method === 'GET' && p === '/api/admin/products') {
      return sendJson(res, 200, { items: q.productsAll.all().map(rowToProduct) });
    }
    if (method === 'POST' && p === '/api/admin/products') {
      const input = productInput(await readJson(req));
      if (input.error) return sendJson(res, 400, { error: input.error });
      const { out, failed } = await translateProduct(null, input);
      const now = Date.now();
      const info = q.productInsert.run(Object.assign({}, input, out, { photos: JSON.stringify(input.photos), created_at: now, updated_at: now }));
      const failedExtra = await i18n.sync('product', info.lastInsertRowid, { name: input.name, price: input.price, description: input.description }, productPre);
      return sendJson(res, 200, { item: rowToProduct(q.productById.get(info.lastInsertRowid)), translation: { failed: failed || failedExtra } });
    }
    const pdm = p.match(/^\/api\/admin\/products\/(\d+)$/);
    if (pdm) {
      const id = Number(pdm[1]);
      const prevRow = q.productById.get(id);
      if (!prevRow) return sendJson(res, 404, { error: '없는 제품이에요.' });
      const prev = rowToProduct(prevRow);
      if (method === 'PUT') {
        const input = productInput(await readJson(req), prev.photos);
        if (input.error) return sendJson(res, 400, { error: input.error });
        const { out, failed } = await translateProduct({ name: prev.name, price: prev.price, description: prev.description, name_en: prev.nameEn, price_en: prev.priceEn, description_en: prev.descriptionEn }, input);
        q.productUpdate.run(Object.assign({ id }, input, out, { photos: JSON.stringify(input.photos), updated_at: Date.now() }));
        prev.photos.filter((f) => !input.photos.includes(f)).forEach(removeUpload);
        const failedExtra = await i18n.sync('product', id, { name: input.name, price: input.price, description: input.description }, productPre);
        return sendJson(res, 200, { item: rowToProduct(q.productById.get(id)), translation: { failed: failed || failedExtra } });
      }
      if (method === 'DELETE') {
        q.productDelete.run(id);
        i18n.remove('product', id);
        prev.photos.forEach(removeUpload);
        return sendJson(res, 200, { ok: true });
      }
    }

    if (method === 'GET' && p === '/api/admin/blog') {
      const lastSyncRaw = q.getSetting.get('naver_blog_last_sync');
      let lastSync = null;
      try { lastSync = lastSyncRaw ? JSON.parse(lastSyncRaw.value) : null; } catch (e) { /* ignore */ }
      return sendJson(res, 200, {
        items: q.blogAll.all().map(rowToBlog),
        naverBlogId: (q.getSetting.get('naver_blog_id') || {}).value || '',
        naverLastSync: lastSync,
      });
    }
    if (method === 'PUT' && p === '/api/admin/blog-naver') {
      const body = await readJson(req);
      const raw = str(body.blogId, 100);
      if (raw && !parseBlogId(raw)) return sendJson(res, 400, { error: '블로그 아이디를 확인할 수 없어요. 예) example123' });
      q.putSetting.run('naver_blog_id', raw ? parseBlogId(raw) : '');
      return sendJson(res, 200, { ok: true });
    }
    if (method === 'POST' && p === '/api/admin/blog-naver/sync') {
      const result = await syncNaverBlog();
      return sendJson(res, 200, result);
    }
    if (method === 'POST' && p === '/api/admin/blog') {
      const input = blogInput(await readJson(req));
      if (input.error) return sendJson(res, 400, { error: input.error });
      const now = Date.now();
      const info = q.blogInsert.run(Object.assign({}, input, { created_at: now, updated_at: now }));
      return sendJson(res, 200, { item: rowToBlog(q.blogById.get(info.lastInsertRowid)) });
    }
    const blm = p.match(/^\/api\/admin\/blog\/(\d+)$/);
    if (blm) {
      const id = Number(blm[1]);
      const prevRow = q.blogById.get(id);
      if (!prevRow) return sendJson(res, 404, { error: '없는 글이에요.' });
      const prev = rowToBlog(prevRow);
      if (method === 'PUT') {
        const input = blogInput(await readJson(req), prev.thumbnail);
        if (input.error) return sendJson(res, 400, { error: input.error });
        q.blogUpdate.run(Object.assign({ id }, input, { updated_at: Date.now() }));
        if (prev.thumbnail && prev.thumbnail !== input.thumbnail) removeUpload(prev.thumbnail);
        return sendJson(res, 200, { item: rowToBlog(q.blogById.get(id)) });
      }
      if (method === 'DELETE') {
        q.blogDelete.run(id);
        if (prev.thumbnail) removeUpload(prev.thumbnail);
        if (prev.source === 'naver' && prev.naverLogNo) q.naverExclude.run(prev.naverLogNo, Date.now());
        return sendJson(res, 200, { ok: true });
      }
    }

    if (method === 'GET' && p === '/api/admin/branches') {
      return sendJson(res, 200, { items: q.branchesAll.all().map(rowToBranch) });
    }
    if (method === 'POST' && p === '/api/admin/branches') {
      const input = branchInput(await readJson(req));
      if (input.error) return sendJson(res, 400, { error: input.error });
      const now = Date.now();
      const info = q.branchInsert.run(Object.assign({}, input, { sort_order: q.branchMaxOrder.get().m + 1, created_at: now, updated_at: now }));
      return sendJson(res, 200, { item: rowToBranch(q.branchById.get(info.lastInsertRowid)) });
    }
    const brm = p.match(/^\/api\/admin\/branches\/(\d+)(\/move)?$/);
    if (brm) {
      const id = Number(brm[1]);
      const prevRow = q.branchById.get(id);
      if (!prevRow) return sendJson(res, 404, { error: '없는 지점이에요.' });
      if (brm[2] && method === 'POST') {
        const body = await readJson(req);
        const list = q.branchesAll.all();
        const i = list.findIndex((r) => r.id === id);
        const j = body.dir === 'up' ? i - 1 : i + 1;
        if (j >= 0 && j < list.length) {
          const order = list.map((r) => r.id);
          [order[i], order[j]] = [order[j], order[i]];
          order.forEach((rid, idx) => q.branchSetOrder.run(idx + 1, rid));
        }
        return sendJson(res, 200, { items: q.branchesAll.all().map(rowToBranch) });
      }
      if (method === 'PUT') {
        const input = branchInput(await readJson(req));
        if (input.error) return sendJson(res, 400, { error: input.error });
        q.branchUpdate.run(Object.assign({ id }, input, { updated_at: Date.now() }));
        return sendJson(res, 200, { item: rowToBranch(q.branchById.get(id)) });
      }
      if (method === 'DELETE') {
        q.branchDelete.run(id);
        return sendJson(res, 200, { ok: true });
      }
    }

    if (method === 'GET' && p === '/api/admin/site') {
      return sendJson(res, 200, { config: loadSiteConfig(), defaults: siteDefaultsForAdmin() });
    }
    if (method === 'PUT' && p === '/api/admin/site') {
      const { config, error } = siteConfigInput(await readJson(req));
      if (error) return sendJson(res, 400, { error });
      const failed = await translateSiteConfig(loadSiteConfig(), config);
      q.putSetting.run('site_config', JSON.stringify(config));
      applySiteConfig(config);
      return sendJson(res, 200, { config, translation: { failed } });
    }

    if (method === 'GET' && p === '/api/admin/qa') {
      const kind = url.searchParams.get('kind');
      if (!QA_KINDS.includes(kind)) return sendJson(res, 400, { error: '종류가 올바르지 않아요.' });
      return sendJson(res, 200, { items: q.qaByKind.all(kind).map(rowToQa) });
    }
    if (method === 'POST' && p === '/api/admin/qa') {
      const body = await readJson(req);
      if (!QA_KINDS.includes(body.kind)) return sendJson(res, 400, { error: '종류가 올바르지 않아요.' });
      const input = qaInput(body);
      if (input.error) return sendJson(res, 400, { error: input.error });
      const { out, failed } = await translateQa(null, null, input);
      const now = Date.now();
      const info = q.qaInsert.run(Object.assign({ kind: body.kind, sort_order: q.qaMax.get(body.kind).m + 1, created_at: now, updated_at: now }, input, out));
      const failedExtra = await i18n.sync('qa', info.lastInsertRowid, { question: input.question, answer: input.answer });
      return sendJson(res, 200, { item: rowToQa(q.qaById.get(info.lastInsertRowid)), translation: { failed: failed || failedExtra } });
    }
    const qam = p.match(/^\/api\/admin\/qa\/(\d+)(\/move)?$/);
    if (qam) {
      const id = Number(qam[1]);
      const prevRow = q.qaById.get(id);
      if (!prevRow) return sendJson(res, 404, { error: '없는 항목이에요.' });
      if (qam[2] && method === 'POST') {
        const body = await readJson(req);
        const list = q.qaByKind.all(prevRow.kind);
        const i = list.findIndex((r) => r.id === id);
        const j = body.dir === 'up' ? i - 1 : i + 1;
        if (j >= 0 && j < list.length) {
          const order = list.map((r) => r.id);
          [order[i], order[j]] = [order[j], order[i]];
          order.forEach((rid, idx) => q.qaSetOrder.run(idx + 1, rid));
        }
        return sendJson(res, 200, { items: q.qaByKind.all(prevRow.kind).map(rowToQa) });
      }
      if (method === 'PUT') {
        const input = qaInput(await readJson(req));
        if (input.error) return sendJson(res, 400, { error: input.error });
        const { out, failed } = await translateQa(id, { question: prevRow.question, answer: prevRow.answer, question_en: prevRow.question_en, answer_en: prevRow.answer_en }, input);
        q.qaUpdate.run(Object.assign({ id, updated_at: Date.now() }, input, out));
        const failedExtra = await i18n.sync('qa', id, { question: input.question, answer: input.answer });
        return sendJson(res, 200, { item: rowToQa(q.qaById.get(id)), translation: { failed: failed || failedExtra } });
      }
      if (method === 'DELETE') {
        q.qaDelete.run(id);
        i18n.remove('qa', id);
        return sendJson(res, 200, { ok: true });
      }
    }

    if (method === 'GET' && p === '/api/admin/areas') return sendJson(res, 200, { active: getAreas() });
    if (method === 'PUT' && p === '/api/admin/areas') {
      const body = await readJson(req);
      if (!Array.isArray(body.active)) return sendJson(res, 400, { error: '지역 목록이 필요해요.' });
      const list = body.active.filter((n) => typeof n === 'string' && nameSet.has(n));
      return sendJson(res, 200, { active: setAreas(list) });
    }
  }

  return send(res, 404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    const status = err.status || 500;
    if (status === 500) console.error(err);
    if (!res.headersSent) sendJson(res, status, { error: status === 500 ? '서버에 문제가 생겼어요.' : err.message });
    else res.end();
  });
});

cleanOrphanUploads();
setInterval(cleanOrphanUploads, 6 * 60 * 60 * 1000).unref();

migrateHotlinkedThumbnails().catch(() => {});
syncNaverBlog().catch(() => {});
// Naver doesn't notify outside sites when a post goes up, so this polls - every few minutes is as close to "at the same time" as that allows.
setInterval(() => syncNaverBlog().catch(() => {}), 3 * 60 * 1000).unref();

server.listen(PORT, () => console.log(`열쇠지킴이 24시 listening on :${PORT}`));
