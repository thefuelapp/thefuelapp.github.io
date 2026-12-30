// Accounts, sync and entitlements on Supabase. Everything here is optional: if CONFIG is empty, cloud.enabled is false.
import { CONFIG } from './config.js';
import { isNative, WEB_APP_URL } from './native.js';

export const cloud = { enabled: !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY), client: null, user: null, plan: null, planExpires: null, status: 'off', lastSync: null, error: null, recovery: false, early: false };

// The last plan the server confirmed for this phone. A paid plan must still open with no signal (in a shop) or when the server cannot be
// reached, so the answer is kept here and only cleared when the server says there is no plan, or on sign-out.
const PLAN_KEY = 'fuel:plan';
function cachedPlan(uid) {
  try { const c = JSON.parse(localStorage.getItem(PLAN_KEY) || 'null'); if (!c || !c.plan || c.uid !== uid) return null; if (c.expires && !(new Date(c.expires) > new Date())) return null; return c; } catch { return null; }
}
function cachePlan(c) { try { if (c) localStorage.setItem(PLAN_KEY, JSON.stringify({ ...c, at: Date.now() })); else localStorage.removeItem(PLAN_KEY); } catch {} if (!c) noteSent(); }

// Whose sign-in is saved on this phone, read from where the Supabase library keeps it (initCloud tells it to use this name, which is also the
// one it picks by itself). There before the library has loaded; the library deletes it on sign-out and when the server refuses the sign-in,
// and keeps it when there was simply no answer. If an update of the library ever stores it in another shape, everyone just waits for the server.
const SESSION_KEY = `sb-${CONFIG.SUPABASE_URL.split('//').pop().split('.')[0]}-auth-token`;
function savedUid() { try { const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); return (s?.refresh_token && s.user?.id) || null; } catch { return null; } }
// The version of the plan the account was last sent from this phone, and whose account. If the account still holds that one, nothing else has
// changed it, and this phone's copy is the same plan plus whatever was changed here since.
const SENT_KEY = 'fuel:synced';
function noteSent(uid, version) { try { if (!uid || !version) throw 0; localStorage.setItem(SENT_KEY, `${uid} ${version}`); } catch { try { localStorage.removeItem(SENT_KEY); } catch {} } } // cannot be kept (a full phone): no note at all rather than an old one
function isLastSent(remote) { try { return !!remote?.data?.updatedAt && localStorage.getItem(SENT_KEY) === `${cloud.user?.id} ${remote.data.updatedAt}`; } catch { return false; } }
// Someone who has paid gets straight in on the last answer this phone had, if the sign-in, the plan and the meals on the phone (owner) are all
// the same person's, the server confirmed the plan in the last 10 days (a week, and a few days over for someone who only plans on Sundays), and
// the copy on the phone (its date, version) is not older than the one it sent. The server is still asked every time, and the door comes down if
// it says no. Anything missing or odd: they wait for the server, as before.
// cloud.early stays on until the account's copy has been read: until then what is changed is kept on this phone and nothing is sent.
export function openFromPhone(owner, version) {
  try {
    const uid = savedUid(), c = uid && uid === owner ? cachedPlan(uid) : null, [who, sent] = (localStorage.getItem(SENT_KEY) || '').split(' ');
    if (!c || !(Math.abs(Date.now() - c.at) < 10 * 86400000) || who !== uid || !(version >= sent)) return false;
    cloud.plan = c.plan; cloud.planExpires = c.expires || null; return cloud.early = true;
  } catch { return false; }
}
Object.assign(cloud, { openFromPhone, isLastSent }); // app.js calls them through cloud: a phone that gets the new app.js with the cloud.js before this one still starts, and waits as before

let onChange = () => {};
export function onCloudChange(fn) { onChange = fn; }
function set(patch) { Object.assign(cloud, patch); onChange(cloud); }

export async function initCloud() {
  if (!cloud.enabled) return;
  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm');
    cloud.client = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: SESSION_KEY } });
    const { data } = await cloud.client.auth.getSession();
    await applySession(data.session);
    cloud.client.auth.onAuthStateChange((evt, session) => { if (evt === 'PASSWORD_RECOVERY') cloud.recovery = true; applySession(session); }); // a reset link signs you in: the app then asks for the new password
    set({ status: cloud.user ? 'signed-in' : 'signed-out' });
  } catch (e) { const c = cachedPlan(savedUid()); if (c) { cloud.plan = c.plan; cloud.planExpires = c.expires || null; } set({ status: 'error', error: e.message }); } // offline at start-up: a plan this phone already had still opens
}

async function applySession(session) {
  cloud.user = session?.user || null;
  if (cloud.user) await loadEntitlement();
  else if (!savedUid()) { cloud.plan = null; cloud.planExpires = null; cloud.early = false; noteSent(); } // signed out. Still saved means it only could not be renewed (no signal): the library tries again, and what was open stays open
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
export async function signOut() { try { await cloud.client.auth.signOut(); } catch {} cachePlan(null); try { localStorage.removeItem(STORE_KEY); } catch {} cloud.user = null; cloud.plan = null; cloud.planExpires = null; cloud.recovery = false; cloud.early = false; set({ status: 'signed-out' }); }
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

// ---- state sync: one JSON document per user, last write wins by updated_at ----
export async function pullState() {
  if (!cloud.user) return null;
  const { data, error } = await cloud.client.from('user_state').select('data, updated_at').eq('user_id', cloud.user.id).maybeSingle();
  if (error) { set({ error: error.message }); return false; } // not read, which is not the same as nothing there (null)
  return data;
}
let pushTimer = null, lastGet = null, unsent = false;
export function pushStateSoon(getState) {
  lastGet = getState;
  if (!cloud.user || cloud.early) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => pushState(getState()), 1500);
}
export async function pushState(state) {
  if (!cloud.user || !cloud.client) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { unsent = true; return; } // no signal: it is saved on the phone and goes up when the signal is back
  const uid = cloud.user.id;
  const { error } = await cloud.client.from('user_state').upsert({ user_id: uid, data: state, updated_at: new Date().toISOString() });
  if (!cloud.user || cloud.user.id !== uid) return; // signed out, or someone else signed in, while it was sending
  if (error) { unsent = true; if (/fetch|network|load failed/i.test(error.message || '')) return; set({ status: 'error', error: error.message }); } else { unsent = false; noteSent(uid, state.updatedAt); set({ lastSync: new Date().toISOString(), error: null, status: 'signed-in' }); }
}
// Back in signal: send what could not be sent.
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (unsent && lastGet && cloud.user) pushState(lastGet()); });
