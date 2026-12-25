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
  assert.ok(!html.includes('<div id="hb"></div></div></div>'), 'stray </div> after #hb still present');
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

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
