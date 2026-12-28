// Accounts, sync and entitlements on Supabase. Everything here is optional: if CONFIG is empty, cloud.enabled is false.
import { CONFIG } from './config.js';
import { isNative, WEB_APP_URL } from './native.js';

export const cloud = { enabled: !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY), client: null, user: null, plan: null, planExpires: null, planSource: '', status: 'off', lastSync: null, error: null, recovery: false, tries: 0 }; // tries: how often in a row the account could not be read or written

// The last plan the server confirmed for this phone. A paid plan must still open with no signal (in a shop) or when the server cannot be
// reached, so the answer is kept here and only cleared when the server says there is no plan, or on sign-out.
const PLAN_KEY = 'fuel:plan';
function cachedPlan(uid) {
  try { const c = JSON.parse(localStorage.getItem(PLAN_KEY) || 'null'); if (!c || !c.plan || (uid && c.uid !== uid)) return null; if (c.expires && new Date(c.expires) <= new Date()) return null; return c; } catch { return null; }
}
function cachePlan(c) { try { if (c) localStorage.setItem(PLAN_KEY, JSON.stringify(c)); else localStorage.removeItem(PLAN_KEY); } catch {} }

let onChange = () => {};
export function onCloudChange(fn) { onChange = fn; }
function set(patch) { Object.assign(cloud, patch); onChange(cloud); }

export async function initCloud() {
  if (!cloud.enabled) return;
  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm');
    cloud.client = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    const { data } = await cloud.client.auth.getSession();
    await applySession(data.session);
    cloud.client.auth.onAuthStateChange((evt, session) => { if (evt === 'PASSWORD_RECOVERY') cloud.recovery = true; applySession(session); }); // a reset link signs you in: the app then asks for the new password
    set({ status: cloud.user ? 'signed-in' : 'signed-out' });
  } catch (e) { const c = cachedPlan(); if (c) { cloud.plan = c.plan; cloud.planExpires = c.expires || null; } set({ status: 'error', error: e.message }); } // offline at start-up: a plan this phone already had still opens
}

async function applySession(session) {
  cloud.user = session?.user || null;
  if (cloud.user) await loadEntitlement(); else { cloud.plan = null; cloud.planExpires = null; }
  set({ status: cloud.user ? 'signed-in' : 'signed-out' });
}

// Email + password. No confirmation email: "Confirm email" is off in the Supabase project, so sign-up logs you straight in.
export async function signIn(email, password) {
  const { error } = await cloud.client.auth.signInWithPassword({ email, password });
  if (error) throw error;
}
export async function signUp(email, password) {
  const { data, error } = await cloud.client.auth.signUp({ email, password });
  if (error) throw error;
  if (!data.session) throw new Error('Account created but not signed in. Try signing in.');
}
export async function resetPassword(email) {
  const { error } = await cloud.client.auth.resetPasswordForEmail(email, { redirectTo: isNative() ? WEB_APP_URL : location.href.split('#')[0] });
  if (error) throw error;
}
export async function redeemCode(code) {
  const { data, error } = await cloud.client.rpc('redeem_code', { p_code: code });
  if (error) throw error;
  if (!data?.ok) throw new Error(data?.error || 'Code not accepted');
  await loadEntitlement(); set({ status: 'signed-in' });
  return data;
}
export async function updatePassword(password) {
  const { error } = await cloud.client.auth.updateUser({ password });
  if (error) throw error;
}
export async function signOut() { try { await cloud.client.auth.signOut(); } catch {} cachePlan(null); cloud.user = null; cloud.plan = null; cloud.planExpires = null; cloud.recovery = false; set({ status: 'signed-out' }); }
// Deletes the account and everything saved to it on the server (supabase/hardening.sql: delete_my_account). The phone's own copy is cleared by the app.
export async function deleteAccount() {
  const ask = () => cloud.client.rpc('delete_my_account'), lost = (e) => /fetch|network|load failed/i.test(e?.message || '');
  let { data, error } = await ask(); if (lost(error)) { await new Promise((r) => setTimeout(r, 1500)); ({ data, error } = await ask()); } // the account may be gone and only the answer lost: asking again is safe, and says so
  if (lost(error)) error.noAnswer = true;
  if (error) { if (error.code === 'PGRST202' || /could not find the function/i.test(error.message || '')) error.notInstalled = true; throw error; } // hardening.sql has not been run on the server
  if (!data?.ok) throw new Error(data?.error || 'Could not delete the account');
  await signOut();
}

async function loadEntitlement() {
  const uid = cloud.user.id;
  const { data, error } = await cloud.client.from('entitlements').select('plan, expires_at, source').eq('user_id', uid).maybeSingle();
  if (error) { const c = cachedPlan(uid); cloud.plan = c ? c.plan : null; cloud.planExpires = c ? c.expires || null : null; return; } // no signal, or the server is down: keep what this phone last knew
  cloud.plan = data && (!data.expires_at || new Date(data.expires_at) > new Date()) ? data.plan : null;
  cloud.planExpires = data?.expires_at || null; cloud.planSource = data?.source || ''; // 'stripe:…', 'iap:…', 'code:…': where to send someone who wants to cancel
  cachePlan(cloud.plan ? { uid, plan: cloud.plan, expires: cloud.planExpires } : null);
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
export function hasAccess() { return !cloud.enabled || !!cloud.plan; }

// ---- state sync: one JSON document per user, the newest edit wins (data.updatedAt) ----
// Is someone signed in on this phone? True from the first moment, while cloud.user is only known once the library has loaded.
export function signedInHere() { try { return !!localStorage.getItem(`sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`); } catch { return false; } }
// The time of an edit: later than the copy it was made on, even when this phone's clock is behind.
export const stampAfter = (last, now = Date.now()) => { const t = Date.parse(last || ''); return new Date(t >= now ? t + 1 : now).toISOString(); };
export const ticksOf = (st) => Object.fromEntries(Object.entries(st?.weeks || {}).map(([m, w]) => [m, { ...w?.ticks }]));
// What was ticked or unticked in `from` since the two last agreed goes onto `onto`, whichever plan stays. Gives the weeks that changed, or null. had.first: nothing was noted yet, but what is unticked keeps its place as `false`, so a tick the other copy has no trace of was never sent.
export function addTicks(onto, from, had) { const any = new Set(); for (const [m, ticks] of Object.entries(from)) for (const [k, on] of Object.entries(ticks)) if (onto[m] && (!!on !== !!had.ticks[m]?.[k] || (had.first && had.at && !(k in (onto[m].ticks || {})))) && !!on !== !!onto[m].ticks?.[k]) { (onto[m].ticks ||= {})[k] = on; any.add(m); } return any.size ? [...any] : null; }
// What only says where this phone is or has been (the week on screen, tips seen, the count of opens, its code for mates) is not part of the plan: it is kept, and goes up with the next edit, but is not an edit.
export const planOf = ({ tab, search, planSearch, planFilter, pantrySearch, pantryRestOpen, ideasOpen, ideaTag, updatedAt, planEdit, owner, signedOutEdits, replaced, activeWeek, thisMon, nextMon, prevTab, meta, tips, seenVersion, pwSeen, refSent, trial, stepPlanned, buyStarted, pendingBuy, authMode, mate, ...rest }) => rest;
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
  const out = {}, put = (box, id, v, list) => { const mark = box.length === 1 && box[0] === 'weeks' ? (hasMeals(v) ? '1' : '0') + markOf(ownWeek(v || {})) : markOf(v); if (mark) out[[...box, id].join('/')] = { box, id, v, list, mark }; }; // a week's mark begins with 0 when no meals are planned in it. Its ticks are counted one by one (addTicks)
  for (const [k, v] of Object.entries(planOf(st))) if (Array.isArray(v)) for (const x of v) put([k], nameOf(x), x, true); else if (!v || typeof v !== 'object' || WHOLE.includes(k)) put([], k, v);
    else for (const [kk, vv] of Object.entries(v)) if (k === 'settings' && FOODS.includes(kk) && Array.isArray(vv)) for (const x of vv) put([k, kk], x, x, true); else put([k], kk, vv);
  for (const [m, w] of Object.entries(st.weeks || {})) for (const [id, on] of Object.entries(w?.cooked || {})) put(['weeks', m, 'cooked'], id, on); // after the weeks themselves
  return out;
}
export const marksOf = (st) => Object.fromEntries(Object.entries(pieces(st)).map(([p, x]) => [p, x.mark]));
function putPiece(st, { box, id, list }, v) {
  let to = st; box.forEach((k, i) => { to = to[k] ||= list && i === box.length - 1 ? [] : {}; });
  if (box.length === 1 && box[0] === 'weeks') { const is = to[id] || v; v = { ...v, ticks: { ...is.ticks } }; for (const k of BESIDE) if (is[k]) v[k] = is[k]; else delete v[k]; }
  if (!list) { if (v === undefined) delete to[id]; else to[id] = v; return; }
  const i = to.findIndex((x) => nameOf(x) === id); if (v === undefined) to.splice(i, 1); else if (i < 0) to.push(v); else to[i] = v;
}
// Two copies into one. `win` is the copy whose plan was changed last; what only `lose` has changed since the two last agreed (had.marks) goes onto it, taken away or added. Changed on both, the winner's stays and is noted in `lost`; but
// what one took away and the other changed is kept, and so is a planned week when the other copy's was never planned. mine: `win` is this phone's.
// had.first: it is only known how this phone's copy stood at that moment, not what the account had. What has not been changed here since then is taken from the account if that is newer. Foods to leave out, and lists of separate things, are kept from both: nobody can tell added from taken away (`doubt`).
export function joinInto(win, lose, had, mine, newer) {
  const W = pieces(win), L = pieces(lose), lost = [], weeks = [], all = (k) => [...(win[k] || []), ...(lose[k] || [])], recipes = all('customRecipes'), foods = all('customIngredients'), own = new Set(recipes.map((r) => r.id)); let doubt = false, took = false, ahead = false;
  for (const p of new Set([...Object.keys(W), ...Object.keys(L)])) {
    const at = L[p] || W[p], w = W[p]?.mark || '', l = L[p]?.mark || '', [here, there] = mine ? [w, l] : [l, w], week = at.box[0] === 'weeks' && at.box.length === 1, cooked = at.box[2] === 'cooked', idle = (m) => m[0] === '0', keep = cooked || LISTS.includes(at.box[0]) || (at.list && at.box[0] === 'settings') || (at.box[0] === 'library' && own.has(at.id));
    if (w === l || (had.lists && !keep)) continue; if (keep && !l) ahead = true;
    const log = at.box[0] === 'spendLog', byHand = (x) => !!x?.v?.source, sum = log && !(byHand(W[p]) && byHand(L[p])); // sum: made by the app when a shop is finished. What was written at the check-in goes before it, and before nothing at all
    if (log && byHand(W[p]) !== byHand(L[p])) { if (byHand(L[p])) { putPiece(win, at, L[p].v); took = true; } else ahead = true; continue; }
    if (cooked && !(W[`weeks/${at.box[1]}`] && L[`weeks/${at.box[1]}`])) continue; // a week only one copy has goes as a whole
    let b = had.marks[p] || '';
    if (had.first && here !== b) { if (!had.at) b = there; } // a new phone: what was changed here after signing in is the latest there is
    else if (had.first) { if ((keep && !(here && there)) || (week && idle(here) !== idle(there))) { b = ''; if (keep && !cooked && !sum && had.at && (newer ? here : there)) doubt = true; } else b = newer ? here : there; }
    if (week && !(w && l)) b = ''; else if (week && idle(w) !== idle(l) && (!b || idle(b))) b = idle(w) ? w : l; // no phone takes a week away: the old ones go by the date
    if (l === b) continue;
    if (w && w !== b) { if (l && !(week && idle(l)) && !cooked && !sum && p !== 'streak') lost.push(p); continue; } // ticks, and what the app works out by itself, are no clash
    putPiece(win, at, L[p]?.v); if (week) weeks.push(at.id); if (w || !(week && idle(l))) took = true; // an empty week made ready on a Monday is no change
  }
  const back = (k, from, used) => { for (const x of from) if (used.has(x.id) && !(win[k] || []).some((y) => y.id === x.id)) { (win[k] ||= []).push(x); took = true; } }; // a recipe still planned, or a food still in a recipe, was not really taken away
  back('customRecipes', recipes, new Set(Object.values(win.weeks || {}).flatMap((w) => [...Object.keys(w.portions || {}), ...Object.keys(w.snacks || {})]))); back('customIngredients', foods, new Set((win.customRecipes || []).flatMap((r) => (r.ingredients || []).map((i) => i.id))));
  if (win.streak && +lose.streak?.best > (+win.streak.best || 0)) { win.streak = { ...win.streak, best: +lose.streak.best }; took = true; }
  if (win.weights) win.weights = win.weights.sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-60);
  return { lost, weeks, doubt, took, ahead }; // ahead: the winner has separate things the other copy lacks
}
let sendFor = null, asking = 0, common; // sendFor: nothing goes up until this account has been read and it is settled which plan stays
export const maySend = () => !!cloud.user && sendFor === cloud.user.id;
export function startSending(uid) { sendFor = uid; }
// What this phone and the account last had in common: that version's time and what was ticked in it (and the versions sent since, in case one arrived and only the answer was lost). Kept over a restart.
export function agreed(uid = cloud.user?.id) { try { common ||= JSON.parse(localStorage.getItem('fuel:common')); } catch {} return common?.marks && common.sent && common.uid === uid ? common : null; }
function note(c) { common = c; try { localStorage.setItem('fuel:common', JSON.stringify(c)); } catch {} }
const asNow = (st) => ({ ticks: ticksOf(st), marks: marksOf(st) });
export function agree(at, st) { note({ uid: cloud.user?.id, at, ...asNow(st), sent: [] }); }
export function owing() { note({ ...common, more: true }); } // this phone has changes to the plan, not only ticks, that the account has not got yet
export const asItStands = (st, uid = st.owner, at = st.updatedAt || '') => ({ uid, at, ...asNow(st), sent: [], first: true }); // where nothing was noted: how this phone's own copy stands now
// A phone that has never noted it (just updated from v110 or older): how its own copy stands now is the best guess. Stored at once, so that what is changed before the first good read still counts as a change after a restart. A phone that has been cleared has nothing in common with any account.
export function firstNote(st) { try { if (!st.owner) for (const k of ['fuel:common', 'fuel:active']) localStorage.removeItem(k); else if (!localStorage.getItem('fuel:common')) note(asItStands(st)); } catch {} }
// A new phone, just signed in: it has nothing in common with the account yet (at: ''). How it stands now is noted, so that what is added before the account has loaded is known to be the latest there is, also after a restart.
export function newHere(st, uid) { st.owner = uid; note(asItStands(st, uid, '')); }
// An answer older than what this phone last saw there. With no signal the website's offline copy hands out old answers, but a phone with a slow clock, on a version up to v110, can really have written one.
// So the server itself is asked, with an update that changes nothing: those are never kept or answered from the phone.
async function stillThere(uid, row) { const { data, error, status } = await cloud.client.from('user_state').update({ updated_at: row.updated_at }).eq('user_id', uid).eq('data->>updatedAt', row.data.updatedAt).select('user_id').then((r) => r, (e) => ({ error: e })); return error ? status >= 400 && status < 500 : !!data?.length; }
// The account's copy; null = nothing saved there; false = it could not be read, which is not the same.
export async function pullState() {
  if (!cloud.user || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
  const uid = cloud.user.id, had = agreed(), was = had?.at; asking++;
  const { data, error } = await cloud.client.from('user_state').select('user_id, data, updated_at').eq('user_id', uid).abortSignal(AbortSignal.timeout?.(30000)).maybeSingle().then((r) => r, (e) => ({ error: e })), old = data?.user_id === uid && had && data.data?.updatedAt < was && !(await stillThere(uid, data)); asking--;
  if (error || old || (data && data.user_id !== uid)) { if (error) set({ error: error.message }); return false; }
  cloud.lastSync = new Date().toISOString(); // “synced 12:35” in Settings: also when there was nothing to send
  return agreed()?.at === was ? data : false; // an upload got through while this was on its way: the answer may be older than that
}
let pushTimer = null, unsent = false, plain = false, missed = null, lookAgain = () => {}, sending = null, since = 0;
const busy = () => sending && Date.now() - since < 30000; // one upload at a time, or the second would be turned down for not knowing about the first. One that hangs is not waited for
export function onUnsent(fn) { lookAgain = fn; } // an upload that failed is not simply sent again: the other phone may have been at it by then, so the account is read first
export function pushStateSoon(getState) {
  if (!cloud.user) { sendFor = null; return; } // changed while signed out: after signing in the account is read, and asked about, before anything goes up
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => (asking || busy() ? pushStateSoon(getState) : pushState(getState())), 1500); // while the account is being asked, or an upload is on its way, the next one waits: it then carries everything changed since
}
export async function pushState(state) {
  const who = cloud.user?.id; if (busy()) await Promise.race([sending, new Promise((ok) => setTimeout(ok, 30000))]);
  if (!cloud.user || !cloud.client || cloud.user.id !== who) return; // signed out, or someone else signed in, while it waited
  if (!maySend() || (typeof navigator !== 'undefined' && navigator.onLine === false)) { unsent = true; return; } // not read yet, or no signal: it is saved on the phone and goes up later
  const uid = cloud.user.id, had = agreed(), at = state.updatedAt, sent = asNow(state);
  if (had?.at && at === had.at) { unsent = false; cloud.tries = 0; return; } // the account has this one
  if (had) note({ ...had, sent: [...had.sent, at].slice(-20) });
  const row = { data: state, updated_at: new Date().toISOString() }, t = cloud.client.from('user_state'), over = had?.at && !plain && had.at !== missed; // over: only written if the account still has the version this phone knows about
  since = Date.now(); const mine = sending = (over ? t.update(row).eq('user_id', uid).eq('data->>updatedAt', had.at).select('user_id') : t.upsert({ user_id: uid, ...row })).then((r) => r, (e) => ({ error: e })), { data, error, status } = await mine; if (sending === mine) sending = null;
  if (!cloud.user || cloud.user.id !== uid) return; // signed out, or someone else signed in, while it was sending
  if (over && error && status === 400) { plain = true; return pushState(state); } // a server that cannot read the condition says 400: as before. (405 is a database that takes no writes for the moment)
  if (over && !error && !data?.length) { missed = had.at; unsent = true; sendFor = null; lookAgain(0); return; } // the other phone was first: nothing was written, look again. (If the account still has that version, the condition does not work there: as before)
  if (!error) { unsent = false; cloud.tries = 0; note({ uid, at, ...sent, sent: [] }); set({ lastSync: new Date().toISOString(), error: null, status: 'signed-in' }); return; }
  unsent = true; plain = false; if (!/fetch|network|load failed/i.test(error.message || '')) set({ status: 'error', error: error.code === '23503' ? 'this account has been deleted, on another phone or on the website' : error.message }); // 23503: there is no such person any more
  if (!status || status >= 500 || status === 408 || status === 429) { sendFor = null; lookAgain(); } // no signal, or a server in trouble or too busy: tried again in a moment
}
// "Used today", for the owner's page: one small write a day, now that an open that changes nothing no longer sends the plan.
export async function noteActive() {
  if (!cloud.user) return; const day = `${cloud.user.id} ${new Date().toDateString()}`;
  try { if (localStorage.getItem('fuel:active') === day) return; const { error } = await cloud.client.from('user_state').update({ updated_at: new Date().toISOString() }).eq('user_id', cloud.user.id); if (!error) localStorage.setItem('fuel:active', day); } catch {}
}
// Back in signal: read what could not be read, send what could not be sent.
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (cloud.user && (unsent || !maySend())) { cloud.tries = 0; sendFor = null; lookAgain(0); } });
