# Fuel (FU£L)

A meal-prep app: pick the week's meals, hit protein and calories, get a batch-cook run sheet and the cheapest shopping list across
supermarkets. Live at https://thefuelapp.github.io/ (website) and https://thefuelapp.github.io/app/ (the app).

## This repo is the source of truth

Decided on 27 November 2026: **`thefuelapp/thefuelapp.github.io` is the canonical source for Fuel.** Edit here, nowhere else.

Until that date the source lived in a private working copy (`~/Projects/fuel-app`, repo `cameronatball-cloud/fuel`) whose
`deploy.sh` rebuilt the site and pushed it over this repo's `main`. That path is **retired**: the script is disabled and the folder
is archived as `~/Projects/fuel-app-ARCHIVED`. Never run that script again, and never bring a copy of it back: it mirrors with
`rsync --delete`, so it would wipe everything here that the old copy does not have (`ios/`, `supabase/`, `tools/`, this file).

## Deploying

**Merging to `main` = live.** GitHub Pages serves `main` as it is, with no build step, within a minute or two.

1. Work on a branch. Never commit straight to `main`.
2. If the app changed, bump `APP_VERSION` in `app/app.js` and `VERSION` in `app/sw.js` (the service worker only fetches new files when its version changes).
3. `npm run check` (every app script parses, the site's files are present, the tests pass).
4. Open a pull request. GitHub runs the same check and the database tests on it (`.github/workflows/tests.yml`). Merging it is the deploy.

Two things the old script did on every deploy now have to be done by hand when they matter:

- The website is `index.html` at the root. Its last line is a `<!-- deployed … -->` stamp that the old script rewrote on every deploy so
  GitHub's delivery network dropped its cached front page. If you change `index.html` the file changes anyway; nothing to do.
- `site/index.html` (a redirect from the website's first address) and the root `sw.js` (retires a service worker from when the app
  lived at `/`) are small fixed files. Leave them alone.

Everything on `main` is public **and served by Pages** (there is a `.nojekyll`), including `supabase/` and `tools/`. Nothing secret
may ever be committed: see "Secrets" below.

## What is where

| Path | What it is |
| --- | --- |
| `index.html` | The website (landing page). Hand-edited; was `app/site/index.html` in the old copy. |
| `app/` | The web app (PWA). No build step. `planner.js` is the pure logic, `app.js` the screens, `memory.js` what it remembers about a person (kitchen, allergens, streak, savings), `community.js` the Lock-In screen, `share-plan.js` a week as a link or a picture and the page the link opens, `getting-started.js` the list for new people (switched off, see below), `data/` the recipes, ingredients, dated price table and `allergens.json` (a hand-written list of obvious allergens: an ingredient not in it is unknown, never safe), `tests/` the logic tests. |
| `ios/`, `capacitor.config.json`, `package.json`, `scripts/build-ios-web.mjs` | The iPhone wrapper (Capacitor 8). See `IOS-APP-STORE.md`. |
| `supabase/schema.sql`, `owner-dashboard.sql`, `growth.sql`, `growth-2.sql`, `hardening.sql` | The database, in the order they are run. Each is safe to run again. Checked 27 Nov 2026 with the public key: `growth.sql` is on the live project; `growth-2.sql` and `hardening.sql` are **not** (their functions answer 404). |
| `supabase/prices.sql` | Live prices, the owner's price queue and "Price wrong?" reports. Run after `hardening.sql`. **Not run yet** (27 Dec 2026): until it is, the app uses its bundled prices and hides the report button. |
| `supabase/shared-plans.sql` | Weeks shared as a link (`/?plan=<id>`). Run after `prices.sql`. **Not run yet** (27 Dec 2026): until it is, the app hides "Share a link to this week" and shares the picture as before. |
| `supabase/community.sql` | Lock-In: the feed, the January Challenge, reports, blocks, the word filter and the owner's queue. Run after `shared-plans.sql` (it needs it, and `hardening.sql`). **Not run yet** (27 Dec 2026): until it is, the app shows no sign of Lock-In. To block another word: `insert into blocked_terms (term) values ('word');` |
| `supabase/getting-started.sql` | Counts whether the getting started list brings people back the next day. Stands alone. **Not run yet** (30 Dec 2026): run it before switching the list on. |
| `supabase/functions/price-refresh/` | The weekly price refresh. **Not deployed.** How to switch it on is below. |
| `supabase/functions/payment-webhook/` | The Stripe webhook: a paid checkout becomes a row in `entitlements`. The copy here handles subscriptions (`lib.mjs` decides what each event means); **the one that is live does not**, see below. |
| `supabase/functions/revenuecat-webhook/` | Draft webhook for Apple In-App Purchase. Not deployed. |
| `supabase/tests/` | Tests for the SQL on a real Postgres in Node (PGlite). How to run them is below. |
| `supabase/config.toml` | Supabase CLI config (local defaults; secrets are `env(...)` references, not values). |
| `tools/hardening-setup.sh`, `growth-setup.sh`, `growth-2-setup.sh` | One-off installers for the SQL above: they put the file on the clipboard, open Supabase's SQL editor, and check it went in. Still to run, in this order: `growth-2-setup.sh`, then `hardening-setup.sh` (it also re-deploys the payment webhook). |
| `tools/set-stripe-secret.sh` | Stores the Stripe webhook signing secret in Supabase from the clipboard, so it is never typed or saved. |
| `tools/prices/` | Supermarket price-refresh tooling. Its `README.md` is the routine. |
| `tools/shots/`, `tools/compact/` | Screenshot / screen-recording scripts (need Playwright) and a CSS density experiment. |
| `serve.mjs` | Local dev server for `app/`: `npm run serve` → http://localhost:8765 |
| `scripts/check.sh` | The pre-merge check (`npm run check`). |
| `.github/workflows/tests.yml` | Runs that check and the database tests on every pull request. |
| `SETUP-CLOUD.md` | The original Supabase set-up guide, kept as history. |
| `IOS-APP-STORE.md` | Where the App Store work stands. |

## Tests

```sh
cd app && node --test tests/*.mjs        # 151 app tests; or `npm test` from the root
npm run check                            # the same tests plus the syntax and file checks

# the database tests need PGlite, which is not a dependency of this repo:
mkdir -p /tmp/pg && (cd /tmp/pg && npm i @electric-sql/pglite@0.3)
export PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js
node supabase/tests/growth.test.mjs      # expect: 41 passed, 0 failed
node supabase/tests/hardening.test.mjs   # expect: 28 passed, 0 failed
node supabase/tests/prices.test.mjs      # expect: 33 passed, 0 failed
node supabase/tests/shared-plans.test.mjs # expect: 30 passed, 0 failed
node supabase/tests/community.test.mjs   # expect: 182 passed, 0 failed
node supabase/tests/getting-started.test.mjs # expect: 16 passed, 0 failed
node supabase/tests/payment-webhook.test.mjs # expect: 24 passed, 0 failed (needs no PGlite)
node supabase/tests/price-refresh.test.mjs  # expect: 48 passed, 0 failed (needs no PGlite)
```

## The getting started list

Five steps for new people, from set-up to their first shop the next day. **Off** (`FLAGS.GETTING_STARTED` in `app/config.js`): nothing is shown or counted. To test it
fairly on real people:

1. Run `supabase/getting-started.sql` in Supabase's SQL editor.
2. Set the flag to `'half'` and release. Half of new people see the list, picked by their phone's random number. Both halves are counted the same way.
3. From three days later: `select * from getting_started_report();` for the two halves side by side, `select getting_started_verdict();` for the answer in a sentence. It
   answers only once each half has 300 people, and it says "still chance" until the difference is bigger than luck would give.
4. If it helps, `'on'`. If it does not, `'off'`: the list goes from every phone at its next update.

To see it without releasing: `npm run serve`, then http://localhost:8765/?getting_started=on in a private window. In the simulator: Settings → Test build only → Getting
started list, then Reset everything. `app/config.js` points at the live database, so a test like that counts as a real phone if the SQL has been run.

## Website subscriptions

The website shows £4.99 a month and £19.99 a year, but `CHECKOUT` in `app/config.js` is empty, so nobody can pay yet. While it is empty nobody is locked out after
their free week either. In this order, because the webhook that is live today gives **lifetime** access for any paid checkout:

1. Deploy the new webhook: `npx supabase functions deploy payment-webhook --no-verify-jwt --project-ref htdmdthyrehhvzflajuk`.
2. Stripe → Developers → Webhooks → the existing endpoint: also send `checkout.session.async_payment_succeeded`, `invoice.paid` and `customer.subscription.deleted`.
3. Stripe → Product catalogue: "FU£L Premium" with two recurring prices, £19.99 a year and £4.99 a month. No trial: the free week, which needs no card, comes first.
4. A Payment Link for each, returning to `https://thefuelapp.github.io/app/`. Test both in Stripe's test mode first.
5. Turn on Stripe's customer portal, so people can cancel by themselves. Put its login link in `BILLING_PORTAL_URL` and the two links in `CHECKOUT`.
6. Switch off the old £4.99 one-off Payment Link. People who used it keep their access.

To refund a subscriber, refund the payment **and** cancel the subscription: the cancellation is what closes their access. A refund does not take back a creator's
commission by itself for a subscription; check `app/owner.html` before paying creators.

## The January Challenge link

`https://thefuelapp.github.io/?challenge=january` opens the sign-up in the app. `&r=` (where they came from) and `&c=` (a creator's code) are carried over, as on any
other link. It says "Not open yet" until `supabase/community.sql` has been run, so run that before posting the link. People can sign up before 1 January.

## Switching on live prices

Nothing here is live until these are done, and the app is fine without them. In order:

1. Run `supabase/prices.sql` in Supabase's SQL editor. "Price wrong?" on the Shop list and the price queue on `app/owner.html` start working.
2. Deploy the weekly refresh: `npx supabase functions deploy price-refresh --no-verify-jwt --project-ref htdmdthyrehhvzflajuk`, then
   `npx supabase secrets set PRICE_REFRESH_SECRET=<a long random string> --project-ref htdmdthyrehhvzflajuk`. It reads ASDA only by default. `PRICE_SHOPS` adds
   others, but Aldi, Sainsbury's, Tesco and Waitrose refuse scripts, and Ocado (M&S) stops after about ten pages. Those keep the routine in `tools/prices/`.
3. Turn on the schedule: the commented block at the bottom of `prices.sql`.

Small, certain price changes go live by themselves. The rest wait in the owner page. For the four main shops the app ignores a price more than
25% from the bundled one **unless you approved it** there. An approval is remembered (`approved_price`), so later weekly prices within 25% of it go live too.
A new pack size still needs `ingredients.json` changing.

If you ran an earlier `prices.sql`, run it again: it adds the column. Anything approved before that has to be approved once more.

**Waitrose and M&S** are built in but hidden until each has approved prices for 80% of the ingredients that are not staples. Candidates and
what is left to collect are in `tools/prices/dumps/seed_report.txt`; `tools/prices/seed_new_shops.py` says how to approve them.

## Secrets: where they live (none are in this repo)

| Secret | Where it lives |
| --- | --- |
| `STRIPE_WEBHOOK_SECRET` (`whsec_…`) | Supabase → project `htdmdthyrehhvzflajuk` → Edge Functions → Secrets. Set with `tools/set-stripe-secret.sh`. The value is shown in Stripe → Webhooks. |
| `SUPABASE_SERVICE_ROLE_KEY` | Never stored by us. Supabase gives it to every Edge Function automatically. |
| `REVENUECAT_WEBHOOK_AUTH` | Not created yet. It will live in Supabase secrets and RevenueCat's dashboard. |
| Supabase database password, Stripe account, Supabase CLI login | With the owner (the CLI login is in the Mac's keychain). |
| Real promo codes | Only in the live `promo_codes` table. `schema.sql` here seeds examples (`EXAMPLE-…`), not the real ones. |

What **is** in the repo on purpose, because it ships to every browser anyway: the Supabase project URL and its publishable (anon)
key in `app/config.js` and the setup scripts, and the Stripe Payment Links once they exist. A RevenueCat **public** Apple key (`appl_…`) may go in
`app/config.js`; a secret key (`sk_…`) never.

## What stayed in the archive, not here

This repo is public, so the private business material from the old copy was **not** brought over. It is still in
`~/Projects/fuel-app-ARCHIVED` and in the private repo `cameronatball-cloud/fuel`: `marketing/` (about 560 MB of posts, film and
plans), `brand/` (logo SVGs, laptop skins), `design/redesign-2026-11/` (mock-up boards), `docs/` (design spec, go-to-market plan,
build plans), `plans/` and `research/`. Also left behind: the raw price-scrape dumps (git-ignored there too), and `deploy.sh`.
