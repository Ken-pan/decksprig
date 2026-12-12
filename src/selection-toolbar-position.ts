export interface ScreenRect { left: number; top: number; right: number; bottom: number }
export interface ToolbarSize { width: number; height: number }

export function intersectRect(a: ScreenRect, b: ScreenRect): ScreenRect | null {
  const rect = {left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom)};
  return rect.right >= rect.left && rect.bottom > rect.top ? rect : null;
}

export function unionRects(rects: ScreenRect[]): ScreenRect | null {
  if (!rects.length) return null;
  return {left: Math.min(...rects.map(r => r.left)), top: Math.min(...rects.map(r => r.top)), right: Math.max(...rects.map(r => r.right)), bottom: Math.max(...rects.map(r => r.bottom))};
}

// Coordinates are CSS screen pixels, independent of the document's zoom/rotation.
export function positionSelectionToolbar(anchor: ScreenRect, size: ToolbarSize, boundary: ScreenRect, gap = 10, padding = 8) {
  const visible = intersectRect(anchor, boundary);
  const area = {left: boundary.left + padding, right: boundary.right - padding, top: boundary.top + padding, bottom: boundary.bottom - padding};
  if (!visible || size.width > area.right - area.left || size.height > area.bottom - area.top) return null;
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
  const x = clamp((visible.left + visible.right - size.width) / 2, area.left, area.right - size.width);
  const above = visible.top - gap - size.height, below = visible.bottom + gap;
  if (above >= area.top) return {x, y: above, placement: 'top' as const};
  if (below + size.height <= area.bottom) return {x, y: below, placement: 'bottom' as const};
  const y = clamp((visible.top + visible.bottom - size.height) / 2, area.top, area.bottom - size.height);
  if (visible.right + gap + size.width <= area.right) return {x: visible.right + gap, y, placement: 'right' as const};
  if (visible.left - gap - size.width >= area.left) return {x: visible.left - gap - size.width, y, placement: 'left' as const};
  // A selection may fill the viewport. Keep the toolbar reachable at the edge
  // with the most room, rather than letting it escape behind editor panels.
  const topRoom = visible.top - area.top, bottomRoom = area.bottom - visible.bottom;
  return {x, y: clamp(topRoom >= bottomRoom ? above : below, area.top, area.bottom - size.height), placement: topRoom >= bottomRoom ? 'top' as const : 'bottom' as const};
}

// Keep controls steady as the caret moves within a frame. Prefer clear space
// below if the default placement would cover a nearby title or another line.
export function positionEditingToolbar(frame: ScreenRect, selection: ScreenRect | null, size: ToolbarSize, boundary: ScreenRect, neighbors: () => ScreenRect[]) {
  const placed = positionSelectionToolbar(frame, size, boundary);
  if (!placed) return null;
  if (placed.placement === 'top' || placed.placement === 'bottom') {
    const nearby = neighbors().filter(r => r.right > placed.x && r.left < placed.x + size.width);
    const blocked = (y:number) => nearby.some(r => r.bottom > y - 3 && r.top < y + size.height + 3);
    if (blocked(placed.y)) {
      // At fit-to-window zoom, headings and captions often flank the selection.
      // Search for the closest clear row, bounded to two toolbar heights.
      const above = frame.top - size.height, below = frame.bottom;
      const rows = [above-10, below+10, above-6, below+6];
      for(const r of nearby){
        if(r.bottom<=frame.top)rows.push(r.top-size.height-3);
        if(r.top>=frame.bottom)rows.push(r.bottom+3);
      }
      const distance=(y:number)=>Math.min(Math.abs(above-y),Math.abs(below-y));
      const y=rows.filter(y=>y>=boundary.top+8 && y+size.height<=boundary.bottom-8 &&
        (y<=above-6 || y>=below+6) && distance(y)<=size.height*2+10)
        .sort((a,b)=>Math.max(10,distance(a))-Math.max(10,distance(b)))
        .find(y=>!blocked(y));
      if(y!==undefined)return {...placed,placement:y<frame.top?'top' as const:'bottom' as const,y};
    }
  }
  // A tall frame may fill the viewport. Fall back to the visible word/caret.
  if (selection && placed.y < frame.bottom && placed.y + size.height > frame.top &&
      placed.x < frame.right && placed.x + size.width > frame.left) {
    return positionSelectionToolbar(selection, size, boundary) ?? placed;
  }
  return placed;
}
