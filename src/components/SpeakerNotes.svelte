<script lang="ts">
  import {onMount,tick} from 'svelte';
  import {X} from '@lucide/svelte';
  import {editor} from '../core/editor.svelte';
  import {IconButton} from './ui';
  import type {NoteRange} from '../search-actions';
  let {close,match,consumed}:{close:()=>void;match?:NoteRange;consumed:()=>void}=$props();
  $effect(()=>{
    if (match) {
      revealNoteRange(field, match);
      consumed();
    }
  });
  function revealNoteRange(field:HTMLTextAreaElement, range:NoteRange) {
    field.focus({preventScroll:true});
    field.setSelectionRange(range.start,range.end);
    // Selection alone doesn't scroll a textarea in Chromium. Measure wrapped
    // lines in a hidden copy without touching the value or undo stack.
    if (field.scrollHeight<=field.clientHeight) return;
    const probe=field.cloneNode(false) as HTMLTextAreaElement;
    probe.removeAttribute('id');
    probe.style.cssText=`position:fixed;inset:0 auto auto 0;visibility:hidden;overflow:hidden;height:0;min-height:0;width:${field.clientWidth}px`;
    probe.value=field.value.slice(0,range.start)+'\u200b';
    field.after(probe);
    const lineBottom=probe.scrollHeight;
    probe.remove();
    // The panel starts at zero height during its opening transition. Keep the
    // first matched line on screen, leaving room for a second line below.
    const lineHeight=parseFloat(getComputedStyle(field).lineHeight);
    const preceding=Math.max(0,Math.floor(field.clientHeight/lineHeight/2)-1);
    field.scrollTop=lineBottom-(preceding+1)*lineHeight;
  }

  let field:HTMLTextAreaElement;
  function launcher(){
    return field.closest('.stage-column')?.querySelector<HTMLButtonElement>('[aria-label="Notes"]');
  }
  onMount(()=>{
    const active=document.activeElement;
    if(active===launcher()||active===document.body)field.focus({preventScroll:true});
  });
  async function dismiss(){
    const origin=launcher();
    close();
    await tick();
    origin?.focus({preventScroll:true});
  }
  function key(event:KeyboardEvent){
    if(event.key!=='Escape'||event.isComposing||event.keyCode===229)return;
    event.stopPropagation();
    event.preventDefault();
    void dismiss();
  }
</script>

<div class="notes-heading">
  <label for="slide-notes">Speaker notes</label>
  <IconButton label="Close speaker notes" size="sm" onclick={dismiss}><X size={16}/></IconButton>
</div>
<textarea id="slide-notes" bind:this={field} aria-label="Speaker notes" value={editor.slide?.notes??''}
  onkeydown={key} oninput={(e)=>{if(editor.slide)editor.commit([{op:'update_slide',slideId:editor.slide.id,patch:{notes:e.currentTarget.value}}],'notes')}}
  placeholder="Add talking points, sources, or questions to resolve…"></textarea>
<style>
  .notes-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .notes-heading label{margin:0;color:var(--text-secondary);font-weight:var(--ui-weight-medium)}
  :global(.notes-panel) textarea{min-height:0;min-width:0;scroll-padding-block:4px}
  :global(.notes-panel) textarea:focus-visible{outline-offset:3px;border-radius:var(--r-sm)}
  @media(min-width:1101px) and (min-height:720px) and (pointer:fine) {
    :global(.stage-column > .notes-panel){height:clamp(150px,9.5rem,min(28dvh,320px))}
    :global(.notes-panel) textarea:focus-visible{outline-offset:5px}
  }
  @media(min-width:761px) and (hover:hover) and (pointer:fine) {
    :global(.notes-panel){padding:12px 20px 16px;gap:8px}
    @media(max-height:620px),(max-width:1100px) and (max-height:740px) {
      :global(.stage-column:has(>.notes-panel)){
        display:grid;grid-template-columns:clamp(184px,40%,320px) minmax(0,1fr);
        grid-template-rows:minmax(0,1fr) auto auto;
      }
      :global(.stage-column>.notes-panel){
        grid-area:1/1;height:auto;min-height:0;min-width:0;
        margin:4px 0 8px 12px;padding:8px 12px 12px;overflow:hidden;
        border:1px solid var(--border-subtle);border-radius:var(--r-popover);background:var(--surface-overlay);
      }
      :global(.stage-column:has(>.notes-panel)>.canvas-viewport){grid-area:1/2}
      :global(.stage-column:has(>.notes-panel)>.stage-footer){grid-area:3/1/4/-1}
      :global(.stage-column:has(>.notes-panel)>.insertion-status){grid-area:2/1/3/-1}
      :global(.editor-app .stage-column:has(>.notes-panel) .canvas-viewport .canvas-stage){padding-inline:16px}
    }
  }
</style>
