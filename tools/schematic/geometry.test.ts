import { expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import * as geometry from '../../src/lib/map/geometry'
import type { Schematic } from '../../src/lib/map/geometry'
import type { Network } from '../../src/lib/types'

test('label sides preserve pin and finite map-unit nudges', () => {
  expect(geometry.parseSide('e')).toEqual({ side: 'e', pin: 0, dx: 0, dy: 0 })
  expect(geometry.parseSide('ne1')).toEqual({ side: 'ne', pin: 1, dx: 0, dy: 0 })
  expect(geometry.parseSide('ne1:0.4,-0.2')).toEqual({ side: 'ne', pin: 1, dx: .4, dy: -.2 })
  expect(geometry.parseSide('sw12:-.5,+2')).toEqual({ side: 'sw', pin: 12, dx: -.5, dy: 2 })
})

test('invalid label directions, pins and nonfinite offsets fail explicitly', () => {
  for (const side of ['', 'ns', 'ene', 'e-1', 'e1.5', 'n:0', 'e:NaN,0', 'w:0,Infinity', 's:1e999,0', 'n9007199254740992']) {
    expect(() => geometry.parseSide(side), side).toThrow()
  }
})

test('label layout applies a nudge once to its baseline and collision box', () => {
  const label = geometry.labelLayout('A', 'e12:0.4,-0.2', 10, 20, 1, 2)
  expect(label.anchor).toBe('start')
  expect(label.x).toBeCloseTo(12.4)
  expect(label.ys[0]).toBeCloseTo(20.1)
  expect(label.box[0]).toBeCloseTo(12.4)
  expect(label.box[1]).toBeCloseTo(19.24)
  expect(label.box[2]).toBeCloseTo(.52)
  expect(label.box[3]).toBeCloseTo(1.12)
})

test('repeating a control point leaves the rounded path finite and unchanged', () => {
  const clean = geometry.fillet([[0, 0], [5, 0], [5, 5]])
  const repeated = geometry.fillet([[0, 0], [5, 0], [5, 0], [5, 5]])
  expect(repeated.every(q => Object.values(q).every(Number.isFinite))).toBe(true)
  expect(repeated).toEqual(clean)
})

test('an unconstrained right-angle corner uses one radius and tangent endpoints', () => {
  const points = geometry.fillet([[0, 0], [10, 0], [10, 10]])
  const arc = points.slice(1, -1)
  expect(arc[0].x).toBeCloseTo(7.8)
  expect(arc[0].y).toBeCloseTo(0)
  expect(arc.at(-1)!.x).toBeCloseTo(10)
  expect(arc.at(-1)!.y).toBeCloseTo(2.2)
  for (const q of arc) expect(Math.hypot(q.x - 7.8, q.y - 2.2)).toBeCloseTo(2.2)
})

test('live diagram and geographic samples stay finite and meet exactly at chain joins', () => {
  const root = new URL('../../', import.meta.url)
  const schematic = JSON.parse(readFileSync(new URL('public/data/schematic.json', root), 'utf8')) as Schematic
  const net = JSON.parse(readFileSync(new URL('public/data/network.json', root), 'utf8')) as Network
  const edges = geometry.buildEdges(schematic, new Map(net.stations.map(s => [s.id, s])))
  expect(edges).toHaveLength(573)
  const by = new Map(edges.map(e => [`${e.line}|${e.a}|${e.b}`, e]))
  for (const e of edges) expect([...e.d, ...e.g].every(Number.isFinite), `${e.line} ${e.a} ${e.b}`).toBe(true)
  for (const [line, chains] of Object.entries(schematic.lines)) for (const chain of chains) for (let i = 1; i < chain.length; i++) {
    const a = by.get(`${line}|${chain[i - 1].a}|${chain[i - 1].b}`)!
    const b = by.get(`${line}|${chain[i].a}|${chain[i].b}`)!
    for (const view of ['d', 'g'] as const) expect([...a[view].slice(-4)]).toEqual([...b[view].slice(0, 4)])
  }
})

test('a collapsed diagram edge and river reach remain finite', () => {
  const schematic: Schematic = {
    stations: { a: { p: [2, 3], d: 'e', g: 'e' }, b: { p: [2, 3], d: 'e', g: 'e' } },
    lines: { line: [[{ a: 'a', b: 'b', p: [2, 3, 0, 2, 3, 0] }]] },
    river: { d: [[[2, 3], [2, 3]]], g: [[[0, 51], [.01, 51]]] },
  }
  const stations = new Map([
    ['a', { id: 'a', name: 'A', lat: 51, lon: 0, lines: ['line'] }],
    ['b', { id: 'b', name: 'B', lat: 51, lon: .01, lines: ['line'] }],
  ])
  const [edge] = geometry.buildEdges(schematic, stations)
  expect([...edge.d, ...edge.g].every(Number.isFinite)).toBe(true)
  expect([...edge.d.slice(0, 2)]).toEqual([2, 3])
  expect([...edge.d.slice(-4, -2)]).toEqual([2, 3])
  const river = geometry.buildRiver(schematic)
  expect(river.d.length).toBe(river.g.length)
  expect([...river.d, ...river.g].every(Number.isFinite)).toBe(true)
})
