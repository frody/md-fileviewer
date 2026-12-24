export interface Theme { id: string; label: string; dark: boolean }

// colors: media/themes.css
export const THEMES: Theme[] = [
  { id: 'clean', label: 'Clean', dark: false },
  { id: 'paper', label: 'Paper', dark: false },
  { id: 'newsprint', label: 'Newsprint', dark: false },
  { id: 'solarized-light', label: 'Solarized Light', dark: false },
  { id: 'mint', label: 'Mint', dark: false },
  { id: 'midnight', label: 'Midnight', dark: true },
  { id: 'nord', label: 'Nord', dark: true },
  { id: 'dracula', label: 'Dracula', dark: true },
  { id: 'forest', label: 'Forest', dark: true },
  { id: 'terminal', label: 'Terminal', dark: true },
];

export function resolveTheme(id: string, editorIsDark: boolean): string {
  if (THEMES.some(t => t.id === id)) return id;
  return editorIsDark ? 'midnight' : 'clean';
}
