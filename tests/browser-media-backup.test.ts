import test from 'node:test';
import assert from 'node:assert/strict';
import {blankSlide,element,newDeck} from '../src/core/model';
import {draftRecord} from '../src/core/drafts';
import {decodeBrowserRecord,persistMedia,prepareBrowserRecord,readAsset} from '../src/core/browser-media-store';

const blobError=new DOMException('Error preparing Blob/File data to be stored in object store','UnknownError');
const quota=new DOMException('No space left','QuotaExceededError');

// Exercise the request error before the enclosing transaction aborts. Stage
// writes until completion so an aborted write cannot seed its own retry.
function mediaStore(failures:DOMException[]=[]){
 const stores:Record<string,Map<string,any>>={assets:new Map(),backups:new Map(),control:new Map()};
 const attempts:string[]=[];
 const database:any={close(){},transaction(){
  const staged:(()=>void)[]=[];
  let aborted=false;
  const tx:any={
   abort(){aborted=true;queueMicrotask(()=>tx.onabort());},
   objectStore(name:string){
    const store=stores[name];
    const read=(result:unknown)=>{
     const request:any={result};
     queueMicrotask(()=>{
      request.onsuccess();
      queueMicrotask(()=>{if(!aborted){for(const write of staged)write();tx.oncomplete?.();}});
     });
     return request;
    };
    return {
     get:(key:string)=>read(store.get(key)),getKey:(key:string)=>read(store.get(key)?.id),
     put(value:any){staged.push(()=>store.set(value.id,value));},
     add(value:any){
      const error=store.has(value.id)?new DOMException('Occupied','ConstraintError'):failures.shift();
      const request:any={error};attempts.push(value.blob instanceof Blob?'blob':'bytes');
      if(error)queueMicrotask(()=>{request.onerror?.();tx.error=error;tx.abort();});
      else staged.push(()=>store.set(value.id,value));
      return request;
     }
    };
   },
  };
  return tx;
 }};
 const original=globalThis.indexedDB;
 globalThis.indexedDB={open(){
  const request:any={result:database};queueMicrotask(()=>request.onsuccess());return request;
 }} as unknown as IDBFactory;
 return {stores,attempts,close(){database.onversionchange?.();globalThis.indexedDB=original;}};
}

const slide=blankSlide();
slide.elements=[element('image',{src:'data:image/png;base64,'+'A'.repeat(6000)})];
const record=draftRecord(newDeck('Recovery',[slide]),0);

for(const bytes of [false,true])test(bytes?'a rejected Blob retries once with verified bytes and restores the full draft':'normal writes keep a single readable Blob backup',async()=>{
 const db=mediaStore(bytes?[blobError]:[]);
 try{
  const {media,record:packed}=await prepareBrowserRecord(record),[[id]]=media;
  await persistMedia(media);await persistMedia(media);
  assert.deepEqual(db.attempts,bytes?['blob','bytes']:['blob']);
  const {assets,backups,control}=db.stores,backup=backups.get('media:'+id);
  assert.equal(assets.size,1);assert.equal(backups.size,1);assert.equal(control.size,2);
  if(bytes)assert.ok(backup.bytes instanceof ArrayBuffer);
  else assert.ok(backup.blob instanceof Blob);
  assert.equal(control.get('backup:'+id).bytes,bytes?backup.bytes.byteLength:backup.blob.size);
  assets.clear();
  assert.deepEqual(await decodeBrowserRecord(packed),record);
  backups.set('media:'+id,{compression:'none',bytes:new TextEncoder().encode(JSON.stringify('wrong')).buffer});
  await assert.rejects(readAsset(id),/damaged/);
 }finally{db.close();}
});

test('quota, unrelated storage failures and failed retries propagate without partial commits',async()=>{
 for(const failures of [[quota],[new DOMException('Store failure','UnknownError')],[blobError,quota]]){
  const db=mediaStore([...failures]);
  try{
   const {media}=await prepareBrowserRecord(record);
   await assert.rejects(persistMedia(media),error=>error===failures.at(-1));
   assert.equal(db.attempts.length,failures.length);
   for(const store of Object.values(db.stores))assert.equal(store.size,0);
  }finally{db.close();}
 }
});

test('a conflicting media row is never replaced or paired with a new snapshot',async()=>{
 const db=mediaStore();
 try{
  const {media}=await prepareBrowserRecord(record),[[id]]=media;
  db.stores.assets.set(id,{id,data:'conflicting'});
  await assert.rejects(persistMedia(media),/damaged/);
  assert.equal(db.stores.assets.get(id).data,'conflicting');
  assert.equal(db.stores.backups.size,0);assert.equal(db.stores.control.size,0);
 }finally{db.close();}
});

test('a worker that cannot read Blob streams can create and restore a verified byte snapshot',async()=>{
 const db=mediaStore(),stream=Blob.prototype.stream;
 try{
  Blob.prototype.stream=()=>{throw new DOMException('The I/O read operation failed.','NotReadableError');};
  const {media,record:packed}=await prepareBrowserRecord(record);
  await persistMedia(media);
  assert.deepEqual(db.attempts,['bytes']);
  db.stores.assets.clear();
  assert.deepEqual(await decodeBrowserRecord(packed),record);
 }finally{Blob.prototype.stream=stream;db.close();}
});
