import { readdir } from 'node:fs/promises';
import { join, relative, isAbsolute } from 'node:path';
import type { FileItem } from '../../src/nav';

const SKIP = new Set(['node_modules', '.git', 'vendor']);
export const isMarkdown = (path: string) => /\.(md|markdown)$/i.test(path);

export function isInside(folder: string, path: string): boolean {
  const rel = relative(folder, path);
  return !!rel && !rel.startsWith('..') && !isAbsolute(rel);
}

export const flatten = (items: FileItem[]): string[] => items.flatMap(i => (i.children ? flatten(i.children) : [i.uri]));

export async function listFiles(folder: string): Promise<FileItem[]> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
  const items = await Promise.all(entries.map(async (entry): Promise<FileItem | undefined> => {
    const uri = join(folder, entry.name);
    if (entry.isFile()) return isMarkdown(entry.name) ? { name: entry.name, uri } : undefined;
    if (!entry.isDirectory() || SKIP.has(entry.name)) return undefined;
    const children = await listFiles(uri);
    return children.length ? { name: entry.name, uri, children } : undefined;
  }));
  return items.filter(i => i !== undefined)
    .sort((a, b) => Number(!!b.children) - Number(!!a.children) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}
