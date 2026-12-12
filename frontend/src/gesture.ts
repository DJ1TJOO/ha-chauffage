// Week gestures. Change the times and distances here.

// How long a press is held before a drag draws a slot
export const HOLD_END_MOUSE_MS = 0; // desktop, first and last slot
export const HOLD_MIDDLE_MOUSE_MS = 500; // desktop, middle slot
export const HOLD_END_TOUCH_MS = 400; // phone, first and last slot
export const HOLD_MIDDLE_TOUCH_MS = 400; // phone, middle slot

// Sideways before a move is a drag. Less than this, the press is a click.
export const X_SLOP_MOUSE = 16;
export const X_SLOP_TOUCH = 32;
// Up or down: a click on the bar is still that press.
export const BAR_CLICK_Y_PX = 32;
export const CREATE_SCROLL_PX = 128; // up or down from the press, a draw is dropped and the page scrolls

// Slot drag (#67), separate from the create gesture above
export const SLOT_TOUCH_SLOP = 8; // sideways before a finger moves a time or a slot; a taller move is a scroll
export const SLOT_CLICK_PX = 5; // a whole-slot move shorter than this is still a click

// The click that follows a drag is ignored, so it does not open or close a popover
export const CLICK_AFTER_DRAG_MS = 300;
// The press point is kept this long, for the click that follows
export const PRESS_MS = 1000;

// A second tap this soon, and this close, cuts the slot
export const DOUBLE_TAP_MS = 400;
export const DOUBLE_TAP_PX = 10;

export function createHoldMs(middle, touch) {
  if (middle) return touch ? HOLD_MIDDLE_TOUCH_MS : HOLD_MIDDLE_MOUSE_MS;
  return touch ? HOLD_END_TOUCH_MS : HOLD_END_MOUSE_MS;
}

export function draggedSideways(e, x0, touch) {
  const xSlop = touch ? X_SLOP_TOUCH : X_SLOP_MOUSE;
  return Math.abs(e.clientX - x0) >= xSlop;
}
