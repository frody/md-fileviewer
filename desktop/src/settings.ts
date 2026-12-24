import { app } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NavState } from '../../src/nav';

export interface Settings {
  theme: string;
  language: string;
  fontSize: number;
  nav: NavState;
  folder?: string;
  file?: string;
  bounds: { x?: number; y?: number; width: number; height: number };
  maximized: boolean;
}

const path = () => join(app.getPath('userData'), 'settings.json');

export function loadSettings(): Settings {
  const defaults: Settings = {
    theme: 'clean', language: 'auto', fontSize: 15, nav: { open: true, width: 270, split: 0.6 },
    bounds: { width: 1280, height: 860 }, maximized: false,
  };
  try {
    return { ...defaults, ...JSON.parse(readFileSync(path(), 'utf8')) };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    writeFileSync(path(), JSON.stringify(settings, null, 2));
  } catch { /* read-only profile */ }
}
