export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The box the waiting scene fills, relative to the frame it draws in: the slot
 * the layout leaves for it, widened on large screens into the page margin on
 * the slot's outer side (the room is wider than the column is). Shared by the
 * scene and by the still that stands in for it while it loads.
 */
export function sceneBox(slot: Box, frame: Box, rtl: boolean): Box {
  let left = slot.left - frame.left;
  const top = slot.top - frame.top;
  let width = slot.width;
  if (frame.width >= 1024) {
    const gap = rtl ? left : frame.width - (left + width);
    const add = Math.max(0, Math.min(gap - 24, width * 0.22));
    width += add;
    if (rtl) left -= add;
  }
  return { left, top, width, height: slot.height };
}
