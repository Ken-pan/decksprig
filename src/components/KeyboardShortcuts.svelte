<script lang="ts">
  const shortcuts = [
    ['⌘K', 'Search slides, objects, and commands'],
    ['⌘S', 'Save document'],
    ['⇧⌘\\', 'Toggle focus view'],
    ['Shift + 1 / Shift + 2', 'Fit page / Zoom to selection on canvas'],
    ['⌘Z / ⇧⌘Z / Ctrl+Y', 'Undo / Redo'],
    ['⌘D', 'Duplicate objects or selected slides'],
    ['⌘C / ⌘X / ⌘V', 'Copy / Cut / Paste objects or slides'],
    ['⇧⌘V', 'Paste objects in place'],
    ['⌘A', 'Select all objects or slides in the focused panel'],
    ['⌘G / ⇧⌘G', 'Group / Ungroup objects'],
    ['Enter', 'Enter the selected group on canvas'],
    ['Shift + Enter', 'Select the parent group'],
    ['⌘ + Click', 'Select an object inside a group'],
    ['Alt + Click', 'Choose an object at the pointer'],
    ['Shift + A', 'Add auto layout on canvas'],
    ['T / R', 'Insert text / Rectangle on canvas'],
    ['↑ ↓ ← →', 'Nudge selected objects on canvas'],
    ['Shift + Arrow key', 'Move 10 px at a time on canvas'],
    ['Space / Enter', 'Select a focused object'],
    ['Shift + Space', 'Add or remove a focused object'],
    ['Shift + F10', 'Open context menu'],
    ['Enter / F2', 'Edit selected text on canvas'],
    ['⌘F', 'Find a layer while in the Layers panel'],
    ['→', 'Reveal a layer search result in its group'],
    ['F2', 'Rename a focused layer'],
    ['↑ ↓ / Home / End', 'Navigate slides or layers'],
    ['Shift + ↑ / ↓', 'Extend the layer selection'],
    ['⌘Enter / Esc', 'Finish / Cancel text editing'],
    ['⌘B / ⌘I / ⌘U', 'Bold / Italic / Underline'],
    ['← → / Home / End', 'Move between toolbar buttons'],
    ['Shift + Click', 'Select multiple objects'],
    ['Shift + Drag', 'Constrain movement or reverse the aspect ratio lock'],
    ['Alt + Drag', 'Temporarily disable snapping'],
    ['Delete / Backspace', 'Delete selected objects or slides in the focused panel'],
    ['→ / ← / Space', 'Navigate slides while presenting'],
    ['R / P', 'Replay / Pause motion'],
    ['B / F', 'Black screen / Full screen'],
    ['Esc', 'Close panel or exit presentation'],
  ] as const;
</script>

<p class="hint">Object shortcuts apply in the canvas, layers, and object properties. Use Ctrl in place of ⌘ on Windows and Linux. Text fields, menus, and prototypes keep their own keyboard controls. Unlock objects before deleting.</p>
<div class="shortcuts-list">
  {#each shortcuts as [keys, label]}
    <div><span>{label}</span><kbd>{keys}</kbd></div>
  {/each}
</div>
