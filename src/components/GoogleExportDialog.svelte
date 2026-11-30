<script lang="ts">
 import Notice from './ui/Notice.svelte';
 import {onDestroy,onMount,tick} from 'svelte';
 import type {Deck} from '../core/model';
 import {keynoteState} from '../core/keynote-source';
 import Dialog from './Dialog.svelte';
 import {Button,DialogFooter} from './ui';
 import {restoreFocus} from '../ui-focus';
 import {uiDisclosure} from '../ui-motion';
 import {ChevronDown} from '@lucide/svelte';
 let {readDocument,onclose,oncomplete,onconnection}:{readDocument:()=>Promise<Deck>;onclose:()=>void;oncomplete?:(result:{url:string})=>void;onconnection?:(connected:boolean)=>void}=$props();
 let token=$state(''),busy=$state(false),error=$state(''),url=$state(''),configured=$state(false),connected=$state(false),connecting=$state(false),checking=$state(true),disconnecting=$state(false);
 let dialog=$state<HTMLDialogElement>(),copyLink=$state<HTMLAnchorElement>(),tokenSummary=$state<HTMLElement>();
 let checkFailed=$state(false);
 const reads=new AbortController();
 let failedAction=$state<'check'|'connect'|'disconnect'|'export'>('check');
 let disposed=false,timer:ReturnType<typeof setInterval>|undefined,popup:Window|null=null;
 const working=$derived(busy||connecting||checking||disconnecting);
 function stop(){if(timer)clearInterval(timer);timer=undefined;connecting=false;}
 async function status(){const r=await fetch('/api/google/oauth/status',{signal:reads.signal});if(!r.ok)throw new Error('Google connection status is unavailable. Try again.');const s=await r.json();if(!disposed){configured=s.configured;connected=s.connected;}return s.connected;}
 async function restoreAction(origin:Element|null,target?:()=>HTMLElement|undefined){
  await tick();
  if(!disposed&&origin&&!origin.isConnected&&document.activeElement===document.body)restoreFocus(
    target?.()??dialog?.querySelector<HTMLElement>('[data-google-primary]:not(:disabled)'),
    tokenSummary
  );
 }
 async function checkConnection(){
  if(disposed)return;
  const origin=document.activeElement;
  checking=true;
  failedAction='check';
  try{await status();if(!disposed){checkFailed=false;error='';}}
  catch(e:any){if(!disposed){checkFailed=true;error=e.message;}}
  finally{if(!disposed){checking=false;await restoreAction(origin);}}
 }
 onMount(()=>{void checkConnection();});
 onDestroy(()=>{disposed=true;token='';reads.abort();stop();popup?.close();});
 async function connect(){
  if(working)return;const origin=document.activeElement;error='';checkFailed=false;failedAction='connect';popup=window.open('about:blank','deck-studio-google-authorization','width=560,height=720');
  if(!popup){error='Allow the Google sign-in window, then connect again.';return;}
  connecting=true;
  try{const deck=await readDocument();if(disposed)return;if(!deck.googleSource)throw new Error('Import the original Google Slides presentation again to connect.');
   const r=await fetch('/api/google/oauth/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({presentationId:deck.googleSource.presentationId})}),s=await r.json();if(!r.ok)throw new Error(s.error);if(disposed)return;popup.location.href=s.url;
   const deadline=Date.now()+600000;let pending=false;
   timer=setInterval(async()=>{if(pending)return;pending=true;try{if(await status()){if(disposed)return;stop();popup?.close();onconnection?.(true);await restoreAction(origin);}else if(popup?.closed||Date.now()>deadline){stop();error='Google was not connected. Connect again to export.';}}catch(e:any){stop();popup?.close();if(!disposed)error=e.message;}finally{pending=false;}},1000);
  }catch(e:any){popup?.close();stop();if(!disposed)error=e.message;}
 }
 async function disconnect(){
  if(working)return;const origin=document.activeElement;disconnecting=true;error='';failedAction='disconnect';
  try{const r=await fetch('/api/google/oauth/disconnect',{method:'POST'});if(!r.ok)throw new Error('Google could not disconnect. Try again.');if(!disposed){connected=false;token='';onconnection?.(false);await restoreAction(origin);}}
  catch(e:any){if(!disposed)error=e.message;}finally{if(!disposed)disconnecting=false;}
 }
 async function exporting(){
  if(working||(!connected&&!token.trim()))return;busy=true;error='';checkFailed=false;failedAction='export';
  try{const deck=await readDocument();if(disposed)return;if(!deck.googleSource)throw new Error('Import the original Google Slides presentation again to export a copy.');
   const response=await fetch('/api/export/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source:deck.googleSource,state:await keynoteState(deck),title:deck.title,...(connected?{authorization:'google-oauth'}:{token})})});
   const result=await response.json();if(!response.ok)throw new Error(result.error);
   if(!disposed){
    const origin=document.activeElement;
    url=result.url;token='';oncomplete?.({url:result.url});
    await restoreAction(origin,()=>copyLink);
   }
  }catch(e:any){if(!disposed){const origin=document.activeElement;error=e.message;void status().catch(()=>{}).then(()=>restoreAction(origin));}}finally{if(!disposed)busy=false;}
 }
</script>
<Dialog class="ui-control-surface ui-property-surface" title="Export to Google Slides" {onclose} bind:element={dialog}>
 {#if url}<Notice tone="success" title="Google Slides copy ready" message="Open the editable copy in Google Slides."/>
 {:else}<p class="dialog-intro">Export a copy with text and slide visibility changes.</p>
 <p class="hint">For layout or style changes, export PowerPoint instead.</p>
 {#if checking&&!checkFailed}<Notice tone="progress" message="Checking Google connection…"/>
 {:else if connected}<p role="status">Google is connected for this session.</p><Button variant="quiet" busy={disconnecting} onclick={disconnect} disabled={working&&!disconnecting}>Disconnect Google</Button><Button variant="quiet" busy={connecting} onclick={connect} disabled={working&&!connecting}>Choose source in Google</Button>
 {:else}<p class="hint">Choose the original presentation when connecting. Only selected files are accessible.</p>{#if !configured && !error}<p class="hint">Google sign-in is unavailable. Use an access token below.</p>{/if}{/if}
 {#if !connected}<details class="settings-disclosure ui-control-disclosure" use:uiDisclosure><summary bind:this={tokenSummary}><span>Use an access token</span><ChevronDown size={14}/></summary><div class="settings-disclosure-body"><label class="field-label">OAuth access token<input class="ui-property-input" type="password" aria-label="OAuth access token for Google export" bind:value={token} autocomplete="off" disabled={working}/></label><p class="hint">Needs presentation and Drive copy access. Used for this export only.</p></div></details>{/if}
 {#if busy||connecting||disconnecting}<Notice tone="progress" indicator={false} message={busy?'Creating an editable copy…':connecting?'Complete Google sign-in in the opened window.':'Disconnecting Google…'}/>{/if}{/if}
 {#if checkFailed}<Notice tone={checking?'progress':'error'} indicator={!checking}
   title={checking?undefined:'Connection status unavailable'} message={checking?'Checking Google connection…':error}>
   {#snippet actions()}<Button variant="secondary" busy={checking} disabled={working&&!checking} onclick={checkConnection}>Check connection</Button>{/snippet}
 </Notice>
 {:else if error}<Notice tone="error" title={failedAction==='export'?'Copy could not be exported':'Google connection could not update'} message={error}/>{/if}
 {#snippet footer()}<DialogFooter>
  {#snippet actions()}
   <Button variant="secondary" onclick={onclose}>{url?'Done':'Cancel'}</Button>
   {#if url}<a class="text-btn primary" href={url} bind:this={copyLink} target="_blank" rel="noopener noreferrer">Open exported copy</a>
   {:else if connected||token.trim()}<Button variant="primary" data-google-primary busy={busy} disabled={working&&!busy} onclick={exporting}>Export copy</Button>
   {:else}<Button variant="primary" data-google-primary busy={connecting} disabled={working&&!connecting||!configured} onclick={connect}>Connect Google</Button>{/if}
  {/snippet}
 </DialogFooter>{/snippet}
</Dialog>

<style>a.text-btn{text-decoration:none}</style>
