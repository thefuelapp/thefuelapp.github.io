// Things switched on with Premium that must still switch off after it ends. The app's own functions, run through helpers/open-app.mjs.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs';

// The iPhone app after a trial has ended: locks on, nothing owned.
const ended = (settings = {}, more = {}) => openApp({ settings: { onboarded: true, ...settings }, ...more }, { iapWanted: () => true, storePremium: () => null, cloud: { enabled: true }, hasAccess: () => false });
const tap = (a, dataset) => a.run('onAction')({ target: { closest: () => ({ dataset, closest: () => null }) }, preventDefault() {} });
const thighRow = (a) => a.run('renderSettings()').match(/<(?:label|button|div)[^>]*class="gr[^>]*>(?:(?!class="gr[ "]).)*Thigh fillets instead of breast.*?(?=class="gr[ "])/s)[0];

test('"Thigh fillets instead of breast" left on when Premium ends is a switch you can turn off, and then the padlock is back', async () => {
  const a = await ended({ preferThigh: true }); a.S.tab = 'settings'; assert.equal(a.run('isLocked()'), true);
  assert.match(thighRow(a), /data-setting-bool="preferThigh" checked/); assert.doesNotMatch(thighRow(a), /data-action="paywall"/);
  a.run('onChange')({ target: { dataset: { settingBool: 'preferThigh' }, checked: false, closest: () => null } }); assert.equal(a.S.settings.preferThigh, false);
  assert.match(a.el('view').innerHTML, /Thigh fillets instead of breast/); assert.match(thighRow(a), /data-action="paywall"/); assert.doesNotMatch(thighRow(a), /data-setting-bool/);
});
test('a recipe edited with Premium can go back to the original after it ends, without opening the editor', async () => {
  const a = await ended({}, { tweaks: { tuna_pasta: { drop: ['cottage_cheese'], add: [] } } }), page = () => a.run('recipeDetail')(a.run('recById')('tuna_pasta'));
  assert.match(page(), /edited by you/); assert.match(page(), /data-action="tweak-reset" data-id="tuna_pasta"/);
  tap(a, { action: 'tweak-reset', id: 'tuna_pasta' }); assert.equal(a.S.tweaks.tuna_pasta, undefined);
  const now = a.el('sheet-inner').innerHTML; assert.match(now, /Per portion/); assert.doesNotMatch(now, /edited by you|tweak-reset|tweak-done/); assert.match(now, /data-lock="swaps"/);
});
