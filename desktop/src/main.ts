import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, net, protocol, screen, shell, type MenuItemConstructorOptions } from 'electron';
import { statSync, watch, type FSWatcher } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { render, type Heading } from '../../src/markdown';
import type { FileItem, HeadingItem } from '../../src/nav';
import { BODY } from '../../src/page';
import { searchFiles } from '../../src/search';
import { resolveTheme, THEMES } from '../../src/themes';
import { flatten, isInside, isMarkdown, listFiles } from './files';
import { loadSettings, saveSettings, type Settings } from './settings';
import { LANGUAGES, translate, type Key } from './strings';

const WEBSITE = 'https://github.com/frody/md-fileviewer';
const IMAGES = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg', '.ico', '.avif']);

let window: BrowserWindow | undefined;
let settings: Settings;
let ready = false;
let searchRequest = 0;
let fragment: string | undefined;
let folderWatcher: FSWatcher | undefined;
let fileWatcher: FSWatcher | undefined;
let treeTimer: NodeJS.Timeout | undefined;
let fileTimer: NodeJS.Timeout | undefined;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const t = (key: Key) => translate(settings.language, app.getLocale(), key);
const post = (message: unknown) => { if (ready) window?.webContents.send('message', message); };
const decode = (text: string) => { try { return decodeURIComponent(text); } catch { return text; } };

function kind(path: string): 'file' | 'folder' | undefined {
  try {
    const stat = statSync(path);
    return stat.isDirectory() ? 'folder' : stat.isFile() ? 'file' : undefined;
  } catch {
    return undefined;
  }
}

function shellPage(): string {
  const csp = "default-src 'none'; img-src app: https: data:; font-src app: data:; style-src app: 'unsafe-inline'; script-src app://app";
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<title>MD FileViewer</title>
<link rel="stylesheet" href="app://app/media/themes.css">
<link rel="stylesheet" href="app://app/dist/fonts/noto-serif-kr.css">
<link rel="stylesheet" href="app://app/media/preview.css">
</head>
<body data-mermaid="app://app/dist/mermaid.js">
${BODY}
<script src="app://app/dist/webview.js"></script>
</body>
</html>`;
}

function serve(request: Request): Response | Promise<Response> {
  const url = new URL(request.url);
  const missing = new Response(null, { status: 404 });
  if (url.host === 'image') {
    const path = url.searchParams.get('path') ?? '';
    return IMAGES.has(extname(path).toLowerCase()) && kind(path) === 'file' ? net.fetch(pathToFileURL(path).href) : missing;
  }
  if (url.pathname === '/') return new Response(shellPage(), { headers: { 'content-type': 'text/html; charset=utf-8' } });
  const path = resolve(join(__dirname, decode(url.pathname)));
  return isInside(join(__dirname, 'dist'), path) || isInside(join(__dirname, 'media'), path) ? net.fetch(pathToFileURL(path).href) : missing;
}

function sendStyle(): void {
  post({
    type: 'style',
    theme: resolveTheme(settings.theme, nativeTheme.shouldUseDarkColors),
    fontSize: settings.fontSize,
    width: 720,
    labels: {
      fontSize: t('ui.fontSize'), error: t('ui.diagramError'), files: t('view.files'), outline: t('view.outline'), noFiles: t('welcome.files'),
      toggleTree: t('ui.toggleTree'), chooseFolder: t('welcome.choose'), useWorkspace: '',
      find: t('ui.find'), searchFiles: t('ui.searchFiles'), noResults: t('ui.noResults'),
      'find-previous': t('ui.previous'), 'find-next': t('ui.next'), 'find-close': t('ui.close'),
      enlarge: t('ui.enlarge'), 'zoom-in': t('ui.zoomIn'), 'zoom-out': t('ui.zoomOut'), 'zoom-fit': t('ui.zoomFit'), 'zoom-close': t('ui.close'),
    },
  });
}

async function sendTree(): Promise<FileItem[]> {
  const folder = settings.folder;
  const files = folder ? await listFiles(folder) : [];
  if (folder === settings.folder) post({ type: 'tree', files, customFolder: false, nav: settings.nav });
  return files;
}

async function search(query: string): Promise<void> {
  const request = ++searchRequest;
  const files = settings.folder ? flatten(await listFiles(settings.folder)) : [];
  const result = await searchFiles(files, query, path => readFile(path, 'utf8'), () => request !== searchRequest);
  if (result) post({ type: 'results', query, ...result });
}

async function sendFile(): Promise<void> {
  const file = settings.file;
  let source = `# MD FileViewer\n\n${t('welcome')}`;
  if (file) {
    try {
      source = await readFile(file, 'utf8');
    } catch {
      return; // keep last content
    }
  }
  if (file !== settings.file) return; // stale
  const { html, headings } = render(source, src => resolveImage(src, file));
  const outline = (list: Heading[]): HeadingItem[] => list.map(h => ({ text: h.text, slug: h.slug, children: outline(h.children) }));
  window?.setTitle(file ? `${basename(file)} - MD FileViewer` : 'MD FileViewer');
  post({ type: 'content', uri: file ?? '', html, headings: file ? outline(headings) : [] });
  if (fragment !== undefined) post({ type: 'scrollToSlug', slug: fragment });
  fragment = undefined;
}

function resolveLink(href: string, file: string): string {
  const path = decode(href.replace(/[?#].*$/, ''));
  return path.startsWith('/') ? join(settings.folder ?? dirname(file), path) : resolve(dirname(file), path);
}

function resolveImage(src: string, file?: string): string {
  if (!file || !src || /^([a-z][a-z\d+.-]+:|\/\/)/i.test(src)) return src;
  return `app://image/?path=${encodeURIComponent(resolveLink(src, file))}`;
}

function watchFile(): void {
  fileWatcher?.close();
  fileWatcher = undefined;
  const file = settings.file;
  if (!file) return;
  try {
    // editors may replace the file, so watch its folder
    fileWatcher = watch(dirname(file), (_event, name) => {
      if (name && name !== basename(file)) return;
      clearTimeout(fileTimer);
      fileTimer = setTimeout(() => void sendFile(), 150);
    });
    fileWatcher.on('error', () => undefined);
  } catch { /* not watchable */ }
}

function watchFolder(): void {
  folderWatcher?.close();
  folderWatcher = undefined;
  if (!settings.folder) return;
  try {
    folderWatcher = watch(settings.folder, { recursive: true }, event => {
      if (event !== 'rename') return;
      clearTimeout(treeTimer);
      treeTimer = setTimeout(() => void sendTree(), 300);
    });
    folderWatcher.on('error', () => undefined);
  } catch { /* not watchable */ }
}

async function openFile(path: string, slug?: string): Promise<void> {
  if (kind(path) !== 'file') {
    if (window) void dialog.showMessageBox(window, { type: 'warning', message: t('ui.cannotOpen').replace('{0}', path) });
    return;
  }
  settings.file = path;
  fragment = slug;
  saveSettings(settings);
  watchFile();
  await sendFile();
}

async function openFolder(path: string): Promise<void> {
  settings.folder = path;
  watchFolder();
  const files = await sendTree();
  const first = files.find(f => !f.children && /^readme\./i.test(f.name)) ?? firstFile(files);
  if (settings.folder !== path) return;
  if (first) {
    await openFile(first.uri);
  } else {
    settings.file = undefined;
    saveSettings(settings);
    watchFile();
    await sendFile();
  }
}

function firstFile(items: FileItem[]): FileItem | undefined {
  return items.find(i => !i.children) ?? items.map(i => firstFile(i.children ?? [])).find(Boolean);
}

async function openPath(path: string): Promise<void> {
  if (kind(path) === 'folder') return openFolder(path);
  if (!isMarkdown(path)) return;
  if (kind(path) === 'file' && !(settings.folder && isInside(settings.folder, path))) {
    settings.folder = dirname(path);
    watchFolder();
    void sendTree();
  }
  await openFile(path);
}

async function chooseFile(): Promise<void> {
  const { filePaths } = await dialog.showOpenDialog(window!, { defaultPath: settings.folder, filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }], properties: ['openFile'] });
  if (filePaths[0]) await openPath(filePaths[0]);
}

async function chooseFolder(): Promise<void> {
  const { filePaths } = await dialog.showOpenDialog(window!, { defaultPath: settings.folder, properties: ['openDirectory'] });
  if (filePaths[0]) await openFolder(filePaths[0]);
}

async function followLink(href: string): Promise<void> {
  if (/^(https?|mailto):/i.test(href)) return shell.openExternal(href);
  if (/^[a-z][a-z\d+.-]+:/i.test(href) || !settings.file) return;
  const target = resolveLink(href, settings.file);
  const slug = href.split('#')[1];
  // other file types are only shown, never run
  if (isMarkdown(target)) await openFile(target, slug && decode(slug));
  else if (kind(target)) shell.showItemInFolder(target);
}

function buildMenu(): void {
  const choice = (label: string, checked: boolean, click: () => void): MenuItemConstructorOptions => ({ label, type: 'radio', checked, click });
  const setTheme = (id: string) => () => { settings.theme = id; saveSettings(settings); sendStyle(); };
  const setLanguage = (id: string) => () => {
    settings.language = id;
    saveSettings(settings);
    buildMenu();
    sendStyle();
    void sendTree();
    if (!settings.file) void sendFile();
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: t('file'), submenu: [
      { label: t('openFile'), accelerator: 'CmdOrCtrl+O', click: () => void chooseFile() },
      { label: t('openFolder'), accelerator: 'CmdOrCtrl+Shift+O', click: () => void chooseFolder() },
      { type: 'separator' },
      { label: t('editSource'), accelerator: 'CmdOrCtrl+E', click: () => { if (settings.file) void shell.openPath(settings.file); } },
      { type: 'separator' },
      { label: t('exit'), role: 'quit' },
    ] },
    { label: t('edit'), submenu: [{ label: t('copy'), role: 'copy' }, { label: t('selectAll'), role: 'selectAll' },
      { type: 'separator' },
      { label: t('ui.find'), accelerator: 'CmdOrCtrl+F', click: () => post({ type: 'find' }) },
      { label: t('ui.searchFiles'), accelerator: 'CmdOrCtrl+Shift+F', click: () => post({ type: 'searchFiles' }) },
    ] },
    { label: t('view'), submenu: [
      { label: t('theme'), submenu: [
        choice(t('system'), settings.theme === 'auto', setTheme('auto')),
        ...THEMES.map(theme => choice(theme.label, settings.theme === theme.id, setTheme(theme.id))),
      ] },
      { label: t('language'), submenu: [
        choice(t('system'), settings.language === 'auto', setLanguage('auto')),
        ...LANGUAGES.map(l => choice(l.label, settings.language === l.id, setLanguage(l.id))),
      ] },
      { type: 'separator' },
      { label: t('fullScreen'), role: 'togglefullscreen' },
    ] },
    { label: t('help'), submenu: [
      { label: t('website'), click: () => void shell.openExternal(WEBSITE) },
      { label: `MD FileViewer ${app.getVersion()}`, enabled: false },
    ] },
  ]));
}

function createWindow(): void {
  const { x, y, width, height } = settings.bounds;
  const area = x !== undefined && y !== undefined ? screen.getDisplayMatching({ x, y, width, height }).workArea : undefined;
  const visible = area && x! < area.x + area.width - 80 && x! + width > area.x + 80 && y! >= area.y - 10 && y! < area.y + area.height - 80;
  window = new BrowserWindow({
    width, height, ...(visible ? { x, y } : {}), minWidth: 480, minHeight: 360,
    title: 'MD FileViewer', icon: join(__dirname, 'media', 'icon.png'),
    webPreferences: { preload: join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  if (settings.maximized) window.maximize();
  window.on('page-title-updated', event => event.preventDefault());
  window.on('close', () => {
    settings.bounds = window!.getNormalBounds();
    settings.maximized = window!.isMaximized();
    saveSettings(settings);
  });
  window.on('closed', () => { window = undefined; });
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  void window.loadURL('app://app/');
}

ipcMain.on('message', (event, message) => {
  if (event.sender !== window?.webContents) return;
  switch (message.type) {
    case 'ready':
      ready = true;
      sendStyle();
      void sendFile().then(sendTree);
      break;
    case 'open': void openFile(message.uri); break;
    case 'search': void search(message.query); break;
    case 'drop': void openPath(message.path); break;
    case 'link': void followLink(message.href); break;
    case 'nav': settings.nav = message.state; saveSettings(settings); break;
    case 'fontSize': settings.fontSize = message.value; saveSettings(settings); break;
    case 'command': if (message.command === 'chooseFolder') void chooseFolder();
  }
});

const pathArgument = (args: string[], cwd: string) =>
  args.slice(app.isPackaged ? 1 : 2).filter(a => !a.startsWith('-')).map(a => resolve(cwd, a)).find(p => kind(p) === 'folder' || (isMarkdown(p) && kind(p)));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, args, cwd) => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
    const path = pathArgument(args, cwd);
    if (path) void openPath(path);
  });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(async () => {
    settings = loadSettings();
    if (settings.folder && kind(settings.folder) !== 'folder') settings.folder = undefined;
    if (settings.file && kind(settings.file) !== 'file') settings.file = undefined;
    protocol.handle('app', serve);
    const path = pathArgument(process.argv, process.cwd());
    if (path) await openPath(path);
    else { watchFolder(); watchFile(); }
    buildMenu();
    nativeTheme.on('updated', () => sendStyle());
    createWindow();
  });
}
