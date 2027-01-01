import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
    passed++;
  } catch (e) {
    console.error(`❌ ${name}: ${e.message}`);
    failed++;
  }
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');

test('All standalone JS files pass node --check', () => {
  const files = fs.readdirSync(root).filter((f) => f.endsWith('.js') && !f.endsWith('.min.js'));
  for (const f of files) {
    const p = path.join(root, f);
    const sz = fs.statSync(p).size;
    assert.ok(sz > 1000, `${f} is unexpectedly small (${sz} bytes)`);
    execFileSync(process.execPath, ['--check', p], { stdio: 'pipe' });
  }
});

test('All inline <script> blocks in index.html pass node --check', () => {
  const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(blocks.length >= 10, `expected >=10 inline scripts, got ${blocks.length}`);
  blocks.forEach((m, i) => {
    const code = m[1];
    if (!code.trim()) return;
    new vm.Script(code, { filename: `inline_${i}.js` });
  });
});

test('sw.js CORE entries all exist on disk and skip heavy xlsx.full.min.js', () => {
  const coreMatch = sw.match(/const CORE = \[([\s\S]*?)\];/);
  assert.ok(coreMatch, 'CORE array missing');
  const entries = [...coreMatch[1].matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
  assert.ok(!entries.includes('xlsx.full.min.js'), 'xlsx.full.min.js should be lazy cached, not in CORE');
  assert.ok(entries.includes('magd-hooks.js'), 'magd-hooks.js missing from CORE');
  assert.ok(entries.includes('magd-demo.js'), 'magd-demo.js missing from CORE');
  for (const rel of entries) {
    assert.ok(fs.existsSync(path.join(root, rel)), `missing CORE file: ${rel}`);
  }
});

test('manifest.webmanifest uses relative shortcuts and valid PNG sizes', () => {
  for (const sc of manifest.shortcuts || []) {
    assert.ok(sc.url.startsWith('./'), `shortcut url must be relative: ${sc.url}`);
  }
  for (const ic of manifest.icons || []) {
    if (ic.type === 'image/png') {
      assert.notEqual(ic.sizes, 'any', 'PNG icon must not use sizes: any');
    }
  }
});

test('index.html has zero hardcoded majd-shop.pages.dev and includes security meta + SRI', () => {
  assert.ok(!html.includes('majd-shop.pages.dev'), 'hardcoded majd-shop.pages.dev still present');
  assert.ok(html.includes('http-equiv="Content-Security-Policy"'), 'meta CSP missing');
  assert.ok(html.includes('name="robots" content="noindex,nofollow"'), 'meta noindex missing');
  assert.ok((html.match(/integrity="sha384-/g) || []).length >= 3, 'Firebase SRI hashes missing');
  assert.ok(html.includes('x-goog-api-key'), 'Gemini should use x-goog-api-key header');
  assert.ok(!html.includes('gemini-1.5-flash'), 'deprecated gemini-1.5-flash still present');
});

test('index.html has no stray closing </div> right after header and no duplicate caTop', () => {
  assert.ok(!html.includes('id="caTop"'), 'duplicate #caTop still present');
  const topLine = html.split('\n').find((l) => l.includes('class="top"') && l.includes('id="hb"')) || '';
  assert.ok(topLine.length > 0, 'header .top line missing');
  const opens = (topLine.match(/<div\b/g) || []).length;
  const closes = (topLine.match(/<\/div>/g) || []).length;
  assert.equal(opens, closes, `unbalanced div tags in header line: ${opens} open vs ${closes} close`);
});

test('magd-hooks.js CSV formula guard and dynamic URL helpers work', () => {
  const ctx = { window: {}, document: {}, location: { protocol: 'https:', origin: 'https://example.com', pathname: '/magd-erp/index.html' }, console };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'magd-hooks.js'), 'utf8'), ctx);
  assert.equal(ctx.MDX.csvCell('=SUM(A1)'), '"\'=SUM(A1)"');
  assert.equal(ctx.MDX.csvCell('+1+1'), '"\'+1+1"');
  assert.equal(ctx.MDX.csvCell('hello "x"'), '"hello ""x"""');
  assert.equal(ctx.MDX.appBaseUrl(), 'https://example.com/magd-erp/');
  assert.equal(ctx.MDX.appHost(), 'example.com/magd-erp');
  const sum = ctx.MDX.shiftSummary(500);
  assert.equal(sum.actualCash, 500);
});

test('mergeRecs preserves local-only records, updates newer remote, and respects trash', () => {
  const m = html.match(/function mergeRecs\(K,remote,keepLocalOnly\)\{[\s\S]*?\n\}/);
  assert.ok(m, 'mergeRecs not found');
  const ctx = { S: { sales: [{ id: 'loc1', date: 10, qty: 1 }, { id: 'shared', date: 20, qty: 2 }, { id: 'del1', date: 5, qty: 1 }], trash: { sales: { del1: 100 } } } };
  vm.runInNewContext(m[0] + '\nmergeRecs("sales", [{id:"rem1",date:15,qty:3},{id:"shared",date:50,qty:9},{id:"del1",date:50,qty:1}], true);', ctx);
  const byId = Object.fromEntries(ctx.S.sales.map((x) => [x.id, x]));
  assert.ok(byId.loc1, 'local-only record was dropped!');
  assert.ok(byId.rem1, 'remote-only record missing!');
  assert.equal(byId.shared.qty, 9, 'newer remote did not win');
  assert.ok(!byId.del1, 'trashed record was not filtered');
});

test('Both escH definitions escape single quotes', () => {
  const defs = html.match(/function escH\(s\)\{[^\n]+\}/g) || [];
  assert.equal(defs.length, 2, `expected 2 escH definitions, got ${defs.length}`);
  for (const d of defs) {
    const ctx = {};
    vm.runInNewContext(d, ctx);
    assert.equal(ctx.escH(`<a href="'x'">&</a>`), '&lt;a href=&quot;&#39;x&#39;&quot;&gt;&amp;&lt;/a&gt;');
  }
});

test('magd-scope.js exposes mdxUnfilteredS so magd-pro.js matrix stays accurate', () => {
  const scopeCode = fs.readFileSync(path.join(root, 'magd-scope.js'), 'utf8');
  const proCode = fs.readFileSync(path.join(root, 'magd-pro.js'), 'utf8');
  assert.ok(scopeCode.includes('window.mdxUnfilteredS'), 'mdxUnfilteredS missing in magd-scope.js');
  assert.ok(proCode.includes('window.mdxUnfilteredS'), 'magd-pro.js does not use mdxUnfilteredS');
});

test('firestore.rules is fail-closed with zero open rules', () => {
  assert.ok(!/function\s+isMember\s*\(\)\s*\{\s*return\s+signedIn\s*\(\s*\)\s*;/.test(rules), 'isMember() must not return signedIn() alone');
  assert.ok(!/allow\s+[\w,\s]+:\s*if\s+true\s*;/.test(rules), 'open allow: if true found');
  assert.ok(rules.includes('match /members/{uid}'), 'members/{uid} missing');
});

test('Every tab in tabs[] is included in GR menu', () => {
  const tm = html.match(/const tabs=\[.*?\],OWN=/);
  const gm = html.match(/^GR=\[.*\],$/m);
  assert.ok(tm && gm, 'tabs or GR not found');
  const tabKeys = [...tm[0].matchAll(/\['([a-z]+)','[^']+','[^']+'\]/g)].map((m) => m[1]);
  const grKeys = new Set([...gm[0].matchAll(/'([a-z]+)'/g)].map((m) => m[1]));
  const missing = tabKeys.filter((k) => !grKeys.has(k));
  assert.deepEqual(missing, [], `tabs missing from GR menu: ${missing.join(', ')}`);
});

test('magd-analytics.js is cached in sw.js and all 8 analytics engines compute accurately', () => {
  assert.ok(sw.includes("'./magd-analytics.js'"), 'magd-analytics.js missing from sw.js CORE');
  const ctx = { window: {}, console, Date, Math, Object, Array, Number, String, isFinite };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'magd-analytics.js'), 'utf8'), ctx);
  const A = ctx.mdxAnalytics;
  assert.ok(A, 'mdxAnalytics not exported');

  const now = Date.now();
  const DAY = 86400000;
  const data = {
    shop: 'Test Shop',
    products: [
      { id: 'p1', name: 'Charger', price: 250, cost: 150, stock: 2, min: 5 },
      { id: 'p2', name: 'Cable', price: 80, cost: 30, stock: 20, min: 5 },
      { id: 'p3', name: 'DeadItem', price: 100, cost: 50, stock: 10, min: 2 }
    ],
    customers: [{ id: 'c1', name: 'Ali', bal: 0 }],
    sales: [
      { id: 's1', iv: 'INV1', pid: 'p1', name: 'Charger', qty: 1, price: 250, cost: 150, cid: 'c1', date: now - DAY, u: 'Ahmed' },
      { id: 's2', iv: 'INV1', pid: 'p2', name: 'Cable', qty: 1, price: 80, cost: 30, cid: 'c1', date: now - DAY, u: 'Ahmed' },
      { id: 's3', iv: 'INV2', pid: 'p1', name: 'Charger', qty: 2, price: 250, cost: 150, disc: 20, cid: 'c1', date: now - 2 * DAY, u: 'Sara' },
      { id: 's4', iv: 'INV3', pid: 'p1', name: 'Charger', qty: 1, price: 120, cost: 150, date: now - 3 * DAY, u: 'Sara' },
      { id: 's5', iv: 'INV4', pid: 'p2', name: 'Cable', qty: -1, price: 80, cost: 30, r: true, date: now - 3 * DAY, u: 'Sara' }
    ],
    dbt: [{ id: 'd1', cid: 'c1', amt: 500, date: now - 45 * DAY }],
    pay: [{ id: 'py1', cid: 'c1', amt: 100, date: now - 10 * DAY }],
    epd: [{ id: 'e1', pid: 'ep1', amt: 300, date: now - 12 * DAY }],
    epp: [],
    sp: [{ id: 'sp1', name: 'Noor' }],
    sl: [{ id: 'sl1', sid: 'sp1', amt: 1000, date: now - 20 * DAY }],
    pinv: [
      { id: 'pi1', sid: 'sp1', date: now - 30 * DAY, items: [{ pid: 'p1', name: 'Charger', cost: 120 }] },
      { id: 'pi2', sid: 'sp1', date: now - 5 * DAY, items: [{ pid: 'p1', name: 'Charger', cost: 150 }] }
    ],
    expenses: [{ id: 'x1', amt: 100, date: now - 2 * DAY }],
    pt: [{ id: 'pt1', amt: 500, fee: 10, cost: 2, date: now - 2 * DAY }],
    log: [{ id: 'l1', t: now - DAY, x: 'تعديل فاتورة', u: 'Sara' }]
  };

  const mb = A.calcMarketBasket(data, now);
  assert.equal(mb.pairs.length, 1);
  assert.equal(mb.pairs[0].aName, 'Charger');
  assert.equal(mb.bundles.length, 1);
  assert.equal(mb.bundles[0].dead, 'DeadItem');

  const pr = A.calcPromoRoi(data);
  assert.equal(pr.promo.count, 1);
  assert.equal(pr.full.count, 3);

  const la = A.calcLossAudit(data);
  assert.equal(la.belowCost.length, 1);
  assert.equal(la.returnsTotal, 80);

  const ag = A.calcArApAging(data, now);
  assert.equal(ag.arTotal, 400);
  assert.equal(ag.ar.d31_60, 400);
  assert.equal(ag.ep.d8_30, 300);
  assert.equal(ag.ap.d8_30, 1000);
  assert.ok(ag.custScores[0].score < 100);

  const si = A.calcSuppliersAndInflation(data, now);
  assert.equal(si.inflation.length, 1);
  assert.equal(si.inflation[0].chgPct, 25);

  const reo = A.calcSmartReorder(data, { leadDays: 5, safetyDays: 4 }, now);
  assert.ok(reo.rows.length >= 1);
  assert.ok(reo.totalBudget > 0);

  const brief = A.buildWeeklyBrief(data, now);
  assert.ok(brief.includes('ملخص الأسبوع') && brief.includes('400'));

  const ans = A.answerArabicQuestion('مين أكتر صنف بيكسب؟', data, now);
  assert.ok(ans.includes('أعلى الأصناف ربحاً'));
});

test('magd-profit.js no longer hardcodes ملابس بنات and exposes cogs30', () => {
  const pf = fs.readFileSync(path.join(root, 'magd-profit.js'), 'utf8');
  assert.ok(!pf.includes('ملابس بنات'), 'hardcoded ملابس بنات still in magd-profit.js');
  assert.ok(/cogs30:\s*(r2\()?cogs30/.test(pf), 'cogs30 missing from calcMetrics return');
  assert.ok(pf.includes('جسر الربح') && pf.includes('لو رفعت السعر'), 'Profit Bridge or Price Uplift missing');
});

test('v2.2.0 Phase 1/2/3 upgrades present and clean', () => {
  assert.ok(sw.includes("'./magd-daily.js'"), 'magd-daily.js missing from sw.js CORE');
  const ep = fs.readFileSync(path.join(root, 'magd-epay.js'), 'utf8');
  assert.ok(ep.includes('data-eptab') && ep.includes('lowFeePct') && ep.includes('netAfterShortage'), 'epay upgrades missing');
  const ca = fs.readFileSync(path.join(root, 'magd-cash.js'), 'utf8');
  assert.ok(ca.includes('Runway') && ca.includes('stress14') && ca.includes('flOrderWa'), 'cash upgrades missing');
  const ag = fs.readFileSync(path.join(root, 'magd-aging.js'), 'utf8');
  assert.ok(ag.includes("k = 'new'") && ag.includes('ageChBar'), 'aging new-item fix or chart missing');
  const da = fs.readFileSync(path.join(root, 'magd-dash.js'), 'utf8');
  assert.ok(!da.includes('للملابس'), 'hardcoded للملابس still in magd-dash.js');
  assert.ok(!html.includes("function money(n){ return (Number(n)||0).toLocaleString('ar-EG'"), 'kdb money still uses ar-EG');
  assert.ok(!html.includes("function fx(v){try{if(typeof fmt==='function')return fmt(v);}catch(e){}return r2(v).toLocaleString('ar-EG'"), 'fx still uses ar-EG');
  assert.ok(html.includes('window.mdxScopeAll(renderKdb)'), 'renderKdb not scoped via mdxScopeAll');
  const dl = fs.readFileSync(path.join(root, 'magd-daily.js'), 'utf8');
  const now = Date.now();
  const ctx = {
    window: { MDX: { shiftSummary: () => ({ expectedCash: 1000 }) } },
    S: {
      shop: 'T', ownerPhone: '01012345678', br: [{ id: 'main', name: 'Main' }],
      products: [{ id: 'p1', name: 'Item', stock: 1, min: 3, cost: 50 }],
      sales: [
        { id: 's1', qty: 2, price: 200, cost: 100, date: now - 1000, u: 'Ali', br: 'main' },
        { id: 's2', qty: -1, price: 100, cost: 50, date: now - 1000, r: true, u: 'Ali', br: 'main' }
      ],
      pt: [], expenses: [], mgdDailyCfg: { empTarget: 1000, commPct: 5, retPenalty: 2 }
    },
    TL2: [], toolBody: () => '', toolCtl: () => '', console, Date, Math, Object, Array, Number, String, isFinite,
    fmt: (x) => `${x} ج`, esc: (x) => String(x)
  };
  ctx.window.mdxDaily = undefined;
  vm.runInNewContext(dl, ctx);
  const d = ctx.window.mdxDaily.calcDaily();
  assert.equal(d.expectedDrawer, 1000);
  assert.equal(d.branches.length, 1);
  assert.equal(d.cashiers[0].netRev, 300);
  assert.equal(d.cashiers[0].commission, 13); // 300*5% - 100*2% = 15 - 2 = 13
});

test('v2.3.0 Phase 1-5: security, normalization, CFO office, data science, UX', () => {
  // Phase 1: zero document.write, fail-closed roles, disabled fbRegister, sandboxed iframes
  assert.ok(!html.includes('document.write('), 'document.write still found in index.html');
  assert.ok(!html.includes("catch(_e){SY.role='owner'"), 'fail-open SY.role still found');
  assert.ok(html.includes("SY.role='viewer'"), 'fail-closed viewer role missing');
  assert.ok(html.includes('التسجيل العام معطّل'), 'fbRegister not locked down');
  assert.ok(html.includes('PW.guard'), 'brute-force guard not wired');
  assert.ok(sw.includes("'./magd-cfo.js'"), 'magd-cfo.js missing from sw.js CORE');

  // Phase 2: Arabic normalization & provider/type dedup
  const hctx = { window: {}, document: {}, location: { protocol: 'https:', origin: 'https://x.com', pathname: '/' }, console };
  hctx.window = hctx;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'magd-hooks.js'), 'utf8'), hctx);
  assert.equal(hctx.MDX.normProv('انستاباي'), 'إنستاباي');
  assert.equal(hctx.MDX.normProv('إنستاباي'), 'إنستاباي');
  assert.equal(hctx.MDX.normPtType('سحب'), 'wd');
  assert.equal(hctx.MDX.normPtType('تحويل وارد'), 'trf');
  assert.equal(hctx.MDX.normPhone('+20 101-234-5678'), '1012345678');
  assert.equal(hctx.MDX.normPhone('01012345678'), '1012345678');
  assert.ok(!fs.readFileSync(path.join(root, 'magd-hooks.js'), 'utf8').includes('document.write('), 'document.write still in magd-hooks.js');

  // Phase 3: CFO Balance Sheet, Zakat, WAC
  const now = Date.now(), DAY = 86400000;
  const cfoCtx = {
    window: { mdxAnalytics: { calcArApAging: () => ({ arTotal: 500, epTotal: 200, apTotal: 300 }) } },
    S: {
      products: [{ id: 'p1', name: 'A', stock: 10, cost: 100, price: 150 }],
      wallets: [{ name: 'VC', bal: 1000 }],
      cdr: [{ type: 'in', amt: 400 }],
      ownerTx: [{ type: 'draw', amt: 250 }, { type: 'capital', amt: 5000 }],
      sales: [{ id: 's1', qty: 2, price: 150, cost: 100, date: now - DAY }],
      pt: [{ id: 'pt1', fee: 50, cost: 10, date: now - DAY }],
      pinv: [
        { items: [{ pid: 'p1', qty: 10, cost: 100 }] },
        { items: [{ pid: 'p1', qty: 10, cost: 120 }] }
      ],
      mgdCfoCfg: { goldPrice: 10, zakatMode: 'cost' } // Nisab = 850
    },
    TL2: [], toolBody: () => '', toolCtl: () => '', console, Date, Math, Object, Array, Number, String, isFinite,
    fmt: (x) => `${x} ج`, esc: (x) => String(x)
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'magd-cfo.js'), 'utf8'), cfoCtx);
  const bs = cfoCtx.window.mdxCfo.calcBalanceSheet();
  assert.equal(bs.totalAssets, 400 + 1000 + 1000 + 500 + 200);
  assert.equal(bs.equity, 3100 - 300);
  assert.equal(bs.draws, 250);
  assert.equal(bs.capitalIn, 5000);
  assert.equal(bs.zakatDue, 70); // 2800 * 0.025
  const wac = cfoCtx.window.mdxCfo.calcWac();
  assert.equal(wac[0].wac, 110); // (10*100 + 10*120)/20

  // Phase 4: PVM, Unified LTV, Churn, GMROI
  const actx = { window: { MDX: hctx.MDX }, console, Date, Math, Object, Array, Number, String, isFinite };
  actx.window = actx;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'magd-analytics.js'), 'utf8'), actx);
  const d2 = {
    products: [{ id: 'p1', name: 'P1', cat: 'C1', stock: 10, cost: 100, price: 200 }],
    customers: [{ id: 'c1', name: 'Ali', phone: '01012345678', bal: 50 }],
    ep: [{ id: 'e1', name: 'Ali', phone: '+201012345678' }],
    sales: [
      { id: 's1', pid: 'p1', cid: 'c1', qty: 3, price: 200, cost: 100, date: now - 5 * DAY },
      { id: 's2', pid: 'p1', cid: 'c1', qty: 2, price: 180, cost: 100, date: now - 40 * DAY },
      { id: 's3', pid: 'p1', cid: 'c2', qty: 1, price: 200, cost: 100, date: now - 35 * DAY }
    ],
    pt: [{ id: 'pt1', pid: 'e1', fee: 40, cost: 10, date: now - 3 * DAY }]
  };
  const pvm = actx.mdxAnalytics.calcPvmVariance(d2, now);
  assert.equal(pvm.deltaGp, 300 - 260);
  const ltv = actx.mdxAnalytics.calcUnifiedLtv(d2);
  const ali = ltv.find((x) => x.phone === '01012345678' || x.phone === '+201012345678');
  assert.ok(ali && ali.shopProfit === 460 && ali.epProfit === 30 && ali.ltv === 440, `unexpected LTV: ${JSON.stringify(ali)}`);
  const churn = actx.mdxAnalytics.calcChurnRisk(d2, now);
  assert.ok(churn.some((c) => c.id === 'c2'));
  const gmroi = actx.mdxAnalytics.calcGmroi(d2, now);
  assert.equal(gmroi[0].gmroi, 3.6); // (300*12)/1000

  // Phase 5: tools search/favorites, mobile bottom nav, a11y
  assert.ok(html.includes('id="tlQ"') && html.includes('magd_fav_tools_v1'), 'tools search/favorites missing');
  assert.ok(html.includes('id="mBotNav"') && html.includes('aria-label="التنقل الرئيسي"'), 'bottom nav or aria-label missing');
  assert.ok(html.includes('#mBotNav{display:none;position:fixed;top:auto;bottom:0;left:0;right:0;margin:0;'), '#mBotNav must set top:auto and margin:0');
});

test('PW.guard progressive brute-force lockout works', () => {
  const store = {};
  const ls = { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const sctx = { window: { crypto: { subtle: {}, getRandomValues: () => {} } }, localStorage: ls, TextEncoder, TextDecoder, Date, Math, Object, String, JSON, console };
  sctx.window = sctx;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'magd-sec.js'), 'utf8'), sctx);
  for (let i = 0; i < 4; i++) assert.equal(sctx.PW.guard.fail('owner').waitSec, 0);
  assert.equal(sctx.PW.guard.fail('owner').waitSec, 30);
  assert.equal(sctx.PW.guard.check('owner').ok, false);
  sctx.PW.guard.reset('owner');
  assert.equal(sctx.PW.guard.check('owner').ok, true);
});

test('v2.4.0 security #4, Cart, Payment, CA e-pay, and interactive Dashboard checks', () => {
  // 1. Security #4: fbPack strips S.rec unconditionally; pw/users are opt-in
  const fbMatch = html.match(/function fbPack\(\)\{[\s\S]*?\n\}/);
  assert.ok(fbMatch, 'fbPack not found');
  assert.ok(!/pack\s*=\s*\{[^}]*\brec\s*:/.test(fbMatch[0]), 'S.rec must NOT be inside fbPack');
  assert.ok(fbMatch[0].includes("magd_sync_auth"), 'opt-in magd_sync_auth missing in fbPack');
  assert.ok(html.includes('id="fbSyncAuth"'), 'sync auth checkbox missing');
  assert.ok(html.includes('firebase deploy --only firestore:rules'), 'Firebase Console checklist missing');

  // 2. Cloudflare Worker Gemini proxy exists and parses cleanly
  const proxyPath = path.join(root, 'cloudflare-worker', 'gemini-proxy.js');
  assert.ok(fs.existsSync(proxyPath), 'cloudflare-worker/gemini-proxy.js missing');
  const proxyCode = fs.readFileSync(proxyPath, 'utf8');
  assert.ok(proxyCode.includes('ALLOWED_ORIGINS') && proxyCode.includes('GEMINI_API_KEY') && proxyCode.includes('checkRateLimit'), 'proxy template missing security guards');
  execFileSync(process.execPath, ['--input-type=module', '--check'], { input: proxyCode, stdio: 'pipe' });

  // 3. Cart / POS fixes: [data-qi] bound, #cartQ bound, HELD merge + stock clamp, wprice guard, live totals
  assert.ok(html.includes("document.querySelectorAll('[data-qi]')"), '[data-qi] direct qty binding missing');
  assert.ok(html.includes("if($('cartQ')){$('cartQ').oninput"), '#cartQ search binding missing');
  assert.ok(html.includes("لا يوجد سعر جملة محدد لهذا الصنف"), 'wholesale wprice guard missing');
  assert.ok(html.includes('id="cartNetVal"') && html.includes('id="cartDiscVal"'), 'live cart totals missing');
  assert.ok(html.includes('pos-grid-layout has-cart'), 'responsive two-column POS layout missing');

  // 4. Payment / E-Pay fixes: co:mdxCoId(), normProv, normPhone match, required person on pending/transfer, epEntries handles transfer
  assert.ok(html.includes('S.pt.push({id:uid(),co:mdxCoId(),'), 'S.pt.push missing co:mdxCoId()');
  assert.ok(html.includes('S.ep.push({id:pid,co:mdxCoId(),'), 'S.ep.push missing co:mdxCoId()');
  assert.ok(html.includes('const needsPerson=(pmv===\'credit\'||pend||trf);'), 'needsPerson guard missing in pay submit');
  assert.ok(html.includes('صافي ربح العملية: 0 ج'), 'ypv initial preview should use Western 0');
  assert.ok(html.includes('const isTr=!!x.transfer&&!x.credit;'), 'epEntries must handle transfer');

  // 5. Customer Analysis e-pay upgrades
  assert.ok(html.includes('id="caEpTopCh"') && html.includes('id="caEpProvCh"'), 'CA e-pay Chart.js canvases missing');
  assert.ok(html.includes('window.caOpenEpDetail=epDetail;'), 'caOpenEpDetail export missing');
  assert.ok(html.includes('linkedShop'), 'unified shop+epay link missing in epRows');

  // 6. Dashboard kdb fixes + interactive Chart.js
  assert.ok(!html.includes('(S.epd||[]).filter(m=>m.id===x.id)'), 'kdb m.id===x.id typo still present');
  assert.ok(html.includes('cardColor:cfg.dark'), 'styleCss must return cardColor');
  assert.ok(html.includes('id="kdbTrendChart"') && html.includes('id="kdbProdChart"') && html.includes('id="kdbProvChart"'), 'kdb interactive Chart.js canvases missing');
  assert.ok(html.includes('window.caOpenEpDetail(id)'), 'kdb ep rank click should open modal');
  assert.ok(!html.includes(`onclick="go('pay')"`), 'inline onclick go(pay) should be removed from kdb');
  assert.ok(!html.includes(`onclick="go('prod')"`), 'inline onclick go(prod) should be removed from kdb');
  assert.ok(!html.includes('toLocaleDateString(\'ar-EG\')'), 'remaining ar-EG numeric dates found');
});

test('v2.4.1 fixes: POS grid overflow, injectSaleCustBar, CFO/Cash live balances, AR/EP aging, pm options 3 & 4', () => {
  // 1. POS grid minmax(0) & min-width: 0 & mobile cart on top
  assert.ok(html.includes('grid-template-columns:minmax(0,1fr)'), 'POS grid must use minmax(0,1fr)');
  assert.ok(html.includes('grid-template-columns:minmax(0,1.25fr) minmax(0,.85fr)'), 'POS desktop grid must use minmax(0,...)');
  assert.ok(html.includes('.pos-grid-layout>*{min-width:0;max-width:100%}'), 'POS grid children must set min-width:0');
  assert.ok(html.includes('.pos-cart-col{order:-1}'), 'mobile cart should stack on top');
  assert.ok(html.includes("const targetCard=cartCard||prodCard;"), 'injectSaleCustBar must not target product cards');

  // 2. Payment options 3 & 4 double-entry accounting
  assert.ok(html.includes('const _ptWalAmt='), '_ptWalAmt helper missing');
  assert.ok(html.includes('pendCashOut:pend?1:0'), 'pendCashOut flag missing in S.pt.push');
  assert.ok(html.includes('data-ytrdone='), 'option 3 settlement button missing');
  assert.ok(html.includes('id="ypmHint"'), 'live pm accounting hint missing');

  // Verify _ptWalAmt math
  const wctx = { sgn: (x) => (x.type === 'wd' || x.type === 'trin') ? 1 : -1 };
  const pmFn = html.match(/const _ptWalAmt=[^;]+;/);
  assert.ok(pmFn, '_ptWalAmt declaration not found');
  const fn = vm.runInNewContext(pmFn[0] + '\n_ptWalAmt;', wctx);
  assert.equal(fn({ type: 'wd', amt: 1000, transfer: 1, credit: false }), 1000);
  assert.equal(fn({ type: 'dep', amt: 1000, transfer: 1, credit: false }), 1000);
  assert.equal(fn({ type: 'wd', amt: 1000, pend: 1, pendCashOut: 1 }), 0);
  assert.equal(fn({ type: 'wd', amt: 1000, pend: 0, pendCashOut: 1 }), 1000);

  // 3. CFO & Cash call live walf and cashBal (not undefined local wal)
  const cfoCode = fs.readFileSync(path.join(root, 'magd-cfo.js'), 'utf8');
  const cashCode = fs.readFileSync(path.join(root, 'magd-cash.js'), 'utf8');
  assert.ok(cfoCode.includes('walf') && cfoCode.includes('cashBal') && !cfoCode.includes("typeof wal === 'function'"), 'magd-cfo.js must use walf & cashBal');
  assert.ok(cashCode.includes('walf') && cashCode.includes('cashBal') && !cashCode.includes("typeof wal === 'function'"), 'magd-cash.js must use walf & cashBal');

  // 4. calcArApAging includes credit sales in AR and handles ep transfer / pendCashOut / epm accurately
  const actx = { window: {}, console, Date, Math, Object, Array, Number, String, isFinite };
  actx.window = actx;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'magd-analytics.js'), 'utf8'), actx);
  const now = Date.now();
  const ag = actx.mdxAnalytics.calcArApAging({
    customers: [{ id: 'c1', name: 'Ali' }],
    sales: [{ id: 's1', cid: 'c1', credit: true, qty: 2, price: 300, date: now - 5 * 86400000 }],
    dbt: [{ id: 'd1', cid: 'c1', amt: 400, date: now - 10 * 86400000 }],
    pay: [{ id: 'p1', cid: 'c1', amt: 100, date: now - 2 * 86400000 }],
    ep: [{ id: 'e1', name: 'A' }, { id: 'e2', name: 'B' }, { id: 'e3', name: 'C' }],
    epd: [{ id: 'ed1', pid: 'e1', amt: 500, date: now - 5 * 86400000 }],
    epp: [],
    epm: [],
    pt: [
      { id: 't1', pid: 'e2', amt: 1000, fee: 0, transfer: 1, credit: false, date: now },
      { id: 't2', pid: 'e3', amt: 700, fee: 10, pend: 1, pendCashOut: 1, credit: false, date: now }
    ],
    sl: []
  }, now);
  assert.equal(ag.arTotal, 900); // 400 dbt + 600 credit sale - 100 pay
  assert.equal(ag.epTotal, 1200); // e1: 500 + e3: 700
  assert.equal(ag.epPayable, 1000); // e2: 1000 owed to customer
});

test('v2.4.2 system audit: glossary drawer listeners, global Escape for all .ov, zero epd m.id typos', () => {
  const visCode = fs.readFileSync(path.join(root, 'magd-vision.js'), 'utf8');
  assert.ok(visCode.includes('function ensureListeners()'), 'ensureListeners missing in magd-vision.js');
  assert.ok(visCode.includes('ensureListeners();\n  }\n  ensureListeners();') || (visCode.match(/ensureListeners\(\)/g) || []).length >= 3, 'ensureListeners must be called immediately on load');
  assert.ok(visCode.includes('data-act="vdback"') && visCode.includes('_vb.onclick'), 'direct vdback binding missing in drawDrill');
  assert.ok(visCode.includes('data-act="vdclose"') && visCode.includes('_vc.onclick'), 'direct vdclose binding missing in drawDrill');

  // Global Escape & backdrop handle ALL .ov modals (not just #ov)
  assert.ok(html.includes('var ovs=document.querySelectorAll(".ov");'), 'global Escape must handle all .ov modals');
  assert.ok(html.includes('t.classList.contains("ov")'), 'global backdrop click close missing');

  // Zero remaining epd/epp .filter(m=>m.id===...) typos
  assert.ok(!/(epd|epp|epm)\|\|\[\]\)\.filter\([^)]*\.id===/.test(html), 'remaining epd/epp/epm .id=== typo in index.html');

  // Dark mode + version badge parity (bumped to v2.5.0 in next test)
  assert.ok(fs.readFileSync(path.join(root, 'magd-cfo.js'), 'utf8').includes('Magd ERP v2.5.0'), 'magd-cfo.js badge should be v2.5.0');
  const readCode = fs.readFileSync(path.join(root, 'magd-read.js'), 'utf8');
  assert.ok(readCode.includes('var(--surf-2)') && readCode.includes("toLocaleDateString('en-GB')"), 'magd-read.js dark mode & en-GB missing');
});

test('v2.5.0 CFO e-pay analytics: 7 restored sections, 12-month trend, walf fix, 10 Chart.js canvases', () => {
  const epCode = fs.readFileSync(path.join(root, 'magd-epay.js'), 'utf8');
  // Must fix old typeof wal === 'function' bug and use walf
  assert.ok(!epCode.includes("typeof wal === 'function'"), 'magd-epay.js still has broken typeof wal check');
  assert.ok(epCode.includes('window.walf'), 'magd-epay.js must call live window.walf');
  assert.ok(epCode.includes('Magd ERP v2.5.0'), 'magd-epay.js badge must be v2.5.0');
  assert.ok(epCode.includes('linear-gradient(270deg,'), 'DSO gauge gradient must be RTL (270deg)');
  // All 10+ Chart.js canvas IDs present
  for (const cid of ['epProvBar', 'epTypeDonut', 'epTypeBar', 'epTrend12Ch', 'epDayBar', 'epMatrixCh', 'epParetoCh', 'epCrossDonut', 'epCrossBar', 'epRetDonut', 'epPer1kCh', 'epDsoAgeCh', 'epWalEffCh']) {
    assert.ok(epCode.includes(cid), `missing canvas ID ${cid} in magd-epay.js`);
  }
  // 12-month loop
  assert.ok(epCode.includes('for (var mi = 11; mi >= 0; mi--)'), '12-month loop missing');

  // Version parity across files (bumped to v3.8.0)
  assert.ok(html.includes('<title>Magd ERP v3.9.0</title>'), 'index.html title must be v3.9.0');
  assert.ok(sw.includes("const CACHE = 'magd-erp-v3900';"), 'sw.js CACHE must be magd-erp-v3900');
  assert.ok(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8').includes('v3.8.0'), 'manifest must be v3.8.0');
  assert.ok(fs.readFileSync(path.join(root, 'magd-hooks.js'), 'utf8').includes("version: '3.8.0'"), 'magd-hooks version must be 3.0.0');

  // Unit test mdxEpay.analyze() math
  const now = Date.now(), DAY = 86400000;
  const ectx = {
    window: {},
    document: { getElementById: () => null, querySelectorAll: () => [], documentElement: { getAttribute: () => 'light' } },
    PV: ['فودافون كاش', 'إنستاباي'],
    walf: (p) => (p === 'فودافون كاش' ? 10000 : 20000),
    TL2: [], toolBody: () => '', toolCtl: () => '', console, Date, Math, Object, Array, Number, String, isFinite,
    fmt: (x) => `${x} ج`, esc: (x) => String(x),
    S: {
      ep: [
        { id: 'e1', name: 'علي', phone: '01011112222' },
        { id: 'e2', name: 'منى', phone: '01122223333' },
        { id: 'e3', name: 'كريم', phone: '01233334444' }
      ],
      pt: [
        { id: 't1', pid: 'e1', prov: 'فودافون كاش', type: 'wd', amt: 5000, fee: 100, cost: 20, date: now - 2 * DAY },
        { id: 't2', pid: 'e1', prov: 'إنستاباي', type: 'dep', amt: 4000, fee: 80, cost: 10, date: now - 3 * DAY },
        { id: 't3', pid: 'e2', prov: 'فودافون كاش', type: 'bill', amt: 500, fee: 20, cost: 5, date: now - 4 * DAY },
        { id: 't4', pid: 'e3', prov: 'إنستاباي', type: 'trf', amt: 2000, fee: 10, cost: 30, credit: true, date: now - 10 * DAY },
        { id: 't5', pid: 'e1', prov: 'فودافون كاش', type: 'wd', amt: 1000, fee: 20, cost: 5, date: now - 65 * DAY }
      ],
      epd: [{ id: 'd1', pid: 'e3', amt: 500, date: now - 15 * DAY }],
      epp: [{ id: 'p1', pid: 'e3', amt: 300, date: now - 5 * DAY }],
      epm: [],
      wr: [{ id: 'w1', prov: 'فودافون كاش', diff: -20, date: now - 2 * DAY }],
      rt: { 'فودافون كاش': 2.5 },
      wlim: { 'فودافون كاش': { d: 60000, m: 200000 } },
      customers: []
    }
  };
  ectx.window = ectx;
  ectx.window.walf = ectx.walf;
  vm.runInNewContext(epCode, ectx);
  const A = ectx.window.mdxEpay.analyze();
  assert.equal(A.months12.length, 12, 'months12 must have exactly 12 entries');
  assert.equal(A.persons.length, 3, 'expected 3 distinct persons in last 30d');
  assert.equal(A.typeRows.length, 4, 'expected 4 distinct transaction types');
  assert.equal(A.provRows.length, 2, 'expected 2 providers');
  assert.equal(A.crossRows.find((c) => c.key === 'multi').n, 1, 'e1 should be multi-service');
  assert.equal(A.count80, 1, 'e1 delivers >=80% of positive profit');
  assert.equal(A.retCount, 1, 'e1 had txn 65d ago so should be returning');
  assert.equal(A.newCount, 2, 'e2 and e3 should be new');
  assert.equal(A.avgDso, 5, 'e3 lastDebt was 10d ago, lastPay 5d ago -> DSO = 5 days');
  assert.equal(A.persons.find((p) => p.pid === 'e3').quad, 'risk', 'e3 has negative profit -> risk quadrant');
  assert.equal(A.persons.find((p) => p.pid === 'e1').quad, 'star', 'e1 has high volume & margin -> star quadrant');
  assert.equal(A.walRows.find((w) => w.prov === 'فودافون كاش').bal, 10000, 'live walf balance must be used');
  assert.equal(A.provRows.find((p) => p.prov === 'فودافون كاش').shortage, -20, 'reconciliation shortage must attach to provider');
  assert.ok(A.rateRows.find((r) => r.prov === 'فودافون كاش').target === 2.5, 'target rate S.rt must match');
  assert.ok(A.totalDue > 0, 'totalDue should reflect open credit/debt');
  // Render HTML for all 5 tabs and confirm zero runtime throws
  for (const t of ['summary', 'trends', 'customers', 'risk', 'wallets']) {
    ectx.window.mdxEpay.setTab(t);
    const out = ectx.toolBody('epay');
    assert.ok(typeof out === 'string' && out.length > 200 && !out.startsWith('<div class="card bad">خطأ:'), `tab ${t} render failed: ${out.slice(0, 120)}`);
  }
});

test('v2.9.0 Executive BI Visual Studio (magd-bi.js): records, equilibrium, X-Ray, RFM Lite, radial gauge, glow orbs, halo labels, responsive polish', () => {
  const biCode = fs.readFileSync(path.join(root, 'magd-bi.js'), 'utf8');
  assert.ok(sw.includes("'./magd-bi.js'"), 'magd-bi.js missing from sw.js CORE');
  assert.ok(html.includes('src="./magd-bi.js?v=3900"'), 'magd-bi.js script tag missing from index.html');
  assert.ok(html.includes('id="hdrThemeBtn"') && html.includes('id="hdrBiBtn"'), 'global header theme & BI shortcut buttons missing');
  assert.ok(!biCode.includes('document.write('), 'document.write forbidden in magd-bi.js');
  assert.ok(biCode.includes("sandbox', 'allow-same-origin allow-modals"), 'PDF print iframe must be sandboxed');
  assert.ok(biCode.includes('biDataLabels') && biCode.includes('biTicker') && biCode.includes('biDoPngMob') && biCode.includes('biLogoInp'), 'BI Pro UI elements missing');
  assert.ok(biCode.includes('tabular-nums'), 'tabular-nums missing in magd-bi.js');
  // v2.9.0 Visual Studio Polish static guards
  for (const tok of ['gaugeSvg', 'bi-dot', 'biPulse', 'biFadeUp', 'bi-kpi-glow', 'color-scheme', 'strokeText', 'bi-eq-grid']) {
    assert.ok(biCode.includes(tok), `v2.9.0 visual token missing: ${tok}`);
  }

  for (const cid of ['biTrendCh', 'biWaterfallCh', 'biCompCh', 'biCatCh', 'biProvCh', 'biCashierCh', 'biEpTopCh', 'biEpTypeCh', 'biRoceCh', 'biCmpModeCh']) {
    assert.ok(biCode.includes(cid), `missing canvas ID ${cid} in magd-bi.js`);
  }

  const now = Date.now(), DAY = 86400000;
  const bctx = {
    window: {},
    document: { getElementById: () => null, querySelectorAll: () => [], documentElement: { getAttribute: () => 'light', setAttribute: () => {} } },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    PV: ['فودافون كاش'],
    cashBal: () => 5000,
    walf: () => 12000,
    TL2: [], toolBody: () => '', toolCtl: () => '', console, Date, Math, Object, Array, Number, String, JSON, isFinite,
    fmt: (x) => `${x} ج`, esc: (x) => String(x),
    S: {
      shop: 'المجد',
      pw: 'SECRET_HASH',
      rec: 'SECRET_REC',
      mgdBiCfg: { managerNote: 'خطة الأسبوع المهمة' },
      companies: [
        { id: 'c1', name: 'شركة المحل', color: '#0f766e', active: true, goal: 1000 },
        { id: 'c2', name: 'شركة الدفع', color: '#2563eb', active: true, goal: 500 }
      ],
      products: [{ id: 'p1', co: 'c1', name: 'شاحن', cat: 'شواحن', stock: 10, min: 3, cost: 100, price: 200 }],
      customers: [{ id: 'cu1', co: 'c1', name: 'أحمد علي', phone: '01012345678' }],
      sales: [{ id: 's1', co: 'c1', cid: 'cu1', pid: 'p1', qty: 3, price: 200, cost: 100, disc: 0, u: 'سارة', date: now - 2 * DAY }],
      ep: [
        { id: 'ep1', co: 'c2', name: 'أحمد علي', phone: '+201012345678' },
        { id: 'ep2', co: 'c2', name: 'عميل صامت', phone: '01199998888' }
      ],
      pt: [
        { id: 't1', co: 'c2', pid: 'ep1', prov: 'فودافون كاش', type: 'wd', amt: 2000, fee: 50, cost: 10, date: now - DAY },
        { id: 't4', co: 'c2', pid: 'ep1', prov: 'فودافون كاش', type: 'dep', amt: 800, fee: 20, cost: 5, date: now - 2 * DAY },
        { id: 't2', co: 'c2', pid: 'ep2', prov: 'فودافون كاش', type: 'trf', amt: 1000, fee: 30, cost: 5, transfer: 1, credit: false, date: now - 15 * DAY },
        { id: 't3', co: 'c2', pid: 'ep2', prov: 'فودافون كاش', type: 'wd', amt: 700, fee: 20, cost: 5, pend: 1, pendCashOut: 1, date: now - 20 * DAY }
      ],
      expenses: [{ id: 'e1', co: 'c1', amt: 50, date: now - DAY }],
      wr: [], dbt: [{ id: 'd1', co: 'c1', cid: 'cu1', amt: 250, date: now - DAY }], pay: [], sl: [], epd: [], epp: [], epm: [], br: []
    }
  };
  bctx.window = bctx;
  bctx.window.cashBal = bctx.cashBal;
  bctx.window.walf = bctx.walf;
  vm.runInNewContext(biCode, bctx);

  assert.equal(bctx.TL2[0][0], 'bi', 'bi tool should register in TL2');
  const A = bctx.window.mdxBi.compute();
  assert.equal(A.cur.shopRev, 600);
  assert.equal(A.cur.epFee, 120); // 50 + 20 + 30 + 20
  assert.equal(A.cur.totalRev, 720);
  assert.equal(A.cur.netProfit, 345); // (600-300) + (120-25) - 50 = 345
  assert.equal(A.totalCash, 17000);
  // v2.8.0 Records & Equilibrium
  assert.equal(A.equilibrium.wdTotal, 2700); // 2000 + 700
  assert.equal(A.equilibrium.depTotal, 800);
  assert.equal(A.equilibrium.trfTotal, 1000);
  assert.equal(A.equilibrium.drawerNet, -1900); // 800 - 2700
  assert.equal(A.equilibrium.tone, 'warn', 'withdrawal dominant >=65% must warn');
  assert.equal(A.epRecords.biggestWd.amt, 2000);
  assert.equal(A.epRecords.biggestDep.amt, 800);
  assert.equal(A.epRecords.biggestTrf.amt, 1000);
  assert.equal(A.epRecords.biggestCustVol.name, 'أحمد علي');
  assert.ok(A.rfmCounts.platinum >= 1, 'أحمد علي should be platinum RFM tier');
  assert.equal(A.segCounts.gold, 1);
  assert.equal(A.silentVips.length, 1);
  assert.equal(A.openOpt3.length, 1);
  assert.equal(A.openOpt4.length, 1);

  // What-If check: +10% price (+60), -20% expense (+10) -> 345 + 70 = 415
  bctx.window.mdxBi.setState({ wi: { pricePct: 10, expPct: -20, feePct: 0 } });
  const Awi = bctx.window.mdxBi.compute();
  assert.equal(Awi.wiNet, 415);
  assert.equal(Awi.wiDiff, 70);

  // Privacy mask, managerNote & zero secrets check in exported snapshot
  bctx.window.mdxBi.setState({ maskPhones: true, maskCost: true, maskNames: true });
  const snap = bctx.window.mdxBi.buildSnapshotPayload();
  const snapStr = JSON.stringify(snap);
  assert.ok(!snapStr.includes('SECRET_HASH') && !snapStr.includes('SECRET_REC'), 'secrets leaked into BI snapshot!');
  assert.ok(!snapStr.includes('01012345678') && !snapStr.includes('أحمد علي'), 'phone/name leaked while privacy mask enabled!');
  assert.equal(snap.kpis.expAmt, null, 'expAmt must be hidden when maskCost is enabled');
  assert.equal(snap.managerNote, 'خطة الأسبوع المهمة');
  assert.ok(snap.equilibrium && snap.rfmCounts, 'v2.8.0 snapshot fields missing');

  // Render all 3 BI pages cleanly
  for (const pg of ['exec', 'epay360', 'compare']) {
    bctx.window.mdxBi.setState({ page: pg });
    const out = bctx.toolBody('bi');
    assert.ok(out.includes('id="biRoot"') && out.includes('v3.8.0') && out.includes('id="biTicker"') && out.includes('bi-dot') && !out.includes('خطأ في بوابة المدير'), `BI page ${pg} render failed`);
    if (pg === 'exec') assert.ok(out.includes('bi-kpi-glow') && out.includes('<svg direction="ltr" width="92"'), 'exec page missing KPI glow orb or radial Break-Even gauge SVG');
  }
});

test('v3.8.0 Customer Power BI Studio (magd-cust-bi.js): unified 360, sales & e-pay deep dives, churn, aging, companies, privacy, exports', () => {
  const cbiCode = fs.readFileSync(path.join(root, 'magd-cust-bi.js'), 'utf8');
  assert.ok(sw.includes("'./magd-cust-bi.js'"), 'magd-cust-bi.js missing from sw.js CORE');
  assert.ok(html.includes('src="./magd-cust-bi.js?v=3900"'), 'magd-cust-bi.js script tag missing from index.html');
  assert.ok(html.includes('id="hdrCbiBtn"'), '#hdrCbiBtn header shortcut missing from index.html');
  assert.ok(!cbiCode.includes('document.write('), 'document.write forbidden in magd-cust-bi.js');
  assert.ok(cbiCode.includes("sandbox', 'allow-same-origin allow-modals"), 'PDF print iframe must be sandboxed');
  for (const cid of ['cbiRfmCh', 'cbiGrowthCh', 'cbiParetoCh', 'cbiTopLtvCh', 'cbiCompCh', 'cbiSalesTopCh', 'cbiPayMixCh', 'cbiSalesMatCh', 'cbiShopAgeCh', 'cbiEpBubCh', 'cbiEpStackCh', 'cbiProvCh', 'cbiHourCh', 'cbiUniAgeCh', 'cbiDowCh']) {
    assert.ok(cbiCode.includes(cid), `missing canvas ID ${cid} in magd-cust-bi.js`);
  }

  const now = Date.now(), DAY = 86400000;
  const ctx = {
    window: {},
    document: { getElementById: () => null, querySelectorAll: () => [], documentElement: { getAttribute: () => 'dark', setAttribute: () => {} } },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    TL2: [], toolBody: () => '', toolCtl: () => '', console, Date, Math, Object, Array, Number, String, JSON, isFinite,
    fmt: (x) => `${x} ج`, esc: (x) => String(x),
    S: {
      shop: 'المجد',
      pw: 'TOP_SECRET_HASH',
      rec: 'TOP_SECRET_REC',
      companies: [
        { id: 'c1', name: 'شركة المحل', color: '#059669', active: true },
        { id: 'c2', name: 'شركة الدفع', color: '#2563eb', active: true }
      ],
      products: [{ id: 'p1', co: 'c1', name: 'شاحن', cat: 'شواحن', stock: 10, cost: 100, price: 200 }],
      customers: [
        { id: 'cu1', co: 'c1', name: 'أحمد ذهب', phone: '01012345678', ws: true, dsc: 5 },
        { id: 'cu2', co: 'c1', name: 'منى بيع فقط', phone: '01155556666', ws: false, dsc: 0 }
      ],
      sales: [
        { id: 's1', iv: 'iv1', co: 'c1', cid: 'cu1', pid: 'p1', name: 'شاحن', qty: 5, price: 200, cost: 100, disc: 50, credit: false, pm: 'cash', u: 'سارة', date: now - 2 * DAY },
        { id: 's2', iv: 'iv2', co: 'c1', cid: 'cu2', pid: 'p1', name: 'شاحن', qty: 2, price: 200, cost: 100, disc: 0, credit: true, pm: 'cash', u: 'سارة', date: now - 40 * DAY },
        { id: 's3', iv: 'iv3', co: 'c1', cid: 'cu2', pid: 'p1', name: 'شاحن', qty: 1, price: 200, cost: 100, disc: 0, credit: false, pm: 'cash', u: 'سارة', date: now - 20 * DAY },
        { id: 's4', iv: 'iv4', co: 'c1', cid: '', pid: 'p1', name: 'شاحن', qty: 1, price: 200, cost: 100, disc: 0, credit: false, pm: 'cash', u: 'سارة', date: now - DAY }
      ],
      ep: [
        { id: 'ep1', co: 'c2', name: 'أحمد ذهب', phone: '+201012345678' },
        { id: 'ep2', co: 'c2', name: 'خالد دفع فقط', phone: '01299998888' }
      ],
      pt: [
        { id: 't1', co: 'c2', pid: 'ep1', prov: 'فودافون كاش', type: 'wd', amt: 2000, fee: 50, cost: 10, date: now - DAY },
        { id: 't2', co: 'c2', pid: 'ep1', prov: 'فودافون كاش', type: 'dep', amt: 1000, fee: 30, cost: 5, date: now - 3 * DAY },
        { id: 't3', co: 'c2', pid: 'ep2', prov: 'إنستاباي', type: 'trf', amt: 1500, fee: 40, cost: 10, credit: true, date: now - 15 * DAY },
        { id: 't4', co: 'c2', pid: 'ep2', prov: 'إنستاباي', type: 'bill', amt: 500, fee: 20, cost: 5, date: now - 25 * DAY }
      ],
      dbt: [{ id: 'd1', co: 'c1', cid: 'cu2', amt: 100, date: now - 45 * DAY }],
      pay: [{ id: 'py1', co: 'c1', cid: 'cu2', amt: 50, date: now - 10 * DAY }],
      epd: [], epp: [], epm: [], br: []
    }
  };
  ctx.window = ctx;
  vm.runInNewContext(cbiCode, ctx);

  assert.equal(ctx.TL2[0][0], 'cbi', 'cbi tool must register in TL2');
  const A = ctx.window.mdxCustBi.compute();
  assert.equal(A.segCounts.gold, 1, 'أحمد ذهب must merge shop + e-pay via phone');
  assert.equal(A.segCounts.shopOnly, 1, 'منى should be shopOnly');
  assert.equal(A.segCounts.epOnly, 1, 'خالد should be epOnly');
  assert.equal(A.walkInRev, 200, 'walk-in unattributed sale tracked separately');
  assert.equal(A.totSDebt, 450, 'منى shop debt: 400 credit + 100 dbt - 50 pay = 450');
  assert.equal(A.totEDue, 1540, 'خالد e-pay credit: 1500 + 40 fee = 1540');
  assert.equal(A.churnShop.length, 1, 'منى has 2 sales, last 20d ago -> shop churn');
  assert.equal(A.churnEp.length, 1, 'خالد has 2 ops, last 15d ago -> e-pay churn');
  assert.equal(A.crossShopToEp.length, 1, 'منى is cross-sell shop->epay opportunity');
  assert.equal(A.crossEpToShop.length, 1, 'خالد is cross-sell epay->shop opportunity');
  assert.equal(A.compRows.length, 2, 'must compare both companies');

  // Privacy mask & zero secrets in exported snapshot
  ctx.window.mdxCustBi.setState({ maskPhones: true, maskCost: true, maskNames: true });
  const snap = ctx.window.mdxCustBi.buildSnapshotPayload();
  const sStr = JSON.stringify(snap);
  assert.ok(!sStr.includes('TOP_SECRET_HASH') && !sStr.includes('TOP_SECRET_REC'), 'secrets leaked into Customer BI snapshot!');
  assert.ok(!sStr.includes('01012345678') && !sStr.includes('أحمد ذهب'), 'PII leaked with privacy mask on!');

  // Render all 4 pages cleanly
  for (const pg of ['overview', 'sales', 'epay', 'risk']) {
    ctx.window.mdxCustBi.setState({ page: pg });
    const out = ctx.toolBody('cbi');
    assert.ok(out.includes('id="cbiRoot"') && out.includes('v3.8.0') && out.includes('id="cbiTicker"') && out.includes('cbi-dot') && !out.includes('خطأ في ذكاء العملاء'), `CBI page ${pg} render failed`);
  }
});


test('v3.8.0 pre-handover polish regressions: barcode input, wlim ld/lm, cloud sync keys, log/TL fallbacks, XSS, CSV guard, vd-head dark mode, ROCE share', () => {
  assert.ok(html.includes("!$('scanCam')&&!$('scanb')"), 'duplicate #scanb must not crush #pq');
  assert.ok(html.includes('l.a||l.x||l.msg||l.note'), 'logCard/opsList fallback missing');
  assert.ok(html.includes("esc(_cObj.name||nm)"), 'saleCustBar nm must be escaped');
  assert.ok(html.includes('wlimits:S.wlimits||{},mgdBiCfg:S.mgdBiCfg||{},mgdCbiCfg:S.mgdCbiCfg||{}'), 'fbPack missing BI/wlimits keys');
  assert.ok(html.includes('noopener,noreferrer'), 'window.open should include noopener,noreferrer');
  for (const f of ['magd-epay.js', 'magd-bi.js', 'magd-growth.js', 'magd-expert.js']) {
    const code = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(code.includes('lim.ld') || code.includes('l.ld') || code.includes('o.ld'), `${f} must read ld wallet limit key`);
  }
  const vis = fs.readFileSync(path.join(root, 'magd-vision.js'), 'utf8');
  assert.ok(vis.includes('background:var(--surf-2,var(--card));color:var(--tx)'), '.vd-head must support dark mode');
  const cfo = fs.readFileSync(path.join(root, 'magd-cfo.js'), 'utf8');
  assert.ok(cfo.includes('Math.max(0, wallets)'), 'CFO ROCE share must handle negative wallet balances');
});


test('v3.8.0 UX & analytics: cart toggle, 1st-letter pickers, customer area, Best/Worst e-pay leaderboards, split IN/OUT wallet limits', () => {
  assert.ok(html.includes('id="posCartToggle"') && html.includes('magd_pos_cart_vis'), 'POS cart show/hide toggle missing');
  assert.ok(html.includes('id="pqDrop"') && html.includes('id="saleCustQ"') && html.includes('id="saleCustDrop"'), '1st-letter product/customer dropdowns missing');
  assert.ok(html.includes('name="area"') && html.includes('id="ce_a"') && html.includes('id="pcArea"'), 'customer area inputs missing');
  assert.ok(html.includes('data-wvfc=') && html.includes('data-winD=') && html.includes('data-woutD=') && html.includes('const walDir='), 'Vodafone-Cash style split IN/OUT wallet limits missing');
  const cbi = fs.readFileSync(path.join(root, 'magd-cust-bi.js'), 'utf8');
  assert.ok(cbi.includes('cbiAreaCh') && cbi.includes('epLeaderboards') && cbi.includes('أفضل وأسوأ عملاء السحب') && cbi.includes('أفضل وأسوأ عملاء الإيداع') && cbi.includes('أفضل وأسوأ عملاء التحويل') && cbi.includes('حجم العمليات'), 'Customer BI area & Best/Worst leaderboards missing');
  // Functional check for magd-cust-bi.js areaRows & epLeaderboards
  const now = Date.now(), DAY = 86400000;
  const ctx = {
    window: {}, document: { getElementById: () => null, querySelectorAll: () => [], documentElement: { getAttribute: () => 'dark', setAttribute: () => {} } },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    TL2: [], toolBody: () => '', toolCtl: () => '', console, Date, Math, Object, Array, Number, String, JSON, isFinite,
    fmt: (x) => `${x} ج`, esc: (x) => String(x),
    S: {
      shop: 'المجد', companies: [{ id: 'c1', name: 'رئيسية', active: true }], products: [],
      customers: [{ id: 'cu1', co: 'c1', name: 'أحمد', area: 'مدينة نصر', phone: '01011111111' }],
      sales: [{ id: 's1', co: 'c1', cid: 'cu1', qty: 2, price: 300, cost: 200, date: now - DAY }],
      ep: [{ id: 'e1', co: 'c1', name: 'سحب كبير', area: 'المعادي' }, { id: 'e2', co: 'c1', name: 'سحب صغير', area: 'حلوان' }],
      pt: [
        { id: 't1', co: 'c1', pid: 'e1', prov: 'فودافون كاش', type: 'wd', amt: 5000, fee: 50, cost: 5, date: now - DAY },
        { id: 't2', co: 'c1', pid: 'e2', prov: 'فودافون كاش', type: 'wd', amt: 500, fee: 10, cost: 2, date: now - DAY },
        { id: 't3', co: 'c1', pid: 'e2', prov: 'إنستاباي', type: 'dep', amt: 2000, fee: 20, cost: 4, date: now - DAY },
        { id: 't4', co: 'c1', pid: 'e1', prov: 'فودافون كاش', type: 'trf', amt: 3000, fee: 30, cost: 5, date: now - DAY }
      ],
      dbt: [], pay: [], epd: [], epp: [], epm: [], br: []
    }
  };
  ctx.window = ctx;
  vm.runInNewContext(cbi, ctx);
  const A = ctx.window.mdxCustBi.compute();
  assert.ok(A.areaOpts.includes('مدينة نصر') && A.areaOpts.includes('المعادي'), 'areaOpts must include customer and e-pay regions');
  assert.equal(A.epLeaderboards.wd.best[0].name, 'سحب كبير');
  assert.equal(A.epLeaderboards.wd.worst[0].name, 'سحب صغير');
  assert.equal(A.epLeaderboards.dep.best[0].name, 'سحب صغير');
  assert.equal(A.epLeaderboards.trf.best[0].name, 'سحب كبير');
  assert.equal(A.epLeaderboards.vol.best[0].name, 'سحب كبير');
  assert.equal(A.epLeaderboards.vol.worst[0].name, 'سحب صغير');
  // v3.8.0: compact wallet cards stay clean (name + balance only); split IN/OUT lives in reports
  assert.ok(!html.includes("meter('📥 استلام يومي'"), 'compact wallet cards must not show split progress meters');
  assert.ok(fs.readFileSync(path.join(root, 'magd-epay.js'), 'utf8').includes('📥 استلام اليوم'), 'CFO e-pay report must show split IN/OUT columns');
  // v3.8.0: wallet columns selector (2/3/4/6) + daily 60k / monthly 200k equation guards
  assert.ok(html.includes('magd_wal_cols') && html.includes('data-wcols=') && html.includes('id="walGrid"'), 'wallet grid column selector missing');
  assert.ok(html.includes('repeat(${_wCols},minmax(0,1fr))'), 'wallet grid must use _wCols column count');
  assert.ok(html.includes('Math.min(ld-ud-a,remM)') && html.includes(" (من '+fmt(ld)+') "), '#yf live notice must cap daily remaining by monthly and show exact caps');
  assert.ok(html.includes('+o.inD||+o.ld||+wl.maxIn||0') && html.includes('if(inM>0&&inD>inM)'), 'L0 must prioritize o.inD/o.ld and auto-swap if daily > monthly');
  assert.ok(html.includes("const wlim=v=>{if(typeof L0==='function')"), 'wlim must normalize through L0');
  assert.ok(fs.readFileSync(path.join(root, 'magd-epay.js'), 'utf8').includes('if (inLimM > 0 && inLimD > inLimM)'), 'magd-epay.js must auto-swap if daily > monthly');
  assert.ok(fs.readFileSync(path.join(root, 'magd-bi.js'), 'utf8').includes('if (inLimM > 0 && inLim > inLimM)'), 'magd-bi.js must auto-swap if daily > monthly');
  // Unit-check L0 equation when stale S.wlimits has 200000 or swapped inD/inM
  const l0Match = html.match(/^const L0=(v=>\{.*\});$/m);
  assert.ok(l0Match, 'L0 definition not found');
  const testFn = (wlimObj, wlimitsObj) => vm.runInNewContext('const S=' + JSON.stringify({ wlim: wlimObj, wlimits: wlimitsObj }) + '; const L0=' + l0Match[1] + '; L0("فوري");');
  const r1 = testFn({ 'فوري': { inD: 60000, inM: 200000, outD: 60000, outM: 200000 } }, { 'فوري': { maxIn: 200000, maxOut: 200000 } });
  assert.equal(r1.inD, 60000, 'o.inD=60000 must override stale wlimits.maxIn=200000');
  assert.equal(r1.inM, 200000, 'o.inM must remain 200000');
  const r2 = testFn({ 'فوري': { inD: 200000, inM: 60000, outD: 200000, outM: 60000 } }, {});
  assert.equal(r2.inD, 60000, 'swapped inD=200000/inM=60000 must auto-swap daily to 60000');
  assert.equal(r2.inM, 200000, 'swapped inD=200000/inM=60000 must auto-swap monthly to 200000');

});

test('v3.8.0 UI/UX Suite (all 5 pillars + P0 fixes): magd-ux.js, Ctrl+K, Focus Mode, Daily Brief, #yf preview, mobile bottom nav sync, inline backup banner, LTR minus, invoice unit fix', () => {
  const ux = fs.readFileSync(path.join(root, 'magd-ux.js'), 'utf8');
  assert.ok(sw.includes("'./magd-ux.js'"), 'sw.js must pre-cache magd-ux.js');
  assert.ok(html.includes('src="./magd-ux.js?v=3900"'), 'index.html must load magd-ux.js?v=3900');
  assert.ok(ux.includes('uxYfCopyBtn') && ux.includes('repeat(8,minmax(0,1fr))'), '#yf must show 8 boxes side-by-side on desktop with header copy button');
  assert.ok(!ux.includes('nav#nav{display:none!important}'), 'mobile scrollable nav#nav bar must stay visible');
  assert.ok(html.includes('function openNavCustomize()') && html.includes('magd_nav_cfg') && html.includes('data-t="__navcfg"'), 'nav icon customizer (show/hide/reorder) must exist');
  assert.ok(ux.includes('uxBriefTgl') && ux.includes('magd_ux_brief_open'), 'Daily Brief must have collapsible toggle button');
  const dmCode = fs.readFileSync(path.join(root, 'magd-demo.js'), 'utf8');
  assert.ok(!dmCode.includes('id="mdxBannerDemo"') && !dmCode.includes('id="dmLoad"') && !dmCode.includes('أنت تتصفح بيانات تجريبية'), 'Load Demo Data banner and button must be completely hidden');
  assert.ok(!ux.includes('إضافة سريعة للمبلغ:') && !ux.includes('عمليات سريعة:'), 'quick presets and quick amount chips must be removed from #yf');
  ['openCmdPalette', 'toggleFocusMode', 'uxToast', 'uxConfirm', 'uxYfPreview', 'uxStickyCart', 'uxDailyBrief', 'uxOnboard', 'openWaModal', 'exportEodImage', 'IBM Plex Sans Arabic', 'tabular-nums', 'ux-wdot', 'ux-mob-cards', 'uxNetDot'].forEach(k => {
    assert.ok(ux.includes(k), 'magd-ux.js missing ' + k);
  });
  assert.ok(!ux.includes('document.write('), 'magd-ux.js must not use document.write');
  // P0 fixes inside index.html
  assert.ok(html.includes("const fmt=n=>'\\u2066'".replace('\\\\', '\\')) || html.includes('const fmt=n=>\'\\u2066\''), 'fmt() must isolate LTR negative signs');
  assert.ok(html.includes('className="ux-inline-bk"'), 'backup banner #bkb must be inline & theme-aware');
  assert.ok(html.includes("['الفواتير',c.invN,o.invN,0]"), 'compare table الفواتير must NOT append ج currency unit');
  assert.ok(html.includes('📷 اختيار صورة<input id="imgf" type="file"'), 'product image input must not overlap dropbox');
  assert.ok(html.includes('_mo.observe(_vw,{childList:true,subtree:false})'), 'mobile bottom nav must observe #view for active sync');
  assert.ok(fs.readFileSync(path.join(root, 'magd-cust-bi.js'), 'utf8').includes('background:rgba(255,255,255,.22)'), 'Customer BI hero icon must have bright pill contrast');
});

test('v3.8.0 Pro Operations Suite (magd-ops.js): all 8 modules, SMS parser w/ Arabic digits & dup guard, tiered fees, CSV preview, PIN security, cloud sync, SW cache', () => {
  const opsCode = fs.readFileSync(path.join(root, 'magd-ops.js'), 'utf8');
  assert.ok(sw.includes("'./magd-ops.js'"), 'sw.js must pre-cache magd-ops.js');
  assert.ok(html.includes('src="./magd-ops.js?v=3900"'), 'index.html must load magd-ops.js?v=3900');
  assert.ok(html.includes('opsTiers:S.opsTiers||{}') && html.includes('opsShifts:S.opsShifts||[]') && html.includes('pack.opsSec=S.opsSec||{}'), 'fbPack must sync ops fields and gate opsSec behind _syncAuth');
  assert.ok(!opsCode.includes('document.write(') && !opsCode.includes('eval('), 'magd-ops.js must not use document.write or eval');
  assert.ok(!/\balert\(|\bconfirm\(|\bprompt\(/.test(opsCode), 'magd-ops.js must not use native alert/confirm/prompt');

  // Functional VM tests for parseCashSms, calcTierFee, parseCsvPreview, collectDebtors
  const ctx = {
    window: {}, document: { readyState: 'loading', addEventListener: () => {}, getElementById: () => null, querySelectorAll: () => [], createElement: () => ({ setAttribute: () => {}, style: {}, appendChild: () => {} }), head: { appendChild: () => {} } },
    localStorage: { getItem: () => null, setItem: () => {} },
    navigator: { onLine: true }, setTimeout: () => 0,
    TL2: [], toolBody: () => '', toolCtl: () => '', console, Date, Math, Object, Array, Number, String, JSON, RegExp, isFinite,
    S: {
      shop: 'المجد', products: [{ id: 'p1', name: 'شاحن أصلي', cost: 100, price: 150, qty: 10 }],
      customers: [{ id: 'c1', name: 'أحمد علي', phone: '01011112222' }],
      sales: [], expenses: [], pay: [{ id: 'p0', cid: 'c1', amt: 50 }],
      pt: [{ id: 't1', prov: 'فودافون كاش', type: 'wd', amt: 500, fee: 5, cost: 0, ref: 'VF123456', date: Date.now() }],
      dbt: [{ id: 'd1', cid: 'c1', amt: 300 }], epd: [], cdr: []
    }
  };
  ctx.window = ctx;
  vm.runInNewContext(opsCode, ctx);
  const opsApi = ctx.window.mdxOps;
  assert.ok(opsApi && opsApi.version === '3.8.0', 'mdxOps v3.8.0 API missing');
  assert.ok(ctx.TL2.some(t => t[0] === 'opspro'), 'opspro must register in TL2');

  // 1) SMS Parser (Arabic digits + incoming + duplicate ref)
  const p1 = opsApi.parseCashSms('فودافون كاش: تم استلام مبلغ ١٬٥٠٠ جنيه من رقم 01099887766 رقم العملية VF123456 رصيدك الحالي 8500 جنيه');
  assert.equal(p1.prov, 'فودافون كاش');
  assert.equal(p1.type, 'wd');
  assert.equal(p1.amt, 1500);
  assert.equal(p1.phone, '01099887766');
  assert.equal(p1.ref, 'VF123456');
  assert.equal(p1.dupRef, true, 'must detect duplicate reference already in S.pt');

  // 1b) InstaPay outgoing
  const p2 = opsApi.parseCashSms('InstaPay: تم تحويل مبلغ 750 جنيه بنجاح رقم المرجع IPN998877');
  assert.equal(p2.prov, 'انستاباي');
  assert.equal(p2.type, 'dep');
  assert.equal(p2.amt, 750);
  assert.equal(p2.dupRef, false);

  // 2) Tiered commissions (default flat & pct tiers)
  assert.equal(opsApi.calcTierFee('فودافون كاش', 400), 5);
  assert.equal(opsApi.calcTierFee('فودافون كاش', 800), 10);
  assert.equal(opsApi.calcTierFee('فودافون كاش', 2000), 20);
  assert.equal(opsApi.calcTierFee('فودافون كاش', 10000), 80);

  // 5) Debtors tracker
  const db = opsApi.collectDebtors();
  assert.equal(db.length, 1);
  assert.equal(db[0].due, 250);
  // v3.8.0 real ERP math checks
  assert.ok(opsCode.includes('window.cashBal()'), 'liveDrawerExpected must reuse window.cashBal()');
  assert.ok(opsCode.includes('CART.push({ pid: p.id, qty: _q, price: _pr, w: false })'), 'bundle checkout must push pid (not id)');
  assert.ok(opsCode.includes('guardSaleCheckout'), 'Manager PIN must have checkout enforcement hook');
  // Credit sales invoice debt & returns deduction tests
  ctx.S.sales = [{ id: 's1', cid: 'c1', qty: 2, price: 200, cost: 100, credit: true, date: Date.now() }];
  ctx.S.pay = [{ id: 'py1', cid: 'c1', amt: 100, date: Date.now() }];
  ctx.S.dbt = [];
  ctx.S.ep = [{ id: 'ep1', name: 'عميل دفع' }];
  ctx.S.pt = [{ id: 't2', pid: 'ep1', credit: true, amt: 500, fee: 10, cost: 2, date: Date.now() }];
  ctx.S.epd = []; ctx.S.epp = []; ctx.S.epm = [];
  ctx.S.sr = [{ id: 'r1', qty: 1, price: 200, cost: 100, date: Date.now() }];
  const db2 = opsApi.collectDebtors();
  assert.equal(db2.find(x => x.key === 'c:c1').due, 300, 'must compute credit invoice debt (400 - 100 = 300)');
  assert.equal(db2.find(x => x.key === 'e:ep1').due, 510, 'must compute e-pay credit debt (500 + 10 = 510)');
  const mp = opsApi.calcMonthNetProfit();
  assert.equal(mp.salesProfit, 100, 'must deduct sales returns profit (200 - 100 = 100)');
  assert.equal(mp.epProfit, 8, 'epProfit must be 10 - 2 = 8');
  // Check compact Daily Brief button & removed onboarding
  const uxC = fs.readFileSync(path.join(root, 'magd-ux.js'), 'utf8');
  assert.ok(uxC.includes('#uxBriefTgl{width:auto!important'), 'Daily Brief button must be compact width:auto');
  assert.ok(!uxC.includes('🚀 بداية سريعة (3 خطوات)'), 'noisy Onboarding box must be removed');

  // 8) CSV preview with valid, duplicate, and invalid rows
  const csv = opsApi.parseCsvPreview('الاسم,التكلفة,البيع,الكمية\nكابل تايب سي,30,60,20\nشاحن أصلي,100,150,5\nصنف غلط,50,0,1', 'prod');
  assert.equal(csv.valid, 1);
  assert.equal(csv.dup, 1);
  assert.equal(csv.bad, 1);
});

test('v3.8.0 E-Pay Edit Modal & Personal Finance Analytics (drawer vs personal source, cashNet integration, 6m SVG trend, budget)', () => {
  assert.ok(html.includes('data-ye=') && html.includes('const openEpEdit=id=>') && html.includes('const bindEpRowActs=()=>{'), 'E-pay log must include Edit button, modal, and re-binding helper');
  assert.ok(html.includes('const peDrw=sm(_peArr.filter(x=>_peDrwSigned(x)<0),x=>-_peDrwSigned(x))') && html.includes('_peDrwSigned'), 'cashNet must deduct drawer-sourced personal expenses via _peDrwSigned');
  assert.ok(html.includes("'🏠 شخصي من الدرج · '"), 'cashRows must display drawer personal expenses');
  assert.ok(html.includes('data-peseg="drawer"') && html.includes('data-peseg="personal"') && html.includes('data-peflip=') && html.includes('openPeEdit('), 'Personal tab must include drawer/personal toggle, 1-tap source flip, and edit modal');
  assert.ok(html.includes('S.peBudget') && html.includes('peBudget:S.peBudget||0') && html.includes('اتجاه آخر 6 شهور'), 'Personal tab must include budget tracker, cloud sync, and 6-month SVG trend');
  assert.ok(html.includes('id="peCsv"') && html.includes('data-pecat='), 'Personal tab must include CSV export and clickable category cross-filter');
});

test('v3.8.0 Personal Finance Studio (pillars 1-6 + interactive charts) & E-Pay Debtors diverging/aging charts', () => {
  // Exact signed accounting helpers
  const fnDrw = vm.runInNewContext('const _peDrwSigned=x=>{if(!x||x.src!==\'drawer\')return 0;const a=+x.amt||0;if(x.kind===\'settle\')return x.dir===\'in\'?a:-a;if(x.kind===\'shop_paid\')return 0;return -a};_peDrwSigned;');
  assert.equal(fnDrw({ src: 'personal', amt: 500 }), 0);
  assert.equal(fnDrw({ src: 'drawer', amt: 250 }), -250);
  assert.equal(fnDrw({ src: 'drawer', kind: 'shop_paid', amt: 300 }), 0);
  assert.equal(fnDrw({ src: 'drawer', kind: 'settle', dir: 'in', amt: 400 }), 400);
  assert.equal(fnDrw({ src: 'drawer', kind: 'settle', dir: 'out', amt: 150 }), -150);

  // All 6 wallet balance paths include _peWalSum
  assert.ok(html.includes('const walB=') && html.includes('+_peWalSum(v);'), 'walB must include _peWalSum');
  assert.ok(html.includes('const walBAt=') && html.includes('+_peWalSum(v,t);'), 'walBAt must include _peWalSum');
  assert.ok(html.includes('const wal=v=') && html.includes('const walf=v='), 'wal and walf must exist');
  assert.ok((html.match(/_peWalSum\(/g) || []).length >= 6, 'all wallet balance calculations must include _peWalSum');

  // Clean separation from shop Money Center cards
  assert.ok(html.includes("const pex=sm(S.pe.filter(x=>x.date>=R.a&&x.date<R.b&&(x.src==='drawer'||x.src==='wallet')&&(!x.kind||x.kind==='exp'))"), 'pex must exclude out-of-pocket personal spend');
  assert.ok(html.includes('peSalary:S.peSalary||0') && html.includes('peCatBud:S.peCatBud||{}') && html.includes('peSmallLim:S.peSmallLim||100') && html.includes('peTags:S.peTags||[]'), 'fbPack must sync new personal finance settings');

  // All 6 pillars & interactive charts
  ['data-peseg="wallet"', 'openPeShopPaidModal', 'openPeSettleModal', 'openPeCatBudModal', 'exportPePng', 'id="peHideBtn"', 'id="pePngBtn"', 'data-peqt=', 'data-pemon=', 'data-pedow=', 'data-pewho=', 'svgGauge', 'svgSrcDonut', 'svgDow', 'رادار الصرف الصغير المتكرر'].forEach(tok => {
    assert.ok(html.includes(tok), `Personal Studio missing ${tok}`);
  });

  // E-Pay Debtors visual command panel
  ['الميزان الثنائي للحسابات', 'data-edpick=', 'توزيع الحالات والمخاطر', 'أعمار المديونيات', 'edChartsHtml', 'edDonutSvg', 'divSvg'].forEach(tok => {
    assert.ok(html.includes(tok), `E-Pay Debtors visual panel missing ${tok}`);
  });
});

test('v3.8.0 month rollover, wallet daily/monthly limit reset, debtors period filter & Smart Ops Center full audit fixes', () => {
  // Global Month Arrow Picker & _walFlow helpers
  assert.ok(html.includes('window._PMON=') && html.includes('data-pmon-nav') && html.includes('const _walFlow='), 'index.html must include _PMON month arrow picker and _walFlow helper');
  assert.ok(html.includes('const walInD=v=>_walFlow(') && html.includes('const walInM=v=>_walFlow('), 'payv() must use period-bounded _walFlow for daily and monthly limits');
  assert.ok(html.includes('data-wmaxinm=') && html.includes('data-woutm=') && html.includes('data-w60200='), 'wallet settings must expose monthly limit inputs and 60k/200k quick button');
  assert.ok(!html.includes("const walIn=v=>sm((S.pt||[]).filter(x=>_pMatch(x.prov,v) && (sgn(x)*(+x.amt||0))>=0)"), 'old all-time walIn bug must be removed');

  // E-Pay Debtors period filter (default all so no open debt disappears) + epBalAt fix
  assert.ok(html.includes("let EPPER='all',EPMON=null") && html.includes('data-epper=') && html.includes("_pmonNavHtml('epmon'") && html.includes('id="epShowOpen"'), 'epdv() must include period chips, month arrows, and open-balance toggle');
  assert.ok(html.includes('const ptPco=') && html.includes('const ptTr=') && html.includes("x.dir==='out'?-(+x.amt||0)"), 'epBalAt must include pendCashOut, transfer, and epd dir=out');

  // magd-ops.js fixes
  const opsSrc = fs.readFileSync(path.join(root, 'magd-ops.js'), 'utf8');
  assert.ok(opsSrc.includes('stock: rw.qty') && !opsSrc.includes('qty: rw.qty, barcode:'), 'CSV product importer must write stock (not qty)');
  assert.ok(opsSrc.includes('function addOneMonthIso(') && opsSrc.includes('function splitCsvLine(') && opsSrc.includes('function findTierIssues(') && opsSrc.includes('function applyWholesaleToCart('), 'magd-ops.js must include hardened helpers');
  assert.ok(opsSrc.includes('cleanState(raw)') && opsSrc.includes('epInfo(p.id).bal') && opsSrc.includes('opsHubDemo'), 'magd-ops.js must use cleanState restore, exact epInfo balance, and SMS inline preview');

  // Test addOneMonthIso day-31 rollover + findTierIssues via VM
  const sandbox = {
    window: {}, document: { head: { appendChild: () => {} }, getElementById: () => null, addEventListener: () => {}, readyState: 'loading' },
    S: { products: [{ id: 'p1', name: 'Test', price: 100, wp: 80, cost: 60, stock: 5 }], customers: [], sales: [], pt: [], ep: [], epd: [], epp: [], epm: [], expenses: [], pay: [], dbt: [], sr: [] },
    TL2: [], localStorage: { getItem: () => null, setItem: () => {} }, setTimeout: () => 0, console
  };
  sandbox.window = sandbox;
  vm.runInNewContext(opsSrc, sandbox);
  assert.equal(sandbox.window.mdxOps.addOneMonthIso('2026-12-31'), '2027-01-31');
  assert.equal(sandbox.window.mdxOps.addOneMonthIso('2027-01-31'), '2027-02-28');
  assert.equal(sandbox.window.mdxOps.findTierIssues([{ min: 0, max: 1000 }, { min: 500, max: 2000 }]).length, 1);
  // Quote-aware CSV preview
  const csvR = sandbox.window.mdxOps.parseCsvPreview('"شاحن سريع","50","1,200","10","123"', 'prod');
  assert.equal(csvR.valid, 1);
  assert.equal(csvR.rows[0].price, 1200);
  // Wholesale rule hook
  sandbox.CART = [{ pid: 'p1', qty: 3, price: 100, w: false }];
  assert.equal(sandbox.window.mdxOps.applyWholesaleToCart(), 1);
  assert.equal(sandbox.CART[0].price, 80);
});

test('v3.8.0 Unified Time Engine (magd-time.js): 7 modes, smart arrows, rollover, epd safe default, linkAll toggle, cloud sync & all 7 BI modules wired', () => {
  const mtCode = fs.readFileSync(path.join(root, 'magd-time.js'), 'utf8');
  assert.ok(sw.includes("'./magd-time.js'"), 'sw.js must pre-cache magd-time.js');
  assert.ok(html.includes('src="./magd-time.js?v=3900"'), 'index.html must load magd-time.js?v=3900');
  assert.ok(html.indexOf('src="./magd-time.js?v=3900"') < html.indexOf('src="./magd-dash.js?v=3900"'), 'magd-time.js must load before magd-dash.js');
  assert.ok(html.includes('timeCfg:S.timeCfg||null') || html.includes('S.timeCfg'), 'index.html must sync S.timeCfg in cloud backup');
  assert.ok(html.includes("(_mtP?_mtP.isAll:PER==='all')") && html.includes("(_mtC?_mtC.isAll:PER==='all')") && html.includes("const _mtPe=window.mdxTime?window.mdxTime.bounds('main'):null"), 'plv, cc, and pev must honor mdxTime isAll and previous-period bounds');
  assert.ok(mtCode.includes("['wstmt', 'كشف حركة المحافظ']") && mtCode.includes("document.getElementById('wstmtOv')"), 'magd-time.js must register wstmt section');
  assert.ok(html.includes("window.mdxTime.bounds('wstmt')") && html.includes("walBAt(v,a)") && html.includes("delta:_ptWalAmt(x)") && html.includes("delta:_peWalSigned(x)") && html.includes("id=\"wsCsv\""), 'showWalletStmt must filter by wstmt period, compute walBAt opening balance, include _peWalSigned, and offer CSV export');

  // Verify all 7 analytics modules are wired to window.mdxTime
  [
    ['magd-bi.js', "'bi'"],
    ['magd-cust-bi.js', "'cbi'"],
    ['magd-epay.js', "'epay'"],
    ['magd-profit.js', "'profit'"],
    ['magd-cash.js', "'cash'"],
    ['magd-vision.js', "'vision'"],
    ['magd-growth.js', "'growth'"]
  ].forEach(([file, key]) => {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    assert.ok(src.includes(`window.mdxTime.bounds(${key})`) && src.includes(`window.mdxTime.barHtml(${key}`), `${file} must wire bounds(${key}) and barHtml(${key})`);
  });

  // Execute magd-time.js in isolated VM sandbox
  const lsMap = {};
  const tctx = {
    window: {},
    document: { head: { appendChild: () => {} }, getElementById: () => null, addEventListener: () => {}, createElement: () => ({ id: '', textContent: '', setAttribute: () => {} }) },
    localStorage: { getItem: k => (k in lsMap ? lsMap[k] : null), setItem: (k, v) => { lsMap[k] = String(v); } },
    S: {},
    save: () => {},
    render: () => {},
    console
  };
  tctx.window = tctx;
  vm.runInNewContext(mtCode, tctx);
  const MT = tctx.window.mdxTime;
  assert.ok(MT && MT.version === '3.8.0', 'mdxTime v3.8.0 API missing');
  assert.equal(MT.MODES.length, 7, 'mdxTime must provide all 7 modes');

  // Default config: globalDefault=month, linkAll=false, epd=all
  const cfg0 = MT.getCfg();
  assert.equal(cfg0.globalDefault, 'month');
  assert.equal(cfg0.linkAll, false);
  assert.equal(cfg0.perSection.epd, 'all');
  assert.equal(MT.bounds('bi').mode, 'month');
  assert.equal(MT.bounds('epd').mode, 'all');
  assert.equal(MT.bounds('epd').isAll, true);

  // Smart month rollover Dec 2026 -> Jan 2027
  MT.setState('bi', { mode: 'month', y: 2026, m: 11 }, true);
  assert.equal(MT.bounds('bi').y, 2026);
  MT.shiftState('bi', 1);
  assert.equal(MT.bounds('bi').y, 2027);
  assert.equal(MT.bounds('bi').m, 0);
  // Previous period of Jan 2027 must be Dec 2026
  const janB = MT.bounds('bi');
  assert.equal(new Date(janB.pa).getFullYear(), 2026);
  assert.equal(new Date(janB.pa).getMonth(), 11);

  // Smart year / day / week / custom bounds
  MT.setState('bi', { mode: 'year', y: 2027 }, true);
  MT.shiftState('bi', -1);
  assert.equal(MT.bounds('bi').y, 2026);
  MT.setState('bi', { mode: 'day', off: 0 }, true);
  MT.shiftState('bi', -1);
  assert.equal(MT.bounds('bi').off, -1);
  assert.equal(MT.bounds('bi').isCurrent, false);
  MT.jumpNow('bi');
  assert.equal(MT.bounds('bi').off, 0);
  MT.setState('bi', { mode: 'week', off: 0 }, true);
  assert.equal(Math.round((MT.bounds('bi').b - MT.bounds('bi').a) / 86400000), 7);
  MT.setState('bi', { mode: 'custom', from: '2026-12-01', to: '2026-12-31' }, true);
  assert.equal(MT.bounds('bi').isCustom, true);

  // Independent memory by default (epd stays all while bi is custom)
  assert.equal(MT.bounds('epd').mode, 'all');

  // Linked mode syncs across sections
  MT.saveCfg({ globalDefault: 'month', linkAll: true, perSection: { epd: 'all' } });
  MT.setState('bi', { mode: 'year', y: 2025 }, true);
  assert.equal(MT.bounds('cbi').mode, 'year');
  assert.equal(MT.bounds('cbi').y, 2025);
  assert.equal(MT.bounds('epd').mode, 'year');

  // barHtml includes all key interactive controls
  const bh = MT.barHtml('bi', { compact: true });
  ['data-mt-mode="day"', 'data-mt-mode="yesterday"', 'data-mt-mode="week"', 'data-mt-mode="month"', 'data-mt-mode="year"', 'data-mt-mode="all"', 'data-mt-mode="custom"', 'data-mt-nav="-1"', 'data-mt-link="1"', 'data-mt-cfg="1"'].forEach(tok => {
    assert.ok(bh.includes(tok), `barHtml missing ${tok}`);
  });
});

test('v3.8.0 Super Upgrade (Pillars 1-4): Expert/Growth charts & schema fixes, 26-card +/- Formula Builder, unified moneyDash + WA stmt + exec strip, magd-intel.js 5 engines', () => {
  // Pillar 1: magd-expert.js & magd-growth.js
  const exCode = fs.readFileSync(path.join(root, 'magd-expert.js'), 'utf8');
  const grCode = fs.readFileSync(path.join(root, 'magd-growth.js'), 'utf8');
  assert.ok(exCode.includes('pStock(p)') && exCode.includes('S.sp') && exCode.includes('q.bal') && exCode.includes('window.mdxTime.barHtml(\'expert\''), 'magd-expert.js must fix schema & wire mdxTime');
  assert.ok(exCode.includes('svgWaterfall') && exCode.includes('svgGauge') && exCode.includes('svgCCC') && exCode.includes('svgRiskBars'), 'magd-expert.js must include all 4 SVG charts');
  assert.ok(grCode.includes('pStock(p)') && grCode.includes('svgCompare') && grCode.includes('svgTrend14') && !grCode.includes('background:#f8fafc'), 'magd-growth.js must fix schema, add SVG charts, and be dark-mode safe');

  // Pillar 2: 26 cards + +/- Formula Builder in index.html
  assert.ok(html.includes('MCFORMULA_TPL=') && html.includes('data-gsign=') && html.includes('data-mdrill=') && html.includes("id:'wc'") && html.includes("id:'ep_wd'") && html.includes("id:'net_after_pe'"), 'index.html must include 26 cards, +/- formula builder, templates, and drilldown');
  assert.ok(html.includes('const _normGroupTerms='), 'mcfg must normalize legacy items to +/- terms');

  // Pillar 3: Unified moneyDash bar + WA export in wallet stmt
  assert.ok(!html.includes('${moneyDash()}${chips()}'), 'payv() must not render duplicate second period bar');
  assert.ok(html.includes('id="wsWa"'), 'showWalletStmt must include WhatsApp summary button');

  // Pillar 4: magd-intel.js (5 engines executed in VM)
  const inCode = fs.readFileSync(path.join(root, 'magd-intel.js'), 'utf8');
  assert.ok(sw.includes("'./magd-intel.js'"), 'sw.js must pre-cache magd-intel.js');
  assert.ok(html.includes('src="./magd-intel.js?v=3900"'), 'index.html must load magd-intel.js?v=3900');
  const now = Date.now(), DAY = 86400000;
  const ictx = {
    window: {},
    document: { readyState: 'loading', addEventListener: () => {}, getElementById: () => null, querySelectorAll: () => [] },
    localStorage: { getItem: () => null, setItem: () => {} },
    PV: ['فودافون كاش'],
    TL2: [],
    S: {
      shop: 'تيست',
      products: [{ id: 'p1', name: 'شاحن', stock: 10, cost: 50, price: 100 }],
      customers: [{ id: 'c1', name: 'أحمد علي', phone: '01001112222' }, { id: 'c2', name: 'محمود', phone: '01003334444' }],
      ep: [{ id: 'e1', name: 'أحمد علي', phone: '01001112222' }, { id: 'e2', name: 'سعيد', phone: '01005556666' }],
      sales: [
        { date: now, pid: 'p1', name: 'شاحن', qty: 2, price: 100, cost: 50, cid: 'c1' }, // margin 50%
        { date: now, pid: 'p1', name: 'شاحن', qty: 1, price: 52, cost: 50, cid: 'c2' },  // margin 3.8% -> leak!
        { date: now - 7 * DAY, pid: 'p1', name: 'شاحن', qty: 1, price: 100, cost: 50, cid: 'c1' }
      ],
      pt: [
        { date: now, prov: 'فودافون كاش', type: 'dep', amt: 1000, fee: 1, cost: 0, pid: 'e2' }, // 0.1% -> leak!
        { date: now, prov: 'فودافون كاش', type: 'wd', amt: 500, fee: 10, cost: 0, pid: 'e1' }
      ],
      expenses: [],
      pe: [],
      wlim: { 'فودافون كاش': { inD: 60000, outD: 60000, inM: 200000, outM: 200000 } }
    },
    walf: () => 5000,
    epn: id => (id === 'e1' ? 'أحمد علي' : 'سعيد'),
    toolBody: () => '',
    toolCtl: () => {},
    render: () => {},
    console
  };
  ictx.window = ictx;
  vm.runInNewContext(inCode, ictx);
  const MI = ictx.window.mdxIntel;
  assert.ok(MI && MI.version === '3.8.0', 'mdxIntel v3.8.0 API missing');
  assert.ok(ictx.TL2.some(t => t[0] === 'intel'), 'intel must register in TL2');
  const fc = MI.computeForecast();
  assert.equal(fc.length, 1);
  assert.equal(fc[0].bal, 5000);
  const pr = MI.computePareto(0, now + DAY);
  assert.ok(pr.shopProf > 0 && pr.epProf > 0, 'Pareto must compute both shop & e-pay profits');
  const cs = MI.computeCrossSell(0, now + DAY);
  assert.equal(cs.both.length, 1);
  assert.equal(cs.epOnly.length, 1);
  assert.equal(cs.shopOnly.length, 1);
  const wk = MI.computeWeekday();
  assert.ok(wk.today.sales > 0 && wk.avg.sales > 0, 'Weekday benchmark must compute today & 4-week avg');
  const lk = MI.computeLeakage(0, now + DAY);
  assert.equal(lk.saleLeaks.length, 1);
  assert.equal(lk.epLeaks.length, 1);
  assert.ok(lk.totLost > 0, 'Leakage radar must quantify lost profit in EGP');
});

test('v3.8.0 Transfer net-of-fee (له عندي = المبلغ − العمولة) & Creditor cards (ep_cred, cust_cred, all_pay) in moneyDash', () => {
  // Helper math in VM
  const trFn = vm.runInNewContext('const r2=x=>Math.round((+x+Number.EPSILON)*100)/100;const _ptTrNet=x=>Math.max(0,r2((+x.amt||0)-(+x.fee||0)));_ptTrNet;');
  assert.equal(trFn({ amt: 1000, fee: 10 }), 990);
  assert.equal(trFn({ amt: 1000, fee: 0 }), 1000);
  assert.equal(trFn({ amt: 10, fee: 20 }), 0);

  // Wired across all ledger & payout points
  assert.ok(html.includes('const _ptTrNet=') && html.includes('a:isTr?-_ptTrNet(x)'), 'epEntries must record negative _ptTrNet (amt - fee) for transfer ops');
  assert.ok(html.includes('const epRawBalAt=') && html.includes('const epCredAt=') && html.includes("x.transfer&&!x.credit&&(x.date||0)<t),_ptTrNet)"), 'epRawBalAt/epBalAt/epCredAt must deduct fee from transfers');
  assert.ok(html.includes('const epTrDue=sm((S.pt||[]).filter(x=>x.transfer&&!x.credit&&!x.trDone),_ptTrNet)'), 'epTrDue must use _ptTrNet');
  assert.ok(html.includes('const netDue=_ptTrNet(x)') && html.includes('amt:netDue'), 'data-ytrdone payout must settle netDue (amt - fee)');
  assert.ok(html.includes("if(_pm0==='transfer'&&feeVal>amt)"), '#yf submit must block transfer fee > amt');
  assert.ok(html.includes('المستحق للعميل (له عندي بعد خصم العمولة)'), '#yf preview must show net owed to customer');
  const uxCode = fs.readFileSync(path.join(root, 'magd-ux.js'), 'utf8');
  assert.ok(uxCode.includes('var trNet = Math.max(0, Math.round((amt - fee) * 100) / 100);') && uxCode.includes('dCust = -trNet;'), '#uxYfPreview in magd-ux.js must deduct fee from amt for transfer ops');

  // Creditor cards in MCMETA / MV / Formula templates
  ['ep_cred', 'cust_cred', 'all_pay', 'ep_liq'].forEach(id => {
    assert.ok(html.includes(`{id:'${id}'`) && html.includes(`${id}:{v:`), `moneyDash must define ${id} in MCMETA and MV`);
  });
  assert.ok(html.includes("label:'صافي الدفع والسيولة'") && html.includes("terms:[{id:'drawer',s:1},{id:'wallets',s:1},{id:'epd',s:1},{id:'ep_cred',s:-1}]"), 'MCFORMULA_TPL must include drawer + wallets + epd - ep_cred template');
  assert.ok(html.includes('id="epLiqBar"') && html.includes('_liqDr+_liqWal+_liqDue-_liqCred'), 'epdv must display #epLiqBar comprehensive liquidity equation strip');
  assert.ok(html.includes('لا تخصمه مرتين'), 'ep_tr_due must warn against double-subtracting alongside ep_cred');
  assert.ok(html.includes("label:'صافي بعد الناس اللي ليهم'"), 'MCFORMULA_TPL must include net-after-creditors template');
});

test('v3.8.0 Full-System Accounting Audit & Cross-Module Reconciliation', () => {
  // 1. MDX shared helpers executed in VM
  const hooksCode = fs.readFileSync(path.join(root, 'magd-hooks.js'), 'utf8');
  const hctx = { window: { location: { protocol: 'https:', origin: 'https://example.com', pathname: '/index.html' } }, document: { body: { appendChild() {} }, createElement() { return { style: {}, setAttribute() {}, click() {}, remove() {} }; }, getElementById() { return null; } }, console, URL: { createObjectURL() { return ''; }, revokeObjectURL() {} }, Blob: function() {}, setTimeout() {} };
  vm.runInNewContext(hooksCode, hctx);
  assert.equal(hctx.window.MDX.validPhoneKey('010'), '');
  assert.equal(hctx.window.MDX.validPhoneKey('12345'), '');
  assert.equal(hctx.window.MDX.validPhoneKey('01012345678'), '1012345678');
  assert.equal(hctx.window.MDX.isInternalPt({ type: 'trin' }), true);
  assert.equal(hctx.window.MDX.isInternalPt({ type: 'tout' }), true);
  assert.equal(hctx.window.MDX.isInternalPt({ type: 'wd' }), false);
  assert.equal(hctx.window.MDX.ptTrNet({ amt: 1000, fee: 10 }), 990);
  assert.equal(hctx.window.MDX.ptTrNet({ amt: 10, fee: 25 }), 0);

  // 2. magd-analytics.js calcArApAging deducts transfer fee (amt - fee) so CFO Balance Sheet & Zakat match epInfo
  const anCode = fs.readFileSync(path.join(root, 'magd-analytics.js'), 'utf8');
  const now = Date.now();
  const actx = { window: {}, S: { customers: [], sales: [], pay: [], dbt: [], sp: [], sl: [], epp: [], epm: [], epd: [], ep: [{ id: 'e1', name: 'عميل تحويل' }], pt: [{ id: 't1', pid: 'e1', amt: 1000, fee: 10, transfer: 1, credit: false, date: now }] }, Date, Math, Object, Array, Number, String, JSON, isFinite };
  vm.runInNewContext(anCode, actx);
  const ag = actx.window.mdxAnalytics.calcArApAging(actx.S);
  assert.equal(ag.epPayable, 990, 'calcArApAging must owe 990 (amt - fee), NOT 1000');

  // 3. Cross-module trin/tout exclusion & discount/return consistency
  const cbiCode = fs.readFileSync(path.join(root, 'magd-cust-bi.js'), 'utf8');
  const biCode = fs.readFileSync(path.join(root, 'magd-bi.js'), 'utf8');
  const epCode = fs.readFileSync(path.join(root, 'magd-epay.js'), 'utf8');
  const pfCode = fs.readFileSync(path.join(root, 'magd-profit.js'), 'utf8');
  const csCode = fs.readFileSync(path.join(root, 'magd-cash.js'), 'utf8');
  const cfCode = fs.readFileSync(path.join(root, 'magd-cfo.js'), 'utf8');
  const exCode = fs.readFileSync(path.join(root, 'magd-expert.js'), 'utf8');
  const inCode = fs.readFileSync(path.join(root, 'magd-intel.js'), 'utf8');
  const opCode = fs.readFileSync(path.join(root, 'magd-ops.js'), 'utf8');

  [
    ['magd-cust-bi.js', cbiCode],
    ['magd-bi.js', biCode],
    ['magd-epay.js', epCode],
    ['magd-profit.js', pfCode],
    ['magd-cash.js', csCode],
    ['magd-cfo.js', cfCode],
    ['magd-expert.js', exCode],
    ['magd-intel.js', inCode],
    ['index.html epRows', html]
  ].forEach(([name, src]) => {
    assert.ok(src.includes("x.type !== 'trin'") || src.includes("x.type!=='trin'") || src.includes("x.type === 'trin'"), `${name} must exclude internal trin/tout transfers from profit`);
  });

  // 4. magd-profit.js return COGS bug fixed (never adds cost on s.r=true positive qty)
  assert.ok(pfCode.includes('cogs -= Math.abs(q) * co;'), 'magd-profit.js must subtract COGS on returns');
  assert.ok(pfCode.includes('n(s.date) >= a && n(s.date) < b'), 'productMarginRows must bound by upper date b');

  // 5. Fallback epInfoSafe transfer fee fix across all modules
  [
    ['magd-cust-bi.js', cbiCode],
    ['magd-bi.js', biCode],
    ['magd-epay.js', epCode],
    ['magd-ops.js', opCode]
  ].forEach(([name, src]) => {
    assert.ok(src.includes('Math.max(0, n(x.amt) - n(x.fee))'), `${name} fallback must deduct fee from transfer amount`);
  });

  // 6. Smart identity: link by pid, valid 8+ digit phone, OR x.ref matching S.ep normalized Arabic name (dupPhones separated, anon isolated, clickable audit + #cbiReconBar)
  assert.ok(cbiCode.includes('epByNm') && cbiCode.includes('x.pname || x.name || x.ref'), 'magd-cust-bi.js must match x.ref and unify against S.ep normalized Arabic names');
  assert.ok(biCode.includes('epByNm') && biCode.includes('x.pname || x.name || x.ref'), 'magd-bi.js must match x.ref and unify against S.ep normalized Arabic names');
  assert.ok(epCode.includes('maps.byName') && epCode.includes('x.ref'), 'magd-epay.js must match x.ref and unify against S.ep normalized Arabic names');
  assert.ok(html.includes('id="ycr" class="full" style="display:flex;flex-wrap:wrap') && html.includes('id="ycrDd"'), '#ycr smart customer picker must stay visible on cash e-pay ops');
  assert.ok(html.includes('const _matchEp=txt=>') && html.includes('if(!x.pid&&x.ref)'), '#yf submit and epRows must auto-link ref matching existing S.ep customer');
  assert.ok(cbiCode.includes('id="cbiReconBar"') && cbiCode.includes('dupPhones') && cbiCode.includes("if (k === 'anon')"), 'magd-cust-bi.js must show reconciliation strip, isolate anon ops, and separate dupPhones');
  assert.ok(cbiCode.includes("data-cbiprof=\"' + esc2(er.topProf.key)"), 'topProf card must be clickable to audit operations');
  assert.ok(epCode.includes('(x.pendCashOut ? 0 : n(x.fee))'), 'magd-epay.js pendingAmt must not add fee for pendCashOut');

  // 7. Data-loss & cloud-sync safety (ep delete guard + S.trash.ep + mcfg/ownerTx sync)
  assert.ok(html.includes('لا يمكن حذف الحساب لأن له ') && html.includes('(S.trash.ep=S.trash.ep||{})[id]=_t'), 'data-epx must block deletion when S.pt records exist and record deletion in S.trash.ep');
  ['mcfg:S.mcfg||null', 'ownerTx:S.ownerTx||[]', "'ownerTx'", 'd.mcfg&&typeof d.mcfg', 'mgdCashCfg:S.mgdCashCfg||{}', 'mgdCfoCfg:S.mgdCfoCfg||{}', 'mgdIntelCfg:S.mgdIntelCfg||{}'].forEach(tok => {
    assert.ok(html.includes(tok), `fbPack/fbApply must sync ${tok}`);
  });
});


test('v3.9.0 Full 20-Item UI/UX Pro Suite (magd-ui-pro.js + index.html + sw.js)', () => {
  const uip = fs.readFileSync(path.join(root, 'magd-ui-pro.js'), 'utf8');
  assert.ok(sw.includes("'./magd-ui-pro.js'"), 'sw.js must pre-cache magd-ui-pro.js');
  assert.ok(sw.includes('magd-erp-v3900'), 'sw.js cache must be bumped to magd-erp-v3900');
  assert.ok(html.includes('src="./magd-ui-pro.js?v=3900"'), 'index.html must load magd-ui-pro.js?v=3900');
  assert.ok(!uip.includes('document.write('), 'magd-ui-pro.js must not use document.write');
  // #1 clear Arabic tab labels
  assert.ok(html.includes("['pdb','📈','السيولة والفلوس']") && html.includes("['dash','📊','ملخص اليوم']") && html.includes("['kdb','🎯','لوحة المؤشرات']"));
  // #2 customizable mobile bottom nav
  assert.ok(html.includes('data-nc-mob=') && uip.includes('window.applyMobNav') && uip.includes('window.saveMobNavKeys'));
  // #3 grouped TL2 categories
  assert.ok(html.includes('مالية وتقفيل') && html.includes('مخزن وشراء') && html.includes('data-tcat='));
  // #4 non-blocking alert bridge + uxPrompt + uxConfirmPro
  assert.ok(uip.includes('window.alert = function') && uip.includes('window.uxPrompt = function') && uip.includes('window.uxConfirmPro = function'));
  // #5 undo toast
  assert.ok(uip.includes('window.uxUndo = function') && uip.includes('uip-undo-bar'));
  // #6 unified modal bottom sheets + role=dialog + Escape + focus trap
  assert.ok(uip.includes('role') && uip.includes('aria-modal') && uip.includes('uipSheet') && uip.includes('Escape'));
  // #7 & #8 moneyCfg subtitle warning & live mvLive readout
  assert.ok(html.includes('mvLive(id)') && html.includes('title="${esc(m.s||\'\')}"'));
  // #9 density toggle
  assert.ok(uip.includes('data-density="compact"') && uip.includes('injectDensityInSettings'));
  // #10 & #14 #yf layout + Recent 5 Ops strip
  assert.ok(html.includes('uip-recent-ops') && html.includes('data-rop-rep=') && html.includes('data-rop-wa='));
  // #11 data-ptok1 accurate wd vs non-wd breakdown
  assert.ok(html.includes("const isWd=x.type==='wd',base=+x.amt||0,fee=+x.fee||0,net=isWd?base:(base+fee);"));
  // #12 Quick Settle Drawer
  assert.ok(html.includes('data-epsettle=') && uip.includes('window.openEpSettleDrawer'));
  // #13 wallet status filter chips + statement modal progress bars
  assert.ok(html.includes('data-wfilt=') && html.includes('uip-wlim-box'));
  // #15 keyboard shortcuts bar
  assert.ok(uip.includes('uipKbdBar') && uip.includes("'F2'") && uip.includes("'F4'"));
  // #16 sticky cart bottom sheet
  assert.ok(uip.includes('window.openCartSheet') && uip.includes('wireStickyCartSheet'));
  // #17 sticky table headers & #18 mobile responsive card view
  assert.ok(uip.includes('position:sticky!important') && uip.includes('uip-cardable') && uip.includes('data-label'));
  // #19 smart empty states & #20 trust badge + print stylesheet
  assert.ok(uip.includes('enhanceEmptyStates') && uip.includes('injectTrustBadge') && uip.includes('@media print'));
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
