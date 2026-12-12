import {focusToolbar} from './editor-toolbar';
import type {ScreenRect} from './selection-toolbar-position';

/** The insertion row keeps its measured size in both modes. Borrow it only
 * while this selection is active. No changes to the document or pane settings. */
export function desktopToolRow(stage:HTMLElement,footer:HTMLElement,toolbar:HTMLElement,schedule:()=>void){
  const button=footer.querySelector<HTMLButtonElement>('.canvas-tool-switch');
  const dock=footer.querySelector<HTMLElement>('.canvas-insert-dock');
  if(!button||!dock)return;
  const spacious=matchMedia('(min-width:1101px) and (min-height:760px)');
  let insertion=false,active=false,focusNext=false,selection='';
  const clear=()=>{
    if(!active)return;
    if(button===document.activeElement)stage.focus({preventScroll:true});
    button.hidden=true;
    button.style.removeProperty('width');
    button.style.removeProperty('justify-content');
    delete footer.dataset.canvasTools;
    delete toolbar.dataset.row;
    toolbar.removeAttribute('data-tight-type');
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
      const row=stacked||editing?area:{...area,left:Math.max(area.left,left.right+52)};
      if(!editing) {
        const label=showInsert?'Show selection tools':'Show insert tools';
        if(button.title!==label){button.title=label;button.setAttribute('aria-label',label);}
        // Reserve the longer label in both modes, without shifting or shrinking either toolbar.
        let inlineWidth=0;
        if(!stacked&&spacious.matches){
          const style=getComputedStyle(button);
          const tracking=Math.max(0,parseFloat(style.letterSpacing)||0);
          // Five em for “Selection” plus its tracking, the icon, gap and horizontal padding.
          const width=Math.ceil(parseFloat(style.fontSize)*5+9*tracking)+46;
          const center=Math.min((rect.left+rect.right)/2,(row.left+row.right)/2);
          const toolsStart=center-Math.ceil(Math.max(toolbar.offsetWidth,toolbar.scrollWidth)/2);
          if(left.right+width+16<=Math.min(dock.getBoundingClientRect().left,toolsStart))inlineWidth=width;
        }
        const caption=stacked?available>parseFloat(getComputedStyle(footer).fontSize)*7+52:inlineWidth>0;
        button.toggleAttribute('data-icon',!caption);
        const size=inlineWidth?inlineWidth+'px':'';
        if(button.style.width!==size){
          button.style.width=size;
          button.style.justifyContent=inlineWidth?'flex-start':'';
        }
        const x=stacked?(left.right+right.left)/2:left.right+8+(inlineWidth||36)/2;
        const y=stacked?(right.bottom+right.top)/2:(area.top+area.bottom)/2;
        button.style.left=(x-rect.left)+'px';
        button.style.top=(y-rect.top)+'px';
      }
      const width=row.right-row.left;
      const density=width<560?'small':width<820?'medium':'wide';
      if(toolbar.dataset.row!==density)toolbar.dataset.row=density;
      // Keep the last action reachable when both panels are wide. Prefer
      // completion labels while editing and icon buttons for object actions.
      const labelRoom = editing ? (density==='medium' ? 25 : 0) : (density==='small' ? 15 : 0);
      toolbar.toggleAttribute('data-tight-type',labelRoom>0&&spacious.matches&&innerWidth>=1440&&
        width<labelRoom*parseFloat(getComputedStyle(document.documentElement).fontSize));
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
