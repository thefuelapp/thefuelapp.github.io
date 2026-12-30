// The price is written by hand on the website, in the terms and in the creator terms. They must say what config.js (and so the paywall) says.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { CONFIG } from '../config.js';
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), { yearly, monthly } = CONFIG.PRICES;
test('every page shows the prices in config.js', () => {
  assert.deepEqual([yearly, monthly], [19.99, 3.99]);
  for (const f of ['../index.html', 'terms.html', 'creator-terms.html']) {
    const t = read(f), said = [...t.matchAll(/£(\d+\.\d\d)(?= (?:a month|monthly))/g)].map((m) => +m[1]);
    assert.ok(said.includes(monthly), `${f} says the monthly price`); assert.deepEqual(said.filter((x) => ![monthly, 1.67].includes(x)), [], `${f}: another monthly price`);
    assert.deepEqual([...t.matchAll(/£(\d+\.\d\d)(?= a year)/g)].map((m) => +m[1]).filter((x) => x !== yearly), [], `${f}: another yearly price`);
  }
});
test('the saving and the commission examples are worked out from those prices', () => {
  const save = Math.round((1 - yearly / (monthly * 12)) * 100); assert.equal(save, 58); assert.ok(read('../index.html').includes(`${save}% less than paying £${monthly} monthly`));
  const cut = (p) => Math.round(Math.round(p * 100) * 0.2); assert.deepEqual([cut(yearly), cut(monthly)], [400, 80]); assert.match(read('creator-terms.html'), /20% of what the person pays, which is about £4\.00 on the yearly plan \(£19\.99\) and 80p on a month \(£3\.99\)/);
});
