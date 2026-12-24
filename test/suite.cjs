const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');

const fixture = path.join(__dirname, 'fixture');
const wait = ms => new Promise(r => setTimeout(r, ms));
const once = (event, what) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`timeout: ${what}`)), 20000);
  const sub = event(value => { clearTimeout(timer); sub.dispose(); resolve(value); });
});
const names = nodes => nodes.map(n => n.name);
const tabs = () => vscode.window.tabGroups.all.flatMap(g => g.tabs);

exports.run = async () => {
  const extension = vscode.extensions.all.find(e => e.packageJSON.name === 'md-fileviewer-ext');
  const { tree, outline, preview } = await extension.activate();

  const roots = await tree.getChildren();
  assert.deepEqual(names(roots), ['guide', 'README.md'], 'folders first, node_modules left out');
  assert.deepEqual(names(roots[0].children), ['deep', 'install.md']);
  assert.deepEqual(names(roots[0].children[0].children), ['2.md', '10.md'], 'numeric order');

  await vscode.commands.executeCommand('mdFileViewer.files.focus');
  let shown = once(preview.onDidDisplay, 'first display');
  await vscode.commands.executeCommand('mdFileViewer.openPreview', roots[1]);
  await shown;
  assert.equal(outline.getChildren()[0].children.length, 2);
  assert.equal(tabs().length, 1);

  shown = once(preview.onDidDisplay, 'second display');
  preview.receive({ type: 'open', uri: roots[0].children[1].uri.toString() });
  await shown;
  assert.equal(tabs().length, 1, 'the preview tab is reused');
  assert.equal(tabs()[0].label, 'install.md');

  const sent = [];
  const post = preview.post.bind(preview);
  preview.post = m => { sent.push(m); post(m); };
  const word = fs.readFileSync(path.join(fixture, 'guide/install.md'), 'utf8').match(/^# (\S+)/m)[1];
  preview.receive({ type: 'search', query: word });
  for (let i = 0; i < 40 && !sent.some(m => m.type === 'results'); i++) await wait(100);
  const result = sent.find(m => m.type === 'results');
  assert.ok(result.files.some(f => f.uri.endsWith('install.md') && f.hits[0].match === word), 'all files are searched');
  assert.ok(!result.files.some(f => f.uri.includes('node_modules')));
  await vscode.commands.executeCommand('mdFileViewer.find');
  assert.ok(sent.some(m => m.type === 'find'));
  delete preview.post;

  const added = path.join(fixture, 'zz-added.md');
  try {
    fs.writeFileSync(added, '# One\n');
    for (let i = 0; i < 40 && !names(await tree.getChildren()).includes('zz-added.md'); i++) await wait(250);
    assert.ok(names(await tree.getChildren()).includes('zz-added.md'), 'new files appear');
    await preview.open(vscode.Uri.file(added));
    await wait(1000);
    fs.writeFileSync(added, '# Changed\n');
    for (let i = 0; i < 40 && outline.getChildren()[0]?.text !== 'Changed'; i++) await wait(250);
    assert.equal(outline.getChildren()[0].text, 'Changed', 'edits on disk refresh the preview');
  } finally {
    fs.rmSync(added, { force: true });
  }

  await tree.setFolder(vscode.Uri.file(path.join(fixture, 'guide')));
  assert.deepEqual(names(await tree.getChildren()), ['deep', 'install.md'], 'chosen folder');
  await vscode.commands.executeCommand('mdFileViewer.useWorkspace');
  assert.equal((await tree.getChildren()).length, 2);

  preview.receive({ type: 'fontSize', value: 20 });
  for (let i = 0; i < 20 && vscode.workspace.getConfiguration('mdFileViewer').get('fontSize') !== 20; i++) await wait(100);
  assert.equal(vscode.workspace.getConfiguration('mdFileViewer').get('fontSize'), 20, 'the slider value is saved');

  await vscode.workspace.getConfiguration('mdFileViewer').update('theme', 'nord', vscode.ConfigurationTarget.Global);
  await vscode.workspace.getConfiguration('mdFileViewer').update('language', 'ko', vscode.ConfigurationTarget.Global);
  await wait(500);
};
