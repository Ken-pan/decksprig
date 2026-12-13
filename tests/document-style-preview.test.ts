import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankSlide, element, newDeck} from '../src/core/model';
import {applyOperations} from '../src/core/operations';
import {DOCUMENT_STYLE_PRESETS} from '../src/core/deck-style-library';
import {documentStyleCandidate, documentStylePreview, styleQualifier} from '../src/core/document-style-preview';

test('style samples use only the roles that will change, from the current draft',()=>{
  const slide=blankSlide();
  slide.backgroundStyle='background';
  slide.elements=[
    element('text',{id:'heading',text:'Quarterly report',design:{text:'title',fill:'ink'}}),
    element('rect',{id:'swatch',design:{fill:'accent'}}),
  ];
  const base=newDeck('Draft',[slide]);
  const original=structuredClone(base);
  const current=structuredClone(base.designSystem!);
  current.typography.title.fontWeight=800;
  current.typography.title.letterSpacing=1.5;
  current.colors.accent='#BB5F22';
  const preset=DOCUMENT_STYLE_PRESETS.find(style=>style.name==='Studio')!;
  const untouched=structuredClone({current,preset});

  for(const scope of ['all','colors','fonts'] as const){
    const {system,specimen}=documentStyleCandidate(current,preset,scope);
    const {fontFamily,fontWeight}=scope==='colors'?current.typography.title:preset.typography.title;
    const {background,ink,accent}=scope==='fonts'?current.colors:preset.colors;
    assert.deepEqual(specimen,{fontFamily,fontWeight,background,ink,accent});
    assert.equal(system.typography.title.letterSpacing,(scope==='all'?preset:current).typography.title.letterSpacing);

    const preview=documentStylePreview(base,system,0);
    const applied=applyOperations(base,[{op:'set_design_system',system}]);
    const [heading,swatch]=applied.slides[0].elements;
    assert.deepEqual(preview.slides[0],applied.slides[0]);
    assert.deepEqual(specimen,{
      fontFamily:heading.fontFamily,fontWeight:heading.fontWeight,
      background:applied.slides[0].background,ink:heading.fill,accent:swatch.fill,
    });
    // Further editing the candidate must never modify a preset or the original draft.
    system.colors.ink='#FFFFFF';
    system.typography.title.fontWeight=100;
    assert.deepEqual({current,preset},untouched);
    assert.deepEqual(base,original);
  }
});

test('same-name variants are distinguished in the picker without renaming stored styles',()=>{
  const current=newDeck('Blank',[blankSlide()]).designSystem!;
  const preset=DOCUMENT_STYLE_PRESETS.find(style=>style.name==='Editorial')!;
  const originals=structuredClone({current,preset});
  assert.equal(current.name,preset.name);
  assert.equal(styleQualifier(current,[preset],'Document','all'),'Bodoni Moda');
  assert.equal(styleQualifier(preset,[current],'Preset','all'),'Work Sans');
  assert.equal(styleQualifier(current,[preset],'Document','colors'),'Document');
  assert.equal(styleQualifier(preset,[current],'Preset','colors'),'Preset');
  const saved=structuredClone(preset);
  saved.name=saved.name.toLowerCase();
  assert.equal(styleQualifier(saved,[preset],'Saved','all'),'');
  saved.colors.line='#AABBCD';
  assert.equal(styleQualifier(saved,[preset],'Saved','all'),'Saved');
  assert.equal(styleQualifier(preset,[saved],'Preset','all'),'Preset');
  assert.equal(styleQualifier({...saved,name:'Agency'},[preset],'Saved','all'),'');
  assert.deepEqual({current,preset},originals);
});
