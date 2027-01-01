# Launch steps: only the things Cameron has to do

Written 30 December 2026, now for version v112 (v110 plus the calorie calculator, the likes, kitchen and people questions, and refreshed Aldi and ASDA prices, added 1 January 2027). Two separate launches: the **website** can go first, the **App Store** later. Do each list in order.

- **Laptop** = can be done away from home. **Mac mini** = only at home.
- Supabase project: `htdmdthyrehhvzflajuk`. SQL goes in Supabase → SQL Editor → New query → paste → Run. Each should say "Success".

---

## A. Before leaving home

**A1. Send the launch branch to GitHub. (Mac mini, before 31 December.)** It is only on the Mac mini until you do. It does not change the live site. It does make the branch public.
```sh
git -C ~/Projects/fuel-launch-candidate push -u origin feat/launch-candidate
```
**A2. Make a copy to work from. (On whichever Mac you will use.)** Every command below uses it.
```sh
git -C ~/Projects/fuel-ios fetch && git -C ~/Projects/fuel-ios worktree add ~/fuel-launch origin/feat/launch-candidate
```
**A3. On the laptop, check you can sign in** to GitHub, Supabase, Stripe, and later Apple and RevenueCat, including their security codes. Then run `npx supabase login` once.

---

## B. Website launch

**Checked 1 January 2027, from outside with the public key:** `growth.sql`, `growth-2.sql` and a `hardening.sql` are on the live database. `growth-3.sql`, `prices.sql`, `shared-plans.sql` and `community.sql` are not. The website does not need those four to work: until they are run it hides Lock-In, the January Challenge, "Share a link to this week" and "Price wrong?". So B8 can go before B1 to B3; they then switch those features on.

### Database (Laptop)

**B1. Save an undo copy, and check the owner list.** Do steps 0 and 1 of your private note `FOR-CAMERON.md` (in your shared Claude memory, `private-sql-2026-12-28`). There must be exactly one owner: you.
Skip step 0 if you already have the saved note from last time. Do not run any other step from that note: the files here replace them.

**B2. Run these six files, one at a time, in this order.** Safe whether or not you ran the earlier security steps, and safe to run twice.
```sh
pbcopy < ~/fuel-launch/supabase/owner-dashboard.sql
pbcopy < ~/fuel-launch/supabase/hardening.sql
pbcopy < ~/fuel-launch/supabase/growth-3.sql
pbcopy < ~/fuel-launch/supabase/prices.sql
pbcopy < ~/fuel-launch/supabase/shared-plans.sql
pbcopy < ~/fuel-launch/supabase/community.sql
```
- **Not yet: `growth.sql`.** It waits until the new website is live (B10).
- Do not use the copies on GitHub's `main`, or `tools/growth-setup.sh`, until B8 is done. They are older.
- Do not use `tools/hardening-setup.sh`: it sees an older copy and skips the new one.

**B3. Check the database.** Run `CHECK-AFTER-LAUNCH.sql` from the same private folder. Every line should be `true` except the last, which turns `true` after B10. Open `https://thefuelapp.github.io/app/owner.html`, sign in, and check your numbers show.

### Payments (Laptop)

You can launch without B4 to B7. Then nobody can pay on the website, and nobody is locked out either.

**B4. Send up the new payment webhook, straight after B2 and before making any Stripe subscription.** The one live now gives lifetime access for any payment.
```sh
cd ~/fuel-launch && npx supabase functions deploy payment-webhook --no-verify-jwt --project-ref htdmdthyrehhvzflajuk
```
**B5. Stripe → Developers → Webhooks → your existing endpoint.** Address: `https://htdmdthyrehhvzflajuk.supabase.co/functions/v1/payment-webhook`. Tick exactly these eight events:

`checkout.session.completed` · `checkout.session.async_payment_succeeded` · `customer.subscription.created` · `customer.subscription.updated` · `invoice.paid` · `invoice_payment.paid` · `customer.subscription.deleted` · `charge.refunded`

If the signing secret changes, copy it and run `~/fuel-launch/tools/set-stripe-secret.sh`.

**B6. Stripe → Product catalogue → "FU£L Premium", two recurring prices, and two Payment Links for each** (one with a 7-day free trial that asks for the card first, one with no trial):

| Plan | Price | Payment Link returns to |
| --- | --- | --- |
| Yearly | **£19.99** every year | `https://thefuelapp.github.io/app/` |
| Monthly | **£3.99** every month | `https://thefuelapp.github.io/app/` |

- Settings → Checkout and Payment Links → limit customers to one subscription: **on**.
- Settings → Billing → Customer portal: **on**, with cancelling allowed. Copy its login link.
- If a £4.99 monthly price exists, leave its subscribers alone and make a new £3.99 price.
- Settings → Billing: when every retry fails, cancel the subscription.
- Try all four links in Stripe's test mode first: pay, check Premium opens, refund, cancel, check it closes.

**B7. Give Claude the five links** and say "put these in `app/config.js`". The two with a trial go in `CHECKOUT_TRIAL.yearly` and `.monthly`, the two without in `CHECKOUT.yearly` and `.monthly`, and the portal in `BILLING_PORTAL_URL`.

### Go live (Laptop)

**B8. Merge it.** On GitHub: New pull request, `feat/launch-candidate` into `main`, wait for the green tick, then **Merge** (a merge commit, not squash). It is live a few minutes later. Do not merge #144 (v104) before or after it: they clash. Do not merge the older open pull requests either: their fixes are already in here.

**B9. Check it on your own phone.** Open the app, close it, open it again. More → What is new should say **v112**. Home offers the calorie calculator once. Plan a week, tick something on Shop, sign out and in.

**B10. Now the "3 mates" rule** (a mate counts once they have planned a week **and** made an account). Run both, in this order, then `CHECK-AFTER-LAUNCH.sql` again: every line should be `true`.
```sh
pbcopy < ~/fuel-launch/supabase/growth.sql
pbcopy < ~/fuel-launch/supabase/growth-3.sql
```
Accounts that are already free for life stay free. **Any time `growth.sql` is run again, run `growth-3.sql` after it.**

**B11. Stripe: switch off the old £4.99 one-off Payment Link.** People who bought it keep Premium for life.

**B12. Owner page → promo codes:** replace the two oldest codes with new ones.

**If something is wrong:** on the merged pull request press **Revert**, then merge that. Phones go back to v103 with their plans intact (tested). The database can stay as it is.

### While you are away (Laptop, a few minutes a day)
- **Owner page → Lock-In reports, every day.** Nothing sends an alert.
- Post the challenge link only after B2: `https://thefuelapp.github.io/?challenge=january`

---

## C. App Store launch

Joining and review can each take days, so do not promise a date.

### Accounts (Laptop)

**C1. Join the Apple Developer Program**, if you have not. Then App Store Connect → Business: accept the **Paid Apps** agreement, add bank and tax. Nothing can be sold before this says Active.

**C2. A support email you read, not your personal one.** Give it to Claude for `SUPPORT_EMAIL`, `support.html` and `community-guidelines.html`. Apple will not accept the app without a contact.

**C3. App Store Connect → new app.** Bundle id `com.thefuelapp.fuel`. Then Subscriptions → one group, **FU£L Premium**, with two on the same level:

| Product id (permanent, copy exactly) | Length | Price | Introductory offer |
| --- | --- | --- | --- |
| `com.thefuelapp.fuel.yearly` | 1 year | **£19.99** | **Free, 1 week**, all countries, no end date |
| `com.thefuelapp.fuel.monthly` | 1 month | **£3.99** | None |

Set £3.99 **before** it goes on sale: a lower price later moves everybody and cannot be undone. Each needs a name, a description and a screenshot of the payment screen.

**C4. Users and Access → Integrations → In-App Purchase:** make a key and download the `.p8` file. Keep it out of the project folder.

**C5. RevenueCat:**
- App Store app, bundle id `com.thefuelapp.fuel`, with the `.p8` key.
- Import both products. Entitlement: **`premium`**, with both attached.
- Offering: **`default`**, set as current. Annual package (`$rc_annual`) → yearly. Monthly package (`$rc_monthly`) → monthly.
- Give Claude the **public** Apple key (starts `appl_`) for `IAP.REVENUECAT_IOS_KEY` in `app/config.js`. Never a key starting `sk_`.

**C6. The Apple payments webhook** (after `growth-3.sql`, which is in B2). Replace the words in capitals with a long random password:
```sh
cd ~/fuel-launch && npx supabase functions deploy revenuecat-webhook --no-verify-jwt --project-ref htdmdthyrehhvzflajuk
npx supabase secrets set REVENUECAT_WEBHOOK_AUTH=LONG-RANDOM-PASSWORD --project-ref htdmdthyrehhvzflajuk
```
RevenueCat → Integrations → Webhooks: address `https://htdmdthyrehhvzflajuk.supabase.co/functions/v1/revenuecat-webhook`, **Authorization header value** = the same password, **all events**.

### Build and test (Mac mini, or a laptop with Xcode)

**C7. Build.** In the project folder: `npm ci && npm run sync:ios && npm run open:ios`. In Xcode: App target → Signing → your team; then Product → Archive → Distribute → App Store Connect. Needs C2 and C5 done first. Each upload needs a higher build number.

**C8. TestFlight, on a real iPhone with a sandbox Apple account.** Check every one:
- [ ] **Delete the app, install it, open the payment screen straight away: £19.99 and £3.99 both show.**
- [ ] Yearly starts with 1 week free, and shows the day it ends. Monthly has no trial.
- [ ] Cancel in the trial: nothing charged. Delete and reinstall: no second trial.
- [ ] Restore purchases works. Then sign out, Restore, sign in: Premium is still on.
- [ ] Premium bought on the phone also opens on the website with the same account.
- [ ] The webhook shows as delivered in RevenueCat.

While testing, sandbox payments are ignored by the webhook unless you set `REVENUECAT_ALLOW_SANDBOX=1` the same way as the password. **Remove it before launch.**

### Submit (Laptop)

**C9. The listing.** Support address `https://thefuelapp.github.io/app/support.html`, privacy address `https://thefuelapp.github.io/app/privacy.html`. Say **yes** to user-generated content in the age questions. App Privacy: add Purchases, display name and posts, linked to the person, for app functionality. Give the reviewer two accounts: one with Premium and a post in Lock-In, one without Premium.

**C10. Attach both subscriptions to the version, then submit.** Choose "release manually" so it does not go out while you are on a slope.

---

## Still your decision (nothing breaks if you leave them)

| Question | Now |
| --- | --- |
| Creators' 20%: before or after Stripe's and Apple's fees? | Before |
| Do renewals earn creators anything? | No, first payment only |
| When are creators paid? | By hand, once a sale is past its 14-day hold |
| Free days for a creator's visitors on the website | 14 (everybody else 7) |

How to change them: README, "Creator commission".
