// The iPhone app's welcome screen says what is free before it asks anything. Rivals are marked down for five questions and then a paywall.
// app.js needs a browser, so the real introStep is run here with everything it leans on stood in.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const from = src.indexOf('function introStep('), body = src.slice(from, src.indexOf('\n}\n', from) + 2);
function welcome(iphone, step = 0) {
  let html = ''; const fine = { set textContent(x) { html = html.replace(/(<p class="wl-fine">).*?(<\/p>)/, `$1${x}$2`); } }, mark = { insertAdjacentHTML: (_, x) => { html = html.replace(/(<span class="wlmark".*?<\/span>)/, `$1${x}`); } };
  const intro = { set innerHTML(x) { html = x; }, get innerHTML() { return html; }, querySelector: (q) => (!html.includes('wl-fine') ? null : q === '.wl-fine' ? fine : q === '.wlmark' ? mark : null), querySelectorAll: () => [] };
  const known = { document: { getElementById: (id) => (id === 'intro' ? intro : null) }, tiered: () => iphone, paidUp: () => false, cloud: { enabled: true, user: null }, TRIAL_DAYS: 7, S: { settings: { avoid: [] }, trial: null }, INTRO: {}, AVOID: {}, esc: String, Object, String };
  const any = () => ''; // every other helper the later steps use
  new Function('env', `with (env) { ${body}; introStep(${step}); }`)(new Proxy(known, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : k === 'P' ? { proteinTargetFor: () => 1, kcalTargetFor: () => 1 } : any) }));
  return html;
}
test('the iPhone app says it is free to use on the first screen, before any question', () => { const h = welcome(true); assert.match(h, /wl-badge">Free to use, no trial needed</); assert.match(h, /Premium is optional\. Five quick questions\./); assert.ok(h.indexOf('Free to use') < h.indexOf('Build my week')); });
test('the website keeps its own line: a free week, no account, no card', () => { const h = welcome(false); assert.match(h, /Free for 7 days/); assert.match(h, /No account\. No card\./); assert.doesNotMatch(h, /Premium is optional|no trial needed/); });
test('the questions themselves are unchanged', () => { assert.doesNotMatch(welcome(true, 1), /Premium/); });
