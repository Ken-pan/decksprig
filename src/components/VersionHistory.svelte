<script lang="ts">
  import {History} from '@lucide/svelte';
  import {tick} from 'svelte';
  import {editor,api} from '../core/editor.svelte';
  import {copyDeck} from '../core/workspace-view';
  import {countLabel,workspaceOpenError} from '../core/ui-copy';
  import type {Deck} from '../core/model';
  import type {HistorySummary} from '../core/history-summary';
  import {Button,EmptyState} from './ui';
  import Notice from './ui/Notice.svelte';
  import FeedbackState from './FeedbackState.svelte';

  let {deckId,onrestored,onclose}:{deckId:string;onrestored:(id:string)=>void;onclose:()=>void}=$props();
  let versions=$state.raw<HistorySummary[]>([]);
  let loading=$state(true),loadError=$state(''),restoring=$state<number|null>(null);
  let restoreError=$state<{revision:number;message:string}|null>(null);
  let content:HTMLDivElement;
  let active:{controller:AbortController;current:boolean}|undefined;

  function cancel(){if(active){active.current=false;active.controller.abort();}}
  function current(request:typeof active){return Boolean(request?.current&&editor.deck?.id===deckId);}

  async function load(id:string,retry=false) {
    cancel();
    const request=active={controller:new AbortController(),current:true};
    loading=true;
    loadError='';
    versions=[];
    restoring=null;
    restoreError=null;
    try{
      const items=await api<HistorySummary[]>(`/api/decks/${id}/history`,'GET',undefined,request.controller.signal);
      if(current(request))versions=items;
    }catch(failure){
      if(current(request))loadError=workspaceOpenError(failure);
    }finally{
      if(request.current){
        loading=false;
        if(retry){
          await tick();
          if(document.activeElement===document.body)content?.querySelector('button')?.focus();
        }
      }
    }
  }

  $effect(()=>{void load(deckId);return cancel;});

  async function restore(revision:number,trigger:HTMLButtonElement) {
    const request=active,id=deckId;
    if(restoring!==null||!current(request))return;
    restoring=revision;
    restoreError=null;
    try{
      const deck=await api<Deck>(`/api/decks/${id}/history/${revision}`,'GET',undefined,request!.controller.signal);
      if(!current(request))return;
      const copy=copyDeck(deck,`${deck.title} · Restored copy`);
      await editor.create(copy);
      // The guarded create handles a write already dispatched when the dialog closed.
      onrestored(copy.id);
    }catch(failure){
      if(current(request)){
        restoreError={revision,message:workspaceOpenError(failure)};
        await tick();
        if(document.activeElement===trigger)trigger.closest('li')?.querySelector('[role="alert"]')?.scrollIntoView({block:'nearest',behavior:'instant'});
      }
    }finally{
      if(request?.current)restoring=null;
    }
  }
</script>

<div class="history-content" bind:this={content}>
  <p class="hint">Restore a version as a new document. Your current document is preserved.</p>
  {#if loading}
    <FeedbackState state="loading" title="Loading versions…" density="compact" />
  {:else if loadError}
    <FeedbackState state="error" title="Version history unavailable" description={loadError} density="compact">
      <Button variant="secondary" onclick={()=>void load(deckId,true)}>Retry</Button>
    </FeedbackState>
  {:else if versions.length}
    <ul class="document-history" aria-label="Saved versions">
      {#each versions as version (version.revision)}
        {@const failed=restoreError?.revision===version.revision}
        <li>
          <div class="version-row">
            <div class="version-summary">
              <strong>{version.title}</strong>
              <small>Version {version.revision} · {new Date(version.updatedAt).toLocaleString('en-US')} · {countLabel(version.count,'slide')}</small>
            </div>
            <Button variant="secondary" busy={restoring===version.revision} aria-disabled={restoring!==null&&restoring!==version.revision||editor.deck?.id!==deckId}
              aria-label={`${failed?'Retry restore':'Restore copy'} of version ${version.revision}`}
              onclick={event=>void restore(version.revision,event.currentTarget)}>{failed?'Retry restore':'Restore copy'}</Button>
          </div>
          {#if failed}<Notice tone="error" title="Could not restore this version" message={restoreError?.message}/>{/if}
        </li>
      {/each}
    </ul>
  {:else}
    <EmptyState icon={History} title="No previous versions yet" description="Earlier versions appear here after you edit and save this document.">
      <Button variant="secondary" onclick={onclose}>Back to editor</Button>
    </EmptyState>
  {/if}
</div>

<style>
  .history-content{display:grid;gap:16px}
  .history-content>p{margin:0}
  .document-history{list-style:none;margin:0;padding:0}
  .document-history li{padding:12px 0;border-top:1px solid var(--border-subtle)}
  .version-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:16px}
  .version-summary{display:grid;gap:4px;min-width:0;overflow-wrap:anywhere}
  .version-summary strong{font-size:var(--ui-body);font-weight:var(--ui-weight-medium)}
  .version-summary small{font-size:var(--ui-meta);color:var(--text-secondary)}
  .document-history li :global(.ui-notice){margin-top:12px;scroll-margin-block:12px}
  @media(max-width:510px){.version-row{grid-template-columns:minmax(0,1fr);justify-items:start}}
  @media(forced-colors:active){.document-history li{border-color:CanvasText}}
</style>
