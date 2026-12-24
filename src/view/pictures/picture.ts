import type { PictureName } from '../../content/extras';
import { PICTURE, pictureFor, pictureTop, type PictureLevel } from '../../layout/detail';
import { make } from '../make';
import { SHEET } from './draw';
import { PICTURES } from './all';
import './pictures.css';

/** A drawing in an open card. It fills the room the text leaves, and only moves in the card in focus. */
export class PictureView {
  readonly element = make('picture');
  private readonly drawing;
  private level: PictureLevel = 0;
  private playing = false;
  /** Made when the drawing first shows, so that opening a topic does not have to wait for all of them. */
  private animations: Animation[] | undefined;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(
    name: PictureName,
    private readonly rows: number,
  ) {
    this.drawing = PICTURES[name];
    const { element } = this;
    element.ariaHidden = 'true';
    element.dataset.level = '0';
    element.style.top = `${pictureTop(rows)}px`;
    element.style.bottom = `${PICTURE.below}px`;
    const sheet = make('picture-sheet');
    // Two cards may use the same drawing, so an id inside it has to be made unique.
    sheet.innerHTML = `<svg viewBox="0 0 ${SHEET.width} ${SHEET.height}">${this.drawing.shapes.replaceAll('UNIQUE', `${name}-${++count}`)}</svg>`;
    for (const { text, x, y, align, from = 3, lit = false } of this.drawing.labels) {
      const label = make('picture-label', text);
      Object.assign(label.dataset, { from, lit, align: align ?? 'middle' });
      label.style.left = `${(x / SHEET.width) * 100}%`;
      label.style.top = `${(y / SHEET.height) * 100}%`;
      sheet.append(label);
    }
    element.append(sheet);
  }

  /** `height` is that of the card, 0 when it is out of sight. */
  draw(height: number, inFocus: boolean): void {
    const level = pictureFor(height, this.rows, this.level);
    const appears = this.level === 0 && level > 0;
    if (level !== this.level) {
      this.level = level;
      this.element.dataset.level = String(level);
    }
    const still = this.reducedMotion.matches;
    if (appears) {
      this.animations ??= this.animate();
      for (const animation of this.animations) animation.currentTime = still ? this.drawing.still : 0;
    }
    const playing = !still && inFocus && level >= (this.drawing.movesFrom ?? 1);
    if (playing === this.playing) return;
    this.playing = playing;
    // Pausing keeps the pose, so a drawing never jumps when its card loses the focus.
    for (const animation of this.animations ?? []) {
      if (playing) animation.play();
      else animation.pause();
    }
  }

  private animate(): Animation[] {
    const { moves, loop } = this.drawing;
    return moves.flatMap(({ part, moments }) => {
      const frames = moments.map(([ms, look]) => ({ offset: ms / loop, ...look }));
      return [...this.element.getElementsByClassName(part)].map((shape) => {
        const animation = shape.animate(frames, { duration: loop, iterations: Infinity });
        animation.pause();
        return animation;
      });
    });
  }
}

let count = 0;
