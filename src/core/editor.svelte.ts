import {reorderedSelection,type StackDirection} from './stack-order';
import {savedDocumentLabel} from './runtime';
import { applyImmutableOperations, type Operation, type Proposal, type AlignmentReference } from './operations';
import { uid, type Deck, type SlideElement, type Slide, type GroupLayout, type SlideGroup } from './model';
import { selectedLayout,dragLayoutMember } from './object-layout';
import { draftRecord, readDraft, saveImmutableDraft } from './drafts';
import {slideGroups,descendants,ancestorIds,treeSelection,selectionRoots,canGroupRoots,selectionTarget,editingSelectionScope,individualSelectionScope,createContainerTree,type ContainerTree} from './container-tree';
import { resolveDeckTextSizing, resolveDeckTextSizingAsync, resolveSlideTextSizing,textSizeEpoch } from './text-layout';
import { cloneDocumentData as clone } from './document-data';
import {adoptDeckRevision,takeDeckRevision,validateDeckRevision} from './document-revision';
import { jsonRequest, workspaceDocumentRequest } from './client-json';
import type {LayerDrop} from './layer-move';
import type {SavedMediaBase} from './document-media-update';
import type {NoticeTone} from '../notification-lifetime';
import {captureClipboardContent,clipboardContent,clipboardSlides,clipboardFonts,portableMembers,pasteOffset,detachClipboardStyles,type ClipboardContent,type PastePlacement} from './clipboard';
import {orderedSlideSelection,selectSlideRange,type SlideSelectionIntent} from './slide-selection';
import {slideVisibilityOperations} from './slide-visibility';
import {deleteSelection} from './delete-selection';
import {editorCommands} from './clipboard-queue';
import {selectedSlideOrder,reorderSelectedSlides,moveSelectedSlides,type SlideMove} from './slide-order';

type EditorContext = {activeId: string; selected: string[]; selectedGroup?:string; editingGroup?:string; individualSelection?:boolean; sourceMode: boolean; selectedSlides?:string[]; slideAnchor?:string; slideSelectionMode?:boolean};

// Keep the requested selection order across edits, undo and redo.
function retainedSelection(ids: string[], slide?: Slide) {
  if (!ids.length || !slide) return [];
  if (ids.length <= 3) return ids.filter(id => slide.elements.some(e => e.id === id));
  const present = new Set(slide.elements.map(e => e.id));
  return ids.filter(id => present.has(id));
}

let preparedFontEpoch = $state(0);
export const preparedTextSizingEpoch = () => preparedFontEpoch;

export async function api<T = any>(url: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  return jsonRequest<T>(url, method, body, fetch, {signal});
}
export class Editor {
  // Model operations replace the whole document. Nested proxying is unnecessary
  // and expensive for large media documents; never mutate these values in place.
  deck = $state.raw<Deck | null>(null);
  activeId = $state('');
  selectedSlides = $state<string[]>([]);
  slideAnchor = $state('');
  slideSelectionMode = $state(false);
  get selectingSlides():boolean {return Boolean(this.deck)&&(this.slideSelectionMode||this.selectedSlides.length!==1||!this.selectedSlides.includes(this.activeId));}
  selected = $state<string[]>([]);
  private selectedIds = $derived(new Set(this.selected));
  selectedGroup=$state('');
  individualSelection=$state(false);
  editingGroupId=$state('');
  hovered = $state('');
  editingId = $state('');
  croppingId = $state('');
  additiveSelection = $state(false);
  layerPickerId = $state('');
  snapping = $state(true);
  snapToIncrement = $state(true);
  layoutGuides = $state(false);
  alignmentReference = $state<AlignmentReference>('auto');
  preferredSourceMode = $state(false);
  get sourceMode():boolean{return Boolean(this.preferredSourceMode&&this.slide?.source?.render);}
  set sourceMode(value:boolean){this.preferredSourceMode=value;}
  past = $state.raw<Deck[]>([]);
  future = $state.raw<Deck[]>([]);
  pastContext: EditorContext[] = [];
  futureContext: EditorContext[] = [];
  futureBeforeContext: EditorContext[] = [];
  saveState = $state(savedDocumentLabel);
  error = $state('');
  notice = $state('');
  noticeTone = $state<NoticeTone>('info');
  noticeSequence = $state(0);
  noticeHistory = $state<Array<{id:number; message:string; tone:NoticeTone; time:number}>>([]);
  saveFailed = $state(false);
  saveConflict = $state(false);
  private backupFailed = false;
  notify(message: string, tone: NoticeTone = 'success') {
    this.noticeTone = tone; this.notice = message; this.noticeSequence++;
    this.noticeHistory = [{id:this.noticeSequence, message, tone, time:Date.now()}, ...this.noticeHistory].slice(0, 20);
  }
  saving = $state(false);
  savedRevision = $state(0);
  private savedMediaBase?: SavedMediaBase;
  recoveries = $state.raw<Deck[]>([]);
  recoveryIndex = $state(0);
  pending = $state<Proposal | null>(null);
  pendingId = $state('');
  // Keep applied IDs for this session so a delayed poll cannot reopen a finished decision.
  proposalReceipts = $state<Record<string,{deckId:string; pending:boolean}>>({});
  clipboard = $state.raw<SlideElement[]>([]);
  clipboardLayouts: GroupLayout[] = [];
  clipboardGroups:SlideGroup[]=[];
  clipboardContent?:ClipboardContent;
  private pastedCopies:{deckId:string;slideId:string;ids:string[];step:number}[]=[];
  timer: ReturnType<typeof setTimeout> | undefined;
  private flushPromise: Promise<void> | undefined;
  private openSequence = 0;
  get navigationVersion(){return this.openSequence;}
  private openController?: AbortController;
  private positions?:typeof import('./workspace-position');
  rememberPosition(){
    if(!this.deck||!this.positions)return;
    const index=Math.max(0,this.deck.slides.findIndex(s=>s.id===this.activeId));
    this.positions.writeWorkspacePosition(this.deck.id,{slideId:this.deck.slides[index].id,index,sourceMode:this.preferredSourceMode});
  }
  lastMerge = ''; lastMergeTime = 0;
  propertyGesture = '';
  private measuredView?:{onlineFonts:Deck['onlineFonts'];source:Slide;elements:Slide['elements'];groups:Slide['groups'];layouts:Slide['autoLayouts'];epoch:number;value:Slide};
  private containerView?:{slide:Slide;tree:ContainerTree};
  get slide(): Slide | undefined {
    const deck=this.deck,source=deck?.slides.find(s=>s.id===this.activeId)??deck?.slides[0];if(!source||!deck){this.measuredView=undefined;return source;}
    preparedFontEpoch;
    const epoch=textSizeEpoch(),cached=this.measuredView;
    // Editor revisions are immutable. Repeated inspector reads share the measured
    // page; edits, history, page changes and font completion invalidate this view.
    if(cached&&cached.onlineFonts===deck.onlineFonts&&cached.source===source&&cached.elements===source.elements&&cached.groups===source.groups&&cached.layouts===source.autoLayouts&&cached.epoch===epoch)return cached.value;
    const value=resolveSlideTextSizing(source,deck);this.measuredView={onlineFonts:deck.onlineFonts,source,elements:source.elements,groups:source.groups,layouts:source.autoLayouts,epoch,value};return value;
  }
  // This cache belongs only to the editor's immutable measured revision. Mutable
  // import/transaction callers continue to build their own short-lived index.
  private get containerTree():ContainerTree|undefined {
    const slide=this.slide;if(!slide){this.containerView=undefined;return;}
    if(this.containerView?.slide!==slide)this.containerView={slide,tree:createContainerTree(slide)};
    return this.containerView.tree;
  }
  get selectedContainer():string {const id=this.selectedGroup;if(!id)return '';const es=this.containerTree?.descendants(id)??[],visible=es.filter(e=>!e.hidden),leaves=visible.length?visible:es;return leaves.length&&leaves.length===this.selected.length&&leaves.every(e=>this.selectedIds.has(e.id))?id:'';}
  get editingGroup():string {const id=this.editingGroupId;return id&&this.containerTree?.groupById.has(id)?id:'';}
  get selectionScope():string {return this.selectedContainer||(this.individualSelection?individualSelectionScope:this.selected.length===1?this.selected[0]:this.editingGroup?editingSelectionScope(this.editingGroup):'');}
  get canGroupSelection():boolean {
    const tree=this.containerTree;
    return Boolean(tree&&this.slide&&this.selected.length>1&&canGroupRoots(tree,selectionRoots(this.slide,this.selected,this.selectionScope,tree)));
  }
  get selection(): SlideElement[] { const ids=this.selectedIds;return this.slide?.elements.filter(e => ids.has(e.id)) ?? []; }
  get dirty(): boolean { return Boolean(this.deck && this.deck.revision > this.savedRevision); }
  get recovery(): Deck | undefined { return this.recoveries[this.recoveryIndex]; }
  snapshot(): Deck { return clone(resolveDeckTextSizing(this.deck!)); }
  // Capture one immutable revision before yielding. Export/copy readers need
  // measured geometry, but do not need a mutable clone of all embedded assets.
  async readDocument(): Promise<Deck> {
    const captured=this.deck!;
    if(!captured.fonts?.length)return resolveDeckTextSizingAsync(captured);
    return (await import('./document-fonts')).withDocumentFonts(captured.fonts,()=>resolveDeckTextSizingAsync(captured));
  }
  // Read-only input for operation derivation; use snapshot() for mutable copies.
  operationDocument(): Deck {
    const base=takeDeckRevision(this.deck!);
    if(base!==this.deck)this.deck=base;
    const index=Math.max(0,base.slides.findIndex(s=>s.id===this.activeId)),slide=this.slide!;
    if(slide===base.slides[index])return base;
    const slides=[...base.slides];slides[index]=slide;
    return validateDeckRevision(base,{...base,slides});
  }
  context(): EditorContext { return {activeId:this.activeId,selected:[...this.selected],selectedGroup:this.selectedContainer,editingGroup:this.editingGroup,individualSelection:this.individualSelection,sourceMode:this.preferredSourceMode,selectedSlides:[...this.selectedSlides],slideAnchor:this.slideAnchor,slideSelectionMode:this.slideSelectionMode}; }
  restoreContext(context?: EditorContext) {
    if(context&&this.deck?.slides.some(s=>s.id===context.activeId))this.activeId=context.activeId;
    else if(!this.deck?.slides.some(s=>s.id===this.activeId))this.activeId=this.deck?.slides[0].id||'';
    this.selectedSlides=context?.selectedSlides??[this.activeId];this.slideAnchor=context?.slideAnchor??this.activeId;this.slideSelectionMode=context?.slideSelectionMode??false;this.pruneSlideSelection();
    this.selectedGroup=context?.selectedGroup??'';this.individualSelection=context?.individualSelection??false;this.editingGroupId=context?.editingGroup??'';if(!this.editingGroup)this.editingGroupId='';
    this.selected=retainedSelection(context?.selected ?? [], this.slide);
    this.sourceMode=Boolean(context?.sourceMode);
    this.editingId='';this.hovered='';this.layerPickerId='';this.lastMerge='';this.lastMergeTime=0;
    this.rememberPosition();
  }
  async open(id: string, canOpen = () => true, justCreated?: Deck) {
    if (!canOpen()) return false;
    this.rememberPosition();
    const request = ++this.openSequence;
    this.openController?.abort();
    const controller = this.openController = new AbortController();
    if (this.deck) { await this.flush(); if (request !== this.openSequence || !canOpen()) return false; if (this.deck.revision > this.savedRevision) throw new Error('These changes have not been saved to the document library. Export a copy or retry saving.'); }
    const current = this.deck;
    // Disk transport and the local recovery read are independent. Recovery read
    // failures stay recoverable and never hide a failed document request.
    let mediaToken: string | null = null;
    const loaded = await Promise.all([
      justCreated?.id === id ? justCreated : workspaceDocumentRequest<Deck>(`/api/decks/${id}`, 'GET', undefined, fetch, {signal:controller.signal,documentRevision:true,onMediaToken:token=>mediaToken=token}),
      readDraft(id).then(value => ({value, failed: false}), () => ({value: undefined, failed: true})),
      import('./draft-resolution'),
      import('./workspace-position').catch(()=>undefined),
    ]).catch(error => { if (request === this.openSequence) throw error; });
    if (!loaded || request !== this.openSequence || !canOpen()) return false;
    if (this.deck?.id !== current?.id || this.deck?.revision !== current?.revision) throw new Error('The current document changed while opening another. Save your changes and try again.');
    const [d, draftRead, {resolveDraft},positions] = loaded;
    if(positions)this.positions=positions;
    let draft: ReturnType<typeof resolveDraft> = {}, draftError = '';
    try { if (draftRead.failed) throw new Error('Recovery read failed'); draft = resolveDraft(draftRead.value, d); } catch { draftError = 'Could not read the browser recovery draft. The saved document is open. Try reopening it or export a copy before leaving.'; }
    this.deck = adoptDeckRevision(draft.restore ?? d); this.recoveries = draft.conflicts ?? []; this.recoveryIndex = 0;
    this.savedMediaBase = mediaToken ? {deck: adoptDeckRevision(d), token: mediaToken} : undefined;
    const position=this.positions?.readWorkspacePosition(this.deck.id);
    this.savedRevision = d.revision; this.activeId = this.positions?.workspaceSlideId(this.deck.slides,position)??this.deck.slides[0].id;
    this.selectedSlides=[this.activeId];this.slideAnchor=this.activeId;this.slideSelectionMode=false;
    this.selected = []; this.selectedGroup=''; this.individualSelection=false; this.editingGroupId=''; this.hovered = ''; this.editingId = ''; this.past = []; this.future = []; this.pending = null; this.pendingId = ''; this.error = ''; this.notice = draftError; this.saveState = savedDocumentLabel;
    try{const modes=JSON.parse(localStorage.getItem('deck-studio-view-modes')||'{}');this.sourceMode=position?.sourceMode??(typeof modes?.[this.deck!.id]==='boolean'?modes[this.deck!.id]:Boolean(this.slide?.source?.render));}catch{this.sourceMode=position?.sourceMode??Boolean(this.slide?.source?.render);}
    this.pastContext=[];this.futureContext=[];this.futureBeforeContext=[];this.additiveSelection=false;this.layerPickerId='';this.lastMerge='';this.lastMergeTime=0;
    this.saveFailed = false;
    this.saveConflict = false;
    if (draftError) this.notify(draftError, 'warning');
    if (draft.restore) { this.notify('Recovered unsaved changes from this browser'); this.scheduleSave(); }
    this.rememberPosition();
    const opened = this.deck;
    if (opened.slides.some(s => s.elements.some(e => e.type === 'text' && e.textSizing !== 'fixed'))) {
      void import('./text-layout-fonts').then(async ({prepareTextSizing}) => {
        const measured = await prepareTextSizing(opened, () => this.deck === opened);
        if (this.deck !== opened) return;
        this.deck = validateDeckRevision(opened, measured);
        // Repaint even when measurement agrees with the saved revision.
        preparedFontEpoch++;
      }).catch(() => { /* Keep the document usable with the current font fallback. */ });
    }
    return true;
  }
  async create(d: Deck) {
    const request = ++this.openSequence;
    this.openController?.abort();
    await this.flush();
    if (request !== this.openSequence) throw new Error('The document selection changed. Try creating the document again.');
    if (this.deck && this.deck.revision > this.savedRevision) throw new Error('Export the current recovery draft before continuing.');
    const current = this.deck;
    await (await import('./background-document-save')).createDocumentInBackground('/api/decks',d,true);
    if (request !== this.openSequence || this.deck?.id !== current?.id || this.deck?.revision !== current?.revision || !await this.open(d.id)) throw new Error('The document was created in the library. Open it there when you are ready to switch.');
  }
  replace(next: Deck, recordHistory = true) {
    if (!this.deck) return;
    next = adoptDeckRevision({...next,id:this.deck.id,revision:this.deck.revision+1,updatedAt:new Date().toISOString()});
    if(recordHistory){this.past = [...this.past.slice(-49), this.operationDocument()]; this.future = [];
    this.pastContext=[...this.pastContext.slice(-49),this.context()];this.futureContext=[];this.futureBeforeContext=[];}
    this.lastMerge='';this.lastMergeTime=0;
    this.deck = next; this.pruneSlideSelection(); this.rememberPosition();this.scheduleSave();
  }
  chooseSlide(id: string, preserveSlideSelection = false) {
    if(!this.deck?.slides.some(slide=>slide.id===id))return;
    this.activeId = id; this.selected = []; this.selectedGroup=''; this.individualSelection=false;this.editingGroupId=''; this.hovered = ''; this.editingId = ''; this.additiveSelection=false;this.layerPickerId='';
    if(!preserveSlideSelection){this.selectedSlides=[id];this.slideAnchor=id;this.slideSelectionMode=false;}
  }
  selectSlide(id:string, intent:SlideSelectionIntent & {focusOnly?:boolean}={}) {
    if(!this.deck?.slides.some(slide=>slide.id===id))return;
    if(!intent.focusOnly){
      const next=selectSlideRange(this.deck.slides.map(slide=>slide.id),{ids:this.selectedSlides,anchor:this.slideAnchor||this.activeId},id,{...intent,toggle:intent.toggle||this.slideSelectionMode&&!intent.range});
      this.selectedSlides=next.ids;this.slideAnchor=next.anchor;
    }
    this.chooseSlide(id,true);
  }
  selectAllSlides(){if(!this.deck)return;this.selectedSlides=this.deck.slides.map(slide=>slide.id);this.slideAnchor=this.slideAnchor||this.activeId;}
  duplicateSlides(ids:readonly string[]=this.selectedSlides,drop?:{target:string;after:boolean;revision:number}):string[] {
    if(!this.deck)return [];
    try{
      const order=selectedSlideOrder(this.deck.slides.map(slide=>slide.id),ids);if(!order.length)return [];
      if(this.deck.slides.length+order.length>500)throw new Error('A document can contain up to 500 slides.');
      const originals=new Map(this.deck.slides.map(slide=>[slide.id,slide])),copies=order.map(id=>({...clone(originals.get(id)!),id:uid('slide')}));
      const index=drop?this.deck.slides.findIndex(s=>s.id===drop.target):-1;
      if(drop&&(index<0||drop.revision!==this.deck.revision))return [];
      const anchor=drop?this.deck.slides[index+(drop.after?0:-1)]?.id:order.at(-1);
      let afterId=anchor;
      const ops:Operation[]=copies.map(slide=>{const op:Operation={op:'add_slide',slide,afterId};afterId=slide.id;return op;});
      // add_slide without an anchor appends. Put a leading drop first in the same transaction.
      if(!anchor)ops.push({op:'reorder_slides',ids:[...copies,...this.deck.slides].map(s=>s.id)});
      const revision=this.deck.revision,sourceMode=this.preferredSourceMode;this.commit(ops);if(this.deck.revision===revision)return [];
      this.chooseSlide(copies[0].id,true);this.selectedSlides=copies.map(slide=>slide.id);this.slideAnchor=copies[0].id;this.sourceMode=sourceMode;
      this.notify(`${copies.length===1?'Slide':`${copies.length} slides`} duplicated · Undo available`);return this.selectedSlides;
    }catch(error){this.error=(error as Error).message;return [];}
  }
  deleteSlides(ids:readonly string[]=this.selectedSlides):boolean {
    if(!this.deck)return false;
    try{
      const order=this.deck.slides.map(slide=>slide.id),selected=selectedSlideOrder(order,ids);if(!selected.length)return false;
      if(selected.length===order.length){this.notify('Keep at least one slide. Deselect a slide before deleting.','warning');return false;}
      const removed=new Set(selected),active=order.indexOf(this.activeId),remaining=order.filter(id=>!removed.has(id));
      const next=removed.has(this.activeId)?order.slice(Math.max(0,active)).find(id=>!removed.has(id))??remaining.at(-1)!:this.activeId;
      const revision=this.deck.revision,sourceMode=this.preferredSourceMode;this.commit(selected.map(slideId=>({op:'delete_slide',slideId})));if(this.deck.revision===revision)return false;
      this.chooseSlide(next,true);this.selectedSlides=[next];this.slideAnchor=next;this.sourceMode=sourceMode;
      this.notify(`${selected.length===1?'Slide':`${selected.length} slides`} deleted · Undo available`);return true;
    }catch(error){this.error=(error as Error).message;return false;}
  }
  moveSlides(ids:readonly string[],direction:SlideMove):boolean {
    if(!this.deck)return false;
    try{return this.commitSlideOrder(moveSelectedSlides(this.deck.slides.map(slide=>slide.id),ids,direction));}
    catch(error){this.error=(error as Error).message;return false;}
  }
  dropSlides(ids:readonly string[],target:string,after=false,revision=this.deck?.revision):boolean {
    if(!this.deck)return false;
    try{return this.commitSlideOrder(reorderSelectedSlides(this.deck.slides.map(slide=>slide.id),ids,target,after),revision);}
    catch(error){this.error=(error as Error).message;return false;}
  }
  private commitSlideOrder(ids:string[],revision=this.deck?.revision):boolean {
    if(!this.deck||ids.every((id,index)=>id===this.deck!.slides[index].id))return false;
    const before=this.deck.revision;this.commit([{op:'reorder_slides',ids}],'','manual',revision);if(this.deck.revision===before)return false;
    this.notify('Slides moved · Undo available');return true;
  }
  setSlidesHidden(ids:readonly string[],hidden:boolean):number {
    if(!this.deck)return 0;
    try{const operations=slideVisibilityOperations(this.deck,ids,hidden),revision=this.deck.revision;this.commit(operations);return this.deck.revision!==revision?operations.length:0;}
    catch(error){this.error=(error as Error).message;return 0;}
  }
  beginSlideSelection(){this.slideSelectionMode=true;if(!this.selectedSlides.length)this.selectedSlides=[this.activeId];}
  endSlideSelection(){this.slideSelectionMode=false;this.selectedSlides=this.activeId?[this.activeId]:[];this.slideAnchor=this.activeId;}
  private pruneSlideSelection(){
    const order=this.deck?.slides.map(slide=>slide.id)??[];
    this.selectedSlides=orderedSlideSelection(order,this.selectedSlides);
    if(!this.selectedSlides.length&&!this.slideSelectionMode&&order.includes(this.activeId))this.selectedSlides=[this.activeId];
    if(!order.includes(this.slideAnchor))this.slideAnchor=this.activeId;
  }
  choose(id: string, multiple = false, individual = false) {
    if(!this.slide)return;
    void import('./group-commands').catch(()=>{});
    const slide=this.slide,tree=this.containerTree!,group=tree.groupById.get(id),parent=group?.parent??tree.elements.get(id)?.group;
    if(individual)this.editingGroupId=parent??'';
    else if(this.editingGroup&&id!==this.editingGroup&&!tree.ancestors(id).includes(this.editingGroup))this.editingGroupId='';
    const target=selectionTarget(slide,id,this.editingGroup,individual,tree),unit=treeSelection(slide,target,true,tree);
    this.individualSelection=individual;
    if(!multiple)this.selected=unit;
    else if(unit.every(id=>this.selectedIds.has(id))){
      const remove=new Set(unit);
      this.selected=this.selected.filter(id=>!remove.has(id));
    }else this.selected=[...new Set([...this.selected,...unit])];
    this.selectedGroup=!multiple&&tree.groupById.has(target)?target:'';
  }
  chooseGroup(id:string,multiple=false){this.choose(id,multiple);}
  enterGroup(id=this.selectedContainer):boolean {
    if(!this.slide||!id||!slideGroups(this.slide).some(g=>g.id===id))return false;
    this.editingGroupId=id;this.selected=[];this.selectedGroup='';this.individualSelection=false;this.hovered='';this.editingId='';this.additiveSelection=false;return true;
  }
  drillInto(id:string):boolean {
    const container=this.selectedContainer;
    if(container&&container!==this.editingGroup){this.enterGroup(container);this.choose(id);return true;}
    return false;
  }
  exitGroup(all=false):boolean {
    if(!this.slide||!this.editingGroup)return false;
    const id=this.editingGroup,chain=ancestorIds(this.slide,id),target=all?chain.at(-1)??id:id;
    this.editingGroupId=all?'':chain[0]??'';this.selected=treeSelection(this.slide,target,true);this.selectedGroup=target;this.individualSelection=false;this.editingId='';this.hovered='';this.additiveSelection=false;return true;
  }
  selectParent():boolean {
    if(!this.slide)return false;
    if(this.editingGroup)return this.exitGroup();
    const tree=this.containerTree!,roots=selectionRoots(this.slide,this.selected,this.selectionScope,tree),parents=roots.map(id=>tree.ancestors(id)[0]);
    const parent=parents[0];if(!parent||!parents.every(id=>id===parent))return false;
    this.chooseGroup(parent);return true;
  }
  selectAll(){if(!this.slide)return;const scope=this.editingGroup;this.selected=(scope?descendants(this.slide,scope):this.slide.elements).filter(e=>!e.hidden&&!e.designPattern).map(e=>e.id);this.selectedGroup='';this.individualSelection=false;}

  commit(operations: Operation[], mergeKey = '', actor: 'manual' | 'ai' = 'manual', revision?: number) {
    if (!this.deck || !operations.length) return;
    try {
      // Transactions never mutate their input. Keep that revision for undo;
      // exports/clipboard still receive independently mutable snapshots.
      const before = this.operationDocument();
      const after = applyImmutableOperations(before, operations, revision ?? before.revision, actor);
      const merge = actor === 'manual' && this.propertyGesture ? this.propertyGesture : mergeKey;
      const scopeKey=merge?`${this.activeId}:${this.selected.join(',')}:${merge}`:'';
      if (!(scopeKey && this.lastMerge === scopeKey && (this.propertyGesture === merge || Date.now() - this.lastMergeTime < 700))) {
        this.past = [...this.past.slice(-49), before];this.pastContext=[...this.pastContext.slice(-49),this.context()];
      }
      this.lastMerge = scopeKey; this.lastMergeTime = Date.now();
      this.future = []; this.deck = after; if(operations.some(op=>!['rename_deck','register_local_font','register_online_font','reorder_slides'].includes(op.op)&&!(op.op==='update_slide'&&Object.keys(op.patch).every(key=>key==='hidden'))))this.sourceMode = false;
      this.futureContext=[];this.futureBeforeContext=[];
      if(this.editingGroupId&&!this.editingGroup)this.editingGroupId=ancestorIds(before.slides.find(s=>s.id===this.activeId)!,this.editingGroupId).find(id=>slideGroups(this.slide!).some(g=>g.id===id))??'';
      if (this.selected.length) this.selected = retainedSelection(this.selected, this.slide);
      if (!this.deck.slides.some(s => s.id === this.activeId)) this.activeId = this.deck.slides[0].id;
      this.pruneSlideSelection();
      if(operations.some(op=>['add_slide','delete_slide','reorder_slides'].includes(op.op)))this.rememberPosition();
      this.scheduleSave();
    } catch (e: any) { this.error = e.message; }
  }
  patch(patch: Partial<SlideElement>, merge = '') {
    const members=this.selectedContainer&&this.slide?descendants(this.slide,this.selectedContainer):this.selection;
    const slideId = this.slide?.id;
    if (!slideId) return;
    this.commit(members.filter(e => !e.locked || Object.keys(patch).every(k => k === 'locked')).map(e => ({op: 'update_element', slideId, elementId: e.id, patch})), merge);
  }
  async group(ungroup=false,wrap=false) {
    await this.containerCommand('group',ungroup,wrap);
  }
  async autoLayout() { await this.containerCommand('auto'); }
  async moveOutOfGroup(toSlide=false):Promise<boolean> {
    const ids=[...this.selected],scope=this.selectionScope,revision=this.deck?.revision,slideId=this.activeId,deckId=this.deck?.id;
    try{return (await import('./group-exit-command')).exitGroup(this,toSlide,ids,scope,revision,slideId,deckId);}catch(e:any){this.error=e.message||'Could not move the selection out of its group.';return false;}
  }
  private async containerCommand(action:'group'|'auto',ungroup=false,wrap=false) {
    if(!this.slide)return;
    await editorCommands.run(this.commandContext(),()=>this.commandContext(),async current=>{
      const {editContainer}=await import('./group-edit-command');
      if(this.commandContext()!==current)throw Error('The document changed. Try the command again.');
      editContainer(this,action,ungroup,wrap,this.activeId,this.selected.join(','));
      return this.commandContext();
    }).catch(e=>this.notify(e.message,'warning'));
  }
  commandContext(){return `${this.deck?.id}:${this.activeId}:${this.deck?.revision}:${this.editingGroup}:${this.selected.join(',')}:${this.sourceMode}:${this.editingId}:${this.selectedContainer}:${this.selectedSlides.join(',')}:${this.slideSelectionMode}`;}
  add(e: SlideElement, revision?: number) {
    const layout = this.slide && selectedLayout(this.slide, this.selected,this.editingGroup||this.selectedContainer);
    if(this.editingGroup)e={...e,group:this.editingGroup};
    if (layout && descendants(this.slide!,layout.id).filter(v=>!v.hidden).every(v=>this.selected.includes(v.id))) e={...e,group:layout.id};
    const ops:Operation[]=[{op:'add_element',slideId:this.slide!.id,element:e}];
    if(layout&&e.group===layout.id){
      const next={...layout,order:[...layout.order,e.id]},slide={...this.slide!,elements:[...this.slide!.elements,e],autoLayouts:this.slide!.autoLayouts!.map(l=>l.id===layout.id?next:l)};
      const reordered=dragLayoutMember(slide,[e.id],-e.w/2,-e.h/2,e.id);
      const moved=reordered?.find(op=>op.op==='set_group_layout');
      if(moved?.op==='set_group_layout'){
        const visible=moved.layout.order.filter(id=>!slide.elements.find(v=>v.id===id)?.hidden),anchor=visible[visible.indexOf(e.id)+1];
        const order=[...layout.order],at=anchor?order.indexOf(anchor):order.length;order.splice(at<0?order.length:at,0,e.id);
        ops.push({op:'set_group_layout',slideId:slide.id,layout:{...next,order}});
      }else ops.push({op:'set_group_layout',slideId:slide.id,layout:next});
    }
    this.commit(ops, '', 'manual', revision);
    if(this.slide?.elements.some(v=>v.id===e.id)){this.selected = [e.id];this.selectedGroup='';}
  }
  private copyMembers(selection=this.selected) {
    if(!this.slide)return[];
    const selected=new Set(selection);
    const tree=this.containerTree!;
    for(const id of selectionRoots(this.slide,selection,this.selectionScope,tree))if(tree.groupById.has(id))for(const e of tree.descendants(id))selected.add(e.id);
    return this.slide.elements.filter(e=>selected.has(e.id));
  }
  private duplicateObjects(source:SlideElement[],layouts:GroupLayout[],containers:SlideGroup[],offset:number|{x:number;y:number}=24,placement:'paste'|'duplicate'|'canvas'='paste',extra:Operation[]=[],detach=false) {
    if(!this.slide||!source.length)return;
    const complete=containers,targetParent=this.editingGroup||undefined,preserveParent=placement!=='paste';
    const ids=new Map([...source.map(e=>[e.id,uid()] as const),...complete.map(g=>[g.id,uid('group')] as const)]);
    const delta=typeof offset==='number'?{x:offset,y:offset}:offset;
    // Free placement must not reflow the original auto layout. Preserve nested
    // relationships inside the copy, including hidden children and layout frames.
    const parentOf=(id?:string)=>{
      if(id&&ids.has(id))return ids.get(id);
      if(placement==='canvas'&&id&&this.containerTree?.layouts.has(id))return undefined;
      return preserveParent?id:targetParent;
    };
    const es=source.map(e=>{
      const v={...(detach?detachClipboardStyles(e):e),id:ids.get(e.id)!,x:e.x+delta.x,y:e.y+delta.y,locked:false,group:parentOf(e.group)};
      if(!v.group)delete v.group;
      if((!preserveParent||!v.group)&&(!e.group||!ids.has(e.group)))delete v.layoutItem;
      return v;
    });
    const ops:Operation[]=[...extra];
    for(const g of complete){
      const parent=parentOf(g.parent);
      const group={...g,id:ids.get(g.id)!,parent};
      if((!preserveParent||!parent)&&(!g.parent||!ids.has(g.parent)))delete group.layoutItem;
      ops.push({op:'set_group',slideId:this.slide.id,group});
    }
    ops.push(...es.map(element=>({op:'add_element' as const,slideId:this.slide!.id,element})));
    for(const l of layouts)if(ids.has(l.id)&&l.order.every(id=>ids.has(id)))ops.push({op:'set_group_layout',slideId:this.slide.id,layout:{...l,id:ids.get(l.id)!,x:l.x+delta.x,y:l.y+delta.y,order:l.order.map(id=>ids.get(id)!)}});
    const revision=this.deck!.revision;this.commit(ops);if(this.deck!.revision===revision)return;
    const root=complete.find(g=>!g.parent||!ids.has(g.parent));
    const visible=es.filter(e=>!e.hidden);this.selected=(visible.length?visible:es).map(e=>e.id);this.selectedGroup=root?ids.get(root.id)!:'';
    if(placement==='canvas'&&this.editingGroup&&this.containerTree?.layouts.has(this.editingGroup))this.editingGroupId='';
    if(preserveParent&&complete.some(g=>g.id===this.editingGroup))this.editingGroupId=root?.parent??'';
    return es.map(e=>e.id);
  }
  private copiedContent(selection=this.selected) {
    const members=this.copyMembers(selection),copied=new Set(members.map(e=>e.id)),tree=this.containerTree;
    const roots=new Set(this.slide?selectionRoots(this.slide,selection,this.selectionScope,tree):[]);
    const groups=tree?tree.groups.filter(g=>(roots.has(g.id)||tree.ancestors(g.id).some(id=>roots.has(id)))&&tree.descendants(g.id).every(e=>copied.has(e.id))):[];
    const groupIds=new Set(groups.map(g=>g.id)),layouts=(this.slide?.autoLayouts??[]).filter(l=>groupIds.has(l.id));
    return {members,groups,layouts};
  }
  // Repeat only an uninterrupted series. A selection or revision change resets the offset.
  private lastDragCopy?:{selection:string[];revision:number;dx:number;dy:number};
  duplicateAt(ids:string[],dx:number,dy:number) {
    if(!this.slide||!ids.length||Math.abs(dx)+Math.abs(dy)<.001)return;
    const c=this.copiedContent(ids);
    if(c.members.some(e=>e.locked))return;
    if(this.duplicateObjects(c.members,c.layouts,c.groups,{x:dx,y:dy},'canvas')){
      this.lastDragCopy={selection:this.selected,revision:this.deck!.revision,dx,dy};
    }
  }
  duplicateSelection() {
    const last=this.lastDragCopy;
    if(last&&last.selection===this.selected&&last.revision===this.deck?.revision){
      this.duplicateAt(this.selected,last.dx,last.dy);
      return;
    }
    const c=this.copiedContent();
    this.duplicateObjects(c.members,c.layouts,c.groups,24,'duplicate');
  }
  copy(slideId?:string,announce=true) {
    if(!this.deck||!this.slide)return;
    const slide=slideId?this.deck.slides.find(s=>s.id===slideId):this.slide;if(!slide)return;
    const c=slideId?{members:slide.elements,groups:slideGroups(slide),layouts:slide.autoLayouts??[]}:this.copiedContent();
    if(!slideId&&!c.members.length)return;
    const content=clipboardContent(this.deck,slide,c,Boolean(slideId));this.acceptClipboard(content,true);
    if(announce)this.notify(slideId?'Slide copied':'Selected objects copied');return content;
  }
  acceptClipboard(content:ClipboardContent,reset=false){
    content=captureClipboardContent(content);if(reset||content!==this.clipboardContent)this.pastedCopies=[];
    this.clipboardContent=content;this.clipboard=content.members;this.clipboardGroups=content.groups;this.clipboardLayouts=content.layouts;
  }
  copySlides(ids:readonly string[]=this.selectedSlides,announce=true){
    if(!this.deck)return;
    const content=clipboardSlides(this.deck,ids);if(!content)return;this.acceptClipboard(content,true);
    if(announce)this.notify(`${content.slides!.length} slides copied`);return content;
  }
  get canCut(){const members=this.copyMembers();return members.length>0&&members.every(e=>!e.locked);}
  pasteContent(content:ClipboardContent,placement:PastePlacement={}) {
    if(!this.deck||!this.slide)return;
    this.acceptClipboard(content);
    if(content.kind==='objects'){this.paste(placement);return;}
    const prepared=clipboardFonts(content,this.deck),sources=prepared.content.kind==='slides'?prepared.content.slides!:[prepared.content.slide!];
    if(this.deck.slides.length+sources.length>500){this.notify('A document can contain up to 500 slides.','warning');return;}
    const slides=sources.map(source=>{
      const slide=clone(source);slide.id=uid('slide');
      if(content.deckId!==this.deck!.id){
        slide.elements=portableMembers(slide.elements,slide).map(detachClipboardStyles);delete slide.backgroundStyle;delete slide.template;slide.patternStyle='none';
        slide.pageElements={header:'',footer:'',date:'',pageNumbers:false,numberFormat:'number',startAt:1,hideOnCover:false,hideOnBreaks:false,divider:false};
      }
      return slide;
    });
    const selected=orderedSlideSelection(this.deck.slides.map(slide=>slide.id),this.selectedSlides);
    let afterId=selected.at(-1)??this.slide.id;
    const operations:Operation[]=slides.map(slide=>{const op:Operation={op:'add_slide',slide,afterId};afterId=slide.id;return op;});
    const revision=this.deck.revision,sourceMode=this.preferredSourceMode;this.commit([...prepared.operations,...operations]);
    if(this.deck.revision!==revision){this.chooseSlide(slides[0].id,true);this.selectedSlides=slides.map(slide=>slide.id);this.slideAnchor=slides[0].id;this.sourceMode=sourceMode;this.notify(`${slides.length===1?'Slide':`${slides.length} slides`} pasted · Undo available`);}
  }
  paste(placement:PastePlacement={}){
    if(!this.deck||!this.slide||!this.clipboard.length&&(!this.clipboardContent||this.clipboardContent.kind==='objects'))return;
    if(this.clipboardContent&&this.clipboardContent.kind!=='objects'){this.pasteContent(this.clipboardContent,placement);return;}
    const present=new Set(this.slide.elements.map(e=>e.id));
    const alive=this.pastedCopies.filter(p=>p.deckId===this.deck!.id&&p.slideId===this.slide!.id&&p.ids.every(id=>present.has(id)));
    this.pastedCopies=[...this.pastedCopies.filter(p=>p.deckId===this.deck!.id&&p.slideId!==this.slide!.id),...alive];
    const c=this.clipboardContent,prepared=c?clipboardFonts(c,this.deck):undefined;
    const originalHere=!c||c.deckId===this.deck.id&&c.slideId===this.slide.id&&this.clipboard.some(e=>present.has(e.id));
    const step=Math.max(originalHere?0:-1,...alive.map(p=>p.step))+1;
    const members=prepared?.content.members??this.clipboard;
    const offset=pasteOffset(members,this.clipboardLayouts,this.deck,step,placement);
    const ids=this.duplicateObjects(members,this.clipboardLayouts,this.clipboardGroups,offset,'paste',prepared?.operations,c?.deckId!==this.deck.id);
    if(ids?.length){if(!placement.inPlace&&!placement.point)this.pastedCopies.push({deckId:this.deck.id,slideId:this.slide.id,ids,step});this.notify('Objects pasted · Undo is available');}
  }
  reorderSelection(direction:StackDirection) { if(!this.slide)return;const ids=reorderedSelection(this.slide,this.selected,direction,this.selectionScope);if(ids.some((id,i)=>id!==this.slide!.elements[i].id))this.commit([{op:'reorder_elements',slideId:this.slide.id,ids}]); }
  async moveLayers(ids:string[],drop:LayerDrop,revision=this.deck?.revision,slideId=this.activeId,deckId=this.deck?.id):Promise<boolean> {
    try{return (await import('./layer-move-command')).moveLayers(this,ids,drop,revision,slideId,deckId);}catch(e:any){this.error=e.message||'Layer controls could not load. Try moving again.';return false;}
  }
  remove() {
    if(!this.slide)return;
    const {operations,blocked}=deleteSelection(this.slide,this.selected,this.selectionScope),revision=this.deck?.revision;
    this.commit(operations);
    if(blocked)this.notify(this.deck?.revision!==revision?'Unlocked objects deleted. Locked objects were kept.':'Unlock the selection before deleting.','warning');
  }
  private redoContext(before:Deck,context:EditorContext):EditorContext {
    const current=this.deck;
    if(!current||this.activeId===context.activeId||current.slides.length!==before.slides.length)return this.context();
    // Reordering preserves slide identity. Additions and removals preserve the
    // current context, even when a replacement keeps the page count unchanged.
    const originals=new Map(before.slides.map(s=>[s.id,s]));
    if(current.slides.some(s=>!originals.has(s.id)))return this.context();
    const slide=current.slides.find(s=>s.id===context.activeId),old=originals.get(context.activeId);
    if(!slide)return context;
    const originalIds = new Set(old?.elements.map(e => e.id));
    const added = slide.elements.filter(e => !e.hidden && !originalIds.has(e.id)).map(e => e.id);
    const selected = added.length ? added : retainedSelection(context.selected, slide);
    const group=added.length?slideGroups(slide).filter(g=>descendants(slide,g.id).filter(e=>!e.hidden).length===selected.length&&descendants(slide,g.id).filter(e=>!e.hidden).every(e=>selected.includes(e.id))).find(g=>!g.parent||!added.some(id=>ancestorIds(slide,id).includes(g.parent!)))?.id:context.selectedGroup;
    return {...context,selected,selectedGroup:group};
  }
  undo() {
    if (!this.deck || !this.past.length) return;
    const previousBase = this.past[this.past.length - 1], previous = {...previousBase};
    const context=this.pastContext.at(-1)??this.context();
    this.future = [...this.future, this.operationDocument()]; this.past = this.past.slice(0, -1);
    this.futureContext=[...this.futureContext,this.redoContext(previous,context)];this.futureBeforeContext=[...this.futureBeforeContext,context];this.pastContext=this.pastContext.slice(0,-1);
    previous.revision = this.deck.revision + 1; previous.updatedAt = new Date().toISOString(); this.deck = validateDeckRevision(previousBase,previous); this.restoreContext(context); this.scheduleSave();
  }
  redo() {
    if (!this.deck || !this.future.length) return;
    const nextBase = this.future[this.future.length - 1], next = {...nextBase};
    const context=this.futureContext.at(-1);
    this.past = [...this.past, this.operationDocument()]; this.future = this.future.slice(0, -1);
    this.pastContext=[...this.pastContext,this.futureBeforeContext.at(-1)??this.context()];this.futureBeforeContext=this.futureBeforeContext.slice(0,-1);this.futureContext=this.futureContext.slice(0,-1);
    next.revision = this.deck.revision + 1; next.updatedAt = new Date().toISOString(); this.deck = validateDeckRevision(nextBase,next); this.restoreContext(context); this.scheduleSave();
  }
  scheduleSave() {
    this.saveState = 'Saving…';
    void this.backup();
    clearTimeout(this.timer); this.timer = setTimeout(() => void this.flush(), 450);
  }
  async backup() {
    if (!this.deck) return;
    try { await saveImmutableDraft(draftRecord(this.operationDocument(), this.savedRevision, this.recoveries)); this.backupFailed = false; }
    catch {
      if (!this.backupFailed) this.notify('Browser backup unavailable. Retry saving or export a copy before closing this tab.', 'warning');
      this.backupFailed = true;
    }
  }
  async recoverAsCopy() {
    if (!this.recovery) return;
    const recovered = clone(this.recovery);
    recovered.id = uid('deck'); recovered.title += ' · Recovery draft'; recovered.revision = 0; recovered.updatedAt = new Date().toISOString();
    await this.create(recovered);
  }
  flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.flushPromise) return this.flushPromise;
    if (!this.deck || this.deck.revision <= this.savedRevision) return Promise.resolve();
    const pending = this.persistChanges(); this.flushPromise = pending;
    const clear = () => { if (this.flushPromise === pending) this.flushPromise = undefined; };
    void pending.then(clear, clear);
    return pending;
  }
  private async persistChanges(): Promise<void> {
    if (!this.deck || this.deck.revision <= this.savedRevision) return;
    this.saving = true;
    try {
      while (this.deck && this.deck.revision > this.savedRevision) {
        try {
          const baseRevision = this.savedRevision;
          const captured = this.deck;
          const d = validateDeckRevision(captured,await resolveDeckTextSizingAsync(captured));
          const receipt = await (await import('./background-document-save')).saveDocumentInBackground(`/api/decks/${d.id}`, {deck:d,expectedRevision:baseRevision}, this.savedMediaBase);
          this.savedMediaBase = receipt?.id === d.id && receipt.revision === d.revision && receipt.mediaToken ? {deck:d,token:receipt.mediaToken} : undefined;
          // The durable draft must agree with the fully measured disk revision.
          // Never replace edits made while measurement or transport was pending.
          if (this.deck.id === d.id && this.deck.revision === d.revision) this.deck = d;
          this.savedRevision = d.revision;
          this.saveState = this.deck.revision > d.revision ? 'Saving…' : savedDocumentLabel; this.error = ''; this.saveFailed = false; this.saveConflict = false;
          await this.backup();
        } catch (e: any) { this.error = e.message; this.saveFailed = true; this.saveConflict = e.status === 409; this.saveState = 'Not saved'; break; }
      }
    } finally { this.saving = false; }
  }
  async acceptProposal() {
    if (!this.pending || !this.deck) return;
    const revision = this.deck.revision;
    this.commit(this.pending.operations, '', 'ai', this.pending.baseRevision);
    if (this.deck.revision === revision) return;
    if (this.pendingId) this.proposalReceipts[this.pendingId] = {deckId:this.deck.id,pending:true};
    this.pending = null; this.pendingId = '';
    await this.flush();
  }
  async dismissProposal() {
    const proposal=this.pending;
    if (this.pendingId) await api(`/api/proposals/${this.pendingId}`, 'POST', {status:'dismissed'});
    if (this.pending===proposal) { this.pending = null; this.pendingId = ''; }
  }
}
export const editor = new Editor();
