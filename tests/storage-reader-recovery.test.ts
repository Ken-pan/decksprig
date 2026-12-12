import test from 'node:test';
import assert from 'node:assert/strict';
import {readStorageInBackground} from '../src/core/storage-reader';

// Exercise the actual worker protocol against a controlled storage failure.
// The worker and the direct reader share the same validating entry point.
test('only an unreadable draft in a worker gets one direct retry, and its errors remain visible',async()=>{
 const scope=globalThis as any;
 const old={indexedDB:scope.indexedDB,Worker:scope.Worker,onmessage:scope.onmessage,postMessage:scope.postMessage};
 const unreadable=new DOMException('The I/O read operation failed.','NotReadableError');
 const damaged=new Error('The browser media rollback snapshot is damaged.');
 let worker:any,attempts=0;
 const failures:Error[]=[];
 scope.indexedDB={open(){
  attempts++;
  const request:any={error:failures.shift()??new Error('Unexpected retry')};
  queueMicrotask(()=>request.onerror());
  return request;
 }};
 scope.postMessage=(reply:any)=>{if(reply.type==='result')worker.onmessage({data:reply});};
 scope.Worker=class{
  constructor(){worker=this;queueMicrotask(()=>worker.onmessage({data:{type:'ready'}}));}
  postMessage(data:any){void scope.onmessage({data});}
  terminate(){}
 };
 try{
  await import('../src/core/storage-read.worker');
  failures.push(unreadable,damaged);
  await assert.rejects(readStorageInBackground('draft',{id:'test'}),error=>error===damaged);
  assert.equal(attempts,2);
  failures.push(damaged);
  await assert.rejects(readStorageInBackground('draft',{id:'test'}),/snapshot is damaged/);
  assert.equal(attempts,3);
  failures.push(unreadable,unreadable);
  await assert.rejects(readStorageInBackground('draft',{id:'test'}),error=>error===unreadable);
  assert.equal(attempts,5);
  await assert.rejects(readStorageInBackground('unrecognized',{}),/Unknown storage read/);
  assert.equal(attempts,5);
 }finally{Object.assign(scope,old);}
});
