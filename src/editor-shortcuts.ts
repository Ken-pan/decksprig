import {workspaceBindings,type WorkspaceBinding} from './command-bindings';
import type {AlignmentDirection} from './core/arrangement-operations';
import type {StackDirection} from './core/stack-order';

type Key = Pick<KeyboardEvent,'key'|'code'|'altKey'|'shiftKey'|'ctrlKey'|'metaKey'>;
type Action =
  | {kind:'insert';tool:(typeof tools)[keyof typeof tools]|'arrow'|'table'}
  | {kind:'workspace';label:WorkspaceBinding}
  | {kind:'opacity';value:number}
  | {kind:'flipX'|'flipY'|'rotate'|'crop'|'visibility'|'copyStyle'|'pasteStyle'}
  | {kind:'guides'|'snapping'|'notes'|'first'|'last'|'deselect'|'renameDocument'|'find'}
  | {kind:'stack';direction:StackDirection}
  | {kind:'arrange';direction:AlignmentDirection|'x'|'y'}
  | {kind:'select'|'lock'|'help'|'actualSize'|'addSlide'|'present'|'presentFirst'};

const tools = {t:'text',r:'rect',o:'ellipse',l:'line',p:'draw'} as const;
const align = {KeyL:'left',KeyC:'center',KeyR:'right',KeyT:'top',KeyM:'middle',KeyB:'bottom'} as const;

// Option produces characters such as © and ® on macOS. Use the physical
// key for Option combinations only, without swallowing ordinary text input.
export function editorShortcut(e:Key, scope:{canvas:boolean;objects:boolean;slides:boolean}):Action|undefined {
  const {canvas,objects,slides}=scope, cmd=e.metaKey||e.ctrlKey, key=e.key.toLowerCase();
  if(e.altKey){
    if(objects&&cmd&&!e.shiftKey&&(e.code==='KeyC'||e.code==='KeyV')){
      return {kind:e.code==='KeyC'?'copyStyle':'pasteStyle'};
    }
    if(!canvas||!objects||cmd)return;
    if(e.shiftKey){
      if(e.code==='KeyH'||e.code==='KeyV')return {kind:'arrange',direction:e.code==='KeyH'?'x':'y'};
    }else if(Object.hasOwn(align,e.code))return {kind:'arrange',direction:align[e.code as keyof typeof align]};
    return;
  }
  if(!objects&&!slides&&!canvas)return;
  if(cmd&&!e.shiftKey&&key==='f')return {kind:'find'};
  if(cmd&&e.shiftKey&&key==='a')return {kind:'deselect'};
  if(cmd&&e.shiftKey&&key==='h'&&objects)return {kind:'visibility'};
  if(cmd&&e.shiftKey&&key==='s')return {kind:'workspace',label:'Export document'};
  if(cmd&&!e.shiftKey&&key==='o')return {kind:'workspace',label:'Open document library'};
  if((canvas||cmd||slides&&e.shiftKey)&&key.length===1){
    const chord=(e.shiftKey?'⇧':'')+(cmd?'⌘':'')+key.toUpperCase();
    const binding=workspaceBindings.find(([keys])=>keys===chord);
    if(binding)return {kind:'workspace',label:binding[1]};
  }
  if(!cmd&&e.shiftKey&&key==='f2')return {kind:'renameDocument'};
  if(!cmd&&canvas&&!e.shiftKey&&(key==='home'||key==='end'))return {kind:key==='home'?'first':'last'};
  if((cmd&&e.code==='Slash')||(!cmd&&e.key==='?'))return {kind:'help'};
  if(!cmd&&key==='f5')return {kind:e.shiftKey?'present':'presentFirst'};
  if(cmd&&key==='enter')return {kind:e.shiftKey?'present':'addSlide'};
  if(e.ctrlKey&&!e.metaKey&&!e.shiftKey&&key==='m')return {kind:'addSlide'};
  if(!objects)return;
  if(cmd&&e.shiftKey&&(key==='arrowup'||key==='arrowdown'))return {kind:'stack',direction:key==='arrowup'?'front':'back'};
  if(cmd&&e.shiftKey&&key==='l')return {kind:'lock'};
  if((canvas||cmd)&&(e.code==='BracketLeft'||e.code==='BracketRight')){
    const up=e.code==='BracketRight';
    return {kind:'stack',direction:e.shiftKey?(up?'front':'back'):(up?1:-1)};
  }
  if(!canvas||cmd)return;
  if(e.shiftKey){
    if(key==='h'||key==='v')return {kind:key==='h'?'flipX':'flipY'};
    if(key==='r')return {kind:'rotate'};
    if(key==='g')return {kind:'guides'};
    if(key==='x')return {kind:'snapping'};
    if(e.code==='Digit0')return {kind:'actualSize'};
    if(key==='l'||key==='t')return {kind:'insert',tool:key==='l'?'arrow':'table'};
    return;
  }
  if(key==='n')return {kind:'notes'};
  if(key==='c')return {kind:'crop'};
  if(/^[0-9]$/.test(key))return {kind:'opacity',value:(Number(key)||10)/10};
  if(key==='v')return {kind:'select'};
  if(Object.hasOwn(tools,key))return {kind:'insert',tool:tools[key as keyof typeof tools]};
}
