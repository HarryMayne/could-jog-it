// Hash routes: #/  #/run/<id>  #/route/<runId>  #/station/<id>  #/join/<id>?name=Sam&from=2&to=5  #/add  #/poster
/** A link can be cut short or altered on its way here, and a stray % must not stop the page. */
const plain = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }
const parse = () => { const [path, q = ''] = location.hash.replace(/^#\/?/, '').split('?'); const [first = '', id = ''] = path.split('/'), page = ({ guests: 'members', card: 'run' } as Record<string, string>)[first] ?? first; return { page, id: plain(id), query: new URLSearchParams(q) } }
export const route = $state({ current: parse() })
/** The address shown just before this one, for a page that closes back to where it was opened. A reload keeps it. */
export const came: { from?: string; /** Which step of the history this is, and whether it was reached by going back (or forward) to it. */ step?: string; again?: boolean } = { from: history.state?.from ?? undefined }
let now = location.hash
// Each history step keeps the page it was first opened from. The first has none: null, so that coming back to it does not give it one.
let steps = 0
const stamp = (from: string | null) => { came.again = history.state?.step !== undefined; if (history.state?.from === undefined || !came.again) history.replaceState({ from, step: `${performance.timeOrigin}-${steps++}`, ...history.state }, ''); came.step = history.state.step }
stamp(null)
addEventListener('hashchange', () => { came.from = now || '#/'; now = location.hash; stamp(came.from); route.current = parse() })
export const go = (h: string) => { location.hash = h }
/** Close: a step back if that is where it leads, otherwise go there. */
export const leave = (to: string) => { if (history.state?.from === to) history.back(); else go(to) }
