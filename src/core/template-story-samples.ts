import type {CollectionId} from './template-collections';
import type {TableStyle} from './table-schema';
import {DEFAULT_DASHBOARD_ITEMS} from './template-contracts';
import {ledgerMetric} from './ledger-threshold';

type Pair = [string, string];
export const MONOGRAPH_APPLICATION:Pair[] = [
  ['Soft edges','Rounded forms ease the transition into the space.'],
  ['Warm surfaces','Stone and fabric carry the palette into the room.'],
];
type DecisionSample = {title: string; lead: string; context: string; points: Pair[]};
type TrendSample = {title: string; labels: string[]; series: string; values: number[]; forecastFrom?: number};
type StorySample = {decision: DecisionSample; caseStudy: Pair[]; trend: TrendSample; dashboard?: Pair[]};

export const FEATURED_GALLERY_STUDIES:Pair[]=[
  ['Form','One focal task'],
  ['Light','Contrast guides attention'],
  ['Rhythm','Repeated steps cue progress'],
];

export function ledgerThresholdMetrics(items:Pair[]=DEFAULT_DASHBOARD_ITEMS.slice(0,4),unmetFirst=true){
  if(items.length!==4)return;
  const metrics=[];
  for(const [name,record] of items){
    const [value,...details]=record.split(/[\n\t]/).map(s=>s.trim());
    const notes=details.join(' · ').split(/\s*·\s*/).map(part=>
      /^[+−-]\d+(?:\.\d+)?\s*(?:pp|%|min|s|h|days?)?$/.test(part)?part+' vs prior':part);
    const metric=ledgerMetric(value,notes.join(' · '));
    if(!metric)return;
    metrics.push({name,...metric});
  }
  return unmetFirst?metrics.sort((a,b)=>Number(a.met)-Number(b.met)):metrics;
}

export const LEDGER_METRIC_CELLS = [
  ['Metric','Previous','Current','Change'],
  ['Completion','42%','68%','+26 pp'],
  ['Response time','9 min','6 min','−3 min'],
  ['Active use','55%','62%','+7 pp'],
];
export const LEDGER_METRIC_STYLE: TableStyle = {
  preset:'editorial', headerRow:true, borders:'rows', verticalAlign:'middle', bodyFill:'transparent', padding:14,
  columnWidths:[1.55,1,1,1], columnAlign:['left','right','right','right'],
  cellStyles:LEDGER_METRIC_CELLS.map((_,row)=>({row,column:2,fontWeight:650})),
};
export const LEDGER_METRIC_SOURCE = 'Example data · Compare the same period, population and source';

/** Collection-specific examples for editable pages. Every value is illustrative. */
export const TEMPLATE_STORY_SAMPLES: Record<CollectionId, StorySample> = {
  portfolio: {
    trend: {title: 'More people finished the task', labels: ['Original', 'First pass', 'Second pass', 'Final'], series: 'Task completion', values: [42, 52, 60, 68]},
    decision: {
      title: 'What I’d refine next',
      lead: 'Make the next action visible.',
      context: 'A practical next iteration for the project.',
      points: [
        ['Keep', 'Preserve the short path to the most common task.'],
        ['Refine', 'Bring the next action closer to the result that triggers it.'],
        ['Validate', 'Watch first-time users finish the task without prompting.'],
      ],
    },
    caseStudy: [
      ['Challenge', 'People lost their place when switching from search to task detail.'],
      ['Contribution', 'I mapped the entry points and designed a consistent next action.'],
      ['Outcome', 'The revised flow made it easier to resume interrupted tasks.'],
      ['Evidence', 'Compare the same task in the original and redesigned flows.'],
    ],
  },
  review: {
    dashboard: [
      ['Completion', '68%\nTarget ≥70%'],
      ['Active use', '62%\nTarget ≥65%'],
      ['Response time', '6 min\nTarget ≤7 min'],
      ['Quality', '94%\nTarget ≥95%'],
    ],
    trend: {title: 'The handoff test is nearing its gate', labels: ['Baseline', 'Round 1', 'Round 2', 'Latest'], series: 'Task completion', values: [42, 54, 62, 68]},
    decision: {
      title: 'Decision for this review',
      lead: 'Agree the next handoff test.',
      context: 'Owner: Product lead\nCheckpoint: Next team review',
      points: [
        ['Decision', 'Confirm a single owner on the active task.'],
        ['Evidence', 'The baseline task completion rate was 42%; the latest round reached 68%.'],
        ['Release gate', 'Reach 70% completion with the same task set and cohort.'],
      ],
    },
    caseStudy: [
      ['Observation', 'The next owner was unclear when an active task changed hands.'],
      ['Change', 'Show the named owner and expected handoff date.'],
      ['Outcome', 'Completion reached 68%, against a 70% release gate.'],
      ['Check', 'Repeat the task set with the same cohort before widening rollout.'],
    ],
  },
  proposal: {
    trend: {title: 'The direction became easier to recognize', labels: ['Initial', 'Type', 'Material', 'System'], series: 'Direction recall', values: [48, 55, 65, 74]},
    decision: {
      title: 'What we need to agree',
      lead: 'Confirm the direction and scope.',
      context: 'First milestone: A working identity across two applications.',
      points: [
        ['Direction', 'Approve the warm material palette and editorial type.'],
        ['Scope', 'Agree the two applications that will prove the system.'],
        ['Start', 'Book a working review with the client and delivery lead.'],
      ],
    },
    caseStudy: [
      ['Brief', 'Give a small design gallery a clear sense of arrival.'],
      ['Direction', 'Pair warm materials with a restrained serif for signs and print.'],
      ['Application', 'Carry the palette from the printed guide to the gallery entrance.'],
      ['Review', 'Check that the reception desk and first sign are easy to find.'],
    ],
    dashboard: [
      ['Task completion', '68%\nTarget 80% · Baseline 42%'],
      ['Direction recall', '74%\nTarget 80% · After one day'],
      ['Application coverage', '2 of 3\nCover and detail page reviewed'],
      ['Review turnaround', '4 days\nTarget ≤5 days'],
      ['Print proofs', '2\nChecked at final size'],
      ['Revisions', '1\nRemaining before handoff'],
    ],
  },
  pitch: {
    trend: {title: 'More teams completed self-serve setup', labels: ['Q1', 'Q2', 'Q3', 'Q4'], series: 'Self-serve activation', values: [16, 27, 45, 61]},
    decision: {
      title: 'What the next round funds',
      lead: 'Get the product into more teams.',
      context: 'The next milestone is onboarding beyond the initial cohort.',
      points: [
        ['Support', 'Fund product onboarding and hands-on customer success.'],
        ['Use', 'Turn the assisted setup into a repeatable self-serve path.'],
        ['Milestone', 'Prove active use across the next customer cohort.'],
      ],
    },
    caseStudy: [
      ['Customer', 'A small operations team needed a single queue for urgent work.'],
      ['Product', 'One shared view brings work and ownership together.'],
      ['Traction', 'Example adoption grew from 29% to 68% over four quarters.'],
      ['Next proof', 'Track adoption in a second cohort after self-serve activation.'],
    ],
    dashboard: [
      ['Adoption', '68%\nUp from 29% in Q1'],
      ['Activation', '61%\nFirst task in the first week'],
      ['Active teams', '18\nAcross the initial cohort'],
      ['Repeat use', '72%\nReturned the following week'],
      ['Setup time', '7 min\nMedian for assisted setup'],
      ['Interviews', '12\nFrom the initial cohort'],
    ],
  },
  report: {
    trend: {title: 'Completion rose through the period', labels: ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'], series: 'Completion', values: [32, 38, 42, 54, 62, 68]},
    decision: {
      title: 'Next quarter’s priority',
      lead: 'Close the completion gap.',
      context: 'Owner: Operations\nReview: Next month-end close',
      points: [
        ['Result', 'Completion reached 68%, two points below target.'],
        ['Action', 'Review the highest-volume unfinished task.'],
        ['Measure', 'Compare completion against the same 70% target.'],
      ],
    },
    caseStudy: [
      ['Measure', 'Completion means a task reached its agreed end state.'],
      ['Baseline', 'The previous period was 42% on the same definition.'],
      ['Result', 'Completion rose to 68%, two points below the target.'],
      ['Source', 'Use the same reporting period, cohort and activity records.'],
    ],
  },
  minimal: {
    trend: {title: 'The main idea became easier to identify', labels: ['Study 1', 'Study 2', 'Study 3', 'Next pass'], series: 'Identified the main idea', values: [41, 63, 79, 85], forecastFrom: 3},
    decision: {
      title: 'One thing to take forward',
      lead: 'Keep the element that gives the whole its shape.',
      context: 'Apply the same principle to the next iteration.',
      points: [
        ['Keep', 'One focal point and one clear hierarchy.'],
        ['Refine', 'Remove the element competing for attention.'],
        ['Check', 'Review the result at presentation size.'],
      ],
    },
    caseStudy: [
      ['Question', 'What can be removed without losing meaning?'],
      ['Study', 'Compare the same form at three levels of detail.'],
      ['Result', 'One continuous silhouette carries the idea.'],
      ['Next', 'Apply the same reduction to another composition.'],
    ],
    dashboard: [
      ['Focus', '1\nA single visual anchor'],
      ['Forms', '3\nCompare shape, scale and weight'],
      ['Directions', '2\nKeep a clear alternative'],
      ['Next pass', '1\nRefine the leading study'],
      ['Contrast levels', '2\nOne light and one dark'],
      ['Review sizes', '2\nThumbnail and presentation'],
    ],
  },
};

// These summaries preview the example stories that follow. Each claim and
// supporting detail remains a separate, theme-linked text object.
export const STORY_OPENER_SUMMARIES:Record<CollectionId,[string,string][]>={
  portfolio:[
    ['Impact','Task completion improved.'],
    ['Craft','The active task moved into view.'],
    ['Reflection','Make the next action easier to find.'],
  ],
  review:[
    ['Finding','Competing lists hide the active task.'],
    ['Recommendation','Give the task one clear place.'],
    ['Decision','Agree the next handoff test.'],
  ],
  proposal:[
    ['Fit','Make the gallery easy to enter.'],
    ['Clarity','Carry one material palette from print to space.'],
    ['Delivery','Test the desk and first sign together.'],
  ],
  pitch:[
    ['Need','Ops teams lose their place between tasks.'],
    ['Proof','More teams completed self-serve setup.'],
    ['Ask','Approve a 90‑day pilot.'],
  ],
  report:[
    ['Result','68%\nTask completion, up from 42%.'],
    ['Context','Two percentage points below the 70% target.'],
    ['Action','Review the unfinished task with the highest volume.'],
  ],
  minimal:[
    ['Idea','Let one form carry the idea.'],
    ['Evidence','Compare three silhouettes at the same scale.'],
    ['Action','Carry the clearest form into the next pass.'],
  ],
};

export const STORY_DETAIL_PAGES:Record<CollectionId,{heading:string;items:Pair[]}>={
  portfolio:{
    heading:'The redesign follows three principles.',
    items:[
      ['Keep the task in view','Bring the next action into the working surface.'],
      ['Link the source','Make the supporting record available where decisions happen.'],
      ['Name the owner','End each handoff with a person and a date.'],
    ],
  },
  review:{
    heading:'What counts as a fair comparison?',
    items:[
      ['Same task','Compare the original and revised flows with one matched task.'],
      ['Same start','Give each participant the same entry point and instructions.'],
      ['Same outcome','Record whether the task finished unaided.'],
    ],
  },
  proposal:{
    heading:'Three materials, one consistent arrival.',
    items:[
      ['Travertine','Use a warm neutral at the reception desk.'],
      ['Terracotta','Repeat the accent at the first wayfinding sign.'],
      ['Dark ink','Carry readable type from print to the entrance.'],
    ],
  },
  pitch:{
    heading:'What the pilot proved.',
    items:[
      ['Customer','A small operations team needed one queue for urgent work.'],
      ['Product','A shared view brings the task, owner and record together.'],
      ['Adoption','29% → 68%\nAcross four quarters of the example pilot.'],
    ],
  },
  report:{
    heading:'What makes the period comparable?',
    items:[
      ['Population','Use the same pilot cohort in Q3 and Q4.'],
      ['Definition','Count tasks only when they reach the agreed final state.'],
      ['Source','Reconcile both periods against the same activity records.'],
    ],
  },
  minimal:{
    heading:'Give one form the whole page.',
    items:[
      ['Scale','Make the primary form large enough to recognize.'],
      ['Placement','Use the surrounding space to direct attention.'],
      ['Contrast','Keep the supporting labels quieter than the form.'],
    ],
  },
};

export const STORY_PROBLEMS:Record<CollectionId,{lead:string;items:Pair[]}>={
  portfolio:{lead:'The active task disappeared between views.',items:[
    ['Search','The user found the project in a separate list.'],
    ['Task detail','The list position and active task fell out of view.'],
    ['Handoff','The next owner had to reconstruct what happened.'],
  ]},
  review:{lead:'Two work lists compete for the same decision.',items:[
    ['Observed','Participants reopen search after viewing a task.'],
    ['Cost','They repeat the same lookup before the handoff.'],
    ['Test','Compare the same task from the same entry point.'],
  ]},
  proposal:{lead:'The first sign needs to be visible from the door.',items:[
    ['Arrival','The visitor first sees the desk and the opening beyond it.'],
    ['Orientation','The sign should read as part of the approach.'],
    ['Design response','Use the same accent at the desk and first sign.'],
  ]},
  pitch:{lead:'Urgent work is split across lists.',items:[
    ['Find','An operator reopens search to locate the current task.'],
    ['Resume','The work record and responsible person are in separate views.'],
    ['Act','A single queue can keep the task and its next action together.'],
  ]},
  report:{lead:'The period improved, with a two-point gap to goal.',items:[
    ['Current','Task completion reached 68% in the matched pilot.'],
    ['Target','The release threshold is 70% on the same definition.'],
    ['Next check','Review the highest-volume unfinished task.'],
  ]},
  minimal:{lead:'Competing details obscure the central form.',items:[
    ['Scale','Increase the focal form.'],['Space','Remove the nearest distraction.'],['Contrast','Quiet the supporting labels.'],
  ]},
};

export const STORY_WORKSTREAMS:Record<CollectionId,{heading:string;items:Pair[]}>={
  portfolio:{heading:'From discovery to handoff',items:[['Observe','Research · Map the current task'],['Design','Design · Review the prototype'],['Validate','Product · Confirm ownership']]},
  review:{heading:'Run the release-gate review',items:[['Match tasks','Research · Confirm the cohort'],['Compare flows','Design · Record completion'],['Review the gate','Product · Decide rollout']]},
  proposal:{heading:'Sequence the gallery delivery',items:[['Resolve direction','Creative · Approve the materials'],['Mock up the arrival','Design · Test the desk and sign'],['Prepare handoff','Client · Sign off the package']]},
  pitch:{heading:'Milestones for the next 90 days',items:[['Recruit','Customer success · Three teams'],['Go live','Product · Launch onboarding'],['Measure','Operations · Record active use']]},
  report:{heading:'Review the next reporting period',items:[['Reconcile','Data · Confirm the definition'],['Investigate','Operations · Review unfinished work'],['Report','Leadership · Confirm the action']]},
  minimal:{heading:'The next pass, in sequence',items:[['Select the form','Choose one visual anchor'],['Build the study','Apply scale and contrast'],['Review','Confirm the focal point holds']]},
};
