<script lang="ts">
  import {onDestroy, tick} from 'svelte';
  import Notice from './ui/Notice.svelte';
  import {editor} from '../core/editor.svelte';
  import {Button, EmptyState} from './ui';
  import {uiDisclosure} from '../ui-motion';
  import {Upload,Type} from '@lucide/svelte';

  let {onimported}:{onimported?:()=>void}=$props();
  let family=$state(''),weight=$state('100 900'),style=$state<'normal'|'italic'>('normal');
  let busy=$state(false),fileError=$state(''),weightError=$state(''),optionsOpen=$state(false);
  let input:HTMLInputElement,weightInput:HTMLInputElement,fileAction:HTMLDivElement;
  const weightErrorId=$props.id();
  let active=true;
  onDestroy(()=>{active=false;});

  function chooseFile(event:Event & {currentTarget:HTMLInputElement}){
    const picker=event.currentTarget;
    const file=picker.files?.[0];
    picker.value='';
    if(file)void importFont(file);
  }

  async function importFont(file:File){
    if(!editor.deck||busy)return;
    const {id:deckId,revision}=editor.deck;
    const origin=document.activeElement;
    const ext=file.name.split('.').at(-1)?.toLowerCase()??'';
    const importedWeight=weight.trim();
    const [minimum,maximum]=importedWeight.split(' ').map(Number);
    fileError='';weightError='';
    if(!['ttf','otf','woff','woff2'].includes(ext)||file.size>15_000_000){
      fileError='Choose a TTF, OTF, WOFF, or WOFF2 file up to 15 MB.';
      await tick();
      if(active&&document.activeElement===origin)fileAction.scrollIntoView({block:'center',behavior:'instant'});
      return;
    }
    if(!/^\d{3}( \d{3})?$/.test(importedWeight)||minimum<1||(maximum!==undefined&&maximum<minimum)){
      optionsOpen=true;
      weightError='Enter a weight such as 400 or an ascending range such as 100 900.';
      await tick();
      if(active)weightInput.focus();
      return;
    }
    const name=family.trim()||file.name.replace(/\.[^.]+$/,'');
    const importedStyle=style;
    busy=true;
    try{
      const buffer=await file.arrayBuffer();
      if(!active)return;
      try{
        await new FontFace(name,buffer,{weight:importedWeight,style:importedStyle}).load();
      }catch{
        throw new Error('Choose a valid font file and try again.');
      }
      if(!active)return;
      if(editor.deck?.id!==deckId||editor.deck.revision!==revision)throw new Error('The document has changed. Import the font again.');
      const bytes=new Uint8Array(buffer);
      let binary='';
      for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
      const data=`data:font/${ext};base64,${btoa(binary)}`;
      editor.commit([{op:'register_local_font',font:{family:name,name:file.name,data,weight:importedWeight,style:importedStyle}}],'','manual',revision);
      if(editor.deck.revision===revision)throw new Error(editor.error||'The font was not saved. Try again.');
      onimported?.();
      editor.notify(`Added ${name} to this document`);
    }catch(error){
      if(active)fileError=error instanceof Error&&error.name==='Error'?error.message:'Choose a readable font file and try again.';
    }finally{
      if(active){
        busy=false;
        if(fileError){
          await tick();
          if(active&&document.activeElement===origin)fileAction.scrollIntoView({block:'center',behavior:'instant'});
        }
      }
    }
  }
</script>
<div class="document-fonts">
  <section class="document-font-section"><h3>Fonts in this document</h3>
  <div class="document-font-list">{#each editor.deck?.fonts||[] as font}<div><strong>{font.family}</strong><small>Embedded file · {font.weight} · {font.style}</small></div>{/each}{#each editor.deck?.onlineFonts||[] as font}<div><strong>{font.family}</strong><small>Online reference · {font.version} · {font.weights.join(' / ')}</small></div>{/each}{#if !editor.deck?.fonts?.length&&!editor.deck?.onlineFonts?.length}<section><EmptyState density="inline" icon={Type} title="No added fonts yet" description="Built-in fonts are ready to use. Add a font file below to keep it with this document." /></section>{/if}</div>
  </section>
  <section class="document-font-section"><h3>Import font file</h3><p class="hint">TTF, OTF, WOFF, or WOFF2 · Up to 15 MB</p>
    <label class="field-label">Font name (optional)<input aria-label="Imported font name" bind:value={family} placeholder="Use the file name" disabled={busy}/></label>
    <details class="font-import-options" bind:open={optionsOpen} use:uiDisclosure>
      <summary>Weight and style</summary>
      <div class="field-grid">
        <div>
          <label class="field-label">Weight or range<input aria-label="Font weight" aria-invalid={Boolean(weightError)} aria-describedby={weightError?weightErrorId:undefined} bind:this={weightInput} bind:value={weight} oninput={()=>weightError=''} disabled={busy} placeholder="400 or 100 900"/></label>
          {#if weightError}<p class="weight-error" id={weightErrorId} role="alert">{weightError}</p>{/if}
        </div>
        <label class="field-label">Style<select aria-label="Font style" bind:value={style} disabled={busy}><option value="normal">Normal</option><option value="italic">Italic</option></select></label>
      </div>
    </details>
    <div class="font-file-action" bind:this={fileAction}>
      <input bind:this={input} hidden type="file" accept=".ttf,.otf,.woff,.woff2" onchange={chooseFile}/>
      {#if fileError}<Notice tone="error" title="Font could not be added" message={fileError}/>{/if}
      <Button variant="secondary" busy={busy} onclick={()=>input.click()}>{#if !busy}<Upload size={15} aria-hidden="true"/>{/if}Choose font file</Button>
      {#if busy}<Notice tone="progress" indicator={false} message="Importing font…"/>{/if}
    </div>
    <p class="hint">Font files stay with this document. Install them on the destination device for PowerPoint or Keynote.</p>
  </section>
</div>
<style>
  .document-font-section{display:flex;flex-direction:column;gap:12px}.document-font-section+.document-font-section{padding-top:16px;border-top:1px solid var(--border-subtle)}
  .font-import-options summary{cursor:pointer;color:var(--text-secondary);font-size:var(--ui-label);padding-block:8px}.font-import-options[open] summary{margin-bottom:8px}
  .document-font-section :global(.field-label){margin:0}
  .font-file-action{display:flex;flex-direction:column;gap:8px;scroll-margin-block:12px}
  .font-file-action :global(.ui-button){align-self:flex-start}
  .weight-error{margin-top:4px;font-size:var(--ui-meta);color:var(--danger-text)}
  @media(pointer:coarse){.font-import-options summary{min-height:44px;padding-block:12px}.document-font-section :global(select),.document-font-section :global(input:not([type=file])),.document-font-section :global(button){min-height:44px}}
</style>
