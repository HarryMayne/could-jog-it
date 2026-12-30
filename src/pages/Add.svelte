<script lang="ts">
  import '../lib/ui/ui.css'
  import { onMount, untrack } from 'svelte'
  import { isDemo, type World } from '../lib/data'
  import type { Log } from '../lib/types'
  import { SITE } from '../lib/config'
  import { PhotoRepo, UploadError } from '../lib/upload/github'
  import { cleanLog, type RawLog } from '../lib/upload/log'
  import { currentToken, forget, loadVault, recall } from '../lib/upload/session'
  import type { Vault } from '../lib/upload/vault'
  import type { FakeGitHub } from '../lib/upload/fake'
  import { runName, say } from '../lib/upload/names'
  import DemoBar from '../lib/ui/DemoBar.svelte'
  import { lineStyle, shortDate } from '../lib/ui/helpers'
  import Unlock from '../lib/upload/Unlock.svelte'
  import RunForm from '../lib/upload/RunForm.svelte'
  import Plans from '../lib/upload/Plans.svelte'
  let { world, id = '', query }: { world: World; id?: string; query?: URLSearchParams } = $props()

  const demo = isDemo()
  let stage = $state<'loading' | 'off' | 'locked' | 'open' | 'failed'>('loading')
  let vault = $state.raw<Vault>(), repo = $state.raw<PhotoRepo>(), fake = $state.raw<FakeGitHub>(), log = $state.raw<Log>({ version: 1, entries: [], planned: [] })
  let fresh = $state(false), notice = $state(''), stale = $state(''), tab = $state<'add' | 'plan' | 'fix'>('add'), round = $state(0)
  // The entry as it was when the form opened, so saving or deleting does not swap the form out from under itself.
  const entry = $derived.by(() => { void [id, fresh]; return untrack(() => log.entries.find(e => e.id === id) ?? null) })

  async function begin() {
    stage = 'loading'; notice = ''
    try {
      if (demo) {
        const g = globalThis as { couldJogItDemo?: FakeGitHub }       // one pretend repo per page load, so edits carry across pages
        if (!g.couldJogItDemo) { const { FakeGitHub } = await import('../lib/upload/fake'); g.couldJogItDemo = new FakeGitHub(); g.couldJogItDemo.push({ 'log.json': JSON.stringify(world.log) }); g.couldJogItDemo.slow = 120 }
        fake = g.couldJogItDemo; return open('demo')
      }
      const v = await loadVault()
      if (!v) { stage = 'off'; return }
      vault = v
      const t = recall(v)
      if (t) await open(t); else stage = 'locked'
    } catch (e) { notice = say(e); stage = 'failed' }
  }
  async function open(token: string) {
    repo = new PhotoRepo(token, fake?.fetch); log = cleanLog(world.log, world.net); fresh = false; stale = ''; stage = 'open'
    try { log = cleanLog(await repo.readLog(), world.net) } catch (e) { stale = say(e); problem(e) }
    fresh = true
  }
  /** Show it straight away on this phone: the public copy lags by up to five minutes. */
  function saved(raw: RawLog) {
    log = cleanLog(raw, world.net)
    world.log = { ...log, entries: log.entries.map(e => ({ ...e, photos: e.photos.map(p => ({ ...p, src: fake?.dataUrl(p.src) ?? p.src })) })) }
  }
  /** A dead key logs this phone out. The draft is already kept. */
  function problem(e: unknown) { if (!demo && e instanceof UploadError && e.kind === 'token') { forget(); notice = e.message; stage = 'locked' } }
  function lockUp() { forget(); repo = undefined; notice = ''; stage = 'locked' }
  onMount(begin)
</script>
<svelte:head><title>{id ? 'Edit a run' : 'Add a run'} | {SITE.name}</title></svelte:head>
<DemoBar />
<main class="add">
  <header>
    {#if stage === 'open' && !id}<nav aria-label="What to do">
      {#each [['add', 'Add'], ['plan', 'Plan'], ['fix', 'Edit']] as const as [t, name]}<button aria-pressed={tab === t} onclick={() => tab = t}>{name}</button>{/each}
    </nav>{/if}
    <a class="btn plain" href="#/">Close</a>
  </header>
  <h1>{id || tab === 'fix' ? 'Edit a run' : tab === 'plan' ? 'Plan a run' : 'Add a run'}</h1>

  {#if stage === 'loading'}<p role="status">Loading</p>
  {:else if stage === 'off'}
    <p>Uploads are not switched on yet.</p>
    <p class="row"><a class="btn" href="?demo#/add">Try the demo</a><a class="btn plain" href={`https://github.com/${SITE.owner}/${SITE.repo}/blob/main/docs/uploads.md`}>How to switch them on</a></p>
  {:else if stage === 'failed'}<p class="problem" role="alert">{notice}</p><button class="btn full" onclick={begin}>Try again</button>
  {:else if stage === 'locked'}<Unlock vault={vault!} {notice} onopen={open} />
  {:else if repo}
    {#if stale}<p class="notice">This is the last copy that loaded. {stale}</p>{/if}
    {#if !fresh}<p role="status">Loading the latest runs</p>
    {:else if id || tab === 'add'}
      {#key `${id}/${round}`}
        {#if id && !entry}<p>There is no run at this link. It may have been deleted.</p>
        {:else}<RunForm {world} {log} {repo} {entry} preset={query?.get('run') ?? ''} {demo} demoUrl={s => fake?.dataUrl(s) ?? null} onsaved={saved} onproblem={problem} onagain={() => round++} />{/if}
      {/key}
    {:else if tab === 'plan'}<Plans {world} {log} {repo} onsaved={saved} onproblem={problem} />
    {:else}
      <div class="joined">{#each [...log.entries].sort((a, b) => b.date.localeCompare(a.date)) as e (e.id)}
        <a class="entry" href={`#/add/${e.id}`} style={lineStyle(world.line.get(world.run.get(e.runId)!.line)!)}><b>{runName(world, e.runId)}</b><span>{shortDate(e.date)}</span></a>
      {:else}<p>No runs yet</p>{/each}</div>
    {/if}
    {#if !demo && currentToken()}<p class="forget"><button class="btn plain" onclick={lockUp}>Forget the password on this phone</button></p>{/if}
  {/if}
</main>
<style>
  .add { max-width: 36rem; margin: 0 auto; padding: .7rem 1.1rem 0; min-height: 100vh; min-height: 100dvh }
  header { display: flex; justify-content: space-between; gap: .5rem } header a { margin-left: auto }
  nav { display: flex; gap: 3px }
  nav button { min-width: 68px; min-height: 48px; padding: 0 1rem; border: 0; border-radius: 8px; background: var(--soft); font-weight: 600; cursor: pointer }
  nav button:first-child { border-radius: 24px 8px 8px 24px } nav button:last-child { border-radius: 8px 24px 24px 8px }
  nav button[aria-pressed='true'] { background: var(--ink); color: var(--page) }
  h1 { margin: 2rem 0 1.4rem; font-size: clamp(2.4rem, 10vw, 3.1rem); line-height: 1; letter-spacing: -.035em; font-weight: 680 }
  .entry { display: flex; justify-content: space-between; align-items: center; gap: 1rem; min-height: 60px; padding: .7rem 1.2rem; background: var(--line); color: var(--on-line); line-height: 1.2; text-decoration: none }
  .entry span { white-space: nowrap }
  .forget { margin: 2.5rem 0 0; padding-bottom: 1.5rem }
  /* Shared by the forms in lib/upload */
  .add :global {
    h2 { font-size: 1.5rem; margin: 2.4rem 0 .8rem }
    form, fieldset { display: grid; gap: 1.1rem; min-width: 0 } fieldset { border: 0; margin: 0; padding: 0 }
    form h2 { margin: 1.3rem 0 -.3rem }
    .joined { display: grid; gap: 3px }
    .joined > * { border-radius: 8px } .joined > :first-child { border-top-left-radius: 26px; border-top-right-radius: 26px } .joined > :last-child { border-bottom-left-radius: 26px; border-bottom-right-radius: 26px }
    .field input, .field select, .field textarea { font-size: 1.0625rem }
    .field select { border-right: .7rem solid transparent }   /* moves the arrow in from the edge */
    .field textarea { width: 100%; padding: .75rem .9rem; border: 0; border-radius: 14px; background: var(--soft); color: var(--ink); resize: vertical }
    input[type='date'] { appearance: none; text-align: left } ::-webkit-date-and-time-value { text-align: left }
    ::placeholder { color: var(--muted); opacity: 1 }
    /* Fields side by side, joined */
    .side { display: grid; gap: 3px; align-items: end }
    .side .field input, .side .field select { border-radius: 6px }
    .side .field:first-child :is(input, select) { border-radius: 14px 6px 6px 14px } .side .field:last-child :is(input, select) { border-radius: 6px 14px 14px 6px }
    .tick { display: flex; align-items: center; gap: .8rem; min-height: 52px; padding: .5rem .9rem; border-radius: 14px; background: var(--soft); font-weight: 500; line-height: 1.2; cursor: pointer }
    .tick input { width: 24px; height: 24px; flex: none; accent-color: var(--ink); margin: 0 }
    .full { width: 100%; min-height: 56px }
    .danger { color: var(--signal) } .btn.stop { background: var(--signal); color: var(--page) }
    .problem { color: var(--signal); font-weight: 600 } .problem:empty { display: none }
    .notice { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1.1rem; font-weight: 500 } .notice .btn { flex: none }
  }
</style>
