<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import { Upload } from '@lucide/svelte';
  import { Button } from './ui';
  import Notice from './ui/Notice.svelte';
  import { editor } from '../core/editor.svelte';
  import { countLabel } from '../core/ui-copy';
  import { nativeMotionLinkedSource, reviewNativeMotionImport, applyNativeMotionReview, inflateNativeMotionCanvas, type NativeMotionReview } from '../core/native-deck-motion-import';
  import { nativeDeckBlobSource, readNativeDeckCanvas, type NativeDeckMotionCapture } from '../core/native-deck-motion';
  import { uiDisclosure } from '../ui-motion';

  let {active = true}: {active?: boolean} = $props();
  let root = $state<HTMLElement>(), fileInput = $state<HTMLInputElement>(), fileControls = $state<HTMLDivElement>(), reviewBody = $state<HTMLElement>();
  let fileName = $state(''), selectedSource = $state(''), confirmed = $state(false);
  let capture = $state.raw<NativeDeckMotionCapture>(), review = $state.raw<NativeMotionReview>();
  let working = $state(false), readError = $state(''), error = $state(''), phase = $state(''), appliedRevision = $state<number>();
  let version = 0, request: AbortController | undefined, documentId = '';

  const source = $derived(editor.deck && nativeMotionLinkedSource(editor.deck));
  const applied = $derived(Boolean(review && appliedRevision === editor.deck?.revision));
  const stale = $derived(Boolean(review && !applied && (review.documentId !== editor.deck?.id || review.baseRevision !== editor.deck?.revision)));
  const editBlocked = $derived(Boolean(editor.pending || editor.editingId || editor.croppingId));

  function cancelRead() {
    if (!request) return;
    version++;
    request.abort();
    request = undefined;
    fileName = phase = '';
    working = false;
  }
  $effect(() => { if (!active) untrack(cancelRead); });
  $effect(() => {
    const id = editor.deck?.id ?? '';
    if (id === documentId) return;
    untrack(() => {
      documentId = id;
      cancelRead();
      fileName = selectedSource = phase = readError = error = '';
      confirmed = false;
      capture = review = undefined;
      appliedRevision = undefined;
    });
  });
  onDestroy(() => { version++; request?.abort(); });

  function changeSource() {
    confirmed = false;
    review = undefined;
    appliedRevision = undefined;
    error = '';
  }
  function canRead() {
    return active && root?.isConnected && !root.closest('[inert]');
  }
  async function choose(event: Event) {
    const input = event.currentTarget as HTMLInputElement, file = input.files?.[0];
    input.value = '';
    if (!file || !editor.deck || !canRead()) return;
    request?.abort();
    const generation = ++version, id = editor.deck.id, controller = new AbortController();
    request = controller;
    working = true;
    fileName = file.name;
    capture = review = undefined;
    confirmed = false;
    appliedRevision = undefined;
    readError = error = '';
    phase = 'Reading motion from the backup…';
    const ownsRead = () => generation === version && editor.deck?.id === id && canRead();
    try {
      if (!/\.deck$/i.test(file.name)) throw new Error('Choose a native Figma .deck backup.');
      const canvas = await readNativeDeckCanvas(nativeDeckBlobSource(file), inflateNativeMotionCanvas);
      if (!ownsRead()) return;
      const body = new Uint8Array(canvas.length);
      body.set(canvas);
      const response = await fetch('/api/figma-native-motion/canvas', {
        method: 'POST',
        headers: {'Content-Type': 'application/octet-stream', 'X-Native-Deck-Archive-Bytes': String(file.size)},
        body: body.buffer,
        signal: controller.signal,
      });
      const value = await response.json().catch(() => null);
      if (!response.ok || !value) throw new Error(value?.error || 'The native motion could not be read. Try this backup again.');
      if (!ownsRead()) return;
      capture = value;
      phase = 'Motion data is ready. Confirm the linked file before reviewing.';
    } catch (failure) {
      if (ownsRead()) {
        readError = failure instanceof Error ? failure.message : 'The backup could not be read. Choose the backup again.';
        phase = '';
      }
    } finally {
      if (generation === version) {
        if (!ownsRead()) phase = fileName = '';
        request = undefined;
        working = false;
        await tick();
        if (generation === version && canRead() && fileControls?.contains(document.activeElement)) fileControls.scrollIntoView({block:'nearest'});
      }
    }
  }
  async function focusReview(origin: Element | null) {
    await tick();
    if (canRead() && (document.activeElement === origin || document.activeElement === document.body)) reviewBody?.focus();
  }
  function inspect() {
    if (!capture || !editor.deck || !canRead()) return;
    const origin = document.activeElement;
    error = phase = '';
    appliedRevision = undefined;
    try {
      review = reviewNativeMotionImport(editor.operationDocument(), capture, {linkedFileKey: selectedSource, archiveSourceConfirmed: confirmed});
      void focusReview(origin);
    } catch (failure) { error = (failure as Error).message; }
  }
  function apply() {
    if (!review || !canRead()) return;
    const origin = document.activeElement;
    error = '';
    try {
      const result = applyNativeMotionReview(editor, review, {linkedFileKey: selectedSource, archiveSourceConfirmed: confirmed});
      appliedRevision = result.revision;
      void focusReview(origin);
    } catch (failure) { error = (failure as Error).message; }
  }
</script>

<section class="native-motion-import" bind:this={root} aria-label="Import motion from a Figma backup">
  {#if !source}
    <p>Open a document imported from Figma before adding motion from its native backup.</p>
  {:else}
    <label class="field-label">Linked Figma file
      <select class="ui-property-input" aria-label="Linked Figma file for motion import" bind:value={selectedSource} onchange={changeSource} disabled={working}>
        <option value="">Choose the linked file</option>
        <option value={source.fileKey}>{editor.deck?.title} · {source.fileKey}</option>
      </select>
    </label>
    <a href={source.url} target="_blank" rel="noopener noreferrer">Open linked Figma file</a>
    <div class="backup-controls" bind:this={fileControls}>
      <div class="backup-file">
        <input bind:this={fileInput} aria-label="Native Figma backup" type="file" accept=".deck" onchange={choose} hidden />
        <Button variant="secondary" busy={working} onclick={()=>fileInput?.click()}>{#if !working}<Upload size={16}/>{/if}Choose backup</Button>
        {#if fileName}<p class="file-name">{fileName}</p>{/if}
      </div>
      {#if phase}<p class="import-status" role="status">{phase}</p>{/if}
      {#if readError}<Notice tone="error" title="Motion import needs attention" message={readError}/>{/if}
    </div>
    <p class="import-hint">The local app reads the canvas section only. The backup and its image files stay on your computer.</p>
    <label class="source-confirm ui-property-check">
      <input type="checkbox" bind:checked={confirmed} disabled={working || !capture || !selectedSource} onchange={()=>{review=undefined;appliedRevision=undefined;}}/>
      <span>I confirm this backup belongs to the linked Figma file selected above</span>
    </label>
    <p class="import-hint">Figma backups lack a verified file identity. Decksprig imports supported cues into this document.</p>
    <Button variant="secondary" disabled={working || !capture || !confirmed || selectedSource !== source.fileKey} onclick={inspect}>{review?'Review again':'Review motion'}</Button>
    {#if error}<Notice tone="error" title="Motion review needs attention" message={error}/>{/if}
    {#if review}
      {@const slideCount=new Set(review.operations.filter(op=>'slideId' in op).map(op=>'slideId' in op?op.slideId:'')).size}
      <!-- This region receives focus after review and application. -->
      <section class="motion-review" aria-label="Native motion review" bind:this={reviewBody} tabindex="-1">
        {#if applied}
          <p role="status">Applied {countLabel(review.operations.length,'motion change')} across {countLabel(slideCount,'slide')}. Undo is available.</p>
        {:else}
          <p>{countLabel(review.operations.length,'motion change')} ready across {countLabel(slideCount,'slide')}</p>
        {/if}
        <ul>{#each review.slides.filter(slide=>slide.changes || slide.matchingObjects || slide.blocked).slice(0,8) as slide}
          <li><strong>{slide.label}</strong><span>{countLabel(slide.matchingObjects,'matching object')} · {slide.blocked?'Needs review':slide.changes?countLabel(slide.changes,'change'):'Unchanged'}</span></li>
        {/each}</ul>
        {#if review.issues.length}<details use:uiDisclosure><summary>Unsupported or unmatched items ({review.issues.length})</summary>{#each review.issues as issue}<p>{#if issue.slideId}<strong>{review.slides.find(s=>s.id===issue.slideId)?.label??'Source slide'}: </strong>{/if}{issue.message}</p>{/each}</details>{/if}
        {#if !review.operations.length}<p>No supported motion changes are ready. Existing motion is unchanged.</p>{/if}
        {#if stale}<p class="import-status" role="status">The document changed. Review this backup again before applying motion.</p>{/if}
        {#if editBlocked}<p>Finish the current edit or proposal before applying motion.</p>{/if}
        {#if !applied}<Button variant="primary" disabled={working || !review.operations.length || !confirmed || selectedSource !== source.fileKey || stale || editBlocked} onclick={apply}>Apply motion</Button>{/if}
      </section>
    {/if}
  {/if}
</section>

<style>
  .native-motion-import, .motion-review { display:flex; flex-direction:column; gap:12px; min-width:0; }
  .native-motion-import p { margin:0; line-height:var(--ui-line-reading); }
  .native-motion-import label.field-label { margin:0; min-width:0; }
  .native-motion-import select { width:100%; min-width:0; }
  .native-motion-import input[hidden] { display:none; }
  .backup-controls { display:flex; flex-direction:column; gap:8px; min-width:0; scroll-margin:12px; }
  .backup-file { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; min-width:0; }
  .file-name { min-width:0; overflow-wrap:anywhere; color:var(--text-secondary); font-size:var(--ui-meta); }
  .source-confirm input { flex:none; }
  .source-confirm span { min-width:0; }
  .import-hint { color:var(--text-secondary); font-size:var(--ui-meta); }
  .import-status { color:var(--text-secondary); }
  .motion-review { border-top:1px solid var(--border-subtle); padding-top:12px; scroll-margin:12px; }
  .motion-review:focus-visible { outline:2px solid var(--accent-line); outline-offset:3px; border-radius:var(--r-item); }
  .motion-review ul { padding-left:20px; margin:0; }
  .motion-review li { margin:8px 0; }
  .motion-review li span { display:block; color:var(--text-secondary); }
  .native-motion-import :global(.ui-button) { align-self:flex-start; max-width:100%; white-space:normal; text-align:left; }
</style>
