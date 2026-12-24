// diagram and image zoom
export class Zoom {
  private readonly dialog = document.getElementById('zoom') as HTMLDialogElement;
  private readonly stage = document.getElementById('zoom-stage')!;
  private item?: HTMLElement;
  private scale = 1;
  private x = 0;
  private y = 0;

  constructor() {
    const actions: Record<string, () => void> = {
      in: () => this.zoomBy(1.25), out: () => this.zoomBy(0.8), fit: () => this.fit(), close: () => this.dialog.close(),
    };
    this.dialog.addEventListener('click', e => {
      const action = (e.target as Element).closest<HTMLElement>('[data-zoom]')?.dataset.zoom;
      if (action) actions[action]();
    });
    this.dialog.addEventListener('keydown', e => {
      const action = { '+': 'in', '=': 'in', '-': 'out', '0': 'fit' }[e.key];
      if (action) actions[action]();
    });
    this.dialog.addEventListener('close', () => {
      this.stage.replaceChildren();
      this.item = undefined;
    });
    this.stage.addEventListener('wheel', e => {
      e.preventDefault();
      this.zoomBy(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    }, { passive: false });
    this.stage.addEventListener('pointerdown', e => {
      this.stage.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    this.stage.addEventListener('pointermove', e => {
      if (!this.stage.hasPointerCapture(e.pointerId)) return;
      this.x += e.movementX;
      this.y += e.movementY;
      this.apply();
    });
    this.stage.addEventListener('dblclick', () => this.fit());
    window.addEventListener('resize', () => { if (this.item) this.fit(); });
  }

  setLabels(labels: Record<string, string>): void {
    this.dialog.querySelectorAll<HTMLElement>('[data-zoom]').forEach(b => {
      b.title = labels[`zoom-${b.dataset.zoom}`];
      b.setAttribute('aria-label', b.title);
    });
  }

  open(source: SVGSVGElement | HTMLImageElement): void {
    const isImage = source instanceof HTMLImageElement;
    const width = (isImage ? source.naturalWidth : source.viewBox.baseVal.width) || source.getBoundingClientRect().width;
    const height = (isImage ? source.naturalHeight : source.viewBox.baseVal.height) || source.getBoundingClientRect().height;
    if (!width || !height) return;
    this.item = document.createElement('div');
    this.item.style.cssText = `width:${width}px;height:${height}px`;
    this.item.append(source.cloneNode(true));
    this.stage.replaceChildren(this.item);
    this.dialog.showModal();
    this.fit();
  }

  private fit(): void {
    if (!this.item) return;
    const { offsetWidth: w, offsetHeight: h } = this.item;
    const { clientWidth, clientHeight } = this.stage;
    this.scale = Math.min((clientWidth - 64) / w, (clientHeight - 128) / h, 4);
    this.x = (clientWidth - w * this.scale) / 2;
    this.y = (clientHeight - h * this.scale) / 2;
    this.apply();
  }

  private zoomBy(factor: number, cx = this.stage.clientWidth / 2, cy = this.stage.clientHeight / 2): void {
    const next = Math.min(Math.max(this.scale * factor, 0.1), 12);
    this.x = cx - ((cx - this.x) * next) / this.scale;
    this.y = cy - ((cy - this.y) * next) / this.scale;
    this.scale = next;
    this.apply();
  }

  private apply(): void {
    if (this.item) this.item.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.scale})`;
  }
}
