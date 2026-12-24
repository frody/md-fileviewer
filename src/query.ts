// ignores case, any run of spaces matches
export function toPattern(query: string): RegExp | undefined {
  const words = query.trim().split(/\s+/).filter(Boolean).map(w => w.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&'));
  return words.length ? new RegExp(words.join('\\s+'), 'giu') : undefined;
}
