import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import { discoverEditors, launchEditor, normalizeSettings, pickEditor } from './editors.js';

const custom = { id: 'mine', label: 'My Editor', exe: 'D:\\My Editor\\editor.exe' };
const workspace = 'D:\\A Workspace';
const file = `${workspace}\\Demo & {workspace}.cs`;

function dirEntry(name) {
  return { name, isDirectory: () => true };
}

test('normalizes settings without mutating defaults or input', () => {
  assert.deepEqual(normalizeSettings(), { rules: [], customEditors: [], overrides: {} });
  const normalized = normalizeSettings({
    rules: [{ extensions: '  *.ts; .js  ', editor: ' mine ' }],
    customEditors: [{ ...custom, extra: true }],
  });
  assert.deepEqual(normalized, {
    rules: [{ extensions: '*.ts; .js', editor: 'mine' }],
    customEditors: [{ ...custom, args: [] }],
    overrides: {},
  });
  assert.deepEqual(normalizeSettings({ rules: [], customEditors: [{ ...custom, args: [] }] }).rules, []);
  assert.deepEqual(normalizeSettings({ customEditors: [{ ...custom, args: [] }] }).customEditors[0].args, []);
});

test('rejects malformed settings, executable paths, argument arrays and duplicate IDs', () => {
  for (const input of [null, [], { rules: 'cs' }, { rules: [{ extensions: '.', editor: [] }] }, { rules: Array(1) }]) {
    assert.throws(() => normalizeSettings(input), TypeError);
  }
  for (const exe of ['editor.exe', 'D:editor.exe', '\\folder\\editor.exe', 'D:\\editor.com', 'D:\\editor.exe\0']) {
    assert.throws(() => normalizeSettings({ customEditors: [{ ...custom, exe }] }), TypeError);
  }
  for (const args of ['--goto', ['{file}', 1], Array(1), ['hello\0']]) {
    assert.throws(() => normalizeSettings({ customEditors: [{ ...custom, args }] }), TypeError);
  }
  assert.throws(() => normalizeSettings({ customEditors: [custom, custom] }), TypeError);
  assert.throws(() => normalizeSettings({ customEditors: [{ ...custom, id: 'vscode' }] }), TypeError);
  assert.throws(() => normalizeSettings({ customEditors: [{ ...custom, id: 'preview' }] }), TypeError);
  assert.throws(() => normalizeSettings({ rules: [{ extensions: '.js', editor: 'missing' }] }), /Unknown editor ID/);
  assert.deepEqual(normalizeSettings({ rules: [{ extensions: '.js', editor: 'preview' }] }).rules, [
    { extensions: '.js', editor: 'preview' },
  ]);
});

test('routes multiple extensions and file names in one rule to the same app', () => {
  const rules = [{ extensions: '.cs, .csproj; Dockerfile *.shader', editor: 'visual-studio' }];
  for (const file of ['Main.cs', 'Game.csproj', 'Dockerfile', 'Assets/Water.shader']) {
    assert.equal(pickEditor(rules, file), 'visual-studio');
  }
  assert.equal(pickEditor(rules, 'README.md'), undefined);
});

test('matches the first rule by case-insensitive extension, compound suffix or basename', () => {
  const rules = [
    { extensions: ' .CS; *.test.ts, Dockerfile .gitignore ', editor: 'trae-cn' },
    { extensions: 'ts cs', editor: 'vscode' },
  ];
  assert.equal(pickEditor(rules, 'D:\\Repo Folder\\main.cs'), 'trae-cn');
  assert.equal(pickEditor(rules, '/project/main.TEST.TS'), 'trae-cn');
  assert.equal(pickEditor(rules, 'project/DOCKERFILE'), 'trae-cn');
  assert.equal(pickEditor(rules, '.gitignore'), 'trae-cn');
  assert.equal(pickEditor(rules, 'project/main.ts'), 'vscode');
  assert.equal(pickEditor(rules, 'project/main.xcs'), undefined);
  assert.equal(pickEditor(rules, 'project/main.ts.bak'), undefined);
  assert.equal(pickEditor([...rules, { extensions: '*', editor: 'cursor' }], 'project/main.ts.bak'), 'cursor');
});

test('finds Windows editors in install folders, PATH, Rider Toolbox and App Paths', async () => {
  const available = new Map([
    ['default-browser', 'C:\\Program Files\\Browser\\browser.exe'],
    ['trae-cn', 'D:\\Trae CN\\Trae CN.exe'],
    ['vscode', 'F:\\VS Code\\Code.exe'],
    ['visual-studio', 'C:\\Program Files\\Microsoft Visual Studio\\2022\\Community\\Common7\\IDE\\devenv.exe'],
    ['cursor', 'C:\\User\\Programs\\Cursor\\Cursor.exe'],
    ['rider', 'C:\\User\\JetBrains\\Toolbox\\apps\\Rider\\ch-0\\2025.2\\bin\\rider64.exe'],
    ['sublime-text', 'C:\\Program Files\\Sublime Text\\subl.exe'],
    ['notepad-plus-plus', 'C:\\Registered\\notepad++.exe'],
    ['mine', custom.exe],
  ]);
  const files = [...available.values(), 'C:\\Program Files\\Microsoft Visual Studio\\Installer\\vswhere.exe', 'D:\\Trae CN\\resources\\app\\out\\cli.js'];
  const lookups = [];
  const editors = await discoverEditors([custom], {
    platform: 'win32',
    env: {
      Path: 'relative;"F:\\VS Code\\bin"', LOCALAPPDATA: 'C:\\User', ProgramFiles: 'C:\\Program Files',
      SystemRoot: 'C:\\Windows', SystemDrive: 'C:',
    },
    fileExists: async name => files.includes(name),
    readDirectory: async name => {
      if (name.endsWith('Toolbox\\apps\\Rider')) return [dirEntry('ch-0')];
      if (name.endsWith('Rider\\ch-0')) return [dirEntry('2025.2'), dirEntry('2025.10')];
      return [];
    },
    run: async (exe, args, options) => {
      if (exe.endsWith('vswhere.exe')) {
        assert(args.includes('Common7\\IDE\\devenv.exe'));
        return { stdout: available.get('visual-studio') + '\r\n' };
      }
      lookups.push(args[1]);
      assert.equal(exe, 'C:\\Windows\\System32\\reg.exe');
      assert.equal(options.shell, false);
      if (args[1].includes('UserChoice')) return { stdout: 'ProgId    REG_SZ    TestBrowserHTML\r\n' };
      if (args[1] === 'HKCR\\TestBrowserHTML\\shell\\open\\command') {
        return { stdout: '(Default)    REG_SZ    "C:\\Program Files\\Browser\\browser.exe" --single-argument %1\r\n' };
      }
      if (!args[1].startsWith('HKCU') || !args[1].endsWith('\\notepad++.exe')) throw new Error('no match');
      return { stdout: '\r\nHKEY_CURRENT_USER\\Software\\...\r\n    (Default)    REG_EXPAND_SZ    "%SystemDrive%\\Registered\\notepad++.exe"\r\n' };
    },
  });
  assert.deepEqual(editors.filter(({ id }) => id !== 'windows-cmd').map(({ id, available: found }) => [id, found]), [...available.keys()].map(id => [id, true]));
  assert.equal(editors.find(({ id }) => id === 'default-browser').exe, available.get('default-browser'));
  assert.deepEqual(editors.filter(({ id }) => id !== 'windows-cmd').map(({ id, exe }) => [id, exe]), [...available]);
  assert.deepEqual(editors.find(({ id }) => id === 'windows-cmd'), {
    id: 'windows-cmd', label: 'Windows Command Prompt (batch files)', available: false,
    exe: 'C:\\Windows\\System32\\cmd.exe',
  });
  assert(lookups.filter(key => key.includes('App Paths')).every(key => key.endsWith('notepad++.exe')));
});

test('manual paths take precedence and clearing the override restores detection', async () => {
  const manual = 'D:\\Tools\\Code.exe';
  const automatic = 'C:\\Program Files\\Microsoft VS Code\\Code.exe';
  const options = {
    platform: 'win32', env: { ProgramFiles: 'C:\\Program Files' },
    fileExists: async value => [manual, automatic].includes(value),
    readDirectory: async () => [], run: async () => ({ stdout: '' }),
  };
  const find = async overrides => (await discoverEditors([], { ...options, overrides })).find(editor => editor.id === 'vscode');
  assert.equal((await find({ vscode: manual })).exe, manual);
  assert.equal((await find({ vscode: 'D:\\Missing.exe' })).available, false);
  assert.equal((await find({})).exe, automatic);
  assert.throws(() => normalizeSettings({ overrides: { vscode: 'Code.exe' } }), TypeError);
  assert.throws(() => normalizeSettings({ overrides: { unknown: manual } }), TypeError);
});

test('launches a .bat target through the selected cmd.exe without nesting cmd.exe', async () => {
  const calls = [];
  const cmd = { id: 'windows-cmd', available: true, exe: 'C:\\Windows\\System32\\cmd.exe' };
  const options = { env: { SystemRoot: 'C:\\Windows' }, spawnProcess: fakeSpawn(calls) };
  const script = 'D:\\Repo\\Build Simulator.bat';
  await launchEditor(cmd, workspace, script, undefined, options);
  await launchEditor({ ...cmd, id: 'custom-cmd', custom: true, args: [] }, workspace, script, undefined, options);
  assert.deepEqual(calls[1].args, calls[0].args);
  await assert.rejects(launchEditor(cmd, workspace, 'D:\\Repo\\notes.txt', undefined, options), /requires a .bat or .cmd/);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].exe, cmd.exe);
  assert.deepEqual(calls[0].args.slice(0, 4), ['/d', '/v:off', '/s', '/c']);
  assert.equal(calls[0].args[4], '""D:\\Repo\\Build Simulator.bat""');
});

test('requires a Trae CLI script and reports missing editors', async () => {
  const editors = await discoverEditors([custom], {
    platform: 'win32', env: {}, fileExists: async name => name === 'D:\\Trae CN\\Trae CN.exe',
    readDirectory: async () => [], run: async () => ({ stdout: '' }),
  });
  assert.equal(editors.length, 10);
  assert(editors.every(editor => !editor.available));
  assert((await discoverEditors([custom], { platform: 'linux' })).every(editor => !editor.available));
});

function fakeSpawn(calls, failure) {
  return (exe, args, options) => {
    const child = new EventEmitter();
    const call = { exe, args, options, unref: false };
    child.unref = () => { call.unref = true; };
    calls.push(call);
    if (failure) queueMicrotask(() => child.emit('error', failure));
    else queueMicrotask(() => child.emit('spawn'));
    return child;
  };
}

test('launches editor executables with fixed argument arrays and optional line', async () => {
  for (const [id, exe, withLine, withoutLine] of [
    ['vscode', 'Code.exe', ['--goto', workspace, `${file}:42:1`], [workspace, file]],
    ['cursor', 'Cursor.exe', ['--goto', workspace, `${file}:42:1`], [workspace, file]],
    ['visual-studio', 'devenv.exe', ['/Edit', file], ['/Edit', file]],
    ['rider', 'rider64.exe', ['--line', '42', file], [file]],
    ['sublime-text', 'subl.exe', [`${file}:42:1`], [file]],
    ['notepad-plus-plus', 'notepad++.exe', ['-n42', file], [file]],
  ]) {
    const editor = { id, available: true, exe: `D:\\Editors\\${exe}` };
    const calls = [];
    const options = { spawnProcess: fakeSpawn(calls), env: { electron_run_as_node: '1', VSCODE_IPC_HOOK_CLI: 'pipe', KEEP: '1' } };
    await launchEditor(editor, workspace, file, 42, options);
    await launchEditor(editor, workspace, file, undefined, options);
    assert.deepEqual(calls.map(call => call.args), [withLine, withoutLine]);
    assert(calls.every(call => call.exe === editor.exe && call.unref && !call.options.shell && call.options.cwd === 'D:\\Editors'));
    assert.deepEqual(calls[0].options.env, { KEEP: '1' });
  }
});

test('preserves the Trae CN Electron CLI entry point and flags', async () => {
  const runCalls = [];
  const exe = 'D:\\Trae CN\\Trae CN.exe';
  await launchEditor({ id: 'trae-cn', available: true, exe }, workspace, file, 42, {
    run: (...args) => { runCalls.push(args); }, env: { VSCODE_DEV: '1' },
  });
  assert.deepEqual(runCalls, [[exe, ['D:\\Trae CN\\resources\\app\\out\\cli.js', '--goto', workspace, `${file}:42:1`], {
    cwd: workspace, env: { ELECTRON_RUN_AS_NODE: '1' }, shell: false, windowsHide: true, timeout: 10000,
  }]]);
});

test('launches batch files through the absolute cmd.exe without shell interpretation', async () => {
  const calls = [];
  const env = { SystemRoot: 'C:\\Windows', KEEP: '1' };
  const batch = { id: 'windows-cmd', label: 'Command wrapper', exe: 'D:\\Wrappers\\open-file.cmd', args: ['--goto', '{workspace}', '{file}:{line}'], custom: true, available: true };
  const options = { env, spawnProcess: fakeSpawn(calls) };
  await launchEditor(batch, workspace, file, 25, options);
  assert.equal(calls[0].exe, 'C:\\Windows\\System32\\cmd.exe');
  assert.deepEqual(calls[0].args.slice(0, 4), ['/d', '/v:off', '/s', '/c']);
  assert.equal(calls[0].args[4].split(' ')[0], '""D:\\Wrappers\\open-file.cmd"');
  assert.equal(calls[0].options.windowsVerbatimArguments, true);
  assert(calls[0].args[4].includes('"--goto" "D:\\A Workspace"'));
  assert(calls[0].args[4].includes('"D:\\A Workspace\\Demo & {workspace}.cs:25"'));
  assert.deepEqual(calls[0].options.env, { SystemRoot: 'C:\\Windows', KEEP: '1' });
  await assert.rejects(launchEditor({ ...batch, exe: 'D:\\bad%PATH%.cmd' }, workspace, file, 25, options), /percent signs/);
  await assert.rejects(launchEditor({ ...batch, exe: 'D:\\bad.cmd', args: ['%PATH%'] }, workspace, file, 25, options), /percent signs/);
});

test('expands custom args once and surfaces launch errors', async () => {
  const calls = [];
  const editor = { ...custom, available: true, custom: true };
  const options = { spawnProcess: fakeSpawn(calls), env: {} };
  await launchEditor({ ...editor, args: [] }, workspace, file, undefined, options);
  await launchEditor({ ...editor, args: ['{workspace}', '{file}:{line}', 'line={line}'] }, workspace, file, 42, options);
  await launchEditor({ ...editor, args: ['{file}:{line}'] }, workspace, file, undefined, options);
  assert.deepEqual(calls.map(call => call.args), [[file], [workspace, `${file}:42`, 'line=42'], [`${file}:1`]]);
  await assert.rejects(launchEditor(editor, workspace, file, 1, { spawnProcess: fakeSpawn([], new Error('spawn failed')) }), /spawn failed/);
  await assert.rejects(launchEditor(editor, workspace, file, -1, options), /Invalid line/);
  await assert.rejects(launchEditor({ ...editor, exe: 'cmd.exe' }, workspace, file, undefined, options), /Editor unavailable/);
});

test('opens browser files by file URL and rejects executable targets', async () => {
  const calls = [];
  const browser = { id: 'default-browser', available: true, exe: 'C:/Browser/browser.exe' };
  const options = { spawnProcess: fakeSpawn(calls), env: {} };
  await launchEditor(browser, workspace, 'D:/A Workspace/report #1.html', 20, options);
  assert.deepEqual(calls[0].args, ['file:///D:/A%20Workspace/report%20%231.html']);
  await assert.rejects(launchEditor(browser, workspace, 'D:/A Workspace/run.bat', undefined, options), /Unsupported browser file type/);
  assert.throws(() => normalizeSettings({ overrides: { 'default-browser': browser.exe } }), TypeError);
});
