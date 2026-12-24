import type { Article } from './data'
export type Position = { x: number; y: number }
export type Place = Position & { zone: number; sector: number; external: number; peer: number }
type Evidence = Article & { members: number; total: number; item: string | null }
export type Landmark = Article & Place & { size: number; evidence?: Evidence[] }
export type Point = Place & Article & { incoming: number; outgoing: number }
export type Layout = {
  method: 1 | 2
  version: string
  digest: string
  zones: number
  sectors: number
  singles: number
  groups: Landmark[]
  centers?: [number, number][]
  flows: [number, number, number][]
  places: Record<number, Place>
}
export type Tile = { points: Point[]; regions: Landmark[] }
export type Camera = Position & { k: number }
export const home = { x: 750000, y: 500000, k: 1 }
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export const limitCamera = ({ x, y, k }: Camera) => ({
  x: clamp(x, 0, 1500000),
  y: clamp(y, 0, 1000000),
  k: clamp(k, 1, 128),
})
// Interpolate viewport spans. A zoom anchored to one point keeps it stationary.
// Pull back on long lateral jumps to retain context between distant selections.
export function flight(a: Camera, b: Camera, t: number): Camera {
  const p = t * t * (3 - 2 * t)
  const span = (1 - p) / a.k + p / b.k
  const distance = Math.hypot((b.x - a.x) / 1500000, (b.y - a.y) / 1000000)
  const extra = Math.max(0, distance - Math.max(1 / a.k, 1 / b.k))
  return {
    x: a.x + (b.x - a.x) * p,
    y: a.y + (b.y - a.y) * p,
    k: Math.max(1, 1 / (span + extra * 4 * p * (1 - p))),
  }
}
export function projection({ x, y, k }: Camera, w: number, h: number) {
  const scale = Math.min(w / 1500000, h / 1000000) * k
  const scaleY = scale * clamp((1.5 * h) / w, 1, 1.48)
  const world = (px: number, py: number) => ({
    x: x + (px - w / 2) / scale,
    y: y + (py - h / 2) / scaleY,
  })
  const screen = (p: Position) => ({ x: (p.x - x) * scale + w / 2, y: (p.y - y) * scaleY + h / 2 })
  const z = clamp(
    Math.floor(Math.log2(Math.min((scale * 1500000) / w, (scaleY * 1000000) / h))),
    0,
    6,
  )
  const start = world(0, 0),
    n = 2 ** z
  const tile = [
    z,
    clamp(Math.floor((start.x * n) / 1500000), 0, n - 1),
    clamp(Math.floor((start.y * n) / 1000000), 0, n - 1),
  ]
  return { screen, world, scale, scaleY, tile }
}

const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const valid = (p: Place) =>
  p &&
  [p.x, p.y, p.zone, p.sector, p.external, p.peer].every(count) &&
  p.x < 1500000 &&
  p.y < 1000000
const titleOK = (p: Article) =>
  count(p.id) &&
  p.id > 0 &&
  typeof p.title === 'string' &&
  p.title.length > 0 &&
  p.title.length <= 255
function validEvidence(g: Landmark) {
  const rows = g.evidence
  return (
    rows === undefined ||
    (Array.isArray(rows) &&
      rows.length <= 3 &&
      rows.every(
        (r) =>
          r &&
          titleOK(r) &&
          r.id <= 20000000 &&
          count(r.members) &&
          r.members >= 5 &&
          r.members <= g.size &&
          count(r.total) &&
          r.members <= r.total &&
          r.total <= 20000000 &&
          (r.item === null || (typeof r.item === 'string' && /^Q[1-9][0-9]{0,18}$/.test(r.item))),
      ) &&
      new Set(rows.map((r) => r.id)).size === rows.length)
  )
}
function check(groups: Landmark[], max: number) {
  return (
    Array.isArray(groups) &&
    groups.length <= max &&
    groups.every((p) => valid(p) && titleOK(p) && count(p.size) && p.size > 0 && validEvidence(p))
  )
}
export function validLayout(l: Layout, version: string, pages: Article[]) {
  return (
    (l.method === 1 || l.method === 2) &&
    l.version === version &&
    /^[a-f0-9]{64}$/.test(l.digest) &&
    [l.zones, l.sectors, l.singles].every(count) &&
    check(l.groups, 64) &&
    l.groups.every((g, i) => g.zone === i) &&
    (l.centers === undefined ||
      (Array.isArray(l.centers) &&
        l.centers.length === l.groups.length &&
        l.centers.every(
          (p) =>
            Array.isArray(p) &&
            p.length === 2 &&
            count(p[0]) &&
            p[0] < 1500000 &&
            count(p[1]) &&
            p[1] < 1000000,
        ))) &&
    Array.isArray(l.flows) &&
    l.flows.length <= 96 &&
    l.flows.every(([n, a, b]) => count(n) && n > 0 && a !== b && l.groups[a] && l.groups[b]) &&
    pages.every((p) => valid(l.places[p.id]))
  )
}
export async function fetchTile(layout: Layout, key: string, signal: AbortSignal): Promise<Tile> {
  const [z, x, y] = key.split(',')
  const params = new URLSearchParams({ version: layout.version, digest: layout.digest, z, x, y })
  const result = await fetch('/api/network/tiles?' + params, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
  })
  const data = await result.json()
  if (
    !result.ok ||
    data.version !== layout.version ||
    data.digest !== layout.digest ||
    !check(data.regions, 256) ||
    !Array.isArray(data.points) ||
    data.points.length > 4800
  )
    throw Error()
  const points = data.points.map((row: unknown[]) => {
    if (!Array.isArray(row) || row.length !== 10) throw Error()
    const [id, x, y, zone, sector, incoming, outgoing, external, peer, title] = row as [
      ...number[],
      string,
    ]
    const p = { id, x, y, zone, sector, incoming, outgoing, external, peer, title } as Point
    if (
      !valid(p) ||
      !titleOK(p) ||
      !count(p.incoming) ||
      !count(p.outgoing) ||
      p.external > p.outgoing
    )
      throw Error()
    return p
  })
  return { points, regions: data.regions }
}
