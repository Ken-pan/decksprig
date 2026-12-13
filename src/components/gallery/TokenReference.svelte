<script lang="ts">
  import { onMount } from 'svelte';
  import { Check, Copy, Search } from '@lucide/svelte';
  import { Button, EmptyState, IconButton, SearchField, SectionHeader } from '../ui';
  import { findTokens, tokenGroups } from './tokens';

  let query = $state(''), category = $state(''), input = $state<HTMLInputElement>();
  let feedback = $state(''), copied = $state(''), fallback = $state('');
  let reference: HTMLElement;
  let values = $state<Record<string, string>>({});
  const matches = $derived(findTokens(query, category));
  const count = $derived(matches.reduce((n, group) => n + group.names.length, 0));

  // Read actual browser colors (including light-dark and oklch) and lengths.
  // One observer per reference, even when showing every token.
  function readValues() {
    const next: Record<string, string> = {};
    for (const node of reference.querySelectorAll<HTMLElement>('[data-token]')) {
      const { token, kind } = node.dataset;
      if (!token) continue;
      const style = getComputedStyle(node);
      const raw = style.getPropertyValue('--' + token).trim();
      next[token] = !raw ? 'Undefined' : kind === 'color' ? style.backgroundColor
        : kind === 'type' ? style.fontSize : kind === 'radius' ? style.borderTopLeftRadius
        : kind === 'length' ? style.width : kind === 'shadow' ? style.boxShadow : raw;
    }
    values = next;
  }
  $effect(() => {
    if (matches.length) readValues();
  });
  onMount(() => {
    const observer = new MutationObserver(readValues);
    const attributes = { attributes: true, attributeFilter: ['data-theme', 'data-palette', 'data-ui-motion', 'data-ui-density'] };
    observer.observe(document.documentElement, attributes);
    observer.observe(reference.parentElement!, attributes);
    const resize = new ResizeObserver(readValues);
    resize.observe(reference);
    resize.observe(document.documentElement);
    const dark = matchMedia('(prefers-color-scheme: dark)');
    dark.addEventListener('change', readValues);
    return () => { observer.disconnect(); resize.disconnect(); dark.removeEventListener('change', readValues); };
  });
  function clear() {
    query = category = feedback = copied = fallback = '';
    input?.focus();
  }
  async function copy(name: string) {
    const text = 'var(--' + name + ')';
    try {
      await navigator.clipboard.writeText(text);
      copied = name;
      feedback = 'Copied ' + text;
      fallback = '';
    } catch {
      feedback = 'Select and copy the reference';
      fallback = text;
      copied = '';
    }
  }
</script>

<div class="reference" bind:this={reference}>
  <div class="tools">
    <div class="filters">
      <SearchField label="Search tokens" placeholder="Search tokens" bind:input bind:value={query} {count}
        onclear={() => { query = ''; input?.focus(); }}/>
      <select aria-label="Token group" bind:value={category}>
        <option value="">All groups</option>
        {#each tokenGroups as group}<option>{group.title}</option>{/each}
      </select>
    </div>
    <p role="status">{feedback} {#if fallback}<code>{fallback}</code>{/if}</p>
  </div>
  {#each matches as group (group.title)}
    <section>
      <SectionHeader title={group.title}/>
      {#each group.names as name (name)}
        {@const variable = 'var(--' + name + ')'}
        <div class="row">
          <div class="sample" aria-hidden="true">
            <span data-token={name} data-kind={group.kind} style:--sample={variable}>
              {group.kind === 'type' ? 'Aa' : ''}
            </span>
          </div>
          <code>--{name}</code>
          <code class="value">{values[name] ?? ''}</code>
          <IconButton size="sm" label={'Copy ' + variable} onclick={() => copy(name)}>
            {#if copied === name}<Check size={16}/>{:else}<Copy size={16}/>{/if}
          </IconButton>
        </div>
      {/each}
    </section>
  {:else}
    <EmptyState title="No matching tokens" icon={Search}>
      <Button onclick={clear}>Clear filters</Button>
    </EmptyState>
  {/each}
</div>

<style>
  .reference { grid-column: 1 / -1; min-width: 0; }
  .tools { position: sticky; top: 0; z-index: 1; background: var(--surface-chrome); padding-top: var(--space-3); margin-top: calc(-1 * var(--space-3)); }
  .row { scroll-margin-top: 6rem; }
  .filters { display: grid; grid-template-columns: minmax(0, 1fr) minmax(10rem, 30%); gap: var(--space-3); }
  select { min-width: 0; font-size: var(--ui-text); }
  p { min-height: 1.5em; margin: var(--space-2) 0; color: var(--text-secondary); font-size: var(--ui-label); }
  section + section { margin-top: var(--space-8); }
  section :global(.ui-section-header) { padding-bottom: var(--space-3); }
  .row { display: grid; align-items: center; grid-template-columns: 72px minmax(13rem, 1fr) minmax(0, 1.25fr) auto; gap: var(--space-3); min-height: calc(var(--control-md) + var(--space-4)); padding-block: var(--space-2); border-top: 1px solid var(--border-subtle); }
  code { font: var(--ui-label)/var(--ui-line-body) var(--font-mono); overflow-wrap: anywhere; user-select: text; }
  .value { color: var(--text-secondary); }
  .sample { display: flex; align-items: center; justify-content: center; }
  .sample span { width: 36px; height: 24px; border-radius: var(--r-item); }
  [data-kind="color"] { background: var(--sample); box-shadow: inset 0 0 0 1px var(--border-subtle); }
  .sample [data-kind="type"] { font-size: var(--sample); text-align: center; line-height: 24px; }
  .sample [data-kind="length"] { flex: none; width: var(--sample); background: var(--action-solid-bg); height: 8px; }
  .sample [data-kind="radius"] { border: 1px solid var(--border-strong); border-radius: var(--sample); background: var(--surface-sunken); }
  [data-kind="shadow"] { box-shadow: var(--sample); background: var(--surface-top); }
  .sample [data-kind="time"] { height: var(--space-1); width: calc(var(--sample) / 1ms * 0.2px); background: var(--text-secondary); }
</style>
