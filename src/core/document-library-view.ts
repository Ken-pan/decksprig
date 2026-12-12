import type { Deck, Slide } from './model';

export type LibraryDocument = Pick<Deck, 'id' | 'title' | 'width' | 'height' | 'updatedAt'> & {
  count: number;
  revision?: number;
  firstSlide?: Slide;
};
export type LibrarySort = 'recent' | 'oldest' | 'title';

// A closed library only needs its summaries. Embedded preview media should not
// keep documents alive between visits; opening the library fetches fresh pages.
export function releaseLibraryPreviews(documents: LibraryDocument[]): LibraryDocument[] {
  if (!documents.some(document => document.firstSlide)) return documents;
  return documents.map(({firstSlide: _preview, ...summary}) => summary);
}

const normalizedTitle=(value:string)=>value.trim().normalize('NFC').toLocaleLowerCase();

export function repeatedLibraryTitles(documents:readonly LibraryDocument[]) {
  const seen=new Set<string>(), repeated=new Set<string>();
  for(const item of documents){
    const key=normalizedTitle(item.title);
    if(seen.has(key))repeated.add(key);
    seen.add(key);
  }
  return (item:LibraryDocument)=>repeated.has(normalizedTitle(item.title));
}

const titles = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export function libraryDocuments(documents: readonly LibraryDocument[], query: string, sort: LibrarySort): LibraryDocument[] {
  const needle = normalizedTitle(query);
  return documents.filter(document => normalizedTitle(document.title).includes(needle)).sort((a, b) => {
    if (sort === 'title') return titles.compare(a.title, b.title) || a.id.localeCompare(b.id);
    const order = a.updatedAt.localeCompare(b.updatedAt);
    return (sort === 'oldest' ? order : -order) || titles.compare(a.title, b.title) || a.id.localeCompare(b.id);
  });
}

const day=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric'});
const withTime=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
export function libraryDate(value:string, detailed=false) {
  const date=new Date(value);
  return Number.isFinite(date.getTime()) ? (detailed?withTime:day).format(date) : 'Date unavailable';
}
