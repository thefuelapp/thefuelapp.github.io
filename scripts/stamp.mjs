// Writes app/release.txt: one fingerprint of every file listed in app/sw.js, so a phone can tell a whole release from a half-delivered one.
//   npm run stamp       last thing before committing a change to the app (forgotten? updates still arrive, one open later: see app/sw.js)
//   --check             only says whether it is up to date (npm run check and npm test do this)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
export const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
export const listed = (app = APP) => [...(fs.readFileSync(path.join(app, 'sw.js'), 'utf8').match(/const FILES = \[([\s\S]*?)\];/)?.[1] || '').matchAll(/'([^']+)'/g)].map((m) => m[1]); // empty when the worker is switched off (scripts/sw-off.js)
const sum = (x) => crypto.createHash('sha256').update(x).digest('hex');
export const stampOf = (app = APP) => sum(listed(app).map((f) => sum(fs.readFileSync(path.join(app, f)))).join('\n')); // the same sum as look() in sw.js
export const upToDate = (app = APP) => !listed(app).length || (fs.existsSync(path.join(app, 'release.txt')) && fs.readFileSync(path.join(app, 'release.txt'), 'utf8').trim() === stampOf(app));
if (process.argv[1] === fileURLToPath(import.meta.url)) { if (process.argv.includes('--check')) process.exit(upToDate() ? 0 : 1); fs.writeFileSync(path.join(APP, 'release.txt'), stampOf() + '\n'); console.log('app/release.txt written'); }
