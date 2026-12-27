// The shop switcher: every supermarket with this week's food total on it, one tap to change. The same row on Shop, on Plan (compact) and
// in the "Change shop" sheet on Home. It only draws; app.js owns the week, the totals (shopTotals) and what a tap does (pick-shop).
import { SHOP_NAMES, SHOPS, gbp, round2 } from './planner.js';
import { isStale } from './prices-live.js';

const DAY_MONTH = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('Sept', 'Sep');

/** The line under the pills, as plain text. */
export function switcherLine(T, { locked = false, checked = '', today = '' } = {}) {
  const c = T.chosen; if (!c) return '';
  const name = SHOP_NAMES[c.shop], priced = T.ranked.filter((b) => b.lines.length && !b.unpriced.length);
  const low = priced.length ? priced.reduce((a, b) => (b.weekly < a.weekly - 0.004 ? b : a)) : null; // the pills show the week's food, so "cheapest" is judged on the same number
  let vs = '';
  if (!locked && low && c.lines.length) { const d = round2(c.weekly - low.weekly); vs = d > 0.004 ? ` · ${gbp(d)} more than ${SHOP_NAMES[low.shop]}` : ' · cheapest this week'; }
  return `Shopping at ${name}${vs}${checked && isStale(checked, today) ? ` · prices checked ${DAY_MONTH(checked)}` : ''}`;
}

/** opts: compact, locked (the free iPhone version: other shops show a padlock, not a price), lockMark (its icon), checked ({ shop: ISO date }), today */
export function shopSwitcher(T, { compact = false, locked = false, lockMark = '', checked = {}, today = '' } = {}) {
  if (!T.chosen) return '';
  const priced = T.ranked.filter((b) => b.lines.length && !b.unpriced.length), low = Math.min(...priced.map((b) => b.weekly));
  // locked keeps a fixed order, so the order does not give the cheapest away; otherwise cheapest first
  const list = locked ? SHOPS.map((s) => T.byShop[s]).filter(Boolean) : [...T.ranked].sort((a, b) => (a.unpriced.length - b.unpriced.length) || (a.weekly - b.weekly));
  const pills = list.map((b) => {
    const on = b === T.chosen, name = SHOP_NAMES[b.shop].replace('&', '&amp;');
    if (locked && !on) return `<button class="shoppill locked" data-action="pick-shop" data-shop="${b.shop}" data-lock="compare" aria-pressed="false"><b>${name}</b><span class="sp-price">${lockMark}</span></button>`;
    const cheapest = !locked && priced.includes(b) && b.weekly <= low + 0.004;
    const tag = cheapest ? '<em>Cheapest</em>' : b.notSold.length ? `<em class="q">${b.notSold.length} not sold</em>` : b.unpriced.length ? `<em class="q">${b.unpriced.length} unpriced</em>` : '';
    return `<button class="shoppill ${on ? 'on' : ''}" data-action="pick-shop" data-shop="${b.shop}" aria-pressed="${on}"><b>${name}</b><span class="sp-price">${b.lines.length ? gbp(b.weekly) : '—'}</span>${tag}</button>`;
  }).join('');
  const line = switcherLine(T, { locked, checked: checked[T.chosen.shop], today }).replace('&', '&amp;');
  return `<div class="shopswitch ${compact ? 'compact' : ''}"><div class="shoppills" role="group" aria-label="Choose your supermarket" data-noswipe>${pills}</div><p class="shopline">${line}</p></div>`;
}
