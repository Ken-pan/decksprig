import {createHash} from 'node:crypto';
import {renderTaskGuides} from './task-guides.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function enhanceWebsiteSeo(out,origin,{preserveTaskPages=false}={}){
  const pages=[['index.html','/','en'],['zh/index.html','/zh/','zh-Hans'],['guide.html','/guide','en','Decksprig guide | Edit, present, back up & export slides'],['guide.zh-CN.html','/guide.zh-cn','zh-CN','Decksprig 中文指南 | 编辑、演示、备份与导出幻灯片'],['privacy.html','/privacy','en','Decksprig privacy policy'],['licenses.html','/licenses','en','Decksprig licenses & artwork attribution']];
  const localizedPaths = {
    '/': ['/', '/zh/'], '/zh/': ['/', '/zh/'],
    '/guide': ['/guide', '/guide.zh-cn'], '/guide.zh-cn': ['/guide', '/guide.zh-cn'],
  };
  const languageLinks = path => localizedPaths[path] ? [
    ['en', localizedPaths[path][0]], ['zh-Hans', localizedPaths[path][1]], ['x-default', localizedPaths[path][0]],
  ] : [];
  for(const [file,path,lang,titleOverride] of pages){
    let html=await readFile(resolve(out,file),'utf8');
    const title = titleOverride ?? html.match(/<title>([^<]+)<\/title>/i)?.[1];
    if (!title) throw new Error('Missing title: ' + file);
    const isHome = path === '/' || path === '/zh/';
    const description=html.match(/<meta name="description" content="([^"]*)"/i)?.[1] || (path==='/privacy'?'How Decksprig stores documents locally and handles optional connected features.':'Licenses, attribution and reuse terms for Decksprig code, fonts and artwork.');
    const image=origin+'/assets/editor-light.jpg';
    // Share cards need the 1.91:1 artwork; structured data keeps the full editor screenshot.
    let shareImage = image;
    if (isHome) {
      const sharePath = 'assets/showcase/social-' + (lang === 'en' ? 'en' : 'zh') + '.jpg';
      const version = createHash('sha256').update(await readFile(resolve(out, sharePath))).digest('hex').slice(0, 12);
      shareImage = origin + '/' + sharePath + '?v=' + version;
    }
    const shareAlt=lang==='en'?'Decksprig slide editor':'Decksprig 幻灯片编辑器';
    html=html.replace(/<title>[\s\S]*?<\/title>/i,`<title>${escape(title)}</title>`).replace(/<link\b[^>]*(?:rel="canonical"|hreflang="[^"]+")[^>]*>/gi,'').replace(/<script\b[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<meta\b[^>]*(?:name="(?:description|robots|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/gi,'');
    const graph=[{'@type':'WebSite','@id':origin+'/#website',name:'Decksprig',url:origin+'/',publisher:{'@type':'Person',name:'Ken Pan'}},{'@type':path.startsWith('/guide')?'TechArticle':'WebPage','@id':origin+path+'#webpage',url:origin+path,name:title,description,inLanguage:lang,isPartOf:{'@id':origin+'/#website'}}];
    if(isHome)graph[1].mainEntity={'@id':origin+'/#app'};
    if(path==='/')graph.push({'@type':'WebApplication','@id':origin+'/#app',name:'Decksprig',url:origin+'/',description,applicationCategory:'ProductivityApplication',operatingSystem:'Web browser',screenshot:image,mainEntityOfPage:{'@id':origin+'/#webpage'},author:{'@type':'Person',name:'Ken Pan'}});
    if(path!=='/')graph.push({'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Decksprig',item:origin+'/'},{'@type':'ListItem',position:2,name:title,item:origin+path}]});
    let tags=`<link rel="canonical" href="${origin+path}"><meta name="description" content="${description}"><meta name="robots" content="index, follow, max-image-preview:large">`;
    for(const [name,value]of Object.entries({'og:type':path.startsWith('/guide')?'article':'website','og:site_name':'Decksprig','og:title':title,'og:description':description,'og:url':origin+path,'og:image':shareImage,'og:image:alt':shareAlt,'og:locale':lang==='en'?'en_US':'zh_CN'}))tags+=`<meta property="${name}" content="${escape(value)}">`;
    for(const [name,value]of Object.entries({'twitter:card':'summary_large_image','twitter:title':title,'twitter:description':description,'twitter:image':shareImage,'twitter:image:alt':shareAlt}))tags+=`<meta name="${name}" content="${escape(value)}">`;
    for (const [language, localizedPath] of languageLinks(path)) {
      tags += `<link rel="alternate" hreflang="${language}" href="${origin + localizedPath}">`;
    }
    tags+=`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':graph}).replace(/</g,'\\u003c')}</script>`;
    await writeFile(resolve(out,file),html.replace('</head>',tags+'</head>'));
  }
  for(const file of ['demo.html','presentation.html']){let html=await readFile(resolve(out,file),'utf8');if(!html.includes('name="robots"'))html=html.includes('</head>')?html.replace('</head>','<meta name="robots" content="noindex, follow"></head>'):html.replace(/(<html\b[^>]*>)/i,'$1<meta name="robots" content="noindex, follow">');await writeFile(resolve(out,file),html);}
  if (!preserveTaskPages) {
    const entries = pages.map(([,path]) => {
      const alternates = languageLinks(path).map(([lang, localizedPath]) => (
        `<xhtml:link rel="alternate" hreflang="${lang}" href="${origin + localizedPath}"/>`
      )).join('');
      return `<url><loc>${origin + path}</loc>${alternates}</url>`;
    });
    await writeFile(resolve(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${entries.join('')}</urlset>\n`);
  }
  const taskPages=preserveTaskPages?['guides/build-a-slide-deck/index.html','zh/guides/build-a-slide-deck/index.html']:await renderTaskGuides(out);
  const screenVersions={};
  for(const theme of ['light','dark'])screenVersions[theme]=createHash('sha256').update(await readFile(resolve(out,`assets/editor-${theme}.jpg`))).digest('hex').slice(0,12);
  // Screenshot bytes and their public metadata share a fresh URL after an update.
  for(const file of [...pages.map(([file])=>file),...taskPages]){
    const html=await readFile(resolve(out,file),'utf8');
    await writeFile(resolve(out,file),html.replace(/(assets\/editor-(light|dark)\.jpg)(?:\?v=[\w-]+)?/g,(_match,path,theme)=>`${path}?v=${screenVersions[theme]}`));
  }
  console.log('Website SEO: reciprocal homepages and guides; editor previews excluded from sitemap.');
}
