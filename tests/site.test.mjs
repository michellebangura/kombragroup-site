// Launch-readiness tests for kombragroup.com. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import middleware, { check, config, gateFor } from '../middleware.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

function htmlFiles(dir = '') {
  const out = [];
  for (const name of readdirSync(join(root, dir))) {
    if (['.git', 'node_modules', 'tests', 'scripts', 'hub', 'investors-partners'].includes(name)) continue;
    const rel = dir ? `${dir}/${name}` : name;
    if (statSync(join(root, rel)).isDirectory()) out.push(...htmlFiles(rel));
    else if (rel.endsWith('.html')) out.push(rel);
  }
  return out;
}
const pages = htmlFiles();
// Pages this branch owns. legal/* belongs to the family agent (branch kombra/family-1030).
const ownPages = pages.filter((p) => !p.startsWith('legal/'));
const basic = (pw) => 'Basic ' + Buffer.from('anyone:' + pw).toString('base64');
const req = (path, auth) => new Request('https://example.test' + path, { headers: auth ? { authorization: auth } : {} });

test('gate: matcher covers private /hub and /investors-partners only (public routes stay live)', () => {
  assert.ok(config.matcher.includes('/hub/:path*'));
  assert.ok(config.matcher.includes('/investors-partners'));
  assert.equal(config.matcher.includes('/'), false);
});

test('gate: fails closed with 503 on private /investors-partners when SITE_PASSWORD is unset', () => {
  const r = check(req('/investors-partners'), {});
  assert.equal(r.status, 503);
  assert.match(r.headers.get('x-robots-tag'), /noindex/);
});

test('gate: leaves public routes open and gates private /investors-partners and /hub', () => {
  const env = { SITE_PASSWORD: 'right-one', HUB_PASSWORD: 'hub-one' };
  for (const p of ['/investors-partners']) {
    const none = check(req(p), env);
    assert.equal(none.status, 401, p);
    assert.match(none.headers.get('www-authenticate'), /^Basic realm=/);
    assert.equal(check(req(p, basic('wrong')), env).status, 401, p);
    assert.equal(check(req(p, 'Basic !!notbase64'), env).status, 401, p);
    assert.equal(check(req(p, basic('right-one')), env), undefined, p);
  }
});

test('gate: /hub keeps its own password', () => {
  const env = { SITE_PASSWORD: 'site', HUB_PASSWORD: 'hub' };
  assert.equal(gateFor('/hub/x').env, 'HUB_PASSWORD');
  assert.equal(check(req('/hub/', basic('site')), env).status, 401);
  assert.equal(check(req('/hub/', basic('hub')), env), undefined);
});

test('gate: default export reads process.env, not the Vercel context argument', () => {
  const saved = process.env.SITE_PASSWORD;
  process.env.SITE_PASSWORD = 'from-env';
  try {
    assert.equal(middleware(req('/investors-partners', basic('from-env')), { waitUntil() {} }), undefined);
    assert.equal(middleware(req('/investors-partners'), { waitUntil() {} }).status, 401);
  } finally {
    if (saved === undefined) delete process.env.SITE_PASSWORD;
    else process.env.SITE_PASSWORD = saved;
  }
});

test('every internal link and asset resolves to a file in the deploy', () => {
  const missing = [];
  for (const p of pages) {
    const html = read(p);
    for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
      let t = m[1];
      if (t.startsWith('/hub') || t.startsWith('/investors-partners')) continue; // other agent's hub
      t = t.replace(/^\//, '');
      const candidates = t === '' ? ['index.html'] : [t, `${t}/index.html`, t.replace(/\/$/, '') + '/index.html'];
      if (!candidates.some((c) => existsSync(join(root, c)) && statSync(join(root, c)).isFile())) missing.push(`${p} -> ${m[1]}`);
    }
    for (const m of html.matchAll(/url\((\/[^)]+)\)/g)) if (!existsSync(join(root, m[1]))) missing.push(`${p} -> ${m[1]}`);
  }
  for (const m of read('assets/fonts/fonts.css').matchAll(/url\((\/[^)]+)\)/g)) if (!existsSync(join(root, m[1]))) missing.push(`fonts.css -> ${m[1]}`);
  assert.deepEqual(missing, []);
});

test('every page carries the family bar legal links and public indexable robots meta', () => {
  for (const p of pages) {
    const html = read(p);
    for (const l of ['/legal/privacy.html', '/legal/terms.html', '/legal/accessibility.html', '/legal/cookies.html']) assert.ok(html.includes(l), `${p} lacks ${l}`);
    assert.match(html, /name="robots" content="index, follow"/, `${p} lacks index, follow`);
  }
});

test('no false or private claims on any page this branch owns', () => {
  const banned = [
    /Live Venture/i, /Live Ventures/i, /Four Live/i, /Eight Category/i, /heritage-vault-kappa/, /imjustzain/i, /Koroma/i,
    /180\+ people/, /61 families/, /1,200\+/, /Supabase/, /Next\.js 16/, /\b4\b<\/div>\s*<div class="stat-lbl">Live/,
    // Unsourced figures added in the 2026-09-16 relaunch; her earlier wording (106f8d2) has no such numbers (found 2026-10-30 skeptic review).
    /40% reduction in maintenance/, /85% reduction in manual/, /licensing savings/i, /high-frequency trading/i, /vault fulfillment/i, /Michelle Sterling/,
  ];
  for (const p of ownPages) for (const re of banned) assert.doesNotMatch(read(p), re, `${p} matches ${re}`);
});

test('fonts are self-hosted on pages this branch owns (no third-party requests)', () => {
  for (const p of ownPages) {
    const html = read(p);
    assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic/, p);
    assert.ok(html.includes('/assets/fonts/fonts.css'), `${p} lacks fonts.css`);
  }
});

test('CSP-safe: no inline scripts or inline event handlers on pages this branch owns', () => {
  for (const p of ownPages) {
    const html = read(p);
    assert.doesNotMatch(html, /\son[a-z]+="/i, `${p} has an inline handler`);
    assert.doesNotMatch(html, /javascript:/i, p);
    for (const m of html.matchAll(/<script([^>]*)>/g)) assert.match(m[1], /src="/, `${p} has an inline <script>`);
  }
  const csp = JSON.parse(read('vercel.json')).headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value;
  assert.match(csp, /script-src 'self';/);
  assert.match(csp, /frame-ancestors 'none'/);
});

function lum(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('status badges meet WCAG AA 4.5:1', () => {
  const css = read('assets/site.css');
  for (const m of css.matchAll(/\.status-[a-z-]+\{color:(#[0-9A-Fa-f]{6});background:(#[0-9A-Fa-f]{6})\}/g)) assert.ok(ratio(m[1], m[2]) >= 4.5, `${m[0]} ${ratio(m[1], m[2]).toFixed(2)}`);
});

test('robots.txt allows public crawling once launched live', () => {
  assert.match(read('robots.txt'), /Allow: \/\s*$/m);
});

test('regression: the family bar <nav> is not caught by the fixed main-nav rule', () => {
  // A bare `nav{position:fixed}` rule pinned the legal links over the main nav (found 2026-10-30).
  for (const p of ownPages) assert.doesNotMatch(read(p), /(^|[\s}])nav\s*\{[^}]*position:\s*fixed/m, p);
});

test('regression: no trailingSlash rewrite, so /dir/ links are served without a pre-gate redirect', () => {
  // trailingSlash:false sent 308 for /ventures/x/ before the password gate ran (found 2026-10-30).
  assert.equal(JSON.parse(read('vercel.json')).trailingSlash, undefined);
});

test('no page, legal pages included, requests Google Fonts; the CSP allows fonts from self only', () => {
  // Family branch moved legal/* to self-hosted fonts (2026-10-30), so the CSP no longer needs Google hosts.
  for (const p of pages) assert.doesNotMatch(read(p), /fonts\.googleapis|fonts\.gstatic/, p);
  const csp = JSON.parse(read('vercel.json')).headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value;
  assert.doesNotMatch(csp, /googleapis|gstatic/);
  assert.match(csp, /font-src 'self';/);
});

// Unlaunched/401/dead venture brands must never be linked or promoted anywhere on the public site.
const UNLAUNCHED_VENTURE_NAMES = [
  /name\s*it\s*first/i, /nameitfirst/i, /\bhew\b/i, /hew\.app/i, /kombracare/i,
  /kombra\s*labs/i, /vibebuilt/i, /heritage\s*vault/i, /heritage-vault-kappa/,
  /kekoro/i, /black\s*power\s*house/i, /black\s*summer\s*camp/i, /return\s*and\s*build/i,
  /theblueprintmethod/i,
];

test('no unlaunched or 401/dead venture brand appears on any served page or script', () => {
  const served = [...pages, 'assets/site.js', 'assets/site.css'].filter((p) => !p.startsWith('legal/'));
  const hits = [];
  for (const p of served) for (const re of UNLAUNCHED_VENTURE_NAMES) if (re.test(read(p))) hits.push(`${p} matches ${re}`);
  assert.deepEqual(hits, []);
});

test('no unlaunched venture name appears in robots, vercel.json, or CNAME', () => {
  const extra = ['robots.txt', 'vercel.json', 'CNAME'];
  for (const p of extra) for (const re of UNLAUNCHED_VENTURE_NAMES) assert.doesNotMatch(read(p), re, `${p} matches ${re}`);
});

test('home page separates ventures onto /ventures/ and keeps zero venture cards', () => {
  const home = read('index.html');
  assert.doesNotMatch(home, /data-brand=|class="venture-card|<!-- gen:|purposebuilt|bethehero|bebetterat/i);
  assert.match(home, /<a href="\/ventures\/" id="nav-ventures">Venture studio<\/a>/);
});

test('separate /ventures/ page omits unlaunched venture names and direct storefront links (Q254)', () => {
  const v = read('ventures/index.html');
  assert.match(v, /<h1>/);
  assert.doesNotMatch(v, /bethehero\.app/i);
  assert.doesNotMatch(v, /purposebuiltcompliance\.com/i);
  assert.doesNotMatch(v, /purposebuiltpress\.com/i);
  assert.doesNotMatch(v, /bebetterat\.life/i);
  assert.doesNotMatch(v, /Purpose Built Press/i);
  assert.doesNotMatch(v, /Purpose Built Compliance/i);
  assert.doesNotMatch(v, /Be Better At/i);
  assert.doesNotMatch(v, /Be The Hero/i);
  for (const re of UNLAUNCHED_VENTURE_NAMES) assert.doesNotMatch(v, re);
});

test('home page and subpages omit emoji badge icons and consumer-tech front lead (Q254)', () => {
  const home = read('index.html');
  assert.doesNotMatch(home, /🏛️|📜|🛡️|👩🏾‍💼/);
  assert.doesNotMatch(home, /Consumer Technology, AI Systems/);
  const contact = read('contact/index.html');
  assert.doesNotMatch(contact, /Brands with their own inbox/);
});

test('venture collection pages are retired (they listed non-live brands)', () => {
  for (const c of ['kombra-labs', 'purpose-built', 'kombracare', 'kekoro']) assert.equal(existsSync(join(root, 'ventures', c, 'index.html')), false, c);
});

test('no third-party client company names appear on any served page', () => {
  const clientCompanies = [
    /NYC Housing/i, /NYS Board/i, /\bCGI\b/i, /\bMTX Group\b/i, /City of San Diego/i,
    /Health Leads/i, /\bTrueCar\b/i, /Rosland Capital/i, /\bAmetek\b/i, /Accenture/i, /\bTquila\b/i,
  ];
  const served = [...pages, 'assets/site.js', 'assets/site.css'].filter((p) => !p.startsWith('legal/'));
  const hits = [];
  for (const p of served) for (const re of clientCompanies) if (re.test(read(p))) hits.push(`${p} matches ${re}`);
  assert.deepEqual(hits, []);
});
