import { textBlocks } from './markdown';
import { toPattern } from './query';

// line and nth locate the match in the rendered page
export interface Hit { line: number; nth: number; before: string; match: string; after: string }
export interface FileHits { uri: string; hits: Hit[] }
export interface SearchResult { files: FileHits[]; more: boolean }

const LIMIT = 1000;
const flat = (text: string) => text.replace(/\s+/g, ' ');

export function findHits(source: string, pattern: RegExp, limit = LIMIT): Hit[] {
  const hits: Hit[] = [];
  let line = -1;
  let nth = 0;
  for (const block of textBlocks(source)) {
    if (block.line !== line) nth = 0;
    line = block.line;
    for (const m of block.text.matchAll(pattern)) {
      if (hits.length >= limit) return hits;
      const end = m.index + m[0].length;
      const start = Math.max(0, m.index - 24);
      hits.push({
        line, nth: nth++,
        before: (start ? '…' : '') + flat(block.text.slice(start, m.index)).trimStart(),
        match: flat(m[0]),
        after: flat(block.text.slice(end, end + 120)),
      });
    }
  }
  return hits;
}

// undefined when a newer search has started
export async function searchFiles(uris: string[], query: string, read: (uri: string) => Promise<string>, isStale: () => boolean): Promise<SearchResult | undefined> {
  const pattern = toPattern(query);
  const files: FileHits[] = [];
  let left = LIMIT;
  for (let i = 0; pattern && i < uris.length; i += 16) {
    const group = uris.slice(i, i + 16);
    const sources = await Promise.all(group.map(uri => read(uri).catch(() => '')));
    if (isStale()) return undefined;
    for (const [n, source] of sources.entries()) {
      const hits = findHits(source, pattern, left + 1);
      if (hits.length > left) {
        hits.pop();
        if (hits.length) files.push({ uri: group[n], hits });
        return { files, more: true };
      }
      left -= hits.length;
      if (hits.length) files.push({ uri: group[n], hits });
    }
  }
  return { files, more: false };
}
