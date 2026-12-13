import type {Deck} from './model';
import {applyOperations,type Proposal} from './operations';
import {diffProposal} from './proposal-copy';

export function proposalReviewRange(count:number,requestedPage:number) {
  const pages=Math.max(1,Math.ceil(count/20)),page=Math.max(0,Math.min(pages-1,requestedPage));
  return {page,pages,start:page*20,end:Math.min(count,(page+1)*20)};
}

/** Presentation is bounded; the underlying proposal and atomic apply stay whole. */
export function proposalReviewChanges(deck:Deck,proposal:Proposal,page:number) {
  const range=proposalReviewRange(proposal.operations.length,page);
  return diffProposal(deck,{...proposal,operations:proposal.operations.slice(range.start,range.end)});
}


export type PreviewTarget = {id:string; index:number};

/** Resolve every link against the final validated version, even when a later
 * operation moves or removes a slide from an earlier review page. */
export function proposalPreviewPlan(deck:Deck, proposal:Proposal, activeId:string) {
  const proposed = applyOperations(deck, proposal.operations, proposal.baseRevision, 'ai');
  const pages = new Map(proposed.slides.map(({id},index) => [id, {id,index}]));
  const added = new Map<string, number>();
  proposal.operations.forEach((op,i) => {
    if (op.op === 'add_slide') added.set(op.slide.id,i);
  });
  // Comparing just the surviving originals avoids treating insertions and
  // deletions as moves. An ID reintroduced after deletion is a new page.
  const originals = deck.slides.filter(s => pages.has(s.id) && !added.has(s.id));
  const moved = proposed.slides.filter(s => !added.has(s.id)).find((s,i) => s.id !== originals[i]?.id);
  const targets = proposal.operations.map((op,i): PreviewTarget | undefined => {
    const target = (id:string) => (added.get(id) ?? -1) > i ? undefined : pages.get(id);
    if (op.op === 'delete_slide') return;
    if (op.op === 'add_slide') return target(op.slide.id);
    if (op.op === 'reorder_slides') return moved && pages.get(moved.id);
    if (op.op === 'set_page_elements') {
      for (const id of op.slideIds ?? []) {
        const page = target(id);
        if (page) return page;
      }
    }
    if ('slideId' in op) return target(op.slideId);
  });
  const originalIndex = deck.slides.findIndex(s => s.id === activeId);
  // Document-wide edits and deletion-only proposals can still be inspected.
  // Their rows do not claim a replacement page represents the removed one.
  const fallback = proposed.slides[Math.max(0,Math.min(originalIndex,proposed.slides.length-1))];
  const first = targets.find(page => page !== undefined) ?? pages.get(activeId) ?? pages.get(fallback.id)!;
  return {pages, targets, first};
}
