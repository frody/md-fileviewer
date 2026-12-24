// run suite.cjs in VS Code
const { spawnSync } = require('node:child_process');
const { existsSync, rmSync } = require('node:fs');
const { join, resolve } = require('node:path');

const local = process.env.LOCALAPPDATA ?? '';
const code = [process.env.VSCODE_EXE, join(local, 'Programs/Microsoft VS Code/Code.exe'), join(local, 'Programs/Microsoft VS Code Insiders/Code - Insiders.exe'), 'C:/Program Files/Microsoft VS Code/Code.exe', 'C:/Program Files/Microsoft VS Code Insiders/Code - Insiders.exe'].find(p => p && existsSync(p));
if (!code) throw new Error('VS Code not found; set VSCODE_EXE');
const root = resolve(__dirname, '..');
const data = join(root, '.test-data/profile');
rmSync(data, { recursive: true, force: true });
const env = { ...process.env };
for (const k of Object.keys(env)) if (/^(VSCODE_|ELECTRON_)/.test(k)) delete env[k];
const { status } = spawnSync(code, [join(__dirname, 'fixture'), `--extensionDevelopmentPath=${root}`, `--extensionTestsPath=${join(__dirname, 'suite.cjs')}`,
  `--user-data-dir=${data}`, `--extensions-dir=${join(data, 'ext')}`, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes'], { stdio: 'inherit', env, timeout: 120000 });
console.log(status === 0 ? 'VS Code tests passed' : `VS Code tests failed (${status})`);
process.exit(status ?? 1);
