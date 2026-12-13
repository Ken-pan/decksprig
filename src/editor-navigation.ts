// Navigation and document commands are only needed when a deck is open.
import './desktop-workspace.css';
export {default as SlideRail} from './SlideRail.svelte';
export {
  LayoutTemplate, Pencil, Copy, Upload, ExternalLink, Globe,
  Undo2, Redo2, History, Bell, PaintBucket
} from '@lucide/svelte';
export {DocumentStylesIcon} from './components/icons/workspace-icons';
export {handleDocumentKey} from './editor-keyboard';
