<script lang="ts">
  import { FileText, Presentation, Globe, Eye, EyeOff } from '@lucide/svelte';
  import { Button, Checkbox, Disclosure, SegmentedControl } from './ui';
  import Notice from './ui/Notice.svelte';
  import type {Deck} from '../core/model';
  import {exportSelection} from '../core/export-scope';
  import {countLabel} from '../core/ui-copy';
  import ExportPreview from './ExportPreview.svelte';
  import { editor } from '../core/editor.svelte';
  import { htmlDownloadNotice } from './export-html-scope';
  let {exportView, referenceComplete, hasGoogleSource, hasKeynote, hasNativeSource, busy, exportKind, onView, onExport, onAttachSource}: {
    exportView: 'editable' | 'reference'; referenceComplete: boolean; hasGoogleSource: boolean; hasKeynote: boolean; hasNativeSource: boolean;
    busy: string; exportKind: string; onView: (value: 'editable' | 'reference') => void; onExport: (kind: string, excludeHtmlDetails?: boolean, select?: (deck: Deck) => Deck) => void; onAttachSource: () => void;
  } = $props();
  type Format = {id: string; title: string; detail: string; suffix: string; logo?: string};
  const reference = $derived(exportView === 'reference');
  const source = $derived(editor.deck!);
  const multiple = $derived(editor.selectedSlides.length > 1);
  let range = $state(editor.selectedSlides.length > 1 ? 'selected' : 'all');
  const select = $derived(range === 'all' ? undefined : exportSelection(source, range === 'current' ? [editor.activeId] : editor.selectedSlides));
  const deck = $derived(select ? select(source) : source);
  const slideCount = $derived(deck.slides.length);
  const hasHidden = $derived(source.slides.some(slide => slide.hidden));
  const hiddenCount = $derived(deck.slides.filter(slide => slide.hidden).length);
  const visibleCount = $derived(slideCount - hiddenCount);
  const rangeOptions = $derived([
    {value: 'all', label: 'All (' + source.slides.length + ')'},
    {value: 'current', label: 'Current'},
    ...(multiple ? [{value: 'selected', label: 'Selected (' + editor.selectedSlides.length + ')'}] : []),
  ]);
  const visibilityId = $props.id();
  const htmlNoticeId = `${visibilityId}-html`;
  let excludeHtmlDetails = $state(false);
  const htmlNotice = $derived(htmlDownloadNotice(deck, excludeHtmlDetails));
  function describedBy(format: string) {
    const ids: string[] = [];
    if (hasHidden && ['pdf','html','json','pptx','potx'].includes(format)) ids.push(visibilityId);
    if (format === 'html' && htmlNotice) ids.push(htmlNoticeId);
    return ids.join(' ') || undefined;
  }
  const fullDocumentOptions = $derived(new Intl.ListFormat('en-US').format([
    'document backups', ...(hasGoogleSource ? ['Google Slides'] : []), ...(hasKeynote ? ['Keynote'] : []),
  ]));
  const formats: Format[] = $derived([
    {id: 'json', title: 'Deck file', detail: 'Complete Decksprig document', suffix: '.deck.json'},
    ...(!reference?[{id:'figma',title:'Figma Slides',detail:'Import with the Figma plugin',suffix:'.figma.deck.json'}]:[]),
    {id: 'pptx', title: 'PowerPoint', detail: reference ? 'Slides as images' : 'Editable slides', suffix: '.pptx'},
    ...(!reference?[{id:'potx',title:'PowerPoint template',detail:'Reusable PowerPoint layout',suffix:'.potx'}]:[]),
    ...(!select && hasGoogleSource && !reference ? [{id: 'google', title: 'Google Slides', detail: 'Text & slide visibility', suffix: 'Copy'}] : []),
    ...(!select && hasKeynote ? [{id: 'keynote', title: 'Keynote', detail: reference ? 'Slides as images' : hasNativeSource ? 'Keep native text edits' : 'Edit in Keynote', suffix: '.key'}] : []),
    {id: 'pdf', title: 'PDF', detail: reference ? 'Print source slides' : 'Read or print', suffix: '.pdf'},
    {id: 'html', title: 'Web page', detail: reference ? 'View source slides online' : 'Present in a browser', suffix: '.html'},
  ]);
  const moreFormats: Format[] = [
    {id: 'json-legacy', title: 'Legacy Deck file', detail: 'For older versions', suffix: '.deck.json'},
    {id: 'broadser', title: 'Broadser board', detail: 'Note cards', suffix: '.json', logo: 'broadser.svg'},
    {id: 'markdown', title: 'Text and notes', detail: 'Markdown', suffix: '.md'},
  ];
</script>

<div class="export-options ui-control-surface ui-property-surface" data-modal-tabs>
  <section class="export-version" aria-label="Slides to export">
    <h3 title={source.title}>{source.title}</h3>
    <SegmentedControl label="Slide range" options={rangeOptions} bind:value={range} disabled={Boolean(busy)} />
    {#key range}
      <ExportPreview {deck} {source} activeId={editor.activeId} original={reference} />
    {/key}
    {#if referenceComplete}
      <div class="export-version">
        <SegmentedControl label="Slide content" value={exportView} disabled={Boolean(busy)} options={[
          {value: 'editable', label: 'Editable version'},
          {value: 'reference', label: 'Source reference'},
        ]} onchange={value => onView(value as 'editable' | 'reference')} />
        {#if reference}<p class="export-version-note">Files use images of the source slides.</p>{/if}
      </div>
    {/if}

    {#if hasHidden}
      <div class="export-visibility" id={visibilityId} role="group" aria-label="Hidden slide export scope">
        {#if hiddenCount}
          <p><EyeOff size={16} aria-hidden="true"/>{countLabel(hiddenCount, 'hidden slide')}</p>
        {:else}
          <p><Eye size={16} aria-hidden="true"/>No hidden slides in this range</p>
        {/if}
        <dl>
          <div><dt>PDF &amp; web</dt><dd>{countLabel(visibleCount, 'visible slide')}</dd></div>
          <div><dt>{select ? 'PowerPoint' : 'Deck & PowerPoint'}</dt><dd>{countLabel(slideCount, 'slide')}</dd></div>
        </dl>
        {#if visibleCount===0}<p class="export-visibility-recovery">Include a visible slide to export PDF or a web page.</p>{/if}
      </div>
    {/if}
  </section>
  <div class="export-actions">
    {#if !reference}
      {@render formatGroup('Continue editing', ['pptx','keynote','google'])}
    {/if}
    {@render formatGroup('Share or print', reference ? ['pptx','keynote','pdf','html'] : ['pdf','html'])}
    {#if select}
      <p class="export-availability">Choose All for {fullDocumentOptions}.</p>
    {:else}
      {@render formatGroup('Back up your work', ['json'])}
    {/if}

    <Disclosure class="export-more" label="More options" divided>
      <div class="export-formats" role="group" aria-label="More export formats">
        {#each formats.filter(format => ['potx','figma'].includes(format.id)) as format (format.id)}{@render formatButton(format)}{/each}
        {#each moreFormats.filter(format => !select || format.id !== 'json-legacy') as format (format.id)}{@render formatButton(format)}{/each}
      </div>
      {#if !referenceComplete}
        <section class="export-source">
          <h3>Source reference</h3>
          <p>Attach a PDF of the original slides to export their appearance.</p>
          <Button variant="secondary" disabled={Boolean(busy)} onclick={onAttachSource}>Attach source PDF</Button>
        </section>
      {/if}
      {#if reference}<p class="export-availability">Text and board exports use the editable version.</p>{/if}
      <div class="export-guidance">
        {#if !reference}<p>Fonts and effects may look different after export. Embedded prototypes need internet access.</p>{/if}
      </div>
    </Disclosure>
  </div>
</div>

{#snippet formatGroup(title: string, ids: string[])}
  <section class="export-group" aria-label={title}>
    <h3>{title}</h3>
    {#if ids.includes('html') && htmlNotice}
      <div class="export-html-scope" id={htmlNoticeId}>
        <Notice tone={excludeHtmlDetails ? 'info' : 'warning'} live={false} title={excludeHtmlDetails ? 'Filtered web page' : 'Before sharing the web page'} message={htmlNotice} messageId={`${htmlNoticeId}-details`}>
          {#snippet actions()}
            <Checkbox label="Exclude these details from HTML" aria-describedby={`${htmlNoticeId}-details`} bind:checked={excludeHtmlDetails} disabled={Boolean(busy)} />
          {/snippet}
        </Notice>
      </div>
    {/if}
    <div class="export-formats">
      {#each ids as id (id)}
        {@const format = formats.find(item => item.id === id)}
        {#if format}{@render formatButton(format)}{/if}
      {/each}
    </div>
  </section>
{/snippet}

{#snippet formatButton(format: Format)}
  <Button class="export-format" busy={exportKind === format.id} aria-describedby={describedBy(format.id)} disabled={Boolean(busy) && exportKind !== format.id || (reference && ['broadser', 'markdown'].includes(format.id)) || visibleCount===0 && ['pdf','html'].includes(format.id)} onclick={() => onExport(format.id, format.id === 'html' && Boolean(htmlNotice) && excludeHtmlDetails, select)}>
    <span class="export-logo" aria-hidden="true">
      {#if format.logo}<img src="/export-icons/{format.logo}" alt="" width="24" height="24" />
      {:else if format.id === 'json' || format.id === 'json-legacy'}<span class="brand-mark"></span>
      {:else if format.id === 'html'}<Globe />
      {:else if ['pptx','potx','google','keynote'].includes(format.id)}<Presentation />
      {:else}<FileText />{/if}
    </span>
    <span class="export-copy"><strong>{format.title}</strong><small><span class="export-suffix">{format.suffix}</span><span>{format.detail}</span></small></span>
  </Button>
{/snippet}

<style>
  .export-options, .export-actions, .export-version { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .export-version h3 { overflow: hidden; margin: 0; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ui-text); font-weight: var(--ui-weight-semibold); }
  @media (min-width: 1024px) {
    :global(.modal:has(.export-options)) {
      width: min(94vw, clamp(1040px, 65vw, 1380px));
      /* Reserve space for wrapped notices as the UI font grows. */
      min-height: min(34rem, calc(var(--ui-viewport-height) - 48px));
    }
    .export-options { display: grid; grid-template-columns: minmax(0,1.08fr) minmax(0,1fr); align-items: start; column-gap: clamp(24px,2.4vw,48px); }
  }
  @media (min-width: 1024px) and (min-height: 820px) {
    .export-options > .export-version { position: sticky; top: 0; }
  }
  .export-version :global(.ui-segmented) { width: 100%; }
  .export-version :global(.ui-segmented > button) { flex: 1; min-width: 0; white-space: normal; }
  .export-version-note, .export-availability, .export-guidance { color: var(--text-secondary); font-size: var(--ui-meta); line-height: var(--ui-line-reading); }
  .export-version-note { margin: 8px 0 0; }
  .export-group { min-width: 0; }
  .export-html-scope { margin-block: var(--space-2) var(--space-1); }
  .export-html-scope :global(.ui-notice-actions) { margin-top: 4px; }
  .export-html-scope :global(.ui-property-check) { font-size: var(--ui-text); font-weight: var(--ui-weight-medium); }
  /* Keep the disclosure in view when a keyboard user enters the format row. */
  .export-html-scope + .export-formats :global(.export-format) { scroll-margin-block-start: min(12rem, 52dvh); }
  .export-group h3, .export-source h3 { margin: 0 0 4px; font-size: var(--ui-label); font-weight: var(--ui-weight-semibold); }
  .export-source { margin: 12px 8px 0; }
  .export-source p { margin: 0 0 8px; color: var(--text-secondary); font-size: var(--ui-meta); line-height: var(--ui-line-reading); }
  .export-availability { margin: 4px 0 0; }
  .export-visibility { display: flex; flex-direction: column; gap: 8px; padding-block: 12px; border-top: 1px solid var(--border-subtle); font-size: var(--ui-meta); line-height: var(--ui-line-body); }
  .export-visibility > p { display: flex; align-items: center; gap: 8px; margin: 0; font-weight: var(--ui-weight-medium); }
  .export-visibility :global(svg) { flex: none; color: var(--text-secondary); }
  .export-visibility dl { display: flex; flex-direction: column; gap: 4px; margin: 0; }
  .export-visibility dl > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; }
  .export-visibility dt { color: var(--text-secondary); }
  .export-visibility dd { margin: 0; font-variant-numeric: tabular-nums; }
  .export-visibility > .export-visibility-recovery { font-weight: var(--ui-weight-normal); color: var(--text-secondary); }
  .export-formats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 8px; }
  .export-options :global(.export-format) { display: flex; align-items: center; gap: 12px; width: 100%; min-width: 0; min-height: 48px; height: auto; padding: 4px 8px; text-align: left; justify-content: flex-start; border-radius: var(--r-control); white-space: normal; }
  .export-formats :global(.export-format:only-child) { grid-column: 1 / -1; }
  .export-options :global(.export-format:focus-visible) { outline-offset: -2px; }
  .export-options :global(.export-format[aria-busy='true'] > .export-logo) { display: none; }
  .export-options :global(.export-format[aria-busy='true'] > .spinner) { margin-inline: 5px; }
  .export-logo { display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; flex: none; }
  .export-logo img { display: block; width: 24px; height: 24px; object-fit: contain; }
  .export-logo :global(svg) { width: 16px; height: 16px; color: var(--text-secondary); }
  .export-logo :global(.brand-mark) { width: 24px; height: 24px; }
  .export-copy { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .export-copy strong { display: block; font-size: var(--ui-text); font-weight: var(--ui-weight-medium); line-height: var(--ui-line-body); }
  .export-copy small { display: flex; flex-wrap: wrap; column-gap: 8px; margin-top: 2px; color: var(--text-secondary); font-size: var(--ui-meta); line-height: var(--ui-line-body); }
  .export-guidance { display: flex; flex-direction: column; gap: 4px; margin: 8px 8px 0; }
  .export-guidance p { margin: 0; }
  @media(min-width:1101px) and (hover:hover) and (pointer:fine) {
    .export-actions {gap:var(--dialog-section-gap)}
    .export-options .export-group h3 {font-size:var(--ui-text);margin-bottom:8px}
    .export-options .export-html-scope {margin-bottom:8px}
    .export-options :global(.export-format) {padding:8px;min-height:56px}
    .export-copy small {row-gap:2px}
  }
  @media (max-width: 480px) { .export-formats { grid-template-columns: minmax(0,1fr); } }
</style>
