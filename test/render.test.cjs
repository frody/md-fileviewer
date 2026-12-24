const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { render } = require('../.test-data/markdown.cjs');
const pkg = require('../package.json');

const { html, headings } = render(readFileSync(`${__dirname}/fixture/README.md`, 'utf8'), s => `X/${s}`);
assert.equal(headings.length, 1);
assert.equal(headings[0].line, 3, 'front matter keeps line numbers');
assert.deepEqual(headings[0].children.map(h => h.slug), ['tasks', 'code-and-tables']);
assert.ok(!html.includes('title: Sample'));
assert.match(html, /<li[^>]*class="task"[^>]*><input type="checkbox" disabled checked>/);
assert.match(html, /class="mermaid-block"/);
assert.match(html, /src="X\/guide\/pic%201\.png"/);

const r = s => render(s, x => `X/${x}`);
assert.equal(r('# 할 일\n').headings[0].slug, '할-일');
assert.deepEqual(r('# A\n# A\n').headings.map(h => h.slug), ['a', 'a-1']);
assert.equal(r('### C\n# A\n## B\n').headings.length, 2);
assert.match(r('<img width="3" src="a.png">').html, /src="X\/a\.png"/);
assert.ok(!r('[x](javascript:alert(1))').html.includes('href'));
assert.match(r('```"><b>\nx\n```').html, /data-lang="&quot;&gt;&lt;b&gt;"/);
assert.equal(r('---\n\ntext\n').headings.length, 0);

// translations
const base = require('../package.nls.json');
const props = pkg.contributes.configuration.properties;
for (const id of props['mdFileViewer.language'].enum.slice(1)) {
  const strings = id === 'en' ? base : require(`../package.nls.${id}.json`);
  assert.deepEqual(Object.keys(strings), Object.keys(base), id);
}
const names = props['mdFileViewer.language'].enumItemLabels.slice(1);
assert.deepEqual(names, [...names].sort(), 'languages are in alphabetical order');
for (const [, key] of JSON.stringify(pkg).matchAll(/%([\w.]+)%/g)) assert.ok(base[key], key);

// theme contrast (WCAG AA)
const css = readFileSync(`${__dirname}/../media/themes.css`, 'utf8');
const lum = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const low = [];
for (const id of props['mdFileViewer.theme'].enum.slice(1)) {
  const block = css.match(new RegExp(`\\[data-theme="${id}"\\] \\{([^}]*)\\}`))[1];
  const c = Object.fromEntries([...block.matchAll(/--(\w+): (#\w{6})/g)].map(m => [m[1], m[2]]));
  for (const [fg, bg] of [['fg', 'bg'], ['heading', 'bg'], ['accent', 'bg'], ['muted', 'bg'], ['muted', 'panel'], ['kw', 'panel'], ['str', 'panel'], ['num', 'panel'], ['fn', 'panel'], ['com', 'panel']]) {
    const value = ratio(c[fg], c[bg]);
    if (value < 4.5) low.push(`${id} ${fg}/${bg} ${value.toFixed(2)}`);
  }
}
assert.deepEqual(low, []);
console.log('render tests passed');
