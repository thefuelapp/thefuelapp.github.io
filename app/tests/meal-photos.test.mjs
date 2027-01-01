// Meal photos: exactly the ones the live app (v103) shows, meal by meal and byte by byte (Cameron, 29 Dec 2026). No AI pictures, no stock replacements.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const here = (f) => fileURLToPath(new URL(f, import.meta.url)), json = (f) => JSON.parse(fs.readFileSync(here(f), 'utf8'));
const live = json('live-photos.json'), recipes = json('../data/recipes.json').items, credits = json('../img/meals/credits.json'), app = fs.readFileSync(here('../app.js'), 'utf8');
const files = fs.readdirSync(here('../img/meals/')).filter((f) => f.endsWith('.jpg')).sort();

test('every meal shows the photo the live app shows for it', () => { assert.deepEqual(Object.fromEntries(recipes.map((r) => [r.id, r.photo])), live.meals); for (const r of recipes) assert.ok(files.includes(`${r.photo}.jpg`), `${r.id}: ${r.photo}.jpg is missing`); });
test('every photo file is the live one, with none added and none missing', () => { assert.deepEqual(Object.fromEntries(files.map((f) => [f, crypto.createHash('sha256').update(fs.readFileSync(here(`../img/meals/${f}`))).digest('hex').slice(0, 16)])), live.files); });
test('every photo has its photographer, source and licence on the Photo credits page', () => { assert.deepEqual(Object.keys(credits).sort(), files); for (const [f, c] of Object.entries(credits)) { assert.ok(c.author && /^https:\/\/unsplash\.com\/photos\//.test(c.source) && c.licence === 'Unsplash Licence', f); assert.deepEqual(c.recipes, recipes.filter((r) => `${r.photo}.jpg` === f).map((r) => r.id), f); } });
test('nothing says the pictures are made by AI', () => { for (const s of [app, fs.readFileSync(here('../credits.html'), 'utf8'), JSON.stringify(credits)]) assert.doesNotMatch(s, /AI-(made|generated)/i); });
test('the welcome screen uses photos that are there', () => { const arc = app.match(/const arc = \[([^\]]+)\]/)[1].match(/[\w-]+/g); assert.equal(arc.length, 5); for (const f of arc) assert.ok(files.includes(`${f}.jpg`), f); });
