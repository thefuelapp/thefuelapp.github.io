// Accounts, sync and entitlements on Supabase. Everything here is optional: if CONFIG is empty, cloud.enabled is false.
import { CONFIG } from './config.js';
import { isNative, WEB_APP_URL } from './native.js';

export const cloud = { enabled: !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY), client: null, user: null, plan: null, planExpires: null, planSource: '', status: 'off', lastSync: null, error: null, recovery: false };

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
  const { data, error } = await cloud.client.rpc('delete_my_account');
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
// What was ticked or unticked in `from` since the two last agreed goes onto `onto`, whichever plan stays. Gives the weeks that changed, or null.
export function addTicks(onto, from, had) { const any = new Set(); for (const [m, ticks] of Object.entries(from)) for (const [k, on] of Object.entries(ticks)) if (onto[m] && !!on !== !!had.ticks[m]?.[k] && !!on !== !!onto[m].ticks?.[k]) { (onto[m].ticks ||= {})[k] = on; any.add(m); } return any.size ? [...any] : null; }
// Signing in on a phone that has been set up, to an account with no meals planned: there is no choice to make, so both are kept. The phone's answers stay, and
// everything only the account has comes with them: own recipes and foods, spending, check-ins, weigh-ins. Foods to leave out count from both.
export function bringOver(theirs, mine) {
  const id = (x) => x?.id ?? x?.date ?? x?.url ?? x, both = (t, m) => [...(m || []), ...(t || []).filter((x) => !(m || []).some((y) => id(y) === id(x)))], out = { ...theirs, ...mine };
  for (const [k, v] of Object.entries(theirs)) if (Array.isArray(v)) out[k] = both(v, mine[k]); else if (v && typeof v === 'object' && k !== 'weeks') out[k] = { ...v, ...mine[k] };
  out.weeks = { ...mine.weeks }; for (const [k, w] of Object.entries(theirs.weeks || {})) if (!Object.keys(mine.weeks?.[k]?.portions || {}).length) out.weeks[k] = w;
  out.updatedAt = out.planEdit = stampAfter(theirs.updatedAt); return bothAvoid(out, theirs);
}
// What somebody does not eat (ticked, typed, allergens) counts from both copies, whichever plan stays: a food must never come back because the other copy was taken.
// The same copy comes back when there is nothing to add, so that it does not look like an edit.
export function bothAvoid(st, other) {
  const list = (x, k) => (Array.isArray(x?.settings?.[k]) ? x.settings[k] : []), add = ['avoid', 'avoidText', 'allergens'].map((k) => [k, list(other, k).filter((x) => !list(st, k).includes(x))]).filter(([, more]) => more.length);
  return add.length ? { ...st, settings: { ...st.settings, ...Object.fromEntries(add.map(([k, more]) => [k, [...list(st, k), ...more]])) } } : st;
}
let sendFor = null, asking = 0, common; // sendFor: nothing goes up until this account has been read and it is settled which plan stays
export const maySend = () => !!cloud.user && sendFor === cloud.user.id;
export function startSending(uid) { sendFor = uid; }
// What this phone and the account last had in common: that version's time and what was ticked in it (and the versions sent since, in case one arrived and only the answer was lost). Kept over a restart.
export function agreed() { try { common ||= JSON.parse(localStorage.getItem('fuel:common')); } catch {} return common && common.uid === cloud.user?.id ? common : null; }
function note(c) { common = c; try { localStorage.setItem('fuel:common', JSON.stringify(c)); } catch {} }
export function agree(at, ticks) { note({ uid: cloud.user?.id, at, ticks, sent: [] }); }
// A phone that has never noted it (just updated from v110 or older): how its own copy stands now is the best guess. Stored at once, so that what is changed before the first good read still counts as a change after a restart. A phone that has been cleared has nothing in common with any account.
export function firstNote(st) { try { if (!st.owner) for (const k of ['fuel:common', 'fuel:active', 'fuel:aside']) localStorage.removeItem(k); else if (!localStorage.getItem('fuel:common')) note({ uid: st.owner, at: st.updatedAt || '', ticks: ticksOf(st), sent: [], first: true }); } catch {} }
// An answer older than what this phone last saw there. With no signal the website's offline copy hands out old answers, but a phone with a slow clock, on a version up to v110, can really have written one.
// So the server itself is asked, with an update that changes nothing: those are never kept or answered from the phone.
async function stillThere(uid, row) { const { data, error, status } = await cloud.client.from('user_state').update({ updated_at: row.updated_at }).eq('user_id', uid).eq('data->>updatedAt', row.data.updatedAt).select('user_id').then((r) => r, (e) => ({ error: e })); return error ? status >= 400 && status < 500 : !!data?.length; }
// Someone else signs in on this phone, and the plan on it has changes its own account has not got: they are put aside, out of sight, until that account is back here.
const asides = () => { try { return JSON.parse(localStorage.getItem('fuel:aside')) || {}; } catch { return {}; } };
export function putAside(st) { agreed(); if (!st.settings?.onboarded || (common?.uid === st.owner && !common.first && common.at === st.updatedAt)) return false; try { localStorage.setItem('fuel:aside', JSON.stringify({ ...asides(), [st.owner]: st })); return true; } catch { return false; } }
export function takeAside(uid) { const { [uid]: st, ...rest } = asides(); if (st) try { if (Object.keys(rest).length) localStorage.setItem('fuel:aside', JSON.stringify(rest)); else localStorage.removeItem('fuel:aside'); } catch {} return st; }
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
  const uid = cloud.user.id, had = agreed(), at = state.updatedAt, ticks = ticksOf(state);
  if (had?.at && at === had.at) { unsent = false; return; } // the account has this one
  if (had) note({ ...had, sent: [...had.sent, at].slice(-20) });
  const row = { data: state, updated_at: new Date().toISOString() }, t = cloud.client.from('user_state'), over = had?.at && !plain && had.at !== missed; // over: only written if the account still has the version this phone knows about
  since = Date.now(); const mine = sending = (over ? t.update(row).eq('user_id', uid).eq('data->>updatedAt', had.at).select('user_id') : t.upsert({ user_id: uid, ...row })).then((r) => r, (e) => ({ error: e })), { data, error, status } = await mine; if (sending === mine) sending = null;
  if (!cloud.user || cloud.user.id !== uid) return; // signed out, or someone else signed in, while it was sending
  if (over && error && status >= 400 && status < 500 && status !== 401) { plain = true; return pushState(state); } // a server that does not take the condition: as before
  if (over && !error && !data?.length) { missed = had.at; unsent = true; sendFor = null; lookAgain(0); return; } // the other phone was first: nothing was written, look again. (If the account still has that version, the condition does not work there: as before)
  if (!error) { unsent = false; agree(at, ticks); set({ lastSync: new Date().toISOString(), error: null, status: 'signed-in' }); return; }
  unsent = true; if (!/fetch|network|load failed/i.test(error.message || '')) set({ status: 'error', error: error.message });
  if (!status || status >= 500) { sendFor = null; lookAgain(); } // no signal, or a server in trouble: tried again in a moment
}
// "Used today", for the owner's page: one small write a day, now that an open that changes nothing no longer sends the plan.
export async function noteActive() {
  if (!cloud.user) return; const day = `${cloud.user.id} ${new Date().toDateString()}`;
  try { if (localStorage.getItem('fuel:active') === day) return; const { error } = await cloud.client.from('user_state').update({ updated_at: new Date().toISOString() }).eq('user_id', cloud.user.id); if (!error) localStorage.setItem('fuel:active', day); } catch {}
}
// Back in signal: read what could not be read, send what could not be sent.
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (cloud.user && (unsent || !maySend())) { sendFor = null; lookAgain(0); } });
