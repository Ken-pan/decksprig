import {editor} from './core/editor.svelte';
const key='deck-studio-layout-view';

export function restoreLayoutView(){
  try{
    const stored=JSON.parse(localStorage.getItem(key)??'{}');
    if(typeof stored.guides==='boolean')editor.layoutGuides=stored.guides;
    if(typeof stored.snapping==='boolean')editor.snapping=stored.snapping;
    if(typeof stored.increment==='boolean')editor.snapToIncrement=stored.increment;
  }catch{/* Keep defaults if local storage is unavailable. */}
}
export function savePreferences(){
  try{localStorage.setItem(key,JSON.stringify({guides:editor.layoutGuides,snapping:editor.snapping,increment:editor.snapToIncrement}));}
  catch{/* View preferences are optional. */}
}
