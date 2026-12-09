import { execFile } from 'node:child_process';
import { win32 } from 'node:path';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const dialogScript = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
if (-not [Environment]::UserInteractive) { throw 'The executable picker needs an interactive Windows desktop.' }
Add-Type -AssemblyName System.Windows.Forms
$dialog = [System.Windows.Forms.OpenFileDialog]::new()
try {
  $dialog.Title = 'Choose an editor executable'
  $dialog.Filter = 'Programs and scripts (*.exe;*.bat;*.cmd)|*.exe;*.bat;*.cmd|Applications (*.exe)|*.exe|Batch scripts (*.bat;*.cmd)|*.bat;*.cmd'
  $dialog.DefaultExt = 'exe'
  $dialog.CheckFileExists = $true
  $dialog.CheckPathExists = $true
  $dialog.Multiselect = $false
  $dialog.RestoreDirectory = $true
  if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    [Console]::Write((ConvertTo-Json -InputObject $dialog.FileName -Compress))
  } else {
    [Console]::Write('null')
  }
} finally {
  $dialog.Dispose()
}
`;
const encodedScript = Buffer.from(dialogScript, 'utf16le').toString('base64');
const drivePath = /^[a-z]:[\\/]/i;
const uncFile = /^[\\/]{2}[^\\/]+[\\/][^\\/]+[\\/]/;

export async function pickExecutable({
  platform = process.platform,
  systemRoot = process.env.SystemRoot || 'C:\\Windows',
  run = execute,
} = {}) {
  if (platform !== 'win32' || !drivePath.test(systemRoot)) {
    throw new Error('The executable picker requires Windows.');
  }

  const powershell = win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const { stdout } = await run(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', encodedScript], {
    shell: false,
    windowsHide: true,
    timeout: 120_000,
    maxBuffer: 256 * 1024,
    encoding: 'utf8',
  });

  const selected = JSON.parse(stdout);
  if (selected === null) return null;
  // The filter guides selection, but the dialog can accept a filename typed by hand.
  if (typeof selected !== 'string' || (!drivePath.test(selected) && !uncFile.test(selected))
      || /[\x00-\x1f"<>|]/.test(selected) || ! /\.(?:exe|bat|cmd)$/i.test(selected)) {
    throw new Error('The executable picker did not return an absolute .exe, .bat, or .cmd path.');
  }
  return selected;
}
