// Blurring what is behind something is worked out again for every frame of a scroll, once for each thing that asks for it. So only things there is one of
// may ask, never anything a list repeats: a blur on every meal's badge, and on the bar, made each frame of the meal list eight pictures' work instead of one.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, ''), app = read('app.js');
const ONE_OF = ['.plandock', '.cm-top button', '.cm-top em', '.rp-back', '#intro .opt', '#gate .gcard']; // the bar under the meal list, cook mode's two pills, a recipe's Back; the last two have it taken off again further down
const said = new Map(); for (const [, names, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const [, v] of body.matchAll(/(?:^|[;\s-])backdrop-filter:\s*([^;]+)/g)) for (const n of names.split(',')) said.set(n.trim(), [...(said.get(n.trim()) || []), v.trim()]);

test('nothing a list repeats blurs what is behind it', () => {
  assert.ok(said.get('.plandock')?.some((v) => /blur/.test(v)), 'the blurs were found');
  assert.deepEqual([...said].filter(([n, v]) => v.some((x) => x !== 'none') && !ONE_OF.includes(n)).map(([n]) => n), []);
});
test('the bar under the meal list does not blur in the dark looks, where nothing shows through it', () => {
  assert.deepEqual([...new Set(said.get(':root[data-theme=dark] .plandock'))], ['none']); assert.match(css, /:root\[data-theme=dark\] \.plandock \{ background: var\(--panel\);/);
  const dark = [...app.matchAll(/^ {2}\w+: \{ name: '[^']+', dark: true,.*? s2: '([^']+)'/gm)].map((m) => m[1]); assert.ok(dark.length > 5, 'the dark looks were found'); assert.deepEqual(dark.filter((c) => !/^#[0-9a-f]{6}$/i.test(c)), []); // --panel is s2: a plain colour, not a see-through one
});
// The badges show a still copy of the photo instead. It is the same picture: the same address, and it waits for its turn as the photo does, or a photo would be fetched twice or too early.
test('the copy behind a badge is fetched with the photo, never by itself', () => {
  const img = (name) => app.match(new RegExp(`^const ${name} = .*?<img class="[^"]*" (.*?)>`, 'm'))[1].replace(/\$\{(photoOf\(r\)|src)\}/, 'PHOTO');
  assert.equal(img('photoBehind'), img('photoImg')); assert.match(img('photoImg'), /^src="PHOTO" alt="" loading="lazy"/);
});
