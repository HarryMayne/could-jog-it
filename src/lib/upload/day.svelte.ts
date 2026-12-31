// What day it is. A page can stay open for a week, so whatever shows a date follows when the day turns.
const now = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
let shown = $state(now())
/** Always right, even before anybody has noticed that the day has turned. */
export const today = () => { const d = now(); return shown === d ? shown : d }
/** Call when the page wakes. */
export function newDay() { const d = now(); if (d !== shown) shown = d }
