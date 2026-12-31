// Lock-In (v109): a feed of weeks, streaks and budgets, and the January Challenge (supabase/community.sql). Until that file has been run nothing here is ever shown.
// Everything other people typed reaches the page through esc(). What is on screen lives in memory only: none of it is saved to the phone or to the account's plan.
import { inTime } from './share-plan.js';
export const GUIDELINES = 1; // bump when community-guidelines.html changes in a way people must agree to again
export const REASONS = [['offensive', 'Offensive or sexual'], ['harassment', 'Bullying or harassment'], ['spam', 'Spam or advertising'], ['other', 'Something else']];
export const CHALLENGE = { id: 'jan-2027', starts: '2027-01-01', ends: '2027-01-31', weeks: ['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25'] }; // the Mondays whose week touches January
const DAY = 86400000, days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const PAGE = 20, MAX = 200, gbp = (n) => `£${(+n || 0).toFixed(2)}`, plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** before | on | final (the table stays up for 7 days) | over */
export function phase(today, c = CHALLENGE) { return today < c.starts ? 'before' : today <= c.ends ? 'on' : days(c.ends, today) <= 7 ? 'final' : 'over'; }
/** /app/?challenge=january opens the sign-up over whatever the app was showing */
export const wantsChallenge = (search) => (new URLSearchParams(search).get('challenge') || '').trim().toLowerCase() === 'january';
/** this person's January, from their own check-ins: what the leaderboard is told, and nothing else */
export function challengeStats(state, streak = 0, c = CHALLENGE) {
  const done = c.weeks.filter((k) => state.checkins?.[k]), kept = done.filter((k) => { const s = state.spendLog?.[k], paid = s && (s.weekly ?? s.total); return paid > 0 && s.budget > 0 && paid <= s.budget + 0.004; });
  return { checkins: done.length, streak: Math.max(0, Math.round(streak) || 0), budget: kept.length };
}
export const points = (s) => s.checkins * 10 + s.streak * 5 + s.budget * 5;
/** the latest week with a real shop in it, for a budget post */
export function lastShop(spendLog) { const k = Object.keys(spendLog || {}).filter((w) => /^\d{4}-\d{2}-\d{2}$/.test(w) && (spendLog[w].weekly ?? spendLog[w].total) > 0 && spendLog[w].budget > 0).sort().pop(); return k ? { week: k, spend: +(spendLog[k].weekly ?? spendLog[k].total), budget: +spendLog[k].budget } : null; }
export function ago(iso, now = Date.now()) {
  const m = Math.floor((now - Date.parse(iso)) / 60000); if (!(m >= 1)) return 'just now'; if (m < 60) return `${m} min ago`; if (m < 1440) return `${Math.floor(m / 60)}h ago`; if (m < 2880) return 'yesterday';
  return m < 10080 ? `${Math.floor(m / 1440)} days ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' }).replace('Sept', 'Sep');
}
export const notInstalled = (e) => !!e && (e.code === 'PGRST202' || e.code === 'PGRST205' || e.status === 404 || /could not find the (function|table)|schema cache/i.test(e.message || ''));
const letter = (name) => [...String(name || '?').trim()][0]?.toUpperCase() || '?';

/** one post. h = { esc, ic, now, recipe(id), photo(r), preview }. Every value from the server is escaped or made a number */
export function postHtml(p, h) {
  const { esc, ic } = h, id = Number(p.id) || 0, name = esc(p.name), pl = p.plan; let what = '', body = '';
  if (p.kind === 'plan') {
    what = 'shared a week'; const shots = pl ? (pl.top || []).map(h.recipe).filter(Boolean).slice(0, 3) : [];
    body = pl ? `${shots.length ? `<div class="lkpics n${shots.length}">${shots.map(h.photo).join('')}</div>` : ''}<div class="lkfacts">${+pl.week_cost ? `<span><b>${gbp(pl.week_cost)}</b>food</span>` : ''}<span><b>${+pl.meals || 0}</b>meals</span><span><b>${Math.round(+pl.protein_day) || 0}g</b>protein a day</span></div>` : '<p class="small muted">This week is no longer available.</p>';
  } else if (p.kind === 'streak') { const n = Number(p.streak_weeks) || 0; what = 'checked in'; body = `<div class="lkbig"><b>${n}</b><span>week${n === 1 ? '' : 's'}${n > 1 ? '<br>in a row' : '<br>locked in'}</span></div>`; }
  else { const s = +p.week_spend || 0, b = +p.budget || 0, d = b - s; what = 'checked their budget'; body = `<div class="lkbig"><b>${gbp(s)}</b><span>${d >= 0 ? `${gbp(d)} under<br>a ${gbp(b)} budget` : `${gbp(-d)} over<br>a ${gbp(b)} budget`}</span></div><div class="lkbar ${d < 0 ? 'over' : ''}"><i style="width:${Math.max(3, Math.min(100, b ? Math.round((s / b) * 100) : 0))}%"></i></div>`; }
  const n = Number(p.likes) || 0;
  return `<article class="card lkpost k-${p.kind === 'plan' ? 'plan' : p.kind === 'streak' ? 'streak' : 'budget'}"><header><span class="lkav" aria-hidden="true">${esc(letter(p.name))}</span><span class="grow"><b>${name}</b><small>${what} · ${ago(p.created_at, h.now)}</small></span>${h.preview ? '' : `<button class="lkmore" data-action="lk-more" data-id="${id}" aria-label="${p.mine ? 'Delete this post' : `Report or block ${name}`}"><i></i><i></i><i></i></button>`}</header>
    ${body}${p.body ? `<p class="lktext">${esc(p.body)}</p>` : ''}${h.preview ? '' : `<footer><button class="lklike ${p.liked ? 'on' : ''}" data-action="lk-like" data-id="${id}" aria-pressed="${!!p.liked}">${ic('flame', 17)}Locked in${n ? `<b>${n}</b>` : ''}</button>${pl ? `<button class="btn small" data-action="lk-open" data-id="${id}">Import into my Fuel</button>` : ''}</footer>`}</article>`;
}

/** one line of the leaderboard */
export function rowHtml(r, h) { const s = { checkins: +r.checkins || 0, streak: +r.streak || 0, budget: +r.budget || 0 };
  return `<li class="${r.me ? 'me' : ''}"><span class="lkrank">${Number(r.rank) || ''}</span><span class="grow"><b>${h.esc(r.name)}${r.me ? ' <em>You</em>' : ''}</b><small>${plural(s.checkins, 'check-in')} · ${s.budget} on budget</small></span><strong>${Number(r.points) || 0}</strong>${r.me ? '<span class="lkmore"></span>' : `<button class="lkmore" data-action="lk-person" data-user="${h.esc(r.user)}" data-name="${h.esc(r.name)}" aria-label="Report or block ${h.esc(r.name)}"><i></i><i></i><i></i></button>`}</li>`; }

// x = what app.js lends: S, W, save, render, esc, ic, cloud, openSheet, closeSheet, toast, ask, accountSheet, haptic, recipe(id), photo(r), numbers(w), streak(), locked(), sheetOpen(), today(), goLockIn(), plans (share-plan.js's screens), leave()
export function lockIn(x) {
  const { S, esc, ic } = x, here = () => S.tab === 'lockin';
  let on = null, me = null, today = '', who; // on: null = not known yet, false = not installed
  let feed = [], more = false, board = null, state = 'idle', all = false, busy = false, sent = '', waiting = null, next = null, comp = null, turn = 0, asking = null;
  const helpers = (o = {}) => ({ esc, ic, now: Date.now(), recipe: x.recipe, photo: x.photo, ...o });
  async function call(fn, args) { const { data, error, status } = await inTime(x.cloud.client.rpc(fn, args)); if (error) throw Object.assign(new Error(status === 401 ? 'You have been signed out. Sign in and try again.' : 'Check your signal and try again.'), { code: error.code, status, detail: error.message }); return data; }
  const draw = () => { if (here()) x.render(); };
  const now = () => today || x.today(), left = () => days(now(), CHALLENGE.starts); // the server's date once it has answered
  // Signing up can go through an account form, and an email link can reload the page: a note on this phone brings the person back to where they were.
  const INTENT = 'fuel:challenge';
  const intend = (v) => { try { if (v) localStorage.setItem(INTENT, String(Date.now())); else localStorage.removeItem(INTENT); } catch {} };
  const intended = () => { try { const t = +localStorage.getItem(INTENT); return t > 0 && Date.now() - t < 86400000; } catch { return false; } };

  // ----- loading -----
  // Who they are in here, asked for while the account's plan is still on its way (app.js), and used once. A quick no is asked again; one that is old by then is not used.
  let ahead = null; const quick = (a) => Date.now() - a.at < 10000;
  function askAhead() { const uid = x.cloud.user?.id; if (!uid || (on !== null && uid === who)) return; ahead = { uid, at: Date.now(), me: call('community_me') }; ahead.me.catch(() => {}); }
  function askMe(uid) { const a = ahead, ask = () => call('community_me'); ahead = null; return a?.uid === uid && quick(a) ? a.me.catch((e) => { if (quick(a)) return ask(); throw e; }) : ask(); }
  /** asked when the app opens, and again whenever somebody signs in or out */
  async function refresh() {
    if (!x.cloud.client) { if (['off', 'error'].includes(x.cloud.status)) { if (here()) { state = 'failed'; draw(); } pitchAgain('offline'); } return; }
    const uid = x.cloud.user?.id || ''; if (asking === uid || (on !== null && uid === who)) return; asking = uid; if (uid !== who) { feed = []; board = null; more = false; sent = ''; state = 'idle'; } who = uid;
    try { const r = await askMe(uid); if ((x.cloud.user?.id || '') !== uid) return; on = !!r?.ok; me = r?.profile || null; today = r?.today || ''; if (me) me.joined = !!r.joined; }
    catch (e) { if (notInstalled(e)) on = false; else { on = null; who = undefined; if (here()) { state = 'failed'; draw(); } pitchAgain('offline'); return; } }
    finally { if (asking === uid) asking = null; }
    pitchAgain();
    if (on === false) { if (here()) x.leave(); return; }
    if (uid && intended()) { intend(false); if (!joined() && ['before', 'on'].includes(phase(now()))) enter(join); } // before the feed and the table: they load behind it
    if (uid && (phase(today) !== 'over' || here())) await load(); else if (['home', 'more', 'settings', 'lockin'].includes(S.tab)) x.render();
    if (waiting && uid) { const f = waiting; waiting = null; if (here()) f(); }
  }
  const joined = () => !!me?.joined;
  let joins = 0; // a table asked for before signing up does not have them on it: it must not undo that
  async function loadBoard() { const n = joins, b = await call('challenge_leaderboard', { p_challenge: CHALLENGE.id, p_limit: 50 }); if (n !== joins) return; board = b; if (board?.today) today = board.today; if (me) me.joined = !!board?.me; }
  async function load() {
    if (!x.cloud.user || on !== true) return; const t = ++turn; state = feed.length ? 'ready' : 'loading'; if (state === 'loading') draw();
    try { await sync(); const [f] = await Promise.all([call('community_feed', { p_before: null, p_limit: PAGE }), phase(today) === 'over' ? null : loadBoard()]); if (t !== turn) return; feed = f?.posts || []; more = !!f?.more; state = 'ready'; }
    catch { if (t !== turn) return; state = feed.length ? 'ready' : 'failed'; }
    if (here() || S.tab === 'home' || S.tab === 'more') x.render();
  }
  async function older(btn) { if (busy || !feed.length) return; busy = true; btn.disabled = true; try { const f = await call('community_feed', { p_before: feed[feed.length - 1].created_at, p_limit: PAGE }), have = new Set(feed.map((p) => p.id)); feed.push(...(f?.posts || []).filter((p) => !have.has(p.id))); more = !!f?.more; } catch (e) { x.toast(e.message); } busy = false; draw(); }
  /** an app left open over midnight still has yesterday's date from the server: ask again */
  async function newDay() { if (today !== x.today()) today = (await call('community_me'))?.today || today; }
  /** tell the leaderboard this person's numbers, when they have changed */
  async function sync() {
    if (!joined()) return false; try { await newDay(); } catch { return false; } if (phase(today) !== 'on') return false; const s = challengeStats(S, x.streak()), key = JSON.stringify(s); if (key === sent) return false;
    try { const r = await call('challenge_update', { p_challenge: CHALLENGE.id, p_checkin_weeks: s.checkins, p_streak_weeks: s.streak, p_budget_weeks: s.budget }); if (r?.ok) sent = key; return !!r?.ok; } catch { return false; }
  }

  // ----- the screen -----
  const CTA = 'Sign up for our new January Challenge', BADGE = `<span class="lkin">${ic('check', 13)}Signed up</span>`;
  const pips = (n, of) => `<div class="lkpips" aria-hidden="true">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;
  function challengeHtml() {
    const ph = phase(today); if (ph === 'over') return `<section class="lkch onp"><span class="lbl">Challenge</span><h2>Next challenge coming soon</h2><p>January’s is finished. Your streak carries on.</p></section>`;
    const day = Math.max(0, Math.min(31, days(CHALLENGE.starts, today) + 1)), mine = board?.me, rows = board?.rows || [], shown = all ? rows : rows.slice(0, 10), total = Number(board?.total) || 0, out = mine && !shown.some((r) => r.me) ? rowHtml(mine, helpers()) : '';
    const top = `<div class="lktop"><span class="lbl">January Challenge</span>${mine ? BADGE : ''}<span>${ph === 'before' ? (mine ? '' : 'Starts 1 January') : ph === 'final' ? 'Final table' : `Day ${day} of 31`}</span></div>`;
    const card = mine && ph === 'before' ? `<h2>You’re signed up</h2><p>${left() === 1 ? 'It starts tomorrow' : `It starts in ${left()} days`}${total > 1 ? `, with ${total - 1} other${total === 2 ? '' : 's'} so far` : ''}. Plan this week, then check in on Sunday for your first points.</p>`
      : mine ? `<div class="lkmine"><b>${Number(mine.points) || 0}</b><span>points<br>${ph === 'before' || !+mine.points ? 'so far' : `place ${Number(mine.rank)} of ${total}`}</span></div>${pips(day, 31)}
        <div class="lksum"><span><b>${+mine.checkins || 0}</b>check-ins<small>10 each</small></span><span><b>${+mine.streak || 0}</b>weeks in a row<small>5 each</small></span><span><b>${+mine.budget || 0}</b>on budget<small>5 each</small></span></div>`
      : `<h2>${ph === 'final' ? 'That was January' : 'Lock in for January'}</h2>${pips(day, 31)}<p>${ph === 'final' ? 'The table stays up for a week.' : '10 points for each Sunday check-in, 5 for each week in a row, 5 for each week on budget. The table shows your name and those numbers, nothing else.'}</p>${ph === 'final' ? '' : `<button class="btn block" data-action="lk-signup">${CTA}</button>`}`;
    const lock = mine && ph !== 'final' && x.locked() ? `<button class="gl-foot lkfoot lklock" data-action="paywall" data-why="ahead">Points come from the Sunday check-in, which is part of Premium.</button>` : '';
    return `<section class="lkch onp">${top}${card}</section>${lock}${rows.length ? `<ol class="gl lkboard">${shown.map((r) => rowHtml(r, helpers())).join('')}${out}</ol>${rows.length > 10 ? `<button class="btn ghost block" data-action="lk-all">${all ? 'Show the top 10' : `Show the top ${rows.length}`}</button>` : ''}<p class="gl-foot lkfoot">As logged in FU£L by each person. We do not check the numbers.${mine && ph !== 'final' ? ' <button class="lkleave" data-action="lk-leave">Leave the challenge</button>' : ''}</p>` : ''}`;
  }
  function page() {
    const nav = `<div class="navbar"><button class="navback" data-action="screen-back">${ic('left', 18)}Back</button></div><h1>Lock-In</h1>`, load3 = '<div class="lkload" role="status" aria-label="Loading"><i></i><i></i><i></i></div>';
    if (state === 'failed') return `${nav}<div class="card"><h3>That did not load</h3><p class="small muted">Check your signal, then try again.</p><button class="btn block" data-action="lk-retry">Try again</button></div>`;
    if (on !== true) return nav + load3;
    if (!x.cloud.user) return `${nav}<section class="lkch onp lkdoor">${ic('flame', 40)}<h2>See who else is locked in</h2><p>Weeks you can copy, streaks, budgets and the January Challenge. You need an account, so everyone in here can be held to the same rules.</p><button class="btn block" data-action="lk-signin">Sign in or make an account</button></section>${foot()}`;
    if (state === 'loading' || state === 'idle') return nav + load3;
    const h = helpers();
    return `${nav}${challengeHtml()}<div class="lkhead"><h2>Feed</h2>${me?.banned ? '' : `<button class="btn small" data-action="lk-new">${ic('plus', 16)}Post</button>`}</div>${me?.banned ? '<p class="labelnote">Your account cannot post in Lock-In. If you think that is wrong, message us from Help and contact.</p>' : ''}
      ${feed.length ? feed.map((p) => postHtml(p, h)).join('') + (more ? '<button class="btn ghost block" data-action="lk-older">Show more</button>' : '<p class="gl-foot lkfoot">That is everything.</p>') : `<div class="card lkempty">${ic('flame', 34)}<h3>Nobody has posted yet</h3><p>Go first. Share this week’s plan and someone can copy it in one tap.</p><button class="btn block" data-action="lk-new">Share this week’s plan</button></div>`}${foot()}`;
  }
  const foot = () => '<p class="gl-foot lkfoot"><a href="community-guidelines.html">Community guidelines</a>. To report or block someone, tap the three dots next to their name.</p>';
  /** the January card on Home: the invitation, then this person's place */
  function homeCard() {
    const ph = phase(today); if (on !== true || ph === 'over') return ''; const m = board?.me, day = days(CHALLENGE.starts, today) + 1, when = ph === 'before' ? (left() === 1 ? 'starts tomorrow' : `starts in ${left()} days`) : ph === 'on' ? `day ${day} of 31` : 'final table';
    if (joined() || m) { const pts = Number(m?.points) || 0;
      return `<button class="lkhome onp" data-action="go-tab" data-to="lockin"><span class="grow"><span class="lkhtop"><span class="lbl">January Challenge</span>${BADGE}</span><b>${ph === 'before' ? `${when[0].toUpperCase()}${when.slice(1)}. See who’s in` : `${plural(pts, 'point')}${pts ? `, place ${Number(m.rank)} of ${Number(board.total)}` : ' so far'}`}</b>${ph === 'before' ? '' : pips(Math.min(31, day), 31)}</span>${ic('right', 18)}</button>`; }
    if (ph === 'final' || (x.cloud.user && state !== 'ready')) return ''; // signed in, and not known yet whether they have joined
    return `<section class="lkhome lkinvite onp"><span class="lbl">January Challenge · ${when}</span><p>31 days of planning, cooking and sticking to a budget, on one table. Free to join.</p><button class="btn block" data-action="lk-signup">${CTA}</button></section>`;
  }

  // ----- signing up: from Home, from Lock-In, or from the address /app/?challenge=january -----
  let pitching = false; // the invitation is the sheet on screen
  const lift = () => document.body.classList.add('joining'); // over the set-up screens and the door, which sit above ordinary sheets
  function signup(why = '') {
    const ph = phase(now()); pitching = true; lift();
    const top = (r) => `<div class="lktop"><span class="lbl">January Challenge</span><span>${r}</span></div>`, shut = (t) => `<button class="btn ghost block" data-action="close-sheet">${t}</button>`;
    const note = (h, p) => x.openSheet(`<section class="lkch onp lkpitch">${top('1 to 31 January')}<h2>${h}</h2><p>${p}</p></section>${shut('Close')}`);
    if (on === false) return note('Not open yet', 'Sign-up for the January Challenge is not open yet. Try this link again soon.');
    if (ph === 'final' || ph === 'over') return note('That was January', 'This challenge has finished. The next one will show up here.');
    if (joined()) return done();
    x.openSheet(`<section class="lkch onp lkpitch">${top(ph === 'before' ? (left() === 1 ? 'Starts tomorrow' : `Starts in ${left()} days`) : `Day ${days(CHALLENGE.starts, now()) + 1} of 31`)}<h2>Lock in for January</h2><p>Plan your meals, cook them, check in on Sundays. Everyone who signs up is on one table until 31 January.</p>
      <ul class="lkpts"><li><b>10</b><span>points for a check‑in</span></li><li><b>5</b><span>for each week in a row</span></li><li><b>5</b><span>for each week on budget</span></li></ul></section>
      ${why ? `<p class="signin-msg bad" role="alert">${esc(why)}</p>` : ''}<button class="btn block" data-action="lk-join">${CTA}</button><p class="small muted lkagree">Free to join. The table shows the name you choose and your points. You need an account, and you agree to the <a href="community-guidelines.html" target="_blank" rel="noopener">community guidelines</a> first.${x.locked() ? ' Points come from the Sunday check-in, which is part of Premium.' : ''}</p>${shut('Not now')}`);
  }
  /** the server has answered while the invitation is open */
  function pitchAgain(why) { if (!pitching || !x.sheetOpen()) return; if (why) { const b = document.querySelector('#sheet-inner [data-action=lk-join]'); if (b?.disabled) signup('No connection. Check your signal and try again.'); return; }
    const b = document.querySelector('#sheet-inner [data-action=lk-join]'), go = b?.disabled; if (on === false || joined()) signup(); else if (go) { intend(false); enter(join); } }
  async function startJoin(btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'One moment…'; }
    if (on === true) { enter(join); return; }
    if (on === false) { signup(); return; }
    if (['off', 'error'].includes(x.cloud.status)) signup('No connection. Check your signal and try again.'); else refresh(); // pitchAgain() carries on when it answers
  }
  /** signed up: what happens next, and where they are */
  function done() {
    const m = board?.me, ph = phase(now()), total = Number(board?.total) || 0, pts = Number(m?.points) || 0; lift(); pitching = true;
    x.openSheet(`<section class="lkch onp lkpitch"><div class="lktop"><span class="lbl">January Challenge</span>${BADGE}</div><h2>You’re signed up</h2><p>${ph === 'before' ? (left() === 1 ? 'It starts tomorrow.' : `It starts on 1 January, in ${left()} days.`) : pts ? `${plural(pts, 'point')}, place ${Number(m.rank)} of ${total}.` : `Day ${days(CHALLENGE.starts, now()) + 1} of 31.`} ${pts ? '' : 'Plan your week, then check in on Sunday for your first points.'}</p></section><button class="btn block" data-action="lk-table">See the table</button><button class="btn ghost block" data-action="close-sheet">Done</button>`);
  }

  // ----- the door: signed in, agreed to the guidelines, not banned -----
  function enter(f) {
    if (!x.cloud.user) { if (f === join) { waiting = null; intend(true); x.accountSheet('signup', 'Make an account so your points are kept. Then pick the name people see.'); return; } waiting = () => enter(f); x.accountSheet('signup', 'Lock-In is for people with an account, so everyone in it can be held to the same rules.'); return; }
    if (me?.banned) { x.closeSheet(); x.toast('Your account cannot post in Lock-In.', 3500); return; }
    if ((me?.guidelines || 0) >= GUIDELINES) { f(); return; } next = f; rules();
  }
  function rules() {
    if (next === join) lift();
    x.openSheet(`<h3>Before you join in</h3><ul class="lkrules"><li><b>Be decent.</b> No abuse, hate, sexual content or bullying. There is zero tolerance: posts are removed and accounts are banned.</li><li><b>Keep it to food, budgets and training.</b> No adverts, links or contact details.</li><li><b>No pressure about bodies.</b> No comments on anyone’s weight, and no crash diets.</li><li><b>See something wrong?</b> Report or block it from the three dots on any post.</li></ul>
      <form id="lk-rules"><label class="field">The name people see<input name="name" maxlength="24" autocomplete="nickname" enterkeyhint="done" placeholder="First name or nickname" value="${esc(me?.name || S.settings.shareName || '')}"></label><p class="signin-msg bad" role="alert" hidden></p><button class="btn block" type="submit">${next === join ? 'Agree and sign up' : 'I agree to the guidelines'}</button></form><p class="small muted lkagree">Read the full <a href="community-guidelines.html" target="_blank" rel="noopener">community guidelines</a>. We keep a note of the version you agreed to and when.</p>`);
  }
  const say = (form, text) => { const m = form.querySelector('.signin-msg'); m.textContent = text; m.hidden = false; x.haptic('warn'); };

  // ----- posting -----
  const kinds = () => { const w = x.W(), n = x.numbers(w), s = x.streak(), b = lastShop(S.spendLog);
    return { plan: { label: 'My week', ok: n.meals > 0 && x.plans.ready(), why: 'Plan some meals first, then share the week here.', post: { plan: { week_cost: n.cost, meals: n.meals, protein_day: n.protein, top: Object.entries(w.portions || {}).filter(([, k]) => k > 0).sort((a, z) => z[1] - a[1]).map(([id]) => id) } }, note: 'Anyone here can copy these meals into their own FU£L.' },
      streak: { label: 'Streak', ok: s > 0, why: 'Finish a week first: plan 7 meals, then do its Sunday check-in.', post: { streak_weeks: s }, note: 'From your Sunday check-ins.' },
      budget: { label: 'Budget', ok: !!b, why: 'No shop logged yet. Do a Sunday check-in, or tick off a shop.', post: b && { week_spend: b.spend, budget: b.budget }, note: b ? 'Shows what you spent and your budget, from your last logged week.' : '' } }; };
  function compose(kind) {
    const K = kinds(), k = K[kind], text = comp?.text || ''; comp = { kind, text };
    x.openSheet(`<h3>Post to Lock-In</h3><div class="seg">${Object.entries(K).map(([id, v]) => `<button class="${id === kind ? 'on' : ''}" aria-pressed="${id === kind}" data-action="lk-kind" data-kind="${id}">${v.label}</button>`).join('')}</div>
      ${k.ok ? `${postHtml({ id: 0, kind, name: me.name, created_at: new Date().toISOString(), ...k.post }, helpers({ preview: true }))}<form id="lk-post"><label class="field">Say something, if you want<textarea name="body" id="lk-text" rows="3" maxlength="${MAX}" placeholder="How did the week go?">${esc(text)}</textarea></label><p class="small muted lkcount"><span>${k.note}</span><span id="lk-left">${text.length}/${MAX}</span></p><p class="signin-msg bad" role="alert" hidden></p><button class="btn block" type="submit">Post as ${esc(me.name)}</button></form>` : `<p class="labelnote">${k.why}</p>`}`);
    const t = document.getElementById('lk-text'); if (t) t.oninput = () => { comp.text = t.value; document.getElementById('lk-left').textContent = `${t.value.length}/${MAX}`; };
  }
  async function send(form) {
    if (!x.cloud.user) { waiting = () => enter(() => compose(comp?.kind || 'plan')); x.accountSheet('signin', 'You have been signed out. Sign in to post: your words are kept.'); return; } // signing out on another phone does it here too
    const btn = form.querySelector('[type=submit]'); if (btn.disabled) return; const label = btn.textContent, { kind } = comp, p = kinds()[kind].post, body = comp.text.trim(); btn.disabled = true; btn.textContent = 'Posting…';
    try { const plan = kind === 'plan' ? await x.plans.makeLink(x.W(), me.name) : null;
      const r = await call('community_post', { p_kind: kind, p_body: body || null, p_plan_id: plan, p_streak_weeks: kind === 'streak' ? p.streak_weeks : null, p_week_spend: kind === 'budget' ? p.week_spend : null, p_budget: kind === 'budget' ? p.budget : null });
      if (!r?.ok) { if (r?.code === 'guidelines') { me.guidelines = 0; enter(() => compose(kind)); return; } throw new Error(r?.error || 'That did not post.'); }
      comp = null; x.closeSheet(); x.haptic('save'); x.toast('Posted'); await load(); }
    catch (e) { btn.disabled = false; btn.textContent = label; say(form, e.message); }
  }

  // ----- report, block, delete: two taps from any post or any name -----
  let target = null; // { id, user, name }
  function menu(t) { target = t;
    x.openSheet(`<h3>${esc(t.name)}</h3><div class="gl lkmenu">${t.id ? '<button class="gr" data-action="lk-report" data-what="post"><span class="gr-l">Report this post</span></button>' : ''}<button class="gr" data-action="lk-report" data-what="user"><span class="gr-l">Report ${esc(t.name)}</span></button><button class="gr danger" data-action="lk-block"><span class="gr-l">Block ${esc(t.name)}<small>You will not see each other in Lock-In.</small></span></button></div><button class="btn ghost block" data-action="close-sheet" style="margin-top:8px">Cancel</button>`); }
  function report(what) { target.what = what;
    x.openSheet(`<h3>${what === 'post' ? 'Report this post' : `Report ${esc(target.name)}`}</h3><p class="small muted" style="margin:0 0 10px">${what === 'post' ? 'It disappears for you straight away.' : 'Their posts disappear for you straight away.'} They are not told who reported them.</p><form id="lk-report"><div class="gl">${REASONS.map(([v, l], i) => `<label class="gr"><span class="gr-l">${l}</span><input type="radio" name="reason" value="${v}" ${i ? '' : 'checked'}></label>`).join('')}</div><label class="field">Anything we should know?<textarea name="note" rows="2" maxlength="300" placeholder="Optional"></textarea></label><p class="signin-msg bad" role="alert" hidden></p><button class="btn block" type="submit">Send the report</button></form>`); }
  const vanish = (t, person) => { feed = feed.filter((p) => (person ? p.author !== t.user : p.id !== t.id)); if (person && board) { board.rows = board.rows.filter((r) => r.user !== t.user); board.total -= 1; } turn++; };
  async function sendReport(form, fd) {
    const btn = form.querySelector('[type=submit]'); if (btn.disabled) return; btn.disabled = true; const t = target, person = t.what === 'user';
    try { const r = await call('community_report', { p_post_id: person ? null : t.id, p_reported_user: person ? t.user : null, p_reason: String(fd.get('reason')), p_note: String(fd.get('note') || '').trim() || null }); if (!r?.ok) throw new Error(r?.error || 'That did not send.');
      vanish(t, person); x.closeSheet(); draw(); x.toast('Reported and hidden. We aim to look within 24 hours.', 3500); if (person) load(); }
    catch (e) { btn.disabled = false; say(form, e.message); }
  }
  async function block() {
    const t = target; if (!(await x.ask(`Block ${t.name}? You will not see each other’s posts or places on the table. You can undo it in Settings.`, 'Block', true))) return;
    try { const r = await call('community_block', { p_user: t.user, p_on: true }); if (!r?.ok) throw new Error(r?.error || 'That did not work.'); vanish(t, true); x.closeSheet(); draw(); x.toast(`${t.name} is blocked`); load(); } catch (e) { x.toast(e.message, 3500); }
  }
  async function blocked() {
    x.openSheet('<h3>Blocked users</h3><p class="small muted" role="status">Loading…</p>'); let list; try { const r = await call('community_blocked_list'); if (!r?.ok) throw new Error(r?.error); list = r.users; } catch { x.openSheet('<h3>Blocked users</h3><p class="small muted">That did not load. Check your signal and try again.</p>'); return; }
    x.openSheet(`<h3>Blocked users</h3>${list.length ? `<div class="gl">${list.map((u) => `<div class="gr"><span class="gr-l">${esc(u.name)}</span><button class="btn ghost small" data-action="lk-unblock" data-user="${esc(u.user)}">Unblock</button></div>`).join('')}</div>` : '<p class="small muted">You have not blocked anyone.</p>'}<button class="btn ghost block" data-action="close-sheet" style="margin-top:8px">Done</button>`);
  }
  async function remove(id) { if (!(await x.ask(feed.find((p) => p.id === id)?.plan ? 'Delete this post? It goes from Lock-In, but the link to this week still works for anyone who has it.' : 'Delete this post? It goes for everyone.', 'Delete', true))) return; try { await call('community_delete_post', { p_post_id: id }); feed = feed.filter((p) => p.id !== id); draw(); x.toast('Post deleted'); } catch (e) { x.toast(e.message, 3500); } }
  async function like(p) { const was = [p.liked, p.likes]; p.liked = !p.liked; p.likes = Math.max(0, (+p.likes || 0) + (p.liked ? 1 : -1)); draw(); try { const r = await call('community_like', { p_post_id: p.id, p_on: p.liked }); if (!r?.ok) throw new Error(r?.error); p.likes = r.likes; } catch (e) { [p.liked, p.likes] = was; x.toast(e.message, 3000); } draw(); }
  async function join() { try { const r = await call('challenge_join', { p_challenge: CHALLENGE.id }); if (!r?.ok) throw new Error(r?.error || 'That did not work.'); me = { ...(me || {}), joined: true }; joins++; sent = ''; intend(false); x.haptic('save'); done(); await load(); if (pitching && x.sheetOpen()) done(); } catch (e) { if (pitching) signup(e.message); else x.toast(e.message, 3500); } }
  async function leave() { if (!(await x.ask('Leave the January Challenge? Your name comes off the table. You can join again.', 'Leave'))) return; try { await call('challenge_leave', { p_challenge: CHALLENGE.id }); me.joined = false; board = board && { ...board, me: null }; sent = ''; await load(); } catch (e) { x.toast(e.message, 3500); } }

  return { refresh, askAhead, page, homeCard,
    fromAddress() { if (!wantsChallenge(location.search)) return; try { const u = new URL(location.href); u.searchParams.delete('challenge'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch {} signup(); },
    closed() { pitching = false; document.body.classList.remove('joining'); }, dismissed() { intend(false); waiting = null; }, on: () => on === true, signedIn: () => !!x.cloud.user,
    opened() { if (on === true && x.cloud.user) load(); else refresh(); },
    back() { if (on !== true || today === x.today()) return; if (x.cloud.user) load(); else newDay().then(() => { if (['home', 'more'].includes(S.tab)) x.render(); }, () => {}); }, // on screen again
    async checkedIn() { if (on === true && (await sync())) { try { await loadBoard(); } catch {} if (S.tab === 'home' || here()) x.render(); } },
    late: (week) => on === true && joined() && phase(now()) === 'final' && CHALLENGE.weeks.includes(week), // a check-in that can no longer earn January points
    submit(form, fd) {
      if (form.id === 'lk-post') send(form); else if (form.id === 'lk-report') sendReport(form, fd);
      else if (form.id === 'lk-rules') { const btn = form.querySelector('[type=submit]'); if (btn.disabled) return; btn.disabled = true;
        call('community_join', { p_display_name: String(fd.get('name') || ''), p_guidelines_version: GUIDELINES }).then((r) => { if (!r?.ok) throw new Error(r?.error || 'That did not save.'); me = { ...(me || {}), name: r.name, guidelines: GUIDELINES, banned: false }; const f = next; next = null; x.closeSheet(); f?.(); }).catch((e) => { btn.disabled = false; say(form, e.message); }); }
    },
    action(a, el) {
      const p = el.dataset.id ? feed.find((q) => String(q.id) === el.dataset.id) : null;
      if (a === 'lk-signin') { waiting = () => {}; x.accountSheet('signup', 'Lock-In is for people with an account, so everyone in it can be held to the same rules.'); }
      else if (a === 'lk-retry') { state = 'idle'; draw(); if (on === true) load(); else refresh(); }
      else if (a === 'lk-signup') signup(); else if (a === 'lk-join') startJoin(el); else if (a === 'lk-table') { x.closeSheet(); x.goLockIn(); } else if (a === 'lk-leave') leave(); else if (a === 'lk-all') { all = !all; draw(); }
      else if (a === 'lk-new') enter(() => { const K = kinds(); compose(K.plan.ok ? 'plan' : K.streak.ok ? 'streak' : K.budget.ok ? 'budget' : 'plan'); });
      else if (a === 'lk-kind') compose(el.dataset.kind); else if (a === 'lk-older') older(el);
      else if (a === 'lk-like' && p) like(p); else if (a === 'lk-open' && p?.plan) x.plans.openPlan(p.plan.id);
      else if (a === 'lk-more' && p) { if (p.mine) remove(p.id); else menu({ id: p.id, user: p.author, name: p.name }); }
      else if (a === 'lk-person') menu({ id: null, user: el.dataset.user, name: el.dataset.name });
      else if (a === 'lk-report') report(el.dataset.what); else if (a === 'lk-block') block();
      else if (a === 'lk-blocked') blocked(); else if (a === 'lk-unblock') { el.disabled = true; call('community_block', { p_user: el.dataset.user, p_on: false }).then(() => { x.toast('Unblocked'); blocked(); load(); }, (e) => { el.disabled = false; x.toast(e.message); }); }
    } };
}
