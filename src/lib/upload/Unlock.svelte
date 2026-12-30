<script lang="ts">
  import type { Vault } from './vault'
  import { signIn } from './session'
  import { say } from './names'
  let { vault, onopen, notice = '' }: { vault: Vault; onopen: (token: string) => void; notice?: string } = $props()
  let password = $state(''), remember = $state(false), show = $state(false), busy = $state(false), error = $state('')
  async function submit(e: SubmitEvent) {
    e.preventDefault(); if (busy) return
    if (!password.trim()) { error = 'Type the password first.'; return }
    busy = true; error = ''
    try { const t = await signIn(vault, password, remember); password = ''; onopen(t) } catch (x) { error = say(x) } finally { busy = false }
  }
</script>
<form onsubmit={submit}>
  {#if notice}<p class="problem" role="alert">{notice}</p>{/if}
  <label class="field"><span>Upload password</span>
    <input type={show ? 'text' : 'password'} bind:value={password} autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="unlock-error" />
  </label>
  <div class="joined">
    <label class="tick"><input type="checkbox" bind:checked={show} /> Show the password</label>
    <label class="tick"><input type="checkbox" bind:checked={remember} /> Remember it on this phone</label>
  </div>
  <p id="unlock-error" class="problem" role="alert">{error}</p>
  <button class="btn full" disabled={busy}>{busy ? 'Checking' : 'Unlock'}</button>
</form>
