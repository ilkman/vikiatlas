import { useEffect, useLayoutEffect, useState, useRef, type RefObject } from 'react'
import {
  Crosshair,
  LocateFixed,
  Maximize,
  Minimize,
  Minus,
  Plus,
  SlidersHorizontal,
} from 'lucide-react'
import { Button } from './ui/button'
import { link, type Page } from './networkData'
import {
  fetchTile,
  flight,
  home,
  projection,
  limitCamera,
  clamp,
  type Camera,
  type Landmark,
  type Layout,
  type Point,
  type Tile,
} from './landscape'
import { drawWorld, selectVisible, minimap, pick, tone, type Hit, type Layer } from './drawWorld'
import type { Copy, Language } from './i18n'
import { worldCopy } from './worldCopy'
import { SurveyLayer, useSurvey } from './Survey'

const empty: Tile = { points: [], regions: [] }
type Props = {
  date: string
  t: Copy
  lang: Language
  layout: Layout
  center?: Page
  neighbors: Page[]
  path: boolean
  memory: RefObject<Record<string, Camera>>
  focus?: Landmark
  choose: (g?: Landmark) => void
  preview?: number
}
export function World({
  date,
  t,
  lang,
  layout,
  center,
  neighbors,
  path,
  memory,
  focus,
  choose,
  preview,
}: Props) {
  const c = worldCopy[lang]
  const pages = center && !path ? [center, ...neighbors.slice(0, 24)] : []
  const survey = useSurvey(pages)
  const marked = survey.hits.map((p) => p.id).join(',')
  const root = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    mini = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof drawWorld>>(undefined)
  const drag = useRef<{ x: number; y: number; cam: Camera; moved: boolean } | null>(null)
  const frame = useRef(0)
  const address =
    layout.digest +
    ':' +
    (path ? 'path-' + neighbors.map((p) => p.id).join('-') : (center?.id ?? 'overview'))
  const [camera, move] = useState(memory.current[address] ?? memory.current.last ?? home)
  const [size, resize] = useState({ w: 1, h: 1 })
  const [labels, setLabels] = useState(15),
    [edges, setEdges] = useState(32)
  const [layer, setLayer] = useState<Layer>('incoming'),
    [isolate, setIsolate] = useState(false)
  const [hover, highlight] = useState<Hit>()
  const [full, expand] = useState(false)
  const [failed, fail] = useState(false),
    [attempt, retry] = useState(0)
  const [result, store] = useState<{ key: string; tile: Tile }>()
  const [listing, list] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [dark, theme] = useState(document.documentElement.classList.contains('dark'))
  const { w, h } = size
  const view = projection(camera, w, h),
    key = view.tile.join(',')
  const place = center && layout.places[center.id]
  const current = focus?.zone ?? place?.zone
  const level =
    isolate && center && !path
      ? c.neighborhood
      : path
        ? c.routes
        : camera.k < 2.4
          ? c.communities
          : camera.k < 6
            ? c.regions
            : c.articles
  const open = (id: number) => link({ view: 'article', id, version: layout.version })
  const target = path
    ? fitPath(layout, neighbors)
    : place
      ? { x: place.x, y: place.y, k: 14 }
      : home
  function fly(to: Camera, animate = true) {
    cancelAnimationFrame(frame.current)
    highlight(undefined)
    const end = limitCamera(to)
    if (
      (camera.x === end.x && camera.y === end.y && camera.k === end.k) ||
      !animate ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      move(end)
      return
    }
    const start = performance.now()
    const duration = Math.min(
      640,
      200 +
        85 * Math.abs(Math.log2(end.k / camera.k)) +
        240 * Math.min(1, Math.hypot(end.x - camera.x, end.y - camera.y) / 700000),
    )
    function tick(time: number) {
      const elapsed = clamp((time - start) / duration, 0, 1)
      move(elapsed === 1 ? end : flight(camera, end, elapsed))
      if (elapsed < 1) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }
  function reset() {
    choose()
    setIsolate(false)
    fly(home)
  }
  function zoom(factor: number, x = w / 2, y = h / 2, animate = true) {
    const p = view.world(x, y),
      k = clamp(camera.k * factor, 1, 128)
    fly(
      k === 1
        ? home
        : {
            k,
            x: p.x + ((camera.x - p.x) * camera.k) / k,
            y: p.y + ((camera.y - p.y) * camera.k) / k,
          },
      animate,
    )
  }
  useLayoutEffect(() => {
    const node = canvas.current!
    if (!node.getContext('2d')) fail(true)
    const update = () =>
      resize({ w: Math.max(node.clientWidth, 1), h: Math.max(node.clientHeight, 1) })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    const change = () => expand(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange', change)
    const styles = new MutationObserver(() =>
      theme(document.documentElement.classList.contains('dark')),
    )
    styles.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    fly(memory.current[address] ?? target)
    return () => {
      observer.disconnect()
      styles.disconnect()
      document.removeEventListener('fullscreenchange', change)
      cancelAnimationFrame(frame.current)
    }
  }, [])
  useEffect(() => {
    if (focus) {
      const [x, y] = layout.centers?.[focus.zone] ?? [focus.x, focus.y]
      fly({
        x,
        y,
        k: layout.centers ? clamp(3.2 * Math.sqrt(100000 / focus.size), 2.5, 5.5) : 3.5,
      })
      if (matchMedia('(max-width:980px)').matches) {
        canvas.current?.focus({ preventScroll: true })
        canvas.current?.scrollIntoView({ block: 'start' })
      }
    }
  }, [focus])
  useEffect(() => {
    const node = canvas.current!
    function wheel(e: WheelEvent) {
      if (
        !e.deltaY ||
        e.ctrlKey ||
        (e.deltaY > 0 && camera.k === 1) ||
        (e.deltaY < 0 && camera.k === 128)
      )
        return
      e.preventDefault()
      const r = node.getBoundingClientRect()
      zoom(
        Math.exp(-clamp(e.deltaY, -180, 180) * 0.0028),
        e.clientX - r.left,
        e.clientY - r.top,
        false,
      )
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  })
  useEffect(() => {
    const controller = new AbortController()
    if (!canvas.current?.getContext('2d')) return
    fail(false)
    const id = setTimeout(
      () => {
        fetchTile(layout, key, controller.signal)
          .then((tile) => {
            if (!controller.signal.aborted) {
              highlight(undefined)
              store({ key, tile })
            }
          })
          .catch(() => {
            if (!controller.signal.aborted) {
              store(undefined)
              fail(true)
            }
          })
      },
      result || center ? 95 : 0,
    )
    return () => {
      clearTimeout(id)
      controller.abort()
    }
  }, [layout, key, attempt])
  const tile = result?.tile ?? empty
  const model = {
    marked: new Set(survey.hits.map((p) => p.id)),
    camera,
    layout,
    tile,
    center,
    neighbors,
    path,
    labels,
    edges,
    layer,
    highlight: hover,
    isolate,
    zone: current,
    preview,
    dark,
  }
  const selection = selectVisible(model, w, h)
  useLayoutEffect(() => {
    if (Object.keys(memory.current).length > 32) memory.current = {}
    memory.current.last = memory.current[address] = camera
    scene.current = drawWorld(canvas.current!, model, selection)
    minimap(mini.current!, layout.groups, camera, w, h)
  }, [
    camera,
    layout,
    tile,
    center,
    neighbors,
    path,
    labels,
    edges,
    layer,
    hover,
    isolate,
    preview,
    current,
    dark,
    lang,
    size,
    toolsOpen,
    marked,
    memory,
  ])
  const controls = [
    { name: t.zoomIn, Icon: Plus, run: () => zoom(1.6), disabled: camera.k >= 128 },
    { name: t.zoomOut, Icon: Minus, run: () => zoom(1 / 1.6), disabled: camera.k <= 1 },
    { name: t.fit, Icon: LocateFixed, run: reset },
    ...(center && !path ? [{ name: c.selected, Icon: Crosshair, run: () => fly(target) }] : []),
    ...(document.fullscreenEnabled
      ? [
          {
            name: full ? c.exit : c.fullscreen,
            Icon: full ? Minimize : Maximize,
            run: () => {
              void (full ? document.exitFullscreen() : root.current!.requestFullscreen()).catch(
                () => expand(false),
              )
            },
          },
        ]
      : []),
  ]
  return (
    <>
      <div className="world" ref={root} data-ready={result?.key === key && !failed}>
        <canvas
          ref={canvas}
          tabIndex={0}
          role="group"
          aria-label={c.map + ' · ' + c.guide}
          onKeyDown={(e) => {
            const delta = 64 / view.scale,
              vertical = 64 / view.scaleY
            const actions: Record<string, () => void> = {
              ArrowLeft: () => fly({ ...camera, x: camera.x - delta }, false),
              ArrowRight: () => fly({ ...camera, x: camera.x + delta }, false),
              ArrowUp: () => fly({ ...camera, y: camera.y - vertical }, false),
              ArrowDown: () => fly({ ...camera, y: camera.y + vertical }, false),
              '+': () => zoom(1.6),
              '=': () => zoom(1.6),
              '-': () => zoom(1 / 1.6),
              Home: reset,
            }
            if (Object.hasOwn(actions, e.key)) {
              e.preventDefault()
              actions[e.key]()
            }
          }}
          onPointerDown={(e) => {
            if (e.button || !e.isPrimary) return
            cancelAnimationFrame(frame.current)
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { x: e.clientX, y: e.clientY, cam: camera, moved: false }
          }}
          onLostPointerCapture={() => (drag.current = null)}
          onPointerLeave={() => highlight(undefined)}
          onPointerMove={(e) => {
            if (!e.isPrimary) return
            const d = drag.current
            if (d) {
              const x = e.clientX - d.x,
                y = e.clientY - d.y
              if (Math.hypot(x, y) > 4) d.moved = true
              if (d.moved)
                fly({ ...d.cam, x: d.cam.x - x / view.scale, y: d.cam.y - y / view.scaleY }, false)
            } else {
              const box = e.currentTarget.getBoundingClientRect()
              highlight(pick(scene.current, e.clientX - box.x, e.clientY - box.y))
            }
          }}
          onPointerUp={(e) => {
            if (!drag.current || drag.current.moved || !e.isPrimary) return
            const box = e.currentTarget.getBoundingClientRect()
            const p = pick(scene.current, e.clientX - box.x, e.clientY - box.y)
            if (p?.size) {
              const g = (camera.k < 2.4 ? layout.groups : tile.regions).find((g) => g.id === p.id)
              if (g && (center || camera.k >= 2.4))
                fly({ x: g.x, y: g.y, k: camera.k < 2.4 ? 3.5 : 10 })
              if (g && !center && camera.k < 2.4) choose({ ...g })
            } else if (p) location.hash = open(p.id)
          }}
        />
        <div className="world-camera floating">
          {controls.map(({ name, Icon, run, disabled }) => (
            <Button
              size="icon"
              key={name}
              title={name}
              aria-label={name}
              onClick={run}
              disabled={disabled}
            >
              <Icon size={17} />
            </Button>
          ))}
        </div>
        <details
          className="world-layers floating"
          onToggle={(e) => setToolsOpen(e.currentTarget.open)}
        >
          <summary>
            <SlidersHorizontal size={15} />
            {c.layers}
          </summary>
          <label>
            {c.labels}
            <input
              type="range"
              min="0"
              max="40"
              value={labels}
              onChange={(e) => setLabels(+e.target.value)}
            />
          </label>
          <label>
            {c.edges}
            <input
              type="range"
              min="0"
              max="100"
              value={edges}
              onChange={(e) => setEdges(+e.target.value)}
            />
          </label>
          {(center || focus) && (
            <label>
              <input
                type="checkbox"
                checked={isolate}
                onChange={(e) => {
                  setIsolate(e.target.checked)
                  if (center && e.target.checked && !path)
                    fly(fitPath(layout, [center, ...neighbors]))
                }}
              />
              {c.isolation}
            </label>
          )}

          <p>{c.guide}</p>
        </details>
        <div className="world-scale floating">
          <b>{camera.k.toFixed(1)}×</b> {level}
          {!center && camera.k < 6 && <span> · {c.examples}</span>}
        </div>
        <canvas
          ref={mini}
          className="mini floating"
          width="150"
          height="100"
          aria-label={c.minimap}
          role="group"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key.startsWith('Arrow') || e.key === 'Home') {
              e.preventDefault()
              if (e.key === 'Home') reset()
              else
                fly(
                  {
                    ...camera,
                    k: Math.max(camera.k, 3),
                    x:
                      camera.x +
                      (e.key === 'ArrowLeft' ? -75000 : e.key === 'ArrowRight' ? 75000 : 0),
                    y:
                      camera.y + (e.key === 'ArrowUp' ? -50000 : e.key === 'ArrowDown' ? 50000 : 0),
                  },
                  false,
                )
            }
          }}
          onClick={(e) => {
            const b = e.currentTarget.getBoundingClientRect()
            fly({
              x: ((e.clientX - b.x) / b.width) * 1500000,
              y: ((e.clientY - b.y) / b.height) * 1000000,
              k: Math.max(3, camera.k),
            })
          }}
        />
        {hover && (
          <div className="world-tip">
            <span lang="tr">{hover.title}</span> · {c.community} #{hover.zone + 1}
            {hover.sector != null && (
              <>
                {' '}
                · {c.regions} {lang === 'tr' ? 'B' : 'R'}
                {hover.sector + 1}
              </>
            )}
          </div>
        )}
        {failed ? (
          <div className="world-feedback floating" role="alert">
            {c.tilesFailed} <Button onClick={() => retry(attempt + 1)}>{t.retry}</Button>
          </div>
        ) : (
          result?.key !== key && (
            <div className="world-feedback floating" role="status">
              {t.loading}
            </div>
          )
        )}
      </div>
      {focus && (
        <button
          className="evidence-jump"
          onClick={() => document.getElementById('community-evidence')?.focus()}
        >
          #{focus.zone + 1} · {c.evidence} ↓
        </button>
      )}
      <div className="world-foot">
        <label>
          {c.background}{' '}
          <select
            aria-label={c.background}
            value={layer}
            onChange={(e) => {
              highlight(undefined)
              setLayer(e.target.value as Layer)
            }}
          >
            {(['incoming', 'outgoing', 'external', 'low'] as const).map((x) => (
              <option key={x} value={x}>
                {x === 'incoming' || x === 'outgoing' ? t[x] : c[x]}
              </option>
            ))}
          </select>
        </label>
        <span>
          {c.sample} · {selection.visible.length.toLocaleString(lang)}
        </span>
        {center && !path && neighbors.length > 0 && (
          <Button
            size="sm"
            aria-pressed={isolate}
            onClick={() => {
              fly(isolate ? target : fitPath(layout, [center, ...neighbors]))
              setIsolate(!isolate)
            }}
          >
            {isolate ? c.selected : c.fitLinks}
          </Button>
        )}
        <Button size="sm" aria-expanded={listing} onClick={() => list(!listing)}>
          {c.nearby}
        </Button>
      </div>
      {pages.length > 0 && <SurveyLayer {...{ pages, date, t, lang }} model={survey} />}
      {listing && (
        <Visible
          {...{ t, lang, open }}
          points={selection.visible}
          landmarks={selection.landmarks}
          regions={camera.k >= 2.4}
          jump={(g) => {
            if (!center && camera.k < 2.4) choose({ ...g })
            else fly({ x: g.x, y: g.y, k: camera.k < 2.4 ? 3.5 : 10 })
            canvas.current?.focus()
          }}
          key={key + layer + isolate + selection.visible.length}
        />
      )}
      <details className="world-info">
        <summary>{c.branches}</summary>
        <p>
          {c.model} {layout.method === 2 ? c.method : c.original} {c.legendDegree} {c.legend}{' '}
          {c.guide}
        </p>
        <p>
          {layout.zones} {c.communities.toLocaleLowerCase(lang)} · {layout.singles} {c.lone} ·{' '}
          {layout.sectors.toLocaleString(lang)} {c.regions.toLocaleLowerCase(lang)} ·{' '}
          {layout.digest.slice(0, 12)}
        </p>
        <h3>
          {c.flow} · {layout.flows.length}
        </h3>
        <div className="flow-list">
          {layout.flows.map(([n, a, b]) => (
            <div key={a + '-' + b}>
              #{a + 1} {layout.groups[a].title} → #{b + 1} {layout.groups[b].title} ·{' '}
              {n.toLocaleString(lang)}
            </div>
          ))}
        </div>
      </details>
    </>
  )
}

function fitPath(layout: Layout, pages: Page[]) {
  const xs = pages.map((p) => layout.places[p.id].x),
    ys = pages.map((p) => layout.places[p.id].y)
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys)
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    k: clamp(0.65 / Math.max((right - left) / 1500000, (bottom - top) / 1000000, 0.05), 1, 12),
  }
}
function Visible({
  points,
  landmarks,
  regions,
  jump,
  open,
  t,
  lang,
}: {
  landmarks: Landmark[]
  regions: boolean
  jump: (g: Landmark) => void
  points: Point[]
  open: (id: number) => string
  t: Copy
  lang: Language
}) {
  const c = worldCopy[lang]
  const [q, set] = useState(''),
    [offset, page] = useState(0)
  const matches = points.filter((p) =>
    p.title.toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr')),
  )
  return (
    <div className="visible-list">
      <p>
        {c.sampleNote} {c.bias}
      </p>
      {!!landmarks.length && (
        <details>
          <summary>
            {regions ? c.regions : c.communities} · {landmarks.length}
          </summary>
          {landmarks.map((g) => (
            <button key={g.id} onClick={() => jump(g)}>
              {regions ? (lang === 'tr' ? 'B' : 'R') : '#'}
              {(regions ? g.sector : g.zone) + 1} · {g.title} ({g.size.toLocaleString(lang)})
            </button>
          ))}
        </details>
      )}
      <input
        aria-label={c.filter}
        placeholder={c.filter}
        value={q}
        onChange={(e) => {
          set(e.target.value)
          page(0)
        }}
      />
      <div className="net-rows">
        {matches.slice(offset, offset + 24).map((p) => (
          <a key={p.id} href={open(p.id)}>
            <strong>{p.title}</strong>
            <span>
              {c.community} #{p.zone + 1} · ← {p.incoming} · → {p.outgoing} · {c.external}{' '}
              {p.external}
            </span>
          </a>
        ))}
      </div>
      {!matches.length && <p>{c.noLinks}</p>}
      {offset > 0 && <Button onClick={() => page(offset - 24)}>{t.prev}</Button>}
      {offset + 24 < matches.length && <Button onClick={() => page(offset + 24)}>{t.next}</Button>}
    </div>
  )
}
export function Evidence({ g, lang, version }: { g: Landmark; lang: Language; version: string }) {
  const c = worldCopy[lang],
    rows = g.evidence
  const fmt = (n: number) => n.toLocaleString(lang)
  return (
    <section tabIndex={-1} id="community-evidence" className="map-evidence">
      <h3>
        {c.community} #{g.zone + 1} · {fmt(g.size)} {c.articles.toLocaleLowerCase(lang)}
      </h3>
      <p>
        {c.examples} ·{' '}
        <a lang="tr" href={link({ view: 'article', id: g.id, version })}>
          {g.title}
        </a>
      </p>
      {!rows?.length ? (
        <p>{rows ? c.missing : c.unavailable}</p>
      ) : (
        <>
          <div>
            <strong>{c.evidence}</strong>
            <span>{c.memberCount}</span>
          </div>
          {rows.map((r) => (
            <div key={r.id}>
              <span>
                <a lang="tr" href={link({ view: 'category', id: r.id, version })}>
                  {r.title}
                </a>
                {r.item && (
                  <>
                    {' '}
                    ·{' '}
                    <a
                      href={'https://www.wikidata.org/wiki/' + r.item}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {r.item} ↗
                    </a>
                  </>
                )}
                <br />
                {c.allMembers} · {fmt(r.total)}
              </span>
              <span>
                <strong>
                  {(r.members / g.size).toLocaleString(lang, {
                    style: 'percent',
                    maximumFractionDigits: 2,
                  })}
                </strong>
                <br />
                {fmt(r.members)} / {fmt(g.size)}
              </span>
            </div>
          ))}
          {rows.every((r) => 10 * r.members < g.size) && (
            <p>
              <strong>{c.weak}</strong>
            </p>
          )}
          <p>{c.categoryNote}</p>
        </>
      )}
    </section>
  )
}
export function Communities({
  layout,
  lang,
  focus,
  choose,
  preview,
}: {
  layout: Layout
  lang: Language
  focus?: Landmark
  choose: (p: Landmark) => void
  preview: (zone?: number) => void
}) {
  const c = worldCopy[lang]
  return (
    <div className="net-card communities">
      <h2>
        {c.communities} <span>{layout.zones}</span>
      </h2>
      <p>{c.note}</p>
      {focus && <Evidence g={focus} lang={lang} version={layout.version} />}
      <small>
        {c.examples} · {c.examplesLimit} {layout.groups.length}
      </small>
      <div>
        {layout.groups.map((g, i) => (
          <button
            key={g.id}
            aria-pressed={focus?.id === g.id}
            onMouseEnter={() => preview(i)}
            onMouseLeave={() => preview()}
            onFocus={() => preview(i)}
            onBlur={() => preview()}
            onClick={() => choose({ ...g })}
          >
            <i style={{ background: tone(i) }} />
            {i + 1}
            <strong lang="tr">{g.title}</strong>
            <span>{g.size.toLocaleString(lang)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
