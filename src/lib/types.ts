export type LineId = string
export interface Station { id: string; name: string; lat: number; lon: number; lines: LineId[] }
export interface Line { id: LineId; name: string; color: string; mode: 'tube' | 'dlr' | 'overground' | 'elizabeth'; edges: [string, string][] }
export interface Run {
  id: string; line: LineId; from: string; to: string
  stations: string[]          // in running order; the Circle visits two stations twice
  straightKm: number          // station to station, straight lines: the network measure used for progress
  order: number               // proposed order, 1..45. NOT the number shown once run (that is completion order)
  stage: 'short' | 'half' | 'long'
}
export interface Network { stations: Station[]; lines: Line[]; runs: Run[] }
/** One per designed route, public/data/routes.json keyed by run id. */
export interface RouteInfo { km: number; ascent: number; title: string; blurb: string; highlights: string[]; warnings: string[] }
export interface Photo { src: string; w: number; h: number; station?: string; caption?: string; by?: string }
/** from/to are indexes into run.stations, inclusive. */
export interface Guest { name: string; from: number; to: number }
export interface Entry {
  id: string; runId: string
  date: string                // YYYY-MM-DD
  km?: number; minutes?: number
  done: [number, number][]    // stretches run, inclusive indexes into run.stations
  guests: Guest[]; note?: string
  photos: Photo[]
  /** The plan it used up, which taking the run back puts back. Older entries may not have it. */
  plan?: { date: string; guests?: string[]; yes?: string[] }
}
/** `guests`: the names of who is coming, besides Harry and Hal. */
export interface Planned { runId: string; date: string; guests?: string[]; /** Which of the guests have said themselves that they are in. The rest were only added. */ yes?: string[] }
/** Someone on the board. Entries know guests by name, so names are how the two meet. */
export interface Person { id: string; name: string; photo?: string; host?: boolean; /** Their email, locked: see upload/mail.ts. Never a plain one. */ mail?: string }
/** No `people` means nobody has edited the board yet: see GUESTS in config.ts. */
export interface Log { version: 1; entries: Entry[]; planned: Planned[]; people?: Person[] }
