import {isBrowserEdition} from './runtime';
import {jsonRequest} from './client-json';
import type {Deck} from './model';
import {adoptDeckRevision} from './document-revision';
import {workspaceOpenError} from './ui-copy';

/** A preview reads one explicit document. It must not start editor navigation,
 * load recovery drafts, flush the active deck or change the saved position. */
export async function inspectLibraryDocument(id:string,signal:AbortSignal) {
  const value=await jsonRequest<Deck>('/api/decks/'+id,'GET',undefined,fetch,{signal,documentRevision:true});
  signal.throwIfAborted();
  if(!value||value.id!==id)throw new Error('This document has changed. Refresh the document library.');
  return adoptDeckRevision(value);
}

export function libraryReadFailure(error:unknown) {
  const status=(error as {status?:number}|null)?.status;
  const reason=workspaceOpenError(error);
  if(status===404 && !reason.includes('missing media'))return 'This document or one of its files is unavailable. Refresh the library or try again.';
  if(status===409)return 'This document changed. Refresh the library to see the latest version.';
  if(error instanceof SyntaxError||reason.startsWith('This document contains invalid')||/JSON|ENOENT|^Invalid document/i.test(reason))
    return 'The document could not be read. Check the file or restore a backup.';
  if(error instanceof TypeError||status && status>=500)return 'Could not reach the document. Check the connection and try again.';
  return reason;
}

// A failed media read can end the desktop stream after its 200 headers were
// sent. Only on that path, ask for the ordinary error response. Never install
// this second response as the active document or decode another copy on success.
export async function explainLibraryOpenFailure(id:string,error:unknown,transport:typeof fetch=fetch) {
  if(!isBrowserEdition){
    if(error instanceof TypeError || error instanceof Error && error.message.includes('document transfer is incomplete')){
      try{
        const response=await transport('/api/decks/'+id,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(3500)});
        if(!response.ok){
          const data=await response.json();
          if(typeof data.error==='string')return libraryReadFailure(Object.assign(new Error(data.error),{status:response.status}));
        } else await response.body?.cancel();
      }catch{ /* Keep the original failure if ordinary delivery is unavailable. */ }
    }
  }
  return libraryReadFailure(error);
}
