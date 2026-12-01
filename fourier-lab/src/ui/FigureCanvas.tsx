import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { partial } from '../math/fourier'
import type { Pt } from '../geometry/resample'
import { useStore } from '../state/store'
import { palette, setupCanvas, useSize, type Palette } from './canvasUtil'
import { fmt } from '../lib/format'

const PAD = 30

/** Escala del modo gráfica: x ∈ [−L, L] ocupa el ancho. Se usa igual para dibujar y para mostrar. */
const graphScale = (w: number, L: number) => (w - 2 * PAD) / (2 * L)

function drawGraphAxes(ctx: CanvasRenderingContext2D, w: number, h: number, L: number, ys: number, P: Palette) {
  const xs = graphScale(w, L)
  const cx = w / 2, cy = h / 2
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
  for (let v = -Math.floor((h / 2) / ys / step) * step; v * ys <= h / 2; v += step) {
    if (Math.abs(v) < 1e-9) continue
    const Y = cy - v * ys
    ctx.beginPath(); ctx.moveTo(PAD / 2, Y); ctx.lineTo(w - PAD / 2, Y); ctx.stroke()
    ctx.fillText(String(+v.toPrecision(2)), cx - 4, Y)
  }
  ctx.strokeStyle = P.muted
  ctx.beginPath(); ctx.moveTo(PAD / 2, cy); ctx.lineTo(w - PAD / 2, cy); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(cx, PAD / 2); ctx.lineTo(cx, h - PAD / 2); ctx.stroke()
}

function drawContourAxes(ctx: CanvasRenderingContext2D, w: number, h: number, s: number, P: Palette) {
  const cx = w / 2, cy = h / 2
  ctx.lineWidth = 1
  ctx.strokeStyle = P.grid
  ctx.strokeRect(cx - s, cy - s, 2 * s, 2 * s)
  ctx.beginPath(); ctx.moveTo(cx - s, cy); ctx.lineTo(cx + s, cy); ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy + s); ctx.stroke()
  ctx.fillStyle = P.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText('1', cx + s - 10, cy + 3)
  ctx.fillText('1', cx + 3, cy - s + 2)
}

function polyline(ctx: CanvasRenderingContext2D, n: number, X: (i: number) => number, Y: (i: number) => number, close: boolean) {
  ctx.beginPath()
  for (let i = 0; i < n; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Y(i))
  if (close) ctx.closePath()
  ctx.stroke()
}

export function FigureCanvas() {
  const analysis = useStore((s) => s.analysis)
  const m = useStore((s) => s.m)
  const mode = useStore((s) => s.mode)
  const input = useStore((s) => s.input)
  const showOriginal = useStore((s) => s.showOriginal)
  const theme = useStore((s) => s.theme)
  const loadOrigin = useStore((s) => s.loadOrigin)
  const [box, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const stroke = useRef<Pt[] | null>(null)
  const activeId = useRef<number | null>(null)
  const [drawing, setDrawing] = useState(false)
  const drawEnabled = input === 'draw'

  const sums = useMemo(
    () => (analysis ? analysis.series.map((s) => partial(s.c, m, analysis.t)) : null),
    [analysis, m],
  )

  const render = useCallback(() => {
    const c = canvas.current
    if (!c || size.w < 10 || size.h < 10) return
    const P = palette()
    const { w, h } = size
    const ctx = setupCanvas(c, w, h)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    const live = stroke.current

    if (mode === 'graph') {
      const L = analysis?.mode === 'graph' ? analysis.L : Math.PI
      const xs = graphScale(w, L)
      let ys = xs
      if (analysis?.mode === 'graph' && !live) {
        let maxAbs = 0
        for (const v of analysis.prep.f) maxAbs = Math.max(maxAbs, Math.abs(v))
        if (sums) for (const v of sums[0]) maxAbs = Math.max(maxAbs, Math.abs(v))
        if (maxAbs * xs > h / 2 - PAD) ys = (h / 2 - PAD) / maxAbs
      }
      drawGraphAxes(ctx, w, h, L, ys, P)
      const X = (x: number) => w / 2 + x * xs
      const Y = (y: number) => h / 2 - y * ys
      if (live) {
        ctx.strokeStyle = P.fg; ctx.lineWidth = 2.5
        polyline(ctx, live.length, (i) => live[i].x, (i) => live[i].y, false)
        return
      }
      if (analysis?.mode === 'graph' && sums) {
        const { xs: xk, f } = analysis.prep
        if (showOriginal) {
          ctx.strokeStyle = P.original; ctx.lineWidth = 4
          polyline(ctx, f.length, (i) => X(xk[i]), (i) => Y(f[i]), false)
        }
        ctx.strokeStyle = P.accent; ctx.lineWidth = 2.5
        polyline(ctx, f.length, (i) => X(xk[i]), (i) => Y(sums[0][i]), false)
      }
      return
    }

    const s = (Math.min(w, h) / 2) * 0.84
    const X = (x: number) => w / 2 + x * s
    const Y = (y: number) => h / 2 - y * s
    if (live) {
      ctx.strokeStyle = P.fg; ctx.lineWidth = 2.5
      polyline(ctx, live.length, (i) => live[i].x, (i) => live[i].y, false)
      // muestra cómo se cerrará
      if (live.length > 1) {
        ctx.setLineDash([5, 5]); ctx.strokeStyle = P.muted; ctx.lineWidth = 1.5
        ctx.beginPath(); ctx.moveTo(live[live.length - 1].x, live[live.length - 1].y); ctx.lineTo(live[0].x, live[0].y); ctx.stroke()
        ctx.setLineDash([])
      }
      return
    }
    drawContourAxes(ctx, w, h, s, P)
    if (analysis?.mode === 'contour' && sums) {
      const { x, y } = analysis.prep
      if (showOriginal) {
        ctx.strokeStyle = P.original; ctx.lineWidth = 4
        polyline(ctx, x.length, (i) => X(x[i]), (i) => Y(y[i]), true)
      }
      ctx.strokeStyle = P.accent; ctx.lineWidth = 2.5
      polyline(ctx, x.length, (i) => X(sums[0][i]), (i) => Y(sums[1][i]), true)
      // punto de partida t = −π y sentido de recorrido
      ctx.fillStyle = P.warn
      ctx.beginPath(); ctx.arc(X(x[0]), Y(y[0]), 5, 0, 2 * Math.PI); ctx.fill()
      const k = Math.min(24, x.length - 1)
      ctx.strokeStyle = P.warn; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(X(x[0]), Y(y[0])); ctx.lineTo(X(x[k]), Y(y[k])); ctx.stroke()
      ctx.fillStyle = P.muted
      ctx.font = '12px system-ui, sans-serif'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'bottom'
      ctx.fillText('t = −π', X(x[0]) + 8, Y(y[0]) - 4)
    }
  }, [analysis, sums, size, mode, showOriginal])

  useEffect(render, [render, theme, drawing])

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
    render()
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
  return (
    <div ref={box} className={`stage ${drawEnabled ? 'drawable' : ''}`}>
      <canvas
        ref={canvas}
        data-testid="figure-canvas"
        role="img"
        aria-label="Figura original y suma parcial"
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
      {analysis && !drawing && (
        <div className="stage-badge" data-testid="stage-badge">
          <span className="swatch accent" /> S<sub>{m}</sub>
          {showOriginal && (
            <>
              <span className="swatch original" /> original
            </>
          )}
          <span className="sep">ECM = {err != null ? fmt(err, 4) : '—'}</span>
        </div>
      )}
      {!analysis && !drawEnabled && <div className="hint">Elige una figura, dibuja o toma una foto</div>}
    </div>
  )
}
