import {commandKey} from './command-bindings';
import {slideLabel} from './core/slide-label';
import type {BlockId} from './core/deck-blocks';
import type { Deck } from './core/model';
import type { Editor } from './core/editor.svelte';
import { createContainerTree, selectionRoots, canGroupRoots } from './core/container-tree';

export type SearchScope = 'all' | 'slide' | 'object' | 'command';
export type NoteRange = {start:number; end:number};

export function searchDialogClosed() {
  const dialog = document.querySelector<HTMLDialogElement>('dialog:modal');
  if (dialog?.open) return new Promise<void>(resolve => dialog.addEventListener('close', () => resolve(), {once:true}));
}

export function searchDestination(deck:Deck|null|undefined, slideId:string, objectId?:string) {
  const slide = deck?.slides.find(item => item.id===slideId);
  const object = objectId ? slide?.elements.find(item => item.id===objectId) : undefined;
  if (!slide || objectId && !object) return;
  return {slide,object};
}

export type SearchAction = {
  id: string;
  kind: Exclude<SearchScope, 'all'>;
  label: string;
  detail?: string;
  searchText?: string;
  sources?: {label:string; text:string; notes?:boolean}[];
  revealNotes?: (range:NoteRange)=>void;
  hidden?: boolean;
  key?: string;
  suggested?: boolean;
  disabled: boolean;
  run: () => void;
};
export const QUICK_SEARCH_LIMIT = 4;
const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
// Weak ownership releases an old document's index when its actions are retired.
// Compare source fields so callers may update an action without stale matches.
const searchIndex = new WeakMap<SearchAction, {label: string; detail?: string; searchText?: string; normalizedLabel: string; text: string}>();
function indexedText(action: SearchAction) {
  const {label, detail, searchText} = action;
  let entry = searchIndex.get(action);
  if (!entry || entry.label !== label || entry.detail !== detail || entry.searchText !== searchText) {
    entry = {label, detail, searchText, normalizedLabel: normalize(label), text: normalize(`${label} ${detail ?? ''} ${searchText ?? ''}`)};
    searchIndex.set(action, entry);
  }
  return entry;
}

export function findSearchActions(actions: readonly SearchAction[], query: string, scope: SearchScope = 'all', suggestedOnly = false): SearchAction[] {
  const term = normalize(query), words = term.split(' ').filter(Boolean);
  if (!term) return actions.filter(action => (scope === 'all' || action.kind === scope) && (!suggestedOnly || action.suggested));
  const ranks: SearchAction[][] = [[], [], [], []];
  for (const action of actions) {
    if (scope !== 'all' && action.kind !== scope) continue;
    const {normalizedLabel: label, text} = indexedText(action);
    // Enter runs the first enabled result. A search for “lock” must never
    // unlock a selection, nor should “group” trigger an ungroup transaction.
    // "Insert blocks" contains "lock" too. A verb alone should only
    // activate a matching command. Preserve substring search in document text.
    if (action.kind === 'command' && term === 'lock' && !label.startsWith('lock')) continue;
    if (action.id.startsWith('selection:')) {
      const tokens = text.split(' ');
      if (!words.every(word => tokens.some(token => token.startsWith(word)))) continue;
    } else if (!words.every(word => text.includes(word))) continue;
    const rank = label === term ? 0 : label.startsWith(term) ? 1 : label.includes(term) ? 2 : 3;
    ranks[rank].push(action);
  }
  return ranks.flat();
}

export function documentSearchActions(deck: Deck | null | undefined, navigate: (slideId: string, objectId?: string, notes?:NoteRange) => void, disabled = false): SearchAction[] {
  return (deck?.slides ?? []).flatMap((slide, index) => {
    const location = slideLabel(index);
    const heading = slide.elements.filter(object => !object.hidden && object.type === 'text' && object.text.trim())
      .reduce<(typeof slide.elements)[number] | undefined>((best, object) => !best || object.fontSize > best.fontSize ? object : best, undefined)
      ?.text.replace(/\s+/g, ' ').trim().slice(0, 100);
    const detail = [heading, slide.hidden ? 'Hidden from presentation' : ''].filter(Boolean).join(' · ') || undefined;
    const text = slide.elements.map(object => object.text).join(' ');
    return [{id: `slide:${slide.id}`, kind: 'slide' as const, label: location, detail, hidden:slide.hidden,
      revealNotes:(range:NoteRange)=>navigate(slide.id,undefined,range),
      sources:[{label:'Speaker notes',text:slide.notes,notes:true}, ...slide.elements
        .filter(object=>object.text && !object.hidden)
        .map(object=>({label:'Slide text',text:object.text}))],
      searchText: `${slide.notes} ${text}`, disabled, run: () => navigate(slide.id)},
      ...slide.elements.map(object => ({id: JSON.stringify(['object', slide.id, object.id]), kind: 'object' as const,
        label: object.type === 'text' && object.text.trim() ? object.text.replace(/\s+/g, ' ').trim().slice(0, 100) : object.name || 'Object',
        detail: `Object · ${location}${object.hidden ? ' · Hidden' : ''}${object.locked ? ' · Locked' : ''}`,
        sources:[{label:'',text:object.text},{label:'Object name',text:object.name},{label:'Resource',text:object.resource?.title??''}],
        searchText: `${object.name} ${object.text} ${object.type} ${object.resource?.title ?? ''}`, disabled, run: () => navigate(slide.id, object.id)}))];
  });
}

/** Block aliases belong to the search index, loaded when search is first opened. */
export function blockSearchActions(open: (id: BlockId) => void, disabled = false): SearchAction[] {
  const ids: BlockId[] = ['architecture','agenda','timeline','roadmap','gantt','process','organization','kanban','comparison','swot','metrics','funnel'];
  const labels = ['architecture','agenda','timeline','roadmap','Gantt plan','process flow','org chart','Kanban board','comparison','SWOT matrix','key metrics','funnel'];
  const aliases = ['架构 系统','日程 议程 规划','时间线 里程碑','路线图 计划','甘特 排期 日程规划','流程 步骤','组织架构 团队','看板 任务','对比 比较','分析 优势 劣势','指标 数据','漏斗 转化'];
  return ids.map((id, index) => ({id: `block:${id}`, kind: 'command', label: `Insert ${labels[index]}`, searchText: `${id} block diagram plan ${aliases[index]}`, disabled, run: () => open(id)}));
}

const previewBlockedCommands = new Set(['Slide sorter', 'Open layers', 'Insert blocks', 'Import document', 'Create document from template', 'New slide', 'Layout suggestions', 'Document styles', 'Insert text', 'Insert image', 'Browse photos, icons, and illustrations', 'Embed interactive prototype', 'Edit motion and transitions', 'Insert rectangle', 'Insert ellipse', 'Insert table', 'Insert chart', 'Hide current slide', 'Duplicate current slide', 'Undo', 'Redo', 'Present document', 'Export document', 'Publish presentation website', 'Open font library']);
export function workspaceCommandBlocked(label: string, editor: Pick<Editor, 'deck' | 'sourceMode' | 'past' | 'future'>, preview: boolean) {
  if (preview && previewBlockedCommands.has(label)) return true;
  if (label === 'Undo') return !editor.past.length;
  if (label === 'Redo') return !editor.future.length;
  if (label === 'Open layers') return !editor.deck || editor.sourceMode;
  return label === 'Slide sorter' && !editor.deck;
}

type WorkspaceCommand = { label: string; key: string; run: () => void };
const suggestions = new Set(['Open document library', 'New slide', 'Insert text', 'Browse photos, icons, and illustrations']);
const aliases: Record<string, string> = {
  'Slide sorter': 'grid overview organize reorder slides 幻灯片排序 总览',
  'Open layers': 'Show layers panel search layers 图层',
  'Hide current slide': 'Hide unhide skip unskip current slide 隐藏 跳过',
  'Undo': '撤销',
  'Redo': '重做',
};

export function workspaceSearchActions<T extends WorkspaceCommand>(commands: T[], state: {
  preview: boolean; hasImportReport: boolean; multiple: boolean; hidden: boolean;
  blocked: (command: T) => boolean; run: (command: T) => void;
}): SearchAction[] {
  return commands
    .filter(({label}) => (label !== 'Exit AI preview' || state.preview) && (label !== 'Import report' || state.hasImportReport))
    .map(command => {
      const {label, key} = command;
      const display = label === 'Hide current slide'
        ? `${state.hidden ? 'Unhide' : 'Hide'} ${state.multiple ? 'selected slides' : 'current slide'}`
        : label === 'Browse photos, icons, and illustrations' ? 'Resource library'
        : label === 'Open document library' ? 'Document library' : label;
      return {id: `command:${label}`, kind: 'command', label: display, key:key||commandKey(label)||'', searchText: aliases[label] ?? label,
        suggested: suggestions.has(label), disabled: state.blocked(command), run: () => state.run(command)};
    });
}

type Selection = Pick<Editor, 'slide' | 'selected' | 'selectedContainer' | 'selectionScope' | 'commandContext'>;
type SelectionActions = {
  blocked: () => boolean;
  group: (ungroup: boolean) => void;
  lock: (locked: boolean) => void;
};

export function selectionSearchActions(editor: Selection, actions: SelectionActions): SearchAction[] {
  const {slide, selected, selectedContainer} = editor;
  if (!slide || !selected.length || actions.blocked()) return [];
  const tree = createContainerTree(slide);
  const roots = selectionRoots(slide, selected, editor.selectionScope, tree);
  const grouped = Boolean(selectedContainer);
  // A selected group owns hidden members too. As in the context menu,
  // unlocking is the only edit offered while any member is locked.
  const locked = grouped ? tree.stats.get(selectedContainer)?.locked : selected.some(id => tree.elements.get(id)?.locked);
  const context = editor.commandContext();
  const items: SearchAction[] = [];
  function add(id: string, label: string, searchText: string, run: () => void, key?: string) {
    items.push({id: `selection:${id}`, kind: 'command', label, key, searchText, disabled: false, run: () => {
      // Expanded search closes its dialog asynchronously. Never retarget a
      // transaction to an object selected during that handoff.
      if (!actions.blocked() && context === editor.commandContext()) run();
    }});
  }
  if (locked) {
    add('unlock', 'Unlock selection', 'objects 解锁', () => actions.lock(false),'⇧⌘L');
  } else {
    if (grouped) add('ungroup', 'Ungroup selection', 'objects 取消组合 解组', () => actions.group(true), '⇧⌘G');
    else if (canGroupRoots(tree,roots))
      add('group', 'Group selection', 'objects 组合 分组', () => actions.group(false), '⌘G');
    add('lock', 'Lock selection', 'objects 锁定', () => actions.lock(true),'⇧⌘L');
  }
  return items;
}
