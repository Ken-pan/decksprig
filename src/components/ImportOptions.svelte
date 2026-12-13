<script lang="ts">
  import {Button, Field, Disclosure, DialogStack, SegmentedControl} from './ui';
  import { Upload } from '@lucide/svelte';
  import {isBrowserEdition} from '../core/runtime';
  let {cloudTab,cloudUrl,cloudToken,busy,documentImportBusy,onTab,onUrl,onToken,onChooseFile,onImport}: {
    cloudTab:string;cloudUrl:string;cloudToken:string;busy:string;documentImportBusy:boolean;
    onTab:(tab:string)=>void;onUrl:(value:string)=>void;onToken:(value:string)=>void;onChooseFile:()=>void;onImport:()=>void;
  }=$props();
</script>
<DialogStack class="import-options ui-control-surface ui-property-surface">
      <SegmentedControl class="import-tabs" label="Import source" options={[{value:'file',label:'Local file'},{value:'figma',label:'Figma'},{value:'google',label:'Google Slides'}]} value={cloudTab} disabled={Boolean(busy)} onchange={onTab}/>
      {#if cloudTab === 'file'}
        <button class="import-drop" aria-busy={documentImportBusy || undefined} aria-disabled={documentImportBusy || undefined} onclick={()=>{if(!busy)onChooseFile();}} disabled={Boolean(busy) && !documentImportBusy}>{#if documentImportBusy}<span class="spinner" aria-hidden="true"></span>{:else}<Upload size={16} />{/if}<strong>Choose file</strong><span>{isBrowserEdition?'PowerPoint .pptx · PDF · Deck .deck.json':'PowerPoint .pptx · Keynote .key · PDF · Deck .deck.json'}</span></button>
        <Disclosure label="Import help">
          <p class="import-help">PowerPoint imports editable content. PDF keeps page images and extracts text.</p>
          <p class="import-help">{isBrowserEdition?'Export Keynote to PowerPoint or PDF first.':'Keynote files require Keynote on this Mac.'}</p>
          <p class="import-help">Figma .deck.json exports and Broadser board JSON are also supported.</p>
          <Disclosure label="Figma export plugin"><p class="import-help">Load <code>plugins/figma-export/manifest.json</code> as a development plugin in Figma, then export a .deck.json file.</p></Disclosure>
        </Disclosure>
      {:else}
        <Field label="File link">{#snippet children(control)}<input {...control} class="ui-property-input" aria-label="File link to import" disabled={Boolean(busy)} value={cloudUrl} oninput={event=>onUrl(event.currentTarget.value)} placeholder={cloudTab === 'figma' ? 'https://www.figma.com/slides/…' : 'https://docs.google.com/presentation/d/…'} />{/snippet}</Field>
        <Field label="Access token" hint="Used for this import only. Cleared on success or close.">{#snippet children(control)}<input {...control} class="ui-property-input" aria-label={cloudTab === 'figma' ? 'Figma access token' : 'Google OAuth access token'} type="password" disabled={Boolean(busy)} value={cloudToken} oninput={event=>onToken(event.currentTarget.value)} autocomplete="off" />{/snippet}</Field>
        <Disclosure label="Token help"><p class="import-help">{cloudTab === 'figma' ? 'Use a Figma token with read access to this file.' : 'Use an OAuth token with presentations.readonly access.'}</p></Disclosure>
        <Button variant="primary" busy={documentImportBusy} disabled={(Boolean(busy) && !documentImportBusy) || !cloudUrl.trim() || !cloudToken.trim()} onclick={onImport}>{#if !documentImportBusy}<Upload size={16} aria-hidden="true" />{/if}Import {cloudTab === 'figma' ? 'Figma' : 'Google Slides'}</Button>
      {/if}
</DialogStack>
<style>
  :global(.import-options .import-tabs) { width: 100%; display: flex; margin: 0; }
  :global(.import-options .import-tabs > button) { flex: 1; min-width: 0; white-space: normal; padding-inline: var(--space-2); }
  .import-drop {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    padding: var(--space-8) var(--dialog-field-gap);
    border: 1px dashed var(--border-strong);
    border-radius: var(--r-panel);
    background: var(--field-surface);
    color: var(--text-primary);
  }
  .import-drop:hover { background: var(--field-surface-hover); }
  .import-drop strong { font-size: var(--ui-body); }
  .import-drop > :global(svg), .import-drop > span, .import-help { color: var(--text-secondary); font-size: var(--ui-label); }
  .import-help { margin: 0; line-height: var(--ui-line-reading); }
  .import-help code { overflow-wrap: anywhere; }
</style>
