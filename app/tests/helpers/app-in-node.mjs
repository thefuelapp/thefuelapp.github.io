// The real app.js, run in Node. It needs a browser, so the page here is a stand-in that takes everything and shows nothing: a test sets the clock and the
// saved plan, presses the app's own buttons and reads its own state. No request leaves the machine: the data files come from disk, anything else is "offline".
import fs from 'node:fs'; import { withParts, noLayout } from './paywall-page.mjs';
const file = (f) => new URL(`../../${f}`, import.meta.url);
const blank = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? undefined : k === 'length' ? 0 : blank), set: () => true, apply: () => blank, construct: () => blank });
const element = (id) => new Proxy({ id, hidden: true, value: '', innerHTML: '', scrollTop: 0, dataset: {}, onclick: null, querySelector: () => null, querySelectorAll: () => [], closest: () => null, matches: () => false }, { get: (t, k) => (k in t ? t[k] : blank) });
const RealDate = Date;
globalThis.fetch = async (u) => { const f = file(String(u)); if (!/^data\//.test(String(u))) throw new TypeError('offline'); return { ok: true, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) }; };

/** at: local time the phone's clock shows ('2026-12-30T12:00'); state: what the phone had saved; swap: stand-ins for imported functions (an iPhone without Premium: { iapWanted: () => true }) */
export async function openApp({ at, state = null, swap = {} } = {}) {
  let shift = at ? new RealDate(at) - RealDate.now() : 0; const store = new Map(state ? [['fuel:v1', JSON.stringify(state)]] : []);
  class Clock extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); } static now() { return RealDate.now() + shift; } }
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => store.delete(k) };
  const fixed = [...fs.readFileSync(file('index.html'), 'utf8').matchAll(/ id="([\w-]+)"/g)].map((m) => m[1]), page = Object.fromEntries([...fixed, 'hint'].map((id) => [id, element(id)])), heard = {};
  withParts(page.paywall, blank); const document = new Proxy({ getElementById: (id) => page[id] || null, querySelector: () => null, querySelectorAll: () => [], visibilityState: 'visible', activeElement: null, addEventListener: (type, fn) => { (heard[type] ||= []).push(fn); }, documentElement: element('html'), body: element('body'), createElement: element }, { get: (t, k) => (k in t ? t[k] : blank) });
  const wait = (fn) => (f, ms) => { const t = fn(f, ms); t.unref?.(); return t; };
  const mine = { document, window: blank, navigator: { userAgent: 'test' }, location: new URL('http://localhost/app/'), localStorage, Date: Clock, CSS: { escape: String }, setTimeout: wait(setTimeout), setInterval: wait(setInterval), requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, innerWidth: 375, fetch: globalThis.fetch };
  for (const k of ['localStorage', 'document', 'location']) Object.defineProperty(globalThis, k, { value: mine[k], configurable: true, writable: true }); // for the app's other modules
  const src = fs.readFileSync(file('app.js'), 'utf8'), stand = { initCloud: async () => {}, ...swap };
  for (const [, all, some, from] of src.matchAll(/^import (?:\* as (\w+)|\{([^}]*)\}) from '\.\/([\w.-]+)';/gm)) { const m = await import(file(from)); if (all) mine[all] = m; else for (const n of some.split(',').map((x) => x.trim()).filter(Boolean)) mine[n] = m[n]; }
  Object.assign(mine, stand);
  const scope = new Proxy(mine, { has: (t, k) => k in t || !(k in globalThis), get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : blank) });
  const body = noLayout(src).replace(/^import .*;$/gm, '').replace(/\nboot\(\);\s*$/, '\n');
  const app = new Function('scope', `with (scope) { ${body}\n return { S, boot, onAction, onChange, rollWeeks, run: (code) => eval(code) }; }`)(scope);
  await app.boot();
  const target = (data) => { const el = { ...element(''), dataset: data, classList: { contains: () => false, add() {}, remove() {}, toggle() {} }, parentElement: element('') }; el.closest = (sel) => (/^\[data-(action|dlg)\]$/.test(sel) ? el : null); return el; };
  return { S: app.S, page, run: app.run,
    week: () => app.S.weeks[app.S.activeWeek],
    /** press a button: its data-action and the rest of its data- values */
    press: (action, data = {}) => { app.onAction({ target: target({ action, ...data }), preventDefault() {}, stopPropagation() {} }); },
    /** answer the question on screen: 1 or 0 for yes or Cancel, or a choice's own value */
    answer: async (dlg) => { page['sheet-inner'].onclick({ target: target({ dlg: String(dlg) }) }); await new Promise((r) => setTimeout(r, 0)); },
    /** put a value in a box that is on the open sheet */
    fill: (id, v) => { page[id] = Object.assign(element(id), typeof v === 'boolean' ? { checked: v } : { value: String(v) }); },
    clock: (t) => { shift = new RealDate(t) - RealDate.now(); }, back: () => { for (const f of heard.visibilitychange || []) f(); },
    saved: () => JSON.parse(store.get('fuel:v1')), hint: () => page.hint?.textContent || '' };
}
