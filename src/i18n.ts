import * as vscode from 'vscode';
import en from '../package.nls.json';
import es from '../package.nls.es.json';
import fr from '../package.nls.fr.json';
import ja from '../package.nls.ja.json';
import ko from '../package.nls.ko.json';
import pt from '../package.nls.pt-br.json';
import ru from '../package.nls.ru.json';
import zh from '../package.nls.zh-cn.json';

// sorted by English name
export const LANGUAGES = [
  { id: 'zh-cn', label: 'Chinese (Simplified)', native: '简体中文', strings: zh },
  { id: 'en', label: 'English', native: 'English', strings: en },
  { id: 'fr', label: 'French', native: 'Français', strings: fr },
  { id: 'ja', label: 'Japanese', native: '日本語', strings: ja },
  { id: 'ko', label: 'Korean', native: '한국어', strings: ko },
  { id: 'pt-br', label: 'Portuguese (Brazil)', native: 'Português (Brasil)', strings: pt },
  { id: 'ru', label: 'Russian', native: 'Русский', strings: ru },
  { id: 'es', label: 'Spanish', native: 'Español', strings: es },
];

export function t(key: keyof typeof en, ...args: string[]): string {
  const setting = vscode.workspace.getConfiguration('mdFileViewer').get('language', 'auto');
  const wanted = (setting === 'auto' ? vscode.env.language : setting).toLowerCase();
  const language = LANGUAGES.find(l => l.id === wanted) ?? LANGUAGES.find(l => l.id.split('-')[0] === wanted.split('-')[0]);
  return (language?.strings ?? en)[key].replace(/\{(\d)\}/g, (_m, i: string) => args[Number(i)]);
}
