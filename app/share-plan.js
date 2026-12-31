// Shared weeks: "Share a link to this week", the page that link opens, and "Import into my Fuel". The server side is supabase/shared-plans.sql;
// until that has been run, sharingOn() says no, the link button stays hidden and "Share my week" sends the picture, as it always did.
// The top half is plain functions (tests/share-plan.test.mjs). The bottom half draws, with what app.js hands it.
// What comes back from the server was made by a stranger: readPlan() keeps only the parts we know, and every word is shown through esc().
import { CONFIG } from './config.js';
import { SLOTS, DAYS, SHOP_NAMES, isOut, isTub, tubRecipe, isRecipeCell, gridCounts, gbp } from './planner.js';

export const LINK_BASE = 'https://thefuelapp.github.io/app/'; // the app itself: by way of the front page (as older links go) a phone starts on 2 MB it never shows
const ID = /^[A-Za-z0-9_-]{1,90}$/, PLAN_ID = /^[A-Za-z0-9]{7,10}$/, MAX_BYTES = 19000; // the server stops at 20,000
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);
const str = (v, n) => (typeof v === 'string' ? v : '').slice(0, n);
const num = (v, max) => { const n = +v; return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };
const bytes = (o) => new TextEncoder().encode(JSON.stringify(o)).length;
const idIn = (v) => (isTub(v) ? tubRecipe(v) : isRecipeCell(v) ? v : null);

/** the ?plan= in an address: '' when there is none, null when it cannot be a real one */
export function planIdFrom(search) { const p = new URLSearchParams(search || '').get('plan'); return p === null ? '' : PLAN_ID.test(p) ? p : null; }
export const planLink = (id, code = '') => `${LINK_BASE}?plan=${encodeURIComponent(id)}${code ? `&c=${encodeURIComponent(code)}` : ''}`;

// ---------- a recipe or food someone added themselves, cut down to what a week needs ----------
const ownRecipe = (r) => ({ id: r.id, name: str(r.name, 80) || 'Recipe', slots: arr(r.slots, 4).filter((s) => [...SLOTS, 'snack'].includes(s)), cold: r.cold === true, reheat: /^[a-z -]{1,20}$/.test(r.reheat) ? r.reheat : 'microwave',
  fridgeDays: Math.round(num(r.fridgeDays, 14)), freezer: r.freezer === true, cookMinutes: Math.round(num(r.cookMinutes, 600)), equipment: arr(r.equipment, 6).map((e) => str(e, 20)).filter(Boolean),
  ingredients: arr(r.ingredients, 40).filter((x) => obj(x) && typeof x.id === 'string' && ID.test(x.id)).map((x) => ({ id: x.id, qty: num(x.qty, 20000) })).filter((x) => x.qty), method: arr(r.method, 30).map((m) => str(m, 600)).filter(Boolean) });
const ownFood = (i) => ({ id: i.id, name: str(i.name, 80) || 'Ingredient', unit: ['g', 'ml', 'each'].includes(i.unit) ? i.unit : 'g', category: /^[a-z]{1,20}$/.test(i.category) ? i.category : 'cupboard', store: /^[a-z]{1,20}$/.test(i.store) ? i.store : 'cupboard', protein: num(i.protein, 100), kcal: num(i.kcal, 1000) });
const custom = (o) => obj(o) && typeof o.id === 'string' && ID.test(o.id) && /^(c|custom)_/.test(o.id); // only ids the app gives people's own things, so nothing sent can stand in for one of ours

/** What goes in the link: the meals, the days and the shop. Built from named parts only, so the pantry, weights, spending and account can never ride along. null = nothing to share, or too big */
export function planPayload(week, { recipes = [], ingredients = [], shop = '' } = {}) {
  if (!Array.isArray(week?.grid)) return null;
  const cell = (v) => (isOut(v) ? 'out' : idIn(v) && ID.test(idIn(v)) ? v : null);
  const grid = Array.from({ length: 7 }, (_, i) => Object.fromEntries(SLOTS.map((s) => [s, week.days?.[i] === false ? null : cell(week.grid[i]?.[s])])));
  const snacks = Object.fromEntries(Object.entries(week.snacks || {}).filter(([id, n]) => ID.test(id) && n > 0).map(([id, n]) => [id, Math.min(28, Math.round(n))]));
  const used = new Set([...grid.flatMap((d) => SLOTS.map((s) => idIn(d[s]))), ...Object.keys(snacks)].filter(Boolean)); if (!used.size) return null;
  const out = { v: 1, portions: gridCounts(grid), grid, days: Array.from({ length: 7 }, (_, i) => week.days?.[i] !== false), cookDay: Number.isInteger(week.cookDay) && week.cookDay >= 0 && week.cookDay <= 6 ? week.cookDay : 6 };
  if (Object.keys(snacks).length) out.snacks = snacks; if (SHOP_NAMES[shop]) out.shop = shop;
  const mine = recipes.filter((r) => custom(r) && used.has(r.id)).map(ownRecipe);
  if (mine.length) {
    out.customRecipes = mine; const foods = new Set(mine.flatMap((r) => r.ingredients.map((x) => x.id)));
    const own = ingredients.filter((i) => custom(i) && foods.has(i.id)).map(ownFood); if (own.length) out.customIngredients = own;
    if (bytes(out) > MAX_BYTES) for (const r of mine) r.method = []; // the longest part goes first: the amounts matter more
  }
  return bytes(out) > MAX_BYTES ? null : out;
}

/** The server's answer, made safe to use: { id, title, name, cost, protein, kcal, meals, date, shop, grid, days, cookDay, snacks, recipes, foods }, or null when it is not a plan */
export function readPlan(raw) {
  const p = raw?.payload; if (!raw?.ok || !PLAN_ID.test(raw.id || '') || !obj(p) || !Array.isArray(p.grid) || p.grid.length !== 7) return null;
  const cell = (v) => (v === 'out' || (typeof v === 'string' && ID.test(idIn(v) || '')) ? v : null);
  const grid = p.grid.map((d) => Object.fromEntries(SLOTS.map((s) => [s, cell(d?.[s])]))); if (!grid.some((d) => SLOTS.some((s) => idIn(d[s])))) return null;
  const recipes = arr(p.customRecipes, 21).filter(custom).map(ownRecipe).filter((r) => r.slots.length), foods = arr(p.customIngredients, 200).filter(custom).map(ownFood);
  const snacks = Object.fromEntries(Object.entries(obj(p.snacks) ? p.snacks : {}).filter(([id, n]) => ID.test(id) && +n > 0).slice(0, 20).map(([id, n]) => [id, Math.min(28, Math.round(+n))]));
  return { id: raw.id, title: str(raw.title, 60).trim(), name: str(raw.display_name, 24).trim(), cost: num(raw.week_cost, 9999), protein: Math.round(num(raw.protein_day, 2000)), kcal: Math.round(num(raw.kcal_day, 20000)), meals: grid.reduce((t, d, i) => t + (p.days?.[i] === false ? 0 : 1) * SLOTS.filter((s) => idIn(d[s])).length, 0),
    date: /^\d{4}-\d{2}-\d{2}/.test(raw.created_at || '') ? raw.created_at.slice(0, 10) : '', shop: Object.hasOwn(SHOP_NAMES, p.shop) ? p.shop : '', grid, days: Array.from({ length: 7 }, (_, i) => p.days?.[i] !== false), cookDay: Number.isInteger(p.cookDay) && p.cookDay >= 0 && p.cookDay <= 6 ? p.cookDay : 6, snacks, recipes, foods };
}

/** The week as it lands in the importer's app. known = recipe ids this app has; mine = the importer's own recipes and foods; from = the first day still to come (0 = a whole week).
 *  Returns { portions, grid, days, cookDay, snacks, recipes, foods, dropped }: dropped counts the recipes this app no longer has. A freezer tub becomes a normal
 *  portion (the tub is in someone else's freezer), and somebody's own recipe never replaces one of yours that happens to share its name. */
export function importPlan(plan, { known, mine = { recipes: [], foods: [] }, from = 0 }) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const rename = (list, have, tidy) => new Map(list.map((x) => { const old = have.find((h) => h.id === x.id); return [x.id, old && !same(tidy(old), x) ? `${x.id.slice(0, 78)}_${plan.id}` : x.id]; }));
  const foodId = rename(plan.foods, mine.foods, ownFood), foods = plan.foods.map((f) => ({ ...f, id: foodId.get(f.id), packs: [] }));
  const sent = plan.recipes.map((r) => ({ ...r, ingredients: r.ingredients.map((x) => ({ ...x, id: foodId.get(x.id) || x.id })) }));
  const recId = rename(sent, mine.recipes, ownRecipe), recipes = sent.map((r) => ({ ...r, id: recId.get(r.id), source: 'a shared week', notes: '' }));
  const lost = new Set(), to = (id) => { const n = recId.get(id) || (known.has(id) && !/^(c|custom)_/.test(id) ? id : null); if (!n) lost.add(id); return n; };
  const grid = plan.grid.map((d, i) => Object.fromEntries(SLOTS.map((s) => { const v = d[s]; return [s, i < from || v === null ? null : isOut(v) ? 'out' : to(idIn(v))]; })));
  const snacks = {}; for (const [id, n] of Object.entries(plan.snacks)) { const k = to(id); if (k) snacks[k] = n; }
  const days = plan.days.map((on, i) => on && i >= from), cookDay = from > 0 && (plan.cookDay === 6 || plan.cookDay < from) ? from : plan.cookDay;
  const used = new Set([...Object.keys(gridCounts(grid)), ...Object.keys(snacks)]), keep = recipes.filter((r) => used.has(r.id)), eaten = new Set(keep.flatMap((r) => r.ingredients.map((x) => x.id)));
  return { portions: gridCounts(grid), grid, days, cookDay, snacks, recipes: keep, foods: foods.filter((f) => eaten.has(f.id)), dropped: lost.size };
}

// ---------- the server ----------
const on = () => !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
async function rpc(fn, body) {
  const res = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout?.(12000) });
  if (!res.ok) throw Object.assign(new Error(`${fn} ${res.status}`), { status: res.status }); const t = await res.text(); return t ? JSON.parse(t) : null;
}
/** a signed-in call, for at most as long as rpc() above waits: on a signal that hangs, no answer is an error like any other, so the button that waits for it can say so */
export function inTime(call, ms = 12000) { let t; return Promise.race([call, new Promise((done) => { t = setTimeout(() => done({ error: { message: 'no answer in time' } }), ms); })]).finally(() => clearTimeout(t)); }
let asked = null;
/** is supabase/shared-plans.sql in? Asked once a visit; a "no" from a bad signal is asked again next time */
export function sharingOn() { if (!on()) return Promise.resolve(false); asked ||= rpc('get_shared_plan', { p_id: 'probe' }).then(() => true, (e) => { if (!e.status) asked = null; return false; }); return asked; }
// The week in the address of a link is asked for the moment this file is here, while the rest of the app is still on its way. Used once: "Try again" asks again.
const linked = typeof location === 'undefined' ? '' : planIdFrom(location.search); let ahead = linked && on() ? rpc('get_shared_plan', { p_id: linked }) : null; ahead?.catch(() => {});
export async function fetchPlan(id) { if (!id || !on()) return null; const first = id === linked && ahead; ahead = null; return readPlan(await (first || rpc('get_shared_plan', { p_id: id }))); }

// ---------- the picture, for a Story ----------
const pic = (src) => new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; setTimeout(() => res(null), 10000); }); // on a line that hangs the picture is made without it
/** d: { look, title, cost, shop, meals, protein, kcal, list: [{ name, n, photo }], url, foot }. Resolves to a 1080×1920 PNG blob */
export async function drawCard(d) {
  try { await Promise.all([document.fonts.load('800 80px Manrope'), document.fonts.load('600 40px Manrope')]); } catch {}
  const pics = (await Promise.all(d.list.slice(0, 8).map((m) => pic(m.photo)))).filter(Boolean);
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920; const g = cv.getContext('2d'), L = d.look;
  const tx = L.tx, mark = L.mark || L.ac, page = `rgb(${L.pg})`, muted = `rgba(${L.txc}, .66)`, font = (w, s) => { g.font = `${w} ${s}px Manrope, sans-serif`; };
  g.fillStyle = page; g.fillRect(0, 0, 1080, 1920); g.textBaseline = 'alphabetic';
  // the meals: one big, the rest around it
  const boxes = pics.length >= 6 ? [[0, 0, 717, 520], [723, 0, 357, 257], [723, 263, 357, 257], [0, 526, 356, 254], [362, 526, 356, 254], [724, 526, 356, 254]] : pics.length >= 3 ? [[0, 0, 717, 780], [723, 0, 357, 387], [723, 393, 357, 387]] : pics.length === 2 ? [[0, 0, 537, 780], [543, 0, 537, 780]] : pics.length ? [[0, 0, 1080, 780]] : [];
  boxes.forEach(([x, y, w, h], i) => { const im = pics[i], k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k; g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h); });
  if (boxes.length) { const fade = g.createLinearGradient(0, 0, 0, 330); fade.addColorStop(0, 'rgba(0,0,0,.66)'); fade.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = fade; g.fillRect(0, 0, 1080, 330); }
  { font(800, 84); let x = 72; for (const [t, c] of [['FU', boxes.length ? '#fff' : tx], ['£', L.dark ? mark : '#ffd21f'], ['L', boxes.length ? '#fff' : tx]]) { g.fillStyle = c; g.fillText(t, x, 176); x += g.measureText(t).width; } }
  const fit = (t, max) => { if (g.measureText(t).width <= max) return t; while (t.length > 4 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t.trimEnd() + '…'; };
  font(700, 42); g.fillStyle = muted; g.fillText(d.title, 72, 876);
  font(800, 208); g.fillStyle = mark; g.fillText(d.cost, 62, 1066); const wide = g.measureText(d.cost).width;
  font(700, 44); g.fillStyle = tx; const beside = 62 + wide + 30, room = 1080 - 72 - beside; if (room > 230) { g.fillText('of food', beside, 1008); g.fillText(fit(`at ${d.shop}`, room), beside, 1062); } else g.fillText(`of food at ${d.shop}`, 72, 1124);
  const top = room > 230 ? 1120 : 1160;
  [[String(d.meals), d.meals === 1 ? 'meal' : 'meals'], [`${d.protein}g`, 'protein a day'], [d.kcal.toLocaleString('en-GB'), 'kcal a day']].forEach(([a, b], i) => { const x = 72 + i * 318; g.fillStyle = `rgba(${L.txc}, .1)`; g.beginPath(); g.roundRect(x, top, 300, 164, 22); g.fill(); font(800, 68); g.fillStyle = tx; g.fillText(a, x + 26, top + 84); font(600, 33); g.fillStyle = muted; g.fillText(b, x + 26, top + 132); });
  const rows = d.list.slice(0, d.list.length > 4 ? 3 : 4); let y = top + 242;
  for (const m of rows) { font(700, 42); g.fillStyle = tx; g.fillText(fit(m.name, 800), 72, y); g.fillStyle = muted; const t = `×${m.n}`; g.fillText(t, 1008 - g.measureText(t).width, y); y += 66; }
  if (d.list.length > rows.length) { font(600, 38); g.fillStyle = muted; g.fillText(`and ${d.list.length - rows.length} more`, 72, y); }
  g.fillStyle = L.p; g.fillRect(0, 1640, 1080, 280); g.fillStyle = L.pt; font(800, 50); g.fillText(d.foot, 72, 1732); { const u = d.url.replace('https://', ''); let s = 42; do font(700, s--); while (s > 24 && g.measureText(u).width > 936); g.fillText(u, 72, 1800); } // shrunk to fit, never cut: people type it in
  g.fillStyle = `rgba(${L.ptc}, .64)`; font(500, 31); g.fillText(d.priced, 72, 1860);
  return new Promise((res) => cv.toBlob(res, 'image/png'));
}

// ---------- the screens ----------
// x = what app.js lends: S, W, save, render, esc, ic, cloud, openSheet, closeSheet, toast, showText, showUndo, ask, askChoice, accountSheet, track, haptic, nativeShare,
// matesCode, recipe(id), recipes(), foods(), photo(r), numbers(w), card(w, url), weeks(), put(week key, plan), warn(ids), blocked(ids), dates(key), shareOld()
export function planScreens(x) {
  const { S, esc, ic } = x; const el = () => document.getElementById('planview');
  let open = null, ready = false, busy = false, waiting = null, link = null; // waiting = what to carry on with once they have signed in
  sharingOn().then((ok) => { ready = ok; });
  const fmt = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace('Sept', 'Sep');
  const rec = (id) => open?.plan.recipes.find((r) => r.id === id) || x.recipe(id);
  const bar = `<div class="pvbar"><span class="wordmark" aria-label="Fuel">FU<b>£</b>L</span><button class="pvclose" data-action="pv-close">Close</button></div>`;

  function preview(p) {
    const ids = Object.entries(gridCounts(p.grid.map((d) => Object.fromEntries(SLOTS.map((s) => [s, idIn(d[s])]))))).sort((a, b) => b[1] - a[1]).map(([id]) => id);
    const shots = ids.map(rec).filter(Boolean).slice(0, 5), gone = ids.filter((id) => !rec(id)).length, warn = x.warn([...new Set([...ids, ...Object.keys(p.snacks)])].map(rec).filter(Boolean)), who = p.name ? esc(p.name) : '';
    const tile = (v, off) => { const id = idIn(v), r = id && rec(id);
      if (off || !v) return '<span class="pvcell none"></span>'; if (isOut(v)) return '<span class="pvcell none"><small>Eating out</small></span>'; if (!r) return '<span class="pvcell none"><small>No longer in FU£L</small></span>';
      return `<span class="pvcell">${x.photo(r)}<span class="mt-scrim"></span><b>${esc(x.short(r))}</b></span>`; };
    const snacks = Object.entries(p.snacks).map(([id, n]) => [rec(id), n]).filter(([r]) => r);
    return `${bar}<div class="pvhero n${shots.length}">${shots.map((r) => x.photo(r)).join('')}</div>
      <span class="lbl pvby">${who ? `${who} shared a week` : 'A shared week'}</span><h1>${p.title ? esc(p.title) : 'A week in FU£L'}</h1>
      ${warn ? `<p class="labelnote">${esc(warn)}</p>` : ''}
      <div class="pvstats"><div class="onp"><small>Food for the week${p.shop ? ` at ${esc(SHOP_NAMES[p.shop])}` : ''}</small><b>${p.cost ? gbp(p.cost) : '—'}</b></div><div><b>${p.protein}g</b><small>protein a day</small></div><div><b>${p.kcal.toLocaleString('en-GB')}</b><small>kcal a day</small></div><div><b>${p.meals}</b><small>meal${p.meals === 1 ? '' : 's'}</small></div></div>
      <p class="pvnote">${p.date ? `Prices as planned on ${fmt(p.date)}. ` : ''}When you import it, portions are sized to your own targets and priced for you.</p>
      <div class="pvgrid"><span></span>${['Breakfast', 'Lunch', 'Dinner'].map((s) => `<span class="pvh">${s}</span>`).join('')}${p.grid.map((d, i) => `<span class="pvday">${DAYS[i]}</span>${SLOTS.map((s) => tile(d[s], !p.days[i])).join('')}`).join('')}</div>
      ${snacks.length ? `<p class="pvnote"><b>Snacks</b> ${snacks.map(([r, n]) => `${esc(x.short(r))} ×${n}`).join(', ')}</p>` : ''}${gone ? `<p class="pvnote">${gone} meal${gone === 1 ? ' is' : 's are'} no longer in FU£L, so ${gone === 1 ? 'its slots' : 'their slots'} will be empty.</p>` : ''}
      <button class="btn ghost block" data-action="pv-close">Plan my own week</button><div class="pvdock"><button class="btn block" data-action="pv-import">Import into my Fuel</button></div>`;
  }
  const note = (h, p, again) => `${bar}<div class="pvmsg">${ic('plate', 54)}<h1>${h}</h1><p>${p}</p>${again ? '<button class="btn block" data-action="pv-retry">Try again</button>' : ''}<button class="btn ${again ? 'ghost' : ''} block" data-action="pv-close">Plan my own week</button></div>`;
  function show(html) { const e = el(); e.innerHTML = `<div class="pvwrap">${html}</div>`; e.hidden = false; e.scrollTop = 0; }
  async function openPlan(id) {
    open = { id, plan: null }; show(`${bar}<div class="pvhero load"></div><div class="pvload"><i></i><i></i><i></i></div><p class="pvnote" role="status">Opening the week…</p>`);
    let plan = null, failed = false; try { plan = await fetchPlan(id); } catch (e) { failed = !e.status || e.status >= 500; } // 404 = not switched on, so the link cannot work; anything else is a bad moment
    if (open?.id !== id) return; if (!plan) { inTurn(); show(failed ? note('That did not load', 'Check your signal, then try again. The link is fine.', true) : note('This plan link doesn’t work any more', 'It may have been taken down, or part of the address is missing.')); return; }
    open.plan = plan; show(preview(plan));
    // opened from a link: the photos of the app behind it wait (styles.css) until the ones on this page are in, or ten seconds
    const mine = [...(el().querySelectorAll?.('.pvhero img') || [])].map((i) => i.decode().catch(() => {})); Promise.race([Promise.all(mine), new Promise((r) => setTimeout(r, 10000))]).then(inTurn);
  }
  const inTurn = () => { delete el().dataset?.link; };
  function close() { inTurn(); open = null; const e = el(); e.hidden = true; e.innerHTML = ''; try { const u = new URL(location.href); if (u.searchParams.has('plan')) { u.searchParams.delete('plan'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } } catch {} }
  async function bringIn() {
    const { plan } = open; if (x.blocked(plan)) return; const weeks = x.weeks(); if (!weeks.length) return;
    const key = weeks.length === 1 ? weeks[0].key : await x.askChoice('Which week is it for?', weeks.map((w, i) => ({ value: w.key, label: w.label, sub: w.meals ? `${w.dates} · replaces ${w.meals} meal${w.meals === 1 ? '' : 's'}` : `${w.dates} · nothing planned yet`, ghost: i > 0 }))); if (!key) return;
    const w = weeks.find((k) => k.key === key); if (w.meals && !(await x.ask(`Replace the ${w.meals} meal${w.meals === 1 ? '' : 's'} in ${w.label.toLowerCase()}? You can undo it straight after.`, 'Replace them'))) return;
    const made = importPlan(plan, { known: new Set(x.recipes().map((r) => r.id)), mine: { recipes: S.customRecipes || [], foods: S.customIngredients || [] }, from: w.from }); if (!Object.keys(made.portions).length) { x.toast(w.from ? 'Every meal left in it is on a day that has gone. Try next week.' : 'None of those meals are in FU£L any more.', 3500); return; }
    close(); x.put(key, made, w.label); if (ready) rpc('note_plan_import', { p_id: plan.id }).catch(() => {});
  }

  // ----- sharing my own week -----
  const sig = (w) => JSON.stringify([w.grid, w.snacks || {}, w.days, w.cookDay, S.settings.shareName || '', x.numbers(w).cost]);
  /** the link made earlier for this exact week, so the picture carries it and a second tap does not make a second link */
  const linkFor = (w) => (link && link.week === S.activeWeek && link.sig === sig(w) ? link.id : '');
  const address = async (w) => (linkFor(w) ? planLink(linkFor(w), await x.matesCode()) : '');
  function sheet() {
    const w = x.W(), n = x.numbers(w); if (!n.meals) { x.toast('Plan some meals first'); return; }
    if (!ready) { x.sharePicture(); return; }
    const shots = Object.entries(gridCounts(w.grid)).sort((a, b) => b[1] - a[1]).map(([id]) => x.recipe(id)).filter(Boolean).slice(0, 4);
    x.openSheet(`<h3>Share your week</h3><div class="shmini"><div class="shpics n${shots.length}">${shots.map((r) => x.photo(r)).join('')}</div><p><b>${n.cost ? gbp(n.cost) : ''}</b> ${n.meals} meals · ${n.protein}g protein a day</p></div>
      <label class="field shname">Your name, if you want it on there<input id="share-name" maxlength="24" autocomplete="given-name" enterkeyhint="done" placeholder="Leave blank to stay anonymous" value="${esc(S.settings.shareName || '')}"></label>
      <button class="btn block" data-action="sp-link">Share a link to this week</button><p class="small muted shwhat">Anyone with the link can see these meals and copy them into their own FU£L. It never includes your pantry, weight, spending or email.</p>
      <button class="btn ghost block" data-action="sp-picture">Share the picture</button>`);
  }
  /** saves the week and returns its id, or throws an Error whose message can be shown */
  async function makeLink(w, name = S.settings.shareName || '') {
    if (linkFor(w) && name === (S.settings.shareName || '')) return linkFor(w);
    const n = x.numbers(w), payload = planPayload(w, { recipes: S.customRecipes, ingredients: S.customIngredients, shop: n.shop }); if (!payload || !n.meals) throw new Error('This week is too big to share as a link. The picture still works.');
    const { data, error } = await inTime(x.cloud.client.rpc('share_plan', { p_payload: payload, p_title: null, p_display_name: name || null, p_week_cost: n.cost, p_protein_day: n.protein, p_kcal_day: n.kcal, p_meals: n.meals }));
    if (error) throw new Error('Could not make the link just now. Check your signal and try again.'); if (!data?.ok) throw new Error(data?.error || 'Could not make the link.');
    link = { week: S.activeWeek, id: data.id, sig: sig(w) }; return data.id;
  }
  function saveName() { const inp = document.getElementById('share-name'), name = inp?.value.trim().slice(0, 24); if (inp && name !== (S.settings.shareName || '')) { S.settings.shareName = name; x.save(); } } // only a changed name: a save makes this phone's plan the newest one
  async function shareLink(btn) {
    saveName();
    if (!x.cloud.user) { waiting = sheet; x.accountSheet('signup', 'The link is saved to your account, so you need one to make it. The picture works without.'); return; }
    if (busy) return; busy = true; const label = btn.textContent; btn.disabled = true; btn.textContent = 'Making your link…'; const w = x.W();
    try { await makeLink(w); const url = await address(w), card = await x.card(w, url); const src = card && URL.createObjectURL(card.blob);
      x.openSheet(`<h3>Your link is ready</h3>${src ? `<img class="shcard" src="${src}" alt="Your week in FU£L, with the link on it">` : ''}<p class="shurl">${esc(url.replace('https://', ''))}</p><button class="btn block" data-action="sp-send">Share the link</button><div class="row shrow"><button class="btn ghost grow" data-action="copy-link" data-url="${esc(url)}">Copy it</button><button class="btn ghost grow" data-action="sp-picture">Share the picture</button></div>`, () => { if (src) URL.revokeObjectURL(src); }); x.haptic('save'); }
    catch (e) { btn.disabled = false; btn.textContent = label; x.toast(e.message, 4000); } finally { busy = false; }
  }
  async function send() {
    const w = x.W(), n = x.numbers(w), url = await address(w); if (!url) { sheet(); return; } const text = `My week in FU£L: ${n.meals} meals${n.cost ? `, ${gbp(n.cost)} of food` : ''}, ${n.protein}g protein a day. Open it and copy it into yours:`;
    const ns = await x.nativeShare({ title: 'My week in FU£L', text, url }); if (ns) { if (ns === 'shared') x.track('shared'); return; }
    try { if (navigator.share) { await navigator.share({ title: 'My week in FU£L', text, url }); x.track('shared'); return; } } catch (e) { if (e?.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${text} ${url}`); x.toast('Link copied. Paste it anywhere.'); x.track('shared'); } catch { x.showText('Your link', url); }
  }
  return { openPlan, sheet, makeLink, address, isOpen: () => !!open, ready: () => ready,
    fromAddress() { const id = planIdFrom(location.search); if (id === '') return; if (id) { const e = el(); if (e.dataset) e.dataset.link = '1'; openPlan(id); } else { open = { id: '' }; show(note('This plan link doesn’t work any more', 'Part of the address is missing. Ask for it again.')); } },
    signedIn() { const f = waiting; waiting = null; f?.(); },
    action(a, btn) { if (a === 'pv-close') close(); else if (a === 'pv-retry') openPlan(open.id); else if (a === 'pv-import') bringIn(); else if (a === 'sp-link') shareLink(btn); else if (a === 'sp-picture') { saveName(); x.sharePicture(); } else if (a === 'sp-send') send(); } };
}
