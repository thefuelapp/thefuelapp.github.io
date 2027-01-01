// The browser's own Back (Android's button, Safari's swipe) used to leave the app from every screen. app.js needs a browser, so the real app is run with a stand-in
// page (helpers/app-in-node.mjs) and a pretend browser history that does what a real one does: go() lands a moment later and then says popstate.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { openApp } from './helpers/app-in-node.mjs';
const meal = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url), 'utf8')).items.find((r) => r.core && r.batch !== false && r.method.length > 3 && r.slots.includes('dinner')).id;
const PLANNED = { settings: { onboarded: true }, stepPlanned: '2026-12-01T10:00:00.000Z', tab: 'home', monFirst: true, weeks: { '2026-12-28': { portions: { [meal]: 4 }, cookDay: 0, ticks: {} } } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// from: the page visited before the app. Entries hold { state, url }.
async function open({ state = PLANNED, url = 'http://localhost/app/', entries = [{ url: 'http://localhost/' }, { state: null, url }], at = 1, native = false } = {}) {
  const heard = {}, seen = [], b = { entries, at, left: false };
  const say = (type) => { for (const f of heard[type] || []) f({ type }); }, inApp = () => new URL(b.entries[b.at].url).pathname === '/app/';
  const move = (d) => { const to = b.at + d; if (to < 0 || to >= b.entries.length) return; b.at = to; b.left = !inApp(); if (!b.left) say('popstate'); };
  const location = { get href() { return b.entries[b.at].url; }, get search() { return new URL(this.href).search; }, get hash() { return new URL(this.href).hash; }, pathname: '/app/' };
  const history = { get state() { return b.entries[b.at].state ?? null; }, pushState: (s, t, u) => { b.entries.splice(b.at + 1, 99, { state: s, url: u || location.href }); b.at += 1; }, replaceState: (s, t, u) => { b.entries[b.at] = { state: s, url: u ? new URL(u, location.href).href : location.href }; }, go: (d) => { setTimeout(() => move(d), 0); } };
  if (native) globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {} }; else delete globalThis.Capacitor;
  globalThis.history = history;
  const app = await openApp({ at: '2026-12-28T12:00', state, swap: { history, location, addEventListener: (type, f) => { (heard[type] ||= []).push(f); }, MutationObserver: class { constructor(f) { seen.push(f); } observe() {} }, setTimeout: (f, ms) => { const t = setTimeout(f, ms / 20); return t; } } });
  globalThis.location = location; app.run('PLANS.fromAddress()'); // share-plan.js reads the address by itself
  const settle = async () => { for (const f of seen) f(); await wait(25); };
  await settle(); const page = app.page;
  return { app, b, settle, heard, up: (id) => !page[id].hidden, tab: () => app.S.tab,
    tap: async (action, data) => { say('click'); app.press(action, data); await settle(); }, tapNothing: async () => { say('click'); await settle(); },
    goTab: async (t) => { say('click'); app.press('go-tab', { to: t }); await settle(); },
    back: async () => { move(-1); await settle(); }, forward: async () => { move(1); await settle(); } };
}

test('Back does what Back on the screen does, one step at a time, and leaves the app only from its first screen', async () => {
  const a = await open(); await a.goTab('cook'); await a.tap('cook-view', { id: meal }); await a.tap('cm-open', { id: meal }); await a.tap('cm-next'); await a.tap('cm-next');
  assert.equal(a.app.run('CM.step'), 2); await a.back(); assert.equal(a.b.left, false, 'Back left the app'); assert.equal(a.app.run('CM.step'), 1); await a.back(); assert.equal(a.app.run('CM.step'), 0); assert.ok(a.app.run('CM.id'));
  await a.back(); assert.equal(a.app.run('CM.id'), null); assert.equal(a.app.run('cookView'), meal, 'the recipe page');
  await a.back(); assert.equal(a.app.run('cookView'), null); assert.equal(a.tab(), 'cook'); await a.back(); assert.equal(a.tab(), 'home'); assert.equal(a.b.left, false);
  await a.back(); assert.equal(a.b.left, true, 'and no trap');
});
test('a sheet closes, and the screens under More go back to where they were opened from', async () => {
  const a = await open(); await a.goTab('shop'); await a.tap('settings'); a.app.run("openSheet('<h3>Budget</h3>')"); await a.tapNothing();
  await a.back(); assert.equal(a.b.left, false, 'Back left the app'); assert.equal(a.up('sheet'), false); assert.equal(a.tab(), 'settings'); await a.back(); assert.equal(a.tab(), 'shop'); await a.back(); assert.equal(a.tab(), 'home'); assert.equal(a.b.left, false); await a.back(); assert.ok(a.b.left);
});
test('set-up goes back a step and keeps its place; the welcome screen can still be left', async () => {
  const a = await open({ state: null }); assert.ok(a.up('intro')); await a.tap('intro-start'); await a.tap('intro-goal', { goal: 'lean' }); assert.equal(a.app.run('INTRO.step'), 2);
  await a.back(); assert.equal(a.b.left, false, 'Back left the app'); assert.equal(a.app.run('INTRO.step'), 1); assert.equal(a.app.S.settings.goal, 'lean'); await a.back(); assert.equal(a.app.run('INTRO.step'), 0); assert.equal(a.b.left, false); await a.back(); assert.ok(a.b.left);
});
test('closing things in the app leaves nothing behind: one Back from the first screen is enough', async () => {
  const a = await open(); await a.goTab('cook'); await a.tap('cook-view', { id: meal }); await a.tap('cm-open', { id: meal }); await a.tap('cm-next'); await a.goTab('home'); a.app.run('cmClose()'); await a.settle();
  assert.equal(a.b.at, 1); await a.back(); assert.ok(a.b.left);
});
test('nothing is added before the first tap, so a link that is opened and left is left at once', async () => {
  const a = await open({ state: { ...PLANNED, tab: 'shop' } }); assert.equal(a.b.entries.length, 2); await a.back(); assert.ok(a.b.left);
});
test('Forward changes nothing and does not break the next Back', async () => {
  const a = await open(); await a.goTab('shop'); await a.back(); assert.equal(a.tab(), 'home'); await a.forward(); assert.equal(a.tab(), 'home'); assert.equal(a.b.at, 1); await a.back(); assert.ok(a.b.left);
});
test('a reload in the middle: what did not come back has no Back of its own', async () => {
  const url = 'http://localhost/app/', a = await open({ state: { ...PLANNED, tab: 'cook' }, entries: [{ url: 'http://localhost/' }, { state: null, url }, { state: { fuel: 1 }, url }, { state: { fuel: 2 }, url }, { state: { fuel: 3 }, url }], at: 4 });
  assert.equal(a.b.at, 2); await a.back(); assert.equal(a.tab(), 'home'); assert.equal(a.b.left, false); await a.back(); assert.ok(a.b.left);
});
test('a shared week that was closed stays closed: its link goes from the address, and a creator’s code stays', async () => {
  for (const how of ['button', 'back']) {
    const a = await open({ state: { ...PLANNED, tab: 'shop' }, url: 'http://localhost/app/?plan=abcdefghjk&c=SAM10' }); assert.ok(a.up('planview'), 'the shared week is open'); await a.tapNothing(); assert.equal(a.b.at, 3);
    if (how === 'button') await a.tap('pv-close'); else await a.back();
    assert.equal(a.up('planview'), false); assert.equal(a.tab(), 'shop'); await a.back(); assert.equal(a.tab(), 'home'); assert.equal(a.b.at, 1); assert.equal(a.b.entries[1].url, 'http://localhost/app/?c=SAM10', how); await a.back(); assert.ok(a.b.left);
  }
});
test('a half-typed recipe is still there when "Add a recipe" is opened again', async () => {
  const a = await open(); await a.goTab('more'); await a.goTab('recipes'); const inner = a.app.page['sheet-inner']; a.app.page['ing-rows'] = { appendChild() {} }; a.app.page['ing-row-t'] = { content: { cloneNode: () => ({}) } }; const form = { name: 'My long recipe' }; let shown = null;
  await a.tap('add-recipe'); inner.childNodes = [form]; inner.replaceChildren = (...n) => { shown = n; }; a.app.page['recipe-form'] = form;
  await a.back(); assert.equal(a.up('sheet'), false); assert.equal(a.tab(), 'recipes'); await a.tap('add-recipe'); assert.deepEqual(shown, [form]);
});
test('a new ingredient over a half-typed recipe is a step of its own: Back twice keeps the recipe and stays in the app', async () => {
  const a = await open(); await a.goTab('more'); await a.goTab('recipes'); const page = a.app.page, inner = page['sheet-inner'], form = { name: 'My long recipe' }; page['ing-rows'] = { appendChild() {} }; page['ing-row-t'] = { content: { cloneNode: () => ({}) } }; let html = '', shown = null;
  Object.defineProperty(inner, 'innerHTML', { get: () => html, set: (v) => { html = v; for (const id of ['recipe-form', 'ing-form']) if (v.includes(`id="${id}"`)) page[id] = form; else delete page[id]; inner.childNodes = [form]; } }); inner.append = () => { page['recipe-form'] = form; }; inner.replaceChildren = (...n) => { shown = n; };
  await a.tap('add-recipe'); await a.tap('new-ingredient'); assert.match(html, /New ingredient/); await a.back(); assert.equal(a.up('sheet'), true); assert.ok(page['recipe-form'], 'the recipe is back');
  await a.back(); assert.equal(a.b.left, false, 'Back left the app'); assert.equal(a.up('sheet'), false); await a.tap('add-recipe'); assert.deepEqual(shown, [form]);
});
test('the iPhone app adds nothing and listens for nothing', async () => {
  const a = await open({ native: true }); assert.deepEqual(Object.keys(a.heard).filter((k) => k !== 'resize'), []); // resize: the payment screen fits itself to the window
  await a.goTab('shop'); await a.tap('settings'); assert.equal(a.b.entries.length, 2); delete globalThis.Capacitor;
});
