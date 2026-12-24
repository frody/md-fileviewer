import * as esbuild from 'esbuild';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

mkdirSync('dist', { recursive: true });
cpSync('node_modules/mermaid/dist/mermaid.min.js', 'dist/mermaid.js');
cpSync('node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2', 'dist/fonts/PretendardVariable.woff2');
const serif = 'node_modules/@fontsource-variable/noto-serif-kr';
cpSync(`${serif}/index.css`, 'dist/fonts/noto-serif-kr.css');
cpSync(`${serif}/files`, 'dist/fonts/files', { recursive: true });
writeNotices(['pretendard', '@fontsource-variable/noto-serif-kr', 'markdown-it', 'highlight.js', 'mermaid']);

const common = { bundle: true, minify: true, logLevel: 'info' };
const builds = [
  { ...common, entryPoints: ['src/extension.ts'], outfile: 'dist/extension.js', platform: 'node', target: 'node18', format: 'cjs', external: ['vscode'] },
  { ...common, entryPoints: ['src/webview.ts'], outfile: 'dist/webview.js', platform: 'browser', target: 'es2022', format: 'iife' },
  { ...common, entryPoints: ['src/markdown.ts', 'src/page.ts', 'src/search.ts', 'src/query.ts'], outdir: '.test-data', outExtension: { '.js': '.cjs' }, platform: 'node', target: 'node18', format: 'cjs', logLevel: 'error' },
];
if (process.argv.includes('--watch')) for (const b of builds) await (await esbuild.context(b)).watch();
else await Promise.all(builds.map(b => esbuild.build(b)));

// license notices
function writeNotices(names) {
  const seen = new Map();
  const visit = (name, from) => {
    let dir = from;
    while (!existsSync(join(dir, 'node_modules', name, 'package.json'))) {
      const up = dirname(dir);
      if (up === dir) return;
      dir = up;
    }
    const path = join(dir, 'node_modules', name);
    const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'));
    const key = `${pkg.name}@${pkg.version}`;
    if (seen.has(key)) return;
    const file = [...readdirSync(path), 'dist/LICENSE.txt'].find(f => /^(dist\/)?(licen[sc]e|copying)/i.test(f) && existsSync(join(path, f)));
    seen.set(key, `${key} (${pkg.license ?? 'see below'})\n\n${file ? readFileSync(join(path, file), 'utf8').trim() : 'No license file in the package.'}`);
    Object.keys(pkg.dependencies ?? {}).forEach(d => visit(d, path));
  };
  names.forEach(n => visit(n, process.cwd()));
  writeFileSync('THIRD_PARTY_NOTICES.txt', [...seen].sort().map(([, text]) => text).join(`\n\n${'-'.repeat(72)}\n\n`) + '\n');
}
