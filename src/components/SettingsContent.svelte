<script lang="ts">
  import InterfacePreferences from './InterfacePreferences.svelte';
  import Notice from './ui/Notice.svelte';
  import AsyncFeature from './AsyncFeature.svelte';
  import { Monitor, Sparkles, AppWindow, Link2, Info, BookOpen, ExternalLink, ArrowRight } from '@lucide/svelte';
  import BrandLockup from './BrandLockup.svelte';
  import { isBrowserEdition } from '../core/runtime';
  import { BRAND } from '../branding';
  import { Button, Disclosure, Field, PreferenceGroup } from './ui';
  import { uiChange, type UIMotionPreference } from '../ui-motion';
  import type { AISettings } from '../../server/ai';
  let {compact = false, onMoreSettings, settingsTab, onTab, theme, palette, uiMotion, leftOpen, rightOpen, setPaneVisibility, onTheme, onPalette, onMotion, aiSettings, onAISettings, serverConfigured, aiModels, aiConnection, modelsBusy = false, modelsFailed = false, applyAppearance, findAIModels, onOpenAI, aiOpenLabel = 'Open AI editor', prototypeClientId, onPrototypeClientId, onPrototype, hasDocument, previewing, onLibrary, onHelp}: {
    compact?: boolean; onMoreSettings?: () => void;
    settingsTab: string; onTab: (value: string) => void; theme: string; palette: string; uiMotion: UIMotionPreference;
    leftOpen: boolean; rightOpen: boolean; setPaneVisibility: (side: 'left' | 'right', visible: boolean) => void;
    onTheme: (value: string) => void; onPalette: (value: string) => void; onMotion: (value: UIMotionPreference) => void;
    aiSettings: AISettings; onAISettings: (patch: Partial<AISettings>) => void; serverConfigured: boolean; aiModels: string[]; aiConnection: string; modelsBusy?: boolean; modelsFailed?: boolean;
    applyAppearance: () => void; findAIModels: () => void; onOpenAI: () => void; aiOpenLabel?:string;
    prototypeClientId: string; onPrototypeClientId: (value: string) => void; onPrototype: () => void;
    hasDocument: boolean; previewing: boolean; onLibrary: () => void; onHelp: () => void;
  } = $props();
  const hasPrototypeClientId=$derived(Boolean(prototypeClientId));
  let figmaControlsOpen=$state(false);
  $effect(()=>{if(hasPrototypeClientId)figmaControlsOpen=true;});
  const mcpConfig = isBrowserEdition ? null : {mcpServers:{'deck-studio':{command:'npm',args:['--prefix','/absolute/path/to/decksprig','run','--silent','mcp'],env:{DECK_STUDIO_DATA:'/absolute/path/to/decksprig/.data'}}}};
  const categories = [
    { id: 'appearance', label: 'Interface', icon: Monitor },
    { id: 'ai', label: 'AI models', icon: Sparkles },
    { id: 'embeds', label: 'Prototypes', ariaLabel: 'Prototypes and embed settings', icon: AppWindow },
    ...(isBrowserEdition ? [] : [{ id: 'agents', label: 'Agents', ariaLabel: 'Agents and MCP connection settings', icon: Link2 }]),
    { id: 'storage', label: 'Storage', icon: BookOpen },
    { id: 'about', label: 'About', icon: Info }
  ];
</script>

{#snippet preferences()}
  <InterfacePreferences {compact} {theme} {palette} {uiMotion} {leftOpen} {rightOpen}
    {onTheme} {onPalette} {onMotion} {setPaneVisibility}/>
{/snippet}

{#if compact}
  <div class="quick-settings ui-control-surface ui-property-surface">
    {@render preferences()}
    <div class="quick-settings-more ui-popover-more">
      <Button variant="quiet" onclick={onMoreSettings}>More settings…<ArrowRight size={16}/></Button>
    </div>
  </div>
{:else}
  <div class="settings-frame">
    <div class="settings-layout ui-control-surface ui-property-surface">
      <nav aria-label="Settings categories">
        {#each categories as tab}
          <button class:active={settingsTab === tab.id} aria-pressed={settingsTab === tab.id}
            aria-label={tab.ariaLabel ?? tab.label} title={tab.ariaLabel}
            onclick={event => {
              event.currentTarget.closest('.modal-body')?.scrollTo({top: 0});
              onTab(tab.id);
            }}>
            <tab.icon size={16}/>{tab.label}
          </button>
        {/each}
      </nav>
      <div class="settings-body" use:uiChange={settingsTab}>
        {#if settingsTab==='appearance'}
          <h3>Interface and workspace</h3>
          {@render preferences()}
          <p class="hint settings-footnote">Saved in this browser.</p>
        {:else if settingsTab==='ai'}
          <h3>AI models</h3>
          <PreferenceGroup title="Connect provider">
            <Field label="Provider type">{#snippet children(control)}<select {...control} class="ui-property-input" aria-label="AI provider type" disabled={modelsBusy} value={aiSettings.provider} onchange={event=>onAISettings({provider:event.currentTarget.value as AISettings['provider']})}><option value="compatible">{isBrowserEdition?'OpenAI-compatible':'Local / OpenAI-compatible'}</option><option value="openai">OpenAI Responses API</option></select>{/snippet}</Field>
            {#if aiSettings.provider==='compatible'}<Field label="API base URL">{#snippet children(control)}<input {...control} class="ui-property-input" aria-label="AI API base URL" disabled={modelsBusy} value={aiSettings.baseUrl} onchange={event=>onAISettings({baseUrl:event.currentTarget.value})} placeholder={isBrowserEdition?'https://api.example.com/v1':'http://127.0.0.1:11434/v1'} spellcheck="false"/>{/snippet}</Field>{/if}
            <Field label="API key" hint="Used for this session only.">{#snippet children(control)}<input {...control} class="ui-property-input" aria-label="API key" disabled={modelsBusy} type="password" value={aiSettings.apiKey} oninput={event=>onAISettings({apiKey:event.currentTarget.value})} autocomplete="off" placeholder="Enter a key if required"/>{/snippet}</Field>
            <p class="hint settings-connection-state">{serverConfigured?'A key is already available.':aiSettings.provider==='compatible'?'Local models may not need a key.':'Enter your provider’s API key.'}</p>
          </PreferenceGroup>
          <PreferenceGroup title="Choose model"><Field label="Model name">{#snippet children(control)}<input {...control} class="ui-property-input" aria-label="Model name" disabled={modelsBusy} list="available-ai-models" value={aiSettings.model} oninput={event=>onAISettings({model:event.currentTarget.value})} placeholder="Provider’s model name" spellcheck="false"/>{/snippet}</Field><datalist id="available-ai-models">{#each aiModels as model}<option value={model}></option>{/each}</datalist><Button variant="quiet" busy={modelsBusy} onclick={findAIModels}>Find models</Button>{#if aiConnection}<Notice tone={modelsFailed?'error':'info'} title={modelsFailed?'Models could not be found':undefined} message={aiConnection}/>{/if}</PreferenceGroup>
          <div class="settings-actions"><Button variant="primary" onclick={onOpenAI}>{aiOpenLabel}</Button></div>
        {:else if settingsTab==='embeds'}
          <h3>Prototype embeds</h3><p class="hint">Add a share link. Choose Interact while presenting.</p><div class="settings-actions"><Button variant="secondary" disabled={!hasDocument || previewing} onclick={onPrototype}>Add prototype to slide</Button></div>
          <div class="settings-disclosure"><Disclosure divided label="Figma controls" note="Optional" bind:open={figmaControlsOpen}><div class="settings-disclosure-body"><p class="hint">To enable restart controls, enter your Figma app’s public client ID.</p><Field label="Figma client ID">{#snippet children(control)}<input {...control} class="ui-property-input" aria-label="Figma client ID" value={prototypeClientId} onchange={event=>onPrototypeClientId(event.currentTarget.value)} placeholder="Public Figma OAuth client ID" spellcheck="false"/>{/snippet}</Field><p class="hint">Allow this site as an embed domain in your Figma app.</p><div class="settings-site"><span>Current site</span><code>{window.location.origin}</code></div><p class="hint">Use Reload if Figma does not report that it is ready. Exported pages need their own allowed domain.</p><a class="settings-help-link" tabindex="0" href="https://developers.figma.com/docs/embeds/embed-api/" target="_blank" rel="noopener noreferrer">Figma Embed API setup <ExternalLink size={16} /></a></div></Disclosure></div>
        {:else if settingsTab==='agents'}
          <h3>Agent connection</h3><p class="hint">Review agent changes in the AI panel.</p><div class="settings-disclosure"><Disclosure divided label="MCP connection settings"><div class="settings-disclosure-body"><p class="hint">Replace the project path, then add this configuration to your agent client.</p><pre class="code-block">{JSON.stringify(mcpConfig,null,2)}</pre><p class="hint">Reconnect your agent after changing this configuration.</p></div></Disclosure></div>
        {:else if settingsTab==='storage'}
          <AsyncFeature feature="storage-settings" />
        {:else if settingsTab==='about'}
          <div class="brand-about"><BrandLockup size="large" caption={BRAND.description}/><p class="brand-about-intro">{isBrowserEdition?'A browser editor':'A local editor'} for portfolios, reviews, and presentations.</p><dl class="brand-facts"><div><dt>Version</dt><dd>{BRAND.version}</dd></div><div><dt>Workspace</dt><dd>{isBrowserEdition?'Documents and history in this browser':'Local documents and version history'}</dd></div></dl><div class="brand-about-actions"><Button variant="primary" onclick={onLibrary}><BookOpen size={16}/>Open document library</Button><Button variant="secondary" onclick={onHelp}>Keyboard shortcuts</Button></div><p class="brand-about-footnote">{isBrowserEdition?'Export a Deck file (.deck.json) before switching browsers or clearing site data. Documents do not sync automatically.':'Documents are saved on this device.'}</p><div class="brand-about-actions brand-legal-links"><a href="/privacy.html" target="_blank" rel="noopener noreferrer">Data and privacy<ExternalLink size={16}/></a><a href="/licenses.html" target="_blank" rel="noopener noreferrer">Licenses and credits<ExternalLink size={16}/></a></div></div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
.brand-legal-links{margin-top:12px;gap:4px 16px;flex-wrap:wrap}.brand-legal-links a{display:inline-flex;align-items:center;gap:6px;min-height:44px;color:var(--text-secondary);font-size:var(--ui-label);white-space:nowrap;text-underline-offset:3px}

.quick-settings { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-3); }
.settings-body > :global(.ui-preference) { margin-block: var(--dialog-section-gap); }
.settings-body > :global(.ui-preference) :global(.hint) { margin: 0; }
.settings-body > :global(.ui-preference) :global(.ui-button) { justify-self: start; }
.settings-body .settings-footnote { margin: var(--dialog-section-gap) 0 0; }
.settings-layout nav { position: sticky; top: 0; }
.settings-frame{container:settings-content / inline-size;min-width:0}
/* Keep the category rail still when the next page has a different height.
   The dialog owns the viewport cap and scrolls its body on short desktops. */
:global(.modal-body):has(.settings-frame) { height: 36rem; }
.settings-layout { align-items: start; }
@container settings-content (max-width:30rem){
  .settings-layout{grid-template-columns:minmax(0,1fr);gap:24px}
  .settings-layout nav{position:static;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,7.5rem),1fr));gap:4px}
  .settings-layout nav button{min-width:0;min-height:44px;padding:8px;justify-content:center;white-space:normal;overflow-wrap:anywhere}
}
</style>
