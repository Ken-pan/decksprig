<script lang="ts">
  import { Button, DialogFooter, Checkbox, CheckboxGroup, Disclosure, Field, SectionHeader, ButtonGroup } from './ui';
  import DataEditorPane from './ui/DataEditorPane.svelte';
  import DataTools from './ui/DataTools.svelte';
  import { dialogPane } from './ui/dialog-gutter';
  import {reconcileTableText,scaleTableText} from '../core/table-rich-text';
  import {onMount,tick,untrack} from 'svelte';
  import {revealWorkspacePreview} from '../workspace-preview';
  import {Plus,Trash2,Download,Eye,AlignLeft,AlignCenter,AlignRight} from '@lucide/svelte';
  import Dialog from './Dialog.svelte';
  import Notice from './ui/Notice.svelte';
  import SlideCanvas from './SlideCanvas.svelte';
  import TableStyleChoices from './TableStyleChoices.svelte';
  import NumberField from './ui/NumberField.svelte';
  import ColorField from './ui/ColorField.svelte';
  import {changeTableAxis,pasteTableRange,cellOwner} from '../core/table-structure';
  import {tableTabNavigation} from '../core/table-keyboard';
  import {tablePresentation,tablePresetStyle} from '../core/table-rendering';
  import type {TableStyle} from '../core/table-schema';
  import {editor} from '../core/editor.svelte';
  import {parseTableData,tableCells,tableCsv} from '../core/object-data';
  import {decodeDataFile} from '../core/delimited-data';
  import {loadLibraryTypography} from '../core/font-loading';
  import {tableRowHeights} from '../core/table-fit';
  import {contentTableColumns} from '../core/table-columns';
  import {download} from '../core/download';
  import {styleOverrides} from '../core/deck-design-system';
  import type {SlideElement} from '../core/model';
  let {elementId,onclose,initialTab='data'}:{elementId:string;onclose:()=>void;initialTab?:'data'|'style'}=$props();
  let pasteSequence=0,closed=false;
  const gridId=$props.id();
  const base=editor.snapshot(),slideId=editor.slide!.id,slide=base.slides.find(s=>s.id===slideId)!,seed=slide.elements.find(e=>e.id===elementId)!;
  const initial=tableCells(seed.cells?.length?seed.cells:[['']]);
  let width=$state(seed.w),height=$state(seed.h),styleSize=$state(seed.fontSize),activeDataCell=$state<{row:number;column:number}>();
  function cellLabel(row:number,column:number){return `${String.fromCharCode(65+column)}${row+1}`;}
  function coveredBy(row:number,column:number){const owner=cellOwner(tableStyle,{row,column});return owner.row===row&&owner.column===column?undefined:cellLabel(owner.row,owner.column);}
  let tableStyle=$state<TableStyle|undefined>(seed.tableStyle), selectedColumn=$state(0), colorValidity=$state<Record<string,boolean>>({});
  let cells=$state(initial),fontSize=$state<number|string>(seed.fontSize),fill=$state(seed.fill),stroke=$state(seed.stroke),align=$state(seed.align);
  let tab=$state<'data'|'style'>(untrack(()=>initialTab)),expanded=$state(false),previewOpen=$state(untrack(()=>initialTab==='style'||!matchMedia('(max-width:760px)').matches)),pasteOpen=$state(false),paste=$state(''),error=$state(''),status=$state(''),importing=$state(false),fontsReady=$state(false);
  let workspace=$state<HTMLDivElement>(),grid=$state<HTMLDivElement>();
  const columns=$derived(Math.max(1,...cells.map(row=>row.length))),stale=$derived(editor.deck?.id!==base.id||editor.deck?.revision!==base.revision||editor.slide?.id!==slideId);
  const sizeValid=$derived(String(fontSize).trim()!==''&&Number.isFinite(Number(fontSize))&&Number(fontSize)>=4&&Number(fontSize)<=500);
  const draftSource=$derived({...seed,fontSize:styleSize,w:width,h:height,tableStyle:reconcileTableText(seed,cells,tableStyle),cells,fill,stroke,align});
  const patch=$derived({w:width,h:height,tableStyle:reconcileTableText(seed,cells,scaleTableText(tableStyle,(sizeValid?Number(fontSize):seed.fontSize)/styleSize)),cells,fontSize:sizeValid?Number(fontSize):seed.fontSize,fill,stroke,align});
  const preview=$derived({...seed,...patch,x:0,y:0,rotation:0,hidden:false,locked:false,group:undefined});
  const previewSlide=$derived({...slide,elements:[preview],groups:[],autoLayouts:[],originalImage:undefined});
  const presentation=$derived(tablePresentation(preview,base.designSystem));
  const changed=$derived(width!==seed.w||height!==seed.h||JSON.stringify(tableStyle)!==JSON.stringify(seed.tableStyle)||JSON.stringify(cells)!==JSON.stringify(initial)||Number(fontSize)!==seed.fontSize||fill!==seed.fill||stroke!==seed.stroke||align!==seed.align);
  const overflow=$derived(fontsReady&&tableRowHeights(preview).reduce((a,b)=>a+b,0)>preview.h+1);
  const blocked=$derived(stale||importing||!sizeValid||Object.values(colorValidity).some(v=>!v)||seed.locked);
  onMount(()=>{let active=true;void loadLibraryTypography([{...slide,elements:[seed]}],base.fonts,base.onlineFonts).then(()=>document.fonts.ready).finally(()=>{if(active)fontsReady=true;}).catch(()=>{});return()=>{active=false;closed=true;pasteSequence++;};});
  async function focus(row:number,column:number,select=true){await tick();const field=grid?.querySelector<HTMLTextAreaElement>(`[data-row="${row}"][data-column="${column}"]`);field?.focus({preventScroll:true});field?.scrollIntoView({block:'nearest',inline:'nearest'});if(select)field?.select();}
  function revealField(event:FocusEvent){
    const field=event.target;
    if(!(field instanceof HTMLTextAreaElement)||!field.dataset.row||!grid)return;
    activeDataCell={row:Number(field.dataset.row),column:Number(field.dataset.column)};
    field.scrollIntoView({block:'nearest',inline:'nearest'});
    const frozen=grid.querySelector('tbody th'),head=grid.querySelector('thead');
    const left=(frozen?.getBoundingClientRect().right??grid.getBoundingClientRect().left)+4,right=(grid.querySelector('tbody td:last-child')?.getBoundingClientRect().left??grid.getBoundingClientRect().right)-4;
    if(field.getBoundingClientRect().right>right)grid.scrollLeft+=field.getBoundingClientRect().right-right;
    if(field.getBoundingClientRect().left<left)grid.scrollLeft-=left-field.getBoundingClientRect().left;
    if(head&&field.getBoundingClientRect().top<head.getBoundingClientRect().bottom+4)grid.scrollTop-=head.getBoundingClientRect().bottom+4-field.getBoundingClientRect().top;
  }
  function edit(row:number,column:number,value:string){const next=cells.map(r=>[...r]);while(next[row].length<columns)next[row].push('');next[row][column]=value;cells=next;error='';}
  function navigate(event:KeyboardEvent,row:number,column:number){
    if(event.isComposing||event.keyCode===229)return;
    if(event.altKey&&event.key==='Enter'){event.preventDefault();const field=event.currentTarget as HTMLTextAreaElement;field.setRangeText('\n',field.selectionStart,field.selectionEnd,'end');edit(row,column,field.value);return;}
    if(event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key==='Enter'){event.preventDefault();const next=row+(event.shiftKey?-1:1);if(next>=0&&next<cells.length)void focus(next,column);}
    else if(event.key==='Tab'){const next=tableTabNavigation(draftSource,{row,column},event.shiftKey);if(next.kind==='edge')return;event.preventDefault();if(next.kind==='limit'){status='Use up to 100 rows.';void focus(next.cell.row,next.cell.column,false);return;}if(next.kind==='append'){cells=next.patch.cells!;tableStyle=next.patch.tableStyle;if(next.patch.h!==undefined)height=next.patch.h;status='Added row · Apply to save';error='';}void focus(next.cell.row,next.cell.column);}
  }
  function add(axis:'row'|'column'){try{const index=axis==='row'?cells.length:columns,next=changeTableAxis(draftSource,axis,index,1,true);cells=next.cells;tableStyle=next.tableStyle;if(next.h!==undefined)height=next.h;if(next.w!==undefined)width=next.w;void focus(axis==='row'?index:0,axis==='column'?index:0);error='';}catch(e){error=(e as Error).message;}}
  function remove(axis:'row'|'column',index:number){try{const next=changeTableAxis(draftSource,axis,index,1,false);cells=next.cells;tableStyle=next.tableStyle;if(next.w!==undefined)width=next.w;selectedColumn=Math.min(selectedColumn,Math.max(0,columns-1));void focus(axis==='row'?Math.min(index,cells.length-1):0,axis==='column'?Math.min(index,columns-1):0);error='';}catch(e){error=(e as Error).message;}}
  function changeStyle(patch:Partial<TableStyle>){tableStyle={...(tableStyle??{headerRow:true,padding:seed.tableFit?.padding??12,borders:'grid'}),...patch};if(patch.padding!==undefined||patch.borders!==undefined||patch.lineColor!==undefined||patch.borderWidth!==undefined)tableStyle={...tableStyle,cellStyles:tableStyle.cellStyles?.map(cell=>({...cell,...(patch.padding!==undefined?{insets:undefined}:{}),...(patch.borders!==undefined?{edges:undefined}:cell.edges?{edges:Object.fromEntries(Object.entries(cell.edges).map(([side,edge])=>[side,{...edge!,...(patch.lineColor!==undefined?{color:patch.lineColor}:{}),...(patch.borderWidth!==undefined?{width:patch.borderWidth}:{})}]))}:{})}))};}
  function columnAlignment(value:string){const columnAlign=Array.from({length:columns},(_,j)=>tableStyle?.columnAlign?.[j]??'auto');columnAlign[selectedColumn]=value as NonNullable<TableStyle['columnAlign']>[number];changeStyle({columnAlign});}
  function columnWidth(value:string|number){const n=Number(value);if(columns<=1||!Number.isFinite(n)||n<1||n>width-(columns-1))return;const other=1-presentation.widths[selectedColumn];const columnWidths=presentation.widths.map((w,j)=>j===selectedColumn?n:(width-n)*w/other);changeStyle({columnWidths});}
  async function rangePaste(event:ClipboardEvent,row:number,column:number){
    const text=event.clipboardData?.getData('text/plain')??'',html=event.clipboardData?.getData('text/html')??'';if(!html&&!/[\t\r\n]/.test(text))return;event.preventDefault();event.stopPropagation();if(blocked)return;
    try{
      let rich:import('../core/html-clipboard').HtmlClipboard|undefined,helpers:typeof import('../core/html-table-paste')|undefined,cellText:typeof import('../core/table-cell-text')|undefined;
      const field=event.currentTarget as HTMLTextAreaElement,selection={start:field.selectionStart,end:field.selectionEnd};
      if(html){
        const token=++pasteSequence,fingerprint=JSON.stringify(patch),value=field.value;
        const parser=await import('../core/html-clipboard-reader');rich=await parser.prepareHtmlClipboard(html);if(rich){helpers=await import('../core/html-table-paste');cellText=await import('../core/table-cell-text');}
        if(closed||token!==pasteSequence)return;
        if(blocked||JSON.stringify(patch)!==fingerprint||field.value!==value||field.selectionStart!==selection.start||field.selectionEnd!==selection.end||document.activeElement!==field)throw Error('The cell changed. Paste again at the intended location.');
      }
      const inline=rich?.kind==='text'?{kind:'deck-studio/cell-text/1' as const,text:rich.text,runs:rich.runs}:rich&&helpers?helpers.htmlCellText(rich):undefined;
      if(inline&&cellText){
        const {tableCellTextElement,tableCellTextPatch,pasteCellText,replaceCellText}=cellText;
        const source=preview,draft=tableCellTextElement(source,row,column,base.designSystem),next=inline.text?pasteCellText(draft,selection,inline):replaceCellText(draft,selection,'');
        const patch=tableCellTextPatch(source,row,column,next.element,base.designSystem);cells=patch.cells!;tableStyle=patch.tableStyle;styleSize=source.fontSize;error='';status='Pasted text · Apply to save';await tick();field.focus({preventScroll:true});field.setSelectionRange(next.range.start,next.range.end);return;
      }
      if(!rich&&!/[\t\r\n]/.test(text)){
        if(field.value.length-(selection.end-selection.start)+text.length>5000)throw Error('Keep each cell under 5,000 characters.');
        field.setRangeText(text,selection.start,selection.end,'end');edit(row,column,field.value);return;
      }
      const range={anchor:{row,column},head:{row,column}},source=rich?preview:draftSource,result=rich&&helpers?helpers.pasteHtmlTable(source,helpers.htmlTableSource(rich),range,base.designSystem):pasteTableRange(source,text,range);cells=result.cells;tableStyle=result.tableStyle;if(rich)styleSize=source.fontSize;status=`Pasted ${result.rows} × ${result.columns} cells · Apply to save`;error='';
    }catch(e){if(!closed)error=`${(e as Error).message} Current data is unchanged.`;}
  }

  function replace(text=paste,source='Replaced data'){try{cells=parseTableData(text);if(tableStyle)tableStyle={...tableStyle,merges:undefined,cellStyles:tableStyle.cellStyles?.filter(s=>s.row<cells.length&&s.column<Math.max(...cells.map(r=>r.length)))};selectedColumn=Math.min(selectedColumn,Math.max(0,columns-1));pasteOpen=false;error='';status=`${source} · ${cells.length} rows · ${columns} columns`;void focus(0,0);}catch(e){error=`${(e as Error).message} Current data is unchanged.`;}}
  async function importFile(file?:File){if(!file)return;importing=true;try{if(file.size>250_000)throw new Error('Use a data file smaller than 250 KB.');replace(decodeDataFile(new Uint8Array(await file.arrayBuffer())),`Imported ${file.name}`);}catch(e){error=`${(e as Error).message} Current data is unchanged.`;}finally{importing=false;}}
  async function showPreview(){expanded=false;previewOpen=true;await tick();revealWorkspacePreview(workspace);}
  function apply(){if(blocked||!changed)return;try{const revision=editor.deck!.revision;editor.commit([{op:'update_element',slideId,elementId,patch:{...Object.fromEntries(Object.entries(patch).filter(([key])=>key!=='cells')),...(JSON.stringify(cells)!==JSON.stringify(initial)?{cells:tableCells(cells)}:{}),design:styleOverrides(seed,patch)}}],'','manual',base.revision);if(editor.deck!.revision===revision){error=editor.error;return;}editor.notify('Updated table · ⌘Z to undo');onclose();}catch(e){error=(e as Error).message;}}
</script>
<Dialog title="Edit table" subtitle="Preview locally · Apply when ready" workspace class="table-dialog" {onclose}>
  <div class="table-workspace" class:expanded={expanded&&tab==='data'} bind:this={workspace}>
    <section class="table-preview dialog-pane dialog-pane-preview" use:dialogPane aria-label="Table preview" data-workspace-preview tabindex="-1">
      <SectionHeader title="Preview" detail="{cells.length} {cells.length===1?'row':'rows'} · {columns} {columns===1?'column':'columns'}">
        {#snippet actions()}<button class="text-btn preview-toggle" aria-label={previewOpen ? 'Hide preview' : 'Show preview'} aria-expanded={previewOpen} onclick={()=>previewOpen=!previewOpen}>{previewOpen?'Hide':'Show'}</button>{/snippet}
      </SectionHeader>
      <div class="preview-content" class:hidden-preview={!previewOpen}>
        <div class="preview-stage ui-preview-frame" style:aspect-ratio={`${width}/${height}`} style:background={slide.background}><SlideCanvas deck={{...base,width,height}} slide={previewSlide}/></div>
        <p>{presentation.headerRow?'First row is the header. ':''}Apply to save your changes.</p>
        {#if overflow}<Notice tone="warning" message="The content may exceed the table height." detail="Fit the height, reduce spacing or use fewer rows.">{#snippet actions()}<Button variant="secondary" disabled={height>=base.height-seed.y} onclick={()=>height=Math.min(Math.ceil(tableRowHeights(preview).reduce((a,b)=>a+b,0)),Math.max(1,base.height-seed.y))}>Fit height</Button>{/snippet}</Notice>{/if}
        <Button variant="quiet" disabled={importing} onclick={()=>download(tableCsv(cells),'table-data.csv','text/csv;charset=utf-8')}><Download size={14}/>Data CSV</Button>
      </div>
    </section>
    <DataEditorPane kind="Table" disabled={importing} bind:tab>
        {#if tab==='data'}
          <DataTools kind="Table" {importing} bind:expanded={expanded} bind:pasteOpen bind:paste onfile={importFile} onreplace={replace} />
          {#if status}<p role="status">{status}</p>{/if}
          {#if error}<Notice tone="error" title="Check table data" message={error}/>{/if}
          {#if activeDataCell}<p class="data-location" role="status"><strong>{cellLabel(activeDataCell.row,activeDataCell.column)}</strong><span>{cells[0]?.[activeDataCell.column]||`Column ${activeDataCell.column+1}`}</span></p>{/if}
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div class="table-grid" bind:this={grid} role="region" aria-label="Scrollable table data" tabindex="0" onfocusin={revealField}><table><thead><tr><th scope="col"><span class="sr-only">Row</span></th>{#each Array.from({length:columns},(_,j)=>j) as j}<th scope="col" class:active-axis={activeDataCell?.column===j}><div class="column-heading"><span>{String.fromCharCode(65+j)}</span><button class="icon-btn" data-tone="danger" aria-label={`Remove column ${j+1}`} disabled={columns<=1} onclick={()=>remove('column',j)}><Trash2 size={13}/></button></div></th>{/each}<th><span class="sr-only">Remove row</span></th></tr></thead><tbody>{#each cells as row,i}<tr><th scope="row" class:active-axis={activeDataCell?.row===i}>{i+1}</th>{#each Array.from({length:columns},(_,j)=>j) as j}{@const covered=coveredBy(i,j)}<td class:covered-cell={Boolean(covered)}><textarea rows={Math.min(4,Math.max(1,(row[j]??'').split('\n').length))} class:header-cell={presentation.headerRow&&i===0} aria-label={`Row ${i+1}, column ${j+1}`} data-row={i} data-column={j} aria-describedby={covered?`${gridId}-merge-${i}-${j}`:undefined} value={row[j]??''} maxlength="5000" oninput={event=>edit(i,j,event.currentTarget.value)} onkeydown={event=>navigate(event,i,j)} onpaste={event=>rangePaste(event,i,j)}></textarea>{#if covered}<span id={`${gridId}-merge-${i}-${j}`} class="merged-note">Merged with {covered}<span class="sr-only">. This value is kept for splitting.</span></span>{/if}</td>{/each}<td><button class="icon-btn" data-tone="danger" aria-label={`Remove row ${i+1}`} disabled={cells.length<=1} onclick={()=>remove('row',i)}><Trash2 size={14}/></button></td></tr>{/each}</tbody></table></div>
          <ButtonGroup label="Add data"><Button variant="quiet" aria-label="Add row" disabled={cells.length>=100} onclick={()=>add('row')}><Plus size={14}/>Row</Button><Button variant="quiet" aria-label="Add column" disabled={columns>=20} onclick={()=>add('column')}><Plus size={14}/>Column</Button></ButtonGroup>
          <p>Enter moves down · Tab moves across and adds a row at the end · Alt+Enter adds a line break. Paste a spreadsheet range into any cell to update or extend the table.</p>
          <p>Up to 250 KB, 100 rows and 20 columns.</p>
        {:else}
          <TableStyleChoices element={draftSource} system={base.designSystem} onchoose={style=>tableStyle=style}/>
          <div class="style-basics"><NumberField label="Table text size" prefix="Size" preset="font" unit="px" min={4} max={500} step="any" value={fontSize} invalid={!sizeValid} validationMessage="Use 4 to 500 px." oninput={raw=>fontSize=raw} onchange={value=>fontSize=value}/><Field label="Lines">{#snippet children(control)}<select {...control} aria-label="Table lines" value={presentation.borders} onchange={event=>changeStyle({borders:event.currentTarget.value as TableStyle['borders']})}><option value="rows">Rows</option><option value="grid">Grid</option><option value="none">None</option></select>{/snippet}</Field></div>
          <CheckboxGroup label="Table options" columns={2}><Checkbox label="Header row" checked={presentation.headerRow} onchange={event=>changeStyle({headerRow:event.currentTarget.checked})}/><Checkbox label="Banded rows" checked={presentation.banded} onchange={event=>changeStyle({banded:event.currentTarget.checked})}/><Checkbox label="Align numbers right" checked={tableStyle?.numericAlign??false} onchange={event=>changeStyle({numericAlign:event.currentTarget.checked})}/></CheckboxGroup>
          <div class="density-choices" role="group" aria-label="Cell spacing">{#each [{label:'Compact',value:8},{label:'Comfortable',value:14},{label:'Roomy',value:20}] as density}<button aria-pressed={presentation.padding===density.value&&!tableStyle?.cellStyles?.some(cell=>Object.values(cell.insets??{}).some(value=>value!==density.value))} onclick={()=>changeStyle({padding:density.value})}>{density.label}</button>{/each}</div>
          <Disclosure label="Colors and alignment" divided>
            <div class="style-color-row"><span>Text</span><ColorField onvaliditychange={valid=>colorValidity={...colorValidity,'Table text color':valid}} label="Table text color" value={fill} allowClear={false} onchange={value=>{fill=value;}}/></div>
            {#if presentation.headerRow}<div class="style-color-row"><span>Header</span><ColorField onvaliditychange={valid=>colorValidity={...colorValidity,'Table header fill':valid}} label="Table header fill" value={presentation.header} allowClear={false} onchange={value=>changeStyle({headerFill:value})}/></div><div class="style-color-row"><span>Header text</span><ColorField onvaliditychange={valid=>colorValidity={...colorValidity,'Table header text':valid}} label="Table header text" value={presentation.headerText} allowClear={false} onchange={value=>changeStyle({headerText:value})}/></div>{/if}
            {#if presentation.background!=='transparent'}<div class="style-color-row"><span>Background</span><ColorField onvaliditychange={valid=>colorValidity={...colorValidity,'Table background':valid}} label="Table background" value={presentation.background} allowClear={false} onchange={value=>changeStyle({bodyFill:value})}/></div>{/if}<label class="transparent-table"><input type="checkbox" checked={presentation.background==='transparent'} onchange={event=>{changeStyle({bodyFill:event.currentTarget.checked?'transparent':undefined});colorValidity={...colorValidity,'Table background':true};}}/>Transparent background</label>
            {#if presentation.banded}<div class="style-color-row"><span>Alternating rows</span><ColorField onvaliditychange={valid=>colorValidity={...colorValidity,'Table stripe fill':valid}} label="Table stripe fill" value={presentation.stripe} allowClear={false} onchange={value=>changeStyle({stripeFill:value})}/></div>{/if}
            <div class="style-color-row"><span>Lines</span><ColorField onvaliditychange={valid=>colorValidity={...colorValidity,'Table border color':valid}} label="Table border color" value={presentation.line} allowClear={false} onchange={value=>{stroke=value;changeStyle({lineColor:value});}}/></div>
            <div class="align-choices" role="group" aria-label="Table text alignment">{#each [{id:'left',label:'Left',icon:AlignLeft},{id:'center',label:'Center',icon:AlignCenter},{id:'right',label:'Right',icon:AlignRight}] as option}<button aria-label={`Align ${option.label.toLowerCase()}`} aria-pressed={align===option.id} onclick={()=>{align=option.id as SlideElement['align'];changeStyle({numericAlign:false,columnAlign:undefined});}}><option.icon size={16}/>{option.label}</button>{/each}</div>
            <div class="style-basics"><NumberField label="Table cell padding" preset="spacing" prefix="Padding" unit="px" min={0} max={48} step="any" value={presentation.padding} mixed={Boolean(tableStyle?.cellStyles?.some(cell=>Object.values(cell.insets??{}).some(value=>value!==presentation.padding)))} onvaliditychange={valid=>colorValidity={...colorValidity,padding:valid}} onchange={padding=>changeStyle({padding})}/><NumberField label="Table line width" preset="stroke" prefix="Lines" unit="px" min={0} max={8} step="any" value={presentation.borderWidth} onvaliditychange={valid=>colorValidity={...colorValidity,borderWidth:valid}} onchange={borderWidth=>changeStyle({borderWidth})}/></div>
            <Button variant="quiet" onclick={()=>{if(tableStyle)tableStyle={...tableStyle,headerFill:undefined,headerText:undefined,bodyFill:undefined,stripeFill:undefined,lineColor:undefined};stroke=seed.stroke;fill=seed.fill;}}>Reset colors</Button>
          </Disclosure>
          <Disclosure label="Column layout" divided><Field label="Column">{#snippet children(control)}<select {...control} aria-label="Table column" value={Math.min(selectedColumn,columns-1)} onchange={event=>selectedColumn=Number(event.currentTarget.value)}>{#each Array.from({length:columns},(_,j)=>j) as j}<option value={j}>{String.fromCharCode(65+j)} · {cells[0]?.[j]||`Column ${j+1}`}</option>{/each}</select>{/snippet}</Field><div class="style-basics"><Field label="Alignment">{#snippet children(control)}<select {...control} aria-label="Column alignment" value={tableStyle?.columnAlign?.[selectedColumn]??'auto'} onchange={event=>columnAlignment(event.currentTarget.value)}><option value="auto">Auto</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>{/snippet}</Field><NumberField label="Column width" preset="dimension" presets={[.25,1/3,.5,2/3,.75].map(fraction=>({value:Math.round(width*fraction),label:`${Math.round(fraction*100)}% of table`}))} prefix="Width" unit="px" min={1} max={width-(columns-1)} step="any" disabled={columns<=1} value={Math.round(presentation.widths[selectedColumn]*width)} onvaliditychange={valid=>colorValidity={...colorValidity,columnWidth:valid}} onchange={columnWidth}/></div><ButtonGroup label="Add data"><Button variant="quiet" busy={!fontsReady} onclick={()=>{changeStyle({columnWidths:contentTableColumns(preview)});colorValidity={...colorValidity,columnWidth:true};}}>Fit columns</Button><Button variant="quiet" onclick={()=>{changeStyle({columnWidths:undefined});colorValidity={...colorValidity,columnWidth:true};}}>Equal widths</Button></ButtonGroup></Disclosure>
          <p>Presets keep your data, font, text size and column widths. Custom colors stay local to this table.</p>
        {/if}
    </DataEditorPane>
  </div>
  {#snippet footer()}<DialogFooter>{#snippet info()}{#if stale}<Notice tone="warning" message="The document changed. Close and reopen this table."/>{:else if Object.values(colorValidity).some(v=>!v)||!sizeValid}<span class="style-error">Check style fields.</span>{#if tab!=='style'}<button class="text-btn" onclick={()=>tab='style'}>Fix style</button>{/if}{:else}<span class="table-draft-status" role="status">{!changed?'No changes to apply.':'Apply to save · Undo is available'}</span>{/if}{/snippet}{#snippet actions()}<Button variant="quiet" class={`preview-action ${expanded ? 'data-preview-action' : ''}`} aria-label="Preview" onclick={showPreview}><Eye size={14}/><span>Preview</span></Button><Button variant="secondary" onclick={onclose}>Cancel</Button><Button variant="primary" aria-label="Apply changes" disabled={blocked||!changed} onclick={apply}>Apply</Button>{/snippet}</DialogFooter>{/snippet}
</Dialog>
<style>
  .table-workspace,.table-preview{scroll-padding-block:16px}
  @media(max-height:480px){:global(.table-dialog .dialog-footer-info:has(.table-draft-status)){display:none}}
  @media(max-width:360px) and (max-height:480px){:global(.table-dialog .dialog-footer-actions){gap:4px}}
  .style-error{color:var(--danger-text)}
  :global(.table-dialog .preview-action){display:none}:global(.table-dialog .data-preview-action){display:inline-flex}.preview-content :global(button){align-self:flex-start}
  .table-workspace{display:grid;grid-template-columns:minmax(0,1fr) minmax(400px,480px);min-height:0;flex:1}.table-workspace.expanded{grid-template-columns:1fr}.expanded .table-preview{display:none}.preview-content{display:flex;flex-direction:column;gap:16px}.preview-stage{width:100%;position:relative;forced-color-adjust:none}.preview-toggle{display:none}p{font-size:var(--ui-meta);color:var(--text-secondary);line-height:var(--ui-line-reading);margin:0}.align-choices{display:flex;gap:4px}.align-choices button{flex:1;min-height:36px;border:0;border-radius:var(--r-control);background:transparent;color:var(--text-secondary);font-size:var(--ui-label);display:flex;gap:8px;align-items:center;justify-content:center;padding:8px}button[aria-pressed='true']{background:var(--state-selected);color:var(--text-link)}.table-grid{overflow:auto;max-height:420px;border:1px solid var(--border-subtle);border-radius:var(--r-control);scroll-padding:44px 48px 4px 36px;scrollbar-gutter:stable;}.table-grid table{border-collapse:separate;border-spacing:0;width:100%;font-size:var(--ui-label)}th,td{padding:4px;background:var(--dialog-surface);border-bottom:1px solid var(--border-subtle)}td:last-child,thead th:last-child{position:sticky;right:0;z-index:1;border-left:1px solid var(--border-subtle)}thead th:last-child{z-index:3}th.active-axis{background:var(--dialog-surface);background-image:linear-gradient(var(--state-selected),var(--state-selected));color:var(--text-primary);font-weight:600}.data-location{display:flex;gap:8px;align-items:baseline;min-height:20px}.data-location strong{font-variant-numeric:tabular-nums;color:var(--text-primary)}.data-location span{overflow-wrap:anywhere}.merged-note{display:block;padding:4px;font-size:var(--ui-meta);color:var(--text-secondary)}.table-grid .covered-cell textarea{background:var(--surface-sunken);color:var(--text-secondary)}th{font-weight:400;color:var(--text-secondary)}thead th{position:sticky;top:0;z-index:2}th:first-child{position:sticky;left:0;z-index:1;min-width:32px;text-align:center}thead th:first-child{z-index:3}.column-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}.table-grid textarea{width:100%;min-width:120px;min-height:36px;padding:8px;resize:vertical;border:1px solid var(--field-border);background:var(--field-surface);font-size:var(--ui-label);line-height:1.4}.table-grid .header-cell{font-weight:var(--ui-weight-semibold);background:var(--fill-strong)}.style-basics{display:grid;grid-template-columns:1fr 1fr;gap:12px}.transparent-table{display:flex;align-items:center;gap:8px;font-size:var(--ui-label);min-height:32px}.transparent-table input{width:16px;height:16px;min-height:16px;margin:0}.density-choices{display:flex;gap:4px}.density-choices button{flex:1;min-width:0;font-size:var(--ui-label);padding:8px 4px;border:0;border-radius:var(--r-control);background:transparent;color:var(--text-secondary)}.style-color-row{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:var(--ui-label)}
  @media(max-width:760px){:global(.table-dialog .preview-action){display:inline-flex}.table-workspace{display:flex;flex-direction:column;overflow:auto;scrollbar-gutter:stable;}.table-preview{padding:16px;overflow:visible;flex:none}.preview-toggle{display:inline-flex}.hidden-preview{display:none}.preview-stage{max-height:220px}.table-grid{max-height:300px}.table-workspace.expanded .table-preview{display:flex}.preview-content{gap:8px}}@media(max-width:360px){:global(.table-dialog .preview-action span){display:none}:global(.table-dialog .preview-action){width:44px;min-width:44px;padding:8px}}
  @media(max-width:760px),(pointer:coarse){.align-choices button,select,.density-choices button,.table-grid textarea,.table-grid button,.preview-toggle{min-height:44px}}
  @media(max-width:760px),(pointer:coarse){.table-workspace :is(input,select,textarea):not([type='color']):not([type='checkbox']):not([type='range']){font-size:max(16px,var(--ui-label))}}
  @media(forced-colors:active){
    .table-grid .header-cell{border-color:CanvasText}
    .covered-cell textarea{border-color:GrayText;color:GrayText}
    th.active-axis{outline:1px solid Highlight;outline-offset:-1px}
  }
</style>
