# TubeMap.svelte
```ts
props: {
  world: World
  progress: Progress
  view?: 'diagram' | 'geographic'     // bindable; changing it morphs smoothly
  selectedRun?: string | null         // highlight this run, dim the rest, fit it in view
  selectedStation?: string | null
  planned?: string[]                  // run ids drawn with a dashed line-colour outline
  inset?: { top: number; right: number; bottom: number; left: number }  // px covered by panels; fit inside what is left
  interactive?: boolean               // false for poster and card: no pan/zoom, no controls
  animateRun?: string | null          // draw this run's line in once
  onrun?: (runId: string) => void     // a line was tapped; resolve edge to run via network runs
  onstation?: (stationId: string) => void
}
```
It fills its parent. Pan, wheel, pinch, double tap, +/- and fit buttons. It must stay smooth on a phone.
