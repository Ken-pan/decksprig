<script lang="ts">
  import DialogHeader from './ui/DialogHeader.svelte';
  import {MediaQuery} from 'svelte/reactivity';
  const coarse=new MediaQuery('(pointer:coarse)');
  import CellTextDetails from './CellTextDetails.svelte';
  import {numericFieldValidity} from './ui/numeric-validity.svelte';
  const numericFields=numericFieldValidity();
  import ColorField from './ui/ColorField.svelte';
  import NumberField from './ui/NumberField.svelte';
  import {onMount, tick, untrack} from 'svelte';
  import {Bold, Italic, Underline, Strikethrough, AlignLeft, AlignCenter, AlignRight, ChevronDown, SlidersHorizontal, Baseline, Check, X} from '@lucide/svelte';
  import {Button} from './ui';
  import PropertyChoice from './ui/PropertyChoice.svelte';
  import {deckDesignSystem,COLOR_LABELS,TEXT_LABELS} from '../core/deck-design-system';
  import {documentTextChoices} from '../core/document-style-choices';
  import {objectTextStyleOperations,objectColorStyleOperations} from '../core/object-style-operations';
  import {COLOR_ROLES,type ColorRole,type TextRole} from '../core/design-system-schema';
  import DocumentColorChoices from './DocumentColorChoices.svelte';
  import {swatchInk} from '../selection-color';
  import {propertyColor} from '../core/property-color';
  import {positionFormatting,closeFormatting} from '../text-formatting-popup';
  import '../selection-tools.css';
  import {editor} from '../core/editor.svelte';
  import {textSelectionState} from '../core/text-properties';
  import {textRangeStylePatch, textRangeTarget, type TextFormatPatch, type TextFormatState, type TextRange} from '../core/text-range-format';
  let {inline=false,allowCaret=false,characters=false,opaqueColor=false,alignmentLabel='Paragraph alignment',readInline,onformat,onfinish}: {onfinish?:(cancel?:boolean)=>void;inline?:boolean;allowCaret?:boolean;characters?:boolean;opaqueColor?:boolean;alignmentLabel?:string; readInline: () => TextFormatState | null; onformat: (patch: TextFormatPatch, range?: TextRange) => Promise<void> | void} = $props();
  let context=$state<TextFormatState|null>(null), menu=$state<'size'|'color'|'style'|''>(''), opened=$state(false);
  let popup=$state<HTMLDivElement>(), sizeButton=$state<HTMLButtonElement>(), colorButton=$state<HTMLButtonElement>(), styleButton=$state<HTMLButtonElement>();
  let numeric=$state<number|string|undefined>(''), hex=$state(''), colorValid=$state(true),generation=$state(0), popupFrame=0;
  const id=$props.id();
  const elements=$derived(inline&&context ? [textRangeTarget(context.element,context.range)] : editor.selection.filter(e=>e.type==='text'));
  const selection=$derived(textSelectionState(elements));
  const size=$derived(selection.properties.fontSize),color=$derived(selection.properties.fill),alignment=$derived(selection.properties.align);
  const bold=$derived(selection.bold),italic=$derived(selection.italic),underline=$derived(selection.underline),strike=$derived(selection.strikethrough);
  const disabled=$derived(!elements.some(e=>!e.locked)||(inline&&(!context||!(allowCaret||context.capabilities?.caret)&&context.range.start===context.range.end)));
  const system=$derived(deckDesignSystem(editor.deck??{}));
  const styleElements=$derived(elements.filter(e=>!e.locked&&!e.resource&&!e.sourceRegion));
  const choices=$derived(editor.deck?documentTextChoices(editor.deck,inline?elements:styleElements):[]);
  const linkedRole=$derived(!inline&&styleElements.length&&styleElements.every(e=>e.design?.text===styleElements[0].design?.text)?styleElements[0].design?.text:undefined);
  const typeOverrides=$derived(styleElements.some(e=>e.design?.overrides?.length||e.design?.font));
  const colorRole=$derived(inline?!color.mixed?COLOR_ROLES.find(r=>system.colors[r].toLowerCase()===color.value?.toLowerCase()):undefined:styleElements.length&&styleElements.every(e=>e.design?.fill===styleElements[0].design?.fill)?styleElements[0].design?.fill:'mixed');
  const sizeReady=$derived(Boolean(String(numeric??'').trim())&&numericFields.valid);
  const sizes=[12,16,20,24,28,32,40,48,56,64,72,92,120,144];
  const colors=$derived([...new Set((editor.slide?.elements.map(e=>e.fill)||[]).filter(c=>/^#[\da-f]{6}$/i.test(c)&&!Object.values(system.colors).some(v=>v.toLowerCase()===c.toLowerCase())))].slice(0,14));
  let fromPointer=false;
  const sizeLabel=$derived(size.mixed?'Mixed':String(Math.round((size.value??32)*10)/10));
  const scope=$derived(context?.range.start===context?.range.end?'Applies to new text':'Selected text only');
  function refresh() { context=inline ? readInline() : null; }
  $effect(()=>{inline; editor.editingId; untrack(refresh);});
  function origin() { return menu==='size'?sizeButton:menu==='color'?colorButton:styleButton; }
  function position() {
    if(!popup?.matches(':popover-open'))return;
    const button=origin();if(!button)return;
    const body=popup.querySelector<HTMLElement>('.selection-format-body');
    const header=popup.querySelector<HTMLElement>('header');
    positionFormatting(popup,button,(body?.scrollHeight??0)+(header?.offsetHeight??0)+2);
  }
  function schedule() { cancelAnimationFrame(popupFrame);popupFrame=requestAnimationFrame(position); }
  async function open(next:typeof menu, event:MouseEvent) {
    fromPointer=event.detail>0;
    refresh();if(disabled)return;
    if(menu===next&&popup?.matches(':popover-open')){close();return;}
    popup?.hidePopover();menu=next;generation++;colorValid=true; numeric=size.mixed?'':String(size.value??32);hex=color.mixed?'':String(color.value??'#111827');
    await tick();popup?.showPopover();popup?.querySelector('.selection-format-body')?.scrollTo(0,0);position();popup?.focus({preventScroll:true});
  }
  function close() { popup?.hidePopover();closeFormatting(origin(),fromPointer); }
  async function apply(patch:TextFormatPatch) {
    const focused = document.activeElement as HTMLElement | null, fromPopup = popup?.matches(':popover-open');
    const captured=inline?(readInline()??context):null;
    if(inline){if(!captured||!(allowCaret||captured.capabilities?.caret)&&captured.range.start===captured.range.end)return;await onformat(patch,captured.range);}
    else if(editor.slide)editor.commit(editor.selection.filter(e=>e.type==='text'&&!e.locked).map(e=>({op:'update_element',slideId:editor.slide!.id,elementId:e.id,patch:textRangeStylePatch(e,patch)})));
    refresh();popup?.hidePopover();if(!inline)(fromPopup ? origin() : focused)?.focus({preventScroll:true});
  }
  async function chooseTextStyle(role:TextRole){
    if(!editor.deck)return;
    if(inline){const captured=readInline()??context;if(!captured)return;const style=system.typography[role],size=documentTextChoices(editor.deck,[captured.element]).find(c=>c.role===role)!.size!;await apply({fontFamily:style.fontFamily,fontSize:size,fontWeight:style.fontWeight});}
    else if(editor.slide){const deck=editor.operationDocument();editor.commit(styleElements.flatMap(e=>objectTextStyleOperations(deck,editor.slide!.id,[e.id],role,e.design?.text===role)));close();}
  }
  function chooseColor(role:ColorRole){
    if(inline){void apply({fill:system.colors[role]});return;}
    if(editor.slide&&editor.deck){editor.commit(objectColorStyleOperations(editor.operationDocument(),editor.slide.id,styleElements.map(e=>e.id),'fill',role));close();}
  }
  function customSize(event:SubmitEvent) {event.preventDefault();const value=Number(numeric);if(String(numeric??'').trim()&&Number.isFinite(value)&&value>=4&&value<=500)void apply({fontSize:value});}
  function customColor(event:SubmitEvent) {event.preventDefault();const color=propertyColor(hex);if(colorValid&&color)void apply({fill:color});}
  function key(event:KeyboardEvent) {
    if(event.key!=='Escape'||event.isComposing||event.keyCode===229) return;
    if(!(event.target instanceof Element)||event.target.closest('[popover]:popover-open')!==popup) return;
    event.preventDefault();event.stopPropagation();close();
  }
  function formatKey(event: KeyboardEvent) {
    const key = event.key.toLowerCase(), target = event.target;
    const sizeStep=event.shiftKey?(event.code==='Period'?1:event.code==='Comma'?-1:0):0;
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || !(event.metaKey || event.ctrlKey) || !(event.shiftKey?key==='x'||sizeStep:['b','i','u'].includes(key))) return;
    if (!(target instanceof HTMLElement) || !target.closest('.canvas-stage,.layer-browser,.object-properties') || target.closest('input,textarea,select') || target.closest('[contenteditable="true"]') && !inline || document.querySelector('dialog:modal,[popover]:popover-open:not([role="tooltip"])')) return;
    event.preventDefault(); event.stopImmediatePropagation();
    refresh();
    if (event.repeat || disabled) return;
    if(sizeStep){
      if(!size.mixed&&size.value!=null)void apply({fontSize:Math.max(4,Math.min(500,size.value+sizeStep))});
      else editor.notify('Select text with one font size first.');
      return;
    }
    void apply(key === 'b' ? {fontWeight: bold === true ? 400 : 700} : key === 'i' ? {italic: italic !== true} : key==='x'?{strikethrough:strike!==true,...(strike!==true?{underline:false}:{})}:{underline: underline !== true,...(underline!==true?{strikethrough:false}:{})});
  }
  onMount(()=>{
    const observer=new ResizeObserver(schedule);if(popup)observer.observe(popup);
    document.addEventListener('selectionchange',refresh);document.addEventListener('input',refresh);
    window.addEventListener('deck-studio-text-format',refresh);window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);document.addEventListener('scroll',schedule,true);
    window.addEventListener('keydown',formatKey,true);
    return()=>{observer.disconnect();cancelAnimationFrame(popupFrame);document.removeEventListener('selectionchange',refresh);document.removeEventListener('input',refresh);window.removeEventListener('keydown',formatKey,true);window.removeEventListener('deck-studio-text-format',refresh);window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);document.removeEventListener('scroll',schedule,true);};
  });
  import {popoverFocus} from '../ui-focus';
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="text-quick-tools" data-text-formatting onpointerdowncapture={refresh}>
  <span id={`${id}-size-description`} hidden>{disabled?'Select text to format':size.mixed?'Mixed font sizes':`Current size ${size.value}`}</span>
  <span id={`${id}-color-description`} hidden>{disabled?'Select text to format':color.mixed?'Mixed text colors':`Current color ${color.value}`}</span>
  {#if inline&&(characters||context?.capabilities?.characters)}<CellTextDetails {readInline} {onformat} {disabled} showFamily={!characters}/>{/if}
  <button bind:this={sizeButton} class="text-btn quick-size" aria-label={`${sizeLabel}${size.mixed?'':' px'} · Text style and size`} aria-describedby={`${id}-size-description`} title={disabled?'Select text to format':'Text style and size'} aria-haspopup="dialog" aria-controls={id} aria-expanded={opened&&menu==='size'} disabled={disabled} onclick={event=>open('size',event)}><span>{sizeLabel}{#if !size.mixed}<small aria-hidden="true">{' '}px</small>{/if}</span><ChevronDown class="quick-chevron" size={14}/></button>
  <button class="icon-btn" aria-label="Bold" title={disabled?'Select text to format':'Bold'} aria-pressed={bold} disabled={disabled} onpointerdown={event=>event.preventDefault()} onclick={()=>apply({fontWeight:bold===true?400:700})}><Bold size={16}/></button>
  <button bind:this={colorButton} class="text-btn quick-color" aria-label="Text color" aria-describedby={`${id}-color-description`} title={disabled?'Select text to format':'Text color'} aria-haspopup="dialog" aria-controls={id} aria-expanded={opened&&menu==='color'} disabled={disabled} onclick={event=>open('color',event)}><span class="selection-color-glyph text-color-glyph" aria-hidden="true"><Baseline size={16}/><span class="selection-color-mark" class:mixed={color.mixed} style:background={color.mixed?undefined:color.value}></span></span></button>
  <button bind:this={styleButton} class="text-btn quick-style" aria-label="More text formatting" title="More text formatting" aria-haspopup="dialog" aria-controls={id} aria-expanded={opened&&menu==='style'} disabled={disabled} onclick={event=>open('style',event)}><SlidersHorizontal size={16} aria-hidden="true"/><ChevronDown class="quick-chevron" size={14}/></button>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div bind:this={popup} id={id} use:popoverFocus={{close:()=>popup?.hidePopover(), origin:()=>origin()}} popover="auto" data-text-formatting class="text-format-popover selection-tools-popover ui-property-surface canvas-controls-popover" role="dialog" tabindex="-1" aria-label={menu==='size'?'Text style and size options':menu==='color'?'Text color options':'Text formatting options'} onbeforetoggle={event=>opened=event.newState==='open'} onkeydowncapture={key}>
    <DialogHeader compact title={menu==='size'?'Text style and size':menu==='color'?'Text color':'Text style'} closeLabel="Close text formatting" onclose={close} />
    <div class="selection-format-body">
      {#key generation}{#if menu==='size'}
        <p class="hint">{inline?scope:linkedRole?`${TEXT_LABELS[linkedRole]} · ${typeOverrides?'Custom formatting':'Follows document styles'}`:'Choose a style to follow the document.'}</p>
        <details class="format-custom-options"><summary><span>Preset sizes</span><ChevronDown size={14} aria-hidden="true"/></summary><div class="size-presets">{#each sizes as value}<button class="text-btn" aria-pressed={!size.mixed&&size.value===value} onclick={()=>apply({fontSize:value})}>{value}</button>{/each}</div></details>
        <form class="text-custom-value" onsubmit={customSize}><NumberField label="Custom font size" prefix="Size" preset="font" unit="px" min={4} max={500} step="any" value={numeric} mixed={size.mixed&&!String(numeric??'').trim()} invalid={!numericFields.valid} validationMessage="Use 4 to 500 px." oninput={raw=>numeric=raw} onchange={value=>numeric=value}/><Button variant="secondary" type="submit" disabled={!sizeReady}>Apply</Button></form>
        <span class="text-format-label">Document styles</span>
        <div class="document-text-choices" role="group" aria-label="Document text styles">{#each choices as choice}<button class="text-btn" aria-pressed={linkedRole===choice.role} disabled={!inline&&!styleElements.length} onclick={()=>chooseTextStyle(choice.role)}><span><strong>{choice.label}</strong><small title={choice.fontFamily}>{choice.fontFamily}</small></span><span class="style-size">{choice.size===undefined?'Mixed':Math.round(choice.size*10)/10}</span></button>{/each}</div>
      {:else if menu==='color'}
        <p class="hint">{color.mixed?'Mixed text colors':inline?scope:colorRole&&colorRole!=='mixed'?`${COLOR_LABELS[colorRole]} · Follows document colors`:colorRole==='mixed'?'Mixed color links':'Custom color'}</p>
        <details class="format-custom-options"><summary><span>Custom color</span><ChevronDown size={14} aria-hidden="true"/></summary>{#if colors.length}<div class="color-presets">{#each colors as value}<button class="color-swatch" style:background-color={value} style:color={swatchInk(value)} aria-label={`Text color ${value}`} aria-pressed={!color.mixed&&color.value?.toLowerCase()===value.toLowerCase()} onclick={()=>apply({fill:value})}>{#if !color.mixed&&color.value?.toLowerCase()===value.toLowerCase()}<Check size={16}/>{/if}</button>{/each}</div>{/if}<form class="text-custom-value" onsubmit={customColor}><ColorField label="Text color" opaque={opaqueColor} value={hex} allowClear={false} onvaliditychange={valid=>colorValid=valid} onchange={value=>{hex=value;}}/><Button variant="secondary" type="submit" disabled={!colorValid||!numericFields.valid}>Apply</Button></form></details>
        <DocumentColorChoices value={colorRole} disabled={!inline&&!styleElements.length} onchoose={chooseColor}/>
      {:else if menu==='style'}
        <div class="text-style-buttons"><button class="text-btn" aria-label="Italic" aria-pressed={italic} onclick={()=>apply({italic:italic!==true})}><Italic size={16}/>Italic</button><button class="text-btn" aria-label="Underline" aria-pressed={underline} onclick={()=>apply({underline:underline!==true,...(underline!==true?{strikethrough:false}:{})})}><Underline size={16}/>Underline</button><button class="text-btn" aria-label="Strikethrough" aria-pressed={strike} onclick={()=>apply({strikethrough:strike!==true,...(strike!==true?{underline:false}:{})})}><Strikethrough size={16}/>Strikethrough</button></div>
        <span class="text-format-label">{alignmentLabel}</span>
        <PropertyChoice label="Text alignment" icons value={alignment.mixed?'':alignment.value} options={[{value:'left',label:'Left',icon:AlignLeft},{value:'center',label:'Center',icon:AlignCenter},{value:'right',label:'Right',icon:AlignRight}]} onchange={value=>void apply({align:value as 'left'|'center'|'right'})}/>
      {/if}{/key}
    </div>
  </div>
</div>
{#if inline&&coarse.current&&onfinish}
  <div class="selection-completion-actions"><button class="text-btn" aria-label="Done editing text" title="Done editing text" onpointerdown={event => event.preventDefault()} onclick={() => onfinish?.()}><Check size={16} /><span class="selection-completion-label">Done</span></button><button class="text-btn" aria-label="Cancel text editing" title="Cancel text editing" onpointerdown={event => event.preventDefault()} onclick={() => onfinish?.(true)}><X size={16}/><span class="selection-completion-label">Cancel</span></button></div>
{/if}

<style>
  .text-quick-tools{display:flex;align-items:center;flex-wrap:wrap;gap:4px;flex:0 1 auto;min-width:0}.quick-size>span{display:inline-flex;align-items:baseline;gap:4px}.quick-size small{font-size:var(--ui-meta);color:var(--text-secondary)}.quick-size{min-width:60px;font-variant-numeric:tabular-nums;gap:4px}.quick-style{gap:4px}.text-color-glyph{font-size:16px;font-weight:var(--ui-weight-semibold);line-height:1}.size-presets{display:grid;grid-template-columns:repeat(auto-fit,minmax(4.5em,1fr));gap:4px}.size-presets>button{padding-inline:4px}
  .text-custom-value > :global(.number-property),.text-custom-value > :global(.color-property){flex:1 1 8rem;min-width:0}
  .text-format-popover .text-custom-value{flex-direction:row;flex-wrap:wrap;align-items:end;padding:0;gap:8px}
  .text-custom-value > :global(button){margin-inline-start:auto}
  /* Only the body scrolls. Avoid two empty scrollbar tracks on desktop. */
  :global(.selection-context) .text-format-popover,
  :global(.selection-context) .text-format-popover .selection-format-body{scrollbar-gutter:auto}
  @media(min-width:1101px) and (hover:hover) and (pointer:fine){
    .text-format-popover{width:320px}
    .text-format-popover .selection-format-body:has(.document-text-choices){gap:4px}
    .text-format-popover .document-text-choices{display:grid;grid-template-columns:max-content minmax(0,1fr) max-content;gap:2px 8px}
    .text-format-popover .document-text-choices button{display:grid;grid-column:1/-1;grid-template-columns:subgrid;gap:8px;padding-block:4px}
    .text-format-popover .document-text-choices button>span:first-child{display:contents}
    .document-text-choices small,.style-size{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:end;color:var(--text-secondary);font-size:var(--ui-meta)}
    .text-format-popover :global(.document-color-choices button){padding-inline:4px;gap:6px}
    .text-format-popover .color-swatch:not([aria-pressed=true]){box-shadow:none;background-clip:padding-box}
  }
  .text-style-buttons{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,8em),1fr));gap:8px}.text-format-label{color:var(--text-secondary)}
  @media(max-width:760px),(pointer:coarse){.quick-size{min-width:56px}.text-quick-tools{gap:2px}.text-quick-tools>button{padding-inline:8px}.quick-style :global(.quick-chevron),.quick-size :global(.quick-chevron){display:none}}
</style>
