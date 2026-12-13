import type {WorkspaceBinding} from './command-bindings';
import {cyclePanel,tabToObject} from './keyboard-focus';
import {restoreLayoutView,savePreferences} from './layout-view';
import {captureAppearance,applyAppearance,transformSelection} from './core/shortcut-operations';
import {selectionMembers} from './core/selection-transform';
import {isDrawingElement} from './core/drawing-identity';
import {isRegionFill} from './core/resource-purpose';
import {editor} from './core/editor.svelte';
import {blankSlide} from './core/model';
import {moveElements} from './core/operations';
import {alignElements,distributeElements,arrangementUnits,alignmentReference,type AlignmentDirection} from './core/arrangement-operations';
import {arrangementParent} from './core/container-tree';
import {clipboardScope,pasteFromClipboard} from './editor-clipboard';
import {containerAction,focusCanvasSelection,focusSlideSelection,objectAction} from './editor-focus';
import {editorShortcut} from './editor-shortcuts';
import type {PrimitiveInsertTool} from './core/insertion';

type DocumentCommands={
  inserting:boolean;
  preview:boolean;
  busy:boolean;
  insert:(tool:PrimitiveInsertTool|'draw')=>void;
  cancelInsertion:()=>void;
  setZoom:(value:number)=>void;
  startPresentation:(id:string)=>void;
  history?:'undo'|'redo';
  historyAction:(direction:'undo'|'redo')=>void;
  toggleSelectedSlidesHidden:()=>void;
  duplicateSlide:()=>void;
  workspace:(label:WorkspaceBinding)=>void;
  notes:()=>void;
  find:()=>void;
  showHelp:()=>void;
};

function arrangeShortcut(direction:AlignmentDirection|'x'|'y'){
  const {deck,slide,selected,selectionScope}=editor;
  if(!deck||!slide)return;
  try{
    const doc=editor.operationDocument();
    const inGroup=Boolean(editor.editingGroup&&arrangementParent(slide,selected,selectionScope));
    const count=arrangementUnits(doc,slide.id,selected,selectionScope).length;
    const reference=alignmentReference(editor.alignmentReference,count,inGroup);
    const ops=direction==='x'||direction==='y'
      ?distributeElements(doc,slide.id,selected,direction,selectionScope)
      :alignElements(doc,slide.id,selected,direction,reference,selectionScope);
    if(ops.length)editor.commit(ops);
    else if((direction==='x'||direction==='y')&&count<3)editor.notify('Select at least three unlocked objects to distribute.');
  }catch(error){editor.notify((error as Error).message,'warning');}
}

let appearance:ReturnType<typeof captureAppearance>|undefined;

// The application shell owns modal, text input and composition guards.
// Load document commands with navigation so the welcome screen stays lightweight.
export function handleDocumentKey(event:KeyboardEvent,commands:DocumentCommands){
  if(!editor.deck||!editor.slide)return;
  const {preview,busy,cancelInsertion,insert,setZoom,startPresentation,historyAction,toggleSelectedSlidesHidden,duplicateSlide,showHelp}=commands;
  let {inserting}=commands;
  const target=event.target as HTMLElement;
  const cmd=event.metaKey||event.ctrlKey,key=event.key.toLowerCase();
  const deleting=key==='delete'||key==='backspace';
  const arrow=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key);
  if (deleting && (inserting || event.repeat)) {
    event.preventDefault();
    if (inserting) { cancelInsertion(); void focusCanvasSelection(); }
    return;
  }
  if(inserting&&(arrow||cmd&&!['z','meta','control','shift'].includes(key))){
    cancelInsertion();
    inserting=false;
  }
  const unfocused = target === document.body || target === document.documentElement;
  const canvas = unfocused || Boolean(target.closest('.canvas-stage')) && !target.closest('button,a');
  const scope = clipboardScope(target), slides = scope === 'slide';
  // A dismissed or removed control can leave focus on body while objects stay selected.
  // Keep object commands attached to that selection, without taking keys from fields.
  const objects = !editor.sourceMode && (scope === 'objects' || unfocused);
  if(target.closest('.prototype-shell,.canvas-cell-grid,[role="gridcell"]')||busy)return;
  if(event.key==='F6'&&!cmd&&!event.altKey){
    event.preventDefault();
    if(!event.repeat)cyclePanel(target,event.shiftKey);
    return;
  }
  if(canvas&&objects&&!preview&&!inserting&&event.key==='Tab'&&!cmd&&!event.altKey&&tabToObject(target,event.shiftKey)){
    event.preventDefault();return;
  }
  const action=editorShortcut(event,{canvas,objects,slides});
  if(action){
    if(['lock','stack','arrange','flipX','flipY','rotate','opacity','crop','copyStyle','pasteStyle'].includes(action.kind)&&(!editor.selected.length||inserting))return;
    event.preventDefault();
    if(event.repeat||preview)return;
    switch(action.kind){
      case 'workspace':
        if(editor.sourceMode&&['Insert image','Insert chart','Insert blocks','Embed interactive prototype','Layout suggestions','Open layers'].includes(action.label))return;
        cancelInsertion();commands.workspace(action.label);break;
      case 'find': commands.find();break;
      case 'notes':
        document.querySelector<HTMLButtonElement>('.stage-column [aria-label="Notes"]')?.focus({preventScroll:true});
        commands.notes();break;
      case 'renameDocument': {
        const field=document.querySelector<HTMLInputElement>('.document-name');
        if(field?.getClientRects().length){field.focus();field.select();}
        else editor.notify('Show the slides panel to rename the document.');
        break;
      }
      case 'first': case 'last':
        editor.chooseSlide(editor.deck.slides[action.kind==='first'?0:editor.deck.slides.length-1].id);
        void focusCanvasSelection();break;
      case 'deselect':
        if(slides){editor.chooseSlide(editor.activeId);void focusSlideSelection();}
        else {editor.selected=[];editor.selectedGroup='';editor.additiveSelection=false;void focusCanvasSelection();}
        break;
      case 'guides': case 'snapping': {
        restoreLayoutView();
        const guides=action.kind==='guides',field=guides?'layoutGuides':'snapping';
        editor[field]=!editor[field];savePreferences();
        editor.notify((guides?'Layout guides':'Snapping')+(editor[field]?' on':' off'));
        break;
      }
      case 'crop': {
        const image=editor.selection[0];
        if(editor.selected.length===1&&image?.type==='image'&&!editor.selectedContainer&&!image.locked&&!image.hidden&&!image.sourceRegion&&!isRegionFill(image)&&!isDrawingElement(image))editor.croppingId=image.id;
        else editor.notify('Select one unlocked image to crop.');
        break;
      }
      case 'copyStyle': {
        const source=editor.selection[0];
        if(editor.selected.length!==1||editor.selectedContainer||!source||source.sourceRegion){editor.notify('Select one object to copy its style.');break;}
        appearance=captureAppearance(source);editor.notify('Style copied');break;
      }
      case 'pasteStyle': {
        if(!appearance){editor.notify('Copy an object style first.');break;}
        const ops=applyAppearance(editor.slide,editor.selection,appearance);
        if(ops.length)editor.commit(ops);else editor.notify('Select an unlocked object of the same kind.');
        break;
      }
      case 'rotate': case 'flipX': case 'flipY': {
        const ops=transformSelection(editor.slide,editor.selected,editor.selectionScope,action.kind);
        if(ops.length)editor.commit(ops);else editor.notify('Select unlocked objects outside auto layout.');
        break;
      }
      case 'opacity': editor.patch({opacity:action.value});break;
      case 'visibility': {
        if(!editor.selected.length){toggleSelectedSlidesHidden();break;}
        const members=selectionMembers(editor.slide,editor.selected,true,editor.selectionScope);
        if(members.some(e=>e.locked)){editor.notify('Unlock the selection before changing visibility.');break;}
        const hidden=!members.every(e=>e.hidden);
        editor.commit(members.map(e=>({op:'update_element',slideId:editor.slide!.id,elementId:e.id,patch:{hidden}})));
        if(canvas)void focusCanvasSelection();
        break;
      }
      case 'insert': insert(action.tool);break;
      case 'select': cancelInsertion();editor.additiveSelection=false;void focusCanvasSelection();break;
      case 'stack':
        editor.reorderSelection(action.direction);
        if(canvas)void focusCanvasSelection();
        break;
      case 'arrange': arrangeShortcut(action.direction);break;
      case 'lock': editor.patch({locked:!editor.selection.some(e=>e.locked)});break;
      case 'actualSize': setZoom(1);break;
      case 'help': showHelp();break;
      case 'addSlide': {
        cancelInsertion();
        const slide=blankSlide();
        editor.commit([{op:'add_slide',slide,afterId:editor.slide.id}]);
        if(editor.deck.slides.some(s=>s.id===slide.id)){
          editor.chooseSlide(slide.id);
          if(slides)void focusSlideSelection();else void focusCanvasSelection();
        }
        break;
      }
      case 'presentFirst': case 'present':
        cancelInsertion();startPresentation(action.kind==='presentFirst'?editor.deck.slides[0].id:editor.activeId);break;
    }
    return;
  }
  if(event.altKey)return;
  if(preview){
    if(deleting&&(slides||objects)||cmd&&['z','y','d','a','x','v','g'].includes(key)||canvas&&(arrow||event.shiftKey&&key==='a'))event.preventDefault();
    return;
  }
  if(objects&&!cmd&&key==='enter'&&event.shiftKey){
    event.preventDefault();editor.selectParent();void focusCanvasSelection();
  }else if(canvas&&!cmd&&key==='enter'&&editor.selectedContainer){
    event.preventDefault();editor.enterGroup();editor.selectAll();void focusCanvasSelection();
  }else if(commands.history){
    event.preventDefault();historyAction(commands.history);
  }else if(cmd&&!event.shiftKey&&['b','i','u'].includes(key)&&objects){
    event.preventDefault();
  }else if(cmd&&key==='g'&&objects){
    event.preventDefault();
    if(!event.repeat&&editor.selected.length)void containerAction(()=>editor.group(event.shiftKey),target);
  }else if(canvas&&objects&&!cmd&&event.shiftKey&&key==='a'&&editor.selected.length){
    event.preventDefault();if(!event.repeat)void editor.autoLayout();
  }else if(cmd&&event.shiftKey&&key==='h'){
    event.preventDefault();if(!event.repeat)toggleSelectedSlidesHidden();
  }else if(cmd&&!event.shiftKey&&key==='d'&&(objects||slides)){
    event.preventDefault();
    if(event.repeat)return;
    if(slides){editor.duplicateSlides();void focusSlideSelection();}
    else void objectAction(()=>editor.selected.length?editor.duplicateSelection():duplicateSlide());
  }else if(!cmd&&slides&&deleting){
    event.preventDefault();editor.deleteSlides();void focusSlideSelection();
  }else if(cmd&&!event.shiftKey&&key==='a'&&objects){
    event.preventDefault();editor.selectAll();
  }else if(cmd&&event.shiftKey&&key==='v'&&objects){
    event.preventDefault();if(!event.repeat)void pasteFromClipboard({inPlace:true});
  }else if(objects&&!cmd&&deleting&&editor.selected.length){
    event.preventDefault();void objectAction(()=>editor.remove());
  }else if(canvas&&objects&&!cmd&&arrow&&editor.selected.length){
    event.preventDefault();
    const n=event.shiftKey?10:1;
    const dx=key==='arrowleft'?-n:key==='arrowright'?n:0;
    const dy=key==='arrowup'?-n:key==='arrowdown'?n:0;
    editor.commit(moveElements(editor.operationDocument(),editor.slide.id,editor.selected,dx,dy,editor.selectionScope),'nudge');
  }
}
