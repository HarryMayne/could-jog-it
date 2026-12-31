import { afterEach, expect, test, vi } from 'vitest'
import { lock } from './vault'
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })
test('opening the vault: one try shared, kept once it works, tried again after a failure or a dead key', async () => {
  const PASS = 'a made up test password', open = { ...await lock('test-token', PASS), open: PASS }; let n = 0, down = true, body: unknown = open
  vi.stubGlobal('fetch', async () => { n++; if (down) throw new TypeError('Load failed'); return new Response(JSON.stringify(body)) })
  const s = await import('./session'); await expect(s.enter()).rejects.toThrow('No signal'); down = false; n = 0
  const [a, b] = await Promise.all([s.enter(), s.enter()]); expect(a.token).toBe('test-token'); expect(b).toBe(a); expect(await s.enter()).toBe(a); expect(n).toBe(1)
  s.forget(); const { open: _, ...locked } = open; body = locked; expect(await s.enter()).toMatchObject({ token: null }); await s.enter(); expect(n).toBe(3)
}, 30_000)
