import { mount } from 'svelte';
import App from './App.svelte';
import {isBrowserEdition,installBrowserTransport} from './core/runtime';
import './ui-styles';
const touchMedia=matchMedia('(any-pointer:coarse)');
const loadTouchStyles=()=>{if(touchMedia.matches)void import('./touch.css');};
loadTouchStyles();touchMedia.addEventListener('change',loadTouchStyles);
const open=()=>mount(App, {target:document.getElementById('app')!});
if(isBrowserEdition)void installBrowserTransport().then(open);else open();
