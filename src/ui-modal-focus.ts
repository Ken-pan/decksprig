import {activeModal,restoreFocus,tabStops} from './ui-focus';

// Loaded with modal surfaces. Native isolation owns focus and panels can opt in to full button navigation.
export function modalFocus(node: HTMLDialogElement, returnTo?:()=>HTMLElement|undefined) {
  const origin=document.activeElement as HTMLElement|null;
  const release=(event:Event)=>{if(event.target===node&&node.open){node.close();restoreFocus(returnTo?.(),origin);}};
  const key=(event:KeyboardEvent)=>{
    if(event.key!=='Tab'||event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey||!node.open||activeModal()!==node||document.activeElement?.closest('[popover]:popover-open:not([role="tooltip"])'))return;
    const controls=tabStops(node),active=document.activeElement,index=controls.indexOf(active as HTMLElement);
    if(!controls.length){event.preventDefault();return;}
    // A plain Tab can skip every button in WebKit. Workspaces that depend
    // on these stops follow the same visible sequence as the wrap edges.
    const wrap = event.shiftKey ? index <= 0 : index === controls.length - 1 || !node.contains(active);
    if (wrap || node.querySelector('[data-modal-tabs]')) {
      event.preventDefault();
      const next = wrap ? (event.shiftKey ? controls.length - 1 : 0) : index + (event.shiftKey ? -1 : 1);
      controls[next].focus();
    }
  };
  node.addEventListener('keydown',key,true);node.addEventListener('outrostart',release);
  return {update(next:typeof returnTo){returnTo=next;},destroy(){node.removeEventListener('keydown',key,true);node.removeEventListener('outrostart',release);}};
}
