<script lang="ts">
  import {tick} from 'svelte';
  import {Button} from './ui';
  import Notice from './ui/Notice.svelte';
  import {restoreFocus} from '../ui-focus';
  import {workflowLabel} from '../core/workflow-label';
  import type {WorkflowRequest} from '../core/workflows';

  let {request,busy,error,onrun,ondismiss}: {
    request:WorkflowRequest;busy?:'run'|'dismiss';error:string;onrun:()=>void;ondismiss:()=>void;
  }=$props();
  let panel=$state<HTMLElement>();
  const finished=$derived(['completed','dismissed'].includes(request.status));
  const runLabel=$derived(request.status==='waiting_for_user'?'Continue':
    ['failed','running'].includes(request.status)&&busy!=='run'?'Retry':'Run action');
  let startedLabel=$state('');
  function run(){
    startedLabel=runLabel;
    onrun();
  }
  $effect.pre(()=>{
    if(!finished||!panel?.contains(document.activeElement)||!document.activeElement?.matches('[data-workflow-run]'))return;
    void tick().then(()=>{
      if(panel?.isConnected&&!panel.closest('[inert],[hidden]')&&document.activeElement===document.body){
        restoreFocus(panel.querySelector<HTMLElement>('[data-workflow-result]'),panel.querySelector<HTMLElement>('[data-workflow-dismiss]'));
      }
    });
  });
</script>

<section class="workflow-review" aria-label="AI action details" bind:this={panel}>
  <div class="workflow-body">
    <h3>{workflowLabel(request.action)}</h3>
    {#if request.action.kind==='import'&&request.action.url}<p class="workflow-source">{request.action.url}</p>{/if}
    {#if request.action.kind==='publish'&&request.action.target==='web'&&request.status!=='completed'}<p class="hint">Preview the website before publishing.</p>{/if}
    {#if request.result}<Notice tone={request.status==='failed'?'error':request.status==='completed'?'success':'info'} message={request.result.message}/>{/if}
    {#if request.result?.url}<a data-workflow-result href={request.result.url} target="_blank" rel="noopener noreferrer">Open result</a>{/if}
    {#if error}<Notice tone="error" title="Action could not be dismissed" message={error}/>{/if}
  </div>
  <div class="workflow-actions">
    <div class="workflow-buttons">
      {#if !finished}<Button variant="primary" data-workflow-run busy={busy==='run'} disabled={busy==='dismiss'} onclick={run}>{busy==='run'&&startedLabel?startedLabel:runLabel}</Button>{/if}
      <Button data-workflow-dismiss busy={busy==='dismiss'} disabled={busy==='run'} onclick={ondismiss}>{finished?'Done':'Dismiss'}</Button>
    </div>
    {#if busy}<p class="hint" role="status">{busy==='run'?'Working…':'Dismissing action…'}</p>{/if}
  </div>
</section>

<style>
  .workflow-review{display:flex;flex:1;min-height:0;flex-direction:column;overflow:hidden}
  .workflow-body{display:flex;flex:1;min-height:0;flex-direction:column;gap:12px;padding:12px 16px;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable}
  .workflow-review h3{font-size:var(--ui-text);margin:0;overflow-wrap:anywhere}
  .workflow-source{overflow-wrap:anywhere;font-size:var(--ui-label)}
  .workflow-actions{display:flex;flex:none;flex-direction:column;gap:8px;padding:12px 16px;border-top:1px solid var(--border-subtle);background:var(--surface-chrome)}
  .workflow-buttons{display:flex;flex-wrap:wrap;gap:8px}
  .workflow-buttons :global(button){flex:1 0 max-content}
  .workflow-review a{color:var(--text-primary);text-decoration:underline;overflow-wrap:anywhere}
  @media(max-width:760px),(pointer:coarse){.workflow-buttons :global(button){min-height:44px}}
</style>
