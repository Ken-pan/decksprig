<script lang="ts">
  import { Check, FileText, FolderOpen, Layers, ListFilter, MousePointer2,
    Palette, PanelTop, Pin, RotateCcw, Search, SlidersHorizontal, TriangleAlert } from '@lucide/svelte';
  import { ActionMenu, Button, ButtonGroup, Checkbox, CheckboxGroup, DialogFooter, DialogHeader,
    DialogStack, Disclosure, EmptyState, Field, IconButton, ListRow, PopoverPanel, SearchField,
    SectionHeader, SegmentedControl } from './ui';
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
    { name: 'Overlays', icon: Layers, hint: 'Open a surface, navigate with the keyboard and press Escape to return.' },
    { name: 'Feedback', icon: TriangleAlert, hint: 'Compare short notices, recovery actions and an empty collection.' },
    { name: 'Foundations', icon: Palette, hint: 'Inspect the active palette, spacing scale and elevation.' }
  ];
  const choices = (labels: string[]) => labels.map(label => ({label, value: label.toLowerCase()}));
  const library = ['Annual review', 'Market research', 'Product roadmap', 'Quarterly results', 'Team planning'];
  let section = $state(sections[0]), theme = $state('light'), palette = $state('indigo'), density = $state('default');
  let name = $state('Quarterly results'), scope = $state('all slides'), notes = $state(true), hidden = $state(false);
  let description = $state(''), example = $state(''), pinned = $state(false), action = $state('Choose an action.');
  let query = $state(''), selected = $state(library[3]), search = $state<HTMLInputElement>();
  let dialog: HTMLDialogElement, draft = $state(''), resolved = $state(false), content: HTMLElement;
  const matches = $derived(library.filter(label => label.toLowerCase().includes(query.trim().toLowerCase())));
  let descending = $state(false);
  const sorted = $derived([...matches].sort((a,b) => descending ? b.localeCompare(a) : a.localeCompare(b)));
  $effect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.palette = palette;
  });
  function measure(node: HTMLElement) {
    const observer = new ResizeObserver(() => {
      node.dataset.size = node.offsetWidth + 'px';
    });
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }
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

<EditorTooltip />
<div class="gallery">
  <aside>
    <BrandLockup caption="Design system" />
    <nav aria-label="Component gallery">
      {#each sections as item}
        <button aria-current={section.name === item.name ? 'page' : undefined}
          onclick={() => { section = item; content.scrollTop = 0; }}>
          <item.icon size={17}/>{item.name}
        </button>
      {/each}
    </nav>
    <div class="preferences">
      <label for="accent">Accent color</label>
      <select id="accent" bind:value={palette}>
        {#each palettes as option}<option value={option.id}>{option.label}</option>{/each}
      </select>
      <SegmentedControl label="Appearance" options={choices(['Light','Dark'])} bind:value={theme} />
    </div>
  </aside>

  <main bind:this={content}>
    <div class="sheet">
      <div class="toolbar">
        <span>Component gallery</span>
        <SegmentedControl class="seg-compact" label="Density" options={choices(['Compact','Default','Spacious'])} bind:value={density} />
      </div>
      <h1>{section.name}</h1>
      <p class="intro">{section.hint}</p>
      <div class="samples" data-ui-density={density}>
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
        {:else}
          <section>
            <SectionHeader title="Semantic colors" />
            {#each ['accent','text-primary','text-secondary','danger-text','field-surface','border-subtle','surface-sunken','surface-top'] as token}
              <div class="file"><i style:background={'var(--'+token+')'}></i><code>--{token}</code></div>
            {/each}
          </section>
          <section>
            <SectionHeader title="Spacing and size" detail={density} />
            {#each ['ui-field-gap','ui-group-gap','dialog-section-gap','dialog-gutter','control-md'] as token}
              <div class="measure">
                <code>--{token}</code>
                <div use:measure style:width={'var(--'+token+')'}></div>
              </div>
            {/each}
            <div class="elevations">
              <span>Popover</span><span>Dialog</span>
            </div>
          </section>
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
  .file, .measure, .elevations { display: flex; align-items: center; gap: var(--space-3); overflow-wrap: anywhere; }
  .file :global(svg) { flex: none; color: var(--text-secondary); }
  .cover { aspect-ratio: 16/9; background: var(--accent); color: var(--text-on-accent); display: flex; flex-direction: column; justify-content: space-between; padding: 7%; font-family: var(--font-brand); }
  .cover strong { font-size: 28px; letter-spacing: -.02em; line-height: 1.15; }
  .cover span:last-child { align-self: end; }
  i { width: 28px; height: 28px; border-radius: var(--r-control); border: 1px solid var(--border-default); }
  code { font-size: var(--ui-label); color: var(--text-secondary); }
  .measure code { min-width: 22ch; }
  .measure div { position: relative; background: var(--accent); height: var(--space-3); border-radius: 2px; }
  .measure div::after { content: attr(data-size); position: absolute; left: calc(100% + 12px); top: 50%; transform: translateY(-50%); font-size: var(--ui-label); color: var(--text-secondary); }
  .elevations { background: var(--surface-start); padding: var(--space-6); gap: var(--space-6); margin-top: var(--space-4); }
  .elevations span { flex: 1; text-align: center; padding: 28px 0; background: var(--surface-top); box-shadow: var(--shadow-popover); border-radius: var(--r-popover); }
  .elevations span + span { box-shadow: var(--shadow-modal); border-radius: var(--r-dialog); }
</style>
