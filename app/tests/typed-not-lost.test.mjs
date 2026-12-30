// Text left in the "Anything else?" box (set-up step 4, and Settings, Things you do not eat) must be kept however the person leaves it, not only by the
// small Add button. app.js needs a browser, so its own functions are lifted out by name and run against a stand-in page with that one box on it.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as M from '../memory.js';
const lines = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8').split('\n');
const lift = (name) => { const i = lines.findIndex((l) => l.startsWith(`function ${name}(`)); assert.ok(i >= 0, name); let j = i; if (!lines[i].endsWith('}')) while (lines[j] !== '}') j++; return lines.slice(i, j + 1).join('\n'); };
const FNS = ['addAvoidText', 'introStep', 'refreshSet', 'closeSheet'];
function after(boxId, typed, call, already = []) {
  const S = { settings: { avoid: [], avoidText: [...already] } }, box = { value: typed }, el = { hidden: false, innerHTML: '', querySelectorAll: () => [], querySelector: () => null };
  const document = { getElementById: (id) => (id === boxId ? box : /-avoid-text$/.test(id) ? null : el) };
  const run = new Function('S', 'document', 'M', 'INTRO', 'save', 'toast', 'idleWords', 'LOCK', `let setSheet = 'avoid', sheetAfter = null; const settingsSheet = () => ''; ${FNS.map(lift).join('\n')}\ntry { ${call}; } catch (e) { if (!(e instanceof ReferenceError)) throw e; }`); // drawing the next step needs the rest of the app: what was typed must be safe before that
  run(S, document, M, { step: 4 }, () => {}, () => {}, () => [], { closed: () => {} }); return S.settings.avoidText;
}
test('set-up: Next, Back and taking another word off all keep what is typed', () => {
  assert.deepEqual(after('intro-avoid-text', ' Tuna ', 'introStep(5)'), ['tuna'], 'Next'); assert.deepEqual(after('intro-avoid-text', 'gluten', 'introStep(3)', ['tuna']), ['tuna', 'gluten'], 'Back'); assert.deepEqual(after('intro-avoid-text', 'gluten', 'introStep(4)'), ['gluten'], 'the same step again');
});
test('Settings: Done, a tap outside and a tick all keep what is typed', () => {
  assert.deepEqual(after('settings-avoid-text', 'Prawns', 'closeSheet()'), ['prawns'], 'closing'); assert.deepEqual(after('settings-avoid-text', 'prawns', 'refreshSet()'), ['prawns'], 'a tick redraws the sheet');
});
test('an empty box adds nothing, and nothing goes in twice', () => {
  assert.deepEqual(after('intro-avoid-text', '  ', 'introStep(5)'), []); assert.deepEqual(after('intro-avoid-text', 'tuna', 'introStep(5)', ['tuna']), ['tuna']); assert.deepEqual(after('no-box', '', 'closeSheet()'), []);
});
