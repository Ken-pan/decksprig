import {layerChildren} from './layer-move';
import type {ContainerTree} from './container-tree';
import type {SlideElement,SlideGroup} from './model';
import type {Operation} from './operations';
export type LayerRow={id:string;depth:number;group?:SlideGroup;layer?:SlideElement;name?:string;count?:number;layout?:boolean;context?:string};

/** Visible row order is also the range-selection contract; collapsed groups remain units. */
export function layerRangeSelection(rows:readonly LayerRow[],anchor:string,target:string,tree:ContainerTree):string[]{
  const a=rows.findIndex(row=>row.id===anchor),b=rows.findIndex(row=>row.id===target);
  const range=a<0?rows.filter(row=>row.id===target):rows.slice(Math.min(a,b),Math.max(a,b)+1);
  const ids=new Set<string>();
  for(const row of range){if(row.layer)ids.add(row.id);else{const members=tree.descendants(row.id),visible=members.filter(e=>!e.hidden);for(const e of visible.length?visible:members)ids.add(e.id);}}
  return [...ids];
}
export function renameLayerOperations(slideId:string,id:string,name:string,tree:ContainerTree):Operation[]{
  name=name.trim();if(!name||name.length>200)return [];
  const layer=tree.elements.get(id),group=tree.groupById.get(id),layout=tree.layouts.get(id);
  if(layer)return layer.locked||layer.name===name?[]:[{op:'update_element',slideId,elementId:id,patch:{name}}];
  if(!group||tree.stats.get(id)?.locked)return [];
  const ops:Operation[]=[];
  if(group.name!==name)ops.push({op:'set_group',slideId,group:{...group,name}});
  if(layout&&layout.name!==name)ops.push({op:'set_group_layout',slideId,layout:{...layout,name}});
  return ops;
}

export const layerSearchKey=(value:string)=>value.trim().normalize('NFC').toLocaleLowerCase();

/** Browsing follows the actual stack. A search returns direct matches only.
 * A parent name is context for a match, never an implicit range endpoint. */
export function browseLayers(tree:ContainerTree,folded:readonly string[],query:string) {
  const term=layerSearchKey(query),rows:LayerRow[]=[],collapsed=new Set(folded);
  const groupLabel=(group:SlideGroup)=>tree.layouts.get(group.id)?.name??group.name;
  const occurrences=new Map<string,number>();
  for(const item of [...tree.elements.values(),...tree.groups]){
    const key=layerSearchKey(item.name);
    occurrences.set(key,(occurrences.get(key)??0)+1);
  }
  function visit(parent:string|undefined,depth:number) {
    for(const id of layerChildren(tree,parent)){
      const group=tree.groupById.get(id);
      const child:LayerRow=group?{id,depth,group,name:groupLabel(group),
        count:tree.stats.get(id)?.count??0,layout:tree.layouts.has(id)}
        :{id,depth,layer:tree.elements.get(id)!};
      const key=layerSearchKey(child.name??child.layer!.name);
      if(!term||key.includes(term)||child.layer&&layerSearchKey(child.layer.text).includes(term)){
        if(term)child.depth=0;
        const ancestor=parent&&tree.groupById.get(parent);
        if(ancestor&&term)child.context=groupLabel(ancestor);
        if(child.layer&&(occurrences.get(key)??0)>1){
          const {x,y}=child.layer;
          child.context='X '+Math.round(x)+' · Y '+Math.round(y);
        }
        rows.push(child);
      }
      if(child.group&&(term||!collapsed.has(child.id)))visit(child.id,depth+1);
    }
  }
  visit(undefined,0);
  return rows;
}

/** Show the matching phrase even when the beginning of a paragraph is offscreen. */
export function layerCaption(row:LayerRow,query:string){
  const layer=row.layer,term=layerSearchKey(query);
  if(layer?.text){
    const content=layer.text.trim().normalize('NFC').replace(/\s+/g,' ');
    const label=layer.name.trim().normalize('NFC').replace(/\s+/g,' ');
    if(content&&(!content.startsWith(label)||term&&!layerSearchKey(label).includes(term))){
      const start=term?layerSearchKey(content).indexOf(term):-1;
      if(start>=0||!row.context){
        const from=start>16?start:0;
        return (from?'…':'')+content.slice(from,from+200)+(content.length>from+200?'…':'');
      }
    }
  }
  return row.context??'';
}
