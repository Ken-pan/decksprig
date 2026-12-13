<script lang="ts">
  import {preparePopover, revealPopover, watchPopover} from './popover-layout';
  import { type Component, type Snippet } from 'svelte';
  import { Check, ChevronDown } from '@lucide/svelte';
  import Button from './Button.svelte';
  import { positionFloating } from '../../ui-viewport';
  import { toolbarAnchor } from './toolbar-anchor';
  import {popoverFocus} from '../../ui-focus';
  type Item = {label: string; icon?: Component<any>; shortcut?: string; checked?: boolean; disabled?: boolean; divider?: boolean; tone?: 'danger'; onselect: (event?: MouseEvent) => void};
  let {label, items, disabled = false, busy = false, active = false, iconOnly = false, children, class: className = ''}: {label: string; items: Item[]; disabled?: boolean; busy?: boolean; active?: boolean; iconOnly?: boolean; children?: Snippet; class?: string} = $props();
  const id = $props.id();
  let menu = $state<HTMLDivElement>();
  let trigger = $state<HTMLDivElement>();
  let open = $state(false);
  let fromEnd = false;
  let search = '', searchedAt = 0;
  export function toggle() { if (!disabled && !busy) menu?.togglePopover(); }
  const buttons = () => Array.from(menu?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
  function position() {
    if (!menu?.matches(':popover-open') || !trigger || !open) return;
    const {bounds, align} = toolbarAnchor(trigger);
    positionFloating(menu, bounds, {align, preferredHeight: menu.scrollHeight});
  }
  function beforeToggle(event: ToggleEvent) {
    open = event.newState === 'open';
    if (!menu) return;
    preparePopover(menu, open);
    search = '';
    if (!open) fromEnd = false;
  }
  async function toggled(event: ToggleEvent) {
    open = event.newState === 'open';
    if (!open || !menu || !await revealPopover(menu, position)) return;
    menu.scrollTop = fromEnd ? menu.scrollHeight : 0;
    const controls = buttons();
    (controls[fromEnd ? controls.length - 1 : 0] ?? menu).focus({preventScroll: true});
    fromEnd = false;
  }
  function select(item: Item, event: MouseEvent) { menu?.hidePopover(); trigger?.querySelector('button')?.focus({preventScroll: true}); item.onselect(event); }
  function key(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); menu?.hidePopover(); trigger?.querySelector('button')?.focus({preventScroll:true}); return; }
    const controls = buttons(), index = controls.indexOf(event.target as HTMLButtonElement);
    if (event.key.length === 1 && event.key !== ' ') {
      const now = performance.now(); search = now - searchedAt < 700 ? search + event.key : event.key; searchedAt = now;
      const prefix = [...search].every(letter => letter === search[0]) ? search[0] : search;
      const ordered = [...controls.slice(index + 1), ...controls.slice(0, index + 1)];
      const next = ordered.find(button => button.querySelector('span')?.textContent?.trim().toLocaleLowerCase().startsWith(prefix.toLocaleLowerCase()));
      if (next) { event.preventDefault(); event.stopPropagation(); next.focus(); }
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    controls[event.key === 'Home' ? 0 : event.key === 'End' ? controls.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + controls.length) % controls.length]?.focus();
  }
  $effect(() => {
    if (open && menu) return watchPopover(menu, trigger, position);
  });
</script>

<div class="ui-action-menu-trigger {className}" class:icon-only={iconOnly} bind:this={trigger}>
  <Button {disabled} {busy} kind={iconOnly ? 'icon' : 'text'} class={active ? 'active' : ''} aria-label={label} title={label} aria-haspopup="menu" aria-controls={id} aria-expanded={open} popovertarget={id} onkeydown={event => { if (!event.isComposing && event.keyCode !== 229 && !event.altKey && !event.ctrlKey && !event.metaKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); fromEnd = event.key === 'ArrowUp'; menu?.showPopover(); } }}>
    {@render children?.()}{#if !iconOnly}<ChevronDown data-ui-marker size={14} aria-hidden="true" />{/if}
  </Button>
</div>
<div id={id} bind:this={menu} use:popoverFocus={{nativeTab:true,close:()=>menu?.hidePopover(),origin:()=>trigger?.querySelector('button')}} popover="auto" class="ui-action-menu" role="menu" tabindex="-1" aria-label={label} inert={!open} onbeforetoggle={beforeToggle} ontoggle={toggled} onkeydown={key}>
  {#each items as item}
    {#if item.divider}<div class="ui-menu-divider" role="separator"></div>{/if}
    <button type="button" role={item.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.checked} tabindex="-1" data-tone={item.tone} disabled={item.disabled} onclick={event => select(item,event)}>
      {#if item.icon}<item.icon size={16} aria-hidden="true" />{/if}<span>{item.label}</span>{#if item.checked}<Check data-ui-marker size={14} aria-hidden="true" />{/if}{#if item.shortcut}<kbd>{item.shortcut}</kbd>{/if}
    </button>
  {/each}
</div>
