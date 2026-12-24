import { useMemo, useRef, useState, useLayoutEffect } from 'react'
import { LocateFixed, Maximize, Minimize, Minus, Plus } from 'lucide-react'
import { Button } from './ui/button'
import type { Article, Neighbor } from './data'
import type { Copy } from './i18n'

// Stable normalized slots keep labels apart when a fresh sample replaces the last.
// High-degree titles are placed closer to the center.
const slots = [
  [28, 33],
  [67, 25],
  [73, 56],
  [34, 69],
  [51, 15],
  [20, 55],
  [60, 75],
  [13, 19],
  [39, 39],
  [86, 35],
  [83, 78],
  [36, 7],
  [47, 88],
  [9, 69],
  [62, 40],
  [76, 8],
  [23, 86],
  [90, 53],
  [12, 41],
  [67, 94],
  [25, 16],
  [87, 14],
  [47, 76],
  [8, 92],
]

type Point = { x: number; y: number }
const origin = { x: 0, y: 0, k: 1 }

type Props = {
  t: Copy
  center: Article
  nodes: Neighbor[]
  allNodes: Neighbor[]
  edges: [number, number][]
  onOpen: (title: string) => void
  expanded: boolean
  onExpand: () => void
  focus: number | null
  onFocus: (id: number | null) => void
}

function position(index: number, count: number) {
  if (count > 12) return slots[index]
  const angle = (2 * Math.PI * index) / count - Math.PI / 2
  const radius = count < 6 ? 30 : index % 2 ? 40 : 32
  return [50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius]
}

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(min, n), max)

export function Graph({
  t,
  center,
  nodes,
  allNodes,
  edges,
  onOpen,
  expanded,
  onExpand,
  focus,
  onFocus,
}: Props) {
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<Point | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState(origin)
  useLayoutEffect(() => {
    const initial = box.current!.getBoundingClientRect()
    setSize({ w: initial.width, h: initial.height })
    const observer = new ResizeObserver(([entry]) => {
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height })
    })
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  const { w, h } = size
  const compact = w < 620 || h < 450
  const scale = clamp(Math.min(w / 860, h / 580), 0.62, 1.15)
  const mid = { x: w / 2, y: h / 2 }
  const points = useMemo(() => {
    const map = new Map<number, Point>([[center.id, { x: w / 2, y: h / 2 }]])
    allNodes.forEach((node, i) => {
      const [px, py] = position(i, allNodes.length)
      map.set(node.id, { x: (w * px) / 100, y: ((h - 22) * py) / 100 + 5 })
    })
    return map
  }, [w, h, allNodes, center.id])
  const active = new Set([center.id, focus])
  const directions = new Set(edges.map(([a, b]) => a + ':' + b))
  if (focus)
    edges.forEach(([a, b]) => {
      if (a === focus) active.add(b)
      if (b === focus) active.add(a)
    })
  function zoom(factor: number, point: Point = mid) {
    setView((v) => {
      const k = clamp(v.k * factor, 0.65, 3)
      return {
        k,
        x: (point.x - mid.x) * (1 - k / v.k) + (v.x * k) / v.k,
        y: (point.y - mid.y) * (1 - k / v.k) + (v.y * k) / v.k,
      }
    })
  }
  const rootR = scale * 32
  const maxDegree = Math.max(1, ...allNodes.map((n) => n.degree))
  const controls = [
    { label: t.zoomIn, Icon: Plus, run: () => zoom(1.25), disabled: view.k >= 3 },
    { label: t.zoomOut, Icon: Minus, run: () => zoom(0.8), disabled: view.k <= 0.65 },
    { label: t.fit, Icon: LocateFixed, run: () => setView(origin) },
    { label: expanded ? t.details : t.expand, Icon: expanded ? Minimize : Maximize, run: onExpand },
  ]
  return (
    <>
      <div ref={box} className="graph-area">
        <svg
          className="canvas"
          role="group"
          tabIndex={0}
          onKeyDown={(e) => {
            const step = 36
            if (e.key === 'Home') setView(origin)
            else if (e.key === '+' || e.key === '=') zoom(1.25)
            else if (e.key === '-') zoom(0.8)
            else if (e.key.startsWith('Arrow'))
              setView((v) => ({
                ...v,
                x: v.x + (e.key === 'ArrowRight' ? -step : e.key === 'ArrowLeft' ? step : 0),
                y: v.y + (e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0),
              }))
            else return
            e.preventDefault()
          }}
          aria-label={t.graphName}
          onWheel={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            zoom(e.deltaY > 0 ? 0.92 : 1.09, { x: e.clientX - rect.x, y: e.clientY - rect.y })
          }}
          onPointerDown={(e) => {
            if ((e.target as Element).closest('[role=button]')) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { x: e.clientX - view.x, y: e.clientY - view.y }
          }}
          onPointerMove={(e) => {
            if (drag.current)
              setView({ ...view, x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })
          }}
          onLostPointerCapture={() => {
            drag.current = null
          }}
        >
          <g
            transform={`translate(${view.x + mid.x} ${view.y + mid.y}) scale(${view.k}) translate(${-mid.x} ${-mid.y})`}
          >
            <g className="peer-lines">
              {edges.map(([a, b]) => {
                if (a === center.id || b === center.id || (a > b && directions.has(b + ':' + a)))
                  return null
                const p = points.get(a)!,
                  q = points.get(b)!
                const dx = q.x - p.x,
                  dy = q.y - p.y
                return (
                  <path
                    key={a + '-' + b}
                    opacity={focus ? (focus === a || focus === b ? 0.95 : 0.06) : 0.36}
                    d={`M${p.x},${p.y} q${dx * 0.5 - dy * 0.12},${dy * 0.5 + dx * 0.12} ${dx},${dy}`}
                  />
                )
              })}
            </g>
            {nodes.map(({ id, kind }) => {
              const p = points.get(id)!
              const dx = p.x - mid.x,
                dy = p.y - mid.y
              const bend = id % 2 ? 0.12 : -0.12
              return (
                <path
                  key={id}
                  className={`spoke ${kind}`}
                  opacity={focus ? (focus === id ? 1 : 0.12) : 0.48}
                  d={`M${mid.x},${mid.y} q${dx * 0.5 - dy * bend},${dy * 0.5 + dx * bend} ${dx},${dy}`}
                />
              )
            })}
            {nodes.map(({ id, title, degree, kind }, i) => {
              const point = points.get(id)!
              const r = (7 + 11 * Math.sqrt(degree / maxDegree)) * scale
              const selected = id === focus
              const available = Math.min(point.x, w - point.x) * 2 - 4
              const chars = Math.max(
                7,
                Math.floor(Math.min(available, w * 0.19) / (compact ? 6 : 7.1)),
              )
              const label =
                [...title].length > chars
                  ? [...title]
                      .slice(0, chars - 1)
                      .join('')
                      .trimEnd() + '…'
                  : title
              const visible = !compact || i < (w < 430 ? 7 : 12) || selected || view.k > 1.35
              const name = visible && label !== title ? label + ' · ' + title : title
              const slot = allNodes.findIndex((n) => n.id === id)
              const above = allNodes.length > 12 && (slot === 8 || slot === 14)
              return (
                <g
                  key={id}
                  className={`dot-node ${kind}`}
                  transform={`translate(${point.x},${point.y})`}
                  role="button"
                  aria-label={name + ', ' + t[kind]}
                  tabIndex={0}
                  opacity={!focus || active.has(id) ? 1 : 0.3}
                  onClick={() => onOpen(title)}
                  onKeyDown={(e) => {
                    if (['Enter', ' '].includes(e.key)) {
                      e.preventDefault()
                      onOpen(title)
                    }
                  }}
                  onMouseEnter={() => onFocus(id)}
                  onMouseLeave={() => onFocus(null)}
                  onFocus={() => onFocus(id)}
                  onBlur={() => onFocus(null)}
                >
                  <title>
                    {title} · {t[kind]} · {degree} {t.links}
                  </title>
                  <circle r={Math.max(r + 5, 14)} fill="transparent" />
                  <circle
                    r={r + (selected ? 7 : 3.5)}
                    fill="currentColor"
                    opacity={selected ? 0.24 : 0.13}
                  />
                  <circle r={r} className="node-fill" />
                  <path
                    className="arrow"
                    aria-hidden="true"
                    transform={`rotate(${kind === 'mutual' ? 0 : kind === 'incoming' ? 135 : -45}) scale(${r / 14})`}
                    d={
                      kind === 'mutual'
                        ? 'M-8 0H8 M-4 -4L-8 0L-4 4 M4 -4L8 0L4 4'
                        : 'M-7 0H7 M1 -6L7 0L1 6'
                    }
                  />
                  {visible && (
                    <text
                      y={above ? -r - 8 : r + (compact ? 15 : 19)}
                      aria-hidden="true"
                      className={degree > maxDegree / 2 ? 'strong' : ''}
                    >
                      {label}
                    </text>
                  )}
                </g>
              )
            })}
            <g className="hub" transform={`translate(${mid.x},${mid.y})`}>
              <circle r={rootR + 16} className="halo" />
              <circle r={rootR + 7} className="orbit" />
              <circle r={rootR} className="core" />
              <text className="wiki" y={rootR * 0.38} style={{ fontSize: rootR * 1.16 }}>
                W
              </text>
              <text y={rootR + 30} className="root-title">
                {center.title.length > 20 ? center.title.slice(0, 18) + '…' : center.title}
              </text>
            </g>
          </g>
        </svg>
      </div>
      {focus && (
        <div className="focused-label floating" aria-hidden="true">
          {nodes.find((n) => n.id === focus)?.title}
        </div>
      )}
      <div className="map-tools floating">
        {controls.map(({ label, Icon, run, disabled }) => (
          <Button
            key={label}
            size="icon"
            title={label}
            aria-label={label}
            onClick={run}
            disabled={disabled}
          >
            <Icon size={18} />
          </Button>
        ))}
      </div>
    </>
  )
}
