import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: '..', stdio: 'inherit' });
rmSync('app', { recursive: true, force: true });
mkdirSync('app');
for (const name of ['webview.js', 'mermaid.js', 'fonts']) cpSync(`../dist/${name}`, `app/dist/${name}`, { recursive: true });
for (const name of ['preview.css', 'themes.css', 'icon.png']) cpSync(`../media/${name}`, `app/media/${name}`);
for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.txt']) cpSync(`../${name}`, `app/${name}`);

const { version, license } = JSON.parse(readFileSync('package.json', 'utf8'));
writeFileSync('app/package.json', JSON.stringify({
  name: 'md-fileviewer', productName: 'MD FileViewer', version, license, main: 'main.js',
  description: 'Markdown reader', author: 'ffrody',
}, null, 2));

const common = { bundle: true, minify: true, platform: 'node', format: 'cjs', external: ['electron'] };
await esbuild.build({ ...common, entryPoints: ['src/main.ts'], outfile: 'app/main.js' });
await esbuild.build({ ...common, entryPoints: ['src/preload.ts'], outfile: 'app/preload.js' });
