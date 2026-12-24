import * as vscode from 'vscode';
import type { Heading } from './markdown';

export class Outline implements vscode.TreeDataProvider<Heading>, vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private headings: Heading[] = [];

  set(headings: Heading[]): void {
    this.headings = headings;
    this.changed.fire();
  }

  // heading at a line
  at(line: number): Heading | undefined {
    let found: Heading | undefined;
    const visit = (list: Heading[]) => list.forEach(h => {
      if (h.line <= line) found = h;
      visit(h.children);
    });
    visit(this.headings);
    return found;
  }

  getParent(heading: Heading): Heading | undefined {
    return heading.parent;
  }

  getChildren(heading?: Heading): Heading[] {
    return heading ? heading.children : this.headings;
  }

  getTreeItem(heading: Heading): vscode.TreeItem {
    const { None, Expanded } = vscode.TreeItemCollapsibleState;
    const item = new vscode.TreeItem(heading.text, heading.children.length ? Expanded : None);
    item.id = heading.slug;
    item.tooltip = heading.text;
    item.command = { command: 'mdFileViewer.goToHeading', title: '', arguments: [heading.slug] };
    return item;
  }

  dispose(): void {
    this.changed.dispose();
  }
}
