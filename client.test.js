import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('./client.js', import.meta.url), 'utf8');
const target = { sessionId: 'viewed', path: 'D:/Project/Test.cs', line: 42 };
const rules = [{ extensions: '.cs, Dockerfile; *.tar.gz', editor: 'trae-cn' }];

const editor = { id: 'custom-editor', label: 'Custom', exe: 'C:\\Tools\\Editor.exe', args: ['{file}'] };
const settle = () => new Promise(resolve => setImmediate(resolve));

function activate({ open = async () => ({ ok: true }), getRules = async () => rules, summary,
  customEditors = [], put = async (value, snapshot) => ({ ok: true, json: async () => snapshot(value) }),
  pick = async () => ({ ok: true, json: async () => ({ path: null }) }),
} = {}) {
  function snapshot(value) {
    return { ...value, editors: [{ id: 'trae-cn', label: 'Trae CN', available: true },
      ...value.customEditors.map(({ id, label }) => ({ id, label, available: true }))] };
  }
  let registration;
  let provider;
  let settings;
  let notification;
  const disposers = [];
  const requests = [];
  const listeners = new Map();
  const timers = new Map();
  let timerId = 0;
  const window = {
    __ModuleLoader__: { load(entry) { registration = entry; } },
    addEventListener(type, handler) { listeners.set(type, handler); },
    removeEventListener(type, handler) { if (listeners.get(type) === handler) listeners.delete(type); },
  };
  const fetch = async (url, request) => {
    requests.push({ url, ...request });
    if (url.startsWith('api/changes.summary?')) return { ok: !!summary, json: async () => summary };
    if (url === 'editor-opener/settings') {
      if (request.method === 'PUT') return put(JSON.parse(request.body), snapshot);
      const value = { rules: await getRules(), customEditors };
      return { ok: true, json: async () => snapshot(value) };
    }
    if (url === 'editor-opener/pick-executable') return pick();
    assert.equal(url, 'editor-opener/open');
    return open();
  };
  const previews = [];
  const original = function (...args) { previews.push(args); };
  const sidebarRight = { openResource: original, openResourceIn: original };
  runInNewContext(source, {
    window, fetch,
    setTimeout(callback, delay) { const id = ++timerId; timers.set(id, { callback, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
  });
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
    sidebarRight, previews, window, original, requests, listeners, timers,
    async tick() {
      for (const [id, { callback, delay }] of [...timers]) {
        assert.equal(delay, 400);
        timers.delete(id);
        callback();
      }
      await settle();
    },
    puts: () => requests.filter(({ method }) => method === 'PUT').map(({ body }) => JSON.parse(body)),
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
  const { store } = section.inject();
  store.start();
  await settle();
  assert.equal(store.getSnapshot().draft.rules[0].extensions, '.cs, Dockerfile; *.tar.gz');
  const changed = { rules: [{ extensions: 'Dockerfile', editor: 'preview' }], customEditors: [], overrides: {} };
  store.edit('rules', list => list.map(rule => ({ ...rule, extensions: 'D', editor: 'preview' })));
  store.edit('rules', list => list.map(rule => ({ ...rule, extensions: 'Dockerfile' })));
  assert.equal(store.getSnapshot().status, 'pending');
  assert.equal(plugin.timers.size, 1);
  assert.deepEqual(plugin.puts(), []);
  await plugin.tick();
  assert.deepEqual(plugin.puts(), [changed]);
  assert.equal(store.getSnapshot().status, 'saved');
  assert.equal((await plugin.provider().resolve(target)).length, 0);
  assert.deepEqual(plugin.requests.map(({ method }) => method), ['GET', 'PUT']);
  plugin.unload();
  assert.equal(plugin.settings(), undefined);
});

test('flushes on navigation without losing drafts and preserves the saved version of invalid edits', async () => {
  const plugin = activate({ customEditors: [editor] });
  const { store } = plugin.settings().inject();
  store.start();
  await settle();
  store.addRule();
  store.updateEditor(editor.id, () => ({ exe: 'relative.exe' }));
  store.edit('rules', list => list.map((rule, index) => index === 0 ? { ...rule, extensions: '.js' } : rule));
  assert.equal(store.getSnapshot().invalid, true);
  assert.equal(store.getSnapshot().status, 'pending');
  assert.equal(plugin.puts().length, 0);
  let prevented = false;
  plugin.listeners.get('beforeunload')({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  await settle();
  assert.deepEqual(plugin.puts(), [{ rules: [{ extensions: '.js', editor: 'trae-cn' }], customEditors: [editor], overrides: {} }]);
  assert.equal(store.getSnapshot().draft.rules.length, 2);
  assert.equal(store.getSnapshot().draft.customEditors[0].exe, 'relative.exe');
  assert.equal(store.getSnapshot().accepted.customEditors[0].exe, editor.exe);
  assert.equal(plugin.settings().inject().store, store);
  plugin.unload();
});

test('serializes writes and preserves edits made while a write is active', async () => {
  let finish;
  const plugin = activate({ put: (value, snapshot) => new Promise(resolve => {
    finish = () => resolve({ ok: true, json: async () => snapshot(value) });
  }) });
  const { store } = plugin.settings().inject();
  store.start();
  await settle();
  const change = extensions => store.edit('rules', list => list.map(rule => ({ ...rule, extensions })));
  change('.js');
  await plugin.tick();
  assert.equal(store.getSnapshot().status, 'saving');
  change('.ts');
  plugin.listeners.get('pagehide')();
  assert.deepEqual(plugin.puts().map(value => value.rules[0].extensions), ['.js']);
  finish();
  await settle();
  assert.deepEqual(plugin.puts().map(value => value.rules[0].extensions), ['.js', '.ts']);
  assert.equal(store.getSnapshot().draft.rules[0].extensions, '.ts');
  finish();
  await settle();
  assert.equal(store.getSnapshot().status, 'saved');
  assert.equal(plugin.listeners.has('beforeunload'), false);
});

test('keeps failed edits, reports the error, and retries the current configuration', async () => {
  let attempts = 0;
  const plugin = activate({ put: async (value, snapshot) => ++attempts === 1
    ? { ok: false, json: async () => ({ code: 'invalid-settings', message: 'Host validation detail' }) }
    : { ok: true, json: async () => snapshot(value) } });
  const { store } = plugin.settings().inject();
  store.start();
  await settle();
  store.edit('rules', list => list.map(rule => ({ ...rule, extensions: '.txt' })));
  await plugin.tick();
  assert.equal(store.getSnapshot().status, 'saveFailed');
  assert.equal(store.getSnapshot().detail, 'Host validation detail');
  assert.equal(store.getSnapshot().draft.rules[0].extensions, '.txt');
  store.retry();
  await settle();
  assert.equal(store.getSnapshot().status, 'saved');
  assert.deepEqual(plugin.puts(), [plugin.puts()[0], plugin.puts()[0]]);
});

test('browse posts empty JSON, leaves cancellation alone, reports errors and ignores stale results', async () => {
  let reply;
  const plugin = activate({ customEditors: [editor], pick: () => new Promise(resolve => { reply = resolve; }) });
  const { store } = plugin.settings().inject();
  store.start();
  await settle();
  const choose = path => reply({ ok: true, json: async () => ({ path }) });
  const browse = store.browse(editor.id);
  assert.equal(store.getSnapshot().picker.status, 'picking');
  choose(null);
  await browse;
  assert.equal(store.getSnapshot().draft.customEditors[0].exe, editor.exe);
  assert.equal(store.getSnapshot().picker, null);
  assert.deepEqual(plugin.requests[1], {
    url: 'editor-opener/pick-executable', method: 'POST', headers: plugin.requests[1].headers, body: '{}',
  });
  assert.equal(plugin.requests[1].headers['content-type'], 'application/json');
  const error = store.browse(editor.id);
  reply({ ok: false });
  await error;
  assert.equal(store.getSnapshot().picker.status, 'pickFailed');
  const stale = store.browse(editor.id);
  store.dismissPicker(editor.id);
  store.updateEditor(editor.id, () => ({ exe: 'C:/Manual.exe' }));
  choose('C:/Stale.exe');
  await stale;
  assert.equal(store.getSnapshot().draft.customEditors[0].exe, 'C:/Manual.exe');
  const select = store.browse(editor.id);
  choose('C:/Selected.exe');
  await select;
  await plugin.tick();
  assert.equal(plugin.puts()[0].customEditors[0].exe, 'C:/Selected.exe');
});

test('autosaves a browsed built-in override, keeps it for invalid typing, and clears it on reset', async () => {
  const path = 'C:/Editors/Trae CN.exe';
  const plugin = activate({ pick: async () => ({ ok: true, json: async () => ({ path }) }) });
  const { store } = plugin.settings().inject();
  store.start();
  await settle();
  await store.browse('trae-cn', value => store.updateOverride('trae-cn', value));
  await plugin.tick();
  assert.deepEqual(plugin.puts().map(body => body.overrides), [{ 'trae-cn': path }]);
  store.updateOverride('trae-cn', 'partial');
  await plugin.tick();
  assert.equal(store.getSnapshot().invalid, true);
  assert.equal(plugin.puts().length, 1);
  store.updateOverride('trae-cn', '');
  await plugin.tick();
  assert.deepEqual(plugin.puts().map(body => body.overrides), [{ 'trae-cn': path }, {}]);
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

const review = 'dsh-resource://changes-review/session/viewed/93/4';
const changes = { turn: 4, cwd: 'D:/Game/Tools', total: 2,
  files: [{ path: 'Assets/One.cs' }, { path: 'Assets/My File.cs', display: 'My File.cs' }] };

function cardClick(kind) {
  const card = { hasAttribute: key => key === 'data-single' && kind === 'single' };
  const button = { closest: key => key === '[data-changed-files]' ? card : key === 'li' && kind === 'row' ? {} : null };
  const target = { closest: key => {
    if (key === 'button[aria-describedby]') return kind === 'header' ? null : button;
    return click().target.closest(key);
  } };
  return click({ target });
}

test('changed file rows use the clicked index and original turn directory, not the display name', async () => {
  for (const index of [0, 1]) {
    const plugin = activate({ summary: changes });
    plugin.window.event = cardClick('row');
    plugin.sidebarRight.openResource(review, { params: { index } });
    await settle();
    assert.equal(plugin.requests[0].url, 'api/changes.summary?sessionId=viewed&seq=93');
    assert.deepEqual(plugin.launches(), [{ sessionId: 'viewed', path: `${changes.cwd}/${changes.files[index].path}` }]);
    assert.deepEqual(plugin.previews, []);
  }
});

test('group header and other sessions retain native review, even at index zero', () => {
  const plugin = activate({ summary: changes });
  plugin.window.event = cardClick('header');
  plugin.sidebarRight.openResource(review, { params: { index: 0 } });
  plugin.window.event = cardClick('row');
  plugin.sidebarRight.openResource(review.replace('viewed', 'other'), { params: { index: 0 } });
  assert.equal(plugin.requests.length, 0);
  assert.equal(plugin.previews.length, 2);
});

test('single-file card uses the absolute file path', async () => {
  const plugin = activate({ summary: { ...changes, total: 1, files: [{ path: 'D:/Game/Test.cs' }] } });
  plugin.window.event = cardClick('single');
  plugin.sidebarRight.openResource(review, { params: { index: 0 } });
  await settle();
  assert.deepEqual(plugin.launches(), [{ sessionId: 'viewed', path: 'D:/Game/Test.cs' }]);
});

test('missing or stale summaries, unmatched rules and launch failure preserve review index', async () => {
  for (const config of [{}, { summary: { ...changes, turn: 5 } }, { summary: changes, getRules: async () => [] },
    { summary: changes, open: async () => ({ ok: false }) }]) {
    const plugin = activate(config);
    plugin.window.event = cardClick('row');
    const params = { params: { index: 1 } };
    plugin.sidebarRight.openResource(review, params);
    await settle();
    assert.deepEqual(plugin.previews, [['viewed', review, params]]);
    assert.equal(plugin.launches().length, config.open ? 1 : 0);
  }
});

test('ordinary chat click routes a .bat link without a line number', async () => {
  const plugin = activate({ getRules: async () => [{ extensions: '.bat', editor: 'windows-cmd' }] });
  plugin.window.event = click();
  plugin.sidebarRight.openResource('dsh-resource://file/session/viewed/Build%20Simulator.bat');
  await settle();
  assert.deepEqual(plugin.launches(), [{ sessionId: 'viewed', path: 'Build Simulator.bat' }]);
  assert.deepEqual(plugin.previews, []);
});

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
