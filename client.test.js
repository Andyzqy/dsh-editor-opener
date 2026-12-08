import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('./client.js', import.meta.url), 'utf8');
const target = { sessionId: 'viewed', path: 'D:/Project/Test.cs', line: 42 };

function activate(fetch) {
  let registration;
  let provider;
  let notification;
  const disposers = [];
  const window = { __ModuleLoader__: { load(entry) { registration = entry; } } };
  const previews = [];
  const original = function (...args) { previews.push(args); };
  const sidebarRight = { openResource: original, openResourceIn: original };
  runInNewContext(source, { window, fetch });
  assert.equal(registration.id, '@local/dsh-editor-opener');
  registration.factory().apply({
    sidebarRight,
    effect(register) { disposers.push(register()); },
    locale: { register() { return () => {}; }, bind() { return key => key; } },
    contextMenus: {
      register(value) { provider = value; return () => { provider = undefined; }; },
      notify(message) { notification = message; },
    },
  });
  return {
    sidebarRight, previews, window, original,
    provider: () => provider,
    notification: () => notification,
    unload() { disposers.reverse().forEach(dispose => dispose()); },
  };
}

test('posts the captured reference from the menu action', async () => {
  const plugin = activate(async (url, request) => {
    assert.equal(url, 'editor-opener/open');
    assert.equal(request.method, 'POST');
    assert.deepEqual(JSON.parse(request.body), target);
    return { ok: true };
  });
  assert.equal(plugin.provider().target, 'file');
  await plugin.provider().resolve(target)[0].run();
});

test('only adds the action to line references for C# and unregisters on unload', () => {
  const plugin = activate();
  const resolve = plugin.provider().resolve;
  assert.equal(resolve({ ...target, line: undefined }).length, 0);
  assert.equal(resolve({ ...target, line: 0 }).length, 0);
  assert.equal(resolve({ ...target, path: 'Test.txt' }).length, 0);
  assert.equal(resolve({ ...target, path: 'Test.CS' }).length, 1);
  plugin.unload();
  assert.equal(plugin.provider(), undefined);
});

test('explains why an out-of-workspace target cannot be opened', async () => {
  const plugin = activate(async () => ({ ok: false, json: async () => ({ code: 'outside-workspace' }) }));
  await plugin.provider().resolve(target)[0].run();
  assert.equal(plugin.notification(), 'outside');
});

function click(overrides = {}) {
  return {
    type: 'click', button: 0, detail: 1, isTrusted: true,
    target: { closest: selector => selector === '[data-chat-flow]' ? {} : { getAttribute: () => 'viewed' } },
    ...overrides,
  };
}

const address = 'dsh-resource://file/session/viewed/Assets/My%20File.cs';
const options = { params: { line: 42 } };
const settle = () => new Promise(resolve => setImmediate(resolve));

test('ordinary chat click sends the session address; restoring on unload preserves the original method', async () => {
  const requests = [];
  const plugin = activate(async (_, request) => {
    requests.push(JSON.parse(request.body));
    return { ok: true };
  });
  plugin.window.event = click();
  plugin.sidebarRight.openResource(address, options);
  await settle();
  assert.deepEqual(requests, [{ sessionId: 'viewed', path: 'Assets/My File.cs', line: 42 }]);
  assert.deepEqual(plugin.previews, []);
  plugin.unload();
  assert.equal(plugin.sidebarRight.openResource, plugin.original);
});

test('failed launch falls back to preview in the originating session', async () => {
  const plugin = activate(async () => { throw new Error('Network unavailable'); });
  plugin.window.event = click();
  plugin.sidebarRight.openResource(address, options);
  await settle();
  assert.deepEqual(plugin.previews, [['viewed', address, options]]);
});

test('modified clicks, right click and clicks outside chat retain built-in preview', () => {
  const plugin = activate(() => assert.fail('Unexpected editor launch'));
  for (const event of [click({ ctrlKey: true }), click({ button: 2 }), click({ detail: 0 }), click({ target: { closest: () => null } }), undefined]) {
    plugin.window.event = event;
    plugin.sidebarRight.openResource(address, options);
  }
  assert.equal(plugin.previews.length, 5);
});
