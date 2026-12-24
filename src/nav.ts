// side panel
export interface FileItem { name: string; uri: string; children?: FileItem[] }
export interface HeadingItem { text: string; slug: string; children: HeadingItem[] }
export interface NavState { open: boolean; width: number; split?: number }

const $ = (id: string) => document.getElementById(id)!;
const root = document.documentElement;
const narrow = window.matchMedia('(max-width: 760px)');

export class Nav {
  private files: FileItem[] = [];
  private current = '';
  private state: NavState = { open: true, width: 270 };
  private restored = false;
  private emptyLabel = '';
  private readonly actions = new WeakMap<Element, () => void>();
  private openTimer = 0;
  private pinnedUntil = 0;
  private links: { slug: string; button: HTMLElement }[] = [];

  constructor(
    readonly expanded: Set<string>,
    private readonly post: (message: unknown) => void,
    private readonly goTo: (slug: string) => void,
    private readonly keepPlace: (change: () => void) => void,
    private readonly save: () => void,
  ) {
    $('toggle').addEventListener('click', () => this.setOpen(!this.isOpen, true));
    $('nav').addEventListener('click', e => {
      const command = (e.target as Element).closest<HTMLElement>('[data-command]')?.dataset.command;
      if (command) this.post({ type: 'command', command });
    });
    for (const id of ['files', 'outline']) $(id).addEventListener('keydown', e => this.onKey(e, $(id)));
    this.setUpDividers();
  }

  get isOpen(): boolean {
    return root.classList.contains('nav-open');
  }

  setLabels(labels: Record<string, string>): void {
    const name = (id: string, text: string) => { $(id).title = text; $(id).setAttribute('aria-label', text); };
    $('files-title').textContent = labels.files;
    $('outline-title').textContent = labels.outline;
    name('toggle', labels.toggleTree);
    name('choose', labels.chooseFolder);
    name('workspace', labels.useWorkspace);
    this.emptyLabel = labels.noFiles;
  }

  setFiles(files: FileItem[], customFolder: boolean, state: NavState): void {
    this.files = files;
    $('workspace').hidden = !customFolder;
    if (!this.restored) {
      this.restored = true;
      this.state = state;
      this.applySizes(state);
      this.setOpen(state.open && !narrow.matches, false);
    }
    this.drawFiles();
  }

  setCurrent(uri: string, headings: HeadingItem[]): void {
    const changed = uri !== this.current;
    this.current = uri;
    if (changed) this.drawFiles();
    this.links = [];
    const list = document.createDocumentFragment();
    const add = (items: HeadingItem[], depth: number) => items.forEach(h => {
      const button = this.row(h.text, h.slug, depth, () => {
        this.goTo(h.slug);
        // last headings may not reach the top
        this.pinnedUntil = Date.now() + 300;
        this.mark(button);
      });
      this.links.push({ slug: h.slug, button });
      list.append(button);
      add(h.children, depth + 1);
    });
    add(headings, 0);
    this.keepFocus($('outline'), () => $('outline').replaceChildren(list));
    this.markHeading();
  }

  markHeading(): void {
    if (Date.now() < this.pinnedUntil) return;
    let active = this.links[0];
    for (const link of this.links) {
      if ((document.getElementById(link.slug)?.getBoundingClientRect().top ?? Infinity) > 60) break;
      active = link;
    }
    if (active && !active.button.classList.contains('current')) this.mark(active.button);
  }

  private mark(button: HTMLElement): void {
    this.links.forEach(l => l.button.classList.toggle('current', l.button === button));
    show(button, $('outline'));
  }

  // arrow keys
  private onKey(event: KeyboardEvent, box: HTMLElement): void {
    const row = (event.target as Element).closest<HTMLElement>('button, summary');
    if (!row || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const rows = [...box.querySelectorAll<HTMLElement>('button, summary')].filter(r => r.offsetParent);
    const at = rows.indexOf(row);
    const folder = row.tagName === 'SUMMARY' ? (row.parentElement as HTMLDetailsElement) : undefined;
    let next: HTMLElement | null | undefined;
    switch (event.key) {
      case 'ArrowDown': next = rows[at + 1]; break;
      case 'ArrowUp': next = rows[at - 1]; break;
      case 'Home': next = rows[0]; break;
      case 'End': next = rows[rows.length - 1]; break;
      case 'ArrowRight':
        if (folder) folder.open = true;
        break;
      case 'ArrowLeft':
        if (folder?.open) folder.open = false;
        else next = (folder ? folder.parentElement : row)?.closest('details')?.querySelector('summary');
        break;
      default: return;
    }
    event.preventDefault();
    if (!next || next === row) return;
    next.focus({ preventScroll: true });
    show(next, box);
    clearTimeout(this.openTimer);
    const action = this.actions.get(next);
    // debounce key repeat
    if (action) this.openTimer = window.setTimeout(action, box.id === 'files' ? 120 : 0);
  }

  // restore focus after redraw
  private keepFocus(box: HTMLElement, draw: () => void): void {
    const focused = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    draw();
    if (focused === undefined) return;
    const row = [...box.querySelectorAll<HTMLElement>('[data-key]')].find(r => r.dataset.key === focused);
    row?.focus({ preventScroll: true });
    if (row) show(row, box);
  }

  private drawFiles(): void {
    const reveal = (items: FileItem[]): boolean => items.some(i => {
      if (!i.children) return i.uri === this.current;
      if (!reveal(i.children)) return false;
      this.expanded.add(i.uri);
      return true;
    });
    reveal(this.files);

    const build = (items: FileItem[], depth: number): Node[] => items.map(item => {
      if (!item.children) {
        const button = this.row(item.name, item.uri, depth, () => this.post({ type: 'open', uri: item.uri }));
        if (item.uri === this.current) {
          button.classList.add('current');
          button.setAttribute('aria-current', 'page');
        }
        return button;
      }
      const folder = document.createElement('details');
      const label = document.createElement('summary');
      label.textContent = label.title = item.name;
      label.dataset.key = item.uri;
      label.style.setProperty('--depth', String(depth));
      folder.append(label);
      const fill = () => { if (folder.childElementCount === 1) folder.append(...build(item.children!, depth + 1)); };
      folder.open = this.expanded.has(item.uri);
      if (folder.open) fill();
      folder.addEventListener('toggle', () => {
        if (folder.open) fill();
        this.expanded[folder.open ? 'add' : 'delete'](item.uri);
        this.save();
      });
      return folder;
    });

    const box = $('files');
    const top = box.scrollTop;
    this.keepFocus(box, () => {
      box.replaceChildren(...build(this.files, 0));
      if (!this.files.length) box.textContent = this.emptyLabel;
      box.classList.toggle('empty', !this.files.length);
      box.scrollTop = top;
      const current = box.querySelector<HTMLElement>('.current');
      if (current) show(current, box);
    });
  }

  private row(text: string, key: string, depth: number, run: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = button.title = text;
    button.style.setProperty('--depth', String(depth));
    button.dataset.key = key;
    this.actions.set(button, run);
    button.addEventListener('click', () => {
      clearTimeout(this.openTimer);
      run();
      this.closeIfNarrow();
    });
    return button;
  }

  private setOpen(open: boolean, byUser: boolean): void {
    this.keepPlace(() => root.classList.toggle('nav-open', open));
    $('toggle').setAttribute('aria-expanded', String(open));
    if (byUser && !narrow.matches) this.remember({ ...this.state, open });
  }

  private closeIfNarrow(): void {
    if (narrow.matches) this.setOpen(false, false);
  }

  private remember(state: NavState): void {
    this.state = state;
    this.post({ type: 'nav', state });
  }

  private applySizes({ width, split = 0.6 }: NavState): void {
    root.style.setProperty('--nav', `${width}px`);
    root.style.setProperty('--split', String(split));
  }

  private setUpDividers(): void {
    const between = (low: number, value: number, high: number) => Math.min(Math.max(value, low), high);
    this.onDrag($('grip'), e => ({ width: Math.round(between(180, e.clientX, Math.min(520, window.innerWidth * 0.6))) }));
    this.onDrag($('split'), e => {
      const files = $('files').getBoundingClientRect();
      const total = files.height + $('outline').getBoundingClientRect().height;
      return { split: between(0.1, (e.clientY - files.top) / total, 0.9) };
    });
  }

  private onDrag(handle: HTMLElement, measure: (e: PointerEvent) => Partial<NavState>): void {
    let next: NavState | undefined;
    handle.addEventListener('pointerdown', e => {
      handle.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    handle.addEventListener('pointermove', e => {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      next = { ...this.state, ...measure(e) };
      this.keepPlace(() => this.applySizes(next!));
    });
    handle.addEventListener('lostpointercapture', () => {
      if (next) this.remember(next);
      next = undefined;
    });
  }
}

// scroll the list only
function show(row: HTMLElement, box: HTMLElement): void {
  const r = row.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - b.height / 3;
}
