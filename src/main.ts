import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'

// Rings show where the keyboard is, and only for somebody using it to get about.
const keys = (on: boolean) => document.documentElement.classList.toggle('keys', on)
addEventListener('keydown', e => { if (e.key === 'Tab') keys(true) }, true)
addEventListener('pointerdown', () => keys(false), true)

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
