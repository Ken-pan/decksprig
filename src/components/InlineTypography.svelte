<script lang="ts">
  import {onMount} from 'svelte';
  import {AlignCenter,AlignLeft,AlignRight,Bold,ChevronDown,Italic,Strikethrough,Type,Underline} from '@lucide/svelte';
  import {editor} from '../core/editor.svelte';
  import {documentTextChoices} from '../core/document-style-choices';
  import {fontStack,localFontChoices,WEIGHT_LABELS} from '../core/fonts';
  import {textWeightOptions} from '../core/text-weight-options';
  import {textRangeTarget,type TextFormatPatch,type TextFormatState} from '../core/text-range-format';
  import {textSelectionState} from '../core/text-properties';
  import {canvasTextEditor} from '../text-formatting-popup';
  import InspectorSection from './InspectorSection.svelte';
  import NumberField from './ui/NumberField.svelte';
  import ColorField from './ui/ColorField.svelte';
  import PropertyChoice from './ui/PropertyChoice.svelte';
  import PropertyRow from './ui/PropertyRow.svelte';

  let {id}:{id:string}=$props();
  let context=$state.raw<TextFormatState|null>(null);
  const targets=$derived(context?[textRangeTarget(context.element,context.range)]:[]);
  const summary=$derived(textSelectionState(targets));
  const fields=$derived(summary.properties);
  // Imported paragraphs can be justified, even though the editor offers three alignment choices.
  const alignmentNote=$derived(fields.align.mixed?'Mixed alignment':targets[0]?.paragraphs?.[0]?.align==='justify'?'Justified':'');
  const choices=$derived(localFontChoices(editor.deck,fields.fontFamily.value));
  const weights=$derived(textWeightOptions(targets,editor.deck?.fonts,editor.deck?.onlineFonts));
  const styles=$derived(editor.deck&&context?documentTextChoices(editor.deck,[context.element]):[]);
  const alignment=[
    {value:'left',label:'Left',icon:AlignLeft},{value:'center',label:'Center',icon:AlignCenter},{value:'right',label:'Right',icon:AlignRight},
  ];

  function refresh(){
    context=canvasTextEditor(id)?.formatState()??null;
  }
  onMount(()=>{
    refresh();
    window.addEventListener('deck-studio-text-format',refresh);
    return ()=>window.removeEventListener('deck-studio-text-format',refresh);
  });
  function apply(patch:TextFormatPatch){
    const active=canvasTextEditor(id);
    if(!active||!context||!active.current())return;
    void active.format(patch,context.range);
  }
  // Button clicks must not blur the text into a document commit in WebKit.
  function keepSelection(event:MouseEvent){
    if(event.target instanceof Element && !event.target.closest('input,select,label,summary,[data-number-scrub]'))event.preventDefault();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="inline-type" data-text-formatting onmousedowncapture={keepSelection}>
  {#if context}
    <InspectorSection title="Typography" icon={Type}>
      <div class="scope">
        {context.range.start===context.range.end?'New text at cursor':'Selected text'}{#if alignmentNote}<span class="alignment-note">{' · '}{alignmentNote}</span>{/if}
      </div>
      <div class="choice"><select class="ui-property-input" aria-label="Font family" value={fields.fontFamily.mixed?'':fields.fontFamily.value}
        onchange={event=>apply({fontFamily:event.currentTarget.value})}>
        {#if fields.fontFamily.mixed}<option value="" disabled>Mixed fonts</option>{/if}
        {#each choices as font}<option value={font.family}>{font.family}</option>{/each}
      </select><ChevronDown size={14} aria-hidden="true"/></div>
      <div class="weight-size">
        <div class="choice"><select class="ui-property-input" aria-label="Weight" title="Font weight" value={fields.fontWeight.mixed?'':fields.fontWeight.value}
          onchange={event=>apply({fontWeight:Number(event.currentTarget.value)})}>
          {#if fields.fontWeight.mixed}<option value="" disabled>Mixed</option>{/if}
          {#each weights as weight}<option value={weight}>{WEIGHT_LABELS[weight]||weight}</option>{/each}
        </select><ChevronDown size={14} aria-hidden="true"/></div>
        <NumberField unit="px" label="Font size" prefix="Size" preset="font" value={fields.fontSize.value} mixed={fields.fontSize.mixed} min={4} max={500} step="any" onchange={value=>apply({fontSize:value})}/>
      </div>
      <div class="emphasis" role="group" aria-label="Text formatting">
        <button class="icon-btn" aria-label="Bold" title="Bold" aria-pressed={summary.bold} onclick={()=>apply({fontWeight:summary.bold===true?400:700})}><Bold size={16}/></button>
        <button class="icon-btn" aria-label="Italic" title="Italic" aria-pressed={summary.italic} onclick={()=>apply({italic:summary.italic!==true})}><Italic size={16}/></button>
        <button class="icon-btn" aria-label="Underline" title="Underline" aria-pressed={summary.underline} onclick={()=>apply({underline:summary.underline!==true,...(summary.underline!==true?{strikethrough:false}:{})})}><Underline size={16}/></button>
        <button class="icon-btn" aria-label="Strikethrough" title="Strikethrough" aria-pressed={summary.strikethrough} onclick={()=>apply({strikethrough:summary.strikethrough!==true,...(summary.strikethrough!==true?{underline:false}:{})})}><Strikethrough size={16}/></button>
      </div>
      <PropertyRow label="Color"><ColorField label="Text color" value={fields.fill.value??''} mixed={fields.fill.mixed} allowClear={false} onchange={fill=>apply({fill})}/></PropertyRow>
      <NumberField label="Letter spacing" preset="tracking" prefix="Letter spacing" value={fields.letterSpacing.value} mixed={fields.letterSpacing.mixed} min={-30} max={50} unit="px" step="any" onchange={letterSpacing=>apply({letterSpacing})}/>
      <PropertyRow label="Align">
        <PropertyChoice label="Text alignment" value={fields.align.mixed?'':fields.align.value} icons options={alignment} onchange={value=>apply({align:value as TextFormatPatch['align']})}/>
      </PropertyRow>
    </InspectorSection>
    <InspectorSection title="Document styles">
      <div class="styles">
        {#each styles as style}
          <button class="text-btn" title={style.fontFamily+' · '+Math.round((style.size??0)*10)/10+' px'} onclick={()=>apply({fontFamily:style.fontFamily,fontSize:style.size,fontWeight:style.fontWeight})}>
            <span style:font-family={fontStack(style.fontFamily)} style:font-weight={style.fontWeight}>{style.label}</span>
            <small>{style.fontFamily}</small><small>{Math.round((style.size??0)*10)/10}</small>
          </button>
        {/each}
      </div>
    </InspectorSection>
  {/if}
</div>
<style>
  .inline-type{min-width:0}
  .scope,.styles small{font-size:var(--ui-meta);color:var(--text-secondary);line-height:var(--ui-line-label)}
  .weight-size{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .choice{position:relative;min-width:0}
  .choice :global(svg){position:absolute;pointer-events:none;inset-inline-end:10px;top:50%;transform:translateY(-50%);color:var(--text-secondary)}
  .choice select.ui-property-input{appearance:none;min-width:0;width:100%;height:100%;min-height:36px;padding-inline:10px 28px;font:inherit;font-size:var(--ui-label);text-overflow:ellipsis}
  .emphasis{display:flex;gap:4px}
  .emphasis button{flex:1 1 0;min-width:0}
  .styles{display:flex;flex-direction:column;gap:2px}
  .styles button{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:8px;text-align:start;padding:6px 8px;min-height:36px;height:auto}
  .styles button span{font-size:var(--ui-body)}
  .styles small:last-child{min-width:2ch;text-align:end;font-variant-numeric:tabular-nums}
  .styles span,.styles small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .alignment-note{display:none}
  @media(min-width:1101px) and (hover:hover) and (pointer:fine){
    .alignment-note{display:inline}
    .inline-type :global(input:placeholder-shown + .field-unit){display:none}
    /* Keep the role and size legible. Only the family name gives up space. */
    @container (width > 14rem){
      .styles{display:grid;grid-template-columns:max-content minmax(0,1fr) max-content;column-gap:8px}
      .styles button{grid-column:1 / -1;grid-template-columns:subgrid}
      .styles small:nth-child(2){text-align:end}
    }
    :global(.inspector-content:has(.inspector-layers.expanded)) .inline-type :global(.panel-section){padding-block:8px}
    :global(.inspector-content:has(.inspector-layers.expanded)) .inline-type :global(.section-body){padding-top:4px}
  }
  @container(max-width:14rem){
    .weight-size{grid-template-columns:1fr}
    .inline-type :global(.prefix-label){white-space:normal;text-align:start;line-height:1.25}
    .styles button{grid-template-columns:minmax(0,1fr) auto}
    .styles small:nth-child(2){grid-row:2;grid-column:1 / -1}
  }
</style>
