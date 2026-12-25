import type { Article } from './data'
import {
  projection,
  type Position,
  type Camera,
  type Layout,
  type Tile,
  type Point,
  type Landmark,
} from './landscape'
import type { Page } from './networkData'

export const colors = [
  '#2674ed',
  '#0b9e8d',
  '#d86c30',
  '#9360dd',
  '#ce5080',
  '#4f9a35',
  '#2196c4',
  '#d09114',
]
export const tone = (zone: number) => colors[zone % colors.length]
export type Layer = 'incoming' | 'outgoing' | 'external' | 'low'
export type Hit = Position & Article & { zone: number; size?: number; sector?: number }
type Box = { x: number; y: number; w: number; h: number; hit?: Hit }
export type Scene = {
  marked?: Set<number>
  camera: Camera
  layout: Layout
  tile: Tile
  center?: Page
  neighbors: Page[]
  path: boolean
  labels: number
  edges: number
  layer: Layer
  highlight?: Hit
  isolate: boolean
  zone?: number
  preview?: number
  dark: boolean
}
export function selectVisible(s: Scene, w: number, h: number) {
  const { screen } = projection(s.camera, w, h)
  const show = (p: Point | Landmark) => {
    const { x, y } = screen(p)
    return x >= 0 && x < w && y >= 0 && y < h && (!s.isolate || (!s.center && p.zone === s.zone))
  }
  const value = (p: Point) => (s.layer === 'low' ? p.incoming : p[s.layer])
  const visible = s.tile.points.filter((p) => show(p) && (s.layer !== 'low' || p.incoming <= 1))
  visible.sort((a, b) => value(b) - value(a) || a.id - b.id)
  const landmarks =
    s.layer === 'low' || s.path
      ? []
      : (s.camera.k < 2.4 ? s.layout.groups : s.camera.k < 6 ? s.tile.regions : []).filter(show)
  return { visible, landmarks, value }
}
export function drawWorld(
  canvas: HTMLCanvasElement,
  s: Scene,
  { visible, landmarks, value }: ReturnType<typeof selectVisible>,
) {
  const { layout, tile, camera, edges, layer, center, path, neighbors, dark, highlight } = s
  const context = canvas.getContext('2d')
  if (!context) return
  const ctx = context
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(devicePixelRatio, 2)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const { screen } = projection(camera, w, h)
  const zone = highlight?.zone ?? s.preview ?? s.zone
  const zoom = camera.k
  const compact = w < 540
  const ink = dark ? '#f0f7ff' : '#122646',
    paper = dark ? '#0c182b' : '#f7faff'
  const hits: Hit[] = [],
    boxes: Box[] = []
  const bounds = canvas.getBoundingClientRect()
  canvas.parentElement?.querySelectorAll('.floating').forEach((el) => {
    const r = el.getBoundingClientRect()
    boxes.push({ x: r.x - bounds.x, y: r.y - bounds.y, w: r.width, h: r.height })
  })
  const pending: (() => void)[] = []
  const inside = ({ x, y }: Position) => x >= 0 && x < w && y >= 0 && y < h
  const circle = ({ x, y }: Position, r: number, fill: string, alpha = 1) => {
    ctx.globalAlpha = alpha
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  function curve(
    a: Position,
    b: Position,
    bend: number,
    color: string,
    width: number,
    alpha: number,
    arrow = false,
  ) {
    const dx = b.x - a.x,
      dy = b.y - a.y
    ctx.globalAlpha = alpha
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.quadraticCurveTo(a.x + dx / 2 - dy * bend, a.y + dy / 2 + dx * bend, b.x, b.y)
    ctx.stroke()
    if (arrow && Math.hypot(dx, dy) > 32) {
      const f = Math.min(0.5, (Math.min(w, h) * 0.29) / Math.hypot(dx, dy))
      const u = inside(a) ? f : inside(b) ? 1 - f : 0.5
      const offset = 2 * bend * u * (1 - u),
        tangent = 2 * bend * (1 - 2 * u)
      ctx.save()
      ctx.translate(a.x + dx * u - dy * offset, a.y + dy * u + dx * offset)
      ctx.rotate(Math.atan2(dy + dx * tangent, dx - dy * tangent))
      ctx.beginPath()
      ctx.moveTo(-4, -3)
      ctx.lineTo(3, 0)
      ctx.lineTo(-4, 3)
      ctx.fillStyle = color
      ctx.fill()
      ctx.restore()
    }
  }
  const groups = layout.groups
  const selected = new Set([center?.id, ...neighbors.map((n) => n.id)])
  const include = (p: Point) => layer !== 'low' || p.incoming <= 1
  const byId = new Map(tile.points.map((p) => [p.id, p]))
  const independent = !center && !path
  // Blend a soft footprint from the same sampled positions, never an inferred boundary.
  if (independent && zoom < 6 && layer !== 'low') {
    const radius = compact ? 6 : 12
    for (const p of visible) {
      if (zone != null && p.zone !== zone) continue
      circle(screen(p), radius, tone(p.zone), (dark ? 0.045 : 0.034) * Math.min(1, 6 - zoom))
    }
  }
  if (zoom < 2.4 && layer !== 'low' && !s.isolate) {
    for (const g of groups.slice(0, 24)) {
      const p = screen(g),
        r = (14 + Math.sqrt(g.size) * 0.23) * zoom
      const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
      gradient.addColorStop(0, tone(g.zone))
      gradient.addColorStop(1, tone(g.zone) + '00')
      ctx.globalAlpha = (dark ? 0.17 : 0.11) * Math.min(1, (2.4 - zoom) * 2)
      ctx.fillStyle = gradient
      ctx.fillRect(p.x - r, p.y - r, 2 * r, 2 * r)
    }
    if (independent)
      for (const [n, a, b] of layout.flows.slice(0, Math.floor(edges * 0.64))) {
        const active = zone === a || zone === b
        curve(
          screen(groups[a]),
          screen(groups[b]),
          0.19,
          tone(a),
          0.7 + Math.sqrt(n / layout.flows[0][0]) * 1.65,
          (active ? 0.85 : zone != null ? 0.06 : 0.46) * Math.min(1, (2.4 - zoom) * 2),
          true,
        )
      }
  }
  // Limit background spokes to repeated utility targets, leaving selected links intact.
  const spokes = new Map<number, number>()
  let lines = 0
  for (const p of visible) {
    const a = screen(p)
    const target = byId.get(p.peer)
    if (edges && target && include(target) && lines < edges * (zoom < 2.4 ? 6 : 15)) {
      const b = screen(target)
      if (inside(b) && Math.hypot(a.x - b.x, a.y - b.y) < w * (zoom < 2.4 ? 0.17 : 0.36)) {
        const active = p.id === highlight?.id || p.peer === highlight?.id
        const count = spokes.get(p.peer) ?? 0
        if (!active && count >= Math.ceil(edges / 3)) continue
        spokes.set(p.peer, count + 1)
        curve(
          a,
          b,
          0.065,
          tone(p.zone),
          active ? 1.8 : 0.65,
          active
            ? 0.94
            : zone != null && zone !== p.zone
              ? 0.025
              : independent
                ? dark
                  ? 0.29
                  : 0.22
                : 0.08,
          active,
        )
        lines++
      }
    }
  }
  for (const p of visible) {
    const a = screen(p)
    const emphasize = zone == null || p.zone === zone
    const radius =
      (compact ? 0.68 : 1) *
      ((zoom >= 6 ? 1.55 : 1.12) + Math.log2(1 + value(p)) * (zoom >= 6 ? 0.21 : 0.1))
    circle(a, radius, tone(p.zone), emphasize ? (independent ? 0.86 : 0.45) : 0.19)
    hits.push({ ...p, ...a })
  }
  const taken = new Set<number>()
  function label(p: Hit, priority = false, caption = '', color = tone(p.zone)) {
    if (!inside(p) || taken.has(p.id)) return
    const big = priority || p.size != null
    const major = !!p.size && p.size >= 30000
    const size = priority ? 16 : !p.size || compact ? 12 : major ? 17 : p.size >= 10000 ? 15 : 13
    ctx.font = (big ? 720 : 570) + ' ' + size + 'px Inter, sans-serif'
    const max = Math.min(w - 32, priority ? 230 : compact ? 155 : major ? 222 : 213)
    let text = p.title
    if (ctx.measureText(text).width > max) {
      const parts = Array.from(text)
      while (parts.length > 1 && ctx.measureText(parts.join('') + '…').width > max) parts.pop()
      text = parts.join('') + '…'
    }
    const tw = Math.max(ctx.measureText(text).width, caption.length * 7) + 12,
      th = caption ? size + 22 : size + 10
    const gap = s.marked?.has(p.id) ? 20 : 10
    const candidates = [
      [p.x - tw / 2, p.y + gap + 2],
      [p.x - tw / 2, p.y - gap - th],
      [p.x + gap, p.y - th / 2],
      [p.x - gap - tw, p.y - th / 2],
      [p.x + gap, p.y + gap],
      [p.x - tw - gap, p.y - th - gap],
      [p.x + gap, p.y - th - gap],
      [p.x - tw - gap, p.y + gap],
    ]
    if (path) candidates.unshift(...candidates.splice(2, 2))
    for (const [x, y] of candidates) {
      if (
        x < 4 ||
        y < 4 ||
        x + tw > w - 4 ||
        y + th > h - 4 ||
        boxes.some(
          (b) => x + tw + 5 > b.x && x < b.x + b.w + 5 && y + th + 4 > b.y && y < b.y + b.h + 4,
        )
      )
        continue
      boxes.push({ x, y, w: tw, h: th, hit: p })
      const font = ctx.font
      pending.push(() => {
        ctx.font = font
        ctx.globalAlpha = 1
        ctx.save()
        const badge = priority || (zoom < 2.4 && s.preview === p.zone) || highlight?.id === p.id
        if (badge) {
          ctx.fillStyle = priority ? ink : paper
          ctx.beginPath()
          ctx.roundRect(x, y, tw, th, 6)
          ctx.fill()
          ctx.strokeStyle = color
          ctx.lineWidth = 1.5
          ctx.stroke()
        }
        ctx.fillStyle = priority ? paper : ink
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'center'
        ctx.lineJoin = 'round'
        const line = (value: string, baseline: number) => {
          if (!badge) {
            ctx.lineWidth = 5
            ctx.strokeStyle = paper
            ctx.strokeText(value, x + tw / 2, baseline)
          }
          ctx.fillText(value, x + tw / 2, baseline)
        }
        line(text, y + size / 2 + 5)
        if (caption) {
          ctx.font = '600 11px Inter, sans-serif'
          if (!priority) ctx.fillStyle = dark ? '#b7cde9' : '#405578'
          line(caption, y + th - 8)
        }
        ctx.restore()
      })
      taken.add(p.id)
      break
    }
  }
  function pin(p: Hit, r: number) {
    if (s.marked?.has(p.id)) {
      ctx.globalAlpha = 1
      ctx.fillStyle = paper
      ctx.fillRect(p.x - r - 6, p.y - r - 6, 2 * r + 12, 2 * r + 12)
      ctx.strokeStyle = dark ? '#ffbf57' : '#a44b06'
      ctx.lineWidth = 3
      ctx.strokeRect(p.x - r - 5, p.y - r - 5, 2 * r + 10, 2 * r + 10)
    }
    circle(p, r + 5, tone(p.zone), 0.2)
    circle(p, r + 2, paper)
    circle(p, r, tone(p.zone))
    circle(p, 2, paper)
    hits.unshift(p)
  }
  const mark = (a: Article) => ({ ...a, ...layout.places[a.id], ...screen(layout.places[a.id]) })
  if (center) {
    const start = mark(center)
    neighbors.forEach((p, i) => {
      const a = path && i ? mark(neighbors[i - 1]) : start,
        b = mark(p)
      if (a.id === b.id || (!path && !edges)) return
      const incoming = !path && p.kind === 'incoming'
      ctx.setLineDash((path || incoming ? p.inVia : p.outVia) ? [5, 4] : [])
      curve(
        incoming ? b : a,
        incoming ? a : b,
        0.08,
        path ? ink : incoming ? '#d88522' : p.kind === 'mutual' ? '#327aff' : '#0aaf94',
        path ? 2.6 : inside(b) ? 1.8 : 1.25,
        path || p.id === highlight?.id ? 1 : inside(b) ? 0.9 : 0.44,
        true,
      )
      if (!path && p.kind === 'mutual') {
        ctx.setLineDash(p.inVia ? [5, 4] : [])
        curve(b, a, 0.08, '#327aff', 1.3, inside(b) ? 0.83 : 0.44, true)
      }
      ctx.setLineDash([])
    })
    if (s.marked?.size) {
      for (const row of [center, ...neighbors]) {
        if (!s.marked.has(row.id)) continue
        const hit = mark(row)
        boxes.push({ x: hit.x - 13, y: hit.y - 13, w: 26, h: 26, hit })
      }
    }
    pin(start, 8)
    label(start, true, path ? '1' : '')
    boxes.push({ x: start.x - 7, y: start.y - 7, w: 14, h: 14, hit: start })
    const pins = s.marked?.size
      ? [...neighbors].sort((a, b) => Number(s.marked!.has(b.id)) - Number(s.marked!.has(a.id)))
      : neighbors
    pins.forEach((p, i) => {
      if (p.id !== center.id) {
        const b = mark(p)
        pin(b, 5)
        if (path || taken.size < s.labels) label(b, path, path ? String(i + 1) : '')
      }
    })
  }
  if (highlight) pin(highlight, 6)
  // Reserve the largest marker centers before fitting captions around them.
  const markers = landmarks.map((g) => ({ ...g, ...screen(g) }))
  for (const g of markers.slice(0, Math.floor(s.labels * (compact ? 0.34 : 1)))) {
    boxes.push({ x: g.x - 4, y: g.y - 4, w: 8, h: 8, hit: g })
  }
  for (const g of markers) {
    const p = g
    if (
      taken.size < s.labels * (compact ? 0.34 : w < 780 ? 0.7 : 1) ||
      (zoom < 2.4 && s.preview === p.zone)
    ) {
      pin(p, compact ? 4 : g.size >= 30000 ? 7 : 5)
      label(
        p,
        false,
        (zoom < 2.4 ? '#' : document.documentElement.lang === 'tr' ? 'B' : 'R') +
          (zoom < 2.4 ? g.zone + 1 : g.sector + 1) +
          ' · ' +
          g.size.toLocaleString(document.documentElement.lang),
      )
    } else {
      circle(p, compact ? 1.4 : 2.4, tone(p.zone), 0.75)
      hits.unshift(p)
    }
  }
  if (!path && (zoom >= 6 || layer === 'low' || (zoom >= 2.4 && taken.size < 4))) {
    for (const p of visible.slice(0, 250)) {
      if (taken.size >= s.labels * (compact ? 0.55 : 1)) break
      if (!selected.has(p.id)) label({ ...p, ...screen(p) })
    }
  }
  for (const paint of pending) paint()
  ctx.globalAlpha = 1
  return { hits, boxes, visible }
}
export function pick(scene: ReturnType<typeof drawWorld>, x: number, y: number) {
  const label = scene?.boxes.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
  if (label) return label.hit
  let best = 100,
    hit: Hit | undefined
  for (const p of scene?.hits || []) {
    const d = (p.x - x) ** 2 + (p.y - y) ** 2
    if (d < best) {
      best = d
      hit = p
    }
  }
  return hit
}
export function minimap(
  canvas: HTMLCanvasElement,
  groups: Landmark[],
  camera: Camera,
  w: number,
  h: number,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, 150, 100)
  for (const p of groups) {
    ctx.fillStyle = tone(p.zone)
    ctx.beginPath()
    ctx.arc(p.x / 10000, p.y / 10000, 1.3 + Math.sqrt(p.size) * 0.016, 0, Math.PI * 2)
    ctx.fill()
  }
  const { world } = projection(camera, w, h)
  const start = world(0, 0),
    end = world(w, h)
  const left = Math.min(147, Math.max(1, start.x / 10000)),
    top = Math.min(97, Math.max(1, start.y / 10000))
  ctx.lineWidth = 2
  ctx.strokeStyle = getComputedStyle(canvas).color
  ctx.strokeRect(
    left,
    top,
    Math.max(2, Math.min(149, end.x / 10000) - left),
    Math.max(2, Math.min(99, end.y / 10000) - top),
  )
}
