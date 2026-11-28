// Pins a checked photo to a meal: downloads the chosen candidate (from find-candidates.mjs), writes app/img/meals/<recipeId>.jpg
// (640px wide, re-encoded so no camera or GPS metadata is kept), points that recipe's "photo" at it, and records the credit in
// app/img/meals/credits.json. Only for photos a person has looked at and confirmed show the exact dish.
// usage: node tools/meal-images/pin.mjs <picks.json> <candidatesDir>
//   picks.json: { "<recipeId>": { "n": <candidate number>, "shows": "what the photo shows, in a few words" [, "from": "<other recipeId whose candidates it came from>"] }, ... }
//   or { "<recipeId>": { "placeholder": true, "why": "..." } } to pin the neutral placeholder instead of a wrong photo.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const [picksFile, candDir] = process.argv.slice(2);
const picks = JSON.parse(fs.readFileSync(picksFile, 'utf8'));
const RECIPES = 'app/data/recipes.json', CREDITS = 'app/img/meals/credits.json', IMG = 'app/img/meals';
let recipes = fs.readFileSync(RECIPES, 'utf8'); const credits = JSON.parse(fs.readFileSync(CREDITS, 'utf8'));
const UA = { 'User-Agent': 'fuel-meal-photo-audit/1.0 (private app, low volume)' };
const LIC = { by: 'CC BY', 'by-sa': 'CC BY-SA', cc0: 'CC0', pdm: 'Public Domain Mark' };
function setPhoto(rid, value) { // edit only this recipe's "photo" line: re-serialising the file would rewrite literals such as 1.0
  const start = recipes.indexOf(`\n   "id": "${rid}",`); if (start < 0) throw new Error(`no recipe ${rid}`);
  const next = recipes.indexOf('\n   "id": "', start + 10), at = recipes.indexOf('\n   "photo": "', start);
  if (at < 0 || (next > 0 && at > next)) throw new Error(`${rid} has no photo line`);
  const end = recipes.indexOf('"', at + 14);
  recipes = recipes.slice(0, at + 14) + value + recipes.slice(end);
}
for (const [rid, p] of Object.entries(picks)) {
  if (p.placeholder) { setPhoto(rid, 'placeholder'); console.log(rid, '-> placeholder'); continue; }
  const from = p.from || rid; // a candidate found while searching for another meal
  const meta = JSON.parse(fs.readFileSync(path.join(candDir, from, 'meta.json'), 'utf8')).find((m) => m.n === p.n);
  if (!meta) throw new Error(`${rid}: no candidate ${p.n} in ${from}`);
  const full = path.join(candDir, from, `full-${p.n}.jpg`);
  if (!fs.existsSync(full)) { const res = await fetch(meta.url, { headers: UA }); if (!res.ok) throw new Error(`${rid}: download ${res.status}`); fs.writeFileSync(full, Buffer.from(await res.arrayBuffer())); }
  const file = `${rid}.jpg`;
  const size = execFileSync('shots-out/meal-audit/resize', [full, path.join(IMG, file), '640']).toString().trim();
  for (const [f, c] of Object.entries(credits)) if (c.recipe === rid && f !== file) { delete credits[f]; } // the old credit for this meal goes
  credits[file] = { recipe: rid, shows: p.shows, author: meta.creator || 'unknown', author_url: meta.creator_url || '', title: meta.title || '', source: meta.foreign_landing_url, licence: `${LIC[meta.license] || meta.license}${meta.license_version && meta.license_version !== 'N/A' ? ' ' + meta.license_version : ''}`, licence_url: meta.license_url, changes: 'resized to 640px wide', checked: '2026-11-28' };
  setPhoto(rid, rid);
  console.log(rid, '->', file, size, credits[file].licence, meta.creator);
}
fs.writeFileSync(RECIPES, recipes); fs.writeFileSync(CREDITS, JSON.stringify(credits, null, 1) + '\n');
