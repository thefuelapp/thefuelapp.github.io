// Cloud settings. Leave the two Supabase values empty and the app runs entirely on the phone (no accounts, everything unlocked).
// Fill them in and the app gains sign-in, sync between devices, and the free/paid tiers.
export const CONFIG = {
  SUPABASE_URL: 'https://htdmdthyrehhvzflajuk.supabase.co',        // e.g. https://abcdefgh.supabase.co
  SUPABASE_ANON_KEY: 'sb_publishable_ghYVovG_UYVNy6fxnUFd8w_Au3Tryvm',   // the "anon public" key from Supabase → Project Settings → API
  CHECKOUT_URL: 'https://buy.stripe.com/14A7sL43lgAH0S7dnSebu01',        // your Stripe Payment Link (https://buy.stripe.com/...); empty hides the Buy button
  APP_NAME: 'Fuel',
  PRICE_LABEL: '£4.99',    // shown on the access screen; the real price lives in the checkout
  // Help and contact (app/support.html and Settings → About). Instagram is the only public contact today.
  SUPPORT_INSTAGRAM: 'https://www.instagram.com/the.fuelapp/',
  SUPPORT_EMAIL: '',       // TODO(owner): the support address for the App Store listing. Empty = the app shows no email. Also fill it in on support.html and privacy.html.
  // The iPhone app only (Capacitor). The website and the home-screen web app keep paying through CHECKOUT_URL above.
  // Since v104 the iPhone app sells FU£L Premium as an Apple subscription (yearly or monthly, paid from day one: no free trial, the free version is how people try it).
  IAP: {
    REVENUECAT_IOS_KEY: '',                       // TODO(owner): RevenueCat → Project → API keys → the PUBLIC Apple key (starts appl_). Never a secret key (sk_). Empty = buying is off (or pretend, see MOCK_PURCHASES).
    ENTITLEMENT_ID: 'premium',                    // TODO: must match the entitlement made in RevenueCat
    PRODUCTS: { yearly: 'fuel_yearly', monthly: 'fuel_monthly' }, // TODO: must match the two auto-renewable subscriptions made in App Store Connect
    MOCK_PURCHASES: true,                         // TEST BUILDS ONLY: with no RevenueCat key, the paywall pretends to sell (nothing is charged). Set false before any App Store build.
    HIDE_CODES: true,                             // App Review 3.1.1: no unlock codes inside the iPhone app. A code used on the website still opens the app after sign-in.
    HIDE_MATES: true,                             // App Review 3.1.1, and "free for life" undercuts a subscription: no "bring 3 mates" in the iPhone app.
  },
};
