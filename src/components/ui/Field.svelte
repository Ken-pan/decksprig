<script lang="ts">
  import type { Snippet } from 'svelte';
  type Control = { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true };
  let { label, hint, error, density = 'default', children }: {
    label: string; hint?: string | Snippet; error?: string;
    density?: 'compact' | 'default' | 'spacious'; children: Snippet<[Control]>;
  } = $props();
  const id = $props.id();
  const description = $derived([hint && id+'-hint', error && id+'-error'].filter(Boolean).join(' ') || undefined);
</script>

<div class="ui-field" data-density={density}>
  <label for={id}>{label}</label>
  {@render children({ id, 'aria-describedby': description, 'aria-invalid': error ? true : undefined })}
  {#if hint}<p id="{id}-hint" class="hint">{#if typeof hint === 'string'}{hint}{:else}{@render hint()}{/if}</p>{/if}
  {#if error}<p id="{id}-error" role="alert">{error}</p>{/if}
</div>

<style>
  .ui-field { display: grid; grid-template-columns: minmax(0,1fr); gap: var(--ui-field-gap, var(--space-2)); min-width: 0; }
  .ui-field[data-density="compact"] { gap: var(--space-1); }
  .ui-field[data-density="spacious"] { gap: var(--space-3); }
  label, p { color: var(--text-secondary); font-size: var(--ui-label); line-height: var(--ui-line-body); overflow-wrap: anywhere; margin: 0; }
  .ui-field > :global(:is(input,textarea,select)) { min-height: var(--control-md); font-size: var(--ui-text); }
  .ui-field > :global([aria-invalid="true"]) { border-color: var(--danger-text); }
  p[role="alert"] { color: var(--danger-text); }
</style>
