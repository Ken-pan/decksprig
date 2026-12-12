<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import '../document-library.css';
  import { ArrowDownWideNarrow, Copy, Ellipsis, FileText, Plus, Search, Upload, X, ChevronDown, HardDrive, Eye, RefreshCw, Pencil } from '@lucide/svelte';
  import { Button, IconButton, ActionMenu, SegmentedControl, EmptyState, DialogFooter } from './ui';
  import BrandLockup from './BrandLockup.svelte';
  import {contextActions} from '../context-menu';
  import Dialog from './Dialog.svelte';
  import LibraryQuickLook from './LibraryQuickLook.svelte';
  import RenameDocument from './RenameDocument.svelte';
  import {explainLibraryOpenFailure} from '../core/library-inspection';
  import LibraryPreview from './LibraryPreview.svelte';
  import FeedbackState from './FeedbackState.svelte';
  import Notice from './ui/Notice.svelte';
  import LibraryDocumentFiles from './LibraryDocumentFiles.svelte';
  import {LibraryPreviewQueue} from '../core/library-preview-queue';
  const previewQueue = new LibraryPreviewQueue();
  import { isBrowserEdition } from '../core/runtime';
  import { countLabel } from '../core/ui-copy';
  import { libraryDocuments, libraryDate, repeatedLibraryTitles, type LibraryDocument, type LibrarySort } from '../core/document-library-view';

  let { documents, skipped=0, loading=false, loadError='', onretry, currentId, busy='', onopen, onduplicate, onimport, oncreate }: {
    documents: LibraryDocument[];
    skipped?:number;
    loading?: boolean;
    loadError?: string;
    onretry: () => Promise<void>;
    currentId?: string;
    busy?: string;
    onopen: (id:string,active:()=>boolean,slide?:string) => Promise<void>;
    onduplicate: (id: string) => void;
    onimport: () => void;
    oncreate: () => void;
  } = $props();
  let query = $state(''), view = $state('grid'), sort = $state<LibrarySort>('recent');
  let searchInput = $state<HTMLInputElement>();
  let files = $state<ReturnType<typeof LibraryDocumentFiles>>();
  const searchHint = $props.id();
  const visible = $derived(libraryDocuments(documents, query, sort));
  const sortOptions: {value: LibrarySort; label: string}[] = [
    {value: 'recent', label: 'Recently edited'},
    {value: 'oldest', label: 'Oldest first'},
    {value: 'title', label: 'Title'},
  ];
  const sortLabel = $derived(sortOptions.find(option => option.value === sort)!.label);
  let container: HTMLDivElement | undefined;

  let inspected = $state.raw<{items: LibraryDocument[]; start:number; control:'open'|'preview'}>();
  let renaming = $state.raw<LibraryDocument>();
  let opening = $state(''), attempt = 0;
  let failed = $state.raw<{file:LibraryDocument;slide?:string;reason:string}>();
  const repeated=$derived(repeatedLibraryTitles(documents));
  const blocked=$derived(Boolean(busy||opening));
  function describe(file:LibraryDocument){
    return file.title+(repeated(file)?', '+libraryDate(file.updatedAt,true):'');
  }

  async function restoreFile(id:string,control:'open'|'preview'|'menu'='open') {
    await tick();
    if(!container?.isConnected||!container.closest('dialog[open]')||renaming||inspected||failed)return;
    if(files&&visible.some(file=>file.id===id))await files.focusDocument(id,control);
    else searchInput?.focus();
  }
  function fileActions(file:LibraryDocument) {
    return [
      {label:'Rename',icon:Pencil,disabled:blocked,onselect:()=>{renaming=file;}},
      {label:'Duplicate document',icon:Copy,disabled:blocked,onselect:()=>onduplicate(file.id)},
    ];
  }
  function inspect(file:LibraryDocument,control:'open'|'preview') {
    if(blocked||loading)return;
    const start=visible.indexOf(file);
    if(start>=0)inspected={items:visible,start,control};
  }
  function closePreview(id:string){
    const control=inspected?.control;
    attempt++;opening='';inspected=undefined;
    void restoreFile(id,control);
  }
  function previewKey(event:KeyboardEvent,file:LibraryDocument) {
    if(event.key!==' '||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.isComposing)return;
    event.preventDefault();event.stopPropagation();
    if(!event.repeat)inspect(file,'open');
  }
  async function openFile(file:LibraryDocument,slide?:string) {
    if(blocked)return;
    const sequence=++attempt;
    opening=file.id;failed=undefined;
    const active=()=>sequence===attempt&&!!container?.isConnected&&!!container.closest('dialog[open]');
    try {await onopen(file.id,active,slide);}
    catch(error) {
      if(!active())return;
      const reason=await explainLibraryOpenFailure(file.id,error);
      if(active())failed={file,slide,reason};
    }
    finally {if(sequence===attempt)opening='';}
  }
  async function finishRename(saved=false) {
    if(!renaming)return;
    const id=renaming.id;
    renaming=undefined;
    if(saved)await onretry();
    await restoreFile(id,'menu');
  }
  function dismissFailure() {
    const id=failed?.file.id;
    failed=undefined;
    if(id&&!inspected)void restoreFile(id);
  }
  async function refreshAfterFailure() {
    const id=failed?.file.id;
    failed=undefined;inspected=undefined;
    await onretry();
    if(id)await restoreFile(id);
  }
  onDestroy(()=>{attempt++;});

  // The summary request and the dialog load independently. If the user has
  // already moved beyond the heading, leave their focus where they put it.
  function focusSearch(input: HTMLInputElement) {
    const dialog = input.closest('dialog[open]');
    if (dialog && dialog.querySelector('.modal-head h2') === document.activeElement) {
      input.focus({preventScroll: true});
    }
  }
  function pinToolbar(node:HTMLElement) {
    const body=node.closest<HTMLElement>('.modal-body')!;
    const observer=new ResizeObserver(()=>{
      // Short windows at a large text size still need room to browse files.
      const pin=node.offsetHeight<=body.clientHeight*.4;
      node.classList.toggle('is-sticky',pin);
      body.style.scrollPaddingTop=pin?(node.offsetHeight+8)+'px':'';
    });
    observer.observe(node);
    observer.observe(body);
    return {destroy(){observer.disconnect();body.style.scrollPaddingTop='';}};
  }
  function clearSearch() {
    query = '';
    searchInput?.focus();
  }
  function searchKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'Escape' && query) {
      event.preventDefault();
      clearSearch();
    } else if (visible.length && (event.key === 'ArrowDown' || event.key === 'Enter')) {
      event.preventDefault();
      if (event.key === 'Enter' && query.trim() && visible.length === 1 && !loading && !busy) {
        if (!event.repeat) void openFile(visible[0]);
      } else void files?.focusFirst();
    }
  }
  onMount(() => {
    const dialog = container?.closest('dialog');
    function find(event: KeyboardEvent) {
      if (!searchInput || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
          event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'f' ||
          !(event.target instanceof Element) || event.target.closest('dialog') !== dialog ||
          event.target.closest('[popover]:popover-open')) return;
      event.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
    dialog?.addEventListener('keydown', find);
    return () => dialog?.removeEventListener('keydown', find);
  });
  async function retry(event: MouseEvent) {
    const trigger = event.currentTarget as HTMLButtonElement;
    await onretry(); await tick();
    const focused = document.activeElement;
    const dialog = container?.closest<HTMLDialogElement>('dialog[open]');
    if (container && dialog && !dialog.inert && !trigger.isConnected &&
      (focused === document.body || dialog.contains(focused) && focused?.matches('.modal-head [tabindex="-1"]'))) {
      (searchInput ?? container.querySelector<HTMLElement>('.ui-empty-actions button'))?.focus({preventScroll: true});
    }
  }
</script>

<div class="document-library" bind:this={container} data-modal-tabs>
  <div class="doc-library-heading">
    <BrandLockup caption={isBrowserEdition ? 'Browser workspace' : 'Local workspace'} />
    {#if documents.length || skipped}<div class="doc-library-actions">
      <Button variant="secondary" aria-label="Import document" onclick={onimport}><Upload size={16} />Import</Button>
      <Button variant="primary" aria-label="New document" onclick={oncreate}><Plus size={16} /><span class="doc-library-full-label">New document</span><span class="doc-library-short-label">New</span></Button>
    </div>{/if}
  </div>

  {#if documents.length}
  <div class="doc-library-toolbar" use:pinToolbar>
    <div class="doc-library-search">
      <Search size={16} aria-hidden="true" />
      <input bind:this={searchInput} use:focusSearch data-dialog-autofocus type="search"
        aria-label="Search documents" aria-describedby={searchHint} autocomplete="off"
        bind:value={query} onkeydown={searchKey} placeholder="Search documents" />
      <span id={searchHint} class="sr-only">Press Down to browse results or Enter to open a single match.</span>
      {#if query}<Button kind="icon" size="sm" aria-label="Clear search" onclick={clearSearch}><X size={14} /></Button>{/if}
      <span class="doc-library-count" role="status">{busy || (opening?'Opening…':'') || (loading && !loadError ? 'Refreshing documents…' : '') || (query.trim() ? `${visible.length} of ${countLabel(documents.length, 'document')}` : countLabel(documents.length, 'document'))}</span>
    </div>
    <IconButton label="Refresh documents" title="Refresh documents" disabled={blocked||loading} onclick={retry}><RefreshCw size={16}/></IconButton>
    <ActionMenu label={`Sort documents · ${sortLabel}`} items={sortOptions.map(({value, label}) => ({
      label, checked: sort === value, onselect: () => sort = value,
    }))}><ArrowDownWideNarrow size={16} aria-hidden="true" />{sortLabel}</ActionMenu>
    <SegmentedControl label="Document view" options={[{value:'grid', label:'Grid', ariaLabel:'Grid view'}, {value:'list', label:'List', ariaLabel:'List view'}]} bind:value={view} />
  </div>
  {/if}

  {#if skipped && !loadError}
    <Notice tone="warning" title={countLabel(skipped,'document')+' could not be listed'} message="Check your local files or restore a backup, then refresh the library.">
      {#snippet actions()}<Button variant="secondary" busy={loading} disabled={blocked} onclick={retry}>Refresh library</Button>{/snippet}
    </Notice>
  {/if}
  {#if loadError && documents.length}
    <Notice tone="error" title="Could not refresh documents" message={loadError}>
      {#snippet actions()}<Button variant="secondary" busy={loading} onclick={retry}>Try again</Button>{/snippet}
    </Notice>
  {/if}

  {#if !documents.length && loadError}
    <FeedbackState state="error" title="Could not load documents" description={loadError}>
      <Button variant="secondary" busy={loading} onclick={retry}>Try again</Button>
    </FeedbackState>
  {:else if !documents.length && loading}
    <FeedbackState state="loading" title="Loading documents…"/>
  {:else if visible.length}
    <LibraryDocumentFiles bind:this={files} documents={visible} {view} onsearch={() => searchInput?.focus()}>
      {#snippet card(document:LibraryDocument,index:number,tabIndex:number)}
        <div class="doc-library-file" data-deck-id={document.id}
          use:contextActions={()=>({label:document.title,items:[
            {label:'Open document',icon:FileText,disabled:blocked,onselect:()=>openFile(document)},
            {label:'Preview document',icon:Eye,disabled:blocked||loading,shortcut:'Space',onselect:()=>inspect(document,'open')},
            ...fileActions(document)
          ]})} data-current={currentId === document.id} role="listitem" aria-posinset={index+1} aria-setsize={visible.length}>
          <button class="doc-library-open" tabindex={tabIndex} aria-current={currentId === document.id ? 'true' : undefined} title={document.title} aria-keyshortcuts="Space" aria-busy={opening===document.id} aria-disabled={blocked}
            onkeydown={event=>previewKey(event,document)} onclick={() => openFile(document)}>
            <LibraryPreview {document} queue={previewQueue} />
            <span class="doc-library-info">
              <span class="doc-library-title"><span class="sr-only">Open document: </span>{document.title}</span>
              <span class="doc-library-meta"><span>{countLabel(document.count, 'slide')}{#if currentId === document.id}<span class="doc-library-current"> · Open</span>{/if}</span><time datetime={document.updatedAt} title={`Last edited ${new Date(document.updatedAt).toLocaleString('en-US')}`}>{libraryDate(document.updatedAt,repeated(document))}</time></span>
            </span>
          </button>
          <IconButton class="doc-library-inspect" tabindex={tabIndex} label={'Preview document: '+describe(document)} title="Preview document (Space)" disabled={blocked||loading} onclick={()=>inspect(document,'preview')}><Eye size={16}/></IconButton>
          <ActionMenu label={`Document actions: ${describe(document)}`} iconOnly items={fileActions(document)}><Ellipsis size={16} /></ActionMenu>
        </div>
      {/snippet}
    </LibraryDocumentFiles>
  {:else if documents.length || !skipped}
    {#if query.trim()}
      <EmptyState icon={Search} title="No matching documents" description="Try another title or clear your search."><Button variant="secondary" onclick={clearSearch}>Clear search</Button></EmptyState>
    {:else}
      <EmptyState icon={FileText} title="Create your first document" ><Button variant="primary" onclick={oncreate}><Plus size={16} />New document</Button><Button variant="secondary" onclick={onimport}><Upload size={16} />Import document</Button></EmptyState>
    {/if}
  {/if}

  <div class="doc-library-bottom">
  <details class="doc-library-storage">
    <summary><HardDrive size={14} aria-hidden="true" />{isBrowserEdition ? 'Saved in this browser' : 'Saved locally'}<ChevronDown size={12} aria-hidden="true" /></summary>
    <p>{isBrowserEdition ? 'Export a Deck file before clearing site data or switching browsers.' : 'Recovery drafts are stored in this browser.'}</p>
  </details>
  {#if visible.length}
    <div class="doc-library-keys" aria-hidden="true"><kbd>Space</kbd> Preview <kbd>Enter</kbd> Open</div>
  {/if}
  </div>
</div>

{#if inspected}
  <LibraryQuickLook documents={inspected.items} start={inspected.start} onclose={closePreview} onopen={openFile} opening={!!opening}/>
{/if}
{#if renaming}
  <RenameDocument target={renaming} onclose={()=>finishRename()} onsaved={()=>finishRename(true)}/>
{/if}
{#if failed}
  <Dialog title="Could not open document" onclose={dismissFailure}>
    <div data-modal-tabs><Notice title={failed.file.title} message={failed.reason} tone="error" /></div>
    {#snippet footer()}
      <DialogFooter>
        {#snippet actions()}
          <Button variant="secondary" onclick={dismissFailure}>{inspected?'Back to preview':'Back to library'}</Button>
          <Button onclick={refreshAfterFailure}>Refresh library</Button>
          <Button variant="primary" onclick={()=>failed&&openFile(failed.file,failed.slide)}>Try again</Button>
        {/snippet}
      </DialogFooter>
    {/snippet}
  </Dialog>
{/if}
