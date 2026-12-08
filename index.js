import { execFile } from 'node:child_process';
import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';

export const inject = ['webServer', 'connection', 'sessions'];
const execute = promisify(execFile);
const installDirectory = 'D:\\Trae CN';
const route = '/editor-opener/open';

function reply(res, status, code) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(code ? { code } : { ok: true }));
}

async function readTarget(req) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 16384) {
      req.resume();
      return undefined;
    }
    chunks.push(chunk);
  }
  const { sessionId, path, line } = JSON.parse(Buffer.concat(chunks).toString('utf8')) ?? {};
  if (typeof sessionId !== 'string' || !/^session-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(sessionId)) return undefined;
  if (typeof path !== 'string' || path.includes('\0') || !/\.cs$/i.test(path)) return undefined;
  if (!Number.isSafeInteger(line) || line < 1 || line > 2147483647) return undefined;
  return { sessionId, path, line };
}

async function launchTrae(workspace, path, line) {
  // Invoke the same entry point as trae-cn.cmd with an argument array.
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
  delete env.VSCODE_DEV;
  delete env.VSCODE_IPC_HOOK_CLI;
  await execute(join(installDirectory, 'Trae CN.exe'), [
    join(installDirectory, 'resources', 'app', 'out', 'cli.js'),
    '--goto', workspace, `${path}:${line}:1`,
  ], { env, cwd: workspace, windowsHide: true, timeout: 10000 });
}

export function makeOpenHandler(ctx, launch = launchTrae) {
  return async (req, res) => {
    const rejection = ctx.connection.requestRejection(req);
    if (rejection !== undefined) return reply(res, rejection, 'unauthorized');
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST');
      return reply(res, 405, 'method');
    }
    if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return reply(res, 415, 'invalid-target');
    }
    let target;
    try {
      target = await readTarget(req);
    } catch {
      return reply(res, 400, 'invalid-target');
    }
    if (!target) return reply(res, 400, 'invalid-target');

    let workspace;
    let file;
    try {
      const live = ctx.sessions.get(target.sessionId)?.header;
      const header = live ?? (await ctx.get('sessionPersistence')?.stat(target.sessionId))?.header;
      if (!header?.cwd || !isAbsolute(header.cwd)) return reply(res, 404, 'workspace-unavailable');
      [workspace, file] = await Promise.all([realpath(header.cwd), realpath(resolve(header.cwd, target.path))]);
      const relativeFile = relative(workspace, file);
      if (!relativeFile || relativeFile === '..' || relativeFile.startsWith(`..${sep}`) || isAbsolute(relativeFile) || !/\.cs$/i.test(file)) {
        return reply(res, 400, 'outside-workspace');
      }
      if (!(await stat(file)).isFile()) return reply(res, 404, 'file-unavailable');
    } catch {
      return reply(res, 404, 'file-unavailable');
    }

    try {
      await launch(workspace, file, target.line);
    } catch {
      return reply(res, 502, 'launch-failed');
    }
    return reply(res, 200);
  };
}

export function apply(ctx) {
  if (process.platform !== 'win32') return;
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: route, handler: makeOpenHandler(ctx) }));
}
