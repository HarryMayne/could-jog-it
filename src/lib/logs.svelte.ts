/** Whether what has been run is known yet: until it is, no page may count anything. `again` tries once more. */
export const logs = $state<{ at: 'loading' | 'ready' | 'lost'; again: () => void }>({ at: 'loading', again: () => {} })
