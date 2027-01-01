// Runs the real app.js in Node, so a test can call the functions inside it. The page is a stand-in: elements remember what is written to them, and
// anything else a browser has does nothing. boot() is left out; the test puts its own save on the phone (state) and gets the bundled data.
import './offline.mjs'; // no test uses the network
import fs from 'node:fs'; import { withParts, noLayout } from './paywall-page.mjs';
const here = (f) => new URL('../../' + f, import.meta.url), json = (f) => JSON.parse(fs.readFileSync(here('data/' + f), 'utf8'));
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator || k === 'then' ? undefined : any), apply: () => any, construct: () => any, set: () => true });
export async function openApp(state = {}, stand = {}) {
  const src = fs.readFileSync(here('app.js'), 'utf8'), mods = {}, els = {}, store = new Map([['fuel:v1', JSON.stringify(state)]]);
  for (const [, names, from] of src.matchAll(/^import (.+) from '(.+)';$/gm)) { const m = await import(here(from)); const all = names.match(/^\* as (\w+)$/); if (all) mods[all[1]] = m; else for (const n of names.replace(/[{}]/g, '').split(',')) mods[n.trim()] = m[n.trim()]; }
  const el = (id) => (els[id] ||= new Proxy((id === 'paywall' ? withParts : (x) => x)({ hidden: true, innerHTML: '', querySelector: () => null, querySelectorAll: () => [] }, any), { get: (t, k) => (k in t ? t[k] : any), set: (t, k, v) => { t[k] = v; return true; } }));
  const page = { document: new Proxy({ getElementById: el, querySelector: () => null, querySelectorAll: () => [] }, { get: (t, k) => t[k] || any }), window: any, navigator: any, location: { search: '', protocol: 'https:', hostname: 'app.test' }, matchMedia: () => ({ matches: false }), fetch: () => new Promise(() => {}),
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } };
  globalThis.document = page.document; globalThis.localStorage = page.localStorage; // the other modules read these straight
  const scope = new Proxy({ ...page, ...mods, ...stand }, { has: (t, k) => k in t || !(k in globalThis), get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : any) });
  const run = new Function('scope', `with (scope) { ${noLayout(src).replace(/^import .+$/gm, '').replace(/^boot\(\);.*$/m, '')}\n return (code) => eval(code); }`)(scope);
  run('(i, r, a) => { DATA.bundled = i; DATA.recipes = r; DATA.allergens = a; layPrices([]); setupWeeks(); }')(json('ingredients.json').items, json('recipes.json').items, json('allergens.json').items);
  return { run, el, S: run('S') };
}
