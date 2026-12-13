<script lang="ts">
  import Dialog from './Dialog.svelte';
  import TableVisual from './TableVisual.svelte';
  import {Button,DialogStack} from './ui';
  import {editor} from '../core/editor.svelte';
  import {confirmMergedTableCopy,type TableMergeCopyReview} from '../core/table-merge-copy';
  import {objectAction} from '../editor-focus';
  import {restoreFocus} from '../ui-focus';
  import {portalToBody} from '../ui-portal';
  import type {DesignSystem} from '../core/design-system-schema';
  let {review,system,returnToCell,onclose}:{review:TableMergeCopyReview;system?:DesignSystem;returnToCell:()=>HTMLElement|undefined;onclose:()=>void}=$props();
  let dialog=$state<HTMLDialogElement>(),host=$state<HTMLDivElement>(),width=$state(420),error=$state(''),portalReady=$state(false);
  function mountPortal(node:HTMLElement){
    const portal=portalToBody(node);
    portalReady=true;
    return portal;
  }
  const scale=$derived(Math.min(1,width/review.preview.w));
  const background=$derived(editor.deck?.slides.find(slide=>slide.id===review.slideId)?.background??'#ffffff');
  const stale=$derived(editor.deck?.id!==review.documentId||editor.deck?.revision!==review.baseRevision);
  function returnFocus(){
    if(editor.selected[0]===review.sourceId){
      const cell=returnToCell();
      if(cell?.isConnected)return cell;
    }
    return document.querySelector<HTMLElement>(`.canvas-stage .slide-element[data-element-id="${CSS.escape(editor.selected[0]??review.sourceId)}"]`)??undefined;
  }
  function dismiss(){
    const origin=returnFocus();
    // Release the top layer before the portaled wrapper is removed.
    dialog?.close();
    onclose();
    restoreFocus(origin);
  }
  async function create(){
    if(stale)return;
    try{await objectAction(()=>{const id=confirmMergedTableCopy(editor,review);if(id)dismiss();else error=editor.error||'The copy could not be created. Review the table again.';});}
    catch(e){error=e instanceof Error?e.message:'The copy could not be created. Review the table again.';}
  }
  $effect(()=>{
    const preview=host;
    if(!preview)return;
    const measure=()=>width=preview.clientWidth;
    const observer=new ResizeObserver(measure);
    observer.observe(preview);
    measure();
    return()=>observer.disconnect();
  });
</script>
<div use:mountPortal>
{#if portalReady}
<Dialog bind:element={dialog} title="Merge in an editable copy" subtitle={`Cells ${review.rangeLabel}`} onclose={dismiss} {returnFocus}>
  <DialogStack>
    <p>Your original table stays unchanged. The copy uses editable cell layers when sent to Figma, without native table tools or animations. Some text styling may differ.</p>
    {#if review.hiddenValueCount}<p>{review.hiddenValueCount} {review.hiddenValueCount===1?'value is':'values are'} covered by the merge. Split the cells to restore them.</p>{/if}
    <div class="merge-copy-preview" bind:this={host} role="img" aria-label={`Merged table preview, cells ${review.rangeLabel}`}>
      <div class="merge-copy-extent" style:background={background} style:height={`${review.preview.h*scale}px`}>
        <div class="merge-copy-table" style:width={`${review.preview.w}px`} style:height={`${review.preview.h}px`} style:transform={`scale(${scale})`} style:line-height={review.preview.lineHeight} style:letter-spacing={`${review.preview.letterSpacing}px`}><TableVisual onlineFonts={editor.deck?.onlineFonts} element={review.preview} {system}/></div>
      </div>
    </div>
    {#if stale}<p role="status">The document changed. Close this preview and review the merge again.</p>{/if}
    {#if error}<p role="alert">{error}</p>{/if}
  </DialogStack>
  {#snippet actions()}<Button onclick={dismiss}>Cancel</Button><Button variant="primary" disabled={stale} onclick={create}>Create merged copy</Button>{/snippet}
</Dialog>
{/if}
</div>
<style>
  p{margin:0;line-height:var(--ui-line-reading)}.merge-copy-preview{width:100%;overflow:hidden;border:1px solid var(--border-default);box-sizing:border-box;border-radius:var(--r-item)}.merge-copy-extent{position:relative;min-height:1px;color-scheme:light;forced-color-adjust:none}.merge-copy-table{position:absolute;top:0;left:0;transform-origin:top left}

  @media(forced-colors:active){.merge-copy-preview{border-color:CanvasText}}
</style>
