<script lang="ts">
  import { Check, FileText, FolderOpen, Layers, ListFilter, MousePointer2,
    Monitor, Palette, PanelTop, Pin, RotateCcw, Search, SlidersHorizontal, TriangleAlert } from '@lucide/svelte';
  import { ActionMenu, Button, ButtonGroup, Checkbox, CheckboxGroup, DialogFooter, DialogHeader,
    DialogStack, Disclosure, EmptyState, Field, IconButton, ListRow, PopoverPanel, SearchField,
    SectionHeader, SegmentedControl } from './ui';
  import SearchWorkspace from './SearchWorkspace.svelte';
  import type { SearchAction } from '../search-actions';
  import TokenReference from './gallery/TokenReference.svelte';
  import InterfacePreferences from './InterfacePreferences.svelte';
  import { setUIMotion, type UIMotionPreference } from '../ui-motion';
  import Notice from './ui/Notice.svelte';
  import EditorTooltip from './EditorTooltip.svelte';
  import BrandLockup from './BrandLockup.svelte';
  import { palettes } from './ui/palettes';
  import { dialogPane } from './ui/dialog-gutter';
  import { modalFocus } from '../ui-modal-focus';

  const sections = [
    { name: 'Forms', icon: SlidersHorizontal, hint: 'Edit the sample deck and check how labels, hints and validation work together.' },
    { name: 'Actions', icon: MousePointer2, hint: 'Compare emphasis, unavailable actions and progress. Hover over the pin for its tooltip.' },
    { name: 'Search and lists', icon: ListFilter, hint: 'Filter the sample library and select a result. Try a search with no matches.' },
    { name: 'Commands', icon: Search, hint: 'Search the sample deck, filter by scope or move through the results with the arrow keys.' },
    { name: 'Overlays', icon: Layers, hint: 'Open a surface, navigate with the keyboard and press Escape to return.' },
    { name: 'Feedback', icon: TriangleAlert, hint: 'Compare short notices, recovery actions and an empty collection.' },
    { name: 'Preferences', icon: Monitor, hint: 'Preview the same controls in the settings dialog and its compact popover. Changes stay on this page.' },
    { name: 'Foundations', icon: Palette, hint: 'Inspect live values for this appearance and density. Copy a CSS variable to reuse it.' }
  ];
  const choices = (labels: string[]) => labels.map(label => ({label, value: label.toLowerCase()}));
  const library = ['Annual review', 'Market research', 'Product roadmap', 'Quarterly results', 'Team planning'];
  const slug = (name: string) => name.toLowerCase().replaceAll(' ', '-');
  const activeSection = () => sections.find(item => slug(item.name) === location.hash.slice(1)) ?? sections[0];
  let uiMotion = $state<UIMotionPreference>('system'), leftOpen = $state(true), rightOpen = $state(true);
  let section = $state(activeSection()), theme = $state('light'), palette = $state('indigo'), density = $state('editor');
  let name = $state('Quarterly results'), scope = $state('all slides'), notes = $state(true), hidden = $state(false);
  let description = $state(''), example = $state(''), pinned = $state(false), action = $state('Choose an action.');
  let query = $state(''), selected = $state(library[3]), search = $state<HTMLInputElement>();
  let dialog: HTMLDialogElement, draft = $state(''), resolved = $state(false), content: HTMLElement;
  const matches = $derived(library.filter(label => label.toLowerCase().includes(query.trim().toLowerCase())));
  let destination = $state('No selection');
  const sampleActions: SearchAction[] = [
    { id: 'command:Open document library', kind: 'command', label: 'Document library', key: '⌘O' },
    { id: 'slide:1', kind: 'slide', label: 'Slide 1', detail: 'Quarterly results' },
    { id: 'object:1', kind: 'object', label: 'Revenue by region', detail: 'Object · Slide 1' },
    { id: 'command:Insert chart', kind: 'command', label: 'Insert chart' },
    { id: 'command:Undo', kind: 'command', label: 'Undo', key: '⌘Z', disabled: true },
    { id: 'command:Settings', kind: 'command', label: 'Settings', key: '⌘,' }
  ].map(item => ({ ...item, kind: item.kind as SearchAction['kind'], disabled: !!item.disabled, run: () => {} }));
  let descending = $state(false);
  const sorted = $derived([...matches].sort((a,b) => descending ? b.localeCompare(a) : a.localeCompare(b)));
  $effect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    setUIMotion(uiMotion);
    document.documentElement.dataset.palette = palette;
  });
  function openDialog() {
    draft = name;
    dialog.showModal();
    dialog.querySelector('input')?.select();
  }
  function save() {
    if (!draft.trim()) return;
    name = draft.trim();
    dialog.close();
  }
</script>

<svelte:window onhashchange={() => { section = activeSection(); content.scrollTop = 0; }}/>
{#snippet preferences(compact: boolean)}
  <InterfacePreferences {compact} {theme} {palette} {uiMotion} {leftOpen} {rightOpen}
    onPalette={id => palette = id} onTheme={id => theme = id} onMotion={value => uiMotion = value}
    setPaneVisibility={(side, visible) => { if (side === 'left') leftOpen = visible; else rightOpen = visible; }}/>
{/snippet}
<EditorTooltip />
<div class="gallery">
  <aside>
    <BrandLockup caption="Design system" />
    <nav aria-label="Component gallery">
      {#each sections as item}
        <button aria-current={section.name === item.name ? 'page' : undefined}
          onclick={() => { location.hash = slug(item.name); content.scrollTop = 0; }}>
          <item.icon size={17}/>{item.name}
        </button>
      {/each}
    </nav>
    <div class="preferences">
      <label for="accent">Accent color</label>
      <select id="accent" bind:value={palette}>
        {#each palettes as option}<option value={option.id}>{option.label}</option>{/each}
      </select>
      <SegmentedControl label="Gallery appearance" options={choices(['Light','Dark','System'])} bind:value={theme} />
    </div>
  </aside>

  <main bind:this={content}>
    <div class="sheet">
      <div class="toolbar">
        <span>Component gallery</span>
        <SegmentedControl class="seg-compact" label="Density" options={choices(['Editor','Compact','Default','Spacious'])} bind:value={density} />
      </div>
      <h1>{section.name}</h1>
      <p class="intro">{section.hint}</p>
      <div class="samples" data-ui-density={density === 'editor' ? undefined : density}>
        {#if section.name === 'Forms'}
          <section>
            <SectionHeader title="Document options" detail="Live preview" />
            <div class="specimen">
              <Field label="Document name" error={name.trim() ? '' : 'Enter a document name.'}>
                {#snippet children(control)}<input {...control} bind:value={name} />{/snippet}
              </Field>
              <div class="pair">
                <span>Export range</span>
                <SegmentedControl label="Export range" options={choices(['All slides','Selection'])} bind:value={scope} />
              </div>
              <CheckboxGroup label="Include">
                <Checkbox label="Include speaker notes" bind:checked={notes}/>
                <Checkbox label="Include hidden slides" bind:checked={hidden} disabled={scope === 'selection'} />
              </CheckboxGroup>
              <Disclosure label="Advanced options" divided>
                <Field label="Description" hint="Visible in the document library.">
                  {#snippet children(control)}<textarea {...control} rows="2" bind:value={description}></textarea>{/snippet}
                </Field>
              </Disclosure>
              <ButtonGroup label="Document actions" align="end">
                <Button onclick={()=>{name=library[3]; scope='all slides'; notes=true; hidden=false; description='';}}>Reset</Button>
                <Button variant="primary" onclick={openDialog}>Rename…</Button>
              </ButtonGroup>
            </div>
          </section>
          <section>
            <SectionHeader title="Field states" />
            <div class="specimen">
              <Field label="With a hint" hint="Use a short, descriptive name.">
                {#snippet children(control)}<input {...control} placeholder="Untitled" />{/snippet}
              </Field>
              <Field label="Required" error={example.trim() ? '' : 'Enter a title to continue.'}>
                {#snippet children(control)}<input {...control} bind:value={example} required />{/snippet}
              </Field>
              <Field label="Read only">
                {#snippet children(control)}<input {...control} value="16:9 widescreen" readonly />{/snippet}
              </Field>
              <Field label="Disabled">
                {#snippet children(control)}<input {...control} value="Managed by workspace" disabled />{/snippet}
              </Field>
              <Checkbox label="Mixed selection" mixed disabled />
            </div>
          </section>
        {:else if section.name === 'Actions'}
          <section>
            <SectionHeader title="Emphasis" />
            <div class="specimen">
              <ButtonGroup label="Document">
                <Button variant="primary" onclick={openDialog}>Rename…</Button>
                <Button variant="secondary" onclick={()=>action='A copy was added to this example.'}>Duplicate</Button>
                <Button onclick={()=>action='Changes discarded.'}>Cancel</Button>
              </ButtonGroup>
              <ButtonGroup label="Selection">
                <IconButton label={pinned?'Unpin':'Pin'} aria-pressed={pinned} onclick={()=>pinned=!pinned}><Pin size={16}/></IconButton>
                <Button variant="danger" onclick={()=>action='Removed the sample selection.'}>Remove</Button>
                <Button onclick={()=>{action='Choose an action.'; pinned=false;}}><RotateCcw size={15}/>Reset</Button>
              </ButtonGroup>
              <p role="status">{action}</p>
            </div>
          </section>
          <section>
            <SectionHeader title="Availability" />
            <div class="specimen"><ButtonGroup label="Unavailable">
              <Button disabled>Undo</Button><Button variant="secondary" disabled>Export</Button>
              <Button variant="primary" busy>Saving</Button>
            </ButtonGroup></div>
          </section>
        {:else if section.name === 'Search and lists'}
          <section>
            <SectionHeader title="Library" detail="{matches.length} of {library.length}" />
            <div class="specimen">
              <SearchField label="Search documents" placeholder="Search documents" bind:value={query} bind:input={search}
                onclear={()=>{query=''; search?.focus();}}/>
              <div>
                {#each sorted as item}
                  <ListRow aria-pressed={selected===item} onclick={()=>selected=item}>
                    <span class="file"><FileText size={16}/>{item}</span>
                    {#if selected === item}<Check size={16}/>{/if}
                  </ListRow>
                {:else}
                  <EmptyState title="No matching documents" icon={Search} density="compact">
                    <Button onclick={()=>{query=''; search?.focus();}}>Clear search</Button>
                  </EmptyState>
                {/each}
              </div>
            </div>
          </section>
          <section>
            <SectionHeader title="Selected document" />
            <div class="ui-preview-frame cover">
              <span>Decksprig</span><strong>{selected}</strong><span>01</span>
            </div>
          </section>
        {:else if section.name === 'Commands'}
          <section class="command-example">
            <SectionHeader title="Search and commands" detail={destination}/>
            <div class="specimen">
              <SearchWorkspace preview actions={sampleActions} onselect={action => destination = action.label}/>
            </div>
          </section>
        {:else if section.name === 'Overlays'}
          <section>
            <SectionHeader title="Dialog" />
            <div class="specimen">
              <div class="file"><PanelTop size={18}/>{name || 'Untitled'}</div>
              <ButtonGroup label="Dialog"><Button variant="primary" onclick={openDialog}>Rename document…</Button></ButtonGroup>
            </div>
          </section>
          <section>
            <SectionHeader title="Popover and menu" />
            <div class="specimen">
              <ButtonGroup label="Library tools">
                <PopoverPanel title="View options" width={312} autoHeight>
                  {#snippet trigger()}View options{/snippet}
                  <CheckboxGroup label="View options">
                    <Checkbox label="Include speaker notes" bind:checked={notes} />
                    <Checkbox label="Include hidden slides" bind:checked={hidden} />
                  </CheckboxGroup>
                </PopoverPanel>
                <ActionMenu label="Sort by" items={[
                  {label:'Name A–Z', checked:!descending, onselect:()=>descending=false},
                  {label:'Name Z–A', checked:descending, onselect:()=>descending=true}
                ]}>Sort by</ActionMenu>
              </ButtonGroup>
              <p>{descending?'Name Z–A':'Name A–Z'} · Notes {notes?'on':'off'} · Hidden slides {hidden?'on':'off'}</p>
            </div>
          </section>
        {:else if section.name === 'Feedback'}
          <section>
            <SectionHeader title="Notifications" />
            <Notice tone="info" message="A previous draft is available." live={false}/>
            <Notice tone="warning" message="One slide uses a missing font." live={false}/>
            {#if resolved}
              <Notice tone="success" message="Changes saved.">{#snippet actions()}<Button onclick={()=>resolved=false}>Reset</Button>{/snippet}</Notice>
            {:else}
              <Notice tone="error" message="Couldn’t save changes.">{#snippet actions()}<Button onclick={()=>resolved=true}>Retry</Button>{/snippet}</Notice>
            {/if}
            <Notice tone="progress" message="Preparing preview…" live={false}/>
          </section>
          <section>
            <SectionHeader title="Empty state" />
            <div class="specimen"><EmptyState title="No documents yet" description="Create a document to start your library." icon={FolderOpen}/></div>
          </section>
        {:else if section.name === 'Preferences'}
          <section class="full">
            <SectionHeader title="Interface and workspace" detail="Dialog"/>
            <div class="specimen">{@render preferences(false)}</div>
          </section>
          <section class="compact">
            <SectionHeader title="Quick settings" detail="Popover"/>
            <div class="specimen">{@render preferences(true)}</div>
          </section>
        {:else}
          <TokenReference/>
        {/if}
        <dialog class="modal" aria-labelledby="rename-title" bind:this={dialog} use:modalFocus>
          <DialogHeader title="Rename document" titleId="rename-title" onclose={()=>dialog.close()}/>
          <div class="modal-body" use:dialogPane>
            <DialogStack>
              <Field label="Document name" hint="This only changes the example." error={draft.trim()?'':'Enter a document name.'}>
                {#snippet children(control)}<input {...control} bind:value={draft} onkeydown={e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();save();}}}/>{/snippet}
              </Field>
            </DialogStack>
          </div>
          <DialogFooter>{#snippet actions()}
            <Button onclick={()=>dialog.close()}>Cancel</Button>
            <Button variant="primary" disabled={!draft.trim()} onclick={save}>Rename</Button>
          {/snippet}</DialogFooter>
        </dialog>
      </div>
    </div>
  </main>
</div>

<style>
  .gallery { height: 100%; display: grid; grid-template-columns: 224px minmax(0,1fr); background: var(--surface-chrome); color: var(--text-primary); font: var(--ui-text)/var(--ui-line-body) var(--font-ui); }
  aside, main { min-height: 0; overflow: auto; }
  aside { padding: 28px 16px 22px; display: flex; flex-direction: column; gap: 36px; background: var(--surface-start); border-right: 1px solid var(--border-subtle); }
  aside :global(.brand-lockup) { margin-inline-start: 8px; }
  nav { display: grid; gap: var(--space-1); }
  nav button { display: flex; gap: var(--space-3); padding: 10px 12px; justify-content: start; color: var(--text-secondary); border-radius: var(--r-control); font-size: var(--ui-text); }
  nav button:hover { background: var(--state-hover); }
  nav button[aria-current] { background: var(--accent-soft); color: var(--text-primary); font-weight: var(--ui-weight-semibold); }
  nav button[aria-current] :global(svg) { color: var(--accent); }
  .preferences { margin-top: auto; display: grid; gap: var(--space-2); padding: 16px 4px 0; border-top: 1px solid var(--border-subtle); }
  .preferences select { font-size: var(--ui-text); min-height: var(--control-md); }
  .preferences label, .pair span, p { color: var(--text-secondary); margin: 0; }
  .preferences label, .pair span { font-size: var(--ui-label); }
  .sheet { margin: 0 auto; max-width: 1080px; padding: 24px clamp(28px,5vw,72px) 60px; }
  .toolbar { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; padding-bottom: 20px; border-bottom: 1px solid var(--border-subtle); font-weight: var(--ui-weight-medium); }
  h1 { margin: 36px 0 8px; font: 650 28px/1.25 var(--font-brand); letter-spacing: -0.025em; }
  .intro { line-height: var(--ui-line-reading); margin-bottom: 36px; }
  .samples { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,320px),1fr)); gap: 32px; align-items: start; }
  section, .specimen, .pair { display: grid; grid-template-columns: minmax(0,1fr); align-content: start; min-width: 0; gap: var(--ui-group-gap); }
  .specimen { padding: var(--dialog-gutter); border: 1px solid var(--border-default); border-radius: var(--r-panel); gap: var(--dialog-section-gap); }
  .pair { gap: var(--ui-field-gap); }
  .file { display: flex; align-items: center; gap: var(--space-3); overflow-wrap: anywhere; }
  .file :global(svg) { flex: none; color: var(--text-secondary); }
  .cover { aspect-ratio: 16/9; background: var(--accent); color: var(--text-on-accent); display: flex; flex-direction: column; justify-content: space-between; padding: 7%; font-family: var(--font-brand); }
  .cover strong { font-size: 28px; letter-spacing: -.02em; line-height: 1.15; }
  .cover span:last-child { align-self: end; }
  .command-example { grid-column: 1 / -1; }
  .full { grid-column: 1 / -1; max-width: 660px; }
  .sheet { container: gallery / inline-size; }
  @container gallery (min-width: 56rem) {
    .samples:has(.full) { grid-template-columns: minmax(0, 1fr) 320px; }
    .command-example { grid-column: 1 / -1; }
  .full { grid-column: auto; }
  }
  .compact { width: min(100%, 320px); }
  .preferences :global(.ui-segmented) { display: flex; flex-wrap: wrap; }
  .preferences :global(.ui-segmented > button) { flex: 1; min-width: 0; padding-inline: var(--space-1); }
</style>
