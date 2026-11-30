<script lang="ts">
 import {tick} from 'svelte';
 import {textLinkUrl} from '../core/text-link';
 let {value,onchange}:{value?:string;onchange:(link:string|undefined)=>void}=$props();
 const id=$props.id();
 let draft=$state(''),focused=$state(false),error=$state(''),initial='';
 let root:HTMLDivElement,input:HTMLInputElement,feedback=$state<HTMLParagraphElement>();
 $effect(()=>{if(!focused&&!error){draft=value??'';initial=draft;}});
 function save(reveal=false){
  if(draft===initial){error='';return;}
  const raw=draft.trim(),link=textLinkUrl(raw);
  if(raw&&!link){
   error='Use a web, email or phone link without credentials.';
   if(reveal)void tick().then(()=>{
    if(document.activeElement===input)feedback?.scrollIntoView({block:'nearest',inline:'nearest'});
   });
   return;
  }
  error='';
  draft=initial=link??'';
  if(initial!==(value??''))onchange(link);
 }
 function key(event:KeyboardEvent){
  if(event.isComposing||event.keyCode===229)return;
  if(event.key==='Enter'){event.preventDefault();save(true);}
  else if(event.key==='Escape'){
   event.preventDefault();event.stopPropagation();
   error='';draft=initial=value??'';
  }
 }
</script>
<svelte:window onpointerdowncapture={event=>{if(focused&&!event.composedPath().includes(root))save();}}/>
<div bind:this={root} style="display:contents">
 <label class="field-label">Link<input bind:this={input} class="ui-property-input" aria-label="Text link" aria-invalid={Boolean(error)} aria-describedby={error?`${id}-error`:undefined} type="text" placeholder="Web, email or phone link" maxlength="3000" bind:value={draft} onfocus={()=>{focused=true;initial=value??'';}} onblur={()=>{save();focused=false;}} oninput={()=>error=''} onkeydown={key}/></label>
 {#if error}<p bind:this={feedback} id={`${id}-error`} role="alert">{error}</p>{/if}
</div>

<style>
 p{margin:0;font-size:var(--ui-meta);line-height:var(--ui-line-reading);color:var(--danger-text);overflow-wrap:anywhere}
 @media(forced-colors:active){p{color:CanvasText}}
</style>
