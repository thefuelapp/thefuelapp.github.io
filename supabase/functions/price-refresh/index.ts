// NOT DEPLOYED (written 27 Dec 2026). Supabase Edge Function: the weekly price refresh. Needs supabase/prices.sql first.
// It reads each shop slowly, matches what it finds to the packs the app already prices, and writes to `ingredient_prices`:
//   small, certain changes (up to 25%) go live; everything else waits in the owner page's price queue.
// If a shop refuses, errors, or shows under 60% of its packs, nothing at all is written for that shop. The rules are in lib.mjs.
//
// A shop takes 10 minutes or so and a function call may not, so each call does about 100 seconds and the next carries on. The schedule at the
// bottom of prices.sql calls it every 4 minutes on Tuesday morning; once every shop is finished, further calls do nothing.
//
// Deploy:  npx supabase functions deploy price-refresh --no-verify-jwt --project-ref htdmdthyrehhvzflajuk
// Secrets: npx supabase secrets set PRICE_REFRESH_SECRET=<a long random string> --project-ref htdmdthyrehhvzflajuk
//          The same string goes in the database vault for the schedule. Never in this repo.
// Which shops: PRICE_SHOPS=asda (the default). Others may be added: asda,sainsburys,aldi,waitrose,mands,tesco.
//   asda       its public search index answered a script on 27 Dec 2026.
//   sainsburys, aldi    answered a script with 403 on 27 Dec 2026, so expect them to stop at the first request.
//   mands      Ocado product pages work for about ten requests, then it asks for a browser check. It stops there.
//   waitrose   refuses scripts, so its page reader is written from no real sample. Check it against one before relying on it.
//   tesco      blocks scripts; if switched on it asks once every 10 seconds and stops at the first refusal.
// A refusal is respected: no retries and no way round it. Those shops keep the hand routine in tools/prices/.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { ORDER, runSlice } from './lib.mjs';

const SITE = Deno.env.get('PRICE_SITE') || 'https://thefuelapp.github.io'; // where the app's own prices and search terms are read from
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const ALGOLIA = { app: '8I6WSKCCNV', key: '03e4272048dd17f771da37b57ff8a75e', index: 'ASDA_PRODUCTS' }; // public, search-only: it is in every asda.com page
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

async function request(shop: string, ask: string) {
  const q = encodeURIComponent(ask), headers: Record<string, string> = { 'user-agent': UA, 'accept-language': 'en-GB' };
  const url: Record<string, string> = {
    asda: `https://${ALGOLIA.app}-dsn.algolia.net/1/indexes/${ALGOLIA.index}/query`,
    sainsburys: `https://www.sainsburys.co.uk/groceries-api/gol-services/product/v1/product?filter[keyword]=${q}&page_size=24`,
    aldi: `https://www.aldi.co.uk/results?q=${q}`,
    waitrose: `https://www.waitrose.com/ecom/shop/search?searchTerm=${q}`,
    mands: ask, // a product page address from tools/prices/seed_new_shops.py: Ocado's robots.txt rules out its search
    tesco: `https://www.tesco.com/groceries/en-GB/search?query=${q}&count=48`,
  };
  const init: RequestInit = { headers, signal: AbortSignal.timeout(20000) };
  if (shop === 'asda') { init.method = 'POST'; init.body = JSON.stringify({ query: ask, hitsPerPage: 24 }); Object.assign(headers, { 'content-type': 'application/json', 'x-algolia-application-id': ALGOLIA.app, 'x-algolia-api-key': ALGOLIA.key }); }
  const r = await fetch(url[shop], init);
  return { status: r.status, body: await r.text() };
}
const json = async (path: string) => { const r = await fetch(SITE + path, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); };

async function work() {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const must = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString(), runs = () => db.from('price_refresh_runs'), prices = () => db.from('ingredient_prices');
  const store = {
    runs: async () => must(await runs().select('*').gt('started_at', ago(20 * 3600e3)).order('started_at', { ascending: false })) || [],
    start: async (shop: string) => must(await runs().insert({ shop }).select().single()),
    claim: async (run: { id: number }) => (must(await runs().update({ claimed_at: new Date().toISOString() }).eq('id', run.id).or(`claimed_at.is.null,claimed_at.lt.${ago(200e3)}`).select('id')) || []).length > 0,
    save: async (run: { id: number }, patch: Record<string, unknown>) => { must(await runs().update(patch).eq('id', run.id)); },
    prices: async (shop: string) => { // the API hands back at most 1,000 rows at a time
      const all: Record<string, unknown>[] = [];
      for (let i = 0; ; i += 1000) { const page = must(await prices().select('*').eq('shop', shop).order('ingredient_id').order('pack_name').order('status').range(i, i + 999)) || []; all.push(...page); if (page.length < 1000) return all; }
    },
    write: async (rows: Record<string, unknown>[]) => {
      const byKey = new Map(rows.map((r) => [[r.ingredient_id, r.shop, r.pack_name, r.status].join('|'), { ...r, updated_at: new Date().toISOString() }])), list = [...byKey.values()];
      for (let i = 0; i < list.length; i += 200) must(await prices().upsert(list.slice(i, i + 200), { onConflict: 'ingredient_id,shop,pack_name,status' }));
    },
  };
  const wanted = (Deno.env.get('PRICE_SHOPS') || 'asda').split(',').map((s) => s.trim()).filter((s) => ORDER.includes(s));
  const [ingredients, terms, seed] = await Promise.all([json('/app/data/ingredients.json'), json('/tools/prices/dumps/terms.json'), wanted.includes('mands') ? json('/tools/prices/dumps/seed_waitrose_mands.json') : null]);
  const pages: Record<string, string[]> = { ...(seed?.open || {}) };
  for (const c of seed?.candidates || []) if (c.shop === 'mands' && c.url) (pages[c.id] ||= []).push(c.url);
  const out = await runSlice({
    shops: wanted, items: ingredients.items, terms: Object.fromEntries(terms.map((t: { id: string; term: string }) => [t.id, t.term])), pages,
    store, request, today: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date()),
  });
  console.log(JSON.stringify(out));
}

Deno.serve((req) => {
  const secret = Deno.env.get('PRICE_REFRESH_SECRET') || '', got = req.headers.get('x-refresh-secret') || '';
  if (req.method !== 'POST' || secret.length < 20 || !same(got, secret)) return new Response('unauthorized', { status: 401 });
  // answer at once and carry on: the schedule does not wait two minutes for a reply
  // @ts-ignore EdgeRuntime is provided by Supabase
  EdgeRuntime.waitUntil(work().catch((e) => console.error('price-refresh:', e?.message || e)));
  return new Response(JSON.stringify({ ok: true, started: true }), { status: 202, headers: { 'content-type': 'application/json' } });
});
