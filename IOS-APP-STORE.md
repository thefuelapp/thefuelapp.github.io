# Fuel for the App Store: where things stand

Branch `ios-app-store`, first written 27 November 2026 (phase 1), updated 28 November 2026 (v104: subscriptions, free version,
paywall; no free trial). It now compiles and runs in the iPhone 17 simulator; it has not been on a real phone yet. Nothing
on the live site changes until this branch is merged, and v104 changes nothing on the website except the Terms and Privacy text.

## Read this first: this repo is now the source of truth

Decided by the owner on 27 November 2026: **`thefuelapp/thefuelapp.github.io` is the canonical source for Fuel.** (Phase 1 found
that this repo was only a deploy target: a private working copy held the source and its `deploy.sh` copied the site here with
`rsync --delete` and pushed `main`, which would have undone this branch.) What changed on that date, on this branch:

- The backend and tooling that existed only in the private copy were brought in: `supabase/` (all five SQL files, the deployed
  Stripe `payment-webhook`, the SQL tests, `config.toml`), `tools/` (the setup scripts, the price-refresh tooling, the screenshot
  scripts), `serve.mjs`, `SETUP-CLOUD.md`, and a `README.md` that maps the repo.
- `deploy.sh` was **not** brought in. It is disabled in the old folder (`deploy.sh.retired`) and must never be run again. Its
  safety checks live on as `npm run check` (`scripts/check.sh`), which never touches git.
- The old folder is archived as `~/Projects/fuel-app-ARCHIVED`. Marketing, brand and planning material stayed there, because this
  repo is public.

**The deploy flow now: merging to `main` = the live GitHub Pages deploy.** Work on a branch, bump the versions if the app changed,
`npm run check`, open a pull request, merge. There is no build step and no script. Details in `README.md`.

## v104 (28 November 2026): FU£L Premium, the free version and the paywall (the iPhone app only)

Decided with Cameron on 28 November 2026 (brief from Grok Bot): subscriptions replace the £4.99 lifetime unlock **in the iPhone
app**, to fund paid marketing. **The website is unchanged**: still the free week, then £4.99 once through Stripe. Everything below is
behind `tiered()` in `app.js` (cloud on and `iapWanted()`, i.e. the Capacitor iPhone app), so merging this branch does not touch
what web users see apart from the Terms and Privacy pages.

### Prices and the paywall

| Plan | Product id | Price (UK) |
| --- | --- | --- |
| Yearly (preselected, "Best value · save 44%") | `fuel_yearly` | £19.99 a year, shown as £1.67 a month underneath |
| Monthly | `fuel_monthly` | £2.99 a month |

- **No free trial** (Cameron, 28 Nov 2026): a week of everything free would make the free version pointless, so the free version
  is how people try FU£L, and both plans are paid from day one. Do not set up an introductory offer in App Store Connect.
- **App Review 3.1.2:** the billed amount ("£19.99 a year") is the biggest price on the card. The per-month figure and the saving sit
  under it, smaller. A paywall where "£1.67/month" is the headline number is a common rejection, so the brief's Shredder
  framing is kept but in second place. The screen also states the length, the renewal, how to cancel, Restore purchases, and links
  to Terms and Privacy (`terms.html` now has an iPhone subscription section and points to Apple's standard EULA).
- **Where the paywall appears:** once, the first time someone leaves Plan with a week planned (or keeps a "Plan my week for me"
  week), with a clear "Not now"; and whenever a locked feature is tapped (with a headline about that feature). Also from the
  "Premium" pill in the top bar and Settings → FU£L Premium.
- **No account is needed to buy** (App Review 5.1.1 rejects "register before you can buy" for things that are not account-based).
  RevenueCat keeps the purchase under an anonymous id and moves it to the FU£L account at sign-in.
- The "bring 3 mates, free for life" unlock is hidden in the app (`IAP.HIDE_MATES`): an App Review 3.1.1 risk, and free-for-life
  undercuts a subscription. Unlock codes stay hidden (`IAP.HIDE_CODES`). A website purchase, a code or a mates unlock still opens
  Premium in the app after sign-in (the `entitlements` row).

### Free version vs Premium (agreed with Cameron, 28 Nov)

| Free, for good | Premium (visible with a lock; tapping opens the paywall) |
| --- | --- |
| The set-up questions; targets set from weight and goal | Your own calorie and protein targets (Settings → Daily targets) |
| This week's plan: "Plan my week for me", or pick from the 41 core recipes | "More ideas", Recipes → "Find more meal ideas" (all 130), typing in your own recipes |
| Next week, but only Friday to Sunday, when it is the week worth planning (Cameron confirmed, 28 Nov) | Next week any day; the Sunday check-in that plans next week |
| The shopping list for **one** supermarket (picked on Shop, changeable in Settings) | The other three shops' prices, the "Cheapest" badge, "Where can I save?" switches |
| Cook: the run sheet, step-by-step cook mode, the timer | Ingredient swaps ("Change the ingredients"), thighs instead of breast |
| Home: this week's protein and food cost; avoid list, milk, reminders, account, backup | Weigh-ins and target nudges, spending by week (Home's progress cards) |
| The default colours (Midnight) and whichever look is already chosen | The other colours |

Things deliberately kept free: anything to do with allergies or diet (avoid list, milk), cooking, reminders, the account and backups
(never hold someone's data to ransom). For free users the shops are listed in a fixed order, so the order does not give away the
cheapest. "Plan my week for me" plans from the free recipes only.

### No free trial (decided 28 Nov 2026)

The brief asked for a 7-day trial, once per phone. It was built (Apple introductory offer plus a Keychain flag), then Cameron dropped
the trial the same day: with a week of everything free, nobody would need the free version, and it would just delay paying.

- **In App Store Connect: no introductory offer on either product.** That is what actually decides it: Apple applies an intro offer
  by itself if one exists, and the app cannot stop it.
- **What stays in the code, dormant:** `iap.js` still reads any intro offer from the product, asks Apple whether this Apple ID could
  have it, and marks the phone in the Keychain when one starts (`ios/App/App/FuelDevicePlugin.swift`, kept on this device only,
  survives deleting the app; checked in the simulator on 28 Nov: uninstall, reinstall, the flag read back). With no offer set up,
  none of it shows. If a trial is ever wanted (some affiliate networks pay per trial start), add the offer in App Store Connect,
  update the terms and privacy pages, and it works once per phone. DeviceCheck would be the stronger guard then (survives erasing
  the phone, needs a key, a server function and a real phone to test).
- **The old free week is retired in the app** (it was saved on the phone, so a reinstall gave a fresh one). On the website it is
  unchanged.
- **Unsigned simulator builds cannot use the Keychain** (error -34018) and fall back to local storage. `npm run build:sim` builds
  ad-hoc signed so it works there.

### Test builds: the pretend shop

With no RevenueCat key and `CONFIG.IAP.MOCK_PURCHASES: true` (as committed), the paywall sells against a pretend shop: a confirm
sheet stands in for Apple's, and nothing is charged. **Settings → Test build only** has: stop it renewing, skip to the end of the
period, and forget test purchases (back to the free version). `npm run check` warns while
`MOCK_PURCHASES` is on: **set it to `false` before any TestFlight or App Store build.** (With a key filled in, the pretend shop is
off anyway.)

### Colours (decided 28 Nov 2026)

Cameron compared the dark navy look (Midnight) with its light twin (Daylight navy) in the simulator and kept **dark navy with the
yellow accent** as the default (`DEFAULT_LOOK = 'midnight'` in `app.js`). It stands out next to the white fitness apps and matches the
FU£L logo. The test-build switch used for the comparison was removed; every look is still in Settings → Colours (Premium in the app).

### What Cameron needs to set up (App Store Connect, then RevenueCat)

App Store Connect (needs the Apple Developer Program):

1. **Business → Agreements:** accept the Paid Apps agreement and fill in bank and tax details. Subscriptions cannot be sold until
   this is done.
2. **Your app → Monetization → Subscriptions:** create a subscription group, e.g. "FU£L Premium".
3. In it, two **auto-renewable subscriptions**, both on the same level (same service, different lengths):
   - `fuel_yearly`: 1 year, £19.99 (let Apple fill in the other countries, or choose UK only).
   - `fuel_monthly`: 1 month, £2.99.
   - For each: a display name and description, and a review screenshot of the paywall.
   - Product ids are permanent and can never be reused. If you pick different ids, change `IAP.PRODUCTS` in `app/config.js`.
4. **No introductory offer** on either product (no free trial, decided 28 Nov).
5. **Users and Access → Integrations → In-App Purchase:** generate an In-App Purchase key (.p8) for RevenueCat.
6. **App Privacy:** add "Purchases" (purchase history), used for App Functionality, linked to the user when signed in.
7. Optional, later: **Offer Codes** for creators (they replace the website's 14-day creator codes inside the app).

RevenueCat:

1. A project with an App Store app, bundle id `com.thefuelapp.fuel`, plus the In-App Purchase key from step 5.
2. Products: import `fuel_yearly` and `fuel_monthly`.
3. An **entitlement called `premium`**, with both products attached.
4. An **offering `default`**, set as current, with two packages: Annual → `fuel_yearly`, Monthly → `fuel_monthly`.
5. API keys: copy the **public** Apple key (starts `appl_`) into `app/config.js` → `IAP.REVENUECAT_IOS_KEY`, and set
   `MOCK_PURCHASES: false`. Never put a secret key (`sk_…`) in this repo.
6. Webhook: deploy `supabase/functions/revenuecat-webhook` (commands in its header), then in RevenueCat → Integrations → Webhooks
   use `https://htdmdthyrehhvzflajuk.supabase.co/functions/v1/revenuecat-webhook` and the `REVENUECAT_WEBHOOK_AUTH` value.
7. Test with a sandbox Apple ID on a real phone. In the sandbox a year lasts about an hour, so you can watch it renew.

### Paid acquisition: getting ready for Monetise (nothing built yet)

Monetise would send users at a fixed cost per acquisition, so installs and first payments must be countable per partner later. What
is in place and what is needed:

- **In place:** RevenueCat sees every subscription start (`INITIAL_PURCHASE`, paid from day one since there is no trial) and
  every renewal, and its webhook already reaches our Supabase function. The website already records where a visitor
  came from (`growth.js captureAttribution`, `?r=` and `?c=`), and the app counts its own steps anonymously (`track`).
- **The gap:** iOS does not pass a link's parameters through an App Store install, so the app cannot know on its own that someone
  came from Monetise. Ways to close it, cheapest first:
  1. **A partner Offer Code** (App Store Connect → Offer Codes, e.g. a custom code per partner, redeemed in the App Store or from a
     link). RevenueCat records which offer was redeemed: deterministic and private, no tracking prompt. Fits per-sale payouts.
  2. **Apple's campaign links** (`?pt=…&ct=monetise` on the App Store URL): installs and sales per campaign in App Store Connect
     → App Analytics. Aggregated only (no per-user postback), but free and needs no code.
  3. **A mobile measurement partner** (AppsFlyer, Adjust, Branch, Singular) with Apple's SKAdNetwork / AdAttributionKit, and
     RevenueCat's integration for that partner. This is what most CPA networks expect for per-install postbacks. It adds an SDK and,
     if it uses the advertising id, Apple's tracking prompt and a "Tracking" answer in App Privacy.
- **Code to add when a partner is chosen:** on first open, read the campaign (from the measurement partner's deferred deep link, or
  the offer code) and set it on RevenueCat before any purchase (`Purchases.setAttributes({ $mediaSource, $campaign, … })`). Then
  either RevenueCat's own integration, or `revenuecat-webhook` on `INITIAL_PURCHASE`, sends the partner's postback (click id + event).
  Update the privacy page and the App Privacy answers at the same time.
- **Ask Monetise:** do they pay per install or per first payment (with no trial there are no trial starts to pay on); which attribution they accept (measurement
  partner, SKAdNetwork, offer codes); their postback URL format and click-id parameter; their fraud and refund rules.

### Where an "Extra deals" tab could go later (not built)

Affiliate links that earn commission (supermarket offers, protein brands): **not a sixth tab** (the bar has Home, Plan, Shop, Cook,
More). Best places: a "Deals" row under **More** (between Pantry and Settings), and a small contextual card at the **end of Shop**
(after "Shop online at …", where the buying happens). Links to physical goods are allowed in the app (they are not in-app
purchases). They must be labelled as affiliate links ("we may earn a commission"), and the privacy page updated if the links carry
tracking.

## What is in the branch

| Path | What it is |
| --- | --- |
| `app/native.js` | The iPhone-app layer: haptics, share sheet, local notifications. Does nothing on the web. |
| `app/iap.js` | Apple In-App Purchase through RevenueCat. Does nothing on the web. |
| `app/app.js`, `cloud.js`, `config.js`, `ios-fit.js`, `sw.js` | Wiring for the above (v103). On the web the only visible changes are the Help and contact link and a clearer message if account deletion is not installed. |
| `app/support.html` | Help and contact page (Instagram, and a labelled placeholder where an email will go). |
| `app/privacy.html`, `app/terms.html`, `index.html` | Contact wording fixed, account deletion described, Apple/RevenueCat named, footer link to Help. |
| `app/tests/native.test.mjs` | Tests for the native layer and the purchase logic (19 since v104). |
| `ios/App/App/FuelDevicePlugin.swift`, `MainViewController.swift` | v104: the Keychain note for a once-per-phone trial (dormant: no trial since 28 Nov), and the view controller that registers it (`SceneDelegate.swift` uses it). |
| `package.json`, `capacitor.config.json`, `scripts/build-ios-web.mjs` | Capacitor 8 set-up. Bundle id `com.thefuelapp.fuel`. |
| `ios/` | The Xcode project Capacitor generated (Swift Package Manager, so **no CocoaPods needed**), with the Fuel icon and launch screen. |
| `supabase/functions/revenuecat-webhook/index.ts` | Draft server function: an in-app purchase becomes a row in `entitlements`. Not deployed. |
| `supabase/delete-account.sql` | Reference copy of the account-deletion function. |
| `supabase/*.sql`, `supabase/functions/payment-webhook/`, `supabase/tests/`, `tools/`, `serve.mjs`, `SETUP-CLOUD.md`, `README.md`, `scripts/check.sh` | Brought in from the retired private copy on 27 November 2026 (see above and `README.md`). |

The web app is still `app/`, served exactly as before. The iPhone app is built from a copy of it (`ios-web/`, git-ignored) made by
`npm run build:web`. The website loads no Capacitor code: `native.js` only looks for `window.Capacitor`, which exists only inside the app.

## What the iPhone app does that the website cannot (guideline 4.2)

- **Taptic Engine haptics** (`@capacitor/haptics`) on every tap that already had a web "haptic".
- **The system share sheet** (`@capacitor/share`, `@capacitor/filesystem`) for the shopping list, the mates link and the picture of your week.
- **Local notifications** (`@capacitor/local-notifications`): a cooking timer that goes off when the phone is locked, and an optional
  "shop tomorrow / cook today" reminder pair set from Settings → App. No push server and no Apple push key are needed.
- **Apple In-App Purchase** with Restore purchases.

Push notifications were not scaffolded: they need an Apple Developer account for the key and a server to send them.

## Building it, once Xcode is installed

Needs: a Mac with a current Xcode (check the version Capacitor 8 asks for at capacitorjs.com; the project targets iOS 15 and up), Node, and an Apple Developer account for TestFlight.

```sh
git clone https://github.com/thefuelapp/thefuelapp.github.io.git && cd thefuelapp.github.io
git checkout ios-app-store
npm install            # Capacitor and the plugins
npm test               # 85 tests
npm run sync:ios       # copies app/ to ios-web/ and into the Xcode project
npm run open:ios       # opens ios/App/App.xcodeproj in Xcode
npm run build:sim      # or: sync and build for the iPhone 17 simulator from the command line (ad-hoc signed, so the Keychain works)
```

In Xcode: pick the App target → Signing & Capabilities → choose your team. The first build downloads the Swift packages
(Capacitor, RevenueCat). Then run on a simulator or a phone. Run `npm run sync:ios` again after any change to `app/`.

### Not done here, because there is no Xcode on this machine

- `xcodebuild` was never run, so **the project has never been compiled**. `npx cap add ios` and `npx cap sync ios` did run and succeeded.
- Swift package resolution (it happens on first open in Xcode).
- Any run on a simulator or a phone. The native layer was exercised only in desktop Chromium with a pretend `window.Capacitor`.
- **Layout on a real iPhone.** `styles.css` has several fixes written for the home-screen web app (`is-ios-app`, `ios-under`,
  `ios-short`). The app gets `is-native is-standalone` instead. Check the status bar area, the tab bar and the bottom sheets on a
  phone with a notch and one without.
- Signing, an archive, TestFlight, App Store Connect.

## What is stubbed, and what each stub needs

### In-app purchase (guideline 3.1.1)

In the iPhone app the Stripe link is never shown. The paywall shows Apple's prices and calls `iapBuy('yearly' | 'monthly')`;
"Restore purchases" is on the paywall and in Settings. With no RevenueCat key the app either runs the pretend shop (test builds,
`MOCK_PURCHASES: true`) or says "Buying is not switched on in this build yet" (`MOCK_PURCHASES: false`), so a keyless build cannot
take money. The set-up steps are in the v104 section above ("What Cameron needs to set up").

How a subscription reaches the app and `entitlements`: RevenueCat answers the app directly (`iap.js storePremium`, cached on the phone
so Premium opens with no signal, with three days' grace for a renewing plan). For other devices and the website, RevenueCat's webhook
(`supabase/functions/revenuecat-webhook`) writes `entitlements` with `plan = 'premium'`, `expires_at` = the end of the paid-for
period, `source = 'iap:<transaction>'`; renewals move `expires_at` on, an expiry or a refund removes the row, and rows from Stripe,
codes or the mates unlock are never touched. On every launch the app asks RevenueCat again, so a cancellation or refund closes it.

`supabase/functions/revenuecat-webhook/index.ts` is a **draft**: it has never received a real event. Check its field names against
RevenueCat's webhook documentation before trusting it. It needs one secret, `REVENUECAT_WEBHOOK_AUTH`, which lives only in Supabase
secrets and in RevenueCat's dashboard. Known gap: a purchase made before signing in is under an anonymous RevenueCat id, so the
webhook skips it until a later event (a renewal) carries the account id. The iPhone itself is unaffected; only Premium on the website
or a second phone waits. A small "sync" function that asks RevenueCat's API after sign-in would close it.

Decisions taken in the code, easy to reverse:

- **Unlock codes are hidden in the iPhone app** (`IAP.HIDE_CODES`). A code redeemed on the website still opens the app after sign-in.
- **The "bring 3 mates" unlock is hidden in the iPhone app** (`IAP.HIDE_MATES`, v104). Still on the website.
- **No account is needed to buy** (v104; it was required in phase 1).
- **iPhone only**, portrait only (`TARGETED_DEVICE_FAMILY = 1`). The layout was designed for a phone.

### Account deletion (guideline 5.1.1(v))

The app already had this in v102: Settings → Delete my account → confirm → `delete_my_account()` on Supabase → the account and
everything saved to it are deleted, the phone's copy is cleared. No service-role key is involved.

**It does not work on the live project yet.** Checked on 27 November 2026 with the public key: `delete_my_account` and
`fuel_hardening` do not exist there (the API answers `PGRST202`, function not found). `supabase/hardening.sql`
has not been run. Until it is, the website hides the row, and the iPhone app (which always shows it, because Apple requires it)
answers "Deleting from inside the app is not switched on yet". Run `./tools/hardening-setup.sh` (from this repo) before submitting.

### Support and privacy

`app/support.html` gives Instagram `@the.fuelapp` and a visibly labelled placeholder for an email address. No address has been
invented. When there is a real, monitored one: replace the placeholder paragraph in `support.html`, set `SUPPORT_EMAIL` in
`config.js`, and use the same address in App Store Connect. The App Store listing also needs a Support URL
(`https://thefuelapp.github.io/app/support.html` once deployed) and a Privacy Policy URL (`…/app/privacy.html`).

`privacy.html` now names Apple and RevenueCat. If anything else is added (analytics, push), update it and the App Store privacy answers together.

### Shared weekly plans (v108): links open the website, not the app

"Share a link to this week" sends `https://thefuelapp.github.io/?plan=<id>`. Version 1 opens the **web** preview on every phone, with or
without the app installed: the front page passes the link to `/app/?plan=<id>`, which works signed out and before the paywall. An
import there lands in the browser's copy of FU£L, and reaches the iPhone app through the person's account.

Opening the link straight in the iPhone app is a follow-up (nothing below is built). It needs:

1. **Associated Domains** switched on for `com.thefuelapp.fuel` in the Apple developer account, and `applinks:thefuelapp.github.io` in the app's entitlements.
2. `/.well-known/apple-app-site-association` at the root of this repo (it answers 404 today), naming the team id and the path `/` with a `plan` query.
   `.nojekyll` is already here, so Pages will serve the folder.
3. `@capacitor/app`, listening for `appUrlOpen` and handing the id to `PLANS.openPlan(id)` in `app.js`. `SceneDelegate.swift` already passes the link on to Capacitor.

A `fuel://plan/<id>` address would work without step 1, but it does nothing on a phone without the app, so it was left out.

### Lock-In: user-generated content (v109, guideline 1.2)

Nothing shows until `supabase/community.sql` has been run. No comments, messages, photo uploads or follows.

| Apple asks for | Where it is |
| --- | --- |
| Filter objectionable content | `fuel_text_ok()` and `blocked_terms` in `community.sql`: every name, post and shared recipe. Refuses links, emails and phone numbers too |
| Report content and people | Three dots on any post or leaderboard name, then Report. Hidden from the reporter at once, from everyone at 3 different reporters |
| Block abusive users | Same menu, then Block. Works both ways, feed and leaderboard. Undo: Settings → Blocked users |
| Act on reports within 24 hours | `app/owner.html` → Lock-In reports: hide or show a post, ban or unban a person. Nothing sends an alert, so **somebody has to open that page every day** |
| Agree to terms with zero tolerance | The sheet before the first post or challenge (`community_join` keeps the version and time); `community-guidelines.html`; `terms.html` |
| Published contact | Instagram `@the.fuelapp`. **A support email is still needed before submission**: `config.js`, `support.html`, `community-guidelines.html` |
| Account deletion | Every table cascades from `auth.users`, so `delete_my_account()` (`hardening.sql`) removes it all |

Before submitting: say yes to user-generated content in the App Store age-rating questions, add the display name and posts to the App Privacy
answers (linked to the person, app functionality), and give the reviewer an account that has joined with a post or two in the feed.
On the free iPhone version the Sunday check-in is Premium, so a free user can join the challenge but cannot earn points; the screen says so.

### Smaller things

- The Supabase library still loads from a CDN at start-up, as on the web. The app's first ever launch therefore needs a signal.
  Bundling it into the app would remove that.
- Password-reset emails sent from the iPhone app link to the website (`https://thefuelapp.github.io/app/`), where the new
  password is set. There is no deep link back into the app.
- The app name on the home screen is "Fuel" (`CFBundleDisplayName`). Change it in `ios/App/App/Info.plist` if it should be different.
- Version 1.0, build 1.

## How a Stripe purchase reaches `entitlements` today (investigated, nothing changed)

The code is `supabase/functions/payment-webhook/index.ts` (in this repo since 27 November 2026):

1. The app opens the Stripe Payment Link with `?client_reference_id=<Supabase user id>&prefilled_email=<email>` (`app.js: checkoutUrl`).
2. Stripe calls a Supabase Edge Function, `payment-webhook`, on `checkout.session.completed`. It checks Stripe's signature
   (`STRIPE_WEBHOOK_SECRET`, held in Supabase secrets), finds the account by that id (or, failing that, by the receipt email), and
   upserts `entitlements` with `plan = 'lifetime'`, `source = 'stripe:<session>|<payment intent>'` using the service-role key that
   Supabase gives every function. It then records the sale for creator commission (`record_purchase`).
3. On `charge.refunded` it voids the commission and, for a full refund, deletes the `entitlements` row for that payment.
4. The app polls `entitlements` when it comes back to the foreground and for 90 seconds after a Buy tap.

Other ways a row gets there: `redeem_code()` (promo codes, `schema.sql` / `hardening.sql`), `claim_mates()` (`growth.sql`), or by hand in the SQL editor.

Evidence the function is live: a plain GET to `https://htdmdthyrehhvzflajuk.supabase.co/functions/v1/payment-webhook` answers
`ok` (200), which is what the function's code does for anything that is not a POST. Not verified: whether the Stripe dashboard's
webhook points at it, whether the secret is set, and whether the deployed copy is the latest (the full-refund step was added in
v102 and is sent up by the same script that installs `hardening.sql`, which has not been run).

Where it was found during phase 1: only in the private working copy's `supabase/` folder, which is now this repo's `supabase/`.

## How supermarket prices are updated (documented only; no refresh was run)

Prices live in `app/data/ingredients.json`, each pack with the date it was `checked`. The tooling is
at `tools/prices/` and its `README.md` is the full routine. In short, about an hour:

1. Start the dev server with a drop box: `FUEL_DUMP_DIR=$PWD/tools/prices/dumps node serve.mjs`.
2. **Aldi, Tesco, Sainsbury's**: `python3 gen2.py <shop> <start> 40` prints a script for 40 search terms; it is run in a browser tab
   open on that shop's own site and the results are relayed back into `dumps/`. Tesco's bot protection blocks after about 40 quick
   requests, so it is slow and sometimes fails for the day.
3. **ASDA**: `python3 asda_algolia.py` reads the public search index the ASDA site uses. No browser.
4. `python3 refresh.py` matches every pack to its old self and writes `dumps/refresh_report.txt`. Every STALE / AMBIG / FILL / NOFILL
   line is a decision for a person, recorded in `dumps/overrides.json`; re-run until none are left.
5. `python3 apply.py aldi asda sainsburys tesco "note"` writes the new prices into the app. Bump the version, `npm run check`, pull request, merge.

Shelf prices only (no Clubcard or Nectar prices). Lidl publishes no core-range prices, so it cannot be included. The last full refresh
noted in that README was 14 September 2026, and the public prices page says its lists were checked around 20 September 2026: the
prices are about two months old and should be refreshed before launch.

## Tests

```sh
cd app && node --test tests/*.mjs      # or: npm test, from the repo root
```

85 tests, 85 pass (28 Nov 2026, v104: the purchase tests now cover the two plans, the paywall numbers, the (dormant) trial rules, the
Keychain flag and the pretend shop). `npm run check` runs them with the syntax and
file checks. The database tests in `supabase/tests/` run separately (see `README.md`): 41 and 28 pass.

A browser check was also done by hand (headless Chromium, Supabase calls answered locally so nothing reached the live project):
the website build loads with no script errors and still shows the Stripe link and the code box; a pretend iPhone build shows
Apple's price, no Stripe link, no code box, Restore purchases, the reminders switch and Delete my account, and a pretend purchase opens the app.

## Still to do, by a person

v104 (subscriptions), in order:

1. Join the Apple Developer Program, then App Store Connect: Paid Apps agreement, bank and tax, the subscription group, `fuel_yearly`
   (£19.99) and `fuel_monthly` (£2.99), no introductory offer, the In-App Purchase key. Details in the v104 section.
2. RevenueCat: the app, the `premium` entitlement, the `default` offering, the public key into `config.js`, `MOCK_PURCHASES: false`.
3. Deploy the RevenueCat webhook and test with a sandbox Apple ID on a real phone: subscribe, cancel, renew, restore,
   refund.
4. ~~Pick the colours.~~ Done 28 Nov: dark navy (Midnight) stays the default. Locks confirmed 28 Nov, including next week staying open to free users Friday to Sunday.
5. Ask Monetise the questions in "Paid acquisition"; then pick an attribution route.
6. Decide whether the website should move to the same free version and subscription (it still has the free week and £4.99 once).

From phase 1:

1. ~~Decide where the source lives.~~ Done 27 November 2026: this repo. Merging this pull request puts v103 live.
2. Run `./tools/growth-2-setup.sh`, then `./tools/hardening-setup.sh`, so `growth-2.sql` and `hardening.sql` are on the live
   Supabase project and account deletion works. (Checked 27 November 2026: `code_kind` and `fuel_hardening` both answer 404, so neither file has been run.)
3. Join the Apple Developer Program (a yearly fee; about £79 at the time of writing, check Apple's page).
4. Install Xcode on a Mac, open the project, fix whatever the first compile and the first run on a phone turn up.
5. Decide: the name on the App Store, the price tier, whether the mates unlock stays in the iPhone app, a real support email.
6. Sign up to RevenueCat, make the product in App Store Connect, fill in `config.js`, deploy the webhook.
7. Refresh the supermarket prices.
8. App Store Connect listing: screenshots, description, privacy answers, a demo account for the reviewer (one with access, and one
   whose free week has ended so they can see the purchase).
