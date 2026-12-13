type Row = readonly [key:string, label:string];
export type ShortcutSections = readonly (readonly [title:string, rows:readonly Row[]])[];

const synonyms:Record<string,string[]> = {
  复制:['copy','duplicate'],粘贴:['paste'],剪切:['cut'],撤销:['undo'],重做:['redo'],删除:['delete'],
  图层:['layer','stack'],组合:['group'],锁定:['lock'],对齐:['align'],分布:['distribute'],隐藏:['hide'],
  透明度:['opacity'],旋转:['rotate'],翻转:['flip'],裁剪:['crop'],缩放:['zoom','fit'],平移:['pan'],
  表格:['table'],幻灯片:['slide'],图片:['image','photo'],文字:['text','font'],字体:['font'],样式:['style'],
  放映:['present'],导出:['export'],导入:['import'],保存:['save'],拖拽:['drag'],拖动:['drag'],备注:['notes'],
};
function normalize(value:string){
  return value.toLowerCase().replaceAll('⌘',' cmd ').replaceAll('⇧',' shift ').replaceAll('⌥',' option ')
    .replace(/\b(command|control|ctrl)\b/g,'cmd').replace(/\balt\b/g,'option').replaceAll('−','-').trim();
}

export function searchShortcuts(sections:ShortcutSections,query:string){
  const terms=normalize(query).split(/[\s+]+/).filter(Boolean);
  if(query.trim().endsWith('+'))terms.push('+');
  return sections.flatMap(([title,rows])=>{
    const matches=rows.filter(([keys,label])=>{
      const text=(title+' '+label).toLowerCase();
      const tokens=normalize(keys).split(/[\s/+]+/);
      return terms.every(term=>{
        if(term==='+')return keys.includes('⌘+')||keys.includes('+ /');
        if(term==='/'&&keys.includes('⌘/'))return true;
        if(/^[1-9]$/.test(term)&&keys.includes('1–9'))return true;
        if(term.length===1||['cmd','shift','option'].includes(term))return tokens.includes(term);
        return (synonyms[term]??[term]).some(word=>text.includes(word)||tokens.includes(word));
      });
    });
    return matches.length?[[title,matches] as const]:[];
  });
}
