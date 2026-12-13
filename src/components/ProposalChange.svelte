<script lang="ts">
  import {Button} from './ui';
  import {Eye} from '@lucide/svelte';
  import type {PreviewTarget} from '../core/proposal-review';
  let {change,target,previewId,onpreview,disabled}: {
    change:{slide:string;target:string;before:string;after:string};
    target?:PreviewTarget; previewId:string; onpreview:(slideId:string)=>void; disabled:boolean;
  }=$props();
  const current=$derived(Boolean(target && target.id===previewId));
  const id=$props.id();
  let expanded=$state(false);
  const lengthy=$derived(change.before.length>800||change.after.length>800);
  const display=(value:string)=>expanded||value.length<=800?value:`${value.slice(0,800)}…`;
</script>
<article class="change-row" aria-label={`${change.slide} · ${change.target}`}>
  <small>{change.slide === 'Document' ? change.slide : `Current ${change.slide.toLowerCase()}`} · {change.target}</small>
  {#if change.before}<div class="diff-before"><span class="diff-label">Current</span><div id={id+"-current"} class="diff-content">{display(change.before)}</div></div>{/if}
  <div class="diff-after"><span class="diff-label">Proposed</span><div id={id+"-proposed"} class="diff-content">{display(change.after)}</div></div>
  {#if lengthy}<Button variant="quiet" size="sm" aria-expanded={expanded} aria-controls={(change.before?id+"-current ":"")+id+"-proposed"} onclick={()=>expanded=!expanded}>{expanded?'Show less':'Show full change'}</Button>{/if}
  {#if target}
    {@const action = `${current?'Viewing':'Preview'} slide ${target.index+1}`}
    <Button size="sm" variant={current?'secondary':'quiet'} aria-label={`${action} · ${change.target}`}
      aria-current={current?'page':undefined} {disabled} onclick={()=>onpreview(target.id)}>
      <Eye size={14} aria-hidden="true"/>{action}
    </Button>
  {/if}
</article>
<style>
  article{min-width:0;overflow-wrap:anywhere;white-space:normal}
  .diff-content{white-space:pre-wrap}
  article :global(button){margin-top:8px;max-width:100%}
  @media(max-width:760px),(pointer:coarse){article :global(button){min-height:44px}}
</style>
