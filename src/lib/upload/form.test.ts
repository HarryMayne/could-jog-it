// What is typed in the form: reading it, checking it, and a draft carried on after the run was changed on another phone.
import { expect, test } from 'vitest'
import type { Entry } from '../types'
import { blank, fullYear, gaps, kilometres, minutesOf, planProblem, problem, rebase, toEntry, unread } from './form'
const base: Entry = { id: 'a', runId: 'r', date: '2027-01-02', done: [[0, 6]], guests: [{ name: 'Dom', from: 0, to: 6 }], photos: [], note: 'Cold.' }
const form = (e: Partial<Entry> = {}, more = {}) => ({ ...blank({ ...base, ...e }), ...more })
const said = (f: ReturnType<typeof form>) => problem(f, '2027-01-02')
const shot = (n: number, caption?: string, station?: string) => ({ src: `photos/a/${n}.jpg`, w: 3, h: 4, caption, station })

test('a run is planned for a real day, from today on', () => {
  const said = (typed: string) => planProblem(fullYear(typed), '2027-04-10')
  for (const d of ['2027-04-10', '2028-02-29', '0027-05-02']) expect(said(d), d).toBe('')
  for (const d of ['', '20275-05-02', '2027-02-29']) expect(said(d), d).toBe('Choose a date.')
  for (const d of ['2027-04-09', '0275-05-02']) expect(said(d), d).toBe('That date has passed.')
})

test('a distance with its unit is a distance', () => {
  for (const [s, n] of [['5.7', 5.7], ['5,7', 5.7], ['5.7km', 5.7], [' 5.7 KM ', 5.7], ['.5', .5], ['5.', 5], ['', undefined], ['0', undefined]] as const) expect(kilometres(s), s).toBe(n)
  for (const s of ['abc', '-5', '5.7 mi', '501', '5 7', '5,700.2', '1e2']) expect(kilometres(s), s).toBeNaN()
})
test('a time is read however it was typed, when only one thing can be meant', () => {
  for (const [h, m, n] of [['', '36', 36], ['1', '5', 65], ['', '95', 95], ['', '36:12', 36], ['1h 5', '', 65], ['', '1h 5', 65], ['1h5m', '', 65], ['1 hr 5 mins', '', 65], ['1 hour', '', 60], ['1h', '5', 65], ['1', '5 min', 65], ['36 min', '', 36], ['1:05', '', 65], ['', '1:05:40', 66], ['1:05:10', '', 65], ['1', '36:12', 96], ['1.5', '', 90], ['', '', undefined], ['0', '0', undefined]] as const) expect(minutesOf(h, m), `${h} / ${m}`).toBe(n)
  for (const [h, m] of [['36:12', ''], ['', '1:05'], ['1h 5', '10'], ['', '36:72'], ['1:5', ''], ['abc', ''], ['', '-5'], ['301', ''], ['', '99999'], ['h', ''], ['1h 75', '']]) expect(minutesOf(h, m), `${h} / ${m}`).toBeNaN()
})
test('a year of two digits is this century, and nothing is before 2026', () => {
  expect(fullYear('0027-01-01')).toBe('2027-01-01'); expect(fullYear('2027-01-01')).toBe('2027-01-01'); expect(fullYear('')).toBe('')
  expect(said(form({ date: '0027-01-01' }))).toBe(''); expect(toEntry(form({ date: '0027-01-01' })).date).toBe('2027-01-01')
  expect(said(form({ date: '1999-01-01' }))).toMatch(/2026/); expect(said(form({ date: '2025-12-31' }))).toMatch(/2026/); expect(said(form({ date: '2026-01-01' }))).toBe('')
  expect(said(form({ date: '2027-01-03' }))).toMatch(/not happened/)
})
test('the parts nobody has covered', () => {
  expect(gaps([], 6)).toEqual([[0, 6]]); expect(gaps([[1, 4]], 6)).toEqual([[0, 1], [4, 6]]); expect(gaps([[4, 0], [5, 6]], 6)).toEqual([[4, 5]]); expect(gaps([[0, 3], [3, 6]], 6)).toEqual([])
})
test('a friend has to have been on a stretch that was run', () => {
  const dom = (from: number, to: number) => [{ name: 'Dom', from, to }]
  expect(said(form({ done: [[4, 6]], guests: dom(1, 3) }))).toMatch(/Dom/); expect(said(form({ done: [[4, 6]], guests: dom(1, 5) }))).toMatch(/Dom/); expect(said(form({ done: [[2, 4]], guests: dom(4, 6) }))).toMatch(/Dom/)
  expect(said(form({ done: [[0, 6]], guests: dom(3, 1) }))).toBe(''); expect(said(form({ done: [[0, 2], [4, 6]], guests: dom(1, 5) }))).toBe(''); expect(said(form({ done: [[4, 6]], guests: dom(4, 6) }))).toBe('')
})
test('words that would be cut short are not saved', () => { expect(said(form({}, { note: 'x'.repeat(2001) }))).toMatch(/note/); expect(said(form({ photos: [shot(1, 'x'.repeat(201))] }))).toMatch(/caption/) })

test('a draft takes what was changed elsewhere in anything it left alone', () => {
  const now = { ...base, date: '2027-01-01', km: 5, minutes: 36, note: 'Windy.', done: [[0, 3]] as [number, number][] }, r = rebase(form({}, { km: '6' }), base, now)
  expect(r.form).toMatchObject({ date: '2027-01-01', mins: '36', note: 'Windy.', parts: [{ from: 0, to: 3 }] })
  expect(rebase(form({}, { km: '6' }), base, base)).toMatchObject({ form: { km: '6' }, clash: false })
  expect(rebase(form({}, { note: 'Mine.' }), base, { ...base, km: 4 })).toMatchObject({ form: { km: '4', note: 'Mine.' }, clash: false })
})
test('changed in both: the saved value shows, and typed words go under the saved ones', () => {
  const r = rebase(form({}, { note: 'Cold. From the phone.', mins: '40' }), base, { ...base, note: 'Cold. The long version.', minutes: 36 })
  expect(r).toMatchObject({ clash: true, form: { note: 'Cold. The long version.\n\nFrom the phone.', mins: '36' } })
  // Carried on a second time, it is not joined twice.
  expect(rebase(r.form, r.base, r.base)).toMatchObject({ clash: false, form: { note: r.form.note } })
  expect(rebase(form({}, { note: 'Same.' }), base, { ...base, note: 'Same.' }).form.note).toBe('Same.')
  expect(rebase(form({}, { note: 'Kept.' }), base, { ...base, note: undefined }).form.note).toBe('Kept.')
})
test('guests and captions of a draft', () => {
  const was = { ...base, photos: [shot(1), shot(2)] }, f = form(was); f.photos[0].caption = 'Mine'; f.guests = []
  const r = rebase(f, was, { ...base, guests: [...base.guests, { name: 'Priya', from: 0, to: 6 }], photos: [shot(1, 'Theirs'), shot(2, 'Two', 'bank'), shot(3)] })
  expect(r.form.guests.map(g => g.name)).toEqual(['Priya']); expect(r.form.photos).toMatchObject([{ caption: 'Theirs Mine' }, { caption: 'Two', station: 'bank' }])
  expect(r.base.photos.map(p => p.src)).toEqual(['photos/a/1.jpg', 'photos/a/2.jpg'])     // the third is news to the form, and joins when it is saved
  const part = rebase(form(), base, { ...base, guests: [{ name: 'Dom', from: 1, to: 3 }] }); expect(part.form.guests).toMatchObject([{ whole: false, from: 1, to: 3 }])
})
test('a run turned round stays turned when its stretch changes elsewhere', () => { expect(rebase(form({}, { parts: [{ from: 6, to: 0 }] }), base, { ...base, done: [[0, 3]] }).form.parts).toEqual([{ from: 3, to: 0 }]) })

test('files that could not be opened are named', () => {
  expect(unread([{ name: 'a.jpg' }])).toBe('a.jpg could not be opened.'); expect(unread([{ name: 'a.jpg' }, { name: 'clip.mov', other: true }, { name: 't.pdf', other: true }])).toBe('a.jpg could not be opened. clip.mov and t.pdf are not photos.')
  expect(unread([1, 2, 3, 4, 5].map(n => ({ name: `${n}.jpg`, hint: 'Try again.' })))).toBe('1.jpg, 2.jpg, 3.jpg and 2 more could not be opened. Try again.')
  expect(unread([{ name: 'x'.repeat(60) + '.heic' }]).length).toBeLessThan(60)
})

test('a photo taken off elsewhere is gone from a draft carried on, and new ones stay', () => {
  const was = { ...base, photos: [{ src: 'photos/a/1.jpg', w: 4, h: 3 }, { src: 'photos/a/2.jpg', w: 4, h: 3 }] }, now = { ...was, photos: [was.photos[1]] }
  const f = blank(was); f.photos = [...f.photos, { key: 'new', w: 4, h: 3, station: '', caption: '', auto: true, exif: {} } as never]
  const r = rebase(f, was as never, now as never)
  expect(r.form.photos.map(p => p.src ?? p.key)).toEqual(['photos/a/2.jpg', 'new'])
  expect(r.base.photos.map(p => p.src)).toEqual(['photos/a/2.jpg'])
})
