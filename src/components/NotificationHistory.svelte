<script lang="ts">
  import {tick} from 'svelte';
  import {restoreFocus} from '../ui-focus';
  import { Info } from '@lucide/svelte';
  import { editor } from '../core/editor.svelte';
  import { Button, EmptyState } from './ui';
  import Notice from './ui/Notice.svelte';
  let empty=$state<HTMLDivElement>();
  async function clearHistory(){
    editor.noticeHistory=[];
    await tick();
    if(document.activeElement===document.body&&empty?.isConnected)restoreFocus(empty);
  }
</script>

{#if editor.noticeHistory.length}
  <div class="history-toolbar">
    <p class="hint">Up to 20 recent notifications from this session.</p>
    <Button variant="quiet" onclick={clearHistory}>Clear history</Button>
  </div>
  <ol class="notification-history">
    {#each editor.noticeHistory as entry (entry.id)}
      <li><Notice tone={entry.tone} message={entry.message} live={false}/><time datetime={new Date(entry.time).toISOString()}>{new Date(entry.time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}</time></li>
    {/each}
  </ol>
{:else}
  <div class="history-empty" tabindex="-1" bind:this={empty}>
    <EmptyState icon={Info} title="No recent notifications" description="Notifications appear here as you work."/>
  </div>
{/if}

<style>
  .history-toolbar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 12px;margin-bottom:12px}
  .history-toolbar p{margin:0}
  .notification-history{list-style:none;padding:0;margin:0;gap:12px}
  .history-empty:focus-visible{outline-offset:-2px;border-radius:var(--r-control)}
</style>
