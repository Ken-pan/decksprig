import type {TemplatePage} from './template-blueprints';
import type {TemplateOptions} from './template-contracts';
import type {TemplateCollection} from './template-collections';
import type {TemplatePainter} from './template-compositions';
import type {ColorRole} from './design-system-schema';
import {uid,type SlideElement} from './model';
import {STORY_OPENER_SUMMARIES,STORY_PROBLEMS} from './template-story-samples';
import {templatePageGrid} from './template-grid-metrics';

type Frame={x:number;y:number;w:number;h:number};

/** Opening spreads for the full sample stories. The task library still offers
 * the modular agenda and summary layouts for authored content and longer lists. */
export function composeStoryOpener(
  c:TemplateCollection,p:TemplatePage,id:'agenda'|'summary'|'problem',d:TemplatePainter,o:TemplateOptions,
){
  const {s,text,shape,rule,photo}=d;
  const grid=templatePageGrid(c.id,id);
  const frame=(start:number,span:number,y:number,h:number):Frame=>({...grid.span(start,span),y,h});
  const inset=(box:Frame,padding:number):Frame=>({...box,x:box.x+padding,w:box.w-2*padding});
  const flow=(name:string,box:Frame,objects:SlideElement[],gap=16)=>{
    const group=uid('flow');
    (s.groups??=[]).push({id:group,name});
    for(const object of objects){
      object.group=group;
      object.layoutItem={widthMode:'fill',heightMode:'fixed',basisFontSize:object.fontSize};
    }
    (s.autoLayouts??=[]).push({
      ...box,id:group,name,direction:'vertical',columns:1,gap,
      padding:{top:0,right:0,bottom:0,left:0},align:'start',justify:'start',
      textFitHeight:box.h,widthMode:'fixed',heightMode:'hug',order:objects.map(object=>object.id),
    });
  };
  const copy=(value:string,box:Frame,size:number,role:'heading'|'body'|'caption',color:ColorRole,weight?:number)=>
    text(value,box.x,box.y,box.w,Math.ceil(size*1.3),role,size,color,
      {textSizing:'auto-height',...(weight===undefined?{}:{fontWeight:weight})});
  const heading=(box:Frame,size:number,ink:ColorRole='ink')=>{
    const title=copy(p.heading,box,size,'heading',ink);
    title.name='Story heading';
    const description=p.body?[copy(p.body,box,27,'body',ink==='onDark'?'onDark':'muted')]:[];
    flow('Opening heading',box,[title,...description],16);
  };
  const chapters=p.fields??[];
  const summaries=o.items??STORY_OPENER_SUMMARIES[c.id];
  const chapter=(index:number,box:Frame,size:number,detailSize:number)=>{
    const [label,detail]=chapters[index];
    flow(`Chapter copy ${index+1}`,box,[
      copy(label,box,size,'heading','ink'),copy(detail,box,detailSize,'body','muted'),
    ],12);
  };
  const point=(index:number,box:Frame,size:number,color:ColorRole='ink',labelColor:ColorRole='accent')=>{
    const [label,detail]=summaries[index];
    flow(`Point copy ${index+1}`,box,[
      copy(label.toUpperCase(),box,21,'caption',labelColor,600),
      copy(detail,box,size,'heading',color),
    ]);
  };
  const marker=(index:number,box:Frame,size:number,ink:ColorRole='accent',serif=false)=>
    flow(`Section number ${index+1}`,box,[copy(String(index+1).padStart(2,'0'),box,size,serif?'heading':'caption',ink)],0);
  const panel=(box:Frame,color:ColorRole,name:string)=>shape(box.x,box.y,box.w,box.h,color,{name});
  const divider=(box:Frame,color:ColorRole='line')=>rule(box.x,box.y,box.w,color);
  const agenda=id==='agenda';

  if(id==='problem'){
    const sample=STORY_PROBLEMS[c.id],lead=o.body??sample.lead;
    const items=o.items??sample.items;
    const sequence=(index:number,box:Frame,size:number,ink:ColorRole='ink')=>{
      const [name,detail]=items[index];
      flow(`Story problem stage ${index+1}`,box,[
        copy(name,box,size,'heading',ink),copy(detail,box,29,'body',ink==='onDark'?'onDark':'muted'),
      ],12);
    };
    const statement=(box:Frame,size:number,color:ColorRole='ink')=>flow('Story problem finding',box,[copy(lead,box,size,'heading',color)],0);
    const intro=frame(0,12,137,169);
    // Keep the example statement independent of the title and native editable.
    flow('Opening heading',intro,[copy(p.heading,intro,72,'heading','ink')],0);
    if(c.id==='portfolio'){
      const left=frame(0,10,309,167);
      statement(left,82);
      items.forEach((_,i)=>{
        const area=frame(i*4,4,561,148);
        divider({...area,y:534},'accent');sequence(i,area,37);
      });
    }else if(c.id==='review'){
      panel(frame(0,12,322,127),'surface','Observed friction');
      statement(inset(frame(0,12,351,83),29),56);
      items.forEach((_,i)=>sequence(i,frame(i*4,4,512,174),39));
    }else if(c.id==='proposal'){
      const context=frame(7,5,316,382);
      panel(context,'surface','Arrival design response');
      statement(frame(0,6,329,262),75);
      items.forEach((_,i)=>sequence(i,inset({...context,y:context.y+25+i*116,h:105},27),35));
    }else if(c.id==='pitch'){
      panel(frame(0,6,304,385),'surface','Operational friction');
      statement(inset(frame(0,6,359,282),36),83);
      items.forEach((_,i)=>{
        const area=frame(7,5,312+i*139,119);
        sequence(i,area,37);
      });
    }else if(c.id==='report'){
      const leadArea=frame(0,4,314,270);
      statement(leadArea,66);
      items.forEach(([name,detail],i)=>{
        const y=317+i*120,nameBox=frame(4,2,y+20,86),detailBox=frame(6,6,y+22,92);
        divider(frame(4,8,y,1));
        flow(`Reporting field ${i+1}`,nameBox,[copy(name,nameBox,34,'heading','accent')],0);
        flow(`Reporting evidence ${i+1}`,detailBox,[copy(detail,detailBox,34,'body','ink')],0);
      });
    }else{
      statement(frame(0,10,320,204),88);
      items.forEach((_,i)=>sequence(i,frame(i*4,4,580,140),34));
    }
    s.template={prototype:id,variant:'story-problem',density:'presentation',collection:c.id};
    s.transition={effect:'fade',duration:320,easing:'linear'};
    s.notes=`${p.purpose}. Replace the example with observed evidence from your project.`;
    return;
  }

  if(c.id==='portfolio'){
    if(agenda){
      heading(frame(0,5,145,238),96);
      const art=frame(0,5,414,268);
      panel(art,'surface','Review workspace preview');
      const header=inset({...art,y:445,h:68},27);
      flow('Workspace preview title',header,[copy('Project workspace',header,38,'heading','ink')],0);
      divider(inset({...art,y:537,h:1},27));
      const row=inset({...art,y:564,h:88},27);
      flow('Workspace preview task',row,[copy('Design review',row,34,'heading','ink'),copy('Active task · Owner: Maya',row,24,'body','muted')],10);
      chapters.forEach((_,i)=>{
        const y=152+i*182;
        divider(frame(6,6,y,1));
        marker(i,frame(6,1,y+31,46),24);
        chapter(i,frame(7,5,y+21,148),44,29);
      });
    }else{
      heading(frame(0,12,138,162),77);
      panel(frame(0,6,339,347),'surface','Impact backdrop');
      point(0,inset(frame(0,6,384,260),40),68);
      [1,2].forEach((i)=>{
        const y=347+(i-1)*178;
        divider(frame(7,5,y,1));
        point(i,frame(7,5,y+23,142),38);
      });
    }
  }else if(c.id==='review'){
    if(agenda){
      heading(frame(0,12,146,176),91);
      panel(frame(0,12,367,303),'surface','Review sequence');
      chapters.forEach((_,i)=>{
        const area=inset(frame(i*4,4,403,61),29);
        marker(i,area,29);
        chapter(i,{...area,y:484,h:154},46,30);
      });
    }else{
      const field=frame(0,6,0,810);
      panel({...field,x:0,w:field.x+field.w+30},'dark','Finding backdrop');
      heading(frame(0,6,138,240),78,'onDark');
      point(0,frame(0,5,441,235),48,'onDark','onDark');
      point(1,frame(7,5,160,238),47);
      divider(frame(7,5,423,1));
      point(2,frame(7,5,462,240),50);
    }
  }else if(c.id==='minimal'){
    if(agenda){
      heading(frame(0,12,146,150),77);
      // Oversized parallel words provide the rhythm in a monochrome spread.
      chapters.forEach((_,i)=>chapter(i,frame(i*4,4,382,270),84,32));
    }else{
      heading(frame(0,12,143,114),57);
      point(0,frame(0,12,291,228),98,'ink','muted');
      [1,2].forEach((i)=>point(i,frame((i-1)*6,6,566,156),35,'ink','muted'));
    }
  }else if(c.id==='proposal'){
    if(agenda){
      heading(frame(0,7,140,204),95);
      const art=frame(8,4,138,545);
      photo(art.x,art.y,art.w,art.h,'monograph-gallery-entry').imagePosition={x:.43,y:.5};
      chapters.forEach((_,i)=>{
        const y=363+i*110;
        divider(frame(0,7,y,1));
        marker(i,frame(0,1,y+11,82),48,'accent',true);
        chapter(i,frame(1,6,y+10,88),39,26);
      });
    }else{
      s.background=c.system.colors.dark;
      s.backgroundStyle='dark';
      for(const number of s.elements.filter(e=>e.pageElement)){
        number.fill=c.system.colors.onDark;
        if(number.design)number.design.fill='onDark';
      }
      // The heading sits on a paper-colored band above the rationale.
      panel({x:0,y:0,w:1440,h:331},'surface','Proposal heading band');
      heading(frame(0,12,144,174),94);
      [0,1,2].forEach(i=>{
        const area=inset(frame(i*4,4,405,250),32);
        point(i,area,52,'onDark','onDark');
      });
    }
  }else if(c.id==='pitch'){
    if(agenda){
      heading(frame(0,12,143,174),95);
      divider(frame(0,12,354,1),'line');
      chapters.forEach((_,i)=>{
        marker(i,frame(i*4,4,380,104),82);
        chapter(i,frame(i*4,4,510,182),53,31);
      });
    }else{
      panel(frame(7,5,132,557),'accent','Pilot ask backdrop');
      heading(frame(0,6,140,195),81);
      point(0,frame(0,6,370,142),36);
      point(1,frame(0,6,535,168),36);
      point(2,inset(frame(7,5,251,381),31),74,'dark','dark');
    }
  }else{
    if(agenda){
      heading(frame(0,12,138,169),87);
      for(const [title,start,span] of [['SECTION',2,4],['COVERAGE',6,6]] as const){
        const area=frame(start,span,331,44);
        flow(title==='SECTION'?'Section column':'Coverage column',area,[copy(title,area,22,'caption','accent',600)],0);
      }
      chapters.forEach(([name,detail],i)=>{
        const y=382+i*104;
        divider(frame(0,12,y,1));
        marker(i,frame(0,2,y+28,53),26);
        const chapterBox=frame(2,4,y+22,75),coverage=frame(6,6,y+28,73);
        flow(`Report section ${i+1}`,chapterBox,[copy(name,chapterBox,43,'heading','ink')],0);
        flow(`Report coverage ${i+1}`,coverage,[copy(detail,coverage,31,'body','ink')],0);
      });
      divider(frame(0,12,694,1));
    }else{
      heading(frame(0,12,141,176),85);
      panel(frame(0,5,332,352),'surface','Result backdrop');
      const result=inset(frame(0,5,368,286),32);
      const [label,detail]=summaries[0];
      const [measure,...context]=detail.split('\n');
      if(context.length&&/^[+−-]?\d+(?:[.,]\d+)?\s*[%‰]?$/.test(measure.trim())){
        flow('Reported result',result,[
          copy(label.toUpperCase(),result,21,'caption','accent',600),
          copy(measure,result,112,'heading','accent'),
          copy(context.join('\n'),result,31,'body','ink'),
        ],26);
      }else{
        point(0,result,57);
      }
      [1,2].forEach(i=>{
        const y=344+(i-1)*176;
        divider(frame(6,6,y,1));
        point(i,frame(6,6,y+25,143),40);
      });
      const source=o.source??(o.items?'':'Illustrative pilot data · matched tasks across Q3 and Q4');
      if(source){
        const area=frame(0,12,700,32);
        flow('Results source',area,[copy(source,area,21,'caption','muted')],0);
      }
    }
  }

  s.template={prototype:id,variant:'story-opener',density:'presentation',collection:c.id};
  s.transition={effect:'fade',duration:320,easing:'linear'};
  s.notes=agenda?p.purpose:`${p.purpose}. The example is illustrative. Replace it with your own findings and evidence.`;
}
