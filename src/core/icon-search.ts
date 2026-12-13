import {resourceMatcher} from './resources';

export function iconStyle(prefix: string, name: string) {
  if (/duotone/.test(name)) return 'duotone';
  if (/fill(ed)?$|solid$/.test(name) || (prefix === 'material-symbols' && !name.includes('outline'))) return 'solid';
  return 'outline';
}

type Library = {icons: Record<string, unknown>; aliases?: Record<string, unknown>};
type Entry = {id: string; name: string; style: string};
const byLibrary = new WeakMap<Library, {prefix: string; index: Entry[]}>();
const compare = (a: Entry, b: Entry) => a.name.length - b.name.length || a.id.localeCompare(b.id);

// Icon sets are immutable. Index only loaded sets, including their searchable
// aliases. Keep a single combined order for the all-collections view.
function entries(prefix: string, data: Library) {
  const cached = byLibrary.get(data);
  if (cached?.prefix === prefix) return cached.index;
  const index = [...Object.keys(data.icons), ...Object.keys(data.aliases ?? {})]
      .map(name => ({id: prefix + ':' + name, name, style: iconStyle(prefix, name)})).sort(compare);
  byLibrary.set(data, {prefix, index});
  return index;
}

let combined: {sets: Entry[][]; index: Entry[]} | undefined;
export function searchIcons(sets: {prefix: string; data: Library}[], query: string, style: string) {
  if (!sets.length) return [];
  const lists = sets.map(({prefix, data}) => entries(prefix, data));
  let index = lists[0];
  if (lists.length !== 1) {
    if (!combined || combined.sets.length !== lists.length || lists.some((set, i) => combined!.sets[i] !== set)) {
      combined = {sets: lists, index: lists.flat().sort(compare)};
    }
    index = combined.index;
  }
  const matches = resourceMatcher(query);
  const normalized = query.toLowerCase().replaceAll(' ', '-');
  const exact: string[] = [], starts: string[] = [], rest: string[] = [];
  for (const item of index) {
    if (style && style !== 'all' && item.style !== style) continue;
    if (!normalized) { exact.push(item.id); continue; }
    if (!matches(item.name)) continue;
    if (item.name === normalized) exact.push(item.id);
    else if (item.name.startsWith(normalized)) starts.push(item.id);
    else rest.push(item.id);
  }
  return starts.length || rest.length ? exact.concat(starts, rest) : exact;
}
