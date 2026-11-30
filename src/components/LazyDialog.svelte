<script lang="ts">
  import type {ComponentProps} from 'svelte';
  import type DialogView from './Dialog.svelte';
  const props:ComponentProps<typeof DialogView>=$props();
  const view=import('./Dialog.svelte');
</script>

{#await view}
  <output>Opening {props.title}…</output>
{:then module}
  <module.default {...props}/>
{:catch}
  <div role="alert">
    <!-- svelte-ignore a11y_invalid_attribute (The empty reference reloads the current document address.) -->
    <a href="">Reload to reopen this view</a>
  </div>
{/await}

<style>
  output,div{
    position:fixed;
    inset:auto 12px 12px auto;
    max-width:calc(100% - 24px);
    padding:12px 16px;
    border:1px solid var(--dialog-border);
    border-radius:var(--r-popover);
    background:var(--surface-overlay);
    color:var(--text-primary);
    z-index:100;
    font-size:var(--ui-label);
  }
  div{text-decoration:underline}
  @media(forced-colors:active){output,div{border-color:CanvasText}}
</style>
