// The "Share my week" picture: JPEG when there are photos on it, and always named and typed as what the browser really made.
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import { drawCard } from '../share-plan.js'; import { openApp } from './helpers/open-app.mjs';
const LOOK = { pg: '8, 8, 8', tx: '#fff', txc: '255, 255, 255', p: '#eee', pt: '#000', ptc: '0, 0, 0', ac: '#fff', dark: true };
/** the real drawCard on a stand-in canvas. make(type) = the type this browser hands back, or null for nothing at all */
async function draw(photos, make) {
  const was = [globalThis.document, globalThis.Image], asked = [], pen = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 100 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  globalThis.document = { fonts: { load: async () => [] }, createElement: () => ({ getContext: () => pen, toBlob: (done, type, quality) => { asked.push({ type, quality }); const t = make(type); done(t && new Blob(['picture'], { type: t })); } }) };
  globalThis.Image = class { width = 400; height = 300; set src(v) { queueMicrotask(() => (v.includes('missing') ? this.onerror() : this.onload())); } };
  mock.timers.enable({ apis: ['setTimeout'] }); // each photo has a ten-second limit, which would keep the test waiting
  try { const blob = await drawCard({ look: LOOK, title: 'My week', cost: '£30', shop: 'Aldi', meals: 4, protein: 150, kcal: 2400, list: photos.map((photo, i) => ({ name: `Meal ${i}`, n: 1, photo })), url: 'https://x/', foot: '', priced: '' }); return { blob, asked }; } finally { mock.timers.reset(); [globalThis.document, globalThis.Image] = was; }
}
test('with a meal photo it is a JPEG; a browser that cannot make one hands back a PNG, and that is what comes out', async () => {
  const { blob, asked } = await draw(['a.jpg', 'missing.jpg'], (t) => t); assert.equal(blob.type, 'image/jpeg'); assert.equal(asked.length, 1); assert.ok(asked[0].quality >= .9 && asked[0].quality < 1, 'below that there are specks around the small words');
  assert.equal((await draw(['a.jpg'], () => 'image/png')).blob.type, 'image/png');
});
test('no photo on it, or none that came: flat colour and words stay a PNG', async () => { for (const none of [[''], ['missing.jpg']]) assert.equal((await draw(none, (t) => t)).blob.type, 'image/png'); });
test('a browser that makes nothing: nothing comes out', async () => { assert.equal((await draw(['a.jpg'], () => null)).blob, null); });

const KINDS = [['image/jpeg', 'my-fuel-week.jpg'], ['image/png', 'my-fuel-week.png']];
async function share(blob, stand) { const A = await openApp({ settings: { onboarded: true } }, { cloud: { enabled: false }, track: () => {}, ...stand }); A.run('(f) => { shareCard = f; PLANS.address = async () => ""; }')(async () => ({ blob, url: 'https://x/', text: 't' })); await A.run('shareWeek()'); }
test('the file handed to the share sheet has the name and type of what was made', async () => {
  for (const [type, name] of KINDS) { const sent = [], asked = []; await share(new Blob(['picture'], { type }), { nativeShare: async () => false, navigator: { canShare: (d) => { asked.push(d.files[0]); return true; }, share: async (d) => { sent.push(d.files[0]); } } }); assert.deepEqual([asked[0].name, asked[0].type, sent[0].name, sent[0].type, sent[0].size], [name, type, name, type, 7]); }
});
test('so has the one the iPhone app writes', async () => { for (const [type, name] of KINDS) { const sent = [], blob = new Blob(['picture'], { type }); await share(blob, { nativeShare: async (o) => { sent.push(o); return 'shared'; } }); assert.equal(sent[0].fileName, name); assert.equal(sent[0].blob, blob); } });
test('no share sheet: the picture itself is shown, to press and hold', async () => {
  const made = URL.createObjectURL, shown = []; URL.createObjectURL = (b) => { shown.push(b); return 'blob:x'; };
  try { for (const [type] of KINDS) { const blob = new Blob(['picture'], { type }); await share(blob, { nativeShare: async () => false, navigator: { canShare: () => false } }); assert.equal(shown.at(-1), blob); } } finally { URL.createObjectURL = made; }
});
