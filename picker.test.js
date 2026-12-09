import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickExecutable } from './picker.js';

const host = { platform: 'win32', systemRoot: 'D:\\Windows' };

function reply(value) {
  return { ...host, run: async () => ({ stdout: JSON.stringify(value) }) };
}

test('picks the original executable pathname, including Unicode and UNC paths', async () => {
  for (const executable of ['D:\\My Apps\\编辑器 & (test).EXE', '\\\\host\\apps\\MyEditor.exe']) {
    assert.equal(await pickExecutable(reply(executable)), executable);
  }
});

test('launches the absolute Windows PowerShell executable with a fixed bounded STA script', async () => {
  await pickExecutable({
    ...host,
    run: async (file, args, options) => {
      assert.equal(file, 'D:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
      assert.deepEqual(args.slice(0, 5), ['-NoLogo', '-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand']);
      assert.equal(args.length, 6);
      const script = Buffer.from(args[5], 'base64').toString('utf16le');
      assert.match(script, /System\.Windows\.Forms\.OpenFileDialog/);
      assert.match(script, /Programs and scripts \(\*\.exe;\*\.bat;\*\.cmd\)\|\*\.exe;\*\.bat;\*\.cmd/);
      assert.match(script, /CheckFileExists = \$true/);
      assert.match(script, /Multiselect = \$false/);
      assert.match(script, /ShowDialog\(\)/);
      assert.equal(options.shell, false);
      assert.equal(options.windowsHide, true);
      assert.equal(options.timeout, 120_000);
      assert.equal(options.maxBuffer, 256 * 1024);
      assert.equal(options.encoding, 'utf8');
      return { stdout: 'null' };
    },
  });
});

test('resolves cancellation to null', async () => {
  assert.equal(await pickExecutable(reply(null)), null);
});

test('rejects malformed results and paths that cannot be selected as executables', async () => {
  for (const value of [false, 42, {}, '', 'editor.exe', '\\root\\editor.exe', 'C:editor.exe',
    'C:\\editor.com', 'C:\\editor.exe\\', 'C:\\editor.exe\0', 'C:\\editor.exe\n']) {
    await assert.rejects(pickExecutable(reply(value)), /absolute \.exe, \.bat, or \.cmd path/);
  }
  for (const selected of ['C:\\Wrappers\\build.bat', 'D:\\Scripts\\open.cmd']) {
    assert.equal(await pickExecutable(reply(selected)), selected);
  }
  for (const stdout of ['', 'unexpected output', 'null\nnull']) {
    await assert.rejects(pickExecutable({ ...host, run: async () => ({ stdout }) }), SyntaxError);
  }
});

test('rejects launcher failures and avoids spawning on an unsupported host', async () => {
  const failure = new Error('PowerShell could not start');
  await assert.rejects(pickExecutable({ ...host, run: async () => { throw failure; } }), error => error === failure);
  const run = () => assert.fail('should not start a picker');
  await assert.rejects(pickExecutable({ ...host, platform: 'linux', run }), /requires Windows/);
  await assert.rejects(pickExecutable({ ...host, systemRoot: '.\\Windows', run }), /requires Windows/);
});
