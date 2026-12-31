<script lang="ts">
  import '../lib/ui/ui.css'
  import { tick, untrack } from 'svelte'
  import { PEOPLE, SITE } from '../lib/config'
  import type { World } from '../lib/data'
  import { logs } from '../lib/logs.svelte'
  import { progress } from '../lib/progress'
  import DemoBar from '../lib/ui/DemoBar.svelte'
  import { cleanName, cleanStretch, dayMonth, isWhole, lineName, lineStyle, list, longDate, n1, copy, stretch, stretchKm } from '../lib/ui/helpers'
  import TubeMap from '../lib/map/TubeMap.svelte'
  import { board, reveal, sameName, standing } from '../lib/people'
  import AddMe, { me } from '../lib/ui/AddMe.svelte'
  import { failed, sure, tap, unsaved } from '../lib/upload/coming.svelte'
  import { flush, post, wording } from '../lib/upload/outbox.svelte'
  import Gpx from '../lib/ui/Gpx.svelte'
  import NoLog from '../lib/ui/NoLog.svelte'
  import Portrait from '../lib/ui/Portrait.svelte'
  import RoutePreview from '../lib/ui/RoutePreview.svelte'
  import Sheet, { type Inset, type Stop } from '../lib/ui/Sheet.svelte'
  let { world, id, query }: { world: World; id: string; query: URLSearchParams } = $props()
  const run = $derived(world.run.get(id)), invited = $derived([...new Set(query.getAll('name').map(cleanName).filter(Boolean))].slice(0, 12)), names = $derived(list(invited)), bit = $derived(run ? cleanStretch(run, query.get('from'), query.get('to')) : [0, 0] as [number, number])
  const line = $derived(run && world.line.get(run.line)!)
  const is = $derived(run ? standing(world, run, bit, query.get('on'), logs.at === 'ready') : {}), ran = $derived('ran' in is ? is.ran : undefined), missed = $derived('missed' in is ? is.missed : undefined), date = $derived('date' in is ? is.date : undefined)
  // The log can come after the page. The date is the last line, and its place is kept, so nothing moves.
  // svelte-ignore state_referenced_locally
  const late = logs.at !== 'ready'
  const where = $derived(run ? stretch(world, run, ...bit) : '')
  // Only their stretch is coloured in on the map.
  const p = $derived(progress(world.net, { version: 1, planned: [], entries: run ? [{ id: 'invite', runId: run.id, date: '', done: [bit], guests: [], photos: [] }] : [] }))
  const geo = $derived(run && fetch(`geo/${run.id}.json`).then(r => r.ok ? r.json() : null).catch(() => null) as Promise<{ line: [number, number][] } | null>)
  const plan = $derived(world.log.planned.find(p => p.runId === id))
  const faces = $derived(board(world.log, world.run)), who = $derived([...PEOPLE, ...ran ? world.log.entries.filter(e => e.runId === id).flatMap(e => e.guests.map(g => g.name)) : [...invited, ...plan?.guests ?? []]].filter((n, i, all) => all.findIndex(x => sameName(x, n)) === i).map(n => faces.find(f => sameName(f.name, n)) ?? { name: n, photo: undefined }))
  /** An invite to nobody by name, such as the one in the emails: whoever opens it can put themselves on the run. */
  const anyone = $derived(!!run && !invited.length && !ran && !missed && isWhole(run, ...bit) && (!!plan || logs.at !== 'ready')), yeses = $derived(sure(id, plan)), said = (n: string) => yeses.some(x => sameName(x, n)), mine = $derived(!!me.name && said(me.name) && !unsaved(id, me.name))
  /** An invite naming several people asks which of them this is. One that names one person needs only their yes. */
  const several = $derived(!!plan && !ran && !missed && invited.length > 1), one = $derived(plan && !ran && !missed && invited.length === 1 ? invited[0] : undefined)
  $effect(() => { if (anyone || several) stop = 'full' })
  // The run may be marked while somebody is still filling in the form.
  let adding = $state(false), held = $state.raw<typeof plan>()
  $effect(() => { if (plan) held = plan })
  // Usually the runs are here at once. Only a wait, or none at all, is worth words.
  let slow = $state(false)
  $effect(() => { const t = setTimeout(() => slow = true, 1200); return () => clearTimeout(t) })
  /** Everything on the card but the map, which takes the height that is left. */
  let head = $state(0), acts = $state(0), foot = $state(0), stage = $state(0)
  let inset = $state<Inset>(), stop = $state<Stop>('half'), note = $state<HTMLElement>()
  // A long list of names, or a small phone: open the sheet far enough to show the buttons and a line under them.
  $effect(() => { if (head && head + acts + 100 > Math.round(stage * .6)) stop = 'full' })
  const reply = $derived(run && line ? `I'm in. ${where} on the ${lineName(line)}${date ? `, ${longDate(date)}` : ''}.` : '')
  // Remembered by what was said, so a new date asks again.
  const SAID = 'could-jog-it.accepted'
  let sent = $state<string[]>((() => { try { const a = JSON.parse(localStorage.getItem(SAID)!); return Array.isArray(a) ? a.map(String) : [] } catch { return [] } })()), how = $state<'copied' | 'failed'>()
  /** Pressed before the runs were here: it counts once they are. */
  let early = $state(false)
  /** Accepted just now: only the button says so, as a shorter heading would move it. */
  let pressed = $state(false)
  $effect(() => { if (early && logs.at !== 'loading') untrack(() => { early = false; if (!ran && !missed && !several) yes() }) })
  async function yes() {
    pressed = true
    if (logs.at === 'loading' && !plan) { early = true; return }
    // With a date there is a list to be on.
    if (one && plan) {
      if (failed[id]) delete failed[id]; else if (!said(one)) tap(id, undefined, one, 'yes', true, { day: plan.date })
      setTimeout(() => { if (unsaved(id)) post.late = true }, 4000); flush(); return
    }
    const text = reply, r = await copy({ text })
    how = r
    if (r !== 'failed') sent = [...sent.filter(t => t !== text), text].slice(-20)
    if (r !== 'failed') try { localStorage.setItem(SAID, JSON.stringify(sent)) } catch { /* storage blocked: only until a reload */ }
    await tick(); if (how && note) reveal(note)
  }
</script>
<svelte:window onscroll={() => { if (scrollY) scrollTo(0, 0) }} />
<svelte:head><title>{run ? `Run a bit of the ${lineName(line!)}` : 'Invitation'} - {SITE.name}</title><meta name="robots" content="noindex" /></svelte:head>
<div class="app"><DemoBar />
  <div class="stage" bind:clientHeight={stage}>
    <Sheet bind:inset bind:stop label="Invitation"><div class="pad">
      {#if run && line}
        <article class="on-line" style="{lineStyle(line)};--room:{stage - head - acts - foot}px">
          <header bind:offsetHeight={head}>
            <h1>{#if ran}This was run on {dayMonth(ran.date)}{:else if missed}This run was planned for {dayMonth(missed)}{:else if mine && (anyone || several) || one && !pressed && said(one) && !unsaved(id, one)}You’re in{:else if anyone}Join us{:else}{names ? `${names}, do` : 'Do'} you accept the challenge?{/if}</h1>
            <p><strong>{where}</strong><br />{lineName(line)}, {n1(stretchKm(world, run, ...bit))} km{#if date}<br />{longDate(date)}{:else if late && !ran && !missed}<br />&nbsp;{/if}</p>
          </header>
          {#if !anyone && !several}
          <div class="acts" bind:offsetHeight={acts}>
            {#if ran || missed}<a class="btn" href="#/run/{encodeURIComponent(run.id)}">See the run</a>{:else}<button class="btn" onclick={yes}>{early ? 'Saving' : one ? failed[id] ? 'Try again' : !said(one) ? 'I accept' : unsaved(id, one) ? 'Saving' : 'Accepted' : !sent.includes(reply) ? 'I accept' : how === 'copied' ? 'Reply copied' : 'Accepted'}</button>{/if}
            <a class="btn plain" href="#/runs">See every run</a>
          </div>
          <div class="foot" bind:offsetHeight={foot}>
            <div class="note" role="status" bind:this={note}>{#if one && failed[id]}<p>{failed[id]}</p>{:else if one && post.late && unsaved(id)}<p>{wording()}</p>{:else if !one && !ran && !missed && how && (how === 'failed' || sent.includes(reply))}{#if how === 'copied'}<p>Paste it in a message to Harry or Hal.</p>{:else}<p>Copy this and send it to Harry or Hal.</p><p class="reply">{reply}</p>{/if}{/if}</div>
            <div class="people">{#each who as f (f.name)}<span class={{ asked: !!plan && !ran && !PEOPLE.some(h => sameName(h, f.name)) && !said(f.name) }}><Portrait name={f.name} photo={f.photo} /><b>{f.name}</b>{#if !!plan && !ran && !PEOPLE.some(h => sameName(h, f.name)) && !said(f.name)}<span class="sr">, not confirmed</span>{/if}</span>{/each}</div>
            <p>Harry and Hal are running every Tube, DLR, Overground and Elizabeth line, with a selfie at every station.</p>
          </div>
          {#await geo then g}{#if g}<div class={["route", stage - head - acts - foot < 220 && "none"]}><RoutePreview {world} {run} route={g.line} part={bit} bare /><Gpx id={run.id} whole={!isWhole(run, ...bit)} /></div>{/if}{/await}
          {/if}
        </article>
        {#if ((anyone || several) && plan) || (adding && held)}<AddMe {world} {run} plan={(plan ?? held)!} only={several ? invited : undefined} bind:adding />
        {:else if anyone && (slow || logs.at === 'lost')}<div class="wait"><NoLog /></div>{/if}
      {:else}<h1 class="lost">This link does not match a run</h1><a class="btn" href="#/">See the map</a>{/if}
    </div></Sheet>
    <div class="map"><TubeMap {world} progress={p} selectedRun={run?.id ?? null} part={bit} real={false} {inset} /></div>
  </div></div>
<style>
  .app { position: absolute; inset: 0 0 auto; height: calc(100dvh + var(--under)); padding-bottom: var(--under); display: flex; flex-direction: column; overflow: clip; touch-action: pan-x pan-y } .stage { position: relative; flex: 1; min-height: 0 } .map { position: absolute; inset: 0; z-index: 0; overflow: clip }
  .pad { padding: 1.4rem } .wait { padding: .4rem }
  article { border-radius: 28px; overflow: clip; background: var(--line); color: var(--on-line) }
  h1 { font-size: clamp(2.2rem, 9.6vw, 2.9rem); line-height: 1; letter-spacing: -.035em; font-weight: 680; overflow-wrap: break-word } .lost { margin: .6rem 0 1.4rem }
  header { padding: 1.4rem 1.4rem 1.1rem } header p { margin-top: .9rem; font-size: 1.125rem; font-weight: 500; line-height: 1.4 } strong { font-weight: 680 }
  .route { position: relative } .route > :global(.btn) { position: absolute; right: 12px; bottom: 12px; min-height: 44px; background: light-dark(var(--page), var(--soft)); color: var(--ink) }
  .foot { position: relative; display: grid; gap: 1.2rem; padding: 1.4rem; --soft: var(--tint) } .note:empty { position: absolute } .reply { margin-top: .5rem; font-weight: 680 !important; user-select: all; -webkit-user-select: all } .foot p { font-weight: 500; line-height: 1.4 }
  .people { display: flex; flex-wrap: wrap; gap: .7rem 1rem } .people > span { display: grid; justify-items: center; gap: .35rem; width: 60px; line-height: 1.2 } .people b { max-width: 68px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500 }
  /* Invited, but they have not said yes. */
  .asked :global(.portrait) { opacity: .6 }
  .acts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; padding: 0 1.4rem } .acts > .btn { min-height: 52px; padding-inline: .6rem }
  /* On a laptop the map gives way, so the buttons are never cut off. */
  @media (min-width: 760px) { .route > :global(a:first-child) { height: max(76px, var(--room) - 24px - 2.8rem) } }
  @media (min-width: 760px) and (max-height: 800px) { .pad { padding: 1rem } h1 { font-size: 2.2rem } header { padding-block: 1.2rem 1rem } .acts > .btn { min-height: 48px } header p { margin-top: .7rem } .foot { gap: 1rem; padding-block: 1.1rem } .route > :global(a:first-child) { height: max(76px, var(--room) - 24px - 2rem) } }
  /* Too short to show a route: only its button is left. */
  @media (min-width: 760px) { .none > :global(a:first-child) { display: none } .none { padding: 0 1.4rem 1.4rem } .none > :global(.btn) { position: static; width: 100%; min-height: 48px } }
  @media (max-width: 759px) { .pad { padding: .6rem .8rem 1rem } }
</style>
