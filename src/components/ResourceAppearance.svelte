<script lang="ts">
  import Notice from './ui/Notice.svelte';
  import {onDestroy,tick} from 'svelte';
  import {editor, api} from '../core/editor.svelte';
  import {resourceColorOperations} from '../core/resource-color';
  import {validateResourceImport, type EmbeddedResource} from '../core/resources';
  import ColorField from './ui/ColorField.svelte';
  import PropertyRow from './ui/PropertyRow.svelte';
  import Button from './ui/Button.svelte';
  let busy = $state(false), error = $state(''), draft = $state(''), disposed = false;
  let root:HTMLDivElement, feedback=$state<HTMLDivElement>(), request:AbortController|undefined;
  onDestroy(() => {disposed = true;request?.abort();});
  let items = $derived(editor.selection.filter(e => !e.locked));
  const colorOf = (e: typeof items[number]) => e.design?.fill === 'accent' ? e.fill : e.resource?.color ?? '#26362c';
  let color = $derived(items[0] ? colorOf(items[0]) : '#26362c');
  let mixed = $derived(items.some(e => colorOf(e).toLowerCase() !== color.toLowerCase()));
  function choose(value:string){
    if(busy)return;
    draft=mixed||value.toLowerCase()!==color.toLowerCase()?value:'';
    error='';
  }
  async function clearDraft(origin:HTMLElement){
    const returnFocus=document.activeElement===origin;
    draft='';error='';
    await tick();
    if(returnFocus&&document.activeElement===document.body)root?.querySelector('input')?.focus();
  }
  async function recolor(event:MouseEvent) {
    if (!editor.deck || !editor.slide || busy || !draft) return;
    const action=event.currentTarget as HTMLElement,value=draft;
    const deck = editor.operationDocument(), slideId = editor.slide.id, selection = [...editor.selected];
    const controller=new AbortController();
    request=controller;
    action.focus({preventScroll:true});
    busy = true;
    try {
      const operations = await resourceColorOperations(deck, slideId, selection, value, (resource, color) => api<EmbeddedResource>('/api/resources/import', 'POST', {id: resource.id, color, ...(resource.graphicRecipe ? {graphicRecipe: resource.graphicRecipe} : {})},controller.signal));
      if (disposed) return;
      if (editor.deck?.id !== deck.id || editor.deck?.revision !== deck.revision || editor.slide?.id !== slideId || selection.join(',') !== editor.selected.join(',')) throw new Error('The selection changed. Choose the color again.');
      validateResourceImport(deck, operations);
      editor.commit(operations, '', 'manual', deck.revision);
      if (operations.length && editor.deck.revision === deck.revision) throw new Error(editor.error || 'The color was not applied. Try again.');
      error='';
    } catch (e) {
      if(!disposed)error=e instanceof Error?e.message:'The color could not update.';
    } finally {
      request=undefined;
      if(!disposed){
        busy=false;
        if(!error)await clearDraft(action);
        else {
          await tick();
          if(document.activeElement===action)feedback?.scrollIntoView({block:'nearest'});
        }
      }
    }
  }
</script>
<div class="resource-color-control" bind:this={root} role="group" aria-label="Resource color">
  <fieldset disabled={busy}>
    <PropertyRow label="Color"><ColorField label="Resource color" value={draft||color} mixed={!draft&&mixed} allowClear={false} opaque disabled={busy} onchange={choose} /></PropertyRow>
  </fieldset>
  {#if draft}
    <div class="resource-color-actions">
      <Button aria-label="Cancel color change" disabled={busy} onclick={event=>void clearDraft(event.currentTarget)}>Cancel</Button>
      <Button variant="secondary" {busy} onclick={recolor}>{error?'Retry color':'Apply color'}</Button>
    </div>
  {/if}
  {#if busy}<p role="status">Applying color…</p>
  {:else if error}<div bind:this={feedback}><Notice tone="error" title="Color could not update" message={error}/></div>{/if}
</div>
<style>
  .resource-color-control{display:grid;gap:8px;min-width:0}
  fieldset{border:0;padding:0;margin:0;min-width:0}
  .resource-color-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px}
  p{font-size:var(--ui-meta);color:var(--text-secondary)}
</style>
