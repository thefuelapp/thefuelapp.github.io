// An iPhone zooms the whole page into any text box whose words are under 16px, and leaves it zoomed. So no text box is.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, ''), app = read('app.js');
// every text box the app draws: its classes, and any size written on the box itself
const boxes = [...app.matchAll(/<(?:input|select|textarea)\b(?![^>]*type="(?:checkbox|radio|range|file)")[^>]*>/g)].map((m) => m[0]), classes = new Set(boxes.flatMap((b) => (b.match(/class="([^"$]*)/)?.[1] || '').split(/\s+/)).filter((c) => c && c !== 'grow'));

test('no text box has words under 16px', () => {
  assert.ok(classes.has('qty') && classes.has('search'), 'the boxes were found');
  const small = []; for (const [, names, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) { const size = body.match(/font-size:\s*([\d.]+)px/); if (!size || size[1] >= 16) continue; for (const n of names.split(',')) { const last = n.trim().split(/[\s>]+/).pop(); if (/^(input|select|textarea)\b(?!.*(checkbox|radio|range|switch))/.test(last) || (!last.startsWith('label') && [...classes].some((c) => last.split(/[.:[]/).includes(c)))) small.push(`${n.trim()} ${size[1]}px`); } }
  assert.deepEqual(small, []); assert.deepEqual(boxes.filter((b) => +(b.match(/font-size:([\d.]+)px/)?.[1] ?? 16) < 16), []);
});
