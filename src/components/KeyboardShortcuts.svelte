<script lang="ts">
  import SearchField from './ui/SearchField.svelte';
  import { workspaceBindings } from '../command-bindings';
  import { searchShortcuts, type ShortcutSections } from '../shortcut-search';

  let query = $state('');
  let input = $state<HTMLInputElement>();
  function resetScroll() {
    input?.closest('.modal-body')?.scrollTo({ top: 0 });
  }
  function clearSearch() {
    query = '';
    resetScroll();
    input?.focus({ preventScroll: true });
  }
  function searchKey(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !query || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    event.stopPropagation();
    clearSearch();
  }

  const sections: ShortcutSections = [
    ['Clipboard and movement', [
      ['Option + Drag', 'Duplicate objects or slide thumbnails'],
      ['Option + Shift + Drag', 'Duplicate along one axis on the canvas'],
      ['Shift + Drag', 'Constrain movement or toggle aspect ratio'],
      ['Ctrl during drag', 'Move without snapping'],
      ['Option during resize', 'Resize without snapping'],
      ['Esc', 'Cancel a drag'],
      ['⌘D', 'Duplicate objects or selected slides'],
      ['⌘D after a copy drag', 'Repeat the same offset'],
      ['⌘C / ⌘X / ⌘V', 'Copy, cut or paste'],
      ['⇧⌘V', 'Paste objects in place'],
      ['⌥⌘C / ⌥⌘V', 'Copy or paste style between similar objects'],
      ['Arrows / Shift + Arrows', 'Move objects by 1 or 10 px'],
      ['Delete / Backspace', 'Delete selected objects or slides'],
    ]],
    ['Canvas tools', [
      ['V / Esc', 'Return to selection'],
      ['T / R / O', 'Text, rectangle or ellipse'],
      ['L / Shift + L', 'Line or arrow shape'],
      ['P / Shift + T', 'Draw or insert a table'],
      ['Arrows / Enter', 'Position or place the new object'],
      ['Space + Drag / Middle drag', 'Pan a zoomed canvas'],
      ['C', 'Crop one unlocked image'],
      ['Shift + R', 'Rotate 90° clockwise'],
      ['Shift + H / Shift + V', 'Flip horizontally or vertically'],
      ['1–9 / 0', 'Set opacity to 10–90% or 100%'],
      ['Shift + G / Shift + X', 'Toggle guides or snapping'],
      ['+ / −', 'Zoom in or out'],
      ['Enter / Esc', 'Apply or cancel an image crop'],
      ['Shift + 1 / Shift + 2', 'Fit slide or zoom to selection'],
      ['Shift + 0', 'Zoom to 100%'],
      ['⌘+ / ⌘− / ⌘0', 'Zoom in, zoom out or fit'],
    ]],
    ['Select and arrange', [
      ['⌘A', 'Select all objects or slides in the active panel'],
      ['⇧⌘A', 'Clear object selection or reduce slide selection'],
      ['Tab / Shift + Tab', 'Select the next or previous canvas object'],
      ['⇧⌘H', 'Hide or reveal selected objects'],
      ['Shift + Click', 'Add or remove an object'],
      ['⌘ + Click', 'Select inside a group'],
      ['Option + Click', 'Choose an object under the pointer'],
      ['⌘G / ⇧⌘G', 'Group or ungroup'],
      ['Enter / Shift + Enter', 'Enter a group or select its parent'],
      ['Shift + A', 'Add auto layout'],
      ['⇧⌘L', 'Lock or unlock selection'],
      ['[ / ] or ⌘[ / ⌘]', 'Send backward or bring forward'],
      ['Shift + [ / ] or ⇧⌘↓ / ↑', 'Send to back or bring to front'],
      ['Option + L / C / R', 'Align left, center or right'],
      ['Option + T / M / B', 'Align top, middle or bottom'],
      ['Option + Shift + H / V', 'Distribute horizontally or vertically'],
    ]],
    ['Text editing', [
      ['Enter / F2', 'Edit selected text on the canvas'],
      ['⌘Enter / Esc', 'Finish or cancel text editing'],
      ['⌘B / ⌘I / ⌘U', 'Bold, italic or underline'],
      ['⇧⌘X', 'Strikethrough'],
      ['⇧⌘, / ⇧⌘.', 'Decrease or increase font size'],
      ['⇧⌘7 / ⇧⌘8', 'Toggle numbered or bulleted list while typing'],
      ['⌘[ / ⌘]', 'Decrease or increase paragraph indent'],
      ['Tab / Shift + Tab', 'Indent or outdent a list item'],
      ['⇧⌘L / E / R / J', 'Align text left, center, right or justify'],
      ['⌘= / ⇧⌘=', 'Toggle subscript or superscript'],
      ['⌘\\', 'Clear character formatting'],
      ['Shift + Enter', 'Insert a line break'],
      ['⇧⌘V', 'Paste plain text while typing'],
    ]],
    ['Layers and controls', [
      ['Space / Enter', 'Select a focused object'],
      ['Shift + Space', 'Add or remove a focused object'],
      ['⌘F', 'Search within Layers'],
      ['→', 'Reveal a layer match in its group'],
      ['F2', 'Rename a focused layer'],
      ['Shift + F10', 'Open the context menu'],
      ['← → / Home / End', 'Move between toolbar buttons'],
    ]],
    ['Tables', [
      ['Enter / F2', 'Enter the table or edit the current cell'],
      ['Tab / Shift + Tab', 'Move to the next or previous cell'],
      ['Shift + Arrows', 'Extend the cell selection'],
      ['⌘ + Arrows', 'Move to an edge. Add Shift to select'],
      ['⌘A', 'Select all cells'],
      ['Shift + Space / Ctrl + Space', 'Select row or column'],
      ['Option + Arrows', 'Move the selected row or column'],
      ['⌘+ / ⌘−', 'Insert after or delete a selected row or column'],
      ['⌘D / ⌘R', 'Fill down or right'],
      ['⇧⌘M', 'Merge or split cells'],
      ['⌘B / ⌘I / ⌘U / ⇧⌘X', 'Bold, italic, underline or strike through'],
      ['⇧⌘L / E / R', 'Align cell text left, center or right'],
      ['F6 / Esc', 'Focus table tools or leave cells'],
    ]],
    ['Slides and presentation', [
      ['⌘Enter / Ctrl + M', 'Insert a blank slide after this one'],
      ['Page Up / Page Down', 'Previous or next slide on the canvas'],
      ['↑ ↓ / Home / End', 'Navigate slides or layers'],
      ['Shift + ↑ / ↓', 'Extend the slide or layer selection'],
      ['Option + ↑ / ↓', 'Move selected slides earlier or later'],
      ['Option + Home / End', 'Move selected slides to the start or end'],
      ['⇧⌘H', 'Hide or unhide selected slides'],
      ['N', 'Toggle slide notes on the canvas'],
      ['Home / End', 'First or last slide'],
      ['F5', 'Present from the beginning'],
      ['⇧⌘Enter / Shift + F5', 'Present from this slide'],
      ['→ / ← / Space', 'Navigate while presenting'],
      ['Enter / Backspace', 'Next or previous step while presenting'],
      ['Number + Enter', 'Jump to a slide while presenting'],
      ['G / N', 'Show all slides or speaker view'],
      ['L / S', 'Toggle laser pointer or spotlight'],
      ['R / P', 'Replay or pause motion'],
      ['B or . / F', 'Black screen or full screen'],
      ['Esc', 'Close a panel or exit presentation'],
    ]],
    ['Document commands', workspaceBindings],
    ['Workspace', [
      ['? / ⌘/', 'Show keyboard shortcuts'],
      ['F6 / Shift + F6', 'Cycle through editor panels'],
      ['Shift + F2', 'Rename document'],
      ['⌘F', 'Find slides, objects and commands'],
      ['⇧⌘S', 'Export document'],
      ['⌘K', 'Search slides, objects and commands'],
      ['⌘,', 'Open settings'],
      ['⌘S', 'Save document'],
      ['⌘Z / ⇧⌘Z / Ctrl + Y', 'Undo or redo'],
      ['⇧⌘\\', 'Toggle focus view'],
    ]],
  ];
  const filtered = $derived(searchShortcuts(sections, query));
</script>

<div class="shortcut-search">
  <SearchField label="Search shortcuts" placeholder="Search actions or keys…" data-dialog-autofocus
    onready={node => node.focus({ preventScroll: true })} spellcheck={false} bind:input bind:value={query}
    onkeydown={searchKey} oninput={resetScroll} onclear={clearSearch} clearLabel="Clear shortcut search"
    count={filtered.reduce((n, [, rows]) => n + rows.length, 0)} />
</div>
<p class="hint">Click the canvas for drawing and alignment shortcuts. On Windows and Linux, use Ctrl for ⌘ and Alt for ⌥ Option.</p>
{#each filtered as [title, rows]}
  <section>
    <h3>{title}</h3>
    <div class="shortcuts-list">
      {#each rows as [keys, label]}
        <div><span>{label}</span><kbd>{keys}</kbd></div>
      {/each}
    </div>
  </section>
{:else}
  <p class="hint" role="status">No shortcuts found. Try an action or a key combination.</p>
{/each}

<style>
  :global(.modal-body):has(> .shortcut-search) { height: 680px; }
  .shortcut-search {
    position: sticky;
    z-index: 2;
    top: calc(-1 * var(--dialog-gutter));
    margin-top: calc(-1 * var(--dialog-gutter));
    padding-block: var(--dialog-field-gap) var(--space-3);
    background: var(--dialog-surface);
  }
  .hint { margin: 0; }
  .hint[role="status"] { margin-top: var(--dialog-section-gap); }
  section { margin-top: var(--dialog-section-gap); }
  h3 { margin: 0 0 var(--space-3); font-size: var(--ui-text); font-weight: var(--ui-weight-medium); }
  .shortcuts-list { gap: var(--space-3); }
  kbd { flex: none; align-self: start; }
</style>
