<script lang="ts">
  import { tick } from 'svelte';
  import { Clipboard, Maximize2, Upload } from '@lucide/svelte';
  import Button from './Button.svelte';
  import ButtonGroup from './ButtonGroup.svelte';
  import Field from './Field.svelte';

  let {
    kind, importing, expanded = $bindable(false), pasteOpen = $bindable(false),
    paste = $bindable(''), onfile, onreplace
  }: {
    kind: 'Chart' | 'Table'; importing: boolean; expanded: boolean;
    pasteOpen: boolean; paste: string;
    onfile: (file: File) => Promise<void>; onreplace: (text: string) => void;
  } = $props();
  const id = $props.id();
  let root: HTMLDivElement;
  let input: HTMLInputElement;
  let textarea = $state<HTMLTextAreaElement>();
  async function togglePaste() {
    pasteOpen = !pasteOpen;
    await tick();
    if (pasteOpen) textarea?.focus();
    else root?.querySelector<HTMLButtonElement>('[data-paste-trigger]')?.focus();
  }
  function chooseFile() {
    const file = input.files?.[0];
    input.value = '';
    if (file) void onfile(file);
  }
</script>

<div class="ui-data-tools" bind:this={root}>
  <ButtonGroup label="{kind} data tools">
    <Button busy={importing} onclick={() => input.click()}><Upload size={16}/>Import CSV</Button>
    <Button data-paste-trigger aria-expanded={pasteOpen} aria-controls={pasteOpen ? id : undefined} onclick={togglePaste}><Clipboard size={16}/>Paste data</Button>
    <Button class="expand-data" aria-pressed={expanded} onclick={() => expanded = !expanded}>
      <Maximize2 size={16}/>{expanded ? 'Show preview' : 'Expand data'}
    </Button>
    <input hidden type="file" bind:this={input} aria-label="{kind} CSV file" onchange={chooseFile}
      accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" />
  </ButtonGroup>
  {#if pasteOpen}
    <div {id} class="paste-data">
      <Field label="Data" hint={kind === 'Chart'
        ? 'Include a header row with the category and series names. This replaces data and keeps chart styling.'
        : 'CSV or TSV replaces all cells. Empty cells and quoted line breaks are kept.'}>
        {#snippet children(control)}
          <textarea {...control} bind:this={textarea} bind:value={paste} rows="5"
            aria-label={kind === 'Chart' ? 'Paste chart data' : 'Paste table data'}
            placeholder={kind === 'Chart' ? 'Category,Revenue,Cost\nQ1,32,24\nQ2,48,36' : 'Item\tDescription\tStatus\nResearch\tCustomer interviews\tComplete'}></textarea>
        {/snippet}
      </Field>
      <ButtonGroup label="Paste actions">
        <Button variant="secondary" disabled={!paste.trim()} onclick={() => onreplace(paste)}>Replace data</Button>
        <Button onclick={togglePaste}>Close paste</Button>
      </ButtonGroup>
    </div>
  {/if}
</div>

<style>
  .ui-data-tools, .paste-data { display: grid; gap: var(--space-3); min-width: 0; }
  .ui-data-tools :global(.ui-button) { padding-inline: var(--space-2); }
  textarea { resize: vertical; background: var(--field-surface); border-color: var(--field-border); }
  @media(max-width:760px) { .ui-data-tools :global(.expand-data) { display: none; } }
</style>
