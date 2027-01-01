# Re-prices the packs already in app/data/ingredients.json from what public_pages.py and asda_algolia.py read (1 Jan 2027).
#   python3 apply_pages.py            writes dumps/pages_report.txt and changes nothing
#   python3 apply_pages.py --write    also writes the matched prices, each with the day it was read, and where it was read in sources.json
# The app's own file gets the price and the day. Where each one was read goes in sources.json beside this script, so the app does not carry 800 web addresses.
# Only the price of the very same pack is ever changed: same shop, same size, same words in the name. Anything else keeps its old price and its old date.
# near.json holds the pairs a person has read and accepted although the names differ by a word or two: { "shop: our pack's name": "the page's name" }.
import json, re, os, sys, unicodedata
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(HERE, 'dumps'); ING = os.path.join(HERE, '../../app/data/ingredients.json')
read = lambda f, d: json.load(open(os.path.join(D, f))) if os.path.exists(os.path.join(D, f)) else d
data = json.load(open(ING)); NEAR = json.load(open(os.path.join(HERE, 'near.json'))) if os.path.exists(os.path.join(HERE, 'near.json')) else {}
STOP = set('the and a of in with by or x s pack pk each british irish fresh tesco asda sainsbury sainsburys aldi co frozen approx size'.split())
def ascii_(s): return unicodedata.normalize('NFKD', s.replace('×', 'x')).encode('ascii', 'ignore').decode().lower()
def size(s):
    n = ascii_(s).replace(',', '').replace('litres', 'l').replace('litre', 'l').replace('ltr', 'l'); m = re.search(r'(\d+)\s?x\s?(\d+(?:\.\d+)?)\s?(kg|g|ml|cl|l)\b', n); k = 1
    if m: k, v, u = int(m.group(1)), float(m.group(2)), m.group(3)
    else:
        m = re.search(r'(\d+(?:\.\d+)?)\s?(kg|g|ml|cl|l)\b', n)
        if not m:
            p = re.search(r'(\d+)\s?pints?\b', n); return (round(int(p.group(1)) * 568.26), 'ml') if p else None
        v, u = float(m.group(1)), m.group(2)
    return (k * v * {'kg': 1000, 'l': 1000, 'cl': 10}.get(u, 1), 'g' if u in ('g', 'kg') else 'ml')
def count(s):
    m = re.search(r'\((\d+)\)()|\b(\d+)\s?(?:pack|pk|each|eggs|slices|bagels|wraps|tortillas|pieces|large|medium|mixed size)\b|\bx\s?(\d+)\b(?!\s?(?:g|ml))', ascii_(s)); return int(next(g for g in m.groups() if g)) if m else None
def words(s):
    s = re.sub(r'\((?!\d)[^)]*\)', ' ', ascii_(s)).replace("'", '').replace('&', ' ').replace('%', 'pc'); s = re.sub(r'\b\d+(\.\d+)?\s?x\s?\d+(\.\d+)?\s?(kg|g|ml|cl|l)\b|\b\d+(\.\d+)?\s?(kg|g|ml|cl|l|litres?|ltr|pints?|pack|pk)\b|\bx\s?\d+\b', ' ', s)
    return frozenset(w[:-1] if len(w) > 3 and w.endswith('s') and not w.endswith('ss') else w for w in re.split(r'[^a-z0-9]+', s) if w and w not in STOP and not w.isdigit())
def same_size(a, b): return a is not None and b is not None and a[1] == b[1] and abs(a[0] - b[0]) <= 0.02 * a[0]
pages = {'aldi': [], 'asda': [], 'tesco': [], 'sainsburys': []}; seen = set()
for x in read('pages_aldi.json', []):
    full = x['name'] if (x['brand'] or '').lower() in x['name'].lower() else f"{x['brand'].title()} {x['name']}"; pages['aldi'].append(dict(name=full, size=size(x['size'] or '') or size(x['name']), count=count(x['size'] or '') or count(x['name']), price=x['price'], url=x['url'], read=x['read'], via='aldi.co.uk'))
A = os.path.join(D, 'asda.json'); day = __import__('datetime').date.fromtimestamp(os.path.getmtime(A)).isoformat() if os.path.exists(A) else None
for e in read('asda.json', []):
    for h in e.get('r') or []:
        p = ((h.get('prices') or {}).get('EN') or {}).get('PRICE')
        if p is None or h['id'] in seen or h.get('online') is False or h.get('status') not in (None, 'A'): continue
        seen.add(h['id']); full = h['name'] if (h['brand'] or '').lower() in h['name'].lower() else f"{h['brand']} {h['name']}"; pages['asda'].append(dict(name=full, size=size(h['name']) or size(h['pack'] or ''), count=count(h['name']) or count((h['pack'] or '').lower()), price=p, url=f"https://www.asda.com/groceries/product/{h['id']}", read=day, via='asda.com'))
for s in pages:
    for q in pages[s]: q['w'] = words(q['name'])
out = []; stats = {}; SRC = {}
for it in data['items']:
    for p in it.get('packs', []):
        s = p['shop']
        if s not in pages: continue
        st = stats.setdefault(s, dict(packs=0, matched=0, changed=0, up=0, down=0, near=0, none=0)); st['packs'] += 1
        w, sz, ct = words(p['name']), size(p['name']), count(p['name'])
        if sz is None and it['unit'] in ('g', 'ml'): sz = (p['size'], it['unit'])
        if ct is None and sz is None and it['unit'] == 'each': ct = p['size']
        fits = lambda q: same_size(sz, q['size']) if sz else (q['count'] or (1 if ct == 1 else None)) == ct
        ok = [q for q in pages[s] if fits(q)]; hit = [q for q in ok if q['w'] == w]; key = f"{s}:{it['id']}"; pair = NEAR.get(f"{s}: {p['name']}")
        if pair: hit = [q for q in ok if q['name'] == pair] or [q for q in pages[s] if q['name'] == pair and not q['size'] == sz and 'x' in pair] or hit
        if len({q['price'] for q in hit}) > 1: hit = [q for q in hit if q['price'] == p['price']] # two pages, two prices: only believed when one says what we have
        if hit:
            old = dict(price=p['price'], read=p['checked']); q = hit[0]; st['matched'] += 1; d = round(q['price'] - p['price'], 2); st['changed'] += d != 0; st['up'] += d > 0; st['down'] += d < 0
            out.append(f"{'OK  ' if abs(d) <= 0.35 * p['price'] else 'BIG '} {key} £{p['price']} -> £{q['price']} ({p['checked']}) {p['name']} == {q['name']}")
            if '--write' in sys.argv: p.update(price=round(q['price'], 2), checked=q['read']); SRC[f"{s}: {it['id']}: {p['name']}"] = dict(price=p['price'], read=q['read'], was=old, url=q['url'])
        else:
            near = sorted(((len(q['w'] & w) / len(q['w'] | w), q['name'], q['price']) for q in ok if q['w'] & w), reverse=True)[:2]; near = [n for n in near if n[0] >= 0.5]; st['near' if near else 'none'] += 1
            out.append(f"{'NEAR' if near else 'NONE'} {key} £{p['price']} {p['name']}" + ''.join(f"\n       {n[0]:.2f} £{n[2]} {n[1]}" for n in near))
open(os.path.join(D, 'pages_report.txt'), 'w').write('\n'.join(sorted(out)) + '\n'); print(json.dumps(stats, indent=1))
if '--write' in sys.argv:
    json.dump(data, open(ING, 'w'), indent=1, ensure_ascii=False); open(ING, 'a').write('\n')
    json.dump(dict(sorted(SRC.items())), open(os.path.join(HERE, 'sources.json'), 'w'), indent=1, ensure_ascii=False); open(os.path.join(HERE, 'sources.json'), 'a').write('\n')
