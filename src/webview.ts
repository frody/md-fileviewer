import { Find } from './find';
import { Nav, type FoundHit } from './nav';
import { ENLARGE_ICON } from './page';
import { Zoom } from './zoom';

interface Mermaid {
  initialize(config: object): void;
  render(id: string, source: string): Promise<{ svg: string }>;
}
declare function acquireVsCodeApi(): { postMessage(m: unknown): void; getState(): State | undefined; setState(s: State): void };
interface State { uri: string; scroll: number; expanded: string[]; search?: string }

const vscode = acquireVsCodeApi();
const content = document.getElementById('content')!;
const nonce = (document.currentScript as HTMLScriptElement).nonce;
const sizeBar = document.getElementById('size')!;
const sizeInput = sizeBar.querySelector('input')!;
const sizeValue = sizeBar.querySelector('output')!;
let sizing = false;
let currentUri = '';
let ignoreScrollUntil = 0;
let mermaid: Promise<Mermaid> | undefined;
let renderRun = 0;

const zoom = new Zoom();
const find = new Find(content);
let pendingHit: FoundHit | undefined;
const nav = new Nav(new Set(vscode.getState()?.expanded), vscode.getState()?.search ?? '', m => vscode.postMessage(m), scrollToSlug, keepPlace, () => saveState(), openHit);

function saveState(scroll = window.scrollY): void {
  vscode.setState({ uri: currentUri, scroll, expanded: [...nav.expanded], search: nav.query });
}

function openHit(hit: FoundHit | undefined): void {
  pendingHit = hit;
  if (!hit) find.close();
  else if (hit.uri === currentUri) showHit();
  else vscode.postMessage({ type: 'open', uri: hit.uri });
}

function showHit(): void {
  if (pendingHit && !find.goTo(pendingHit.query, pendingHit.line, pendingHit.nth)) scrollToLine(pendingHit.line);
  pendingHit = undefined;
}

window.addEventListener('message', ({ data }) => {
  switch (data.type) {
    case 'style': {
      content.dataset.error = data.labels.error;
      content.dataset.enlarge = data.labels.enlarge;
      nav.setLabels(data.labels);
      find.setLabels(data.labels);
      zoom.setLabels(data.labels);
      const themeChanged = document.documentElement.dataset.theme !== data.theme;
      document.documentElement.dataset.theme = data.theme;
      sizeInput.setAttribute('aria-label', data.labels.fontSize);
      sizeBar.title = data.labels.fontSize;
      if (!sizing) setFontSize(data.fontSize);
      document.documentElement.style.setProperty('--width', `${data.width}px`);
      if (themeChanged) void drawDiagrams().then(() => find.refresh());
      break;
    }
    case 'content': {
      const saved = vscode.getState();
      const sameFile = currentUri === data.uri;
      const top = sameFile ? window.scrollY : saved?.uri === data.uri ? saved!.scroll : 0;
      currentUri = data.uri;
      content.innerHTML = data.html;
      content.lang = guessLanguage(content.textContent ?? '');
      programmaticScroll(top);
      nav.setCurrent(currentUri, data.headings);
      saveState(top);
      find.refresh();
      const hit = pendingHit?.uri === currentUri ? pendingHit : undefined;
      if (hit) showHit();
      void drawDiagrams().then(() => {
        find.refresh();
        // diagrams move the text
        if (hit && currentUri === hit.uri && !pendingHit) {
          pendingHit = hit;
          showHit();
        } else if (!sameFile && top) programmaticScroll(top);
        vscode.postMessage({ type: 'rendered' });
      });
      break;
    }
    case 'tree':
      nav.setFiles(data.files, data.customFolder, data.nav);
      break;
    case 'results':
      nav.setResults(data.query, data.files, data.more);
      break;
    case 'find':
      openFind();
      break;
    case 'searchFiles':
      nav.focusSearch();
      break;
    case 'scrollToSlug':
      scrollToSlug(data.slug);
      break;
    case 'scrollToLine':
      scrollToLine(data.line);
  }
});

const zoomed = () => (document.getElementById('zoom') as HTMLDialogElement).open;
function openFind(): void {
  if (!zoomed()) find.open();
}

window.addEventListener('keydown', e => {
  if (zoomed() || e.altKey) return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyF') e.shiftKey ? nav.focusSearch() : find.open();
  else if (e.key === 'F3' && find.isOpen) find.step(e.shiftKey ? -1 : 1);
  else return;
  e.preventDefault();
});

// keep reading position
function keepPlace(change: () => void): void {
  const anchor = [...content.querySelectorAll<HTMLElement>('[data-line]')].find(el => el.getBoundingClientRect().bottom > 0);
  const before = anchor?.getBoundingClientRect().top ?? 0;
  change();
  if (anchor && window.scrollY > 0) programmaticScroll(window.scrollY + anchor.getBoundingClientRect().top - before);
}

function setFontSize(size: number): void {
  keepPlace(() => {
    document.documentElement.style.setProperty('--font-size', `${size}px`);
    document.documentElement.style.setProperty('--scale', String(size / 15));
  });
  sizeInput.value = String(size);
  sizeValue.textContent = String(size);
}

sizeInput.addEventListener('input', () => {
  sizing = true;
  setFontSize(Number(sizeInput.value));
});
sizeInput.addEventListener('change', () => {
  sizing = false;
  vscode.postMessage({ type: 'fontSize', value: Number(sizeInput.value) });
});

// hide on scroll down
let lastTop = 0;
window.addEventListener('scroll', () => {
  const top = window.scrollY;
  if (!sizing && Math.abs(top - lastTop) > 4) document.body.classList.toggle('away', top > lastTop && top > 40);
  lastTop = top;
});
window.addEventListener('mousemove', e => { if (e.clientY < 70) document.body.classList.remove('away'); });

// for line breaking
function guessLanguage(text: string): string {
  return /[가-힣]/.test(text) ? 'ko' : /[ぁ-ヿ]/.test(text) ? 'ja' : /[一-鿿]/.test(text) ? 'zh' : '';
}

function programmaticScroll(top: number): void {
  ignoreScrollUntil = Date.now() + 300;
  window.scrollTo(0, top);
}

function scrollToSlug(slug: string): void {
  const target = document.getElementById(slug);
  if (target) window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY - 16);
}

function lineElements(): { line: number; top: number }[] {
  return [...content.querySelectorAll<HTMLElement>('[data-line]')]
    .map(el => ({ line: Number(el.dataset.line), top: el.getBoundingClientRect().top + window.scrollY }));
}

function scrollToLine(line: number): void {
  if (line <= 0) return programmaticScroll(0);
  const marks = lineElements();
  const next = marks.findIndex(m => m.line > line);
  const before = marks[next === -1 ? marks.length - 1 : next - 1];
  if (!before) return;
  const after = marks[next];
  const ratio = after ? (line - before.line) / (after.line - before.line) : 0;
  programmaticScroll(before.top + (after ? (after.top - before.top) * ratio : 0) - 16);
}

let scrollTimer = 0;
window.addEventListener('scroll', () => {
  const byUser = Date.now() >= ignoreScrollUntil;
  clearTimeout(scrollTimer);
  scrollTimer = window.setTimeout(() => {
    saveState();
    nav.markHeading();
    if (!byUser) return;
    let line = 0;
    if (window.scrollY > 0) for (const m of lineElements()) if (m.top <= window.scrollY + 24) line = Math.max(line, m.line);
    vscode.postMessage({ type: 'scrolled', line });
  }, 50);
});

// run before the VS Code handler
window.addEventListener('click', event => {
  const link = (event.target as Element).closest?.('a[href]');
  if (!link) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const href = link.getAttribute('href')!;
  if (!href.startsWith('#')) return vscode.postMessage({ type: 'link', href });
  let slug = href.slice(1);
  try { slug = decodeURIComponent(slug); } catch {}
  scrollToSlug(slug);
}, true);

content.addEventListener('click', event => {
  const target = event.target as Element;
  const image = target.closest('.mermaid-block')?.querySelector<SVGSVGElement>('.diagram svg') ?? target.closest<HTMLImageElement>('img');
  if (image && !target.closest('a')) zoom.open(image);
});

function loadMermaid(): Promise<Mermaid> {
  return (mermaid ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.nonce = nonce;
    script.src = document.body.dataset.mermaid!;
    script.onload = () => resolve((globalThis as unknown as { mermaid: Mermaid }).mermaid);
    script.onerror = () => reject(new Error('mermaid.js'));
    document.head.append(script);
  }));
}

async function drawDiagrams(): Promise<void> {
  const run = ++renderRun;
  const blocks = [...content.querySelectorAll<HTMLElement>('.mermaid-block')];
  if (!blocks.length) return;
  const api = await loadMermaid();
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  // load font before measuring
  await document.fonts.load(`16px ${v('--font')}`, blocks.map(b => b.textContent).join('')).catch(() => undefined);
  api.initialize({
    startOnLoad: false, securityLevel: 'strict', theme: 'base',
    themeVariables: {
      darkMode: v('color-scheme') === 'dark', background: v('--bg'), fontFamily: v('--font'),
      primaryColor: v('--panel'), primaryTextColor: v('--fg'), primaryBorderColor: v('--accent'),
      secondaryColor: v('--panel'), tertiaryColor: v('--bg'), lineColor: v('--muted'), textColor: v('--fg'),
    },
  });
  for (const [i, block] of blocks.entries()) {
    const source = (block.dataset.source ??= block.textContent ?? '');
    const id = `mermaid-${run}-${i}`;
    let svg = '';
    let error = '';
    try {
      svg = (await api.render(id, source)).svg;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      document.getElementById(`d${id}`)?.remove();
    }
    if (run !== renderRun) return; // stale
    if (svg) {
      const frame = document.createElement('div');
      frame.className = 'diagram';
      frame.innerHTML = svg;
      const image = frame.querySelector('svg')!;
      image.style.setProperty('--natural', `${image.viewBox.baseVal.width}px`);
      const enlarge = document.createElement('button');
      enlarge.type = 'button';
      enlarge.className = 'enlarge';
      enlarge.title = content.dataset.enlarge!;
      enlarge.setAttribute('aria-label', enlarge.title);
      enlarge.innerHTML = ENLARGE_ICON;
      block.replaceChildren(frame, enlarge);
    } else {
      const note = document.createElement('p');
      note.className = 'diagram-error';
      note.textContent = `${content.dataset.error}: ${error}`;
      const pre = document.createElement('pre');
      pre.textContent = source;
      block.replaceChildren(note, pre);
    }
  }
}

vscode.postMessage({ type: 'ready' });
