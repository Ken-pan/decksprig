<script lang="ts">
  import type { Component } from 'svelte';
  import { choiceTabStop, navigateChoice } from './exclusive-choice';
  type Option = {value:string;label:string;icon?:Component<any>;description?:string;disabled?:boolean};
  let {label,options,value='',disabled=false,icons=false,onchange}: {label:string;options:readonly Option[];value?:string;disabled?:boolean;icons?:boolean;onchange:(value:string)=>void}=$props();
  const id=$props.id();
  const tabStop = $derived(choiceTabStop(options, value));
  function choose(next: string) {
    if (!disabled && next !== value) onchange(next);
  }
</script>
<div class="property-choice" class:icon-choices={icons} role="radiogroup" aria-label={label} aria-disabled={disabled}>
  {#each options as option,index (option.value)}<button type="button" role="radio" aria-checked={value===option.value} aria-label={option.label} aria-describedby={option.description?`${id}-${index}-help`:undefined} disabled={disabled||option.disabled} tabindex={tabStop === option.value ? 0 : -1} onclick={()=>choose(option.value)} onkeydown={navigateChoice}>
    {#if option.icon}<option.icon size={16} aria-hidden="true" />{/if}<span>{option.label}</span>
  </button>{#if option.description}<span id={`${id}-${index}-help`} class="sr-only">{option.description}</span>{/if}{/each}
</div>
<style>
  .property-choice{display:flex;align-items:stretch;flex-wrap:wrap;gap:2px;padding:2px;border-radius:var(--r-control);background:var(--field-surface);min-width:0}
  button{display:flex;align-items:center;justify-content:center;gap:6px;flex:1 1 auto;min-width:min-content;min-height:var(--property-choice-height,32px);padding:4px 8px;border:0;border-radius:var(--r-sm);background:transparent;color:var(--text-secondary);font:inherit;font-size:var(--ui-label);line-height:var(--ui-line-body);cursor:pointer}
  button :global(svg){flex:none}
  button[aria-checked='true']{background:var(--state-selected);color:var(--text-link)}
  button[aria-checked='true']:enabled{background:var(--control-selected-surface);color:var(--control-selected-text);font-weight:var(--ui-weight-medium)}
  button:focus-visible{outline:2px solid var(--accent-line);outline-offset:0}
  button:disabled{cursor:default}
  @media(hover:hover) and (pointer:fine){
    button:not(:disabled):hover{background:var(--state-hover)}
    button[aria-checked='true']:not(:disabled):hover{background:var(--control-selected-hover)}
  }
  button:not(:disabled):active{background:var(--state-active)}
  button[aria-checked='true']:not(:disabled):active{background:var(--control-selected-active)}
  .icon-choices button{flex:1;min-width:32px;padding:6px}
  .icon-choices button>span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  @media(max-width:760px),(pointer:coarse){button{min-height:44px}.icon-choices button{flex-direction:column;min-width:44px;gap:2px;padding:4px}.icon-choices button>span{position:static;width:auto;height:auto;overflow:visible;clip-path:none;white-space:normal;font-size:var(--ui-meta);line-height:var(--ui-line-control)}}
  @media(forced-colors:active){button[aria-checked='true']{outline:1px solid Highlight;outline-offset:-2px}}
</style>
