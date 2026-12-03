import { useEffect, useRef, useState } from 'react'
import type { CoefTrace } from '../../math/trace'
import { useStore } from '../../state/store'
import { palette, setupCanvas, useSize } from '../canvasUtil'
import { fmt } from '../../lib/format'

// Primero despacio (se ve cada producto), después acelera hasta completar los M términos.
const SLOW_TERMS = 10
const SLOW_MS = 3200
const FAST_MS = 4200

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** k (fraccionario) en función del tiempo transcurrido. */
function kAt(ms: number, M: number): number {
  if (ms <= SLOW_MS) return (ms / SLOW_MS) * SLOW_TERMS
  const u = Math.min(1, (ms - SLOW_MS) / FAST_MS)
  return SLOW_TERMS + (M - SLOW_TERMS) * u * u
}
function msAt(k: number, M: number): number {
  if (k <= SLOW_TERMS) return (k / SLOW_TERMS) * SLOW_MS
  return SLOW_MS + Math.sqrt((k - SLOW_TERMS) / (M - SLOW_TERMS)) * FAST_MS
}

/**
 * La suma (2/M) Σ g_k·base(n t_k) hecha término a término:
 *   arriba   g_k (la figura) y la onda base cos(n t) o sin(n t)
 *   al medio el producto de cada k (barra verde si suma, rosada si resta)
 *   abajo    la suma acumulada, que termina en Σ; por 2/M da el coeficiente
 * El punto k también se marca sobre la figura principal.
 */
export function SumAnimation(props: { tr: CoefTrace; v: string; arg: string; name: React.ReactNode; fnLabel: string }) {
  const { tr, v, arg, name, fnLabel } = props
  const M = tr.M
  const [box, size] = useSize<HTMLDivElement>()
  const ref = useRef<HTMLCanvasElement>(null)
  const theme = useStore((s) => s.theme)
  const setProbeK = useStore((s) => s.setProbeK)
  const [k, setK] = useState(reducedMotion() ? M : 0) // términos ya sumados (0..M)
  const [playing, setPlaying] = useState(!reducedMotion())
  const t0 = useRef(0)
  const kRef = useRef(k)
  kRef.current = k

  // nuevo coeficiente: volver a empezar
  useEffect(() => {
    const rm = reducedMotion()
    kRef.current = rm ? M : 0
    setK(kRef.current)
    setPlaying(!rm)
  }, [tr, M])

  useEffect(() => {
    if (!playing) return
    t0.current = performance.now() - msAt(kRef.current, M)
    let raf = 0
    const step = (now: number) => {
      const kk = Math.min(M, kAt(now - t0.current, M))
      setK(kk)
      if (kk >= M) setPlaying(false)
      else raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, tr])

  const done = k >= M
  const cur = Math.max(0, Math.min(M - 1, Math.ceil(k) - 1)) // último término sumado
  useEffect(() => {
    setProbeK(done || k === 0 ? null : cur)
  }, [cur, done, k, setProbeK])
  useEffect(() => () => setProbeK(null), [setProbeK])

  // dibujo
  useEffect(() => {
    const c = ref.current
    if (!c || size.w < 10) return
    const P = palette()
    const { w, h } = size
    const ctx = setupCanvas(c, w, h)
    const rows = tr.rows
    const L = 34, R = 10
    const pw = w - L - R
    const X = (i: number) => L + ((i + 0.5) / M) * pw
    const bands = [
      { y: 6, h: h * 0.34 },
      { y: h * 0.38, h: h * 0.3 },
      { y: h * 0.72, h: h * 0.26 },
    ]
    let gMax = 1e-9, pMax = 1e-9, cMin = 0, cMax = 0
    for (const r of rows) {
      gMax = Math.max(gMax, Math.abs(r.g))
      pMax = Math.max(pMax, Math.abs(r.product))
      cMin = Math.min(cMin, r.cumulative)
      cMax = Math.max(cMax, r.cumulative)
    }
    const cSpan = cMax - cMin || 1
    const mid = (b: { y: number; h: number }) => b.y + b.h / 2
    ctx.font = '11px system-ui, sans-serif'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    // ejes y nombres
    bands.forEach((b, i) => {
      ctx.strokeStyle = P.grid
      ctx.lineWidth = 1
      const y0 = i === 2 ? b.y + b.h - ((0 - cMin) / cSpan) * b.h : mid(b)
      ctx.beginPath(); ctx.moveTo(L, y0); ctx.lineTo(w - R, y0); ctx.stroke()
      ctx.fillStyle = P.muted
      ctx.fillText(['', '×', 'Σ'][i], 4, mid(b))
    })
    // 1. g_k y base
    const b0 = bands[0]
    const Yg = (val: number) => mid(b0) - (val / gMax) * (b0.h / 2 - 3)
    const Yb = (val: number) => mid(b0) - val * (b0.h / 2 - 3)
    ctx.lineWidth = 2
    ctx.strokeStyle = P.original
    ctx.beginPath()
    rows.forEach((r, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Yg(r.g)))
    ctx.stroke()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = P.series[1]
    ctx.globalAlpha = 0.85
    ctx.beginPath()
    rows.forEach((r, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Yb(r.basis)))
    ctx.stroke()
    ctx.globalAlpha = 1
    // 2. productos (hasta k)
    const b1 = bands[1]
    const Yp = (val: number) => mid(b1) - (val / pMax) * (b1.h / 2 - 2)
    const upto = Math.floor(k)
    const bw = Math.max(1, pw / M)
    for (let i = 0; i < upto; i++) {
      const p = rows[i].product
      ctx.fillStyle = p >= 0 ? P.accent : P.series[1]
      const y = Yp(p)
      ctx.fillRect(X(i) - bw / 2, Math.min(y, mid(b1)), bw, Math.abs(y - mid(b1)) || 0.5)
    }
    // 3. suma acumulada
    const b2 = bands[2]
    const Yc = (val: number) => b2.y + b2.h - ((val - cMin) / cSpan) * b2.h
    if (upto > 0) {
      ctx.strokeStyle = P.accent2
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let i = 0; i < upto; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Yc(rows[i].cumulative))
      ctx.stroke()
    }
    // línea de barrido en k
    if (!done && k > 0) {
      const xk = X(cur)
      ctx.strokeStyle = P.fg
      ctx.globalAlpha = 0.35
      ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(xk, 2); ctx.lineTo(xk, h - 2); ctx.stroke()
      ctx.globalAlpha = 1
      const r = rows[cur]
      const pts: [number, number, string][] = [
        [xk, Yg(r.g), P.fg],
        [xk, Yb(r.basis), P.series[1]],
        [xk, Yp(r.product), r.product >= 0 ? P.accent : P.series[1]],
        [xk, Yc(r.cumulative), P.accent2],
      ]
      for (const [x, y, col] of pts) {
        ctx.fillStyle = col
        ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill()
      }
    }
    if (done) {
      const y = Yc(tr.sum)
      ctx.fillStyle = P.accent2
      ctx.beginPath(); ctx.arc(X(M - 1), y, 4, 0, 7); ctx.fill()
      ctx.textAlign = 'right'
      ctx.font = '600 12px system-ui, sans-serif'
      ctx.fillText(`Σ = ${fmt(tr.sum, 4)}`, w - R - 8, y < b2.y + b2.h / 2 ? y + 12 : y - 12)
    }
  }, [k, size, tr, theme, done, cur, M])

  const r = tr.rows[cur]
  const isA0 = tr.kind === 'a' && tr.n === 0
  return (
    <section className="sum-anim" data-testid="sum-animation">
      <div className="row-between">
        <h3>La suma, término a término</h3>
        <div className="stepper">
          <button
            className="btn icon primary"
            onClick={() => {
              if (done) setK(0)
              setPlaying(!playing || done)
            }}
            aria-label={playing ? 'Pausar la suma' : 'Reproducir la suma'}
            data-testid="sum-play"
          >
            {playing ? '❚❚' : done ? '↺' : '▶'}
          </button>
        </div>
      </div>
      <div className="sum-legend">
        <span><i style={{ background: 'var(--original)' }} />{v}<sub>k</sub> (la figura)</span>
        {!isA0 && <span><i style={{ background: 'var(--s2)' }} />{fnLabel}</span>}
        <span><i style={{ background: 'var(--accent)' }} />producto &gt; 0</span>
        <span><i style={{ background: 'var(--s2)' }} />producto &lt; 0</span>
        <span><i style={{ background: 'var(--accent-2)' }} />suma acumulada</span>
      </div>
      <div ref={box} className="sum-canvas">
        <canvas ref={ref} role="img" aria-label="Animación de la suma del coeficiente" />
      </div>
      <input
        type="range"
        min={0}
        max={M}
        value={Math.round(k)}
        aria-label="Términos sumados"
        onChange={(e) => {
          setPlaying(false)
          setK(+e.target.value)
        }}
      />
      <div className={`sum-readout ${done ? 'done' : ''}`} aria-live="polite">
        {!done ? (
          k === 0 ? (
            <span className="muted">Pulsa ▶ para sumar los {M} productos uno por uno.</span>
          ) : (
            <>
              <span>k = <b>{cur}</b></span>
              <span>{arg}<sub>k</sub> = {fmt(r.t, 4)}</span>
              <span>{v}<sub>k</sub> = {fmt(r.g, 4)}</span>
              {!isA0 && <span>{fnLabel.replace('k', String(cur))} = {fmt(r.basis, 4)}</span>}
              <span className={r.product >= 0 ? 'pos' : 'neg'}>producto = {fmt(r.product, 4)}</span>
              <span>Σ = <b>{fmt(r.cumulative, 4)}</b></span>
            </>
          )
        ) : (
          <span className="final">
            {name} = <sup>2</sup>⁄<sub>{M}</sub> · Σ = <sup>2</sup>⁄<sub>{M}</sub> · ({fmt(tr.sum, 4)}) = <b>{fmt(tr.value)}</b> ✓
          </span>
        )}
      </div>
    </section>
  )
}
