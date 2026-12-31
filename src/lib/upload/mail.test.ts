import { expect, test } from 'vitest'
import network from '../../../public/data/network.json'
import type { Network } from '../types'
import { arrange, cleanLog, dropPerson, parseRaw, putPerson } from './log'
import { isEmail, seal, SEALED } from './mail'
import { fromBase64, toBase64 } from './vault'
const net = network as unknown as Network

test('an email is locked, and only the other half of the key opens it', async () => {
  const k = await crypto.subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt'])
  const pub = toBase64(new Uint8Array(await crypto.subtle.exportKey('spki', k.publicKey))), a = await seal('sam@example.com', pub), b = await seal('sam@example.com', pub)
  expect(a).toMatch(SEALED); expect(a).not.toBe(b)     // nobody can test a guess against it
  expect(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, k.privateKey, fromBase64(a)))).toBe('sam@example.com')
  expect(await seal('x'.repeat(242) + '@example.com')).toMatch(SEALED)
})
test('what counts as an email', () => {
  for (const s of ['a@b.co', 'first.last+runs@mail.example.org']) expect(isEmail(s), s).toBe(true)
  for (const s of ['', 'sam', 'sam@home', 'a b@c.com', 'a@b.com,c@d.com', 'a@b.com\nBcc: x@y.com', 'x'.repeat(250) + '@b.co']) expect(isEmail(s), s).toBe(false)
})
test('an email is put on a member, changed, kept through everything else, and taken off', () => {
  const A = 'A'.repeat(512), B = 'B'.repeat(512), of = (c: { log: any }) => cleanLog(c.log, net).people!.find(p => p.name === 'Dom')!.mail
  let c = putPerson(parseRaw(null), { name: 'Dom', mail: A }); expect(of(c)).toBe(A)
  c = putPerson(c.log, { name: 'Dom' }, 'aa'); expect(of(c)).toBe(A); c = arrange(c.log, ['Dom', 'Harry', 'Hal']); expect(of(c)).toBe(A)
  c = dropPerson(c.log, 'Dom', true); expect(of(c)).toBe(A); c = putPerson(c.log, { name: 'Dom', mail: B }); expect(of(c)).toBe(B)
  c = putPerson(c.log, { name: 'Dom', mail: '' }); expect(c.log.people).toContainEqual({ id: 'dom', name: 'Dom' })
})
test('an email that is not locked is never shown', () => { expect(cleanLog({ version: 1, entries: [], planned: [], people: [{ id: 'dom', name: 'Dom', mail: 'dom@example.com' }] }, net).people).toEqual([{ id: 'dom', name: 'Dom' }]) })
