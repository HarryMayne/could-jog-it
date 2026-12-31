<script module lang="ts">
  import { letGo } from '../ui/hold'
  /** For something new under the button just pressed: if the sheet is cutting it off, bring up just enough to read it. */
  export const seen = (el: Element) => { if (el.getBoundingClientRect().bottom > innerHeight - 12) { letGo(); el.scrollIntoView({ block: 'nearest' }) } }
</script>
<script lang="ts">
  import type { Vault } from './vault'
  import { signIn } from './session'
  import { say } from './names'
  let { vault, onopen, oncancel, notice = '' }: { vault: Vault; onopen: (token: string) => void; oncancel: () => void; notice?: string } = $props()
  let password = $state(''), remember = $state(false), show = $state(false), busy = $state(false), error = $state('')
  async function submit(e: SubmitEvent) {
    e.preventDefault(); e.stopPropagation(); if (busy) return
    if (!password.trim()) { error = 'Type the password first.'; return }
    busy = true; error = ''
    try { const t = await signIn(vault, password, remember); password = ''; onopen(t) } catch (x) { error = say(x) } finally { busy = false }
  }
</script>
<form onsubmit={submit}>
  {#if notice}<p class="problem" role="alert">{notice}</p>{/if}
  <div class="pass"><label class="field"><span>Upload password</span>
    <input type={show ? 'text' : 'password'} bind:value={password} autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="unlock-error" />
  </label><button type="button" class="joint" aria-label={show ? 'Hide the password' : 'Show the password'} onclick={() => show = !show}>{show ? 'Hide' : 'Show'}</button></div>
  <label class="tick"><input type="checkbox" bind:checked={remember} /> Remember it here</label>
  <div class="acts"><button class="btn" disabled={busy}>{busy ? 'Checking' : 'Unlock'}</button><button type="button" class="btn plain" onclick={oncancel}>Cancel</button></div>
  {#if error}<p id="unlock-error" class="problem" role="alert" {@attach seen}>{error}</p>{/if}
</form>
<style>
  .acts { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem }
  .pass { display: grid; grid-template-columns: 1fr auto; gap: 3px; align-items: end }
  .pass input { border-radius: 14px 6px 6px 14px }
</style>
