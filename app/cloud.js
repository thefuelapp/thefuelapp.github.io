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
export async function signOut() { try { await cloud.client.auth.signOut(); } catch {} cachePlan(null); try { for (const k of [STORE_KEY, 'fuel:active', 'fuel:common']) localStorage.removeItem(k); } catch {} common = null; cloud.user = null; cloud.plan = null; cloud.planExpires = null; cloud.recovery = false; set({ status: 'signed-out' }); }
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
// Is someone signed in on this phone? True from the first moment, while cloud.user is only known once the library has loaded.
export function signedInHere() { try { return !!localStorage.getItem(`sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`); } catch { return false; } }
let sendFor = null, asking = 0, common; // sendFor: nothing goes up until this account has been read and it is settled which plan stays
export const ticksOf = (st) => Object.fromEntries(Object.entries(st?.weeks || {}).map(([m, w]) => [m, { ...w?.ticks }]));
// What was ticked or unticked in `from` since the two last agreed goes onto `onto`, whichever plan stays. Returns the weeks that changed.
// null is not an answer: the week was cleared, and that goes with the plan it was cleared for.
// had.tried: the ticks last sent. They may have arrived with only the answer lost, so what differs from either is this phone's own (own), and only what differs from both is the other phone's.
export function addTicks(onto, from, had, own = false) {
  const weeks = new Set(), tried = had.tried || had.ticks;
  for (const [m, ticks] of Object.entries(from)) for (const [k, on] of Object.entries(ticks)) {
    if (on === null) continue; const a = !!on !== !!had.ticks[m]?.[k], b = !!on !== !!tried[m]?.[k];
    if (onto[m] && (own ? a || b : a && b) && !!on !== !!onto[m].ticks?.[k]) { (onto[m].ticks ||= {})[k] = on; weeks.add(m); }
  }
  return [...weeks];
}
// A copy a page of v103 last saved: [the version it started from, its own time]. That page went on from what it had, whatever the account had by then, and left the time of the plan's last change as it was. The mark stays on what the same
// device saves after its update, until the account's copy has been taken in: only then does its plan count as made with the newest one known.
export const fromOf = (st) => (st?.stamp === st?.updatedAt ? (Array.isArray(st?.from) ? st.from : undefined) : [st.stamp || '', st.updatedAt]);
// What this phone and the account last had in common: that version's time, its mark of v103 (fromOf), when its plan was changed, the plan's fingerprint and what was ticked in it (and the versions sent since, in case one arrived and only the answer was lost). Kept over a restart.
export function agreed() { try { common ||= JSON.parse(localStorage.getItem('fuel:common')); } catch {} return common?.ticks && Array.isArray(common.sent) && common.uid === cloud.user?.id ? common : null; }
function note(c) { common = c; try { localStorage.setItem('fuel:common', JSON.stringify(c)); } catch {} }
export function agree(at, ticks, copy) { const had = agreed(); if (had && !had.first && at && had.at === at) return; note({ uid: cloud.user?.id, at, ticks, sent: [], from: fromOf(copy), plan: copy?.planEdit || at, is: copy ? print(copy) : null }); } // still the same version: what was sent since may yet arrive
let print = () => null; export function onPrint(fn) { print = fn; } // the plan's fingerprint (app.js): tells a copy that was only saved again from one that was changed
export function firstNote(c) { try { if (c.uid && !localStorage.getItem('fuel:common')) note(c); } catch {} } // the first time this version runs: stored at once, so that what changes before the account can be read still counts as a change after a restart
export const maySend = () => !!cloud.user && sendFor === cloud.user.id;
export function startSending(uid) { sendFor = uid; }
// A sign-in lasts an hour. When it has run out and cannot be renewed just now, the library still sends the request, as nobody, and the server's answer to nobody is an empty one, not an error. So it is checked first (read from the phone; nothing is sent while it is still good).
const signedIn = async (uid) => { try { return (await cloud.client.auth.getSession()).data?.session?.user?.id === uid; } catch { return false; } };
// The account's copy; null = nothing saved there; false = it could not be read, which is not the same.
export async function pullState() {
  if (!cloud.user || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false; const uid = cloud.user.id, was = agreed()?.at;
  asking++; const { data, error } = !(await signedIn(uid)) ? { error: {} } : await cloud.client.from('user_state').select('user_id, data, updated_at').eq('user_id', uid).abortSignal(AbortSignal.timeout?.(30000)).maybeSingle().then((r) => r, (e) => ({ error: e })); asking--;
  if (error || (data && data.user_id !== uid)) { if (error?.message) set({ error: error.message }); return false; }
  if (agreed()?.at !== was) return false; // an upload got through while this was on its way: the answer may be older than that
  empty = !data; return data;
}
let pushTimer = null, lastGet = null, unsent = false, empty = false, missed = null, misses = 0, lookAgain = () => {}, sending = null, since = 0;
const busy = () => sending && Date.now() - since < 30000; // one upload at a time, or the second would be turned down for not knowing about the first. One that hangs is not waited for.
export function onUnsent(fn) { lookAgain = fn; } // an upload that failed is not simply sent again: the other phone may have been at it by then, so the account is read first
export function pushStateSoon(getState) {
  lastGet = getState;
  if (!cloud.user) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => (asking || busy() ? pushStateSoon(getState) : pushState(getState())), 1500); // while the account is being asked, or an upload is on its way, the next one waits: it then carries everything changed since
}
export async function pushState(state) {
  const who = cloud.user?.id; if (busy()) await Promise.race([sending, new Promise((ok) => setTimeout(ok, 30000))]);
  if (!cloud.user || cloud.user.id !== who || !cloud.client) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { unsent = true; return; } // no signal: it is saved on the phone and goes up when the signal is back
  const uid = cloud.user.id;
  if (!maySend()) { unsent = true; lookAgain('edit'); return; }
  const had = agreed(), at = state.updatedAt, ticks = ticksOf(state); if (had?.at && at === had.at && !empty) { unsent = false; return; } // the account has this one
  if (had) note({ ...had, sent: [...new Set([...had.sent, state.planEdit || at, at])].slice(-40), tried: ticks });
  // over: only written if the account still has the version this phone knows about. If it was turned down three times and the account was read in between and still had that version, the condition does not work there: as before.
  const row = { data: state, updated_at: new Date().toISOString() }, t = cloud.client.from('user_state'), first = empty, over = !first && had?.at && !(missed === had.at && misses > 2);
  const send = async () => (!(await signedIn(uid)) ? { out: true } : first ? t.insert({ user_id: uid, ...row }) : over ? t.update(row).eq('user_id', uid).eq('data->>updatedAt', had.at).select('user_id') : t.upsert({ user_id: uid, ...row }));
  since = Date.now(); const mine = sending = send().catch((e) => ({ error: e })); const { data, error, status, out } = await mine; if (sending === mine) sending = null;
  if (!cloud.user || cloud.user.id !== uid) return; // signed out, or someone else signed in, while it was sending
  const again = (ms) => { unsent = true; sendFor = null; lookAgain(ms); };
  if (out) return again();
  if (first && error?.code === '23505') { empty = false; return again(); } // the account was not empty after all: nothing was written, look again
  if (over && (error ? status === 400 : !data?.length)) { misses = missed === had.at ? misses + 1 : 1; missed = had.at; return again(0); } // the other phone was first: nothing was written, look again
  if (error) { unsent = true; if (!status || status >= 500 || status === 408 || status === 429) again(); if (status) set({ status: 'error', error: error.message }); } else { unsent = empty = false; misses = 0; agree(at, ticks, state); set({ lastSync: new Date().toISOString(), error: null, status: 'signed-in' }); }
}
// "Used today", for the owner's page: one 40-byte write a day, now that an open that changes nothing no longer sends the plan.
export async function noteActive() {
  if (!cloud.user) return; const day = `${cloud.user.id} ${new Date().toDateString()}`;
  try { if (localStorage.getItem('fuel:active') === day || !(await signedIn(cloud.user.id))) return; const { error } = await cloud.client.from('user_state').update({ updated_at: new Date().toISOString() }).eq('user_id', cloud.user.id); if (!error) localStorage.setItem('fuel:active', day); } catch {}
}
// Back in signal: send what could not be sent.
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (cloud.user && (unsent || !maySend())) { sendFor = null; lookAgain(0); } });
