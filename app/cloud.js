// Accounts, sync and entitlements on Supabase. Everything here is optional: if CONFIG is empty, cloud.enabled is false.
import { CONFIG } from './config.js';
import { isNative, WEB_APP_URL } from './native.js';

export const cloud = { enabled: !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY), client: null, user: null, plan: null, planExpires: null, status: 'off', lastSync: null, error: null, recovery: false };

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
export async function signOut() { try { await cloud.client.auth.signOut(); } catch {} cachePlan(null); try { for (const k of [STORE_KEY, SENT_KEY, ACTIVE_KEY]) localStorage.removeItem(k); } catch {} note = null; cloud.user = null; cloud.plan = null; cloud.planExpires = null; cloud.recovery = false; set({ status: 'signed-out' }); }
// Deletes the account and everything saved to it on the server (supabase/hardening.sql: delete_my_account). The phone's own copy is cleared by the app.
export async function deleteAccount() {
  const { data, error } = await cloud.client.rpc('delete_my_account');
  if (error) { if (error.code === 'PGRST202' || /could not find the function/i.test(error.message || '')) error.notInstalled = true; throw error; } // hardening.sql has not been run on the server
  if (!data?.ok) throw new Error(data?.error || 'Could not delete the account');
  await signOut();
}

async function loadEntitlement() {
  const uid = cloud.user.id;
  const { data, error } = await cloud.client.from('entitlements').select('plan, expires_at').eq('user_id', uid).maybeSingle();
  if (error) { const c = cachedPlan(uid); cloud.plan = c ? c.plan : null; cloud.planExpires = c ? c.expires || null : null; return; } // no signal, or the server is down: keep what this phone last knew
  cloud.plan = data && (!data.expires_at || new Date(data.expires_at) > new Date()) ? data.plan : null;
  cloud.planExpires = data?.expires_at || null;
  if (!cloud.plan && storeBought(uid)) { cloud.plan = 'lifetime'; cloud.planExpires = null; } // bought in the iPhone app; the server row is on its way (see noteStorePurchase)
  cachePlan(cloud.plan ? { uid, plan: cloud.plan, expires: cloud.planExpires } : null);
}

// The iPhone app: Apple has confirmed (through RevenueCat) that this account owns the lifetime purchase. The row in `entitlements` is
// written by the server when RevenueCat's webhook arrives (supabase/functions/revenuecat-webhook), which can be seconds behind the
// payment sheet. Until then this note keeps the app open; iap.js clears it if Apple later says the purchase is gone (a refund).
const STORE_KEY = 'fuel:iap';
function storeBought(uid) { try { return !!uid && localStorage.getItem(STORE_KEY) === uid; } catch { return false; } }
export function noteStorePurchase(active) {
  if (!cloud.user) return;
  const uid = cloud.user.id, had = storeBought(uid);
  try { if (active) localStorage.setItem(STORE_KEY, uid); else localStorage.removeItem(STORE_KEY); } catch {}
  if (active && !cloud.plan) { cloud.plan = 'lifetime'; cloud.planExpires = null; cachePlan({ uid, plan: 'lifetime', expires: null }); set({ status: 'signed-in' }); }
  else if (!active && had) refreshAccess(); // ask the server again: a code or a web purchase may still open it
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
// The rules that keep an older copy from replacing a newer one:
//  - Only an edit moves updatedAt on. Opening the app, a new week starting or taking the account's copy does not.
//  - Nothing is sent until this account's copy has been read (maySend), and a read that failed is not "nothing saved".
//  - One question or upload at a time, in order, each with a time limit. After a gap (a lost line, a phone that slept) the account is read again before anything goes up.
//  - An upload only replaces the version this phone's copy was made from. If the account has another by then, nothing is written: it is read, and the app settles the two first.

// An edit is stamped later than the copy it was made on, even when this phone's clock is behind the one that made that copy.
export function stampAfter(last, now = Date.now()) { const t = Date.parse(last || ''); return new Date(t >= now ? t + 1 : now).toISOString(); }
export const isNewer = (theirs, mine) => !!theirs && (!mine || Date.parse(theirs) > Date.parse(mine));
// Is someone signed in on this phone? True from the first moment, while cloud.user is only known once the library has loaded.
export function signedInHere() { try { return !!localStorage.getItem(`sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`); } catch { return false; } }

// Which plan wins when both phones changed something: the one whose plan was changed last (planEdit; a tick on the shopping list is not a change to the plan).
// before: how this phone's plan stood when it last looked, for changes made in the first moments, before the account had answered.
export const planAt = (st) => st?.planEdit || st?.updatedAt;
export const theirsWins = (theirs, mine, before = planAt(mine)) => isNewer(planAt(theirs), before) || !isNewer(planAt(mine), planAt(theirs));
// Ticks count from both phones, whichever plan wins: what was ticked or unticked in the one (from) since they last agreed goes onto the other (onto). True if that changed anything.
export function keepTicks(agreed, onto, from) {
  let any = false;
  if (agreed) for (const [m, w] of Object.entries(onto || {})) for (const [k, on] of Object.entries(from?.[m]?.ticks || {})) if (!!on !== !!agreed[m]?.[k] && !!on !== !!w.ticks?.[k]) { (w.ticks ||= {})[k] = !!on; any = true; }
  return any;
}

const SENT_KEY = 'fuel:sent'; // { uid, at, ticks }: the account's version this phone's copy was made from (the last one it took or sent), and what was ticked in it. Kept over a restart, so an open with nothing new brings nothing down and sends nothing up.
let note = null; // the same in memory: it belongs to the copy this page holds, whatever another tab or a full phone does to the saved one
function agreed(uid = cloud.user?.id) { try { note ||= JSON.parse(localStorage.getItem(SENT_KEY) || 'null'); } catch {} return note?.uid === uid ? note : null; }
const sentAt = (uid) => agreed(uid)?.at || null;
export const agreedTicks = () => agreed()?.ticks;
const gist = (st) => ({ at: st?.updatedAt || null, ticks: Object.fromEntries(Object.entries(st?.weeks || {}).map(([m, w]) => [m, { ...w?.ticks }])) });
function noteSent(uid, g) { note = { uid, ...g }; try { localStorage.setItem(SENT_KEY, JSON.stringify(note)); } catch {} }
export function builtOn(data) { if (cloud.user) noteSent(cloud.user.id, gist(data)); } // the app has taken this version, or has seen it and keeps its own

let sendFor = null, lost = 0, tried = [], noFilter = false, line = Promise.resolve(), takeNewer = () => {};
export const maySend = () => !!cloud.user && sendFor === cloud.user.id;
export function startSending(uid) { sendFor = uid; } // null when signed out: the next sign-in, the same person's too, starts with a read
export function onNewerCopy(fn) { takeNewer = fn; } // the account turned out to have something this phone has not seen. The app settles it and says so with builtOn(), or leaves it for later
const inTurn = (job) => { const p = line.then(job); line = p.catch(() => {}); return p; };
// The answer, or an error once the time is up: a line that has gone dead must not hold up the next try.
function timed(ms, ask) {
  const stop = new AbortController(); let t;
  return Promise.race([ask(stop.signal), new Promise((ok) => { t = setTimeout(() => { stop.abort(); ok({ error: { message: 'network: no answer' }, status: 0 }); }, ms); })])
    .catch((e) => ({ error: e, status: 0 })).finally(() => clearTimeout(t));
}
// The account's copy; null = nothing there, or still the version this phone knows about, which then does not come down again; false = it could not be read.
// mine: the version on this phone, or nothing to be sure of getting the whole copy. A phone that is behind what it knows about (it could not store it) gets the whole copy too.
async function read(uid, mine) {
  const at = sentAt(uid), has = !mine || isNewer(at, mine) ? null : at, known = noFilter ? null : has;
  const ask = (not) => timed(60000, (signal) => { const q = cloud.client.from('user_state').select('data, updated_at').eq('user_id', uid); return (not ? q.neq('data->>updatedAt', not) : q).abortSignal(signal).maybeSingle(); });
  let r = await ask(known);
  if (known && r.error && r.status >= 400 && r.status < 500) { r = await ask(null); noFilter = !r.error; } // a server that does not take the filter: bring the whole copy down, as before
  if (!cloud.user || cloud.user.id !== uid) return false;
  if (r.error) { lost ||= 1; set({ error: r.error.message }); return false; }
  if (!r.data && !known) noteSent(uid, gist()); // nothing there
  return has && r.data?.data?.updatedAt === has ? null : r.data;
}
// `use` gets the answer before anything else may be asked or sent.
export function pullState(mine, use = (r) => r) { return inTurn(async () => (cloud.user ? use(await read(cloud.user.id, mine)) : false)); }

let pushTimer = null, due = 0, lastGet = null;
export function pushStateSoon(getState, ms = 1500) {
  lastGet = getState;
  if (!cloud.user) return;
  clearTimeout(pushTimer); due = Date.now() + ms;
  pushTimer = setTimeout(() => { if (Date.now() - due > 3000) lost ||= 1; pushState(); }, ms); // much later than asked: the phone slept in between
}
// Sends this phone's copy if the account does not have it yet. Edits made while one is going up go in the next one.
export function pushState() { clearTimeout(pushTimer); return inTurn(() => send()); }
async function send(tries = 3, looked = false) {
  const uid = cloud.user?.id, state = lastGet?.(), at = sentAt(uid);
  if (!cloud.client || !maySend() || !state?.updatedAt || state.updatedAt === at) return; // nothing new
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { lost ||= 1; return; } // no signal: it is saved on the phone and goes up when the signal is back
  if (!tries) return again();
  if (!looked && (lost || noFilter || isNewer(at, state.updatedAt))) return (await look(uid, state.updatedAt)) && send(tries, true);
  const row = { data: state, updated_at: new Date().toISOString() }, over = at && !noFilter, sent = gist(state);
  const { data, error, status } = await timed(20000 + JSON.stringify(state).length / 5, (signal) => { const t = cloud.client.from('user_state'); return (over ? t.update(row).eq('user_id', uid).eq('data->>updatedAt', at).select('user_id') : t.upsert({ user_id: uid, ...row })).abortSignal(signal); }); // 20 s, and longer for a big account: enough for 40 kbit/s
  if (!cloud.user || cloud.user.id !== uid) return; // signed out, or someone else signed in, while it was sending
  if (!error && over && !data?.length) return (await look(uid)) && send(tries - 1, true); // the account has another version by now, and nothing was written
  if (!error) { lost = 0; tried = []; noteSent(uid, sent); set({ lastSync: new Date().toISOString(), error: null, status: 'signed-in' }); return; }
  const later = !status || status >= 500 || [401, 408, 429].includes(status);
  if (over && !later) { noFilter = true; return send(tries - 1); } // a server that does not take the filter: look first, then send
  if (later) { tried.push(state.updatedAt); again(); } else { noFilter = false; lost ||= 1; } // anything else would be refused again: it waits for the next edit
  if (/fetch|network|load failed|abort/i.test(error.message || '')) return;
  set({ status: 'error', error: error.message });
}
// Has the account changed since this phone last saw it? True once this phone's copy takes that into account and may go up.
async function look(uid, mine) {
  const theirs = await read(uid, mine); if (!maySend()) return false; if (theirs === false) { again(); return false; }
  if (!theirs) return true;
  if (tried.includes(theirs.data?.updatedAt)) builtOn(theirs.data); else takeNewer(theirs); // its own upload had arrived after all: only the answer was lost
  if (sentAt(uid) === (theirs.data?.updatedAt || null)) return true;
  again(); return false; // the app is busy (a sheet is open): in a moment
}
function again() { lost++; pushStateSoon(lastGet, Math.min(60000, 2000 * 2 ** lost)); }
// Back in signal: send what could not be sent.
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (lost && lastGet && cloud.user) pushState(); });
// "Used today", for the owner's page: one 40-byte write a day, so an open that changes nothing does not have to send the whole copy to count.
const ACTIVE_KEY = 'fuel:active';
export async function noteActive() {
  if (!cloud.user) return; const k = ACTIVE_KEY, day = `${cloud.user.id} ${new Date().toDateString()}`;
  try { if (localStorage.getItem(k) === day) return; const { error } = await cloud.client.from('user_state').update({ updated_at: new Date().toISOString() }).eq('user_id', cloud.user.id); if (!error) localStorage.setItem(k, day); } catch {}
}
