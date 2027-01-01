import * as P from './planner.js';
import { CONFIG } from './config.js';
import { cloud, initCloud, onCloudChange, signIn, signUp, resetPassword, updatePassword, redeemCode, signOut, deleteAccount, hasAccess, refreshAccess, pullState, pushState, pushStateSoon, signedInHere, maySend, startSending, onUnsent, noteActive, stampAfter, agreed, agree, basis, pairUp, stored, timeIt, firstNote, freshNote, ticksOf, addTicks, planOf, joinInto, asItStands, owing, newHere, guestChanged, drops, setReferral, claimMates, onCardTrial, hadSubscription } from './cloud.js';
import { anonId, captureAttribution, carryCodeToHomeScreen, attribution, track, setOptOut, mateCode, savedMateCode, mateStatus, growthReady, codeKind } from './growth.js';
import { planWeek, poolFor, mainsIn } from './autoplan.js';
import { isNative, nativeHaptic, nativeShare, setReminders, setTimerNote } from './native.js';
import { iapWanted, iapReady, iapMock, iapSync, onStoreNews, iapBuy, iapRestore, codesHidden, matesHidden, iapPlans, iapTrialDays, iapManageURL, storePremium, mockAction, planFacts, nextCharge, PRODUCTS } from './iap.js';
import { applyLivePrices, cachedRows, fetchPrices, isStale, reportsOn, reportPrice, readPrice, shopChecked } from './prices-live.js';
import { shopSwitcher } from './shop-switcher.js';
import { paidUntil } from './cloud.js';
import * as M from './memory.js';
import { paymentsCarryOn } from './cloud.js';
import { planScreens, drawCard } from './share-plan.js';
import { lockIn } from './community.js';
import { trialEndFor, loanBudget, cheapestProtein, mealCost, weightTrend, adjustSuggestion, learnFromMeals, checkinDue, savePhone, cannotSaveText } from './insights.js';

const KEY = 'fuel:v1';
const APP_VERSION = 'v113';
// One line per update, newest first: shown once on Home after an update and under More → What's new.
const WHATS_NEW = [
  ['v113', '1 Jan 2027', 'A softer look: rounder corners, calmer headings and clearer buttons on every screen. Everything works the way it did.'],
  ['v112', '1 Jan 2027', 'Three new questions in set-up and in Settings: the food you like, what is in your kitchen, and how many you cook for. Your weeks lean towards your favourites, use only the kit you have, and the shopping list, cooking amounts and cost fit up to six people. Most Aldi and ASDA prices checked again on 1 January.'],
  ['v111', '1 Jan 2027', 'A proper calorie calculator. Tell FU£L your age, height, weight and how active you are, and it works out your maintenance calories and your daily targets. You will find it on Home and under Settings, Daily targets. Also new: sign up for the January Challenge from Home as soon as it opens. FU£L is now £19.99 a year or £3.99 a month for new people, and if you already have it, nothing changes for you.'],
  ['v110', '27 Dec 2026', 'You can sign up for the January Challenge as soon as it opens: look on Home. FU£L is now £19.99 a year or £3.99 a month for new people, and if you already have it, nothing changes for you. Meal names fit on the week grid, and your shop list shows the whole product name.'],
  ['v109', '27 Dec 2026', 'Getting ready for January: Lock-In, a place to post your week, your streak or your budget, copy someone else\'s week in a tap, and take on the January Challenge. It shows up under More when it opens.'],
  ['v108', '27 Dec 2026', 'Share your week as a link. Anyone who opens it sees the meals, the cost and the protein, and can copy the whole week into their own FU£L in one tap, sized to their targets. The picture for your Story is new too, with your meals on it.'],
  ['v107', '27 Dec 2026', 'FU£L remembers more. Tell it what is in your kitchen and which allergens you avoid (Settings, Food) and it only suggests meals that fit. A new week opens with what is left from the last one. A weigh-in 1 kg or more away offers new targets. Home counts your weeks in a row and an estimate of what you have saved.'],
  ['v106', '27 Dec 2026', 'Changing supermarket is one tap: every shop and its price sits at the top of Shop and Plan, and Home has Change shop. The list says when a pack leaves some over, and offers meals that use it up. Your Sunday check-in asks what is left and takes it off next week\'s list.'],
  ['v104', '28 Nov 2026', 'The iPhone app gets FU£L Premium: every supermarket compared, planning ahead, swaps, your own targets, every recipe and your progress. The website is unchanged.'],
  ['v103', '27 Nov 2026', 'Help and contact has its own page, under More and in Settings. Getting ready for the iPhone app: a proper share sheet, a tap you can feel, a cooking timer that still goes off when the phone is locked, and reminders to shop and cook.'],
  ['v102', '26 Nov 2026', 'A safety pass. A paid plan now opens with no signal. Forgot password lets you set a new one. Signing in as someone else on the same phone never shows or mixes the last person\'s plan, and Sign out can clear the phone. Two phones on one account pick up each other\'s changes. You can delete your account in Settings. Fields have sensible limits and the keyboard no longer covers a sheet.'],
  ['v101', '26 Nov 2026', 'Cook is rebuilt: how long is left, the next recipe as one big photo with Start cooking on it, and a page for each recipe where you tick ingredients off as you get them out. Finish a recipe and it is marked cooked. Settings now looks like your phone settings: tap a row and it opens from the bottom. Shop is tidier underneath the list. And it feels more like an app: swipe right to go back, flick a sheet down to close it, a small tap you can feel on buttons, the right keyboard for numbers and email, and tap the tab you are on to jump to the top.'],
  ['v100', '26 Nov 2026', 'A whole new look. Home shows your week at a glance, with photos of the meals you are eating: tap one and it opens on Cook. Choosing meals is now a wall of photos. Every recipe has a Start cooking button that shows one step at a time, with a timer and what that step needs, and keeps the screen awake. Fourteen colour themes under Settings, Look. Everything else works the way it did.'],
  ['v99', '23 Nov 2026', 'A faster shopping list. It now starts at the top of Shop, each item is one short line, and a ticked item drops into In the trolley at the bottom so the list gets shorter as you go. Ticked something by mistake? Tap Undo, or open In the trolley and tap it to put it back. Shop prices and savings are under one button at the top.'],
  ['v98', '23 Nov 2026', 'The chicken burrito bowl gets a street corn side (sweetcorn, red onion, jalapeños and coriander in yoghurt, from @panaceapalm) and coriander and lemon in the rice. The chicken, rice and beans are the same amounts as before, so the bowl has more protein, and one tin of sweetcorn does four bowls. Also, the chicken curry is now a spicy red one: paprika, cumin, turmeric, chilli and garam masala on top of the madras powder.'],
  ['v94', '3 Nov 2026', 'Portions stay in line with the recipes. Each meal is sized once for your targets (protein first, carbs to your calories, never more than 1.5× the recipe), and that one size is what the tiles, the week, Shop and Cook all show, so nothing moves as you pick. A day that is short says so: add a snack.'],
  ['v93', '3 Nov 2026', 'New: cucumber tuna salad on toast, a no-cook cold lunch from @allsnackco.'],
  ['v91', '2 Nov 2026', 'Meal tiles now show each meal sized for you (a typical main or breakfast for your targets), so the numbers no longer change as you pick. Four more from @cookingforgains_: creamy bacon chicken ranch pasta (slow cooker), creamy sun-dried tomato chicken & rice, BBQ bacon chicken wraps, and the steak yum yum bowls are now beef & egg chipotle bowls with a mince-or-steak pick (Shop → Where can I save?). Each recipe is sized so every day lands on your calorie and protein targets, not just the week on average. Calories show on every meal when you choose. The chicken & egg smashes cook chicken breast instead of buying a roast chicken, and the beef rice bowl uses less mince: same dishes, about a third cheaper. Recipes and Pantry have a Back button.'],
  ['v90', '27 Oct 2026', 'Portions are sized in two parts: rice, pasta, oats and potatoes fill your calories, and the meat, fish, eggs and dairy are sized to your protein target, so a high-protein week no longer means extra meat and a bigger shop. Each day in the week grid now shows its calories under the protein. Cheaper swaps in the new recipes: thin-cut frying steak, whole eggs and grated cheddar in the yum yum bowls; black beans, passata and cheddar in the burritos; honey in the chipotle smash.'],
  ['v89', '27 Oct 2026', '7 new recipes from Instagram: chipotle and creamy chicken & egg smash, steak & egg yum yum bowls, slow cooker chicken burritos, one-dish oven chicken biryani, a beef & egg chilli mayo rice bowl and apple crumble overnight oats.'],
  ['v88', '25 Oct 2026', 'Clearer everywhere: the whole week on one screen in bright colours, a new meal picker (tap Add), a status card on Home, the price first on Shop, the cook day on Cook, bigger text and buttons.'],
  ['v87', '23 Oct 2026', 'New here? The app opens on Plan with one button, Plan my week for me, until your first week is planned.'],
  ['v86', '24 Oct 2026', 'A Home tab that answers five questions, the Sunday check-in that plans next week from what happened, cook tonight when you join midweek, Shop led by the food number, light and dark, and a free week that always runs to a Sunday night.'],
  ['v85', '3 Oct 2026', 'Every meal box in the week grid the same size.'],
  ['v84', '3 Oct 2026', 'Upgrade button on the free-week card.'],
  ['v82', '3 Oct 2026', 'A sharper look: paper background, one loud colour, icons on the tab bar.'],
  ['v81', '3 Oct 2026', 'Free first week, Plan my week for me, share your week, bring 3 mates and it\u2019s free for life.'],
];
const DATA = { ingredients: [], recipes: [] };
const S = load();
if (S.tab === 'settings') S.tab = S.prevTab && S.prevTab !== 'settings' ? S.prevTab : 'home';
// v100 looks: fourteen colour sets, one design. Each is a page colour, a text colour, a panel (the light card on a dark page, or the
// dark card on a light one), a second surface, and ONE accent. applyTheme writes them to <html> as CSS variables; styles.css reads only those.
// The same table lives in design/redesign-2026-11/build_g.py (THEMES), where the looks were drawn.
const LOOKS = {
  bw: { name: 'Black and white', dark: true, pg: '8, 8, 8', tx: '#f4f4f4', txc: '244, 244, 244', p: '#ececec', pt: '#0a0a0a', ptc: '10, 10, 10', s2: '#1b1b1b', ac: '#ffffff', onac: '#0a0a0a', tabbg: '#f4f4f4', tabtx: 'rgba(10, 10, 10, .75)', tabon: '#0a0a0a', tabontx: '#ffffff' },
  wg: { name: 'White and green', dark: false, pg: '243, 246, 234', tx: '#101410', txc: '16, 20, 16', p: '#ffffff', pt: '#101410', ptc: '16, 20, 16', s2: '#dae7c7', ac: '#08482d', onac: '#ffffff', tabbg: '#ffffff', tabtx: 'rgba(16, 20, 16, .7)', tabon: '#08482d', tabontx: '#ffffff' },
  midnight: { name: 'Midnight', dark: true, pg: '14, 27, 46', tx: '#f3ebda', txc: '243, 235, 218', p: '#f3ebda', pt: 'rgb(14, 27, 46)', ptc: '14, 27, 46', s2: '#19293f', ac: '#ffd21f', onac: '#14120a', tabbg: '#f3ebda', tabtx: 'rgba(14, 27, 46, .78)', tabon: 'rgb(14, 27, 46)', tabontx: '#f3ebda' },
  pine: { name: 'Pine', dark: true, pg: '16, 39, 28', tx: '#eee2c8', txc: '243, 235, 218', p: '#eee2c8', pt: 'rgb(16, 39, 28)', ptc: '16, 39, 28', s2: '#1b3527', ac: '#f56b2a', onac: '#1d0d04', tabbg: '#eee2c8', tabtx: 'rgba(16, 39, 28, .78)', tabon: 'rgb(16, 39, 28)', tabontx: '#eee2c8' },
  plum: { name: 'Plum', dark: true, pg: '36, 20, 43', tx: '#efe5da', txc: '243, 235, 218', p: '#efe5da', pt: 'rgb(36, 20, 43)', ptc: '36, 20, 43', s2: '#34203c', ac: '#ff7ec3', onac: '#2a0a1c', tabbg: '#efe5da', tabtx: 'rgba(36, 20, 43, .78)', tabon: 'rgb(36, 20, 43)', tabontx: '#efe5da' },
  charcoal: { name: 'Charcoal', dark: true, pg: '27, 26, 24', tx: '#f0ebe1', txc: '243, 235, 218', p: '#f0ebe1', pt: 'rgb(27, 26, 24)', ptc: '27, 26, 24', s2: '#2a2825', ac: '#ff5a3c', onac: '#230a05', tabbg: '#f0ebe1', tabtx: 'rgba(27, 26, 24, .78)', tabon: 'rgb(27, 26, 24)', tabontx: '#f0ebe1' },
  sea: { name: 'Deep sea', dark: true, pg: '9, 44, 54', tx: '#f2ebdd', txc: '243, 235, 218', p: '#f2ebdd', pt: 'rgb(9, 44, 54)', ptc: '9, 44, 54', s2: '#12404c', ac: '#ff6f4d', onac: '#240b04', tabbg: '#f2ebdd', tabtx: 'rgba(9, 44, 54, .78)', tabon: 'rgb(9, 44, 54)', tabontx: '#f2ebdd' },
  wine: { name: 'Wine', dark: true, pg: '54, 15, 26', tx: '#f2e7d6', txc: '243, 235, 218', p: '#f2e7d6', pt: 'rgb(54, 15, 26)', ptc: '54, 15, 26', s2: '#4a1a28', ac: '#f4b63f', onac: '#221402', tabbg: '#f2e7d6', tabtx: 'rgba(54, 15, 26, .78)', tabon: 'rgb(54, 15, 26)', tabontx: '#f2e7d6' },
  espresso: { name: 'Espresso', dark: true, pg: '40, 27, 20', tx: '#f1e7d6', txc: '243, 235, 218', p: '#f1e7d6', pt: 'rgb(40, 27, 20)', ptc: '40, 27, 20', s2: '#3a2a20', ac: '#b9dc6a', onac: '#18230a', tabbg: '#f1e7d6', tabtx: 'rgba(40, 27, 20, .78)', tabon: 'rgb(40, 27, 20)', tabontx: '#f1e7d6' },
  varsity: { name: 'Varsity', dark: true, pg: '17, 22, 68', tx: '#efebe0', txc: '243, 235, 218', p: '#efebe0', pt: 'rgb(17, 22, 68)', ptc: '17, 22, 68', s2: '#1e2660', ac: '#c9f23f', onac: '#1a2305', tabbg: '#efebe0', tabtx: 'rgba(17, 22, 68, .78)', tabon: 'rgb(17, 22, 68)', tabontx: '#efebe0' },
  slate: { name: 'Slate', dark: true, pg: '28, 37, 43', tx: '#eef0e9', txc: '243, 235, 218', p: '#eef0e9', pt: 'rgb(28, 37, 43)', ptc: '28, 37, 43', s2: '#283640', ac: '#5fe3ab', onac: '#062418', tabbg: '#eef0e9', tabtx: 'rgba(28, 37, 43, .78)', tabon: 'rgb(28, 37, 43)', tabontx: '#eef0e9' },
  olive: { name: 'Olive', dark: true, pg: '37, 40, 22', tx: '#efead5', txc: '243, 235, 218', p: '#efead5', pt: 'rgb(37, 40, 22)', ptc: '37, 40, 22', s2: '#343821', ac: '#ff8c2e', onac: '#251103', tabbg: '#efead5', tabtx: 'rgba(37, 40, 22, .78)', tabon: 'rgb(37, 40, 22)', tabontx: '#efead5' },
  daynavy: { name: 'Daylight navy', dark: false, pg: '244, 238, 224', tx: '#0e1b2e', txc: '14, 27, 46', p: '#0e1b2e', pt: 'rgb(244, 238, 224)', ptc: '244, 238, 224', s2: '#e9e0cc', ac: '#ffd21f', onac: '#14120a', mark: '#0e1b2e', tabbg: '#0e1b2e', tabtx: 'rgba(244, 238, 224, .8)', tabon: 'rgb(244, 238, 224)', tabontx: '#0e1b2e' },
  daygreen: { name: 'Daylight green', dark: false, pg: '242, 238, 226', tx: '#10271c', txc: '16, 39, 28', p: '#10271c', pt: 'rgb(242, 238, 226)', ptc: '242, 238, 226', s2: '#e4e0cf', ac: '#f56b2a', onac: '#1d0d04', tabbg: '#10271c', tabtx: 'rgba(242, 238, 226, .8)', tabon: 'rgb(242, 238, 226)', tabontx: '#10271c' },
};
const DEFAULT_LOOK = 'midnight'; // dark navy with the yellow accent: Cameron's pick for the default (28 Nov 2026, compared with Daylight navy in the simulator)
const lookKey = () => (LOOKS[S.look] ? S.look : DEFAULT_LOOK);
const isDark = () => LOOKS[lookKey()].dark;
function applyTheme() {
  const k = lookKey(), L = LOOKS[k], d = document.documentElement;
  d.dataset.look = k; d.dataset.theme = L.dark ? 'dark' : 'light'; { const [r, g, b] = [1, 3, 5].map((i) => parseInt(L.p.slice(i, i + 2), 16)); d.dataset.p = (r * 299 + g * 587 + b * 114) / 1000 > 140 ? 'light' : 'dark'; } // is the contrast panel itself light or dark (White and green has a white one on a light page) // "dark"/"light" pick which of the older rules apply; the colours themselves are the variables below
  const v = { '--pgc': L.pg, '--bg': `rgb(${L.pg})`, '--text': L.tx, '--txc': L.txc, '--panel': L.s2, '--p': L.p, '--pt': L.pt, '--ptc': L.ptc, '--accent': L.ac, '--onac': L.onac, '--mark': L.mark || L.ac,
    '--tabbg': L.tabbg, '--tabtx': L.tabtx, '--tabon': L.tabon, '--tabontx': L.tabontx };
  for (const [name, val] of Object.entries(v)) d.style.setProperty(name, val);
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = `rgb(${L.pg})`;
}
applyTheme();

function baseState() { return { tab: 'plan', activeWeek: null, weeks: {}, tubs: {}, customRecipes: [], customIngredients: [], inbox: [], settings: { portion: 1, weight: 85, goal: 'build', proteinTarget: 180, snackProtein: 24, budget: 50, avoid: [] } }; }
function load() {
  const base = baseState();
  try { return { ...base, ...cleanState(JSON.parse(localStorage.getItem(KEY) || '{}')) }; } catch { return base; }
}
// v102: anything that comes from outside the app's own forms (a pasted backup, the copy saved to an account, a hand-edited save) is cut
// down to safe shapes before it is used: ids are plain letters and numbers, text has a length limit, lists have a size limit.
// Text is always shown through esc(), so this is the second lock on the door, not the only one.
function isShop(x) { return [...P.SHOPS, ...P.NEW_SHOPS].includes(x); } // a shop that is hidden just now is still a real choice: shopTotals falls back while it is
function cleanRolled(o) { return Object.fromEntries(Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {}).filter(([id, v]) => /^[a-z0-9_]{1,90}$/i.test(id) && ['half', 'most'].includes(v)).slice(0, 60)); }
// v107 settings: the kitchen, the allergens and what a meal is compared with. No kit saved = everything; an empty list is a real answer (no kit at all).
// What the calorie calculator was told. An answer that cannot be right is dropped, and the targets then follow weight and goal alone.
function cleanBody(st) {
  if ('sex' in st && !['m', 'f'].includes(st.sex)) delete st.sex; if ('activity' in st && !(typeof st.activity === 'string' && Object.hasOwn(P.ACTIVITY, st.activity))) delete st.activity;
  for (const k of ['age', 'height']) if (k in st && !(typeof st[k] === 'number' && st[k] >= P.BODY_LIMITS[k][0] && st[k] <= P.BODY_LIMITS[k][1])) delete st[k];
  if ('heightUnit' in st && st.heightUnit !== 'ft') delete st.heightUnit; if ('weightUnit' in st && st.weightUnit !== 'st') delete st.weightUnit;
}
function cleanMemory(st) {
  if ('kit' in st) { if (Array.isArray(st.kit)) st.kit = M.KIT.filter((k) => st.kit.includes(k)); else delete st.kit; }
  if ('people' in st && !(Number.isInteger(st.people) && st.people >= 1 && st.people <= M.MAX_PEOPLE)) delete st.people;
  if ('likes' in st) st.likes = M.likesOf(st);
  if ('allergens' in st) st.allergens = Array.isArray(st.allergens) ? Object.keys(M.ALLERGENS).filter((k) => st.allergens.includes(k)) : [];
  cleanBody(st); if ('calcAsked' in st && st.calcAsked !== true) delete st.calcAsked;
  if ('savedVs' in st && !['meal-deal', 'takeaway'].includes(st.savedVs)) delete st.savedVs;
  if ('savedClubcard' in st) st.savedClubcard = st.savedClubcard === true;
  if ('takeawayPrice' in st && !(typeof st.takeawayPrice === 'number' && st.takeawayPrice >= 1 && st.takeawayPrice <= 100)) delete st.takeawayPrice;
}
function cleanState(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
  const out = {}; for (const k of Object.keys(o)) if (!['__proto__', 'constructor', 'prototype'].includes(k)) out[k] = o[k];
  const str = (v, n) => String(v ?? '').slice(0, n); const arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);
  const idOk = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,90}$/.test(id); const word = (v, d) => (typeof v === 'string' && /^[A-Za-z0-9 _&-]{1,30}$/.test(v) ? v : d);
  if ('customRecipes' in out) out.customRecipes = arr(out.customRecipes, 300).filter((r) => r && typeof r === 'object' && idOk(r.id) && arr(r.slots, 6).some((x) => typeof x === 'string')).map((r) => ({ ...r, name: str(r.name, 120) || 'Recipe', source: str(r.source, 120), notes: str(r.notes, 2000), ...(r.short ? { short: str(r.short, 40) } : {}), reheat: word(r.reheat, 'microwave'),
    slots: arr(r.slots, 6).filter((x) => typeof x === 'string' && /^[a-z]{1,12}$/.test(x)), method: arr(r.method, 60).map((m) => str(m, 1500)), equipment: arr(r.equipment, 10).map((x) => str(x, 40)), ...(r.either ? { either: arr(r.either, 10).map((x) => str(x, 40)) } : {}), ingredients: arr(r.ingredients, 80).filter((x) => x && idOk(x.id)).map((x) => ({ ...x, qty: +x.qty || 0 })) })).filter((r) => r.slots.length);
  if ('customIngredients' in out) out.customIngredients = arr(out.customIngredients, 500).filter((i) => i && typeof i === 'object' && idOk(i.id)).map((i) => ({ ...i, name: str(i.name, 120) || 'Ingredient', unit: word(i.unit, 'g'), category: word(i.category, 'other'), store: word(i.store, 'cupboard'), protein: +i.protein || 0, packs: arr(i.packs, 30) }));
  if ('inbox' in out) out.inbox = arr(out.inbox, 200).filter((x) => x && typeof x === 'object' && /^https?:\/\//i.test(String(x.url || ''))).map((x) => ({ url: str(x.url, 600), note: str(x.note, 400), added: str(x.added, 10) }));
  if ('weeks' in out) { const w = {}; if (out.weeks && typeof out.weeks === 'object' && !Array.isArray(out.weeks)) for (const k of Object.keys(out.weeks)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && out.weeks[k] && typeof out.weeks[k] === 'object') { w[k] = out.weeks[k]; if ('shop' in w[k] && !isShop(w[k].shop)) delete w[k].shop; if ('rolled' in w[k]) w[k].rolled = cleanRolled(w[k].rolled); } out.weeks = w; }
  if ('settings' in out) { const st = out.settings && typeof out.settings === 'object' && !Array.isArray(out.settings) ? { ...out.settings } : {}; delete st.__proto__; st.avoid = arr(st.avoid, 40).filter((x) => typeof x === 'string' && x.length <= 30); if ('avoidText' in st) st.avoidText = arr(st.avoidText, 40).map((x) => str(x, 40).toLowerCase()).filter(Boolean); if ('preferredShop' in st && !isShop(st.preferredShop)) delete st.preferredShop; cleanMemory(st); out.settings = { ...baseState().settings, ...st }; }
  if ('look' in out && typeof out.look !== 'string') delete out.look;
  if ('setupFirst' in out && out.setupFirst !== true) delete out.setupFirst;
  if ('streak' in out) { const k = out.streak || {}, n = (v) => Math.min(5000, Math.max(0, Math.floor(+v) || 0)); out.streak = { weeks: n(k.weeks), best: n(k.best), lastWeek: /^\d{4}-\d{2}-\d{2}$/.test(k.lastWeek) ? k.lastWeek : null }; }
  if ('weightAsk' in out && !(typeof out.weightAsk === 'number' && out.weightAsk >= 30 && out.weightAsk <= 200)) delete out.weightAsk;
  if ('tab' in out && !['home', 'plan', 'shop', 'cook', 'more', 'recipes', 'pantry', 'settings', 'lockin'].includes(out.tab)) out.tab = 'home';
  if ('library' in out) out.library = arr(out.library, 2000).filter(idOk);
  return out;
}
function syncable() { const { tab, search, planSearch, planFilter, pantrySearch, pantryRestOpen, ideasOpen, ideaTag, ...rest } = S; return rest; }
// What only says where this phone is or has been is not an edit (planOf). Nor is an empty list, made ready by opening a page.
const edits = () => JSON.stringify(planOf(S), (k, v) => (v && typeof v === 'object' && !Object.keys(v).length ? undefined : v));
let lastEdits = edits(), kept = null; try { kept = localStorage.getItem(KEY); } catch {} // kept: what this tab last read or wrote
function saveHere(now = edits()) { lastEdits = now; S.pair = pairUp(); const why = savePhone(KEY, S); if (!why) { kept = localStorage.getItem(KEY); stored(); } if (why !== cannotSave) { cannotSave = why; drawCannotSave(); } } // housekeeping the app does by itself: it does not make this phone's copy the newest one
function save(tick) { // save(true): a tick on the shopping list. It is an edit, but not a change to the plan (S.planEdit)
  carryOn(); // basics that follow a change into next week go with it: found out later, by looking at next week, they would count as an edit of their own
  const now = edits(), edited = now !== lastEdits;
  if (edited) { const last = S.updatedAt; S.updatedAt = stampAfter(last); S.planEdit = tick === true ? S.planEdit || last : S.updatedAt; if (tick !== true) timeIt(S); if (cloud.enabled && !cloud.user && !signedInHere() && S.settings?.onboarded) S.signedOutEdits = 1; } // used on sign-in: this phone was changed signed out, so ask before replacing its plan
  if (edited && S.owner && (cloud.user ? cloud.user.id === S.owner : signedInHere())) guestChanged(S.owner);
  saveHere(now); if (edited) { pushStateSoon(syncable); if (syncAgain) syncLater(1500); } notePlanned(); // a change does not wait for the next try
}
// The phone would not save (full, or the browser blocks it): one box at the top of the page until it saves again or they tap OK. Told once, then left alone.
let cannotSave = '', cannotSaveSeen = false;
function drawCannotSave() { document.getElementById('cannotsave')?.remove(); if (cannotSave && !cannotSaveSeen) document.getElementById('view').insertAdjacentHTML('afterbegin', `<div class="bad-box" id="cannotsave">${cannotSaveText(cannotSave, !!cloud.user)}<br><button class="btn ghost" data-action="cannot-save-ok" style="margin-top:8px">OK</button></div>`); }
// FU£L open twice (two tabs, or a tab and the home-screen icon): each holds the whole plan, so this one takes what the other has saved before it saves anything itself. Only its own place on screen stays.
function takeOtherTab() {
  freshNote(); // the plan and the note of what the account has go together
  let raw = null, o; try { raw = localStorage.getItem(KEY); if (!raw || raw === kept) return; o = cleanState(JSON.parse(raw)); } catch { return; }
  const { tab, search, planSearch, planFilter, pantrySearch, pantryRestOpen, ideasOpen, ideaTag, prevTab, activeWeek, weeks } = S; for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, baseState(), o, { tab, search, planSearch, planFilter, pantrySearch, pantryRestOpen, ideasOpen, ideaTag, prevTab, activeWeek: o.weeks?.[activeWeek] ? activeWeek : o.activeWeek }); kept = raw;
  for (const [k, w] of Object.entries(weeks)) if (S.weeks[k]) { for (const x of Object.keys(w)) delete w[x]; S.weeks[k] = Object.assign(w, S.weeks[k]); } // the same week, for a question that is still on screen about it
  bustCaches(); setupWeeks(() => {}); lastEdits = edits(); planAdd = null; hideUndo(); applyTheme(); if (document.hidden || !document.activeElement?.matches('input, textarea')) render(); // nothing is written here, or two tabs would answer each other for ever
  if (S.settings.onboarded && introOpen()) closeIntro();
}

// ---------- the free first week, and who can use the app ----------
// v113, once config.js has the CHECKOUT_TRIAL links: set-up and planning are free with no account. To shop and cook the week, they start the free week (a card on
// Stripe, charged by itself when it ends) or pay straight away: the door, shown when they leave Plan with a week planned (S.trial.card, S.trial.asked).
// Before those links exist, and for anybody whose free week had already started, it is the old free week, below.
// Everyone gets every feature free: no account, no card. Since v86 the clock starts at the first PLANNED week (7+ meals), not at
// first open, and always ends on a Sunday night (insights.trialEndFor), so nobody is cut off mid-week with a list half ticked.
// Then FU£L Premium by the month or the year, or free for life once 3 mates have planned a week with their code. A creator's code makes
// it longer (S.trial.days: CREATOR_TRIAL_DAYS in config.js, given by growth.js codeKind). Saves from before v86 keep S.stepPlanned as their planAt; the old end
// (first open + 7 days) still counts if it is later, so nobody's free week got shorter.
const TRIAL_DAYS = 7;
const trialLink = (k) => (CONFIG.CHECKOUT_TRIAL || {})[k] || '';
const cardTrial = () => !iapWanted() && !!(trialLink('yearly') || trialLink('monthly')); // the website's free week takes a card first
const cardWeek = () => cardTrial() && (!!S.trial?.card || !trialPlanAt()); // and that is the one this person gets
function trialStart() { if (!S.trial?.start) { S.trial = { start: new Date().toISOString() }; saveHere(lastEdits); } return S.trial.start; }
const trialPlanAt = () => S.trial?.planAt || S.stepPlanned || null;
function trialEnd() {
  if (S.trial?.card) return null;
  const t = S.trial || {}; const e = trialEndFor({ planAt: trialPlanAt(), planWeek: t.planWeek || null, days: t.days || TRIAL_DAYS }); if (!e) return null;
  const old = t.start ? new Date(Date.parse(t.start) + TRIAL_DAYS * 86400000) : null; return old && old > e ? old : e;
}
function trialLeft() { const e = trialEnd(); if (!e) return TRIAL_DAYS; return Math.max(0, Math.ceil((e.getTime() - Date.now()) / 86400000)); }
const trialActive = () => { if (S.trial?.card) return !S.trial.asked; const e = trialEnd(); return !e || Date.now() < e.getTime(); };
const trialTotalDays = () => { const e = trialEnd(), a = trialPlanAt(); return e && a ? Math.max(TRIAL_DAYS, Math.round((e.getTime() - Date.parse(a)) / 86400000)) : TRIAL_DAYS; };
const trialDay = () => Math.min(trialTotalDays(), Math.max(1, trialTotalDays() - trialLeft() + 1));
const dayName = (d) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(d - Date.now() > 180 * 864e5 ? { year: 'numeric' } : {}) }).replace(',', ''); // the year once it is months away: a yearly plan renews on today's date
const onTrial = () => cloud.enabled && !tiered() && !paidUp() && !matesUnlocked() && trialActive();
// The free week, said plainly wherever it matters: which day you're on, when it ends, and that nothing is charged by itself.
function trialSegs() { const n = trialTotalDays(), d = trialEnd() ? trialDay() : 0; return `<div class="fw-seg" style="grid-template-columns:repeat(${n},1fr)">${Array.from({ length: n }, (_, i) => `<i class="${i < d ? 'on' : ''}${i === d - 1 ? ' now' : ''}"></i>`).join('')}</div>`; }
function freeWeekCard() {
  if (!onTrial() || !trialEnd()) return ''; // v87: nothing about free weeks or upgrading until they have planned a week (the clock only starts then)
  const left = trialLeft(), soon = left <= 2;
  const head = soon ? (left === 1 ? 'Last free day' : '2 free days left') : `Free week · ${left} day${left === 1 ? '' : 's'} left`;
  return `<div class="freeweek ${soon ? 'soon' : ''}" id="freeweek"><div class="fw-top"><span class="fw-eyebrow">${ic('gift', 15)}${head}</span><button class="fw-more" data-action="trial">How it works</button></div>${trialSegs()}
    <button class="btn block fw-upgrade" data-action="buy-open">See Premium${canSell() ? `<span>${fromTxt()}. Cancel any time.</span>` : ''}</button></div>`;
}
const matesUnlocked = () => !!S.mate?.unlocked;
// What it costs, and whether there is a way to pay. In the iPhone app that is Apple's price and Apple's sheet (iap.js), never Stripe.
// On the website it is a Stripe subscription, at the prices in config.js, worked out by the same sums as the iPhone paywall.
const webPrice = (k, period) => { const c = CONFIG.PRICES || {}, code = c.currency || 'GBP', n = c[k]; return n > 0 ? { product: { identifier: k, price: n, currencyCode: code, priceString: new Intl.NumberFormat('en-GB', { style: 'currency', currency: code }).format(n), subscriptionPeriod: period } } : null; };
const webPlans = () => planFacts({ yearly: webPrice('yearly', 'P1Y'), monthly: webPrice('monthly', 'P1M') });
const plansNow = () => (iapWanted() ? iapPlans() : webPlans());
const fromTxt = () => { const p = plansNow(); return p.yearly ? `${esc(p.yearly.perMonth)} a month, billed ${esc(p.yearly.price)} a year` : ''; };
const webLink = (k) => (CONFIG.CHECKOUT || {})[k] || '';
const canSell = () => iapWanted() || cardTrial() || !!(webLink('yearly') || webLink('monthly'));
const paidUp = () => cloud.enabled && hasAccess(); // an account with access: bought, a code, or claimed mates
function canUse() { return !cloud.enabled || tiered() || hasAccess() || trialActive() || matesUnlocked() || !canSell(); } // with nothing on sale yet, nobody is locked out of a plan they cannot pay to keep
// ---------- v104: the iPhone app has a free version and FU£L Premium (an Apple subscription, iap.js). The website keeps the free week and the door. ----------
// Free, for good: set-up, this week's plan from the core recipes, the list for one supermarket, cooking. Premium: price comparison, planning
// ahead and the check-in, swaps, your own targets, every recipe, progress, colours. Locked things stay on screen with a lock; tapping one
// opens the paywall (an element with data-lock="<why>" is caught first thing in onAction). Bought on the web, a code or the mates unlock = Premium.
const tiered = () => cloud.enabled && iapWanted();
const premium = () => !tiered() || paidUp() || matesUnlocked() || !!storePremium();
const isLocked = () => tiered() && !premium();
const lockAttr = (why) => (isLocked() ? ` data-lock="${why}"` : '');
const lockMark = () => (isLocked() ? `<span class="lockic" aria-label="Premium">${ic('lock', 14)}</span>` : '');
// Free: one week at a time. This week always; next week Friday to Sunday, when it is the week worth planning (Cameron kept this, 28 Nov 2026). Premium: next week any day.
const weekLocked = (k) => isLocked() && k === S.nextMon && ![0, 5, 6].includes(new Date().getDay());
// Free: the list is for one supermarket, the one picked (Shop or Settings), or the week's own until one is picked. Premium: any, per week.
const shopFor = (w) => (premium() ? (P.SHOPS.includes(w.shop) ? w.shop : S.settings.preferredShop) : S.settings.myShop || w.shop); // no shop picked for the week: the one they always use, if they have said so; shopTotals falls back to the cheapest
// v87: someone who has never put a meal in any week is still "new". New people open on Plan (not Home) and see one clear first step.
const everPlanned = () => !!S.stepPlanned || Object.values(S.weeks || {}).some((w) => Object.values(w.portions || {}).some((n) => n > 0));
// "Planned a week" (the goal the launch plan counts): a week with at least 7 meals in it. It also starts the free-week clock.
function notePlanned() {
  if (S.stepPlanned) return;
  const key = Object.keys(S.weeks || {}).sort().find((k) => Object.values(S.weeks[k].portions || {}).reduce((t, n) => t + n, 0) >= 7);
  if (!key) return;
  S.stepPlanned = new Date().toISOString(); S.trial = { ...(S.trial || {}), planAt: S.stepPlanned, planWeek: key, ...(cardTrial() ? { card: true } : {}) }; track('planned');
  saveHere(lastEdits);
  refreshTrialPill();
}

// ING(), RAW() and REC() are asked for dozens of times per tap, so each remembers its last answer and rebuilds only when what it is made from changes.
// The keys: the data arrays themselves (replaced on load), the custom lists (replaced or pushed to), the tweaks and the two targets. Never the week (v94).
// Anything NEW that edits a recipe or ingredient object in place must call bustCaches().
let ING_C = { a: null, b: null, n: -1, list: [] };
const ING = () => { const a = DATA.ingredients, b = S.customIngredients || []; if (ING_C.a !== a || ING_C.b !== b || ING_C.n !== b.length) ING_C = { a, b, n: b.length, list: a.concat(b) }; return ING_C.list; };
// Personal tweaks: S.tweaks[recipeId] = { drop: [ingredientId], add: [{ id, qty }] } (qty per portion). Applied to the user's copy of any recipe.
// Sensible stand-ins offered when an ingredient is left out (same unit only, checked at render time).
const SWAPS = {
  breadcrumbs: ['oats', 'parmesan', 'flour'], cottage_cheese: ['skyr', 'cheddar'], skyr: ['cottage_cheese'], cheddar: ['parmesan', 'cottage_cheese'], parmesan: ['cheddar'],
  chicken_breast: ['chicken_thigh', 'chicken_mince', 'turkey_mince', 'salmon', 'prawns'], chicken_thigh: ['chicken_breast'], chicken_mince: ['turkey_mince', 'pork_mince_5', 'beef_mince_5'],
  beef_mince_5: ['turkey_mince', 'pork_mince_5', 'chicken_mince', 'red_lentils'], pork_mince_5: ['turkey_mince', 'beef_mince_5', 'chicken_mince'], turkey_mince: ['chicken_mince', 'beef_mince_5', 'pork_mince_5'],
  tuna: ['salmon', 'prawns', 'chicken_breast'], salmon: ['tuna', 'prawns', 'chicken_breast'], prawns: ['chicken_breast', 'salmon'],
  penne: ['basmati', 'rice_noodles', 'baby_potatoes', 'sweet_potato'], basmati: ['penne', 'rice_noodles', 'baby_potatoes'], rice_noodles: ['basmati', 'penne'],
  sweet_potato: ['baby_potatoes', 'basmati'], baby_potatoes: ['sweet_potato', 'basmati'], bread: ['wrap', 'pitta'], wrap: ['pitta', 'bread'], pitta: ['wrap', 'bread'], corn_tortilla: ['wrap'],
  mushrooms: ['pepper', 'spinach', 'broccoli'], spinach: ['broccoli', 'frozen_peas', 'mixed_veg'], broccoli: ['mixed_veg', 'frozen_peas', 'spinach'], frozen_peas: ['sweetcorn', 'mixed_veg'], mixed_veg: ['broccoli', 'frozen_peas'],
  kidney_beans: ['black_beans', 'chickpeas'], black_beans: ['kidney_beans', 'chickpeas'], chickpeas: ['black_beans', 'kidney_beans', 'red_lentils'], red_lentils: ['chickpeas'],
  light_mayo: ['skyr'], coconut_milk: ['milk'], banana: ['frozen_blueberries', 'frozen_mango'],
};
// Never a food you have switched off, by its own name or as what is really bought for it. `chosen` stays, so one picked before that can still be taken out.
function swapsFor(fromId, chosen) { const from = ingById(fromId), mine = S.settings.allergens || [], off = (id) => isAvoided({ name: '', ingredients: [{ id }] }) || (DATA.allergens?.[id] || []).some((a) => mine.includes(a)); return (SWAPS[fromId] || []).map(ingById).filter((it) => it && from && it.unit === from.unit && (it.id === chosen || !off(it.id))); }
const KW_STOP = new Set(['frozen', 'fresh', 'dried', 'low', 'fat', 'grated', 'chunks', 'tin', 'tins', 'mature', 'lean', 'fillets', 'fillet', 'paste', 'powder', 'plain', 'golden', 'light', 'mixed', 'baby', 'red', 'green', 'cherry', 'boneless', 'chopped', 'your', 'pick', 'skinless', 'whole', 'large', 'small', 'tinned', 'canned']);
// The word a method step would use for an ingredient: first meaningful word of its name, singular. "Golden breadcrumbs" → breadcrumb.
function keywordFor(it) { const words = (it?.name || '').toLowerCase().replace(/\(.*?\)/g, '').split(/[^a-z]+/).filter((w) => w.length >= 4 && !KW_STOP.has(w)); const w = words[0] || ''; return w.endsWith('oes') ? w.slice(0, -2) : w.replace(/s$/, ''); }
// Does a cooking step use this food? It may call it by any word in its name: "rice" is the basmati, "oil" the vegetable oil. Whole words only, so "boil" is not oil.
const KW_LOOSE = new Set(['spring', 'water', 'cheese', 'cut', 'hot', 'and', 'for', 'with']);
function inStep(low, it) { const kw = keywordFor(it); return (!!kw && low.includes(kw)) || (it?.name || '').toLowerCase().replace(/\(.*?\)/g, '').split(/[^a-z]+/).some((w) => w.length > 2 && !KW_STOP.has(w) && !KW_LOOSE.has(w) && new RegExp(`\\b${w.replace(/s$/, '')}(?:e?s)?\\b`).test(low)); }
function applyTweak(r) {
  const t = S.tweaks && S.tweaks[r.id]; if (!t || (!(t.drop || []).length && !(t.add || []).length)) return r;
  const drop = new Set(t.drop || []);
  // A stand-in takes the place of what it replaces; anything else added goes on the end.
  const ingredients = r.ingredients.flatMap((x) => { if (!drop.has(x.id)) return [x]; const sw = (t.add || []).find((a) => a.for === x.id); return sw ? [{ id: sw.id, qty: sw.qty, ...(x.side ? { side: true } : {}) }] : []; }).concat((t.add || []).filter((x) => !x.for).map((x) => ({ id: x.id, qty: x.qty })));
  // Rewrite the method so it still reads right: steps that mention a dropped ingredient say so; a swap says what to use instead; extras get a step of their own.
  const notes = (t.drop || []).map((d) => { const from = ingById(d); const sw = (t.add || []).find((x) => x.for === d); const to = sw && ingById(sw.id); return { kw: keywordFor(from), text: to ? `use ${to.name.toLowerCase()} instead of ${(from?.name || d).toLowerCase()}` : `skip the ${(from?.name || d).toLowerCase()}` }; }).filter((n) => n.kw);
  let touched = false;
  const method = r.method.map((step) => { const low = step.toLowerCase(); const hits = notes.filter((n) => low.includes(n.kw)); if (!hits.length) return step; touched = true; return `${step} (${hits.map((h) => h.text).join('; ')})`; });
  for (const n of notes) if (!r.method.some((st) => st.toLowerCase().includes(n.kw))) { method.push(`${n.text[0].toUpperCase()}${n.text.slice(1)}.`); touched = true; }
  for (const x of (t.add || []).filter((x) => !x.for)) { const it = ingById(x.id); method.push(`Add the ${(it?.name || x.id).toLowerCase()} (${P.fmtQty(x.qty, it?.unit || '')} a portion): stir it in at the end, or put it on top when eating.`); touched = true; }
  return { ...r, ingredients, method, tweaked: true, tweakedMethod: touched };
}
let RAW_C = { a: null, b: null, n: -1, t: '', ing: null, list: [] };
const RAW = () => { const a = DATA.recipes, b = S.customRecipes || [], t = JSON.stringify(S.tweaks || {}), ing = ING(); if (RAW_C.a !== a || RAW_C.b !== b || RAW_C.n !== b.length || RAW_C.t !== t || RAW_C.ing !== ing) RAW_C = { a, b, n: b.length, t, ing, list: a.concat(b).map((r) => P.riceKeeps(applyTweak(r), ing)) }; return RAW_C.list; };
const RAW_ORIGINAL = (id) => DATA.recipes.concat(S.customRecipes).find((r) => r.id === id);
let SCALED = { key: '', raw: null, list: null };
// Forget everything worked out from recipes, ingredients, tweaks or settings. Cheap to call; the next draw rebuilds what it needs.
function bustCaches() { ING_C = { a: null, b: null, n: -1, list: [] }; RAW_C = { a: null, b: null, n: -1, t: '', ing: null, list: [] }; SCALED = { key: '', raw: null, list: null }; META.clear(); }
const rawById = () => { const list = RAW(); return (RAW_C.byId ||= Object.fromEntries(list.map((r) => [r.id, r]))); };
const sizeTargets = (kcal = S.settings.kcalTarget, protein = S.settings.proteinTarget) => ({ kcal: kcal || 0, protein: protein || 0 });
// Every recipe at its size for this person (v94, P.sizeAll): one size per recipe from the two targets, protein first, carbs to the calories,
// never more than 1.5× the recipe as written. The same list feeds the picker tiles, the Recipes list, the week grid, Shop and Cook, so a
// meal's numbers never move as meals are picked. Rebuilt when the recipes, the tweaks or the targets change; never when the week does.
const REC = () => {
  const raw = RAW(), t = sizeTargets(), key = `${t.kcal}|${t.protein}`;
  if (SCALED.key !== key || SCALED.raw !== raw) { SCALED = { key, raw, list: P.sizeAll(raw, t, ING()) }; META.clear(); }
  return SCALED.list;
};
// The sizes a week's meals get at a pair of targets, as one string: setTargets asks whether the portions really changed.
function weekSizes(w, kcal, protein) { const ing = ING(), raw = rawById(); return Object.entries(w?.portions || {}).filter(([id, n]) => n > 0 && raw[id]).map(([id]) => { const f = P.sizeFor(raw[id], sizeTargets(kcal, protein), ing); return `${id}:${f.p}/${f.c}`; }).join(','); }
const inLibrary = (id) => !S.library || S.library.includes(id);
const ingById = (id) => ING().find((i) => i.id === id);
const noThighs = () => avoidedIds().has('chicken_thigh') || (S.settings.avoidText || []).some((t) => /thigh/.test(t)); // then the thigh switch in Settings never buys them
// What actually gets bought for an ingredient id: the week's fruit pick, thighs instead of breast.
function resolveFor(w, thigh = S.settings.preferThigh) { // thigh can be passed in so a what-if price never has to flip the real setting
  thigh = thigh && !noThighs();
  return (id) => {
    if (id === 'chicken_breast' && thigh) return 'chicken_thigh';
    if (id === 'milk' && S.settings.milk && S.settings.milk !== 'milk' && ingById(S.settings.milk)) return S.settings.milk; // oat / almond / soya instead of dairy
    return id; // choice ingredients (e.g. frozen fruit) are split across the picked options in shopNeeds
  };
}
const recById = (id) => REC().find((r) => r.id === id);
const asBought = (r) => { const res = resolveFor(W()); return { ...r, ingredients: r.ingredients.map((x) => ({ ...x, id: res(x.id) })) }; }; // the recipe with the milk and chicken Shop buys, for the lists people cook from
// Ingredients the Pantry should list: everything used by the recipes in your library (after tweaks and the thigh switch),
// the options behind any choice ingredient, plus anything already ticked or marked "use up" this week so nothing vanishes.
// The rest of the catalogue stays as the price store for recipes added later.
function pantryIds(w) {
  const ids = new Set(); const res = resolveFor(w);
  for (const r of RAW()) {
    if (!inLibrary(r.id) && !Object.values(S.weeks).some((wk) => wk.portions?.[r.id] || wk.snacks?.[r.id])) continue;
    for (const x of r.ingredients || []) { ids.add(x.id); ids.add(res(x.id)); const it = ingById(x.id); for (const c of it?.choices || []) ids.add(c); }
  }
  for (const id of Object.keys(w.pantry || {})) ids.add(id);
  for (const id of Object.keys(w.useUp || {})) ids.add(id);
  for (const e of extras(w)) ids.add(e.id);
  return ids;
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hue = (id) => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

// ---------- weeks ----------
const iso = (d) => d.toISOString().slice(0, 10);
function mondayOf(date) { const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return iso(d); }
const DAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
// v88: small line icons beside labels (same stroke style as the tab bar). Decorative: aria-hidden.
const ICON = {
  cal: '<rect x="3.5" y="4.5" width="17" height="16" rx="3.5"/><path d="M8 2.8v3.4M16 2.8v3.4M3.5 9.5h17"/>',
  basket: '<path d="M4.5 9h15l-1.3 9.2a2 2 0 0 1-2 1.8H7.8a2 2 0 0 1-2-1.8z"/><path d="M8.5 9 11 4M15.5 9 13 4M9.5 13v3.5M14.5 13v3.5"/>',
  pan: '<path d="M3.5 11.5h17v2a6.5 6.5 0 0 1-6.5 6.5h-4a6.5 6.5 0 0 1-6.5-6.5z"/><path d="M8.5 3.5c-1 1.2 1 2.3 0 3.5M12 3.5c-1 1.2 1 2.3 0 3.5M15.5 3.5c-1 1.2 1 2.3 0 3.5"/>',
  flame: '<path d="M12 3c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-1.5.5-2.5 1.2-3.3.3 1 .9 1.6 1.8 1.8C10.5 8 11 5.5 12 3z"/>',
  pound: '<path d="M15.5 6.5a3.5 3.5 0 0 0-6.5 1.8V15l-2 2.5h10M7.5 12.5h6"/>',
  tub: '<rect x="3.5" y="8" width="17" height="12" rx="2"/><path d="M3.5 11.5h17M8 8V5.5h8V8"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/>',
  gift: '<path d="M20 12v8H4v-8M2 7h20v5H2zM12 7v13M12 7c-2-4-7-3-5 0M12 7c2-4 7-3 5 0"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/>',
  scale: '<path d="M12 3v3M4 20h16M6 20V9h12v11M9 13h6"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v16H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5V4.5M8 6h8"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  go: '<path d="M7 17 17 7M9 7h8v8"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  share: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
  user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  plate: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};
const KIT_ICON = {
  hob: '<rect x="3.5" y="4" width="17" height="16" rx="3"/><circle cx="8.5" cy="9" r="2"/><circle cx="15.5" cy="9" r="2"/><circle cx="8.5" cy="15" r="2"/><circle cx="15.5" cy="15" r="2"/>',
  oven: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M3.5 8.5h17M7 6h.01M10.5 6h.01"/><rect x="7" y="11.5" width="10" height="6" rx="1.2"/>',
  microwave: '<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><rect x="5.5" y="8.5" width="9" height="7" rx="1.2"/><path d="M18 9h.01M18 12h.01M18 15h.01"/>',
  'air-fryer': '<path d="M6 20.5h12a2 2 0 0 0 2-2V10a6.5 6.5 0 0 0-6.5-6.5h-3A6.5 6.5 0 0 0 4 10v8.5a2 2 0 0 0 2 2zM4 12h16"/><path d="M9.5 15.5h5M9 8h.01M12 8h.01M15 8h.01"/>',
  'slow cooker': '<path d="M4 11h16v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM5.5 11a6.5 5 0 0 1 13 0M12 6V4M2 13.5h2M20 13.5h2M12 15.5h.01"/>',
};
const kitIcon = (k) => `<svg class="ico" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${KIT_ICON[k]}</svg>`;
const ic = (k, s = 18) => `<svg class="ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
// v88: one solid colour per meal (planner.mealColours). Pass the week's map so two meals in one week never share a colour.
function weekColours(w) { const ids = new Set(); for (const day of w.grid || []) for (const v of Object.values(day)) { if (P.isRecipeCell(v)) ids.add(v); else if (P.isTub(v)) ids.add(P.tubRecipe(v)); } return P.mealColours([...ids]); }
// v100: a meal's colour is one of eight tones made from the look's own colours (styles.css --t0..--t7), not a rainbow.
const toneOf = (id, map) => { const c = (map && map.get(id)) || P.mealColour(id); const i = P.MEAL_COLOURS.findIndex(([bg]) => bg === c.bg); return i < 0 ? 0 : i; };
const mealStyle = (id, map) => { const i = toneOf(id, map); return `background:var(--t${i});color:var(--t${i}f)`; };
// Every recipe shows a real photo of a similar dish, pinned by its "photo" key (img/meals/<photo>.jpg; source and licence for each in
// img/meals/credits.json, shown on credits.html). They are exactly the ones v103 shows (Cameron, 29 Dec 2026), and some dishes share one.
// A recipe of the person's own has none and shows a plain plate. tests/meal-photos.test.mjs keeps it that way.
const photoOf = (r) => { const k = r && (r.photo || RAW().find((x) => x.id === r.id)?.photo); return k && k !== 'placeholder' ? `img/meals/${k}.jpg` : ''; };
const photoImg = (r, cls = '') => { const src = photoOf(r); return src ? `<img class="mph ${cls}" src="${src}" alt="" loading="lazy" decoding="async">` : `<span class="mph none ${cls}" aria-hidden="true">${ic('plate', cls === 'thumb' ? 20 : 34)}</span>`; };
const cellStyle = (id) => mealStyle(id);   // the old name, kept for the snack chips and anything else that still calls it
const cookShort = (w) => { const c = cookDate(w, S.activeWeek); return `${DAY_FULL[new Date(c + 'T00:00:00Z').getUTCDay() === 0 ? 6 : new Date(c + 'T00:00:00Z').getUTCDay() - 1]} ${fmtDate(c)}`; };
// The cook-day chips: Tonight / Tomorrow for this week, day names otherwise; gone days disabled (Sunday = the Sunday before the week).
function cookDayChips(w) {
  const t = todayISO(), tm = addDays(t, 1);
  const days = [6, 0, 1, 2, 3, 4, 5].map((i) => ({ i, date: i === 6 ? addDays(S.activeWeek, -1) : addDays(S.activeWeek, i) })); // in date order: a Sunday cook is the Sunday before the week
  return `<div class="day-pick">${days.map(({ i, date }) => { const gone = date < t; const label = date === t ? 'Tonight' : date === tm ? 'Tomorrow' : P.DAYS[i]; return `<button data-action="cookday" data-day="${i}" class="${w.cookDay === i ? 'on' : ''}${gone ? ' gone' : ''}" ${gone ? 'disabled' : ''} title="${i === 6 ? 'The Sunday before the week' : ''}">${label}</button>`; }).join('')}</div>`;
}
// The date you actually cook for this week: a Sunday cook is the Sunday before the week starts.
function cookDate(w, key) { return w.cookDay === 6 ? addDays(key, -1) : addDays(key, w.cookDay); }
// "today (Tue 20 Oct)", "tomorrow (Wed 21 Oct)" or "on Sunday 18 Oct": the cook day as a person would say it.
function cookLabel(w, key) { const c = cookDate(w, key), t = todayISO(); const d = `${new Date(c + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })} ${fmtDate(c)}`; return c === t ? `today, ${d}` : c === addDays(t, 1) ? `tomorrow, ${d}` : `on ${d}`; }
function addDays(isoDate, n) { const d = new Date(isoDate + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
// '20 Sep 2026' or '6–13 Sep 2026' from ISO dates (the house style says 'Sep', the locale says 'Sept')
function dateRange(dates) { const v = [...new Set(dates.filter(Boolean))].sort(); if (!v.length) return ''; const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const [a, z] = [v[0], v[v.length - 1]].map((x) => x.split('-').map(Number)); return a.join() === z.join() ? `${a[2]} ${M[a[1] - 1]} ${a[0]}` : `${a[2]}${a[1] !== z[1] ? ' ' + M[a[1] - 1] : ''}${a[0] !== z[0] ? ' ' + a[0] : ''}–${z[2]} ${M[z[1] - 1]} ${z[0]}`; }
// When the prices on one shop's list were read: its own packs, plus the other shops' packs for anything it doesn't sell.
function listDates(T, b) { return [...b.lines.map((l) => l.pack?.checked), ...b.notSold.map((m) => { let best = null; for (const o of T.ranked) { if (o === b) continue; const l = o.lines.find((x) => x.id === m.id); if (l && (!best || l.cost < best.cost)) best = l; } return best?.pack?.checked; })]; }
function fmtDate(isoDate) { const d = new Date(isoDate + 'T00:00:00Z'); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
// Today as a local calendar day (same trick as mondayOf; iso(new Date()) is a day behind just after midnight in BST).
const todayISO = () => { const d = new Date(); return iso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); };
// Optional use-by dates: S.useBy = { ingredientId: 'YYYY-MM-DD' }. Lives outside the weeks because the food does. Absent = none, so old saved data just works.
const perishable = (it) => !!it && !it.staple && it.category !== 'tin';
function useByDue() { const t = todayISO(); return Object.entries(S.useBy || {}).map(([id, date]) => ({ id, date, it: ingById(id), ...(P.useByState(date, t) || {}) })).filter((x) => x.it && (x.state === 'soon' || x.state === 'past')).sort((a, b) => a.days - b.days); }
// A date only makes sense while the thing is ticked as "got it" in some week; once it is unticked everywhere the date goes too.
function dropUseBy(id) { if (S.useBy && ![S.thisMon, S.nextMon].some((k) => S.weeks[k]?.pantry?.[id] !== undefined)) delete S.useBy[id]; }
// The ONE gentle banner (Pantry top, and inside the use-up card on Plan). Never blocks anything; past-date food gets no meal ideas, only the reminder.
function useByInner(where) {
  const due = useByDue(); if (!due.length) return '';
  const t = todayISO(), soon = due.filter((x) => x.state === 'soon'), past = due.filter((x) => x.state === 'past');
  return `<div class="warn-box useby-banner">${soon.length ? `<b>Use soon:</b> ${soon.map((x) => `${esc(x.it.name.toLowerCase())} (${P.useByDay(x.date, t)})`).join(', ')}. ` : ''}${past.length ? `<b>Past its date:</b> ${past.map((x) => esc(x.it.name.toLowerCase())).join(', ')}. If in doubt, throw it out.` : ''}<div class="row" style="margin-top:8px;gap:8px">${soon.length && where === 'pantry' ? `<button class="btn small" data-action="useby-meals">Meals that use ${soon.length > 1 ? 'them' : 'it'}</button>` : ''}<button class="btn small ghost" data-action="useby-clear">${due.length > 1 ? 'All dealt with' : 'Dealt with'}</button></div></div>`;
}
const W = () => S.weeks[S.activeWeek];
// Days of the active week that have already gone: index of today within this week (0 for a future week, 7 for a past one).
function todayIdx(key = S.activeWeek) { if (key !== S.thisMon) return key < S.thisMon ? 7 : 0; return (new Date().getDay() + 6) % 7; }
const isPast = (i) => i < todayIdx();
// Days still to come: what the stats, the cook and the shop are about. Past days are eaten, not planned.
// Which week w is, so next week is whole even while this week is the one on screen. A what-if copy counts as the week on screen.
const weekOf = (w) => Object.keys(S.weeks || {}).find((k) => S.weeks[k] === w) || S.activeWeek;
function liveDays(w) { const t = todayIdx(weekOf(w)); return (w.days || []).map((on, i) => on && i >= t); }
function liveGrid(w) { const t = todayIdx(weekOf(w)); return (w.grid || []).map((d, i) => (i < t ? { breakfast: null, lunch: null, dinner: null } : d)); }
// Stock-ups (whey, oils, spices, rice, pasta…) last weeks: what was ticked in the Pantry or bought on the shop list carries into the next week's Pantry as "plenty".
// Most people shop after next week has been made, so it is looked at again whenever a week is priced. to.carried is what came over: taken out next week ("Need it") it stays out, and a tick taken off this week goes from next week too.
function carryStaples(from, to) {
  if (!from || !to) return; const had = (to.carried ||= {}), now = {}; to.pantry ||= {};
  for (const [id, v] of Object.entries(from.pantry || {})) if (ingById(id)?.staple) now[id] = v;
  for (const [k, on] of Object.entries(from.ticks || {})) { const id = k.split(':')[1]; if (on && ingById(id)?.staple) now[id] ??= true; }
  for (const id of Object.keys(now)) if (to.pantry[id] === undefined && had[id] === undefined) to.pantry[id] = had[id] = now[id];
  for (const id of Object.keys(had)) if (now[id] === undefined) { if (to.pantry[id] === had[id]) delete to.pantry[id]; delete had[id]; }
}
function carryOn() {
  if (!S.thisMon || !DATA.bundled) return; // opening: the foods are not here yet
  const last = S.weeks[addDays(S.thisMon, -7)], now = S.weeks[S.thisMon], begun = !now?.carried && (Object.keys(now?.pantry || {}).length || Object.values(now?.ticks || {}).some(Boolean)); // begun = already under way when this arrived: left as it is
  if (!begun) carryStaples(last, now); carryStaples(now, S.weeks[S.nextMon]);
}
function blankWeek() { return { portions: {}, grid: null, overflow: [], cookDay: 6, ticks: {}, days: [true, true, true, true, true, true, true], choices: {}, pantry: {}, fresh: {} }; }
function setupWeeks(keep = saveHere) {
  const thisMon = mondayOf(new Date()), nextMon = addDays(thisMon, 7);
  // Weeks used to start on Sunday (index 0 = Sun). They now run Mon–Sun: shift saved weeks one day and rotate their grids.
  if (!S.monFirst) {
    const moved = {};
    for (const [k, wk] of Object.entries(S.weeks)) {
      const rot = (i) => (i + 6) % 7; // old Sun(0)→6, Mon(1)→0 …
      if (wk.grid) wk.grid = Array.from({ length: 7 }, (_, j) => wk.grid[(j + 1) % 7]);
      if (wk.days) wk.days = Array.from({ length: 7 }, (_, j) => wk.days[(j + 1) % 7]);
      wk.cookDay = rot(wk.cookDay || 0);
      const fr = {}; for (const [kk, v] of Object.entries(wk.fresh || {})) { const [d, sl] = kk.split('-'); fr[`${rot(+d)}-${sl}`] = v; } wk.fresh = fr;
      moved[addDays(k, 1)] = wk;
    }
    S.weeks = moved; if (S.activeWeek) S.activeWeek = addDays(S.activeWeek, 1); S.monFirst = true;
  }
  // migrate v1 single-week state
  if (S.portions) { S.weeks[thisMon] = { portions: S.portions, grid: S.grid, overflow: S.overflow || [], cookDay: S.cookDay || 0, ticks: S.ticks || {} }; delete S.portions; delete S.grid; delete S.overflow; delete S.cookDay; delete S.ticks; }
  // Last week stays one more week, for the Sunday check-in. The four planned weeks before it stay too, out of sight: a phone whose clock is wrong for a while must not lose this week's plan.
  { const keepFrom = addDays(thisMon, -7), old = Object.keys(S.weeks).filter((k) => k < keepFrom), keep = old.filter((k) => Object.values(S.weeks[k].portions || {}).some((n) => n > 0)).sort().slice(-4); for (const k of old) if (!keep.includes(k)) delete S.weeks[k]; }
  if (!S.weeks[thisMon]) { const w = blankWeek(); const t = (new Date().getDay() + 6) % 7; for (let i = 0; i < t; i++) w.days[i] = false; w.cookDay = t; S.weeks[thisMon] = w; } // first open mid-week: the days already gone are off, and the cook is today (not the Sunday that has gone)
  { const w = S.weeks[thisMon]; if ((w.cookDay === 6 || addDays(thisMon, w.cookDay) < todayISO()) && !Object.values(w.portions || {}).some((n) => n > 0)) w.cookDay = (new Date().getDay() + 6) % 7; } // made last week and still empty: the same, or it would be planned for a cook that has gone
  if (!S.weeks[nextMon]) { S.weeks[nextMon] = blankWeek(); carryStaples(S.weeks[thisMon], S.weeks[nextMon]); }
  // First open late in the week (Fri/Sat): the week worth planning is the one that starts on Sunday.
  if (![thisMon, nextMon].includes(S.activeWeek)) S.activeWeek = !S.activeWeek && [0, 5, 6].includes(new Date().getDay()) ? nextMon : thisMon; // last week is kept, but never the week the app opens on
  // An empty week made while the phone's date was ahead has days off and a cook day of its own: once the date is right it is an ordinary week again.
  for (const [k, w] of Object.entries(S.weeks)) if (k > (S.thisMon > thisMon ? thisMon : nextMon) && !Object.values(w.portions || {}).some((n) => n > 0)) { w.days = blankWeek().days; w.cookDay = 6; }
  S.thisMon = thisMon; S.nextMon = nextMon;
  // pantry used to be one global list; it now belongs to each week (a fresh week starts with nothing ticked)
  if (S.pantry) { const p = S.pantry; if (p.peppers_frozen !== undefined) { p.pepper = p.peppers_frozen; delete p.peppers_frozen; } S.weeks[thisMon].pantry = { ...(S.weeks[thisMon].pantry || {}), ...p }; delete S.pantry; }
  // Dates about to be tidied away wait in S.useByOld: if the phone's date was only wrong, they are back once it is right.
  { const cut = addDays(todayISO(), -3), now = S.useBy ||= {}, old = S.useByOld ||= {}; for (const [id, d] of Object.entries(now)) if (d < cut) old[id] = d; for (const [id, d] of Object.entries(old)) if (d >= cut) { now[id] ||= d; delete old[id]; } }
  S.useBy ||= {}; { const cut = addDays(todayISO(), -3); for (const [id, d] of Object.entries(S.useBy)) if (!(/^\d{4}-\d{2}-\d{2}$/.test(d) && d >= cut)) delete S.useBy[id]; } // optional use-by dates; long-gone ones tidy themselves away
  carryOn();
  S.tubs ||= {}; S.freshDefault ||= {}; S.settings.avoid ||= []; S.settings.weight ||= 85; S.settings.goal ||= 'build'; S.settings.kcalTarget ||= P.kcalTargetFor(S.settings.weight, S.settings.goal);
  // Personal recipe library: existing users keep everything they had; new users start with the core set and add from Ideas.
  // Personal recipe library. Starts as the core set; everything else lives in "Find more meal ideas".
  // Free accounts (cloud on, not paid) start with the first 8 core recipes; everyone else with the full core set.
  if (!S.library) { S.library = RAW().filter((r) => r.core).map((r) => r.id); for (const wk of Object.values(S.weeks)) for (const id of Object.keys(wk.portions || {})) if (!S.library.includes(id)) S.library.push(id); }
  // Core recipes added after someone first installed join their list once (the six shop-bought snacks came in v56).
  const NEW_CORE = ['snack_protein_bar', 'snack_protein_yogurt', 'snack_beef_jerky', 'snack_rtd_shake', 'snack_babybel_apple', 'snack_nuts'];
  S.coreSeen ||= RAW().filter((r) => r.core && !NEW_CORE.includes(r.id)).map((r) => r.id);
  for (const r of RAW()) if (r.core && !S.coreSeen.includes(r.id)) { S.coreSeen.push(r.id); if (S.library && !S.library.includes(r.id)) S.library.push(r.id); }
  for (const wk of Object.values(S.weeks)) wk.snacks ||= {};
  for (const w of Object.values(S.weeks)) { w.days ||= [true, true, true, true, true, true, true]; w.choices ||= {}; w.pantry ||= {}; w.fresh ||= {}; if (!w.grid) relayout(w, keep); }
  if (!S.settings.onboarded && !S.setupFirst && Object.values(S.weeks).some((w) => Object.keys(w.portions).length)) S.settings.onboarded = true;
  keep();
}
function lockedCells(w) { const l = {}; (w.grid || []).forEach((d, i) => { for (const s of P.SLOTS) if (P.isOut(d[s]) || P.isTub(d[s])) l[`${i}-${s}`] = d[s]; }); return l; }
// Days that have gone keep their meals. shuffle = a new order was asked for, so the meals to come may move.
const layOut = (w, shuffle) => P.layWeek(w, REC(), w.grid ? todayIdx(Object.keys(S.weeks).find((k) => S.weeks[k] === w)) : 0, shuffle);
function relayout(w = W(), keep = save) { layOut(w); keep(); }
function rearrange(w) { layOut(w, true); save(); } // the days to come in a new order
function portionsFromGrid(w = W()) {
  const counts = {};
  for (const d of w.grid) for (const s of P.SLOTS) if (P.isRecipeCell(d[s])) counts[d[s]] = (counts[d[s]] || 0) + 1;
  w.portions = counts; w.overflow = []; save();
}
// [1,1,3] -> "Mon ×2, Wed"
function dayList(days) { const c = {}; for (const d of days) c[d] = (c[d] || 0) + 1; return Object.keys(c).map(Number).sort((x, y) => x - y).map((d) => c[d] > 1 ? `${P.DAYS[d]} ×${c[d]}` : P.DAYS[d]).join(', '); }
function weekLabel(k) { return k === S.thisMon ? 'This week' : k === S.nextMon ? 'Next week' : `Week of ${fmtDate(k)}`; }
function weekSwitch() {
  return `<div class="wtabs" role="tablist">${[S.thisMon, S.nextMon].map((k) => `<button role="tab" aria-selected="${S.activeWeek === k}" class="${S.activeWeek === k ? 'on' : ''}" data-action="week" data-week="${k}"${weekLocked(k) ? ' data-lock="ahead"' : ''}>${weekLabel(k)}${weekLocked(k) ? lockMark() : ''}<small>${fmtDate(k)} – ${fmtDate(addDays(k, 6))}</small></button>`).join('')}</div>`;
}

// One line under each page title: where this page sits in Plan, Shop, Cook (n = 0 for the two extras).
const titleRow = (title, n, txt) => (txt ? `<h1>${title}</h1>${stepLine(n, txt)}` : `<div class="titlerow"><h1>${title}</h1>${stepLine(n, '')}</div>`); // v88: the step eyebrow sits beside the title when there is nothing else to say
const stepLine = (n, txt) => `<p class="stepline"><b>${n ? `Step ${n} of 3` : 'Extra'}</b>${txt ? ' ' + txt : ''}</p>`;

// ---------- boot ----------
// For the owner's dashboard: one small note per session, saved with the account's own data (so nothing for people without an account):
// is the app on the home screen, what kind of phone, when it was last opened and how many times. No pages, taps or content.
let openNoted = false;
function noteOpen() {
  if (openNoted) return; openNoted = true;
  const ua = navigator.userAgent; const device = /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : 'other';
  const m = S.meta || {}; S.meta = { standalone: isStandalone() || !!m.standalone, device, opens: (m.opens || 0) + 1, lastOpen: new Date().toISOString(), version: APP_VERSION };
  saveHere(); noteActive();
}
// The prices everything is worked out from: the bundled ones, with any newer ones from the server on top (prices-live.js).
function layPrices(rows) {
  DATA.ingredients = applyLivePrices(DATA.bundled, rows).items; P.offerShops(DATA.ingredients); bustCaches();
  DATA.checked = Object.fromEntries(P.SHOPS.map((s) => [s, shopChecked(DATA.ingredients, s)]));
  DATA.priceDates = DATA.ingredients.flatMap((x) => x.packs || []).filter((p) => P.SHOPS.includes(p.shop)).map((p) => p.checked).filter(Boolean); DATA.priceDate = [...DATA.priceDates].sort().pop() || '';
}
async function boot() {
  // Where this device came from (?r=tt, ?c=CODE) is kept from its first visit; each step is counted once per device, anonymously.
  captureAttribution(); carryCodeToHomeScreen(); setOptOut(() => S.settings?.countSteps === false); trialStart();
  { const a = attribution(); if (a.code && !S.trial?.codeAsked) codeKind(a.code).then((k) => { S.trial = { ...(S.trial || {}), codeAsked: true }; if (k?.kind === 'creator') { S.trial.days = CONFIG.CREATOR_TRIAL_DAYS || TRIAL_DAYS; S.trial.codeName = k.name || ''; } save(); refreshTrialPill(); if (S.trial.days && introOpen() && [0, LAST_STEP].includes(INTRO.step)) introStep(INTRO.step); }).catch(() => {}); } // a creator's code: more free days (config.js), and the set-up screen says whose. The answer often comes after that screen is drawn, so it is drawn again
  { const m = savedMateCode(); if (m && !S.mate) S.mate = { ...m }; else if (S.mate?.code && !m) try { localStorage.setItem('fuel:mate', JSON.stringify({ code: S.mate.code, secret: S.mate.secret })); } catch {} }
  track('open'); if (isStandalone() && !isNative()) track('home');
  try {
    const [i, r, al] = await Promise.all([fetch('data/ingredients.json').then((x) => x.json()), fetch('data/recipes.json').then((x) => x.json()), fetch('data/allergens.json').then((x) => x.json()).catch(() => null)]);
    DATA.allergens = al?.items || null; // did not load: the app still opens, and the allergen sheet says meals are not being filtered
    DATA.bundled = i.items; DATA.recipes = r.items; DATA.priceNote = i.checkedNote; layPrices(cachedRows());
  } catch (e) {
    document.getElementById('view').innerHTML = `<div class="bad-box">Couldn't load the recipe data. ${esc(e.message)}</div>`;
    return;
  }
  setupWeeks(); if (S.trial?.card) S.trial.asked = true;
  // v87: until the first week is planned, the app opens on Plan (Home has nothing to answer yet), and "what's new" is only for people who were here before
  if (!everPlanned() && S.tab === 'home') S.tab = 'plan';
  if (!S.settings.onboarded) S.seenVersion = APP_VERSION;
  document.getElementById('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { haptic('tick'); if (b.dataset.tab === S.tab && !(S.tab === 'cook' && cookView) && document.getElementById('view').scrollTop > 0) { document.getElementById('view').scrollTo({ top: 0, behavior: 'smooth' }); return; } justAdded.clear(); if (b.dataset.tab !== S.tab) pantryBase = null; if (b.dataset.tab === 'cook') cookView = null; const leaving = S.tab === 'plan' && b.dataset.tab !== 'plan'; if (leaving) firstPaywall(); S.tab = b.dataset.tab; planAdd = null; save(); render({ top: true }); if (leaving) toTheDoor(); } });
  const v = document.getElementById('view');
  v.addEventListener('click', onAction); v.addEventListener('change', onChange); v.addEventListener('input', onInput);
  // Shop's "Where can I save?" fold: its switches are only worked out once it is opened. 'toggle' doesn't bubble, hence capture; the equality test stops the redrawn, already-open fold looping.
  v.addEventListener('toggle', (e) => { if (e.target.classList?.contains('pantry-rest') && !S.pantrySearch && !!S.pantryRestOpen !== e.target.open) { S.pantryRestOpen = e.target.open; saveHere(lastEdits); } }, true); // this device only, so no cloud push
  v.addEventListener('toggle', (e) => { if (e.target.id !== 'savefold' || e.target.open === saveOpen) return; saveOpen = e.target.open; if (saveOpen) render(); }, true);
  v.addEventListener('toggle', (e) => { if (e.target.id === 'pricefold') priceOpen = e.target.open; else if (e.target.id === 'trolleyfold') trolleyOpen = e.target.open; }, true);
  v.addEventListener('pointerdown', onDragStart);
  v.addEventListener('touchmove', (e) => { if (drag.active) e.preventDefault(); }, { passive: false });
  v.addEventListener('contextmenu', (e) => { if (e.target.closest('.cell')) e.preventDefault(); });
  render();
  const couldReport = reportsOn(); fetchPrices().then((rows) => { if (rows?.length || reportsOn() !== couldReport) { layPrices(cachedRows()); if (document.getElementById('sheet').hidden && !document.activeElement?.matches('input, textarea')) render(); } }).catch(() => {}); // after the first draw, and never in the way of it
  // No sign-in wall: the free week opens straight into set-up. The door only appears once the free week is over and nothing else unlocks it.
  if (canUse()) ensureIntro();
  try { const at = JSON.parse(sessionStorage.getItem('fuel:pw')); sessionStorage.removeItem('fuel:pw'); if (at && tiered() && !premium()) { PW.plan = at.plan; paywall(at.why); } } catch {} // back from the Terms or Privacy, which were opened from the paywall
  PLANS.fromAddress(); LOCK.fromAddress(); // ?plan=… and ?challenge=january open over everything, set-up and the door included
  onCloudChange(async () => {
    drawCannotSave(); // what it says depends on being signed in
    const gated = gateScreen(); pwOver(); if (paywallOpen() && !tiered()) renderPaywall(); // signed in from the pricing screen: its buttons now go to Stripe
    if (introOpen() && !INTRO.step) introStep(0); // the welcome screen: "Sign in" goes once they have
    if (cloud.user && !S.settings.onboarded && !S.owner) { if (S.setupFirst) S.signedOutEdits = 1; else S.updatedAt = null; } // signed in on the welcome screen: only a week from a shared link is worth asking about, or the account's copy it is
    if (cloud.user && document.querySelector('#sheet-inner #signin-form') && !document.getElementById('sheet').hidden) closeSheet(); // signed in from a sheet
    if (cloud.recovery) { const r = cloud.recovery; cloud.recovery = false; if (r === 'opening') resetLinkSheet(r); else passUp = new Promise((done) => (r === 'choose' ? newPassSheet(done) : resetLinkSheet(r, done))); } // came from a "reset my password" email
    if (passUp) await passUp; // the account's plan is fetched after it, so the "which plan" question and the paywall never cover it
    if (cloud.user && cloud.user.id !== syncedFor) { syncedFor = cloud.user.id; lastPull = Date.now(); await syncOnSignIn(); afterSignIn(); PLANS.signedIn(); LOCK.refresh(); hardeningReady().then((ok) => { HARD_OK = ok; if (ok && S.tab === 'settings') render(); }); }
    if (iapWanted()) iapSyncSoon();
    if (!cloud.user) LOCK.refresh();
    if (!cloud.user) syncedFor = null; // signing out and back in (or in as someone else) runs the sync again
    if (cloud.user && !gated) noteOpen();
    if (!gated) ensureIntro();
    if (S.tab === 'pantry' || S.tab === 'settings' || isLocked() !== drawnLocked) render(); else refreshTrialPill(); // the page was drawn before the account had answered
    if (S.pendingBuy && cloud.user) { const want = S.pendingBuy; S.pendingBuy = false; save(); if (!hasAccess()) { closeSheet(); const url = want.how ? checkoutUrl(want.plan, want.how === 'trial') : ''; if (url) { S.buyStarted = Date.now(); save(); location.href = url; } else if (!gateScreen()) buySheet(); } } // they had picked a plan before making the account: on to Stripe. No address = that free week is not theirs to have (they have had one), so they choose again
  });
  if (cloud.enabled) { cloud.status = 'loading'; gateScreen(); }
  initCloud();
  growthReady().then((ok) => { GROWTH_OK = ok; if (!ok) return; if (S.tab === 'settings') render(); const g = document.getElementById('gate'); if (!g.hidden) { g.dataset.key = ''; gateScreen(); } if (S.mate?.code && !hasAccess()) refreshMates(); }); // a mate may have planned their week since last time
  // Coming back from Stripe: re-check access without a manual refresh, and keep checking for a minute after a Buy tap.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { takeOtherTab(); recheckAccess(false); rollWeeks(); syncOnFocus(); } });
  window.addEventListener('focus', () => recheckAccess(false));
  window.addEventListener('storage', (e) => { if (e.key !== KEY) return; if (e.newValue) takeOtherTab(); else location.reload(); }); // saved, or wiped, in another tab
  window.addEventListener('pageshow', takeOtherTab); // Safari and Chrome can bring back a page that heard nothing meanwhile
  setInterval(() => { if (S.buyStarted && Date.now() - S.buyStarted < 90000 && !hasAccess()) recheckAccess(false); }, 4000);
  setInterval(newMonday, 60000);
  if (isNative()) applyReminders(false);
  if (isNative()) document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') applyReminders(false); }); // a cook may have gone since the app was last open
  if ('serviceWorker' in navigator && !isNative()) navigator.serviceWorker.register('sw.js').catch(() => {});
}
// A new Monday: next week becomes this week and a fresh next week appears. Runs at boot (setupWeeks), whenever the app is brought back, and by itself if it is
// left open over midnight. It waits for anyone cooking or with a sheet open: the meal in front of them must not become next week's.
const newMonday = () => { if (S.thisMon !== mondayOf(new Date())) rollWeeks(); };
function rollWeeks() { const before = S.thisMon; if (before !== mondayOf(new Date()) && (CM.id || !document.getElementById('sheet').hidden)) return; setupWeeks(); if (S.thisMon !== before) { planAdd = null; save(); render({ top: true }); toast('New week: your plan has moved along.'); } }
// The iPhone app: tell the App Store who is signed in, fetch Apple's price, and check what this account has bought. Once per account.
let iapFor = null;
function iapSyncSoon() {
  const k = cloud.user?.id || ''; if (k === iapFor) return; iapFor = k;
  const was = premium(); iapSync().then(() => storeSaid(was));
}
// The App Store also speaks up by itself while the app is open: a purchase that was waiting is approved, a plan has renewed, a refund.
onStoreNews((take) => { const was = premium(); take(); storeSaid(was); });
function storeSaid(was) {
  if (premium() !== was || S.tab === 'settings') render(); else refreshTrialPill();
  if (document.getElementById('paywall').hidden || PW.busy) return; // a purchase still going through finishes by itself (iapDone)
  if (!was && storePremium()) iapDone({ ok: true, sub: storePremium() }); else renderPaywall();
}
function iapDone(r, el, none) {
  if (el) el.disabled = false; PW.busy = false;
  if (r.ok) { haptic('save'); closePaywall(); closeSheet(); const s = r.sub; toast(s?.trial ? `Premium is on. Free until ${dayName(new Date(s.until))}, cancel any time before.` : 'Premium is on. Thank you.', 4500); render(); }
  else {
    // On the payment screen the answer is written above the button; from Settings (Restore purchases) it is a toast, and the payment screen stays shut.
    if (!paywallOpen()) { hideHint(); if (!r.cancelled) toast(r.error || none, 5000); return; }
    hideHint(); PW.note = r.cancelled ? { text: 'Cancelled. Nothing was charged.' } : { text: r.error || none, bad: true }; renderPaywall();
  }
}
// Shop and cook reminders (the iPhone app only). Set again whenever the switch or the cook day changes.
const MUTED_KEY = 'fuel:reminders-muted'; let remindMuted = false; // the reminders are on, but the iPhone does not allow them
async function applyReminders(say) {
  if (!isNative()) return;
  const on = !!S.settings.remind, weeks = [S.thisMon, S.nextMon].filter((k) => S.weeks?.[k]);
  const next = weeks.find((k) => new Date(`${cookDate(S.weeks[k], k)}T10:00`) > new Date()) || weeks.at(-1); // the next cook to come: this week's may have gone already
  const ok = await setReminders(on, S.weeks?.[next]?.cookDay ?? 6);
  if (on && !ok && say) { S.settings.remind = false; save(); if (S.tab === 'settings') render(); toast('Notifications are off for FU£L. Turn them on in your iPhone Settings.', 5000); }
  else if (say) toast(on ? 'Reminders on: the evening before cook day, and that morning.' : 'Reminders off', 3500);
  // Turned off in iPhone Settings since: the switch stays as they left it, so the reminders come back when they are allowed again. Said once. Kept out of the saved plan: their other phone may allow them.
  const was = remindMuted; remindMuted = on && !ok && !say; let told = false; try { told = localStorage.getItem(MUTED_KEY) === '1'; if (!remindMuted) localStorage.removeItem(MUTED_KEY); else localStorage.setItem(MUTED_KEY, '1'); } catch {}
  if (remindMuted !== was && S.tab === 'settings') render();
  if (remindMuted && !told) toast('Your shop and cook reminders cannot appear: notifications are off for FU£L. Turn them on in your iPhone Settings.', 6000);
}
let recheckBusy = false;
async function recheckAccess(manual) {
  if (!cloud.enabled || !cloud.user || hasAccess() || recheckBusy) return;
  recheckBusy = true;
  try { await refreshAccess(); } catch {} finally { recheckBusy = false; }
  if (hasAccess()) { S.buyStarted = 0; save(); if (!onCardTrial(cloud)) track('paid'); closeSheet(); closePaywall(); gateScreen(); toast(onCardTrial(cloud) ? `Your free week has started.${paidUntil(cloud) ? ` Nothing is charged until ${dayName(paidUntil(cloud))}.` : ''}` : cloud.planExpires ? 'Payment received. Premium is on. Thank you.' : 'You are in. FU£L is yours for life.'); if (!S.settings.onboarded) ensureIntro(); else render({ top: true }); }
  else if (manual) toast('Not unlocked yet. Give it a few seconds and try again.');
}

// On any sign-in (at boot or from the gate): take the account's saved copy if it's newer, otherwise send this phone's copy up if it has changed.
let syncedFor = null, syncAgain = null, putOff = false;
if (S.signedOutEdits === true && signedInHere()) S.signedOutEdits = false; // up to v110 every open set this, signed in or not
firstNote(S);
const ASIDE = 'fuel:aside'; try { if (!localStorage.getItem(KEY)) localStorage.removeItem(ASIDE); } catch {} // a phone that was cleared
// A new sign-in starts from an empty plan until the account has loaded. The plan that was here is put aside, and is back when its owner signs in here again. Once the new account has loaded it is dropped (settled), unless it has changes its own account has not got: then it waits on this phone, out of sight. More than one can wait: each has the one before it under it.
function aside() { const out = []; try { for (let st = JSON.parse(localStorage.getItem(ASIDE)); st; st = st.under) out.push(st); } catch {} return out; }
function keepAside(list) { if (list.length) localStorage.setItem(ASIDE, JSON.stringify(list.reduceRight((under, st) => ({ ...st, under }), undefined))); else localStorage.removeItem(ASIDE); }
function startEmpty(uid) {
  if (!S.owner || S.owner === uid) return; const list = aside(), back = list.find((st) => st.owner === uid), waits = !!S.settings.onboarded && (!!S.signedOutEdits || !!agreed(S.owner)?.first || agreed(S.owner)?.at !== (S.updatedAt || '')); // first: never compared with the account since an update, so nobody knows
  try { keepAside([{ ...S, waits }, ...list.filter((st) => st.owner !== uid && st.owner !== S.owner)]); } catch { return; }
  const mate = S.mate; let mine = { mate }; if (back) { const { under, waits: had, ...st } = back; mine = cleanState(st); } for (const k of Object.keys(S)) delete S[k]; Object.assign(S, baseState(), mine, { tab: 'home' });
  bustCaches(); setupWeeks(); planAdd = null; cookView = null; cookGot.clear(); applyTheme(); render({ top: true }); if (waits && !back) toast('This account has its own plan. The one that was here waits on this phone for its own account.', 7000);
}
const accountCopy = (data) => cleanState(JSON.parse(JSON.stringify(data)));
const CLASH = 'Both your devices changed the same thing. The newer change stays, so check your plan.', DOUBT = 'Foods, recipes and weigh-ins from both your devices were kept. If something you removed is back, remove it again.';
// The account has been read. What each phone changed since the two last agreed is kept from both, piece by piece, and so are the ticks. Where both changed the same piece (a whole week is one piece), the newer change stays, or, where that is not known, the plan changed last.
function settle(theirs, msg) {
  const had = basis(theirs) || asItStands(S), same = theirs.updatedAt === had.at, news = had.first || !same, more = changedHere(had);
  const old = had.first && !S.planEdit; // from a version that did not note when the plan was changed
  if (news && !same && !((old ? had.at : S.planEdit) > (!old && theirs.planEdit || theirs.updatedAt))) return applyRemote(theirs, msg, had);
  const rd = accountCopy(theirs); agree(theirs.updatedAt, rd, theirs.by); const join = news && joinHere(rd, same ? { ...had, lists: true, ticks: null } : had, true, theirs.updatedAt > had.at); // the same version, but older versions could leave a weigh-in or a recipe on one phone only
  if (news && S.updatedAt <= theirs.updatedAt && (!same || join.ahead)) S.updatedAt = stampAfter(theirs.updatedAt);
  if (more && S.updatedAt > theirs.updatedAt) owing();
  if (join) S.replaced = [...(theirs.replaced || []), ...(join.lost.length ? [theirs.updatedAt] : [])].slice(-5); // so that the phone that made those changes can say so
  save(true); if (join) { render(); if (join.beat.length || (!had.first && theirs.replaced?.includes(had.at))) toast(CLASH, 5000); else if (join.doubt) toast(DOUBT, 5000); }
}
const changedHere = (had) => had.first || had.more || S.planEdit > had.at; // more than ticks, since the two last agreed
// What the other copy has changed goes onto the plan on this phone. mine: the plan here is this phone's own, and the other copy is the account's.
function joinHere(other, had, mine, newer, all = true) { // all: not only the ticks
  const r = had && all ? joinInto(S, other, had, mine, newer) : { lost: [], beat: [], weeks: [] }; bustCaches(); setupWeeks(() => {}); applyTheme();
  const ticked = (had?.ticks && addTicks(S.weeks, ticksOf(other), had)) || [], any = new Set([...r.weeks, ...ticked]);
  for (const m of ticked) for (const [k, b] of Object.entries(other.weeks?.[m]?.bought || {})) if (S.weeks[m].ticks[k]) (S.weeks[m].bought ||= {})[k] ??= b; // what a tick covered on the other phone comes with it
  if (had && all && !had.foods) for (const [m, w] of Object.entries(other.weeks || {})) if (w?.cupChecked && S.weeks[m]) S.weeks[m].cupChecked = true;
  if (any.size) shopsDone(any); r.ticked = ticked.length; return r; // what the ticks finish is saved with them
}
// Ticks that came together can finish the shop of a week that is not on screen. shopDone works on the week on screen, so each is put there for a moment. Last week's is left as it was. An amount written at the check-in stays: shopDone puts its own sum there.
function shopsDone(weeks) { const on = S.activeWeek; for (const k of weeks) if (k >= S.thisMon) { const log = S.spendLog?.[k]; S.activeWeek = k; shopDone(W()); if (log?.source) S.spendLog[k] = log; } S.activeWeek = on; }
// Put the account's copy on this phone. What belongs to the phone (which tab, the free-week clock, the mate code, the tips and news already read) stays.
function applyRemote(data, msg, had, newer = data.updatedAt > had?.at) {
  const rd = accountCopy(data), here = JSON.parse(JSON.stringify(S)), ours = had && (had.foods || changedHere(had)); agree(data.updatedAt, rd, data.by); // copies, and noted first: what this phone changed goes onto the account's below, and must not count as the account's
  const keep = { tab: S.tab, trial: S.trial || rd.trial, mate: S.mate || rd.mate, refSent: { ...(rd.refSent || {}), ...(S.refSent || {}) }, stepPlanned: S.stepPlanned || rd.stepPlanned, tips: S.tips || rd.tips, seenVersion: S.seenVersion || rd.seenVersion, pwSeen: S.pwSeen || rd.pwSeen, signedOutEdits: false, planEdit: rd.planEdit || rd.updatedAt, owner: cloud.user?.id || S.owner };
  if (rd.trial?.start && S.trial?.start && rd.trial.start < S.trial.start) keep.trial = rd.trial; // the earlier free-week start wins
  if (had && !(ours && rd.weeks)) rd.weeks = { ...here.weeks, ...rd.weeks }; // no phone takes a week away: the old ones go by the date
  const own = [...Object.keys(baseState()), 'library', 'monFirst', 'coreSeen']; // always there: the app makes them itself
  if (had) for (const k of Object.keys(planOf(S))) if (!(k in rd) && !own.includes(k)) delete S[k]; // a list only this phone has comes back with the join, and then goes up
  Object.assign(S, rd, keep); const join = joinHere(here, had, false, newer, ours); planAdd = null; hideUndo(); if (join.beat.length) S.replaced = [...(data.replaced || []), data.updatedAt].slice(-5); if (join.took) owing(); if (join.took || join.ticked) lastEdits = ''; else saveHere(); save(true); render(); // only what this phone added makes it newer than the account's
  if (join.lost.length || (had && !had.first && data.replaced?.includes(had.at))) toast(CLASH, 5000); else if (join.doubt) toast(DOUBT, 5000); else if (msg) toast(msg);
  if (S.settings.onboarded && introOpen()) closeIntro();
}
// Trying again: after about 1 second, then 2, 4, 8 and so on up to about 5 minutes. No two phones wait the same time, so a server that was down does not get them all back at once.
function syncLater(ms = Math.min(300000, 1000 * 2 ** cloud.tries++) * (0.5 + Math.random())) { clearTimeout(syncAgain); syncAgain = setTimeout(() => (syncAgain = null, putOff ? 0 : !document.getElementById('sheet').hidden || CM.id ? syncLater(3000) : syncOnSignIn()), ms); } // not while a sheet or the cooking steps are open
onUnsent(syncLater);
async function syncOnSignIn() {
  clearTimeout(syncAgain); syncAgain = null; startSending(null); putOff = false;
  const who = cloud.user?.id, planned = (st) => Object.values(st?.weeks || {}).some((w) => Object.keys(w.portions || {}).length);
  // Made on this phone without an account, and the account tried first never took it: it comes along to this one. Without a planned week only if nothing was changed since: that is the first person's.
  // Changed while signed in to the first account, it could be either person's, so it asks. "No" puts it aside for the first account (startEmpty), like any other plan of somebody else's.
  const guest = who && S.owner && S.owner !== who && agreed(S.owner)?.guest; let comes = guest === true || (guest && guest === S.updatedAt);
  if (guest === 'mixed' && planned(S)) {
    comes = await askChoice('There is a plan on this phone that is not in any account yet. Is it yours?', [{ value: 'mine', label: 'Yes, it is mine', sub: 'It comes with you to this account' }, { value: 'no', label: 'No, it is someone else’s', sub: 'It is put aside on this phone for them', ghost: true }], true) === 'mine';
    if (cloud.user?.id !== who) return;
  }
  if (comes) delete S.owner;
  if (who) startEmpty(who); if (who && !S.owner) { newHere(S, who, planned(S) || S.updatedAt); saveHere(); }
  const ourOwn = (had = agreed(S.owner)) => S.owner === cloud.user?.id && !S.signedOutEdits && had?.at !== ''; // the plan on this phone is this account's
  const notYet = () => { if (who && cloud.user?.id === who && !cloud.tries && !ourOwn()) toast('Your saved plan has not loaded yet. Nothing is lost: FU£L keeps trying.', 5000); }, slow = setTimeout(notYet, 6000); // an answer can also just stay away
  const remote = await pullState(); clearTimeout(slow); const uid = cloud.user?.id; if (!uid || uid !== who) return; // no longer wanted: dropped
  const theirs = remote?.data, ours = ourOwn((theirs && basis(theirs)) || undefined);
  if (remote === false) { notYet(); syncLater(); return; } // not read: nothing on this phone or in the account is touched
  // v102: a different person's plan is on this phone (they signed out, someone else signed in). It is never shown to the new
  // account and never saved into it: the phone starts from that account's own copy, or from blank.
  if (S.owner && S.owner !== uid) {
    const mate = S.mate; for (const k of Object.keys(S)) delete S[k];
    Object.assign(S, baseState(), cleanState(theirs || {}), { owner: uid, tab: 'home', mate, signedOutEdits: false });
    bustCaches(); setupWeeks(); planAdd = null; cookView = null; cookGot.clear(); applyTheme(); if (theirs) agree(theirs.updatedAt, accountCopy(theirs), theirs.by); settled(uid, theirs); render({ top: true }); ensureIntro(); return;
  }
  const had = (theirs && basis(theirs)) || agreed(uid) || asItStands(S, uid);
  // The free week means people now plan BEFORE signing in. If this phone and the account both have a plan, ask which to keep
  // (otherwise a newer phone copy would quietly replace the account's, or the other way round).
  // The first open after an update: nothing was noted yet, so it cannot be told whose week is the right one. It asks if a week that is planned on both would lose something.
  const unsure = theirs && ours && had.first && theirs.updatedAt !== had.at && (theirs.updatedAt > had.at ? drops(theirs, S, S.thisMon) : drops(S, theirs, S.thisMon));
  if (theirs && planned(theirs) && planned(S) && (!ours || unsure)) {
    const foods = !ours && ['avoid', 'avoidText', 'allergens'].some((k) => S.settings[k]?.length) ? 'Foods to avoid from this phone are added too' : '';
    const pick = await askChoice('This phone and your account both have a plan. Which do you want?', [
      { value: 'account', label: 'The one saved to my account', sub: [theirs.updatedAt && `Last changed ${fmtDate(theirs.updatedAt.slice(0, 10))}`, foods].filter(Boolean).join('. ') },
      { value: 'phone', label: 'The one on this phone', sub: 'It replaces the account copy', ghost: true }], true);
    if (cloud.user?.id !== uid) return;
    if (!pick) { putOff = true; toast('Nothing changed. FU£L asks again next time, and saves nothing to your account until you pick one.', 5000); return; }
    const lists = { ...had, lists: true, foods: !ours && pick === 'account', ticks: ours ? had.ticks : null }; // the choice is about the plan: foods to leave out, own recipes, weigh-ins and spending stay from both, and in this account's own plan the ticks too. From a plan made here signed out, the account's plan only takes the foods to leave out
    if (pick === 'phone') { const rd = accountCopy(theirs); agree(theirs.updatedAt, rd, theirs.by); joinHere(rd, lists, true); delete S.times; S.planEdit = S.updatedAt = stampAfter(theirs.updatedAt); render(); } else applyRemote(theirs, 'Synced from your account', lists); // the plan chosen here is the newest, for the other phone too
  } else if (theirs && had.at !== '') settle(theirs, 'Synced from your account');
  else if (theirs) applyRemote(theirs, 'Synced from your account', had, planned(theirs) || !S.settings.onboarded); // a new phone: the account's plan and settings, or, when no meals are planned there, this phone's own
  settled(uid, theirs);
}
function settled(uid, theirs) { S.owner = uid; S.signedOutEdits = false; if (!theirs) { if (!agreed(uid)) newHere(S, uid); S.updatedAt ||= stampAfter(); } try { keepAside(aside().filter((st) => st.waits && st.owner !== uid)); } catch {} saveHere(); startSending(uid); pushStateSoon(syncable); } // from here on edits go up, starting with any the account has not got
// Two phones on one account: when the app comes back to the front, take the other phone's changes if they are newer (at most twice a minute,
// and never while a sheet, the set-up or the cooking steps are open).
let lastPull = 0;
async function syncOnFocus() {
  if (!cloud.user || Date.now() - lastPull < 30000 || !document.getElementById('sheet').hidden || introOpen() || CM.id) return;
  lastPull = Date.now(); noteActive(); if (!maySend()) return syncOnSignIn(); const uid = cloud.user.id;
  const remote = await pullState(); if (!remote?.data || !cloud.user || cloud.user.id !== uid || S.owner !== uid) return;
  if (!document.getElementById('sheet').hidden) return;
  settle(remote.data, 'Updated from your other device'); pushStateSoon(syncable);
}

// One rule for every text box on a page. A redraw nobody pressed for (an account save landed, prices came in) would wipe what is being typed, so it waits until the box is left. Pressing something, or a new page, draws at once.
let drawWaits = false;
function waitsForTyping(opts) {
  const box = document.activeElement; if (window.event || opts.top || !box?.closest?.('#view') || !box.matches('textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="range"])')) return false;
  if (!drawWaits) { drawWaits = true; box.addEventListener('blur', () => setTimeout(() => { if (drawWaits) { drawWaits = false; render(); } }, 300), { once: true }); } // a moment later, so the tap that left the box still lands
  return true;
}
// The 1 and 2 on the tab bar turn into ticks: Plan once a meal is picked, Shop once the list is all ticked off. Cook never does (the app can't know you cooked).
const SUB_SCREENS = ['recipes', 'pantry', 'settings', 'lockin']; // screens reached from More (or a link), not from the tab bar: they carry a Back button
function markTabs() { const w = W(); if (!w) return; const d = { plan: Object.values(w.portions || {}).some((n) => n > 0), shop: !!w.done }; document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('done', !!d[b.dataset.tab])); }
let drawnLocked = null; // were the padlocks on when the page was last drawn?
function render(opts = {}) {
  if (waitsForTyping(opts)) return; drawWaits = false;
  if (weekLocked(S.activeWeek) && !['off', 'loading'].includes(cloud.status)) S.activeWeek = S.thisMon; // not while the account is still loading: a web buyer would look free for a moment
  if (S.tab !== 'shop') { saveUndo = null; saveOpen = false; priceOpen = false; trolleyOpen = false; hideUndo(); } // leaving Shop drops the Undo: the week may be edited elsewhere
  const view = document.getElementById('view'); const y = view.scrollTop;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === S.tab || (b.dataset.tab === 'more' && SUB_SCREENS.includes(S.tab)))); markTabs();
  const page = ({ home: renderHome, more: renderMore, plan: renderPlan, cook: renderCook, shop: renderShop, recipes: renderRecipes, pantry: renderPantry, settings: renderSettings, lockin: LOCK.page })[S.tab] || renderHome;
  const body = page(); const inRecipe = S.tab === 'cook' && !!cookView; // the recipe page and the screens under More carry their own Back, so no brand bar
  view.classList.toggle('has-dock', page === renderPlan || inRecipe); view.classList.toggle('bare', inRecipe);
  const bar = `<div class="brandbar">${S.tab === 'settings' ? '' : `<button class="gear" data-action="settings" aria-label="Settings" title="Settings"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button>`}<span class="wordmark" aria-label="Fuel">FU<b>£</b>L</span>${S.tab === 'settings' ? '' : trialPill()}</div>`;
  view.innerHTML = (inRecipe || SUB_SCREENS.includes(S.tab) ? '' : bar) + body; drawCannotSave();
  view.scrollTop = opts.top ? 0 : y; showPill(view); drawnLocked = isLocked();
  view.classList.remove('push', 'pop'); // a page turn never outlives the next draw (an animation paused in the background would leave the page dim)
  if (opts.anim) { void view.offsetWidth; view.classList.add(opts.anim); view.addEventListener('animationend', () => view.classList.remove('push', 'pop'), { once: true }); }
}

// ----- Home (v86): one card per question. Am I on budget? Am I hitting protein? Do I need to cook? Is it working over the term? What's next? -----
// One point per week for the spend chart: a till total from a check-in or a ticked-off shop counts as real (filled); a planned week's list price is hollow.
function spendSeries() {
  const log = S.spendLog || {}; const pts = [];
  for (const k of [...new Set([...Object.keys(log), ...Object.keys(S.weeks).filter((x) => x >= addDays(S.thisMon, -7))])].sort()) {
    const v = log[k];
    if (v && v.total > 0) { pts.push({ key: k, total: v.weekly ?? v.total, kind: v.source === 'till' ? 'till' : 'shop', meals: v.meals || 0 }); continue; }
    const wk = S.weeks[k]; if (!wk || !wk.grid || !Object.values(wk.portions || {}).some((n) => n > 0)) continue;
    const c = shopTotals(wk, { whole: k < S.thisMon }).chosen; if (c && c.lines.length) pts.push({ key: k, total: c.weekly, kind: 'list', meals: P.gridStats(wk.grid, REC(), ING(), snackExtra(wk), wk.days).filled * people() });
  }
  return pts.slice(-8);
}
function sparkline(pts, { refY = null, H = 92, W = 300 } = {}) {
  const pad = 16; const vals = pts.map((p) => p.v); const maxY = Math.max(refY || 0, ...vals) * 1.12 || 1, minY = refY != null ? 0 : Math.min(...vals) * 0.98;
  const x = (i) => (pts.length === 1 ? W / 2 : pad + (i * (W - 2 * pad)) / (pts.length - 1)); const y = (v) => H - 16 - (((v - minY) / (maxY - minY || 1)) * (H - 34));
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const dots = pts.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4" class="${p.hollow ? 'hollow' : ''}"><title>${esc(p.title || '')}</title></circle>`).join('');
  const labels = pts.map((p, i) => `<text x="${x(i).toFixed(1)}" y="${H - 2}" text-anchor="${i === 0 && pts.length > 1 ? 'start' : i === pts.length - 1 && pts.length > 1 ? 'end' : 'middle'}">${esc(p.label)}</text>`).join('');
  const last = pts[pts.length - 1]; const lastLabel = `<text x="${x(pts.length - 1).toFixed(1)}" y="${(y(last.v) - 9).toFixed(1)}" text-anchor="end" class="val">${esc(last.valLabel || '')}</text>`;
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${refY != null ? `<line x1="0" x2="${W}" y1="${y(refY).toFixed(1)}" y2="${y(refY).toFixed(1)}" class="refline"/>` : ''}<polyline points="${line}"/>${dots}${labels}${lastLabel}</svg>`;
}
// v100 Home: where the week is at. Three step chips, the next thing to do with one arrow, and a thin line for how far through you are.
const onlyTubs = (w) => !Object.keys(weekCounts(w, { live: true })).length && Object.values(lockedCells(w)).some((v) => P.isTub(v));
function homeTop(w) {
  const recipes = REC(), ing = ING();
  const planned = Object.values(w.portions || {}).some((n) => n > 0) || Object.keys(lockedCells(w)).length > 0;
  const T = planned ? shopTotals(w) : null; const c = T ? T.chosen : null; const lines = c ? c.lines : []; // every line on the list, basics included, so Home and Shop count the same
  const ticked = c ? lines.filter((l) => w.ticks[`${c.shop}:${l.id}`]).length : 0;
  const rs = planned ? P.runSheet(weekCounts(w, { fresh: freshMap(w), skipFresh: true, live: true }), recipes) : null;
  const cookGone = planned && cookDate(w, S.activeWeek) < todayISO();
  const due = checkinWeeks();
  // nothing to cook = what is left to eat is all freezer tubs; nothing to buy = that, or it is all in Pantry already
  const noCook = onlyTubs(w), noShop = planned && !Object.keys(T.needs).length && (noCook || Object.keys(T.counts).length > 0);
  const steps = [{ k: 'plan', word: 'Plan', done: planned }, { k: 'shop', word: 'Shop', done: noShop || (!!w.done && !(T?.byShop[w.done.shop]?.lines || []).some((l) => !l.got)) }, { k: 'cook', word: 'Cook', done: planned && ((cookGone && !!w.done) || cookedAll(w) || noCook) }];
  const left = steps.filter((x) => !x.done).length; const now = steps.findIndex((x) => !x.done);
  const chips = `<div class="hsteps">${steps.map((x, i) => `${i ? '<i></i>' : ''}<button class="${x.done ? 'done' : i === now ? 'now' : ''}" data-action="go-tab" data-to="${x.k}">${x.word}${x.done ? ic('check', 14) : ''}</button>`).join('')}<span>${left ? `${left} to go` : 'All done'}</span></div>`;
  let next = null; const again = lines.filter((l) => l.more).length; // ticked, but open again for the extra
  if (due.length && !isLocked()) next = { eye: 'Sunday check-in', title: due[0] === S.thisMon ? 'Check in on this week' : `Check in on ${fmtDate(due[0])}`, sub: 'Under a minute', attrs: `data-action="checkin-start" data-week="${due[0]}"` };
  else if (!planned) next = null;
  else if (now === 1) next = { eye: 'Next · step 2 of 3', title: c && lines.length ? `Shop at ${esc(P.SHOP_NAMES[c.shop])}` : 'Shop', sub: c && lines.length ? `${lines.length - ticked + again} to get${ticked > again ? ` · ${ticked - again} in the trolley` : ''}` : 'Your list is ready', attrs: 'data-action="go-tab" data-to="shop"' };
  else if (now === 2) next = { eye: 'Next · step 3 of 3', title: `Cook ${cookShort(w)}${cookGone ? ' · gone' : ''}`, sub: rs && rs.list.length ? `${rs.list.length} recipe${rs.list.length === 1 ? '' : 's'} · ${rs.minutes} min` : 'Nothing to batch cook', attrs: 'data-action="go-tab" data-to="cook"' };
  else if (S.activeWeek === S.thisMon) next = { eye: 'Week sorted', title: 'Plan next week', sub: weekLocked(S.nextMon) ? 'Opens on Friday, or now with Premium' : `${fmtDate(S.nextMon)} – ${fmtDate(addDays(S.nextMon, 6))}`, attrs: `data-action="go-tab" data-to="plan" data-week="${S.nextMon}"${weekLocked(S.nextMon) ? ' data-lock="ahead"' : ''}` };
  if (!isLocked() && LOCK.late(due[0])) next.sub = 'Too late for January points';
  const nextHtml = next ? `<button class="nextrow" ${next.attrs}><span class="grow"><small>${next.eye}</small><b>${next.title}</b><span>${next.sub}</span></span><i>${ic('go', 20)}</i></button><div class="pline"><i style="width:${Math.round(((3 - left) / 3) * 100)}%"></i></div>` : '';
  const nxt = S.weeks[S.nextMon]; const nextPlanned = Object.values(nxt?.portions || {}).some((n) => n > 0);
  const nudge = S.activeWeek === S.thisMon && todayIdx() >= 5 && !nextPlanned && now !== -1 ? `<button class="hlink" data-action="go-tab" data-to="plan" data-week="${S.nextMon}">Next week is not planned yet${ic('go', 14)}</button>` : '';
  return chips + nextHtml + nudge;
}
// v100: this week's meals as photos, on Home. Tapping one opens it on Cook.
function homeMenu(w) {
  const items = Object.entries(P.gridCounts(liveGrid(w))).filter(([id, n]) => n > 0 && recById(id)).sort((a, b) => b[1] - a[1]);
  if (!items.length) return '';
  return `<div class="hmenu-h"><h2>On the menu</h2><span>Tap one to cook it</span></div><div class="hmenu">${items.map(([id, n]) => { const r = recById(id); return `<button class="hmeal" data-action="cook-open" data-id="${id}" aria-label="${esc(r.name)}: open on Cook">${photoImg(r)}<span class="mt-scrim"></span><b class="mt-cnt">×${n}</b><span class="mt-txt"><b class="mt-name">${esc(r.name)}</b><span>${r.cookMinutes ? `${r.cookMinutes} min` : 'No cooking'}</span>${hasTag(r)}</span></button>`; }).join('')}</div>`;
}
// v107: what adds up over the weeks. Worked out from the check-ins every time, never trusted from a stored number.
const streakNow = () => M.streakFor(S, S.thisMon);
const savedNow = () => M.savedTotal(S.spendLog, S.checkins, M.benchmarkOf(S.settings));
const weeksTxt = (n) => `${n} week${n === 1 ? '' : 's'}`;
const benchTxt = () => { const b = P.gbp(M.benchmarkOf(S.settings) || 0); return S.settings.savedVs === 'takeaway' ? `a ${b} takeaway` : `a ${b} meal deal`; };
function memoryChips(only = '') {
  if (isLocked()) return ''; const k = streakNow(), v = savedNow().saved, out = []; // both come from the check-in, which is Premium in the iPhone app
  if (k.weeks) out.push(`<button class="hchip" data-action="set-sheet" data-sheet="streak">${ic('flame', 15)}<span><b>${weeksTxt(k.weeks)}</b>${k.weeks > 1 ? ' in a row' : ' done'}</span></button>`);
  if (v >= 1 && only !== 'streak') out.push(`<button class="hchip" data-action="set-sheet" data-sheet="saved">${ic('pound', 15)}<span><b>£${Math.floor(v)}</b> saved, estimated</span></button>`);
  return out.length ? `<div class="hchips">${out.join('')}</div>` : '';
}
// A new week opens with what the last one left: the check-in's answers, then the cupboard basics that carried over. Gone once the shop is started.
function rollCard(w) {
  const fresh = S.activeWeek === S.thisMon ? todayIdx() <= 2 : !!(S.checkins || {})[S.thisMon]; if (!fresh || w.done || Object.values(w.ticks || {}).some(Boolean)) return '';
  const list = M.carriedOver(w, S.weeks[addDays(S.activeWeek, -7)], (id) => !!ingById(id)?.staple).filter((x) => ingById(x.id)); if (!list.length) return '';
  const words = list.slice(0, 5).map((x) => (x.amount === true ? `${plainName(x.id)} (plenty)` : `about ${P.about(x.amount, ingById(x.id).unit)} of ${plainName(x.id)}`)), more = list.length - words.length;
  return `<div class="card rollcard"><span class="grow"><span class="lbl">From last week</span><span class="rolltxt">${esc(words.join(', ').replace(/^./, (c) => c.toUpperCase()))}${more ? ` and ${more} more` : ''}.</span><small>Already off your list.</small></span><button class="btn ghost small" data-action="go-tab" data-to="pantry" data-week="${S.activeWeek}">Edit</button></div>`;
}
// v111: somebody who set up before the calculator existed is offered it, once. Either button puts the card away for good, on their other phones too (it is kept with the settings);
// after that it is a row in Settings. Somebody new answers the same questions in set-up, so there is never anything to offer them.
const calcDue = () => !!S.settings.onboarded && S.settings.calcAsked !== true && !P.energyFor(S.settings);
function calcCard() {
  if (!calcDue()) return ''; const st = S.settings;
  return `<div class="card calccard" id="calccard"><div class="cc-top"><span class="cc-ic">${ic('flame', 26)}</span><span class="grow"><span class="lbl">New</span><b>Get more accurate calories</b></span></div><p>Your ${(st.kcalTarget || 0).toLocaleString()} kcal target does not know your age, height or how active you are. Four quick steps and it will.</p><div class="row"><button class="btn grow" data-action="calc-start">Work mine out</button><button class="btn ghost" data-action="calc-no">No thanks</button></div></div>`;
}
function renderHome() {
  const w = W(); const recipes = REC(), ing = ING(); const st0 = S.settings;
  const other = S.activeWeek === S.thisMon ? S.nextMon : S.thisMon; const lab = weekLabel(S.activeWeek);
  const head = `<div class="hhead"><h1 class="stack"><span>${lab}</span><sup>${/^Week of/.test(lab) ? 'to' : `${fmtDate(S.activeWeek)} –`} ${fmtDate(addDays(S.activeWeek, 6))}</sup></h1><button class="hswitch" data-action="week" data-week="${other}"${weekLocked(other) ? ' data-lock="ahead"' : ''}>${weekLabel(other)}${weekLocked(other) ? lockMark() : ic('go', 14)}</button></div>`;
  const next = clashNote() + homeTop(w);
  const wn = S.seenVersion !== APP_VERSION ? `<div class="card whatsnew"><span class="lbl">New in ${APP_VERSION}</span><p class="small" style="margin:4px 0 8px">${esc(WHATS_NEW[0][2])}</p><button class="btn ghost small" data-action="whatsnew-seen">Got it</button></div>` : '';
  const planned = Object.values(w.portions || {}).some((n) => n > 0) || Object.keys(lockedCells(w)).length;
  if (!planned) return `${head}${memoryChips()}${next}${calcCard()}${LOCK.homeCard()}${rollCard(w)}<p class="lit">Nothing planned yet. Your targets are <b>${st0.proteinTarget}g</b> of protein and <b>${(st0.kcalTarget || 0).toLocaleString()}</b> kcal a day, on <b>£${st0.budget}</b> a week.</p><span class="ring"><button class="btn block" data-action="autoplan">Plan my week for me</button></span><button class="btn ghost block" style="margin-top:10px" data-action="go-tab" data-to="plan">Choose meals myself</button>${freeWeekCard()}${wn}`;
  const st = P.gridStats(liveGrid(w), recipes, ing, snackExtra(w), liveDays(w)); const c = shopTotals(w).chosen; const budget = st0.budget, target = st0.proteinTarget;
  const food = c ? c.weekly : 0; const pm = mealCost(c ? mealsFood(w, c) : 0, st.filled * people()); const over = food > budget + 0.004;
  const live = w.days.map((on, i) => on && !isPast(i)); const lowDays = st.perDay.map((p, i) => ({ p, i })).filter(({ p, i }) => live[i] && p < target);
  const noneLeft = !live.some(Boolean); // every planned day has gone: there is nothing left to be under budget or on target with
  const pair = `<div class="pair"><div class="pc onp pcshop"><button class="pcmain" data-action="go-tab" data-to="shop"><small>Food at ${c ? esc(P.SHOP_NAMES[c.shop]) : 'the shop'}</small><b>${P.gbp(food)}</b><span class="${over ? 'bad' : ''}">${noneLeft && !food ? 'Nothing left to buy' : over ? `${P.gbp(food - budget)} over your ${P.gbp(budget)}` : `${P.gbp(budget - food)} under your ${P.gbp(budget)}`}</span></button>${c ? `<button class="pcswap" ${isLocked() ? 'data-action="set-sheet" data-sheet="myshop"' : 'data-action="shop-sheet"'}>Change shop${ic('right', 14)}</button>` : ''}</div><button class="pc" data-action="go-tab" data-to="plan"><small>Protein a day</small><b>${noneLeft ? '–' : `${st.avg}g`}</b><span class="${lowDays.length ? 'bad' : ''}">${noneLeft ? 'No days left' : lowDays.length ? `${lowDays.length} day${lowDays.length > 1 ? 's' : ''} short of ${target}g` : `On target · ${target}g`}</span></button></div>`;
  const daysLeft = live.filter(Boolean).length; const freezer = Object.values(S.tubs || {}).reduce((t, n) => t + n, 0);
  const rows = `<div class="hrows"><div><span>Meals to go</span><b>${st.filled}${people() > 1 ? ' each' : ''}${S.activeWeek === S.thisMon && todayIdx() > 0 ? ` · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left` : ''}</b></div>${pm ? `<div><span>A meal costs</span><b>${P.gbp(pm)}</b></div>` : ''}<div><span>Cook day</span><b>${cookShort(w)}</b></div>${freezer ? `<div><span>In the freezer</span><b>${freezer} tub${freezer > 1 ? 's' : ''}</b></div>` : ''}</div>`;
  const max = Math.max(target * 1.2, ...st.perDay);
  const bars = st.perDay.map((p, i) => `<div class="bar ${p < target ? 'low' : ''} ${live[i] ? '' : 'off'}"><b>${live[i] ? p : ''}</b><i style="height:${Math.round((p / max) * 100)}%"></i></div>`).join('');
  const first = lowDays[0]; const fixLine = first ? `${DAY_FULL[first.i]} is ${target - first.p}g short: a snack fixes it.` : '';
  const protCard = `<div class="card"><span class="lbl">Protein by day · target ${target}g</span><div class="bars" style="margin-top:22px">${bars}</div><div class="bars-labels">${P.DAYS.map((d) => `<div>${d}</div>`).join('')}</div>${fixLine ? `<p class="small muted" style="margin:6px 0 0">${fixLine}</p>` : ''}</div>`;
  const pts = spendSeries(); let spend = '';
  if (pts.filter((p) => p.kind !== 'list').length >= 2) { // v88: a chart needs two weeks
    const logged = pts.filter((p) => p.kind !== 'list'); const spent = logged.reduce((t, p) => t + p.total, 0), meals = logged.reduce((t, p) => t + (p.meals || 0), 0);
    const svg = sparkline(pts.map((p) => ({ v: p.total, hollow: p.kind === 'list', label: fmtDate(p.key), title: `${fmtDate(p.key)}: ${P.gbp(p.total)} (${p.kind === 'till' ? 'till' : p.kind === 'shop' ? 'shop ticked off' : 'list price'})`, valLabel: P.gbp(p.total) })), { refY: budget });
    spend = `<div class="card"><span class="lbl">Spend by week · budget ${P.gbp(budget)}</span>${svg}<p class="small muted" style="margin:4px 0 0">Filled dot: the till, or a shop ticked off. Hollow: the list price.${logged.length ? ` ${logged.length} week${logged.length > 1 ? 's' : ''} logged: ${P.gbp(spent)}${meals ? `, ${meals} meals, ${P.gbp(spent / meals)} a meal` : ''}. Tesco meal deal £3.85, Clubcard price (Which?, 2026).` : ''}</p></div>`;
  }
  let weight = ''; const wt = weightTrend(S.weights);
  if (wt) {
    const goalName = { build: 'building muscle', lean: 'staying lean', lose: 'losing fat', eatwell: 'eating well' }[st0.goal] || st0.goal;
    const svg = sparkline(wt.points.slice(-8).map((p) => ({ v: p.kg, label: fmtDate(p.date), title: `${fmtDate(p.date)}: ${p.kg} kg`, valLabel: `${p.kg} kg` })));
    const found = st0.adjustTargets === false ? null : adjustSuggestion(st0.goal, S.weights, todayISO(), S.adjSnooze), sug = found && found.kcal < 0 && P.energyFor(st0) && st0.kcalTarget + found.kcal < P.kcalFloor(st0.sex) ? null : found; // never an offer to go under the lowest the calculator sets
    const verdict = wt.points.length < 3 || wt.days < 21 ? `${wt.points.length} weigh-in${wt.points.length > 1 ? 's' : ''}. After 3 weeks there's enough to read a trend.` : sug ? '' : st0.goal === 'build' && wt.change > 0 ? `Up ${wt.change} kg over ${wt.days} days: moving the right way for ${goalName}.` : st0.goal === 'lose' && wt.change < 0 ? `${wt.change} kg over ${wt.days} days: moving the right way for ${goalName}.` : `${wt.change >= 0 ? '+' : ''}${wt.change} kg over ${wt.days} days.`;
    weight = `<div class="card"><div class="row"><span class="grow lbl">${ic('scale', 15)}Weight · ${goalName}</span><button class="btn ghost small" data-action="weigh-add">Add today</button></div>${svg}<p class="small muted" style="margin:4px 0 0">${esc(verdict)}</p></div>`
      + (sug ? `<div class="card adjust"><span class="lbl">A nudge, if you want it</span><p class="small" style="margin:4px 0 8px">${esc(sug.reason)} For ${goalName}, the usual move is ${sug.kcal > 0 ? '+' : '−'}200 kcal a day: every portion and the shop list resize. A rule of thumb, not medical advice.</p><div class="row" style="gap:8px"><button class="btn small" data-action="adjust-yes" data-kcal="${sug.kcal}">Yes, ${sug.kcal > 0 ? 'add' : 'take off'} 200 kcal</button><button class="btn ghost small" data-action="adjust-later">Not now</button></div></div>` : '');
  }
  const progress = isLocked() ? `<button class="card lockcard" data-action="paywall" data-why="progress"><span class="grow"><span class="lbl">${ic('scale', 15)}Your progress</span><span class="small muted">Weight trend and spending, week by week.</span></span>${lockMark()}</button>` : `${spend}${weight}`;
  return `${head}${memoryChips()}${next}${calcCard()}${LOCK.homeCard()}${rollCard(w)}${pair}${homeMenu(w)}${rows}${freeWeekCard()}${protCard}${progress}${wn}`;
}
// ----- More: everything that isn't a step. Recipes, Pantry and Settings are the same pages as before, reached from here. -----
// v101: one kind of row everywhere a list of settings or links is shown. A group is a rounded panel; a row shows a label, its value and an arrow.
const gr = (label, val, attrs, o = {}) => `<button class="gr ${o.cls || ''}" ${attrs}>${o.icon ? ic(o.icon, 20) : ''}<span class="gr-l">${label}${o.sub ? `<small>${o.sub}</small>` : ''}</span>${val ? `<span class="gr-v">${val}</span>` : ''}${o.plain ? '' : ic('right', 16)}</button>`;
const grLink = (label, href, o = {}) => `<a class="gr" href="${href}" ${o.blank ? 'target="_blank" rel="noopener"' : ''}>${o.icon ? ic(o.icon, 20) : ''}<span class="gr-l">${label}</span>${ic('right', 16)}</a>`;
const gsw = (label, key, on, sub = '') => `<label class="gr"><span class="gr-l">${label}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" class="switch" role="switch" data-setting-bool="${key}" ${on ? 'checked' : ''}></label>`;
const gl = (head, rows, foot = '') => `${head ? `<h2>${head}</h2>` : ''}<div class="gl">${rows}</div>${foot ? `<p class="gl-foot">${foot}</p>` : ''}`;
function renderMore() {
  const due = checkinWeeks(); const done = (S.checkins || {})[S.thisMon];
  return `<h1>More</h1>${memoryChips('streak')}
  ${LOCK.on() ? gl('', gr('Lock-In', '', 'data-action="go-tab" data-to="lockin"', { icon: 'flame', sub: 'The feed and the January Challenge' })) : ''}
  ${gl('', gr('Recipes', `${REC().filter((r) => inLibrary(r.id)).length} in your list`, 'data-action="go-tab" data-to="recipes"', { icon: 'book' }) + gr('Pantry', 'What you have', 'data-action="go-tab" data-to="pantry"', { icon: 'tub' }) + gr('Settings', '', 'data-action="go-tab" data-to="settings"', { icon: 'cog' }))}
  ${gl('Sunday check-in', due.map((k) => gr(`Check in on ${k === S.thisMon ? 'this week' : `the week of ${fmtDate(k)}`}`, isLocked() ? lockMark() : 'Due', `data-action="checkin-start" data-week="${k}"${lockAttr('ahead')}`, { icon: 'check', cls: 'due', sub: LOCK.late(k) ? 'Too late for January points. It still counts for your weeks in a row.' : '' })).join('') + (due.includes(S.thisMon) ? '' : gr(done ? 'Check in on this week again' : 'Check in on this week early', isLocked() ? lockMark() : done ? 'Done' : '', `data-action="checkin-start" data-week="${S.thisMon}"${lockAttr('ahead')}`, { icon: 'check' })), 'Three taps: what got eaten, the till, the portions. Next week plans itself from it.')}
  ${gl('About', gr('What is new', APP_VERSION, 'data-action="set-sheet" data-sheet="whatsnew"') + grLink('Help and contact', 'support.html') + (LOCK.on() ? grLink('Community guidelines', 'community-guidelines.html') : '') + grLink('Terms', 'terms.html') + grLink('Privacy', 'privacy.html') + grLink('Photo credits', 'credits.html'))}
  <p class="gl-foot" style="text-align:center;margin-top:18px">${esc(CONFIG.APP_NAME)} ${APP_VERSION}<br>Meal photos show a similar dish, by the people in Photo credits.</p>`;
}

// ----- Plan -----
const AVOID = M.AVOID; // the lists live in memory.js, where a test keeps them complete
function avoidedIds() { return new Set((S.settings.avoid || []).flatMap((k) => AVOID[k]?.ids || [])); }
// Free-text avoids ("mushrooms", "gluten", "nuts"): what each one covers is worked out in memory.js, once per change of the words or the recipes.
let TYPED = { key: '', raw: null, list: [], byId: {} };
function avoidTyped() { const words = S.settings.avoidText || [], key = words.join('|'), raw = RAW(); if (TYPED.key !== key || TYPED.raw !== raw) { const names = [...ING(), ...raw].map((x) => x.name); TYPED = { key, raw, list: words.map((t) => M.typedMeans(t, names)), byId: Object.fromEntries(ING().map((i) => [i.id, i])) }; } return TYPED.list; }
const typedHides = (r, means) => M.typedHides(r, means, { byId: TYPED.byId, resolve: resolveFor(null), allergens: DATA.allergens, groups: AVOID });
// Typed words that hide no meal at all (a spelling, a food we do not cook with, or the allergen list did not load): said out loud, never shown as if they worked.
function idleWords() { const means = avoidTyped(); return (S.settings.avoidText || []).filter((t, i) => !RAW().some((r) => typedHides(r, [means[i]]))); }
// What the recipe is known to contain of the allergens you picked (data/allergens.json). Not in that file = unknown, so an empty answer never means safe.
function flagged(r) { const mine = S.settings.allergens || []; if (!mine.length || !DATA.allergens) return []; return M.allergensIn(r, DATA.allergens, resolveFor(null)).filter((a) => mine.includes(a)); }
const needs = (r) => M.needsText(M.missingKit(r, M.kitOf(S.settings))); // "Needs an oven", or nothing
const canCook = (r) => !M.missingKit(r, M.kitOf(S.settings)).length;
const canSuggest = (r) => !isAvoided(r) && canCook(r);
const allergenWords = (list) => list.map((a) => M.ALLERGENS[a].toLowerCase()).join(', ');
// A meal you planned (or open) that has one of your allergens: a tag beside its name in a list, a line of its own on its page.
const hasTag = (r) => (flagged(r).length ? `<span class="badge warn">has ${allergenWords(flagged(r))}</span>` : '');
const hasNote = (r) => (flagged(r).length ? `<div class="warn-box"><b>Has ${allergenWords(flagged(r))}.</b> That is on your allergen list.</div>` : '');
function isAvoided(r) {
  if (flagged(r).length) return true;
  const av = avoidedIds(); if (av.size > 0 && r.ingredients.some((x) => av.has(x.id))) return true;
  const typed = avoidTyped(); return typed.length > 0 && typedHides(r, typed);
}
// Meals planned before something was ticked, typed or put on the allergen list, this week (from today) and next. A tick never changes a planned week by itself:
// this says which meals, on the sheet you ticked it on and on Home, Plan and Shop, and takes them out if you tap the button.
const firstDay = (key) => (key === S.thisMon ? (new Date().getDay() + 6) % 7 : 0);
const clashes = () => [S.thisMon, S.nextMon].map((key) => ({ key, ids: M.plannedThat(S.weeks[key], (id) => { const r = recById(id); return !!r && isAvoided(r); }, firstDay(key)) })).filter((c) => c.ids.length);
function clashNote() {
  const list = clashes(), many = list.reduce((n, c) => n + c.ids.length, 0) > 1; if (!list.length) return '';
  const name = (r) => `${esc(r.name)}${flagged(r).length ? ` (${allergenWords(flagged(r))})` : ''}`;
  return `<div class="warn-box"><b>Still in your plan.</b> ${list.map(({ key, ids }) => `<b>${weekLabel(key)}:</b> ${ids.map((id) => name(recById(id))).join(' · ')}.`).join(' ')} ${many ? 'They have' : 'It has'} something you do not eat.<div class="row" style="margin-top:8px"><button class="btn small" data-action="clash-out">Take ${many ? 'them' : 'it'} out</button></div></div>`;
}
function takeOutClashes() {
  const keys = [S.thisMon, S.nextMon], was = JSON.stringify([keys.map((k) => S.weeks[k]), S.tubs]);
  for (const { key, ids } of clashes()) { const w = S.weeks[key]; for (const id of M.takeOut(w, ids, firstDay(key))) S.tubs[id] = (S.tubs[id] || 0) + 1; portionsFromGrid(w); }
  planAdd = null; closeSheet(); render(); showUndo('Taken out. Fill the gaps on Plan.', () => { const [weeks, tubs] = JSON.parse(was); keys.forEach((k, i) => { S.weeks[k] = weeks[i]; }); S.tubs = tubs; planAdd = null; save(); render(); }, 8000);
}
function avoidTextChips(action) { const idle = idleWords(), allergy = avoidTyped().some((m) => m.allergens.length); return `<div class="chip-row" style="margin-top:8px">${(S.settings.avoidText || []).map((t) => `<button class="chip ${idle.includes(t) ? '' : 'on'}" data-action="${action}" data-term="${esc(t)}">${esc(t)}${idle.includes(t) ? ': hides nothing' : ''} ×</button>`).join('')}</div>${allergy ? '<p class="small muted">Allergies: always check labels. We only know the obvious ones, and brands differ.</p>' : ''}`; }
function addAvoidText(inputId) {
  const foods = M.typedFoods(document.getElementById(inputId)?.value); if (!foods.length) return false;
  S.settings.avoidText ||= []; if (S.settings.avoidText.length >= 40) return false; for (const v of foods) if (S.settings.avoidText.length < 40 && !S.settings.avoidText.includes(v)) S.settings.avoidText.push(v); save();
  const idle = idleWords().filter((t) => foods.includes(t)); if (idle.length) toast(`No meal mentions ${idle.map((t) => `“${t}”`).join(' or ')}, so nothing is hidden for ${idle.length > 1 ? 'them' : 'it'}. Check the spelling, or type the foods one at a time.`, 6000);
  return true;
}
function removeAvoidText(term) { S.settings.avoidText = (S.settings.avoidText || []).filter((t) => t !== term); save(); }
function suggestions(n = 6) { const list = REC(), ing = ING(), raw = (RAW_C.byId ||= Object.fromEntries(RAW().map((r) => [r.id, r]))); // ranked on the recipe as written: protein per £ is the same at any portion size, but the rounded resized numbers are not, and the first Quick pick used to swap the chips under your thumb
  return list.filter((r) => inLibrary(r.id) && !r.slots.includes('snack') && canSuggest(r) && r.cookMinutes > 0).map((r) => { const o = raw[r.id] || r, c = P.costPerPortion(o, ing).cost; return { r, score: c ? P.proteinPerPortion(o, ing) / c : 0 }; }).sort((a, b) => b.score - a.score).slice(0, n).map((x) => x.r); }
const META = new Map();
// A meal's protein, calories and cost at its size for this person (REC()): the same numbers on the picker tiles, the Recipes list, the week grid, Shop and Cook.
function metaFor(r) { let m = META.get(r.id); if (!m) { const ing = ING(); m = { pp: P.proteinPerPortion(r, ing), kcal: P.kcalPerPortion(r, ing), c: P.costPerPortion(r, ing) }; META.set(r.id, m); } return m; }
function mealMeta(r) {
  const { pp, kcal, c } = metaFor(r);
  const cost = c.cost ? `~£${c.cost.toFixed(2)}` : '';
  const flex = '';
  const cold = r.cold ? '<span class="badge ok">cold ok</span>' : '';
  const fz = r.freezer ? '<span class="badge">freezes</span>' : (r.fridgeDays ? `<span class="badge warn">fridge ${P.keepsDays(r)}d</span>` : '<span class="badge">made fresh</span>');
  return `${pp}g protein · ${kcal.toLocaleString()} kcal${cost ? ` · ${cost} a portion` : ''} ${flex}${cold}${fz}`;
}
const toCome = (w) => liveDays(w).filter(Boolean).length || 1; // days still to come this week
function snackExtra(w) {
  const active = w.days.filter(Boolean).length || 1, left = toCome(w);
  let p = 0, k = 0;
  for (const [id, n] of Object.entries(w.snacks || {})) { const r = recById(id); if (!r || !n) continue; const a = Math.max(n / active, Math.min(n, left) / left); p += metaFor(r).pp * a; k += metaFor(r).kcal * a; } // a = how many a day: two added on Saturday are one a day too
  return { protein: p, kcal: k, count: Object.values(w.snacks || {}).reduce((a, b) => a + b, 0) };
}
// Everything to buy/cook this week: grid portions plus snack counts.
function weekCounts(w, opts) { const c = P.gridCounts(opts?.live ? liveGrid(w) : w.grid, opts); for (const [id, n] of Object.entries(w.snacks || {})) if (n > 0 && recById(id)) c[id] = (c[id] || 0) + n; return c; }
// Cells to make fresh: per-cell flags, any recipe the user has set to "always fresh", anything eaten before the cook, and rice the batch would be too old for (own = without that rice).
function freshMap(w, own = false) {
  const m = { ...(w.fresh || {}) };
  (w.grid || []).forEach((d, i) => { for (const sl of P.SLOTS) { const v = d[sl]; if (P.isRecipeCell(v) && (S.freshDefault?.[v] || (P.beforeCook(i, sl, w.cookDay) && recById(v)?.cookMinutes > 0) || (!own && P.notFromBatch(recById(v), i, w.cookDay)))) m[`${i}-${sl}`] = true; } });
  return m;
}
function snackBar(w) {
  const items = Object.entries(w.snacks || {}).filter(([id, n]) => n > 0 && recById(id));
  const active = w.days.filter(Boolean).length || 1;
  if (!items.length) return `<div class="snackline"><span>${ic('flame', 15)}Snacks: none yet</span><button class="btn ghost small" data-action="add-snacks">+ Add snacks</button></div>`;
  const total = items.reduce((a, [, n]) => a + n, 0);
  const ex = snackExtra(w);
  return `<div class="snackbar"><div class="row"><b class="grow">Snacks</b><span class="small muted">${total} this week · +${Math.round(ex.protein)}g protein a day</span></div><div class="chip-row" style="margin:6px 0 0">${items.map(([id, n]) => `<button class="chip meal" data-action="add-snacks" style="${cellStyle(id)}">${esc(shortName(recById(id)))} × ${n}</button>`).join('')}</div></div>`;
}
// The navy bar that stays at the bottom of the Plan page (inside #view, above the tab bar): how many meals are in, and the button for what comes next.
function planDock(w) {
  if (!planAdd) return ''; // v88: the planned week ends in its own buttons (Change meals, Next: Shop); nothing floats over the grid
  const st = P.gridStats(liveGrid(w), REC(), ING(), snackExtra(w), liveDays(w));
  if (!st.filled && !everPlanned()) return ''; // v87: a new person's first screen has one instruction (the start card), not a second one in the dock
  if (!st.filled) return `<div class="plandock" id="plan-dock"><span class="grow"><b>Add a meal to start</b><small>It goes straight into your week.</small></span></div>`;
  return `<div class="plandock" id="plan-dock"><span class="grow"><b>${st.filled >= st.slots ? `Week full · ${st.slots} meals` : `${st.filled} of ${st.slots} meals`}</b><small>${(w.overflow || []).length ? `Some portions won't fit` : `${st.avg}g protein a day · target ${S.settings.proteinTarget}g`}</small></span><button class="btn sun" data-action="plan-week">Done</button></div>`;
}
function planTop(w) {
  const nudge = S.activeWeek === S.thisMon && (todayIdx() >= 5 || !liveDays(w).some(Boolean)) ? `<div class="card tipcard"><h3>${todayIdx() >= 6 ? 'This week is done' : 'This week is nearly done'}</h3><p class="small">Plan next week now so Sunday's cook and shop are sorted.</p><button class="btn small" data-action="week" data-week="${S.nextMon}"${weekLocked(S.nextMon) ? ' data-lock="ahead"' : ''}>Plan next week</button></div>` : '';
  if (planAdd) return nudge; // Add meals view: the meal list is the page, so nothing above it may grow or shrink while you tick
  const recipes = REC(), ing = ING();
  const st = P.gridStats(liveGrid(w), recipes, ing, snackExtra(w), liveDays(w)); // gone days don't count as planned
  const gone = w.days.filter((on, i) => on && isPast(i)).length;
  const target = S.settings.proteinTarget;
  const kcalT = S.settings.kcalTarget || 0;
  const chosen = Object.keys(w.portions).filter((id) => w.portions[id] > 0);
  const overflow = (w.overflow || []).map((o) => `<div class="warn-box">${esc(recById(o.id)?.name)}: ${o.unplaced} portion${o.unplaced > 1 ? 's' : ''} won't fit in the week. Drop the count or move something.</div>`).join('');
  const fm = freshMap(w);
  // v88: one solid colour per meal in this week (tubs count as their recipe)
  const colours = weekColours(w);
  const cell = (v, i, s) => {
    if (!w.days[i]) return `<div class="cell off"></div>`;
    if (isPast(i)) { const r = v && !P.isOut(v) ? recById(P.isTub(v) ? P.tubRecipe(v) : v) : null; return `<button class="cell past" data-action="cell" data-day="${i}" data-slot="${s}"><span class="cname">${r ? esc(r.name) : P.isOut(v) ? 'Not eaten' : '—'}</span>${r ? '<span class="ctag">✓ eaten</span>' : ''}</button>`; }
    if (!v) return `<button class="cell empty" data-action="cell" data-day="${i}" data-slot="${s}">+ add</button>`;
    if (P.isOut(v)) return `<button class="cell out" data-action="cell" data-day="${i}" data-slot="${s}"><span class="cname">Skipped</span><span class="ctag">nothing bought</span></button>`;
    if (P.isTub(v)) { const r = recById(P.tubRecipe(v)); return `<button class="cell tubcell" style="${mealStyle(P.tubRecipe(v), colours)}" data-action="cell" data-day="${i}" data-slot="${s}"><span class="cname">${esc(r?.name || '')}</span><span class="ctag">from the freezer</span></button>`; }
    const r = recById(v); if (!r) return `<button class="cell empty" data-action="cell" data-day="${i}" data-slot="${s}">+ add</button>`;
    const isFresh = !!fm[`${i}-${s}`];
    const tp = P.tubPlan(r, w.grid, w.cookDay, fm);
    const cls = isFresh || tp.fresh ? 'freshcell' : tp.freezer.includes(i) ? 'frozen' : tp.late.includes(i) ? 'late' : '';
    return `<button class="cell ${cls}" style="${mealStyle(v, colours)}" data-action="cell" data-day="${i}" data-slot="${s}" draggable="false"><span class="cname">${esc(r.name)}</span></button>`;
  };
  const dayNum = (i) => { const d = new Date(S.activeWeek + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + i); return d.getUTCDate(); };
  const live = w.days.map((on, i) => on && !isPast(i));
  const gridHtml = `<div class="grid2">
    <div class="hd"></div>${P.SLOTS.map((s) => `<div class="hd">${({ breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' })[s]}</div>`).join('')}<div class="hd tot" title="Protein and calories a day">${ic('flame', 14)}<span>kcal</span></div>
    ${P.DAYS.map((d, i) => (isPast(i) ? `<div class="dlab gone"><b>${d}</b><span>${dayNum(i)}</span><i>✓</i></div>` : `<button class="dlab ${w.days[i] ? '' : 'off'}" data-action="day-sheet" data-day="${i}" aria-label="${DAY_FULL[i]} ${dayNum(i)}: skip or put back"><b>${d}</b><span>${dayNum(i)}</span></button>`) + P.SLOTS.map((s) => cell(w.grid[i][s], i, s)).join('') + `<div class="pday ${P.dayProteinState(st.perDay[i], target, live[i])}" ${live[i] ? `aria-label="${st.perDay[i]}g protein, ${st.kcalPerDay[i].toLocaleString()} kcal"` : ''}>${live[i] ? `<b>${st.perDay[i]}g</b><span>${st.kcalPerDay[i].toLocaleString()}</span>` : '–'}</div>`).join('')}
  </div>`;
  const tubs = Object.entries(S.tubs).filter(([, n]) => n > 0);
  const tubHtml = tubs.length ? `<p class="small" style="margin:10px 0 0"><b>In the freezer:</b> ${tubs.map(([id, n]) => `${esc(recById(id)?.name)} ×${n}`).join(', ')}. Tap an empty slot to use one.</p>` : '';
  const hasGrid = chosen.length || tubs.length || Object.keys(lockedCells(w)).length;
  const tips = (S.tips && S.tips.plan) ? '' : `<div class="card tipcard"><h3>How Fuel works</h3><ol class="tips"><li><b>Plan.</b> Tick the meals you fancy. Fuel fits them into your week.</li><li><b>Shop.</b> Your list is priced at every supermarket we check. Buy from the cheapest.</li><li><b>Cook.</b> Batch cook on ${DAY_FULL[w.cookDay]}, box it up, and the week is sorted.</li></ol><p class="small">Targets, budget and milk are under the ⚙ gear, top right.</p><button class="btn small" data-action="tip-done" data-tip="plan">Got it</button></div>`;
  const gridTip = (S.tips && S.tips.grid) ? '' : `<div class="gridhelp gridtip"><span><b>Tap a meal</b> to swap or move it. <b>Tap a day</b> to skip it.</span><button class="btn ghost small" data-action="tip-done" data-tip="grid">Got it</button></div>`;
  const dayK = st.kcalPerDay.filter((k, i) => live[i] && k > 0), avgK = dayK.length ? Math.round(dayK.reduce((a, b) => a + b, 0) / dayK.length) : 0; // the days with meals in, so a half-planned week is not averaged with its empty days
  const limitNote = st.filled < st.slots / 2 || !avgK ? '' : avgK < kcalT * 0.93 ? `The planned days come to ${avgK.toLocaleString()} kcal, under your ${kcalT.toLocaleString()} target. Portions stay in line with the recipes (1.5× at most), so add a snack or two to close the gap.` : avgK > kcalT * 1.07 ? `The planned days come to ${avgK.toLocaleString()} kcal, over your ${kcalT.toLocaleString()} target. Drop a snack or swap in a lighter meal.` : '';
  // Joined midweek? Say so, and offer tonight / tomorrow as the cook day (the default is already today for a week that has started).
  let midweek = '';
  const goneDays = S.activeWeek === S.thisMon ? todayIdx() : 0;
  if (goneDays > 0 && goneDays < 6 && chosen.length) {
    const rs = P.runSheet(weekCounts(w, { fresh: fm, skipFresh: true, live: true }), recipes); const t = todayIdx();
    midweek = `<div class="card midweek"><b>Started on a ${DAY_FULL[t]}?</b><div class="chips" style="margin:6px 0 8px"><em>${goneDays} day${goneDays > 1 ? 's' : ''} gone</em><em>${st.slots} meals</em><em>cook ${cookLabel(w, S.activeWeek)}</em><em>${rs.list.length} recipe${rs.list.length === 1 ? '' : 's'} · ${rs.minutes} min</em></div>${cookDayChips(w)}</div>`;
  }
  const planT = chosen.length ? shopTotals(w) : null, c = planT?.chosen || null;
  const strip = chosen.length
    ? `<div class="card numstrip"><div><b>${st.filled}<small>/${st.slots}</small></b><span>${ic('cal', 14)}${gone ? 'to go' : 'meals'}</span></div><div><b>${st.avg}g<small>/${target}</small></b><span>${ic('flame', 14)}protein a day</span></div><div><b>${c && c.lines.length ? P.gbp(c.weekly) : '—'}</b><span>${ic('pound', 14)}${c && c.lines.length ? `at ${esc(P.SHOP_NAMES[c.shop])}` : 'food'}</span></div></div>${c && c.lines.length ? switcher(planT, true) : ''}${limitNote ? `<p class="small muted" style="margin:-4px 0 10px">${limitNote}</p>` : ''}`
    : `<div class="card"><p><b>Nothing planned yet.</b></p><p class="small muted">Pick a few meals and Fuel fits them into your week.</p><button class="btn block" style="margin-top:10px" data-action="autoplan">Plan my week for me</button><button class="btn ghost block" style="margin-top:8px" data-action="plan-add">Choose meals myself</button>${tubHtml}</div>`;
  const gone0 = cookDate(w, S.activeWeek) < todayISO();
  const early = P.DAYS.flatMap((d, i) => { const s = live[i] ? P.SLOTS.filter((x) => P.beforeCook(i, x, w.cookDay) && recById(w.grid[i][x])?.cookMinutes > 0) : []; return s.length ? [i === w.cookDay ? `${d} ${s.join(' and ')}` : d] : []; }); // batch meals eaten before the cook
  return `${clashNote()}${tips}${nudge}${dueOnPlan().length ? useUpCard(w, true) : ''}${strip}
  ${hasGrid ? `<div class="card gridcard">${gridHtml}${gridTip}${tubHtml}${snackBar(w)}
    <div class="rowbtns"><button class="btn" data-action="plan-add">Change meals</button></div>
    <div class="rowbtns"><button class="btn ghost" data-action="cookday-sheet">${ic('pan', 16)}Cook day: ${P.DAYS[w.cookDay]} ${fmtDate(cookDate(w, S.activeWeek))}${gone0 ? ' <span style="color:var(--badtx);opacity:1;white-space:nowrap">· gone</span>' : ''}</button></div>${early.length ? `<p class="small muted" style="margin:8px 0 0">No tubs until the ${DAY_FULL[w.cookDay]} cook, so these are made fresh on the day: ${early.join(', ')}.</p>` : ''}
    <div class="rowbtns quiet">${st.filled ? '<button class="btn ghost small" data-action="share-week">Share my week</button>' : ''}<button class="btn ghost small" data-action="relayout">Re-arrange</button><button class="btn ghost small" data-action="clear-week">Clear week</button></div></div>${midweek}<button class="btn block big sun nextbtn" data-action="go-tab" data-to="shop">Next: Shop</button>` : ''}
  ${installCard()}${overflow}${lateWarnings(w)}`;
}
// v88: the meal picker is a menu. Each meal is a tile in its own colour: protein big, then the name, price, time and how it keeps,
// and one Add button that becomes − n this week +. Same actions as before (inc/dec, sinc/sdec); Add = what ticking used to do.
function mealTile(r, w, free, colours) {
  const snack = r.slots.includes('snack');
  const n = (snack ? w.snacks[r.id] : w.portions[r.id]) || 0;
  const full = !snack && P.roomFor(r, free) <= 0;
  const { pp, kcal, c } = metaFor(r);
  const keeps = r.cookMinutes === 0 ? 'no cooking' : r.freezer ? 'freezes' : r.fridgeDays ? `fridge ${P.keepsFor(r)}` : 'cook fresh';
  const l2 = [c.cost ? P.gbp(c.cost) : '', r.cookMinutes ? `${r.cookMinutes} min` : '', keeps].filter(Boolean).join(' · ');
  const [inc, dec, add] = snack ? ['sinc', 'sdec', 'snack-add'] : ['inc', 'dec', 'pick-add'];
  const need = n ? '' : needs(r);
  const ctl = need ? `<span class="mt-need">${need}</span>` : n ? `<div class="mt-step"><button data-action="${dec}" data-id="${r.id}" aria-label="One fewer">−</button><span aria-label="${n} in your week"><b>×${n}</b></span><button data-action="${inc}" data-id="${r.id}" ${full ? 'disabled' : ''} aria-label="One more">+</button></div>`
    : `<button class="mt-add" ${full ? 'disabled' : `data-action="${add}" data-id="${r.id}"`} aria-label="${full ? 'Your week is full' : `Add ${esc(r.name)}`}"><i>${full ? 'Full' : '+'}</i></button>`;
  return `<div class="mtile ${n ? 'on' : ''} ${full && !n ? 'full' : ''} ${need ? 'nokit' : ''}" data-row="${r.id}">${photoImg(r)}<span class="mt-scrim"></span><div class="mt-txt"><b class="mt-name">${esc(r.name)}</b><span>${pp}g protein · ${kcal.toLocaleString()} kcal</span><span>${l2}</span></div>${ctl}</div>`;
}
// The 'use up' and 'Quick picks' cards under the search box. Their own function so refreshPlan() can keep them fresh (Quick picks goes once anything is ticked).
// The "use up" card: things marked Use up in Pantry, plus anything whose optional use-by date is within 3 days (worked out now, nothing stored).
// Past-date food never gets meal ideas. With a date due, the card moves to the top of "Your week" so it is seen; otherwise it sits under the search box as before.
const dueOnPlan = () => (S.activeWeek === S.thisMon ? useByDue() : []);
function useUpCard(w, top = false) {
  const due = dueOnPlan(), dueSoon = due.filter((x) => x.state === 'soon').map((x) => x.id);
  const marked = Object.keys(w.useUp || {}).filter((u) => !dueSoon.includes(u)); const upIds = [...dueSoon, ...marked]; const res = resolveFor(w);
  if (!upIds.length && !due.length) return '';
  const usesUp = (r) => upIds.filter((u) => r.ingredients.some((x) => x.id === u || res(x.id) === u || (ingById(x.id)?.choices || []).includes(u))); // res(): "use up chicken thighs" works when thighs stand in for breast
  const upList = upIds.length ? REC().filter((r) => !r.slots.includes('snack') && canSuggest(r)).map((r) => ({ r, u: usesUp(r) })).filter((x) => x.u.length).sort((a, b) => (top ? !!w.portions[b.r.id] - !!w.portions[a.r.id] : 0) || b.u.length - a.u.length || (metaFor(b.r).pp / (metaFor(b.r).c.cost || 1)) - (metaFor(a.r).pp / (metaFor(a.r).c.cost || 1))).slice(0, top ? 5 : 8) : []; // above the grid: short, and meals already in the week first so you can see it is covered
  return `<div class="card" id="useup-card"><h3>${due.length ? 'Use these first' : `Use up what you've got`}</h3>${due.length ? useByInner('plan') : ''}${marked.length ? `<p class="small muted">You marked ${marked.map((u) => esc((ingById(u)?.name || u).toLowerCase())).join(', ')} to use up (Pantry).</p>` : ''}${upIds.length ? `<p class="small muted">${!upList.length ? 'None of your recipes use those yet.' : upList.some((x) => w.portions[x.r.id]) ? 'The ticked meals are already in your week. Tap another to add it.' : 'Tap a meal to add it to the week.'}</p>` : ''}${upList.length ? `<div class="chip-row">${upList.map(({ r, u }) => `<button class="chip ${w.portions[r.id] ? 'on' : ''}" data-action="quick-pick" data-id="${r.id}">${w.portions[r.id] ? '✓' : '+'} ${esc(shortName(r))} <span class="muted">· ${u.map((x) => esc((ingById(x)?.name || x).toLowerCase().split(' ')[0])).join(', ')}</span></button>`).join('')}</div>` : ''}</div>`;
}
function planSug(w) { return !planAdd && dueOnPlan().length ? '' : useUpCard(w); } // Quick picks went (21 Sep: "go straight to the meals"); use-up suggestions stay
function renderPlan() {
  const w = W(); const recipes = REC();
  if (planAdd === null) planAdd = !(Object.values(w.portions).some((n) => n > 0) || Object.values(S.tubs || {}).some((n) => n > 0) || Object.keys(lockedCells(w)).length); // same test as the grid: an empty week opens on the meal list
  const listOpen = planAdd || !everPlanned(); // v88: a planned week shows the grid; the meal list sits behind Change meals
  let pick = '';
  if (listOpen) {
    const free = P.freeSlots(w.grid, liveDays(w)); const colours = weekColours(w);
    const slotOf = (r) => (r.slots.includes('snack') ? 'snack' : r.slots[0] === 'breakfast' ? 'breakfast' : 'mains');
    const pool = recipes.filter((r) => !isAvoided(r));
    const isMine = (r) => inLibrary(r.id) && !justAdded.has(r.id);
    const hidden = recipes.filter((r) => isMine(r) && isAvoided(r)).length;
    let tab = S.planFilter;
    if (!['breakfast', 'mains', 'snack'].includes(tab)) tab = Object.entries(w.portions).some(([id, n]) => n > 0 && recById(id)?.slots[0] === 'breakfast') ? 'mains' : 'breakfast';
    const inWeek = (r) => ((slotOf(r) === 'snack' ? w.snacks[r.id] : w.portions[r.id]) || 0) > 0;
    const fits = (r) => canCook(r) || inWeek(r); // a meal already in the week stays, whatever the kitchen
    const count = (k) => pool.filter((r) => slotOf(r) === k && isMine(r) && fits(r)).length;
    const ours = pool.filter((r) => slotOf(r) === tab && isMine(r)), few = ours.filter(canCook).length < M.FEW, noKit = ours.filter((r) => !fits(r)); // too few to choose from: show the rest greyed, saying what they need
    const mine = [...ours.filter(fits).sort((x, y) => inWeek(y) - inWeek(x)), ...(few ? noKit : [])];
    const extraAll = pool.filter((r) => slotOf(r) === tab && !isMine(r) && fits(r));
    const tag = S.ideaTag || ''; const extra = extraAll.filter((r) => !tag || tagsOf(r).has(tag));
    const tiles = (list) => `<div class="mtiles">${list.map((r) => mealTile(r, w, free, colours)).join('')}</div>`;
    const tabs = `<div class="pickseg" id="pick-tabs" role="tablist">${[['breakfast', 'Breakfast'], ['mains', 'Lunch & dinner'], ['snack', 'Snacks']].map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-action="plan-filter" data-filter="${k}">${l}<small>${count(k)}</small></button>`).join('')}</div>`;
    const st = P.gridStats(liveGrid(w), recipes, ING(), snackExtra(w), liveDays(w));
    const note = tab === 'snack' ? '<p class="small muted" style="margin:0 0 10px">Shop-bought ones are priced too.</p>' : st.filled >= st.slots ? '<div class="gridhelp" style="margin:0 0 10px">Your week is full. Take a meal down to add another.</div>' : '';
    const tagTags = TAGS.filter(([k]) => k !== 'snack' && k !== 'breakfast' && extraAll.some((r) => tagsOf(r).has(k)));
    const tagChips = tagTags.length > 1 ? `<div class="chip-row"><button class="chip ${!tag ? 'on' : ''}" data-action="idea-tag" data-tag="">All</button>${tagTags.map(([k, l]) => `<button class="chip ${tag === k ? 'on' : ''}" data-action="idea-tag" data-tag="${k}">${l}</button>`).join('')}</div>` : '';
    const moreHtml = !extraAll.length ? '' : planMore
      ? `<h2 class="pickgroup more" id="more-meals">More ideas <span>${extraAll.length}</span></h2>${tagChips}${extra.length ? tiles(extra) : '<p class="small muted">Nothing under that filter.</p>'}<button class="btn ghost block" data-action="plan-more" style="margin:12px 0 10px">Hide more ideas</button>`
      : `<button class="btn ghost block" data-action="plan-more" id="more-meals" style="margin:12px 0 10px"${lockAttr('library')}>More ideas · ${extraAll.length}${lockMark()}</button>`;
    const st0 = S.settings;
    const start = !everPlanned()
      ? `<div class="card starthero" id="pick-head"><h3>Plan your week</h3><p class="small muted" style="margin:2px 0 12px">Your targets: <b>${st0.proteinTarget}g protein</b> a day · <b>${(st0.kcalTarget || 0).toLocaleString()} kcal</b> · <b>£${st0.budget}</b> a week</p><button class="btn block autoplanbtn" data-action="autoplan">Plan my week for me</button><p class="small muted" style="margin:8px 0 0">One tap fills your week to those targets and prices it at every supermarket we check. Swap any meal after.</p></div><h2 class="orpick">Or pick the meals yourself</h2>`
      : Object.values(w.portions).some((n) => n > 0) ? '' : `<div class="card pickhead" id="pick-head"><button class="btn block autoplanbtn" data-action="autoplan">Plan my week for me</button><p class="small muted" style="margin:8px 0 0">One tap fills the week to your targets and budget. Or add meals yourself below.</p></div>`;
    pick = `${start}${tabs}${note}${mine.length ? tiles(mine) : `<p class="small muted">${!extraAll.length ? 'We have none yet that you eat and can cook.' : !isLocked() ? 'None in your list yet: see More ideas.' : `None of the free ones are meals you eat.${start && tab === 'breakfast' ? ' “Plan my week for me” picks others that are.' : ''}`}</p>`}${hidden ? `<p class="small muted" style="margin-top:10px">${hidden} hidden because of what you don't eat (Settings).</p>` : ''}${noKit.length ? `<p class="small muted" style="margin-top:10px">${few ? 'The grey ones need' : `${noKit.length} hidden: ${noKit.length === 1 ? 'it needs' : 'they need'}`} something your kitchen does not have (Settings, My kitchen).</p>` : ''}${moreHtml}`;
  }
  return `${titleRow('Plan', 1, !everPlanned() ? 'Plan your week first. Shop and Cook come next.' : planAdd ? 'Add meals to your week.' : '')}${weekSwitch()}<div id="plan-top">${planTop(w)}</div>
  <div id="plan-sug">${planSug(w)}</div>
  <div id="plan-pick">${pick}</div>${planDock(w)}`;
}
// Just the inside of #plan-pick, for the search box to refresh without redrawing the page.
function planPickHtml() { const tmp = document.createElement('div'); tmp.innerHTML = renderPlan(); return tmp.querySelector('#plan-pick').innerHTML; }
// Re-draw without the page moving under your thumb. iPhones don't keep your place when things above you grow or shrink
// (the week grid appears above the meal list on the first tick), so: note where a reference element sits on screen, redraw, scroll it back there.
// sel = a selector inside #view (looked up again after the redraw, because the element may have been replaced). No match = plain redraw.
function holdPlace(sel, fn) {
  const v = document.getElementById('view');
  const a0 = sel ? v.querySelector(sel) : null; const y0 = a0 ? a0.getBoundingClientRect().top : null;
  const oa = v.style.overflowAnchor; v.style.overflowAnchor = 'none'; // browsers that keep your place themselves would otherwise do it twice
  try { fn(); } finally {
    const a1 = y0 === null ? null : v.querySelector(sel);
    if (a1) { const d = a1.getBoundingClientRect().top - y0; if (Math.abs(d) >= 0.5) v.scrollTop += d; }
    v.style.overflowAnchor = oa;
  }
}
const rowSel = (id) => `#plan-pick [data-row="${CSS.escape(id)}"]`;
// Re-draw only what changed on the Plan tab (top card/grid, the cards under the search box, each pick row), keeping `anchor` (the tapped row, or the grid) where it is on screen.
function refreshPlan(anchor = '.grid2') {
  const top = document.getElementById('plan-top'); const w = W();
  if (!top || S.tab !== 'plan') { render(); return; }
  if (planAdd === false && !(Object.values(w.portions).some((x) => x > 0) || Object.values(S.tubs || {}).some((x) => x > 0) || Object.keys(lockedCells(w)).length)) { planAdd = null; holdPlace(anchor, () => render()); return; } // the last meal just went: "Here's your week" and "Next: Shop" would be wrong now, so fall back to the Add meals view (same test as renderPlan)
  holdPlace(anchor, () => {
    top.innerHTML = planTop(w); showPill(top);
    const sug = document.getElementById('plan-sug'); if (sug) { const h = planSug(w); if (sug._html !== h) { sug.innerHTML = h; sug._html = h; } }
    const free = P.freeSlots(w.grid, liveDays(w)); const colours = weekColours(w); const tmp = document.createElement('div');
    document.querySelectorAll('#plan-pick [data-row]').forEach((rowEl) => {
      const r = recById(rowEl.dataset.row); if (!r) return;
      tmp.innerHTML = mealTile(r, w, free, colours); const fresh = tmp.firstElementChild;
      if (fresh.outerHTML === rowEl.outerHTML) return;
      const hadFocus = rowEl.contains(document.activeElement); rowEl.replaceWith(fresh);
      if (hadFocus) (fresh.querySelector('.mt-step button:last-child') || fresh.querySelector('.mt-add'))?.focus({ preventScroll: true });
    });
    const dock = document.getElementById('plan-dock'); const dh = planDock(w);
    if (dock) { if (dock.outerHTML !== dh) dock.outerHTML = dh; } else if (dh) document.getElementById('view').insertAdjacentHTML('beforeend', dh); // v87: a new person has no dock until the first tick
  });
  markTabs();
}
function shortName(r) { if (!r) return ''; if (r.short) return r.short; const w = r.name.split(' '); let out = w[0]; if (w[1] && (out + ' ' + w[1]).length <= 11) out += ' ' + w[1]; return out; }
function lateWarnings(w) {
  const out = [];
  for (const [rid, n] of Object.entries(w.portions)) {
    const r = recById(rid); if (!r || !n || r.cookMinutes === 0) continue;
    const tp = P.tubPlan(r, liveGrid(w), w.cookDay, freshMap(w, true));
    if (tp.late.length) out.push(`<div class="warn-box"><b>${esc(r.name)}</b> keeps ${P.keepsFor(r)} and can't be frozen, so the ${tp.late.map((d) => P.DAYS[d]).join(', ')} portion${tp.late.length > 1 ? 's need' : ' needs'} a second cook midweek. Move ${tp.late.length > 1 ? 'them' : 'it'} earlier or swap for a freezer recipe.</div>`);
  }
  return out.join('');
}
function defaultPortions(r) { return r.slots[0] === 'breakfast' ? 4 : 3; }

// ----- Cook (v101): how long is left, the next recipe as one big photo with Start cooking on it, the rest as posters. Each opens its own page. -----
const hm = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}` : `${m} min`);
const REHEAT = { none: 'Eat it cold', microwave: 'Microwave 2–3 min, stir halfway', hob: 'Warm it through in a pan', 'air-fryer': 'Air-fryer 6 min at 180°C' };
function cookData(w) { // the days still to come, the same meals Shop buys for
  const all = forAll(weekCounts(w, { live: true })), fm = freshMap(w);
  const rs = P.runSheet(forAll(weekCounts(w, { fresh: fm, skipFresh: true, live: true })), REC());
  const fresh = Object.entries(all).filter(([rid, n]) => n > 0 && recById(rid)?.cookMinutes === 0).map(([rid, n]) => ({ recipe: recById(rid), portions: n }));
  for (const c of P.freshCells(liveGrid(w), fm)) { const r = recById(c.id); if (r) fresh.push({ recipe: r, portions: people(), day: P.DAYS[c.day] }); }
  const grouped = {};
  for (const x of fresh) { const g = (grouped[x.recipe.id] ||= { recipe: x.recipe, portions: 0, days: [] }); g.portions += x.portions; if (x.day && !g.days.includes(x.day)) g.days.push(x.day); }
  return { rs, fm, fresh: Object.values(grouped) };
}
const cookedAll = (w) => { const l = cookData(w).rs.list, ck = w.cooked || {}; return (l.length > 0 || Object.values(ck).some(Boolean)) && l.every((x) => ck[x.recipe.id]); };
function renderCook() {
  const w = W(); const { rs, fm, fresh } = cookData(w);
  if (cookView && !rs.list.some((x) => x.recipe.id === cookView) && !fresh.some((x) => x.recipe.id === cookView)) cookView = null;
  if (cookView) return cookPage(w, cookView, rs, fm, fresh);
  const head = `${titleRow('Cook', 3, '')}${weekSwitch()}`;
  if (!rs.list.length && !fresh.length) return `${head}<p class="lit">${onlyTubs(w) ? 'Nothing to cook. Your meals this week come out of the freezer.' : 'Nothing to cook yet. <b>Pick your meals</b> and the cook list builds itself.'}</p><button class="btn block" data-action="go-tab" data-to="plan">Pick my meals</button>`;
  const cookOn = cookDate(w, S.activeWeek), t = todayISO(); const gone = cookOn < t;
  const ck = w.cooked || {}; const todo = rs.list.filter((x) => !ck[x.recipe.id]); const minsLeft = todo.reduce((m, x) => m + x.recipe.cookMinutes, 0);
  const whenWord = cookOn === t ? 'tonight' : cookOn === addDays(t, 1) ? 'tomorrow' : `on ${P.DAYS[w.cookDay]}`;
  const headCard = rs.list.length ? `<div class="card shophead slim ckhead"><div class="row"><span class="grow">${todo.length ? `<b class="bigtotal">${hm(minsLeft)}</b> <span class="muted">to cook ${whenWord}</span>` : `<b class="bigtotal">Done</b> <span class="muted">all ${rs.list.length} cooked</span>`}</span><span class="leftn"><b>${todo.length}</b> left</span></div>
    <div class="budget prog"><i style="width:${Math.round(((rs.list.length - todo.length) / rs.list.length) * 100)}%"></i></div></div>` : '';
  const dayRow = `<button class="tapr ${gone ? 'gone' : ''}" data-action="cookday-sheet"><span class="grow"><b>Cook day</b><span>${cookShort(w)}${gone ? ' · gone' : ''}</span></span><em>Change</em></button>`;
  const facts = (x) => `${x.portions} portion${x.portions > 1 ? 's' : ''} · ${x.recipe.cookMinutes} min`;
  const next = todo[0]; const pos = (x) => rs.list.indexOf(x) + 1;
  const hero = next ? `<div class="ckhero" data-cook="${next.recipe.id}"><button class="ckhero-open" data-action="cook-view" data-id="${next.recipe.id}" aria-label="${esc(next.recipe.name)}: open the recipe">${photoImg(next.recipe)}<span class="mt-scrim"></span><span class="ck-n">${pos(next)} of ${rs.list.length}</span><span class="mt-txt"><small>${todo.length === rs.list.length ? 'Start here' : 'Up next'}</small><b class="mt-name">${esc(next.recipe.name)}</b><span>${facts(next)} · ${esc(M.kitText(next.recipe))}</span>${hasTag(next.recipe)}</span></button><button class="btn block" data-action="cm-open" data-id="${next.recipe.id}">Start cooking</button></div>` : '';
  const rest = rs.list.filter((x) => x !== next);
  const tiles = rest.length ? `<div class="ckgrid">${rest.map((x) => `<button class="cktile ${ck[x.recipe.id] ? 'cooked' : ''}" data-action="cook-view" data-id="${x.recipe.id}" data-cook="${x.recipe.id}">${photoImg(x.recipe)}<span class="mt-scrim"></span><span class="ck-n">${ck[x.recipe.id] ? `${ic('check', 14)}Cooked` : pos(x)}</span><span class="mt-txt"><b class="mt-name">${esc(x.recipe.name)}</b><span>${facts(x)}</span>${hasTag(x.recipe)}</span></button>`).join('')}</div>` : '';
  const freshRows = fresh.length ? `<h2>Made fresh, not batched</h2><div class="gl">${fresh.map((g) => `<button class="gr" data-action="cook-view" data-id="${g.recipe.id}" data-cookfresh="${g.recipe.id}">${photoImg(g.recipe, 'thumb')}<span class="gr-l">${esc(g.recipe.name)}<small>${g.portions} portion${g.portions > 1 ? 's' : ''} · ${g.days.length ? `on ${g.days.join(', ')}` : `${g.recipe.slots[0]}, a few minutes each`}</small>${hasTag(g.recipe)}</span>${ic('right', 16)}</button>`).join('')}</div>` : '';
  const usesRice = rs.list.some(({ recipe: r }) => r.rice || (r.ingredients || []).some((x) => /rice/i.test(`${x.id} ${ingById(x.id)?.name}`))); // the name too: the usual rice has the id 'basmati'
  const nextRow = S.activeWeek === S.thisMon
    ? `<button class="nextrow" data-action="go-tab" data-to="plan" data-week="${S.nextMon}"${weekLocked(S.nextMon) ? ' data-lock="ahead"' : ''}><span class="grow"><small>All boxed up?</small><b>Plan next week</b><span>${weekLocked(S.nextMon) ? 'Opens on Friday, or now with Premium' : `${fmtDate(S.nextMon)} – ${fmtDate(addDays(S.nextMon, 6))}`}</span></span><i>${ic('go', 20)}</i></button>`
    : `<button class="nextrow" data-action="go-tab" data-to="home"><span class="grow"><small>All boxed up?</small><b>Back to Home</b><span>See how the week adds up</span></span><i>${ic('go', 20)}</i></button>`;
  return `${head}${headCard}${dayRow}${hero}${tiles}${freshRows}
  ${usesRice ? `<p class="small muted" style="margin:14px 0 0">Rice: freeze cooked rice the same day unless it is eaten within 24 hours.</p>` : ''}
  <div style="margin-top:22px">${nextRow}</div>`;
}
// One recipe on its own page: the photo, three numbers, what to get out (tick as you go), the method, where the tubs go. Start cooking stays at the bottom.
const tubsFor = (days) => { const n = days.length * people(); return `${n} tub${n > 1 ? 's' : ''} for ${dayList(days)}${people() > 1 ? `, ${people()} each time` : ''}`; };
const BIG_POT = 10; // portions: more than one pan holds, and the minutes on the recipe are for an ordinary batch
function cookPage(w, id, rs, fm, fresh) {
  const r = recById(id); const ing = ING(); const batch = rs.list.find((x) => x.recipe.id === id); const fr = fresh.find((x) => x.recipe.id === id);
  const all = people(), n = batch ? batch.portions : all; const mt = metaFor(r);
  const scaled = P.scaleIngredients(asBought(r), n, ing); const tp = batch ? P.tubPlan(r, liveGrid(w), w.cookDay, fm) : null; const cooked = !!(w.cooked || {})[id];
  const late = batch ? P.tubPlan(r, liveGrid(w), w.cookDay, freshMap(w, true)).late : []; // rice cooked again on the day is said here too
  const eye = batch ? `${rs.list.indexOf(batch) + 1} of ${rs.list.length} · ${cooked ? 'cooked' : `batch on ${P.DAYS[w.cookDay]}`}` : `Made fresh${fr && fr.days.length ? ` on ${fr.days.join(', ')}` : ''}`;
  const fact = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  const facts = batch ? `<div class="rp-facts">${fact(n, n === 1 ? 'portion' : 'portions')}${fact(r.cookMinutes, 'minutes')}${fact(tp.total * all, tp.total * all === 1 ? 'tub' : 'tubs')}</div>`
    : `<div class="rp-facts">${fact(fr ? fr.portions : 1, 'this week')}${fact(`${Math.round(mt.pp)}g`, 'protein each')}${r.cookMinutes ? fact(r.cookMinutes, 'minutes') : fact(Math.round(mt.kcal), 'kcal each')}</div>`;
  const seg = r.cookMinutes > 0 && (batch || S.freshDefault?.[id]) ? `<div class="seg"><button class="${batch ? 'on' : ''}" ${batch ? '' : `data-action="fresh-default" data-id="${id}" data-on="0"`}>Batch on ${P.DAYS[w.cookDay]}</button><button class="${batch ? '' : 'on'}" ${batch ? `data-action="fresh-default" data-id="${id}" data-on="1"` : ''}>Make fresh each time</button></div>` : '';
  const ingRows = scaled.map((x, i) => { const k = `${id}:${i}`; return `<label class="gr tickrow ${cookGot.has(k) ? 'done' : ''}"><input type="checkbox" data-cookgot="${k}" ${cookGot.has(k) ? 'checked' : ''}><span class="gr-l">${esc(x.name)}</span><span class="gr-v">${P.fmtQty(x.qty, x.unit)}</span></label>`; }).join('');
  const store = tp ? [tp.fridge.length ? ['Fridge', `${tubsFor(tp.fridge)}. Eat by ${tp.eatBy}.`] : null, tp.freezer.length ? ['Freezer', `${tubsFor(tp.freezer)}. Move each one to the fridge the night before.`] : null, REHEAT[r.reheat] ? ['Reheat', `${REHEAT[r.reheat]}.`] : null].filter(Boolean) : [];
  return `<div class="rp-hero">${photoImg(r)}<span class="mt-scrim"></span><button class="rp-back" data-action="cook-back" aria-label="Back to Cook">${ic('left', 20)}</button><div class="rp-t"><small>${eye}</small><h1>${esc(r.name)}</h1></div></div>
  ${hasNote(r)}${facts}${seg}
  <h2>${batch ? `Get out, for ${n}` : all > 1 ? `Get out, for ${allOfYou()}` : 'Get out, for each portion'}</h2><div class="gl onp">${ingRows}</div>${all > 1 && n >= BIG_POT ? `<p class="small muted" style="margin:8px 0 0">${n} portions is a lot for one pan. Use two, or cook it in two goes, and allow longer than ${r.cookMinutes} minutes.</p>` : ''}
  <h2>Method</h2><ol class="rp-steps">${r.method.map((m, i) => `<li><b>${i + 1}</b><p>${esc(m)}</p></li>`).join('')}</ol>
  ${r.notes ? `<p class="rp-note">${esc(r.notes)}</p>` : ''}
  ${store.length ? `<h2>Then box it up</h2><div class="gl">${store.map(([a, b]) => `<div class="gr"><span class="gr-l">${a}<small>${b}</small></span></div>`).join('')}</div>` : ''}
  ${late.length ? `<div class="warn-box">${dayList(late)}: past its fridge life by then and it does not freeze. Cook ${late.length > 1 ? 'those' : 'that one'} fresh, or move ${late.length > 1 ? 'them' : 'it'} earlier on the Plan tab.</div>` : ''}
  ${batch && fr ? `<p class="small muted">Not in this batch: ${fr.portions} made fresh on ${fr.days.join(', ')}.</p>` : ''}
  ${tp && tp.total * all < n ? `<p class="small muted">${n - tp.total * all} portion${n - tp.total * all > 1 ? 's' : ''} not in the week grid.</p>` : ''}
  ${batch ? `<button class="btn ghost block" style="margin-top:18px" data-action="cook-done" data-id="${id}" data-on="${cooked ? 0 : 1}">${cooked ? 'Cooked. Tap to undo' : 'Mark as cooked'}</button>` : ''}
  ${r.method.length ? `<div class="ckdock"><button class="btn block" data-action="cm-open" data-id="${id}">Start cooking<span> · one step at a time</span></button></div>` : ''}`;
}
// ----- Cook mode (v100): one step on the screen with the photo, a timer when the step has a time in it, and what that step needs. -----
const CM = { id: null, step: 0, n: 0, timer: null, tick: null, lock: null };
function cmSteps(r, w) {
  const tp = P.tubPlan(r, liveGrid(w), w.cookDay, freshMap(w));
  const reheat = REHEAT[r.reheat] || '';
  const box = !(weekCounts(w, { fresh: freshMap(w), skipFresh: true, live: true })[r.id] > 0) ? [] : [tp.fridge.length ? `Fridge: ${tubsFor(tp.fridge)}. Eat by ${tp.eatBy}.` : '', tp.freezer.length ? `Freezer: ${tubsFor(tp.freezer)}. Move each one to the fridge the night before.` : '', reheat ? `To reheat: ${reheat.charAt(0).toLowerCase() + reheat.slice(1)}.` : ''].filter(Boolean);
  return [...r.method.map((t) => ({ t })), ...(box.length ? [{ t: `Box it up. ${box.join(' ')}`, box: true }] : [])];
}
// The first sentence is what to do now: it is bright, the rest of the step sits back a little.
function cmLit(t) { const m = t.match(/^(.+?[.!?])(\s+[\s\S]+)$/); return m ? `<b>${esc(m[1])}</b><span>${esc(m[2])}</span>` : `<b>${esc(t)}</b>`; }
function cmTime(t) { const h = t.match(/(\d+)\s*(?:hours?|hrs?)\b/i); if (h) return { mins: +h[1] * 60, label: `${h[1]} hour` }; const m = t.match(/(\d+)(?:\s*(?:-|–|to)\s*\d+)?\s*(?:minutes?|mins?)\b/i); return m && +m[1] > 0 ? { mins: +m[1], label: `${m[1]} minute` } : null; }
const cmClock = (ms) => { const sec = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60; return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(x).padStart(2, '0')}`; };
function cmRender() {
  const el = document.getElementById('cookmode'); const w = W(); const r = recById(CM.id); if (!el || !r) { cmClose(); return; }
  const steps = cmSteps(r, w); const k = Math.min(CM.step, steps.length - 1); const stp = steps[k]; const last = k === steps.length - 1;
  const n = CM.n ||= (r.cookMinutes > 0 && weekCounts(w, { fresh: freshMap(w), skipFresh: true, live: true })[r.id]) * people() || people(); // a batch, or one portion each of a meal made fresh, as its page says; kept until cook mode closes: midnight must not change the amounts half way through
  const low = stp.t.toLowerCase();
  const amounts = P.scaleIngredients(asBought(r), n, ING()), names = r.ingredients.map((x) => ingById(x.id)); // found by the name the method uses
  const need = stp.box ? [] : amounts.filter((x, i) => inStep(low, names[i])), also = k ? [] : amounts.filter((x, i) => !r.method.some((t) => inStep(t.toLowerCase(), names[i]))); // named in no step: said at the start, so nothing is left out
  const foods = (list) => list.map((x) => `${P.fmtQty(x.qty, x.unit)} ${esc(x.name.replace(/\s*\([^)]*\)/g, '').toLowerCase())}`).join(' · ');
  const time = stp.box ? null : cmTime(stp.t); const run = CM.timer;
  const timer = run ? `<button class="cm-timer on" data-action="cm-timer-stop"><span id="cm-clock">${run.done ? 'Time is up' : cmClock(run.end - Date.now())}</span><small>${run.done ? 'Tap to clear' : `${run.id !== r.id ? `${esc(shortName(recById(run.id) || r))}, ` : ''}${esc(run.what)} · tap to stop`}</small></button>${run.quiet && !run.done ? '<p class="small" style="margin:-6px 0 16px">It only goes off while FU£L is open. To hear it with the phone locked, turn on notifications for FU£L in iPhone Settings.</p>' : ''}`
    : time ? `<button class="cm-timer" data-action="cm-timer" data-mins="${time.mins}">${ic('clock', 18)}Start a ${time.label} timer</button>` : '';
  el.innerHTML = `<div class="cm-photo">${photoImg(r)}<span class="cm-fade"></span></div>
    <div class="cm-top"><button data-action="cm-close" aria-label="Close cook mode">${ic('left', 18)}<span>${esc(r.name)}</span></button><em>${n} portion${n > 1 ? 's' : ''}</em></div>
    <div class="cm-body"><div class="cm-prog">${steps.map((_, i) => `<i class="${i < k ? 'on' : i === k ? 'now' : ''}"></i>`).join('')}</div>
      <p class="cm-eye">Step ${k + 1} of ${steps.length}${last ? ' · last one' : ` · ${steps.length - 1 - k} to go`}</p>
      <p class="cm-step">${cmLit(stp.t)}</p>
      ${timer}
      ${need.length ? `<p class="cm-need"><b>You need</b> ${foods(need)}</p>` : ''}
      ${also.length ? `<p class="cm-need"><b>Also get out</b> ${foods(also)}</p>` : ''}
      ${k === 0 && r.notes ? `<p class="cm-need">${esc(r.notes)}</p>` : ''}</div>
    <div class="cm-nav"><button class="btn ghost" data-action="${k === 0 ? 'cm-close' : 'cm-back'}">${k === 0 ? 'Close' : 'Back'}</button><button class="btn" data-action="${last ? 'cm-done' : 'cm-next'}">${last ? 'Done' : 'Next step'}</button></div>`;
  el.hidden = false;
}
async function cmOpen(id) { CM.id = id; CM.step = 0; CM.n = 0; cmRender(); try { CM.lock = await navigator.wakeLock?.request('screen'); } catch {} }
function cmClose() { const el = document.getElementById('cookmode'); if (el) { el.hidden = true; el.innerHTML = ''; } CM.id = null; try { CM.lock?.release(); } catch {} CM.lock = null;
  if (CM.timer?.done) cmTimerStop(); else if (CM.timer) toast(`Timer still running: ${cmClock(CM.timer.end - Date.now())} to go`, 4000); } // food is on the hob: only the timer button stops it
function cmTimerStop() { clearInterval(CM.tick); CM.tick = null; if (CM.timer) setTimerNote(0); CM.timer = null; }
function cmTimerStart(mins) {
  cmTimerStop(); const r = recById(CM.id); CM.timer = { end: Date.now() + mins * 60000, id: CM.id, what: `Step ${CM.step + 1}`, done: false };
  const mine = CM.timer; // the iPhone app: it still goes off with the phone locked, unless notifications are off, and then the timer says so
  setTimerNote(mine.end, r ? r.name : '').then((ok) => { if (ok || !isNative() || CM.timer !== mine) return; mine.quiet = true; if (CM.id) cmRender(); });
  CM.tick = setInterval(() => {
    const t = CM.timer; if (!t) return; const leftMs = t.end - Date.now(); const c = document.getElementById('cm-clock');
    if (leftMs <= 0 && !t.done) { t.done = true; clearInterval(CM.tick); CM.tick = null; haptic('warn'); navigator.vibrate?.([300, 150, 300, 150, 300]); cmBeep(); if (CM.id) cmRender(); else { CM.timer = null; toast(`${r ? r.name : 'Timer'}: time is up`, 5000); } return; }
    if (c) c.textContent = cmClock(leftMs);
  }, 500);
  cmRender();
}
function cmBeep() { try { const A = window.AudioContext || window.webkitAudioContext; const ctx = new A(); [0, 0.35, 0.7].forEach((at) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.25, ctx.currentTime + at); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.25); o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.26); }); setTimeout(() => ctx.close(), 1500); } catch {} }

// ----- Shop -----
// What the week needs to buy, after the pantry: shared by the Shop tab and the settings preview.
// Which options are picked for a choice ingredient this week (at least one, defaults to the first).
function chosenFor(w, it) {
  let v = w.choices && w.choices[it.id];
  if (typeof v === 'string') v = [v];
  v = (v || []).filter((c) => it.choices.includes(c));
  return v.length ? v : [it.choices[0]];
}
// The week on Plan is one person's: every slot is one meal, sized to their targets. Cooking for more people means that many of each meal, so the amounts to buy and to cook
// are multiplied here and in cookData, and nowhere else. Extras are not: two litres of milk is two litres for the house.
const people = () => M.peopleOf(S.settings), forAll = (counts, n = people()) => (n === 1 ? counts : Object.fromEntries(Object.entries(counts).map(([id, k]) => [id, k * n])));
function shopNeeds(w, recipes, thigh = S.settings.preferThigh, whole = false, feed = people()) {
  if (w === S.weeks[S.nextMon]) carryOn();
  const counts = forAll(weekCounts(w, { live: !whole }), feed); // days already eaten don't need buying (whole = what the full week took, for the check-in)
  const base = resolveFor(w, thigh);
  const rawNeeds = P.aggregateNeeds(counts, recipes);
  const needsAll = P.aggregateNeeds(counts, recipes, base);
  const genericOf = {}; // resolved id -> generic id (for pantry keys and "used by")
  for (const id of Object.keys(needsAll)) {
    const it = ingById(id);
    if (!it?.choices?.length) continue;
    const picks = chosenFor(w, it); const qty = needsAll[id]; delete needsAll[id];
    for (const c of picks) { needsAll[c] = (needsAll[c] || 0) + qty / picks.length; genericOf[c] = id; }
  }
  const resolve = (id) => { const r = base(id); const it = ingById(r); return it?.choices?.length ? chosenFor(w, it) : [r]; };
  for (const e of extras(w)) { needsAll[e.id] = (needsAll[e.id] || 0) + e.qty; rawNeeds[e.id] = (rawNeeds[e.id] || 0) + e.qty; } // standing "also buy" items, every week
  const pantryFor = {}; for (const id of Object.keys(needsAll)) { const g = genericOf[id]; pantryFor[id] = w.pantry[id] !== undefined ? w.pantry[id] : (g && w.pantry[g] !== undefined ? w.pantry[g] : undefined); }
  // over = added while it was ticked in Pantry, so it is wanted on top of what is there: the Pantry covers the meals, not this
  const over = {}; for (const e of extras(w)) if (e.over) over[e.id] = (over[e.id] || 0) + e.qty; const needs = P.netPantry(Object.fromEntries(Object.entries(needsAll).map(([id, q]) => [id, q - (over[id] || 0)])), pantryFor); for (const id of Object.keys(over)) needs[id] = P.round1((needs[id] || 0) + over[id]);
  return { counts, resolve, rawNeeds, needsAll, pantryFor, needs };
}
// Things bought every week that aren't part of any meal (milk for the coffee, an avocado for the eggs): {id, qty} in the ingredient's unit.
function extras(w = W()) {
  if (w?.mealsOnly) return [];
  const always = (S.extras || []).map((e) => ({ ...e, scope: 'always' })), week = ((w && w.extras) || []).map((e) => ({ ...e, scope: 'week' }));
  return [...always, ...week].filter((e) => ingById(e.id) && e.qty > 0);
}
function extraList(scope, w = W()) { if (scope === 'week') { w.extras ||= []; return w.extras; } S.extras ||= []; return S.extras; }
function askChoice(title, options, away) { // away: tapping or flicking the sheet away answers too, like Cancel
  return new Promise((resolve) => {
    openSheet(`<h3>${esc(title)}</h3><div class="stack" style="margin-top:12px">${options.map((o) => `<button class="btn block ${o.ghost ? 'ghost' : ''}" data-dlg="${esc(o.value)}"><span>${esc(o.label)}</span>${o.sub ? `<span class="sub">${esc(o.sub)}</span>` : ''}</button>`).join('')}<button class="btn ghost block" data-dlg="">Cancel</button></div>`, away && (() => resolve(null)));
    document.getElementById('sheet-inner').onclick = (e) => { const b = e.target.closest('[data-dlg]'); if (!b) return; document.getElementById('sheet-inner').onclick = null; resolve(b.dataset.dlg || null); closeSheet(); };
  });
}
const AISLES = [['protein', 'Meat, fish & eggs'], ['dairy', 'Dairy'], ['veg', 'Veg & herbs'], ['fruit', 'Fruit'], ['carb', 'Bread, rice & pasta'], ['tin', 'Tins & jars'], ['sauce', 'Sauces'], ['spice', 'Spices'], ['cupboard', 'Cupboard'], ['frozen', 'Frozen']];
function aisleOf(it) { return it?.store === 'freezer' && !['protein'].includes(it.category) ? 'frozen' : (AISLES.some(([k]) => k === it?.category) ? it.category : 'cupboard'); }
function extrasSheet(q = '') {
  const have = new Set(extras().map((e) => e.id)); const s = q.trim().toLowerCase();
  const hits = s ? ING().filter((it) => !it.hidden && !(it.choices || []).length && !have.has(it.id) && (it.name.toLowerCase().includes(s) || String(it.aka || '').toLowerCase().includes(s))).slice(0, 12) : [];
  return `<h3>Add something to the shop</h3><p class="small muted">Type what you want. Any of the ${ING().filter((it) => !it.hidden && it.packs?.length).length} ingredients we have prices for is priced in with the rest of the list.</p>
  <label class="field" style="margin:8px 0 0">What do you want to add?<input class="search" style="width:100%;font-size:18px;margin:6px 0 0" placeholder="e.g. milk, avocado, crisps" value="${esc(q)}" data-extra-search autofocus maxlength="60" inputmode="search" enterkeyhint="search" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
  <div id="extra-list" style="margin-top:8px">${hits.map((it) => `<button class="line" style="width:100%;text-align:left;background:none;border:0;border-bottom:1px solid #f3ecdc" data-action="extra-pick" data-id="${it.id}"><span class="grow"><span class="name">${esc(it.name)}</span><span class="sub">${(it.packs || []).length ? 'priced' : 'no price on file'} · sold by ${it.unit === 'each' ? 'the piece' : it.unit}</span></span></button>`).join('')}${s.length >= 2 ? `<button class="btn ghost block" style="margin-top:10px" data-action="extra-custom" data-name="${esc(q.trim())}">${hits.length ? 'Not there? ' : 'Not in the list. '}Add “${esc(q.trim())}” as my own item</button>` : ''}</div>
  <button class="btn ghost block" data-action="close-sheet" style="margin-top:10px">Done</button>`;
}
// "1,50" is 1.50 on a phone set to most of Europe; "1,500" is fifteen hundred
const typedNumber = (v) => parseFloat(String(v).replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.').replace(/[^0-9.]/g, ''));
// The id for an own item: the one it had before, or a new one. Ids keep only a-z and 0-9, so a second name that comes out the same gets a number.
function ownItemId(name) {
  const same = S.customIngredients.find((i) => i.name.toLowerCase() === name.toLowerCase()); if (same) return same.id;
  const id = 'custom_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); let n = 1; while (ingById(n > 1 ? `${id}_${n}` : id)) n++; return n > 1 ? `${id}_${n}` : id;
}
async function askExtraQty(it, current) {
  const unitWord = it.unit === 'each' ? 'how many' : `how much (${it.unit})`;
  const v = await askNumber(`${it.name}: ${unitWord} each week?`, it.unit === 'each' ? '2' : it.unit === 'ml' ? '2000' : '500', it.unit === 'each' ? '' : it.unit);
  if (v === null) return null;
  const n = typedNumber(v);
  if (!(n > 0)) { toast('Type a number'); return null; }
  return n;
}
// ONE place that prices a week's shop. Every screen that shows a shop total (Shop, Pantry bar, Settings, the shared list, the spend log) reads chosen.comparable from here, so two different totals can never show again.
// comparable = what you pay if you go to that shop, with anything it doesn't sell priced at the cheapest other shop. all = true prices the week as if the Pantry were empty.
function shopTotals(w, { recipes = REC(), all = false, thigh = S.settings.preferThigh, whole = false, feed = people() } = {}) {
  const sn = shopNeeds(w, recipes, thigh, whole, feed); const isStock = (id) => !!ingById(id)?.staple;
  const ranked = P.compareShops(all ? sn.needsAll : sn.needs, ING()).map((b) => { const notSold = b.missing.filter((m) => (ingById(m.id)?.unavailable || []).includes(b.shop)); return { ...b, notSold, unpriced: b.missing.filter((m) => !notSold.includes(m)) }; });
  const byShop = Object.fromEntries(ranked.map((b) => [b.shop, b]));
  const cheapestElsewhere = (id, not) => { let m = null; for (const s of P.SHOPS) { if (s === not) continue; const l = byShop[s]?.lines.find((x) => x.id === id); if (l && (m === null || l.cost < m)) m = l.cost; } return m || 0; };
  for (const b of ranked) {
    b.elsewhere = P.round2(b.notSold.reduce((t, m) => t + cheapestElsewhere(m.id, b.shop), 0));
    b.comparable = P.round2(b.total + b.elsewhere); // THE price
    b.stock = P.round2(b.lines.filter((l) => isStock(l.id)).reduce((t, l) => t + l.cost, 0) + b.notSold.filter((m) => isStock(m.id)).reduce((t, m) => t + cheapestElsewhere(m.id, b.shop), 0)); // how much of THE price is one-off stock-ups
    b.weekly = P.round2(b.comparable - b.stock);
    b.elsewhereWeek = P.round2(b.notSold.filter((m) => !isStock(m.id)).reduce((t, m) => t + cheapestElsewhere(m.id, b.shop), 0));
  }
  // got = in the trolley. A tick covers what the week took when it was ticked (w.bought, see noteBought): swap in a meal that needs more and the line opens again, with only the extra to get (more).
  const takes = Object.keys(w.bought || {}).length ? weekTakes(w, thigh) : null;
  for (const b of ranked) for (const l of b.lines) { const k = `${b.shop}:${l.id}`, c = w.bought?.[k]; l.got = !!w.ticks?.[k]; if (!l.got || !c) continue; const t = takes(l.id), extra = (t.meals - c.meals) * c.per + t.own - c.own - c.spare; if (extra > 0.001) { l.got = false; l.more = P.basketAt(b.shop, { [l.id]: Math.min(l.need, extra) }, ING()).lines[0] || l; } }
  ranked.sort((a, b) => (a.unpriced.length - b.unpriced.length) || (a.comparable - b.comparable));
  return { ...sn, ranked, byShop, cheapestElsewhere, isStock, best: ranked[0] || null, chosen: byShop[shopFor(w)] || ranked[0] || null };
}
// what a meal works out at leaves out the extras: loo roll is in the shop, not in the dinner
const mealsFood = (w, c) => (extras(w).length ? shopTotals({ ...w, mealsOnly: true }).byShop[c.shop].weekly : c.weekly);
const switcher = (T, compact = false) => shopSwitcher(T, { compact, locked: isLocked(), lockMark: lockMark(), checked: DATA.checked, today: todayISO() });
// the row starts where you can see the shop you are on
function showPill(root) { for (const row of root.querySelectorAll('.shoppills')) { const on = row.querySelector('.on'); if (on) row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - 60); } }
// Home → Change shop: the same switcher in a sheet, and the one place to say "always this one".
function shopSheet() {
  const T = shopTotals(W()); if (!T.chosen) return; const name = P.SHOP_NAMES[T.chosen.shop];
  openSheet(`<h3>Where are you shopping?</h3><p class="small muted" style="margin:0 0 12px">${weekLabel(S.activeWeek)}'s food at each supermarket.</p>${switcher(T)}
    <div class="gl" style="margin-top:14px"><label class="gr"><span class="gr-l">Always use ${name}<small>New weeks start here instead of at the cheapest</small></span><input type="checkbox" class="switch" role="switch" data-always-shop="${T.chosen.shop}" ${S.settings.preferredShop === T.chosen.shop ? 'checked' : ''}></label></div>
    <button class="btn block" data-action="close-sheet" style="margin-top:14px">Done</button>`);
  showPill(document.getElementById('sheet-inner'));
}
function pickShop(shop, inSheet) {
  const w = W(), was = shopTotals(w).chosen?.shop; if (!P.SHOPS.includes(shop)) return;
  w.shop = shop; save(); haptic('tick'); render(); if (inSheet) shopSheet();
  if (was && was !== shop) toast(`Switched to ${P.SHOP_NAMES[shop]}.${Object.entries(w.ticks || {}).some(([k, on]) => on && k.startsWith(`${was}:`)) ? ` Your ${P.SHOP_NAMES[was]} ticks are kept.` : ''}`);
}
// "Price wrong?": tap a price on the list. It goes to the owner's queue; it does not change anyone's price by itself.
function priceSheet(id) {
  const w = W(), l = shopTotals(w).chosen?.lines.find((x) => x.id === id); if (!l) return; const shop = shopTotals(w).chosen.shop;
  openSheet(`<h3>Price wrong?</h3><p class="small muted" style="margin:0 0 12px">Tell us what the shelf says and we will check it.</p>
    <div class="gl"><div class="gr"><span class="gr-l">${esc(l.pack.name)}<small>${esc(P.SHOP_NAMES[shop])}${l.pack.checked ? ` · checked ${fmtDate(l.pack.checked)}` : ''}</small></span><span class="gr-v">${P.gbp(l.pack.price)}</span></div></div>
    <form id="price-form" data-id="${esc(id)}" data-shop="${shop}" data-pack="${esc(l.pack.name)}"><label class="field" style="margin:14px 0 0">Price you saw, for one pack<input id="price-saw" class="big" type="text" inputmode="decimal" autocomplete="off" maxlength="7" placeholder="£" style="width:100%;font-size:22px;text-align:center;margin-top:6px"></label>
    <p class="small muted" style="margin:8px 0 0">The normal shelf price, not a Clubcard or Nectar one.</p>
    <button class="btn block" style="margin-top:12px">Send</button></form><button class="btn ghost block" data-action="close-sheet" style="margin-top:8px">Cancel</button>`);
}
async function sendPrice(f) {
  const price = readPrice(document.getElementById('price-saw').value); if (price === null) { toast('Type the price, like 1.45'); return; }
  const btn = f.querySelector('button'); btn.disabled = true;
  let token = null; try { token = cloud.user ? (await cloud.client.auth.getSession()).data.session?.access_token : null; } catch {}
  const r = await reportPrice({ id: f.dataset.id, shop: f.dataset.shop, pack: f.dataset.pack, price, anon: anonId(), token });
  if (r.ok) { haptic('save'); closeSheet(); toast('Thank you. We will check it.'); } else { btn.disabled = false; toast(r.error, 3500); }
}
// Leftovers: what the packs at the chosen shop leave over once the week is cooked. Cupboard basics are meant to last, so they do not count.
const leftovers = (T) => P.packLeftovers(T.chosen.lines.filter((l) => !T.isStock(l.id))).filter((l) => l.share >= P.LEFTOVER_SHARE);
// Meals that finish what this week's packs leave over. They go in this week, or in next week when this one is full.
function useUpRest(w, T) {
  const left = leftovers(T), later = S.activeWeek === S.thisMon && !weekLocked(S.nextMon) ? S.nextMon : null;
  const ideasIn = (key) => { const wk = S.weeks[key], free = wk?.grid ? P.freeSlots(wk.grid, key === S.thisMon ? liveDays(wk) : wk.days) : null; if (!free) return [];
    return P.useUpIdeas(left, REC(), { planned: new Set([...Object.keys(T.counts), ...Object.keys(wk.portions || {})]), ok: (r) => inLibrary(r.id) && canSuggest(r) && P.roomFor(r, free) > 0, resolve: (id) => T.resolve(id)[0] }); };
  let key = S.activeWeek, ideas = ideasIn(key); if (!ideas.length && later) { key = later; ideas = ideasIn(key); }
  return ideas.length ? `${gl('Use up the rest', ideas.map(({ recipe: r, leftover: l }) => `<button class="gr" data-action="useup-add" data-id="${r.id}" data-week="${key}">${photoImg(r, 'thumb')}<span class="gr-l">${esc(r.name)}<small>Use up the rest of the ${esc(plainName(l.id))}</small></span>${ic('plus', 20)}</button>`).join(''), key === S.activeWeek ? 'Tap one to add it to this week.' : 'This week is full, so these go into next week.')}` : '';
}
const plainName = (id) => (ingById(id)?.name || id).replace(/\s*\([^)]*\)/g, '').toLowerCase();
function tillNow(w, o) { const t = shopTotals(w, o); return Object.keys(t.needsAll).length && t.chosen ? { shop: t.chosen.shop, total: t.chosen.comparable, stock: t.chosen.stock } : null; }

// ----- "Plan my week for me": one tap fills a sensible week to the person's targets, budget and dislikes (autoplan.js) -----
const favours = (list) => { const likes = M.likesOf(S.settings), by = Object.fromEntries(ING().map((i) => [i.id, i])); return likes.length ? Object.fromEntries(list.map((r) => [r.id, M.likeScore(r, likes, by)])) : {}; };
function autoPlan(seed = 1, opts = {}) {
  const left = liveDays(W()).filter(Boolean).length; // days that can still be planned
  if (S.activeWeek === S.thisMon && left < 2 && !weekLocked(S.nextMon)) { S.activeWeek = S.nextMon; toast('This week is nearly over, so here is next week.'); }
  else if (!left) { toast('Every day left is skipped. Tap a day to put it back first.', 3500); return; }
  const w = W(); const before = seed > 1 && Object.keys(w.portions || {}).length ? { ...w.portions } : null; // "Try another week": steer away from this one
  if (S.activeWeek === S.thisMon) for (let i = 0; i < 7; i++) if (isPast(i) && !P.SLOTS.some((sl) => P.isRecipeCell(w.grid?.[i]?.[sl]))) w.days[i] = false; // gone, empty days: nothing to plan
  toast('Planning your week…', 4000);
  setTimeout(() => {
    const raw = RAW(), learn = learnFromMeals(S.meals); // what the Sunday check-ins taught us: skipped-twice mains are left out, eaten-every-time ones get a nudge
    const eats = raw.filter((r) => !r.slots.includes('snack') && canSuggest(r) && !(learn.dropped.has(r.id) && r.slots[0] !== 'breakfast'));
    const mine = poolFor(eats, (r) => inLibrary(r.id), liveDays(w).filter(Boolean).length), pool = premium() ? eats : mine; // the free version plans from its own recipes, and from others only for a kind of meal its own cannot fill
    const args = { P, ING: ING(), core: new Set(raw.filter((r) => r.core).map((r) => r.id)), liked: learn.liked, favour: favours(raw), days: liveDays(w), cookDay: w.cookDay, kcal: S.settings.kcalTarget, protein: S.settings.proteinTarget, budget: S.settings.budget, people: people(),
      pantry: w.pantry || {}, resolve: resolveFor(w), choiceOf: (id) => { const it = ingById(id); return it?.choices?.length ? chosenFor(w, it) : null; }, seed, differentFrom: before };
    const wants = M.likesOf(S.settings).length > 0; // likes look past their own list too: that is where most of the curries or fakeaways are
    let r = planWeek({ ...args, pool: before || wants ? pool : mine }); // "Try another week" draws on every recipe they eat, so it really is another week
    if (!r || !r.ok) { const r2 = planWeek({ ...args, pool, seed: seed + 100 }); if (r2 && (!r || (r2.ok && !r.ok) || (!r.ok && r2.overBudget + r2.shortProtein < r.overBudget + r.shortProtein))) r = r2; } // widen to every recipe they eat
    hideHint();
    if (!r) { const n = mainsIn(eats); toast(n < 4 ? `Only ${n} of our lunches and dinners are ones you eat and can cook, too few for a week. Take something off your list in Settings to bring more back.` : 'Couldn’t build a week from what you eat and can cook. Tick meals yourself below.', n < 4 ? 6000 : 3500); return; }
    const extra = isLocked() ? Object.keys(r.portions).filter((id) => !inLibrary(id)) : [];
    for (const id of Object.keys(r.portions)) if (S.library && !S.library.includes(id)) S.library.push(id);
    w.portions = { ...r.portions }; for (const [id, n] of Object.entries(P.gridCounts(w.grid.filter((_, i) => isPast(i))))) w.portions[id] = (w.portions[id] || 0) + n; delete w.skipped; delete w.cooked; rearrange(w); planAdd = false; planMore = false; S.tab = 'plan'; save(); render({ top: true });
    const changed = [...(opts.changed || [])]; const nm = (id) => shortName(recById(id)).toLowerCase();
    if (r.noBreakfast) changed.push('Breakfasts are left empty: we have none yet that you eat and can cook.');
    if (extra.length) changed.push(`Added ${extra.map((id) => recById(id).name).join(', ')} from the full library: too few of the free recipes are ones you eat.`);
    const kept = Object.keys(r.portions).filter((id) => learn.liked.has(id)); if (kept.length) changed.push(`Kept ${kept.map(nm).join(', ')}: eaten every time.`);
    const dropped = [...learn.dropped].filter((id) => inLibrary(id) && recById(id)); if (dropped.length) changed.push(`Left out ${dropped.map(nm).join(', ')}: skipped twice. Still in your list if you want it back.`);
    const tubs = Object.values(S.tubs || {}).reduce((t, n) => t + n, 0); if (tubs) changed.push(`${tubs} freezer tub${tubs > 1 ? 's' : ''} to use first: tap an empty slot in the week.`);
    if (seed > 1) changed.push('A different week from the last one.');
    autoPlanSheet(r, seed, { changed, noBreakfast: r.noBreakfast });
  }, 40);
}
const NUM_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty', 'Twenty-one'];
const numWord = (n) => NUM_WORDS[n] || String(n);
// v100: the result reads as one sentence with the numbers lit, then every shop. What the plan learned and the 3-mates deal follow. extra.changed = lines for "What changed".
async function autoPlanSheet(r, seed, extra = {}) {
  const w = W(); const st = P.gridStats(liveGrid(w), REC(), ING(), snackExtra(w), liveDays(w)); const c = shopTotals(w).chosen; if (!c) return;
  const food = c.weekly, stock = c.stock, shop = P.SHOP_NAMES[c.shop];
  const notes = [];
  if (food > S.settings.budget + 0.004) notes.push(`£${S.settings.budget} is tight for ${st.filled * people()} high-protein meals, so this is the cheapest sensible week FU£L could find.`);
  if (st.avg < S.settings.proteinTarget) notes.push(`It comes to ${S.settings.proteinTarget - st.avg}g a day under your protein target. ${extra.noBreakfast ? 'Your own breakfast helps close' : 'A snack closes'} the gap.`);
  if (S.settings.kcalTarget && st.avgKcal < S.settings.kcalTarget * 0.93) notes.push(`It comes to ${st.avgKcal.toLocaleString()} kcal a day against your ${S.settings.kcalTarget.toLocaleString()}: meals stay in line with the recipes, so ${extra.noBreakfast ? 'your own breakfast and a snack fill' : 'a snack or two fills'} the rest.`);
  { const f = favours(RAW()), mains = Object.entries(weekCounts(w)).filter(([id]) => recById(id) && !recById(id).slots.includes('breakfast')), all = mains.reduce((t, [, n]) => t + n, 0), n = mains.reduce((t, [id, k]) => t + (f[id] > 0 ? k : 0), 0); if (n) notes.push(`${n === all ? `All ${n}` : `${n} of the ${all}`} lunches and dinners are food you said you like.`); }
  const T = shopTotals(w); const under = S.settings.budget - food;
  // the iPhone app's free version: your own shop's price, a padlock on the others, and a fixed order that gives nothing away (as in shop-switcher.js)
  const free = isLocked(), top = free ? T.chosen : T.best, list = free ? P.SHOPS.map((s) => T.byShop[s]).filter(Boolean) : T.ranked;
  const shops = list.filter((x) => x.lines.length).map((x) => `<div class="${x === top ? 'best' : ''}"${free && x !== top ? ' role="button" data-action="paywall" data-lock="compare"' : ''}><b>${esc(P.SHOP_NAMES[x.shop])}</b>${x === top && !free ? '<em>Cheapest</em>' : ''}<span>${free && x !== top ? lockMark() : P.gbp(x.weekly)}</span></div>`).join('');
  const img = `<p class="lit">${numWord(st.filled)} meal${st.filled === 1 ? '' : 's'}${people() > 1 ? ` each for ${numWord(people()).toLowerCase()}` : ''}. <b>${st.avg}g</b> of protein a day. <b>${P.gbp(food)}</b> at ${esc(shop)}${under > 0.004 ? `, <b>${P.gbp(under)}</b> under your budget` : ''}.</p><div class="shoprows onp">${shops}</div>`;
  const changed = (extra.changed || []).filter(Boolean);
  openSheet(`<span class="lbl">Your week is planned</span>
    ${img}
    ${stock > 0.004 ? `<p class="small">A first shop adds <b>${P.gbp(stock)}</b> of basics (oil, spices, rice). On Shop, tap what you already have.</p>` : ''}
    ${notes.map((n) => `<p class="small muted">${n}</p>`).join('')}
    ${changed.length ? `<div class="changed"><span class="lbl">What changed</span><ul class="clean small">${changed.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    <p class="small muted">Tap any meal in the week to swap it.</p>
    ${matesHtml(false)}
    <div class="stack" style="margin-top:14px"><button class="btn block" data-action="autoplan-keep">${onTrial() && !cardWeek() ? 'Start my free week' : 'Looks good'}</button><div class="row" style="gap:8px"><button class="btn ghost grow" data-action="autoplan" data-seed="${seed + 1}">Try another</button><button class="btn ghost grow" data-action="share-week">Share it</button></div></div>`);
}

// ----- Share my week (v108): a picture for a Story, and a link that opens the week in anyone's FU£L. Both live in share-plan.js. -----
// The whole week, not only the days still to come, so the picture, the link and the page the link opens all say the same thing.
// A shared week is one person's, whoever it is shared by: it goes into somebody else's Fuel, and that one knows how many they cook for.
function weekNumbers(w) { const st = P.gridStats(w.grid, REC(), ING(), snackExtra(w), w.days), T = shopTotals(w, { whole: true, feed: 1 }), c = st.filled ? T.chosen : null; return { meals: st.filled, protein: st.avg, kcal: st.avgKcal, cost: c ? c.weekly : 0, shop: c?.shop || '', checked: c ? dateRange(listDates(T, c)) : '' }; }
async function matesCode() { if (S.mate?.code || !cloud.enabled) return S.mate?.code || ''; try { const m = await mateCode(); S.mate = { ...(S.mate || {}), ...m }; save(); return m.code; } catch { return ''; } }
async function shareCard(w, link = '') {
  const n = weekNumbers(w); if (!n.meals || !n.shop) return null;
  const code = await matesCode(), url = link || `${shareBase()}${code ? `?c=${code}` : ''}`, shop = P.SHOP_NAMES[n.shop];
  const list = Object.entries(weekCounts(w)).filter(([id]) => recById(id)).sort((a, b) => b[1] - a[1]).map(([id, k]) => ({ name: recById(id).name.replace(/\s*\([^)]*\)/g, ''), n: k, photo: photoOf(recById(id)) }));
  const blob = await drawCard({ look: LOOKS[lookKey()], title: `My week · ${fmtDate(S.activeWeek)} – ${fmtDate(addDays(S.activeWeek, 6))}`, cost: P.gbp(n.cost), shop, meals: n.meals, protein: n.protein, kcal: n.kcal, list, url, foot: link ? 'Open it. Copy it into your week.' : 'Planned in FU£L. First week free.', priced: `Prices checked ${n.checked}` });
  return blob && { blob, url, text: `My week: ${n.meals} meals, ${P.gbp(n.cost)} of food at ${shop}, ${n.protein}g protein a day. Planned in FU£L:` };
}
// A shared week goes into this week or next: the person's own pantry, shop and extras stay, everything about the old meals goes. A shop already logged stays in Money: it was paid for. Undo puts it all back.
function putSharedWeek(key, made, label) {
  const old = S.weeks[key] || blankWeek(), was = JSON.stringify({ week: old, spend: S.spendLog?.[key] || null, library: S.library, recipes: S.customRecipes, foods: S.customIngredients, active: S.activeWeek });
  const { pantry, useUp, rolled, shop, extras: also, choices } = old;
  S.weeks[key] = { ...blankWeek(), ...JSON.parse(JSON.stringify({ pantry: pantry || {}, useUp, rolled, shop, extras: also, choices: choices || {} })), portions: made.portions, grid: made.grid, days: made.days, cookDay: made.cookDay, snacks: made.snacks };
  const add = (have, more) => [...(have || []).filter((o) => !more.some((m) => m.id === o.id)), ...more]; S.customRecipes = add(S.customRecipes, made.recipes); S.customIngredients = add(S.customIngredients, made.foods);
  for (const id of [...Object.keys(made.portions), ...Object.keys(made.snacks)]) if (!S.library.includes(id)) S.library.push(id);
  const fresh = !S.settings.onboarded; if (fresh) S.setupFirst = true; // someone new: their own targets still come from set-up, which keeps this week as it is
  S.activeWeek = key; S.tab = 'plan'; planAdd = false; bustCaches(); save(); applyReminders(false); render({ top: true }); haptic('save');
  const gone = made.dropped ? ` ${made.dropped} meal${made.dropped === 1 ? ' is' : 's are'} no longer in FU£L.` : '';
  if (fresh && canUse()) { ensureIntro(); toast(`The week is saved.${gone} A few quick questions size it to you.`, 4500); return; }
  gateScreen(); showUndo(`It’s in ${label.toLowerCase()}.${gone}`, () => {
    const u = JSON.parse(was); S.weeks[key] = u.week; if (u.spend) (S.spendLog ||= {})[key] = u.spend; S.library = u.library; S.customRecipes = u.recipes; S.customIngredients = u.foods; S.activeWeek = S.weeks[u.active] ? u.active : key; planAdd = null; bustCaches(); save(); render({ top: true }); toast('Put back as it was'); }, 12000);
}
function shareWarn(recipes) { // what the person has told us they avoid. Never says a meal is free of anything
  const hit = recipes.filter((r) => flagged(r).length), no = recipes.filter((r) => !flagged(r).length && isAvoided(r));
  return [hit.length ? `On your allergen list: ${hit.map((r) => `${shortName(r)} (${allergenWords(flagged(r))})`).join(', ')}. Others may contain them too, so always check labels.` : '', no.length ? `Has things you do not eat: ${no.map(shortName).join(', ')}.` : ''].filter(Boolean).join(' ');
}
function shareWeeks() {
  const t = (new Date().getDay() + 6) % 7, one = (key, from) => ({ key, from, label: weekLabel(key), dates: `${fmtDate(key)} – ${fmtDate(addDays(key, 6))}`, meals: (S.weeks[key]?.grid || []).reduce((n, d) => n + P.SLOTS.filter((s) => d[s] && !P.isOut(d[s])).length, 0) });
  const now = one(S.thisMon, t), next = weekLocked(S.nextMon) ? [] : [one(S.nextMon, 0)]; return t === 6 && next.length ? next : t >= 4 ? [...next, now] : [now, ...next];
}
const PLANS = planScreens({ S, W: () => W(), save, render: (o) => render(o), esc, ic, cloud, openSheet, closeSheet, toast, showText, showUndo, ask, askChoice, accountSheet, track, haptic, nativeShare, matesCode, recipe: (id) => recById(id), recipes: () => RAW(), short: shortName, photo: (r) => photoImg(r), numbers: weekNumbers, card: shareCard, weeks: shareWeeks, put: putSharedWeek, warn: shareWarn, sharePicture: () => shareWeek(),
  blocked: (plan) => { if (!isLocked() || !plan.grid.some((d) => P.SLOTS.some((s) => { const id = P.isTub(d[s]) ? P.tubRecipe(d[s]) : d[s]; return P.isRecipeCell(id) && !inLibrary(id); }))) return false; paywall('library'); return true; } }); // the free iPhone version plans from its own recipes
const LOCK = lockIn({ S, W: () => W(), save, render: (o) => render(o), esc, ic, cloud, openSheet, closeSheet, toast, ask, accountSheet, haptic, recipe: (id) => recById(id), photo: (r) => photoImg(r), numbers: weekNumbers, streak: () => streakNow().weeks, locked: isLocked, today: () => todayISO(), sheetOpen: () => !document.getElementById('sheet').hidden, goLockIn: () => { if (S.tab !== 'lockin') { S.prevTab = SUB_SCREENS.includes(S.tab) ? S.prevTab : S.tab; S.tab = 'lockin'; save(); render({ top: true }); LOCK.opened(); } }, plans: PLANS, leave: () => screenBack() });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') LOCK.back(); });
async function shareWeek() {
  const card = await shareCard(W(), await PLANS.address(W())); if (!card) { toast('Plan some meals first'); return; }
  const { blob, url, text } = card; const file = new File([blob], 'my-fuel-week.png', { type: 'image/png' });
  const ns = await nativeShare({ text, url, blob, fileName: 'my-fuel-week.png' }); if (ns) { if (ns === 'shared') track('shared'); return; }
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text, url }); track('shared'); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  const src = URL.createObjectURL(blob);
  openSheet(`<h3>Your week, ready to post</h3><p class="small muted">Press and hold the picture to save it, then add it to your Story with your link.</p><img src="${src}" alt="My week in FU£L" style="width:100%;border-radius:14px;margin:8px 0;box-shadow:0 4px 18px rgba(27,26,46,.15)"><button class="btn block" data-action="copy-link" data-url="${esc(url)}">Copy my link</button><button class="btn ghost block" data-action="close-sheet" style="margin-top:8px">Done</button>`);
  track('shared');
}

// ----- Shop → "Where can I save?": switches Fuel can make for you -----
let saveUndo = null;  // the week as it was before the last switch. Memory only: never saved, never synced.
let priceOpen = false, trolleyOpen = false; // v99 Shop: the 'Prices by shop and savings' fold and the 'In the trolley' fold, this visit
let saveOpen = false; // the fold stays open across the redraw a switch causes; the switches are only worked out while it is open
// A throwaway copy of a week to try a change on. The live week is never touched, so nothing can be saved or drawn half-changed.
const whatIf = (w) => ({ ...w, grid: w.grid.map((d) => ({ ...d })), fresh: { ...(w.fresh || {}) } });
// Make the changes on a week (the live one, or a copy). The thigh switch is a setting, not part of the week, so it is only reported back.
function applyIdeas(w, ideas) {
  let meals = 0, thigh = false;
  for (const x of ideas) {
    if (x.kind === 'swap') { for (const [i, sl] of P.swapRecipe(w.grid, x.from, x.to, todayIdx())) if (w.fresh) delete w.fresh[`${i}-${sl}`]; meals += 1; }
    else if (x.kind === 'shop') w.shop = x.shop;
    else if (x.kind === 'thigh') thigh = true;
  }
  return { meals, thigh };
}
// What the till would really come to with these switches made. Meals are sized to the targets and packs come in fixed sizes, so trying it is the only honest price.
function tillIf(w, ideas) { const x = whatIf(w); const r = applyIdeas(x, ideas); return tillNow(x, { thigh: r.thigh || S.settings.preferThigh })?.total ?? null; }
function saveIdeas(w) {
  const now = tillNow(w); const list = []; if (!now || !w.grid) return { list, all: 0 };
  const T0 = shopTotals(w); const started = T0.chosen.lines.some((l) => w.ticks?.[`${T0.chosen.shop}:${l.id}`]); if (started) return { list, all: 0, started }; // something is already in the basket (or the shop is done): a switch now would promise money that is already spent and rewrite the logged total
  const from = todayIdx(); const counts = P.gridCounts(liveGrid(w));
  const dear = Object.entries(counts).map(([rid, n]) => { const r = recById(rid); return r && !r.slots.includes('snack') ? { r, n, pp: metaFor(r).c.cost || 0, protein: metaFor(r).pp } : null; }).filter((m) => m && m.pp >= 1.5).sort((a, b) => b.pp * b.n - a.pp * a.n).slice(0, 3);
  const pool = suggestions(40).map((r) => ({ r, cost: metaFor(r).c.cost || 0, protein: metaFor(r).pp })); // suggestions() is already only your recipes, and nothing with a food you avoid
  const used = new Set(); const opts = [];
  for (const m of dear) {
    const slots = new Set(); w.grid.forEach((d, i) => { if (i >= from) for (const sl of P.SLOTS) if (d[sl] === m.r.id) slots.add(sl); });
    // a fair swap: not in the week already, cheaper a portion on paper, protein within 80%, allowed in every slot the old meal sits in. The paper price only shortlists (cheapest 12); the till decides.
    const cands = pool.filter((c) => c.r.id !== m.r.id && canSuggest(c.r) && !counts[c.r.id] && c.cost > 0 && c.cost < m.pp && c.protein >= m.protein * 0.8 && [...slots].every((sl) => c.r.slots.includes(sl))).sort((a, b) => a.cost - b.cost).slice(0, 12);
    const ideas = [];
    for (const c of cands) {
      const idea = { kind: 'swap', key: `swap:${m.r.id}:${c.r.id}`, from: m.r.id, to: c.r.id, title: `Swap ${m.r.short || m.r.name} for ${c.r.short || c.r.name}`, sub: `${m.n * people()} portion${m.n * people() > 1 ? 's' : ''} · ${c.protein}g protein each instead of ${m.protein}g` };
      const x = whatIf(w); applyIdeas(x, [idea]); if (!P.keepsInPlace(c.r, x.grid, x.cookDay, freshMap(x, true))) continue; // it would go off where the old meal sits
      const t = tillNow(x)?.total ?? null; idea.save = t === null ? 0 : P.round2(now.total - t); if (idea.save >= 1) ideas.push(idea);
    }
    if (ideas.length) opts.push(ideas.sort((a, b) => b.save - a.save));
  }
  // Biggest saving first, so the top row is the best single switch and tapping down the list never undercuts a bigger promise further down.
  opts.sort((a, b) => b[0].save - a[0].save);
  for (const ideas of opts) {
    // Switches share packs (two chicken meals split one tray), so each one is priced twice: on its own (what its button promises) and on top of the switches already listed (so "make all" adds up to more, not less).
    let best = null; const soFar = list.length ? tillIf(w, list) : now.total;
    for (const idea of ideas) {
      if (used.has(idea.to)) continue;
      const t2 = list.length ? tillIf(w, [...list, idea]) : null; idea.extra = !list.length ? idea.save : t2 === null || soFar === null ? 0 : P.round2(soFar - t2);
      if (idea.extra >= 1 && (!best || idea.extra > best.extra)) best = idea; // every row shown is worth making together with the rows above it
    }
    if (best) { list.push(best); used.add(best.to); }
  }
  const T = shopTotals(w); const ticked = Object.entries(w.ticks || {}).some(([k, on]) => on && k.startsWith(`${T.chosen.shop}:`)); // ticks belong to a shop: don't offer to move a shop that is under way
  if (T.best && T.best !== T.chosen && !T.best.unpriced.length && !ticked && T.chosen.comparable - T.best.comparable >= 0.5) list.push({ kind: 'shop', key: `shop:${T.best.shop}`, shop: T.best.shop, save: P.round2(T.chosen.comparable - T.best.comparable), title: `Shop at ${P.SHOP_NAMES[T.best.shop]} instead`, sub: 'The same list, cheaper there.' });
  if (!S.settings.preferThigh && !avoidedIds().has('chicken_thigh') && T.chosen.lines.some((l) => l.id === 'chicken_breast')) { const idea = { kind: 'thigh', key: 'thigh', title: 'Thigh fillets instead of breast', sub: 'Stays on every week until you switch it back in Settings.' }; const t = tillIf(w, [idea]); idea.save = t === null ? 0 : P.round2(now.total - t); if (idea.save >= 0.5) list.push(idea); } // only when it truly is cheaper this week
  const allT = list.length > 1 ? tillIf(w, list) : null;
  const all = allT === null ? 0 : P.round2(now.total - allT);
  return { list, all: all > Math.max(0, ...list.map((x) => x.save)) ? all : 0 }; // switches share packs, so together they can save less than one alone: then there is no "all" button
}
function restoreSave(u) { const w = S.weeks[u.week]; if (!w) return; w.grid = u.grid; w.portions = u.portions; w.overflow = u.overflow; w.fresh = u.fresh; if (u.shop === undefined) delete w.shop; else w.shop = u.shop; if (u.done) w.done = u.done; else delete w.done; S.spendLog ||= {}; if (u.log) S.spendLog[u.week] = u.log; else delete S.spendLog[u.week]; if (!!S.settings.preferThigh !== u.thigh) { S.settings.preferThigh = u.thigh; bustCaches(); } }
// The Undo on offer, if the week is still exactly as the switch left it (a sync, a restore or a Plan edit in between drops it).
function undoFor(w) { const u = saveUndo; return u && u.week === S.activeWeek && u.after === JSON.stringify([w.grid, w.shop, !!S.settings.preferThigh]) ? u : null; }
function applySave(key) {
  const w = W(); const before = tillNow(w); if (!before) return;
  const ideas = saveIdeas(w); const todo = key ? ideas.list.filter((x) => x.key === key) : ideas.list; // worked out again from the live week, so a stale button can never make a stale switch
  if (!todo.length) { render(); return; }
  const snap = { week: S.activeWeek, grid: JSON.parse(JSON.stringify(w.grid)), portions: { ...w.portions }, overflow: JSON.parse(JSON.stringify(w.overflow || [])), fresh: { ...(w.fresh || {}) }, shop: w.shop, thigh: !!S.settings.preferThigh, done: w.done ? { ...w.done } : null, log: S.spendLog?.[S.activeWeek] ? { ...S.spendLog[S.activeWeek] } : null };
  w.fresh ||= {}; const { meals, thigh } = applyIdeas(w, todo); if (thigh) { S.settings.preferThigh = true; bustCaches(); } if (meals) portionsFromGrid(w);
  const after = tillNow(w); const saved = after ? P.round2(before.total - after.total) : 0;
  if (saved <= 0) { restoreSave(snap); save(); render(); toast('That would not save anything this week'); return; }
  const shopTo = todo.find((x) => x.kind === 'shop');
  const what = [meals ? `Switched ${meals} meal${meals > 1 ? 's' : ''}` : '', shopTo ? `${meals ? 'now' : 'Now'} shopping at ${P.SHOP_NAMES[shopTo.shop]}` : '', thigh ? `${meals || shopTo ? 'thigh' : 'Thigh'} instead of breast` : ''].filter(Boolean).join(', ');
  snap.text = `${what}. ${P.gbp(saved)} cheaper.`; snap.after = JSON.stringify([w.grid, w.shop, !!S.settings.preferThigh]); saveUndo = snap; saveOpen = true;
  shopDone(w); save(); render(); toast(snap.text);
  document.querySelector('.undo-box')?.scrollIntoView({ block: 'center' }); // the fold got shorter, so the page slid past the Undo box: bring it back where the thumb is
}
function undoSave() { const u = undoFor(W()); saveUndo = null; if (u) { restoreSave(u); shopDone(W()); save(); toast('Put back how it was'); } render(); }
function renderShop() {
  const w = W(); const ing = ING(), recipes = REC();
  const T = shopTotals(w, { recipes }); const { counts, resolve, rawNeeds, needsAll, pantryFor, needs, ranked, byShop, isStock, chosen } = T;
  const usedBy = {};
  for (const [rid, n] of Object.entries(counts)) { const r = recById(rid); if (!r) continue; for (const x of r.ingredients) for (const id of resolve(x.id)) (usedBy[id] ||= []).push(`${r.short || r.name} ×${n}`); }
  for (const e of extras(w)) (usedBy[e.id] ||= []).push(e.scope === 'week' ? 'extra this week' : 'extra every week');
  const choiceHtml = Object.keys(rawNeeds).map(ingById).filter((it) => it?.choices?.length).map((it) => { const picks = chosenFor(w, it); return `<div class="small muted" style="margin-bottom:6px"><b>${esc(it.name)}</b> · pick yours</div><div class="chip-row">${it.choices.map((c) => `<button class="chip ${picks.includes(c) ? 'on' : ''}" data-action="choice-toggle" data-choice="${it.id}" data-val="${c}">${esc((ingById(c)?.name || c).replace(/^Frozen /, ''))}</button>`).join('')}</div>`; }).join('');
  const shopTop = `${titleRow('Shop', 2, '')}${weekSwitch()}`; const head = shopTop + tipCard('shop');
  if (!Object.keys(needsAll).length) return `${head}<p class="lit">${onlyTubs(w) ? 'Nothing to buy. Your meals this week come out of the freezer.' : 'Nothing to buy yet. <b>Pick your meals</b> and the list builds itself.'}</p><button class="btn block" data-action="go-tab" data-to="plan">Pick my meals</button>${gl('Also buy every week', gr('Add something', '', 'data-action="extra-add"', { icon: 'plus' }), 'Things that are not part of a meal but you always get. They are priced into the list.')}`;
  const budget = S.settings.budget;
  // The budget is judged on the one total. If only one-off stock-ups push it over we say so kindly (amber, not red): next week is just the food.
  const verdict = P.budgetVerdict(chosen.weekly, 0, budget); // v86: the budget is judged on the week's food; one-off basics are shown on their own
  // the list for the chosen shop
  const online = { tesco: (q) => `https://www.tesco.com/groceries/en-GB/search?query=${encodeURIComponent(q)}`, asda: (q) => `https://www.asda.com/groceries/search/${encodeURIComponent(q)}`, sainsburys: (q) => `https://www.sainsburys.co.uk/gol-ui/SearchResults/${encodeURIComponent(q)}` };
  const cheapestFor = (id) => { let m = null; for (const s of P.SHOPS) { const l = byShop[s]?.lines.find((x) => x.id === id); if (l && (m === null || l.cost < m.cost)) m = { cost: l.cost, shop: s }; } return m; };
  // v99: one short line per item (what it is, then the pack to pick up), the whole row is the tick, and a ticked line leaves the list for
  // "In the trolley" at the end, so the list gets shorter as you shop. Basics sit in their aisles with everything else.
  const tickKey = (l) => `${chosen.shop}:${l.id}`; const left = Object.fromEntries(leftovers(T).map((x) => [x.id, x]));
  const lineHtml = (line) => {
    const l = line.more || line, k = tickKey(l), done = line.got;
    const shelfName = l.pack.name.replace(/\s*\((?!\d+\s?(g|ml|kg|l)\b)[^)]*\)/g, '').trim(); // drop notes like "(Aldi has no natural skyr)" but keep sizes like "(580g)"
    const what = (ingById(l.id)?.name || shelfName).replace(/\s*\([^)]*\)/g, '').trim();
    const size = (shelfName.match(/\d+(?:\.\d+)?\s?(?:kg|g|ml|l|cl)\b|\d+\s?(?:pack|pk)\b/gi) || []).pop() || ''; // the pack size leads the second line, where a long shelf name would otherwise cut it off
    return `<label class="line ${done ? 'done' : ''}"><input type="checkbox" data-tick="${k}" data-what="${esc(what)}" ${done ? 'checked' : ''}><span class="grow"><span class="name">${l.n > 1 ? `<b class="n">${l.n} ×</b> ` : ''}${esc(what)}</span><span class="sub">${esc(size ? `${size} · ${shelfName.replace(size, '').replace(/\s{2,}/g, ' ').trim()}` : shelfName)}</span>${line.more ? '<span class="sub leaves">More, on top of what you ticked</span>' : left[l.id] && !done ? `<span class="sub leaves">Leaves about ${P.about(left[l.id].leftover, l.unit)}</span>` : ''}</span>${reportsOn() ? `<button type="button" class="cost pricebtn" data-action="price-wrong" data-id="${l.id}" aria-label="${P.gbp(l.cost)}. Price wrong?">${P.gbp(l.cost)}</button>` : `<span class="cost">${P.gbp(l.cost)}</span>`}</label>`;
  };
  // grouped by aisle so the list reads top to bottom as you walk the shop
  const aisleHtml = (ls) => { const groups = {}; for (const l of ls) (groups[aisleOf(ingById(l.id))] ||= []).push(l); return AISLES.filter(([k]) => groups[k]).map(([k, label]) => `<h4 class="aisle">${label}<span>${groups[k].length}</span></h4>${groups[k].map(lineHtml).join('')}`).join(''); };
  const weekLines = chosen.lines.filter((l) => !isStock(l.id));
  const toGet = chosen.lines.filter((l) => !l.got), got = chosen.lines.filter((l) => l.got);
  const lines = aisleHtml(toGet);
  const trolleyHtml = got.length ? `<details class="trolley" id="trolleyfold" ${trolleyOpen ? 'open' : ''}><summary>In the trolley <span>${got.length}</span><i>Tap one to put it back</i></summary>${got.map(lineHtml).join('')}</details>` : '';
  const aisleGroups = {}; for (const l of weekLines) (aisleGroups[aisleOf(ingById(l.id))] ||= []).push(l);
  const breakdown = AISLES.filter(([k]) => aisleGroups[k]).map(([k, label]) => `${label.split(',')[0].split(' &')[0]} ${P.gbp(P.round2(aisleGroups[k].reduce((t, l) => t + l.cost, 0)))}`).concat(chosen.stock ? [`Stock-ups ${P.gbp(chosen.stock)}`] : [], chosen.elsewhereWeek ? [`From another shop ${P.gbp(chosen.elsewhereWeek)}`] : []).join(' · '); // adds up to the one total, so it lives under "Why £X?" and not beside the big number
  const extraRows = extras(w).map((e) => { const it = ingById(e.id); const l = chosen.lines.find((x) => x.id === e.id); return `<div class="line"><span class="grow"><span class="name">${esc(it.name)}</span><span class="sub">${e.scope === 'week' ? 'this week only' : 'every week'}${l ? ` · ${esc(l.pack.name.replace(/\s*\([^)]*\)/g, ''))}` : pantryFor[e.id] !== undefined ? ' · already in your pantry' : ' · no price at this shop'}</span></span><button class="chip" data-action="extra-qty" data-id="${e.id}" data-scope="${e.scope}">${P.fmtQty(e.qty, it.unit)}${it.unit === 'each' ? (e.qty === 1 ? ' piece' : ' pieces') : ''}</button><span class="cost">${l ? P.gbp(l.cost) : '—'}</span><button class="btn ghost small" data-action="extra-remove" data-id="${e.id}" data-scope="${e.scope}" aria-label="Remove">×</button></div>`; }).join('');
  const extrasCard = extraRows ? `<h2>Extras</h2><div class="card">${extraRows}</div>` : '';
  const complete = chosen.lines.length > 0 && chosen.lines.every((l) => l.got);
  const paid = S.spendLog?.[S.activeWeek] || w.done || { total: chosen.comparable, shop: chosen.shop }; // what was logged, not today's price of the days left
  const doneBox = complete ? `<div class="done-box"><b>Shop done ✓</b> ${P.gbp(paid.total)} at ${P.SHOP_NAMES[paid.shop]}${w.done?.date ? ` on ${fmtDate(w.done.date)}` : ''}. Logged under Settings → Money.</div>` : '';
  const notSold = chosen.notSold.map((m) => esc(m.name.replace(/\s*\([^)]*\)/g, ''))); const unpriced = chosen.unpriced.map((m) => esc(m.name));
  const missing = (notSold.length ? `<div class="warn-box">Not sold at ${P.SHOP_NAMES[chosen.shop]}: ${notSold.join(', ')}. Pick ${notSold.length > 1 ? 'them' : 'it'} up elsewhere; the price above already counts ${notSold.length > 1 ? 'them' : 'it'}.</div>` : '') + (unpriced.length ? `<div class="warn-box">No ${P.SHOP_NAMES[chosen.shop]} price on file for: ${unpriced.join(', ')}.${chosen.shop === 'lidl' ? ' Lidl publishes no prices online.' : ''}</div>` : '');
  const done = chosen.lines.filter((l) => !isStock(l.id) && l.got).length; const weekCount = chosen.lines.filter((l) => !isStock(l.id)).length;
  // item-by-item, folded away
  const ids = Object.keys(needs).filter((id) => ingById(id));
  const SHORT = { ...P.SHOP_NAMES, sainsburys: 'Sains' };
  const cmpRows = ids.map((id) => { const it = ingById(id); const min = cheapestFor(id); return `<div class="cmp-row"><div class="cmp-name">${esc(it.name)}<span class="sub">${P.fmtQty(P.round1(needs[id]), it.unit)}</span></div><div class="cmp-shops">${P.SHOPS.map((s) => { const l = byShop[s]?.lines.find((x) => x.id === id); return `<span class="cmp-cell ${l && min && s === min.shop ? 'min' : ''} ${s === chosen.shop ? 'here' : ''}"><i>${SHORT[s]}</i><b>${l ? P.gbp(l.cost) : '—'}</b></span>`; }).join('')}</div></div>`; }).join('');
  const items = `<details class="fold"><summary><b>Compare item by item</b><span class="muted small">every line at every shop</span></summary><div class="cmp">${cmpRows}</div></details>`;
  // Why this much, and where the money could be saved: dearest meals, dearest lines, cheaper-elsewhere lines, the two-shop split, stock-ups.
  const mealCosts = Object.entries(counts).map(([rid, k]) => { const r = recById(rid); return r ? { r, n: k, cost: P.round2((metaFor(r).c.cost || 0) * k), pp: metaFor(r).c.cost || 0 } : null; }).filter(Boolean).sort((a, b) => b.cost - a.cost);
  const dearLines = [...chosen.lines].sort((a, b) => b.cost - a.cost).slice(0, 5);
  const cheaperElsewhere = chosen.lines.map((l) => { const c = cheapestFor(l.id); return c && c.shop !== chosen.shop && l.cost - c.cost >= 0.3 ? { l, c, save: P.round2(l.cost - c.cost) } : null; }).filter(Boolean).sort((a, b) => b.save - a.save);
  const savePot = P.round2(cheaperElsewhere.reduce((t, x) => t + x.save, 0));
  // Switches are priced by really trying them (see saveIdeas), and only while the fold is open so the page stays quick.
  const ideas = saveOpen ? saveIdeas(w) : { list: [], all: 0 }; const undo = undoFor(w);
  const ideaRow = (x) => `<div class="line saverow"><span class="grow"><span class="name">${esc(x.title)}</span><span class="sub">${esc(x.sub)}</span></span><span class="cost alt">−${P.gbp(x.save)}</span><button class="btn small" data-action="save-switch" data-key="${esc(x.key)}">Switch</button></div>`;
  const undoHtml = undo ? `<div class="done-box undo-box"><span>${esc(undo.text)}</span><button class="btn ghost small" data-action="save-undo">Undo</button></div>` : '';
  const whyHtml = !chosen.lines.length ? '' : isLocked() ? `<button class="lockrow" data-action="paywall" data-why="compare"><span class="grow"><b>Where can I save?</b><small>Cheaper switches, made for you</small></span>${lockMark()}</button>` : `<details class="fold" id="savefold" ${saveOpen ? 'open' : ''}><summary><b>Where can I save?</b><span class="muted small">cheaper switches, made for you</span></summary>
    ${undoHtml}
    ${ideas.list.map(ideaRow).join('') || `<p class="small muted">${!saveOpen ? 'Working out the switches…' : undo ? 'Nothing else worth switching.' : ideas.started ? (w.done ? 'This shop is done.' : 'Untick your list to see switches again.') : 'Nothing cheaper that keeps your protein up.'}</p>`}
    ${ideas.list.length > 1 && ideas.all > 0 ? `<button class="btn block" data-action="save-all" style="margin-top:10px">Make all these switches · ${P.gbp(ideas.all)} cheaper</button>` : ''}
    </details>`; // Cameron: just the switches. The price-of-everything lists went.
  const splitHtml = '';
  // the switcher shows the week's food; this is the till, basics included, shop by shop
  const tillHtml = isLocked() ? '' : `<div class="shoprows tills">${ranked.filter((b) => b.lines.length).map((b) => `<div class="${b === chosen ? 'here' : ''}"><b>${P.SHOP_NAMES[b.shop]}<small>${[b.stock > 0.004 ? `${P.gbp(b.stock)} of basics` : '', b.notSold.length ? `${b.notSold.length} not sold there` : '', `checked ${dateRange(listDates(T, b))}`].filter(Boolean).join(' · ')}</small></b><span>${P.gbp(b.comparable)}</span></div>`).join('')}</div><p class="small muted" style="margin:6px 0 12px">What you would pay today, basics included. Anything a shop does not sell is priced at the cheapest one that does.</p>`;
  const unpricedAll = ids.filter((id) => !(ingById(id)?.packs || []).length).map((id) => ingById(id)?.name);
  const haveIds = Object.keys(needsAll).filter((id) => pantryFor[id] !== undefined);
  const full = haveIds.length ? shopTotals(w, { recipes, all: true }).byShop[chosen.shop] : null; const pantrySave = full ? P.round2(full.comparable - chosen.comparable) : 0; // a saving, not a second total
  const haveRows = haveIds.map((id) => { const it = ingById(id); const v = pantryFor[id]; return `<div class="line"><span class="grow"><span class="name">${esc(it?.name || id)}</span><span class="sub">${v === true ? 'plenty' : `you have ${P.fmtQty(v, it?.unit || 'g')}`} · ${esc((usedBy[id] || []).join(', '))}</span></span><button class="btn ghost small" data-action="need" data-id="${id}">Need it</button></div>`; }).join('');
  // Cupboard check. New people never open Pantry, see the full first-shop price and think Fuel is dear. So the question comes to them, here, under the price:
  // tap what you already own and watch the number fall. It is the same tick as Pantry (w.pantry), shown until they say they are done for this week.
  if (cup.week !== S.activeWeek) { cup = { week: S.activeWeek, ids: new Set(), costs: {}, base: null }; cupOpen = false; }
  const startedShop = chosen.lines.some((l) => w.ticks[`${chosen.shop}:${l.id}`]);
  const cupPool = [...chosen.lines.map((l) => ({ id: l.id, cost: l.cost })), ...chosen.notSold.map((m) => ({ id: m.id, cost: T.cheapestElsewhere(m.id, chosen.shop) }))].filter((x) => ingById(x.id) && !cup.ids.has(x.id));
  const cupOrder = [...cupPool.filter((x) => isStock(x.id)).sort((x, y) => y.cost - x.cost), ...cupPool.filter((x) => !isStock(x.id)).sort((x, y) => x.cost - y.cost)]; // cupboard basics first (most likely owned), then the cheap everyday bits
  const cupMine = [...cup.ids].filter((id) => w.pantry[id] !== undefined);
  let cupHtml = '';
  if (!w.done && !w.cupChecked && !startedShop && (cupOrder.length || cupMine.length)) {
    cup.base ??= chosen.comparable; const off = P.round2(cup.base - chosen.comparable);
    const basics = chosen.stock > 0.004; const shown = basics ? cupOrder.filter((x) => isStock(x.id)).slice(0, 16) : cupOrder.slice(0, 14);
    const chipName = (id) => esc((ingById(id)?.name || id).replace(/\s*\([^)]*\)/g, ''));
    const open = cupOpen || cupMine.length > 0;
    const title = basics ? `First shop? Add ${P.gbp(chosen.stock)} of basics` : 'Already got any of this?';
    const line = basics ? `Oil, rice, spices, stock. Bought once, then in your pantry. At the till today: <b>${P.gbp(chosen.comparable)}</b>.` : 'Tap what you have and it comes off the list.';
    cupHtml = `<div class="card cupcheck"><h3>${title}${off > 0 ? ` <b class="cupoff">${P.gbp(off)} off</b>` : ''}</h3><p class="small muted" style="margin:0 0 6px">${line}</p>
    ${open ? `<div class="chip-row">${cupMine.map((id) => `<button class="chip on" data-action="cup-tick" data-id="${id}">✓ ${chipName(id)}</button>`).join('')}${shown.map((x) => `<button class="chip" data-action="cup-tick" data-id="${x.id}" data-cost="${x.cost}">${chipName(x.id)}${x.cost ? `<small>${P.gbp(x.cost)}</small>` : ''}</button>`).join('')}</div>
    <div class="rowbtns"><button class="btn" data-action="cup-done">${cupMine.length ? `Done · shop is now ${P.gbp(chosen.comparable)}` : 'Done'}</button><button class="btn ghost" data-action="go-pantry">${cupOrder.length > shown.length ? `See all ${cupOrder.length + cupMine.length}` : 'Full cupboard'}</button></div>`
    : `<div class="rowbtns"><button class="btn ghost" data-action="cup-open">I've got some already</button><button class="btn" data-action="cup-done">I need them all</button></div>`}</div>`;
  }
  // The two numbers people screenshot: the cheapest protein on the list, and what a meal works out at (the meal deal is a reference, not a claim).
  const stS = P.gridStats(liveGrid(w), recipes, ing, snackExtra(w), liveDays(w)); const cp = cheapestProtein(chosen.lines.filter((l) => ['protein', 'dairy'].includes(ingById(l.id)?.category)), ingById); const pm = mealCost(mealsFood(w, chosen), stS.filled * people());
  const factsHtml = cp || pm ? `<div class="pair ${cp && pm ? '' : 'one'}" style="margin-top:22px">${pm ? `<div class="pc onp"><small>A meal costs</small><b>${P.gbp(pm)}</b><span>Tesco meal deal £3.85, Clubcard price (Which?, 2026)</span></div>` : ''}${cp ? `<div class="pc"><small>Cheapest protein</small><b>${cp.pencePer30g >= 100 ? P.gbp(cp.pencePer30g / 100) : `${cp.pencePer30g}p`}</b><span>for 30g · ${esc(cp.name.replace(/\s*\([^)]*\)/g, '').toLowerCase())}</span></div>` : ''}</div>` : '';
  const toolRows = gl('', gr('Add something to this shop', '', 'data-action="extra-add"', { icon: 'plus' }) + gr('Share the list', '', 'data-action="share-list"', { icon: 'share' }) + gr('Copy the list', '', 'data-action="copy-list"', { icon: 'copy', plain: true }) + (online[chosen.shop] ? grLink(`Shop online at ${P.SHOP_NAMES[chosen.shop]}`, online[chosen.shop](''), { icon: 'basket', blank: true }) : ''));
  const cd = cookData(w).rs; const nextRow = `<button class="nextrow" data-action="go-tab" data-to="cook"><span class="grow"><small>Next · step 3 of 3</small><b>Cook ${cookShort(w)}</b><span>${cd.list.length ? `${cd.list.length} recipe${cd.list.length === 1 ? '' : 's'} · ${hm(cd.minutes)}` : 'Nothing to batch cook'}</span></span><i>${ic('go', 20)}</i></button>`;
  // v88: price → where are you shopping → basics → save fold → the list → stock-ups → extras → facts → share → next
  const verdictHtml = verdict.state === 'ok' ? `<p class="verdict ok">✓ ${P.gbp(verdict.left)} under your ${P.gbp(budget)}</p>` : `<p class="verdict over">${P.gbp(verdict.over)} over your ${P.gbp(budget)} · <a href="#" data-action="open-save"${lockAttr('compare')}>Where can I save?</a></p>`;
  const myShopCard = isLocked() && !S.settings.myShop ? `<div class="card myshop"><h3>Where do you shop?</h3><p class="small muted" style="margin:2px 0 10px">Your list is for one supermarket. Pick yours; you can change it in Settings.</p><div class="chip-row">${P.SHOPS.map((x) => `<button class="chip ${x === chosen.shop ? 'on' : ''}" data-action="my-shop" data-shop="${x}">${P.SHOP_NAMES[x]}</button>`).join('')}</div></div>` : '';
  return `${shopTop}${clashNote()}
  ${myShopCard}
  ${doneBox}
  <div class="card shophead slim"><div class="row"><span class="grow"><b class="bigtotal">${P.gbp(chosen.weekly)}</b> <span class="muted">at ${P.SHOP_NAMES[chosen.shop]}</span></span><span class="leftn"><b>${toGet.length}</b> left</span></div>
    <div class="budget prog"><i style="width:${chosen.lines.length ? Math.round(got.length / chosen.lines.length * 100) : 0}%"></i></div>
    ${verdictHtml}${chosen.stock > 0.004 ? `<p class="small muted" style="margin:2px 0 0">Plus ${P.gbp(chosen.stock)} of cupboard basics, bought once.</p>` : ''}
  </div>
  ${switcher(T)}
  <details class="fold" id="pricefold" ${priceOpen ? 'open' : ''}><summary><b>Prices by shop and savings</b><span class="muted small">${isLocked() ? (cupHtml ? 'Tick off what you own. Compare shops with Premium' : 'Compare shops with Premium') : cupHtml ? 'Compare shops and tick off what you own' : 'Compare shops'}</span></summary>
    ${tillHtml}
    ${cupHtml}
    ${whyHtml}
    ${choiceHtml ? `<div class="card">${choiceHtml}</div>` : ''}
  </details>
  ${missing}
  <div class="card list main onp"><div class="listhead"><h3>${P.SHOP_NAMES[chosen.shop]} shopping list</h3><span>${toGet.length ? `${toGet.length} to get` : 'All done'}</span></div>${lines || (got.length ? '<p class="muted" style="margin:6px 0">Everything is in the trolley.</p>' : '<p class="muted">Nothing priced at this shop.</p>')}${trolleyHtml}</div>
  ${chosen.lines.length ? `<p class="gl-foot listfoot">Prices checked ${dateRange(listDates(T, chosen))}${isStale(listDates(T, chosen).filter(Boolean).sort()[0], todayISO()) ? ' · the older ones may be out of date' : ''}.${reportsOn() ? ' Price wrong? Tap it to tell us.' : ''}</p>` : ''}
  ${w.done ? '' : useUpRest(w, T)}
  ${extrasCard}
  ${toolRows}
  ${factsHtml}
  ${unpricedAll.length ? `<div class="card"><h3>No price anywhere yet</h3><p class="small muted">${unpricedAll.map(esc).join(', ')}. Left out of the total.</p></div>` : ''}
  ${haveRows ? `<details class="fold"><summary><b>Already in your pantry</b><span class="muted small">${haveIds.length} left off the list${pantrySave > 0.004 ? ` · ${P.gbp(pantrySave)} saved` : ''}</span></summary>${haveRows}</details>` : ''}
  <div style="margin-top:22px">${nextRow}</div>
  <details class="fold quiet"><summary><b>About these prices</b></summary><p class="small muted">Prices on this week's lists were read on: ${T.ranked.filter((b) => b.lines.length).map((b) => `${P.SHOP_NAMES[b.shop]} ${dateRange(listDates(T, b))}`).join(' · ')}.</p><p class="small muted">${esc(DATA.priceNote || '')}</p></details>`;
}
const dayOf = (i) => P.DAYS[((i % 7) + 7) % 7];
const tubNow = (w, key, d, sl) => { const v = w.grid[d][sl]; return P.uneatenTub(recById(P.isTub(v) ? P.tubRecipe(v) : v), v, d, w.cookDay, freshMap(w)[`${d}-${sl}`], P.daysBetween(key, todayISO())); };
// A day that has gone: was the meal eaten? If not, and it is still good, it goes in the freezer as a tub and straight into next week's first free slot.
async function pastCell(w, day, slot) {
  const cur = w.grid[day][slot]; const rid = P.isTub(cur) ? P.tubRecipe(cur) : cur; const r = rid && !P.isOut(rid) ? recById(rid) : null;
  if (!r) { toast('Nothing was planned there'); return; }
  const t = tubNow(w, S.activeWeek, day, slot), keep = t.frozen ? { value: 'freeze', label: "Didn't eat it — still in the freezer", sub: 'Goes into next week', ghost: true } : t.freeze ? { value: 'freeze', label: "Didn't eat it — freeze it", sub: 'Goes in the freezer and into next week', ghost: true } : null;
  const v = await askChoice(`${P.DAYS[day]} ${slot}: ${r.name}`, [{ value: 'eaten', label: 'Eaten', sub: 'Leave it as it is' }, ...(keep ? [keep] : []), { value: 'skip', label: "Didn't eat it — bin the slot", sub: t.frozen ? 'If it has been out of the freezer, bin the food too' : t.past && r.cookMinutes > 0 ? `Eat by ${dayOf(t.eatBy)}: too late to freeze, so bin the food too` : 'Just mark it as not eaten', ghost: true }]);
  if (!v || v === 'eaten') return;
  w.grid[day][slot] = 'out';
  if (v === 'freeze') {
    S.tubs[r.id] = (S.tubs[r.id] || 0) + 1;
    const nxt = S.weeks[S.nextMon]; if (nxt && !nxt.grid) relayout(nxt);
    let placed = null;
    if (nxt?.grid) for (let d = 0; d < 7 && !placed; d++) { if (!nxt.days[d]) continue; for (const sl of P.SLOTS) if (r.slots.includes(sl) && !nxt.grid[d][sl]) { nxt.grid[d][sl] = `tub:${r.id}`; S.tubs[r.id] -= 1; placed = `${P.DAYS[d]} ${sl}`; break; } }
    toast(placed ? `Frozen and put into next week: ${placed}` : 'Frozen. Tap an empty slot next week to use it');
  } else toast('Marked as not eaten');
  save(); render();
}
// ----- The Sunday check-in (v86): three taps on Sunday, and next week is planned from what actually happened -----
// CI is the check-in under way; nothing is saved until the last tap. S.checkins[week], S.meals (eaten/skipped per recipe), S.weights,
// S.spendLog (the till total) and S.tubs (uneaten portions that freeze) are what it leaves behind.
let CI = null;
function checkinWeeks() { const t = (new Date().getDay() + 6) % 7; return Object.keys(S.weeks).filter((k) => k <= S.thisMon && k >= addDays(S.thisMon, -7) && checkinDue({ weekKey: k, thisMon: S.thisMon, todayIdx: t, planned: Object.values(S.weeks[k].portions || {}).some((n) => n > 0), hasCheckin: !!(S.checkins || {})[k] })).sort(); }
function checkinStart(key) {
  const w = S.weeks[key]; if (!w) { toast('Nothing to check in'); return; } if (!w.grid) relayout(w);
  const planned = {}, tubs = {}, today = P.daysBetween(key, todayISO()); // tubs: per recipe, how many were boxed for the freezer, and whether any tub is now too old to freeze
  w.grid.forEach((d, i) => { for (const sl of P.SLOTS) { const v = d[sl]; const rid = P.isRecipeCell(v) ? v : P.isTub(v) ? P.tubRecipe(v) : null; if (!rid || !recById(rid)) continue; planned[rid] = (planned[rid] || 0) + 1;
    const t = tubNow(w, key, i, sl), c = (tubs[rid] ||= { frozen: 0, old: false, eatBy: null }); if (t.frozen) c.frozen++; if (t.frozen ? i <= today : t.past) c.old = true; if (t.past) c.eatBy = t.eatBy; } });
  if (!Object.keys(planned).length) { toast('Nothing was planned that week'); return; }
  const c = shopTotals(w, { whole: true }).chosen; // the whole week's list: by Sunday the days still to come are nearly none
  const last = S.checkins?.[key] ? { ...S.checkins[key] } : null; // done before: open with those answers, and take what they added back off before the new ones go on
  if (last) last.tubs ||= Object.fromEntries(Object.entries(last.planned || {}).map(([rid, p]) => [rid, recById(rid)?.freezer ? Math.max(0, p - (last.eaten?.[rid] || 0)) : 0])); // saved before the tubs were kept: every uneaten portion that freezes became one
  CI = { week: key, step: 1, planned, eaten: { ...planned }, out: 0, till: w.done?.total ?? null, listPrice: c ? c.comparable : null, shop: w.done?.shop || c?.shop || 'aldi', shopName: c ? P.SHOP_NAMES[c.shop] : '', items: c ? c.lines.length : 0, portions: 'same', weight: '', left: checkinLeft(w), kept: {}, tubs, frozen: {}, last };
  if (last) Object.assign(CI, { eaten: Object.fromEntries(Object.entries(planned).map(([rid, p]) => [rid, Math.min(p, last.eaten?.[rid] ?? p)])), out: last.out || 0, till: last.till ?? null, shop: last.shop || CI.shop, portions: last.portions || 'same', weight: last.weight ?? '', kept: { ...S.weeks[checkinTarget()]?.rolled }, frozen: { ...last.tubs } });
  checkinStep(1);
}
// What the week's packs left over, for "Still have some?": the food that was bought (everything on the list if nothing was ticked), biggest first.
function checkinLeft(w) {
  const T = shopTotals(w, { whole: true }); if (!T.chosen) return [];
  const got = new Set(Object.entries(w.ticks || {}).filter(([, on]) => on).map(([k]) => k.split(':')[1]));
  const cost = Object.fromEntries(T.chosen.lines.map((l) => [l.id, l.cost]));
  return leftovers(T).filter((l) => !got.size || got.has(l.id)).sort((a, b) => b.share * cost[b.id] - a.share * cost[a.id]).slice(0, 5);
}
// The answers go into the next week's Pantry as amounts, so its list buys less. Doing the check-in again replaces them; an amount typed in Pantry is left alone.
function rollLeftovers() {
  const to = S.weeks[checkinTarget()]; if (!to || !CI.left.length) return; to.pantry ||= {}; to.rolled ||= {};
  for (const l of CI.left) {
    const v = CI.kept[l.id]; if (!v) continue; const mine = to.rolled[l.id]; if (to.pantry[l.id] !== undefined && !mine) continue;
    if (v === 'none') { if (mine) { delete to.pantry[l.id]; delete to.rolled[l.id]; } continue; }
    to.pantry[l.id] = l.unit === 'each' ? Math.max(1, Math.round(l.leftover * (v === 'half' ? 0.5 : 0.9))) : Math.round(l.leftover * (v === 'half' ? 0.5 : 0.9)); to.rolled[l.id] = v;
  }
}
const lastTubs = (rid) => CI.last?.tubs?.[rid] || 0, tubsAfter = (rid) => Math.max(0, (S.tubs?.[rid] || 0) + newTubs(rid) - lastTubs(rid)); // last time's tubs may be in a week already, so only the difference goes on
// The calorie target the portions answer starts from: what it was before last time's answer, unless it has been changed since.
const kcalBefore = () => { const k = CI.last?.kcal; return k && S.settings.kcalTarget === k.to ? k.from : S.settings.kcalTarget; };
const newPortions = () => CI.portions !== (CI.last?.portions || 'same');
function checkinMealsAfter() { const m = JSON.parse(JSON.stringify(S.meals || {})); for (const [rid, p] of Object.entries(CI.last?.planned || {})) { const e = CI.last.eaten?.[rid] || 0, x = m[rid]; if (!x) continue; x.eaten = Math.max(0, x.eaten - e); x.skipped = Math.max(0, x.skipped - Math.max(0, p - e)); x.weeks = Math.max(0, (x.weeks || 0) - (e > 0 ? 1 : 0)); }
  for (const [rid, p] of Object.entries(CI.planned)) { const e = CI.eaten[rid] || 0; const x = (m[rid] ||= { eaten: 0, skipped: 0, weeks: 0 }); x.eaten += e; x.skipped += Math.max(0, p - e); x.weeks = (x.weeks || 0) + (e > 0 ? 1 : 0); } return m; }
function checkinTarget() { return CI.week < S.thisMon ? S.thisMon : S.nextMon; } // "next week" after last week's check-in is this week
// How many uneaten portions of a recipe become freezer tubs. Past the eat-by day only the ones the person says never left the freezer do.
const notEaten = (rid) => Math.max(0, CI.planned[rid] - (CI.eaten[rid] || 0));
const stillFrozen = (rid) => Math.min(notEaten(rid), CI.tubs[rid].frozen);
const newTubs = (rid) => (!recById(rid)?.freezer ? 0 : CI.tubs[rid].old ? Math.min(CI.frozen[rid] || 0, stillFrozen(rid)) : notEaten(rid));
function checkinPreview() {
  const learn = learnFromMeals(checkinMealsAfter()); const out = []; const nm = (id) => shortName(recById(id)).toLowerCase();
  const kept = Object.keys(CI.planned).filter((id) => learn.liked.has(id)); if (kept.length) out.push(`Keep ${kept.map(nm).join(', ')}: eaten every time.`);
  const dropped = Object.keys(CI.planned).filter((id) => learn.dropped.has(id)); if (dropped.length) out.push(`Leave out ${dropped.map(nm).join(', ')}: skipped twice. Still in your list.`);
  const tubs = Object.keys(CI.planned).reduce((t, rid) => t + tubsAfter(rid) - (S.tubs?.[rid] || 0), 0) + Object.values(S.tubs || {}).reduce((t, n) => t + n, 0);
  if (tubs) out.push(`Use ${tubs} freezer tub${tubs > 1 ? 's' : ''} first, so you buy less.`);
  if (CI.out) out.push(`You ate out ${CI.out >= 3 ? '3 or more times' : CI.out === 1 ? 'once' : 'twice'}: mark a meal "out" next week and the shop drops.`);
  if (newPortions() && CI.portions === 'more') out.push('Calorie target up 10%: bigger carb portions where the recipes allow, and the shop list with them.'); if (newPortions() && CI.portions === 'less') out.push('Calorie target down 10%: smaller carb portions.');
  if (!out.length) out.push('Plan a fresh week to your targets and budget.');
  return out;
}
function checkinStep(n) {
  CI.step = n; const label = CI.week === S.thisMon ? 'this week' : `the week of ${fmtDate(CI.week)}`;
  const dots = `<div class="ci-steps">${[1, 2, 3].map((k) => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</div>`;
  let body = '';
  if (n === 1) {
    const rows = Object.entries(CI.planned).map(([rid, p]) => { const e = CI.eaten[rid] || 0; return `<div class="line ci-row"><span class="grow"><span class="name">${esc(recById(rid)?.name || rid)}</span><span class="sub">planned ×${p}${e < p ? ` · <b class="ci-skip">${p - e} not eaten</b>` : ' · all eaten'}</span></span><span class="stepper ${e ? '' : 'zero'}"><button data-action="checkin-eaten" data-id="${rid}" data-d="-1">−</button><b>${e}</b><button data-action="checkin-eaten" data-id="${rid}" data-d="1" ${e >= p ? 'disabled' : ''}>+</button></span></div>`; }).join('');
    const uneaten = Object.entries(CI.planned).map(([rid, p]) => [rid, p - (CI.eaten[rid] || 0)]).filter(([, k]) => k > 0);
    const old = uneaten.filter(([rid]) => recById(rid)?.freezer && CI.tubs[rid].old), freeze = uneaten.filter(([rid]) => recById(rid)?.freezer && !CI.tubs[rid].old), bin = uneaten.filter(([rid]) => !recById(rid)?.freezer); const nm = (rid) => shortName(recById(rid)).toLowerCase();
    body = `<h3>How did ${label} go?</h3><p class="small muted">${CI.last ? 'Your answers from last time. What you change replaces them.' : 'Pre-filled from your week. Turn down anything you didn\'t eat.'}</p><div class="card list ci-list">${rows}</div>
      ${uneaten.length ? `<div class="card"><span class="lbl">Not eaten</span><p class="small" style="margin:4px 0 0">${freeze.length ? `${freeze.map(([rid, k]) => `${k} ${nm(rid)}`).join(', ')}: into the freezer as tubs, offered first next week.` : ''}${bin.length ? ` ${bin.map(([rid, k]) => `${k} ${nm(rid)}`).join(', ')}: ${bin.length === 1 && bin[0][1] === 1 ? 'that one doesn\u2019t' : 'those don\u2019t'} freeze, so just a skip.` : ''}</p>${old.map(([rid, k]) => { const by = CI.tubs[rid].eatBy, max = stillFrozen(rid); return `<div class="leftrow"><b>${k} ${esc(nm(rid))}</b><p class="small" style="margin:4px 0 0">${by == null ? 'Bin it if it has been out of the freezer.' : `Eat by ${dayOf(by)}. Too late to freeze now, so bin what was in the fridge.`}${max ? ' Any still in the freezer?' : ''}</p>${max ? `<div class="chip-row">${Array.from({ length: max + 1 }, (_, n) => `<button class="chip ${newTubs(rid) === n ? 'on' : ''}" data-action="checkin-frozen" data-id="${rid}" data-n="${n}">${n || 'None'}</button>`).join('')}</div>` : ''}</div>`; }).join('')}</div>` : ''}
      <div class="card"><span class="lbl">Ate out or got a takeaway?</span><div class="chip-row" style="margin-top:6px">${[0, 1, 2, 3].map((k) => `<button class="chip ${CI.out === k ? 'on' : ''}" data-action="checkin-out" data-n="${k}">${k === 3 ? '3+' : k === 1 ? '1 time' : k}</button>`).join('')}</div><p class="small muted" style="margin:6px 0 0">Only so next week's plan isn't bigger than you need.</p></div>
      <button class="btn block" data-action="checkin-next">Next</button><button class="btn ghost block" data-action="close-sheet" style="margin-top:8px">Not now</button>`;
  } else if (n === 2) {
    const log = Object.values(S.spendLog || {}).filter((v) => v && v.total > 0); const tot = log.reduce((t, v) => t + v.total, 0);
    body = `<h3>What did the shop come to?</h3><p class="small muted">Off the receipt. It makes your spend chart real.</p>
      <div class="card"><span class="lbl">The list said</span><div><b class="mid">${CI.listPrice != null ? P.gbp(CI.listPrice) : '—'}</b> <span class="small muted">at ${esc(CI.shopName)} · ${CI.items} item${CI.items === 1 ? '' : 's'}</span></div>
        <input class="big" id="ci-till" type="number" inputmode="decimal" step="0.01" min="0" placeholder="£ at the till" value="${CI.till != null ? CI.till : ''}" style="margin-top:10px;width:100%;font-size:22px;text-align:center"><p class="small muted" style="margin:6px 0 0">Type the till total, or leave it and the list price counts.</p></div>
      <div class="card"><span class="lbl">Where did you shop?</span><div class="chip-row" style="margin-top:6px">${['aldi', 'tesco', 'sainsburys', 'asda', 'waitrose', 'mands', 'lidl', 'other'].map((k) => `<button class="chip ${CI.shop === k ? 'on' : ''}" data-action="checkin-shop" data-shop="${k}">${k === 'other' ? 'Other' : P.SHOP_NAMES[k]}</button>`).join('')}</div></div>
      ${CI.left.length ? `<div class="card"><span class="lbl">Still have some?</span><p class="small muted" style="margin:4px 0 0">It comes off next week's list.</p>${CI.left.map((l) => `<div class="leftrow"><b>${esc((ingById(l.id)?.name || l.name).replace(/\s*\([^)]*\)/g, ''))}<small>about ${P.about(l.leftover, l.unit)} over</small></b><div class="chip-row">${[['none', 'All used'], ['half', 'About half'], ['most', 'Most of it']].map(([k, t]) => `<button class="chip ${CI.kept[l.id] === k ? 'on' : ''}" aria-pressed="${CI.kept[l.id] === k}" data-action="checkin-left" data-id="${l.id}" data-v="${k}">${t}</button>`).join('')}</div></div>`).join('')}</div>` : ''}
      ${log.length ? `<div class="card"><span class="lbl">So far this term</span><div class="row" style="margin-top:6px"><div class="grow"><b class="mid">${P.gbp(tot)}</b><span class="sub muted">${log.length} week${log.length > 1 ? 's' : ''} of food</span></div><div class="grow"><b class="mid">${P.gbp(tot / log.length)}</b><span class="sub muted">a week on average</span></div></div></div>` : ''}
      <button class="btn block" data-action="checkin-next">Next</button><button class="btn ghost block" data-action="checkin-skip-till" style="margin-top:8px">Skip, no receipt</button><button class="btn ghost block" data-action="checkin-back" style="margin-top:8px">Back</button>`;
  } else {
    const nextPlanned = Object.values(S.weeks[checkinTarget()]?.portions || {}).some((k) => k > 0);
    const rule = S.settings.goal === 'build' ? 'Build muscle: if your weight is flat for 3 weeks, FU£L offers +200 kcal a day and every portion resizes.' : S.settings.goal === 'lose' ? 'Lose fat: if your weight hasn\u2019t moved in 3 weeks, FU£L offers −200 kcal a day.' : 'Kept for your trend on Home.';
    body = `<h3>How were the portions?</h3><p class="small muted">This sizes next week.</p>
      <div class="card"><div class="chip-row">${[['less', 'Too much'], ['same', 'Just right'], ['more', 'Not enough']].map(([k, l]) => `<button class="chip ${CI.portions === k ? 'on' : ''}" data-action="checkin-portions" data-p="${k}">${l}</button>`).join('')}</div><p class="small muted" style="margin:6px 0 0">"Not enough" adds about 10% to every portion next week, and the shop list follows. "Too much" takes 10% off.</p></div>
      <div class="card"><span class="lbl">Weight today · optional</span><input class="big" id="ci-weight" type="number" inputmode="decimal" step="0.1" min="30" max="200" placeholder="kg" value="${CI.weight}" style="margin-top:8px;width:100%;font-size:22px;text-align:center"><p class="small muted" style="margin:6px 0 0">${rule} A rule of thumb, not medical advice, and never changed without your say-so.</p></div>
      ${checkinSaved()}<div class="card"><span class="lbl">Next week will</span><ul class="clean small" style="margin:6px 0 0">${checkinPreview().map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <button class="btn block" data-action="checkin-plan">${nextPlanned ? 'Done' : 'Plan next week'}</button><button class="btn ghost block" data-action="checkin-back" style="margin-top:8px">Back</button>`;
  }
  openSheet(`${dots}${body}`);
}
// The check-in's last page: this week and the running total against the meal the person compares with, and the run of weeks this one makes.
function checkinSaved() {
  const b = M.benchmarkOf(S.settings), k = CI.week, one = { people: people(), planned: CI.planned, eaten: CI.eaten, till: CI.till != null && CI.till >= 0 ? CI.till : null }, log = { ...(S.spendLog || {}), [k]: { total: CI.listPrice } };
  const wk = M.savedTotal(log, { [k]: one }, b), all = M.savedTotal(log, { ...(S.checkins || {}), [k]: one }, b), run = M.streakFor({ ...S, checkins: { ...(S.checkins || {}), [k]: one } }, S.thisMon).weeks;
  if (!wk.weeks) return '';
  return `<div class="card"><span class="lbl">Saved, estimated</span><div class="row" style="margin-top:6px"><div class="grow"><b class="mid">${P.gbp(wk.saved)}</b><span class="sub muted">this week</span></div><div class="grow"><b class="mid">${P.gbp(all.saved)}</b><span class="sub muted">so far</span></div>${run ? `<div class="grow"><b class="mid">${run}</b><span class="sub muted">${run === 1 ? 'week done' : 'in a row'}</span></div>` : ''}</div><p class="small muted" style="margin:6px 0 0">${wk.meals} meal${wk.meals === 1 ? '' : 's'} against ${benchTxt()} each time.</p></div>`;
}
function checkinReadInputs() { const t = document.getElementById('ci-till'); if (t) CI.till = t.value === '' ? null : +t.value; const wgt = document.getElementById('ci-weight'); if (wgt) CI.weight = wgt.value; }
function checkinFinish() {
  const key = CI.week, w = S.weeks[key], today = todayISO();
  const food = w && (CI.till == null || CI.till === w.done?.total) ? w.done?.weekly ?? shopTotals(w, { whole: true }).chosen?.weekly : null; // no receipt of its own: the budget is judged on the week's food, as on Home and Shop, not the cupboard basics
  S.meals = checkinMealsAfter(); rollLeftovers();
  const tubs = {}; S.tubs ||= {}; for (const rid of Object.keys(CI.planned)) { const k = newTubs(rid); if (k) tubs[rid] = k; if (k !== lastTubs(rid)) S.tubs[rid] = tubsAfter(rid); }
  const till = CI.till != null && CI.till >= 0 ? P.round2(CI.till) : null; const total = till ?? CI.listPrice;
  S.spendLog ||= {}; if (total != null) S.spendLog[key] = { ...(S.spendLog[key] || {}), shop: CI.shop, total, weekly: till ?? (w?.done?.weekly ?? total), budget: S.settings.budget, date: S.spendLog[key]?.date || today, source: till != null ? 'till' : 'list', meals: Object.values(CI.planned).reduce((t, n) => t + n, 0) * people() };
  const kg = +CI.weight, was = CI.last?.weight; if (kg >= 30 && kg <= 200 && kg !== was) { S.weights = (S.weights || []).filter((x) => x.date !== today && !(was && x.date === (CI.last.weighed || CI.last.at.slice(0, 10)) && x.kg === Math.round(was * 10) / 10)); S.weights.push({ date: today, kg: Math.round(kg * 10) / 10 }); S.weights.sort((a, b) => a.date.localeCompare(b.date)); S.weights = S.weights.slice(-60); }
  let kcal = CI.last?.kcal; if (newPortions()) { const from = kcalBefore(); setTargets(CI.portions === 'same' ? from : Math.round((from * (CI.portions === 'more' ? 1.1 : 0.9)) / 50) * 50, S.settings.proteinTarget); kcal = { from, to: S.settings.kcalTarget }; }
  S.checkins ||= {}; S.checkins[key] = { at: new Date().toISOString(), ...(people() > 1 ? { people: people() } : {}), planned: { ...CI.planned }, eaten: { ...CI.eaten }, out: CI.out, till, shop: CI.shop, portions: CI.portions, weight: kg >= 30 ? kg : null, ...(kg >= 30 ? { weighed: kg === was ? CI.last.weighed || CI.last.at.slice(0, 10) : today } : {}), tubs, ...(kcal ? { kcal } : {}) };
  { const { due, ...k } = M.streakFor(S, S.thisMon); S.streak = k; } // so the best run outlives old check-ins
  if (food != null && S.spendLog[key]) S.spendLog[key].weekly = food;
  track('checkin'); save(); LOCK.checkedIn();
}
// First-time tip cards, one per tab. Dismissed with "Got it" (S.tips[key]); "Show the tips again" in Settings clears them.
const TIPS = {
  cook: { title: 'How Cook works', items: ['<b>Batch cook</b> lists everything for your cook day with amounts already scaled for your week.', '<b>Box it up</b> tells you what goes in the fridge, what goes in the freezer, and how to reheat it.', 'Tap a meal on the Plan grid and tick <b>make fresh</b> if you\'d rather cook it on the day.'] },
  shop: { title: 'How Shop works', items: ['The big number is <b>the week\'s food</b>. Cupboard basics are on the line under it. Tap another shop to see its price.', 'Tick things off as you go round. A finished shop is saved under <b>Settings → Money</b>.', 'Over budget? <b>Where can I save?</b> can make cheaper switches for you.'] },
  pantry: { title: 'How Pantry works', items: [`The top list is only what this week's meals need. The rest of your cupboard is folded away underneath.`, 'Only got some? Type how much. Something needs eating? Tap <b>Use up</b>, or add a use-by date.'] },
};
function tipCard(key) { if (S.tips && S.tips[key]) return ''; const t = TIPS[key]; return `<div class="card tipcard"><h3>${t.title}</h3><ol class="tips">${t.items.map((i) => `<li>${i}</li>`).join('')}</ol><button class="btn small" data-action="tip-done" data-tip="${key}">Got it</button></div>`; }
// What the whole week takes of one thing. meals: days gone included and at the recipes' own sizes, so eating a meal or a new target does not change it, only a change of plan does. own: extras, less what is in the Pantry.
function weekTakes(w, thigh, whole = true) {
  const sn = shopNeeds(w, RAW(), thigh, whole);
  return (id) => { const extra = extras(w).reduce((t, e) => t + (e.id === id ? e.qty : 0), 0), have = sn.pantryFor[id]; return { meals: (sn.needsAll[id] || 0) - extra, own: extra - (typeof have === 'number' ? have : 0) }; };
}
// Remember what each new tick covers: that amount, and what is spare in the packs. per turns the recipes' sizes into this person's.
// A line that had opened again and is ticked now covers the new amount, and a finished shop pays for the extra.
function noteBought(w) {
  const chosen = shopTotals(w).chosen, all = weekTakes(w), left = weekTakes(w, undefined, false); w.bought ||= {};
  for (const k of Object.keys(w.bought)) if (!w.ticks[k]) delete w.bought[k];
  for (const l of chosen?.lines || []) {
    const k = `${chosen.shop}:${l.id}`, had = w.bought[k]; if (!w.ticks[k] || (had && !had.again)) continue;
    if (l.more && w.done?.shop === chosen.shop && w.done.got?.[l.id]) w.done.got[l.id] += l.more.cost;
    const x = l.more || l, now = left(l.id); w.bought[k] = { ...all(l.id), per: now.meals > 0 ? (l.need - now.own) / now.meals : 1, spare: x.n * x.pack.size - x.need };
  }
}
// Every line at the chosen shop ticked? Then the shop is done: the total is logged for Settings → Money.
// From then on it is money spent: the days going by, new targets or a tick at another shop never price it again. Only that shop's own trolley does.
// done.got is what each line cost when it went in, so something bought there since is added and something put back comes off. done.rest is the part with no line (not sold there, bought elsewhere).
function shopDone(w) {
  noteBought(w); const T = shopTotals(w), b = T.chosen, key = S.activeWeek, on = (shop, id) => w.ticks[`${shop}:${id}`];
  const all = b && b.lines.length > 0 && b.lines.every((l) => l.got);
  S.spendLog ||= {}; const typed = S.spendLog[key]?.source === 'till', log = (d) => { if (!typed) S.spendLog[key] = { ...S.spendLog[key], shop: d.shop, total: d.total, weekly: d.weekly, date: d.date, budget: S.settings.budget }; }; // a receipt typed at the check-in is what was really paid
  const sum = (d, week, all) => Object.entries(d.got).reduce((t, [id, cost]) => t + ((all || on(d.shop, id)) && !(week && T.isStock(id)) ? cost : 0), 0);
  const start = (d, lines) => { d.got = Object.fromEntries(lines.map((l) => [l.id, l.cost])); d.rest = { total: d.total - sum(d, false, true), weekly: d.weekly - sum(d, true, true) }; return d; };
  const d = w.done, lines = (d && T.byShop[d.shop]?.lines) || [];
  if (d && !d.got) start(d, lines.filter((l) => on(d.shop, l.id) !== undefined)); // finished before this was kept (false = in it, and put back just now)
  if (d && Object.entries(w.ticks).some(([k, yes]) => yes && k.startsWith(`${d.shop}:`)) && Object.keys(d.got).every((id) => on(d.shop, id) !== undefined)) { // not all put back, and not a cleared week
    for (const l of lines.filter((x) => x.got)) if (!(l.id in d.got) || extras(w).some((e) => e.id === l.id && e.qty === T.rawNeeds[l.id])) d.got[l.id] = l.cost; // new in the trolley, or an extra whose amount was changed
    d.total = P.round2(d.rest.total + sum(d)); d.weekly = P.round2(d.rest.weekly + sum(d, true)); log(d); return all;
  }
  if (d) { delete w.done; if (!typed) delete S.spendLog[key]; }
  if (all) { w.done = start({ shop: b.shop, total: b.comparable, weekly: b.weekly, date: iso(new Date()) }, b.lines); log(w.done); toast(`Shop done: ${P.gbp(b.comparable)} at ${P.SHOP_NAMES[b.shop]}`); }
  return all;
}
// Plain-text version of the chosen shop's list, for sharing or pasting into an online basket.
function shopListText() {
  const w = W(); const b = shopTotals(w).chosen;
  const line = (x) => { const l = x.more || x; return `${x.got ? '☑' : '☐'} ${l.n > 1 ? `${l.n} × ` : ''}${l.pack.name.replace(/\s*\([^)]*\)/g, '')} — ${P.gbp(l.cost)}`; };
  const grouped = (ls) => { const g = {}; for (const l of ls) (g[aisleOf(ingById(l.id))] ||= []).push(l); return AISLES.filter(([k]) => g[k]).map(([k, label]) => `${label.toUpperCase()}\n${g[k].map(line).join('\n')}`).join('\n\n'); };
  const weekLs = b.lines.filter((l) => !ingById(l.id)?.staple), stockLs = b.lines.filter((l) => ingById(l.id)?.staple);
  return `Fuel shop, ${weekLabel(S.activeWeek).toLowerCase()} at ${P.SHOP_NAMES[b.shop]}: ${P.gbp(b.comparable)}\n\n${grouped(weekLs)}${stockLs.length ? `\n\nSTOCK UP (lasts weeks, included in the price above)\n${stockLs.map(line).join('\n')}` : ''}${b.notSold.length ? `\n\nNOT SOLD AT ${P.SHOP_NAMES[b.shop].toUpperCase()} (get elsewhere, about ${P.gbp(b.elsewhere)}, included in the price above)\n${b.notSold.map((m) => `☐ ${m.name}`).join('\n')}` : ''}\n\nMade with Fuel · fuel app`;
}

// ----- Recipes -----
const TAGS = [['budget', 'Cheap (under £1.50)'], ['high-protein', '50g+ protein'], ['cold-lunch', 'Cold lunch'], ['quick', '25 min or less'], ['breakfast', 'Breakfast'], ['snack', 'Snacks'], ['curry', 'Curry'], ['pasta', 'Pasta'], ['mexican', 'Mexican'], ['asian', 'Asian'], ['british', 'Plain & simple'], ['fakeaway', 'Fakeaway'], ['mediterranean', 'Mediterranean'], ['veggie', 'Meat-free']];
function tagsOf(r) {
  const m = metaFor(r); const t = new Set(r.tags || []);
  if (m.c.cost && m.c.cost <= 1.5) t.add('budget'); if (m.pp >= 50) t.add('high-protein'); if (r.cookMinutes <= 25) t.add('quick'); if (r.cold) t.add('cold-lunch'); if (r.slots.includes('snack')) t.add('snack'); if (r.slots[0] === 'breakfast') t.add('breakfast');
  return t;
}
function recipeRow(r, action) {
  return `<div class="recipe-row" data-action="open-recipe" data-id="${r.id}"><div class="grow"><div class="name">${esc(r.name)}</div><div class="meta">${mealMeta(r)}${S.customRecipes.some((c) => c.id === r.id) ? ' <span class="badge">yours</span>' : ''}${r.tweaked ? ' <span class="badge">edited</span>' : ''}${needs(r) ? ` <span class="badge warn">${needs(r)}</span>` : ''}${flagged(r).length ? ` <span class="badge warn">has ${allergenWords(flagged(r))}</span>` : ''}</div></div>${action || '<span class="muted">›</span>'}</div>`;
}
function renderRecipes() {
  const q = (S.search || '').toLowerCase();
  const all = REC();
  const mine = all.filter((r) => inLibrary(r.id) && (!q || r.name.toLowerCase().includes(q)));
  const list = mine.map((r) => recipeRow(r)).join('');
  const inbox = (S.inbox || []);
  const inboxHtml = inbox.length ? `<div class="card"><h3>Waiting for Claude <span class="badge warn">${inbox.length}</span></h3>
    <ul class="clean">${inbox.map((x, i) => `<li class="row"><span class="grow small" style="word-break:break-all">${esc(x.url)}${x.note ? `<span class="sub muted">${esc(x.note)}</span>` : ''}</span><button class="btn ghost small" data-action="inbox-rm" data-i="${i}">×</button></li>`).join('')}</ul>
    <button class="btn block" data-action="inbox-copy" style="margin-top:10px">Copy the list for Claude</button>
    <p class="small muted">Paste it into a Claude chat. The recipes get priced, added here and pushed to your phone.</p></div>` : '';
  const tag = S.ideaTag || '';
  const other = all.filter((r) => !inLibrary(r.id) && !isAvoided(r)), few = other.filter(canCook).length < M.FEW;
  const ideas = other.filter((r) => (few || canCook(r)) && (!tag || tagsOf(r).has(tag)) && (!q || r.name.toLowerCase().includes(q)));
  ideas.sort((a, b) => canCook(b) - canCook(a)); const ideasCount = other.filter(canCook).length;
  const ideasHtml = S.ideasOpen && !isLocked() ? `<div class="card" id="ideas"><h3>Meal ideas <span class="muted small">${ideasCount} not in your list</span></h3>
    <div class="chip-row"><button class="chip ${!tag ? 'on' : ''}" data-action="idea-tag" data-tag="">All</button>${TAGS.map(([k, l]) => `<button class="chip ${tag === k ? 'on' : ''}" data-action="idea-tag" data-tag="${k}">${l}</button>`).join('')}</div>
    ${ideas.length ? ideas.map((r) => recipeRow(r, !canCook(r) ? ' ' : `<button class="btn small" data-action="lib-add" data-id="${r.id}">+ Add</button>`)).join('') : '<p class="muted">Nothing left to add here. Try another filter, or type one in.</p>'}</div>` : '';
  return `<div class="navbar"><button class="navback" data-action="screen-back">${ic('left', 18)}Back</button></div><h1>Recipes</h1>${stepLine(0, 'Every meal you can pick from.')}
  <button class="btn block ${S.ideasOpen ? 'ghost' : ''}" data-action="ideas-toggle" style="margin-bottom:10px"${lockAttr('library')}>${S.ideasOpen && !isLocked() ? 'Hide meal ideas' : `✨ Find more meal ideas (${ideasCount})`}${lockMark()}</button>
  ${ideasHtml}
  <div class="row" style="margin-bottom:12px"><button class="btn ghost grow" data-action="add-recipe"${lockAttr('library')}>+ Type a recipe in${lockMark()}</button></div>
  <input class="search" placeholder="Search ${mine.length} of your recipes" value="${esc(S.search || '')}" data-search maxlength="60" inputmode="search" enterkeyhint="search" autocapitalize="none" autocorrect="off" spellcheck="false">
  <h2>My recipes</h2><div class="card">${list || '<p class="muted">Nothing here yet. Add some from the ideas above.</p>'}</div>
  <div class="card nextcard"><b>Found something you fancy?</b><p class="small muted">Every meal here is on the Plan page, ready to tick.</p><button class="btn block" data-action="go-tab" data-to="plan">Back to Plan</button></div>`;
}
function linkForm() {
  return `<h3>Add from a link</h3><p class="small muted">Instagram only opens for a logged-in browser, so the app can't read the reel itself. Paste the link here; Claude turns it into a priced recipe and pushes it to the app.</p>
  <form id="link-form"><label class="field">Reel or recipe link<input name="url" type="url" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" required maxlength="600" placeholder="https://www.instagram.com/reel/…"></label>
  <label class="field">Anything to change? (optional)<input name="note" maxlength="300" placeholder="e.g. swap thighs for breast, no coriander"></label>
  <button class="btn block" type="submit">Save to the list</button></form>`;
}
function recipeDetail(r) {
  const ing = ING();
  const custom = S.customRecipes.some((c) => c.id === r.id);
  const wide = custom ? 'btn block" style="margin-top:12px' : 'btn grow', main = inLibrary(r.id) ? `<button class="${wide}" data-action="add-portion" data-id="${r.id}">Add to ${weekLabel(S.activeWeek).toLowerCase()}</button>` : `<button class="${wide}" data-action="lib-add" data-id="${r.id}">+ Add to my recipes</button>`; // your own recipe has a third button, Delete: three do not fit on one line
  const c = P.costPerPortion(r, ing);
  const ings = P.scaleIngredients(asBought(r), 1, ing).map((s) => `<span>${esc(s.name)}</span><b>${P.fmtQty(s.qty, s.unit)}</b>`).join('');
  const lib = inLibrary(r.id);
  return `<h3>${esc(r.name)}</h3><p class="small muted">${P.proteinPerPortion(r, ing)}g protein · ${P.kcalPerPortion(r, ing)} kcal · ~£${c.cost.toFixed(2)} a portion${c.unpriced.length ? ` (excl. ${c.unpriced.join(', ')})` : ''} · ${r.slots.join(' or ')} · ${r.cookMinutes ? r.cookMinutes + ' min' : 'no batch cook'} · ${r.cold ? 'cold ok' : 'eat hot'} · ${r.freezer ? 'freezes' : r.fridgeDays ? `fridge ${P.keepsFor(r)}, no freezer` : 'make fresh'}</p>${hasNote(r)}
  <h2>Per portion${r.tweaked ? ' <span class="badge">edited by you</span>' : ''}</h2><div class="ing-list">${ings}</div>
  <button class="btn ghost small" style="margin-top:8px" data-action="tweak-open" data-id="${r.id}"${lockAttr('swaps')}>Change the ingredients${lockMark()}</button>${r.tweaked && isLocked() ? ` <button class="btn ghost small" style="margin-top:8px" data-action="tweak-reset" data-id="${r.id}">Back to original</button>` : ''}
  <h2>Method${r.tweakedMethod ? ' <span class="badge">adjusted for your changes</span>' : ''}</h2><ol class="steps">${r.method.map((m) => `<li>${esc(m)}</li>`).join('')}</ol>
  ${r.notes ? `<p class="small muted">${esc(r.notes)}</p>` : ''}
  ${r.source && r.source.startsWith('http') ? `<p class="small"><a href="${esc(r.source)}" target="_blank" rel="noopener">Source reel</a></p>` : ''}
  ${custom ? main : ''}<div class="row" style="margin-top:12px">${custom ? '' : main}${lib ? `<button class="btn ghost${custom ? ' grow' : ''}" data-action="lib-remove" data-id="${r.id}">Remove from my recipes</button>` : ''}${custom ? `<button class="btn danger" data-action="delete-recipe" data-id="${r.id}">Delete</button>` : ''}</div>`;
}
// Sheet for leaving ingredients out of a recipe or adding one, for this account only.
function tweakSheet(id) {
  const base = RAW_ORIGINAL(id); if (!base) return '';
  const t = (S.tweaks && S.tweaks[id]) || { drop: [], add: [] };
  const rows = base.ingredients.map((x) => { const it = ingById(x.id); const off = t.drop.includes(x.id); const chosen = t.add.find((a) => a.for === x.id)?.id; const sw = swapsFor(x.id, chosen);
    const swapHtml = off && sw.length ? `<div class="chip-row swaprow"><span class="small muted">Instead:</span>${sw.map((o) => `<button class="chip ${chosen === o.id ? 'on' : ''}" data-action="tweak-swap" data-id="${id}" data-from="${x.id}" data-to="${o.id}" data-qty="${x.qty}">${esc(o.name)}</button>`).join('')}<button class="chip ${!chosen ? 'on' : ''}" data-action="tweak-swap" data-id="${id}" data-from="${x.id}" data-to="">Nothing</button></div>` : '';
    return `<label class="check"><input type="checkbox" data-tweak-drop="${x.id}" ${off ? '' : 'checked'}><span class="grow">${esc(it?.name || x.id)}${off ? '<span class="sub">left out</span>' : ''}</span><span class="small muted">${P.fmtQty(x.qty, it?.unit || '')}</span></label>${swapHtml}`; }).join('');
  const added = t.add.filter((x) => !x.for).map((x) => { const i = t.add.indexOf(x); const it = ingById(x.id); return `<label class="check"><span class="grow">${esc(it?.name || x.id)}<span class="sub">added by you</span></span><span class="small muted">${P.fmtQty(x.qty, it?.unit || '')}</span><button class="btn ghost small" data-action="tweak-rm-add" data-id="${id}" data-i="${i}">Remove</button></label>`; }).join('');
  const opts = ING().filter((i) => !i.hidden).sort((a, b) => a.name.localeCompare(b.name)).map((i) => `<option value="${i.id}">${esc(i.name)} (${i.unit})</option>`).join('');
  return `<h3>${esc(base.name)}</h3><p class="small muted">Untick anything you don't want in it, and pick a stand-in if you like. This only changes your copy. The shop list, the numbers and the method follow it.</p>
  <div id="tweak-list">${rows}${added}</div>
  <h2>Add something</h2><div class="row"><select id="tweak-add-id" class="grow">${opts}</select><input id="tweak-add-qty" type="number" inputmode="decimal" step="any" min="0" placeholder="per portion" style="width:110px"><button class="btn small" data-action="tweak-add" data-id="${id}">Add</button></div>
  <div class="row" style="margin-top:14px"><button class="btn grow" data-action="tweak-done" data-id="${id}">Done</button>${(t.drop.length || t.add.length) ? `<button class="btn ghost" data-action="tweak-reset" data-id="${id}">Back to original</button>` : ''}</div>`;
}
function setTweak(id, fn) { S.tweaks ||= {}; const t = S.tweaks[id] || { drop: [], add: [] }; fn(t); if (!t.drop.length && !t.add.length) delete S.tweaks[id]; else S.tweaks[id] = t; bustCaches(); save(); }
function recipeForm() {
  const opts = ING().map((i) => `<option value="${i.id}">${esc(i.name)} (${i.unit})</option>`).join('');
  return `<h3>Add a recipe</h3><form id="recipe-form">
  <label class="field">Name<input name="name" required maxlength="80" enterkeyhint="next"></label>
  <div class="small muted">Slots</div><div class="chip-row">${P.SLOTS.map((s) => `<label class="chip"><input type="checkbox" name="slot" value="${s}" hidden>${s}</label>`).join('')}</div>
  <div class="row"><label class="field grow">Fridge days<input name="fridgeDays" type="number" inputmode="numeric" min="0" max="7" value="3"></label><label class="field grow">Batch cook minutes<input name="cookMinutes" type="number" inputmode="numeric" min="0" value="30"></label></div>
  <div class="chip-row"><label class="chip"><input type="checkbox" name="cold" hidden>ok cold</label><label class="chip on"><input type="checkbox" name="freezer" hidden checked>freezes</label></div>
  <label class="field">Reheat<select name="reheat"><option value="microwave">Microwave</option><option value="none">Eat cold</option><option value="hob">Hob</option><option value="air-fryer">Air-fryer</option></select></label>
  <div class="small muted" style="margin-top:8px">Ingredients per portion</div><div id="ing-rows"></div>
  <button type="button" class="btn ghost small" data-action="add-ing-row">+ ingredient</button>
  <button type="button" class="btn ghost small" data-action="new-ingredient">+ new ingredient (no price yet)</button>
  <label class="field">Method, one step per line<textarea name="method" maxlength="8000"></textarea></label>
  <label class="field">Source link (optional)<input name="source" maxlength="80"></label>
  <button class="btn block" type="submit" style="margin-top:8px">Save recipe</button></form>
  <template id="ing-row-t"><div class="ing-row"><select name="ing">${opts}</select><input name="qty" type="number" inputmode="decimal" step="any" placeholder="qty" required><button type="button" data-action="rm-row">×</button></div></template>`;
}
function newIngredientForm() {
  return `<h3>New ingredient</h3><form id="ing-form">
  <label class="field">Name<input name="name" required maxlength="80" enterkeyhint="next"></label>
  <label class="field">Unit<select name="unit"><option value="g">grams</option><option value="ml">ml</option><option value="each">each</option></select></label>
  <label class="field">Protein per 100g/ml (or per each)<input name="protein" type="number" inputmode="decimal" step="any" value="0"></label>
  <label class="field">Category<select name="category"><option>protein</option><option>carb</option><option>veg</option><option>fruit</option><option>dairy</option><option>tin</option><option>sauce</option><option>spice</option><option>cupboard</option></select></label>
  <label class="field">Kept in<select name="store"><option>fridge</option><option>freezer</option><option>cupboard</option></select></label>
  <p class="small muted">We have no price for it, so Shop lists it under "no price on file" and it is left out of the total.</p>
  <button class="btn block" type="submit">Save ingredient</button></form>`;
}

// ----- Pantry -----
// Live preview for Settings: at these targets, what portion sizes result, what the week averages, and what the shop costs.
function macroPreview(kTarget, pTarget) {
  const w = W(); const ing = ING();
  const t = sizeTargets(kTarget, pTarget), raw = rawById();
  const recipes = P.sizeAll(RAW(), t, ing);
  const sizes = Object.entries(w.portions || {}).filter(([id, n]) => n > 0 && raw[id]).map(([id]) => P.sizeFor(raw[id], t, ing));
  const range = (k) => { const v = sizes.map((x) => x[k]); if (!v.length) return '1×'; const lo = Math.min(...v), hi = Math.max(...v); return lo === hi ? `${lo}×` : `${lo}–${hi}×`; };
  const rec = Object.fromEntries(recipes.map((r) => [r.id, r]));
  const active = w.days.filter(Boolean).length || 1;
  let sp = 0, sk = 0;
  for (const [id, n] of Object.entries(w.snacks || {})) { const r = rec[id]; if (r && n) { sp += P.proteinPerPortion(r, ing) * n; sk += P.kcalPerPortion(r, ing) * n; } }
  const st = P.gridStats(w.grid, recipes, ing, { protein: sp / active, kcal: sk / active }, w.days);
  const empty = !st.filled && !Object.keys(w.snacks || {}).length;
  let shop = null;
  if (!empty) { const c = shopTotals(w, { recipes }).chosen; shop = c && c.lines.length ? { shop: c.shop, total: c.comparable } : null; } // same shop and number as the Shop page, at the target being previewed
  const pPct = Math.min(100, Math.round((st.avg / (pTarget || 1)) * 100));
  const kPct = Math.min(100, Math.round((st.avgKcal / (kTarget || 1)) * 100));
  const gapP = Math.round(pTarget - st.avg), gapK = Math.round(kTarget - st.avgKcal);
  const budget = S.settings.budget || 0;
  const capped = gapK > kTarget * 0.07 ? `${gapK.toLocaleString()} kcal short a day: meals stay in line with the recipes (1.5× at most), so add a snack or two.` : gapK < -kTarget * 0.07 ? `${(-gapK).toLocaleString()} kcal over a day: drop a snack or swap in a lighter meal.` : '';
  const mc = P.macrosFor(kTarget || 0, pTarget || 0), en = P.energyFor(S.settings);
  return `<div class="macro"><p class="small" style="margin:0 0 8px">That leaves about <b>${mc.carbs}g carbs</b> and <b>${mc.fat}g fat</b> a day.${en ? ` Your maintenance is about <b>${en.maintenance.toLocaleString()} kcal</b>.` : ''}</p><div class="row"><span class="grow">${empty ? 'Nothing picked this week yet' : `Portions: <b>${range('p')}</b> the recipe · carbs <b>${range('c')}</b>`}</span></div>
    <div class="row" style="margin-top:6px"><span class="lbl">Calories</span><div class="budget grow kcal ${kPct < 90 ? 'low' : ''}" style="margin:0"><i style="width:${kPct}%"></i></div><b class="val">${st.avgKcal.toLocaleString()}</b><span class="small muted">/ ${(kTarget || 0).toLocaleString()}</span></div>
    <div class="row" style="margin-top:6px"><span class="lbl">Protein</span><div class="budget grow ${pPct < 90 ? 'low' : ''}" style="margin:0"><i style="width:${pPct}%"></i></div><b class="val">${st.avg}g</b><span class="small muted">/ ${pTarget}g</span></div>
    ${shop ? `<div class="row" style="margin-top:6px"><span class="lbl">Shop</span><div class="budget grow ${shop.total > budget ? 'over' : ''}" style="margin:0"><i style="width:${Math.min(100, Math.round((shop.total / (budget || 1)) * 100))}%"></i></div><b class="val">${P.gbp(shop.total)}</b><span class="small muted">at ${P.SHOP_NAMES[shop.shop]} / £${budget}</span></div>` : ''}
    <p class="small muted" style="margin:6px 0 0">${empty ? 'Pick meals on Plan and come back; the bars fill from what you pick.' : `${capped ? capped + ' ' : ''}${gapP > 0 ? `${gapP}g protein short: swap in a higher-protein meal or add a protein snack.` : `Protein covered (${-gapP}g over).`}`}</p></div>`;
}
function accountCard() {
  if (!cloud.enabled) return `<p class="small muted">Everything is saved on this phone only. Sign-in and sync switch on once the app is connected to its cloud project.</p>`;
  if (cloud.status === 'error') return `<div class="bad-box">Cloud problem: ${esc((cloud.error || 'unknown').replace(/\.$/, ''))}. The app keeps working on this phone.</div>`;
  if (!cloud.user) return `<p class="small muted">Not signed in.</p>`;
  const until = cloud.planExpires ? ` until ${fmtDate(cloud.planExpires.slice(0, 10))}` : '';
  return `<div class="row"><span class="grow"><b>${esc(cloud.user.email)}</b><span class="sub muted">Access${until}${cloud.lastSync ? ` · synced ${new Date(cloud.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}</span></span><button class="btn ghost small" data-action="signout">Sign out</button></div>`;
}
// Has the account got what is on this phone? Sends it, then looks at what the two last agreed on (not at the account's newest copy: the other phone may have saved since, and nothing here is lost then). A note that is only a guess (first) is no proof. again: keeps trying until the time is up.
async function savedToAccount(ms, again) {
  const end = Date.now() + ms, nap = (t) => new Promise((r) => setTimeout(r, t));
  do {
    const has = () => { const c = agreed(); return !!c?.at && !c.first && c.at === S.updatedAt; }, got = pushState(syncable()).then(has, () => false);
    if (await Promise.race([got, nap(end - Date.now())])) return true;
  } while (again && end - Date.now() > 1500 && !(await nap(1500)));
  return false;
}
// The door. Since v81 nobody meets it on the way in: the first week is free with no account. It appears only when the free week is over
// and nothing else unlocks the app (a purchase, a code, or three mates), and offers exactly that: pick a plan, or get it free.
function checkoutUrl(plan = PW.plan, trial = false) { const link = trial ? (trialNow(plan) ? trialLink(plan) : '') : webLink(plan); return link && cloud.user ? `${link}${link.includes('?') ? '&' : '?'}client_reference_id=${encodeURIComponent(cloud.user.id)}&prefilled_email=${encodeURIComponent(cloud.user.email)}` : ''; }
function authFormHtml(mode, dark) {
  const link = '';
  return `<form id="signin-form" data-mode="${mode}"><input class="big ${dark ? '' : 'field'}" name="email" type="email" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" required maxlength="254" placeholder="you@uni.ac.uk" autocomplete="email" style="font-size:18px;text-align:left"><input class="big ${dark ? '' : 'field'}" name="password" type="password" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" required minlength="8" maxlength="72" placeholder="${mode === 'signup' ? 'Choose a password (8+ characters)' : 'Password'}" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" style="font-size:18px;text-align:left;margin-top:10px"><button class="${dark ? 'go' : 'btn block'}" type="submit" style="margin-top:10px">${mode === 'signup' ? 'Make my account' : 'Sign in'}</button><div id="signin-msg" class="signin-msg" hidden></div></form>
    <p class="small" style="margin-top:12px">${mode === 'signup' ? `Already have an account? <a href="#" data-action="auth-mode" data-mode="signin" ${link}>Sign in</a>` : `New here? <a href="#" data-action="auth-mode" data-mode="signup" ${link}>Make an account</a> · <a href="#" data-action="auth-forgot" ${link}>Forgot password?</a>`}</p>`;
}
let HARD_OK = false; // "Delete my account" only shows once the server can do it (supabase/hardening.sql)
let hardAsk = null;
function hardeningReady() { hardAsk ||= cloud.client.rpc('fuel_hardening').then(({ data, error }) => (error ? !(error.code === 'PGRST202' || /could not find the function/i.test(error.message || '')) : !!data?.ok), () => true); return hardAsk; } // only a server that says it cannot do it hides the row: a check that failed does not
let passUp = null; // settles when the sheet that a reset link brought up has gone
function newPassSheet(done) {
  openSheet(`<h3>Choose a new password</h3><p class="small muted" style="margin:0 0 12px">For ${esc(cloud.user?.email || 'your account')}.</p><form id="newpass-form"><input class="big field" name="password" type="password" required minlength="8" maxlength="72" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="New password (8+ characters)" style="width:100%;font-size:18px;text-align:left"><button class="btn block" type="submit" style="margin-top:10px">Save password</button><div id="newpass-msg" class="signin-msg" hidden></div></form><button class="btn ghost block" data-action="newpass-skip" style="margin-top:8px">Keep my old password</button>`, done);
}
// A reset link that is still opening, has run out, or could not be checked for want of signal.
function resetLinkSheet(state, done) {
  openSheet(state === 'expired' ? `<h3>That link no longer works</h3><p class="small muted" style="margin:0 0 12px">A reset link works once, and only for a short time. We can email you a new one.</p><form id="resetagain-form"><input class="big field" name="email" type="email" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="send" maxlength="254" placeholder="you@uni.ac.uk" autocomplete="email" style="width:100%;font-size:18px;text-align:left"><button class="btn block" type="button" data-action="auth-forgot" style="margin-top:10px">Send a new link</button><div id="signin-msg" class="signin-msg" hidden></div></form><button class="btn ghost block" data-action="close-sheet" style="margin-top:8px">Not now</button>`
    : `<h3>${state === 'opening' ? 'Opening your reset link…' : 'Your reset link did not open'}</h3><p class="small muted" style="margin:0 0 12px">${state === 'opening' ? 'Still here after a few seconds? Check your signal, then try again.' : 'We could not reach the server. Check your signal, then try again.'}</p><button class="btn block" data-action="gate-retry">Try again</button>`, done);
}
const badPassword = (p) => (!p.trim() ? 'A password cannot be only spaces.' : p !== p.trim() ? 'A password cannot start or end with a space.' : p.length < 8 ? 'Password needs to be at least 8 characters.' : '');
let GROWTH_OK = false; // the mates card only shows once the backend for it answers (supabase/growth.sql)
function matesHtml(dark) {
  if (!GROWTH_OK || matesHidden()) return '';
  const m = S.mate; const n = Math.min(3, m?.planned || 0);
  const dots = [0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  return `<div class="${dark ? 'gcard' : 'card'} matescard"><b>Or get it free: bring 3 mates</b><small>When 3 friends plan a week with your link and make an account, FU£L is yours for life.</small>
    <div class="matedots">${dots}<span>${n} of 3</span></div>
    <div class="row" style="gap:8px;margin-top:8px"><button class="${dark ? 'go' : 'btn small'}" data-action="mates-share" style="${dark ? 'width:auto;margin:0;padding:11px 16px' : ''}">Send my link</button>${m?.code ? `<span class="small" style="opacity:.85">Your code <b>${esc(m.code)}</b></span>` : ''}</div></div>`;
}
function gateScreen() {
  const el = document.getElementById('gate');
  if (canUse()) { el.hidden = true; el.innerHTML = ''; el.dataset.key = ''; return false; }
  const key = [cloud.status, cloud.user?.id || '', S.authMode || 'signup', cloud.error || '', S.mate?.planned || 0, PW.plan, hadSubscription(cloud)].join('|');
  if (!el.hidden && el.dataset.key === key) return true;
  el.dataset.key = key;
  const name = esc(CONFIG.APP_NAME);
  // A signed-in buyer coming back after their free week: wait for the account to load rather than flash the door at them.
  if (cloud.status === 'off' || cloud.status === 'loading') { el.innerHTML = `<div class="wrap"><div class="logo wordmark" aria-label="${name}">FU<b>£</b>L</div><h1>One moment…</h1></div>`; el.hidden = false; return true; }
  const weeks = Object.values(S.weeks).filter((w) => Object.keys(w.portions || {}).length).length;
  const buy = !canSell() ? '' : `${planCards()}${webCta()}<p class="gfoot">${cloud.user ? '<button class="back" data-action="gate-refresh">I’ve paid, refresh</button><button class="back" data-action="signout">Sign out</button>' : '<button class="back" data-action="account" data-mode="signin">I have an account</button>'}${S.trial?.card ? '<button class="back" data-action="door-back">Back to my plan</button>' : ''}</p>`;
  const code = cloud.user && !codesHidden() ? `<form id="code-form" class="gcard codecard"><label for="gate-code"><b>Have a code?</b><small>From a friend, a club, or the founder.</small></label><div class="row"><input id="gate-code" class="big grow" name="code" required maxlength="40" placeholder="ENTER CODE" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go"><button class="go" type="submit">Use it</button></div><div id="code-msg" class="signin-msg" hidden></div></form>` : '';
  el.innerHTML = `<div class="wrap gate-access"><div class="logo wordmark" aria-label="${name}">FU<b>£</b>L</div><h1>${S.trial?.card ? 'Your week is planned.' : 'Your free week’s up.'}</h1>
    <p>${S.trial?.card ? `${offerNow().trial ? 'Start your free week to shop it and cook it.' : 'Pick a plan to shop it and cook it.'} Every price, recipe and step is ready.` : weeks ? `Your ${weeks > 1 ? `${weeks} weeks` : 'week'}, your recipes and your shop lists are all still here. Pick a plan to carry on.` : 'Everything you set up is still here. Pick a plan to carry on.'}</p>
    ${buy}${matesHtml(true)}${code}
    <p class="small" style="margin-top:16px"><a href="terms.html">Terms</a> · <a href="privacy.html">Privacy</a> · <a href="support.html">Help</a></p></div>`;
  el.hidden = false; return true;
}
// Small sheets used from anywhere in the app: the account form, the way to buy, and the free-week explainer.
// Signed out, with a plan on the phone that belongs to an account: a new one does not get it (startEmpty), so say so before, not after.
const ownedNote = () => (S.owner && !cloud.user ? 'The plan on this phone belongs to the account that was signed in here before. Sign in to that one to carry on with it. A different account starts with its own plan.' : '');
function accountSheet(mode = 'signup', why = '') {
  S.authMode = mode;
  if (!why && S.pendingBuy) why = 'Premium is saved to your account, so it works on any phone. Your card goes in on the next screen, on Stripe.';
  openSheet(`<h3>${mode === 'signup' ? 'Save your plan to an account' : 'Sign in'}</h3><p class="small muted" style="margin:0 0 12px">${[why, ownedNote()].filter(Boolean).join(' ') || 'Then it syncs to any phone or laptop, and nothing is lost if this phone is.'}</p>${authFormHtml(mode, false)}<button class="btn ghost block" data-action="close-sheet" style="margin-top:6px">Not now</button>`);
}
function buySheet() {
  if (!canSell()) { toast('Premium opens soon. Everything stays free until then.', 3500); return; }
  paywall('upgrade');
}
function trialSheet() {
  if (!paidUp() && !matesUnlocked() && cardWeek()) { buySheet(); return; }
  if (paidUp() && cloud.planExpires) { openSheet(`<h3>${onCardTrial(cloud) ? 'Your free week' : 'Premium is on'}</h3><p class="small muted">${paidUntil(cloud) ? `Until ${dayName(paidUntil(cloud))}, on` : 'On'} ${esc(cloud.user?.email || 'your account')}.${onCardTrial(cloud) ? ' Your card is charged when it ends, unless you cancel before.' : ''}</p><button class="btn ghost block" data-action="close-sheet" style="margin-top:8px">Close</button>`); return; }
  if (paidUp() || matesUnlocked()) { openSheet(`<h3>FU£L is yours for life</h3><p class="small muted">${paidUp() ? esc(cloud.user?.email || '') : 'Three mates planned a week with your link.'}</p><button class="btn ghost block" data-action="close-sheet" style="margin-top:8px">Close</button>`); return; }
  const left = trialLeft();
  const e = trialEnd(), days = S.trial?.days || TRIAL_DAYS;
  openSheet(`<h3>${!e ? `Your free ${days === 14 ? 'fortnight' : 'week'}` : left ? `Free week: day ${trialDay()} of ${trialTotalDays()}` : 'Your free week has ended'}</h3>${e && left ? trialSegs() : ''}
    <ol class="fw-steps">
      <li><b>${!e ? `Plan a week and your free ${days} days start.` : `Days 1 to ${trialTotalDays()}: everything's free.`}</b> Every recipe, the shop prices, the cook plan. No account, no card.${!e ? ' The clock only starts once you have a week planned, and it always runs to a Sunday night.' : ''}</li>
      <li><b>${!e ? 'After that' : left ? `After ${dayName(e)}` : 'Now'}: ${canSell() ? `keep it with Premium.</b> ${fromTxt()}, or ${esc(plansNow().monthly?.price || '')} a month. Cancel any time.` : `it stays free for now.</b> Premium is not on sale yet, so nothing locks.`}</li>
      ${GROWTH_OK ? `<li><b>Or free for life.</b> When 3 mates plan a week with your link and make an account.</li>` : ''}
    </ol>
    <p class="fw-promise">We never ask for a card during the free week, so you can't be charged by surprise. If you don't subscribe, nothing happens.</p>
    ${canSell() ? '<button class="btn block" data-action="buy-open">See the plans</button>' : ''}${matesHtml(false)}
    <button class="btn ghost block" data-action="close-sheet" style="margin-top:8px">${left ? 'Carry on free' : 'Close'}</button>`);
}
// The small "Free week · 5 days left" pill in the top bar (tap: the sheet above). Gone once paid.
function trialPill() { if (tiered()) return premiumPill(); if (!cloud.enabled || paidUp() || matesUnlocked()) return ''; if (cardWeek()) return `<button class="trialpill" data-action="trial">${offerNow().trial ? 'Free week' : 'Premium'}</button>`; const left = trialLeft(); const e = trialEnd(); return `<button class="trialpill ${e && left <= 2 ? 'soon' : ''}" data-action="trial">${!e ? `Free week${S.trial?.days > TRIAL_DAYS ? ` · ${S.trial.days} days` : ''}` : left ? `Free until ${dayName(e)}` : canSell() ? 'Free week over' : 'Free for now'}</button>`; }
function refreshTrialPill() { const b = document.querySelector('.brandbar .trialpill'); const html = S.tab === 'settings' ? '' : trialPill(); if (b) b.outerHTML = html || ''; else if (html) document.querySelector('.brandbar')?.insertAdjacentHTML('beforeend', html); }
// ---------- the paywall. The iPhone app: once after the first week is planned, and from any lock. The website: from Upgrade, and on the door ----------
// App Review 3.1.2: the amount billed ("£19.99 a year") is the biggest price on each plan; the per-month figure and the saving sit under it, smaller.
// The day the trial ends and what is charged then are above the button, and Restore, Terms and Privacy are always on the screen.
// #paywall is three parts: the hero (a photo, and their own week in one line, drawn once so it does not jump), the body (what they get, the plans) and the foot (dates, button, links).
const PW = { why: '', plan: 'yearly', busy: false, load: '', got: null, note: null, from: null, run: 0 }; // got: did the App Store answer? null while it is being asked
const PW_WHY = {
  first: ['Your week is planned.', 'Now make every week this easy.'],
  compare: ['Find the cheapest shop.', 'Your list priced at Aldi, ASDA, Tesco and Sainsbury’s, side by side.'],
  ahead: ['Plan next week now.', 'Get ahead, and let the Sunday check-in plan it for you.'],
  swaps: ['Make every recipe yours.', 'Swap or leave out any ingredient. The list and the numbers follow.'],
  macros: ['Your numbers, your call.', 'Set your own calories and protein. Every portion resizes.'],
  library: ['Every recipe, open.', 'The whole library of meal ideas, and your own recipes too.'],
  progress: ['See it working.', 'Weigh-ins, your trend and what you spend, week by week.'],
  looks: ['Every colour.', 'Pick the look you like.'],
};
// An amount never breaks across two lines, whatever the text size.
const amt = (x) => `<span class="amt">${esc(x)}</span>`;
const paywallOpen = () => !document.getElementById('paywall').hidden;
// Their own week, for the line under the headline: the number of meals, and the shop. null = nothing planned yet.
// A week counts once one of its meals is a recipe FU£L has a picture for, so a week of nothing but the person's own entries is passed over.
function pwWeek() {
  for (const key of [...new Set([S.activeWeek, S.thisMon, S.nextMon])]) {
    const w = S.weeks?.[key]; if (!w?.grid) continue;
    const ids = w.grid.flatMap((d) => ['dinner', 'lunch', 'breakfast'].map((slot) => d?.[slot])).map((v) => (P.isTub(v) ? P.tubRecipe(v) : P.isRecipeCell(v) ? v : null)).filter(Boolean), count = ids.length;
    if (!ids.some((id) => photoOf(recById(id)))) continue;
    const T = shopTotals(w), full = T.ranked.filter((b) => !b.unpriced.length).map((b) => b.weekly);
    // How far apart the supermarkets are on this very list. Says neither which is cheapest nor any shop's price: that is what Premium opens.
    return { key, count, shop: T.chosen && !T.chosen.unpriced.length ? T.chosen : null, gap: full.length === T.ranked.length && full.length > 1 ? P.round2(Math.max(...full) - Math.min(...full)) : 0 };
  }
  return null;
}
// The photo is a real one (docs/photo-credits.md), and only sets the scene: it is not a meal in their plan, so nothing on the screen says it is.
function pwHero() {
  const wk = pwWeek(), when = wk && (wk.key === S.thisMon ? 'this week' : wk.key === S.nextMon ? 'next week' : 'in your plan');
  const [h, sub] = PW_WHY[PW.why] || ['Every week, sorted.', ''];
  const line = !wk ? 'Dinners to your goal and your budget, priced at your supermarket.' : `${wk.count} meal${wk.count === 1 ? '' : 's'} ${when}${wk.shop ? `, <b>${amt(P.gbp(wk.shop.weekly))} at ${esc(P.SHOP_NAMES[wk.shop.shop])}</b>` : ''}.${!sub && wk.gap >= 1 ? ` <span>The same list is ${amt(P.gbp(wk.gap))} apart between supermarkets, and Premium compares them.</span>` : ''}`;
  return `<div class="pwphoto"><img src="img/premium-photo.jpg" alt="" width="1600" height="1067"></div>
    <h1 id="pw-h" tabindex="-1">${esc(h)}</h1><p class="pwsub">${sub ? `${esc(sub)} ` : ''}${sub && !wk ? '' : line}</p>`;
}
// What Premium adds, written like a till receipt: the thing on the left, what it means for this person on the right.
function pwGets(own) {
  const wk = pwWeek(), next = `${fmtDate(S.nextMon)} to ${fmtDate(addDays(S.nextMon, 6))}`;
  const rows = [['4 supermarkets compared', wk?.gap >= 1 ? `${amt(P.gbp(wk.gap))} apart` : 'on your list'], ['Next week, any day', next], ['Every recipe', `${DATA.recipes.length}, plus your own`]];
  return `<p class="pwmark">${own ? 'Yours with' : 'What'} FU<b>£</b>L Premium${own ? '' : ' adds'}</p><dl class="pwgets">${rows.map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}
const PW_PLUS = '<p class="pwplus">Premium also lets you swap any ingredient, set your own calories and protein, and see your weight and spending week by week.</p>';
function paywall(why = '') {
  if (!tiered() && !canSell()) { buySheet(); return; }
  const el = document.getElementById('paywall'), from = document.activeElement;
  Object.assign(PW, { why, busy: false, note: null, from: from && from !== document.body ? from : null }); if (!S.pwSeen) { S.pwSeen = true; save(); }
  closeSheet(); el.innerHTML = ''; el.hidden = true; pwLoad(); renderPaywall(); haptic('tap');
}
// Fresh prices, whether the trial is still on offer, and whether this Apple ID already has Premium. Silence for 12 seconds counts as no answer.
function pwLoad() {
  if (!tiered() || !iapReady()) { PW.load = ''; return; }
  const run = ++PW.run, had = !!Object.keys(iapPlans()).length; PW.load = had ? '' : 'loading'; PW.got = null;
  const done = () => { if (run !== PW.run) return; PW.load = Object.keys(iapPlans()).length ? '' : 'none'; if (paywallOpen() && !PW.busy) renderPaywall(); };
  const t = setTimeout(done, 12000); iapSync().then((ok) => { clearTimeout(t); PW.got = ok; done(); });
}
// Fresh prices, and whether the trial is still on offer. Also the paywall's Try again, for when the App Store did not answer or had nothing to sell.
// The paywall once, the first time someone leaves Plan with a week planned (or keeps a "Plan my week for me" week).
function firstPaywall() { if (tiered() && !premium() && !S.pwSeen && everPlanned()) setTimeout(() => { if (!S.pwSeen && !premium()) paywall('first'); }, 450); }
// The website's version of it: the first time they leave Plan with a week planned, the door (gateScreen) asks for the free week or a plan. "Back to my plan" is on it.
function toTheDoor() { if (!cardWeek() || !S.trial?.card || S.trial.asked || paidUp() || matesUnlocked()) return; S.trial.asked = true; saveHere(lastEdits); gateScreen(); }
const behindPaywall = (on) => ['view', 'tabs'].forEach((id) => { document.getElementById(id).inert = on; });
function closePaywall() {
  const el = document.getElementById('paywall'), was = !el.hidden; el.hidden = true; el.innerHTML = ''; PW.busy = false; PW.note = null; behindPaywall(false);
  if (was && PW.from?.isConnected) PW.from.focus({ preventScroll: true }); PW.from = null;
}
// Someone who turns out to have Premium (their account was still loading when the paywall opened) is not asked to buy it: the screen says so instead.
// Never while the App Store is taking a payment.
function pwOver() {
  if (PW.busy || !(tiered() ? premium() : paidUp())) return false;
  if (paywallOpen()) renderPaywall();
  return true;
}
// What is really on offer: the plans the App Store answered with, or the website plans that have a checkout link.
function offerNow() {
  const all = plansNow(), plans = Object.fromEntries(Object.entries(all).filter(([k]) => iapWanted() || webLink(k) || trialLink(k)));
  if (!plans[PW.plan] && Object.keys(plans).length) PW.plan = plans.yearly ? 'yearly' : 'monthly';
  return { plans, sel: PW.plan, f: plans[PW.plan], trial: plans[PW.plan] ? trialNow(PW.plan) : 0 };
}
const trialNow = (k) => (iapWanted() ? iapTrialDays(k) : trialLink(k) && !hadSubscription(cloud) ? CONFIG.TRIAL_DAYS || TRIAL_DAYS : 0); // one free week for each account
// The two plans, drawn as what a year costs on each: the bars are to scale, so the gap after the yearly one IS the saving.
function planCards() {
  const { plans, sel } = offerNow(), save = plans.yearly?.save || 0, both = save && plans.monthly;
  const row = (k) => { const p = plans[k]; if (!p) return ''; const on = k === sel, td = trialNow(k), year = k === 'yearly';
    const under = year ? `<strong>${amt(p.perMonth)} a month</strong>${td && iapWanted() ? `, <span class="amt">${td} days</span> free first` : ''}` : both ? `${amt(p.yearTotal)} over a year` : 'Cancel any time'; // the website has the same free week on both, so it is said once, above the button
    const say = year ? `Yearly, ${p.price} a year. Works out at ${p.perMonth} a month${save ? `, ${save}% less than paying monthly` : ''}.${td ? ` ${td} days free first.` : ''}` : `Monthly, ${p.price} a month${both ? `, ${p.yearTotal} over a year` : ''}. ${td ? `${td} days free first.` : 'No free trial.'}`;
    return `<button class="pwplan${on ? ' on' : ''}" role="radio" data-action="pw-plan" data-plan="${k}" aria-checked="${on}" tabindex="${on ? 0 : -1}" aria-label="${esc(say)}"><span class="pwtick" aria-hidden="true">${on ? ic('check', 15) : ''}</span>
      <span class="pwname">${year ? 'Yearly' : 'Monthly'}</span><span class="pwprice"><b>${esc(p.price)}</b> a&nbsp;${p.per}</span>
      ${both ? `<span class="pwbar" aria-hidden="true"><i style="width:${year ? 100 - save : 100}%"></i>${year ? `<em>Save ${save}%</em>` : ''}</span>` : ''}<span class="pwunder">${under}</span></button>`; };
  return `<div class="pwplans" role="radiogroup" aria-label="Choose a plan">${row('yearly')}${row('monthly')}</div>`;
}
// When money moves: today, and the next date. A trial shows what it turns into; paying now shows the amount once, then the day it renews.
function payDates(f, trial, now = new Date()) {
  const next = nextCharge(now, trial, f.per); let d = `${dayName(next).replace(' ', '\u00a0').replace(' ', '\u00a0')}`, year = ` ${next.getFullYear()}`; if (next.getFullYear() !== now.getFullYear() && f.per === 'year' && !trial && !d.endsWith(year)) d += year; // dayName adds the year itself once it is months away
  const side = (small, b) => `<span><small>${small}</small><b>${b}</b></span>`;
  return { d, html: `<div class="pwdates">${trial ? side('Today', 'Free') : side('Pay today', amt(f.price))}<i aria-hidden="true"></i>${trial ? side(`Trial ends ${d}`, `${amt(f.price)} a ${f.per}`) : side('Renews', d)}</div>` };
}
// The website's way to pay: Stripe. Two ways in: a free week with the card up front, or pay today. Signed in, they are links to Stripe's page (a new tab; coming
// back re-checks the account). Signed out, they make the account first and then go straight on to Stripe (S.pendingBuy).
function webCta() {
  const { f, sel, trial } = offerNow(); if (!f) return '';
  const go = (how, label, cls = '') => (cloud.user ? `<a class="pwcta${cls}" href="${esc(checkoutUrl(sel, how === 'trial'))}" target="_blank" rel="noopener" data-action="buy">${label}</a>` : `<button class="pwcta${cls}" data-action="web-pick" data-how="${how}">${label}</button>`);
  const dates = payDates(f, trial);
  if (!trial) return `${dates.html}${go('now', `<span>Subscribe for ${amt(f.price)} a ${f.per}</span>`)}<p class="pwfine">You pay on Stripe’s page. ${amt(f.price)} every ${f.per} until you cancel, then Premium runs to the end of what you paid for.</p>`;
  return `${dates.html}${go('trial', 'Start free week')}${webLink(sel) ? go('now', 'Pay now, skip trial', ' second') : ''}<p class="pwfine">Your card goes in on Stripe’s page. Cancel before ${dates.d} and pay nothing. After that it is ${amt(f.price)} a ${f.per}, taken by itself until you cancel.</p>`;
}
function pwFoot() {
  const { f, trial } = offerNow(), web = !tiered(), off = !web && !iapReady(), links = `<p class="pwlinks">${web ? (cloud.user ? '<button data-action="gate-refresh">I’ve paid, refresh</button>' : '<button data-action="account" data-mode="signin">Sign in</button>') : '<button data-action="iap-restore">Restore purchases</button>'}<a href="terms.html" data-action="pw-read">Terms</a><a href="privacy.html" data-action="pw-read">Privacy</a></p>`;
  const note = `<p class="pwnote${PW.note?.bad ? ' bad' : ''}" role="status">${esc(PW.note?.text || '')}</p>`;
  if (web) return `${webCta()}${links}`;
  if (!f && (off || PW.load === 'none')) return `${note}${off ? '' : '<button class="pwcta" data-action="pw-retry">Try again</button>'}${links}`;
  if (!f) return `<div class="pwdates pwghost" aria-hidden="true"><span><small>&nbsp;</small><b>&nbsp;</b></span></div>${note}<button class="pwcta" disabled>Getting the price…</button><p class="pwfine">Prices come straight from the App Store. You see what you pay, and when, before you choose.</p>${links}`;
  const dates = payDates(f, trial);
  const fine = trial ? `Cancel in iPhone Settings at least a day before and pay nothing. After that, ${amt(f.price)} every ${f.per} until you cancel.` : `${amt(f.price)} every ${f.per} until you cancel. Do that in iPhone Settings, at least a day before it renews.`;
  return `${dates.html}${note}<button class="pwcta${PW.busy ? ' busy' : ''}" data-action="pw-buy" ${PW.busy ? 'disabled' : ''}>${PW.busy ? 'Opening the App Store…' : trial ? `Start my ${trial} days free` : `<span>Subscribe for ${amt(f.price)} a ${f.per}</span>`}</button>
    <p class="pwfine">${fine}</p>${iapMock() ? '<p class="pwfine pwmock">Test build: nothing is charged.</p>' : ''}${links}`;
}
// Prices on their way, or the App Store not answering: the plans' place is kept, and it says which.
function pwPlans() {
  const { f } = offerNow(); if (f) return planCards();
  if (!iapReady()) return '<p class="pwgone"><b>Not on sale in this build yet.</b>Everything free stays free.</p>';
  if (PW.load === 'none' && PW.got) return '<p class="pwgone"><b>Premium is not on sale right now.</b>Try again later. Your plan is safe, and nothing was charged.</p>';
  if (PW.load === 'none') return '<p class="pwgone"><b>The App Store is not answering.</b>So there is no price to show you. Check your signal and try again. Your plan is safe, and nothing was charged.</p>';
  return `<div class="pwplans pwwait" role="status" aria-label="Getting the price from the App Store">${'<div class="pwplan"><span class="pwtick"></span><span class="pwname"></span><span class="pwprice"></span><span class="pwbar"></span></div>'.repeat(2)}</div>`;
}
// Opened by somebody who already has it (bought on another phone, a code, a mate): say so, and never offer to sell it again.
function pwOwned() {
  const s = tiered() ? storePremium() : null, until = s?.until || paidUntil(cloud), day = until ? dayName(new Date(until)) : '', free = !s && onCardTrial(cloud);
  const what = s ? (s.trial ? `Free until ${day}.` : `${s.product === PRODUCTS().monthly ? 'Monthly' : 'Yearly'}, ${s.renews ? 'renews' : 'ends'} ${day}.`) : free ? `Your free week${day ? ` runs until ${day}. Your card is charged then, unless you cancel before` : ' has started'}.` : day ? `Until ${day}.` : cloud.planExpires ? '' : 'Yours for life.';
  return { h: 'You have Premium.', sub: what, foot: `<button class="pwcta" data-action="pw-close">Carry on</button>${s || (cloud.plan === 'premium' && !tiered()) ? `<p class="pwlinks"><button data-action="${s ? 'iap-manage' : 'web-manage'}">Manage or cancel</button></p>` : ''}` };
}
function renderPaywall() {
  const el = document.getElementById('paywall'), web = !tiered(), own = web ? paidUp() : premium(); if (web && !own && !canSell()) return;
  const first = el.hidden || !el.firstElementChild;
  if (first) {
    el.innerHTML = `<button class="pwclose" data-action="pw-close" aria-label="Close">${ic('close', 20)}</button><div class="pwhead" aria-hidden="true">FU<b>£</b>L Premium</div>
      <div class="pwscroll"><div class="pwtop"><div class="pwhero">${pwHero()}</div><div class="pwbody"></div><div class="pwfoot"></div><button class="pwcue" data-action="pw-more">See what Premium adds${ic('down', 16)}</button></div><div class="pwmore"></div></div>`;
    el.hidden = false; behindPaywall(true); el.classList.add('in'); setTimeout(() => el.classList.remove('in'), 1200);
    el.querySelector('.pwscroll').addEventListener('scroll', pwHead, { passive: true });
    el.querySelector('#pw-h').focus({ preventScroll: true });
  }
  const o = own ? pwOwned() : null; if (o) { el.querySelector('#pw-h').textContent = o.h; el.querySelector('.pwsub').textContent = o.sub; }
  el.classList.toggle('own', !!o);
  el.querySelector('.pwbody').innerHTML = o ? '' : pwPlans();
  el.querySelector('.pwmore').innerHTML = `${pwGets(!!o)}${PW_PLUS}`;
  el.querySelector('.pwfoot').innerHTML = o ? o.foot : pwFoot();
  pwFit(); if (PW.note) ['.pwcta', '.pwnote'].forEach((x) => el.querySelector(x)?.scrollIntoView({ block: 'nearest' }));
}
// One page, and nothing is pinned over it. The first screen is the photo, the week, the plans, the dates and the button; the photo takes whatever height is left.
// What Premium adds is either wholly on that screen too (.all: a tall window, or somebody who already has it) or starts below it, behind a cue.
// The photo is the point of the top of the screen, so it never goes under 130px: past that the page scrolls instead.
// When even that leaves no room (.flow: big text), the cue goes in the last gap that fits, so the screen never ends part-way through a line.
const PW_BLOCKS = '#pw-h, .pwsub, .pwplan, .pwgone, .pwdates, .pwnote:not(:empty), .pwcta, .pwfine, .pwlinks, .pwmark, .pwgets div, .pwplus';
function pwFit() {
  const el = document.getElementById('paywall'); if (el.hidden || !el.firstElementChild) return;
  const sc = el.querySelector('.pwscroll'), top = el.querySelector('.pwtop'), more = el.querySelector('.pwmore'), y = sc.scrollTop, H = sc.clientHeight, max = Math.round(Math.min(300, sc.clientWidth * .66));
  const photo = (n) => el.style.setProperty('--photo', `${n}px`), mode = (...on) => ['all', 'compact', 'tight', 'bare', 'flow'].forEach((c) => el.classList.toggle(c, on.includes(c)));
  const spare = (withMore) => { photo(max); return max + H - top.scrollHeight - (withMore ? more.offsetHeight : 0); }; // the photo size that would fill the screen exactly
  const pos = (x, edge = 'top') => x.getBoundingClientRect()[edge] - sc.getBoundingClientRect().top + sc.scrollTop;
  el.querySelector('.pwfold')?.remove(); top.style.minHeight = more.style.paddingBottom = '';
  const fits = [[['all'], 200], [[], 190], [['compact'], 160], [['compact', 'tight'], 146], [['compact', 'tight', 'bare'], 134]].some(([on, least]) => {
    if (on[0] === 'all' && PW.load === 'loading') return false; // the list would jump away when the prices arrive
    mode(...on); if (on[0] === 'all') { photo(max); const n = max + H - [...top.children, more].reduce((t, x) => t + x.offsetHeight, 0); if (n < least) return false; photo(Math.min(max, n)); return true; }
    const n = spare(); if (n < least) return false; photo(Math.min(max, n)); top.style.minHeight = `${H}px`; return true;
  });
  if (!fits) {
    // Big text, or a tiny screen: the button on the first screen if anything can get it there, then the cue.
    const seen = (n, ...on) => { mode('flow', ...on); photo(n); const b = el.querySelector('.pwcta'); return b && pos(b, 'bottom') <= H - 52; };
    const least = seen(150, 'compact') ? 150 : seen(140, 'compact', 'tight', 'bare') ? 140 : 150; if (least === 150) seen(150, 'compact');
    const blocks = [...sc.querySelectorAll(PW_BLOCKS)], i = blocks.findIndex((x) => pos(x, 'bottom') > H - 52); let next = blocks[i];
    if (next) {
      const fold = document.createElement('button'); fold.className = 'pwfold'; fold.dataset.action = 'pw-more'; fold.innerHTML = `More${ic('down', 18)}`; next.before(fold);
      const gap = () => { fold.style.height = '0px'; return H - pos(next); }; const fill = () => { photo(least); photo(Math.max(130, Math.min(max, least + gap() - 64))); };
      fill(); if (gap() < 48 && i > 0) { next = blocks[i - 1]; next.before(fold); fill(); } fold.style.height = `${Math.max(48, gap())}px`;
    }
  }
  // Scrolled right down, the bar at the top does not cut through a line or a plan's card either: the end of the page moves on to the next gap.
  if (!el.classList.contains('all')) {
    const end = sc.scrollHeight - H, bar = el.querySelector('.pwhead').offsetHeight, range = document.createRange(), base = sc.getBoundingClientRect().top - sc.scrollTop;
    const lines = [...sc.querySelectorAll(PW_BLOCKS)].flatMap((x) => { range.selectNodeContents(x); return [...(x.matches('.pwplan') ? x : range).getClientRects()].map((q) => [q.top - base - bar, q.bottom - base - bar]); });
    const stop = lines.map(([t]) => t - 8).filter((t) => t >= end && !lines.some(([u, v]) => u < t + 6 && v > t + 2)).sort((m, n) => m - n)[0];
    if (stop - end < 280) more.style.paddingBottom = `${parseFloat(getComputedStyle(more).paddingBottom) + stop - end}px`;
  }
  sc.scrollTop = y; pwHead();
}
// Once the headline has scrolled up to the close button, a plain bar sits behind it, so text never runs underneath.
function pwHead() { const el = document.getElementById('paywall'), h = el.querySelector('.pwhead'); if (h) el.classList.toggle('down', el.querySelector('#pw-h').getBoundingClientRect().top < h.getBoundingClientRect().bottom); }
function pwMore(from) {
  const el = document.getElementById('paywall'), sc = el.querySelector('.pwscroll'), to = from.classList.contains('pwfold') ? from.nextElementSibling : el.querySelector('.pwmore');
  sc.scrollBy({ top: to.getBoundingClientRect().top - el.querySelector('.pwhead').getBoundingClientRect().bottom - 10, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
addEventListener('resize', pwFit);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && paywallOpen() && document.getElementById('sheet').hidden) { closePaywall(); return; }
  const r = e.target.closest?.('.pwplans [role=radio]'); if (!r || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const other = [...r.parentElement.querySelectorAll('[role=radio]')].find((x) => x !== r); if (other) { e.preventDefault(); other.click(); }
});
async function pwBuy() {
  if (PW.busy) return; if (!iapReady()) { toast('Buying is not switched on in this build yet.', 4000); return; }
  const plan = PW.plan, f = iapPlans()[plan]; if (!f) return; const trial = iapTrialDays(plan);
  if (pwOver()) return;
  if (cloud.status === 'loading' && Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k))) { toast('Your account is still loading. Try again in a moment.', 4000); return; } // signed in, and it may have Premium already
  if (iapMock() && !(await ask(`Test purchase: FU£L Premium, ${plan}. ${trial ? `${trial} days free, then ${f.price} a ${f.per}.` : `${f.price} a ${f.per}.`} Nothing is charged in a test build.`, trial ? 'Start trial' : 'Subscribe'))) return;
  if (pwOver()) return;
  PW.busy = true; PW.note = null; renderPaywall();
  iapBuy(plan).then((r) => iapDone(r, null, 'The purchase did not go through.'));
}
// The pill in the top bar (the iPhone app): "Premium" with a lock for the free version, the days left during the trial, nothing once paid.
function premiumPill() {
  const s = storePremium();
  if (s?.trial) { const left = Math.max(0, Math.ceil((Date.parse(s.until) - Date.now()) / 86400000)); return `<button class="trialpill ${left <= 2 ? 'soon' : ''}" data-action="premium-info">Trial · ${left} day${left === 1 ? '' : 's'} left</button>`; }
  return premium() ? '' : `<button class="trialpill pill-pro" data-action="paywall" data-why="pill">${ic('lock', 13)}Premium</button>`;
}
// After any sign-in: say which code this account came with (once), make three mates' unlock permanent, count the step.
async function afterSignIn() {
  const uid = cloud.user?.id; if (!uid) return;
  S.refSent ||= {};
  if (!S.refSent[uid]) { const a = attribution(); try { await setReferral(a.code, a.src, anonId()); S.refSent[uid] = true; save(); } catch {} }
  if (S.mate?.unlocked && !hasAccess()) { try { const r = await claimMates(S.mate.code, S.mate.secret); if (r?.ok) toast('Free for life: your 3 mates did it.'); } catch {} }
  track('account');
}
// How many mates have planned a week with this phone's code (asked at most every 10 minutes unless forced).
let matesAsked = 0;
async function refreshMates(force = false) {
  if (!S.mate?.code || (!force && Date.now() - matesAsked < 600000)) return;
  matesAsked = Date.now();
  try {
    const st = await mateStatus(); if (!st) return;
    const was = !!S.mate.unlocked; S.mate.planned = st.planned; S.mate.unlocked = !!st.unlocked; saveHere();
    if (st.unlocked && !was) { toast('3 mates planned their week. FU£L is yours for life.', 3500); if (cloud.user) afterSignIn(); }
    gateScreen(); refreshTrialPill();
    document.querySelectorAll('.matescard').forEach((c) => { const d = document.createElement('div'); d.innerHTML = matesHtml(c.classList.contains('gcard')); c.replaceWith(d.firstElementChild); });
  } catch {}
}
const shareBase = () => 'https://thefuelapp.github.io/';
async function shareMates() {
  let m; try { m = await mateCode(); } catch { toast('Can’t make your link right now. Try again in a minute.'); return; }
  S.mate = { ...(S.mate || {}), ...m }; save();
  const url = `${shareBase()}?c=${m.code}`;
  const text = `I plan my week of food with FU£L: high-protein meals, the cheapest shop, all cooked on Sunday. Your first week's free. If you plan a week with my link and make an account, it helps me get it free:`;
  const ns = await nativeShare({ title: 'FU£L', text, url }); if (ns) { if (ns === 'shared') track('shared'); return; }
  try { if (navigator.share) { await navigator.share({ title: 'FU£L', text, url }); track('shared'); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Link copied. Paste it to your mates.'); track('shared'); } catch { showText('Send this to your mates', `${text} ${url}`); }
}
// What the chosen (or cheapest) shop comes to at the till right now, worked out the way the Shop tab does it (things that shop doesn't sell
// are priced at the cheapest other shop). Pantry shows it live, so ticking something visibly takes it off the bill.
let cookView = null; // Cook: the recipe whose page is open (this visit only)
const cookGot = new Set(); // Cook: ingredients ticked off while getting things out (this visit only)
let setSheet = null; // Settings: which sheet is open, so a change inside it can redraw it
const justAdded = new Set(); // meals ticked under "More meals" this visit: they stay in that section (under your thumb) until you close it, then join your list
let planMore = false; // Plan's "More meals" section (recipes not in your list yet), opened from the picker so nobody is sent off to Recipes and stranded
let planAdd = null; // Plan page: true = Add meals view, false = Your week view, null = decide from the week. Never saved.
let cup = { week: null, ids: new Set(), costs: {}, base: null };
let cupOpen = false; // v88 Shop: the basics card opened into its tick-what-you-own list (this visit) // Shop's cupboard check this visit: what was tapped (so it can be untapped) and the bill when the card first showed
let pantryBase = null; // the bill when Pantry was opened, so the bar can say how much this visit has taken off
function pantryPriceHtml(w) {
  const now = tillNow(w); if (!now) return '';
  if (!pantryBase || pantryBase.week !== S.activeWeek || pantryBase.shop !== now.shop) pantryBase = { week: S.activeWeek, shop: now.shop, total: now.total };
  const off = P.round2(pantryBase.total - now.total);
  return `<span>${weekLabel(S.activeWeek)}'s shop at ${P.SHOP_NAMES[now.shop]}</span><b>${P.gbp(now.total)}</b>${off > 0.004 ? `<i>${P.gbp(off)} off</i>` : ''}`;
}
function refreshPantryPrice() { const el = document.getElementById('pantryprice'); if (el) el.innerHTML = pantryPriceHtml(W()); }
// Pantry = your cupboard. FIRST what this week's plan needs (so nothing shows up that you can't place, like tuna with no tuna meal), THEN everything
// else your recipes use, folded away. Ticks still live in w.pantry, so the shop list and the price bar work exactly as before.
let pantryCtx = { need: {}, cost: {} }; // what this week's plan needs, and roughly what each line costs at the current shop
const useByOpen = new Set(); // rows whose optional use-by box was opened this visit
const useByChip = (id) => { const d = (S.useBy || {})[id]; const l = d ? P.useByLabel(d, todayISO()) : ''; return l ? `<span class="badge ${l === 'Past its date' ? 'bad' : 'warn'} datechip">${l}</span>` : ''; };
function pantryRow(it) {
  const w = W(); const v = w.pantry[it.id]; const on = v === true || typeof v === 'number'; const up = !!(w.useUp || {})[it.id];
  const need = pantryCtx.need[it.id], cost = pantryCtx.cost[it.id], date = (S.useBy || {})[it.id] || '';
  const sub = need > 0 ? `<span class="sub need">${on ? 'Needed' : 'To buy'}: ${P.fmtQty(it.unit === 'each' ? Math.ceil(need - 0.01) : need < 10 ? P.round1(need) : Math.round(need), it.unit)}${cost ? ` · ${on ? 'saves' : 'ticking saves'} about ${P.gbp(cost)}` : ''}</span>` : ((it.packs || []).length ? '' : '<span class="sub">no price on file</span>');
  const dateBox = on && perishable(it) ? (date || useByOpen.has(it.id) ? `<label class="useby">Use by <input type="date" data-useby="${it.id}" value="${esc(date)}"></label>` : `<button class="chip small useup" data-action="useby-add" data-id="${it.id}">+ Use-by date</button>`) : '';
  const upChip = `<button class="chip small useup ${up ? 'on' : ''}" data-action="useup" data-id="${it.id}" title="Plan meals that use this up">${up ? 'Using up' : 'Use up'}</button>`;
  // Staples only get the Use up chip, so it stays on the first line; everything else gets a second line (chip, amount, optional date) only while ticked.
  return `<div class="check prow" data-prow="${it.id}"><input type="checkbox" data-pantry="${it.id}" ${on ? 'checked' : ''}><span class="grow">${esc(it.name)}<span class="datechip-slot">${useByChip(it.id)}</span>${sub}${up ? '<span class="sub upnote">using it up this week</span>' : ''}</span>${on && it.staple ? upChip : ''}${on && !it.staple ? `<div class="have">${upChip}<input class="qty" type="number" inputmode="decimal" step="any" placeholder="plenty" data-pantry-qty="${it.id}" value="${typeof v === 'number' ? v : ''}"><span class="small muted">${it.unit === 'each' ? '' : it.unit}</span>${dateBox}</div>` : ''}</div>`;
}
function refreshPantryCount() { const c = document.getElementById('pantry-week-count'); if (c) { const all = document.querySelectorAll('.pweek input[data-pantry]'); c.textContent = `${[...all].filter((i) => i.checked).length} of ${all.length} ticked`; } }
function renderPantry() {
  const w = W(); w.useUp ||= {};
  const t = shopTotals(w, { all: true }); const needsAll = t.needsAll; // the shared totals helper, priced as if the cupboard were empty: what each line would cost
  const away = (t.chosen?.notSold || []).map((m) => [m.id, t.cheapestElsewhere(m.id, t.chosen.shop)]).filter((x) => x[1] > 0); // things this shop does not sell are in THE price at the cheapest other shop, so ticking them saves that
  pantryCtx = { need: needsAll, cost: Object.fromEntries([...(t.chosen?.lines || []).map((l) => [l.id, l.cost]), ...away]), away: new Set(away.map((x) => x[0])) };
  const mine = pantryIds(w); for (const id of Object.keys(needsAll)) mine.add(id);
  const options = new Set(ING().flatMap((i) => i.choices || [])); // the actual fruits, not the "your pick" line
  const listed = ING().filter((it) => mine.has(it.id) && (!it.hidden || options.has(it.id)) && !(it.choices || []).length);
  const q = (S.pantrySearch || '').toLowerCase();
  const hit = (it) => !q || it.name.toLowerCase().includes(q) || String(it.aka || '').toLowerCase().includes(q);
  const order = ['protein', 'dairy', 'carb', 'veg', 'fruit', 'tin', 'sauce', 'spice', 'cupboard'];
  const LABEL = { protein: 'Meat, fish & protein', dairy: 'Dairy & eggs', carb: 'Carbs & bread', veg: 'Veg & herbs', fruit: 'Fruit', tin: 'Tins & jars', sauce: 'Sauces & condiments', spice: 'Spices & seasoning', cupboard: 'Cupboard' };
  const byCat = (a, b) => order.indexOf(a.category) - order.indexOf(b.category);
  const wk = listed.filter((it) => needsAll[it.id] > 0).sort(byCat), rest = listed.filter((it) => !(needsAll[it.id] > 0));
  const wkHit = wk.filter(hit), wkTicked = wk.filter((it) => w.pantry[it.id] !== undefined).length;
  const sec = (title, items) => (items.length ? `<h4 class="psub">${title}</h4>${items.map(pantryRow).join('')}` : '');
  const label = weekLabel(S.activeWeek).toLowerCase(), whose = S.activeWeek === S.nextMon ? `next week's` : `this week's`;
  const weekHtml = !wk.length ? `<div class="card pweek"><p class="small muted" style="margin:0">Nothing planned for ${label} yet. Pick your meals and what they need shows up here, ready to tick off.</p><button class="btn small" style="margin-top:10px" data-action="go-tab" data-to="plan">Pick my meals</button></div>`
    : wkHit.length ? `<div class="card pweek">${sec('Fresh, chilled and tins', wkHit.filter((it) => !it.staple))}${sec('Cupboard basics: oil, spices, rice and the like', wkHit.filter((it) => it.staple))}</div>` : '';
  const groups = {}; for (const it of rest) (groups[it.category] ||= []).push(it);
  const groupsHtml = order.filter((g) => groups[g]).map((g) => {
    const items = groups[g].filter(hit); if (!items.length) return '';
    const ticked = groups[g].filter((it) => w.pantry[it.id] !== undefined).length;
    return `<details class="pantry-group" ${q || ticked ? 'open' : ''}><summary><h2>${LABEL[g] || g}</h2><span class="small muted">${ticked ? `${ticked} ticked · ` : ''}${groups[g].length}</span></summary><div class="card">${items.map(pantryRow).join('')}</div></details>`;
  }).join('');
  const restTicked = rest.filter((it) => w.pantry[it.id] !== undefined).length;
  const restHtml = rest.length && (!q || groupsHtml) ? `<details class="pantry-rest" ${q || S.pantryRestOpen ? 'open' : ''}><summary><span><b>The rest of your cupboard</b><small>Things your other recipes use. None of it is needed ${label}, so none of it is on the shop list.</small><small class="cnt">${rest.length} things${restTicked ? ` · ${restTicked} ticked` : ''}</small></span></summary>${groupsHtml}</details>` : '';
  const none = q && !wkHit.length && !groupsHtml ? `<p class="muted">Nothing called "${esc(S.pantrySearch)}" in your cupboard.</p>` : '';
  return `<div class="navbar"><button class="navback" data-action="screen-back">${ic('left', 18)}Back</button></div><h1>Pantry</h1>${stepLine(0, `<strong>Your cupboard.</strong> Tick what you have; it comes off the shop list.`)}${weekSwitch()}${tipCard('pantry')}<div id="useby-banner">${useByInner('pantry')}</div><div class="pantryprice" id="pantryprice">${pantryPriceHtml(w)}</div>
  <div class="row" style="margin-bottom:12px"><input class="search grow" placeholder="Search the cupboard" value="${esc(S.pantrySearch || '')}" data-pantry-search maxlength="60" inputmode="search" enterkeyhint="search" autocapitalize="none" autocorrect="off" spellcheck="false"><button class="btn ghost" data-action="clear-pantry">Untick all</button></div>
  <h2 class="pweekhead">On ${whose} shopping list${wk.length ? ` <span class="muted" id="pantry-week-count">${wkTicked} of ${wk.length} ticked</span>` : ''}</h2>${wk.length ? `<p class="small muted" style="margin:-4px 0 8px">Only what your planned meals need. Got it already? Tick it.</p>` : ''}${weekHtml}${restHtml}${none}
  <div class="card nextcard"><b>Ticked what you have?</b><p class="small muted">Your shop list and its price are already up to date.</p><button class="btn block" data-action="go-tab" data-to="shop">Back to Shop</button></div>`;
}

// ---------- Settings: its own screen, opened from the gear on any tab ----------
// Settings → Money: what the shops have cost, from the weeks marked done (plus this week's planned total until it is).
function moneyCard() {
  const log = Object.entries(S.spendLog || {}).sort(([a], [b]) => a.localeCompare(b));
  const cur = S.weeks[S.thisMon]; let planned = null;
  if (cur && !cur.done && Object.keys(cur.portions || {}).length) { const c = shopTotals(cur).chosen; if (c && c.lines.length) planned = { shop: c.shop, total: c.comparable }; }
  if (!log.length && !planned) return `<p class="small muted">Nothing tracked yet. When every line of a week's shop is ticked, its total lands here.</p>`;
  const totals = log.map(([, v]) => v.total); const avg = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;
  const over = (v) => (v.weekly ?? v.total) > (v.budget || S.settings.budget) + 0.004; // the budget is for the week's food, as on Home and Shop: the cupboard basics are in the total but not judged
  const under = log.filter(([, v]) => !over(v)).length;
  const best = totals.length ? Math.min(...totals) : 0, worst = totals.length ? Math.max(...totals) : 0;
  const stats = totals.length ? `<div class="stat-grid"><div class="stat"><b>${P.gbp(avg)}</b><span>average a week</span></div><div class="stat"><b>${P.gbp(totals.reduce((a, b) => a + b, 0))}</b><span>spent over ${totals.length} week${totals.length > 1 ? 's' : ''}</span></div><div class="stat"><b>${under}<span>/${totals.length}</span></b><span>weeks on budget</span></div></div>
    <p class="small muted" style="margin-top:8px">Cheapest week ${P.gbp(best)}, dearest ${P.gbp(worst)}. Budget ${P.gbp(S.settings.budget)} a week, for food and not the cupboard basics.</p>` : '';
  const rows = [...log].reverse().slice(0, 8).map(([k, v]) => `<div class="line"><span class="grow"><span class="name">Week of ${fmtDate(k)}</span><span class="sub">${P.SHOP_NAMES[v.shop] || v.shop}${v.date ? ` · shopped ${fmtDate(v.date)}` : ''}</span></span><span class="cost ${over(v) ? 'over' : ''}">${P.gbp(v.total)}</span></div>`).join('');
  const plannedRow = planned ? `<div class="line"><span class="grow"><span class="name">This week, planned</span><span class="sub">${P.SHOP_NAMES[planned.shop]} · tick off the whole shop to log it</span></span><span class="cost muted">${P.gbp(planned.total)}</span></div>` : '';
  return `${stats}${plannedRow}${rows}`;
}
const MILKS = [['milk', 'Dairy (semi-skimmed)'], ['oat_milk', 'Oat'], ['almond_milk', 'Almond'], ['soya_milk', 'Soya']];
// v101 Settings: grouped rows like the phone's own Settings. A row shows the value; tapping it opens a sheet from the bottom to change it.
function renderSettings() {
  const st = S.settings; const wt = weightTrend(S.weights); const open = (k) => `data-action="set-sheet" data-sheet="${k}"`;
  const sub = tiered() ? storePremium() : null;
  const access = !cloud.enabled ? '' : tiered() ? (sub ? (sub.trial ? `Premium · free trial until ${dayName(new Date(sub.until))}` : `Premium · ${sub.renews ? 'renews' : 'ends'} ${dayName(new Date(sub.until))}`) : premium() ? (paidUntil(cloud) ? `Premium · until ${dayName(paidUntil(cloud))}` : cloud.planExpires ? 'Premium' : 'Premium · yours for life') : 'Free version') : paidUp() ? (onCardTrial(cloud) ? `Free week${paidUntil(cloud) ? ` until ${dayName(paidUntil(cloud))}, then your plan starts` : ''}` : paidUntil(cloud) ? `Premium until ${dayName(paidUntil(cloud))}` : cloud.planExpires ? 'Premium' : 'Yours for life') : matesUnlocked() ? 'Free for life: 3 mates planned a week' : cardWeek() ? 'Planning is free' : !trialEnd() ? `Free ${S.trial?.days === 14 ? 'fortnight' : 'week'} · starts when you plan a week` : trialLeft() ? `Free week, day ${trialDay()} of ${trialTotalDays()} · free until ${dayName(trialEnd())}` : 'Free week over';
  const webSub = () => paidUp() && cloud.plan === 'premium'; // a subscription, wherever it was bought
  const canBuy = cloud.enabled && !paidUp() && !matesUnlocked();
  const prof = (av, name, sub) => `<div class="gr prof"><span class="avatar">${av}</span><span class="gr-l">${name}${sub ? `<small>${sub}</small>` : ''}${onTrial() && trialEnd() ? trialSegs() : ''}</span></div>`;
  const account = !cloud.enabled ? prof(ic('user', 22), 'This phone only', 'Everything is saved here.')
    : (cloud.status === 'error' ? `<div class="bad-box" style="margin:10px 14px">Cloud problem: ${esc((cloud.error || 'unknown').replace(/\.$/, ''))}. The app keeps working on this phone.</div>` : '')
      + (!cloud.user ? prof(ic('user', 22), 'Your plan lives on this phone', access) + gr('Save to an account', '', 'data-action="account" data-mode="signup"') + gr('Sign in', '', 'data-action="account" data-mode="signin"')
        : prof(esc((cloud.user.email || '?')[0].toUpperCase()), esc(cloud.user.email), `${access}${cloud.lastSync ? ` · synced ${new Date(cloud.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`) + (paidUp() || codesHidden() ? '' : gr('Have a code?', '', 'data-action="code-sheet"')) + gr('Sign out', '', 'data-action="signout"', { plain: true }) + (HARD_OK || isNative() ? gr('Delete my account', '', 'data-action="delete-account"', { plain: true, cls: 'warnrow' }) : ''))
      + (tiered() ? (sub ? gr('Your subscription', sub.trial ? 'Free trial' : sub.product === PRODUCTS().monthly ? 'Monthly' : 'Yearly', open('premium')) : premium() ? '' : gr('FU£L Premium', iapTrialDays('yearly') ? `${iapTrialDays('yearly')} days free` : 'See plans', 'data-action="paywall" data-why="settings"', { cls: 'accent', sub: 'Every shop compared, plan ahead, swaps, every recipe' }) + gr('Restore purchases', '', 'data-action="iap-restore"', { plain: true }))
        : webSub() ? gr('Manage or cancel', '', 'data-action="web-manage"') : canBuy && canSell() ? gr('FU£L Premium', offerNow().trial ? '7 days free' : `${esc(webPlans().yearly?.perMonth || '')}/month`, 'data-action="buy-open"', { cls: 'accent', sub: `Billed ${esc(webPlans().yearly?.price || '')}/year, or ${esc(webPlans().monthly?.price || '')} monthly` }) : '')
      + (canBuy && GROWTH_OK && !matesHidden() ? gr('Or free for life: bring 3 mates', `${Math.min(3, S.mate?.planned || 0)} of 3`, open('mates')) : '');
  const L = LOOKS[lookKey()]; const avoidN = st.avoid.length + (st.avoidText || []).length - idleWords().length;
  const log = Object.values(S.spendLog || {}); const avg = log.length ? log.reduce((t, v) => t + v.total, 0) / log.length : 0;
  return `<div class="navbar"><button class="navback" data-action="settings-back">${ic('left', 18)}Back</button></div><h1>Settings</h1>
  ${gl('', account)}
  ${gl('You', gr('Bodyweight', `${st.weight} kg`, open('weight')) + gr('Cooking for', peopleWord(people()), open('people')) + gr('Weekly food budget', `£${st.budget}`, open('budget')) + gr('Goal', GOAL_NAMES[st.goal] || '', open('goal')), `Change your weight or goal and FU£L offers targets to match.${S.loan ? ` £${S.loan.perWeek} a week from £${S.loan.left} till ${fmtDate(S.loan.until)}. <a href="#" data-action="loan-clear">Forget this</a>` : ''}`)}
  ${gl('Daily targets', gr('Calories', `${(st.kcalTarget || 0).toLocaleString()} kcal${lockMark()}`, open('targets') + lockAttr('macros')) + gr('Protein', `${st.proteinTarget}g${lockMark()}`, open('targets') + lockAttr('macros')) + gr(P.energyFor(st) ? 'Work them out again' : 'Work them out for me', '', 'data-action="calc-start"'), `Protein sizes the meat, fish and eggs. Calories size the rice, pasta and bread.${P.energyFor(st) ? ` Your maintenance is about ${P.energyFor(st).maintenance.toLocaleString()} kcal a day.` : ''}`)}
  ${gl('Look', gr('Colours', `<i class="lchip mini" style="background:rgb(${L.pg})"><i style="background:${L.p}"></i><i style="background:${L.ac}"></i></i>${L.name}`, open('look')))}
  ${gl('Food', gr('Food you like', M.likesOf(st).length > 2 ? `${M.likesOf(st).length} picked` : M.likesOf(st).map((k) => M.LIKES[k].label).join(', ') || 'No favourites', open('likes')) + gr('Things you do not eat', avoidN ? `${avoidN} hidden` : 'None', open('avoid')) + gr('Allergens', (st.allergens || []).length > 2 ? `${st.allergens.length} chosen` : (st.allergens || []).map((a) => M.ALLERGENS[a]).join(', ') || 'None', open('allergens')) + gr('My kitchen', !st.kit ? 'Everything' : st.kit.length > 2 ? `${st.kit.length} of ${M.KIT.length}` : st.kit.map((k) => M.KIT_NAMES[k]).join(', ') || 'No cooking', open('kit')) + gr('Milk', (MILKS.find(([k]) => k === (st.milk || 'milk')) || MILKS[0])[1], open('milk')) + (isLocked() && !st.preferThigh ? gr('Thigh fillets instead of breast', lockMark(), 'data-action="paywall" data-why="swaps"', { sub: 'Swaps every breast line.' }) : gsw('Thigh fillets instead of breast', 'preferThigh', !!st.preferThigh, 'Swaps every breast line. Breast is cheaper per kilo right now.')) + (isLocked() ? gr('Your supermarket', S.settings.myShop ? P.SHOP_NAMES[S.settings.myShop] : 'Not picked yet', open('myshop')) : ''))}
  ${gl('Weigh-ins', gr('Add a weigh-in', isLocked() ? lockMark() : wt ? `${wt.latest} kg · ${fmtDate(wt.points[wt.points.length - 1].date)}` : 'None yet', 'data-action="weigh-add"' + lockAttr('progress')) + (isLocked() ? gr('Suggest target changes', lockMark(), 'data-action="paywall" data-why="progress"') : gsw('Suggest target changes', 'adjustTargets', st.adjustTargets !== false, 'Offers +200 or −200 kcal from your weigh-ins. Never automatic.')))}
  ${gl('Money', gr('Spending by week', isLocked() ? lockMark() : avg ? `${P.gbp(avg)} average` : 'Nothing logged yet', open('money') + lockAttr('progress')) + gr('Saved, estimated', isLocked() ? lockMark() : savedNow().saved >= 1 ? `£${Math.floor(savedNow().saved)}` : 'After a check-in', open('saved') + lockAttr('progress')))}
  ${gl('App', (isStandalone() ? '' : gr('Put FU£L on your home screen', '', open('install'))) + (isNative() ? gsw('Shop and cook reminders', 'remind', !!st.remind, remindMuted ? 'These cannot appear: notifications are off for FU£L in your iPhone Settings. Turn them on there and the reminders carry on.' : 'The evening before your cook day, and that morning.') : '') + (cloud.enabled ? gsw('Count my visits, anonymously', 'countSteps', st.countSteps !== false, 'Which steps people get stuck on. A random number for this phone, never your name, email or plan.') : '') + gr('Show the intro again', '', 'data-action="intro"', { plain: true }) + gr('Show the tips again', '', 'data-action="tips-again"', { plain: true }) + gr('Copy a backup', '', 'data-action="export"', { plain: true }) + gr('Paste a backup', '', 'data-action="import"', { plain: true }))}
  ${LOCK.on() && LOCK.signedIn() ? gl('Lock-In', gr('Blocked users', '', 'data-action="lk-blocked"')) : ''}
  ${gl('About', gr('What is new', APP_VERSION, open('whatsnew')) + grLink('Help and contact', 'support.html') + (LOCK.on() ? grLink('Community guidelines', 'community-guidelines.html') : '') + grLink('Terms', 'terms.html') + grLink('Privacy', 'privacy.html') + grLink('Photo credits', 'credits.html'))}
  ${gl('', `<button class="gr danger" data-action="${cloud.user ? 'signout" data-why="reset' : 'reset'}"><span class="gr-l">Reset everything</span></button>`)}
  ${iapMock() ? gl('Test build only', gr('Pretend shop', sub ? `${sub.trial ? 'Trial' : 'Paid'} · ${sub.renews ? 'renews' : 'ends'} ${dayName(new Date(sub.until))}` : 'Nothing bought', '', { plain: true }) + gr('Stop it renewing', '', 'data-action="mock-act" data-kind="cancel"', { plain: true }) + gr('Skip to the end of the period', '', 'data-action="mock-act" data-kind="end"', { plain: true }) + gr('Forget test purchases (a new Apple ID)', '', 'data-action="mock-act" data-kind="reset"', { plain: true }), 'Simulator debug builds only. Nothing here is charged.') : ''}
  <p class="gl-foot" style="text-align:center;margin-top:18px">${esc(CONFIG.APP_NAME)} ${APP_VERSION} · prices checked ${dateRange(DATA.priceDates || [])}</p>
  ${new URLSearchParams(location.search).has('debug') ? `<p class="small muted screenfacts" style="text-align:center;font-size:12px;opacity:.7;margin-top:-6px">${esc(screenFacts())}</p>` : ''}`;
}
// What each Settings row opens. One function so a change made inside a sheet can redraw it in place.
function settingsSheet(kind) {
  const st = S.settings; const done = `<button class="btn block" data-action="close-sheet" style="margin-top:16px">Done</button>`;
  const opts = (key, list, cur) => `<div class="gl">${list.map(([k, l]) => `<button class="gr opt ${cur === k ? 'on' : ''}" data-action="set-pick" data-key="${key}" data-val="${k}"><span class="gr-l">${l}</span>${cur === k ? ic('check', 18) : ''}</button>`).join('')}</div>`;
  const num = (key, title, note, unit, val, attrs) => `<h3>${title}</h3><p class="small muted" style="margin:0 0 12px">${note}</p><form id="set-num" data-key="${key}"><div class="numfield"><input class="big" name="v" type="number" ${attrs} value="${val}" enterkeyhint="done" autocomplete="off" required><span>${unit}</span></div><button class="btn block" type="submit" style="margin-top:14px">Save</button></form>`;
  if (kind === 'weight') return num('weight', 'Bodyweight', 'We offer new calorie and protein targets to match.', 'kg', st.weight, 'inputmode="decimal" step="0.1" min="30" max="200"');
  if (kind === 'budget') return num('budget', 'Weekly food budget', people() > 1 ? `What you want to spend on food in a week, for ${allOfYou()}.` : 'What you want to spend on food in a week.', '£ a week', st.budget, 'inputmode="numeric" step="1" min="10" max="300"');
  if (kind === 'goal') return `<h3>Your goal</h3><p class="small muted" style="margin:0 0 12px">We offer new targets to match.</p>${opts('goal', Object.entries(GOAL_NAMES), st.goal)}`;
  if (kind === 'milk') return `<h3>Milk</h3><p class="small muted" style="margin:0 0 12px">Every recipe and shop line switches.</p>${opts('milk', MILKS, st.milk || 'milk')}`;
  if (kind === 'targets') return `<h3>Daily targets</h3><p class="small muted" style="margin:0 0 14px">Protein sizes the meat, fish and eggs; calories size the rice, pasta and bread. Never more than 1.5× a recipe.</p>
    <label class="field">Calories <b data-val="kcalTarget">${(st.kcalTarget || 0).toLocaleString()}</b> kcal a day<input class="range" type="range" min="1200" max="4500" step="50" data-setting="kcalTarget" value="${st.kcalTarget || 2500}"></label>
    <label class="field">Protein <b data-val="proteinTarget">${st.proteinTarget}g</b> a day<input class="range" type="range" min="80" max="260" step="5" data-setting="proteinTarget" value="${st.proteinTarget}"></label>
    <div id="macro-preview">${macroPreview(st.kcalTarget, st.proteinTarget)}</div>
    <button class="btn ghost block" data-action="suggest-targets" style="margin-top:12px">${P.energyFor(st) ? 'Reset to my calculated targets' : 'Reset to match my weight and goal'}</button>${done}`;
  if (kind === 'look') return `<h3>Colours</h3><p class="small muted" style="margin:0 0 12px">Tap one. It changes straight away.</p><div class="looks">${Object.entries(LOOKS).map(([k, L]) => `<button class="look ${lookKey() === k ? 'on' : ''}" data-action="look" data-look="${k}" aria-pressed="${lookKey() === k}"${k !== lookKey() && k !== DEFAULT_LOOK ? lockAttr('looks') : ''}><span class="lchip" style="background:rgb(${L.pg})"><i style="background:${L.p}"></i><i style="background:${L.ac}"></i></span><b>${L.name}</b>${lookKey() === k ? ic('check', 16) : k !== DEFAULT_LOOK ? lockMark() : ''}</button>`).join('')}</div>${done}`;
  if (kind === 'avoid') return `<h3>Things you do not eat</h3><p class="small muted" style="margin:0 0 12px">Hidden from every list.</p><div class="chip-row">${Object.entries(AVOID).map(([k, v]) => `<button class="chip ${st.avoid.includes(k) ? 'on' : ''}" data-action="avoid" data-id="${k}">${v.label}</button>`).join('')}</div>
    <div class="row" style="margin-top:12px;gap:8px"><input class="grow" id="settings-avoid-text" maxlength="40" placeholder="Anything else, e.g. mushrooms" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done"><button class="btn small" data-action="settings-avoid-add">Add</button></div>${avoidTextChips('settings-avoid-rm')}${clashNote()}${done}`;
  if (kind === 'people') return `<h3>Cooking for</h3><p class="small muted" style="margin:0 0 12px">The shopping list, the cooking amounts and the cost are for this many. Your calories and protein stay yours, and everyone gets your portion size.</p><div class="gl">${PEOPLE.map((n) => `<button class="gr opt ${people() === n ? 'on' : ''}" data-action="people" data-n="${n}" aria-pressed="${people() === n}"><span class="gr-l">${peopleWord(n)}</span>${people() === n ? ic('check', 18) : ''}</button>`).join('')}</div><p class="gl-foot">Your weekly budget is for everyone: <b>£${st.budget}</b>${people() > 1 ? `, about £${Math.round(st.budget / people())} each` : ''}. ${S.loan ? 'It comes from the money you have left, so it stays the same.' : 'It moves with the number of people.'}</p>${done}`;
  if (kind === 'likes') return `<h3>Food you like</h3><p class="small muted" style="margin:0 0 12px">The next week Fuel plans leans towards these. What you do not eat, your budget and your protein still come first.</p>${likeTiles('like')}${done}`;
  if (kind === 'kit') { const kit = M.kitOf(st); return `<h3>My kitchen</h3><p class="small muted" style="margin:0 0 12px">Untick what you do not have. Meals that need it are left out of plans and ideas.</p><div class="gl">${M.KIT.map((k) => `<button class="gr opt ${kit.includes(k) ? 'on' : ''}" data-action="kit" data-id="${k}" aria-pressed="${kit.includes(k)}"><span class="gr-l">${M.KIT_NAMES[k]}</span>${kit.includes(k) ? ic('check', 18) : ''}</button>`).join('')}</div><p class="gl-foot">${RAW().filter((r) => !isAvoided(r) && canCook(r)).length} meals and snacks fit this kitchen.</p>${done}`; }
  if (kind === 'allergens') { const on = st.allergens || [];
    return `<h3>Allergens</h3><p class="labelnote"><b>Always check labels.</b> We only know the obvious ones, brands differ, and many ingredients have not been checked (stock cubes, gravy, curry paste, sauces in jars, rice cakes and more). A meal we show may still contain an allergen.</p><p class="small muted" style="margin:0 0 4px">Meals we know contain these are left out of plans and ideas.</p>${DATA.allergens ? '' : '<div class="bad-box">The allergen list did not load, so nothing is being left out. Open the app again with a signal.</div>'}<div class="chip-row">${Object.entries(M.ALLERGENS).map(([k, l]) => `<button class="chip ${on.includes(k) ? 'on' : ''}" aria-pressed="${on.includes(k)}" data-action="allergen" data-id="${k}">${l}</button>`).join('')}</div>${clashNote()}${done}`; }
  if (kind === 'streak') { const k = streakNow(); return `<h3>${k.weeks ? `${weeksTxt(k.weeks)}${k.weeks > 1 ? ' in a row' : ' done'}` : 'Weeks in a row'}</h3><p class="small muted" style="margin:0 0 12px">A week counts when you plan ${M.STREAK_MEALS} or more meals and do its Sunday check-in. Miss one and the count starts again. Your best stays.</p><div class="hrows"><div><span>Your best</span><b>${weeksTxt(k.best)}</b></div></div>${k.due ? '<p class="small">Last week still needs its check-in to keep this going.</p>' : ''}${done}`; }
  if (kind === 'saved') { const v = savedNow(), vs = st.savedVs === 'takeaway' ? 'takeaway' : st.savedClubcard ? 'clubcard' : 'normal';
    const row = (k, l, val) => `<button class="gr opt ${vs === k ? 'on' : ''}" data-action="saved-vs" data-v="${k}" aria-pressed="${vs === k}"><span class="gr-l">${l}</span><span class="gr-v">${val}</span>${vs === k ? ic('check', 18) : ''}</button>`;
    return `<h3>Saved, estimated</h3>${v.weeks ? `<p class="lit savedlit"><b>${P.gbp(v.saved)}</b> less than ${benchTxt()} each time.</p><p class="small muted" style="margin:0 0 12px">${v.meals} meals eaten over ${weeksTxt(v.weeks)}, on ${P.gbp(v.spent)} of food.</p>` : '<p class="small muted" style="margin:0 0 12px">Starts after your first Sunday check-in.</p>'}<span class="lbl">Compare each meal with</span><div class="gl" style="margin-top:8px">${row('normal', 'A meal deal', P.gbp(M.MEAL_DEAL.normal))}${row('clubcard', 'A meal deal with Clubcard', P.gbp(M.MEAL_DEAL.clubcard))}${row('takeaway', 'A takeaway', st.takeawayPrice ? P.gbp(st.takeawayPrice) : 'Your price')}</div>${st.takeawayPrice ? '<button class="btn ghost small" data-action="takeaway-price" style="margin-top:10px">Change the takeaway price</button>' : ''}<p class="gl-foot">An estimate: meals you ate × that price, less what the food cost (your till total, or the list price). A week that cost more counts as £0. Tesco meal deal prices as reported by Which?. The takeaway price is your own figure.</p>${done}`; }
  if (kind === 'money') return `<h3>Spending by week</h3>${moneyCard()}${done}`;
  if (kind === 'install') return `${installCard(true)}${done}`;
  if (kind === 'mates') return `${matesHtml(false)}${done}`;
  if (kind === 'myshop') return `<h3>Your supermarket</h3><p class="small muted" style="margin:0 0 12px">Your list is priced for this one. Premium compares them all.</p><div class="gl">${P.SHOPS.map((k) => `<button class="gr opt ${S.settings.myShop === k ? 'on' : ''}" data-action="my-shop" data-shop="${k}"><span class="gr-l">${P.SHOP_NAMES[k]}</span>${S.settings.myShop === k ? ic('check', 18) : ''}</button>`).join('')}</div>${done}`;
  if (kind === 'premium') { const s = storePremium(); const f = iapPlans()[s?.product === PRODUCTS().monthly ? 'monthly' : 'yearly'];
    return `<h3>FU£L Premium</h3><p class="small muted" style="margin:0 0 12px">${!s ? 'Yours for life.' : s.trial ? `Free trial until ${dayName(new Date(s.until))}. ${s.renews ? `Then ${esc(f?.price || '')} a ${f?.per || 'year'}, unless you cancel before.` : 'It will not renew, so nothing is charged.'}` : `${s.product === PRODUCTS().monthly ? 'Monthly' : 'Yearly'}, ${s.renews ? `renews ${dayName(new Date(s.until))}` : `ends ${dayName(new Date(s.until))} and will not renew`}.`}</p>
    <div class="gl">${s ? gr('Manage or cancel', '', 'data-action="iap-manage"') : ''}${gr('Restore purchases', '', 'data-action="iap-restore"', { plain: true })}</div>${done}`; }
  if (kind === 'whatsnew') return `<h3>What is new</h3><div class="wnlist">${WHATS_NEW.map(([v, d, t]) => `<div><b>${v} · ${d}</b><p>${esc(t)}</p></div>`).join('')}</div>${done}`;
  return '';
}
function openSet(kind) { openSheet(settingsSheet(kind), () => { if (['settings', 'more'].includes(S.tab)) render(); }); setSheet = kind; if (kind === 'mates') refreshMates(); const f = document.querySelector('#sheet .numfield input'); if (f) { f.focus(); f.select?.(); } }
function refreshSet() { if (!setSheet || document.getElementById('sheet').hidden) return false; addAvoidText('settings-avoid-text'); const inner = document.getElementById('sheet-inner'), y = inner.scrollTop; inner.innerHTML = settingsSheet(setSheet); inner.scrollTop = y; return true; }

// ---------- sheet ----------
// ---------- Install: Chrome/Edge (Android, desktop) hand us a native install prompt; iPhone Safari can only Add to Home Screen ----------
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; const c = document.getElementById('install-card'); if (c) c.hidden = false; });
window.addEventListener('appinstalled', () => { installEvt = null; S.tips ||= {}; S.tips.install = true; save(); render(); toast('Fuel is on your home screen'); });
const isStandalone = () => isNative() || window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// One line that tells us, from a screenshot of Settings, how this phone really lays the app out (the iPhone tab bar was guessed at five times without it).
const screenFacts = () => { try { const p = document.createElement('div'); p.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)'; document.body.appendChild(p); const cs = getComputedStyle(p), t = Math.round(parseFloat(cs.paddingTop) || 0), b = Math.round(parseFloat(cs.paddingBottom) || 0); p.remove(); const c = document.documentElement.classList, r = document.getElementById('tabs').getBoundingClientRect(); return `screen ${screen.width}×${screen.height} · view ${innerWidth}×${innerHeight} · safe ${t}/${b} · tabs ${Math.round(r.top)} to ${Math.round(r.bottom)} · ${isStandalone() ? 'home-screen' : 'browser'}${c.contains('is-ios-app') ? (c.contains('ios-under') ? ' · under' : ' · default') : ''}${c.contains('ios-short') ? ' · short' : ''}`; } catch (e) { return ''; } };
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.MSStream;
function installCard(force = false) {
  if (isStandalone()) return '';
  if (!force && S.tips && S.tips.install) return '';
  if (installEvt || !isIOS()) return `<div class="card tipcard" id="install-card" ${installEvt || force ? '' : 'hidden'}><h3>Put Fuel on your phone</h3><p class="small">One tap, no app store. It opens full screen like any other app and works offline in the shop.</p><div class="row" style="gap:8px"><button class="btn small" data-action="install">Install Fuel</button>${force ? '' : '<button class="btn ghost small" data-action="tip-done" data-tip="install">Not now</button>'}</div></div>`;
  return `<div class="card tipcard" id="install-card"><h3>Put Fuel on your home screen</h3><p class="small">iPhone doesn't let websites install themselves, so it's two taps in Safari:</p><ol class="tips"><li>Tap the <b>Share</b> button (the square with the arrow, bottom of the screen).</li><li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol><p class="small muted">It then opens full screen, works offline in the shop and keeps you signed in.</p>${force ? '' : '<button class="btn ghost small" data-action="tip-done" data-tip="install">Not now</button>'}</div>`;
}
// Sign-in screen hint. iPhone keeps a home-screen app's sign-in separate from Safari's, so the icon goes on first;
// Instagram/TikTok/Facebook open links in their own browser, which has no Add to Home Screen at all.
const inAppBrowser = () => /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Snapchat|Line\//i.test(navigator.userAgent);
function gateInstallHint() {
  if (isStandalone()) return '';
  const steps = `<ol><li>Open this page in <b>Safari</b>.${inAppBrowser() ? ' You\'re inside another app right now: tap <b>···</b> at the top, then <b>Open in external browser</b>.' : ''}</li><li>Press <b>Share</b>.</li><li>Scroll down and press <b>Add to Home Screen</b>.</li><li>Press <b>Add</b>, then carry on in the app.</li></ol>`;
  if (inAppBrowser() && !isIOS()) return `<div class="gcard ginstall"><b>First, open this in Chrome</b><small>You're inside another app's browser, which can't install Fuel. Tap <b>···</b> at the top, then <b>Open in Chrome</b>.</small></div>`;
  if (!isIOS()) return '';
  return `<details class="gcard ginstall"><summary><b>On iPhone? Add FU£L to your home screen first</b></summary><small>FU£L isn't on the App Store yet, so it installs from Safari. Do it before you plan: the home-screen app keeps its own copy of your plan.</small>${steps}</details>`;
}
// In-app replacements for confirm/alert/prompt: iOS standalone web apps often don't show the built-in ones at all.
function ask(text, okLabel = 'Yes', danger = false, first = '') {
  return new Promise((resolve) => {
    openSheet(`<h3>${esc(text)}</h3>${first ? `<p>${esc(first)}</p>` : ''}<div class="row" style="margin-top:14px"><button class="btn ghost grow" data-dlg="0">Cancel</button><button class="btn grow ${danger ? 'danger' : ''}" data-dlg="1">${esc(okLabel)}</button></div>`);
    document.getElementById('sheet-inner').onclick = (e) => { const b = e.target.closest('[data-dlg]'); if (!b) return; document.getElementById('sheet-inner').onclick = null; closeSheet(); resolve(b.dataset.dlg === '1'); };
  });
}
function toast(text, ms = 2200) { showHint(text); clearTimeout(toast.t); toast.t = setTimeout(hideHint, ms); }
const GOAL_NAMES = { build: 'Build muscle', lean: 'Stay lean and strong', lose: 'Lose fat, keep muscle', eatwell: 'Just eat well' };
// The targets set the portion sizes (P.sizeFor), so new targets mean new portions. Settings is updated in place (no redraw: focus stays put when you tab from weight to budget).
// Returns true when the active week's portions really changed size (they do not on an empty week or at the 0.5× / 1.5× limits), so the toast never claims it wrongly.
function setTargets(kcal, prot) {
  const st = S.settings, w = W(), before = weekSizes(w, st.kcalTarget, st.proteinTarget); st.kcalTarget = kcal; st.proteinTarget = prot; bustCaches(); save();
  for (const [k, v] of [['kcalTarget', kcal], ['proteinTarget', prot]]) {
    const r = document.querySelector(`#view input[data-setting="${k}"]`); if (r) r.value = v;
    const b = document.querySelector(`#view [data-val="${k}"]`); if (b) b.textContent = k === 'kcalTarget' ? v.toLocaleString() : v + 'g';
  }
  const mp = document.getElementById('macro-preview'); if (mp) mp.innerHTML = macroPreview(kcal, prot);
  return weekSizes(w, kcal, prot) !== before;
}
// New targets are always offered, never just applied: one tap takes them, and the sheet says so when they would replace targets set by hand.
function offerTargets(t, why) {
  const st = S.settings;
  return new Promise((resolve) => {
    let yes = false; const inner = document.getElementById('sheet-inner');
    openSheet(`<h3>New targets?</h3><p class="small muted" style="margin:0 0 12px">${esc(why)}${t.byHand ? ' <b>You changed your targets yourself, and this replaces them.</b>' : ''}</p>
      <div class="pair"><div class="pc onp"><small>Calories a day</small><b>${t.kcal.toLocaleString()}</b><span>now ${(st.kcalTarget || 0).toLocaleString()}</span></div><div class="pc"><small>Protein a day</small><b>${t.prot}g</b><span>now ${st.proteinTarget}g</span></div></div>
      <p class="small muted" style="margin:0 0 14px">Portions and the shop list follow. A rule of thumb, not medical advice.</p><button class="btn block" data-dlg="1">Use the new targets</button><button class="btn ghost block" data-dlg="0" style="margin-top:8px">Keep mine</button>`, () => { inner.onclick = null; resolve(yes); });
    inner.onclick = (e) => { const b = e.target.closest('[data-dlg]'); if (!b) return; yes = b.dataset.dlg === '1'; closeSheet(); };
  });
}
function takeTargets(t) { const resized = setTargets(t.kcal, t.prot); toast(`Targets now ${t.kcal.toLocaleString()} kcal and ${t.prot}g protein a day.${resized ? ' Portions resized to match.' : ''}`, 3500); }
// Goal or bodyweight changed in Settings.
async function retarget(oldWeight, oldGoal) {
  const st = S.settings, t = P.retargetFor(st, oldWeight, oldGoal); if (!t) return;
  if (await offerTargets(t, oldGoal !== st.goal ? `To fit your goal: ${(GOAL_NAMES[st.goal] || '').toLowerCase()}.` : `Your weight went from ${oldWeight} kg to ${st.weight} kg.`)) takeTargets(t);
}
// A weigh-in (Home, Settings or the Sunday check-in) 1 kg or more from the weight the targets are based on. A no is remembered, so the same kilo is not asked about twice.
async function offerWeighIn(t) {
  if (await offerTargets(t, `You weighed ${t.weight} kg. Your targets were worked out at ${S.settings.weight} kg.`)) { S.settings.weight = t.weight; delete S.weightAsk; takeTargets(t); } else S.weightAsk = t.weight;
  save(); render();
}
function showText(title, txt) { openSheet(`<h3>${esc(title)}</h3><textarea class="field" style="width:100%;min-height:140px" readonly>${esc(txt)}</textarea><button class="btn block" data-action="close-sheet" style="margin-top:10px">Done</button>`); }
function askNumber(title, placeholder, unit = '') {
  return new Promise((resolve) => {
    openSheet(`<h3>${esc(title)}</h3><form id="ask-num"><div class="numfield"><input class="big" id="ask-num-v" type="text" inputmode="decimal" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="${esc(placeholder)}">${unit ? `<span>${esc(unit)}</span>` : ''}</div><div class="row" style="margin-top:14px;gap:8px"><button type="button" class="btn ghost grow" data-dlg="0">Cancel</button><button type="submit" class="btn grow" data-dlg="1">OK</button></div></form>`);
    const inner = document.getElementById('sheet-inner'); const done = (ok) => { const v = document.getElementById('ask-num-v')?.value ?? ''; inner.onclick = null; closeSheet(); resolve(ok ? v : null); };
    inner.querySelector('form').onsubmit = (e) => { e.preventDefault(); e.stopPropagation(); done(true); };
    inner.onclick = (e) => { const b = e.target.closest('[data-dlg="0"]'); if (b) done(false); };
    document.getElementById('ask-num-v').focus();
  });
}
function askText(title, placeholder) {
  return new Promise((resolve) => {
    openSheet(`<h3>${esc(title)}</h3><textarea id="ask-text" class="field" style="width:100%;min-height:140px" placeholder="${esc(placeholder)}"></textarea><div class="row" style="margin-top:10px"><button class="btn ghost grow" data-dlg="0">Cancel</button><button class="btn grow" data-dlg="1">OK</button></div>`);
    document.getElementById('sheet-inner').onclick = (e) => { const b = e.target.closest('[data-dlg]'); if (!b) return; const v = document.getElementById('ask-text').value; document.getElementById('sheet-inner').onclick = null; closeSheet(); resolve(b.dataset.dlg === '1' ? v : null); };
  });
}
// First-open questionnaire, full screen, in the order of STEPS.
const INTRO = { step: 1, goal: null, body: {}, redo: false }; // body: the calculator's answers, in cm and kg whatever is on screen. Saved with the targets, when they press "Use these targets"
const STEPS = ['welcome', 'goal', 'body', 'activity', 'numbers', 'people', 'budget', 'likes', 'avoid', 'kitchen', 'done'], STEP = Object.fromEntries(STEPS.map((k, i) => [k, i]));
const LAST_STEP = STEPS.length - 1, REDO_STEPS = STEP.numbers; // redo: somebody already set up who only wants their numbers again. Goal to numbers, then back where they were; nothing is saved until they take them
// Answers already given are filled in, never asked for again: a weight only once it is really theirs (everybody starts with 85 saved).
function savedBody() { const st = S.settings; return { sex: st.sex, age: st.age, height: st.height, activity: st.activity, weight: st.onboarded || st.height ? st.weight : undefined, hu: st.heightUnit || 'cm', wu: st.weightUnit || 'kg' }; }
function introOpen() { return !document.getElementById('intro').hidden; }
// Open the questionnaire for a first-time user, but never restart one that's already under way (sync ticks call this too).
function ensureIntro() { if (!S.settings.onboarded && !introOpen()) { openIntro(); track('setup'); } }
function openRedo() { INTRO.redo = true; INTRO.goal = S.settings.goal || null; INTRO.body = savedBody(); introStep(1); }
function openIntro() { INTRO.redo = false; INTRO.goal = S.settings.onboarded ? (S.settings.goal || null) : null; INTRO.body = savedBody(); introStep(S.settings.onboarded ? 1 : 0); } // v100: a new person sees the welcome screen first
function introStep(n) {
  addAvoidText('intro-avoid-text'); // a food typed but not yet added counts: Next and Back used to drop it without a word
  const was = INTRO.step, moved = n !== was; INTRO.step = n;
  const el = document.getElementById('intro'), slide = moved || el.hidden ? (n < was ? 'back' : 'fwd') : 'still'; // the same step drawn again does not slide in again
  const last = INTRO.redo ? REDO_STEPS : LAST_STEP, dots = n ? `<p class="istep">Step ${n} of ${last}${n < last ? ` · ${last - n} to go` : ''}</p><div class="pline"><i style="--was:${Math.round((Math.min(was, n + 1) / last) * 100)}%;width:${Math.round((n / last) * 100)}%"></i></div>` : '';
  const arc = ['curry', 'chilli', 'fajitas', 'bolognese', 'eggs'].map((k, i) => `<div style="transform:translateX(${(i - 2) * 100}px) translateZ(${((i - 2) ** 2) * 16}px) rotateY(${-(i - 2) * 18}deg)"><img src="img/meals/${k}.jpg" alt=""></div>`).join('');
  const card = cardWeek() && !paidUp(), freeDays = card ? CONFIG.TRIAL_DAYS || TRIAL_DAYS : cloud.enabled && !tiered() && !paidUp() ? (S.trial?.days || TRIAL_DAYS) : 0;
  const goals = [['build', 'Build muscle', 'Rugby, lifting, bulking. 2g protein per kilo, calories up.'], ['lean', 'Stay lean and strong', 'Training most days, not bulking.'], ['lose', 'Lose fat, keep muscle', 'Calories down, protein high so you stay full.'], ['eatwell', 'Just eat well', 'Healthy, cheap, sorted. No targets to chase.']];
  const picked = INTRO.goal; // nothing looks chosen until they choose
  const budgets = [30, 40, 50, 60].map((b) => b * people()).filter((b) => b <= 300);
  const step = {
    welcome: `<div class="wl" style="position:relative">${cloud.enabled && !cloud.user ? '<button class="back" data-action="account" data-mode="signin" style="position:absolute;top:-6px;right:0;padding:10px 0 10px 14px;text-align:right">Sign in</button>' : ''}<span class="wlmark" aria-label="Fuel">FU<b>£</b>L</span>${freeDays ? `<span class="wl-badge">${S.trial?.codeName ? esc(S.trial.codeName) + '\u2019s code · ' : ''}${card ? `First ${freeDays} days free` : `Free for ${freeDays} days`}</span>` : ''}<h1>A week of meals, sorted on Sunday.</h1><p>Plan high-protein meals, shop at the cheapest price, cook once.</p><div class="wl-arc">${arc}</div><span class="ring"><button class="go" data-action="intro-start">Build my week</button></span><p class="wl-fine">${card ? 'Plan your week first. No card until you start.' : freeDays ? 'No account. No card.' : 'A few quick questions.'}</p></div>`,
    goal: `${INTRO.redo ? '' : gateInstallHint()}<h1>What's the goal?</h1><p>This sets your daily protein and calorie targets. You can change them any time.</p>${goals.map(([k, t, d]) => `<button class="opt ${picked === k ? 'on' : ''}" data-action="intro-goal" data-goal="${k}">${t}<small>${d}</small></button>`).join('')}${INTRO.redo ? '<button class="back" data-action="calc-close">Cancel</button>' : ''}`,
    body: bodyStep(),
    activity: activityStep(),
    numbers: numbersStep(),
    people: peopleStep(),
    budget: `<h1>Weekly food budget?</h1><p>${people() > 1 ? `For ${allOfYou()} together. ` : ''}The shop list ${people() > 1 ? '' : 'always '}shows what's left against it.</p><div class="chips">${budgets.map((b) => `<button class="opt ${S.settings.budget === b ? 'on' : ''}" data-action="intro-budget" data-budget="${b}">£${b}</button>`).join('')}</div><p style="margin-bottom:6px">Or type your own</p><input class="big" type="number" id="intro-budget" inputmode="numeric" placeholder="£" min="10" max="300"><p style="margin:14px 0 6px">Or work it out from what's left</p><div class="row" style="gap:8px;align-items:flex-start"><label class="grow small">Money left<input class="big" type="number" id="intro-loan-left" inputmode="numeric" placeholder="£ left" value="${S.loan?.left || ''}" style="margin:4px 0 0"></label><label class="grow small">It has to last until<input class="big" type="date" id="intro-loan-until" value="${S.loan?.until || ''}" style="margin:4px 0 0;font-size:16px"></label></div><p class="small" id="intro-loan-out" style="margin:8px 0 0;min-height:1.4em"></p><button class="go" data-action="intro-budget-custom">Next</button><button class="back" data-action="intro-back">Back</button>`,
    likes: likesStep(),
    avoid: `<h1>Anything you don't eat?</h1><p>Recipes with these are hidden. Tap all that apply.</p><div class="chips">${Object.entries(AVOID).map(([k, v]) => `<button class="opt ${S.settings.avoid.includes(k) ? 'on' : ''}" data-action="intro-avoid" data-id="${k}">${v.label}</button>`).join('')}</div><p style="margin:16px 0 6px">Anything else? Allergies, or things you just don't like.</p><div class="row"><input class="big grow" id="intro-avoid-text" data-enter="intro-avoid-add" maxlength="40" placeholder="e.g. mushrooms" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" style="font-size:18px;text-align:left;margin:0"><button class="go" style="width:auto;margin:0;padding:14px 18px;font-size:16px" data-action="intro-avoid-add">Add</button></div>${avoidTextChips('intro-avoid-rm')}<p style="margin:16px 0 6px">Which milk?</p><div class="chips">${[['milk', 'Dairy'], ['oat_milk', 'Oat'], ['almond_milk', 'Almond'], ['soya_milk', 'Soya']].map(([k, l]) => `<button class="opt ${(S.settings.milk || 'milk') === k ? 'on' : ''}" data-action="intro-milk" data-id="${k}">${l}</button>`).join('')}</div><button class="go" data-action="intro-next">Next</button><button class="back" data-action="intro-back">Back</button>`,
    kitchen: kitchenStep(),
    done: `<h1>You're set.</h1><p class="lit"><b>${S.settings.proteinTarget}g</b> of protein and <b>${(S.settings.kcalTarget || 0).toLocaleString()}</b> kcal a day, on <b>£${S.settings.budget}</b> a week${people() > 1 ? ` for ${numWord(people()).toLowerCase()}` : ''}. Plan, shop, cook.</p>${card ? '<div class="freebox"><b>Planning is free.</b> When you are ready to shop and cook it, start your free week.</div>' : onTrial() ? `<div class="freebox"><b>${trialEnd() ? `Free until ${dayName(trialEnd())}.` : `Your first ${S.trial?.days > TRIAL_DAYS ? `${S.trial.days} days are` : 'week is'} free, from the day you plan it.`}</b> Every feature. No card, nothing to cancel.</div>` : ''}${S.setupFirst ? '<span class="ring"><button class="go" data-action="intro-done">See my week</button></span>' : '<span class="ring"><button class="go" data-action="intro-auto">Plan my week for me</button></span><button class="go ghostgo" data-action="intro-done">I\'ll pick my own meals</button>'}<button class="back" data-action="intro-back">Back</button>`,
  }[STEPS[n]];
  el.innerHTML = `<div class="wrap ${n ? slide : 'welcome'}">${dots}${step}</div>`; el.hidden = false; if (moved) el.scrollTop = 0; // a small phone was scrolled down to press Next
  el.querySelectorAll('.dial').forEach(wireDial); if (STEPS[n] === 'numbers' && moved) tickUp(el);
  // Two ways to say the budget, so typing in one empties the other: what you typed last is what Next uses.
  const typed = document.getElementById('intro-budget'), loan = el.querySelectorAll('#intro-loan-left, #intro-loan-until');
  loan.forEach((inp) => inp.addEventListener('input', () => { if (inp.value) typed.value = ''; introLoanPreview(); }));
  typed?.addEventListener('input', () => { if (typed.value) { loan.forEach((inp) => { inp.value = ''; }); introLoanPreview(); } });
  // Enter / Go on a keyboard behaves like the Next button.
  el.querySelectorAll('input.big, .dial input').forEach((inp) => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); (inp.dataset.enter ? el.querySelector(`[data-action="${inp.dataset.enter}"]`) : el.querySelector('button.go'))?.click(); } }));
}
// ---------- set-up: how many they cook for. One tap and on. The targets stay the person's own: the shop, the cooking and the cost are what grow ----------
const allOfYou = () => (people() === 2 ? 'both of you' : `all ${people()} of you`);
const PEOPLE = Array.from({ length: M.MAX_PEOPLE }, (_, i) => i + 1), peopleWord = (n) => (n === 1 ? 'Just me' : `${n} people`);
const heads = (n) => `<svg class="heads" viewBox="0 0 ${n * 13 + 5} 22" width="${n * 13 + 5}" height="22" fill="currentColor" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<circle cx="${i * 13 + 9}" cy="6" r="4"/><path d="M${i * 13 + 3.5} 21v-3.5a5.5 5.5 0 0 1 11 0V21z"/>`).join('')}</svg>`;
function peopleStep() { return `<h1>Cooking for how many?</h1><p>We scale the shop, the cooking and the cost. Your own targets stay the same.</p><div class="heads-g">${PEOPLE.map((n) => `<button class="opt head ${S.settings.people === n ? 'on' : ''}" data-action="intro-people" data-n="${n}" aria-pressed="${S.settings.people === n}">${heads(n)}<span>${peopleWord(n)}</span></button>`).join('')}</div><p class="heads-n">Everyone gets your portion size. Change it any time in Settings.</p><button class="back" data-action="intro-back">Back</button>`; }
// The weekly budget is for everybody, so it grows and shrinks with them. Money left that has to last until a date (S.loan) is a real sum and stays as it is.
function setPeople(n) { const was = people(); if (!PEOPLE.includes(n)) return; S.settings.people = n; if (n !== was && !S.loan) S.settings.budget = Math.min(300, Math.max(10, Math.round((S.settings.budget * n) / was))); save(); }
// ---------- set-up: food they like (memory.js LIKES; the week search leans towards it) ----------
const likeTile = (k, act) => { const on = M.likesOf(S.settings).includes(k), l = M.LIKES[k]; return `<button class="opt like ${l.photo ? 'pic' : ''} ${on ? 'on' : ''}" data-action="${act}" data-id="${k}" aria-pressed="${on}">${l.photo ? `<img src="img/meals/${l.photo}.jpg" alt="" loading="lazy">` : ''}<span>${l.label}</span>${l.photo ? `<i>${ic('check', 16)}</i>` : ''}</button>`; };
const likeTiles = (act) => { const of = (kind) => Object.keys(M.LIKES).filter((k) => M.LIKES[k].kind === kind).map((k) => likeTile(k, act)).join(''); return `<div class="likes">${of('cuisine')}</div><p class="lk-h">And to build it around?</p><div class="chips lk-p">${of('protein')}</div>`; };
const likesGo = () => (M.likesOf(S.settings).length ? 'Next' : 'Surprise me');
function likesStep() { return `<h1>What do you like?</h1><p>Tap any. Your weeks lean towards them.</p>${likeTiles('intro-like')}<button class="go" data-action="intro-next">${likesGo()}</button><button class="back" data-action="intro-back">Back</button>`; }
function flipLike(id) { const likes = new Set(M.likesOf(S.settings)); if (!likes.delete(id)) likes.add(id); if (likes.size) S.settings.likes = Object.keys(M.LIKES).filter((k) => likes.has(k)); else delete S.settings.likes; save(); }
// ---------- set-up: the kitchen (the same saved answer as Settings, My kitchen). Everything is ticked to start with, so most people only press Next ----------
const fitsKit = () => RAW().filter((r) => !r.slots.includes('snack') && canSuggest(r)).length;
const kitLine = () => { const n = fitsKit(); return n ? `<b>${n}</b> meals fit your kitchen and what you eat.` : 'None of our meals fit that. Tick anything you can use.'; };
const kitBtn = (k) => { const on = M.kitOf(S.settings).includes(k); return `<button class="opt kit ${on ? 'on' : ''}" data-action="intro-kit" data-id="${k}" aria-pressed="${on}">${kitIcon(k)}<span>${M.KIT_NAMES[k]}</span><i>${ic('check', 16)}</i></button>`; };
function kitchenStep() { return `<h1>What's in your kitchen?</h1><p>Untick anything you don't have. We only plan what you can cook.</p><div class="kits">${M.KIT.map(kitBtn).join('')}</div><p class="kit-n" aria-live="polite">${kitLine()}</p><button class="go" data-action="intro-next">Next</button><button class="back" data-action="intro-back">Back</button>`; }
function flipKit(id) { const kit = new Set(M.kitOf(S.settings)); if (!kit.delete(id)) kit.add(id); if (kit.size === M.KIT.length) delete S.settings.kit; else S.settings.kit = M.KIT.filter((k) => kit.has(k)); save(); }
// ---------- set-up: the calorie calculator (the sums are P.energyFor) ----------
// A dial is a ruler you slide under a fixed needle, with the number above it to type in instead. Its own units are what is on screen: years, cm, inches, kg or pounds.
const DIALS = {
  age: { label: 'Age', from: 16, to: 80, start: 25, px: 14, every: 10, units: [''] },
  cm: { label: 'Height', from: 120, to: 220, start: 170, px: 10, every: 10, units: ['cm'] }, ft: { label: 'Height', from: 48, to: 86, start: 67, px: 18, every: 12, units: ['ft', 'in'] },
  kg: { label: 'Weight', from: 30, to: 200, start: 75, px: 14, step: 0.5, every: 10, units: ['kg'] }, st: { label: 'Weight', from: 67, to: 440, start: 165, px: 8, every: 14, units: ['st', 'lb'] },
};
const dialOf = (k) => DIALS[k === 'height' ? INTRO.body.hu || 'cm' : k === 'weight' ? INTRO.body.wu || 'kg' : k];
const perUnit = (d) => (d === DIALS.ft ? P.INCH : d === DIALS.st ? P.LB : 1);
// The saved cm or kg in the dial's own units, as shown: whole inches and pounds, a tenth of a kilo. null = not answered yet.
function dialValue(k) { const d = dialOf(k), v = INTRO.body[k]; return Number.isFinite(v) ? (d === DIALS.kg ? Math.round(v * 10) / 10 : Math.round(v / perUnit(d))) : null; }
const dialParts = (d, v) => (v === null ? d.units.map(() => '') : d.units.length > 1 ? [Math.floor(v / d.every), v % d.every] : [v]);
const dialWords = (d, v) => (v === null ? 'Not set' : dialParts(d, v).map((x, i) => `${x} ${d.units[i] || 'years old'}`).join(' '));
function dialHtml(k) {
  const d = dialOf(k), v = dialValue(k), name = d.label.toLowerCase(), seg = { height: ['hu', ['cm', 'ft']], weight: ['wu', ['kg', 'st']] }[k], marks = [];
  for (let m = Math.ceil(d.from / d.every) * d.every; m <= d.to; m += d.every) marks.push(`<b style="left:${(m - d.from) * d.px}px">${d.units.length > 1 ? m / d.every : m}</b>`);
  return `<div class="dial ${v === null ? 'unset' : ''}" data-dial="${k}"><div class="dl-top"><span class="dl-name">${d.label}</span>${seg ? `<span class="dl-seg" role="group" aria-label="${d.label} in">${seg[1].map((u) => `<button class="${d === DIALS[u] ? 'on' : ''}" data-action="intro-unit" data-k="${seg[0]}" data-v="${u}" aria-pressed="${d === DIALS[u]}">${DIALS[u].units.join(' ')}</button>`).join('')}</span>` : ''}
    <span class="dl-val">${dialParts(d, v).map((x, i) => `<label><input type="text" inputmode="${d === DIALS.kg ? 'decimal' : 'numeric'}" maxlength="5" autocomplete="off" enterkeyhint="next" aria-label="${d.label}${d.units[i] ? ` in ${{ ft: 'feet', in: 'inches', st: 'stone', lb: 'pounds' }[d.units[i]] || d.units[i]}` : ''}" placeholder="–" value="${x}">${d.units[i] ? `<em>${d.units[i]}</em>` : ''}</label>`).join('')}</span></div>
    <div class="dl-ruler" data-noswipe tabindex="0" role="slider" aria-label="${d.label}" aria-valuemin="${d.from}" aria-valuemax="${d.to}" aria-valuenow="${v ?? d.start}" aria-valuetext="${dialWords(d, v)}"><div class="dl-track" style="width:calc(100% + ${(d.to - d.from) * d.px}px)"><i style="width:${(d.to - d.from) * d.px + 2}px;margin-left:${-((d.to - d.from) * d.px) / 2 - 1}px;--gap:${d.px}px">${marks.join('')}</i></div></div><span class="dl-needle" aria-hidden="true"></span>${v === null ? `<span class="dl-hint">Slide to your ${name}, or type it</span>` : ''}</div>`;
}
function wireDial(box) {
  const k = box.dataset.dial, d = dialOf(k), rul = box.querySelector('.dl-ruler'), ins = [...box.querySelectorAll('input')], step = d.step || 1; if (!rul) return;
  let at = null, held = false, t = null, felt = 0; // at: where the app itself put the ruler, so its own scroll event is not taken for a finger
  const place = (v) => { rul.scrollLeft = (Math.min(d.to, Math.max(d.from, v)) - d.from) * d.px; at = rul.scrollLeft; };
  const set = (v) => { INTRO.body[k] = v === null ? undefined : v * perUnit(d); box.classList.toggle('unset', v === null); box.classList.remove('miss'); if (v !== null) { box.querySelector('.dl-hint')?.remove(); rul.setAttribute('aria-valuenow', v); } rul.setAttribute('aria-valuetext', dialWords(d, v)); };
  const show = (v) => dialParts(d, v).forEach((x, i) => { ins[i].value = x; });
  const slide = (v) => { const to = Math.min(d.to, Math.max(d.from, Math.round(v / step) * step)); if (to === dialValue(k)) return; set(to); show(to); if (to % 5 === 0 && Date.now() - felt > 60) { felt = Date.now(); haptic('tick'); } };
  place(dialValue(k) ?? d.start);
  rul.addEventListener('scroll', () => {
    if (!rul.isConnected) return; // the next step is up: taking this one off the page sends its rulers a last scroll to 0, which is nobody's answer
    if (at !== null && Math.abs(rul.scrollLeft - at) < 1.5) return; at = null; slide(d.from + rul.scrollLeft / d.px);
    clearTimeout(t); t = setTimeout(function rest() { if (held) { t = setTimeout(rest, 150); return; } const v = dialValue(k); if (v !== null && rul.isConnected) place(v); }, 180); // comes to rest exactly on its number
  }, { passive: true });
  rul.addEventListener('touchstart', () => { held = true; }, { passive: true }); for (const e of ['touchend', 'touchcancel']) rul.addEventListener(e, () => { held = false; }, { passive: true });
  let drag = null, dragged = false; // a mouse has no finger to slide with
  rul.addEventListener('pointerdown', (e) => { dragged = false; if (e.pointerType === 'mouse') { drag = { x: e.clientX, from: rul.scrollLeft }; rul.setPointerCapture?.(e.pointerId); } });
  rul.addEventListener('pointermove', (e) => { if (!drag) return; if (Math.abs(e.clientX - drag.x) > 3) dragged = true; if (dragged) { held = true; at = null; rul.scrollLeft = drag.from + drag.x - e.clientX; } });
  for (const e of ['pointerup', 'pointercancel']) rul.addEventListener(e, () => { drag = null; held = false; });
  rul.addEventListener('click', (e) => { if (dragged) return; const r = rul.getBoundingClientRect(); slide(d.from + (rul.scrollLeft + e.clientX - r.left - r.width / 2) / d.px); place(dialValue(k)); }); // a tap goes to where it landed
  rul.addEventListener('keydown', (e) => { const by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: 10, PageDown: -10 }[e.key]; if (!by) return; e.preventDefault(); slide((dialValue(k) ?? d.start) + by); place(dialValue(k)); });
  ins.forEach((inp) => {
    inp.addEventListener('focus', () => inp.select());
    inp.addEventListener('input', () => { const n = ins.map((x) => parseFloat(x.value.replace(',', '.'))), v = Number.isNaN(n[0]) ? null : n.length > 1 ? n[0] * d.every + (n[1] || 0) : n[0]; set(v); if (v !== null) place(v); });
  });
}
function redrawDial(k) { const box = document.querySelector(`#intro [data-dial="${k}"]`); if (!box) return; box.outerHTML = dialHtml(k); const now = document.querySelector(`#intro [data-dial="${k}"]`); wireDial(now); now.querySelectorAll('input').forEach((inp) => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); document.querySelector('#intro .go')?.click(); } })); }
function nudgeDial(k) { const el = document.querySelector(k === 'sex' ? '#intro .sexes' : `#intro [data-dial="${k === 'both' ? 'height' : k}"]`); if (!el) return; el.classList.remove('miss'); void el.offsetWidth; el.classList.add('miss'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
function bodyAsk(k) {
  const none = !Number.isFinite(INTRO.body[k]), ft = INTRO.body.hu === 'ft', st = INTRO.body.wu === 'st';
  return { sex: 'Pick male or female: the formula needs it', age: none ? 'Slide to your age, or type it' : 'The calculator works for ages 16 to 80',
    height: none ? 'Slide to your height, or type it' : `Enter a height between ${ft ? '4 ft and 7 ft 2 in' : '120 and 220 cm'}`, weight: none ? 'Slide to your weight, or type it' : `Enter a weight between ${st ? '4 st 11 lb and 31 st 6 lb' : '30 and 200 kg'}`,
    both: 'Check your height and weight: they do not go together' }[k];
}
function bodyStep() {
  const b = INTRO.body, sex = (v, l) => `<button class="opt ${b.sex === v ? 'on' : ''}" data-action="intro-sex" data-v="${v}" aria-pressed="${b.sex === v}">${l}</button>`;
  return `<h1>A bit about you.</h1><p>To work out the calories your body uses.</p><div class="sexes" role="group" aria-label="Sex">${sex('m', 'Male')}${sex('f', 'Female')}</div>${['age', 'height', 'weight'].map(dialHtml).join('')}<button class="go" data-action="intro-body">Next</button><button class="back" data-action="intro-back">Back</button>`;
}
const ACTIVITY_WORDS = { sitting: ['Mostly sitting', 'Desk or lectures, little exercise.'], light: ['Lightly active', 'Training once or twice a week.'], active: ['Active', 'Training 3 to 5 times a week.'], very: ['Very active', 'Hard training 6 or 7 days a week.'], athlete: ['Athlete or physical job', 'Training twice a day, or on a site all day.'] };
function activityStep() {
  return `<h1 class="one">How active are you?</h1><p>A normal week, not your best one.</p>${Object.entries(ACTIVITY_WORDS).map(([k, [t, d]], i) => `<button class="opt act ${INTRO.body.activity === k ? 'on' : ''}" data-action="intro-activity" data-v="${k}" aria-pressed="${INTRO.body.activity === k}"><span>${t}<small>${d}</small></span><span class="lvl" aria-hidden="true">${[0, 1, 2, 3, 4].map((n) => `<i class="${n <= i ? 'f' : ''}"></i>`).join('')}</span></button>`).join('')}<button class="back" data-action="intro-back">Back</button>`;
}
const introNumbers = () => P.energyFor({ ...INTRO.body, goal: INTRO.goal || S.settings.goal });
// One line on why the target is what it is. A limit that was reached is said instead of the goal's usual change.
function numbersWhy(e, goal) {
  const gap = Math.abs(e.maintenance - e.kcal), week = (INTRO.body.wu === 'st' ? `${Math.round((gap * 7) / 350) / 10}\u00a0lb` : `${Math.round((gap * 7) / 770) / 10}\u00a0kg`); // about 7,700 kcal to a kilo of fat, 3,500 to a pound
  if (e.held === 'young') return 'You are under 18, so we do not set a calorie cut. This is your maintenance.';
  if (e.held === 'light') return 'You are already light for your height, so we do not set a calorie cut. This is your maintenance.';
  if (e.held === 'floor') return `${e.kcal.toLocaleString()} kcal is the lowest we set here. Eating less than that needs a doctor or dietitian.`;
  if (e.held === 'cap') return `${e.kcal.toLocaleString()} kcal is the most FU£L plans for. Add snacks if your weight drops.`;
  return goal === 'lose' ? `About 20% under maintenance: roughly ${week} a week, protein high to keep muscle.` : goal === 'build' ? 'About 10% over maintenance: enough to build on without much fat.' : goal === 'lean' ? 'Same as maintenance: weight steady, with protein high for training.' : 'Same as maintenance: your weight should hold steady.';
}
function numbersStep() {
  const e = introNumbers(), goal = INTRO.goal || S.settings.goal; if (!e) return '<h1>Your daily numbers.</h1><p>A few answers are missing.</p><button class="back" data-action="intro-back">Back</button>';
  const num = (v, from = 0) => `<span data-n="${v}" data-from="${from}">${v.toLocaleString()}</span>`, gap = e.kcal - e.maintenance, chip = !gap ? 'Same as maintenance' : `${Math.abs(gap).toLocaleString()} ${gap < 0 ? 'under' : 'over'}`;
  const parts = [['p', 'Protein', e.prot, 4], ['c', 'Carbs', e.carbs, 4], ['f', 'Fat', e.fat, 9]];
  return `<h1 class="one">Your daily numbers.</h1><div class="nm-main"><span>Maintenance calories</span><b>${num(e.maintenance)}<em>kcal</em></b><small>What you use in a day. Eat this and your weight stays the same.</small></div>
    <div class="nm-card onp"><div class="nm-head"><span>Your daily target</span><i>${chip}</i></div><b class="nm-big">${num(e.kcal, e.maintenance)}<em>kcal</em></b><div class="nm-bar" aria-hidden="true">${parts.map(([k, , g, per]) => `<i class="${k}" style="flex:${g * per} 0 0"></i>`).join('')}</div>
    <div class="nm-macros">${parts.map(([k, l, g]) => `<div><span class="${k}">${l}</span><b>${num(g)}<em>g</em></b></div>`).join('')}</div></div>
    <p class="nm-why">${numbersWhy(e, goal)}${INTRO.redo ? ` Until now: ${(S.settings.kcalTarget || 0).toLocaleString()} kcal and ${S.settings.proteinTarget}g protein.` : ''}</p><button class="go" data-action="intro-targets">Use these targets</button><p class="nm-fine">An estimate, not medical advice. If you are pregnant, breastfeeding, have a medical condition or have had an eating disorder, ask your GP first.</p><button class="back" data-action="intro-back">Back</button>${INTRO.redo ? '<button class="back" data-action="calc-close">Keep my old targets</button>' : ''}`;
}
// Saved with the other settings, so they are in the account copy and the backup too. Carbs and fat are worked out from these two whenever they are shown.
function useNumbers() {
  const e = introNumbers(); if (!e) return; const st = S.settings, { hu, wu, ...b } = INTRO.body; Object.assign(st, P.tidyBody(b)); if (INTRO.redo) { if (INTRO.goal) st.goal = INTRO.goal; delete S.weightAsk; } else Object.assign(st, { kcalTarget: e.kcal, proteinTarget: e.prot }); // redo: the targets go in below, which resizes the week
  if (hu === 'ft') st.heightUnit = 'ft'; else delete st.heightUnit; if (wu === 'st') st.weightUnit = 'st'; else delete st.weightUnit;
  bustCaches(); save(); if (INTRO.redo) { closeIntro(); takeTargets(e); render(); }
}
// Numbers that run up to their value. The value is already on the page, so with motion switched off, or no frames, it simply stays.
function tickUp(root) {
  const els = [...root.querySelectorAll('[data-n]')]; if (!els.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return; let t0 = null;
  const frame = (now) => { t0 ??= now; const p = Math.min(1, (now - t0) / 950), k = 1 - (1 - p) ** 3; for (const x of els) x.textContent = Math.round(+x.dataset.from + (x.dataset.n - x.dataset.from) * k).toLocaleString(); if (p < 1 && els[0].isConnected) requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
}
// "£480 until 9 Jan": the budget step works out the week (insights.loanBudget) as they type.
const budgetOk = (v) => v >= 10 && v <= 300;
function introLoanPreview() { const l = +document.getElementById('intro-loan-left')?.value, u = document.getElementById('intro-loan-until')?.value, out = document.getElementById('intro-loan-out'); if (!out) return null; const r = l && u ? loanBudget(l, u, todayISO()) : null; out.innerHTML = r ? `${r.weeks} week${r.weeks > 1 ? 's' : ''} → <b>£${r.perWeek} a week</b> for food. ${budgetOk(r.perWeek) ? 'Next uses it' : 'FU£L plans for £10 to £300, so type a budget instead'}.` : l && u ? 'That date has already passed.' : l || u ? 'Fill in both and FU£L works out the week.' : ''; return r; }
function closeIntro() { const el = document.getElementById('intro'); el.hidden = true; el.innerHTML = ''; }
document.getElementById('intro').addEventListener('click', onAction);
document.getElementById('cookmode').addEventListener('click', onAction);
document.getElementById('gate').addEventListener('click', onAction);
document.getElementById('paywall').addEventListener('click', onAction);
document.getElementById('planview').addEventListener('click', onAction);
document.getElementById('gate').addEventListener('submit', onSubmit);
let sheetAfter = null; // run once when the sheet closes, however it closes (a settings sheet redraws the page behind it)
function openSheet(html, after) { const s = document.getElementById('sheet'), inner = document.getElementById('sheet-inner'); inner.innerHTML = html; inner.style.transform = ''; inner.style.transition = ''; inner.scrollTop = 0; s.hidden = false; sheetAfter = after || null; if (!after) setSheet = null; }
// A food still in the "Things you do not eat" box is added on the way out, as in set-up.
function closeSheet() { const s = document.getElementById('sheet'); const was = !s.hidden; if (was) addAvoidText('settings-avoid-text'); s.hidden = true; LOCK.closed(); const f = sheetAfter; sheetAfter = null; setSheet = null; if (was && f) f(); }
function dismissSheet() { closeSheet(); LOCK.dismissed(); if (S.pendingBuy) { S.pendingBuy = false; save(); } }
document.getElementById('sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') dismissSheet(); else onAction(e); });

// ---------- v101: five things a phone app does (swipe back, sheets you can flick away, the right keyboard, a tap you can feel, tap the top to go up) ----------
// A tap you can feel. Android has navigator.vibrate. iPhone has no web vibration, but toggling a hidden switch control plays the system tick (iOS 17.4 and later).
const HAPTIC = { tick: [8], tap: [12], save: [14, 70, 22], warn: [40, 70, 40, 70, 40] };
function haptic(kind = 'tap') {
  try {
    if (nativeHaptic(kind)) return; // the iPhone app: the real Taptic Engine
    if (navigator.vibrate) { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; navigator.vibrate(HAPTIC[kind] || HAPTIC.tap); return; }
    if (!matchMedia('(pointer: coarse)').matches) return;
    const once = () => { const l = document.createElement('label'); l.setAttribute('aria-hidden', 'true'); l.style.display = 'none'; const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); l.appendChild(i); document.head.appendChild(l); l.click(); document.head.removeChild(l); };
    once(); if (kind === 'save') setTimeout(once, 120); else if (kind === 'warn') { setTimeout(once, 120); setTimeout(once, 240); }
  } catch {}
}
// Flick a sheet down to close it (only from the top of its own scroll, and never from inside a field or a slider).
(() => {
  const inner = document.getElementById('sheet-inner'); let y0 = null, dy = 0, ok = false;
  inner.addEventListener('touchstart', (e) => { ok = e.touches.length === 1 && inner.scrollTop <= 0 && !e.target.closest('input, textarea, select'); y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
  inner.addEventListener('touchmove', (e) => { if (!ok || y0 === null) return; dy = e.touches[0].clientY - y0; if (dy > 8) { inner.style.transition = 'none'; inner.style.transform = `translateY(${dy - 8}px)`; } else inner.style.transform = ''; }, { passive: true });
  const end = () => { if (y0 === null) return; y0 = null; if (!ok) return; inner.style.transition = 'transform .2s ease'; if (dy > 110) { inner.style.transform = 'translateY(105%)'; setTimeout(() => { dismissSheet(); inner.style.transition = ''; inner.style.transform = ''; }, 190); } else inner.style.transform = ''; dy = 0; };
  inner.addEventListener('touchend', end); inner.addEventListener('touchcancel', end);
})();
// What "back" means on the screen you are looking at, or null when there is nowhere to go back to.
function backTarget() {
  if (['sheet', 'intro', 'gate'].some((id) => !document.getElementById(id).hidden)) return null;
  const pw = document.getElementById('paywall'); if (!pw.hidden) return { el: pw, go: closePaywall }; // it covers the page, so the page behind it must not move
  if (CM.id) return { el: document.getElementById('cookmode'), go: () => { if (CM.step > 0) { CM.step -= 1; cmRender(); } else cmClose(); } };
  if (S.tab === 'cook' && cookView) return { go: () => { cookView = null; render({ top: true, anim: 'pop' }); } };
  if (SUB_SCREENS.includes(S.tab)) return { go: screenBack };
  return null;
}
const cameFrom = () => (S.prevTab && !SUB_SCREENS.includes(S.prevTab) ? S.prevTab : 'more');
function screenBack() { S.tab = cameFrom(); pantryBase = null; save(); render({ top: true, anim: 'pop' }); }
// Swipe right from anywhere on the screen to go back, not just from the edge. The page follows the finger; let go past a third of the way, or flick, and it goes.
(() => {
  let g = null;
  const skip = 'input, textarea, select, .hmenu, .day-pick, .wl-arc, [data-noswipe]';
  document.addEventListener('touchstart', (e) => { g = null; if (e.touches.length !== 1 || e.target.closest(skip)) return; const b = backTarget(); if (!b) return; const t = e.touches[0]; g = { x: t.clientX, y: t.clientY, b, el: b.el || document.getElementById('view'), on: false, at: Date.now(), dx: 0 }; }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!g) return; const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.on) { if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { g = null; return; } if (dx > 14 && dx > Math.abs(dy) * 1.7) { g.on = true; g.el.style.transition = 'none'; } else return; }
    g.dx = Math.max(0, dx - 14); g.el.style.transform = `translateX(${g.dx}px)`; g.el.style.opacity = String(1 - Math.min(0.4, g.dx / 800)); if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const end = (e) => {
    if (!g) return; const { el, b, dx, on, at } = g; g = null; if (!on) return;
    const go = (isNative() || e.type === 'touchend') && (dx > Math.min(120, innerWidth * 0.3) || (dx > 36 && Date.now() - at < 280)); // on the web a swipe that is cut short has become the browser's own Back, below
    el.style.transition = 'transform .17s ease-out, opacity .17s ease-out';
    if (go) { el.style.transform = 'translateX(100%)'; el.style.opacity = '0.4'; haptic('tick'); setTimeout(() => { el.style.transition = 'none'; el.style.transform = ''; el.style.opacity = ''; b.go(); }, 160); }
    else { el.style.transform = ''; el.style.opacity = ''; }
  };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
})();
// The browser's own Back (Android's button and edge swipe, Safari's swipe) does what Back on the screen does, and leaves the app only from its first screen.
const isUp = (id) => !document.getElementById(id).hidden, firstTab = () => (everPlanned() ? 'home' : 'plan');
let halfRecipe = null; // a recipe being typed when Back closed its sheet: still there when "Add a recipe" is opened again
function stepsBack() { // how many times it can be pressed before the app is left
  let n = isUp('sheet') + isUp('paywall') + isUp('planview'); if (isUp('gate')) return n;
  if (CM.id) n += CM.step + 1;
  if (introOpen()) { n += INTRO.step; if (!S.settings.onboarded) return n; }
  if (S.tab === 'cook' && cookView) n += 1;
  return n + (SUB_SCREENS.includes(S.tab) ? 1 + (cameFrom() !== firstTab()) : +(S.tab !== firstTab()));
}
function stepBack() { // one of them, from the top
  if (isUp('sheet')) { if (document.getElementById('recipe-form')) halfRecipe = [...document.getElementById('sheet-inner').childNodes]; dismissSheet(); }
  else if (isUp('paywall')) closePaywall(); else if (isUp('planview')) PLANS.action('pv-close');
  else if (introOpen()) { if (INTRO.step > (S.settings.onboarded ? 1 : 0)) introStep(INTRO.step - 1); else closeIntro(); }
  else if (backTarget()) backTarget().go(); else { S.tab = firstTab(); pantryBase = null; planAdd = null; save(); render({ top: true }); }
}
// The browser keeps one history entry for each step. They are only added after a tap: Chrome skips entries added without one, and Back would leave the app. Never in the iPhone app.
(() => {
  if (isNative()) return; const here = () => history.state?.fuel || 0; let was = here(), tapped = false, going = false, query = location.search, t = null;
  const settle = () => { if (going) return; const n = stepsBack(); try { if (here() < n && tapped) for (let i = here() + 1; i <= n; i++) history.pushState({ fuel: i }, ''); else if (here() > n) { going = true; history.go(n - here()); } } catch {} was = here(); query = location.search; }; // Safari allows 100 in 30 seconds
  const soon = () => { clearTimeout(t); t = setTimeout(settle, 120); }; // one sheet often closes as the next one opens
  addEventListener('click', () => { tapped = true; soon(); }, true); addEventListener('pageshow', () => { was = here(); going = false; query = location.search; });
  addEventListener('popstate', () => {
    const steps = going ? 0 : was - here(); was = here(); if (!going) tapped = false; going = false;
    if (location.search !== query) history.replaceState(history.state, '', location.pathname + query + location.hash); // a shared week that was closed also stays out of the address further back
    for (let i = 0; i < steps && stepsBack() > here(); i++) stepBack(); soon();
  });
  const seen = new MutationObserver(soon); for (const id of ['view', 'sheet', 'paywall', 'planview', 'cookmode', 'gate', 'intro']) seen.observe(document.getElementById(id), { childList: true, attributes: true, attributeFilter: ['hidden'] });
})();
// The set-up questions scroll up until their button is clear of the keyboard and of the bar iPhones float above it (about 60px, not counted in the measured height).
function introAboveKeyboard(bottom) { const el = document.getElementById('intro'), go = !el.hidden && el.contains(document.activeElement) && el.querySelector('.go'); if (!go) return; const over = Math.min(go.getBoundingClientRect().bottom - (bottom - 72), document.activeElement.getBoundingClientRect().top - 70); if (over > 0) el.scrollTop += Math.ceil(over); } // never so far that the box being typed in leaves the top
// The keyboard: a sheet is lifted to sit on top of it, so the field you are typing in and its button are never underneath.
if (window.visualViewport) { const kb = () => { const vv = window.visualViewport, h = Math.round(window.innerHeight - vv.height - vv.offsetTop); document.documentElement.style.setProperty('--kb', h > 80 ? `${h}px` : '0px'); document.documentElement.classList.toggle('kb-up', h > 80); if (h > 80) introAboveKeyboard(vv.offsetTop + vv.height); }; window.visualViewport.addEventListener('resize', kb); window.visualViewport.addEventListener('scroll', kb); }
// Tap the very top of the screen (or the tab you are already on) and the page runs back to the top. A web app cannot hear a tap on the status bar itself, so a thin strip under it listens instead.
function scrollTopNow() { const v = document.getElementById('view'); if (v.scrollTop > 0) { v.scrollTo({ top: 0, behavior: 'smooth' }); haptic('tick'); } }
(() => { const s = document.createElement('div'); s.id = 'topstrip'; s.setAttribute('aria-hidden', 'true'); document.body.appendChild(s); s.addEventListener('click', scrollTopNow); document.getElementById('statusband').addEventListener('click', scrollTopNow); })();
document.getElementById('sheet').addEventListener('submit', onSubmit);
document.getElementById('sheet').addEventListener('input', onInput);
document.getElementById('sheet').addEventListener('change', (e) => { if (onTweakChange(e)) return; const d = e.target.dataset; if (d.setting || d.settingStr || d.settingBool || d.alwaysShop) { onChange(e); return; } const chip = e.target.closest('.chip'); if (chip && e.target.type === 'checkbox') chip.classList.toggle('on', e.target.checked); });

// ---------- drag and drop between grid cells ----------
const drag = { src: null, ghost: null, over: null, active: false, x: 0, y: 0, lx: 0, ly: 0, timer: null, touch: false, raf: null, scrollDir: 0 };
let picked = null; // { d, s } after a press-and-hold on touch
function cellAt(d, s) { return document.querySelector(`.cell[data-day="${d}"][data-slot="${s}"]`); }
function pickUp(cell) {
  picked = { d: +cell.dataset.day, s: cell.dataset.slot };
  document.querySelectorAll('.cell.lifted').forEach((c) => c.classList.remove('lifted'));
  cell.classList.add('lifted'); document.getElementById('view').classList.add('picking');
  navigator.vibrate?.(15);
  showHint('Now tap the slot it should move to. They swap places. Tap it again to cancel.');
}
// Two slots swap what they hold, and "make this one fresh" goes with its meal.
function swapCells(w, a, b) {
  const tmp = w.grid[a.d][a.s]; w.grid[a.d][a.s] = w.grid[b.d][b.s]; w.grid[b.d][b.s] = tmp;
  const f = w.fresh ||= {}, ka = `${a.d}-${a.s}`, kb = `${b.d}-${b.s}`, wasA = f[ka], wasB = f[kb]; delete f[ka]; delete f[kb]; if (wasB) f[ka] = true; if (wasA) f[kb] = true;
}
function dropPicked(target) {
  const from = picked; picked = null; hideHint(); document.getElementById('view').classList.remove('picking');
  document.querySelectorAll('.cell.lifted').forEach((c) => c.classList.remove('lifted'));
  if (!target || target.classList.contains('off')) return;
  const to = { d: +target.dataset.day, s: target.dataset.slot };
  if (to.d === from.d && to.s === from.s) return;
  if (isPast(to.d)) { toast('That day has gone, so the meal stays where it was.', 3000); return; }
  const w = W();
  swapCells(w, from, to);
  portionsFromGrid(); refreshPlan();
}
function showHint(text) { let h = document.getElementById('hint'); if (!h) { h = document.createElement('div'); h.id = 'hint'; document.body.appendChild(h); } h.textContent = text; h.classList.add('on'); }
function hideHint() { document.getElementById('hint')?.classList.remove('on'); }
// A bar above the tab bar for a few seconds after a tick on the Shop list: one tap puts a mis-tapped line back.
function showUndo(text, fn, ms = 5000) { let u = document.getElementById('undo'); if (!u) { u = document.createElement('div'); u.id = 'undo'; u.setAttribute('role', 'status'); u.innerHTML = '<span></span><button type="button">Undo</button>'; document.body.appendChild(u); } u.firstChild.textContent = text; u.lastChild.onclick = () => { hideUndo(); fn(); }; u.classList.add('on'); clearTimeout(showUndo.t); showUndo.t = setTimeout(hideUndo, ms); }
function hideUndo() { clearTimeout(showUndo.t); document.getElementById('undo')?.classList.remove('on'); }
function onDragStart(e) {
  const cell = e.target.closest('.cell'); if (!cell || cell.classList.contains('empty') || cell.classList.contains('off') || isPast(+cell.dataset.day) || e.button > 0 || drag.src) return;
  if (picked) return; // a tap while holding something is handled by the click handler
  drag.src = cell; drag.x = drag.lx = e.clientX; drag.y = drag.ly = e.clientY; drag.active = false; drag.touch = e.pointerType !== 'mouse';
  try { cell.setPointerCapture(e.pointerId); } catch {}
  if (drag.touch) {
    // Hold still for a moment and the meal lifts under your finger; move before that and it's just a scroll.
    clearTimeout(drag.timer);
    drag.timer = setTimeout(() => { if (drag.src === cell && !drag.active) { drag.active = true; startGhost({ clientX: drag.lx, clientY: drag.ly }); navigator.vibrate?.(12); showHint('Drag it onto another meal to swap, or onto an empty slot.'); } }, 220);
  }
  cell.addEventListener('pointermove', onDragMove); cell.addEventListener('pointerup', onDragEnd); cell.addEventListener('pointercancel', onDragEnd);
}
function onDragMove(e) {
  if (!drag.src) return;
  drag.lx = e.clientX; drag.ly = e.clientY;
  const dist = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
  if (!drag.active) {
    if (drag.touch) { if (dist > 10) { clearTimeout(drag.timer); cleanupDrag(drag.src); } return; } // finger moved early: it's a scroll
    if (dist < 8) return; drag.active = true; startGhost(e);
  }
  moveGhost(e.clientX, e.clientY);
  e.preventDefault();
}
function moveGhost(x, y) {
  if (!drag.ghost) return;
  drag.ghost.style.transform = `translate(${x - drag.ghost.offsetWidth / 2}px, ${y - drag.ghost.offsetHeight * 0.65}px)`;
  drag.ghost.style.display = 'none';
  const under = document.elementFromPoint(x, y)?.closest('.cell');
  drag.ghost.style.display = '';
  const ok = under && under !== drag.src && !under.classList.contains('off') && !isPast(+under.dataset.day);
  if (drag.over && drag.over !== under) drag.over.classList.remove('over');
  if (ok) { under.classList.add('over'); drag.over = under; } else drag.over = null;
  autoScroll(y);
}
// Dragging near the top or bottom edge scrolls the page so the whole week is reachable. A meal lifted right by an edge does not: only once the finger moves on towards that edge, or has been away from it.
function autoScroll(y) {
  const v = document.getElementById('view'); const r = v.getBoundingClientRect();
  const top = y < r.top + 72, bottom = y > r.bottom - 72; if (!top && !bottom) drag.from = null;
  drag.scrollDir = top && (drag.from == null || y < drag.from - 8) ? -1 : bottom && (drag.from == null || y > drag.from + 8) ? 1 : 0;
  if (drag.scrollDir && !drag.raf) {
    const step = () => { if (!drag.active || !drag.scrollDir) { drag.raf = null; return; } v.scrollTop += drag.scrollDir * 9; moveGhost(drag.lx, drag.ly); drag.raf = requestAnimationFrame(step); };
    drag.raf = requestAnimationFrame(step);
  }
}
function startGhost(e) {
  drag.from = e.clientY; // where the finger was when the meal lifted (autoScroll)
  document.querySelectorAll('.cell.ghost').forEach((x) => x.remove());
  const g = drag.src.cloneNode(true); g.classList.add('ghost'); g.style.width = drag.src.offsetWidth + 'px'; g.style.height = drag.src.offsetHeight + 'px';
  document.body.appendChild(g); drag.ghost = g; drag.src.classList.add('lifted'); document.getElementById('view').classList.add('dragging');
  moveGhost(e.clientX, e.clientY);
}
function cleanupDrag(src) {
  src.removeEventListener('pointermove', onDragMove); src.removeEventListener('pointerup', onDragEnd); src.removeEventListener('pointercancel', onDragEnd);
  document.querySelectorAll('.cell.ghost').forEach((x) => x.remove()); drag.over?.classList.remove('over'); if (!picked) src.classList.remove('lifted');
  if (drag.raf) cancelAnimationFrame(drag.raf);
  document.getElementById('view').classList.remove('dragging');
  drag.src = null; drag.ghost = null; drag.over = null; drag.active = false; drag.raf = null; drag.scrollDir = 0;
}
function onDragEnd(e) {
  clearTimeout(drag.timer);
  const src = drag.src; if (!src) return;
  const target = drag.over; const wasActive = drag.active; const touch = drag.touch;
  const moved = Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8;
  cleanupDrag(src); hideHint();
  if (!wasActive) return; // a plain tap: the click handler opens the sheet
  suppressClick();
  if (e.type === 'pointercancel') return;
  if (!target) { if (touch && !moved) pickUp(src); return; } // held but not dragged: tap where it should go instead
  const w = W();
  const a = { d: +src.dataset.day, s: src.dataset.slot }, b = { d: +target.dataset.day, s: target.dataset.slot };
  swapCells(w, a, b);
  navigator.vibrate?.(8);
  portionsFromGrid(); refreshPlan();
}
function suppressClick() { const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; document.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', stop, { capture: true }), 400); }

// ---------- events ----------
// What a backup holds: everything that is yours. Not what belongs to this phone or to an account (the free week, the mate code, which screen is open).
const BACKUP = ['weeks', 'activeWeek', 'customRecipes', 'customIngredients', 'settings', 'inbox', 'library', 'coreSeen', 'tweaks', 'freshDefault', 'tubs', 'useBy', 'extras', 'loan', 'spendLog', 'checkins', 'meals', 'streak', 'weights', 'weightAsk', 'adjSnooze', 'look'];
function onAction(e) {
  const el = e.target.closest('[data-action]');
  if (picked && !(el && el.dataset.action === 'cell')) { dropPicked(null); }
  if (!el) return;
  const a = el.dataset.action, id = el.dataset.id; const w = W();
  if (el.dataset.lock && isLocked()) { e.preventDefault?.(); paywall(el.dataset.lock); return; } // v104: a locked feature (the iPhone app's free version)
  haptic(['inc', 'dec', 'week', 'cm-next', 'cm-back', 'avoid', 'look', 'cook-view', 'cook-back', 'set-sheet'].includes(a) ? 'tick' : 'tap');
  if (a === 'inc' || a === 'dec') {
    if (a === 'inc' && P.roomFor(recById(id), P.freeSlots(w.grid, liveDays(w))) <= 0) return;
    if (a === 'dec' && !P.gridCounts(liveGrid(w))[id]) { toast('That one was for a day that has gone.'); return; }
    w.portions[id] = Math.max(0, (w.portions[id] || 0) + (a === 'inc' ? 1 : -1));
    if (!w.portions[id]) delete w.portions[id];
    relayout(); refreshPlan(rowSel(id));
  } else if (a === 'week') { S.activeWeek = el.dataset.week; planAdd = null; save(); render(); }
  else if (a === 'cookday') { closeSheet(); w.cookDay = +el.dataset.day; haptic('save'); rearrange(w); if (S.tab === 'plan') refreshPlan(); else render(); applyReminders(false); }
  else if (a === 'quick-pick') { const r = recById(id); const room = P.roomFor(r, P.freeSlots(w.grid, liveDays(w))); if (r && w.portions[r.id]) { toast('Already in the week. Change the count in the list below.'); return; } if (r && room > 0) { if (S.library && !S.library.includes(r.id)) S.library.push(r.id); w.portions[r.id] = Math.min(defaultPortions(r), room); relayout(); holdPlace(el.closest('#useup-card') ? '#useup-card' : '#pick-head', () => render()); } else toast('No room left in the week for that'); }
  else if (a === 'relayout') { rearrange(w); refreshPlan(); }
  else if (a === 'dayx') { closeSheet(); P.toggleDay(w, +el.dataset.day, S.tubs, (x) => { const r = recById(x); return !!r && !isAvoided(r); }); save(); refreshPlan(); }
  else if (a === 'day-sheet') { const i = +el.dataset.day; const d = new Date(S.activeWeek + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + i); openSheet(`<h3>${DAY_FULL[i]} ${fmtDate(d.toISOString().slice(0, 10))}</h3><p class="small muted">${w.days[i] ? 'Skipping a day takes its meals out of the week, the shop and the cook.' : 'This day is skipped.'}</p><button class="btn block ${w.days[i] ? 'ghost' : ''}" data-action="dayx" data-day="${i}" style="margin-top:8px">${w.days[i] ? 'Skip this day' : 'Put this day back'}</button><button class="btn ghost block" data-action="close-sheet" style="margin-top:8px">Cancel</button>`); }
  else if (a === 'cookday-sheet') { openSheet(`<h3>Which day do you cook?</h3><p class="small muted" style="margin:0 0 12px">One batch cook, then it is boxed up for the week. A Sunday cook is the Sunday before the week.</p>${cookDayChips(w)}<button class="btn ghost block" data-action="close-sheet" style="margin-top:14px">Done</button>`); }
  
  else if (a === 'need') { delete w.pantry[id]; delete (w.useUp || {})[id]; dropUseBy(id); save(); render(); }
  else if (a === 'extra-add') { openSheet(extrasSheet('')); document.querySelector('[data-extra-search]')?.focus(); }
  else if (a === 'extra-custom') { const typed = el.dataset.name, name = typed.replace(/\([^)]*\)/g, '').trim() ? typed : typed.replace(/[()]/g, '').trim() || 'My item'; closeSheet(); (async () => { // the list leaves out what is in brackets, so a name that is all brackets loses them
    const price = await askNumber(`${name}: what does one cost?`, '1.50', '£'); if (price === null) return; const pr = typedNumber(price); if (!(pr >= 0)) { toast('Type a price'); return; }
    const id = ownItemId(name);
    const own = S.customIngredients.find((i) => i.id === id && i.unit === 'each'); if (own) { own.packs = [{ shop: 'any', name, size: 1, price: pr, checked: iso(new Date()) }]; bustCaches(); } // added again: the price typed now is the price
    else if (!ingById(id)) { S.customIngredients.push({ id, name, unit: 'each', protein: 0, kcal: 0, category: 'cupboard', packs: [{ shop: 'any', name, size: 1, price: pr, checked: iso(new Date()) }] }); bustCaches(); }
    const n = await askExtraQty(ingById(id)); if (n === null) return;
    const scope = await askChoice(`Add ${name}…`, [{ value: 'week', label: 'Just this week', sub: `${weekLabel(S.activeWeek)} only` }, { value: 'always', label: 'Every week', sub: 'Stays on the list until you remove it', ghost: true }]); if (!scope) return;
    const have = extraList(scope).find((x) => x.id === id); if (have) have.qty += n; else extraList(scope).push({ id, qty: n }); shopDone(W()); save(); render(); toast(`${name} added at ${P.gbp(pr)} each (your price)`);
  })(); }
  else if (a === 'extra-pick') { const it = ingById(id); closeSheet(); askExtraQty(it).then(async (n) => { if (n === null) return; const scope = await askChoice(`Add ${it.name}…`, [{ value: 'week', label: 'Just this week', sub: `${weekLabel(S.activeWeek)} only` }, { value: 'always', label: 'Every week', sub: 'Stays on the list until you remove it', ghost: true }]); if (!scope) return; extraList(scope).push({ id, qty: n, ...(W().pantry[id] !== undefined ? { over: true } : {}) }); shopDone(W()); save(); render(); toast(scope === 'week' ? `${it.name} added to this week's shop` : `${it.name} added to every week`); }); }
  else if (a === 'extra-qty') { const it = ingById(id); askExtraQty(it).then((n) => { if (n === null) return; const e = extraList(el.dataset.scope).find((x) => x.id === id); if (e) e.qty = n; shopDone(W()); save(); render(); }); }
  else if (a === 'extra-remove') { const list = extraList(el.dataset.scope); const i = list.findIndex((x) => x.id === id); if (i >= 0) list.splice(i, 1); shopDone(W()); save(); render(); }
  else if (a === 'useby-add') { useByOpen.add(id); const rowEl = el.closest('.check'), it = ingById(id); if (rowEl && it) { rowEl.outerHTML = pantryRow(it); const inp = document.querySelector(`input[data-useby="${CSS.escape(id)}"]`); if (inp) { inp.focus({ preventScroll: true }); try { inp.showPicker(); } catch {} } } }
  else if (a === 'useby-clear') { for (const x of useByDue()) delete S.useBy[x.id]; save(); render(); toast('Use-by dates cleared'); }
  else if (a === 'useby-meals') { pantryBase = null; S.activeWeek = S.thisMon; S.tab = 'plan'; planAdd = null; save(); render({ top: true }); document.getElementById('useup-card')?.scrollIntoView({ block: 'start' }); }
  else if (a === 'useup') { w.useUp ||= {}; if (w.useUp[id]) delete w.useUp[id]; else { w.useUp[id] = true; if (w.pantry[id] === undefined) w.pantry[id] = true; } save(); render(); }
  else if (a === 'pick-shop') pickShop(el.dataset.shop, !!el.closest('#sheet'));
  else if (a === 'shop-sheet') shopSheet();
  else if (a === 'price-wrong') { e.preventDefault(); priceSheet(id); }
  else if (a === 'useup-add') { const wk = S.weeks[el.dataset.week], r = recById(id), room = r && wk ? P.roomFor(r, P.freeSlots(wk.grid, wk === S.weeks[S.thisMon] ? liveDays(wk) : wk.days)) : 0; if (room <= 0) { toast('No room left in that week'); return; } wk.portions[r.id] = Math.min(defaultPortions(r), room); relayout(wk); save(); render(); toast(`${shortName(r)} is in ${weekLabel(el.dataset.week).toLowerCase()}`); }
  else if (a === 'my-shop') { S.settings.myShop = el.dataset.shop; w.shop = el.dataset.shop; save(); haptic('save'); closeSheet(); render(); toast(`Your list is for ${P.SHOP_NAMES[el.dataset.shop]}`); }
  else if (a === 'look') { if (LOOKS[el.dataset.look]) { S.look = el.dataset.look; applyTheme(); save(); if (!refreshSet()) render(); } }
  else if (a === 'loan-clear') { e.preventDefault(); delete S.loan; save(); render(); }
  else if (a === 'whatsnew-seen') { S.seenVersion = APP_VERSION; save(); render(); }
  else if (a === 'adjust-yes') { const d = +el.dataset.kcal; setTargets(S.settings.kcalTarget + d, S.settings.proteinTarget); S.adjSnooze = addDays(todayISO(), 21); save(); render(); toast(`${S.settings.kcalTarget.toLocaleString()} kcal a day. Portions and the shop list resized.`, 3500); }
  else if (a === 'adjust-later') { S.adjSnooze = addDays(todayISO(), 7); save(); render(); }
  else if (a === 'weigh-add') { askNumber('Weight today', '85.4', 'kg').then((v) => { const kg = parseFloat(String(v ?? '').replace(',', '.')); if (v === null) return; if (!(kg >= 30 && kg <= 200)) { toast('Between 30 and 200 kg'); return; } const t = todayISO(); S.weights = (S.weights || []).filter((x) => x.date !== t); S.weights.push({ date: t, kg: Math.round(kg * 10) / 10 }); S.weights.sort((x, y) => x.date.localeCompare(y.date)); S.weights = S.weights.slice(-60); save(); haptic('save'); render(); const o = M.weighInOffer(S.settings, kg, S.weightAsk); if (o) offerWeighIn(o); else toast(`${kg} kg logged`); }); }
  else if (a === 'checkin-start') { const k = el.dataset.week || checkinWeeks()[0] || S.thisMon; checkinStart(k); }
  else if (a === 'checkin-eaten' && CI) { const p = CI.planned[id] || 0; CI.eaten[id] = Math.max(0, Math.min(p, (CI.eaten[id] || 0) + +el.dataset.d)); checkinStep(1); }
  else if (a === 'checkin-frozen' && CI) { CI.frozen[id] = +el.dataset.n; const y = document.getElementById('sheet-inner').scrollTop; checkinStep(1); document.getElementById('sheet-inner').scrollTop = y; }
  else if (a === 'checkin-out' && CI) { CI.out = +el.dataset.n; checkinStep(1); }
  else if (a === 'checkin-left' && CI) { checkinReadInputs(); CI.kept[id] = el.dataset.v; const y = document.getElementById('sheet-inner').scrollTop; checkinStep(2); document.getElementById('sheet-inner').scrollTop = y; }
  else if (a === 'checkin-shop' && CI) { checkinReadInputs(); CI.shop = el.dataset.shop; checkinStep(2); }
  else if (a === 'checkin-portions' && CI) { checkinReadInputs(); CI.portions = el.dataset.p; checkinStep(3); }
  else if (a === 'checkin-next' && CI) { checkinReadInputs(); if (CI.step === 2 && CI.till != null && !(CI.till >= 0 && CI.till < 1000)) { toast('Type the till total in pounds, or leave it'); return; } checkinStep(CI.step + 1); }
  else if (a === 'checkin-skip-till' && CI) { CI.till = null; checkinStep(3); }
  else if (a === 'checkin-back' && CI) { checkinReadInputs(); checkinStep(Math.max(1, CI.step - 1)); }
  else if (a === 'checkin-plan' && CI) {
    checkinReadInputs(); const kg = +CI.weight; if (CI.weight !== '' && !(kg >= 30 && kg <= 200)) { toast('Weight between 30 and 200 kg, or leave it blank'); return; }
    const changed = checkinPreview(), target = checkinTarget(), size = { more: 1.1, less: 0.9 }[CI.portions] || 1; const offer = CI.weight === '' ? null : M.weighInOffer(S.settings, kg, S.weightAsk);
    checkinFinish(); closeSheet(); CI = null;
    const plan = () => {
      const nextPlanned = Object.values(S.weeks[target]?.portions || {}).some((k) => k > 0);
      if (nextPlanned) { S.tab = 'home'; S.activeWeek = target; save(); render({ top: true }); toast('Checked in. Next week is already planned.'); }
      else { S.activeWeek = target; S.tab = 'plan'; planAdd = null; save(); render({ top: true }); autoPlan(1, { changed }); }
    };
    if (offer) offer.kcal = Math.round((offer.kcal * size) / 50) * 50; // "too much / not enough" still counts
    if (offer && (offer.kcal !== S.settings.kcalTarget || offer.prot !== S.settings.proteinTarget)) offerWeighIn(offer).then(plan); else plan(); // asked before the plan, so next week is sized to the answer
  }
  else if (a === 'save-switch') applySave(el.dataset.key);
  else if (a === 'save-all') applySave(null);
  else if (a === 'save-undo') undoSave();
  else if (a === 'open-save') { e.preventDefault(); saveOpen = true; priceOpen = true; render(); document.getElementById('savefold')?.scrollIntoView({ block: 'start' }); }
  else if (a === 'choice-toggle') {
    const it = ingById(el.dataset.choice); const cur = chosenFor(w, it); const v = el.dataset.val;
    const next = cur.includes(v) ? cur.filter((x) => x !== v) : cur.concat([v]);
    if (!next.length) { toast('Keep at least one.'); return; }
    w.choices ||= {}; w.choices[it.id] = next; save(); render();
  }
  else if (a === 'share-list' || a === 'copy-list') {
    const txt = shopListText();
    if (a === 'share-list' && isNative()) { nativeShare({ title: 'Fuel shopping list', text: txt }); return; }
    if (a === 'share-list' && navigator.share) { navigator.share({ title: 'Fuel shopping list', text: txt }).catch(() => {}); return; }
    (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast('List copied. Paste it anywhere.'), () => askText('Copy this list', txt));
  }
  else if (a === 'avoid') { const i = S.settings.avoid.indexOf(id); if (i >= 0) S.settings.avoid.splice(i, 1); else S.settings.avoid.push(id); save(); if (!refreshSet()) render(); }
  else if (a === 'kit') { flipKit(id); if (!refreshSet()) render(); }
  else if (a === 'intro-kit') { flipKit(id); const on = M.kitOf(S.settings).includes(id), n = document.querySelector('#intro .kit-n'); el.classList.toggle('on', on); el.ariaPressed = String(on); if (n) n.innerHTML = kitLine(); haptic('tick'); }
  else if (a === 'allergen') { const on = new Set(S.settings.allergens || []); if (!on.delete(id)) on.add(id); S.settings.allergens = Object.keys(M.ALLERGENS).filter((k) => on.has(k)); save(); if (!refreshSet()) render(); }
  else if (a === 'clash-out') takeOutClashes();
  else if (a === 'saved-vs' || a === 'takeaway-price') {
    const v = el.dataset.v || 'takeaway', use = () => { S.settings.savedVs = v === 'takeaway' ? 'takeaway' : 'meal-deal'; if (v !== 'takeaway') S.settings.savedClubcard = v === 'clubcard'; save(); };
    if (v !== 'takeaway' || (S.settings.takeawayPrice && a === 'saved-vs')) { use(); refreshSet(); return; }
    askNumber('What does a takeaway cost you?', '0.00', '£ each').then((x) => { if (x !== null) { const n = parseFloat(String(x).replace('£', '').replace(',', '.')); if (n >= 1 && n <= 100) { S.settings.takeawayPrice = P.round2(n); use(); } else toast('Between £1 and £100'); } openSet('saved'); });
  }
  else if (a === 'settings') { if (S.tab !== 'settings') S.prevTab = S.tab; S.tab = 'settings'; save(); render({ top: true, anim: 'push' }); }
  else if (a === 'settings-back') { screenBack(); }
  else if (a === 'screen-back') { screenBack(); } // v91: Recipes and Pantry go back to where they were opened from (More, or the Shop fold)
  else if (a === 'install') { if (installEvt) { installEvt.prompt(); installEvt.userChoice.then(() => { installEvt = null; }); } else toast('Use your browser menu: Install app / Add to Home Screen'); }
  else if (a === 'tips-again') { S.tips = {}; save(); haptic('save'); render(); toast('Tips are back on every tab'); }
  else if (a === 'tip-done') { S.tips ||= {}; S.tips[el.dataset.tip] = true; save(); holdPlace(S.tab === 'plan' ? '#pick-head' : '', () => render()); }
  else if (a === 'plan-add') { planAdd = true; render({ top: true }); }
  else if (a === 'plan-week') { planAdd = false; render({ top: true }); }
  // Next-step buttons inside a page. They must not carry data-tab (that lives on the tab bar only), so they name the tab in data-to; data-week also switches week.
  else if (a === 'go-tab') { if (S.tab === 'plan' && el.dataset.to !== 'plan') { firstPaywall(); setTimeout(toTheDoor); } if (el.dataset.week && S.weeks[el.dataset.week]) S.activeWeek = el.dataset.week; if (el.dataset.to !== S.tab) pantryBase = null; const deeper = SUB_SCREENS.includes(el.dataset.to) && !SUB_SCREENS.includes(S.tab); if (deeper) S.prevTab = S.tab; if (el.dataset.to === 'cook') cookView = null; S.tab = el.dataset.to; planAdd = null; save(); render({ top: true, anim: deeper ? 'push' : '' }); if (S.tab === 'lockin') LOCK.opened(); }
  else if (a === 'scroll-pick') { const v = document.getElementById('view'), h = document.getElementById('pick-head'); if (h) v.scrollTo({ top: v.scrollTop + h.getBoundingClientRect().top - v.getBoundingClientRect().top - 6 }); }
  else if (a === 'intro') openIntro();
  else if (a === 'calc-start') { S.settings.calcAsked = true; save(); openRedo(); }
  else if (a === 'calc-no') { S.settings.calcAsked = true; save(); render(); toast('No problem. It is in Settings if you change your mind.', 3500); }
  else if (a === 'calc-close') { closeIntro(); render(); }
  else if (a === 'intro-goal') { INTRO.goal = el.dataset.goal; if (!INTRO.redo) { S.settings.goal = INTRO.goal; bustCaches(); save(); } introStep(2); }
  else if (a === 'intro-sex') { INTRO.body.sex = el.dataset.v; haptic('tick'); el.parentElement.querySelectorAll('.opt').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', b === el); }); }
  else if (a === 'intro-unit') { INTRO.body[el.dataset.k] = el.dataset.v; haptic('tick'); redrawDial(el.dataset.k === 'hu' ? 'height' : 'weight'); }
  else if (a === 'intro-body') { const no = P.bodyProblem(INTRO.body); if (no) { toast(bodyAsk(no), 3500); haptic('warn'); nudgeDial(no); return; } hideHint(); Object.assign(INTRO.body, P.tidyBody(INTRO.body)); introStep(3); }
  else if (a === 'intro-activity') { INTRO.body.activity = el.dataset.v; introStep(4); }
  else if (a === 'intro-targets') { useNumbers(); if (!INTRO.redo) introStep(STEP.people); }
  else if (a === 'intro-budget') { S.settings.budget = +el.dataset.budget; delete S.loan; save(); introStep(STEP.budget + 1); }
  else if (a === 'intro-budget-custom') {
    const l = +document.getElementById('intro-loan-left')?.value, u = document.getElementById('intro-loan-until')?.value;
    const raw = document.getElementById('intro-budget').value.trim();
    if (!raw && (l || u)) { const loan = l && u ? loanBudget(l, u, todayISO()) : null; if (!loan) { toast(l && u ? 'That date has already passed' : 'Fill in both: money left and the date'); return; } if (!budgetOk(loan.perWeek)) { toast(`That is £${loan.perWeek} a week. FU£L plans for £10 to £300, so type a budget instead.`, 4000); return; } S.settings.budget = loan.perWeek; S.loan = { left: l, until: u, perWeek: loan.perWeek, set: todayISO() }; save(); introStep(STEP.avoid); return; }
    const v = raw ? +raw : S.settings.budget; if (!budgetOk(v)) { toast('Type a budget between £10 and £300, or tap one above'); return; } S.settings.budget = v; delete S.loan; save(); introStep(STEP.budget + 1); } // Next with nothing typed keeps the highlighted amount
  else if (a === 'intro-milk') { S.settings.milk = id; bustCaches(); save(); el.parentElement.querySelectorAll('.opt').forEach((b) => b.classList.toggle('on', b === el)); }
  else if (a === 'intro-avoid') { const i = S.settings.avoid.indexOf(id); if (i >= 0) S.settings.avoid.splice(i, 1); else S.settings.avoid.push(id); save(); el.classList.toggle('on'); }
  else if (a === 'intro-avoid-add') { if (addAvoidText('intro-avoid-text')) introStep(STEP.avoid); else toast('Type something first'); }
  else if (a === 'intro-avoid-rm') { removeAvoidText(el.dataset.term); introStep(STEP.avoid); }
  else if (a === 'settings-avoid-add') { if (addAvoidText('settings-avoid-text')) { if (!refreshSet()) render(); } else toast('Type something first'); }
  else if (a === 'settings-avoid-rm') { removeAvoidText(el.dataset.term); if (!refreshSet()) render(); }
  else if (a === 'intro-people') { setPeople(+el.dataset.n); haptic('tick'); introStep(STEP.people + 1); }
  else if (a === 'people') { const was = S.settings.budget; setPeople(+el.dataset.n); if (!refreshSet()) render(); if (S.settings.budget !== was) toast(`Budget is now £${S.settings.budget} a week for ${people() > 1 ? `${people()} people` : 'you'}`, 3500); }
  else if (a === 'intro-like') { flipLike(id); const on = M.likesOf(S.settings).includes(id); el.classList.toggle('on', on); el.ariaPressed = String(on); const go = document.querySelector('#intro .go'); if (go) go.textContent = likesGo(); haptic('tick'); } // the tile itself changes: a redraw would load its photos again
  else if (a === 'like') { flipLike(id); if (!refreshSet()) render(); }
  else if (a === 'intro-next') { introStep(INTRO.step + 1); }
  else if (a === 'intro-back') { introStep(Math.max(1, INTRO.step - 1)); }
  else if (a === 'intro-start') { introStep(1); }
  else if (a === 'cook-view') { cookView = id; render({ top: true, anim: 'push' }); }
  else if (a === 'cook-back') { cookView = null; render({ top: true, anim: 'pop' }); }
  else if (a === 'cook-done') { (w.cooked ||= {})[id] = el.dataset.on === '1'; save(); haptic('save'); if (el.dataset.on === '1') { const left = cookData(w).rs.list.filter((x) => !w.cooked[x.recipe.id]).length; cookView = null; render({ top: true, anim: 'pop' }); toast(left ? `Cooked. ${left} to go` : 'All cooked. Nice work', 2600); } else render(); }
  else if (a === 'cm-done') { const rid = CM.id; const batch = weekCounts(w, { fresh: freshMap(w), skipFresh: true })[rid] > 0; cmClose(); if (batch) { (w.cooked ||= {})[rid] = true; save(); haptic('save'); cookView = null; if (S.tab === 'cook') render({ top: true }); const left = cookData(w).rs.list.filter((x) => !w.cooked[x.recipe.id]).length; toast(left ? `Cooked. ${left} to go` : 'All cooked. Nice work', 2600); } }
  else if (a === 'cook-open') { cookView = id; S.tab = 'cook'; planAdd = null; save(); render({ top: true, anim: 'push' }); }
  else if (a === 'set-sheet') { openSet(el.dataset.sheet); }
  else if (a === 'premium-info') { openSet('premium'); }
  else if (a === 'set-pick') { const k = el.dataset.key, oldGoal = S.settings.goal; S.settings[k] = el.dataset.val; bustCaches(); save(); haptic('save'); closeSheet(); if (k === 'goal' && oldGoal !== S.settings.goal) retarget(S.settings.weight, oldGoal).then(() => { if (S.tab === 'settings') render(); }); }
  else if (a === 'cm-open') { cmOpen(el.dataset.id); }
  else if (a === 'cm-close') { cmClose(); }
  else if (a === 'cm-next') { CM.step += 1; cmRender(); document.querySelector('#cookmode .cm-body')?.scrollTo(0, 0); }
  else if (a === 'cm-back') { CM.step = Math.max(0, CM.step - 1); cmRender(); }
  else if (a === 'cm-timer') { cmTimerStart(+el.dataset.mins); }
  else if (a === 'cm-timer-stop') { cmTimerStop(); cmRender(); }
  else if (a === 'intro-done' || a === 'intro-auto') { S.settings.onboarded = true; S.seenVersion = APP_VERSION; S.tips ||= {}; S.tips.plan = true; /* the last set-up screen just showed the same three steps */ save(); closeIntro(); S.tab = 'plan'; planAdd = null; for (const [k, wk] of Object.entries(S.weeks)) if (!(S.setupFirst && k === S.activeWeek)) relayout(wk); delete S.setupFirst; save(); render({ top: true }); if (a === 'intro-auto') autoPlan(1); }
  else if (a === 'suggest-targets') { const want = P.targetsFor(S.settings), resized = setTargets(want.kcal, want.prot); refreshSet(); haptic('save'); toast(`${S.settings.kcalTarget.toLocaleString()} kcal and ${S.settings.proteinTarget}g protein a day.${resized ? ' Portions resized to match.' : ''}`, 3500); }
  else if (a === 'sinc' || a === 'sdec') { w.snacks[id] = Math.max(0, (w.snacks[id] || 0) + (a === 'sinc' ? 1 : -1)); if (!w.snacks[id]) delete w.snacks[id]; save(); refreshPlan(rowSel(id)); }
  else if (a === 'fresh-default') { if (el.dataset.on === '1') S.freshDefault[id] = true; else delete S.freshDefault[id]; save(); render(); toast(el.dataset.on === '1' ? 'Made fresh each time, not batched' : 'Back on the batch list'); }
  else if (a === 'signout') {
    // "Reset everything" while signed in comes here too: a wipe alone brings the plan straight back from the account.
    askChoice(el.dataset?.why ? 'Reset this phone?' : 'Sign out of this phone?', el.dataset?.why ? [{ value: 'clear', label: 'Sign out and clear this phone', sub: 'You are signed in, so wiping alone would bring your plan straight back. It stays in your account.' }] : [{ value: 'keep', label: 'Sign out', sub: `Your plan stays on this phone${storePremium() ? '. Premium goes with your account: to get it back, sign in again or tap Restore purchases in Settings' : ''}` }, { value: 'clear', label: 'Sign out and clear this phone', sub: 'For a shared or borrowed phone. Your plan stays in your account.', ghost: true }]).then(async (v) => {
      if (!v) return; toast('Signing out…', 4000);
      if (v === 'keep') await Promise.race([pushState(syncable()).catch(() => {}), new Promise((r) => setTimeout(r, 2000))]); // the last save gets two seconds at most
      else if (!(await savedToAccount(4000))) { // clearing deletes this phone's copy, so not before the account has it
        let go; do {
          go = await askChoice('Your latest changes are not in your account yet', [{ value: 'wait', label: 'Wait for them to save', sub: 'Then this phone signs out and clears' }, { value: 'clear', label: 'Sign out and clear anyway', sub: 'Those changes are lost', ghost: true }]);
          if (!go) return; if (go === 'wait') toast('Saving to your account…', 20000);
        } while (go === 'wait' && !(await savedToAccount(20000, true)));
      }
      await signOut();
      if (v === 'clear') { try { localStorage.removeItem(KEY); } catch {} location.reload(); return; }
      gateScreen(); render(); toast('Signed out');
    });
  }
  else if (a === 'delete-account') {
    ask('Delete your account? Your saved plan and your access are removed for good. This cannot be undone.', 'Delete my account', true, paymentsCarryOn(cloud, storePremium())).then(async (ok) => {
      if (!ok) return; toast('Deleting…', 8000);
      try { await deleteAccount(); try { localStorage.removeItem(KEY); localStorage.removeItem('fuel:mate'); } catch {} location.reload(); }
      catch (err) { toast(err?.notInstalled ? 'Deleting from inside the app is not switched on yet. Message us (More → Help and contact) and we will delete your account for you.' : err?.noAnswer ? 'No answer, so we cannot tell if your account was deleted. When you have signal, tap Delete my account again.' : 'Could not delete the account just now. Check your signal and try again.', err?.notInstalled || err?.noAnswer ? 8000 : 4500); }
    });
  }
  else if (a === 'gate-refresh') { recheckAccess(true); }
  else if (a === 'pw-plan') { if (PW.busy) return; if (PW.plan !== el.dataset.plan) haptic('tick'); PW.plan = el.dataset.plan; PW.note = null; if (el.closest('#gate')) gateScreen(); else renderPaywall(); document.querySelector(`${el.closest('#gate') ? '#gate' : '#paywall'} [data-plan="${PW.plan}"]`)?.focus({ preventScroll: true }); }
  else if (a === 'pw-close') { closePaywall(); }
  else if (a === 'pw-more') { pwMore(el); }
  else if (a === 'pw-retry') { PW.note = null; pwLoad(); renderPaywall(); }
  else if (a === 'pw-buy' || a === 'iap-buy') { pwBuy(el); }
  else if (a === 'paywall') { paywall(el.dataset.why || ''); }
  else if (a === 'pw-read') { try { sessionStorage.setItem('fuel:pw', JSON.stringify({ why: PW.why, plan: PW.plan })); } catch {} } // a page of its own: coming back starts the app again
  else if (a === 'web-manage') { if (/^iap:/.test(cloud.planSource || '')) window.open(iapManageURL(), '_blank'); else if (CONFIG.BILLING_PORTAL_URL) window.open(CONFIG.BILLING_PORTAL_URL, '_blank', 'noopener'); else location.href = 'support.html'; }
  else if (a === 'iap-manage') { if (iapMock()) toast('Test build. In the real app this opens your Apple subscriptions, where you can cancel.', 4500); else window.open(iapManageURL(), '_blank'); }
  else if (a === 'mock-act') { mockAction(el.dataset.kind).then(() => { render(); refreshSet(); toast({ cancel: 'Test: it will not renew', end: 'Test: jumped to the end of the period', reset: 'Test: purchases forgotten (a fresh Apple ID)' }[el.dataset.kind] || 'Done', 3000); }); }
  else if (a === 'iap-restore') { if (!iapReady()) { toast('Buying is not switched on in this build yet.', 4000); return; } el.disabled = true; toast('Checking with the App Store…', 8000); iapRestore().then((r) => iapDone(r, el, 'No subscription found for this Apple ID.')); }
  else if (a === 'buy') { S.buyStarted = Date.now(); save(); el.style.pointerEvents = 'none'; el.style.opacity = '.6'; setTimeout(() => { el.style.pointerEvents = ''; el.style.opacity = ''; }, 4000); } // one checkout page per tap, however fast you tap
  else if (a === 'web-pick') { S.pendingBuy = { plan: PW.plan, how: el.dataset.how }; save(); closePaywall(); accountSheet('signup', `Make an account first, so Premium is saved to it and works on any phone. Your card goes in on the next screen, on Stripe.${el.dataset.how === 'trial' ? ' Nothing is taken today.' : ''}`); }
  else if (a === 'door-back') { S.trial.asked = false; S.tab = 'plan'; save(); gateScreen(); render({ top: true }); }
  else if (a === 'auth-mode') { e.preventDefault(); S.authMode = el.dataset.mode; if (el.closest('#sheet')) accountSheet(el.dataset.mode); else gateScreen(); }
  else if (a === 'auth-forgot') {
    e.preventDefault(); const f = el.closest('form') || document.getElementById('signin-form'); const email = f?.email?.value?.trim(); const msg = f?.querySelector('#signin-msg');
    const show = (cls, text) => { if (msg) { msg.hidden = false; msg.className = `signin-msg ${cls}`; msg.textContent = text; } else toast(text); };
    if (!email) { show('bad', 'Type your email first.'); return; }
    resetPassword(email).then(() => show('ok', `Reset link sent to ${email}. It can take a few minutes; check spam.`)).catch((err) => show('bad', `Couldn't send a reset link: ${err.message}`));
  }
  else if (a === 'newpass-skip') { try { localStorage.removeItem('fuel:newpass'); } catch {} closeSheet(); }
  else if (a === 'gate-retry') { location.reload(); }
  else if (a === 'trial') { if (tiered()) paywall('pill'); else { trialSheet(); refreshMates(); } }
  else if (a === 'buy-open') { closeSheet(); if (tiered()) paywall('upgrade'); else buySheet(); }
  else if (a === 'account') { accountSheet(el.dataset.mode || 'signup'); }
  else if (a === 'mates-share') { shareMates(); }
  else if (a === 'autoplan') { autoPlan(+(el.dataset.seed || 1)); }
  else if (a === 'autoplan-keep') { closeSheet(); firstPaywall(); }
  else if (a === 'share-week') { PLANS.sheet(); }
  else if (/^(pv|sp)-/.test(a)) { PLANS.action(a, el); }
  else if (/^lk-/.test(a)) { LOCK.action(a, el); }
  else if (a === 'code-sheet') { openSheet(`<h3>Have a code?</h3><p class="small muted" style="margin:0 0 10px">From a friend, a club, a creator or the founder.</p><form id="code-form"><input class="field" id="gate-code" name="code" required maxlength="40" placeholder="ENTER CODE" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go" style="width:100%;font-size:18px;letter-spacing:.06em"><button class="btn block" type="submit" style="margin-top:10px">Use it</button><div id="code-msg" class="signin-msg" hidden></div></form><button class="btn ghost block" data-action="close-sheet" style="margin-top:8px">Close</button>`); }
  else if (a === 'copy-link') { navigator.clipboard?.writeText(el.dataset.url).then(() => toast('Link copied'), () => showText('Your link', el.dataset.url)); }
  else if (a === 'plan-more') { planMore = !planMore; justAdded.clear(); render(); if (planMore) document.getElementById('more-meals')?.scrollIntoView({ block: 'start' }); }
  else if (a === 'plan-filter') { S.planFilter = el.dataset.filter; S.ideaTag = ''; planMore = false; justAdded.clear(); save(); const t = document.getElementById('pick-tabs'); const was = t && t.getBoundingClientRect().top <= 1; render(); if (was) document.getElementById('pick-tabs')?.scrollIntoView({ block: 'start' }); }
  else if (a === 'add-snacks') { S.planFilter = 'snack'; planAdd = true; save(); render({ top: true }); }
  else if (a === 'pick-add') { const r = recById(id); const room = r ? P.roomFor(r, P.freeSlots(w.grid, liveDays(w))) : 0; if (!r || room <= 0) { toast('Your week is full'); return; } if (!inLibrary(r.id)) { S.library.push(r.id); justAdded.add(r.id); } w.portions[r.id] = Math.min(defaultPortions(r), room); relayout(); refreshPlan(rowSel(r.id)); toast(`${shortName(r)} × ${w.portions[r.id]} in your week`); }
  else if (a === 'snack-add') { const r = recById(id); if (!r) return; w.snacks[r.id] = toCome(w); save(); refreshPlan(rowSel(r.id)); }
  else if (a === 'cup-tick') { const id = el.dataset.id; if (cup.ids.has(id) && w.pantry[id] !== undefined) { delete w.pantry[id]; delete (w.useUp || {})[id]; cup.ids.delete(id); } else { w.pantry[id] = true; cup.ids.add(id); } save(); holdPlace('.cupcheck', () => render()); const t = tillNow(w); if (t) toast(`Shop is now ${P.gbp(t.total)}`); } // the price card has scrolled away by now, so say the new price where the thumb is
  else if (a === 'cup-done') { const off = cup.base === null ? 0 : P.round2(cup.base - (tillNow(w)?.total ?? cup.base)); w.cupChecked = true; save(); render(); toast(off > 0 ? `Cupboard checked. ${P.gbp(off)} off your shop.` : 'Cupboard checked'); }
  else if (a === 'cup-open') { cupOpen = true; holdPlace('.cupcheck', () => render()); }
  else if (a === 'go-pantry') { e.preventDefault(); pantryBase = null; S.prevTab = S.tab; S.tab = 'pantry'; save(); render({ top: true }); }
  else if (a === 'go-ideas') { if (!SUB_SCREENS.includes(S.tab)) S.prevTab = S.tab; S.tab = 'recipes'; S.ideasOpen = true; save(); render({ top: true }); }
  else if (a === 'ideas-toggle') { S.ideasOpen = !S.ideasOpen; save(); render(); }
  else if (a === 'idea-tag') { S.ideaTag = el.dataset.tag; save(); holdPlace('#more-meals, #ideas', () => render()); }
  else if (a === 'lib-add') { if (!S.library.includes(id)) S.library.push(id); save(); closeSheet(); render(); toast('Added to your recipes'); }
  else if (a === 'lib-remove') {
    const go = () => { S.library = S.library.filter((x) => x !== id); for (const wk of Object.values(S.weeks)) { delete wk.portions[id]; delete wk.snacks?.[id]; relayout(wk); } save(); closeSheet(); render(); toast('Removed from your recipes'); };
    const inPlan = [S.thisMon, S.nextMon].map((k) => [k, (S.weeks[k]?.portions[id] || 0) + (S.weeks[k]?.snacks?.[id] || 0)]).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${weekLabel(k).toLowerCase()}`);
    if (inPlan.length) ask(`Remove ${recById(id)?.name || 'this'} from your recipes? It also comes out of your plan: ${inPlan.join(', ')}.`, 'Remove', true).then((ok) => { if (ok) go(); }); else go(); // it takes planned meals with it, so ask
  }
  else if (a === 'clear-pantry') { ask(`Untick everything for ${weekLabel(S.activeWeek).toLowerCase()}? Everything your meals need goes back on the shop list.`, 'Untick all').then((ok) => { if (ok) { const had = Object.keys(w.pantry); w.pantry = {}; w.useUp = {}; had.forEach(dropUseBy); useByOpen.clear(); save(); render(); toast('Pantry cleared'); } }); }
  else if (a === 'clear-week') { ask(`Clear every meal and snack from ${weekLabel(S.activeWeek).toLowerCase()}?`, 'Clear week', true).then((ok) => { if (ok) { w.portions = {}; w.snacks = {}; w.ticks = {}; w.cooked = {}; delete w.done; delete w.skipped; P.layWeek(w, REC()); save(); planAdd = null; render({ top: true }); } }); }
  else if (a === 'cannot-save-ok') { cannotSaveSeen = true; drawCannotSave(); }
  else if (a === 'close-sheet') dismissSheet();
  else if (a === 'cell' && picked) { dropPicked(el); }
  else if (a === 'cell' && isPast(+el.dataset.day)) { pastCell(w, +el.dataset.day, el.dataset.slot); }
  else if (a === 'cell') {
    const day = +el.dataset.day, slot = el.dataset.slot;
    const cur = w.grid[day][slot];
    const planned = Object.keys(w.portions).map(recById).filter(Boolean);
    const eats = REC().filter(canSuggest), pool = premium() ? eats : poolFor(eats, (r) => r.core || inLibrary(r.id)), others = pool.filter((r) => !w.portions[r.id]); // the free version swaps within its own recipes, as the planner does
    const locked = eats.filter((r) => !w.portions[r.id]).length - others.length;
    const opt = (r) => `<option value="${r.id}" ${cur === r.id ? 'selected' : ''}>${esc(r.name)}</option>`;
    const tubs = Object.entries(S.tubs).filter(([, n]) => n > 0);
    const tubOpts = tubs.map(([id, n]) => `<option value="tub:${id}" ${cur === 'tub:' + id ? 'selected' : ''}>${esc(recById(id)?.name || id)} · freezer tub (${n} left)</option>`).join('');
    const r = P.isRecipeCell(cur) ? recById(cur) : null;
    const freshRow = r && r.cookMinutes > 0 && P.beforeCook(day, slot, w.cookDay) ? `<p class="small muted">Eaten before the ${DAY_FULL[w.cookDay]} cook, so it is made fresh on the day.</p>` : r && r.cookMinutes > 0 ? `<label class="check"><input type="checkbox" id="cell-fresh" ${w.fresh[`${day}-${slot}`] ? 'checked' : ''}><span>Make this one fresh on the day<span class="sub">Left out of the batch cook; still on the shop list.</span></span></label>` : '';
    const has = P.isRecipeCell(cur) || P.isTub(cur);
    const quick = `<div class="cellquick">${has ? `<button class="btn ghost" data-action="cell-move" data-day="${day}" data-slot="${slot}"><b>Move it</b><span>then tap its new slot</span></button>` : ''}${P.isOut(cur) ? `<button class="btn ghost" data-action="cell-unskip" data-day="${day}" data-slot="${slot}"><b>Un-skip</b><span>make this slot free again</span></button>` : `<button class="btn ghost" data-action="cell-skip" data-day="${day}" data-slot="${slot}"><b>Skip this meal</b><span>nothing is bought for it</span></button>`}</div>`;
    openSheet(`<h3>${P.DAYS[day]} ${slot}</h3>${quick}<label class="field">${has ? 'Or swap it for' : 'Or put a meal here'}<select id="cell-pick"><option value="" ${!cur ? 'selected' : ''}>— empty —</option><option value="out" ${P.isOut(cur) ? 'selected' : ''}>Skip this meal (or eating out)</option>${tubOpts ? `<optgroup label="From the freezer">${tubOpts}</optgroup>` : ''}<optgroup label="Picked this week">${planned.map(opt).join('')}</optgroup><optgroup label="Everything else">${others.map(opt).join('')}</optgroup></select></label>${locked ? `<button class="btn ghost block" data-action="paywall" data-why="library" style="margin:0 0 10px">More ideas · ${locked}${lockMark()}</button>` : ''}${freshRow}<button class="btn block" data-action="cell-set" data-day="${day}" data-slot="${slot}">Set</button>`);
  } else if (a === 'cell-move') { // same as press-and-hold: lift it, then the next tap on the grid is where it goes
    const c = cellAt(+el.dataset.day, el.dataset.slot); closeSheet(); if (c) { pickUp(c); c.scrollIntoView({ block: 'nearest' }); }
  } else if (a === 'cell-skip') { document.getElementById('cell-pick').value = 'out'; document.querySelector('#sheet [data-action="cell-set"]').click();
  } else if (a === 'cell-unskip') { document.getElementById('cell-pick').value = ''; document.querySelector('#sheet [data-action="cell-set"]').click();
  } else if (a === 'cell-set') {
    const day = +el.dataset.day, slot = el.dataset.slot, val = document.getElementById('cell-pick').value || null;
    const key = `${day}-${slot}`; const cur = w.grid[day][slot];
    const freshBox = document.getElementById('cell-fresh');
    const apply = () => {
      if (P.isTub(cur) && val !== cur) S.tubs[P.tubRecipe(cur)] = (S.tubs[P.tubRecipe(cur)] || 0) + 1; // putting a tub back
      if (P.isTub(val) && val !== cur) { const rid = P.tubRecipe(val); if (!(S.tubs[rid] > 0)) { toast('No tubs of that left'); return; } S.tubs[rid] -= 1; }
      w.grid[day][slot] = val;
      if (freshBox && val === cur) { if (freshBox.checked) w.fresh[key] = true; else delete w.fresh[key]; } else delete w.fresh[key];
      portionsFromGrid(); closeSheet(); refreshPlan();
    };
    const cooked = cookDate(w, S.activeWeek) <= iso(new Date()); // the batch cook for this week has been and gone
    const spare = P.isOut(val) && P.isRecipeCell(cur) && recById(cur)?.cookMinutes > 0 && cooked ? tubNow(w, S.activeWeek, day, slot) : null;
    if (spare && (spare.frozen || spare.freeze)) {
      closeSheet();
      askChoice(`Have you already cooked that ${shortName(recById(cur)).toLowerCase()}?`, [{ value: 'yes', label: 'Yes, it\'s cooked', sub: 'The spare portion goes in your freezer for another week' }, { value: 'no', label: 'No, just skip it', sub: 'Nothing is bought for it', ghost: true }]).then((pick) => { if (!pick) return; if (pick === 'yes') { S.tubs[cur] = (S.tubs[cur] || 0) + 1; w.grid[day][slot] = 'out'; delete w.fresh[key]; portionsFromGrid(); refreshPlan(); } else apply(); });
      return;
    }
    apply();
  } else if (a === 'open-recipe') { const r = recById(id); if (r) openSheet(recipeDetail(r)); }
  else if (a === 'tweak-open') { openSheet(tweakSheet(id)); }
  else if (a === 'tweak-done') { const r = recById(id); for (const wk of Object.values(S.weeks)) relayout(wk); if (r) openSheet(recipeDetail(r)); else closeSheet(); render(); }
  else if (a === 'tweak-reset') { delete (S.tweaks || {})[id]; bustCaches(); save(); if (isLocked()) { render(); openSheet(recipeDetail(recById(id))); } else openSheet(tweakSheet(id)); }
  else if (a === 'tweak-rm-add') { setTweak(id, (t) => t.add.splice(+el.dataset.i, 1)); openSheet(tweakSheet(id)); }
  else if (a === 'tweak-swap') { const from = el.dataset.from, to = el.dataset.to; setTweak(id, (t) => { if (!t.drop.includes(from)) t.drop.push(from); t.add = t.add.filter((x) => x.for !== from); if (to) t.add.push({ id: to, qty: +el.dataset.qty, for: from }); }); openSheet(tweakSheet(id)); }
  else if (a === 'tweak-add') { const iid = document.getElementById('tweak-add-id').value, q = +document.getElementById('tweak-add-qty').value; if (!(q > 0)) { toast('Type how much per portion'); return; } setTweak(id, (t) => t.add.push({ id: iid, qty: q })); openSheet(tweakSheet(id)); }
  else if (a === 'add-portion') { w.portions[id] = (w.portions[id] || 0) + 1; relayout(); closeSheet(); S.tab = 'plan'; planAdd = null; render({ top: true }); }
  else if (a === 'delete-recipe') { ask('Delete this recipe?', 'Delete', true).then((ok) => { if (ok) { S.customRecipes = S.customRecipes.filter((r) => r.id !== id); delete S.tweaks?.[id]; delete S.freshDefault[id]; bustCaches(); for (const wk of Object.values(S.weeks)) { delete wk.portions[id]; relayout(wk); } closeSheet(); render(); } }); }
  else if (a === 'add-recipe') { openSheet(recipeForm()); addIngRow(); }
  else if (a === 'add-link') openSheet(linkForm());
  else if (a === 'inbox-rm') { S.inbox.splice(+el.dataset.i, 1); save(); render(); }
  else if (a === 'inbox-copy') {
    const txt = 'Please add these to Fuel as priced recipes:\n' + S.inbox.map((x) => `- ${x.url}${x.note ? ` (${x.note})` : ''}`).join('\n');
    (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast('Copied. Paste it to Claude.'), () => showText('Copy this and paste it to Claude', txt));
  }
  else if (a === 'add-ing-row') addIngRow();
  else if (a === 'rm-row') el.closest('.ing-row').remove();
  else if (a === 'new-ingredient') { const inner = document.getElementById('sheet-inner'), recipe = [...inner.childNodes]; openSheet(newIngredientForm(), () => { openSheet(''); inner.append(...recipe); }); } // the half-typed recipe is put aside as it is, and comes back however this one closes
  else if (a === 'export') {
    const txt = JSON.stringify(Object.fromEntries(BACKUP.map((k) => [k, S[k]])));
    (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast('Backup copied. Paste it somewhere safe.'), () => showText('Copy this backup', txt));
  } else if (a === 'import') {
    askText('Paste your backup', 'Paste the backup text here').then((txt) => { if (!txt) return; const was = JSON.stringify(S), tab = S.tab; try { const raw = JSON.parse(txt); if (!raw || typeof raw !== 'object' || !raw.weeks || !raw.settings) throw new Error('not a backup'); const pick = {}; for (const k of BACKUP) if (k in raw) pick[k] = raw[k]; Object.assign(S, cleanState(pick)); if (typeof S.activeWeek !== 'string') S.activeWeek = null; bustCaches(); setupWeeks(() => {}); planAdd = null; applyTheme();
      for (const t of ['home', 'plan', 'shop', 'cook', 'pantry', tab]) { S.tab = t; render(); } save(); toast('Backup restored'); // every page is drawn once before it is kept: a damaged backup would leave an empty screen at every launch
    } catch { for (const k of Object.keys(S)) delete S[k]; Object.assign(S, JSON.parse(was)); bustCaches(); applyTheme(); render(); toast('That did not look like a backup. Nothing was changed.'); } });
  } else if (a === 'reset') { ask('Wipe plans, pantry and your own recipes on this phone?', 'Wipe', true).then((ok) => { if (ok) { localStorage.removeItem(KEY); location.reload(); } }); }
}
function addIngRow() { if (halfRecipe) { document.getElementById('sheet-inner').replaceChildren(...halfRecipe); halfRecipe = null; return; } // the form was just opened again: what was typed in it comes back, rows and all
  const t = document.getElementById('ing-row-t'); document.getElementById('ing-rows').appendChild(t.content.cloneNode(true)); }
// Ticking/unticking an ingredient in the "change the ingredients" sheet.
function onTweakChange(e) {
  const td = e.target.closest('[data-tweak-drop]'); if (!td) return false;
  const rid = e.target.closest('.sheet-inner')?.querySelector('[data-action="tweak-done"]')?.dataset.id;
  if (rid) { setTweak(rid, (t) => { const i = t.drop.indexOf(td.dataset.tweakDrop); if (td.checked) { if (i >= 0) t.drop.splice(i, 1); t.add = t.add.filter((x) => x.for !== td.dataset.tweakDrop); } else if (i < 0) t.drop.push(td.dataset.tweakDrop); }); openSheet(tweakSheet(rid)); }
  return true;
}
function onChange(e) {
  const t = e.target; const w = W();
  if (t.dataset.tick && w.bought?.[t.dataset.tick]) w.bought[t.dataset.tick].again = t.checked; // a line that had opened again: see noteBought
  if (t.dataset.pick) {
    const r = recById(t.dataset.pick);
    const room = P.roomFor(r, P.freeSlots(w.grid, liveDays(w)));
    if (t.checked) { if (room <= 0) { t.checked = false; return; } if (!inLibrary(r.id)) { S.library.push(r.id); justAdded.add(r.id); toast('Added to your meals'); } w.portions[r.id] = Math.min(defaultPortions(r), room); } else delete w.portions[r.id]; // a tick under "More meals" adds the recipe to your list as well as your week
    relayout(); refreshPlan(rowSel(r.id));
  }
  else if (t.dataset.snackPick) { const r = recById(t.dataset.snackPick); if (t.checked) w.snacks[r.id] = toCome(w); else delete w.snacks[r.id]; save(); refreshPlan(rowSel(r.id)); }
  else if (t.dataset.tick) { const k = t.dataset.tick, on = t.checked, what = t.dataset.what || 'Item', was = !!w.done; w.ticks[k] = on; shopDone(w); save(true); haptic(!was && w.done ? 'save' : 'tap'); render(); if (on) showUndo(`In the trolley: ${what}`, () => { w.ticks[k] = false; shopDone(w); save(true); render(); }); else hideUndo(); } // redraw only when the shop becomes done or stops being done (green box, tick on the Shop tab); the old test compared after the change, so it never fired
  else if (t.dataset.cookgot) { if (t.checked) cookGot.add(t.dataset.cookgot); else cookGot.delete(t.dataset.cookgot); t.closest('label')?.classList.toggle('done', t.checked); haptic('tick'); }
  else if (t.dataset.alwaysShop) { if (t.checked) S.settings.preferredShop = t.dataset.alwaysShop; else delete S.settings.preferredShop; save(); haptic('tick'); }
  else if (t.dataset.settingBool) { S.settings[t.dataset.settingBool] = t.checked; bustCaches(); save(); haptic('tick'); if (t.dataset.settingBool === 'remind') applyReminders(true); if (t.dataset.settingBool === 'preferThigh' && isLocked()) render(); } // left on when Premium ended: it can be switched off, then the padlock is back
  else if (t.dataset.settingStr) {
    // Goal moves the calorie and protein targets (and so the portions) in place; milk and the rest just redraw.
    const k = t.dataset.settingStr, oldGoal = S.settings.goal; S.settings[k] = t.value; bustCaches(); save();
    if (k === 'goal') retarget(S.settings.weight, oldGoal); else render();
  }
  else if (t.dataset.pantry) {
    // Redraw just this row from the one row builder (the old hand-patching deleted the wrong line when you unticked).
    const id = t.dataset.pantry; const hadDate = !!(S.useBy || {})[id];
    if (t.checked) w.pantry[id] = true; else { delete w.pantry[id]; delete (w.useUp || {})[id]; dropUseBy(id); useByOpen.delete(id); } save();
    if (hadDate && !t.checked) { holdPlace(`[data-prow="${CSS.escape(id)}"]`, () => render()); return; }
    const it = ingById(id); const rowEl = t.closest('.check'); if (it && rowEl) { rowEl.outerHTML = pantryRow(it); document.querySelector(`input[data-pantry="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); }
    refreshPantryPrice(); refreshPantryCount();
  }
  else if (t.dataset.useby !== undefined) { // optional use-by date: update the chip and banner in place so the iPhone date picker is not closed mid-use
    const id = t.dataset.useby; S.useBy ||= {}; if (/^\d{4}-\d{2}-\d{2}$/.test(t.value)) S.useBy[id] = t.value; else delete S.useBy[id]; save();
    const slot = t.closest('.check')?.querySelector('.datechip-slot'); if (slot) slot.innerHTML = useByChip(id); const b = document.getElementById('useby-banner'); if (b) b.innerHTML = useByInner('pantry');
  }
  else if (t.dataset.pantryQty !== undefined) { const v = parseFloat(t.value), box = v <= 0 && t.closest('.prow')?.querySelector('input[data-pantry]'); if (box) { box.checked = false; onChange({ target: box }); return; } w.pantry[t.dataset.pantryQty] = Number.isFinite(v) && v > 0 ? v : true; save(); refreshPantryPrice(); } // 0 = none left, the same as taking the tick off
  else if (t.dataset.setting) {
    const k = t.dataset.setting, v = +t.value || 0, oldWeight = S.settings.weight;
    if (k === 'weight' && !(v >= 30 && v <= 200)) { t.value = oldWeight || ''; toast('Enter a weight between 30 and 200 kg'); return; }
    S.settings[k] = v; bustCaches(); if (W() && W().done) shopDone(W()); save();
    if (k === 'weight') { retarget(oldWeight, S.settings.goal); return; } // a new weight moves the targets, same as a new goal
    const mp = document.getElementById('macro-preview'); if (mp) mp.innerHTML = macroPreview(S.settings.kcalTarget, S.settings.proteinTarget);
  }
}
function onInput(e) {
  if (['proteinTarget', 'kcalTarget'].includes(e.target.dataset.setting)) {
    const k = e.target.dataset.setting, v = +e.target.value; const b = e.target.closest('label').querySelector('b'); if (b) b.textContent = k === 'kcalTarget' ? v.toLocaleString() : v + 'g';
    const p = k === 'proteinTarget' ? v : S.settings.proteinTarget, c = k === 'kcalTarget' ? v : S.settings.kcalTarget;
    const mp = document.getElementById('macro-preview'); if (mp) mp.innerHTML = macroPreview(c, p); return;
  }
  const t = e.target;
  if (t.dataset.search !== undefined) { S.search = t.value; refreshCard(renderRecipes); }
  else if (t.dataset.pantrySearch !== undefined) { S.pantrySearch = t.value; const keep = document.activeElement; render(); const inp = document.querySelector('[data-pantry-search]'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }
  else if (t.dataset.planSearch !== undefined) { S.planSearch = t.value; const pick = document.getElementById('plan-pick'); if (pick) pick.innerHTML = planPickHtml(); else render(); }
  else if (t.dataset.extraSearch !== undefined) { const tmp = document.createElement('div'); tmp.innerHTML = extrasSheet(t.value); document.getElementById('extra-list').innerHTML = tmp.querySelector('#extra-list').innerHTML; }
}
// Redraw the cards and leave the rest alone, so the search box keeps its keyboard. All of them: your recipes come after the meal ideas when those are open.
function refreshCard(fn) { const tmp = document.createElement('div'); tmp.innerHTML = fn(); const made = tmp.querySelectorAll('.card'); document.getElementById('view').querySelectorAll('.card').forEach((c, i) => { if (made[i]) c.innerHTML = made[i].innerHTML; }); }
// The id of a recipe or food typed in by hand: the same name is the same one, typed over. Two different names never share an id, even with no a to z in them.
function ownId(name, list) {
  const same = list.find((x) => (x.name || '').toLowerCase() === name.toLowerCase()); if (same) return same.id;
  const base = ('c_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_')).slice(0, 76); let id = base; for (let n = 2; list.some((x) => x.id === id); n++) id = `${base}_${n}`; return id;
}
function onSubmit(e) {
  e.preventDefault();
  const f = e.target; const fd = new FormData(f);
  if (f.id === 'price-form') { sendPrice(f); return; }
  if (/^lk-/.test(f.id)) { LOCK.submit(f, fd); return; }
  if (f.id === 'set-num') {
    const k = f.dataset.key, v = parseFloat(String(fd.get('v')).replace(',', '.')), oldWeight = S.settings.weight;
    if (k === 'weight' && !(v >= 30 && v <= 200)) { toast('Enter a weight between 30 and 200 kg'); haptic('warn'); return; }
    if (k === 'budget' && !(v >= 1 && v <= 1000)) { toast('Enter a budget in pounds'); haptic('warn'); return; }
    S.settings[k] = k === 'weight' ? Math.round(v * 10) / 10 : Math.round(v); bustCaches(); if (W() && W().done) shopDone(W()); save(); haptic('save'); closeSheet();
    if (k === 'weight' && oldWeight !== S.settings[k]) retarget(oldWeight, S.settings.goal).then(() => { if (S.tab === 'settings') render(); });
    return;
  }
  if (f.id === 'signin-form') {
    const email = String(fd.get('email') || '').trim().toLowerCase().slice(0, 254); const password = String(fd.get('password') || '');
    const mode = f.dataset.mode || 'signin';
    const msg = f.querySelector('#signin-msg'); const b = f.querySelector('button[type=submit]'); const label = b.textContent;
    const show = (cls, text) => { if (msg?.isConnected) { msg.hidden = false; msg.className = `signin-msg ${cls}`; msg.textContent = text; } else toast(text); };
    if (b.disabled) return; // a second tap while the first is still going
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { show('bad', 'That email address does not look right.'); return; }
    if (mode === 'signup' && badPassword(password)) { show('bad', badPassword(password)); return; }
    if (!password || password.length > 72) { show('bad', password ? 'That password is too long (72 characters at most).' : 'Type your password.'); return; }
    b.disabled = true; b.textContent = mode === 'signup' ? 'Creating…' : 'Signing in…';
    (mode === 'signup' ? signUp(email, password) : signIn(email, password))
      .then(() => { show('ok', mode === 'signup' ? 'Account created. Loading…' : 'Signed in. Loading…'); })
      .catch((err) => {
        b.disabled = false; b.textContent = label; const m = String(err.message || '');
        const friendly = /invalid login/i.test(m) ? 'Wrong email or password. New here? Tap "Create an account".'
          : /already registered|already exists/i.test(m) ? 'That email already has an account. Sign in instead.'
          : /password.*(short|least|characters)/i.test(m) ? 'Password needs to be at least 8 characters.'
          : /rate limit/i.test(m) ? 'Too many attempts. Wait a minute and try again.'
          : /invalid/i.test(m) ? 'That email address doesn\'t look right.' : m;
        show('bad', friendly);
      });
    return;
  }
  if (f.id === 'resetagain-form') { f.querySelector('button').click(); return; }
  if (f.id === 'newpass-form') {
    const password = String(fd.get('password') || ''); const msg = f.querySelector('#newpass-msg'); const b = f.querySelector('button[type=submit]');
    const show = (cls, text) => { msg.hidden = false; msg.className = `signin-msg ${cls}`; msg.textContent = text; };
    if (b.disabled) return; if (badPassword(password) || password.length > 72) { show('bad', badPassword(password) || 'That password is too long.'); return; }
    b.disabled = true; b.textContent = 'Saving…';
    updatePassword(password).then(() => {
      haptic('save'); if (!f.isConnected || document.getElementById('sheet').hidden) { toast('Password saved.'); return; }
      document.getElementById('sheet-inner').innerHTML = `<h3>Password saved</h3><p style="margin:0 0 14px"><b>Using the FU£L app?</b> Go back to it now and sign in with your new password. You are signed in on this page too.</p><button class="btn block" data-action="close-sheet">Done</button>`; // the link opens the website, so an app user is still signed out over there
    }).catch((err) => { b.disabled = false; b.textContent = 'Save password'; show('bad', /same|different/i.test(err.message || '') ? 'Pick a password you have not used here before.' : /Retryable/.test(err.name || '') ? 'Could not reach the server. Check your signal and tap Save password again.' : 'Could not save that. Try again, or ask for a new reset link.'); });
    return;
  }
  if (f.id === 'code-form') {
    const code = String(fd.get('code') || '').trim().slice(0, 40); const msg = f.querySelector('#code-msg'); const b = f.querySelector('button[type=submit]');
    const show = (cls, text) => { msg.hidden = false; msg.className = `signin-msg ${cls}`; msg.textContent = text; };
    if (b.disabled) return; if (!code) { show('bad', 'Type your code.'); return; }
    b.disabled = true;
    redeemCode(code).then((d) => { show('ok', `Code accepted. You have ${d.plan === 'founder' ? 'founder access' : 'full access'}${d.expires_at ? ` until ${fmtDate(String(d.expires_at).slice(0, 10))}` : ''}.`); setTimeout(() => { closeSheet(); gateScreen(); render(); }, 900); })
      .catch((err) => { b.disabled = false; show('bad', err.message || 'Code not accepted'); });
    return;
  }
  if (f.id === 'link-form') {
    const url = String(fd.get('url') || '').trim().slice(0, 600); if (!/^https?:\/\/\S+$/i.test(url)) { toast('Paste a link that starts with https://'); return; }
    S.inbox = (S.inbox || []).slice(-199).concat([{ url, note: String(fd.get('note') || '').trim().slice(0, 300), added: new Date().toISOString().slice(0, 10) }]);
    save(); closeSheet(); render(); return;
  }
  if (f.id === 'ing-form') {
    const name = String(fd.get('name') || '').trim().slice(0, 80); if (!name) { toast('Give it a name.'); return; } const id = ownId(name, S.customIngredients);
    S.customIngredients = S.customIngredients.filter((i) => i.id !== id).concat([{ id, name, unit: fd.get('unit'), protein: +fd.get('protein') || 0, category: fd.get('category'), store: fd.get('store'), packs: [] }]);
    bustCaches(); save(); closeSheet(); // back to the recipe, whose lists were made before this ingredient was
    for (const list of [...document.getElementById('ing-rows').querySelectorAll('select'), document.getElementById('ing-row-t').content.querySelector('select')]) if (![...list.options].some((o) => o.value === id)) list.add(new Option(`${name} (${fd.get('unit')})`, id));
    return;
  }
  if (f.id === 'recipe-form') {
    const name = String(fd.get('name') || '').trim().slice(0, 80); if (!name) { toast('Give it a name.'); return; } const id = ownId(name, S.customRecipes);
    const slots = fd.getAll('slot'); if (!slots.length) { toast('Pick at least one slot.'); return; }
    const ings = [...f.querySelectorAll('.ing-row')].map((r) => ({ id: r.querySelector('[name=ing]').value, qty: +r.querySelector('[name=qty]').value })).filter((x) => x.qty > 0);
    if (!ings.length) { toast('Add at least one ingredient.'); return; }
    const method = String(fd.get('method') || '').slice(0, 8000).split('\n').map((s) => s.trim().slice(0, 1500)).filter(Boolean).slice(0, 60);
    const r = { id, name, slots, cold: !!fd.get('cold'), reheat: fd.get('reheat'), fridgeDays: +fd.get('fridgeDays') || 0, freezer: !!fd.get('freezer'), cookMinutes: +fd.get('cookMinutes') || 0, equipment: [], source: String(fd.get('source') || '').trim().slice(0, 80) || 'yours', ingredients: ings, method, notes: '' };
    delete S.tweaks?.[id]; // it starts as typed, not with the edits of an older recipe of the same name
    S.customRecipes = S.customRecipes.filter((x) => x.id !== id).concat([r]); if (S.library && !S.library.includes(id)) S.library.push(id); bustCaches(); save(); closeSheet(); render(); toast('Saved to your recipes');
  }
}

boot();
