<script lang="ts">
  import { onMount, tick } from 'svelte';
  import '../document-library.css';
  import { ArrowDownWideNarrow, Copy, Ellipsis, FileText, Plus, Search, Upload, X, ChevronDown, HardDrive } from '@lucide/svelte';
  import { Button, ActionMenu, SegmentedControl, EmptyState } from './ui';
  import BrandLockup from './BrandLockup.svelte';
  import LibraryPreview from './LibraryPreview.svelte';
  import FeedbackState from './FeedbackState.svelte';
  import Notice from './ui/Notice.svelte';
  import LibraryDocumentFiles from './LibraryDocumentFiles.svelte';
  import {LibraryPreviewQueue} from '../core/library-preview-queue';
  const previewQueue = new LibraryPreviewQueue();
  import { isBrowserEdition } from '../core/runtime';
  import { countLabel } from '../core/ui-copy';
  import { libraryDocuments, libraryDate, type LibraryDocument, type LibrarySort } from '../core/document-library-view';

  let { documents, loading=false, loadError='', onretry, currentId, busy='', onopen, onrename, onduplicate, onimport, oncreate }: {
    documents: LibraryDocument[];
    loading?: boolean;
    loadError?: string;
    onretry: () => Promise<void>;
    currentId?: string;
    busy?: string;
    onopen: (id: string) => void;
    onrename: (id: string, title: string) => void;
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

  // The summary request and the dialog load independently. If the user has
  // already moved beyond the heading, leave their focus where they put it.
  function focusSearch(input: HTMLInputElement) {
    const dialog = input.closest('dialog[open]');
    if (dialog && dialog.querySelector('.modal-head h2') === document.activeElement) {
      input.focus({preventScroll: true});
    }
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
        if (!event.repeat) onopen(visible[0].id);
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

<div class="document-library" bind:this={container}>
  <div class="doc-library-heading">
    <BrandLockup caption={isBrowserEdition ? 'Browser workspace' : 'Local workspace'} />
    {#if documents.length}<div class="doc-library-actions">
      <Button variant="secondary" aria-label="Import document" onclick={onimport}><Upload size={16} />Import</Button>
      <Button variant="primary" aria-label="New document" onclick={oncreate}><Plus size={16} /><span class="doc-library-full-label">New document</span><span class="doc-library-short-label">New</span></Button>
    </div>{/if}
  </div>

  {#if documents.length}
  <div class="doc-library-toolbar">
    <div class="doc-library-search">
      <Search size={16} aria-hidden="true" />
      <input bind:this={searchInput} use:focusSearch data-dialog-autofocus type="search"
        aria-label="Search documents" aria-describedby={searchHint} autocomplete="off"
        bind:value={query} onkeydown={searchKey} placeholder="Search documents" />
      <span id={searchHint} class="sr-only">Press Down to browse results or Enter to open a single match.</span>
      {#if query}<Button kind="icon" size="sm" aria-label="Clear search" onclick={clearSearch}><X size={14} /></Button>{/if}
      <span class="doc-library-count" role="status">{busy || (loading && !loadError ? 'Refreshing documents…' : '') || (query.trim() ? `${visible.length} of ${countLabel(documents.length, 'document')}` : countLabel(documents.length, 'document'))}</span>
    </div>
    <ActionMenu label={`Sort documents · ${sortLabel}`} items={sortOptions.map(({value, label}) => ({
      label, checked: sort === value, onselect: () => sort = value,
    }))}><ArrowDownWideNarrow size={16} aria-hidden="true" />{sortLabel}</ActionMenu>
    <SegmentedControl label="Document view" options={[{value:'grid', label:'Grid', ariaLabel:'Grid view'}, {value:'list', label:'List', ariaLabel:'List view'}]} bind:value={view} />
  </div>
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
        <div class="doc-library-file" data-deck-id={document.id} data-current={currentId === document.id} role="listitem" aria-posinset={index+1} aria-setsize={visible.length}>
          <button class="doc-library-open" tabindex={tabIndex} aria-current={currentId === document.id ? 'true' : undefined} title={document.title} onclick={() => onopen(document.id)}>
            <LibraryPreview {document} queue={previewQueue} />
            <span class="doc-library-info">
              <span class="doc-library-title"><span class="sr-only">Open document: </span>{document.title}</span>
              <span class="doc-library-meta"><span>{countLabel(document.count, 'slide')}{#if currentId === document.id}<span class="doc-library-current"> · Open</span>{/if}</span><time datetime={document.updatedAt} title={`Last edited ${new Date(document.updatedAt).toLocaleString('en-US')}`}>{libraryDate(document.updatedAt)}</time></span>
            </span>
          </button>
          <ActionMenu label={`Document actions: ${document.title}`} iconOnly items={[
            {label:'Rename', disabled:Boolean(busy), onselect:() => onrename(document.id, document.title)},
            {label:'Duplicate document', icon:Copy, disabled:Boolean(busy), onselect:() => onduplicate(document.id)},
          ]}><Ellipsis size={16} /></ActionMenu>
        </div>
      {/snippet}
    </LibraryDocumentFiles>
  {:else}
    {#if query.trim()}
      <EmptyState icon={Search} title="No matching documents" description="Try another title or clear your search."><Button variant="secondary" onclick={clearSearch}>Clear search</Button></EmptyState>
    {:else}
      <EmptyState icon={FileText} title="Create your first document" ><Button variant="primary" onclick={oncreate}><Plus size={16} />New document</Button><Button variant="secondary" onclick={onimport}><Upload size={16} />Import document</Button></EmptyState>
    {/if}
  {/if}

  <details class="doc-library-storage">
    <summary><HardDrive size={14} aria-hidden="true" />{isBrowserEdition ? 'Saved in this browser' : 'Saved locally'}<ChevronDown size={12} aria-hidden="true" /></summary>
    <p>{isBrowserEdition ? 'Export a Deck file before clearing site data or switching browsers.' : 'Recovery drafts are stored in this browser.'}</p>
  </details>
</div>
