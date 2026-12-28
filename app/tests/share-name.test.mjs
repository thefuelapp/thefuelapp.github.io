// The name on a shared week is saved when it was changed, and only then: every save makes this phone's plan the newest one, and the other phone then takes it.
import test from 'node:test'; import assert from 'node:assert/strict';
import { planScreens } from '../share-plan.js';
globalThis.fetch = async () => { throw new TypeError('offline'); }; // the share screens ask the server whether sharing is set up: never the real one
const share = (action, settings, typed) => { let saves = 0, went = 0; const S = { settings }; globalThis.document = { getElementById: (id) => (id === 'share-name' ? { value: typed } : null) };
  planScreens({ S, W: () => ({}), save: () => { saves++; }, cloud: { user: null }, accountSheet: () => { went++; }, sharePicture: () => { went++; } }).action(action, {}); assert.equal(went, 1, 'the sharing itself goes on'); return { saves, name: S.settings.shareName }; };
for (const action of ['sp-link', 'sp-picture']) {
  test(`${action}: a name left as it was is not saved again`, () => {
    assert.deepEqual(share(action, {}, ''), { saves: 0, name: undefined }); assert.deepEqual(share(action, { shareName: 'Sam' }, ' Sam '), { saves: 0, name: 'Sam' });
  });
  test(`${action}: a new name is saved, and so is taking it off`, () => {
    assert.deepEqual(share(action, {}, ' Sam '), { saves: 1, name: 'Sam' }); assert.deepEqual(share(action, { shareName: 'Sam' }, ''), { saves: 1, name: '' });
  });
}
