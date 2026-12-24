import { switchHeights } from '../layout/detail';
import type { Box } from '../layout/layout';
import type { Spring } from '../motion/spring';
import type { CardView, Stage } from './stage';

const KEY = 'd';
/** How many frames the graphs look back. */
const HISTORY = 180;
/** Criterion 1 in BRIEF.md: a frame may take this long. */
const LIMIT_MS = 20;

const PANEL = 232;
const RULERS = 244;
const EDGE = 12;
/** The least room the names of linked cards need, see `links.ts`. */
const NAMES = 178;
const FOOTER = 40;
const LEVELS = [1, 2, 3] as const;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

interface Sample {
  value: number;
  target: number;
  speed: number;
  /** Unknown for the first frame after a rest, because no frame came right before it. */
  ms: number | undefined;
}

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Shows what the engine is doing. It only reads state, and while it is off there is no canvas,
 * no drawing and no history: a frame costs one check.
 */
export class DebugOverlay {
  private readonly canvas = document.createElement('canvas');
  private readonly pen = this.canvas.getContext('2d');
  private readonly paletteChanged = new MutationObserver(() => this.refresh());
  private on = false;
  private samples: Sample[] = [];
  private resting = true;
  private page = { width: 0, height: 0 };
  private cards: Area = { x: 0, y: 0, width: 0, height: 0 };
  private ink = { bg: '', line: '', text: '', dim: '', accent: '', font: '' };

  constructor(
    private readonly button: HTMLElement,
    private readonly host: HTMLElement,
    private readonly stage: Stage,
    private readonly zoom: Readonly<Spring>,
    private readonly boxes: () => ReadonlyMap<string, Box>,
  ) {
    this.canvas.id = 'debug-overlay';
    this.canvas.ariaHidden = 'true';
    button.title = 'Show what the engine is doing (D)';
    button.setAttribute('aria-keyshortcuts', 'D');
    button.ariaPressed = 'false';
    button.addEventListener('click', (event) => {
      this.toggle();
      // After a mouse click the arrow keys should go back to moving between cards.
      if (event.detail > 0) button.blur();
    });
    window.addEventListener('keydown', (event) => {
      if (event.key.toLowerCase() !== KEY || event.repeat) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest('input, select')) return;
      this.toggle();
    });
  }

  /** Called after each frame the engine draws. `ms` is the time since the frame before it. */
  frame(ms: number, moving: boolean): void {
    if (!this.on) return;
    if (moving || !this.resting) {
      const { value, target, velocity } = this.zoom;
      this.samples.push({ value, target, speed: velocity, ms: this.resting ? undefined : ms });
      if (this.samples.length > HISTORY) this.samples.shift();
    }
    this.resting = !moving;
    this.redraw();
  }

  redraw(): void {
    const { pen } = this;
    if (!this.on || !pen) return;
    pen.clearRect(0, 0, this.page.width, this.page.height);
    pen.font = this.ink.font;
    pen.textBaseline = 'middle';
    this.drawRulers(pen);
    this.drawPanel(pen);
  }

  private toggle(): void {
    this.on = !this.on;
    this.button.ariaPressed = String(this.on);
    if (this.on) {
      document.body.append(this.canvas);
      window.addEventListener('resize', this.refresh);
      window.addEventListener('scroll', this.scrolled, { passive: true });
      this.paletteChanged.observe(document.documentElement, { attributeFilter: ['data-palette'] });
      this.refresh();
    } else {
      this.canvas.remove();
      this.canvas.width = this.canvas.height = 0;
      window.removeEventListener('resize', this.refresh);
      window.removeEventListener('scroll', this.scrolled);
      this.paletteChanged.disconnect();
      this.samples = [];
      this.resting = true;
    }
  }

  private locate(): void {
    const { x, y, width, height } = this.host.getBoundingClientRect();
    this.cards = { x, y, width, height };
  }

  /** In a short window the page scrolls, and the layer stays put while the cards move. */
  private readonly scrolled = (): void => {
    this.locate();
    this.redraw();
  };

  /** Reads sizes and colours. This is slow, so it only happens when one of them changes. */
  private readonly refresh = (): void => {
    const { clientWidth: width, clientHeight: height } = document.documentElement;
    this.page = { width, height };
    this.locate();
    this.canvas.width = Math.round(width * devicePixelRatio);
    this.canvas.height = Math.round(height * devicePixelRatio);
    this.pen?.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    const style = getComputedStyle(document.documentElement);
    const read = (name: string): string => style.getPropertyValue(name).trim();
    this.ink = {
      bg: read('--bg'),
      line: read('--line'),
      text: read('--text'),
      dim: read('--text-dim'),
      accent: read('--accent'),
      font: `10px ${read('--mono')}`,
    };
    this.redraw();
  };

  /** On every card: its share, its height, its detail and where that switches. */
  private drawRulers(pen: CanvasRenderingContext2D): void {
    const { cards, ink, page } = this;
    const boxes = this.boxes();
    // Over the cards, because the names of linked cards stand beside them. In a small window those
    // names lie over the edge of the cards, and the rulers make room for them.
    const left = Math.min(cards.x + cards.width, page.width - NAMES) - RULERS;
    this.dim(pen, { x: left - 6, y: cards.y, width: RULERS + 6, height: cards.height }, 0.8);
    pen.save();
    pen.beginPath();
    pen.rect(left - 6, cards.y, RULERS + 6, cards.height);
    pen.clip();
    for (const view of this.stage.onScreen()) {
      const box = boxes.get(view.card.id);
      if (!box) continue;
      // Columns glide along with the zoom: the card you are in, its cards, and theirs.
      const column = box.depth - this.zoom.value;
      const strength = clamp01(1 + 2 * column);
      if (strength === 0) continue;
      pen.globalAlpha = strength;
      const x = left + (column < 1 ? column * 60 : 60 + (column - 1) * 92);
      const top = cards.y + box.y;
      const bottom = top + box.height;

      pen.fillStyle = ink.dim;
      pen.fillRect(x, top, 1, box.height);
      pen.fillRect(x, top, 5, 1);
      pen.fillRect(x, bottom - 1, 5, 1);
      // Measured down from the card's top, so its bottom edge crosses a band when detail switches.
      for (const level of LEVELS) {
        const { gains, loses } = switchHeights(level, view.card.children.length, view.extra);
        if (box.height < loses) break;
        const inSlack = box.height < gains;
        pen.fillStyle = inSlack ? ink.text : ink.accent;
        pen.fillRect(x + 1, top + loses, inSlack ? 6 : 4, gains - loses);
      }

      const lines = [`${Math.round(this.share(view, box, boxes) * 100)}% ${Math.round(box.height)}px`];
      const { detail } = view;
      const up = detail < 3 ? ` ↑${switchHeights((detail + 1) as 1 | 2 | 3, view.card.children.length, view.extra).gains}` : '';
      const down = detail > 0 ? ` ↓${switchHeights(detail as 1 | 2 | 3, view.card.children.length, view.extra).loses}` : '';
      lines.push(`L${detail}${up}${down}`);
      lines.forEach((line, index) => {
        const y = top + 9 + index * 13;
        if (y + 6 > bottom) return;
        pen.fillStyle = index === 0 ? ink.text : ink.dim;
        pen.fillText(line, x + 10, y);
      });
    }
    pen.restore();
  }

  /** The part a card has of the height it divides with the cards beside it. */
  private share(view: Readonly<CardView>, box: Box, boxes: ReadonlyMap<string, Box>): number {
    if (!view.parent) return 1;
    let total = 0;
    for (const { id } of view.parent.card.children) total += boxes.get(id)?.height ?? 0;
    return box.height / (total || 1);
  }

  /** The graphs: in the left margin when there is one, otherwise in a strip along the bottom. */
  private drawPanel(pen: CanvasRenderingContext2D): void {
    const { cards, page } = this;
    if (cards.x >= PANEL + 2 * EDGE) {
      const x = cards.x - EDGE - PANEL;
      this.drawZoom(pen, { x, y: cards.y, width: PANEL, height: 130 });
      this.drawSpeed(pen, { x, y: cards.y + 150, width: PANEL, height: 80 });
      this.drawFrames(pen, { x, y: cards.y + 250, width: PANEL, height: 80 });
      this.drawLegend(pen, x, cards.y + 356);
      return;
    }
    const strip = { x: 0, y: page.height - FOOTER - 24, width: page.width, height: FOOTER + 24 };
    this.dim(pen, strip, 0.93);
    const width = (page.width - 4 * EDGE) / 3;
    const area = (index: number): Area => ({ x: EDGE + index * (width + EDGE), y: strip.y + 4, width, height: 56 });
    this.drawZoom(pen, area(0));
    this.drawSpeed(pen, area(1));
    this.drawFrames(pen, area(2));
  }

  private drawZoom(pen: CanvasRenderingContext2D, area: Area): void {
    const { value, target } = this.zoom;
    const plot = this.heading(pen, area, `zoom ${value.toFixed(2)}`, `┄ target ${target.toFixed(2)}`);
    let low = value;
    let high = value;
    for (const sample of this.samples) {
      low = Math.min(low, sample.value, sample.target);
      high = Math.max(high, sample.value, sample.target);
    }
    low = Math.floor(low);
    high = Math.max(low + 1, Math.ceil(high));
    const y = (at: number): number => plot.y + plot.height - 2 - ((at - low) / (high - low)) * (plot.height - 4);
    pen.setLineDash([3, 3]);
    this.line(pen, plot, this.ink.text, 1, (sample) => y(sample.target));
    pen.setLineDash([]);
    this.line(pen, plot, this.ink.accent, 2, (sample) => y(sample.value));
  }

  private drawSpeed(pen: CanvasRenderingContext2D, area: Area): void {
    const plot = this.heading(pen, area, `speed ${this.zoom.velocity.toFixed(1)}`, 'levels/s');
    const most = this.samples.reduce((max, { speed }) => Math.max(max, Math.abs(speed)), 1);
    const middle = plot.y + plot.height / 2;
    pen.fillStyle = this.ink.dim;
    pen.fillRect(plot.x, middle, plot.width, 1);
    this.line(pen, plot, this.ink.accent, 2, ({ speed }) => middle - (speed / most) * (plot.height / 2 - 2));
  }

  private drawFrames(pen: CanvasRenderingContext2D, area: Area): void {
    const { samples, ink } = this;
    const timed = samples.flatMap(({ ms }) => ms ?? []);
    const last = timed.at(-1);
    const quick = timed.filter((ms) => ms <= LIMIT_MS).length / timed.length;
    const plot = this.heading(
      pen,
      area,
      last === undefined ? 'frame – ms' : `frame ${last.toFixed(1)} ms`,
      timed.length === 0 ? `limit ${LIMIT_MS}` : `${Math.floor(quick * 100)}% ≤ ${LIMIT_MS}`,
    );
    // The limit sits halfway, so a frame twice too slow fills the graph.
    const scale = plot.height / (2 * LIMIT_MS);
    const step = plot.width / HISTORY;
    samples.forEach(({ ms }, index) => {
      if (ms === undefined) return;
      const height = Math.min(plot.height, ms * scale);
      pen.fillStyle = ms > LIMIT_MS ? ink.text : ink.accent;
      pen.fillRect(plot.x + index * step, plot.y + plot.height - height, Math.ceil(step), height);
    });
    pen.fillStyle = ink.text;
    pen.fillRect(plot.x, plot.y + plot.height - LIMIT_MS * scale, plot.width, 1);
  }

  private drawLegend(pen: CanvasRenderingContext2D, x: number, y: number): void {
    const lines = [
      '%   share of the height it divides',
      '    with the cards beside it',
      'L0  title       L1  + summary',
      'L2  + detail    L3  everything',
      '↑   gains detail at this height',
      '↓   loses it below this height',
      '▮   the slack in between: the level',
      '    depends on where you came from',
    ];
    pen.fillStyle = this.ink.dim;
    lines.forEach((line, index) => pen.fillText(line, x, y + index * 15));
  }

  /** Writes two labels and a base line, and returns the room left for the graph. */
  private heading(pen: CanvasRenderingContext2D, area: Area, left: string, right: string): Area {
    pen.fillStyle = this.ink.text;
    pen.fillText(left, area.x, area.y + 6);
    pen.fillStyle = this.ink.dim;
    pen.textAlign = 'right';
    pen.fillText(right, area.x + area.width, area.y + 6);
    pen.textAlign = 'left';
    pen.fillStyle = this.ink.line;
    pen.fillRect(area.x, area.y + area.height, area.width, 1);
    return { ...area, y: area.y + 16, height: area.height - 16 };
  }

  private line(
    pen: CanvasRenderingContext2D,
    plot: Area,
    colour: string,
    width: number,
    y: (sample: Sample) => number,
  ): void {
    pen.beginPath();
    this.samples.forEach((sample, index) => pen.lineTo(plot.x + (index / HISTORY) * plot.width, y(sample)));
    pen.strokeStyle = colour;
    pen.lineWidth = width;
    pen.stroke();
  }

  private dim(pen: CanvasRenderingContext2D, area: Area, strength: number): void {
    pen.globalAlpha = strength;
    pen.fillStyle = this.ink.bg;
    pen.fillRect(area.x, area.y, area.width, area.height);
    pen.globalAlpha = 1;
  }
}
