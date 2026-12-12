import {validateDeck,type Deck} from './model';
import {visibleDeliveryDeck} from './slide-visibility';

/** Build a public presentation without carrying the private import archive. */
export function publicationDocument(deck:Deck,includeNotes=false):Deck {
 const result=structuredClone(deck);
 delete result.googleSource;delete result.nativeSource;delete result.provenance;
 for(const slide of result.slides){
  if(!includeNotes)slide.notes='';
  slide.elements=slide.elements.filter(element=>!element.hidden);
  const visible=new Set(slide.elements.map(element=>element.id));
  for(const group of slide.groups??[])visible.add(group.id);
  for(const layout of slide.autoLayouts??[])layout.order=layout.order.filter(id=>visible.has(id));
  // Source renders are needed only for visible, clipped source regions.
  if(slide.source){if(slide.elements.some(element=>element.sourceRegion)&&slide.source.render)slide.source={provider:slide.source.provider,render:slide.source.render,fidelity:slide.source.fidelity,warnings:[]};else delete slide.source;}
 }
 return validateDeck(result);
}

/** Local filtered HTML keeps the selected rendering mode. Images, including
 * source regions, may contain more than the portion shown by the player. */
export function filteredHtmlDocument(deck: Deck, original: boolean): Deck {
  const visible = visibleDeliveryDeck(deck);
  const copy = publicationDocument(visible);
  if (original) {
    for (const [index, slide] of copy.slides.entries()) {
      const source = visible.slides[index].source;
      if (!source?.render) throw new Error('Attach a source reference to every visible slide first.');
      slide.source = {provider:source.provider, fidelity:source.fidelity, render:source.render, warnings:[]};
    }
  }
  return copy;
}
