// The item height comes from the rendered first cell, including the caption.
// Keep grid gaps in CSS pixels so browser zoom and portrait pages use the
// same geometry for navigation, scrolling and keyboard focus.
export const sorterColumnGap = 8;
export const sorterRowGap = 16;
export const defaultCellWidth = 222;

export function sorterColumns(width:number, target=defaultCellWidth) {
  const fit=(px:number)=>Math.max(1,Math.floor((width+sorterColumnGap)/(px+sorterColumnGap)));
  const maximum=fit(144);
  return {maximum,count:Math.max(1,Math.min(maximum,Math.round((width+sorterColumnGap)/(target+sorterColumnGap))))};
}

export function sorterRows(viewport:number, height:number) {
  return Math.max(1,Math.floor((viewport+sorterRowGap)/(height+sorterRowGap)));
}

/** Render a buffer on both sides of the viewport. Pin cell 0 for measurement,
 * the keyboard tab stop and the source of an in-progress native drag. */
export function sorterWindow(total:number, columns:number, height:number, viewport:number, offset:number, pins:number[]) {
  if (total<=60) return Array.from({length:total},(_,i)=>i);
  const stride=height+sorterRowGap;
  const first=Math.max(0,Math.floor(offset/stride)-1)*columns;
  const end=Math.min(total,(Math.ceil((offset+viewport)/stride)+1)*columns);
  const indices=new Set([0]);
  for(let i=first;i<end;i++)indices.add(i);
  for(const i of pins)if(i>=0&&i<total)indices.add(i);
  return [...indices].sort((a,b)=>a-b);
}

/** Read the previous geometry, before the browser lays out different columns.
 * Keep visible selection pinned, otherwise follow the first whole visible row. */
export function sorterAnchor(count:number, cursor:number, columns:number, height:number, viewport:number, offset:number){
  const stride=height+sorterRowGap;
  const top=Math.floor(cursor/columns)*stride;
  if(cursor>=0 && top>=offset-8 && top+height<=offset+viewport+8)return cursor;
  return Math.min(count-1, Math.max(0,Math.ceil((offset-8)/stride))*columns);
}
