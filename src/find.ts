import { toPattern } from './query';

interface Match { range: Range; line: number }

const LIMIT = 5000;
const INLINE = new Set('A ABBR B BDI BDO BR CITE CODE DEL DFN EM FONT I INS KBD LABEL MARK Q S SAMP SMALL SPAN STRONG SUB SUP TIME U VAR WBR'.split(' '));
const $ = (id: string) => document.getElementById(id)!;

// find in the open document
export class Find {
  private readonly bar = $('find');
  private readonly input = this.bar.querySelector('input')!;
  private readonly count = this.bar.querySelector('output')!;
  private matches: Match[] = [];
  private at = -1;

  constructor(private readonly content: HTMLElement) {
    $('find-open').addEventListener('click', () => this.open());
    this.input.addEventListener('input', () => {
      this.search();
      this.select(this.nearest());
    });
    this.bar.addEventListener('click', e => {
      const action = (e.target as Element).closest<HTMLElement>('[data-find]')?.dataset.find;
      if (action === 'close') this.close();
      else if (action) this.step(action === 'next' ? 1 : -1);
    });
    this.bar.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'Escape') this.close();
      else if (e.key === 'Enter' && e.target === this.input) this.step(e.shiftKey ? -1 : 1);
      else return;
      e.preventDefault();
    });
  }

  get isOpen(): boolean {
    return !this.bar.hidden;
  }

  setLabels(labels: Record<string, string>): void {
    const name = (el: HTMLElement, text: string) => { el.title = text; el.setAttribute('aria-label', text); };
    name($('find-open'), `${labels.find} (Ctrl+F)`);
    this.input.placeholder = labels.find;
    this.input.setAttribute('aria-label', labels.find);
    this.bar.querySelectorAll<HTMLElement>('[data-find]').forEach(b => name(b, labels[`find-${b.dataset.find}`]));
  }

  open(): void {
    if (this.isOpen && document.activeElement === this.input) return;
    const selection = window.getSelection();
    const text = selection && this.content.contains(selection.anchorNode) ? selection.toString().trim() : '';
    if (text && text.length <= 200 && !text.includes('\n')) this.input.value = text;
    this.show();
    this.input.focus();
    this.input.select();
    this.search();
    this.select(this.nearest());
  }

  close(): void {
    if (!this.isOpen) return;
    this.bar.hidden = true;
    document.body.classList.remove('finding');
    this.input.blur();
    this.search();
  }

  step(by: number): void {
    if (this.matches.length) this.select((this.at + by + this.matches.length) % this.matches.length);
  }

  // after the page changed
  refresh(): void {
    if (!this.isOpen) return;
    const at = this.at;
    this.search();
    this.select(Math.min(at, this.matches.length - 1), false);
  }

  // false when the text is not visible in the page
  goTo(query: string, line: number, nth: number): boolean {
    this.input.value = query;
    this.show();
    this.search();
    const same = this.matches.filter(m => m.line === line);
    const target = same[nth] ?? same[same.length - 1]
      ?? (this.content.querySelector(`[data-line="${line}"]`) ? undefined : this.matches.filter(m => m.line <= line).pop());
    this.select(target ? this.matches.indexOf(target) : -1);
    return !!target;
  }

  private show(): void {
    this.bar.hidden = false;
    document.body.classList.add('finding');
  }

  private search(): void {
    const pattern = this.isOpen ? toPattern(this.input.value) : undefined;
    this.matches = pattern ? this.collect(pattern) : [];
    this.at = -1;
    CSS.highlights.delete('find-current');
    const all = new Highlight();
    for (const m of this.matches) all.add(m.range);
    CSS.highlights.set('find', all);
    this.showCount();
  }

  private collect(pattern: RegExp): Match[] {
    const found: Match[] = [];
    let nodes: { node: Text; start: number }[] = [];
    let text = '';
    let line = 0;
    const flush = () => {
      if (text.trim()) {
        let n = 0;
        // matches are in order
        const place = (offset: number, atEnd: boolean): [Text, number] => {
          while (n + 1 < nodes.length && (atEnd ? nodes[n + 1].start < offset : nodes[n + 1].start <= offset)) n++;
          return [nodes[n].node, offset - nodes[n].start];
        };
        for (const m of text.matchAll(pattern)) {
          if (found.length >= LIMIT) break;
          const range = document.createRange();
          range.setStart(...place(m.index, false));
          range.setEnd(...place(m.index + m[0].length, true));
          found.push({ range, line });
        }
      }
      nodes = [];
      text = '';
    };
    const walk = (parent: Element, parentLine: number) => {
      for (const node of parent.childNodes) {
        if (node instanceof Text) {
          // svg text cannot be highlighted
          if (parent instanceof SVGElement) continue;
          line = parentLine;
          nodes.push({ node, start: text.length });
          text += node.data;
        } else if (node instanceof Element && !/^(style|script|button)$/i.test(node.tagName)) {
          const inline = INLINE.has(node.tagName);
          if (!inline) flush();
          walk(node, Number((node as HTMLElement).dataset?.line ?? parentLine));
          if (!inline) flush();
        }
      }
    };
    walk(this.content, 0);
    flush();
    return found;
  }

  // first match from the top of the window
  private nearest(): number {
    const next = this.matches.findIndex(m => m.range.getBoundingClientRect().bottom > 0);
    return next === -1 ? this.matches.length - 1 : next;
  }

  private select(at: number, scroll = true): void {
    this.at = at;
    this.showCount();
    const range = this.matches[at]?.range;
    if (!range) return;
    const current = new Highlight(range);
    current.priority = 1;
    CSS.highlights.set('find-current', current);
    if (!scroll) return;
    const parent = range.startContainer.parentElement!;
    for (let el: Element | null = parent; el && el !== this.content; el = el.parentElement) if (el instanceof HTMLDetailsElement) el.open = true;
    const box = parent.closest('pre, .table-wrap, .diagram');
    if (box) {
      const b = box.getBoundingClientRect();
      const r = range.getBoundingClientRect();
      if (r.left < b.left || r.right > b.right) box.scrollLeft += r.left - b.left - b.width / 3;
    }
    const r = range.getBoundingClientRect();
    if (r.top < 70 || r.bottom > window.innerHeight - 40) window.scrollTo(0, window.scrollY + r.top - window.innerHeight / 3);
  }

  private showCount(): void {
    const total = this.matches.length;
    this.count.textContent = !this.input.value.trim() ? '' : `${this.at + 1}/${total}${total >= LIMIT ? '+' : ''}`;
  }
}
