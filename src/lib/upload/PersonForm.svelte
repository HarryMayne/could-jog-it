<script lang="ts" module>
  import type { Gate as Way } from './gate.svelte'
  import type { Crop as Square } from './photos'
  /** Everything in the form when Save was pressed, so that it can come back just as it was. */
  export interface Draft { name: string; who?: { name: string; host?: boolean }; pic?: { blob: Blob; w: number; h: number }; crop?: Square; face?: Uint8Array<ArrayBuffer>; mail?: string; gate: Way; error?: string }
</script>
<script lang="ts">
  // Someone new, or a new photo for someone already there: choose, crop, save.
  import { onDestroy, onMount, tick } from 'svelte'
  import type { World } from '../data'
  import { board, reveal, sameName } from '../people'
  import { cleanName } from '../ui/helpers'
  import Portrait from '../ui/Portrait.svelte'
  import Crop from './Crop.svelte'
  import { Gate } from './gate.svelte'
  import { isEmail, seal } from './mail'
  import { say } from './names'
  import { unheard } from './outbox.svelte'
  import { prepare, type Crop as Box } from './photos'
  import Unlock from './Unlock.svelte'
  /** `taken` are names still on their way to the board. `onoff` gets the name when there is nowhere to save it, so it can still be used for an invite. With `onsend` the page does the saving, and gives the `draft` back if it fails. */
  let { world, who, file, onsaved, onsend, draft, onoff, onclose, taken = [], mails = false }: { /** Ask for an email too. */ mails?: boolean; world: World; who?: { name: string; host?: boolean }; file?: File; onsaved?: (name: string) => void; onsend?: (d: Draft) => void; draft?: Draft; onoff?: (name: string) => void; onclose: () => void; taken?: string[] } = $props()
  // svelte-ignore state_referenced_locally
  const back = draft, gate = back?.gate ?? new Gate(world), open = (p: { blob: Blob; w: number; h: number }) => ({ ...p, url: URL.createObjectURL(p.blob) })
  let name = $state(back?.name ?? ''), mail = $state(back?.mail ?? ''), pic = $state.raw(back?.pic && open(back.pic)), crop = $state.raw<Box | undefined>(back?.crop), shot = $state(''), reading = $state(false), saving = $state(false), error = $state(back?.error ?? ''), field = $state<HTMLInputElement>(), post = $state<HTMLInputElement>(), box = $state<HTMLElement>(), gone = false
  // While someone types, the name and the buttons matter more than the photo above them.
  /** Said in the empty box itself, so nothing moves. */
  const NAME = 'Type a name.'
  /** The box being typed in. */
  const typing = () => [...box?.querySelectorAll<HTMLElement>('input:not(.sr)') ?? []].find(i => i === document.activeElement)
  const see = () => { if (!box) return; const said = box.querySelector('[role=alert]'); if (said) reveal(said, typing() ?? field ?? said); else reveal(box, typing() ?? box) }
  // The sheet makes room when the keyboard comes up; look again once it has.
  $effect(() => {
    const v = visualViewport; let wait = 0
    const up = () => { clearTimeout(wait); wait = window.setTimeout(() => { if (typing()) see() }, 120) }
    v?.addEventListener('resize', up); return () => { clearTimeout(wait); v?.removeEventListener('resize', up) }
  })
  $effect(() => { if (gate.view === 'locked') tick().then(() => { const u = box?.previousElementSibling; if (u) reveal(u) }) })
  async function read(f?: File) {
    if (!f) return
    reading = true; error = ''; await tick(); see()
    try { const p = await prepare(f), blob = new Blob([p.bytes], { type: 'image/jpeg' }); if (pic) URL.revokeObjectURL(pic.url); crop = undefined; pic = open({ blob, w: p.w, h: p.h }) } catch (e) { error = say(e) } finally { reading = false; await tick(); see() }
  }
  /** What this form has tried to save. Its answer can be lost though it landed, so trying again must send the very same. */
  let tried = '', sealed = { text: '', mail: '' }
  async function send() {
    const called = who?.name ?? cleanName(name)
    saving = true; error = ''
    try {
      const face = pic && crop ? (await prepare(pic.blob, crop)).bytes : undefined
      if (gone) return
      if (onsend) return onsend({ name: called, who, pic: pic && { blob: pic.blob, w: pic.w, h: pic.h }, crop, face, mail: mail.trim() || undefined, gate })
      if (face) shot = URL.createObjectURL(new Blob([face], { type: 'image/jpeg' }))
      const text = mail.trim(); if (text && sealed.text !== text) sealed = { text, mail: await seal(text) }
      tried = called; await gate.person({ name: called, host: who?.host, mail: text ? sealed.mail : undefined, fresh: !who }, face)
      if (!gone) onsaved?.(called)
    } catch (e) { error = say(e); gate.problem(e) } finally { saving = false; if (shot) URL.revokeObjectURL(shot); shot = ''; await tick(); if (error) see() }
  }
  async function save() {
    if (saving || reading || gate.busy) return
    if (!who && !cleanName(name)) { error = NAME; name = ''; field?.focus({ preventScroll: true }); return }
    // Saving over somebody would swap their photo for this one.
    const there = who || tried && sameName(tried, cleanName(name)) ? undefined : [...board(world.log, world.run).filter(f => f.saved).map(f => f.name), ...taken].find(n => sameName(n, cleanName(name)))
    if (there) { error = `${there} is already a member.`; field?.focus({ preventScroll: true }); await tick(); see(); return }
    if (mail.trim() && !isEmail(mail.trim())) { error = 'Check the email.'; await tick(); see(); return }
    error = ''
    if (onsend) return send()
    // With no signal a name alone can go with the run, which keeps it until it is sent.
    if (onoff && !who && !pic && !mail.trim() && unheard()) return onoff(cleanName(name))
    await gate.ready(send)
    if (gate.view === 'off') onoff?.(cleanName(name))
  }
  // The keyboard goes back to the faces when this closes.
  let home: Element | null = null
  onMount(() => { home = box?.closest('.scroll') ?? null; gate.warm(); if (back && gate.view === 'locked') gate.next = save; field?.focus({ preventScroll: true }); if (file && !back) read(file); else tick().then(see) })
  onDestroy(() => {
    gone = true
    if (pic) URL.revokeObjectURL(pic.url)
    tick().then(() => { if (!document.activeElement?.matches('a, button, input, select, textarea')) home?.querySelector<HTMLElement>('.faces [aria-expanded=true], .faces .new')?.focus({ preventScroll: true, ...(matchMedia('(pointer: coarse)').matches && { focusVisible: false }) }) })
  })
</script>
{#if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={() => gate.view = 'open'} />{/if}
<div class={["person", saving && !onsend && "away"]} bind:this={box} hidden={gate.view === 'locked'}>
  {#if saving && !onsend}<div class="face"><Portrait name={who?.name ?? cleanName(name)} photo={shot || undefined} busy /></div>{/if}
  {#if pic}{#key pic.url}<Crop src={pic.url} w={pic.w} h={pic.h} bind:crop />{/key}{:else if reading}<div class="wait"></div>{/if}
  {#if !who}<input bind:this={field} bind:value={name} aria-label="Their first name" class={{ missing: error === NAME }} placeholder={error === NAME ? NAME : 'First name'} maxlength="40" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" readonly={saving} enterkeyhint={mails ? 'next' : 'done'} oninput={() => error = ''} onkeydown={e => { if (e.key === 'Enter') { e.preventDefault(); if (post) post.focus(); else save() } }} />
    {#if mails}<input type="email" bind:this={post} bind:value={mail} aria-label="Their email, to hear about new runs" placeholder="Email for new runs" maxlength="254" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" readonly={saving} enterkeyhint="done" oninput={() => error = ''} onkeydown={e => { if (e.key === 'Enter') { e.preventDefault(); save() } }} />{/if}{/if}
  <div class="acts">
    <label class={["btn plain", (!who || pic || reading) && "full", (reading || saving) && "off"]}>{reading ? 'Reading' : pic ? 'Another photo' : who ? 'Choose photo' : 'Add photo'}<input class="sr" type="file" accept="image/*" disabled={reading || saving} onchange={e => { read(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} /></label>
    {#if !who || pic || reading}<button type="button" class="btn" disabled={saving || reading || !!gate.busy} onclick={save}>Save</button>{/if}
    <button type="button" class="btn plain" disabled={saving} onclick={onclose}>Cancel</button>
  </div>
  <!-- Under the buttons, so they stay where they are. -->
  {#if error === NAME}<p class="sr" role="alert">{NAME}</p>{:else if error || gate.error}<p role="alert">{error || gate.error}</p>{:else if gate.view === 'off'}<p role="status">Uploads are not set up yet.</p>{/if}
</div>
<style>
  .person:not([hidden]) { display: grid; gap: .8rem } .person > :global(.crop) { justify-self: center }
  .person { position: relative } .away > :not(.face) { visibility: hidden } .face { position: absolute; inset: 0; display: grid; place-content: center; grid-template-columns: 112px }
  .wait { justify-self: center; width: min(100%, 220px); aspect-ratio: 1; border-radius: 50%; background: var(--soft); animation: wait .7s infinite alternate } @keyframes wait { to { opacity: .4 } } @media (prefers-reduced-motion: reduce) { .wait { animation: none } }
  /* One block: rounded outside, square inside. */
  .acts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px; border-radius: 26px; overflow: clip } .acts > * { min-height: 52px; padding-inline: .8rem; border-radius: 6px; white-space: nowrap } .acts > .full { grid-column: 1 / -1 }
  .acts > :is(:focus-visible, :has(:focus-visible)) { outline: 3px solid var(--focus); outline-offset: -5px }
  .off { opacity: .45; cursor: default }
  input:not(.sr) { width: 100%; min-height: 52px; padding: 0 1.2rem; border: 0; border-radius: 26px; background: var(--soft); color: var(--ink); font-size: 1.0625rem } ::placeholder { color: var(--muted); opacity: 1 } .missing::placeholder { color: var(--signal); font-weight: 600 }
  label { position: relative } p { font-weight: 600 } [role='alert'] { color: var(--signal) }
</style>
