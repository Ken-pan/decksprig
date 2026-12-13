<script lang="ts">
  import {fontFamilyKey,sameFontFamily} from '../core/font-stack';
  import Notice from './ui/Notice.svelte';
  import {slideLabel} from '../core/slide-label';
  import {tick,onMount} from 'svelte';
  import {templateDeck,createLayout,createTemplatePages,embedTemplateArtwork,COLLECTIONS,templateLayouts,deckTemplateCollection,type LayoutId} from '../core/templates';
  import {slideNavigationName} from '../core/slide-navigation-name';
  import {templateContract,templateImageOptions,type TemplateOptions} from '../core/template-contracts';
  import {TEMPLATE_RECIPES,TEMPLATE_TASKS,recipeTemplateDeck,templateTask,matchesTemplateSearch} from '../core/template-recipes';
  import {templateBlockId} from '../core/template-block-map';
  import {resetTemplateContent} from '../core/template-input';
  import TemplateContentEditor from './TemplateContentEditor.svelte';
  import {blankSlide,newDeck,type Deck,type Slide} from '../core/model';
  import {styleTemplate} from '../core/template-styles';
  import {readDeckStyleLibrary,type SavedDeckStyle} from '../core/deck-style-library';
  import {localFontChoices} from '../core/fonts';
  import {TEXT_ROLES} from '../core/design-system-schema';
  import {deckDesignSystem,styleSlide} from '../core/deck-design-system';
  import {countLabel} from '../core/ui-copy';
  import {loadFeature} from '../features';
  import {loadLibraryTypography} from '../core/font-loading';
  import {Plus,ArrowLeft,ArrowRight,Check,Play,ChevronDown} from '@lucide/svelte';
  import {uiDisclosure} from '../ui-motion';
  import {Button, SearchField, EmptyState} from './ui';
  import {libraryNavigationIndex} from '../core/library-navigation';
  import SlideCanvas from './SlideCanvas.svelte';
  import SlideThumbnail from './SlideThumbnail.svelte';
  import {templatePreviewNavigation} from '../template-preview-navigation';
  import TemplatePlayback from './TemplatePlayback.svelte';
  let {mode,deck,initialCollection,oncreate,onlayout,onlibrary}:{mode:'document'|'slide';deck:Deck|null;initialCollection?:string;oncreate:(deck:Deck)=>unknown;onlayout:(slide:Slide|Slide[],collection:Deck['templateCollection'])=>unknown;onlibrary?:()=>unknown}=$props();
  // Stable preview documents avoid recreating every object on every selection.
  let templatePreviews=$state.raw(COLLECTIONS.map(c=>({collection:c,deck:templateDeck(c.id)})));
  let optionsByCollection=$state<Record<string,Record<string,TemplateOptions>>>({});
  let recipe=$state(''),layoutQuery=$state(''),taskChoice=$state('all');
  let showLibrary=$state(false);
  let chosenLayout=$state<LayoutId|null>(null),insertOptions=$state<TemplateOptions>({});
  let selected=$state(''),page=$state(0),creating=$state(false),failure=$state('');
  let motion=$state(false),customizeOpen=$state(false);
  // A dialog can reopen while its previous exit is still settling.
  $effect(()=>{selected=initialCollection??'';page=0;motion=false;});
  let savedStyles=$state<SavedDeckStyle[]>([]),styleChoice=$state('template');
  let finder=$state<HTMLDivElement>();
  onMount(()=>{
    savedStyles=readDeckStyleLibrary(localStorage);
    // The picker can load after Dialog has already focused its title.
    const dialog=finder?.closest('dialog[open]');
    if(dialog?.querySelector('.modal-head h2')===document.activeElement) {
      finder?.querySelector('input')?.focus({preventScroll:true});
    }
  });
  const chosenSystem=$derived(styleChoice==='current'&&deck?deckDesignSystem(deck):savedStyles.find(s=>s.id===styleChoice)?.system);
  const previews=$derived(templatePreviews.map(p=>({...p,deck:styleTemplate(p.deck,chosenSystem,deck??undefined)})));
  const availableFonts=$derived(localFontChoices(previews[0].deck).map(f=>f.family.toLowerCase()));
  const unavailable=$derived(chosenSystem?[...new Set(TEXT_ROLES.map(role=>chosenSystem.typography[role].fontFamily))].filter(family=>!availableFonts.includes(family.toLowerCase())&&!deck?.onlineFonts?.some(f=>sameFontFamily(f.family,family))):[]);
  let previewHeading=$state<HTMLHeadingElement>();
  let story=$state<HTMLDivElement>();
  let customization=$state<HTMLDivElement>();
  let galleryScroll=0;
  const gridHelp=$props.id();
  let focusedChoice=$state('');
  function galleryViewport(node:Element) {
    const list=node.closest<HTMLElement>('.layout-scroll');
    return list && getComputedStyle(list).overflowY==='auto' ? list : node.closest<HTMLElement>('.modal-body');
  }
  // Both galleries follow the actual column count, including at enlarged UI text sizes.
  function navigateGrid(event:KeyboardEvent & {currentTarget:HTMLButtonElement}) {
    if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const grid=event.currentTarget.parentElement!;
    const items=Array.from(grid.querySelectorAll<HTMLButtonElement>(':scope > button'));
    const style=getComputedStyle(grid);
    const columns=style.gridTemplateColumns.split(' ').length;
    const height=galleryViewport(grid)?.clientHeight??grid.clientHeight;
    const rows=Math.floor(height/(event.currentTarget.offsetHeight+parseFloat(style.rowGap)));
    const next=libraryNavigationIndex(event.key,items.indexOf(event.currentTarget),items.length,columns,rows);
    if(next===undefined)return;
    event.preventDefault();
    event.stopPropagation();
    items[next].focus({preventScroll:true});
    items[next].scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
  async function showPreview(){
    await tick();
    const body=previewHeading?.closest('.modal-body');
    if(body)body.scrollTop=0;
    previewHeading?.focus({preventScroll:true});
  }
  function openLayout(id:LayoutId,origin:HTMLButtonElement){
    galleryScroll=galleryViewport(origin)?.scrollTop??0;
    chosenLayout=id;
    insertOptions={};
    failure='';
    void showPreview();
  }
  async function restoreGallery(id:string){
    failure='';
    await tick();
    const card=document.getElementById(id),body=card&&galleryViewport(card);
    if(body)body.scrollTop=galleryScroll;
    card?.focus({preventScroll:true});
    card?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
  function backToLayouts(){
    const id=chosenLayout;
    chosenLayout=null;
    void restoreGallery(`layout-${id}`);
  }
  let active=$derived(previews.find(p=>p.collection.id===selected));
  $effect(() => {
    const slides = active?.deck.slides;
    if (!slides) return;
    if (slides.some(slide => slide.elements.some(element => element.type === 'chart'))) {
      void import('../core/chart-render').catch(() => {});
    }
    if (slides.some(slide => slide.elements.some(element => element.type === 'table'))) {
      void loadFeature('table-visual').catch(() => {});
    }
  });
  const prototype=$derived(active?.deck.slides[page]?.template?.prototype as LayoutId|undefined);
  const contract=$derived(prototype?templateContract(prototype):undefined);
  const variant=$derived(prototype?optionsByCollection[selected]?.[prototype]??{}:{});
  const previewDeck=(id:string,library=showLibrary)=>library?templateDeck(id,optionsByCollection[id],true):recipeTemplateDeck(id,recipe,optionsByCollection[id]);
  function changeRecipe(){showLibrary=false;motion=false;page=0;templatePreviews=templatePreviews.map(p=>p.collection.id===selected?{...p,deck:previewDeck(selected)}:p);}
  function changeVariant(patch:TemplateOptions,replace=false){
    if(!active||!prototype)return;motion=false;const id=prototype;
    const options={...optionsByCollection[selected],[id]:Object.fromEntries(Object.entries(replace?patch:{...variant,...patch}).filter(([,value])=>value!==undefined))};
    const next=showLibrary?templateDeck(selected,options,true):recipeTemplateDeck(selected,recipe,options);
    styleTemplate(next,chosenSystem,deck??undefined);
    optionsByCollection={...optionsByCollection,[selected]:options};
    templatePreviews=templatePreviews.map(p=>p.collection.id===selected?{...p,deck:next}:p);
    page=Math.max(0,next.slides.findIndex(s=>s.template?.prototype===id));
  }
  function toggleLibrary(){showLibrary=!showLibrary;motion=false;page=0;templatePreviews=templatePreviews.map(p=>p.collection.id===selected?{...p,deck:previewDeck(selected)}:p);}
  let currentSystem=$derived(deckDesignSystem(deck??{}));
  let currentCollection=$derived(deckTemplateCollection(deck));
  let layouts=$derived(templateLayouts(currentCollection).map(l=>({layout:l,slide:styleSlide(createLayout(l.id,(deck?.slides.length??0)+1,currentCollection),{width:1440,height:810},currentSystem)})));
  const visibleLayouts=$derived(layouts.filter(({layout})=>(taskChoice==='all'||templateTask(layout.id)===taskChoice)&&matchesTemplateSearch(layout,layoutQuery)));
  const layoutTabStop=$derived(visibleLayouts.find(({layout})=>layout.id===focusedChoice)?.layout.id??visibleLayouts[0]?.layout.id);
  function searchKey(event:KeyboardEvent){
    if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(!layoutTabStop||!(event.key==='ArrowDown'||(event.key==='Enter'&&visibleLayouts.length===1)))return;
    event.preventDefault();
    event.stopPropagation();
    const card=document.getElementById(`layout-${layoutTabStop}`);
    if(event.key==='Enter')card?.click();
    else card?.focus();
  }
  const insertPreview=$derived(chosenLayout?styleTemplate(newDeck('Layout preview',createTemplatePages(chosenLayout,(deck?.slides.length??0)+1,currentCollection,insertOptions)),currentSystem,deck??undefined):null);
  function applyInsertContent(patch:TemplateOptions,replace=false){if(!chosenLayout)return;const next=Object.fromEntries(Object.entries(replace?patch:{...insertOptions,...patch}).filter(([,value])=>value!==undefined));styleTemplate(newDeck('Layout preview',createTemplatePages(chosenLayout,(deck?.slides.length??0)+1,currentCollection,next)),currentSystem,deck??undefined);insertOptions=next;}
  $effect(()=>{if(mode==='document')void loadLibraryTypography(previews.flatMap(p=>p.deck.slides)).catch(()=>{});});
  async function createDocument(id?:string){
    if(creating)return;
    creating=true;failure='';
    try{
      let d=id?previewDeck(id):newDeck('Untitled document',[blankSlide()]);
      d=styleTemplate(d,chosenSystem,deck??undefined);
      await oncreate(await embedTemplateArtwork(d));
    }catch{failure='The document could not be created. Try again.';}
    finally{creating=false;}
  }
  async function insertLayout(slide:Slide|Slide[]){
    if(creating)return;creating=true;failure='';
    try{const d=await embedTemplateArtwork({...templateDeck(currentCollection),slides:Array.isArray(slide)?slide:[slide]});await onlayout(d.slides.length===1?d.slides[0]:d.slides,currentCollection);}
    catch{failure='The slide could not be added. Try again.';}
    finally{creating=false;}
  }
  function choose(id:string){
    showLibrary=false;templatePreviews=templatePreviews.map(p=>p.collection.id===id?{...p,deck:previewDeck(id,false)}:p);
    const body=document.getElementById(`template-${id}`)?.closest('.modal-body');
    galleryScroll=body?.scrollTop??0;motion=false;customizeOpen=false;selected=id;page=0;failure='';
    void showPreview();
  }
  function back(){
    const id=selected;motion=false;selected='';page=0;
    void restoreGallery(`template-${id}`);
  }
  async function stopMotion(){motion=false;await tick();story?.querySelector<HTMLButtonElement>('[data-template-play]')?.focus({preventScroll:true});}
  function revealCustomization(open:boolean){
    customizeOpen=open;
    // Only the stacked disclosure needs to move the enclosing dialog.
    if(open&&customization?.isConnected&&getComputedStyle(customization).position!=='absolute'){
      customization.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  }
</script>
{#snippet styleField()}
  {#if deck||savedStyles.length}<div class="template-style-choice"><label class="field-label">Style<select aria-label="New document style" bind:value={styleChoice} onchange={()=>motion=false} disabled={creating}><option value="template">Template style</option>{#if deck}<option value="current">Current · {currentSystem.name}</option>{/if}{#if savedStyles.length}<optgroup label="Saved styles">{#each savedStyles as item}<option value={item.id}>{item.system.name}</option>{/each}</optgroup>{/if}</select></label>{#if chosenSystem}<p class="hint">Applies to the new document.</p>{/if}{#if unavailable.length}<p class="hint">{unavailable.join(', ')}: add custom fonts in Document fonts after creating.</p>{/if}</div>{/if}
{/snippet}
<span id={gridHelp} class="sr-only">Use the arrow keys to browse. Home and End jump to the first and last choices. Press Enter to preview.</span>
{#if mode==='document'}
  {#if active}
    <div class="template-detail-actions">
      <Button variant="quiet" aria-label="Templates: browse all" disabled={creating} onclick={back}><ArrowLeft size={16}/>Templates</Button>
      <h3 bind:this={previewHeading} tabindex="-1">{active.collection.name}<span>{active.collection.category}</span></h3>
      <Button variant="primary" busy={creating} onclick={()=>createDocument(active!.collection.id)}><Check size={16}/>Use template</Button>
    </div>
    <div class="template-presentation">
      <div class="template-detail-title"><p>{active.collection.caption}</p><small>{countLabel(active.deck.slides.length,'slide')} · {active.deck.designSystem!.typography.title.fontFamily}{active.deck.designSystem!.typography.body.fontFamily!==active.deck.designSystem!.typography.title.fontFamily?` + ${active.deck.designSystem!.typography.body.fontFamily}`:''}</small></div>
      <div class="template-primary" style:--preview-aspect={active.deck.width/active.deck.height}>
        <div class="template-story" bind:this={story}>
          {#if motion}
            <TemplatePlayback deck={active.deck} bind:index={page} onstop={stopMotion}/>
          {:else}
            <div class="template-preview template-story-preview" aria-label={`Preview: ${slideLabel(page)}`}><SlideCanvas deck={active.deck} slide={active.deck.slides[page]}/></div>
            <div class="template-page-bar">
              <div class="template-page-steps"><Button variant="quiet" kind="icon" aria-disabled={page===0} aria-label="Previous preview slide" onclick={()=>page--}><ArrowLeft size={16}/></Button><span aria-live="polite">{String(page+1).padStart(2,'0')} / {String(active.deck.slides.length).padStart(2,'0')}</span><Button variant="quiet" kind="icon" aria-disabled={page===active.deck.slides.length-1} aria-label="Next preview slide" onclick={()=>page++}><ArrowRight size={16}/></Button></div>
              <Button variant="secondary" data-template-play onclick={()=>motion=true}><Play size={14}/>Play motion</Button>
            </div>
          {/if}
        </div>
        <span id="template-pages-help" class="sr-only">Use the arrow keys to preview slides. Home and End go to the first and last slide.</span>
        <div class="template-pages" role="group" aria-label="Template slides" aria-describedby="template-pages-help" use:templatePreviewNavigation={{page,onselect:index=>page=index}}>{#each active.deck.slides as slide,i (slide.id)}
          {@const description = slideNavigationName(slide)}
          {@const descriptionId = gridHelp + '-slide-' + i}
          <button class:chosen={page===i} aria-pressed={page===i} aria-label={`Preview slide ${String(i+1).padStart(2,'0')}`} aria-describedby={description ? descriptionId : undefined} data-preview-page={i} tabindex={page===i?0:-1} onclick={()=>page=i}>
            {#if description}<span id={descriptionId} class="sr-only">{description}</span>{/if}
            <div class="template-page-image" aria-hidden="true"><SlideThumbnail deck={active.deck} {slide} active={page===i}/></div><span class="template-page-number" aria-hidden="true">{String(i+1).padStart(2,'0')}</span></button>{/each}</div>
      </div>
      <details class="template-customize" bind:open={customizeOpen} use:uiDisclosure={revealCustomization}>
        <summary><span>Customize</span><small>Purpose, layout and slide content</small><ChevronDown class="template-customize-chevron" size={14} aria-hidden="true"/></summary>
        <div class="template-customize-body" bind:this={customization}>
          {@render styleField()}
          <div class="template-recipe"><label class="field-label">Purpose<select aria-label="Template purpose" bind:value={recipe} onchange={changeRecipe}><option value="">Default story · 24 slides</option>{#each TEMPLATE_RECIPES as item}<option value={item.id}>{item.name} · {countLabel(item.layouts.length,'slide')}</option>{/each}</select></label><Button variant="quiet" aria-pressed={showLibrary} onclick={toggleLibrary}>{showLibrary?'View story':'All layouts'}</Button><p class="hint">{showLibrary?'All layouts in this family.':TEMPLATE_RECIPES.find(r=>r.id===recipe)?.hint??'Choose a shorter story if needed.'}</p></div>
          {#if prototype&&contract}<p class="template-customize-scope">{slideLabel(page)} · Layout and content</p><div class="template-variants">
            <label>Density<select aria-label="Template density" value={variant.density??'presentation'} onchange={e=>changeVariant({density:e.currentTarget.value as TemplateOptions['density']})}><option value="presentation">Presentation</option><option value="reading">Reading</option></select></label>
            {#if contract.counts.length>1&&!variant.chart&&(!variant.cells||['table','action-plan'].includes(prototype))}<label>{['table','action-plan'].includes(prototype)?'Rows per page':'Items'}<select aria-label={['table','action-plan'].includes(prototype)?'Rows per page in template':'Template item count'} value={variant.count??''} onchange={e=>changeVariant({count:e.currentTarget.value?Number(e.currentTarget.value):undefined})}><option value="">Default</option>{#each contract.counts as count}<option value={count}>{count}</option>{/each}</select></label>{/if}
            {#if ['cover','split','freeform'].includes(prototype)}<label class="variant-check"><input type="checkbox" aria-label="Text only template" checked={variant.noImage??false} onchange={e=>changeVariant({noImage:e.currentTarget.checked})}/>Text only</label>{/if}
            {#if prototype==='split'}<label class="variant-check"><input type="checkbox" aria-label="Image left in template" checked={variant.mirror??false} onchange={e=>changeVariant({mirror:e.currentTarget.checked})}/>Image left</label>{/if}
            {#if prototype&&templateImageOptions(selected,prototype)}<label>Image fit<select aria-label="Template image fit" value={variant.imageFit??''} onchange={e=>changeVariant({imageFit:e.currentTarget.value as TemplateOptions['imageFit']||undefined})}><option value="">Default</option><option value="cover">Crop</option><option value="contain">Full image</option></select></label><label>Image shape<select aria-label="Template image shape" value={variant.imageShape??(selected==='portfolio'&&prototype==='evidence'?'':'landscape')} onchange={e=>changeVariant({imageShape:e.currentTarget.value as TemplateOptions['imageShape']||undefined})}>{#if selected==='portfolio'&&prototype==='evidence'}<option value="">Editable interface</option>{/if}<option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label>{/if}
            {#if templateBlockId(prototype)&&!['architecture','gantt','kanban','swot','funnel'].includes(prototype)}<label>Structure<select aria-label="Template structure" value={variant.structure??'block'} onchange={e=>changeVariant({structure:e.currentTarget.value as TemplateOptions['structure']})}><option value="designed">Designed page</option><option value="block">Editable block</option></select></label>{/if}
            <span class="hint">{contract.capacity}</span>
          </div><TemplateContentEditor collection={selected} layout={prototype} slide={active.deck.slides[page]} options={variant} onapply={changeVariant} onreset={()=>changeVariant(resetTemplateContent(variant),true)}/>{/if}
        </div>
      </details>
    </div>
    {#if failure}<Notice tone="error" title="Template could not be prepared" message={failure}/>{/if}
  {:else}
    {@render styleField()}
    <div class="template-collections" role="group" aria-label="Templates" aria-describedby={gridHelp}>
      {#each previews as preview (preview.collection.id)}
        {@const collection=preview.collection}
        <button id={`template-${collection.id}`} class="template-collection"
          aria-describedby={`template-summary-${collection.id}`} disabled={creating}
          tabindex={(focusedChoice||previews[0].collection.id)===collection.id?0:-1}
          onfocus={()=>focusedChoice=collection.id} onkeydown={navigateGrid} onclick={()=>choose(collection.id)}>
          <span class="sr-only">Preview template</span>
          <div class="template-cover" aria-hidden="true"><SlideThumbnail deck={preview.deck} slide={preview.deck.slides[0]}/></div>
          <div class="template-collection-heading"><strong>{collection.name}</strong><span>{collection.category}</span></div>
          <span hidden id={`template-summary-${collection.id}`}>{collection.caption}</span>
        </button>
      {/each}
    </div>
    <div class="template-start-actions">
      {#if !deck&&onlibrary}<Button variant="quiet" disabled={creating} onclick={onlibrary}>Open document library</Button>{/if}
      <Button variant="secondary" busy={creating} onclick={()=>createDocument()}><Plus size={16}/>Start blank</Button>
    </div>
    {#if failure}<Notice tone="error" title="Template could not be prepared" message={failure}/>{/if}
  {/if}
{:else}
  {#if chosenLayout&&insertPreview}
    {@const spec=templateContract(chosenLayout)}
    <div class="template-detail-actions">
      <Button variant="quiet" disabled={creating} onclick={backToLayouts}><ArrowLeft size={16}/>Layouts</Button>
      <h3 bind:this={previewHeading} tabindex="-1">{layouts.find(({layout})=>layout.id===chosenLayout)?.layout.name}</h3>
      <Button variant="primary" busy={creating} onclick={()=>insertLayout(insertPreview!.slides)}><Plus size={16}/>Add {countLabel(insertPreview.slides.length,'slide')}</Button>
    </div>
    <div class="layout-edit" style:--preview-aspect={insertPreview.width/insertPreview.height}>
      <div class="layout-options">
        <div class="template-variants"><label>Density<select aria-label="Layout density" value={insertOptions.density??'presentation'} onchange={e=>insertOptions={...insertOptions,density:e.currentTarget.value as TemplateOptions['density']}}><option value="presentation">Presentation</option><option value="reading">Reading</option></select></label>{#if spec.counts.length>1&&!insertOptions.chart&&(!insertOptions.cells||['table','action-plan'].includes(chosenLayout))}<label>{['table','action-plan'].includes(chosenLayout)?'Rows per page':'Items'}<select aria-label={['table','action-plan'].includes(chosenLayout)?'Rows per page in layout':'Layout item count'} value={insertOptions.count??''} onchange={e=>insertOptions={...insertOptions,count:e.currentTarget.value?Number(e.currentTarget.value):undefined}}><option value="">Default</option>{#each spec.counts as n}<option value={n}>{n}</option>{/each}</select></label>{/if}{#if ['cover','split','freeform'].includes(chosenLayout)}<label class="variant-check"><input type="checkbox" aria-label="Text only layout" checked={insertOptions.noImage??false} onchange={e=>insertOptions={...insertOptions,noImage:e.currentTarget.checked}}/>Text only</label>{/if}{#if chosenLayout==='split'}<label class="variant-check"><input type="checkbox" aria-label="Image left in layout" checked={insertOptions.mirror??false} onchange={e=>insertOptions={...insertOptions,mirror:e.currentTarget.checked}}/>Image left</label>{/if}{#if templateImageOptions(currentCollection,chosenLayout)}<label>Image fit<select aria-label="Layout image fit" value={insertOptions.imageFit??''} onchange={e=>insertOptions={...insertOptions,imageFit:e.currentTarget.value as TemplateOptions['imageFit']||undefined}}><option value="">Default</option><option value="cover">Crop</option><option value="contain">Full image</option></select></label><label>Image shape<select aria-label="Layout image shape" value={insertOptions.imageShape??(currentCollection==='portfolio'&&chosenLayout==='evidence'?'':'landscape')} onchange={e=>applyInsertContent({imageShape:e.currentTarget.value as TemplateOptions['imageShape']||undefined})}>{#if currentCollection==='portfolio'&&chosenLayout==='evidence'}<option value="">Editable interface</option>{/if}<option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label>{/if}{#if templateBlockId(chosenLayout)&&!['architecture','gantt','kanban','swot','funnel'].includes(chosenLayout)}<label>Structure<select aria-label="Layout structure" value={insertOptions.structure??'block'} onchange={e=>applyInsertContent({structure:e.currentTarget.value as TemplateOptions['structure']})}><option value="designed">Designed page</option><option value="block">Editable block</option></select></label>{/if}<span class="hint">{spec.capacity}</span></div>
        <TemplateContentEditor collection={currentCollection} layout={chosenLayout} slide={insertPreview.slides.find(s=>s.template?.prototype===chosenLayout)??insertPreview.slides[0]} options={insertOptions} onapply={applyInsertContent} onreset={()=>applyInsertContent(resetTemplateContent(insertOptions),true)}/>
      </div>
      <div class="layout-previews">
        {#each insertPreview.slides as slide}
          <div class="template-preview"><SlideCanvas deck={insertPreview} {slide}/></div>
        {/each}
      </div>
    </div>
  {:else}
    <div class="layout-browser">
      <div class="template-finder" bind:this={finder}>
        <SearchField label="Search layouts" bind:value={layoutQuery} placeholder="Search layouts…" data-dialog-autofocus onkeydown={searchKey} />
        <select aria-label="Filter layout task" bind:value={taskChoice}>
          {#each TEMPLATE_TASKS as task}<option value={task.id}>{task.name}</option>{/each}
        </select>
      </div>
      <div class="layout-scope">
        <span>{COLLECTIONS.find(c=>c.id===currentCollection)!.category} · Uses {currentSystem.name} fonts, colors and pattern.</span>
        <span aria-live="polite">{countLabel(visibleLayouts.length,'layout')}</span>
      </div>
      <div class="layout-scroll">
        <div class="layout-grid" role="group" aria-label="Slide layouts" aria-describedby={gridHelp}>
          {#each visibleLayouts as {layout,slide} (layout.id)}
            <button class="template-item" id={`layout-${layout.id}`} aria-label={`Add ${layout.name} slide`} aria-describedby={`layout-summary-${layout.id}`}
              disabled={creating} tabindex={layoutTabStop===layout.id?0:-1} onfocus={()=>focusedChoice=layout.id}
              onkeydown={navigateGrid} onclick={e=>openLayout(layout.id,e.currentTarget)}>
              <div class="template-cover" aria-hidden="true"><SlideCanvas deck={{width:1440,height:810,fonts:deck?.fonts,onlineFonts:deck?.onlineFonts}} {slide}/></div>
              <div class="template-collection-heading"><strong>{layout.name}</strong><span id={`layout-summary-${layout.id}`}>{layout.description}</span></div>
            </button>
          {/each}
        </div>
      </div>
      {#if !visibleLayouts.length}
        <EmptyState title="No layouts match" description="Try another task or search.">
          <Button variant="secondary" onclick={e=>{
            taskChoice='all';layoutQuery='';
            e.currentTarget.closest('.modal-body')?.querySelector<HTMLInputElement>('.template-finder input')?.focus();
          }}>Clear filters</Button>
        </EmptyState>
      {/if}
    </div>
  {/if}
  {#if failure}<Notice tone="error" title="Template could not be prepared" message={failure}/>{/if}
{/if}
<style>
  .template-recipe{display:flex;gap:8px 12px;align-items:end;flex-wrap:wrap}.template-recipe label{flex:1 1 240px;max-width:360px}.template-recipe .hint{flex:1 0 100%;margin:0;color:var(--text-secondary)}
  .template-variants{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 16px}.template-variants label{font-size:var(--ui-label);display:flex;align-items:center;gap:8px}.template-variants select{min-height:36px}.template-variants .hint{flex:1;min-width:160px}.template-variants .variant-check{white-space:nowrap;flex:none}@media(pointer:coarse){.template-variants select,.variant-check{min-height:44px}}
  .template-style-choice{display:flex;flex-direction:column;gap:6px;margin-bottom:24px}.template-style-choice label{max-width:360px}.template-style-choice select{width:100%;min-width:0}.template-style-choice .hint{font-size:var(--ui-meta);line-height:var(--ui-line-reading);color:var(--text-secondary);margin:0}
  .template-customize-body .template-style-choice{margin-bottom:0}


  .template-recipe .field-label, .template-style-choice .field-label {margin-bottom:0}
  .template-finder, .layout-scope, .template-detail-title {
    display:flex;
    flex-wrap:wrap;
    align-items:center;
    justify-content:space-between;
    gap:8px 16px;
    margin-bottom:16px;
  }
  .template-variants label, .template-variants select {min-width:0;max-width:100%}
  .template-variants label:not(.variant-check) {flex-wrap:wrap}
  .template-finder :global(.ui-search-field) {flex:1 1 14rem}
  .template-finder select {flex:0 1 14rem; min-width:0; max-width:100%; min-height:var(--control-lg)}
  .layout-scope, .template-detail-title {font-size:var(--ui-label); line-height:var(--ui-line-body); color:var(--text-secondary)}
  .layout-scope > :last-child {font-variant-numeric:tabular-nums}
  .layout-scope > span, .template-detail-title > * {min-width:0; overflow-wrap:anywhere}
  .template-start-actions {
    display:flex;
    justify-content:flex-end;
    align-items:center;
    flex-wrap:wrap;
    gap:8px;
    margin-top:24px;
    padding-top:16px;
    border-top:1px solid var(--border-subtle);
  }
  .template-collections, .layout-grid {
    display:grid;
    grid-template-columns:repeat(auto-fill,minmax(min(100%,14rem,320px),1fr));
    gap:24px 20px;
  }
  .template-collection, .layout-grid .template-item {
    display:flex;
    flex-direction:column;
    align-items:stretch;
    justify-content:flex-start;
    text-align:left;
    gap:12px;
    min-width:0;
    padding:var(--dialog-bleed);
    margin:calc(-1 * var(--dialog-bleed));
    border-radius:var(--r-panel);
    background:transparent;
  }
  .template-collection:focus-visible, .layout-grid .template-item:focus-visible {
    outline:2px solid var(--accent-line);
    outline-offset:0;
  }
  .template-cover, .template-preview {
    overflow:hidden;
    border-radius:var(--r-control);
    border:1px solid var(--border-subtle);
    background:var(--surface-chrome);
  }
  .template-cover {width:100%;flex:none;aspect-ratio:16/9}
  .template-cover :global(.canvas-wrap), .template-preview :global(.canvas-wrap) {width:100%}
  .template-collection-heading {display:grid;gap:4px;overflow-wrap:anywhere}
  .template-collection-heading strong {
    font-size:var(--ui-body);
    font-weight:var(--ui-weight-medium);
    color:var(--text-primary);
    line-height:var(--ui-line-control);
    margin:0;
  }
  .template-collection-heading span {font-size:var(--ui-label);line-height:var(--ui-line-body);color:var(--text-secondary)}

  /* Use one title for the chosen template or layout. Keep the main action in
     reach while editing, but allow every control to scroll in short windows. */
  .template-detail-actions {
    display:flex;
    flex-wrap:wrap;
    justify-content:space-between;
    align-items:center;
    gap:8px 16px;
    background:var(--dialog-surface);
    margin:calc(-1 * var(--dialog-gutter)) 0 4px;
    padding:16px 0 12px;
  }
  @media(min-width:48rem) and (min-height:35rem) {
    .template-detail-actions {position:sticky;top:calc(-1 * var(--dialog-gutter));z-index:3}
    .template-customize-body, .template-customize summary, .template-customize :global(:is(button,input,select,textarea,summary)), .template-pages, .template-variants :is(input,select) {scroll-margin-top:64px}
  }
  :global(.modal-body) .template-detail-actions h3 {
    display:flex;
    align-items:baseline;
    justify-content:center;
    flex-wrap:wrap;
    flex:1 1 10rem;
    gap:4px 8px;
    min-width:0;
    margin:0;
    text-align:center;
    overflow-wrap:anywhere;
    font-size:var(--ui-body);
    font-weight:var(--ui-weight-semibold);
  }
  .template-detail-actions h3 span {font-size:var(--ui-label); font-weight:var(--ui-weight-normal); color:var(--text-secondary)}
  .template-detail-actions h3:focus {outline:none}
  .template-detail-title p, .template-detail-title small {font-size:inherit;color:inherit;margin:0;line-height:inherit}
  .layout-edit {display:flex;flex-direction:column}
  .layout-options {display:contents}
  .layout-edit .template-variants {order:1}
  .layout-edit .layout-previews {order:2}
  .layout-options :global(.template-content) {order:3}
  .layout-previews {display:grid;gap:16px;margin-bottom:16px}
  .layout-previews .template-preview {
    width:min(100%,max(320px,calc((100dvh - 360px) * var(--preview-aspect))));
    margin-inline:auto;
  }
  /* Reserve space for dialog chrome, controls and a single filmstrip. */
  .template-story-preview, .template-story :global(.template-motion-preview) {
    width:min(100%,max(320px,calc((100dvh - 432px) * var(--preview-aspect))));
    margin-inline:auto;
  }
  .template-page-bar, .template-story :global(.template-playback-bar) {
    display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between;
    gap:12px; margin:8px 0; font-size:var(--ui-label); color:var(--text-secondary);
  }
  .template-page-steps {display:flex;align-items:center;gap:4px}
  .template-page-steps span {min-width:64px;text-align:center;font-variant-numeric:tabular-nums;white-space:nowrap}
  .template-pages {
    display:flex;gap:8px;overflow-x:auto;overscroll-behavior-x:contain;
    padding:4px; margin:0 -4px 12px; scroll-padding-inline:4px;
  }
  .template-pages button {position:relative;display:block;flex:0 0 112px;min-width:0;border-radius:var(--r-control);padding:4px}
  .template-page-image {width:100%;aspect-ratio:16/9;border:1px solid var(--border-subtle);border-radius:var(--radius-sm);overflow:hidden;background:var(--surface-chrome)}
  .template-pages :global(.canvas-wrap) {width:100%}
  .template-pages button.chosen {outline:2px solid var(--accent-line);outline-offset:-2px}
  .template-pages button:focus-visible {outline:3px solid var(--accent-line);outline-offset:-3px}
  .template-page-number {
    position:absolute;left:8px;bottom:8px;
    padding:0 4px;border-radius:var(--radius-sm);
    background:rgb(0 0 0 / 66%);color:#fff;
    font-size:var(--ui-meta);line-height:var(--ui-line-body);font-variant-numeric:tabular-nums;
  }
  .template-customize{border-top:1px solid var(--border-subtle);padding-top:8px}
  .template-customize summary{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:baseline;gap:12px;min-height:36px;padding:8px var(--dialog-bleed);margin-inline:calc(-1 * var(--dialog-bleed));list-style:none;cursor:pointer;border-radius:var(--r-control)}
  .template-customize summary::-webkit-details-marker{display:none}
  .template-customize summary>span{font-size:var(--ui-body);font-weight:500;color:var(--text-primary)}
  .template-customize summary small{font-size:var(--ui-label);color:var(--text-secondary);min-width:0}
  .template-customize summary :global(.template-customize-chevron){align-self:center;color:var(--text-secondary)}
  .template-customize[open] summary :global(.template-customize-chevron){rotate:180deg}
  .template-customize summary:focus-visible{outline:2px solid var(--accent);outline-offset:0}
  .template-customize-body{display:flex;flex-direction:column;gap:16px;padding-top:12px}
  .template-customize-body .template-variants{margin:0}
  .template-customize-scope{margin:0;padding-top:16px;border-top:1px solid var(--border-subtle);font-size:var(--ui-label);font-weight:500;color:var(--text-primary)}

  /* Keep the six document collections in two rows. The slide layout picker
     shares card styles but retains its own auto-fill behaviour. */
  @media (min-width:72rem) and (min-height:50rem) {
    :global(.modal.wide.template-picker-dialog) {width:clamp(1056px,76vw,1200px)}
    :global(.template-picker-dialog .modal-body) {
      container:template-picker / inline-size;
      scrollbar-gutter:auto;
    }
    @container template-picker (min-width:58rem) {
      /* Keep filters in place as the list changes. The scroller reaches
         the dialog edge, while the covers line up with the search field. */
      .layout-browser {
        display:flex;
        flex-direction:column;
        height:min(880px,calc(100dvh - 184px));
      }
      .template-finder {margin-bottom:12px}
      .layout-scope {margin-bottom:8px}
      .layout-scroll {
        margin-inline:calc(-1 * var(--dialog-gutter));
        margin-bottom:-12px;
        scroll-padding-block:4px;
        overflow:auto;
        overscroll-behavior:contain;
        scrollbar-gutter:stable both-edges;
      }
      .layout-grid {
        width:100cqi;
        margin-inline:auto;
        padding-block:12px;
        grid-template-columns:repeat(4,minmax(0,1fr));
        gap:24px;
      }
      .layout-grid .template-item {gap:8px}
      .layout-grid .template-item:focus-visible {outline-offset:-2px}
      .layout-browser:has(.layout-grid:empty) .layout-scroll {display:none}
      .layout-browser:has(.layout-grid:empty) :global(.empty-state) {margin-block:auto}

      .layout-edit {
        --layout-settings-width:19.5rem;
        --layout-settings-gap:32px;
        display:grid;
        grid-template-columns:minmax(0,1fr) var(--layout-settings-width);
        gap:var(--layout-settings-gap);
        margin-top:12px;
        /* Reserve room for a cover's fields and the confirmation below them. */
        height:clamp(27.5rem,calc((100cqi - var(--layout-settings-width) - var(--layout-settings-gap)) / var(--preview-aspect) + 2px),calc(100dvh - 264px));
      }
      .layout-edit .layout-previews {
        grid-area:1/1;
        overflow:auto;
        overscroll-behavior:contain;
        align-content:start;
        margin:0;
      }
      .layout-previews .template-preview {width:100%;border-radius:var(--r-item)}
      .layout-options {
        grid-area:1/2;
        display:block;
        min-width:0;
        overflow:auto;
        overscroll-behavior:contain;
        padding-block:8px;
        margin:-8px calc(-1 * var(--dialog-gutter));
        scrollbar-gutter:stable both-edges;
      }
      .layout-options .template-variants,
      .layout-options :global(.template-content) {
        width:min(100%,var(--layout-settings-width));
        margin-inline:auto;
      }
      .layout-options .template-variants {align-items:end;gap:12px 16px}
      .layout-options :global(.template-content) {margin-block:0}
      .layout-options :global(.template-content > summary) {margin-inline:-8px;font-weight:var(--ui-weight-semibold)}
      .layout-options :global(:is(button,input,select,textarea,summary)) {scroll-margin-top:8px}
      .template-collections {grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}
      .template-collection-heading {gap:2px}
      .template-collection-heading strong {line-height:var(--ui-line-body)}
      .template-detail-actions {
        display:grid;
        grid-template-columns:1fr auto 1fr;
        padding:16px 0 8px;
      }
      .template-detail-actions > :global(button:first-child) {justify-self:start;margin-left:-12px}
      .template-detail-actions > :global(button:last-child) {justify-self:end}

      /* Keep the title and Customize trigger together. The preview sets the
         height, including its controls and the independently scrolling strip. */
      .template-presentation {
        display:grid;
        grid-template-columns:minmax(0,1fr) 19.5rem;
        gap:12px 32px;
      }
      .template-detail-title {
        grid-area:1/1;
        margin:0;
        justify-content:flex-start;
        gap:4px 20px;
        min-height:37px;
      }
      .template-primary {
        grid-area:2/1/3/-1;
        justify-self:center;
        min-width:0;
        width:min(100%,calc((100dvh - 410px) * var(--preview-aspect)));
      }
      .template-presentation:has(> .template-customize[open]) .template-primary {grid-column-end:2}
      .template-primary .template-story-preview, .template-primary .template-story :global(.template-motion-preview) {width:100%}
      .template-pages {margin-bottom:0}
      .template-customize {
        position:relative;
        grid-area:1/2;
        min-width:0;
        padding:0;
        border:0;
      }
      .template-customize[open] {grid-row-end:3}
      .template-customize:not([open]) .template-customize-body {display:none}
      .template-customize-body {
        position:absolute;
        inset:49px -16px 0 -8px;
        overflow:auto;
        overscroll-behavior:contain;
        scrollbar-gutter:stable;
        padding:4px 8px 8px;
        scroll-padding-block:8px;
      }
      .template-customize-body, .template-customize :global(:is(button,input,select,textarea,summary)) {scroll-margin-top:0}
      .template-recipe .field-label {flex:1 1 10rem}
      .template-customize .template-variants {align-items:end;gap:12px 16px}
      .template-variants label:not(.variant-check) {flex-direction:column;align-items:stretch;flex:1 1 8rem;gap:8px}
      .template-variants .variant-check {min-height:36px}
      .template-variants .variant-check input {flex:none;width:16px;height:16px;margin:0}
      .template-variants .hint {flex:1 1 100%;margin:0}
      .template-customize-body :global(.template-content) {margin:0}
      .template-customize-body :global(.template-content > summary) {margin-inline:-8px}
    }
  }
  @media(hover:hover) and (pointer:fine){
    .template-collection:hover,.layout-grid .template-item:hover,.template-pages button:hover,.template-customize summary:hover{background:var(--state-hover)}
    .template-collection:hover .template-cover,.layout-grid .template-item:hover .template-cover{border-color:var(--border-default)}
    .template-page-number{opacity:0}
    .template-pages button:hover .template-page-number,.template-pages button:focus-visible .template-page-number,.template-pages button.chosen .template-page-number{opacity:1}
  }
  @media(max-width:760px),(pointer:coarse){.template-style-choice select{min-height:44px}.template-customize summary{min-height:44px}}
  @media(max-width:600px){.template-pages button{flex-basis:120px}.template-customize summary{grid-template-columns:minmax(0,1fr) auto}.template-customize summary small{grid-row:2;grid-column:1 / -1}}
  @media(forced-colors:active){.template-page-number{opacity:1;border:1px solid CanvasText;background:Canvas;color:CanvasText}}
</style>
