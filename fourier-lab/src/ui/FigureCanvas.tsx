import { useEffect, useMemo, useRef, useState } from 'react'
import { partial } from '../math/fourier'
import { complexPhasors, realPhasors, totalRadius, type Phasor } from '../math/epicycles'
import type { Analysis } from '../math/analysis'
import type { Pt } from '../geometry/resample'
import { useStore, type EpiStyle, type FigureView } from '../state/store'
import { palette, setupCanvas, useSize, type Palette } from './canvasUtil'
import { fmt } from '../lib/format'
import type { RGBAImage } from '../vision/pipeline'

const PAD = 30
const TWEEN_MS = 260
const INTRO_MS = 1100
const PEN_PERIOD_MS = 7000
const EPI_PERIOD_MS = 12000

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const easeOut = (u: number) => 1 - (1 - u) ** 3
const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2)

/** Escala del modo gráfica: x ∈ [−L, L] ocupa el ancho. Se usa igual para dibujar y para mostrar. */
const graphScale = (w: number, L: number) => (w - 2 * PAD) / (2 * L)

function drawGraphAxes(ctx: CanvasRenderingContext2D, _w: number, h: number, L: number, xs: number, ys: number, cx: number, P: Palette) {
  const cy = h / 2
  ctx.lineWidth = 1
  ctx.strokeStyle = P.grid
  ctx.font = '12px system-ui, sans-serif'
  ctx.fillStyle = P.muted
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  const labels = ['−π', '−π/2', '0', 'π/2', 'π']
  ;[-1, -0.5, 0, 0.5, 1].forEach((f, i) => {
    const X = cx + f * L * xs
    ctx.beginPath(); ctx.moveTo(X, PAD / 2); ctx.lineTo(X, h - PAD / 2); ctx.stroke()
    ctx.fillText(L === Math.PI ? labels[i] : fmt(f * L, 2), X, cy + 4)
  })
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  const step = Math.pow(10, Math.floor(Math.log10((h / 2 - PAD) / ys)))
  const left = cx - L * xs, right = cx + L * xs
  for (let v = -Math.floor((h / 2) / ys / step) * step; v * ys <= h / 2; v += step) {
    if (Math.abs(v) < 1e-9) continue
    const Y = cy - v * ys
    ctx.beginPath(); ctx.moveTo(left - 8, Y); ctx.lineTo(right + 8, Y); ctx.stroke()
    ctx.fillText(String(+v.toPrecision(2)), cx - 4, Y)
  }
  ctx.strokeStyle = P.muted
  ctx.beginPath(); ctx.moveTo(left - 8, cy); ctx.lineTo(right + 8, cy); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(cx, PAD / 2); ctx.lineTo(cx, h - PAD / 2); ctx.stroke()
}

function drawContourAxes(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, P: Palette, labels = true) {
  ctx.lineWidth = 1
  ctx.strokeStyle = P.grid
  ctx.strokeRect(cx - s, cy - s, 2 * s, 2 * s)
  ctx.beginPath(); ctx.moveTo(cx - s, cy); ctx.lineTo(cx + s, cy); ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy + s); ctx.stroke()
  if (!labels) return
  ctx.fillStyle = P.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText('1', cx + s - 10, cy + 3)
  ctx.fillText('1', cx + 3, cy - s + 2)
}

/** Polilínea de los índices [0, upto) (upto puede ser fraccionario). */
function path(ctx: CanvasRenderingContext2D, n: number, X: (i: number) => number, Y: (i: number) => number, upto = n, close = false) {
  ctx.beginPath()
  const last = Math.min(n, Math.floor(upto))
  for (let i = 0; i < last; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Y(i))
  const frac = upto - last
  if (last < n && last > 0 && frac > 0) {
    const j = last % n
    ctx.lineTo(X(last - 1) + (X(j) - X(last - 1)) * frac, Y(last - 1) + (Y(j) - Y(last - 1)) * frac)
  }
  if (close && upto >= n) ctx.closePath()
}

/** Trazo con halo: una pasada ancha y tenue y otra nítida. */
function glowStroke(ctx: CanvasRenderingContext2D, color: string, width: number, glow = true) {
  ctx.strokeStyle = color
  if (glow) {
    ctx.globalAlpha = 0.16
    ctx.lineWidth = width * 3.6
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  ctx.lineWidth = width
  ctx.stroke()
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, halo = true) {
  if (halo) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4)
    g.addColorStop(0, color)
    g.addColorStop(1, 'transparent')
    ctx.globalAlpha = 0.5
    ctx.fillStyle = g
    ctx.beginPath(); ctx.arc(x, y, r * 4, 0, 7); ctx.fill()
    ctx.globalAlpha = 1
  }
  ctx.fillStyle = color
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill()
}

/** Cadena de círculos. `vertical`: el término es la componente vertical (cadena de y o de f). */
function drawChain(
  ctx: CanvasRenderingContext2D,
  ph: Phasor[],
  t: number,
  x0: number,
  y0: number,
  s: number,
  P: Palette,
  color: string,
  orient: 'x' | 'y' | 'z',
): { x: number; y: number } {
  let x = x0, y = y0
  ctx.lineWidth = 1
  const maxR = ph.length ? ph[0].r : 1
  for (let i = 0; i < ph.length; i++) {
    const p = ph[i]
    const a = p.n * t - p.phase
    const c = Math.cos(a), sn = Math.sin(a)
    // x: horizontal = término; y: vertical (hacia arriba) = término; z: plano complejo (y hacia arriba)
    const dx = orient === 'y' ? sn * p.r * s : c * p.r * s
    const dy = orient === 'x' ? sn * p.r * s : orient === 'y' ? -c * p.r * s : -sn * p.r * s
    const R = p.r * s
    if (R > 0.6) {
      const k = Math.max(0.12, Math.sqrt(p.r / maxR))
      ctx.globalAlpha = 0.18 + 0.32 * k
      ctx.strokeStyle = P.muted
      ctx.beginPath(); ctx.arc(x, y, R, 0, 2 * Math.PI); ctx.stroke()
      ctx.globalAlpha = 0.55 + 0.45 * k
      ctx.strokeStyle = color
      ctx.lineWidth = i === 0 ? 2 : 1.3
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); ctx.stroke()
      ctx.lineWidth = 1
    }
    x += dx
    y += dy
  }
  ctx.globalAlpha = 1
  // centro del primer círculo
  ctx.fillStyle = P.muted
  ctx.beginPath(); ctx.arc(x0, y0, 2.5, 0, 7); ctx.fill()
  return { x, y }
}

function dashed(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string) {
  ctx.save()
  ctx.setLineDash([4, 4])
  ctx.strokeStyle = color
  ctx.globalAlpha = 0.7
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
  ctx.restore()
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left') {
  ctx.font = '600 12px system-ui, sans-serif'
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
}

/** Índice fraccionario de t en la malla t_k = −π + 2π(k + 0.5)/M. */
const tIndex = (t: number, M: number) => ((t + Math.PI) / (2 * Math.PI)) * M - 0.5

interface Live {
  analysis: Analysis | null
  m: number
  mode: 'contour' | 'graph'
  view: FigureView
  epiStyle: EpiStyle
  epiSpeed: number
  showOriginal: boolean
  probeK: number | null
  backdrop: { canvas: HTMLCanvasElement; w: number; h: number } | null
  size: { w: number; h: number }
}

function useBackdrop(image: RGBAImage | null, enabled: boolean) {
  return useMemo(() => {
    if (!image || !enabled || typeof document === 'undefined') return null
    const c = document.createElement('canvas')
    c.width = image.width
    c.height = image.height
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0)
    return { canvas: c, w: image.width, h: image.height }
  }, [image, enabled])
}

export function FigureCanvas() {
  const analysis = useStore((s) => s.analysis)
  const m = useStore((s) => s.m)
  const mode = useStore((s) => s.mode)
  const input = useStore((s) => s.input)
  const showOriginal = useStore((s) => s.showOriginal)
  const view = useStore((s) => s.view)
  const epiStyle = useStore((s) => s.epiStyle)
  const epiSpeed = useStore((s) => s.epiSpeed)
  const probeK = useStore((s) => s.probeK)
  const source = useStore((s) => s.source)
  const photoImage = useStore((s) => s.photo.image)
  const loadOrigin = useStore((s) => s.loadOrigin)
  const { setView, setEpiStyle, setEpiSpeed } = useStore.getState()
  const [box, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const stroke = useRef<Pt[] | null>(null)
  const activeId = useRef<number | null>(null)
  const [drawing, setDrawing] = useState(false)
  const drawEnabled = input === 'draw'
  const epi = view === 'epicycles' && !drawEnabled

  const backdrop = useBackdrop(photoImage, source.kind === 'photo' && !source.derived && mode === 'contour')

  const sums = useMemo(
    () => (analysis ? analysis.series.map((s) => partial(s.c, m, analysis.t)) : null),
    [analysis, m],
  )

  // ---- estado de la animación (fuera de React: se lee en cada cuadro) ----
  const live = useRef<Live>(null as unknown as Live)
  live.current = { analysis, m, mode, view: epi ? 'epicycles' : 'figure', epiStyle, epiSpeed, showOriginal, probeK, backdrop, size }
  const anim = useRef({
    analysis: null as Analysis | null,
    from: null as Float64Array[] | null,
    to: null as Float64Array[] | null,
    shown: null as Float64Array[] | null,
    tweenStart: 0,
    introStart: -1e9,
    epiT: -Math.PI,
    last: 0,
  })

  useEffect(() => {
    const A = anim.current
    const now = performance.now()
    if (!sums) {
      A.analysis = null
      A.to = A.from = A.shown = null
      return
    }
    if (A.analysis !== analysis || !A.shown || A.shown.length !== sums.length || reducedMotion()) {
      if (A.analysis !== analysis && !reducedMotion()) A.introStart = now
      A.analysis = analysis
      A.from = null
      A.to = sums
      A.shown = sums.map((s) => new Float64Array(s))
      return
    }
    // transición suave desde lo que se ve ahora
    A.from = A.shown.map((s) => new Float64Array(s))
    A.to = sums
    A.tweenStart = now
  }, [sums, analysis])

  // ---- bucle de dibujo ----
  useEffect(() => {
    let raf = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const c = canvas.current
      const L = live.current
      const A = anim.current
      if (!c || L.size.w < 10 || L.size.h < 10) return
      const dt = Math.min(100, now - (A.last || now))
      A.last = now
      // avanzar la transición
      if (A.from && A.to && A.shown) {
        const u = Math.min(1, (now - A.tweenStart) / TWEEN_MS)
        const e = easeOut(u)
        for (let v = 0; v < A.to.length; v++) {
          const f = A.from[v], to = A.to[v], sh = A.shown[v]
          for (let i = 0; i < sh.length; i++) sh[i] = f[i] + (to[i] - f[i]) * e
        }
        if (u >= 1) A.from = null
      }
      const P = palette()
      const { w, h } = L.size
      const ctx = setupCanvas(c, w, h)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'

      const pts = stroke.current
      if (pts) {
        drawLiveStroke(ctx, pts, L.mode, w, h, P)
        return
      }
      const an = L.analysis
      if (!an || !A.shown) {
        if (L.mode === 'graph') drawGraphAxes(ctx, w, h, Math.PI, graphScale(w, Math.PI), graphScale(w, Math.PI), w / 2, P)
        else drawContourAxes(ctx, w / 2, h / 2, (Math.min(w, h) / 2) * 0.84, P)
        return
      }
      if (L.view === 'epicycles') {
        A.epiT += (dt / EPI_PERIOD_MS) * 2 * Math.PI * L.epiSpeed
        if (A.epiT > Math.PI) A.epiT -= 2 * Math.PI
        drawEpicycles(ctx, an, A.shown, L, A.epiT, P)
      } else {
        const intro = Math.min(1, (now - A.introStart) / INTRO_MS)
        drawFigure(ctx, an, A.shown, L, intro < 1 ? easeInOut(intro) : 1, reducedMotion() ? -1 : (now % PEN_PERIOD_MS) / PEN_PERIOD_MS, P)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  // reiniciar los epiciclos en t = −π al entrar a la vista o cambiar de figura
  useEffect(() => {
    anim.current.epiT = -Math.PI
  }, [epi, analysis, epiStyle])

  const toLocal = (e: { clientX: number; clientY: number }): Pt => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawEnabled || activeId.current !== null) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // con el dedo basta touch-action: none; preventDefault en táctil hace que Chrome se trague el siguiente toque
    if (e.pointerType === 'mouse') {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId) // el dedo ya tiene captura implícita
    }
    activeId.current = e.pointerId
    stroke.current = [toLocal(e)]
    setDrawing(true)
  }
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId !== activeId.current || !stroke.current) return
    const evs = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]
    for (const ev of evs.length ? evs : [e.nativeEvent]) {
      const p = toLocal(ev)
      const q = stroke.current[stroke.current.length - 1]
      if (Math.hypot(p.x - q.x, p.y - q.y) >= 1.5) stroke.current.push(p)
    }
  }
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId !== activeId.current) return
    activeId.current = null
    const pts = stroke.current ?? []
    stroke.current = null
    setDrawing(false)
    if (mode === 'graph') {
      const L = Math.PI
      const xs = graphScale(size.w, L)
      const mathPts = pts.map((p) => ({ x: (p.x - size.w / 2) / xs, y: (size.h / 2 - p.y) / xs }))
      loadOrigin({ kind: 'draw', mode: 'graph', points: mathPts, label: 'Dibujo f(x)' })
    } else {
      loadOrigin({ kind: 'draw', mode: 'contour', points: pts, label: 'Dibujo' })
    }
  }

  const err = analysis ? analysis.err[Math.min(m, analysis.N)] : null
  const circles = analysis ? (analysis.mode === 'graph' ? Math.min(m, analysis.N) : epiStyle === 'xy' ? 2 * Math.min(m, analysis.N) : 2 * Math.min(m, analysis.N)) : 0
  return (
    <div ref={box} className={`stage ${drawEnabled ? 'drawable' : ''} ${epi ? 'epi' : ''}`}>
      <canvas
        ref={canvas}
        data-testid="figure-canvas"
        role="img"
        aria-label={epi ? 'Epiciclos: círculos que giran y dibujan la suma parcial' : 'Figura original y suma parcial'}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      {drawEnabled && !drawing && (
        <div className="hint">
          {mode === 'graph' ? 'Dibuja f(x) de izquierda a derecha' : 'Dibuja una figura: se cierra sola al soltar'}
        </div>
      )}
      {!drawEnabled && analysis && (
        <div className="stage-tools">
          <div className="seg small glass" role="radiogroup" aria-label="Vista">
            <button role="radio" aria-checked={!epi} className={!epi ? 'on' : ''} onClick={() => setView('figure')} data-testid="view-figure">
              Figura
            </button>
            <button role="radio" aria-checked={epi} className={epi ? 'on' : ''} onClick={() => setView('epicycles')} data-testid="view-epicycles" title="Epiciclos (E)">
              ◎ Epiciclos
            </button>
          </div>
          {epi && analysis.mode === 'contour' && (
            <div className="seg small glass" role="radiogroup" aria-label="Tipo de epiciclos">
              <button role="radio" aria-checked={epiStyle === 'xy'} className={epiStyle === 'xy' ? 'on' : ''} onClick={() => setEpiStyle('xy')} title="Una cadena para x(t) y otra para y(t): los aₙ, bₙ de la tabla">
                x e y
              </button>
              <button role="radio" aria-checked={epiStyle === 'complex'} className={epiStyle === 'complex' ? 'on' : ''} onClick={() => setEpiStyle('complex')} title="Una sola cadena en el plano complejo: z = x + iy">
                complejo
              </button>
            </div>
          )}
          {epi && (
            <div className="seg small glass" role="radiogroup" aria-label="Velocidad">
              {[0.25, 0.5, 1, 2].map((v) => (
                <button key={v} role="radio" aria-checked={epiSpeed === v} className={epiSpeed === v ? 'on' : ''} onClick={() => setEpiSpeed(v)}>
                  {v}×
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {analysis && !drawing && (
        <div className="stage-badge" data-testid="stage-badge">
          <span className="swatch accent" /> S<sub>{m}</sub>
          {showOriginal && !epi && (
            <>
              <span className="swatch original" /> original
            </>
          )}
          {epi && <span className="sep">{circles} círculos</span>}
          <span className="sep">ECM = {err != null ? fmt(err, 4) : '—'}</span>
        </div>
      )}
      {!analysis && !drawEnabled && <div className="hint">Elige una figura, dibuja o toma una foto</div>}
    </div>
  )
}

// ======================= dibujo =======================

function drawLiveStroke(ctx: CanvasRenderingContext2D, live: Pt[], mode: 'contour' | 'graph', w: number, h: number, P: Palette) {
  if (mode === 'graph') {
    const xs = graphScale(w, Math.PI)
    drawGraphAxes(ctx, w, h, Math.PI, xs, xs, w / 2, P)
  } else {
    drawContourAxes(ctx, w / 2, h / 2, (Math.min(w, h) / 2) * 0.84, P)
  }
  path(ctx, live.length, (i) => live[i].x, (i) => live[i].y)
  glowStroke(ctx, P.accent, 2.5)
  const end = live[live.length - 1]
  dot(ctx, end.x, end.y, 4, P.accent)
  // muestra cómo se cerrará
  if (mode === 'contour' && live.length > 1) {
    ctx.setLineDash([5, 5]); ctx.strokeStyle = P.muted; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(end.x, end.y); ctx.lineTo(live[0].x, live[0].y); ctx.stroke()
    ctx.setLineDash([])
  }
}

function graphLayout(an: Extract<Analysis, { mode: 'graph' }>, sums: Float64Array[], w: number, h: number) {
  const L = an.L
  const xs = graphScale(w, L)
  let ys = xs
  let maxAbs = 0
  for (const v of an.prep.f) maxAbs = Math.max(maxAbs, Math.abs(v))
  for (const v of sums[0]) maxAbs = Math.max(maxAbs, Math.abs(v))
  if (maxAbs * xs > h / 2 - PAD) ys = (h / 2 - PAD) / maxAbs
  return { L, xs, ys, cx: w / 2 }
}

function drawFigure(
  ctx: CanvasRenderingContext2D,
  an: Analysis,
  sums: Float64Array[],
  L: Live,
  intro: number,
  pen: number,
  P: Palette,
) {
  const { w, h } = L.size
  const M = an.M
  const upto = intro * M
  if (an.mode === 'graph') {
    const { xs, ys, cx } = graphLayout(an, sums, w, h)
    drawGraphAxes(ctx, w, h, an.L, xs, ys, cx, P)
    const X = (x: number) => cx + x * xs
    const Y = (y: number) => h / 2 - y * ys
    const { xs: xk, f } = an.prep
    const S = sums[0]
    if (L.showOriginal) {
      path(ctx, M, (i) => X(xk[i]), (i) => Y(f[i]), upto)
      ctx.strokeStyle = P.original; ctx.lineWidth = 4; ctx.stroke()
    }
    path(ctx, M, (i) => X(xk[i]), (i) => Y(S[i]), upto)
    glowStroke(ctx, P.accent, 2.5)
    if (intro < 1) {
      const i = Math.max(0, Math.min(M - 1, Math.floor(upto)))
      dot(ctx, X(xk[i]), Y(S[i]), 5, P.accent)
    } else if (pen >= 0) {
      const i = Math.floor(pen * M)
      dot(ctx, X(xk[i]), Y(S[i]), 3.5, P.accent)
    }
    if (L.probeK != null) drawProbe(ctx, X(xk[L.probeK]), Y(f[L.probeK]), `k = ${L.probeK}`, P)
    return
  }

  const s = (Math.min(w, h) / 2) * 0.84
  const X = (x: number) => w / 2 + x * s
  const Y = (y: number) => h / 2 - y * s
  drawContourAxes(ctx, w / 2, h / 2, s, P)
  const { x, y } = an.prep
  // foto de fondo, alineada con el contorno
  if (L.backdrop) {
    const { center, scale } = an.prep
    const k = s / scale
    ctx.globalAlpha = 0.38 * intro
    ctx.drawImage(L.backdrop.canvas, X((-0.5 - center.x) / scale), h / 2 + (-0.5 - center.y) * k, L.backdrop.w * k, L.backdrop.h * k)
    ctx.globalAlpha = 1
  }
  if (L.showOriginal) {
    path(ctx, M, (i) => X(x[i]), (i) => Y(y[i]), upto, true)
    ctx.strokeStyle = P.original; ctx.lineWidth = 4; ctx.stroke()
  }
  const [Sx, Sy] = sums
  path(ctx, M, (i) => X(Sx[i]), (i) => Y(Sy[i]), upto, true)
  glowStroke(ctx, P.accent, 2.5)

  if (intro < 1) {
    const i = Math.max(0, Math.min(M - 1, Math.floor(upto)))
    dot(ctx, X(Sx[i]), Y(Sy[i]), 5, P.accent)
    return
  }
  // punto de partida t = −π y sentido de recorrido
  const k = Math.min(24, M - 1)
  ctx.strokeStyle = P.warn; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(X(x[0]), Y(y[0])); ctx.lineTo(X(x[k]), Y(y[k])); ctx.stroke()
  drawArrowHead(ctx, X(x[k - 4]), Y(y[k - 4]), X(x[k]), Y(y[k]), P.warn)
  dot(ctx, X(x[0]), Y(y[0]), 5, P.warn, false)
  ctx.fillStyle = P.muted
  ctx.font = '12px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  ctx.fillText('t = −π', X(x[0]) + 8, Y(y[0]) - 4)
  if (pen >= 0) {
    const i = Math.floor(pen * M)
    dot(ctx, X(Sx[i]), Y(Sy[i]), 3.5, P.accent)
  }
  if (L.probeK != null) drawProbe(ctx, X(x[L.probeK]), Y(y[L.probeK]), `k = ${L.probeK}`, P)
}

function drawArrowHead(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string) {
  const a = Math.atan2(y2 - y1, x2 - x1)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x2 + 7 * Math.cos(a), y2 + 7 * Math.sin(a))
  ctx.lineTo(x2 + 6 * Math.cos(a + 2.3), y2 + 6 * Math.sin(a + 2.3))
  ctx.lineTo(x2 + 6 * Math.cos(a - 2.3), y2 + 6 * Math.sin(a - 2.3))
  ctx.closePath()
  ctx.fill()
}

function drawProbe(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, P: Palette) {
  ctx.save()
  ctx.strokeStyle = P.accent2
  ctx.globalAlpha = 0.5
  ctx.setLineDash([3, 4])
  ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 9999); ctx.moveTo(0, y); ctx.lineTo(9999, y); ctx.stroke()
  ctx.restore()
  ctx.strokeStyle = P.accent2
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke()
  dot(ctx, x, y, 4, P.accent2)
  ctx.font = '600 12px system-ui, sans-serif'
  ctx.fillStyle = P.accent2
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  ctx.fillText(text, x + 12, y - 8)
}

function drawEpicycles(ctx: CanvasRenderingContext2D, an: Analysis, sums: Float64Array[], L: Live, t: number, P: Palette) {
  const { w, h } = L.size
  const M = an.M
  const m = Math.min(L.m, an.N)
  const ti = tIndex(t, M) + 1 // cuántas muestras quedan detrás de t

  if (an.mode === 'graph') {
    const c = an.series[0].c
    const ph = realPhasors(c, m)
    const R = Math.min(totalRadius(ph), 3)
    let maxAbs = 0
    for (const v of sums[0]) maxAbs = Math.max(maxAbs, Math.abs(v))
    const unitsW = 2 * R + 0.5 + 2 * an.L
    const unitsH = 2 * Math.max(R + Math.abs(c.a[0] / 2), maxAbs) * 1.12
    const s = Math.min((w - 2 * PAD) / unitsW, (h - 2 * PAD) / unitsH)
    const ox = (w - unitsW * s) / 2
    const gx = ox + (2 * R + 0.5 + an.L) * s
    const X = (x: number) => gx + x * s
    const Y = (y: number) => h / 2 - y * s
    // ejes del gráfico
    ctx.strokeStyle = P.grid; ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(X(-an.L), Y(0)); ctx.lineTo(X(an.L), Y(0)); ctx.moveTo(X(0), PAD / 2); ctx.lineTo(X(0), h - PAD / 2)
    ctx.moveTo(X(-an.L), PAD / 2); ctx.lineTo(X(-an.L), h - PAD / 2); ctx.moveTo(X(an.L), PAD / 2); ctx.lineTo(X(an.L), h - PAD / 2); ctx.stroke()
    const { xs: xk } = an.prep
    const S = sums[0]
    path(ctx, M, (i) => X(xk[i]), (i) => Y(S[i]))
    ctx.globalAlpha = 0.18; ctx.strokeStyle = P.accent; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1
    path(ctx, M, (i) => X(xk[i]), (i) => Y(S[i]), ti)
    glowStroke(ctx, P.accent, 2.5)
    const tip = drawChain(ctx, ph, t, ox + R * s, Y(c.a[0] / 2), s, P, P.series[1], 'y')
    const px = X((an.L / Math.PI) * t)
    dashed(ctx, tip.x, tip.y, px, tip.y, P.accent2)
    dot(ctx, px, tip.y, 5, P.accent)
    label(ctx, 'f(x)', ox + R * s, PAD / 2 + 4, P.series[1], 'center')
    label(ctx, `x = ${fmt((an.L / Math.PI) * t, 2)}`, X(an.L), PAD / 2 + 4, P.muted, 'right')
    return
  }

  const [cx, cy] = [an.series[0].c, an.series[1].c]
  const [Sx, Sy] = sums
  const ax0 = cx.a[0] / 2, ay0 = cy.a[0] / 2

  if (L.epiStyle === 'complex') {
    const ph = complexPhasors(cx, cy, m)
    const cy0 = h / 2 + 18
    const s = (Math.min(w, h - 36) / 2) * 0.8
    const X = (x: number) => w / 2 + x * s
    const Y = (y: number) => cy0 - y * s
    drawContourAxes(ctx, w / 2, cy0, s, P, false)
    path(ctx, M, (i) => X(Sx[i]), (i) => Y(Sy[i]), M, true)
    ctx.globalAlpha = 0.16; ctx.strokeStyle = P.accent; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1
    path(ctx, M, (i) => X(Sx[i]), (i) => Y(Sy[i]), ti)
    glowStroke(ctx, P.accent, 2.5)
    const tip = drawChain(ctx, ph, t, X(ax0), Y(ay0), s, P, P.series[2], 'z')
    dot(ctx, tip.x, tip.y, 5, P.accent)
    label(ctx, `z(t) = x(t) + i·y(t)`, 14, 20, P.series[2])
    label(ctx, `t = ${fmt(t, 2)}`, w - PAD / 2, h - 14, P.muted, 'right')
    return
  }

  // dos cadenas: arriba la de x(t), a la izquierda la de y(t)
  const phx = realPhasors(cx, m)
  const phy = realPhasors(cy, m)
  const Rx = Math.min(totalRadius(phx), 1.6)
  const Ry = Math.min(totalRadius(phy), 1.6)
  const gap = 0.25
  const unitsW = 2 * Ry + gap + 2.2
  const unitsH = 2 * Rx + gap + 2.2
  const TOP = 46 // barra de herramientas
  const s = Math.min((w - PAD) / unitsW, (h - PAD - TOP) / unitsH)
  const ox = (w - unitsW * s) / 2
  const oy = TOP + (h - TOP - unitsH * s) / 2
  const fx0 = ox + (2 * Ry + gap + 1.1) * s
  const fy0 = oy + (2 * Rx + gap + 1.1) * s
  const X = (x: number) => fx0 + x * s
  const Y = (y: number) => fy0 - y * s
  drawContourAxes(ctx, fx0, fy0, s, P, false)
  path(ctx, M, (i) => X(Sx[i]), (i) => Y(Sy[i]), M, true)
  ctx.globalAlpha = 0.16; ctx.strokeStyle = P.accent; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1
  path(ctx, M, (i) => X(Sx[i]), (i) => Y(Sy[i]), ti)
  glowStroke(ctx, P.accent, 2.5)
  const tx = drawChain(ctx, phx, t, X(ax0), oy + Rx * s, s, P, P.series[0], 'x')
  const ty = drawChain(ctx, phy, t, ox + Ry * s, Y(ay0), s, P, P.series[1], 'y')
  dashed(ctx, tx.x, tx.y, tx.x, ty.y, P.series[0])
  dashed(ctx, ty.x, ty.y, tx.x, ty.y, P.series[1])
  dot(ctx, tx.x, ty.y, 5, P.accent)
  label(ctx, 'x(t)', X(ax0) - Rx * s - 8, oy + Rx * s, P.series[0], 'right')
  label(ctx, 'y(t)', ox + Ry * s, Y(ay0) - Ry * s - 10, P.series[1], 'center')
  label(ctx, `t = ${fmt(t, 2)}`, w - PAD / 2, h - 14, P.muted, 'right')
}
