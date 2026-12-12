import type { ReactiveController } from 'lit';
import { CREATE_SCROLL_PX, createHoldMs, draggedSideways } from '../gesture.ts';

type DragHost = { addController(controller: ReactiveController): void };

export type DragHit = { bar: HTMLElement; idx: number; middle: boolean; dragStart: number };

type CreateDrag = {
  bar: HTMLElement;
  idx: number;
  pointerId: number;
  x0: number;
  y0: number;
  touch: boolean;
  dragStart: number; // minute the drag began, snapped
  dragEnd: number | null; // minute under the finger, snapped; null before it moves
  drawing: boolean; // past the sideways slop
  started: boolean; // the hold has finished
  timer: ReturnType<typeof setTimeout> | null;
  preview: HTMLElement | null;
};

export type DrawnSlot = { bar: HTMLElement; start: number; end: number; dragStart: number };

export const slotMinutes = (drag: CreateDrag) => {
  const finger = drag.dragEnd == null ? drag.dragStart : drag.dragEnd;
  return {
    start: Math.min(drag.dragStart, finger),
    end: Math.max(drag.dragStart, finger),
  };
};

export class DragGesture<Host extends DragHost> implements ReactiveController {
  card: Host;
  drag: CreateDrag | null = null;
  // When a slot was drawn last: the click that follows does not close its popover
  createdAt = 0;
  private tracking = false;

  constructor(card: Host) {
    this.card = card;
    card.addController(this);
  }

  hostDisconnected() {
    this.cancel();
  }

  get active() {
    return !!this.drag;
  }

  get started() {
    return !!this.drag && this.drag.started;
  }

  down(e): boolean {
    const hit = this.hit(e);
    if (!hit) return false;

    this.cancel();

    const touch = e.pointerType === 'touch';
    const drag: CreateDrag = {
      bar: hit.bar, idx: hit.idx, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY || 0, touch,
      dragStart: hit.dragStart, dragEnd: null,
      drawing: false, started: false, timer: null, preview: null,
    };
    this.drag = drag;

    const holdMs = createHoldMs(hit.middle, touch);
    if (holdMs <= 0) this.finishHold(hit.middle);
    else drag.timer = setTimeout(() => this.finishHold(hit.middle), holdMs);
    return true;
  }

  // Override. The bar and minute the press claims. Null is not a draw.
  hit(e): DragHit | null {
    return null;
  }

  private finishHold(middle) {
    const drag = this.drag;
    if (!drag) return;

    drag.timer = null;

    const bar = drag.bar;
    if (this.skipHold(middle)) return;

    drag.started = true;
    bar.style.touchAction = 'none';
    this.trackTouch();
    bar.setPointerCapture(drag.pointerId);
  }

  // Override. True when the hold must not start a draw.
  skipHold(middle): boolean {
    return false;
  }

  move(e): boolean {
    const drag = this.drag;
    if (!drag) return false;

    if (this.cancelIfScrolled(e.clientY)) return true;

    if (!drag.started) {
      if (!draggedSideways(e, drag.x0, drag.touch)) return true;
      return this.handOff(e);
    }

    e.preventDefault();

    if (!drag.drawing && !draggedSideways(e, drag.x0, drag.touch)) return true;

    drag.drawing = true;
    drag.dragEnd = this.minuteOf(drag.bar, e.clientX);
    this.drawPreview();
    return true;
  }

  // Override. A sideways move before the hold. This one drops the draw.
  handOff(e): boolean {
    this.cancel();
    return true;
  }

  // Override. The minute under the finger.
  minuteOf(bar, x) {
    return 0;
  }

  // Override. The bar shown while the finger moves.
  drawPreview() {}

  touchMove(e) {
    const t = e.touches && e.touches[0];
    if (t && this.cancelIfScrolled(t.clientY)) return;
    if (this.started) e.preventDefault();
  }

  private cancelIfScrolled(y): boolean {
    const drag = this.drag;
    if (!drag || !drag.touch) return false;
    if (Math.abs((y || 0) - drag.y0) < CREATE_SCROLL_PX) return false;

    this.cancel();
    return true;
  }

  up(): boolean {
    const drag = this.drag;
    if (!drag) return false;

    const { bar, started, dragStart } = drag;
    const { start, end } = slotMinutes(drag);

    this.cancel();
    if (!started) return false;

    if (start < end) {
      this.createdAt = Date.now();
      this.commit({ bar, start, end, dragStart });
    }
    return true;
  }

  // Override. What a finished draw creates.
  commit(drawn: DrawnSlot) {}

  pointerCancel() {
    if (this.drag && !this.drag.started) this.cancel();
  }

  cancel() {
    const drag = this.drag;
    if (!drag) return;

    if (drag.timer) clearTimeout(drag.timer);
    drag.bar.style.touchAction = '';
    if (drag.preview) drag.preview.remove();

    this.drag = null;
    this.untrackTouch();
  }

  private followTouch = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!t || !this.drag || !this.drag.started) return;

    this.move({ clientX: t.clientX, clientY: t.clientY, preventDefault() {} });
  };

  private endTouch = () => {
    if (this.drag && this.drag.started) this.up();
  };

  private trackTouch() {
    if (this.tracking) return;

    this.tracking = true;
    window.addEventListener('touchmove', this.followTouch);
    window.addEventListener('touchend', this.endTouch);
    window.addEventListener('touchcancel', this.endTouch);
  }

  private untrackTouch() {
    if (!this.tracking) return;

    this.tracking = false;
    window.removeEventListener('touchmove', this.followTouch);
    window.removeEventListener('touchend', this.endTouch);
    window.removeEventListener('touchcancel', this.endTouch);
  }
}
