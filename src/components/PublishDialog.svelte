<script lang="ts">
  import {onMount,onDestroy,tick} from 'svelte';
  import Dialog from './Dialog.svelte';
  import {Button,DialogStack,Field} from './ui';
  import Notice from './ui/Notice.svelte';
  import {api} from '../core/editor.svelte';
  import {isBrowserEdition} from '../core/runtime';
  import {publicationDocument} from '../core/publication';
  import {restoreFocus} from '../ui-focus';
  import type {Deck} from '../core/model';
  import type {WorkflowReceipt} from '../core/workflows';
  import type {PublishDraft} from '../../server/publishing';

  let {readDocument,onclose,oncomplete,onprepared,includeNotes=false,connectOnly=false}:{
    readDocument:()=>Promise<Deck>;onclose:()=>void;oncomplete?:(receipt:WorkflowReceipt)=>void;
    onprepared?:(receipt:WorkflowReceipt)=>void;includeNotes?:boolean;connectOnly?:boolean;
  }=$props();
  type Action='prepare'|'connect'|'publish'|'check';
  let task=$state<Action>(),error=$state(''),token=$state('');
  let connection=$state({connected:false}),connectionError=$state(''),checkingConnection=$state(!isBrowserEdition);
  let draft=$state<PublishDraft>(),html=$state.raw<Blob>();
  let retryPreparation=$state(false),checkRequired=$state(false),connectionOpen=$state(false);
  let dialog=$state<HTMLDialogElement>();
  let tokenField=$state<HTMLInputElement>(),previewFrame=$state<HTMLIFrameElement>(),publishedLink=$state<HTMLAnchorElement>();
  let disposed=false,poll:ReturnType<typeof setTimeout>|undefined;
  const reads=new AbortController();
  const inProgress=(value:PublishDraft|undefined)=>value&&['creating','uploading','processing'].includes(value.state);
  const publishedUrl=$derived(draft?.state==='published'?draft.url:undefined);
  const progress=$derived(task==='prepare'?'Preparing website…':task==='connect'?'Connecting to Netlify…':task==='check'?'Checking publication status…':task==='publish'?'Publishing website…':'');
  const primary=$derived.by(()=>{
    if(connectOnly||publishedUrl)return;
    if(retryPreparation)return {label:'Retry preparation',action:'prepare' as const,run:prepare};
    if(isBrowserEdition)return;
    if(task==='check'||task!=='publish'&&(checkRequired||inProgress(draft)||draft?.state==='unknown'))return {label:'Check status',action:'check' as const,run:checkStatus};
    if(connection.connected)return {label:'Publish',action:'publish' as const,run:publish};
    if(!checkingConnection&&!connectionError&&!connectionOpen)return {label:'Connect Netlify to publish',run:showConnection};
  });

  onMount(()=>{
    connectionOpen=connectOnly;
    void readConnection();
    if(!connectOnly)void prepare();
  });
  onDestroy(()=>{
    disposed=true;token='';reads.abort();
    clearTimeout(poll);
  });

  async function showConnection(){
    connectionOpen=true;
    await tick();
    if(!disposed)restoreFocus(tokenField);
  }
  async function readConnection(){
    if(isBrowserEdition)return;
    const origin=document.activeElement;
    checkingConnection=true;
    try{
      const status=await api('/api/publishing/connection','GET',undefined,reads.signal);
      if(!disposed){connection=status;connectionError='';}
    }catch(failure){
      if(!disposed)connectionError=(failure as Error).message;
    }finally{
      if(!disposed){
        checkingConnection=false;
        await tick();
        if(origin&&!origin.isConnected&&document.activeElement===document.body)restoreFocus(dialog?.querySelector<HTMLElement>('[data-publication-primary]'),tokenField);
      }
    }
  }
  async function connect(){
    if(task)return;
    const origin=document.activeElement;
    task='connect';error='';
    try{
      const status=await api('/api/publishing/connection','PUT',{token});
      if(disposed)return;
      connection=status;token='';
      if(connection.connected&&connectOnly)oncomplete?.({message:'Netlify connection verified',provider:'netlify',state:'connected'});
      if(connection.connected&&!connectOnly){
        await tick();
        if(!disposed&&origin&&!origin.isConnected&&document.activeElement===document.body)restoreFocus(dialog?.querySelector<HTMLElement>('[data-publication-primary]'));
      }
    }catch(failure){if(!disposed)error=(failure as Error).message;}
    finally{if(!disposed)task=undefined;}
  }
  async function prepare(){
    if(task)return;
    task='prepare';error='';
    try{
      const deck=publicationDocument(await readDocument(),includeNotes);
      if(disposed)return;
      const output=await (await import('../core/export')).buildHtml(deck,false,reads.signal);
      if(disposed)return;
      html=output;
      if(!isBrowserEdition){
        const markup=await output.text();
        if(disposed)return;
        const prepared=await api<PublishDraft>('/api/publishing/prepare','POST',{deckId:deck.id,revision:deck.revision,html:markup});
        if(disposed)return;
        draft=prepared;
        if(prepared.state==='prepared')onprepared?.({message:'Website preview ready',artifactId:prepared.id,provider:'netlify',state:'prepared'});
        if(prepared.state==='published')await showPublished(prepared);
      }
      retryPreparation=false;
      checkRequired=false;
    }catch(failure){if(!disposed){retryPreparation=true;error=(failure as Error).message;}}
    finally{if(!disposed)task=undefined;}
  }
  function downloadPackage(){
    if(!html||task==='prepare')return;
    const url=URL.createObjectURL(html),link=document.createElement('a');
    link.href=url;link.download='presentation.html';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function showPublished(value:PublishDraft){
    const origin=document.activeElement?.matches('[data-publication-primary]')??false;
    draft=value;task=undefined;error='';
    oncomplete?.({message:'Presentation website published',url:value.url,artifactId:value.id,provider:'netlify',state:'published'});
    await tick();
    if(!disposed&&origin&&document.activeElement===document.body)restoreFocus(publishedLink);
  }
  function scheduleStatus(){
    poll=setTimeout(()=>void checkStatus(),2000);
  }
  async function checkStatus(){
    if(!draft||disposed||task&&task!=='publish')return;
    const polling=task==='publish';
    if(!polling)task='check';
    try{
      const latest=await api<PublishDraft>(`/api/publishing/${draft.id}`,'GET',undefined,reads.signal);
      if(disposed)return;
      if(latest.state==='published'){await showPublished(latest);return;}
      draft=latest;checkRequired=false;
      if(inProgress(latest)&&polling){scheduleStatus();return;}
      error=latest.error??'';
    }catch(failure){if(!disposed){checkRequired=true;error=(failure as Error).message;}}
    if(!disposed)task=undefined;
  }
  async function publish(){
    if(task||!draft||!connection.connected||!['prepared','failed'].includes(draft.state))return;
    task='publish';error='';
    try{
      const {id,deckId,revision,sha256}=draft;
      const latest=await api<PublishDraft>(`/api/publishing/${id}/publish`,'POST',{confirmation:{deckId,revision,sha256}});
      if(disposed)return;
      if(latest.state==='published'){await showPublished(latest);return;}
      draft=latest;
      if(inProgress(latest)){scheduleStatus();return;}
      error=latest.error??'';
    }catch(failure){
      if(disposed)return;
      error=(failure as Error).message;
      // The server may already have accepted this publication.
      if(/^The (document|website package) changed\./.test(error))retryPreparation=true;
      else checkRequired=true;
    }
    task=undefined;
  }
</script>

<svelte:window onmessage={event=>{
  if(event.source!==previewFrame?.contentWindow)return;
  if(event.data==='deck-studio-preview-escape')onclose();
  else if(event.data==='deck-studio-preview-ready'&&html){
    const frame=previewFrame,output=html;
    void output.text().then(content=>{
      if(!disposed&&frame===previewFrame&&html===output)frame?.contentWindow?.postMessage({type:'deck-studio-preview-render',html:content},'*');
    });
  }
}}/>
<Dialog class="ui-control-surface ui-property-surface" title={connectOnly?'Connect Netlify':'Publish presentation website'} wide {onclose} bind:element={dialog}>
  <DialogStack>
    <p class="dialog-intro">{connectOnly?'Connect Netlify to publish your presentation.':'Publishing makes this website public.'}</p>
    {#if !connectOnly}
      {#if html}{#key html}<iframe bind:this={previewFrame} class="website-preview" title="Website preview" src="/publication-preview.html" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>{/key}{/if}
      <p class="hint">Visible slides only · {includeNotes?'Speaker notes included':'Speaker notes excluded'}{draft?` · ${(draft.bytes/1024/1024).toFixed(1)} MB`:''}</p>
    {/if}
    {#if isBrowserEdition}<Notice tone="info" message="Download HTML to publish with your hosting provider."/>
    {:else if connectionError}
      <Notice tone={checkingConnection?'progress':'error'} indicator={!checkingConnection}
        title={checkingConnection?undefined:'Connection status unavailable'} message={checkingConnection?'Checking Netlify connection…':connectionError}>
        {#snippet actions()}<Button variant="secondary" busy={checkingConnection} onclick={readConnection}>Check connection</Button>{/snippet}
      </Notice>
    {:else if checkingConnection}
      <p class="hint" role="status">Checking Netlify connection…</p>
    {:else if connection.connected}
      <p class="hint">{draft?.state==='prepared'&&!task?'Ready to publish to Netlify.':'Netlify connected.'}</p>
    {:else if connectionOpen}
      <form class="hosting-connection" onsubmit={event=>{event.preventDefault();void connect();}}>
        <Field label="Netlify access token">{#snippet children(control)}<input {...control} bind:this={tokenField} class="ui-property-input" type="password" aria-label="Netlify access token" bind:value={token} autocomplete="off" disabled={Boolean(task)&&task!=='prepare'}/>{/snippet}
          {#snippet hint()}Used for this session only. <a href="https://app.netlify.com/user/applications" target="_blank" rel="noopener noreferrer">Get a Netlify access token</a>{/snippet}
        </Field>
        <Button variant="primary" type="submit" busy={task==='connect'} disabled={!token.trim()||Boolean(task)&&task!=='connect'}>Connect Netlify</Button>
      </form>
    {:else}<p class="hint">Connect a Netlify account to publish this presentation.</p>{/if}
    {#if publishedUrl}<Notice tone="success" title="Website published" message="The public website is ready."/>{/if}
    {#if progress}<Notice tone="progress" indicator={task!=='connect'&&primary?.action!==task} message={progress}/>{/if}
    {#if error}<Notice tone="error" title={retryPreparation?'Website package could not be prepared':draft?.state==='unknown'?'Publication status unconfirmed':checkRequired?'Publication status unavailable':'Website action failed'} message={error}/>{/if}
  </DialogStack>
  {#snippet actions()}
    <Button variant="secondary" onclick={onclose}>Close</Button>
    {#if !connectOnly}
      <Button disabled={!html||task==='prepare'} onclick={downloadPackage}>Download HTML</Button>
      {#if publishedUrl}<a bind:this={publishedLink} class="text-btn primary" href={publishedUrl} target="_blank" rel="noopener noreferrer">Open published website</a>
      {:else if primary}
        <Button variant="primary" data-publication-primary busy={Boolean(task)&&primary.action===task} disabled={Boolean(task)&&primary.action!==task||primary.action==='publish'&&!draft} onclick={primary.run}>{primary.label}</Button>
      {/if}
    {/if}
  {/snippet}
</Dialog>
<style>
  .website-preview{width:100%;height:clamp(200px,36vh,430px);border:1px solid var(--border-default);border-radius:var(--r-item);background:var(--surface-sunken)}
  .hosting-connection{display:flex;flex-direction:column;align-items:flex-start;gap:var(--dialog-field-gap)}
  .hosting-connection :global(.ui-field){width:100%;margin:0}
  a.text-btn{text-decoration:none}
  @media(max-width:760px){.website-preview{height:220px}}

  @media(forced-colors:active){.website-preview{border-color:CanvasText}}
</style>
