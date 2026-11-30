<script lang="ts">
  import {onMount,tick} from 'svelte';
  import {Button} from './ui';
  import Notice from './ui/Notice.svelte';
  import {isBrowserEdition} from '../core/runtime';

  type Operation='status'|'migrate'|'rollback';
  type BrowserReport=Awaited<ReturnType<typeof import('../core/browser-storage-maintenance').maintainBrowserStorage>>&{results?:{errors?:unknown[]}[]};
  type LocalReport=Awaited<ReturnType<typeof import('../../server/storage-maintenance').localStorageStatus>>&{errors?:unknown[]};

  let active=$state<Operation|null>(null);
  let report=$state<{browser:BrowserReport;local?:LocalReport}>();
  let failure=$state<{title:string;message:string}|null>(null),message=$state('');
  let canChange=$derived(report?.browser.safeOptimization===true);
  let area:HTMLElement;

  const size=(bytes:number)=>bytes>=1000000?`${(bytes/1000000).toFixed(1)} MB`:`${Math.round(bytes/1000)} KB`;
  const mode=(value:string)=>value==='compact'?'Optimized':'Compatible';

  async function run(operation:Operation,restoreFocus=false){
    if(active||operation!=='status'&&!canChange)return;
    active=operation;
    failure=null;
    message='';
    try{
      const {readStorageInBackground}=await import('../core/storage-reader');
      const browser:BrowserReport=await readStorageInBackground('maintenance',{operation});
      let local:LocalReport|undefined;
      if(!isBrowserEdition){
        const response=await fetch('/api/storage',operation==='status'?undefined:{
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation})
        });
        const payload=await response.json();
        if(!response.ok)throw new Error(payload.error||'Could not update local storage.');
        local=payload;
      }
      const browserFailures=(browser.results??[]).reduce((count,result)=>count+(result.errors?.length??0),0);
      const failures=browserFailures+(local?.errors?.length??0);
      if(failures)throw new Error(`${failures} records could not be converted. Their original data is retained.`);
      report={browser,local};
      if(operation==='migrate')message='Storage optimized. Your original media is preserved.';
      if(operation==='rollback')message='Compatible storage restored. Your latest edits are retained.';
    }catch(error){
      report=undefined;
      failure={
        title:operation==='status'?'Storage status unavailable':'Storage update could not finish',
        message:error instanceof Error?error.message:'Check storage status and try again.'
      };
    }finally{
      active=null;
      if(restoreFocus){
        await tick();
        if(document.activeElement===document.body)area?.querySelector<HTMLButtonElement>('[data-storage-retry], [data-storage-optimize]')?.focus();
      }
    }
  }

  onMount(()=>{void run('status');});
</script>

<h3>Document storage</h3>
<section class="storage-status" aria-label="Storage status" bind:this={area}>
  <p>Share embedded images across documents, versions and recovery drafts.</p>
  {#if report}
    <dl>
      <div>
        <dt>This browser <small>{mode(report.browser.mode)}</small></dt>
        <dd>{size(report.browser.originBytes??report.browser.mediaBytes+report.browser.backupBytes)} stored · {report.browser.assets} retained {report.browser.assets===1?'image':'images'}</dd>
      </div>
      {#if report.local}
        <div>
          <dt>Local library and history <small>{mode(report.local.mode)}</small></dt>
          <dd>{size(report.local.activeBytes)} active · {size(report.local.backupBytes)} in rollback snapshots</dd>
        </div>
      {/if}
    </dl>
  {/if}
  {#if failure}
    <Notice tone="error" title={failure.title} message={failure.message}>
      {#snippet actions()}<Button size="sm" variant="secondary" data-storage-retry onclick={()=>void run('status',true)}>Retry storage status</Button>{/snippet}
    </Notice>
  {/if}
  {#if active}
    <p class="hint" role="status">{active==='status'?'Checking storage…':active==='migrate'?'Optimizing storage…':'Restoring compatible storage…'}</p>
  {/if}
  <div class="storage-actions">
    <Button variant="secondary" data-storage-optimize busy={active==='migrate'} aria-disabled={!canChange||active==='status'||active==='rollback'} onclick={()=>void run('migrate')}>Optimize storage</Button>
    <Button variant="secondary" busy={active==='rollback'} aria-disabled={!canChange||active==='status'||active==='migrate'} onclick={()=>void run('rollback')}>Restore compatible storage</Button>
  </div>
  {#if report&&!canChange}
    <p class="hint">Storage changes are unavailable in this browser. You can still open your documents.</p>
  {:else}
    <p class="hint">Restoring compatible storage keeps your latest edits. Verified backups remain available.</p>
  {/if}
  {#if message}<Notice tone="success" {message}/>{/if}
</section>

<style>
  .storage-status{display:grid;gap:16px;min-width:0;margin-top:16px}
  .storage-status>p{margin:0}
  .storage-status dl{display:grid;gap:0;padding:0;margin:0}
  .storage-status dl>div{display:grid;gap:4px;padding:12px 0;border-top:1px solid var(--border-subtle)}
  .storage-status dt{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;font-size:var(--ui-body);font-weight:var(--ui-weight-medium)}
  .storage-status dt small,.storage-status dd{color:var(--text-secondary);font-size:var(--ui-label);font-weight:var(--ui-weight-normal)}
  .storage-status dd{margin:0;overflow-wrap:anywhere}
  .storage-actions{display:flex;flex-wrap:wrap;gap:8px}
  @media(forced-colors:active){.storage-status dl>div{border-color:CanvasText}}
</style>
