/* Runs before anything is drawn. Kept in its own file so the page can forbid inline scripts (see the Content-Security-Policy in index.html). */
/* Never run inside someone else's page: a hidden frame is how a tap gets hijacked. */
if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.style.display = 'none'; } }
/* Nothing saved on this phone: somebody new. They see the welcome screen that is in index.html, in the colours app.js starts with, and a tap on it is kept for app.js.
   A link to a shared week or to the challenge opens that first, over everything: no welcome screen, but the files are asked for early all the same.
   Nothing of this in the iPhone app, where every file is already on the phone. */
(function () {
  var d = document.documentElement, app = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
  var link = /[?&](plan|challenge)=/.test(location.search);
  try { if (app || location.hash || /[?&]mock_iap=/.test(location.search) || localStorage.getItem('fuel:v1')) return; } catch (e) { return; }
  if (!link) d.classList.add('is-new'); d.dataset.look = 'midnight'; d.dataset.theme = 'dark'; d.dataset.p = 'light';
  d.style.cssText = '--pgc: 14, 27, 46; --bg: rgb(14, 27, 46); --text: #f3ebda; --txc: 243, 235, 218; --panel: #19293f; --p: #f3ebda; --pt: rgb(14, 27, 46); --ptc: 14, 27, 46; --accent: #ffd21f; --onac: #14120a; --mark: #ffd21f; --tabbg: #f3ebda; --tabtx: rgba(14, 27, 46, .78); --tabon: rgb(14, 27, 46); --tabontx: #f3ebda;';
  addEventListener('click', function (e) {
    var b = d.classList.contains('is-new') && e.target.closest('#intro[hidden] button'); if (!b) return;
    e.stopPropagation(); window.earlyTap = b.dataset.action; b.textContent = 'One moment\u2026';
  }, true);
  /* styles.css is in, or this would not be running yet. So now what app.js asks for next, along with it: its other scripts, and the food and recipes (app.js file()) */
  'planner config cloud growth autoplan insights native iap memory share-plan community prices-live shop-switcher'.split(' ').forEach(function (f) { var l = document.createElement('link'); l.rel = 'modulepreload'; l.href = f + '.js'; document.head.appendChild(l); });
  if (/[?&]plan=/.test(location.search)) import('./share-plan.js').catch(function () {}); /* asks for the week as soon as it is here, not after everything else */
  window.early = {}; ['data/ingredients.json', 'data/recipes.json', 'data/allergens.json'].forEach(function (f) { (window.early[f] = fetch(f)).catch(function () {}); });
  function away() { if (!d.classList.contains('is-new')) return; d.classList.remove('is-new'); var m = document.querySelector('#view > div'); if (m) m.style.visibility = 'visible'; } /* app.js is not coming: what is under it says so now, not after its 8 seconds, with a way to try again */
  addEventListener('error', function (e) { if (e.target && e.target.type === 'module') away(); }, true); setTimeout(away, 15000);
})();
/* iPhone home-screen app. The status-bar style is frozen when the icon is added, so two kinds of install exist:
   - fresh ("default"): the page starts below the status bar and runs to the very bottom of the screen; env(safe-area-inset-bottom) is the home-bar space.
   - old ("black-translucent", class ios-under): the page runs under the status bar, but iOS lays it out SHORT by the status bar's height and never
     paints the strip below it: only the html background colour shows there (class ios-short).
   ios-short is also set if a fresh install ever turns out short. styles.css (v76) does the rest. */
(function () {
  var d = document.documentElement, ios = navigator.standalone === true;
  var app = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); /* the App Store app (Capacitor) */
  if (app) d.classList.add('is-native');
  if (ios || app || matchMedia('(display-mode: standalone)').matches) d.classList.add('is-standalone');
  if (!ios) return;
  d.classList.add('is-ios-app');
  function fit() {
    var probe = document.createElement('div'); probe.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top);visibility:hidden;pointer-events:none'; d.appendChild(probe);
    var under = probe.offsetHeight > 0; d.removeChild(probe);
    var portrait = matchMedia('(orientation: portrait)').matches;
    var full = portrait ? Math.max(screen.height, screen.width) : Math.min(screen.height, screen.width);
    var gap = full - window.innerHeight; /* a healthy fresh install is short by the status bar only (20 to 62pt); a short one by about 34 more */
    d.classList.toggle('ios-under', under);
    d.classList.toggle('ios-short', under ? gap > 20 : gap > 75);
  }
  fit(); addEventListener('resize', fit); addEventListener('orientationchange', function () { setTimeout(fit, 350); }); addEventListener('pageshow', fit);
})();
