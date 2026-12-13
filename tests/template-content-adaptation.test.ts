import {test} from 'node:test';
import assert from 'node:assert/strict';
import {COLLECTIONS,createLayout,createTemplatePages,scaleTemplateSlide,templateDeck} from '../src/core/templates';
import {seedTemplateInput,templateInputPatch} from '../src/core/template-input';
import {newDeck,validateDeck,blankSlide} from '../src/core/model';
import {createDeckBlock,defaultBlockOptions,placeDeckBlock} from '../src/core/deck-blocks';
import {applyOperations} from '../src/core/operations';
import {applyDeckDesignSystem} from '../src/core/deck-design-system';
import {inlineTextLines,inlineTextWidth} from '../src/core/inline-text-width';

test('results pages replace sample claims with the actual edited chart, unit and attribution',async()=>{
 for(const c of COLLECTIONS){
  const original=createLayout('metrics',1,c.id),chart=original.elements.find(e=>e.chart)!.chart!,input=seedTemplateInput(c.id,'metrics',original),before=JSON.stringify(chart);
  input.heading='Our verified result';input.data='Period\tResolution time\nBefore\t0\nPilot\t25\nAfter\t34';input.unit=' min';input.source='Matched task records · October 2026';input.forecast='';
  const patch=await templateInputPatch('metrics',input,{},chart),pages=createTemplatePages('metrics',1,c.id,patch),edited=pages.flatMap(s=>s.elements).find(e=>e.chart)!.chart!;
  assert.deepEqual(edited.labels,['Before','Pilot','After']);assert.deepEqual(edited.series,[{name:'Resolution time',values:[0,25,34]}]);assert.equal(edited.source,input.source);
  const text=pages.flatMap(s=>s.elements).map(e=>e.text);for(const value of ['34 min','Resolution time',input.source])assert(text.includes(value));assert(!text.includes('68%'));assert(!text.some(t=>t.startsWith('Example target')));
  validateDeck(newDeck('Custom results',pages));assert.equal(JSON.stringify(chart),before);
 }
});
test('risk and evidence pages retain the descriptions, items and tables offered by their content editor',async()=>{
 for(const c of COLLECTIONS){
  const heading='Pilot release gates',body='Our plan records the remaining uncertainty and the checks needed before release.',items:[string,string][]=[['Access','Verify the permission paths'],['Data','Reconcile the pilot records']];
  const risks=createTemplatePages('risks',1,c.id,{heading,body,items}),text=risks.flatMap(s=>s.elements.map(e=>e.text)).join('\n');for(const value of [heading,body,...items.flat()])assert(text.includes(value));
  const evidence=createTemplatePages('evidence',1,c.id,{heading,body});assert(evidence.flatMap(s=>s.elements).some(e=>e.text===body));
 }
 const original=createLayout('evidence',1,'review'),input=seedTemplateInput('review','evidence',original);input.data='Task\tFinding\nOur supplied task\tOur supplied finding';input.source='Our research records';
 const patch=await templateInputPatch('evidence',input,{}),page=createTemplatePages('evidence',1,'review',patch)[0];assert.deepEqual(page.elements.find(e=>e.type==='table')!.cells,[['Task','Finding'],['Our supplied task','Our supplied finding']]);assert(page.elements.some(e=>e.text===input.source));
});
test('ordinary Chinese copy and longer English diagram and schedule content fit without dropping metadata',()=>{
 const description='团队确认输入、责任和交付标准，依据实际反馈安排下一步。',long='The team confirms the inputs, ownership and acceptance criteria, then uses the pilot findings to choose a practical next step.';
 for(const c of COLLECTIONS)for(const id of ['architecture','gantt','workstreams','hierarchy','funnel'] as const)for(const detail of [description,long]){
  const count=id==='hierarchy'?7:id==='architecture'?5:4,items:[string,string][]=Array.from({length:count},(_,i)=>[`自定义阶段${i+1}`,detail]),dates=Array.from({length:count},(_,i)=>id==='funnel'?String((count-i)*100):id==='workstreams'?`${i%3+1}–${Math.min(4,i%3+2)}`:`${i%5+1}–${Math.min(6,i%5+2)}`);
  const pages=createTemplatePages(id,1,c.id,{heading:'我们的交付计划',items,dates});validateDeck(newDeck('Adapted native blocks',pages));
  const recipes=pages.flatMap(s=>s.groups?.flatMap(g=>g.block?.options.items??[])??[]);assert.deepEqual(recipes.map(i=>i.label),items.map(i=>i[0]));assert(recipes.every(i=>i.detail===detail));if(['gantt','workstreams','funnel'].includes(id))assert.deepEqual(recipes.map(i=>i.meta),dates);
 }
});
test('long page introductions use a companion page while preserving the component and all supplied content',()=>{
 const body='The team examined the current workflow, compared the alternatives and tested a focused pilot. This account explains the evidence, the constraints and the next decision. Each section identifies an owner and a concrete acceptance condition.';
 for(const c of COLLECTIONS){const items:[string,string][]=[['Discovery','Confirm the tasks'],['Build','Verify the delivery'],['Release','Review the gates']],pages=createTemplatePages('gantt',1,c.id,{heading:'Our delivery plan',body,items,dates:['1–2','2–4','4–6'],source:'Our release records'});assert.equal(pages.length,2);assert(pages[0].elements.some(e=>e.text===body));assert(pages[1].groups?.some(g=>g.block?.kind==='gantt'));assert(!pages[1].elements.some(e=>e.text===body));for(const [label,detail] of items)for(const value of [label,detail])assert(pages[1].elements.some(e=>e.text===value));}
});
test('word-boundary fitting reserves the third line that a total-width estimate misses',()=>{
 const value='Team 4 confirms the inputs, ownership and acceptance criteria, then uses the pilot findings to choose a practical next step.';
 assert.equal(Math.ceil(inlineTextWidth(value,19,'Work Sans')/584),2);assert.equal(inlineTextLines(value,19,'Work Sans',584),3);
 assert.equal(inlineTextLines('中文示例\n另一行',20,'Work Sans',100),2);
});
test('placing a resized block preserves its typography scale through document restyling',()=>{
 const c=COLLECTIONS[0],deck=newDeck('Scaled block',[blankSlide()]);deck.designSystem=c.system;
 const block=createDeckBlock('process',defaultBlockOptions('process'),deck),placed=placeDeckBlock(block,{x:120,y:200,w:block.w*.6,h:block.h*.6},deck.slides[0].id),saved=applyOperations(deck,placed.operations),restyled=applyDeckDesignSystem(saved,c.system);
 for(const e of saved.slides[0].elements.filter(e=>e.type==='text'))assert(Math.abs(restyled.slides[0].elements.find(n=>n.id===e.id)!.fontSize-e.fontSize)<1e-9);
});
test('direct edits to native audience and discussion fields retain content in saved reading layouts',()=>{
 const body='Our team records the actual goals, constraints and acceptance conditions, then uses the pilot evidence to choose the next step.';
 for(const c of COLLECTIONS)for(const id of ['audience','q-and-a'] as const){
  const page=createLayout(id,1,c.id),deck=newDeck('Native field editing',[page]),before=JSON.stringify(page),targets=page.elements.filter(e=>e.type==='text'&&e.design?.text==='body'&&e.y>200),edited=applyOperations(deck,targets.map(e=>({op:'update_element' as const,slideId:page.id,elementId:e.id,patch:{text:body}})));
  const s=edited.slides[0];assert.equal(s.template?.variant,'reading-details');assert.equal(JSON.stringify(page),before);for(const e of targets)assert.equal(s.elements.find(n=>n.id===e.id)!.text,body);assert.equal(s.elements.length,page.elements.length);
  assert(s.autoLayouts?.some(l=>l.direction==='horizontal'&&l.textFitHeight));for(const l of s.autoLayouts??[])assert(l.x>=0&&l.y>=0&&l.x+l.w<=1440.001,`${c.id}/${id}/${l.name} stays in the page`);validateDeck(JSON.parse(JSON.stringify(edited)));
 }
});
test('native reading adaptation honors a smaller page coordinate space',()=>{
 for(const id of ['audience','q-and-a'] as const){const page=scaleTemplateSlide(createLayout(id,1,'portfolio'),720,405),deck={...newDeck('Small native fields',[page]),width:720,height:405};const targets=page.elements.filter(e=>e.type==='text'&&e.design?.text==='body'&&e.y>100),text='Our team records the actual goals, constraints and acceptance conditions, then uses the pilot evidence to choose the next step.';const edited=applyOperations(deck,targets.map(e=>({op:'update_element' as const,slideId:page.id,elementId:e.id,patch:{text}})));assert.equal(edited.slides[0].template?.variant,'reading-details');for(const l of edited.slides[0].autoLayouts??[])assert(l.x>=0&&l.x+l.w<=720.001&&l.y>=0&&l.y<=405);}
});


test('the featured gallery adapts its photographs around longer captions without replacing native layers',async()=>{
 const original=templateDeck('portfolio');
 const gallery=original.slides.find(s=>s.template?.prototype==='gallery')!;
 const input=seedTemplateInput('portfolio','gallery',gallery);
 assert.match(input.items,/Form\tOne focal task/);
 const caption='Across the island, repeating planes and changing afternoon light establish the rhythm of the surrounding landscape.';
 input.heading='Visual studies across the entire district, from the coastline to the main entrance';
 input.items=`Primary study\tLimestone and linen\nLight\t${caption}\nRhythm\tRepeated steps`;
 const options=await templateInputPatch('gallery',input,{});
 const composed=templateDeck('portfolio',{gallery:{...options,imageFit:'contain'}});
 const page=composed.slides.find(s=>s.template?.prototype==='gallery')!;
 assert.equal(page.template?.variant,'featured-gallery');
 assert.equal(composed.slides.length,original.slides.length);
 assert(page.elements.some(e=>e.text.includes(caption)));
 assert(page.elements.filter(e=>e.type==='image').every(e=>e.fit==='contain'));
 const group=gallery.autoLayouts!.find(l=>l.name==='Supporting studies')!;
 const picture=gallery.elements.find(e=>e.id===group.order[0])!;
 const label=gallery.elements.find(e=>e.id===group.order[1])!;
 const measured=applyOperations(original,[{op:'update_element',slideId:gallery.id,elementId:label.id,patch:{text:caption}}],original.revision,'manual',e=>({w:e.w,h:inlineTextLines(e.text,e.fontSize,e.fontFamily,e.w)*e.fontSize*e.lineHeight}));
 const edited=measured.slides.find(s=>s.id===gallery.id)!;
 const frame=edited.elements.find(e=>e.id===picture.id)!,text=edited.elements.find(e=>e.id===label.id)!;
 const next=edited.elements.find(e=>e.id===group.order[2])!;
 assert(frame.h<picture.h);
 assert.equal(frame.src,picture.src);
 assert(frame.y+frame.h<text.y&&text.y+text.h<next.y);
 validateDeck(measured);
});

test('Ledger recomputes target comparisons when four measurements are replaced',async()=>{
 const slide=templateDeck('report').slides.find(s=>s.template?.prototype==='dashboard')!;
 const input=seedTemplateInput('report','dashboard',slide);
 input.heading='April support measurements';
 input.items='Completion\t72%\tTarget ≥70%\nResponse\t8 min\tTarget ≤7 min\tOne minute slower\nActive use\t68%\tTarget ≥65%\nTickets resolved\t54 tickets\tTarget ≥50 tickets';
 input.source='April matched support records';
 const options=await templateInputPatch('dashboard',input,{});
 const customized=templateDeck('report',{dashboard:options}).slides.find(s=>s.template?.prototype==='dashboard')!;
 const text=customized.elements.map(e=>e.text);
 assert.equal(customized.template?.variant,'threshold-summary');
 assert.equal(customized.transition?.effect,'fade');
 for(const expected of ['1','off target','8 min','Target ≤7 min · One minute slower','1 min over','Target ≥50 tickets','Met target',input.source,input.heading])assert(text.includes(expected),expected);
 const block=templateDeck('report',{dashboard:{...options,items:[['Sessions','45\nUnpaired example']]}}).slides.find(s=>s.template?.prototype==='dashboard')!;
 assert(block.groups?.some(g=>g.block?.kind==='metrics'));
 assert(block.elements.some(e=>e.text==='Unpaired example'));
});

test('direct Ledger value and target edits refresh the summary, prior comparison and row status atomically',()=>{
 const d=templateDeck('report'),s=d.slides.find(v=>v.template?.variant==='threshold-summary')!;
 const value=s.elements.find(e=>e.text==='68%')!,context=s.elements.find(e=>e.text.startsWith('Target ≥70%'))!;
 const statusGroup=s.autoLayouts!.find(l=>l.name==='Threshold status 1')!;
 const statusId=statusGroup.order[0];
 const transact=(deck:typeof d,elementId:string,text:string)=>applyOperations(deck,[{op:'update_element',slideId:s.id,elementId,patch:{text}}]);
 const updated=(deck:typeof d,id:string)=>deck.slides.find(v=>v.id===s.id)!.elements.find(e=>e.id===id)!.text;
 const summary=(deck:typeof d)=>deck.slides.find(v=>v.id===s.id)!.elements.find(e=>e.name==='Threshold count')!.text;
 const draft=transact(d,value.id,'');assert.equal(summary(draft),'—');assert.equal(updated(draft,statusId),'Check inputs');
 const met=transact(draft,value.id,'73%');assert.equal(summary(met),'2');
 assert.equal(updated(met,context.id),'Target ≥70% · Prior 42% (+31 pp)');
 assert.equal(updated(met,statusId),'Met target');
 const raised=transact(met,context.id,updated(met,context.id).replace('≥70%','≥75%'));
 assert.equal(summary(raised),'3');assert.equal(updated(raised,statusId),'2 pp short');
 assert.equal(updated(d,value.id),'68%');assert.equal(summary(d),'3');
 const legacy=validateDeck(JSON.parse(JSON.stringify(d))),old=legacy.slides.find(v=>v.id===s.id)!;
 old.elements.find(e=>e.name==='Threshold count')!.name='3';
 old.elements.find(e=>e.name==='Threshold outcome')!.name='below target';
 old.elements=old.elements.filter(e=>e.id!==statusId);
 old.groups=old.groups!.filter(g=>g.id!==statusGroup.id);
 old.autoLayouts=old.autoLayouts!.filter(l=>l.id!==statusGroup.id);
 old.elements.find(e=>e.id===context.id)!.text='Target 70% · 2 pp short · +26 pp vs prior';
 const transitioned=transact(legacy,value.id,'73%');
 assert.equal(updated(transitioned,context.id),'Target ≥70% · Met target · Prior 42% (+31 pp)');
 assert.equal(transitioned.slides.find(v=>v.id===s.id)!.elements.find(e=>e.name==='3')!.text,'2');
 validateDeck(JSON.parse(JSON.stringify(raised)));
});

test('customizing the full stories preserves their authored contents and summary layouts',async()=>{
 for(const family of COLLECTIONS)for(const prototype of ['agenda','summary'] as const){
  const before=templateDeck(family.id).slides.find(slide=>slide.template?.prototype===prototype)!;
  const draft=seedTemplateInput(family.id,prototype,before);
  const sample=draft.items;
  if(family.id==='report'&&prototype==='summary')assert.ok(sample.includes('68%'));
  draft.heading='A clear decision for the next pilot';
  draft.body='Agree how the team will review the evidence.';
  const patch=await templateInputPatch(prototype,draft,{});
  const after=templateDeck(family.id,{[prototype]:patch}).slides.find(slide=>slide.template?.prototype===prototype)!;
  assert.equal(after.template?.variant,'story-opener',family.id);
  assert.equal(seedTemplateInput(family.id,prototype,after,patch).items,sample);
  for(const value of [draft.heading,draft.body])assert.ok(after.elements.some(element=>element.text===value));
  assert.deepEqual(after.elements.filter(e=>e.type==='image').map(e=>e.src),before.elements.filter(e=>e.type==='image').map(e=>e.src));
 }
});

test('a supplied Ledger result and source replace the sample figures while keeping the emphasis',async()=>{
 const before=templateDeck('report').slides[2];
 const draft=seedTemplateInput('report','summary',before);
 draft.items='Result\t"83%\nCompleted verified requests"\nContext\tSame matched groups\nAction\tReview incomplete requests';
 draft.source='Fixture cohort report';
 const patch=await templateInputPatch('summary',draft,{});
 const after=templateDeck('report',{summary:patch}).slides[2];
 assert.equal(after.template?.variant,'story-opener');
 const texts=after.elements.map(e=>e.text);
 for(const value of ['83%','Completed verified requests','Same matched groups',draft.source])assert.ok(texts.includes(value));
 assert.ok(!texts.includes('68%'));
});

test('a Studio portrait replacement keeps the full image beside an edited long cover',()=>{
 const deck=templateDeck('review'),cover=deck.slides[0];
 const heading=cover.elements.find(e=>e.design?.text==='title')!,art=cover.elements.find(e=>e.type==='image')!;
 const long=applyOperations(deck,[{op:'update_element',slideId:cover.id,elementId:heading.id,patch:{text:'Delivery review for the regional team with evidence, dependencies and a clear handoff decision'}}]);
 for(const size of [{w:600,h:900},{w:576,h:1024}]){
   const portrait=applyOperations(long,[{op:'update_element',slideId:cover.id,elementId:art.id,patch:{src:'data:image/png;base64,AAAA',imageSize:size}}]).slides[0];
   const title=portrait.elements.find(e=>e.id===heading.id)!,image=portrait.elements.find(e=>e.id===art.id)!;
   assert.equal(portrait.template?.variant,'portrait-cover');
   assert.equal(image.fit,'contain');
   assert.ok(image.h>=540&&title.x+title.w<image.x);
   assert.equal(image.w/image.h,size.w/size.h);
 }
});
