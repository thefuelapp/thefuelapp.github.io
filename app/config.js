// Cloud settings. Leave the two Supabase values empty and the app runs entirely on the phone (no accounts, everything unlocked).
// Fill them in and the app gains sign-in, sync between devices, and the free/paid tiers.
export const CONFIG = {
  SUPABASE_URL: 'https://htdmdthyrehhvzflajuk.supabase.co',        // e.g. https://abcdefgh.supabase.co
  SUPABASE_ANON_KEY: 'sb_publishable_ghYVovG_UYVNy6fxnUFd8w_Au3Tryvm',   // the "anon public" key from Supabase → Project Settings → API
  APP_NAME: 'Fuel',
  // FU£L Premium is a subscription everywhere (27 Dec 2026; monthly was £4.99 until 30 Dec): £3.99 a month or £19.99 a year. These are the UK prices the WEBSITE shows;
  // the iPhone app shows whatever the App Store answers. Keep them the same as the prices in Stripe and App Store Connect.
  PRICES: { yearly: 19.99, monthly: 3.99, currency: 'GBP' },
  // How long the website's free week is for somebody who came with a creator's code (everyone else: 7). NOT DECIDED (Cameron): 14 is what it has
  // been since v86; put 7 here to give them the same as everybody. Nobody who has already been given their days loses any.
  CREATOR_TRIAL_DAYS: 14,
  // The website only. TODO(owner): two Stripe Payment Links for SUBSCRIPTIONS, made after the new payment-webhook is deployed (README, "Website
  // subscriptions"). Never put the old £4.99 one-off link back here. While both are empty nobody can pay on the website, so nobody is locked out either.
  CHECKOUT: { yearly: '', monthly: '' },
  BILLING_PORTAL_URL: '',  // TODO(owner): Stripe → Settings → Billing → Customer portal → the login link, so people can cancel by themselves.
  // Help and contact (app/support.html and Settings → About). Instagram is the only public contact today.
  SUPPORT_INSTAGRAM: 'https://www.instagram.com/the.fuelapp/',
  SUPPORT_EMAIL: '',       // TODO(owner): the support address for the App Store listing. Empty = the app shows no email. PLACEHOLDER: it will be a support@ address on a domain that has not been bought yet. Never a personal address. Also fill it in on support.html and community-guidelines.html.
  // New things that are built but not switched on. The website follows this file as soon as it is merged; the iPhone app carries its own copy, so it
  // only changes with the next App Store version.
  FLAGS: {
    GETTING_STARTED: 'off',  // the getting started list for new people (getting-started.js): 'off', 'half' (a fair test: half of new people see it) or 'on'. Run supabase/getting-started.sql first, or nothing is counted.
  },
  // The iPhone app only (Capacitor). The website and the home-screen web app pay through CHECKOUT above.
  // Yearly has a 7-day free trial (Apple's introductory offer, offered once per phone); monthly has none.
  IAP: {
    REVENUECAT_IOS_KEY: '',                       // TODO(owner): RevenueCat → Project → API keys → the PUBLIC Apple key (starts appl_). Never a secret key (sk_). Empty = buying is off.
    ENTITLEMENT_ID: 'premium',                    // TODO: must match the entitlement made in RevenueCat
    PRODUCTS: { yearly: 'com.thefuelapp.fuel.yearly', monthly: 'com.thefuelapp.fuel.monthly' }, // must match the two auto-renewable subscriptions made in App Store Connect
    MOCK_PURCHASES: false,                        // ALWAYS false here: `npm run check` and `npm run sync:ios` refuse anything else. Simulator debug builds, and localhost with ?mock_iap=1, get the pretend shop by themselves (iap.js mockAllowed).
    HIDE_CODES: true,                             // App Review 3.1.1: no unlock codes inside the iPhone app. A code used on the website still opens the app after sign-in.
    HIDE_MATES: true,                             // App Review 3.1.1, and "free for life" undercuts a subscription: no "bring 3 mates" in the iPhone app.
  },
};
