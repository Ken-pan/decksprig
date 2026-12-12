import {focusToolbar} from './editor-toolbar';
import type {ScreenRect} from './selection-toolbar-position';

/** The insertion row keeps its measured size in both modes. Borrow it only
 * while this selection is active. No changes to the document or pane settings. */
export function desktopToolRow(stage:HTMLElement,footer:HTMLElement,toolbar:HTMLElement,schedule:()=>void){
  const button=footer.querySelector<HTMLButtonElement>('.canvas-tool-switch');
  const dock=footer.querySelector<HTMLElement>('.canvas-insert-dock');
  if(!button||!dock)return;
  let insertion=false,active=false,focusNext=false,selection='';
  const clear=()=>{
    if(!active)return;
    if(button===document.activeElement)stage.focus({preventScroll:true});
    button.hidden=true;
    delete footer.dataset.canvasTools;
    delete toolbar.dataset.row;
    toolbar.style.removeProperty('--row-width');
    active=false;insertion=false;focusNext=false;
  };
  const toggle=(event:MouseEvent)=>{
    insertion=footer.dataset.canvasTools!=='insert';
    if(!insertion&&dock.contains(document.activeElement))button.focus({preventScroll:true});
    focusNext=event.detail===0;
    schedule();
  };
  button.addEventListener('click',toggle);
  return {
    clear,
    layout(area:ScreenRect,stacked:boolean,editing:boolean,key:string) {
      if(key!==selection||editing)insertion=false;
      selection=key;
      const rect=footer.getBoundingClientRect();
      const left=footer.querySelector('.canvas-utility-left')!.getBoundingClientRect();
      const right=footer.querySelector('.canvas-utility-right')!.getBoundingClientRect();
      const available=right.left-left.right-16;
      if(!editing&&available<36)return;
      active=true;
      const showInsert=insertion||dock.matches(':focus-within,:has(:popover-open)');
      const mode=showInsert?'insert':'selection';
      if(footer.dataset.canvasTools!==mode)footer.dataset.canvasTools=mode;
      if(button.hidden!==editing)button.hidden=editing;
      if(!editing) {
        const label=showInsert?'Show selection tools':'Show insert tools';
        if(button.title!==label){button.title=label;button.setAttribute('aria-label',label);}
        const caption=stacked&&available>parseFloat(getComputedStyle(footer).fontSize)*7+52;
        button.toggleAttribute('data-icon',!caption);
        const x=stacked?(left.right+right.left)/2:left.right+26;
        const y=stacked?(right.bottom+right.top)/2:(area.top+area.bottom)/2;
        button.style.left=(x-rect.left)+'px';
        button.style.top=(y-rect.top)+'px';
      }
      const row=stacked||editing?area:{...area,left:Math.max(area.left,left.right+52)};
      const width=row.right-row.left;
      const density=width<560?'small':width<820?'medium':'wide';
      if(toolbar.dataset.row!==density)toolbar.dataset.row=density;
      const measure=Math.floor(width-16)+'px';
      if(toolbar.style.getPropertyValue('--row-width')!==measure)toolbar.style.setProperty('--row-width',measure);
      if(focusNext){
        focusNext=false;
        queueMicrotask(()=>{if(active)focusToolbar(showInsert?dock:toolbar);});
      }
      return {row,showInsert};
    },
    destroy(){clear();button.removeEventListener('click',toggle);},
  };
}
