// Hash routes: #/  #/run/<id>  #/route/<runId>  #/station/<id>  #/join/<id>?name=Sam&from=2&to=5  #/add  #/card/<entryId>  #/poster
const parse = () => { const [path, q = ''] = location.hash.replace(/^#\/?/, '').split('?'); const [page = '', id = ''] = path.split('/'); return { page, id: decodeURIComponent(id), query: new URLSearchParams(q) } }
export const route = $state({ current: parse() })
addEventListener('hashchange', () => { route.current = parse() })
export const go = (h: string) => { location.hash = h }
