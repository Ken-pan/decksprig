import type {Chart} from './chart-schema';
import {formatChartValue} from './chart-format';

export function reportCoverMeasure(chart:Chart){
 const series=chart.series[0], index=series.values.length-1;
 return [
  formatChartValue(chart,series.values[index]),
  series.name,
  index>0?`${chart.labels[index-1]}: ${formatChartValue(chart,series.values[index-1])} · ${chart.labels[index]}: ${formatChartValue(chart,series.values[index])}`:chart.labels[index],
 ];
}
export function templateChartCaption(c:Chart,kind:string):string{
 if(kind==='trend')return (c.forecastFrom!==undefined?`Solid: actual · Dashed: forecast from ${c.labels[c.forecastFrom]}`:'Actual series')+(c.source?' · '+c.source:'');
 if(kind==='composition'){const series=c.series[c.pieSeries??0];return `Whole: ${series.name} · Total ${c.prefix}${series.values.reduce((a,b)=>a+b,0)}${c.suffix}`+(c.source?' · '+c.source:'');}
 return c.source;
}
