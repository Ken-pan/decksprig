import type {Slide,SlideElement} from './model';
import {editedTextStyle} from './text-editing';

const number='[+−-]?\\d+(?:\\.\\d+)?';
const quantity=new RegExp(`^(${number})\\s*([^\\d]*)$`);
const limit=new RegExp(`^Target\\s*(≤|≥|<=|>=)?\\s*(${number})\\s*([^\\d]*)$`,'i');
const historicalChange=new RegExp(`^([+−-]\\d+(?:\\.\\d+)?)\\s*(.*?)\\s+vs prior$`,'i');
const priorValue=/^Prior (.+?)(?: \(.*\))?$/i;
const generated=/^(?:Met target|Below target|Off target|Check value and target|[\d,]+(?:\.\d+)?(?: .+)? (?:short|over))$/i;
const toNumber=(s:string)=>Number(s.replace('−','-'));
const format=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:6});
const deltaUnit=(unit:string)=>unit==='%'?'pp':unit;

function readValue(text:string){
  const match=text.trim().match(quantity);
  if(!match)return;
  const value=toNumber(match[1]);
  if(Number.isFinite(value))return {value,unit:match[2].trim()};
}

export function ledgerMetric(value:string,details:string,previousValue?:string){
  const [target,...raw]=details.split(/\s*·\s*/);
  const context=raw.filter(part=>part&&!generated.test(part));
  const current=readValue(value),goal=target.trim().match(limit);
  if(!current||!goal||current.unit!==goal[3].trim()||!Number.isFinite(toNumber(goal[2])))return;
  const ceiling=goal[1]==='≤'||goal[1]==='<=';
  const distance=current.value-toNumber(goal[2]),met=ceiling?distance<=0:distance>=0;
  const unit=deltaUnit(current.unit);
  const targetLabel=`Target ${ceiling?'≤':'≥'}${goal[2]}${current.unit?(current.unit==='%'?'%':' '+current.unit):''}`;
  const status=met?'Met target':[format(Math.abs(distance)),unit,ceiling?'over':'short'].filter(Boolean).join(' ');
  const previous=previousValue===undefined?current:readValue(previousValue);
  const notes=context.map(part=>{
    const explicit=part.match(priorValue),historical=part.match(historicalChange);
    const prior=explicit?readValue(explicit[1]):historical&&previous?.unit===current.unit&&historical[2].trim()===unit
      ?{value:previous.value-toNumber(historical[1]),unit:current.unit}:undefined;
    if(!prior||prior.unit!==current.unit)return part;
    const delta=+(current.value-prior.value).toFixed(6);
    const sign=delta<0?'−':delta>0?'+':'';
    const spacing=current.unit&&current.unit!=='%'?' ':'';
    return `Prior ${+prior.value.toFixed(6)}${spacing}${current.unit} (${sign}${format(Math.abs(delta))}${unit?' '+unit:''})`;
  });
  return {value,met,ceiling,status,metadata:[targetLabel,...notes].join(' · '),context:[targetLabel,status,...notes].join(' · ')};
}

export function ledgerSummary(metrics:(ReturnType<typeof ledgerMetric>)[]){
  if(metrics.some(metric=>!metric))return {count:'—',outcome:'check inputs'};
  const failing=metrics.filter(metric=>!metric?.met);
  return {count:String(failing.length||metrics.length),outcome:failing.length===0?'met target':failing.some(metric=>metric?.ceiling)?'off target':'below target'};
}

/** Native values and their saved status labels update in the same document transaction. */
export function adaptLedgerThresholds(slide:Slide,before:Slide|undefined,changed:Set<string>,resize:Set<string>):Slide{
  if(slide.source||!['threshold-summary','studio-gate'].includes(slide.template?.variant??'')||!changed.size)return slide;
  const rows=(slide.autoLayouts??[]).filter(l=>/^Threshold value \d+$/.test(l.name)).map(layout=>{
    const detail=slide.autoLayouts?.find(l=>l.name===layout.name.replace('value','detail'));
    const status=slide.autoLayouts?.find(l=>l.name===layout.name.replace('value','status'));
    return {value:slide.elements.find(e=>e.id===layout.order[0]),context:slide.elements.find(e=>e.id===detail?.order[1]),status:slide.elements.find(e=>e.id===status?.order[0])};
  });
  if(rows.length!==4||!rows.some(row=>[row.value,row.context].some(e=>e&&changed.has(e.id))))return slide;
  const updates=new Map<string,SlideElement>();
  const set=(e:SlideElement|undefined,text:string)=>{
    if(e&&text!==e.text){updates.set(e.id,{...e,...editedTextStyle(e,text)});resize.add(e.id);}
  };
  const metrics=rows.map(({value,context,status})=>{
    if(!value||!context)return;
    const previous=changed.has(context.id)?undefined:before?.elements.find(e=>e.id===value.id)?.text;
    const metric=ledgerMetric(value.text,context.text,previous);
    const metadata=metric??(previous===undefined?undefined:ledgerMetric(previous,context.text));
    const preserved=metadata?.[status?'metadata':'context']??context.text;
    if(status){
      set(context,preserved);set(status,metric?.status??'Check inputs');
      const updated=updates.get(status.id)??status;
      const tone=metric&&!metric.met?'accent':'muted';
      const exemplar=slide.elements.find(e=>e.type==='text'&&e.design?.fill===tone);
      if(exemplar&&updated.design?.fill!==tone)updates.set(status.id,{...updated,fill:exemplar.fill,design:{...updated.design,fill:tone}});
    }else set(context,metric?preserved:[...preserved.split(/\s*·\s*/).filter(part=>!generated.test(part)),'Check value and target'].join(' · '));
    return metric;
  });
  const summary=ledgerSummary(metrics);
  // Earlier saved editions used the literal initial text as layer names.
  const head=slide.elements.find(e=>e.name==='Threshold count')??slide.elements.find(e=>!e.group&&e.design?.text==='title'&&/^\d$/.test(e.name));
  const outcome=slide.elements.find(e=>e.name==='Threshold outcome')??slide.elements.find(e=>!e.group&&['met target','off target','below target'].includes(e.name));
  set(head,summary.count);
  set(outcome,summary.outcome);
  return updates.size?{...slide,elements:slide.elements.map(e=>updates.get(e.id)??e)}:slide;
}
