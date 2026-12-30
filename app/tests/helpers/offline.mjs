// Tests do not use the network. npm test and scripts/check.sh load this before every test, and helpers that run the app load it too. Whatever a test has not
// replaced itself is refused, which to the app looks like having no signal.
import net from 'node:net'; import { registerHooks } from 'node:module';
const refused = (what) => new TypeError(`Failed to fetch: tests do not use the network, replace this in the test: ${what}`);
globalThis.fetch = async (to) => { throw refused(to?.url || to); };
for (const name of ['WebSocket', 'EventSource']) if (globalThis[name]) globalThis[name] = class { constructor(to) { throw refused(to); } };
registerHooks({ resolve: (from, context, next) => { if (/^https?:/.test(from)) throw refused(from); return next(from, context); } }); // import('https://…')
net.Socket.prototype.connect = function (...to) { const at = [to[0]].flat()[0]; return this.destroy(refused(at?.host || at?.path || at?.port || at)); }; // and everything else: node:http, node:https, node:tls
