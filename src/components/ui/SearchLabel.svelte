<script lang="ts">
  import {labelParts} from '../../core/search-text';
  let {value,query,documentTitle=false}:{value:string;query:string;documentTitle?:boolean}=$props();
  const parts=$derived(labelParts(value,query,documentTitle));
</script>

{#if parts}
  <span class="sr-only">{value}</span>
  <span class="excerpt" class:wrap={documentTitle} aria-hidden="true">
    {#if parts.before}<span class="lead">{parts.before}</span>{/if}
    <span class="hit">{#if parts.match}<mark>{parts.match}</mark>{/if}{parts.after}</span>
  </span>
{:else}{value}{/if}

<style>
  .excerpt { display:flex;min-width:0 }
  .wrap { flex-wrap:wrap }
  .lead,.hit { white-space:pre;overflow:hidden;text-overflow:ellipsis;min-width:0 }
  .hit { flex:none;max-width:100% }
  mark { background:var(--control-selected-surface);color:var(--text-primary);border-radius:3px;font-weight:var(--ui-weight-medium) }
  @media(forced-colors:active){mark{text-decoration:underline}}
</style>
