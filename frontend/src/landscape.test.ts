import { describe, expect, it } from 'vitest'
import { home, limitCamera, projection, validLayout, type Layout } from './landscape'
import { selectVisible, type Scene } from './drawWorld'
const marker = {
  id: 1,
  title: 'İstanbul',
  x: 750000,
  y: 500000,
  zone: 0,
  sector: 1,
  external: 1,
  peer: 0,
  size: 2,
}
const version = 'a'.repeat(64)
const layout: Layout = {
  method: 1,
  version,
  digest: version,
  zones: 1,
  sectors: 2,
  singles: 0,
  groups: [marker],
  places: { 1: marker },
  flows: [],
}
const model: Scene = {
  layout,
  tile: {
    regions: [marker],
    points: [
      { ...marker, incoming: 22, outgoing: 3 },
      { ...marker, id: 2, title: 'Iğdır', x: 10000, incoming: 0, outgoing: 1, zone: 1 },
    ],
  },
  camera: home,
  path: false,
  neighbors: [],
  labels: 15,
  edges: 40,
  layer: 'incoming',
  isolate: false,
  dark: false,
}
describe('snapshot map', () => {
  it('keeps projected locations stable across resizes and clamps tiles', () => {
    for (const [w, h] of [
      [320, 800],
      [1280, 720],
      [1480, 1000],
    ]) {
      for (const k of [1, 2.4, 6, 14, 128]) {
        const {
          screen,
          world,
          tile: [z, x, y],
        } = projection({ ...home, k }, w, h)
        const p = screen(marker)
        expect(world(p.x, p.y)).toEqual({ x: marker.x, y: marker.y })
        expect(Math.max(x, y)).toBeLessThan(2 ** z)
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(0)
      }
    }
    expect(limitCamera({ x: -10, y: 2e6, k: 500 })).toEqual({ x: 0, y: 1e6, k: 128 })
  })
  it('rejects invalid generations, coordinates, edges and missing selections', () => {
    expect(validLayout(layout, version, [marker])).toBe(true)
    expect(validLayout(layout, 'b'.repeat(64), [])).toBe(false)
    expect(validLayout({ ...layout, groups: [{ ...marker, x: -1 }] }, version, [])).toBe(false)
    expect(validLayout({ ...layout, flows: [[1, 0, 9]] }, version, [])).toBe(false)
    expect(validLayout(layout, version, [{ ...marker, id: 4 }])).toBe(false)
  })
  it('shares viewport and layer filtering with text while preserving isolation on hover', () => {
    const inspect = (props: Partial<Scene>) => selectVisible({ ...model, ...props }, 1200, 800)
    expect(inspect({}).visible.map((p) => p.id)).toEqual([1, 2])
    expect(inspect({ layer: 'low' }).visible.map((p) => p.id)).toEqual([2])
    expect(inspect({ isolate: true, zone: 0, preview: 1 }).visible.map((p) => p.id)).toEqual([1])
    expect(inspect({ camera: { ...home, k: 4 } }).landmarks).toEqual([marker])
    expect(inspect({ camera: { ...home, k: 12 } }).landmarks).toEqual([])
    expect(inspect({ camera: { ...home, k: 12 } }).visible.map((p) => p.id)).toEqual([1])
  })
})
