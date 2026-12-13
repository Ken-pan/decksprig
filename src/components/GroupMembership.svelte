<script lang="ts">
  import {editor} from '../core/editor.svelte';
  import {groupExitOptions} from '../core/group-exit';
  import {moveOutOfGroup} from '../group-exit-actions';
  import {ExitGroupIcon} from './icons/workspace-icons';
  import InspectorSection from './InspectorSection.svelte';
  import {Button} from './ui';
  let {standalone=false}:{standalone?:boolean}=$props();
  let open=$state(false);
  let options=$derived(editor.slide?groupExitOptions(editor.slide,editor.selected,editor.selectionScope):undefined);
  let name=$derived(options?.parent?editor.slide?.autoLayouts?.find(l=>l.id===options!.parent)?.name??editor.slide?.groups?.find(g=>g.id===options!.parent)?.name??'Group':'Multiple groups');
  let flow=$derived(Boolean(options?.destination&&editor.slide?.autoLayouts?.some(l=>l.id===options!.destination)));
</script>
{#if options?.available}
  {#snippet actions(current:NonNullable<typeof options>)}
    <Button variant="quiet" size="sm" disabled={Boolean(current.parent?current.out.reason:current.slide.reason)} onclick={()=>moveOutOfGroup(!current.parent)}><ExitGroupIcon size={16}/>{current.parent?'Move out of group':'Move to slide'}</Button>
    <p class="hint">{current.parent?current.out.reason??(flow?'Move up one level and follow the parent layout.':current.destination?'Move up one level and keep the current position.':'Keep the current position on the slide.'):current.slide.reason??'Keep the current position on the slide.'}</p>
  {/snippet}
  {#if standalone}
    <div class="group-membership">
      <InspectorSection compact title={`In ${name}`} label="Group membership" bind:open>
        {@render actions(options)}
      </InspectorSection>
    </div>
  {:else}
    <div class="group-membership inline" role="group" aria-label="Group membership">
      <p class="hint membership-parent">In <span title={name}>{name}</span></p>
      {@render actions(options)}
    </div>
  {/if}
{/if}
<style>
  .group-membership.inline{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0}
  .group-membership .hint{margin:0}.membership-parent{max-width:100%;overflow-wrap:anywhere}
  .group-membership :global(button){max-width:100%}

  @media(max-width:760px),(pointer:coarse){.group-membership :global(button){min-height:44px}}
</style>
