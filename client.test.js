import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('./client.js', import.meta.url), 'utf8');
const target = { sessionId: 'viewed', path: 'D:/Project/Test.cs', line: 42 };
const rules = [{ extensions: '.cs, Dockerfile; *.tar.gz', editor: 'trae-cn' }];

function activate({ open = async () => ({ ok: true }), getRules = async () => rules } = {}) {
  let registration;
  let provider;
  let settings;
  let notification;
  const disposers = [];
  const requests = [];
  const window = { __ModuleLoader__: { load(entry) { registration = entry; } } };
  const fetch = async (url, request) => {
    requests.push({ url, ...request });
    if (url === 'editor-opener/settings') {
      const snapshot = request.method === 'PUT' ? JSON.parse(request.body) : { rules: await getRules(), customEditors: [] };
      return { ok: true, json: async () => ({ ...snapshot, editors: [] }) };
    }
    assert.equal(url, 'editor-opener/open');
    return open();
  };
  const previews = [];
  const original = function (...args) { previews.push(args); };
  const sidebarRight = { openResource: original, openResourceIn: original };
  runInNewContext(source, { window, fetch });
  assert.equal(registration.id, '@local/dsh-editor-opener');
  registration.factory(name => { assert.equal(name, 'react'); return {}; }).apply({
    sidebarRight,
    effect(register) { disposers.push(register()); },
    slots: {
      inject(name, register) { assert.equal(name, 'settings.section'); disposers.push(register()); },
      register(value) { settings = value; return () => { settings = undefined; }; },
    },
    locale: { register() { return () => {}; }, bind() { return key => key; } },
    contextMenus: {
      register(value) { provider = value; return () => { provider = undefined; }; },
      notify(message) { notification = message; },
    },
  });
  return {
    sidebarRight, previews, window, original, requests,
    launches: () => requests.filter(({ url }) => url === 'editor-opener/open').map(({ body }) => JSON.parse(body)),
    provider: () => provider, settings: () => settings,
    notification: () => notification,
    unload() { disposers.reverse().forEach(dispose => dispose()); },
  };
}

test('registers localized settings in the official slot and sends only configuration on save', async () => {
  const plugin = activate();
  const section = plugin.settings();
  assert.equal(section.name, 'settings.section');
  assert.equal(section.label(), 'title');
  assert.equal(section.locale, 'editor-opener');
  const { load, save } = section.inject();
  assert.deepEqual((await load(true)).rules, rules);
  const changed = { rules: [{ extensions: 'Dockerfile', editor: 'preview' }], customEditors: [] };
  await save(changed);
  assert.deepEqual((await load()).rules, changed.rules);
  assert.deepEqual(plugin.requests.map(({ method }) => method), ['GET', 'PUT']);
  assert.deepEqual(JSON.parse(plugin.requests[1].body), changed);
  plugin.unload();
  assert.equal(plugin.settings(), undefined);
});

test('publishes a generic action and posts the captured reference', async () => {
  const plugin = activate();
  assert.equal(plugin.provider().target, 'file');
  const [action] = await plugin.provider().resolve(target);
  assert.equal(action.label, 'open');
  await action.run();
  assert.deepEqual(plugin.launches(), [target]);
});

test('matches optional lines, case-insensitive extensions and filenames and unregisters on unload', async () => {
  const plugin = activate();
  const resolve = plugin.provider().resolve;
  assert.equal((await resolve({ ...target, line: undefined })).length, 1);
  assert.equal((await resolve({ ...target, line: 0 })).length, 0);
  assert.equal((await resolve({ ...target, path: 'Test.txt' })).length, 0);
  assert.equal((await resolve({ ...target, path: 'Test.CS' })).length, 1);
  assert.equal((await resolve({ ...target, path: 'D:\\foo\\DOCKERFILE' })).length, 1);
  assert.equal((await resolve({ ...target, path: 'assets/example.TAR.GZ' })).length, 1);
  assert.equal(plugin.requests.length, 1);
  plugin.unload();
  assert.equal(plugin.provider(), undefined);
});

test('first preview rule takes precedence over an external catch-all', async () => {
  const plugin = activate({ getRules: async () => [
    { extensions: '.cs', editor: 'preview' }, { extensions: '*', editor: 'trae-cn' },
  ] });
  assert.equal((await plugin.provider().resolve(target)).length, 0);
  assert.equal((await plugin.provider().resolve({ ...target, path: 'readme.txt' })).length, 1);
});

test('menu launch failure explains the problem and previews in the originating session and pane', async () => {
  const plugin = activate({ open: async () => ({ ok: false, json: async () => ({ code: 'outside-workspace' }) }) });
  const [action] = await plugin.provider().resolve({ sessionId: 'viewed', path: 'Assets/My File.cs', paneId: 'pane-1' });
  await action.run();
  assert.equal(plugin.notification(), 'outside');
  assert.equal(plugin.previews[0][0], 'viewed');
  assert.equal(plugin.previews[0][1], 'dsh-resource://file/session/viewed/Assets/My%20File.cs');
  assert.equal(plugin.previews[0][2].paneId, 'pane-1');
  assert.deepEqual(plugin.launches(), [{ sessionId: 'viewed', path: 'Assets/My File.cs' }]);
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

test('ordinary chat click posts the session address and restores the original method on unload', async () => {
  const plugin = activate();
  plugin.window.event = click();
  plugin.sidebarRight.openResource(address, options);
  await settle();
  assert.deepEqual(plugin.launches(), [{ sessionId: 'viewed', path: 'Assets/My File.cs', line: 42 }]);
  assert.deepEqual(plugin.previews, []);
  plugin.unload();
  assert.equal(plugin.sidebarRight.openResource, plugin.original);
});

test('HTTP failures, network failures and settings read failures all fall back to same-session preview', async () => {
  for (const dependencies of [
    { open: async () => ({ ok: false }) },
    { open: async () => { throw new Error('Network unavailable'); } },
    { getRules: async () => { throw new Error('Settings unavailable'); } },
  ]) {
    const plugin = activate(dependencies);
    plugin.window.event = click();
    plugin.sidebarRight.openResource(address, options);
    await settle();
    assert.deepEqual(plugin.previews, [['viewed', address, options]]);
  }
});

test('modified clicks, right click and clicks outside chat keep the native preview', () => {
  const plugin = activate();
  for (const event of [click({ ctrlKey: true }), click({ button: 2 }), click({ detail: 0 }), click({ target: { closest: () => null } }), undefined]) {
    plugin.window.event = event;
    plugin.sidebarRight.openResource(address, options);
  }
  assert.equal(plugin.previews.length, 5);
  assert.deepEqual(plugin.requests, []);
});
