// Take every meal out through "Change meals" and "Plan my week for me" has to come back at once, not only after leaving the tab.
// app.js needs a browser, so the real refreshPlan is run here up to the point where it either redraws the whole tab or only the parts that changed.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const from = src.indexOf('function refreshPlan('), body = src.slice(from, src.indexOf('\n}\n', from) + 2);
function tap({ portions, cardShown, planned = true, planAdd = true }) {
  let whole = 0; const ids = { 'plan-top': {}, 'pick-head': cardShown ? {} : null };
  const document = { getElementById: (id) => ids[id] ?? null, querySelectorAll: () => [], createElement: () => ({}) };
  new Function('document', 'W', 'S', 'render', 'holdPlace', 'everPlanned', 'lockedCells', 'planTop', 'showPill', 'planSug', 'P', 'weekColours', 'planDock', 'markTabs', 'planAdd', `${body}; refreshPlan();`)(
    document, () => ({ portions, grid: [], days: [] }), { tab: 'plan', tubs: {} }, () => { whole++; }, (_, f) => f(), () => planned, () => ({}), () => '', () => {}, () => '', { freeSlots: () => [] }, () => ({}), () => '', () => {}, planAdd);
  return whole;
}
test('the last meal goes: the whole tab is drawn again, so the button is there', () => assert.equal(tap({ portions: {}, cardShown: false }), 1));
test('the first meal goes in: drawn again, so the button leaves', () => assert.equal(tap({ portions: { chilli: 1 }, cardShown: true }), 1));
test('any other tap still redraws only what changed', () => { assert.equal(tap({ portions: { chilli: 2 }, cardShown: false }), 0); assert.equal(tap({ portions: {}, cardShown: true }), 0); });
test('someone who has never planned keeps their own first card: nothing extra is drawn', () => assert.equal(tap({ portions: { chilli: 1 }, cardShown: true, planned: false }), 0));
