/** Movement inside a single scroll region, in rendered CSS pixels. A section
 * taller than the region keeps its heading and the first controls visible. */
export function inspectorShift(start:number, end:number, top:number, bottom:number) {
  if (bottom<=top || end<=start) return 0;
  const available=start-top;
  if (available<0) return Math.floor(available);
  return Math.min(Math.floor(available), Math.max(0, Math.ceil(end-bottom)));
}

const desktopQuery = '(min-width:1101px) and (pointer:fine)';

function visibleBounds(panel:HTMLElement, section:boolean) {
  const {top,bottom}=panel.getBoundingClientRect();
  const heading=panel.querySelector<HTMLElement>('.object-summary');
  const inset=heading ? Math.max(top,heading.getBoundingClientRect().bottom) : top;
  // Whole sections already include 8px of padding. Stop before the next
  // section's inset rule can sit against the fixed Layers divider.
  return {top:inset+8,bottom:bottom-(section?3:8)};
}

function reveal(panel:HTMLElement, node:HTMLElement, start=node) {
  if (!node.clientHeight || !panel.contains(node)) return;
  const {top,bottom}=visibleBounds(panel,node.matches('.inspector-section'));
  const dy=inspectorShift(start.getBoundingClientRect().top,node.getBoundingClientRect().bottom,top,bottom);
  if (dy) panel.scrollTop+=dy;
}

/** Only follow a disclosure the user just opened. On close, return to the
 * same row if they haven't scrolled away. Ignore document-driven rerenders. */
export function inspectorViewport(panel:HTMLElement) {
  const desktop=matchMedia(desktopQuery);
  const origins=new WeakMap<HTMLElement,{before:number;after:number}>();
  let frame=0;
  function cancel(){cancelAnimationFrame(frame);frame=0;}
  function resize(node:HTMLElement, start:HTMLElement, open:boolean) {
    cancel();
    const old=origins.get(node);
    const before=panel.scrollTop;
    const restore = !open && old && Math.abs(old.after - before) < 1 ? old.before : undefined;
    origins.delete(node);
    function follow(){
      if (!panel.contains(node) || !desktop.matches || !panel.clientHeight) return;
      const animation=node.getAnimations().find(a=>a.playState==='running');
      if (open) {
        reveal(panel,node,start);
        if (panel.scrollTop>before) origins.set(node,{before,after:panel.scrollTop});
      } else if (restore!==undefined) {
        // Reverse the reveal along the disclosure's own easing curve.
        const progress=animation?.effect?.getComputedTiming().progress ?? 1;
        panel.scrollTop=before+(restore-before)*progress;
      }
      if (animation) frame=requestAnimationFrame(follow);
    }
    frame=requestAnimationFrame(follow);
  }
  function clicked(event:MouseEvent){
    if (!desktop.matches || !(event.target instanceof Element) || event.target.closest('button,input,a,[popover]')) return;
    const summary=event.target.closest('summary'), details=summary?.parentElement;
    if (!summary || !(details instanceof HTMLDetailsElement)) return;
    // Capture before uiDisclosure measures the collapsed height. WebKit
    // can clamp scrollTop during that measurement, even within one frame.
    const state=summary.getAttribute('aria-expanded');
    resize(details, summary, state === null ? !details.open : state === 'false');
  }
  function changed(event:Event){
    const box=event.target;
    if (!desktop.matches || !(box instanceof HTMLInputElement) || box.type!=='checkbox') return;
    const group=box.closest<HTMLElement>('.shape-effects');
    if (group) resize(group,group,box.checked);
  }
  function focused(event:FocusEvent){
    const target=event.target;
    if (!desktop.matches || !(target instanceof HTMLElement) ||
        target.closest('.object-summary,[popover],.field-prefix') || !target.matches(':focus-visible')) return;
    cancel();
    // Let native Tab navigation settle, then include the field surround
    // and the fixed object heading in the visibility check.
    frame=requestAnimationFrame(()=>{
      if (document.activeElement!==target) return;
      const field=target.closest<HTMLElement>('.number-field,.color-field,.ui-property-check,.stroke-properties');
      reveal(panel,field??target);
    });
  }
  panel.addEventListener('click',clicked,true);
  panel.addEventListener('change',changed);
  panel.addEventListener('focusin',focused);
  panel.addEventListener('wheel',cancel,{passive:true});
  panel.addEventListener('pointerdown',cancel,true);
  panel.addEventListener('keydown',cancel,true);
  return {destroy(){
    cancel();
    panel.removeEventListener('click',clicked,true);
    panel.removeEventListener('change',changed);
    panel.removeEventListener('focusin',focused);
    panel.removeEventListener('wheel',cancel);
    panel.removeEventListener('pointerdown',cancel,true);
    panel.removeEventListener('keydown',cancel,true);
  }};
}

export function revealStroke(group:HTMLElement) {
  if (!matchMedia(desktopQuery).matches) return;
  const panel=group.closest<HTMLElement>('.inspector-properties');
  if (panel) reveal(panel,group);
}
