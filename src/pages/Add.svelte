<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { isDemo, type World } from '../lib/data'
  import type { Log } from '../lib/types'
  import { SITE } from '../lib/config'
  import { PhotoRepo, UploadError } from '../lib/upload/github'
  import { cleanLog, type RawLog } from '../lib/upload/log'
  import { currentToken, forget, loadVault, recall } from '../lib/upload/session'
  import type { Vault } from '../lib/upload/vault'
  import type { FakeGitHub } from '../lib/upload/fake'
  import { lineColor, niceDate, runName, say } from '../lib/upload/names'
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
<main class="add">
  <header><a href="#/">Back to the map</a><h1>{id ? 'Edit a run' : tab === 'plan' ? 'Plan a run' : tab === 'fix' ? 'Edit a run' : 'Add a run'}</h1></header>
  {#if demo}<p class="note">This is the demo. Everything works, but nothing is saved or sent.</p>{/if}

  {#if stage === 'loading'}<p role="status">One moment</p>
  {:else if stage === 'off'}
    <h2>Uploads have not been switched on yet</h2>
    <p>Harry needs to make an upload key and choose a password. The steps are in <a href={`https://github.com/${SITE.owner}/${SITE.repo}/blob/main/docs/uploads.md`}>docs/uploads.md</a> in the site’s repo.</p>
    <p>Until then you can <a href="?demo#/add">try it in the demo</a>.</p>
  {:else if stage === 'failed'}<p class="problem" role="alert">{notice}</p><button class="main" onclick={begin}>Try again</button>
  {:else if stage === 'locked'}<Unlock vault={vault!} {notice} onopen={open} />
  {:else if repo}
    {#if stale}<p class="note">Showing the last copy of the log that loaded. {stale}</p>{/if}
    {#if !id}
      <nav aria-label="What to do">
        {#each [['add', 'Add'], ['plan', 'Plan'], ['fix', 'Edit']] as const as [t, name]}<button aria-pressed={tab === t} onclick={() => tab = t}>{name}</button>{/each}
      </nav>
    {/if}
    {#if !fresh}<p role="status">Getting the latest log</p>
    {:else if id || tab === 'add'}
      {#key `${id}/${round}`}
        {#if id && !entry}<p>There is no run with that link. It may have been deleted.</p>
        {:else}<RunForm {world} {log} {repo} {entry} preset={query?.get('run') ?? ''} {demo} demoUrl={s => fake?.dataUrl(s) ?? null} onsaved={saved} onproblem={problem} onagain={() => round++} />{/if}
      {/key}
    {:else if tab === 'plan'}<Plans {world} {log} {repo} onsaved={saved} onproblem={problem} />
    {:else}
      {#each [...log.entries].sort((a, b) => b.date.localeCompare(a.date)) as e (e.id)}
        <a class="entry" href={`#/add/${e.id}`} style:--line={lineColor(world.line.get(world.run.get(e.runId)!.line))}><b>{runName(world, e.runId)}</b><span>{niceDate(e.date)}, {e.photos.length} {e.photos.length === 1 ? 'photo' : 'photos'}</span></a>
      {:else}<p>No runs yet.</p>{/each}
    {/if}
    {#if !demo && currentToken()}<p class="forget"><button class="quiet" onclick={lockUp}>Forget the password on this phone</button></p>{/if}
  {/if}
</main>
<style>
  .add { max-width: 38rem; margin: 0 auto; padding: 1rem 1rem 0; min-height: 100vh; min-height: 100dvh }
  header a { display: inline-flex; align-items: center; min-height: 44px; color: inherit }
  .add a { color: inherit }
  h1 { font-size: 2.2rem; margin: .2rem 0 1.2rem }
  h2 { font-size: 1.3rem }
  nav { display: flex; margin-bottom: 1.4rem; border-bottom: 1px solid var(--rule) }
  nav button { flex: 1; min-height: 48px; background: none; border: 0; border-bottom: 4px solid transparent; cursor: pointer; color: var(--muted) }
  nav button[aria-pressed='true'] { color: var(--ink); border-color: var(--ink); font-weight: 600 }
  .entry { display: block; min-height: 44px; padding: .6rem .9rem; margin-bottom: .6rem; border-left: 8px solid var(--line); background: var(--card); color: inherit; text-decoration: none }
  .entry b { font-weight: 600; text-decoration: underline; text-underline-offset: 3px }
  .entry span { display: block; color: var(--muted) }
  .forget { margin: 2rem 0; padding-bottom: 1rem }
  /* Shared by the forms in lib/upload */
  .add :global {
    .field { display: block; margin: .9rem 0; color: var(--muted); font-size: .95rem }
    input:not([type='checkbox'], [type='file']), select, textarea { display: block; width: 100%; min-width: 0; min-height: 48px; padding: .5rem .7rem; font-size: 1rem; color: var(--ink); background: var(--card); border: 1px solid var(--muted); border-radius: 6px }
    ::placeholder { color: var(--muted); opacity: 1 }
    .field input, .field select { margin-top: .25rem }
    input[type='date'] { appearance: none; text-align: left }
    .hand { font-family: var(--hand) !important; font-size: 1.6rem !important; line-height: 1.1 }
    .tick { display: flex; align-items: center; gap: .7rem; min-height: 44px; cursor: pointer }
    .tick input { width: 24px; height: 24px; flex: none; accent-color: var(--ink); margin: 0 }
    .main { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 52px; padding: .5rem 1.2rem; border: 0; border-radius: 6px; background: var(--ink); color: var(--page); font-weight: 600; text-decoration: none; cursor: pointer }
    .main:disabled { opacity: .7; cursor: default }
    .main.danger { background: var(--signal) }
    .quiet { display: inline-flex; align-items: center; min-height: 44px; padding: 0; background: none; border: 0; color: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer }
    .note .quiet { flex: none }
    .quiet.danger, .problem { color: var(--signal) }
    .problem { margin: .4rem 0; font-weight: 600 }
    .problem:empty { display: none }
    .note { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin: 0 0 1.2rem; padding: .6rem .9rem; background: var(--card); border-left: 6px solid var(--tape) }
  }
</style>
