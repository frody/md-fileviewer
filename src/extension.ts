import * as vscode from 'vscode';
import { FileTree, type FileNode } from './fileTree';
import { LANGUAGES, t } from './i18n';
import { Outline } from './outline';
import { Preview, VIEW_TYPE } from './preview';
import { THEMES } from './themes';

type Target = vscode.Uri | FileNode | undefined;
const toUri = (target: Target) => (target instanceof vscode.Uri ? target : target?.uri);

export function activate(context: vscode.ExtensionContext) {
  const tree = new FileTree(context.workspaceState);
  const outline = new Outline();
  const preview = new Preview(context.extensionUri, tree, context.globalState);
  const treeView = vscode.window.createTreeView('mdFileViewer.files', { treeDataProvider: tree, showCollapseAll: true });
  const outlineView = vscode.window.createTreeView('mdFileViewer.outline', { treeDataProvider: outline, showCollapseAll: true });

  const updateTitles = () => {
    treeView.title = t('view.files');
    outlineView.title = t('view.outline');
    treeView.description = tree.customFolder?.path.split('/').filter(Boolean).pop();
  };
  const setFolder = async (uri?: vscode.Uri) => {
    await tree.setFolder(uri);
    updateTitles();
  };
  const selectInTree = async (uri: vscode.Uri) => {
    const node = treeView.visible ? await tree.find(uri) : undefined;
    if (node) await treeView.reveal(node, { select: true, focus: false }).then(undefined, () => undefined);
  };
  updateTitles();

  const command = (id: string, run: (...args: any[]) => unknown) => vscode.commands.registerCommand(id, run);
  let shown: string | undefined;

  context.subscriptions.push(
    tree, outline, preview, treeView, outlineView,

    preview.onDidRender(({ uri, headings }) => {
      outline.set(headings);
      if (uri && uri.toString() !== shown) void selectInTree(uri);
      shown = uri?.toString();
    }),
    preview.onDidScroll(line => {
      const heading = outlineView.visible ? outline.at(line) : undefined;
      if (heading) outlineView.reveal(heading, { select: true, focus: false }).then(undefined, () => undefined);
    }),
    treeView.onDidChangeVisibility(e => {
      if (e.visible && preview.currentUri) void selectInTree(preview.currentUri);
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => { tree.watch(); tree.refresh(); }),
    vscode.workspace.onDidDeleteFiles(() => tree.refreshSoon()),
    vscode.workspace.onDidRenameFiles(() => tree.refreshSoon()),
    vscode.workspace.onDidChangeConfiguration(e => { 
      if (e.affectsConfiguration('mdFileViewer.exclude')) tree.refresh();
      if (e.affectsConfiguration('mdFileViewer.language')) updateTitles();
    }),

    command('mdFileViewer.openPreview', async (target: Target) => {
      const fromTree = !!target && !(target instanceof vscode.Uri);
      const uri = toUri(target) ?? vscode.window.activeTextEditor?.document.uri;
      if (uri) await preview.open(uri, { column: fromTree ? vscode.ViewColumn.Active : vscode.ViewColumn.Beside });
    }),
    command('mdFileViewer.editSource', async (target: Target) => {
      const fromTree = !!target && !(target instanceof vscode.Uri);
      const uri = fromTree ? toUri(target) : preview.currentUri;
      if (uri) await vscode.window.showTextDocument(uri, { viewColumn: fromTree ? vscode.ViewColumn.Active : vscode.ViewColumn.Beside });
    }),
    command('mdFileViewer.goToHeading', (slug: string) => preview.goToHeading(slug)),
    command('mdFileViewer.find', () => preview.showSearch('find')),
    command('mdFileViewer.searchFiles', () => preview.showSearch('searchFiles')),
    command('mdFileViewer.selectTheme', () => selectTheme(preview)),
    command('mdFileViewer.selectLanguage', selectLanguage),
    command('mdFileViewer.refresh', () => tree.refresh()),
    command('mdFileViewer.useWorkspace', () => setFolder()),
    command('mdFileViewer.chooseFolder', async () => {
      const picked = await vscode.window.showOpenDialog({
        canSelectFolders: true, canSelectFiles: false, defaultUri: tree.roots[0],
        openLabel: t('ui.showFiles'),
      });
      if (picked) await setFolder(picked[0]);
    }),
    command('mdFileViewer.showFolder', async (uri: vscode.Uri) => {
      await setFolder(uri);
      await vscode.commands.executeCommand('mdFileViewer.files.focus');
    }),
    command('mdFileViewer.revealInOS', (node: FileNode) => vscode.commands.executeCommand('revealFileInOS', node.uri)),

    vscode.window.registerWebviewPanelSerializer(VIEW_TYPE, {
      async deserializeWebviewPanel(panel, state?: { uri?: string }) {
        if (state?.uri) await preview.restore(panel, vscode.Uri.parse(state.uri));
        else panel.dispose();
      },
    }),
  );

  return { tree, outline, preview };
}

async function selectTheme(preview: Preview): Promise<void> {
  const config = vscode.workspace.getConfiguration('mdFileViewer');
  const current = config.get<string>('theme');
  const items = [
    { id: 'auto', label: t('ui.matchVSCode'), description: '' },
    ...THEMES.map(({ id, label, dark }) => ({ id, label, description: t(dark ? 'ui.dark' : 'ui.light') })),
  ];
  const pick = vscode.window.createQuickPick<(typeof items)[number]>();
  pick.items = items;
  pick.placeholder = t('ui.pickTheme');
  pick.activeItems = items.filter(i => i.id === current);
  pick.onDidChangeActive(([item]) => { if (item) preview.tryTheme(item.id); });
  const chosen = await new Promise<string | undefined>(resolve => {
    pick.onDidAccept(() => resolve(pick.activeItems[0]?.id));
    pick.onDidHide(() => resolve(undefined));
    pick.show();
  });
  pick.dispose();
  if (chosen) await config.update('theme', chosen, vscode.ConfigurationTarget.Global);
  preview.tryTheme(undefined);
}

async function selectLanguage(): Promise<void> {
  const config = vscode.workspace.getConfiguration('mdFileViewer');
  const current = config.get('language', 'auto');
  const items = [
    { id: 'auto', label: t('ui.matchVSCode'), description: '' },
    ...LANGUAGES.map(l => ({ id: l.id, label: l.label, description: l.native })),
  ].map(i => ({ ...i, iconPath: new vscode.ThemeIcon(i.id === current ? 'check' : 'blank') }));
  const picked = await vscode.window.showQuickPick(items, { placeHolder: t('ui.pickLanguage') });
  if (picked) await config.update('language', picked.id, vscode.ConfigurationTarget.Global);
}
