<script lang="ts">
  // Someone new, or a new photo for someone already there: choose, crop, save.
  import { onDestroy, onMount, tick } from 'svelte'
  import type { World } from '../data'
  import { cleanName } from '../ui/helpers'
  import Crop from './Crop.svelte'
  import { Gate } from './gate.svelte'
  import { say } from './names'
  import { prepare, type Crop as Box } from './photos'
  import Unlock from './Unlock.svelte'
  /** `onoff` gets the name when there is nowhere to save it, so it can still be used for an invite. */
  let { world, who, file, onsaved, onoff, onclose }: { world: World; who?: { name: string; host?: boolean }; file?: File; onsaved: (name: string) => void; onoff?: (name: string) => void; onclose: () => void } = $props()
  // svelte-ignore state_referenced_locally
  const gate = new Gate(world)
  let name = $state(''), pic = $state.raw<{ url: string; blob: Blob; w: number; h: number }>(), crop = $state.raw<Box>(), reading = $state(false), saving = $state(false), error = $state(''), field = $state<HTMLInputElement>(), box = $state<HTMLElement>()
  async function read(f?: File) {
    if (!f) return
    reading = true; error = ''
    try { const p = await prepare(f), blob = new Blob([p.bytes], { type: 'image/jpeg' }); if (pic) URL.revokeObjectURL(pic.url); pic = { url: URL.createObjectURL(blob), blob, w: p.w, h: p.h }; await tick(); box?.scrollIntoView({ block: 'nearest' }) } catch (e) { error = say(e) } finally { reading = false }
  }
  async function send() {
    const called = who?.name ?? cleanName(name)
    saving = true; error = ''
    try { await gate.person({ name: called, host: who?.host }, pic && crop ? (await prepare(pic.blob, crop)).bytes : undefined); onsaved(called) } catch (e) { error = say(e); gate.problem(e) } finally { saving = false }
  }
  async function save() {
    if (saving || reading || gate.busy) return
    if (!who && !cleanName(name)) { error = 'Type a name.'; field?.focus(); return }
    error = ''
    await gate.ready(send)
    if (gate.view === 'off') onoff?.(cleanName(name))
  }
  // The keyboard goes back to the faces when this closes.
  let home: Element | null = null
  onMount(() => { home = box?.closest('.scroll') ?? null; read(file); field?.focus({ preventScroll: true }); box?.scrollIntoView({ block: 'nearest' }) })
  onDestroy(() => {
    if (pic) URL.revokeObjectURL(pic.url)
    tick().then(() => { if (document.activeElement === document.body) (home?.querySelector<HTMLElement>('.faces .on') ?? home?.querySelector<HTMLElement>('.faces button'))?.focus({ preventScroll: true }) })
  })
</script>
{#snippet choose()}<input class="sr" type="file" accept="image/*" disabled={reading || saving} onchange={e => { read(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} />{/snippet}
{#if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={onclose} />{/if}
<div class="person" bind:this={box} hidden={gate.view === 'locked'}>
  {#if pic}{#key pic.url}<Crop src={pic.url} w={pic.w} h={pic.h} bind:crop />{/key}{/if}
  {#if !who}<div class={["name", pic && "alone"]}>{#if !pic}<label class="add" aria-label="Add photo">{#if reading}<i></i>{:else}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.3-2h5.4L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" /><circle cx="12" cy="12.8" r="3.3" /></svg>{/if}{@render choose()}</label>{/if}<input bind:this={field} bind:value={name} aria-label="Their first name" placeholder="First name" maxlength="40" autocomplete="off" enterkeyhint="done" oninput={() => error = ''} onkeydown={e => { if (e.key === 'Enter') { e.preventDefault(); save() } }} /></div>{/if}
  {#if error || gate.error}<p role="alert">{error || gate.error}</p>{:else if gate.view === 'off'}<p role="status">Uploads are not set up yet.</p>{/if}
  <div class="acts">
    {#if !who || pic}<button type="button" class="btn main" disabled={saving || reading || !!gate.busy} onclick={save}>{saving ? 'Saving' : 'Save'}</button>{/if}
    {#if who || pic}<label class="btn plain">{reading ? 'Reading' : pic ? 'Another photo' : 'Choose photo'}{@render choose()}</label>{/if}
    <button type="button" class="btn plain" onclick={onclose}>Cancel</button>
  </div>
</div>
<style>
  .person:not([hidden]) { display: grid; gap: .8rem } .person > :global(.crop) { justify-self: center }
  .name { display: grid; grid-template-columns: 64px 1fr; gap: .7rem; align-items: center } .alone { grid-template-columns: 1fr }
  .add { display: grid; place-items: center; height: 64px; border-radius: 50%; background: var(--soft); cursor: pointer } .add svg { width: 28px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round } .add i { width: 12px; height: 12px; border-radius: 50%; background: var(--ink); animation: wait .7s infinite alternate } @keyframes wait { to { opacity: .2 } }
  .acts { display: flex; flex-wrap: wrap; gap: .5rem } .acts > * { flex: 1 1 8.5rem; min-height: 52px; white-space: nowrap }
  input:not(.sr) { width: 100%; min-height: 52px; padding: 0 1.2rem; border: 0; border-radius: 26px; background: var(--soft); color: var(--ink); font-size: 1.0625rem } ::placeholder { color: var(--muted); opacity: 1 }
  label { position: relative } label:focus-within { outline: 3px solid var(--focus); outline-offset: 2px } p { font-weight: 600 } [role='alert'] { color: var(--signal) }
</style>
