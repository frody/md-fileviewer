import en from '../../package.nls.json';
import es from '../../package.nls.es.json';
import fr from '../../package.nls.fr.json';
import ja from '../../package.nls.ja.json';
import ko from '../../package.nls.ko.json';
import pt from '../../package.nls.pt-br.json';
import ru from '../../package.nls.ru.json';
import zh from '../../package.nls.zh-cn.json';

const keys = ['file', 'openFile', 'openFolder', 'editSource', 'exit', 'edit', 'copy', 'selectAll', 'view', 'theme', 'language', 'system', 'fullScreen', 'help', 'website', 'welcome'] as const;
type MenuKey = (typeof keys)[number];
const menu = (...text: string[]) => Object.fromEntries(keys.map((k, i) => [k, text[i]])) as Record<MenuKey, string>;

// sorted by English name
export const LANGUAGES = [
  { id: 'zh-cn', label: 'Chinese (Simplified)', strings: { ...zh, ...menu('文件', '打开文件...', '打开文件夹...', '用默认编辑器打开', '退出', '编辑', '复制', '全选', '视图', '主题', '语言', '跟随系统', '全屏', '帮助', 'GitHub 页面', '打开文件夹或 Markdown 文件即可开始阅读。') } },
  { id: 'en', label: 'English', strings: { ...en, ...menu('File', 'Open File...', 'Open Folder...', 'Open in Default Editor', 'Exit', 'Edit', 'Copy', 'Select All', 'View', 'Theme', 'Language', 'Match System', 'Full Screen', 'Help', 'GitHub Page', 'Open a folder or a Markdown file to begin reading.') } },
  { id: 'fr', label: 'French', strings: { ...fr, ...menu('Fichier', 'Ouvrir un fichier...', 'Ouvrir un dossier...', "Ouvrir dans l'éditeur par défaut", 'Quitter', 'Édition', 'Copier', 'Tout sélectionner', 'Affichage', 'Thème', 'Langue', 'Suivre le système', 'Plein écran', 'Aide', 'Page GitHub', 'Ouvrez un dossier ou un fichier Markdown pour commencer la lecture.') } },
  { id: 'ja', label: 'Japanese', strings: { ...ja, ...menu('ファイル', 'ファイルを開く...', 'フォルダーを開く...', '既定のエディターで開く', '終了', '編集', 'コピー', 'すべて選択', '表示', 'テーマ', '言語', 'システムに合わせる', '全画面表示', 'ヘルプ', 'GitHub ページ', 'フォルダーまたは Markdown ファイルを開いてください。') } },
  { id: 'ko', label: 'Korean', strings: { ...ko, ...menu('파일', '파일 열기...', '폴더 열기...', '기본 편집기로 열기', '끝내기', '편집', '복사', '모두 선택', '보기', '테마', '언어', '시스템에 맞춤', '전체 화면', '도움말', 'GitHub 페이지', '폴더나 마크다운 파일을 열면 읽을 수 있습니다.') } },
  { id: 'pt-br', label: 'Portuguese (Brazil)', strings: { ...pt, ...menu('Arquivo', 'Abrir arquivo...', 'Abrir pasta...', 'Abrir no editor padrão', 'Sair', 'Editar', 'Copiar', 'Selecionar tudo', 'Exibir', 'Tema', 'Idioma', 'Igual ao sistema', 'Tela cheia', 'Ajuda', 'Página no GitHub', 'Abra uma pasta ou um arquivo Markdown para começar a ler.') } },
  { id: 'ru', label: 'Russian', strings: { ...ru, ...menu('Файл', 'Открыть файл...', 'Открыть папку...', 'Открыть в редакторе по умолчанию', 'Выход', 'Правка', 'Копировать', 'Выделить всё', 'Вид', 'Тема', 'Язык', 'Как в системе', 'Во весь экран', 'Справка', 'Страница GitHub', 'Откройте папку или файл Markdown, чтобы начать чтение.') } },
  { id: 'es', label: 'Spanish', strings: { ...es, ...menu('Archivo', 'Abrir archivo...', 'Abrir carpeta...', 'Abrir en el editor predeterminado', 'Salir', 'Editar', 'Copiar', 'Seleccionar todo', 'Ver', 'Tema', 'Idioma', 'Igual que el sistema', 'Pantalla completa', 'Ayuda', 'Página de GitHub', 'Abre una carpeta o un archivo Markdown para empezar a leer.') } },
];

export type Key = keyof typeof en | MenuKey;

export function translate(setting: string, system: string, key: Key): string {
  const wanted = (setting === 'auto' ? system : setting).toLowerCase();
  const found = LANGUAGES.find(l => l.id === wanted) ?? LANGUAGES.find(l => l.id.split('-')[0] === wanted.split('-')[0]);
  return (found ?? LANGUAGES[1]).strings[key];
}
