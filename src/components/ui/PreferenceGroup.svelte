<script lang="ts">
  import type { Snippet } from 'svelte';

  let { title, hint, detail, inline = false, children }: {
    title: string; hint?: string; detail?: string; inline?: boolean; children: Snippet;
  } = $props();
  const id = $props.id();
</script>

<section class="ui-preference" aria-labelledby={id}>
  <div class="layout" class:inline>
    <div class="caption">
      <div class="heading">
        <h4 {id}>{title}</h4>
        {#if detail}<span>{detail}</span>{/if}
      </div>
      {#if hint}<p>{hint}</p>{/if}
    </div>
    <div class="controls">{@render children()}</div>
  </div>
</section>

<style>
  .ui-preference { container: preference / inline-size; min-width: 0; }
  .layout, .controls { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--ui-field-gap); }
  .heading { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-2); }
  h4, span, .caption p { margin: 0; font-size: var(--ui-label); line-height: var(--ui-line-body); overflow-wrap: anywhere; color: var(--text-secondary); }
  h4 { font-weight: var(--ui-weight-medium); }
  span { color: var(--text-primary); }
  .caption p { margin-top: var(--space-1); }
  @container preference (min-width: 27rem) {
    .inline { grid-template-columns: minmax(0, 1fr) minmax(15rem, 48%); align-items: center; gap: var(--dialog-section-gap); }
    h4 { font-size: var(--ui-text); color: var(--text-primary); }
  }
</style>
