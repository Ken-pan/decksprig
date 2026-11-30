<script lang="ts">
  import {Table2,SlidersHorizontal} from '@lucide/svelte';
  import {tick} from 'svelte';
  import {Button} from './ui';
  import AsyncFeature from './AsyncFeature.svelte';
  import TableStyleChoices from './TableStyleChoices.svelte';
  import type {SlideElement} from '../core/model';
  import {editor} from '../core/editor.svelte';
  import {tableRowHeights} from '../core/table-fit';
  import {countLabel} from '../core/ui-copy';
  let {element}:{element:SlideElement}=$props();
  let open=$state(false),initialTab=$state<'data'|'style'>('data');
  const rowHeights=$derived(tableRowHeights(element));
  const neededHeight=$derived(Math.ceil(rowHeights.reduce((a,b)=>a+b,0)));
  const overflow=$derived(neededHeight>element.h+1);
  const fits=$derived(Boolean(editor.deck&&neededHeight<=editor.deck.height-element.y&&neededHeight<=20000));
  let actions:HTMLDivElement;
  const rows=$derived(element.cells?.length??0),columns=$derived(Math.max(0,...(element.cells??[]).map(row=>row.length)));
  async function fitHeight(event:MouseEvent){
    if(!fits||!overflow)return;
    const trigger=event.currentTarget as HTMLElement,ownsFocus=document.activeElement===trigger;
    editor.patch({h:neededHeight,tableStyle:{...element.tableStyle,rowHeights}});
    await tick();
    if(ownsFocus&&!trigger.isConnected&&document.activeElement===document.body)actions?.querySelector('button')?.focus();
  }
</script>
<p class="data-summary">{countLabel(rows,'row')} · {countLabel(columns,'column')}</p>
<TableStyleChoices {element} system={editor.deck?.designSystem} dense onchoose={tableStyle=>{if(!element.locked&&JSON.stringify(tableStyle)!==JSON.stringify(element.tableStyle))editor.patch({tableStyle});}}/>
<div class="table-actions" bind:this={actions}><Button variant="secondary" onclick={()=>{initialTab='data';open=true;}}><Table2 size={16}/>Data</Button><Button variant="quiet" onclick={()=>{initialTab='style';open=true;}}><SlidersHorizontal size={16}/>Customize</Button></div>
{#if overflow}
  <div class="table-fit">
    <span>{fits?'Content exceeds the table.':editor.deck&&neededHeight>editor.deck.height?'Shorten the cell text to fit the slide.':'Move the table up to fit all rows.'}</span>
    {#if fits}<Button variant="quiet" onclick={fitHeight}>Fit height</Button>{/if}
  </div>
{/if}
<p class="data-tip">Drag dividers to resize rows or columns. Select cells to copy or paste.</p>
{#if open}<AsyncFeature feature="table" props={{elementId:element.id,initialTab,onclose:()=>open=false}} modalTitle="Edit table" onclose={()=>open=false}/>{/if}
<style>.table-fit{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:var(--ui-meta);color:var(--text-secondary);line-height:var(--ui-line-reading)}.table-fit>span{flex:1 1 7rem}.data-summary,.data-tip{font-size:var(--ui-meta);color:var(--text-secondary);line-height:var(--ui-line-reading)}.table-actions{display:flex;flex-wrap:wrap;gap:8px}</style>
