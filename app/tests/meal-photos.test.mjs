// Meal photos: every dish shows its own photo of that exact dish, or the neutral placeholder. Never another dish's photo.
// Added 28 Nov 2026 after an audit found 91 of 130 meals showing the wrong food (docs/meal-image-audit.md).
// Run from app/: node --test tests/*.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const here = (p) => new URL(p, import.meta.url);
const recipes = JSON.parse(fs.readFileSync(here('../data/recipes.json'), 'utf8')).items;
const credits = JSON.parse(fs.readFileSync(here('../img/meals/credits.json'), 'utf8'));
const files = fs.readdirSync(here('../img/meals/')).filter((f) => f.endsWith('.jpg'));
const LICENCES = /^(Unsplash Licence|CC0|Public Domain Mark|CC BY( \d\.\d)?|CC BY-SA( \d\.\d)?)$/;
const WELCOME = ['curry', 'chilli', 'fajitas', 'bolognese', 'eggs']; // the welcome screen's photo arc (app.js introStep) uses these by name

test('every meal has a pinned photo: its own file, or the placeholder', () => {
  for (const r of recipes) {
    assert.equal(typeof r.photo, 'string', `${r.id} has no photo pinned`);
    if (r.photo !== 'placeholder') assert.ok(files.includes(`${r.photo}.jpg`), `${r.id}: img/meals/${r.photo}.jpg is missing`);
  }
});

test('no two different dishes share a photo', () => {
  const seen = {};
  for (const r of recipes) {
    if (r.photo === 'placeholder') continue;
    assert.ok(!seen[r.photo], `${r.id} and ${seen[r.photo]} both use ${r.photo}.jpg`);
    seen[r.photo] = r.id;
  }
});

test('every photo in use is credited, with an allowed licence, and pinned to the same meal both ways', () => {
  for (const r of recipes) {
    if (r.photo === 'placeholder') continue;
    const c = credits[`${r.photo}.jpg`];
    assert.ok(c, `${r.photo}.jpg (${r.id}) has no entry in img/meals/credits.json`);
    assert.equal(c.recipe, r.id, `${r.photo}.jpg is credited to ${c.recipe}, but ${r.id} uses it`);
    assert.match(c.licence, LICENCES, `${r.photo}.jpg: licence "${c.licence}" is not one FU£L may use`);
    assert.ok(c.author && /^https:\/\//.test(c.source || ''), `${r.photo}.jpg needs an author and a source link`);
    assert.ok((c.shows || '').length > 8, `${r.photo}.jpg needs a note of what it shows (checked by eye)`);
  }
});

test('the same source photo is never used twice under different file names', () => {
  const seen = {};
  for (const [f, c] of Object.entries(credits)) { assert.ok(!seen[c.source], `${f} and ${seen[c.source]} are the same photo (${c.source})`); seen[c.source] = f; }
});

test('no stray photos: every file is a meal photo or one of the welcome screen ones, and every credit points at a real file', () => {
  const used = new Set(recipes.map((r) => `${r.photo}.jpg`));
  for (const f of files) assert.ok(used.has(f) || WELCOME.includes(f.slice(0, -4)), `${f} is not used by any meal`);
  for (const w of WELCOME) assert.ok(files.includes(`${w}.jpg`), `welcome screen photo ${w}.jpg is missing`);
  for (const f of Object.keys(credits)) assert.ok(files.includes(f), `credits.json lists ${f}, which is not in img/meals`);
  for (const f of files) assert.ok(credits[f], `${f} has no credit`);
});

test('placeholders are listed, so they get a real photo later', () => {
  const left = recipes.filter((r) => r.photo === 'placeholder').map((r) => r.name);
  if (left.length) console.log(`meals still on the placeholder (${left.length}): ${left.join('; ')}`);
  assert.ok(left.length < recipes.length / 2, 'more than half the meals have no photo');
});
