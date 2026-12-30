// The check-in's counts: dark text is only ever drawn on the yellow button it was chosen for, in the light and the dark look.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), DARK = /^:root(\[data-theme=dark\]|:not\(\[data-theme=light\]\)) /;
/** What a browser would use for `prop` on part ('' the stepper itself, 'b' its number) of a stepper that is or is not at 0: the most specific rule, then the last one. */
function used(prop, part, { zero, dark }) {
  let best = null, value = null;
  for (const [, names, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const name of names.split(',').map((n) => n.trim())) {
    if (DARK.test(name) && !dark) continue; const m = name.replace(DARK, '').match(/^\.stepper(:not\(\.zero\)|\.zero)?(?: (\w+))?$/); if (!m || (m[2] || '') !== part || (m[1] && (m[1] === '.zero') !== zero)) continue;
    const v = body.match(new RegExp(`(?:^|;)\\s*${prop}:\\s*([^;]+)`)); const weight = (DARK.test(name) ? 2 : 0) + (m[1] ? 1 : 0); if (v && (best === null || weight >= best)) { best = weight; value = v[1].trim(); }
  }
  return value;
}
for (const dark of [false, true]) test(`${dark ? 'dark' : 'light'} look: a count is the button's own text on the button's own yellow, and 0 is quiet`, () => {
  for (const part of ['b', 'button']) assert.equal(used('color', part, { zero: false, dark }), 'var(--onac)'); assert.equal(used('background', '', { zero: false, dark }), 'var(--accent)');
  assert.equal(used('color', 'b', { zero: true, dark }), 'var(--muted)'); assert.equal(used('background', '', { zero: true, dark }), 'var(--panel-2)');
});
