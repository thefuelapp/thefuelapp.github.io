# Seeds for the two new shops, Waitrose and M&S (27 Dec 2026). Collects CANDIDATE packs for a person to check. Nothing here
# reaches the app: it writes dumps/seed_waitrose_mands.json and dumps/seed_report.txt, and the shops stay hidden until
# approved packs cover 80% of the non-staple ingredients (app/prices-live.js).
#
#   python3 -I tools/prices/seed_new_shops.py                 M&S packs for the non-staple ingredients
#   python3 -I tools/prices/seed_new_shops.py --all           the staples as well
#   python3 -I tools/prices/seed_new_shops.py --limit 20      a short sample
#   python3 -I tools/prices/seed_new_shops.py --report        rebuild the report from what is already collected
#   python3 -I tools/prices/seed_new_shops.py --approve       write the approved packs into app/data/ingredients.json
#
# M&S: its food is sold online by Ocado. Ocado's robots.txt rules out /search and /api, so this never searches. It reads
#   the public product sitemap, picks the M&S products whose address matches an ingredient, and opens only those product
#   pages: one at a time, 3 seconds apart, stopping at the first refusal (403, 429, or the empty 202 page that is its bot
#   check). On 27 Dec 2026 that came after about ten pages, so most of the range is still to collect. The report lists
#   the addresses to open by hand ("OPEN" lines). These are Ocado delivery prices, which can differ from M&S stores.
# Waitrose: its site refuses scripts, and that is respected.
# Either shop by hand: read the pages in a normal browser tab and save rows as dumps/waitrose_1.txt or dumps/mands_1.txt:
#   [{"id": "penne", "r": [["Essential Penne 500g", 0.75]]}]   then run this again with --report.
#
# Decisions go in dumps/seed_decisions.json, keyed "id|shop": {"ok": true}, {"ok": true, "name", "size", "price"} to
# correct it, {"ok": true, "url": "..."} to pick another candidate, or {"drop": true} when the shop has nothing suitable.
import ast, datetime, glob, html, json, os, re, statistics, sys, time, unicodedata, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(HERE, 'dumps')
ING = os.path.join(HERE, '../../app/data/ingredients.json')
OUT, REPORT, DECISIONS = (os.path.join(D, f) for f in ('seed_waitrose_mands.json', 'seed_report.txt', 'seed_decisions.json'))
TODAY = os.environ.get('FUEL_TODAY') or datetime.date.today().isoformat()
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
GAP, PER_ITEM = 3.0, 2

# the size and wording rules are refresh.py's own; that file runs on import, so lift just these definitions out of it
WANT = {'EACH_G', 'size_of', 'pack_size_in_unit', 'BAD', 'TSTOP', 'words_of', 'norm'}
tree = ast.parse(open(os.path.join(HERE, 'refresh.py')).read())
tree.body = [n for n in tree.body if (isinstance(n, ast.FunctionDef) and n.name in WANT) or (isinstance(n, ast.Assign) and getattr(n.targets[0], 'id', '') in WANT)]
exec(compile(tree, 'refresh.py', 'exec'))

def load(path, default):
    return json.load(open(path)) if os.path.exists(path) else default

class Refused(Exception): pass
last = [0.0]
def get(url):
    time.sleep(max(0, last[0] + GAP - time.time()))
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'en-GB'}), timeout=40) as r:
            if r.status != 200: raise Refused('HTTP %d, a bot check' % r.status)
            return r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        if e.code in (404, 410): return ''
        raise Refused('HTTP %d' % e.code)
    except (OSError, urllib.error.URLError) as e: raise Refused(str(e)[:80])
    finally: last[0] = time.time()

def ms_urls():
    """every M&S product address in Ocado's sitemap, kept for a week"""
    keep = os.path.join(D, 'ocado_ms_urls.txt')
    if os.path.exists(keep) and time.time() - os.path.getmtime(keep) < 7 * 86400: return open(keep).read().split()
    robots = get('https://www.ocado.com/robots.txt')
    if re.search(r'^Disallow:\s*/(products/?)?\s*$', robots, re.M | re.I): raise Refused('robots.txt no longer allows product pages')
    index = get('https://www.ocado.com/sitemap.xml')
    urls = []
    for part in re.findall(r'<loc>(https://www\.ocado\.com/[^<]*products[^<]*\.xml)</loc>', index):
        urls += re.findall(r'<loc>(https://www\.ocado\.com/products/m-s-[a-z0-9-]+/\d+)</loc>', get(part))
    open(keep, 'w').write('\n'.join(urls)); return urls

NOT_FOOD = re.compile(r'\b(baby|months?|years?|womens?|mens|girls|boys|legging|jegging|dress|shirt|sock|candle|plant|bouquet|flowers?|wine|beer|gin|percy|colin|chocolate|crackling|collection|gift|christmas|easter|wreath|dog|cat)\b')
PLAIN = {'british', 'free', 'range', 'fresh', 'oakham', 'gold', 'select', 'farm', 'our', 'best', 'ever', 'medium', 'large'}
def pick(urls, term):
    """addresses whose words cover the search term, plainest name first"""
    words = [w.rstrip('s') for w in words_of(term)] or [w.rstrip('s') for w in re.findall(r'[a-z]+', term.lower())]
    found = []
    for u in urls:
        slug = u.split('/')[-2][4:].replace('-', ' '); have = [w.rstrip('s') for w in slug.split()]
        if NOT_FOOD.search(slug) and not NOT_FOOD.search(term.lower()): continue
        if BAD.search(slug) and not BAD.search(term): continue
        # the last word is what the product is: "egg fried rice" is a rice, "free range eggs" are eggs
        if all(w in have for w in words): found.append((have[-1] not in words, len(set(have) - set(words) - PLAIN), len(slug), u))
    return [f[-1] for f in sorted(found)[:PER_ITEM] if not f[0]]

def product(page):
    """the product in the page's JSON-LD block, or None"""
    for block in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', page, re.S):
        try: j = json.loads(block)
        except ValueError: continue
        for p in (j if isinstance(j, list) else [j]):
            if isinstance(p, dict) and p.get('@type') == 'Product':
                o = p.get('offers') or {}; o = o[0] if isinstance(o, list) and o else o
                try: price = float(o.get('price'))
                except (TypeError, ValueError, AttributeError): return None
                b = p.get('brand'); b = b.get('name') if isinstance(b, dict) else b
                return dict(name=html.unescape(str(p.get('name') or ''))[:120], brand=str(b or ''), size_text=str(p.get('size') or '')[:40], price=price, gbp=o.get('priceCurrency') == 'GBP', stock='InStock' in str(o.get('availability')))
    return None

def candidate(it, shop, name, size_text, price, url=None):
    full = name if not size_text or size_text.lower() in name.lower() else name + ' ' + size_text
    size, unit, count = size_of(full)
    sz = pack_size_in_unit(dict(size=size, unit=unit, count=count), it['unit'], it['id'])
    c = dict(id=it['id'], shop=shop, name=full, size=sz, price=price, checked=TODAY, source='seed', flags=[])
    if url: c['url'] = url
    if not sz: c['flags'].append('no size in ' + it['unit'])
    elif it['unit'] == 'each' and not count: c['flags'].append('count guessed')
    others = [p for p in it['packs'] if p['shop'] != 'lidl' and p.get('size')]
    if sz and others:
        per = statistics.median(p['price'] / p['size'] for p in others); mid = statistics.median(p['size'] for p in others)
        if not 0.25 <= sz / mid <= 4: c['flags'].append('pack size unlike the other shops')
        if not 0.5 <= (price / sz) / per <= 3: c['flags'].append('%.1fx the usual price per unit' % ((price / sz) / per))
    return c

def collect_ms(items, terms, done):
    note = 'finished'; urls = []
    try:
        urls = ms_urls(); print(len(urls), 'M&S products listed')
        for n, it in enumerate(items):
            if it['id'] in done: continue
            got = []
            for u in pick(urls, terms.get(it['id'], it['name'])):
                page = get(u)
                if not page: continue  # delisted
                p = product(page)
                if not p: raise Refused('a page with no product in it')
                if p['gbp'] and p['stock'] and p['brand'].upper() in ('M&S', 'M&S FOOD', 'M&S COLLECTION', 'MARKS & SPENCER'):
                    got.append(candidate(it, 'mands', p['name'], p['size_text'], p['price'], u))
            done[it['id']] = got; print(n, it['id'], len(got), flush=True)
            json.dump(done, open(os.path.join(D, 'mands_progress.json'), 'w'))
    except Refused as e: note = 'stopped: ' + str(e)
    return note, {it['id']: pick(urls, terms.get(it['id'], it['name'])) for it in items if it['id'] not in done}

def by_hand(items, shop):
    """rows a person read in a browser tab, dumps/<shop>_*.txt"""
    rows = {}
    for f in sorted(glob.glob(os.path.join(D, shop + '_[0-9]*.txt'))):
        for e in json.load(open(f)): rows[e['id']] = e.get('r') or []
    return [candidate(it, shop, str(n)[:120], '', float(p)) for it in items for n, p in rows.get(it['id'], [])[:PER_ITEM]]

def report(items, cands, notes, to_open):
    dec = load(DECISIONS, {}); lines = []; good = {'mands': 0, 'waitrose': 0}; core = [i for i in items if not i.get('staple')]
    for it in items:
        for shop in ('mands', 'waitrose'):
            mine = [c for c in cands if c['id'] == it['id'] and c['shop'] == shop]; d = dec.get(it['id'] + '|' + shop)
            tag = 'DROPPED' if d and d.get('drop') else 'APPROVED' if d and d.get('ok') else 'NOFILL' if not mine else 'CHECK' if mine[0]['flags'] else 'SEED'
            if tag == 'NOFILL' and shop == 'waitrose': continue
            if tag == 'NOFILL' and to_open.get(it['id']): lines.append('%-9s%-23s%-10s%s' % ('OPEN', it['id'], shop, ' | '.join(to_open[it['id']]))); continue
            if mine and not it.get('staple'): good[shop] += 1
            text = ' | '.join('£%.2f %s [%s%s]%s' % (c['price'], c['name'][:60], c['size'], it['unit'], ' (' + '; '.join(c['flags']) + ')' if c['flags'] else '') for c in mine) or 'nothing listed under this name'
            lines.append('%-9s%-23s%-10s%s' % (tag, it['id'], shop, text))
    head = ['Waitrose and M&S seed candidates, collected %s. None are in the app. Every line needs a person to check it.' % TODAY,
            'M&S prices are Ocado delivery prices.', '']
    for shop, name in (('mands', 'M&S'), ('waitrose', 'Waitrose')):
        head.append('%s: %s. Candidates for %d of %d non-staples (%d%%); the app needs 80%% APPROVED to show the shop.' % (name, notes.get(shop, ''), good[shop], len(core), 100 * good[shop] // max(1, len(core))))
    open(REPORT, 'w').write('\n'.join(head + [''] + sorted(lines)) + '\n'); print('\n'.join(head))

def approve(data, cands):
    """approved packs go into ingredients.json, the same shape as every other pack"""
    dec = load(DECISIONS, {}); n = 0
    for it in data['items']:
        for shop in ('mands', 'waitrose'):
            d = dec.get(it['id'] + '|' + shop)
            if not d or not d.get('ok'): continue
            mine = [c for c in cands if c['id'] == it['id'] and c['shop'] == shop]
            c = next((c for c in mine if c.get('url') == d['url']), None) if d.get('url') else (mine[0] if mine else {})
            p = {k: d.get(k, (c or {}).get(k)) for k in ('name', 'size', 'price')}
            if not all(p.values()): print('SKIPPED', it['id'], shop, 'needs a name, size and price'); continue
            it['packs'] = [q for q in it['packs'] if q['shop'] != shop] + [dict(shop=shop, name=p['name'], size=p['size'], price=p['price'], checked=(c or {}).get('checked', TODAY))]; n += 1
    return n

def main():
    args = sys.argv[1:]; raw = open(ING).read(); data = json.loads(raw)
    items = [i for i in data['items'] if not i.get('hidden') and not i.get('choices') and ('--all' in args or not i.get('staple'))]
    if '--limit' in args: items = items[:int(args[args.index('--limit') + 1])]
    saved = load(OUT, {'notes': {}, 'candidates': []})
    if '--approve' in args:
        n = approve(data, saved['candidates'])
        if n: open(ING, 'w').write(json.dumps(data, ensure_ascii=False, indent=1 if raw.startswith('{\n') else None, separators=None if raw.startswith('{\n') else (',', ':')))
        print(n, 'packs written'); return
    if '--report' not in args:
        terms = {t['id']: t['term'] for t in load(os.path.join(D, 'terms.json'), [])}
        done = load(os.path.join(D, 'mands_progress.json'), {}); note, to_open = collect_ms(items, terms, done)
        saved = {'collected': TODAY, 'notes': {'mands': note, 'waitrose': 'the site refuses scripts, so it has to be read by hand'},
                 'open': to_open, 'candidates': [c for cs in done.values() for c in cs]}
    hand = [c for shop in ('mands', 'waitrose') for c in by_hand(items, shop)]; read = {(c['id'], c['shop']) for c in hand}
    saved['candidates'] = [c for c in saved['candidates'] if (c['id'], c['shop']) not in read] + hand
    json.dump(saved, open(OUT, 'w'), indent=1, ensure_ascii=False)
    report(items, saved['candidates'], saved['notes'], saved.get('open', {}))
if __name__ == '__main__': main()
