// Accounts, sync and entitlements on Supabase. Everything here is optional: if CONFIG is empty, cloud.enabled is false.
import { CONFIG } from './config.js';
import { isNative, WEB_APP_URL } from './native.js';

export const cloud = { enabled: !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY), client: null, user: null, plan: null, planExpires: null, planSource: '', status: 'off', lastSync: null, error: null, recovery: false, tries: 0 }; // tries: how often in a row the account could not be read or written

// The last plan the server confirmed for this phone. A paid plan must still open with no signal (in a shop) or when the server cannot be
// reached, so the answer is kept here and only cleared when the server says there is no plan, or on sign-out.
const PLAN_KEY = 'fuel:plan';
function cachedPlan(uid = savedUid()) {
  try { const c = JSON.parse(localStorage.getItem(PLAN_KEY) || 'null'); if (!c || !c.plan || c.uid !== uid) return null; if (c.expires && new Date(c.expires) <= new Date()) return null; return c; } catch { return null; }
}
function cachePlan(c) { try { if (c) localStorage.setItem(PLAN_KEY, JSON.stringify(c)); else localStorage.removeItem(PLAN_KEY); } catch {} }
// Who is signed in on this phone, from where the library keeps the sign-in. It deletes that on sign-out and when the server refuses it, and leaves it
// when there was simply no answer. So "no session" while this is still there means no signal, not signed out.
function savedUid() { try { return JSON.parse(localStorage.getItem(`sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`))?.user?.id || null; } catch { return null; } }
// The server cannot be asked: the plan is the one this phone remembers for that person, up to its own end date. Whatever the server says later replaces it.
function useSavedPlan() { const c = cachedPlan(); if (!savedUid()) cachePlan(null); cloud.plan = c ? c.plan : null; cloud.planExpires = c ? c.expires || null : null; }
// Paid, and the sign-in, the plan and the meals (owner) on this phone are all the same person's: no "One moment…" while the server is asked. It still is, and the door comes down if it says no.
export function openOnSavedPlan(owner) { if (!cloud.enabled || !owner || savedUid() !== owner) return false; useSavedPlan(); return !!cloud.plan; }

let onChange = () => {};
export function onCloudChange(fn) { onChange = fn; }
function set(patch) { Object.assign(cloud, patch); onChange(cloud); }

// A "reset my password" link signs you in, and the app then asks for the new password. cloud.recovery says where that has got to: 'opening', 'choose',
// 'expired' (used, or too old) or 'signal' (it could not be checked; it stays in the address, so a reload tries again). Read from the address, because the
// library clears that and says PASSWORD_RECOVERY only once, before anything here is listening.
const ASK_KEY = 'fuel:newpass'; // who still has to choose one: the page may be closed first, and the link only works once, so the next open asks again
const askedOf = (uid) => { try { return localStorage.getItem(ASK_KEY) === uid; } catch { return false; } };
function askLater(uid) { try { if (uid) localStorage.setItem(ASK_KEY, uid); else localStorage.removeItem(ASK_KEY); } catch {} }
function resetLink() { const q = new URLSearchParams((globalThis.location?.hash || '').slice(1)); return q.get('error') ? 'expired' : q.get('type') === 'recovery' ? 'opening' : ''; }
const dropLink = () => history.replaceState(history.state, '', location.pathname + location.search);
const unreached = (error) => /Retryable/.test(error?.name || ''); // the library's word for no signal, or a server that is down

export async function initCloud() {
  if (cloud.enabled) setTimeout(() => { if (cloud.status === 'loading') { useSavedPlan(); set({}); } }, 3000); // a line that hangs: do not keep Premium shut while waiting for it
  if (!cloud.enabled) return;
  const link = resetLink(); if (link === 'expired') dropLink(); if (link) set({ recovery: link });
  try {
    const { createClient } = await library();
    cloud.client = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    const { error } = link === 'opening' ? await cloud.client.auth.initialize() : {}; // the library's own check of the link, already under way
    const { data } = await cloud.client.auth.getSession(); const uid = data.session?.user?.id;
    if (error) { if (!unreached(error)) dropLink(); cloud.recovery = unreached(error) ? 'signal' : 'expired'; }
    else if (uid && (link === 'opening' || askedOf(uid))) { askLater(uid); set({ user: data.session.user, recovery: 'choose' }); }
    await applySession(data.session);
    cloud.client.auth.onAuthStateChange((evt, session) => { if (evt === 'SIGNED_OUT') askLater(null); applySession(session); });
    set({ status: cloud.user ? 'signed-in' : 'signed-out' });
  } catch (e) { const c = cachedPlan(); if (c) { cloud.plan = c.plan; cloud.planExpires = c.expires || null; } if (link === 'opening' && !cloud.user) cloud.recovery = 'signal'; set({ status: 'error', error: e.message }); } // offline at start-up: a plan this phone already had still opens
}

async function applySession(session) {
  cloud.user = session?.user || null;
  if (cloud.user) await loadEntitlement(); else useSavedPlan();
  set({ status: cloud.user ? 'signed-in' : 'signed-out' });
}

// The sign-in library comes over the network. If it does not load at launch it is asked for again: when someone signs in, when the signal is back, when the
// app is brought back to the front, and every 20 seconds. An iPhone that got only some of its files does not fetch the others again until the app is
// reopened, so the second go is the one-file version.
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/', NO_ANSWER = 'No answer from FU£L. Check your signal and try again.';
let libAsk = null, opening = null;
function library() {
  return libAsk ||= import(`${LIB}+esm`).catch(() => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = `${LIB}dist/umd/supabase.js`; s.onload = () => ok(globalThis.supabase); s.onerror = () => { s.remove(); no(); }; document.head.append(s);
  })).catch(() => { libAsk = null; if (typeof window !== 'undefined') setTimeout(loadAgain, 20000); throw new Error(NO_ANSWER); });
}
function loadAgain() { if (cloud.status === 'error' && !cloud.client && !libAsk) initCloud(); }
if (typeof window !== 'undefined') window.addEventListener('online', loadAgain);
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadAgain(); });
// Signing in, making an account and "Forgot password": waits for the library, gives up after 20 seconds, and says "no signal" in plain words.
async function askAuth(go) {
  let t; const late = new Promise((_, no) => { t = setTimeout(() => no(new Error(NO_ANSWER)), 20000); });
  const asked = (async () => { await library(); if (!cloud.client) await (opening ||= initCloud().finally(() => { opening = null; })); return go(cloud.client.auth); })();
  try {
    const { data, error } = await Promise.race([asked, late]).catch((e) => { throw /fetch|network|load failed/i.test(e.message) ? new Error(NO_ANSWER) : e; });
    if (error) throw /Retryable/.test(error.name || '') || error.status >= 500 ? new Error(NO_ANSWER) : error;
    return data;
  } finally { clearTimeout(t); }
}

// Email + password. No confirmation email: "Confirm email" is off in the Supabase project, so sign-up logs you straight in.
export async function signIn(email, password) {
  await askAuth((auth) => auth.signInWithPassword({ email, password }));
}
export async function signUp(email, password) {
  const data = await askAuth((auth) => auth.signUp({ email, password })).catch(async (taken) => {
    if (!/already registered|already exists/i.test(taken.message)) throw taken;
    // It may be the account this form made a moment ago, with the answer lost on the way back. The right password signs in to it; any other is told as before.
    return askAuth((auth) => auth.signInWithPassword({ email, password })).catch((e) => { throw e.message === NO_ANSWER ? e : taken; });
  });
  if (!data.session) throw new Error('Account created but not signed in. Try signing in.');
}
export async function resetPassword(email) {
  await askAuth((auth) => auth.resetPasswordForEmail(email, { redirectTo: isNative() ? WEB_APP_URL : location.href.split('#')[0] }));
}
export async function redeemCode(code) {
  const { data, error } = await cloud.client.rpc('redeem_code', { p_code: code });
  await loadEntitlement();
  // The answer can get lost after the server has taken the code. Then the account has it, and a second go would say "used up": so look at the account before saying no.
  const has = cloud.plan && (cloud.planSource || '').toUpperCase() === `CODE:${code.trim().toUpperCase()}`;
  if (!data?.ok && !has) throw error && !/fetch|network|load failed/i.test(error.message || '') ? error : new Error(error ? 'No answer from FU£L. Check your signal, then try the code again.' : data?.error || 'Code not accepted');
  set({ status: 'signed-in' });
  return data?.ok ? data : { ok: true, plan: cloud.plan, expires_at: cloud.planExpires };
}
let lostPass = null; // sent, but the answer never came: if the next try is told "same password", the first one did work
export async function updatePassword(password) {
  let t; const late = new Promise((r) => { t = setTimeout(() => r({ error: { name: 'AuthRetryableFetchError' } }), 20000); });
  const { error } = await Promise.race([cloud.client.auth.updateUser({ password }), late]); clearTimeout(t);
  if (error && !(password === lostPass && /same|different/i.test(error.message || ''))) { if (unreached(error)) lostPass = password; throw error; }
  lostPass = null; askLater(null);
}
// Signs this phone out, and only this phone. It happens here and now: the server is told, but not waited for.
export async function signOut() {
  const key = `sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`; // where the library keeps the sign-in
  let token = null; try { token = JSON.parse(localStorage.getItem(key))?.access_token; } catch {}
  try { for (const k of [key, `${key}-user`, `${key}-code-verifier`]) localStorage.removeItem(k); } catch {}
  if (token) fetch(`${CONFIG.SUPABASE_URL}/auth/v1/logout?scope=local`, { method: 'POST', keepalive: true, headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } }).catch(() => {}); // keepalive: still sent if the page reloads next
  cloud.client?.auth.signOut({ scope: 'local' }).catch(() => {}); // the library's own tidying up, and any other tab
  cachePlan(null); cloud.user = null; cloud.plan = null; cloud.planExpires = null; cloud.recovery = false; set({ status: 'signed-out' });
}
// Deletes the account and everything saved to it on the server (supabase/hardening.sql: delete_my_account). The phone's own copy is cleared by the app.
export async function deleteAccount() {
  const ask = () => cloud.client.rpc('delete_my_account'), lost = (e) => /fetch|network|load failed/i.test(e?.message || '');
  let { data, error } = await ask(); if (lost(error)) { await new Promise((r) => setTimeout(r, 1500)); ({ data, error } = await ask()); } // the account may be gone and only the answer lost: asking again is safe, and says so
  if (lost(error)) error.noAnswer = true;
  if (error) { if (error.code === 'PGRST202' || /could not find the function/i.test(error.message || '')) error.notInstalled = true; throw error; } // hardening.sql has not been run on the server
  if (!data?.ok) throw new Error(data?.error || 'Could not delete the account');
  await signOut();
}

// A subscription is with Stripe or Apple, not with this account, so deleting the account does not stop the payments. What to say first, or '' when nothing carries on.
export function paymentsCarryOn({ planSource }, store = null) {
  const web = /^stripe:sub_/.test(planSource || ''), apple = store ? store.renews !== false : /^iap:/.test(planSource || '');
  return [web && 'Your website subscription does not stop with your account: the payments carry on until you cancel. If you have not cancelled yet, do that first on the website: Settings → Manage or cancel.',
    apple && 'Your subscription is with Apple, and Apple keeps charging until you cancel. If you have not cancelled yet, do that first: iPhone Settings → your name → Subscriptions.'].filter(Boolean).join(' ');
}

// This question can hang, on a line that died under it. Then it is asked again every 10 seconds, and the first answer counts, also a late one. It is not
// given up: without an answer, somebody who has paid would look as if they had not. Chrome holds back a second request for an address until the first
// one has ended, so while any are still out the next names the same three things in another order. Never more than six at once.
const FACTS = ['plan, expires_at, source', 'plan, source, expires_at', 'source, plan, expires_at', 'source, expires_at, plan', 'expires_at, plan, source', 'expires_at, source, plan']; let out = 0, looks = 0;
function askPlan(uid) { const q = cloud.client.from('entitlements').select(FACTS[out++ % 6]).eq('user_id', uid).maybeSingle(); return Promise.resolve(q).finally(() => { out--; }); }
async function loadEntitlement() {
  const uid = cloud.user.id, look = ++looks; let t; // only the newest look asks again
  const again = new Promise((r) => { t = setInterval(() => { if (look !== looks) clearInterval(t); else if (out < 6) askPlan(uid).then((a) => { if (!a.error) r(a); }, () => {}); }, 10000); });
  const { data, error } = await Promise.race([askPlan(uid), again]).finally(() => clearInterval(t));
  if (cloud.user?.id !== uid) return; // signed out while it was asking
  if (error) { const c = cachedPlan(uid); cloud.plan = c ? c.plan : null; cloud.planExpires = c ? c.expires || null : null; return; } // no signal, or the server is down: keep what this phone last knew
  cloud.plan = data && (!data.expires_at || new Date(data.expires_at) > new Date()) ? data.plan : null;
  cloud.planExpires = data?.expires_at || null; cloud.planSource = data?.source || ''; // 'stripe:…', 'iap:…', 'code:…': where to send someone who wants to cancel
  cachePlan(cloud.plan ? { uid, plan: cloud.plan, expires: cloud.planExpires, source: cloud.planSource } : null);
}

// The date to show for a plan: the end of what has been paid for. The payment webhook gives a website subscription a few days more than that (GRACE_DAYS in
// its lib.mjs), in case a renewal is late; that is for access, not something to promise. Null = no date to show: it never ends, or the renewal is due now.
const GRACE_DAYS = 3;
export function paidUntil({ planExpires, planSource }, now = Date.now()) {
  if (!planExpires) return null;
  const web = /^stripe:sub_/.test(planSource || cachedPlan()?.source || ''), d = new Date(Date.parse(planExpires) - (web ? GRACE_DAYS * 86400000 : 0));
  return web && d <= now ? null : d;
}

// Which code and source this account came with (first one wins; supabase/growth.sql). Quietly does nothing if growth.sql isn't in yet.
export async function setReferral(code, src, anon) {
  if (!cloud.user) return null;
  const { data, error } = await cloud.client.rpc('set_referral', { p_code: code || null, p_src: src || null, p_anon: anon || null });
  if (error) throw error; return data;
}
// Three mates planned a week with this phone's code: make it free for life on the account.
export async function claimMates(code, secret) {
  const { data, error } = await cloud.client.rpc('claim_mates', { p_code: code, p_secret: secret });
  if (error) throw error;
  if (data?.ok) { await loadEntitlement(); set({ status: 'signed-in' }); }
  return data;
}

// Access = signed in with an active plan. With no cloud configured, the app is open (that's how it runs on a dev machine).
export async function refreshAccess() { if (cloud.user) await loadEntitlement(); set({ status: cloud.user ? 'signed-in' : 'signed-out' }); }
export function hasAccess() { return !cloud.enabled || (!!cloud.plan && !(cloud.planExpires && new Date(cloud.planExpires) <= new Date())); }

// ---- state sync: one JSON document per user, the newest edit wins (data.updatedAt) ----
// Is someone signed in on this phone? True from the first moment, while cloud.user is only known once the library has loaded.
export function signedInHere() { try { return !!localStorage.getItem(`sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`); } catch { return false; } }
// The time of an edit: later than the copy it was made on, even when this phone's clock is behind.
export const stampAfter = (last, now = Date.now()) => { const t = Date.parse(last || ''); return new Date(t >= now ? t + 1 : now).toISOString(); };
export const ticksOf = (st) => Object.fromEntries(Object.entries(st?.weeks || {}).map(([m, w]) => [m, { ...w?.ticks }]));
// What was ticked or unticked in `from` since the two last agreed goes onto `onto`, whichever plan stays. Gives the weeks that changed, or null. had.first: nothing was noted yet, but what is unticked keeps its place as `false`, so a tick the other copy has no trace of was never sent. That place is passed on too: a third phone may not know yet that it was unticked.
export function addTicks(onto, from, had) { const any = new Set(); for (const [m, ticks] of Object.entries(from)) for (const [k, on] of Object.entries(ticks)) if (onto[m] && (!!on !== !!had.ticks[m]?.[k] || (had.first && had.at && !(k in (onto[m].ticks || {})))) && !!on !== !!onto[m].ticks?.[k]) { (onto[m].ticks ||= {})[k] = on; any.add(m); } else if (onto[m] && !on) (onto[m].ticks ||= {})[k] ??= false; return any.size ? [...any] : null; }
// What only says where this phone is or has been (the week on screen, tips seen, the count of opens, its code for mates) is not part of the plan: it is kept, and goes up with the next edit, but is not an edit.
export const planOf = ({ tab, search, planSearch, planFilter, pantrySearch, pantryRestOpen, ideasOpen, ideaTag, updatedAt, planEdit, owner, signedOutEdits, replaced, activeWeek, thisMon, nextMon, prevTab, meta, tips, seenVersion, pwSeen, refSent, trial, stepPlanned, buyStarted, pendingBuy, authMode, mate, times, by, pair, ...rest }) => rest;
// A copy in separate pieces: every own recipe, weigh-in, allergen, setting and week has a name and a short mark of what it says. Two marks are the same when it says the same, in whatever order it was written down: the database keeps its own.
const tidy = (v) => (Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, tidy(v[k])]).filter(([, x]) => x != null && !(x && typeof x === 'object' && !Object.keys(x).length))) : v);
const markOf = (v) => { const s = JSON.stringify(tidy(v)); if (!s || ['null', '{}', '[]'].includes(s)) return ''; let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i); return (h >>> 0).toString(36); };
const nameOf = (x) => String(x?.id ?? x?.date ?? x?.url ?? (x && typeof x === 'object' ? JSON.stringify(tidy(x)) : x)), hasMeals = (w) => Object.keys(w?.portions || {}).length > 0;
const FOODS = ['avoid', 'avoidText', 'allergens'], LISTS = ['customRecipes', 'customIngredients', 'weights', 'spendLog', 'checkins'], WHOLE = ['loan', 'streak'];
// Would `lose` lose something of a week that has meals in both copies? A meal, or, with the very same meals, which day they are on and the cook day.
export function drops(win, lose, from) {
  const same = (a, b) => markOf(a) === markOf(b); return Object.entries(lose.weeks || {}).some(([k, w]) => { const o = win.weeks?.[k]; if (k < from || !hasMeals(w) || !hasMeals(o)) return false;
    return same(o.portions, w.portions) ? !same([o.cookDay, o.days], [w.cookDay, w.days]) || !!(o.grid && w.grid && !same(o.grid, w.grid)) : Object.entries(w.portions).some(([id, n]) => o.portions[id] !== n); });
}
// What a week says, without what is only a tick, or what the app writes down by itself: the ticks and what they covered (bought), a finished shop, meals ticked off as cooked, the cupboard card put away, and the basics that came over from the week before (carried). A basic that came over and was then taken out is the person's own change.
const BESIDE = ['done', 'bought', 'cooked', 'cupChecked'];
const ownWeek = ({ ticks, done, bought, cooked, cupChecked, carried, pantry, ...w }) => { const p = pantry || {}, c = carried || {}; return { ...w, pantry: Object.fromEntries(Object.keys({ ...p, ...c }).filter((id) => p[id] === undefined || p[id] !== c[id]).map((id) => [id, p[id] ?? 'out'])) }; };
function pieces(st) {
  const out = {}, put = (box, id, v, list) => { const mark = box.length === 1 && box[0] === 'weeks' ? (hasMeals(v) ? '1' : '0') + markOf(ownWeek(v || {})) : markOf(v) || (id === 'kit' && Array.isArray(v) ? '0' : ''); if (mark) out[[...box, id].join('/')] = { box, id, v, list, mark }; }; // a week's mark begins with 0 when no meals are planned in it. Its ticks are counted one by one (addTicks). An empty kit is an answer: no kit at all
  for (const [k, v] of Object.entries(planOf(st))) if (Array.isArray(v)) for (const x of v) put([k], nameOf(x), x, true); else if (!v || typeof v !== 'object' || WHOLE.includes(k)) put([], k, v);
    else for (const [kk, vv] of Object.entries(v)) if (k === 'settings' && FOODS.includes(kk) && Array.isArray(vv)) for (const x of vv) put([k, kk], x, x, true); else put([k], kk, vv);
  for (const [m, w] of Object.entries(st.weeks || {})) for (const [id, on] of Object.entries(w?.cooked || {})) put(['weeks', m, 'cooked'], id, on); // after the weeks themselves
  return out;
}
export const marksOf = (st) => Object.fromEntries(Object.entries(pieces(st)).map(([p, x]) => [p, x.mark]));
// When each piece was last changed (st.times: what it says and since when, the 30 latest). It goes along with the plan, so that of two changes to the same thing the newer one can stay, whatever else was changed later.
export function timeIt(st) {
  const had = agreed(st.owner); if (!had) return; const old = st.times && typeof st.times === 'object' ? st.times : {}, t = Date.parse(st.updatedAt).toString(36), now = marksOf(st);
  for (const [p, m] of Object.entries(now)) if (m !== had.marks[p] && !String(old[p]).startsWith(`${m} `)) old[p] = `${m} ${t}`;
  st.times = Object.fromEntries(Object.entries(old).sort(([, a], [, b]) => (String(a).split(' ')[1] < String(b).split(' ')[1] ? 1 : -1)).slice(0, 30));
}
const since = (st, p, m) => { const [of, t] = String(st.times?.[p]).split(' '); return of === m && t || ''; };
function putPiece(st, { box, id, list }, v) {
  let to = st; box.forEach((k, i) => { to = to[k] ||= list && i === box.length - 1 ? [] : {}; });
  if (box.length === 1 && box[0] === 'weeks') { const is = to[id] || v; v = { ...v, ticks: { ...is.ticks } }; for (const k of BESIDE) if (is[k]) v[k] = is[k]; else delete v[k]; }
  if (!list) { if (v === undefined) delete to[id]; else to[id] = v; return; }
  const i = to.findIndex((x) => nameOf(x) === id); if (v === undefined) to.splice(i, 1); else if (i < 0) to.push(v); else to[i] = v;
}
// A tub from the freezer on a week without meals makes way when the other phone has planned that week: then it is back in the freezer.
function backInFreezer(st, gone, kept) { const tubs = (w) => (Array.isArray(w?.grid) ? w.grid : []).flatMap((d) => Object.values(d || {})).filter((c) => String(c).startsWith('tub:')).map((c) => c.slice(4)), left = tubs(kept); for (const id of tubs(gone)) { const i = left.indexOf(id); if (i >= 0) left.splice(i, 1); else { st.tubs = { ...st.tubs }; st.tubs[id] = (+st.tubs[id] || 0) + 1; } } }
// Two copies into one. `win` is the copy whose plan was changed last; what only `lose` has changed since the two last agreed (had.marks) goes onto it, taken away or added. Changed on both, the winner's stays and is noted in `lost`; but
// what one took away and the other changed is kept, and so is a planned week when the other copy's was never planned. mine: `win` is this phone's.
// had.foods: only foods to leave out come from `lose`.
// had.first: it is only known how this phone's copy stood at that moment, not what the account had. What has not been changed here since then is taken from the account if that is newer. Foods to leave out, and lists of separate things, are kept from both: nobody can tell added from taken away (`doubt`).
export function joinInto(win, lose, had, mine, newer) {
  const W = pieces(win), L = pieces(lose), lost = [], beat = [], weeks = [], home = [], all = (k) => [...(win[k] || []), ...(lose[k] || [])], recipes = all('customRecipes'), foods = all('customIngredients'), own = new Set(recipes.map((r) => r.id)); let doubt = false, took = false, ahead = false;
  for (const p of new Set([...Object.keys(W), ...Object.keys(L)])) {
    const at = L[p] || W[p], w = W[p]?.mark || '', l = L[p]?.mark || '', [here, there] = mine ? [w, l] : [l, w], week = at.box[0] === 'weeks' && at.box.length === 1, cooked = at.box[2] === 'cooked', idle = (m) => m[0] === '0', keep = cooked || LISTS.includes(at.box[0]) || (at.list && at.box[0] === 'settings') || (at.box[0] === 'library' && own.has(at.id));
    if (w === l || (had.lists && !keep) || (had.foods && !(at.list && at.box[0] === 'settings'))) continue; if (keep && !l) ahead = true;
    const log = at.box[0] === 'spendLog', byHand = (x) => !!x?.v?.source, sum = log && !(byHand(W[p]) && byHand(L[p])); // sum: made by the app when a shop is finished. What was written at the check-in goes before it, and before nothing at all
    if (log && byHand(W[p]) !== byHand(L[p])) { if (byHand(L[p])) { putPiece(win, at, L[p].v); took = true; } else ahead = true; continue; }
    if (cooked && !(W[`weeks/${at.box[1]}`] && L[`weeks/${at.box[1]}`])) continue; // a week only one copy has goes as a whole
    let b = had.marks[p] || '';
    if (had.first && here !== b) { if (!had.at) b = there; } // a new phone: what was changed here after signing in is the latest there is
    else if (had.first) { if ((keep && !(here && there)) || (week && idle(here) !== idle(there))) { b = ''; if (keep && !cooked && !sum && had.at && (newer ? here : there)) doubt = true; } else b = newer ? here : there; }
    if (week && !(w && l)) b = ''; else if (week && idle(w) !== idle(l) && (!b || idle(b))) { const [x, y] = idle(w) ? [W, L] : [L, W]; if (!had.first && x[p].mark !== b) home.push([x[p].v, y[p].v]); b = x[p].mark; } // no phone takes a week away: the old ones go by the date
    const quiet = cooked || sum || p === 'streak', later = w && l && w !== b && l !== b && since(win, p, w) && since(lose, p, l) > since(win, p, w); // quiet: ticks, and what the app works out by itself, are no clash. later: both changed it, and the change in `lose` is the newer one
    if (l === b) continue;
    if (w && w !== b && !later) { if (l && !quiet && !(week && idle(l))) lost.push(p); continue; } if (later && !quiet && !(week && idle(w))) beat.push(p);
    putPiece(win, at, L[p]?.v); if (win.times) delete win.times[p]; if (l && since(lose, p, l)) (win.times ||= {})[p] = lose.times[p]; if (week) weeks.push(at.id); if (w || !(week && idle(l))) took = true; // an empty week made ready on a Monday is no change
  }
  for (const [gone, kept] of home) backInFreezer(win, gone, kept);
  const back = (k, from, used) => { for (const x of from) if (used.has(x.id) && !(win[k] || []).some((y) => y.id === x.id)) { (win[k] ||= []).push(x); took = true; } }; // a recipe still planned, or a food still in a recipe, was not really taken away
  if (!had.foods) { back('customRecipes', recipes, new Set(Object.values(win.weeks || {}).flatMap((w) => [...Object.keys(w.portions || {}), ...Object.keys(w.snacks || {})]))); back('customIngredients', foods, new Set((win.customRecipes || []).flatMap((r) => (r.ingredients || []).map((i) => i.id)))); }
  if (!had.foods && win.streak && +lose.streak?.best > (+win.streak.best || 0)) { win.streak = { ...win.streak, best: +lose.streak.best }; took = true; }
  if (win.weights) win.weights = win.weights.sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-60);
  return { lost, beat, weeks, doubt: doubt && !had.foods, took, ahead }; // lost: changes in `lose` that a newer one took the place of; beat: the same for changes in `win`. ahead: the winner has separate things the other copy lacks
}
let sendFor = null, asking = 0, common, noted = null; // sendFor: nothing goes up until this account has been read and it is settled which plan stays
export const maySend = () => !!cloud.user && sendFor === cloud.user.id;
export function startSending(uid) { sendFor = uid; if (uid && common?.guest) { const { guest, ...c } = common; note(c); } } // from here on the plan is this account's
// What this phone and the account last had in common: that version's time, what each piece said and what was ticked in it. sent: the last uploads that got no answer, in case one did arrive. Kept over a restart.
export function agreed(uid = cloud.user?.id) { if (!common) { noted = null; freshNote(); } return common?.marks && Array.isArray(common.sent) && common.uid === uid ? common : null; }
// FU£L can be open in two tabs, and both use the one note. noted: what this tab last read or wrote of it, so that a phone that has no room for it does not go back to an older one.
export function freshNote() { try { const s = localStorage.getItem('fuel:common'); if (s !== noted) { common = JSON.parse(s); noted = s; } } catch {} }
const word = () => Math.random().toString(36).slice(2, 10);
function note(c) { common = { ...c, me: (c.uid === common?.uid && common?.me) || word() }; try { const s = JSON.stringify(common); localStorage.setItem('fuel:common', s); noted = s; } catch {} } // me: this phone, a word that says nothing about it
// The plan and this note are two writes, and the app can be closed in between, or there is room for only one of them. So both carry the same word (pair), and the note before it is kept until the plan is stored too (pairUp, stored). At the next start the note that goes with the plan on the phone is used.
function renew(c) { const { was, ...old } = common || {}; note({ ...c, pair: word(), was: was || (old.marks ? old : undefined) }); }
export const pairUp = () => { agreed(); return common?.pair; };
export function stored() { if (common?.was) { const { was, ...c } = common; note(c); } }
const asNow = (st) => ({ ticks: ticksOf(st), marks: marksOf(st) });
const has = (by, x) => Array.isArray(by) && by.includes(`${common.me}.${x?.id}`);
export function agree(at, st, by) { const sent = (agreed()?.sent || []).filter((x) => !has(by, x)); renew({ uid: cloud.user?.id, at, by, ...asNow(st), sent }); } // an upload that hangs can still arrive after this
export function owing() { note({ ...common, more: true }); } // this phone has changes to the plan, not only ticks, that the account has not got yet
// Every upload has a word of its own, and the account's copy carries the last one from each phone (by: "phone.upload"). So an upload that did arrive, while its answer was lost, is recognised in whatever the other phone has made of it since: that is then what the two had in common.
export function basis(theirs) { const had = agreed(), up = had?.sent.find((x) => has(theirs.by, x)); return up ? { ...had, at: up.at, ticks: up.ticks, marks: up.marks, first: false, more: false } : had; }
export const asItStands = (st, uid = st.owner, at = st.updatedAt || '') => ({ uid, at, ...asNow(st), sent: [], first: true }); // where nothing was noted: how this phone's own copy stands now
// A phone that has never noted it (just updated from v110 or older), or whose plan is older than the note or does not belong to it: how its own copy stands now is the best guess. Stored at once, so that what is changed before the first good read still counts as a change after a restart. A phone that has been cleared has nothing in common with any account.
export function firstNote(st) {
  try {
    if (!st.owner) { for (const k of ['fuel:common', 'fuel:active', 'fuel:aside']) localStorage.removeItem(k); return; }
    common = JSON.parse(localStorage.getItem('fuel:common')); const was = common?.was; if (common?.pair === st.pair) stored(); else if (was?.marks && was.pair === st.pair) note(was); else common = null;
    if (!common || (common.uid === st.owner && (st.updatedAt || '') < (common.at || ''))) renew(asItStands(st));
  } catch {}
}
// A new phone, just signed in: it has nothing in common with the account yet (at: ''). How it stands now is noted, so that what is added before the account has loaded is known to be the latest there is, also after a restart. guest: the plan was made here without an account (true: with a planned week; otherwise when it was last changed), until an account has taken it.
export function newHere(st, uid, guest) { st.owner = uid; renew({ ...asItStands(st, uid, ''), guest }); }
// Changed while signed in, before the account has taken it: now it can belong to the person who signed in as much as to whoever made it. The next account to sign in is asked ('mixed').
export function guestChanged(uid) { const c = agreed(uid); if (c?.guest && c.guest !== 'mixed') note({ ...c, guest: 'mixed' }); }
// An answer older than what this phone last saw there. With no signal the website's offline copy hands out old answers, but a phone with a slow clock, on a version up to v110, can really have written one.
// So the server itself is asked, with an update that changes nothing: those are never kept or answered from the phone.
async function stillThere(uid, row) { const { data, error } = await cloud.client.from('user_state').update({ updated_at: row.updated_at }).eq('user_id', uid).eq('data->>updatedAt', row.data.updatedAt).select('user_id').then((r) => r, (e) => ({ error: e })); return !error && !!data?.length; }
// The account's copy; null = nothing saved there; false = it could not be read, which is not the same.
// "Nothing there" is also what the server says to somebody it does not know. The library asks like that when the sign-in has run out and cannot be renewed, and the offline copy can still have such an answer from the first day. So it is only believed from a request with a sign-in, it never makes this phone forget what it knew,
// and what goes up next is a new row (pushState): the server itself refuses that when there is one already, or when it does not know who is asking.
export async function pullState() {
  if (!cloud.user || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
  const uid = cloud.user.id, had = agreed(), was = had?.at; asking++;
  const { data, error } = await cloud.client.from('user_state').select('user_id, data, updated_at').eq('user_id', uid).abortSignal(AbortSignal.timeout?.(30000)).maybeSingle().then((r) => r, (e) => ({ error: e })), old = data?.user_id === uid && had && data.data?.updatedAt < was && !(await stillThere(uid, data)), as = !data && !error && (await cloud.client.auth?.getSession?.()); asking--;
  if (cloud.user?.id !== uid) return false; // no longer wanted: dropped
  if (error || old || (data && data.user_id !== uid) || (as && as.data?.session?.user?.id !== uid)) { if (error) set({ error: error.message }); return false; }
  cloud.lastSync = new Date().toISOString(); // “synced 12:35” in Settings: also when there was nothing to send
  if (agreed()?.at === was) { none = data ? null : uid; bare = !!data && !data.data?.updatedAt; return data; } return false; // an upload got through while this was on its way: the answer may be older than that
}
let pushTimer = null, unsent = false, none = null, bare = false, odd = 0, missed = null, // none: this account was read and has nothing yet. bare: it has a row, but without a plan or its time in it. odd: how often in a row a conditional upload got a 400. missed: the version that was not there any more
  lookAgain = () => {}, sending = null, started = 0;
const busy = () => sending && Date.now() - started < 30000; // one upload at a time, or the second would be turned down for not knowing about the first. One that hangs is not waited for
export function onUnsent(fn) { lookAgain = fn; } // an upload that failed is not simply sent again: the other phone may have been at it by then, so the account is read first
export function pushStateSoon(getState) {
  if (!cloud.user) { sendFor = null; return; } // changed while signed out: after signing in the account is read, and asked about, before anything goes up
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => (asking || busy() ? pushStateSoon(getState) : pushState(getState())), 1500); // while the account is being asked, or an upload is on its way, the next one waits: it then carries everything changed since
}
export async function pushState(state) {
  const who = cloud.user?.id; if (busy()) await Promise.race([sending, new Promise((ok) => setTimeout(ok, 30000))]);
  if (!cloud.user || !cloud.client || cloud.user.id !== who || !state.settings?.onboarded) return; // signed out, or someone else signed in, while it waited; or not set up yet: a blank phone never writes over the account
  if (!maySend() || (typeof navigator !== 'undefined' && navigator.onLine === false)) { unsent = true; return; } // not read yet, or no signal: it is saved on the phone and goes up later
  const uid = cloud.user.id, had = agreed(), at = state.updatedAt, sent = { at, ...asNow(state) }, id = word(), over = had?.at && none !== uid && !bare; // over: only written if the account still has the version this phone knows about. Without one, only if there is nothing at all
  if (had?.at && at === had.at && over) { unsent = false; cloud.tries = 0; return; } // the account has this one
  if (had) note({ ...had, sent: [...had.sent.slice(-2), { id, ...sent }] }); const by = had && [...(Array.isArray(had.by) ? had.by : []).filter((x) => !String(x).startsWith(`${had.me}.`)), `${had.me}.${id}`].slice(-8);
  const row = { data: { ...state, by }, updated_at: new Date().toISOString() }, t = cloud.client.from('user_state'), sure = bare || (over && odd > 1); // sure: nothing there to lose, or a 400 twice, with a good read in between. Then the server really cannot read the condition, and the plan goes up as before
  started = Date.now(); const mine = sending = (sure ? t.upsert({ user_id: uid, ...row }) : over ? t.update(row).eq('user_id', uid).eq('data->>updatedAt', had.at).select('user_id') : t.insert({ user_id: uid, ...row })).then((r) => r, (e) => ({ error: e })), { data, error, status } = await mine; if (sending === mine) sending = null;
  if (!cloud.user || cloud.user.id !== uid) return; // signed out, or someone else signed in, while it was sending
  if (over && !sure && status === 400 && !/^2/.test(error?.code)) { if (++odd > 1) return pushState(state); } else odd = 0; // (405 is a database that takes no writes for the moment, and a code that starts with a 2 is a plan the database itself refuses: that is not about the condition)
  if (over ? !sure && !error && !data?.length : error?.code === '23505') { // the other phone was first, or there is something in the account after all: nothing was written, look again. Never written without looking: an old answer, or one to somebody the server does not know, looks the same. Twice for the same version: not at once
    const again = missed === (had?.at || ''); missed = had?.at || ''; none = null; unsent = true; sendFor = null; lookAgain(again ? undefined : 0); return; }
  if (!error) { unsent = false; none = missed = null; bare = false; cloud.tries = 0; const { first, more, ...was } = common || {}; note({ ...was, uid, by, ...sent, sent: [] }); set({ lastSync: new Date().toISOString(), error: null, status: 'signed-in' }); return; }
  const nobody = status === 401 || status === 403, soon = !status || status >= 500 || odd || [401, 403, 408, 429].includes(status); // no signal, a sign-in that could not be renewed, or a server in trouble or too busy: tried again in a moment
  unsent = true; if (!nobody && !/fetch|network|load failed/i.test(error.message || '')) set({ status: 'error', error: error.code === '23503' ? 'this account has been deleted, on another phone or on the website' : error.message }); // 23503: there is no such person any more
  if (soon) { sendFor = null; lookAgain(); }
}
// "Used today", for the owner's page: one small write a day, now that an open that changes nothing no longer sends the plan.
export async function noteActive() {
  if (!cloud.user) return; const day = `${cloud.user.id} ${new Date().toDateString()}`;
  try { if (localStorage.getItem('fuel:active') === day) return; const { error } = await cloud.client.from('user_state').update({ updated_at: new Date().toISOString() }).eq('user_id', cloud.user.id); if (!error) localStorage.setItem('fuel:active', day); } catch {}
}
// Back in signal: read what could not be read, send what could not be sent.
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === 'fuel:common') freshNote(); }); // another tab on this phone has been in touch with the account: its note is the newer one
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (cloud.user && (unsent || !maySend())) { cloud.tries = 0; sendFor = null; lookAgain(0); } });
