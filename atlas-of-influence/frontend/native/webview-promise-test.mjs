import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const header = process.argv[2];
assert.ok(header, 'Supply the patched webview header path.');
const source = await readFile(header, 'utf8');
const start = source.indexOf('    Webview_.prototype.call = function(method) {');
const end = source.indexOf('    Webview_.prototype.onBind = function(name) {', start);
assert.ok(start >= 0 && end > start, 'The pinned webview JavaScript boundaries changed.');

// Exercise the dependency's actual call/reply implementation, not a copy of it.
// The small harness exposes a count of its otherwise private Promise registry.
const javascript = source.slice(start, end)
  .replace(/\\n\\\r?\n/g, '\n')
  .replace(/\\"/g, '"');
const createHarness = new Function('generateId', `
  var _promises = {};
  function Webview_() {}
  ${javascript}
  return {client: new Webview_(), pending: () => Object.keys(_promises).length};
`);
let sequence = 0;
const { client, pending } = createHarness(() => String(++sequence));
const messages = [];
client.post = (message) => { messages.push(JSON.parse(message)); };

const calls = Array.from({ length: 32 }, () =>
  client.call('atlas_command', { apiVersion: 1, command: 'get_snapshot' }));
assert.equal(pending(), 32, 'The stress fixture did not register its native calls.');
messages.splice(0).forEach((message, index) => {
  client.onReply(message.id, 0, JSON.stringify({ ok: true, snapshot: { month: String(index) } }));
});
assert.equal(pending(), 0, 'Resolved snapshots remain reachable from the Promise registry.');
const results = await Promise.all(calls);
assert.deepEqual(results.map((result) => result.snapshot.month),
  Array.from({ length: 32 }, (_, index) => String(index)));

const rejected = client.call('atlas_command', { apiVersion: 1, command: 'save' });
const rejection = rejected.catch((error) => error);
client.onReply(messages.shift().id, 1, JSON.stringify({ error: 'Save unavailable' }));
assert.equal(pending(), 0, 'Rejected native calls remain in the Promise registry.');
assert.deepEqual(await rejection, { error: 'Save unavailable' });

const malformed = client.call('atlas_command', { apiVersion: 1, command: 'get_snapshot' });
const malformedResult = assert.rejects(malformed, /Failed to parse binding result as JSON/);
client.onReply(messages.shift().id, 0, 'invalid JSON');
assert.equal(pending(), 0, 'Malformed responses retain their rejected Promise.');
await malformedResult;

console.log('webview Promise cleanup: 32 replies, native rejection and malformed JSON passed.');
