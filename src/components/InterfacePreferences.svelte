<script lang="ts">
  import { Checkbox, CheckboxGroup, PalettePicker, PreferenceGroup, SegmentedControl } from './ui';
  import { palettes } from './ui/palettes';
  import type { UIMotionPreference } from '../ui-motion';

  let { compact = false, theme, palette, uiMotion, leftOpen, rightOpen,
    onTheme, onPalette, onMotion, setPaneVisibility }: {
    compact?: boolean; theme: string; palette: string; uiMotion: UIMotionPreference;
    leftOpen: boolean; rightOpen: boolean;
    onTheme: (id: string) => void; onPalette: (id: string) => void;
    onMotion: (value: UIMotionPreference) => void;
    setPaneVisibility: (side: 'left' | 'right', visible: boolean) => void;
  } = $props();
  const appearances = [
    { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }
  ];
  const motions = [{ value: 'system', label: 'System' }, { value: 'reduced', label: 'Reduce motion' }];
</script>

<div class="preferences" class:compact>
  <PreferenceGroup title="Appearance" inline>
    <SegmentedControl label="Appearance" options={appearances} value={theme} onchange={onTheme}/>
  </PreferenceGroup>
  <PreferenceGroup title="Accent color" detail={compact ? palettes.find(item => item.id === palette)?.label : undefined}>
    <PalettePicker value={palette} onchange={onPalette} {compact}/>
  </PreferenceGroup>
  <PreferenceGroup title="Workspace panels" inline>
    <CheckboxGroup label="Workspace panels" columns={2}>
      <Checkbox label="Slides" checked={leftOpen}
        onchange={event => setPaneVisibility('left', event.currentTarget.checked)}/>
      <Checkbox label="Editing panel" checked={rightOpen}
        onchange={event => setPaneVisibility('right', event.currentTarget.checked)}/>
    </CheckboxGroup>
  </PreferenceGroup>
  {#if !compact}
    <PreferenceGroup title="Interface motion" hint="Slide animations stay unchanged." inline>
      <SegmentedControl label="Interface motion" options={motions} value={uiMotion}
        onchange={value => onMotion(value as UIMotionPreference)}/>
    </PreferenceGroup>
  {/if}
</div>

<style>
  .preferences { display: grid; grid-template-columns: minmax(0,1fr); gap: var(--dialog-section-gap); }
  .preferences:not(.compact) > :global(.ui-preference + .ui-preference) {
    border-top: 1px solid var(--dialog-divider);
    padding-top: var(--dialog-section-gap);
  }
  .preferences :global(.ui-checks) { grid-template-columns: repeat(auto-fit, minmax(min(100%, 7rem), 1fr)); }
  .preferences :global(.ui-segmented) { display: flex; flex-wrap: wrap; }
  .preferences :global(.ui-segmented > button) { flex: 1 1 auto; min-width: 0; padding-inline: var(--space-2); }
  .compact { gap: var(--space-3); }
</style>
