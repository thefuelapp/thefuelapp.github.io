// The front page (index.html). Layout itself needs a browser: this only guards the cause, a box with a fixed width wider than a small phone.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
test('nothing on the front page is set wider than a 320 px phone has room for', () => {
  const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8'), css = html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>')).replace(/\/\*[\s\S]*?\*\//g, '');
  const small = css.match(/@media \(max-width: 350px\) \{([\s\S]*?\})\s*\}/)?.[1] || '', room = 320 - 2 * 24; // the page's own margins
  const fixed = [...css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, who, what]) => { const w = +(what.match(/(?:^|[;\s])width:\s*(\d+)px/)?.[1] || 0); return w > room && !/\.scr$|^\.blob/.test(who.trim()) ? [who.trim()] : []; }); // .scr is the screen inside the drawn phone and .blob the hero's background: both are cut off by the box they sit in
  assert.ok(fixed.includes('.phone')); for (const who of fixed) assert.ok(small.includes(who), `${who} is fixed wider than ${room} px and has no smaller size for small phones`);
});
