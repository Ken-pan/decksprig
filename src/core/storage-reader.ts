import {BackgroundDocumentSaver} from './background-document-save';
import {restoreStorageRead} from './storage-read-packet';
const reader=new BackgroundDocumentSaver(()=>new Worker(new URL('./storage-read.worker.ts',import.meta.url),{type:'module'}),0,'Could not finish reading browser storage. Your stored documents are retained. Retry opening.');
import {readStorageDirect} from './storage-read-direct';
export async function readStorageInBackground(kind:string,input:any):Promise<any>{
 const result=await reader.save<any>(kind,input,()=>readStorageDirect(kind,input));
 // A single retry uses the same decoder, including digest and schema checks.
 if(kind==='draft'&&result?.retryDraftRead===true)return readStorageDirect(kind,input);
 return restoreStorageRead(result);
}
