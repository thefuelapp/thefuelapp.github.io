// Photo credits (credits.html): one line per meal photo, from img/meals/credits.json and the recipe names. Text only, all escaped.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const link = (href, text) => (/^https:\/\//.test(href || '') ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text));
const [credits, recipes] = await Promise.all([fetch('img/meals/credits.json').then((r) => r.json()), fetch('data/recipes.json').then((r) => r.json())]);
const name = Object.fromEntries(recipes.items.map((r) => [r.id, r.name]));
const rows = Object.values(credits).map((c) => ({ ...c, label: (c.recipes || []).map((id) => name[id] || id).sort().join(', ') || 'Welcome screen' })).sort((a, b) => a.label.localeCompare(b.label));
document.getElementById('credits').innerHTML = rows.map((c) => `<li><b>${esc(c.label)}</b>Photo ${link(c.source, c.title ? `“${c.title}”` : 'source')} by ${link(c.author_url, c.author)}, ${link(c.licence_url, c.licence)}. ${esc(c.changes || '')}</li>`).join('');
