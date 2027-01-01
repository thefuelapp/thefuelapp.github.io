#!/bin/sh
# Pre-merge safety check. Run it before opening or merging a pull request into main:  npm run check
# It is the safety net from the retired deploy.sh (added 20 Sep 2026 after a stray apostrophe shipped a blank app), with the
# deploying taken out. It never commits, pushes or touches git: merging to main on GitHub is the only deploy.
#   1. every app script must parse as a module (`node --check file.js` alone does NOT catch this: it must be checked as .mjs)
#   2. the files the live site cannot do without must exist and not be empty
#   3. the iPhone app's pretend shop must be off (IAP.MOCK_PURCHASES: false)
#   4. the logic tests must pass
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/app"
CHK="$(mktemp -d)"
for f in "$SRC"/*.js; do
  n="$(basename "$f" .js)"
  cp "$f" "$CHK/$n.mjs"
  node --check "$CHK/$n.mjs" || { echo "CHECK FAILED: $n.js has a syntax error"; rm -rf "$CHK"; exit 1; }
done
rm -rf "$CHK"
for f in index.html sw.js .nojekyll site/index.html app/index.html app/app.js app/planner.js app/prices-live.js app/shop-switcher.js app/memory.js app/share-plan.js app/community.js app/community-guidelines.html app/cloud.js app/growth.js app/autoplan.js app/insights.js app/config.js app/sw.js app/styles.css app/manifest.json app/data/recipes.json app/data/ingredients.json app/data/allergens.json; do
  [ -e "$ROOT/$f" ] || { echo "CHECK FAILED: $f is missing"; exit 1; }
  case "$f" in .nojekyll) ;; *) [ -s "$ROOT/$f" ] || { echo "CHECK FAILED: $f is empty"; exit 1; } ;; esac
done
# The iPhone app's pretend shop must be off in the committed config, however it is written (true, !0, 1 …). Only `false` passes.
node --input-type=module -e "const { CONFIG } = await import(process.argv[1]); process.exit(CONFIG?.IAP?.MOCK_PURCHASES === false ? 0 : 1)" "file://$SRC/config.js" || { echo "CHECK FAILED: app/config.js IAP.MOCK_PURCHASES must be false. Simulator debug builds get the pretend shop without it."; exit 1; }
(cd "$ROOT" && node --test scripts/landing.test.mjs >/dev/null 2>&1) || { echo "CHECK FAILED: the front page tests fail (run: node --test scripts/landing.test.mjs)"; exit 1; }
(cd "$SRC" && node --import ./tests/helpers/offline.mjs --test tests/*.mjs >/dev/null 2>&1) || { echo "CHECK FAILED: the logic tests fail (run: npm test)"; exit 1; }
# The website cannot sell until the two Stripe subscription links exist. A warning: until then nobody is locked out.
node --input-type=module -e "const { CONFIG: c } = await import(process.argv[1]); const four = [c.CHECKOUT_TRIAL.yearly, c.CHECKOUT_TRIAL.monthly, c.CHECKOUT.yearly, c.CHECKOUT.monthly], n = four.filter(Boolean).length; if (!n) console.log('NOTE: config.js CHECKOUT_TRIAL and CHECKOUT are empty, so the website cannot take payments yet.'); else if (n < 4) console.log('NOTE: only ' + n + ' of the 4 Stripe links in config.js are filled in.'); if (new Set(four.filter(Boolean)).size < n) { console.log('CHECK FAILED: the same Stripe link is in config.js twice.'); process.exit(1); } if (!c.IAP.REVENUECAT_IOS_KEY) console.log('NOTE: config.js REVENUECAT_IOS_KEY is empty, so a release iPhone build cannot take payments yet.');" "file://$SRC/config.js"
echo "check passed: scripts parse, site files present, tests pass"
