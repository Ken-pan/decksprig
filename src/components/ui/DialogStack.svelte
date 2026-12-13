<script lang="ts">
  import type { Snippet } from 'svelte';

  let { children, spacing = 'fields', class: className = '' }: {
    children: Snippet;
    spacing?: 'related' | 'fields' | 'sections';
    class?: string;
  } = $props();
</script>

<div class="dialog-stack {className}" data-spacing={spacing}>
  {@render children()}
</div>
