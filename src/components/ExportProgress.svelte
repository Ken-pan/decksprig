<script lang="ts">
  import {Button, DialogFooter} from './ui';
  import {restoreFocus} from '../ui-focus';
  let {message, oncancel}: {message:string;oncancel:()=>void} = $props();

  function cancel(event:MouseEvent & {currentTarget:HTMLButtonElement}) {
    const dialog=event.currentTarget.closest('dialog');
    const format=dialog?.querySelector<HTMLElement>('.export-format[aria-busy="true"]');
    const options=dialog?.querySelector<HTMLElement>('.export-more > summary');
    restoreFocus(format, options);
    oncancel();
  }
</script>

<DialogFooter>
  {#snippet info()}<p role="status">{message}</p>{/snippet}
  {#snippet actions()}<Button variant="secondary" onclick={cancel}>Cancel export</Button>{/snippet}
</DialogFooter>
