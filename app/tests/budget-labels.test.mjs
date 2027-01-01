// Set-up step 3, "work it out from what's left": an iPhone shows an empty date box as a blank grey box, so the words have to be next to it.
import test from 'node:test'; import assert from 'node:assert/strict'; import { openApp } from './helpers/app-in-node.mjs';
test('the money box and the date box each say what they want', async () => {
  const app = await openApp({ at: '2026-12-30T12:00' }); app.run('introStep(STEP.budget)'); const label = (id) => app.page.intro.innerHTML.match(new RegExp(`<label[^>]*>([^<]+)<input[^>]*id="${id}"`))?.[1] || '';
  assert.match(label('intro-loan-left'), /money left/i); assert.match(label('intro-loan-until'), /last until/i);
});
