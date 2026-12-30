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
| `landing/` | The website's photo, and `screens.css`: the look of eight of the phones on it when JavaScript is off. With it on, they copy the first phone's `<style>` in `index.html`. `npm run check` fails if the two differ. |
| `ios/`, `capacitor.config.json`, `package.json`, `scripts/build-ios-web.mjs` | The iPhone wrapper (Capacitor 8). See `IOS-APP-STORE.md`. |
| `supabase/schema.sql`, `owner-dashboard.sql`, `growth.sql`, `growth-2.sql`, `hardening.sql` | The database, in the order they are run. Each is safe to run again. Checked 30 Dec 2026 with the public key: `growth-2.sql` and an earlier `hardening.sql` are on the live project. What to run for the launch, and in which order: `LAUNCH-STEPS.md`. |
| `supabase/growth-3.sql` | Creators on a percentage of what is actually paid (20% by default), for Stripe and Apple sales. Run after `hardening.sql`, and **again after `growth.sql` if that is ever re-run**. **Not run yet** (30 Dec 2026). See "Creator commission" below. |
| `supabase/prices.sql` | Live prices, the owner's price queue and "Price wrong?" reports. Run after `hardening.sql`. **Not run yet** (27 Dec 2026): until it is, the app uses its bundled prices and hides the report button. |
| `supabase/shared-plans.sql` | Weeks shared as a link (`/?plan=<id>`). Run after `prices.sql`. **Not run yet** (27 Dec 2026): until it is, the app hides "Share a link to this week" and shares the picture as before. **Run `community.sql` straight after it:** the word filter is in there, and without it nothing checks the names, titles and recipes strangers see. |
| `supabase/community.sql` | Lock-In: the feed, the January Challenge, reports, blocks, the word filter and the owner's queue. Run after `shared-plans.sql` (it needs it, and `hardening.sql`). **Not run yet** (27 Dec 2026): until it is, the app shows no sign of Lock-In. To block another word: `insert into blocked_terms (term) values ('word');` |
| `supabase/getting-started.sql` | Counts whether the getting started list brings people back the next day. Stands alone. **Not run yet** (30 Dec 2026): run it before switching the list on. |
| `supabase/functions/price-refresh/` | The weekly price refresh. **Not deployed.** How to switch it on is below. |
| `supabase/functions/payment-webhook/` | The Stripe webhook: a paid checkout becomes a row in `entitlements`. The copy here handles subscriptions (`lib.mjs` decides what each event means for access, `sales.mjs` for a creator's commission); **the one that is live does not**, see below. |
| `supabase/functions/revenuecat-webhook/` | Draft webhook for Apple In-App Purchase, with creator commission (`sales.mjs`). Not deployed. |
| `supabase/tests/` | Tests for the SQL on a real Postgres in Node (PGlite). How to run them is below. |
| `supabase/config.toml` | Supabase CLI config (local defaults; secrets are `env(...)` references, not values). |
| `tools/hardening-setup.sh`, `growth-setup.sh`, `growth-2-setup.sh`, `growth-3-setup.sh` | One-off installers for the SQL above: they put the file on the clipboard, open Supabase's SQL editor, and check it went in. For the v110 launch follow `LAUNCH-STEPS.md` instead: `hardening-setup.sh` skips the SQL when any earlier copy is in. |
| `tools/set-stripe-secret.sh` | Stores the Stripe webhook signing secret in Supabase from the clipboard, so it is never typed or saved. |
| `tools/prices/` | Supermarket price-refresh tooling. Its `README.md` is the routine. |
| `tools/shots/`, `tools/compact/` | Screenshot / screen-recording scripts (need Playwright) and a CSS density experiment. |
| `serve.mjs` | Local dev server for `app/`: `npm run serve` → http://localhost:8765 |
| `scripts/check.sh` | The pre-merge check (`npm run check`). |
| `.github/workflows/tests.yml` | Runs that check and the database tests on every pull request. |
| `SETUP-CLOUD.md` | The original Supabase set-up guide, kept as history. |
| `IOS-APP-STORE.md` | Where the App Store work stands. |
| `LAUNCH-STEPS.md` | What Cameron does to launch v110: website, then App Store. |

## Tests

```sh
cd app && node --test tests/*.mjs        # 704 app tests; or `npm test` from the root
npm run check                            # the same tests plus the syntax and file checks

# the database tests need PGlite, which is not a dependency of this repo:
mkdir -p /tmp/pg && (cd /tmp/pg && npm i @electric-sql/pglite@0.3)
export PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js
node supabase/tests/growth.test.mjs      # expect: 42 passed, 0 failed
node supabase/tests/hardening.test.mjs   # expect: 29 passed, 0 failed
node supabase/tests/commission.test.mjs  # expect: 100 passed, 0 failed
node supabase/tests/prices.test.mjs      # expect: 38 passed, 0 failed
node supabase/tests/shared-plans.test.mjs # expect: 30 passed, 0 failed
node supabase/tests/community.test.mjs   # expect: 269 passed, 0 failed
node supabase/tests/getting-started.test.mjs # expect: 16 passed, 0 failed
node supabase/tests/payment-webhook.test.mjs # expect: 24 passed, 0 failed (needs no PGlite)
node supabase/tests/price-refresh.test.mjs  # expect: 57 passed, 0 failed (needs no PGlite)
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

The website shows £3.99 a month (it was £4.99 until 30 December 2026) and £19.99 a year, but `CHECKOUT` in `app/config.js` is empty, so nobody can pay yet. While it is empty nobody is locked out after
their free week either. In this order, because the webhook that is live today gives **lifetime** access for any paid checkout:

1. Run `./tools/growth-3-setup.sh`, then deploy the new webhook: `npx supabase functions deploy payment-webhook --no-verify-jwt --project-ref htdmdthyrehhvzflajuk`.
2. Stripe → Developers → Webhooks → the existing endpoint: also send `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice_payment.paid` and `customer.subscription.deleted` (it already sends
   `checkout.session.completed` and `charge.refunded`). `invoice_payment.paid` is how a refund finds the creator's commission.
3. Stripe → Product catalogue: "FU£L Premium" with two recurring prices, £19.99 a year and **£3.99** a month. If a £4.99 monthly price was made already, see "Changing a price" below. No trial: the free week, which needs no card, comes first.
4. A Payment Link for each, returning to `https://thefuelapp.github.io/app/`. Test both in Stripe's test mode first.
5. Turn on Stripe's customer portal, so people can cancel by themselves. Put its login link in `BILLING_PORTAL_URL` and the two links in `CHECKOUT`.
   Also turn on Stripe → Settings → Checkout and Payment Links → limit customers to one subscription. It goes by email, so it does not catch everybody.
6. Switch off the old £4.99 one-off Payment Link. People who used it keep their access.

To refund a subscriber, refund the payment **and** cancel the subscription: the cancellation is what closes their access. A refund takes the creator's
commission off by itself if it has not been paid out yet. A lost card dispute does not: check for those in Stripe before paying creators.

### Changing a price, and people who already pay

Nobody already paying is moved to another price by anything in this repo: the code only shows prices and records what was paid.

- **Stripe:** the amount of a Price cannot be edited. Make a **new** £3.99 monthly Price and a new Payment Link for it, and put that link in `CHECKOUT.monthly`. Existing
  subscriptions stay on the Price they started with until somebody changes that subscription, so do not touch them. Switch the old £4.99 link off, then archive
  the old Price: archiving stops new sales only.
- **App Store:** a lower price is different. Apple moves **every** existing subscriber to it at their next renewal, does not offer to keep the old price, and it cannot
  be undone. So if `com.thefuelapp.fuel.monthly` is not on sale yet, set it to £3.99 before it is and there is nobody to move. If it ever has subscribers at
  £4.99, stop and decide first; the way to leave them alone is a new product id at £3.99 (`IAP.PRODUCTS` in `app/config.js`).
- **The old £4.99 one-off:** those people have Premium for life. Nothing changes for them.

## Creator commission

New creators earn **20% of what is actually paid**: £4.00 on £19.99, 80p on £3.99. The rate is per creator (owner page, "Change %") and is written on each sale, so
changing it never changes old sales. Creators added before 30 December 2026 keep their fixed amount until you press "Change %". Every creator gets a free lifetime code.

- **What earns:** a person's first real payment, by Stripe or Apple, when their account came with the creator's code. A free trial earns nothing; the payment that ends it does.
- **Refunds:** all of it back, no commission. Part of it back, 20% of what was kept. Money already sent to a creator is not clawed back.
- **Repeated events** are recognised by the invoice or transaction id. If the database is down, Stripe and RevenueCat are asked to send the event again.
- **Another currency:** the sale shows on the owner page and earns nothing until you type what it was worth in pounds.
- **Bought in the iPhone app before signing in:** kept, and credited on the first event after they sign in (often the next renewal).
- **Cannot be credited:** somebody who watches a creator's video and goes straight to the App Store. Apple does not pass the link on. They have to open the link and make an account.
- **RevenueCat reports a refund only for the latest period**, and Apple refunds can come weeks after the 14-day hold.

**Not decided yet**, so they are settings. They start as the terms creators were already given:

| Question | Now | To change it (Supabase → SQL Editor; affects payments from then on) |
| --- | --- | --- |
| Before or after Stripe's and Apple's cut? | Before (`gross`) | `update commission_settings set stripe_fee_pct = …, stripe_fee_pence = …, apple_fee_pct = …, basis = 'net';` |
| Do renewals earn? | No, first payment only | `update commission_settings set renewal_months = 12;` (payments less than 12 months after the first; `null` = always) |
| Free days for a creator's visitors on the website | 14 (everyone else 7) | `CREATOR_TRIAL_DAYS` in `app/config.js` |

If one of the first two changes, change `app/creator-terms.html` too: it promises creators 14 days' notice. The dashboards follow by themselves.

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
