import type {Deck} from './model';
import type {DesignSystem} from './design-system-schema';
import {applyDeckDesignSystem} from './deck-design-system';
import {isPresetSelected, mergeStylePreset, type PresetScope} from './deck-style-library';

/** One candidate supplies both the miniature and the draft selected on click. */
export function documentStyleCandidate(current:DesignSystem,preset:DesignSystem,scope:PresetScope) {
  const system=mergeStylePreset(current,preset,scope);
  const {fontFamily,fontWeight}=system.typography.title;
  const {background,ink,accent}=system.colors;
  return {system,specimen:{fontFamily,fontWeight,background,ink,accent}};
}

export type StyleSource='Document'|'Preset'|'Saved'|'Custom';

/** A qualifier belongs to the picker only. Legacy documents keep their original names and values. */
export function styleQualifier(system:DesignSystem,others:readonly DesignSystem[],source:StyleSource,scope:PresetScope) {
  const name=system.name.trim().toLowerCase();
  const conflicts=others.filter(other=>other.name.trim().toLowerCase()===name&&!isPresetSelected(system,other,'all'));
  if(!conflicts.length)return '';
  const family=system.typography.title.fontFamily;
  return scope!=='colors'&&conflicts.every(other=>other.typography.title.fontFamily!==family)?family:source;
}

/** Only the current page and its thumbnail neighbours need draft rendering. */
export function documentStylePreview(base:Deck,system:DesignSystem,index:number):Deck {
  const start=Math.max(0,index-1),visible=base.slides.slice(start,start+3);
  const styled=applyDeckDesignSystem({...base,slides:visible},system);
  const byId=new Map(styled.slides.map(slide=>[slide.id,slide]));
  return {...base,designSystem:styled.designSystem,slides:base.slides.map(slide=>byId.get(slide.id)??slide)};
}
