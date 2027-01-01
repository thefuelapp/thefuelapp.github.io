// Finds openly licensed photo candidates for meals, for a person (or Claude) to check by eye before any is used.
// Searches Openverse (api.openverse.org: Flickr, Wikimedia Commons and others) for licences that allow commercial use and changes
// (CC0, public domain, CC BY, CC BY-SA), saves small previews and one labelled contact sheet per meal.
// usage: node tools/meal-images/find-candidates.mjs <queries.json> <outDir> [maxPerMeal=8]
//   queries.json: { "<recipeId>": ["first query", "fallback query", ...], ... }
// Writes <outDir>/<recipeId>/<n>.jpg, <outDir>/<recipeId>/meta.json and <outDir>/<recipeId>.jpg (the contact sheet; needs
// shots-out/meal-audit/contact-sheet, compiled from tools/meal-images/contact-sheet.swift).
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const [qFile, out, maxArg] = process.argv.slice(2); const MAX = +maxArg || 8;
const queries = JSON.parse(fs.readFileSync(qFile, 'utf8'));
const UA = { 'User-Agent': 'fuel-meal-photo-audit/1.0 (private app, low volume)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const preview = (r) => {
  const u = r.url || '';
  if (/staticflickr\.com/.test(u)) return u.replace(/_[a-z]\.jpg$/, '_n.jpg').replace(/(\/\d+_[0-9a-f]+)\.jpg$/, '$1_n.jpg');
  const m = u.match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/(\w\/\w\w)\/(.+)$/);
  if (m) return `${m[1]}/thumb/${m[2]}/${m[3]}/320px-${m[3]}`;
  return r.thumbnail || u;
};
for (const [id, list] of Object.entries(queries)) {
  const dir = path.join(out, id); fs.mkdirSync(dir, { recursive: true });
  const seen = new Set(), found = [];
  for (const q of list) {
    if (found.length >= MAX) break;
    const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license=by,by-sa,cc0,pdm&page_size=20&mature=false`;
    let data; try { data = await (await fetch(url, { headers: UA })).json(); } catch (e) { console.log(id, 'search failed', e.message); continue; }
    for (const r of data.results || []) {
      if (found.length >= MAX || seen.has(r.id)) continue; seen.add(r.id);
      if ((r.width && r.width < 500) || /\b(people|person|man|woman|girl|boy|logo|menu|sign)\b/i.test(`${r.title} ${(r.tags || []).map((t) => t.name).join(' ')}`)) continue;
      found.push({ n: found.length + 1, q, id: r.id, title: r.title, creator: r.creator, creator_url: r.creator_url, license: r.license, license_version: r.license_version, license_url: r.license_url, source: r.source, foreign_landing_url: r.foreign_landing_url, url: r.url, width: r.width, height: r.height, preview: preview(r) });
    }
    await sleep(700);
  }
  const cells = [];
  for (const f of found) {
    const file = path.join(dir, `${f.n}.jpg`);
    try { const res = await fetch(f.preview, { headers: UA }); if (!res.ok) throw new Error(res.status); fs.writeFileSync(file, Buffer.from(await res.arrayBuffer())); cells.push(`${f.n} ${f.license}${f.license_version ? ' ' + f.license_version : ''} ${f.source}\\n${(f.title || '').slice(0, 42)}|${path.resolve(file)}`); }
    catch (e) { f.error = String(e.message || e); }
  }
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(found, null, 1));
  if (cells.length) execFileSync('shots-out/meal-audit/contact-sheet', [path.join(out, `${id}.jpg`), '4', '260', ...cells]);
  console.log(id, found.length, 'candidates');
}
