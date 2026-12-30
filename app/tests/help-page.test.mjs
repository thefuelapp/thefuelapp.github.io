// Most people who say an app "never replied" were writing about money. The help page answers those questions itself, with what is really true of each way to pay.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const page = read('support.html'), answer = (q) => { const p = page.split('\n').find((l) => l.startsWith(`<p><b>${q}`)); assert.ok(p, `no answer to "${q}"`); return p; };

test('wanting a refund: Apple decides for the iPhone app, and the link goes to Apple\'s own page', () => {
  const a = answer('I want my money back.'); assert.match(a, /href="https:\/\/reportaproblem\.apple\.com"/); assert.match(a, /Request a refund/); assert.match(a, /On the website/); assert.match(a, /href="terms\.html"/);
  assert.match(read('terms.html'), /Refunds are handled by Apple/); // the two pages say the same thing
});
test('charged after cancelling: how to see whether it really was cancelled', () => { const a = answer('I cancelled but was still charged.'); assert.match(a, /Settings → your name → Subscriptions/); assert.match(a, /24 hours before/); });
test('the free trial: how to pay nothing, and that deleting the app does not cancel it', () => { const a = answer('How do I stop the free trial before I pay?'); assert.match(a, /24 hours before/); assert.match(a, /Deleting the app does not cancel/); });
