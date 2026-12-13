/** Use unscaled offsets. Screen rectangles include slide zoom and rotation. */
export function textFlowTop(flow: HTMLElement, box: HTMLElement) {
  const top = flow.offsetParent === box ? flow.offsetTop : flow.offsetTop - box.offsetTop - box.clientTop;
  return top - box.scrollTop - (parseFloat(getComputedStyle(box).paddingTop) || 0);
}

/** Safe flex alignment moves overflowing content to the start for editing.
 * Keep the visible line under the pointer. Lifting a line clamp can also
 * remove leading space above a centered or bottom-aligned first line. */
export function textEditingOffset(displayTop:number, editorTop:number) {
  if (displayTop < editorTop - 1) return {scroll:editorTop - displayTop, inset:0};
  if (displayTop > editorTop + 1) return {scroll:0, inset:Math.max(0,displayTop)};
  return {scroll:0, inset:0};
}
