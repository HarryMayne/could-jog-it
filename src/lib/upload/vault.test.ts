import { expect, test } from 'vitest'
import { isVault, lock, unlock } from './vault'
test('an open vault carries what it needs to unlock itself, a locked one does not', async () => {
  const locked = await lock('token', 'four random words here'), open = { ...locked, open: 'four random words here' }
  expect(locked.open).toBeUndefined(); expect(JSON.stringify(locked)).not.toContain('random')
  expect(isVault(locked) && isVault(open)).toBe(true); expect(isVault({ ...locked, open: 1 })).toBe(false)
  expect(await unlock(open, open.open)).toBe('token'); await expect(unlock(locked, 'something else entirely')).rejects.toThrow()
})
