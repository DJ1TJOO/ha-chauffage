import type { ChauffageProgrammeCard } from '../cards/programme-card.ts';
import { DAY_MIN, pct } from '../common.ts';
import { DragGesture, slotMinutes, type DragHit, type DrawnSlot } from './drag-gesture.ts';

export type { DrawnSlot } from './drag-gesture.ts';

const snappedMinute = (card, bar, x) =>
  Math.max(0, Math.min(DAY_MIN, card._snap(card._minuteAt(bar, x))));

// A long press, then a drag, draws a slot on the week. Before the hold, a sideways move is a
// slot drag. The open popover of a middle slot never draws: that drag moves the slot.
export class DragCreate extends DragGesture<ChauffageProgrammeCard> {
  hit(e): DragHit | null {
    const seg = e.target.closest('.bar > .seg');
    if (!seg) return null;

    const bar = seg.parentElement;
    const card = this.card;
    const climate = bar.dataset.climate;
    if (!card._mayEdit(climate)) return null;

    const idx = Number(seg.dataset.idx);
    const segs = card.week(climate)[Number(bar.dataset.day)];
    return {
      bar, idx, middle: idx >= 1 && idx < segs.length - 1,
      dragStart: snappedMinute(card, bar, e.clientX),
    };
  }

  skipHold(middle): boolean {
    if (!middle) return false;

    const drag = this.drag;
    if (!drag) return false;

    const bar = drag.bar;
    const sel = this.card._draft.selection;
    return !!sel && sel.climate === bar.dataset.climate
      && sel.day === Number(bar.dataset.day) && sel.idx === drag.idx;
  }

  handOff(e): boolean {
    return this.startSlotDrag(e);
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

  minuteOf(bar, x) {
    return snappedMinute(this.card, bar, x);
  }

  drawPreview() {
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

  commit(drawn: DrawnSlot) {
    this.card._createSlot(drawn);
  }
}
