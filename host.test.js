import assert from 'node:assert/strict';
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { makeOpenHandler, makePickerHandler, makeSettingsHandler } from './index.js';

const ownerConnection = { admit: () => ({ peer: { principal: { kind: 'owner' } } }) };

const sessionId = 'session-f4e31d59-1ec5-46ff-9922-e55dad5bbd5e';

async function post(handler, body, method = 'POST', peer) {
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body ?? null))]), {
    method, headers: { 'content-type': 'application/json' },
  });
  const res = { setHeader() {}, end(body) { this.body = JSON.parse(body); } };
  await handler(req, res, peer);
  return [res.statusCode, res.body];
}

test('launches inside the originating workspace and refuses sibling paths', async () => {
  const root = await mkdtemp(join(tmpdir(), 'editor-opener-test-'));
  try {
    const workspace = join(root, 'Project');
    await mkdir(workspace);
    const file = join(workspace, 'Test.cs');
    const sibling = join(root, 'Outside.cs');
    await Promise.all([writeFile(file, ''), writeFile(sibling, '')]);
    const launches = [];
    const handler = makeOpenHandler({
      connection: ownerConnection,
      sessions: { get: () => undefined },
      get: key => key === 'sessionPersistence' ? { stat: id => id === sessionId ? { header: { cwd: workspace } } : undefined } : undefined,
    }, {
      readSettings: () => ({ rules: [{ extensions: '.cs', editor: 'trae-cn' }], customEditors: [] }),
      discover: async () => [{ id: 'trae-cn', available: true }],
      launch: (editor, ...args) => { assert.equal(editor.id, 'trae-cn'); launches.push(args); },
    });
    assert.deepEqual(await post(handler, { sessionId, path: file, line: 769, workspace: root }), [200, { ok: true }]);
    const expected = [await realpath(workspace), await realpath(file), 769];
    assert.deepEqual(await post(handler, { sessionId, path: 'Test.cs', line: 769 }), [200, { ok: true }]);
    assert.deepEqual(launches, [expected, expected]);
    assert.deepEqual(await post(handler, { sessionId, path: sibling, line: 1 }), [400, { code: 'outside-workspace' }]);
    assert.equal(launches.length, 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('DSH 0.3 routes use the authorized transport peer without repeating admission', async () => {
  const ctx = { connection: { admit() { throw Error('raw request must not be admitted twice'); } } };
  const owner = { principal: { kind: 'owner' } };
  const viewer = { principal: { kind: 'viewer' } };
  const settings = { rules: [{ extensions: '.cs', editor: 'trae-cn' }], customEditors: [], overrides: {} };
  const get = makeSettingsHandler(ctx, () => settings, () => assert.fail('unexpected save'), async () => []);
  assert.deepEqual(await post(get, null, 'GET', owner), [200, { ...settings, editors: [] }]);
  for (const handler of [get, makePickerHandler(ctx, () => null), makeOpenHandler(ctx)]) {
    assert.deepEqual(await post(handler, {}, 'POST', viewer), [403, { code: 'unauthorized' }]);
  }
});

test('rejects unauthenticated requests before reading session metadata', async () => {
  const handler = makeOpenHandler({ connection: { admit: () => ({ rejection: 401 }) } });
  assert.deepEqual(await post(handler, {}), [401, { code: 'unauthorized' }]);
});

test('settings route requires the owner and persists validated rules', async () => {
  let settings = { rules: [], customEditors: [] };
  const read = () => settings;
  const save = async value => { settings = value; };
  const discover = async () => [{ id: 'vscode', label: 'Visual Studio Code', available: true, exe: 'private' }];
  const handler = makeSettingsHandler({ connection: ownerConnection }, read, save, discover);
  const rule = { extensions: '.js', editor: 'vscode' };
  const [status, data] = await post(handler, { rules: [rule], customEditors: [] }, 'PUT');
  assert.equal(status, 200);
  assert.deepEqual(data.rules, [rule]);
  assert.equal(data.editors[0].exe, 'private');
  assert.deepEqual((await post(handler, null, 'GET'))[1], data);
  const restricted = { admit: () => ({ peer: { principal: { kind: 'viewer' } } }) };
  const denied = makeSettingsHandler({ connection: restricted }, read, save, discover);
  assert.deepEqual(await post(denied, { rules: [], customEditors: [] }, 'PUT'), [403, { code: 'unauthorized' }]);
  assert.deepEqual(settings.rules, [rule]);
});

test('only opens the picker for owners and rejects a concurrent dialog', async () => {
  const restricted = { connection: { admit: () => ({ peer: { principal: { kind: 'viewer' } } }) } };
  const denied = makePickerHandler(restricted, () => assert.fail('Opened picker for viewer'));
  assert.deepEqual(await post(denied, {}), [403, { code: 'unauthorized' }]);

  let close;
  let started;
  const opening = new Promise(resolve => { started = resolve; });
  const selection = new Promise(resolve => { close = resolve; });
  const picker = makePickerHandler({ connection: ownerConnection }, () => { started(); return selection; });
  assert.deepEqual(await post(picker, { path: 'ignored.exe' }), [400, { code: 'invalid-picker-request' }]);
  const first = post(picker, {});
  await opening;
  assert.deepEqual(await post(picker, {}), [409, { code: 'picker-busy' }]);
  close(null);
  assert.deepEqual(await first, [200, { path: null }]);
  assert.deepEqual(await post(picker, {}), [200, { path: null }]);
});

test('returns the selected full executable path and reports picker failures', async () => {
  const ctx = { connection: ownerConnection };
  const path = 'C:\\Program Files\\Editor\\Editor.exe';
  assert.deepEqual(await post(makePickerHandler(ctx, async () => path), {}), [200, { path }]);
  const failing = makePickerHandler(ctx, async () => { throw new Error('No desktop'); });
  assert.deepEqual(await post(failing, {}), [502, { code: 'picker-failed' }]);
});
