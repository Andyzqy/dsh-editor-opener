import assert from 'node:assert/strict';
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { makeOpenHandler } from './index.js';

const sessionId = 'session-f4e31d59-1ec5-46ff-9922-e55dad5bbd5e';

async function post(handler, body) {
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
    method: 'POST', headers: { 'content-type': 'application/json' },
  });
  const res = { setHeader() {}, end(body) { this.body = JSON.parse(body); } };
  await handler(req, res);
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
      connection: { requestRejection: () => undefined },
      sessions: { get: () => undefined },
      get: key => key === 'sessionPersistence' ? { stat: id => id === sessionId ? { header: { cwd: workspace } } : undefined } : undefined,
    }, (...args) => { launches.push(args); });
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

test('rejects unauthenticated requests before reading session metadata', async () => {
  const handler = makeOpenHandler({ connection: { requestRejection: () => 401 } });
  assert.deepEqual(await post(handler, {}), [401, { code: 'unauthorized' }]);
});
