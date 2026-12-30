// The getting started list (30 Dec 2026): five steps from set-up to the first shop, for new people only. Behind CONFIG.FLAGS.GETTING_STARTED,
// which is 'off' unless someone changes it: then nothing here is started, shown or counted.
//
//   targets  done by set-up itself, so nobody starts at zero
//   plan     a week with 7 meals in it (or two thirds of what is left of a short week)
//   cook     a cook day picked
//   own      something they already have crossed off the shop (or "I need them all")
//   next     from the day after set-up on: the first thing ticked on the shop list, or, if the shop was already done, the first recipe cooked
//
// Plain functions and the HTML, no page and no storage: app.js keeps the list in S.gs = { day, arm, done: { step: when }, hidden }, says what has
// happened and draws what comes back. tests/getting-started.test.mjs.
export const STEPS = ['targets', 'plan', 'cook', 'own', 'next'];
export const KEEP_DAYS = 7; // after a week it goes by itself, finished or not
const KEYS = [...STEPS, 'day2'], ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayAfter = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** 'off', 'half' (a fair test: half of new people see it) or 'on'. override = a test build's own setting. Anything unknown is off. */
export const flagMode = (set, override = null) => [override, set].find((v) => ['on', 'half', 'off'].includes(v)) || 'off';
/** Which half a phone is in. Worked out from its random number, so it is the same every time it is asked. */
export function armFor(mode, anon) {
  if (mode !== 'half') return mode === 'on' ? 'on' : 'off';
  let h = 2166136261; for (const c of `getting-started:${anon}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h ^= h >>> 16; return (h & 1) === 0 ? 'on' : 'off';
}
export const begin = (today, arm, at = new Date().toISOString()) => ({ day: today, arm, done: { targets: at } });
/** a saved list cut down to its known shape, or null */
export function clean(gs) {
  if (!gs || typeof gs !== 'object' || !ISO_DAY.test(gs.day) || !['on', 'off'].includes(gs.arm)) return null;
  const done = {}; for (const k of KEYS) if (typeof gs.done?.[k] === 'string' && !Number.isNaN(Date.parse(gs.done[k]))) done[k] = gs.done[k].slice(0, 30);
  return { day: gs.day, arm: gs.arm, done, ...(gs.hidden === true ? { hidden: true } : {}) };
}
export const running = (gs, today) => !!gs && today >= gs.day && today < dayAfter(gs.day, KEEP_DAYS);
export const nextDay = (gs, today) => today > gs.day;
export const isDone = (gs) => STEPS.every((k) => gs.done[k]);

/** how many meals make a planned week: 7, or two thirds of the slots when fewer days are left */
export const mealsNeeded = (slots) => Math.min(7, Math.ceil((slots * 2) / 3));
/** Mark what has just been done, and hand back the names of the new ones. Nothing is ever unmarked: undoing a tick later does not take a step away.
 *  f = { today, meals, slots, own, event }, event = 'cookday' | 'tick' | 'cooked' or nothing. */
export function mark(gs, f, at = new Date().toISOString()) {
  if (!running(gs, f.today)) return [];
  const now = {
    plan: f.meals > 0 && f.meals >= mealsNeeded(f.slots),
    cook: f.event === 'cookday',
    own: !!f.own,
    next: nextDay(gs, f.today) && (f.event === 'tick' || f.event === 'cooked'),
    day2: f.today === dayAfter(gs.day, 1), // came back the day after: counted for the day 2 number, not a step on the list
  };
  const fresh = Object.keys(now).filter((k) => now[k] && !gs.done[k]); for (const k of fresh) gs.done[k] = at;
  return fresh;
}

// ---------- what it says ----------
/** The rows, first to last. f = { today, protein, budget, meals, slots, cost, shop, cookDay, off, left, listCost, basics, shopped, recipe }: plain text and numbers, nothing escaped yet. */
export function rows(gs, f) {
  const d = gs.done, planned = !!d.plan, short = Math.max(0, mealsNeeded(f.slots) - f.meals);
  const things = f.left ? `${f.left} thing${f.left === 1 ? '' : 's'} at ${f.shop}, ${f.listCost}${f.basics ? ' with basics' : ''}` : `Your list for ${f.shop}`;
  const list = [
    { k: 'targets', title: 'Set your targets', sub: `${f.protein}g protein a day on £${f.budget} a week` },
    { k: 'plan', title: 'Plan your week', sub: planned ? `${f.meals} meal${f.meals === 1 ? '' : 's'}${f.cost ? `, ${f.cost} at ${f.shop}` : ''}` : f.meals ? `${f.meals} in. ${short} more and it is planned` : 'One tap fills it to your targets and budget' },
    { k: 'cook', title: 'Pick your cook day', sub: d.cook ? f.cookDay : 'It decides what you chill and what you freeze' },
    { k: 'own', title: 'Cross off what you own', sub: d.own ? (f.off ? `${f.off} off your shop` : 'Checked') : 'Oil, rice, spices: tap yours and the price drops' },
    f.shopped ? { k: 'next', title: 'Cook your first recipe', sub: f.recipe || 'One step at a time' } : { k: 'next', title: 'Do your shop', sub: d.next ? 'Started, list in hand' : planned ? things : 'Your list, priced and in aisle order' },
  ];
  const first = list.find((x) => !d[x.k]);
  return list.map((x) => {
    const done = !!d[x.k], wait = x.k === 'next' && !done && !nextDay(gs, f.today);
    return { ...x, done, now: x === first, tag: wait ? 'Tomorrow' : x.k === 'next' && !done && f.today === dayAfter(gs.day, 1) ? 'Today' : '', off: done || (x.k !== 'plan' && !planned) };
  });
}
const count = (gs) => STEPS.filter((k) => gs.done[k]).length;
const bar = (gs) => `<span class="gs-bar" aria-hidden="true">${STEPS.map((k) => `<i class="${gs.done[k] ? 'on' : ''}"></i>`).join('')}</span>`;

/** Home: the whole list. x = { esc, ic } from app.js */
export function card(gs, f, { esc, ic }) {
  if (isDone(gs)) return `<div class="card gs" id="gs-card"><div class="gs-h"><span class="lbl">Getting started</span><b>All done</b></div>${bar(gs)}<p class="gs-end">Planned, priced and under way. Nothing left to set up.</p><button class="btn ghost small" data-action="gs-hide">Close</button></div>`;
  const line = (r, n) => `<li><button class="gs-r ${r.done ? 'done' : ''} ${r.now ? 'now' : ''}" data-action="gs-go" data-step="${r.k}" ${r.off ? 'disabled' : ''}><i class="gs-n">${r.done ? ic('check', 15) : n + 1}</i><span class="grow"><b>${esc(r.title)}${r.done ? '<span class="gs-sr"> (done)</span>' : ''}${r.tag ? `<em>${r.tag}</em>` : ''}</b><small>${esc(r.sub)}</small></span>${r.now ? `<i class="gs-go">${ic('go', 18)}</i>` : ''}</button></li>`;
  return `<div class="card gs" id="gs-card"><div class="gs-h"><span class="lbl">Getting started</span><b>${count(gs)} of ${STEPS.length} done</b></div>${bar(gs)}<ol class="gs-l">${rows(gs, f).map(line).join('')}</ol><button class="gs-x" data-action="gs-hide">Hide this list</button></div>`;
}
/** Plan, Shop and Cook: one line with the next step on it. Nothing once the list is done. */
export function strip(gs, f, { esc, ic }) {
  const r = rows(gs, f).find((x) => x.now); if (!r) return '<div id="gs-strip" hidden></div>';
  return `<button class="gs-strip" id="gs-strip" data-action="gs-go" data-step="${r.k}"><span class="grow"><small>Getting started · ${count(gs)} of ${STEPS.length} done</small><b>${r.tag ? `${r.tag}: ${esc(r.title.charAt(0).toLowerCase() + r.title.slice(1))}` : esc(r.title)}</b>${bar(gs)}</span><i class="gs-go">${ic('go', 18)}</i></button>`;
}
