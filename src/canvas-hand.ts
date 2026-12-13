import {holdPointerCursor,isPointerGestureActive} from './pointer-cursor';

// Stop the drag before it reaches handles, object movement or the marquee.
// A Space tap still selects the focused object when no pointer drag followed.
export function canvasHand(stage:HTMLElement,select:(id:string)=>void){
  const controls='input,textarea,select,button,a,[contenteditable="true"],[popover],.canvas-cell-grid,.prototype-shell';
  let held=false,tap:HTMLElement|undefined,release:(()=>void)|undefined;
  let drag:{id:number;x:number;y:number;left:number;top:number}|undefined;
  function cursor(){
    release?.();release=drag||held?holdPointerCursor(drag?'grabbing':'grab'):undefined;
  }
  function end(){
    const old=drag;drag=undefined;
    if(old&&stage.hasPointerCapture(old.id))stage.releasePointerCapture(old.id);
    cursor();
  }
  function reset(){held=false;tap=undefined;end();}
  function key(event:KeyboardEvent){
    if(event.key==='Escape'&&(held||drag)){
      event.preventDefault();event.stopPropagation();reset();return;
    }
    if(event.key!==' '||event.defaultPrevented||event.isComposing||event.keyCode===229||
      event.metaKey||event.ctrlKey||event.altKey||event.shiftKey||!(event.target instanceof HTMLElement)||
      event.target.closest(controls)||(!held&&isPointerGestureActive()))return;
    event.preventDefault();event.stopPropagation();
    if(held||event.repeat)return;
    held=true;tap=event.target.closest<HTMLElement>('.slide-element')??undefined;cursor();
  }
  function upKey(event:KeyboardEvent){
    if(!held||event.key!==' ')return;
    held=false;cursor();
    if(tap&&tap===document.activeElement&&tap.dataset.elementId)select(tap.dataset.elementId);
    tap=undefined;
  }
  function down(event:PointerEvent){
    if(drag||event.pointerType!=='mouse'||!(event.button===1||held&&event.button===0)||
      !(event.target instanceof Element)||event.target.closest(controls)||!held&&isPointerGestureActive())return;
    event.preventDefault();event.stopPropagation();tap=undefined;
    stage.setPointerCapture(event.pointerId);
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:stage.scrollLeft,top:stage.scrollTop};
    cursor();
  }
  function move(event:PointerEvent){
    if(event.pointerId!==drag?.id||!drag)return;
    event.preventDefault();event.stopPropagation();
    stage.scrollTo(drag.left+drag.x-event.clientX,drag.top+drag.y-event.clientY);
  }
  function up(event:PointerEvent){
    if(event.pointerId!==drag?.id)return;
    event.stopPropagation();end();
  }
  const controller=new AbortController(),options={signal:controller.signal,capture:true};
  stage.addEventListener('keydown',key,options);
  stage.addEventListener('pointerdown',down,options);
  stage.addEventListener('pointermove',move,options);
  stage.addEventListener('pointerup',up,options);
  stage.addEventListener('pointercancel',up,options);
  stage.addEventListener('lostpointercapture',up,options);
  window.addEventListener('keyup',upKey,options);
  window.addEventListener('blur',reset,options);
  stage.addEventListener('focusout',e=>{if(!stage.contains(e.relatedTarget as Node|null))reset();},options);
  return ()=>{controller.abort();reset();};
}
