// Hash routes: #/  #/run/<id>  #/route/<runId>  #/station/<id>  #/join/<id>?name=Sam&from=2&to=5  #/add  #/card/<entryId>  #/poster
const parse = () => { const [path, q = ''] = location.hash.replace(/^#\/?/, '').split('?'); const [first = '', id = ''] = path.split('/'), page = first === 'guests' ? 'members' : first; return { page, id: decodeURIComponent(id), query: new URLSearchParams(q) } }
/** `from` is the page before this one, for Close. */
export const route = $state({ current: parse(), from: '' })
addEventListener('hashchange', e => { route.from = new URL(e.oldURL).hash; route.current = parse() })
export const go = (h: string) => { location.hash = h }
