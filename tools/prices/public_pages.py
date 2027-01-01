# Prices for Aldi, which refuses scripts on its search pages, from public product pages (1 Jan 2027).
#   python3 public_pages.py aldi      Aldi's own product pages, found in the product sitemap its robots.txt points to
# Writes dumps/pages_<name>.json: every page read, with the product, size, shop, price and address. Nothing reaches the app from here: see apply_pages.py.
# About two pages a second at most. tesco.com and sainsburys.co.uk answer scripts with "Access Denied", so they are left alone.
# Trolley.co.uk is not used: its terms forbid automated reading (see README.md).
import json, re, html, os, sys, time, subprocess, threading
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(HERE, 'dumps'); WHICH = sys.argv[1]; LIMIT = next((int(a) for a in sys.argv[2:] if a.isdigit()), 900)
ITEMS = json.load(open(os.path.join(HERE, '../../app/data/ingredients.json')))['items']
STOP = set('the and a of in with by or x s pack each british fresh'.split())
def toks(s):
    s = html.unescape(s).lower().replace("'", '').replace('’', ''); s = re.sub(r'\b\d+(\.\d+)?\s?(kg|g|ml|l|pk|pack|cl)\b', ' ', s)
    return {w[:-1] if len(w) > 3 and w.endswith('s') else w for w in re.split(r'[^a-z0-9%]+', s) if w and w not in STOP and not w.isdigit()}
lock = threading.Lock(); last = [0.0]
def get(u):
    with lock:
        wait = last[0] + 0.45 - time.time()
        if wait > 0: time.sleep(wait)
        last[0] = time.time()
    return subprocess.run(['curl', '-s', '-L', '-m', '20', u], capture_output=True).stdout.decode('utf8', 'ignore')
pages = {}
def save(): json.dump(list(pages.values()), open(os.path.join(D, f'pages_{WHICH}.json'), 'w'), indent=0, ensure_ascii=False)
TODAY = time.strftime('%Y-%m-%d')
if WHICH == 'aldi':
    urls = sorted(set(re.findall(r'<loc>([^<]+)</loc>', get('https://www.aldi.co.uk/sitemap_products.xml')))); slugs = [(u, toks(re.sub(r'-0{6,}\d+$', '', u.split('/product/')[1]).replace('-', ' '))) for u in urls]
    want = {}
    for it in ITEMS:
        for p in it.get('packs', []):
            if p['shop'] != 'aldi': continue
            pt = toks(p['name']); sc = sorted(((len(pt & s) / len(pt | s), u) for u, s in slugs if pt & s), reverse=True)[:3]
            for j, u in sc:
                if j >= 0.5: want.setdefault(u, j)
    todo = sorted(want, key=lambda u: -want[u])[:LIMIT]; print(len(todo), 'pages', flush=True)
    def one(u):
        s = get(u); m = re.search(r'\{"offers":\{.*?\}\s*</script>', s, re.S)
        if not m: return
        try: j = json.loads(m.group(0).replace('</script>', ''))
        except Exception: return
        if not j['offers'].get('price'): return  # listed, no price today
        size = re.search(r'\|(\d[\d.,]* ?(?:g|kg|ml|l|each|pack))\b', re.sub(r'<[^>]+>', '|', s), re.I)
        pages[u] = dict(url=u, name=j.get('name'), brand=(j.get('brand') or {}).get('name'), size=size.group(1) if size else None, price=float(j['offers']['price']), stock=j['offers'].get('availability', '').split('/')[-1], shop='aldi', read=TODAY)
        if len(pages) % 40 == 0: save()
    with ThreadPoolExecutor(3) as ex: list(ex.map(one, todo))
save(); print('done', len(pages))
