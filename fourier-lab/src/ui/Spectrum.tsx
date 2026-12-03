import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../state/store'
import { palette, setupCanvas, useSize } from './canvasUtil'
import { fmt } from '../lib/format'

const GROW_MS = 700

/**
 * Espectro: una barra por cada n con el tamaño del término n (√(aₙ²+bₙ²), sumando x e y).
 * Las barras n ≤ m son las que entran en Sₘ. Escala logarítmica para que se vean las pequeñas.
 * Clic en una barra -> cálculo de ese coeficiente.
 */
export function Spectrum() {
  const an = useStore((s) => s.analysis)
  const m = useStore((s) => s.m)
  const theme = useStore((s) => s.theme)
  const openCoef = useStore((s) => s.openCoef)
  const [box, size] = useSize<HTMLDivElement>()
  const ref = useRef<HTMLCanvasElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const born = useRef(0)
  const shownM = useRef(m)

  const amp = useMemo(() => {
    if (!an) return null
    const A = new Float64Array(an.N + 1)
    for (let n = 1; n <= an.N; n++) {
      let s = 0
      for (const se of an.series) s += se.amp[n] * se.amp[n]
      A[n] = Math.sqrt(s)
    }
    return A
  }, [an])

  useEffect(() => {
    born.current = performance.now()
  }, [amp])

  useEffect(() => {
    let raf = 0
    const draw = (now: number) => {
      const c = ref.current
      if (!c || !amp || size.w < 10) return
      const P = palette()
      const { w, h } = size
      const ctx = setupCanvas(c, w, h)
      const N = amp.length - 1
      let max = 0
      for (let n = 1; n <= N; n++) max = Math.max(max, amp[n])
      const lo = Math.log10(Math.max(max, 1e-12)) - 4
      const hi = Math.log10(Math.max(max, 1e-12))
      const bw = w / N
      const grow = Math.min(1, (now - born.current) / GROW_MS)
      // la frontera m se desliza suavemente
      shownM.current += (m - shownM.current) * 0.25
      if (Math.abs(m - shownM.current) < 0.01) shownM.current = m
      const edge = shownM.current
      for (let n = 1; n <= N; n++) {
        const v = amp[n] > 0 ? (Math.log10(amp[n]) - lo) / (hi - lo) : 0
        const local = Math.max(0, Math.min(1, grow * 1.6 - (n / N) * 0.6))
        const bh = Math.max(1, Math.max(0, v) * (h - 4) * local)
        const x = (n - 1) * bw
        const on = n <= edge
        ctx.fillStyle = n === hover ? P.accent2 : on ? P.accent : P.muted
        ctx.globalAlpha = n === hover ? 1 : on ? 0.95 : 0.3
        ctx.fillRect(x + bw * 0.12, h - bh, Math.max(1, bw * 0.76), bh)
      }
      ctx.globalAlpha = 1
      // línea de corte m
      const xe = Math.min(w, edge * bw)
      ctx.strokeStyle = P.accent
      ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.moveTo(xe, 0); ctx.lineTo(xe, h); ctx.stroke()
      if (grow < 1 || shownM.current !== m) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [amp, m, size, theme, hover])

  const N = an?.N ?? 1
  const nAt = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.max(1, Math.min(N, Math.floor(((e.clientX - r.left) / r.width) * N) + 1))
  }
  return (
    <div className="spectrum" hidden={!an || !amp}>
      <div className="spectrum-head">
        <span>Espectro: tamaño de cada término n (escala log)</span>
        <span className="muted">
          {hover != null ? (
            <>
              n = <b>{hover}</b> · √(aₙ²+bₙ²) = <b>{amp ? fmt(amp[hover], 4) : ''}</b> · clic para ver el cálculo
            </>
          ) : (
            <>
              en Sₘ entran n = 1…<b>{m}</b>
            </>
          )}
        </span>
      </div>
      <div ref={box} className="spectrum-box">
        <canvas
          ref={ref}
          role="img"
          aria-label="Espectro de amplitudes"
          data-testid="spectrum"
          onPointerMove={(e) => setHover(nAt(e))}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => an && openCoef(nAt(e))}
        />
      </div>
    </div>
  )
}
