import { useRef, useState } from 'react'
import { LocateFixed, Minus, Plus } from 'lucide-react'
import type { Copy } from './i18n'
import type { Kind } from './data'
import { Button } from './ui/button'

export type Dot = {
  id: number
  title: string
  href: string
  note: string
  kind: Kind
  weight?: number
  resolved?: boolean
}
const home = { x: 0, y: 0, k: 1 }
const deg = Math.PI / 180
const crop = (s: string, n: number) =>
  Array.from(s).length <= n
    ? s
    : Array.from(s)
        .slice(0, n - 1)
        .join('') + '…'

export function project(dots: Dot[]) {
  return dots.map((dot, index) => {
    const count = dots.length
    const angle = ((360 * index) / count - 90) * deg
    const r = count <= 12 ? 1 : index % 2 === 0 ? 1 : 0.64
    const x = 300 * r * Math.cos(angle),
      y = 195 * r * Math.sin(angle)
    const distance = Math.hypot(x, y)
    return { ...dot, x, y, angle: Math.atan2(y, x) / deg, distance }
  })
}

export function NetworkMap({
  dots,
  title,
  note,
  t,
  overview,
}: {
  dots: Dot[]
  title: string
  note: string
  t: Copy
  overview: boolean
}) {
  const [view, set] = useState(home)
  const [hover, focus] = useState<number>()
  const drag = useRef<{
    x: number
    y: number
    ox: number
    oy: number
    scale: number
    moved: boolean
  } | null>(null)
  const points = project(dots)
  const max = Math.max(1, ...dots.map((d) => d.weight || 0))
  const zoom = (factor: number) =>
    set((v) => ({ ...v, k: Math.min(3, Math.max(0.75, v.k * factor)) }))
  const active = dots.find((d) => d.id === hover)
  return (
    <div className="network-map">
      <svg
        viewBox="-400 -265 800 530"
        role="group"
        aria-label={t.graph}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === '+' || e.key === '=') zoom(1.25)
          else if (e.key === '-') zoom(0.8)
          else if (e.key === 'Home') set(home)
          else if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key))
            set((v) => ({
              ...v,
              x: v.x + (e.key === 'ArrowRight' ? -40 : e.key === 'ArrowLeft' ? 40 : 0),
              y: v.y + (e.key === 'ArrowDown' ? -40 : e.key === 'ArrowUp' ? 40 : 0),
            }))
          else return
          e.preventDefault()
        }}
        onWheel={(e) => {
          if (!e.ctrlKey) zoom(e.deltaY > 0 ? 0.9 : 1.1)
        }}
        onPointerDown={(e) => {
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            ox: view.x,
            oy: view.y,
            scale: e.currentTarget.getScreenCTM()?.a || 1,
            moved: false,
          }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !e.buttons) return
          if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) {
            e.currentTarget.setPointerCapture(e.pointerId)
            d.moved = true
            set({
              ...view,
              x: d.ox + (e.clientX - d.x) / d.scale,
              y: d.oy + (e.clientY - d.y) / d.scale,
            })
          }
        }}
        onPointerCancel={() => (drag.current = null)}
        onClickCapture={(e) => {
          if (drag.current?.moved && e.detail) e.preventDefault()
          drag.current = null
        }}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {[1, 0.64].map((r) => (
            <ellipse
              key={r}
              rx={300 * r}
              ry={195 * r}
              fill="none"
              stroke="var(--line)"
              strokeDasharray="4 6"
            />
          ))}
          {points.map(
            (p) =>
              p.weight !== 0 && (
                <g
                  key={p.id}
                  className={'ray ' + p.kind}
                  transform={'rotate(' + p.angle + ')'}
                  opacity={hover === undefined || hover === p.id ? 1 : 0.22}
                >
                  <line
                    x1={34}
                    x2={p.distance - 13}
                    stroke="currentColor"
                    strokeDasharray={p.resolved ? '5 5' : undefined}
                    strokeWidth={
                      overview
                        ? 1 + 6 * Math.sqrt((p.weight || 0) / max)
                        : hover === p.id
                          ? 3
                          : 1.65
                    }
                    opacity=".58"
                  />
                  {p.kind !== 'incoming' && (
                    <path d="M-6 -5 L5 0 -6 5Z" transform={`translate(${p.distance * 0.75} 0)`} />
                  )}
                  {p.kind !== 'outgoing' && (
                    <path d="M6 -5 L-5 0 6 5Z" transform={`translate(${p.distance * 0.55} 0)`} />
                  )}
                </g>
              ),
          )}
          <circle r="49" fill="var(--tint)" stroke="var(--blue)" strokeOpacity=".3" />
          <circle r="35" fill="var(--primary)" />
          <text y="6" className="core-count">
            {note}
          </text>
          <rect
            x="-84"
            y="39"
            width="168"
            height="28"
            rx="8"
            fill="var(--paper)"
            stroke="var(--line)"
          />
          <text y="58">{crop(title, 21)}</text>
          {points.map((p, i) => {
            const show = dots.length <= 24 || i % 6 === 0
            const label = crop(p.title, dots.length > 12 ? 9 : 19)
            const width = Math.max(74, label.length * 8.2 + 20)
            return (
              <g key={p.id} transform={`translate(${p.x} ${p.y})`}>
                <a
                  href={p.href}
                  aria-label={label + ' ' + p.note + (label !== p.title ? ' · ' + p.title : '')}
                  className={'map-dot ' + p.kind}
                  onFocus={() => {
                    focus(p.id)
                    if (
                      Math.abs(view.x + p.x * view.k) > 370 ||
                      Math.abs(view.y + p.y * view.k) > 230
                    )
                      set(home)
                  }}
                  onBlur={() => focus(undefined)}
                  onMouseEnter={() => focus(p.id)}
                  onMouseLeave={() => focus(undefined)}
                >
                  <title>
                    {p.title} · {p.note}
                  </title>
                  <circle r={overview ? 23 : 16} fill="currentColor" opacity=".16" />
                  <circle
                    r={overview ? 14 : 9}
                    fill="currentColor"
                    stroke="var(--paper)"
                    strokeWidth={3}
                  />
                  {show && (
                    <g transform={`translate(0 ${p.y < -10 ? -1 : 1} )`}>
                      <rect
                        x={-width / 2}
                        y={p.y < -10 ? (overview ? -57 : -40) : 14}
                        width={width}
                        height={overview ? 42 : 25}
                        rx="7"
                        fill="var(--paper)"
                        stroke="var(--line)"
                      />
                      <text y={p.y < -10 ? (overview ? -40 : -23) : 31}>{label}</text>
                      {overview && (
                        <text className="sub-count" y={p.y < -10 ? -24 : 47}>
                          {p.note}
                        </text>
                      )}
                    </g>
                  )}
                </a>
              </g>
            )
          })}
        </g>
      </svg>
      <div className="camera">
        <Button size="icon" aria-label={t.zoomIn} onClick={() => zoom(1.25)}>
          <Plus />
        </Button>
        <Button size="icon" aria-label={t.zoomOut} onClick={() => zoom(0.8)}>
          <Minus />
        </Button>
        <Button size="icon" aria-label={t.reset} onClick={() => set(home)}>
          <LocateFixed />
        </Button>
      </div>
      {active && (
        <div className="map-hint">
          {active.title} · {active.note}
        </div>
      )}
    </div>
  )
}
