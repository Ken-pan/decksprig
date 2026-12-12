import {ancestorIds} from '../core/container-tree';
import type {Slide, SlideElement} from '../core/model';
import {nativeTextSpans} from '../core/native-text-render';

/** Inspect only body text rendered by the editable paragraph flow. */
export function inspectFixedText(e: SlideElement) {
  return e.type === 'text' && e.textSizing === 'fixed' && e.clipText !== false &&
    !e.hidden && !e.pageElement && !e.designPattern && !e.sourceRegion &&
    !!e.text.trim() && !nativeTextSpans(e);
}

export function canUseAutoHeight(slide: Slide, e: SlideElement) {
  if (e.locked || e.maxLines) return false;
  if (!slide.autoLayouts?.length || !e.group) return true;
  return !ancestorIds(slide,e.id).some(id => slide.autoLayouts?.some(layout => layout.id === id));
}

/** Unscaled layout pixels. Bottom alignment can put all the excess above the box.
 * Allow one pixel for integer rounding of independently measured layout edges. */
export function verticallyClipped(boxHeight: number, top: number, flowHeight: number) {
  return boxHeight > 0 && flowHeight > 0 && (top < -1 || top + flowHeight > boxHeight + 1);
}
