// The command palette, keyboard help and dispatcher use the same bindings.
export const workspaceBindings = [
  ['⌘O','Open document library'],
  ['⇧⌘O','Import document'],
  ['⇧⌘E','Export document'],
  ['⇧N','New slide'],
  ['⇧S','Slide sorter'],
  ['⇧Y','Open layers'],
  ['⇧M','Edit motion and transitions'],
  ['⇧F','Open font library'],
  ['⇧D','Document styles'],
  ['I','Insert image'],
  ['⇧I','Browse photos, icons, and illustrations'],
  ['B','Insert blocks'],
  ['⇧C','Insert chart'],
  ['⇧P','Slide details'],
  ['⇧B','Embed interactive prototype'],
  ['⇧U','Layout suggestions'],
  ['⇧J','Open AI editor'],
  ['⇧W','Create document from template'],
] as const;
export type WorkspaceBinding=(typeof workspaceBindings)[number][1];
const labels=new Map<string,string>(workspaceBindings.map(([key,label])=>[label,key]));
export function commandKey(label:string){
  return labels.get(label)??({'Insert ellipse':'O','Insert table':'⇧T','Present document':'⇧⌘Enter'} as Record<string,string>)[label];
}
