// The payment screen is drawn in parts (the photo and headline, the plans, the dates and button). Gives a stand-in #paywall those parts, and html(): all of them together.
export function withParts(el, rest) {
  const parts = {};
  el.querySelector = (sel) => (parts[sel] ||= new Proxy({ innerHTML: '', textContent: '' }, { get: (t, k) => (k in t ? t[k] : rest), set: (t, k, v) => { t[k] = v; return true; } }));
  el.html = () => [el.innerHTML, ...Object.values(parts).map((p) => p.innerHTML || p.textContent)].join('\n');
  return el;
}
// Fitting it to the height of the screen needs a real page.
export const noLayout = (src) => src.replace('function pwFit() {', 'function pwFit() { return;');
