import { execFile, spawn } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { win32 as path } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const browserId = 'default-browser';
const commandPromptId = 'windows-cmd';
const browserFile = /\.(?:html?|xhtml|pdf|svg|txt|xml|png|jpe?g|gif|webp|avif|ico)$/i;

const execute = promisify(execFile);
const traeCli = ['resources', 'app', 'out', 'cli.js'];
const versionOrder = new Intl.Collator('en', { numeric: true });

const builtins = [
  { id: browserId, label: 'Default browser', names: [], folders: [], fixed: true },
  { id: 'trae-cn', label: 'Trae CN', names: ['Trae CN.exe'], folders: ['Trae CN'], fallback: 'D:\\Trae CN\\Trae CN.exe' },
  { id: 'vscode', label: 'Visual Studio Code', names: ['Code.exe'], folders: ['Microsoft VS Code'] },
  { id: 'visual-studio', label: 'Visual Studio', names: ['devenv.exe'], folders: [] },
  { id: 'cursor', label: 'Cursor', names: ['Cursor.exe'], folders: ['Cursor'] },
  { id: 'rider', label: 'JetBrains Rider', names: ['rider64.exe', 'rider.exe'], folders: [] },
  { id: 'sublime-text', label: 'Sublime Text', names: ['subl.exe', 'sublime_text.exe'], folders: ['Sublime Text', 'Sublime Text 3'] },
  { id: 'notepad-plus-plus', label: 'Notepad++', names: ['notepad++.exe'], folders: ['Notepad++'] },
  { id: commandPromptId, label: 'Windows Command Prompt (batch files)', names: [], folders: [] },
];
const reservedIds = new Set(['preview', ...builtins.map(({ id }) => id)]);

export const defaults = Object.freeze({
  rules: Object.freeze([]),
  customEditors: Object.freeze([]),
});

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value) {
  return typeof value === 'string' && !value.includes('\0') && value.trim();
}

function fullyQualified(value) {
  return /^[a-z]:[\\/]/i.test(value) || /^[\\/]{2}[^\\/]+[\\/][^\\/]+[\\/]/.test(value);
}

function executablePath(value) {
  return typeof value === 'string' && fullyQualified(value) && !/[\0\r\n"<>|]/.test(value)
    && /\.(?:exe|bat|cmd)$/i.test(value);
}

function isBatchFile(value) {
  return /\.(?:bat|cmd)$/i.test(value);
}

function quoteBatchArgument(value) {
  if (typeof value !== 'string' || /[\0\r\n"%]/.test(value)) {
    throw new TypeError('Batch file paths and arguments cannot contain quotes, percent signs, or line breaks.');
  }
  return `"${value}"`;
}

function quoteBatchCommand(args) {
  // /S /C strips only the outer pair; retain the inner quoting for cmd paths and arguments.
  return `"${args.map(quoteBatchArgument).join(' ')}"`;
}

function isCmdExecutable(value) {
  return path.basename(value).toLowerCase() === 'cmd.exe';
}

function spawnDetached(spawnProcess, executable, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawnProcess(executable, args, { ...options, detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}

function extensionTokens(extensions) {
  return extensions.toLowerCase().split(/[\s,;]+/).filter(Boolean);
}

export function normalizeSettings(input = defaults) {
  if (!record(input)) throw new TypeError('Expected editor settings object');
  const { rules = defaults.rules, customEditors = defaults.customEditors, overrides = {} } = input;
  if (!record(overrides)) throw new TypeError('Expected editor path overrides');
  const normalizedOverrides = {};
  for (const [id, exe] of Object.entries(overrides)) {
    if (!builtins.some(editor => editor.id === id && !editor.fixed) || !text(exe) || !executablePath(exe.trim())) {
      throw new TypeError(`Invalid executable override for ${id}. Use an absolute .exe path.`);
    }
    normalizedOverrides[id] = exe.trim();
  }
  if (!Array.isArray(rules) || !Array.isArray(customEditors)) throw new TypeError('Expected rules and customEditors arrays');

  const ids = new Set(reservedIds);
  const normalizedEditors = Array.from(customEditors, (editor, i) => {
    if (!record(editor) || !text(editor.id) || !text(editor.label) || !text(editor.exe) || !executablePath(editor.exe.trim())) {
      throw new TypeError(`Invalid custom editor at index ${i}. Use an absolute .exe path.`);
    }
    const id = editor.id.trim();
    if (ids.has(id)) throw new TypeError(`Duplicate or reserved editor ID: ${id}`);
    ids.add(id);
    const { args = [] } = editor;
    if (!Array.isArray(args) || Array.from(args).some(arg => typeof arg !== 'string' || arg.includes('\0'))) {
      throw new TypeError(`Invalid argument array for custom editor ${id}`);
    }
    return { id, label: editor.label.trim(), exe: editor.exe.trim(), args: [...args] };
  });
  const normalizedRules = Array.from(rules, (rule, i) => {
    if (!record(rule) || !text(rule.extensions) || !extensionTokens(rule.extensions).length || !text(rule.editor)) {
      throw new TypeError(`Invalid editor rule at index ${i}`);
    }
    const editor = rule.editor.trim();
    if (!ids.has(editor)) throw new TypeError(`Unknown editor ID in rule at index ${i}: ${editor}`);
    return { extensions: rule.extensions.trim(), editor };
  });
  return { rules: normalizedRules, customEditors: normalizedEditors, overrides: normalizedOverrides };
}

export function pickEditor(rules, file) {
  const base = path.basename(file).toLowerCase();
  if (!base) return undefined;
  return rules.find(({ extensions }) => extensionTokens(extensions).some(pattern => {
    if (pattern === '*') return true;
    const extension = pattern.startsWith('*.') ? pattern.slice(1) : pattern;
    return base === extension || base.endsWith(extension.startsWith('.') ? extension : `.${extension}`);
  }))?.editor;
}

function getEnv(env, name) {
  const key = Object.keys(env).find(key => key.toLowerCase() === name.toLowerCase());
  return key && env[key];
}

function expandEnvironment(value, env) {
  return value.replace(/%([^%]+)%/g, (match, name) => getEnv(env, name) ?? match);
}

function absolutePath(value, env) {
  const candidate = expandEnvironment(value?.trim().replace(/^"(.*)"$/, '$1') ?? '', env);
  return fullyQualified(candidate) ? candidate : undefined;
}

async function isFile(file) {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

async function childDirectories(dir, pattern, readDirectory) {
  try {
    const entries = await readDirectory(dir, { withFileTypes: true });
    return entries.filter(entry => (entry.isDirectory() || entry.isSymbolicLink()) && pattern.test(entry.name))
      .map(entry => entry.name).sort((a, b) => versionOrder.compare(b, a)).map(name => path.join(dir, name));
  } catch {
    return [];
  }
}

async function riderBinDirectories(programDirs, local, readDirectory) {
  const roots = programDirs.map(root => path.join(root, 'JetBrains'));
  if (local) roots.push(path.join(local, 'Programs'), path.join(local, 'Programs', 'JetBrains'));
  const installs = (await Promise.all(roots.map(root => childDirectories(root, /^(?:JetBrains )?Rider(?:$|[ -])/i, readDirectory)))).flat();
  if (local) {
    // Older Toolbox installs use apps/Rider/ch-0/<build>/bin.
    const apps = path.join(local, 'JetBrains', 'Toolbox', 'apps');
    const channels = (await Promise.all(['Rider', 'RD'].map(name => childDirectories(path.join(apps, name), /^ch-\d+$/, readDirectory)))).flat();
    const versions = await Promise.all(channels.map(dir => childDirectories(dir, /^\d/, readDirectory)));
    installs.push(...versions.flat());
  }
  return installs.map(dir => path.join(dir, 'bin'));
}

async function appPaths(names, env, run) {
  const systemRoot = absolutePath(getEnv(env, 'SystemRoot') ?? 'C:\\Windows', env);
  if (!systemRoot) return [];
  const reg = path.join(systemRoot, 'System32', 'reg.exe');
  const results = await Promise.all(['HKCU\\SOFTWARE', 'HKLM\\SOFTWARE', 'HKLM\\SOFTWARE\\WOW6432Node']
    .flatMap(root => names.map(async name => {
      const key = `${root}\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${name}`;
      try {
        const { stdout } = await run(reg, ['query', key, '/ve'], { shell: false, windowsHide: true, timeout: 1500 });
        const value = /^\s*[^\r\n]+?\s+REG_(?:EXPAND_)?SZ[ \t]+([^\r\n]+)$/mi.exec(stdout)?.[1];
        const candidate = absolutePath(value, env);
        return candidate && path.basename(candidate).toLowerCase() === name.toLowerCase() ? candidate : undefined;
      } catch {
        return undefined;
      }
    })));
  return results.filter(Boolean);
}

async function visualStudioPaths(programDirs, fileExists, run) {
  for (const root of new Set(programDirs)) {
    const vswhere = path.join(root, 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
    if (!await fileExists(vswhere)) continue;
    try {
      const { stdout } = await run(vswhere, ['-prerelease', '-products', '*', '-find', 'Common7\\IDE\\devenv.exe'], {
        shell: false, windowsHide: true, timeout: 1500,
      });
      const candidates = stdout.split(/\r?\n/).map(line => line.trim())
        .filter(file => executablePath(file) && path.basename(file).toLowerCase() === 'devenv.exe');
      if (candidates.length) return candidates;
    } catch {
      // Continue with the next installer or App Paths if vswhere is unavailable.
    }
  }
  return [];
}

async function defaultBrowserPath(env, run) {
  const root = absolutePath(getEnv(env, 'SystemRoot') ?? 'C:\\Windows', env);
  if (!root) return;
  const reg = path.join(root, 'System32', 'reg.exe');
  async function query(key, args) {
    const { stdout } = await run(reg, ['query', key, ...args], { shell: false, windowsHide: true, timeout: 1500 });
    return /^\s*[^\r\n]+?\s+REG_(?:EXPAND_)?SZ[ \t]+([^\r\n]+)$/mi.exec(stdout)?.[1]?.trim();
  }
  try {
    const protocolKeys = [
      'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice',
      'HKCR\\https\\shell\\open\\command',
    ];
    let progId;
    for (const key of protocolKeys) {
      try {
        progId = key.endsWith('\\command') ? key.slice(5, -'\\shell\\open\\command'.length) : await query(key, ['/v', 'ProgId']);
        if (progId) break;
      } catch { /* Try the next Windows protocol association source. */ }
    }
    if (!progId || !/^[a-z0-9_.-]+$/i.test(progId)) return;
    const commandKeys = [`HKCR\\${progId}\\shell\\open\\command`, 'HKCR\\http\\shell\\open\\command'];
    for (const key of [...new Set(commandKeys)]) {
      try {
        const command = await query(key, ['/ve']);
        const executable = /^(?:"([^"]+\.exe)"|([^\s"]+\.exe))(?:\s|$)/i.exec(command ?? '');
        const candidate = absolutePath(executable?.[1] ?? executable?.[2], env);
        if (candidate && executablePath(candidate)) return candidate;
      } catch { /* Continue to the machine's generic HTTP handler. */ }
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export async function discoverEditors(customEditors = [], {
  platform = process.platform, env = process.env, fileExists = isFile, readDirectory = readdir, run = execute, overrides = {},
} = {}) {
  const { customEditors: custom } = normalizeSettings({ customEditors });
  if (platform !== 'win32') return [...builtins, ...custom].map(({ id, label }) => ({ id, label, available: false }));

  const local = absolutePath(getEnv(env, 'LOCALAPPDATA'), env);
  const programDirs = ['ProgramW6432', 'ProgramFiles', 'ProgramFiles(x86)']
    .map(name => absolutePath(getEnv(env, name), env)).filter(Boolean);
  const appDirs = local ? [path.join(local, 'Programs'), local, ...programDirs] : programDirs;
  const pathDirs = (getEnv(env, 'PATH') ?? '').split(';').map(dir => absolutePath(dir, env)).filter(Boolean);

  const detected = await Promise.all(builtins.map(async ({ id, label, names, folders, fallback }) => {
    if (id === browserId) {
      const exe = await defaultBrowserPath(env, run);
      return { id, label, available: !!exe && await fileExists(exe), exe };
    }
    const override = overrides[id];
    if (id === 'windows-cmd') {
      const root = absolutePath(getEnv(env, 'SystemRoot') ?? 'C:\\Windows', env);
      const exe = override ?? (root && path.join(root, 'System32', 'cmd.exe'));
      return { id, label, available: !!exe && isCmdExecutable(exe) && await fileExists(exe), exe };
    }
    if (override) {
      const available = await fileExists(override) && (id !== 'trae-cn' || await fileExists(path.join(path.dirname(override), ...traeCli)));
      return { id, label, available, exe: override };
    }
    const dirs = id === 'rider'
      ? await riderBinDirectories(programDirs, local, readDirectory)
      : appDirs.flatMap(dir => folders.map(folder => path.join(dir, folder)));
    dirs.push(...pathDirs);
    if (['vscode', 'cursor', 'trae-cn'].includes(id)) {
      // These editors commonly add only their bin directory with .cmd wrappers to PATH.
      dirs.push(...pathDirs.filter(dir => /^bin$/i.test(path.basename(dir))).map(dir => path.dirname(dir)));
    }
    const seen = new Set();
    async function locate(candidates) {
      for (const exe of candidates) {
        const key = exe.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        if (!await fileExists(exe)) continue;
        if (id !== 'trae-cn' || await fileExists(path.join(path.dirname(exe), ...traeCli))) return exe;
      }
    }
    const candidates = dirs.flatMap(dir => names.map(name => path.join(dir, name)));
    if (fallback) candidates.unshift(fallback);
    let exe = await locate(candidates);
    if (!exe && id === 'visual-studio') exe = await locate(await visualStudioPaths(programDirs, fileExists, run));
    exe ??= await locate(await appPaths(names, env, run));
    return { id, label, available: !!exe, exe };
  }));

  return [...detected, ...await Promise.all(custom.map(async editor => ({
    ...editor, custom: true, available: await fileExists(editor.exe),
  })))];
}

export async function launchEditor(editor, workspace, file, line, {
  spawnProcess = spawn, run = execute, env = process.env,
} = {}) {
  if (!editor?.available || !executablePath(editor.exe)) throw new Error('Editor unavailable');
  if (line !== undefined && (!Number.isSafeInteger(line) || line < 1 || line > 2147483647)) {
    throw new TypeError('Invalid line number');
  }
  if (![workspace, file].every(value => typeof value === 'string' && fullyQualified(value) && !/[\0\r\n"<>|]/.test(value))) {
    throw new TypeError('Expected absolute workspace and file paths');
  }

  const target = line === undefined ? file : `${file}:${line}:1`;
  // Do not pass DSH's Electron or VS Code CLI overrides to another app.
  const childEnv = Object.fromEntries(Object.entries(env).filter(([name]) =>
    !/^(ELECTRON_RUN_AS_NODE|VSCODE_DEV|VSCODE_IPC_HOOK_CLI)$/i.test(name)));
  const batchOptions = { cwd: workspace, env: childEnv, shell: false, windowsHide: false, windowsVerbatimArguments: true };
  if ((editor.id === 'windows-cmd' && !editor.custom)
      || (editor.custom && isCmdExecutable(editor.exe) && !editor.args?.length)) {
    if (!isBatchFile(file)) throw new TypeError('Command Prompt requires a .bat or .cmd target.');
    return spawnDetached(spawnProcess, editor.exe, ['/d', '/v:off', '/s', '/c', quoteBatchCommand([file])], batchOptions);
  }
  if (isBatchFile(editor.exe)) {
    const systemRoot = absolutePath(getEnv(env, 'SystemRoot') ?? 'C:\\Windows', env);
    if (!systemRoot) throw new Error('Windows SystemRoot is unavailable.');
    const shell = path.join(systemRoot, 'System32', 'cmd.exe');
    const batchArgs = editor.custom
      ? (editor.args?.length ? editor.args : ['{file}']).map(arg => arg.replace(/\{(file|workspace|line)\}/g, (_, key) => ({ file, workspace, line: String(line ?? 1) })[key]))
      : [file];
    return spawnDetached(spawnProcess, shell, ['/d', '/v:off', '/s', '/c', quoteBatchCommand([editor.exe, ...batchArgs])], batchOptions);
  }
  const options = { cwd: path.dirname(editor.exe), env: childEnv, shell: false, windowsHide: true };
  let args;
  if (editor.custom) {
    const values = { file, workspace, line: String(line ?? 1) };
    const template = editor.args?.length ? editor.args : ['{file}'];
    args = template.map(arg => arg.replace(/\{(file|workspace|line)\}/g, (_, key) => values[key]));
  } else {
    switch (editor.id) {
      case browserId:
        if (!browserFile.test(file)) throw new TypeError('Unsupported browser file type');
        args = [pathToFileURL(file, { windows: true }).href];
        break;
      case 'trae-cn':
        args = [path.join(path.dirname(editor.exe), ...traeCli), ...(line === undefined ? [workspace, file] : ['--goto', workspace, target])];
        childEnv.ELECTRON_RUN_AS_NODE = '1';
        await run(editor.exe, args, { ...options, cwd: workspace, timeout: 10000 });
        return;
      case 'vscode':
      case 'cursor':
        args = line === undefined ? [workspace, file] : ['--goto', workspace, target];
        break;
      case 'visual-studio':
        args = ['/Edit', file];
        break;
      case 'rider':
        args = line === undefined ? [file] : ['--line', String(line), file];
        break;
      case 'sublime-text':
        args = [target];
        break;
      case 'notepad-plus-plus':
        args = line === undefined ? [file] : [`-n${line}`, file];
        break;
      default:
        throw new Error(`Unknown editor: ${editor.id}`);
    }
  }

  return spawnDetached(spawnProcess, editor.exe, args, options);
}
