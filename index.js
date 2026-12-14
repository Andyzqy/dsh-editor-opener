import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { defaults, discoverEditors, launchEditor, normalizeSettings, pickEditor } from './editors.js';
import { pickExecutable } from './picker.js';

export const inject = ['webServer', 'connection', 'sessions', 'configEditor'];
const openRoute = '/editor-opener/open';
const settingsRoute = '/editor-opener/settings';
const pickerRoute = '/editor-opener/pick-executable';
const sessionPattern = /^session-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export const Config = {
  '~standard': {
    version: 1,
    vendor: 'dsh-editor-opener',
    validate(input) {
      try {
        return { value: { editorSettings: normalizeSettings(input?.editorSettings ?? defaults) } };
      } catch (error) {
        return { issues: [{ message: error.message, path: ['editorSettings'] }] };
      }
    },
  },
};

function reply(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(typeof body === 'string' ? { code: body } : body));
}

function requireOwner(ctx, req, res, peer) {
  // DSH 0.3 authorizes the transport before dispatch. Do not re-authenticate
  // a raw IncomingMessage (not a ConnectionTrustRequest) or replace a peer.
  if (peer !== undefined) {
    if (peer?.principal?.kind === 'owner') return true;
    reply(res, 403, 'unauthorized');
    return false;
  }
  // DSH 0.2.x invokes the handler without a peer.
  const admission = ctx.connection.admit(req);
  if ('rejection' in admission || admission.peer.principal.kind !== 'owner') {
    reply(res, admission.rejection ?? 403, 'unauthorized');
    return false;
  }
  return true;
}

function isJson(req) {
  return req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() === 'application/json';
}

async function readJson(req, limit) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > limit) { req.resume(); throw new Error('Request exceeds size limit'); }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function makeOpenHandler(ctx, {
  readSettings = () => defaults, discover = discoverEditors, launch = launchEditor,
} = {}) {
  return async (req, res, peer) => {
    if (!requireOwner(ctx, req, res, peer)) return;
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST');
      return reply(res, 405, 'method');
    }
    if (!isJson(req)) return reply(res, 415, 'invalid-target');
    let target;
    try { target = await readJson(req, 16384); }
    catch { return reply(res, 400, 'invalid-target'); }
    const { sessionId, path, line } = target ?? {};
    if (typeof sessionId !== 'string' || !sessionPattern.test(sessionId)
        || typeof path !== 'string' || !path || path.includes('\0')
        || (line !== undefined && (!Number.isSafeInteger(line) || line < 1 || line > 2147483647))) {
      return reply(res, 400, 'invalid-target');
    }

    let workspace;
    let file;
    try {
      const live = ctx.sessions.get(sessionId)?.header;
      const header = live ?? (await ctx.get('sessionPersistence')?.stat(sessionId))?.header;
      if (!header?.cwd || !isAbsolute(header.cwd)) return reply(res, 404, 'workspace-unavailable');
      workspace = await realpath(header.cwd);
      file = await realpath(resolve(header.cwd, path));
      const relativeFile = relative(workspace, file);
      if (!relativeFile || relativeFile === '..' || relativeFile.startsWith(`..${sep}`) || isAbsolute(relativeFile)) {
        return reply(res, 400, 'outside-workspace');
      }
      if (!(await stat(file)).isFile()) return reply(res, 404, 'file-unavailable');
    } catch {
      return reply(res, 404, 'file-unavailable');
    }

    try {
      const settings = readSettings();
      const editorId = pickEditor(settings.rules, path);
      if (!editorId || editorId === 'preview') return reply(res, 404, 'no-rule');
      const editor = (await discover(settings.customEditors, { overrides: settings.overrides })).find(candidate => candidate.id === editorId);
      if (!editor?.available) return reply(res, 404, 'editor-unavailable');
      await launch(editor, workspace, file, line);
      return reply(res, 200, { ok: true });
    } catch {
      return reply(res, 502, 'launch-failed');
    }
  };
}

export function makeSettingsHandler(ctx, readSettings, saveSettings, discover = discoverEditors) {
  return async (req, res, peer) => {
    if (!requireOwner(ctx, req, res, peer)) return;
    if (req.method !== 'GET' && req.method !== 'PUT') {
      res.setHeader('allow', 'GET, PUT');
      return reply(res, 405, 'method');
    }
    let settings;
    if (req.method === 'PUT') {
      if (!isJson(req)) return reply(res, 415, 'invalid-settings');
      try { settings = normalizeSettings(await readJson(req, 65536)); }
      catch (error) { return reply(res, 400, { code: 'invalid-settings', message: error.message }); }
    } else settings = readSettings();
    let editors;
    try {
      editors = (await discover(settings.customEditors, { overrides: settings.overrides })).map(({ id, label, available, exe, custom }) => ({
        id, label, available, ...(!custom && exe ? { exe } : {}),
      }));
    } catch {
      return reply(res, 500, 'detection-failed');
    }
    if (req.method === 'PUT') {
      try { await saveSettings(settings); }
      catch { return reply(res, 500, 'save-failed'); }
    }
    return reply(res, 200, { ...settings, editors });
  };
}

export function makePickerHandler(ctx, pick) {
  let picking = false;
  return async (req, res, peer) => {
    if (!requireOwner(ctx, req, res, peer)) return;
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST');
      return reply(res, 405, 'method');
    }
    if (!isJson(req)) return reply(res, 415, 'invalid-picker-request');
    try {
      const body = await readJson(req, 256);
      if (!body || Array.isArray(body) || typeof body !== 'object' || Object.keys(body).length) {
        return reply(res, 400, 'invalid-picker-request');
      }
    } catch {
      return reply(res, 400, 'invalid-picker-request');
    }
    if (picking) return reply(res, 409, 'picker-busy');
    picking = true;
    try {
      return reply(res, 200, { path: await pick() });
    } catch {
      return reply(res, 502, 'picker-failed');
    } finally {
      picking = false;
    }
  };
}

export function apply(ctx, config) {
  if (process.platform !== 'win32') return;
  const entry = ctx.fiber.entry;
  let settings = normalizeSettings(config?.editorSettings ?? defaults);
  const readSettings = () => settings;
  const saveSettings = async (value) => {
    if (!entry) throw new Error('Settings require a profile entry');
    await ctx.configEditor.edit(entry, current => ({ ...current, editorSettings: value }));
    settings = value;
  };
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', auth: 'required', path: openRoute, handler: makeOpenHandler(ctx, { readSettings }) }));
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', auth: 'required', path: settingsRoute, handler: makeSettingsHandler(ctx, readSettings, saveSettings) }));
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', auth: 'required', path: pickerRoute, handler: makePickerHandler(ctx, pickExecutable) }));
}
