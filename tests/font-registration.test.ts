import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadLibraryTypography} from '../src/core/font-loading';
import {element} from '../src/core/model';

test('sizing waits for the requested family to register after its stylesheet loads',async()=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'document');
  const faces=new Set([{family:'A different family'}]);
  const samples:number[]=[];
  const fonts=Object.assign(faces,{load:async()=>{samples.push(faces.size);return [...faces];}});
  let links=0;
  const doc={fonts,createElement:()=>({}),head:{append(link:{onload:()=>void}){
    links++;
    link.onload();
    setTimeout(()=>faces.add({family:'"Work Sans"'}),0);
  }}};
  Object.defineProperty(globalThis,'document',{configurable:true,value:doc});
  try{
    await loadLibraryTypography([{elements:[400,500].map(fontWeight=>element('text',{text:'Title',fontWeight,fontFamily:'Work Sans'}))}]);
    assert.equal(links,1);
    assert.deepEqual(samples,[2,2]);
  }finally{
    if(old)Object.defineProperty(globalThis,'document',old);
    else Reflect.deleteProperty(globalThis,'document');
  }
});
