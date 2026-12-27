// Live prices: newer shelf prices from the server laid over the ones bundled in data/ingredients.json.
// The bundle is always the starting point. If the server has nothing to say (offline, or supabase/prices.sql is not installed), every
// total is exactly what the bundle gives.
import { CONFIG } from './config.js';
import { NEW_SHOPS } from './planner.js';

const KEY = 'fuel:prices', KEEP_MS = 12 * 3600e3, MAX_JUMP = 0.25, STALE_DAYS = 30;
const BUNDLED = ['aldi', 'asda', 'tesco', 'sainsburys'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const near = (a, b) => Math.abs(a - b) <= 0.02 * Math.max(a, b);

/** A price may move 25% from the bundled one by itself. Further than that it needs `approved`: the price the owner said yes to for this pack.
 *  Later automatic prices are then held to 25% of that one, so one approval is not a free pass for whatever is read next. */
const allowed = (price, bundled, approved) => [bundled, approved].some((from) => from > 0 && Math.abs(price - from) <= MAX_JUMP * from + 1e-9);

/** Lay `rows` ({ id, shop, pack, size, price, checked, approved }) over `ingredients`. Returns { items, changed }: new objects where something
 *  changed and the same ones where nothing did. Packs are never removed, Lidl is never touched, and only Waitrose and M&S can gain a pack. */
export function applyLivePrices(ingredients, rows) {
  const byItem = new Map(); let changed = 0;
  for (const r of Array.isArray(rows) ? rows : []) {
    const size = +r?.size, price = +r?.price;
    if (!r || typeof r.id !== 'string' || typeof r.pack !== 'string' || !r.pack || !ISO.test(r.checked) || !(price > 0 && price < 200) || !(size > 0) || !(BUNDLED.includes(r.shop) || NEW_SHOPS.includes(r.shop))) continue;
    if (!byItem.has(r.id)) byItem.set(r.id, []);
    byItem.get(r.id).push({ shop: r.shop, name: r.pack.slice(0, 120), size, price, checked: r.checked, approved: +r.approved > 0 ? +r.approved : 0 });
  }
  const items = ingredients.map((it) => {
    const mine = byItem.get(it.id); if (!mine) return it;
    const packs = [...(it.packs || [])], done = new Set(); let touched = false;
    for (const r of mine) {
      let i = packs.findIndex((p) => p.shop === r.shop && p.name === r.name);
      if (i >= 0 && !near(packs[i].size, r.size)) continue;                 // the same name in a new size is not the same pack
      if (i < 0) { const same = packs.flatMap((p, k) => (p.shop === r.shop && near(p.size, r.size) ? [k] : [])); if (same.length === 1 && !mine.some((o) => o !== r && o.shop === r.shop && o.name === packs[same[0]].name)) i = same[0]; } // renamed: only when there is one pack it can be
      if (i < 0) { if (NEW_SHOPS.includes(r.shop)) { const { approved, ...pack } = r; packs.push(pack); done.add(packs.length - 1); touched = true; changed++; } continue; }
      const p = packs[i];
      if (done.has(i) || !(r.checked > (p.checked || '')) || !allowed(r.price, p.price, r.approved)) continue;
      packs[i] = { ...p, price: r.price, checked: r.checked }; done.add(i); touched = true; changed++;
    }
    return touched ? { ...it, packs } : it;
  });
  return { items, changed };
}

/** the newest date a shop's prices were read, or '' */
export function shopChecked(ingredients, shop) { let d = ''; for (const it of ingredients) for (const p of it.packs || []) if (p.shop === shop && p.checked > d) d = p.checked; return d; }
/** a shop's newest price is more than 30 days old */
export const isStale = (checked, today) => !!checked && (Date.parse(today) - Date.parse(checked)) / 86400000 > STALE_DAYS;

// ---------- the server ----------
async function rpc(fn, args) {
  const res = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json', ...(args?.token ? { Authorization: `Bearer ${args.token}` } : {}) }, body: JSON.stringify(args?.body || {}), signal: AbortSignal.timeout?.(10000) });
  if (!res.ok) throw Object.assign(new Error(`${fn} ${res.status}`), { missing: res.status === 404 });
  return res.json();
}
const on = () => !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
function cached() { try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); return c && Array.isArray(c.rows) ? c : null; } catch { return null; } }
/** what the last visit fetched, for the first draw */
export const cachedRows = () => cached()?.rows || [];
/** the server has answered once, so "Price wrong?" has somewhere to go */
export const reportsOn = () => { const c = cached(); return !!c && !c.missing; };
/** the server's rows, asked for at most once every 12 hours. null = nothing new */
export async function fetchPrices(now = Date.now()) {
  const c = cached(); if (!on() || (c && now - c.at < KEEP_MS && now >= c.at)) return null;
  const keep = (rows, missing = false) => { try { localStorage.setItem(KEY, JSON.stringify({ at: now, rows, missing })); } catch {} };
  try { const r = await rpc('fuel_prices'); if (!r?.ok || !Array.isArray(r.rows)) return null; keep(r.rows); return r.rows; }
  catch (e) { if (e.missing) keep(c?.rows || [], true); return null; } // not installed: do not ask again on every open
}
/** "Price wrong?" → { ok } or { ok: false, error } */
export async function reportPrice({ id, shop, pack, price, anon, token }) {
  if (!on()) return { ok: false, error: 'Reports are not switched on yet.' };
  try { const r = await rpc('report_price', { token, body: { p_ingredient: id, p_shop: shop, p_pack: pack, p_price: price, p_anon: anon } }); return r?.ok ? { ok: true } : { ok: false, error: r?.error === 'Bad report' || !r?.error ? 'That did not go through. Check the price and try again.' : r.error }; }
  catch (e) { return { ok: false, error: e.missing ? 'Reports are not switched on yet.' : 'No connection. Try again in a moment.' }; }
}
/** "2.50", "£2.50" or "2,50" → 2.5; anything that is not a price → null */
export function readPrice(v) { const s = String(v ?? '').trim().replace(/^£\s*/, '').replace(',', '.'); if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return null; const n = +s; return n > 0 && n < 200 ? n : null; }
