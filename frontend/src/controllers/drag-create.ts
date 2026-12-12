import type { ReactiveController } from 'lit';
import { DAY_MIN, pct } from '../common.ts';
import { CREATE_SCROLL_PX, createHoldMs, draggedSideways } from '../gesture.ts';
import type { ChauffageProgrammeCard } from '../cards/programme-card.ts';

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

const slotMinutes = (drag: CreateDrag) => {
  const finger = drag.dragEnd == null ? drag.dragStart : drag.dragEnd;
  return {
    start: Math.min(drag.dragStart, finger),
    end: Math.max(drag.dragStart, finger),
  };
};

const snappedMinute = (card, bar, x) =>
  Math.max(0, Math.min(DAY_MIN, card._snap(card._minuteAt(bar, x))));

export type DrawnSlot = { bar: HTMLElement; start: number; end: number; dragStart: number };

// A long press, then a drag, draws a slot on the week. Before the hold, a sideways move is a
// slot drag. The open popover of a middle slot never draws: that drag moves the slot.
export class DragCreate implements ReactiveController {
  card: ChauffageProgrammeCard;
  drag: CreateDrag | null = null;
  // When a slot was drawn last: the click that follows does not close its popover
  createdAt = 0;
  private tracking = false;

  constructor(card: ChauffageProgrammeCard) {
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
    const seg = e.target.closest('.bar > .seg');
    if (!seg) return false;

    const bar = seg.parentElement;
    const card = this.card;
    const climate = bar.dataset.climate;
    if (!card._mayEdit(climate)) return false;

    this.cancel();

    const idx = Number(seg.dataset.idx);
    const segs = card.week(climate)[Number(bar.dataset.day)];
    const middle = idx >= 1 && idx < segs.length - 1;
    const touch = e.pointerType === 'touch';
    const dragStart = snappedMinute(card, bar, e.clientX);
    const drag: CreateDrag = {
      bar, idx, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY || 0, touch,
      dragStart, dragEnd: null,
      drawing: false, started: false, timer: null, preview: null,
    };
    this.drag = drag;

    const holdMs = createHoldMs(middle, touch);
    if (holdMs <= 0) this.finishHold(middle);
    else drag.timer = setTimeout(() => this.finishHold(middle), holdMs);
    return true;
  }

  private finishHold(middle) {
    const drag = this.drag;
    if (!drag) return;

    drag.timer = null;

    const bar = drag.bar;
    const sel = this.card._draft.selection;
    const open = !!sel && sel.climate === bar.dataset.climate
      && sel.day === Number(bar.dataset.day) && sel.idx === drag.idx;
    if (middle && open) return;

    drag.started = true;
    bar.style.touchAction = 'none';
    this.trackTouch();
    bar.setPointerCapture(drag.pointerId);
  }

  cancelIfScrolled(y): boolean {
    const drag = this.drag;
    if (!drag || !drag.touch) return false;
    if (Math.abs((y || 0) - drag.y0) < CREATE_SCROLL_PX) return false;

    this.cancel();
    return true;
  }

  move(e): boolean {
    const drag = this.drag;
    if (!drag) return false;

    if (this.cancelIfScrolled(e.clientY)) return true;

    if (!drag.started) {
      if (!draggedSideways(e, drag.x0, drag.touch)) return true;
      return this.startSlotDrag(e);
    }

    e.preventDefault();

    if (!drag.drawing && !draggedSideways(e, drag.x0, drag.touch)) return true;

    drag.drawing = true;
    drag.dragEnd = snappedMinute(this.card, drag.bar, e.clientX);
    this.drawPreview();
    return true;
  }

  private startSlotDrag(e): boolean {
    const drag = this.drag;
    if (!drag) return false;

    const bar = drag.bar;
    const idx = drag.idx;
    const origin = { x: drag.x0, y: drag.y0 };

    this.cancel();
    this.card._slotDrag.startSegMove(bar, bar.dataset.climate, Number(bar.dataset.day), idx, e, origin);
    return false;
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
      this.card._createSlot({ bar, start, end, dragStart });
    }
    return true;
  }

  pointerCancel() {
    if (this.drag && !this.drag.started) this.cancel();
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

  cancel() {
    const drag = this.drag;
    if (!drag) return;

    if (drag.timer) clearTimeout(drag.timer);
    drag.bar.style.touchAction = '';
    if (drag.preview) drag.preview.remove();

    this.drag = null;
    this.untrackTouch();
  }

  private drawPreview() {
    const drag = this.drag;
    if (!drag) return;

    const { start, end } = slotMinutes(drag);
    if (start === end) {
      if (drag.preview) { drag.preview.remove(); drag.preview = null; }
      return;
    }

    if (!drag.preview) {
      const el = document.createElement('div');
      el.className = 'stripes drag-create';
      el.innerHTML = '<span class="drag-create-label">+</span>';
      drag.bar.appendChild(el);
      drag.preview = el;
    }

    drag.preview.style.left = `${pct(start)}%`;
    drag.preview.style.width = `${pct(end - start)}%`;
  }
}
