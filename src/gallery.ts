import { mount } from 'svelte';
import './ui-styles';
import './components/ui/density.css';
import DesignGallery from './components/DesignGallery.svelte';

mount(DesignGallery, { target: document.getElementById('app')! });
