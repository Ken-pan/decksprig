<script lang="ts">
  import type { Snippet } from 'svelte';
  import SegmentedControl from './SegmentedControl.svelte';
  import { dialogPane } from './dialog-gutter';

  let { kind, disabled, tab = $bindable(), children }: {
    kind: 'Chart' | 'Table'; disabled: boolean; tab: 'data' | 'style'; children: Snippet;
  } = $props();
  let pane: HTMLDivElement;

  function switchView(value: string) {
    tab = value === 'style' ? 'style' : 'data';
    pane.scrollTop = 0;
  }
</script>

<section class="dialog-pane-controls" aria-label="{kind} settings">
  <div class="view-picker">
    <SegmentedControl label="{kind} editor view" value={tab} {disabled}
      options={[{value:'data',label:'Data'},{value:'style',label:'Style'}]} onchange={switchView} />
  </div>
  <div class="dialog-pane {kind.toLowerCase()}-controls" bind:this={pane} use:dialogPane>
    <fieldset {disabled}>{@render children()}</fieldset>
  </div>
</section>

<style>
  /* Only the fields scroll. Focused controls cannot slide under the view picker. */
  section { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
  .view-picker { flex: none; padding: var(--dialog-gutter) var(--dialog-gutter) var(--space-2); }
  .view-picker :global(.seg) { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); width: 100%; }
  .dialog-pane { flex: 1; min-height: 0; padding-block-start: var(--space-2); }
  fieldset { display: flex; flex-direction: column; gap: var(--dialog-field-gap); min-width: 0; padding: 0; margin: 0; border: 0; }
  @media(max-width:760px) {
    .dialog-pane-controls { border-left: 0; border-top: 1px solid var(--dialog-divider); flex: none; }
    .dialog-pane { overflow: visible; flex: none; }
  }
</style>
