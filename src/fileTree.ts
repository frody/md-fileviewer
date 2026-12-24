import * as vscode from 'vscode';

const PATTERN = '**/*.{md,MD,markdown}';
const FOLDER_KEY = 'customFolder';

export interface FileNode {
  uri: vscode.Uri;
  name: string;
  isFolder: boolean;
  parent?: FileNode;
  children: FileNode[];
}

// Markdown file tree
export class FileTree implements vscode.TreeDataProvider<FileNode>, vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private readonly files = new Map<string, FileNode>();
  private loading?: Promise<FileNode[]>;
  private watchers: vscode.Disposable[] = [];
  private timer?: NodeJS.Timeout;

  constructor(private readonly state: vscode.Memento) {
    this.watch();
  }

  get customFolder(): vscode.Uri | undefined {
    const saved = this.state.get<string>(FOLDER_KEY);
    return saved ? vscode.Uri.parse(saved) : undefined;
  }

  get roots(): vscode.Uri[] {
    return this.customFolder ? [this.customFolder] : (vscode.workspace.workspaceFolders ?? []).map(f => f.uri);
  }

  async setFolder(uri: vscode.Uri | undefined): Promise<void> {
    await this.state.update(FOLDER_KEY, uri?.toString());
    this.watch();
    this.refresh();
  }

  watch(): void {
    this.watchers.forEach(w => w.dispose());
    void vscode.commands.executeCommand('setContext', 'mdFileViewer.customFolder', !!this.customFolder);
    this.watchers = this.roots.map(root => {
      const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, PATTERN), false, true, false);
      watcher.onDidCreate(() => this.refreshSoon());
      watcher.onDidDelete(() => this.refreshSoon());
      return watcher;
    });
  }

  refresh(): void {
    this.loading = undefined;
    this.changed.fire();
  }

  refreshSoon(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.refresh(), 300);
  }

  async list(): Promise<vscode.Uri[]> {
    await this.load();
    return [...this.files.values()].map(f => f.uri);
  }

  async find(uri: vscode.Uri): Promise<FileNode | undefined> {
    await this.load();
    return this.files.get(uri.toString());
  }

  getParent(node: FileNode): FileNode | undefined {
    return node.parent;
  }

  async getChildren(node?: FileNode): Promise<FileNode[]> {
    return node ? node.children : this.load();
  }

  getTreeItem(node: FileNode): vscode.TreeItem {
    const { None, Collapsed, Expanded } = vscode.TreeItemCollapsibleState;
    const item = new vscode.TreeItem(node.name, !node.isFolder ? None : node.parent ? Collapsed : Expanded);
    item.id = node.uri.toString();
    item.resourceUri = node.uri;
    item.tooltip = node.uri.fsPath;
    item.contextValue = node.isFolder ? 'folder' : 'file';
    item.iconPath = node.isFolder ? vscode.ThemeIcon.Folder : vscode.ThemeIcon.File;
    if (!node.isFolder) item.command = { command: 'mdFileViewer.openPreview', title: '', arguments: [node] };
    return item;
  }

  private load(): Promise<FileNode[]> {
    return (this.loading ??= this.build());
  }

  private async build(): Promise<FileNode[]> {
    const exclude = vscode.workspace.getConfiguration('mdFileViewer').get<string>('exclude') || undefined;
    const roots = this.roots;
    const found = await Promise.all(roots.map(r => vscode.workspace.findFiles(new vscode.RelativePattern(r, PATTERN), exclude)));
    this.files.clear();
    const trees = roots.map((root, i) => this.buildRoot(root, found[i]));
    return trees.length === 1 ? trees[0].children.map(c => { c.parent = undefined; return c; }) : trees.filter(t => t.children.length);
  }

  private buildRoot(rootUri: vscode.Uri, uris: vscode.Uri[]): FileNode {
    const make = (uri: vscode.Uri, isFolder: boolean, parent?: FileNode): FileNode =>
      ({ uri, isFolder, parent, children: [], name: uri.path.replace(/\/$/, '').split('/').pop() || uri.fsPath });
    const root = make(rootUri, true);
    const folders = new Map<string, FileNode>([['', root]]);
    const prefix = rootUri.path.replace(/\/$/, '').length + 1;

    for (const uri of uris) {
      const parts = uri.path.slice(prefix).split('/');
      let parent = root;
      for (let i = 1; i < parts.length; i++) {
        const key = parts.slice(0, i).join('/');
        let folder = folders.get(key);
        if (!folder) {
          folder = make(vscode.Uri.joinPath(rootUri, ...parts.slice(0, i)), true, parent);
          folders.set(key, folder);
          parent.children.push(folder);
        }
        parent = folder;
      }
      const file = make(uri, false, parent);
      parent.children.push(file);
      this.files.set(uri.toString(), file);
    }
    for (const folder of folders.values()) {
      folder.children.sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name, undefined, { numeric: true }));
    }
    return root;
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.watchers.forEach(w => w.dispose());
    this.changed.dispose();
  }
}
