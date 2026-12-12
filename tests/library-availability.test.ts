import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,mkdtemp,readFile,rm,unlink,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {blankSlide,element,newDeck} from '../src/core/model';
import {isStoredDocument,prepareStoredDocument} from '../src/core/document-storage';

test('desktop summaries count omitted files without inspecting media and delivery reports safe asset errors',async()=>{
  const root=await mkdtemp(join(tmpdir(),'library-availability-'));
  const decks=join(root,'decks'),assets=join(root,'storage-v1','assets');
  const path=(id:string)=>join(decks,id+'.json');
  await mkdir(decks);await mkdir(assets,{recursive:true});
  const reservation=createServer();
  reservation.listen(0,'127.0.0.1');await once(reservation,'listening');
  const address=reservation.address();assert(address&&typeof address!=='string');
  const port=address.port;await new Promise<void>(done=>reservation.close(()=>done()));
  const base=`http://127.0.0.1:${port}/api/decks`;
  const child=spawn(process.execPath,['--import',import.meta.resolve('tsx'),resolve('server/index.ts')],{
    cwd:root,env:{PATH:process.env.PATH,HOME:root,NODE_ENV:'production',PORT:String(port),DECK_STUDIO_DATA:root},
    stdio:['ignore','pipe','pipe'],
  });
  const stopped=once(child,'exit');
  try{
    await new Promise<void>((ok,no)=>{
      const timer=setTimeout(()=>no(new Error('Isolated library server did not start')),10000);
      child.stdout.on('data',data=>{if(data.toString().includes(`127.0.0.1:${port}`)){clearTimeout(timer);ok();}});
      child.once('exit',()=>{clearTimeout(timer);no(new Error('Isolated library server stopped'));});
    });
    const header='Decksprig-Unavailable-Documents';
    async function summary(skipped:number,ids:string[]){
      const response=await fetch(base+'?view=summary');
      assert.equal(response.status,200);
      assert.equal(response.headers.get(header),String(skipped));
      const entries=await response.json();
      assert(Array.isArray(entries));
      assert.deepEqual(entries.map(item=>item.id).sort(),ids);
      assert(entries.every(item=>!('firstSlide' in item)));
      assert(!JSON.stringify(entries).includes('private-fixture'));
    }
    await summary(0,[]);
    const broken='{ "title": "private-fixture"';
    await writeFile(path('incomplete'),broken);
    await writeFile(path('invalid'),JSON.stringify({schema:'deck-studio/1',title:'private-fixture'}));
    await summary(2,[]);
    const good={...newDeck('Healthy',[blankSlide()]),id:'healthy'};
    await writeFile(path(good.id),JSON.stringify(good));
    const slide=blankSlide();
    slide.elements=[element('image',{src:'data:image/png;base64,'+'AQID'.repeat(512)})];
    const {record,media}=await prepareStoredDocument({...newDeck('Stored',[slide]),id:'stored'});
    assert(isStoredDocument(record));
    await writeFile(path(record.id),JSON.stringify(record));
    const [digest,image]=[...media][0],file=join(assets,digest+'.json');
    const urls=['/stored','/stored/preview?revision=0'];
    const blocked=async(status:number,error:string)=>{
      for(const path of urls){
        const response=await fetch(base+path);
        assert.equal(response.status,status);
        assert.deepEqual(await response.json(),{error});
      }
    };
    await Promise.all([
      summary(2,['healthy','stored']),
      fetch(base).then(async response=>{
        assert.equal(response.headers.get(header),null);
        assert.deepEqual((await response.json()).map((d:{id:string})=>d.id),['healthy']);
      })
    ]);
    await blocked(404,'This document is missing media. Restore it from a backup and try again.');
    for(const data of [JSON.stringify(image+'changed'),'{private-fixture']){
      await writeFile(file,data);
      await blocked(400,'This document contains damaged media. Restore it from a backup and try again.');
    }
    await writeFile(file,JSON.stringify(image));
    for(const path of urls){
      const restored=await fetch(base+path);assert.equal(restored.status,200);
      assert.equal((await restored.json()).id,'stored');
    }
    assert.equal(await readFile(path('incomplete'),'utf8'),broken);
    await unlink(path('incomplete'));await unlink(path('invalid'));await unlink(path('stored'));
    await summary(0,['healthy']);
    await blocked(404,'File not found.');
    assert.deepEqual(await (await fetch(base+'/healthy')).json(),good);
  }finally{
    if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
    await stopped;
    await rm(root,{recursive:true,force:true});
  }
});
