import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import type { FileNode, FileTree } from './fileTree';
import { t } from './i18n';
import { render, type Heading } from './markdown';
import type { FileItem, HeadingItem, NavState } from './nav';
import { BODY } from './page';
import { searchFiles } from './search';
import { resolveTheme } from './themes';

export const VIEW_TYPE = 'mdFileViewer.preview';
const NAV_KEY = 'nav';
const IS_MARKDOWN = /\.(md|markdown)$/i;

type FromWebview =
  | { type: 'ready' }
  | { type: 'rendered' }
  | { type: 'link'; href: string }
  | { type: 'scrolled'; line: number }
  | { type: 'fontSize'; value: number }
  | { type: 'open'; uri: string }
  | { type: 'search'; query: string }
  | { type: 'nav'; state: NavState }
  | { type: 'command'; command: string };

export class Preview implements vscode.Disposable {
  private panel?: vscode.WebviewPanel;
  private uri?: vscode.Uri;
  private ready = false;
  private request = 0;
  private searchRequest = 0;
  private rootsKey = '';
  private fragment?: string;
  private fileWatcher?: vscode.Disposable;
  private timer?: NodeJS.Timeout;
  private ignoreEditorUntil = 0;
  private themeOverride?: string;
  private readonly changed = new vscode.EventEmitter<{ uri?: vscode.Uri; headings: Heading[] }>();
  readonly onDidRender = this.changed.event;
  private readonly scrolled = new vscode.EventEmitter<number>();
  readonly onDidScroll = this.scrolled.event;
  private readonly displayed = new vscode.EventEmitter<void>();
  readonly onDidDisplay = this.displayed.event;
  private readonly subscriptions: vscode.Disposable[];

  constructor(private readonly extensionUri: vscode.Uri, private readonly tree: FileTree, private readonly state: vscode.Memento) {
    this.subscriptions = [
      tree.onDidChangeTreeData(() => void this.sendTree()),
      vscode.workspace.onDidChangeTextDocument(e => { if (this.isCurrent(e.document.uri)) this.updateSoon(); }),
      vscode.window.onDidChangeTextEditorVisibleRanges(e => {
        if (!this.isCurrent(e.textEditor.document.uri) || !this.scrollSync || Date.now() < this.ignoreEditorUntil) return;
        this.post({ type: 'scrollToLine', line: e.visibleRanges[0]?.start.line ?? 0 });
      }),
      vscode.window.onDidChangeActiveColorTheme(() => this.sendStyle()),
      vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('mdFileViewer')) this.sendStyle(); }),
    ];
  }

  get currentUri(): vscode.Uri | undefined {
    return this.uri;
  }

  async open(uri: vscode.Uri, options: { column?: vscode.ViewColumn; fragment?: string } = {}): Promise<void> {
    const request = ++this.request;
    try {
      await vscode.workspace.fs.stat(uri);
    } catch {
      if (uri.scheme !== 'untitled') {
        void vscode.window.showErrorMessage(t('ui.cannotOpen', uri.fsPath));
        return;
      }
    }
    if (request !== this.request) return; // stale
    if (this.panel) {
      if (!this.panel.visible) this.panel.reveal(undefined, true);
    } else {
      this.attach(vscode.window.createWebviewPanel(VIEW_TYPE, 'MD FileViewer', { viewColumn: options.column ?? vscode.ViewColumn.Active, preserveFocus: true }));
    }
    await this.show(uri, options.fragment);
  }

  // after restart
  async restore(panel: vscode.WebviewPanel, uri: vscode.Uri): Promise<void> {
    this.panel?.dispose();
    this.attach(panel);
    await this.show(uri);
  }

  goToHeading(slug: string): void {
    this.panel?.reveal(undefined, true);
    this.fragment = slug;
    this.sendFragment();
  }

  showSearch(type: 'find' | 'searchFiles'): void {
    this.panel?.reveal(undefined, false);
    this.post({ type });
  }

  // not saved
  tryTheme(id: string | undefined): void {
    this.themeOverride = id;
    this.sendStyle();
  }

  private attach(panel: vscode.WebviewPanel): void {
    this.panel = panel;
    this.rootsKey = '';
    panel.iconPath = vscode.Uri.joinPath(this.extensionUri, 'media', 'activity.svg');
    panel.webview.onDidReceiveMessage((m: FromWebview) => this.receive(m));
    panel.onDidDispose(() => {
      if (this.panel !== panel) return;
      this.panel = this.uri = undefined;
      this.ready = false;
      this.fileWatcher?.dispose();
      clearTimeout(this.timer);
      this.changed.fire({ headings: [] });
    });
  }

  private async show(uri: vscode.Uri, fragment?: string): Promise<void> {
    if (!this.panel) return;
    const dir = vscode.Uri.joinPath(uri, '..');
    this.uri = uri;
    this.fragment = fragment;
    this.panel.title = uri.path.split('/').pop() ?? 'MD FileViewer';

    this.fileWatcher?.dispose();
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(dir, '*'), false, false, true);
    const onDisk = (changedUri: vscode.Uri) => { if (this.isCurrent(changedUri)) this.updateSoon(); };
    watcher.onDidChange(onDisk);
    watcher.onDidCreate(onDisk);
    this.fileWatcher = watcher;

    const roots = [this.extensionUri, ...this.tree.roots, ...(vscode.workspace.workspaceFolders ?? []).map(f => f.uri)];
    // new roots reload the page
    if (!roots.some(r => `${dir}/`.startsWith(`${r.toString().replace(/\/$/, '')}/`))) roots.push(dir);
    const key = roots.map(String).join('\n');
    if (key !== this.rootsKey) {
      this.rootsKey = key;
      this.ready = false;
      this.panel.webview.options = { enableScripts: true, localResourceRoots: roots };
      this.panel.webview.html = this.shell(this.panel.webview);
    }
    await this.update();
  }

  private updateSoon(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.update(), 150);
  }

  private async update(): Promise<void> {
    const { uri, panel } = this;
    if (!uri || !panel) return;
    let source: string;
    try {
      source = await readSource(uri);
    } catch {
      return; // keep last content
    }
    if (!this.isCurrent(uri) || this.panel !== panel) return;
    const { html, headings } = render(source, src => this.resolveImage(src, uri, panel.webview));
    this.changed.fire({ uri, headings });
    if (!this.ready) return;
    this.sendStyle();
    const outline = (list: Heading[]): HeadingItem[] => list.map(h => ({ text: h.text, slug: h.slug, children: outline(h.children) }));
    this.post({ type: 'content', uri: uri.toString(), html, headings: outline(headings) });
    this.sendFragment();
  }

  private sendFragment(): void {
    if (!this.ready || this.fragment === undefined) return;
    this.post({ type: 'scrollToSlug', slug: this.fragment });
    this.fragment = undefined;
  }

  private async sendTree(): Promise<void> {
    if (!this.ready) return;
    const item = (n: FileNode): FileItem => ({ name: n.name, uri: n.uri.toString(), children: n.isFolder ? n.children.map(item) : undefined });
    this.post({
      type: 'tree',
      files: (await this.tree.getChildren()).map(item),
      customFolder: !!this.tree.customFolder,
      nav: this.state.get<NavState>(NAV_KEY, { open: true, width: 270, split: 0.6 }),
    });
  }

  private async search(query: string): Promise<void> {
    const request = ++this.searchRequest;
    const uris = (await this.tree.list()).map(String);
    const result = await searchFiles(uris, query, uri => readSource(vscode.Uri.parse(uri)), () => request !== this.searchRequest);
    if (result) this.post({ type: 'results', query, ...result });
  }

  private sendStyle(): void {
    const cfg = vscode.workspace.getConfiguration('mdFileViewer');
    const { Dark, HighContrast } = vscode.ColorThemeKind;
    const kind = vscode.window.activeColorTheme.kind;
    this.post({
      type: 'style',
      theme: resolveTheme(this.themeOverride ?? cfg.get('theme', 'clean'), kind === Dark || kind === HighContrast),
      fontSize: cfg.get('fontSize', 15),
      labels: {
        fontSize: t('ui.fontSize'), error: t('ui.diagramError'), files: t('view.files'), outline: t('view.outline'), noFiles: t('welcome.files'),
        toggleTree: t('ui.toggleTree'), chooseFolder: t('welcome.choose'), useWorkspace: t('cmd.useWorkspace'),
        find: t('ui.find'), searchFiles: t('ui.searchFiles'), noResults: t('ui.noResults'),
        'find-previous': t('ui.previous'), 'find-next': t('ui.next'), 'find-close': t('ui.close'),
        enlarge: t('ui.enlarge'), 'zoom-in': t('ui.zoomIn'), 'zoom-out': t('ui.zoomOut'), 'zoom-fit': t('ui.zoomFit'), 'zoom-close': t('ui.close'),
      },
      width: cfg.get('contentWidth', 720),
    });
  }

  private receive(message: FromWebview): void {
    switch (message.type) {
      case 'ready':
        this.ready = true;
        void this.update().then(() => this.sendTree());
        break;
      case 'rendered':
        this.displayed.fire();
        break;
      case 'fontSize': {
        const cfg = vscode.workspace.getConfiguration('mdFileViewer');
        const inWorkspace = cfg.inspect('fontSize')?.workspaceValue !== undefined;
        void cfg.update('fontSize', message.value, inWorkspace ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global);
        break;
      }
      case 'open':
        void this.open(vscode.Uri.parse(message.uri));
        break;
      case 'search':
        void this.search(message.query);
        break;
      case 'nav':
        void this.state.update(NAV_KEY, message.state);
        break;
      case 'command':
        if (message.command === 'chooseFolder' || message.command === 'useWorkspace') void vscode.commands.executeCommand(`mdFileViewer.${message.command}`);
        break;
      case 'link':
        void this.followLink(message.href);
        break;
      case 'scrolled': {
        this.scrolled.fire(message.line);
        const editor = vscode.window.visibleTextEditors.find(e => this.isCurrent(e.document.uri));
        if (!editor || !this.scrollSync) break;
        this.ignoreEditorUntil = Date.now() + 300;
        editor.revealRange(new vscode.Range(message.line, 0, message.line, 0), vscode.TextEditorRevealType.AtTop);
      }
    }
  }

  private async followLink(href: string): Promise<void> {
    if (!this.uri) return;
    if (/^(https?|mailto):/i.test(href)) {
      await vscode.env.openExternal(vscode.Uri.parse(href));
      return;
    }
    if (/^[a-z][a-z\d+.-]+:/i.test(href)) return;
    const [path, fragment] = href.split('#');
    const target = this.resolvePath(path, this.uri);
    if (IS_MARKDOWN.test(target.path)) await this.open(target, { fragment: fragment && decode(fragment) });
    else await vscode.commands.executeCommand('vscode.open', target);
  }

  private resolveImage(src: string, uri: vscode.Uri, webview: vscode.Webview): string {
    if (!src || /^([a-z][a-z\d+.-]+:|\/\/)/i.test(src)) return src;
    return webview.asWebviewUri(this.resolvePath(src, uri)).toString();
  }

  private resolvePath(href: string, from: vscode.Uri): vscode.Uri {
    const path = decode(href.replace(/[?#].*$/, ''));
    const base = path.startsWith('/') ? vscode.workspace.getWorkspaceFolder(from)?.uri ?? this.tree.roots[0] : undefined;
    return vscode.Uri.joinPath(base ?? vscode.Uri.joinPath(from, '..'), path);
  }

  private get scrollSync(): boolean {
    return vscode.workspace.getConfiguration('mdFileViewer').get('scrollSync', true);
  }

  private isCurrent(uri: vscode.Uri): boolean {
    return uri.toString() === this.uri?.toString();
  }

  private post(message: unknown): void {
    if (this.ready) void this.panel?.webview.postMessage(message);
  }

  private shell(webview: vscode.Webview): string {
    const nonce = randomBytes(16).toString('hex');
    const asset = (...parts: string[]) => webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, ...parts)).toString();
    const csp = [
      `default-src 'none'`,
      `img-src ${webview.cspSource} https: data:`,
      `font-src ${webview.cspSource} data:`,
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `script-src 'nonce-${nonce}'`,
    ].join('; ');
    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<link rel="stylesheet" href="${asset('media', 'themes.css')}">
<link rel="stylesheet" href="${asset('dist', 'fonts', 'noto-serif-kr.css')}">
<link rel="stylesheet" href="${asset('media', 'preview.css')}">
</head>
<body data-mermaid="${asset('dist', 'mermaid.js')}">
${BODY}
<script nonce="${nonce}" src="${asset('dist', 'webview.js')}"></script>
</body>
</html>`;
  }

  dispose(): void {
    this.panel?.dispose();
    this.fileWatcher?.dispose();
    clearTimeout(this.timer);
    [...this.subscriptions, this.changed, this.scrolled, this.displayed].forEach(d => d.dispose());
  }
}

// unsaved text first
async function readSource(uri: vscode.Uri): Promise<string> {
  const open = vscode.workspace.textDocuments.find(d => d.uri.toString() === uri.toString());
  return open ? open.getText() : new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
}

function decode(text: string): string {
  try { return decodeURIComponent(text); } catch { return text; }
}
