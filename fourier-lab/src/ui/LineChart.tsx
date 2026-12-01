import { useEffect, useRef } from 'react'
import { cssVar, palette, setupCanvas, useSize } from './canvasUtil'

const resolve = (c: string) => (c.startsWith('var(') ? cssVar(c.slice(4, -1).trim()) : c)
import { useStore } from '../state/store'

export interface ChartSeries {
  y: ArrayLike<number>
  x?: ArrayLike<number>
  color?: string
  width?: number
  label?: string
  stem?: boolean
  dash?: number[]
}

interface Props {
  series: ChartSeries[]
  height?: number
  logY?: boolean
  xLabel?: string
  markerX?: number
  xTicks?: { v: number; label: string }[]
  ariaLabel: string
}

const niceTicks = (min: number, max: number, count = 4) => {
  const span = max - min || 1
  const step0 = span / count
  const mag = 10 ** Math.floor(Math.log10(step0))
  const step = [1, 2, 5, 10].map((f) => f * mag).find((s) => s >= step0) ?? step0
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v)
  return out
}

const short = (v: number) => {
  const a = Math.abs(v)
  if (a === 0) return '0'
  if (a >= 1000 || a < 0.01) return v.toExponential(0)
  return String(+v.toPrecision(3))
}

export function LineChart({ series, height = 160, logY, xLabel, markerX, xTicks, ariaLabel }: Props) {
  const [box, size] = useSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const theme = useStore((s) => s.theme)

  useEffect(() => {
    const c = canvas.current
    if (!c || size.w < 10) return
    const P = palette()
    const w = size.w
    const h = height
    const ctx = setupCanvas(c, w, h)
    const padL = 46, padR = 10, padT = 10, padB = xLabel ? 32 : 22

    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity
    for (const s of series) {
      for (let i = 0; i < s.y.length; i++) {
        const x = s.x ? s.x[i] : i
        let y = s.y[i]
        if (logY) {
          if (!(y > 0)) continue
          y = Math.log10(y)
        }
        if (!Number.isFinite(y)) continue
        xmin = Math.min(xmin, x); xmax = Math.max(xmax, x)
        ymin = Math.min(ymin, y); ymax = Math.max(ymax, y)
      }
      if (s.stem && !logY) { ymin = Math.min(ymin, 0); ymax = Math.max(ymax, 0) }
    }
    if (!Number.isFinite(xmin)) return
    if (ymax - ymin < 1e-12) { ymin -= 1; ymax += 1 }
    const yp = (ymax - ymin) * 0.08
    ymin -= yp; ymax += yp
    const X = (x: number) => padL + ((x - xmin) / (xmax - xmin || 1)) * (w - padL - padR)
    const Y = (y: number) => padT + (1 - (y - ymin) / (ymax - ymin)) * (h - padT - padB)

    ctx.font = '11px system-ui, sans-serif'
    ctx.lineWidth = 1
    // rejilla y ejes
    const yt = logY
      ? Array.from({ length: Math.floor(ymax) - Math.ceil(ymin) + 1 }, (_, i) => Math.ceil(ymin) + i)
      : niceTicks(ymin, ymax)
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    for (const v of yt) {
      ctx.strokeStyle = P.grid
      ctx.beginPath(); ctx.moveTo(padL, Y(v)); ctx.lineTo(w - padR, Y(v)); ctx.stroke()
      ctx.fillStyle = P.muted
      ctx.fillText(logY ? `1e${v}` : short(v), padL - 5, Y(v))
    }
    if (!logY && ymin < 0 && ymax > 0) {
      ctx.strokeStyle = P.muted
      ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(w - padR, Y(0)); ctx.stroke()
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    const xt = xTicks ?? niceTicks(xmin, xmax, 5).map((v) => ({ v, label: short(v) }))
    for (const t of xt) {
      if (t.v < xmin - 1e-9 || t.v > xmax + 1e-9) continue
      ctx.fillStyle = P.muted
      ctx.fillText(t.label, X(t.v), h - padB + 5)
    }
    if (xLabel) { ctx.fillText(xLabel, (padL + w - padR) / 2, h - 13) }

    if (markerX != null && markerX >= xmin && markerX <= xmax) {
      ctx.strokeStyle = P.warn
      ctx.setLineDash([4, 3])
      ctx.beginPath(); ctx.moveTo(X(markerX), padT); ctx.lineTo(X(markerX), h - padB); ctx.stroke()
      ctx.setLineDash([])
    }

    series.forEach((s, si) => {
      ctx.strokeStyle = s.color ? resolve(s.color) : P.series[si % P.series.length]
      ctx.lineWidth = s.width ?? 1.6
      ctx.setLineDash(s.dash ?? [])
      ctx.beginPath()
      let started = false
      for (let i = 0; i < s.y.length; i++) {
        const x = s.x ? s.x[i] : i
        let y = s.y[i]
        if (logY) { if (!(y > 0)) { started = false; continue } y = Math.log10(y) }
        if (s.stem) {
          ctx.moveTo(X(x), Y(logY ? ymin : 0)); ctx.lineTo(X(x), Y(y))
        } else if (!started) { ctx.moveTo(X(x), Y(y)); started = true }
        else ctx.lineTo(X(x), Y(y))
      }
      ctx.stroke()
      ctx.setLineDash([])
    })
  }, [series, size, height, logY, xLabel, markerX, xTicks, theme])

  const legend = series.filter((s) => s.label)
  return (
    <figure className="chart">
      <div ref={box} className="chart-box" style={{ height }}>
        <canvas ref={canvas} role="img" aria-label={ariaLabel} />
      </div>
      {legend.length > 0 && (
        <figcaption className="legend">
          {series.map((s, i) =>
            s.label ? (
              <span key={i}>
                <i style={{ background: s.color ?? `var(--s${(i % 5) + 1})` }} />
                {s.label}
              </span>
            ) : null,
          )}
        </figcaption>
      )}
    </figure>
  )
}
