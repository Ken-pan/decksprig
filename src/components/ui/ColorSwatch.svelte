<script lang="ts">
  import {getContext,onDestroy} from 'svelte';
  import {mixedColorPaint} from '../../core/property-color';
  import type ColorPopover from './ColorPopover.svelte';
  import type {Editor} from '../../core/editor.svelte';
  let {label,tokenLabel,value,samples,mixed=false,disabled=false,framed=false,opaque=false,descriptionId,oninput,onchange,roles=[],roleValue='',onrole}: {
    label:string;tokenLabel?:string;value:string;samples?:string[];mixed?:boolean;disabled?:boolean;framed?:boolean;opaque?:boolean;descriptionId?:string;
    roles?:{value:string;label:string;color?:string}[];roleValue?:string;onrole?:(role:string)=>void;
    oninput?:(value:string)=>void;onchange?:(value:string)=>void;
  }=$props();
  let Picker=$state<typeof ColorPopover>(),trigger=$state<HTMLButtonElement>(),open=$state(false),loading=$state(false),failed=$state(false),disposed=false,request=0;
  const id=$props.id(),scope=getContext<()=>string|undefined>('property-edit-scope'),editor=getContext<Editor|undefined>('numeric-editor');
  const readScope=()=>scope?.()??`${editor?.deck?.id}:${editor?.activeId}:${editor?.selected.join(',')}`;
  let origin=readScope();
  $effect(()=>{const next=readScope();if(disabled||next!==origin){open=false;request++;loading=false;}origin=next;});
  $effect(()=>{if(!loading)return;const cancel=(event:Event)=>{if(event.target instanceof Node&&!trigger?.contains(event.target)){request++;loading=false;}};document.addEventListener('pointerdown',cancel,true);document.addEventListener('focusin',cancel);return()=>{document.removeEventListener('pointerdown',cancel,true);document.removeEventListener('focusin',cancel);};});
  async function toggle(event:MouseEvent){
    // popovertarget keeps this click inside the popover. Lazy loading owns the toggle.
    event.preventDefault();
    if(disabled)return;
    trigger?.focus({preventScroll:true});
    if(loading){request++;loading=false;return;}
    if(Picker){open=!open;return;}
    const token=++request;loading=true;failed=false;
    try{const module=await import('./ColorPopover.svelte');if(!disposed&&token===request){Picker=module.default;open=document.activeElement===trigger;}}
    catch{if(!disposed&&token===request)failed=true;}
    finally{if(token===request)loading=false;}
  }
  function key(event:KeyboardEvent){if(event.key==='Escape'&&loading){event.preventDefault();event.stopPropagation();request++;loading=false;}}
  onDestroy(()=>{disposed=true;request++;});
</script>
<button bind:this={trigger} type="button" class="color-picker" class:framed class:token={Boolean(tokenLabel)} {disabled} aria-label={tokenLabel?`${label}: ${tokenLabel}`:label} aria-describedby={descriptionId} aria-haspopup="dialog" popovertarget={Picker?id:undefined} aria-expanded={open} aria-busy={loading} title={mixed?label+' · Mixed':label} onclick={toggle} onkeydown={key}>
  <span class="color-preview" style:--property-paint={mixed?mixedColorPaint(samples):undefined} style:--property-color={value} aria-hidden="true"></span>
  {#if tokenLabel}<span class="token-label">{tokenLabel}</span>{/if}
</button>
{#if Picker&&trigger}<Picker panelId={id} anchor={trigger} {label} {value} {samples} {mixed} {opaque} bind:open {oninput} {onchange} {roles} {roleValue} {onrole}/>{/if}
{#if failed}<span id={`${id}-error`} role="status" class="color-picker-load-error">Color picker could not load. Refresh the app.</span>{/if}

<style>
  .color-picker.token{display:flex;justify-content:flex-start;gap:8px;flex:1;width:auto;min-width:0;text-align:left}
  .token-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
</style>
