// Synthetic primitive comparison only. No wiki traffic, labels or Sigma runtime.
import { chromium } from '@playwright/test'

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined })
try {
  for (const [width, height] of [
    [1366, 840],
    [390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    for (const n of [25, 250, 1000, 10000, 25000]) {
      for (const engine of ['svg', 'canvas', 'webgl']) {
        const result = await page.evaluate(
          async ({ n, engine }) => {
            const root = document.body
            root.replaceChildren()
            const w = innerWidth - 24,
              h = innerHeight - 24
            const frame = () =>
              new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            const measure = async (fn) => {
              const start = performance.now()
              fn()
              await frame()
              return +(performance.now() - start).toFixed(2)
            }
            function layout() {
              const points = new Float32Array(2 * n),
                edges = new Float32Array(12 * n)
              for (let i = 0; i < n; i++) {
                const a = i * 2.399963,
                  r = 0.9 * Math.sqrt(i / n)
                points[i * 2] = r * Math.cos(a)
                points[i * 2 + 1] = r * Math.sin(a)
              }
              for (let i = 0; i < 3 * n; i++) {
                const src = i % n,
                  dst = (src + 1 + Math.floor(i / n) * 7) % n
                edges.set(
                  [points[2 * src], points[2 * src + 1], points[2 * dst], points[2 * dst + 1]],
                  4 * i,
                )
              }
              return { points, edges }
            }
            const start = performance.now()
            for (let i = 0; i < 100; i++) layout()
            const layoutMs = +((performance.now() - start) / 100).toFixed(3)
            const { points, edges } = layout()
            let pan
            const draw = await measure(() => {
              if (engine === 'svg') {
                function element(name, attributes, parent) {
                  const el = document.createElementNS('http://www.w3.org/2000/svg', name)
                  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v)
                  parent.appendChild(el)
                  return el
                }
                const svg = element('svg', { width: w, height: h }, root)
                const layer = element('g', {}, svg)
                const x = (u) => ((1 + u) * w) / 2,
                  y = (v) => ((1 - v) * h) / 2
                for (let i = 0; i < edges.length; i += 4)
                  element(
                    'line',
                    {
                      x1: x(edges[i]),
                      y1: y(edges[i + 1]),
                      x2: x(edges[i + 2]),
                      y2: y(edges[i + 3]),
                      stroke: '#567',
                    },
                    layer,
                  )
                for (let i = 0; i < points.length; i += 2)
                  element('circle', { cx: x(points[i]), cy: y(points[i + 1]), r: 3 }, layer)
                pan = (offset) => layer.setAttribute('transform', 'translate(' + offset + ' 0)')
              } else if (engine === 'canvas') {
                const canvas = document.createElement('canvas')
                canvas.width = w
                canvas.height = h
                root.appendChild(canvas)
                const ctx = canvas.getContext('2d')
                if (!ctx) return
                pan = (offset) => {
                  ctx.clearRect(0, 0, w, h)
                  const x = (u) => ((1 + u) * w) / 2 + offset
                  const y = (v) => ((1 - v) * h) / 2
                  ctx.fillStyle = ctx.strokeStyle = '#567'
                  ctx.beginPath()
                  for (let i = 0; i < edges.length; i += 4) {
                    ctx.moveTo(x(edges[i]), y(edges[i + 1]))
                    ctx.lineTo(x(edges[i + 2]), y(edges[i + 3]))
                  }
                  ctx.stroke()
                  ctx.beginPath()
                  for (let i = 0; i < points.length; i += 2) {
                    const px = x(points[i]),
                      py = y(points[i + 1])
                    ctx.moveTo(px + 3, py)
                    ctx.arc(px, py, 3, 0, Math.PI * 2)
                  }
                  ctx.fill()
                }
                pan(0)
              } else {
                const canvas = document.createElement('canvas')
                canvas.width = w
                canvas.height = h
                root.appendChild(canvas)
                const gl = canvas.getContext('webgl')
                if (!gl) return
                const program = gl.createProgram()
                function shader(type, source) {
                  const code = gl.createShader(type)
                  gl.shaderSource(code, source)
                  gl.compileShader(code)
                  if (!gl.getShaderParameter(code, gl.COMPILE_STATUS)) throw Error('shader compile')
                  gl.attachShader(program, code)
                }
                shader(
                  gl.VERTEX_SHADER,
                  'attribute vec2 p; uniform float dx; void main(){gl_Position=vec4(p.x+dx,p.y,0.,1.);gl_PointSize=6.;}',
                )
                shader(
                  gl.FRAGMENT_SHADER,
                  'precision mediump float; void main(){gl_FragColor=vec4(.3,.4,.5,1.);}',
                )
                gl.linkProgram(program)
                if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('shader link')
                gl.useProgram(program)
                const p = gl.getAttribLocation(program, 'p'),
                  dx = gl.getUniformLocation(program, 'dx')
                gl.enableVertexAttribArray(p)
                gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
                const vertices = new Float32Array(edges.length + points.length)
                vertices.set(edges)
                vertices.set(points, edges.length)
                gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
                gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
                pan = (offset) => {
                  gl.clear(gl.COLOR_BUFFER_BIT)
                  gl.uniform1f(dx, (2 * offset) / w)
                  gl.drawArrays(gl.LINES, 0, edges.length / 2)
                  gl.drawArrays(gl.POINTS, edges.length / 2, n)
                  gl.finish()
                }
                pan(0)
              }
            })
            if (!pan) return { unavailable: true }
            const times = []
            for (let i = 0; i < 20; i++) times.push(await measure(() => pan(i % 2 ? -8 : 8)))
            return { layoutMs, draw, panP95: times.sort((a, b) => a - b)[18] }
          },
          { n, engine },
        )
        console.log(width, n, engine, result)
      }
    }
    await page.close()
  }
} finally {
  await browser.close()
}
