import { useEffect, useRef } from 'react'
import type { Analysis, SeriesData } from '../../math/analysis'
import { useStore } from '../../state/store'
import { palette, setupCanvas, useSize } from '../canvasUtil'
import { imageToCanvas } from '../../camera/image'
import type { RGBAImage } from '../../vision/pipeline'
import { fmtTex } from '../../lib/format'

export const PI_TICKS = [
  { v: -Math.PI, label: '−π' },
  { v: -Math.PI / 2, label: '−π/2' },
  { v: 0, label: '0' },
  { v: Math.PI / 2, label: 'π/2' },
  { v: Math.PI, label: 'π' },
]

/** Nombre de la variable en LaTeX y argumento de la serie. */
export function varInfo(an: Analysis, s: SeriesData) {
  const graph = an.mode === 'graph'
  return {
    v: graph ? 'f' : s.name, // x, y o f
    arg: graph ? 'x' : 't', // f(x) o x(t)
    fx: graph ? 'f(x)' : `${s.name}(t)`,
  }
}

/** "\cos 3t", "\sin t" */
export const trigTex = (fn: 'cos' | 'sin', n: number, arg: string) => `\\${fn} ${n === 1 ? '' : n}${arg}`

/** Término a_n cos(nt) + b_n sin(nt) con signos bien puestos. */
export function termTex(a: number, b: number, n: number, arg: string, first = false) {
  const part = (v: number, fn: 'cos' | 'sin', lead: boolean) => {
    const sign = v < 0 ? '-' : lead ? '' : '+'
    return `${sign} ${fmtTex(Math.abs(v), 4)}\\,${trigTex(fn, n, arg)}`
  }
  return `${part(a, 'cos', first)} ${part(b, 'sin', false)}`
}

export function Seg<T extends string | number>(props: {
  value: T
  options: { v: T; label: React.ReactNode }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div className="seg small" role="radiogroup" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          key={String(o.v)}
          role="radio"
          aria-checked={props.value === o.v}
          className={props.value === o.v ? 'on' : ''}
          onClick={() => props.onChange(o.v)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function StageImage(props: {
  image: RGBAImage
  label: string
  info: string
  /** al tocar la imagen: coordenadas en píxeles de la imagen */
  onPick?: (p: { x: number; y: number }) => void
  seed?: { x: number; y: number } | null
  /** orden en la galería (para la animación escalonada) */
  index?: number
}) {
  const { image, label, info, onPick, seed, index = 0 } = props
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) imageToCanvas(image, ref.current)
  }, [image])
  return (
    <figure className={`stage-img ${onPick ? 'pickable' : ''}`} style={{ '--i': index } as React.CSSProperties}>
      <div className="stage-img-box">
        <canvas
          ref={ref}
          role="img"
          aria-label={label}
          data-testid={`stage-${label}`}
          onClick={(e) => {
            if (!onPick) return
            const r = e.currentTarget.getBoundingClientRect()
            onPick({ x: ((e.clientX - r.left) / r.width) * image.width, y: ((e.clientY - r.top) / r.height) * image.height })
          }}
        />
        {seed && (
          <span
            className="seed-dot"
            style={{ left: `${(seed.x / image.width) * 100}%`, top: `${(seed.y / image.height) * 100}%` }}
            aria-hidden
          />
        )}
      </div>
      <figcaption>
        <strong>{label}</strong>
        <span>{info}</span>
      </figcaption>
    </figure>
  )
}

/** Dibuja un conjunto de puntos ajustado a la caja, con la misma escala en x e y. */
export function PointsPlot(props: {
  xs: ArrayLike<number>
  ys: ArrayLike<number>
  yUp: boolean
  dots?: boolean
  line?: boolean
  close?: boolean
  axes?: boolean
  label: string
  caption: React.ReactNode
}) {
  const [box, size] = useSize<HTMLDivElement>()
  const ref = useRef<HTMLCanvasElement>(null)
  const theme = useStore((s) => s.theme)
  useEffect(() => {
    const c = ref.current
    if (!c || size.w < 10) return
    const P = palette()
    const w = size.w, h = size.h
    const ctx = setupCanvas(c, w, h)
    const n = props.xs.length
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (let i = 0; i < n; i++) {
      x0 = Math.min(x0, props.xs[i]); x1 = Math.max(x1, props.xs[i])
      y0 = Math.min(y0, props.ys[i]); y1 = Math.max(y1, props.ys[i])
    }
    if (props.axes) { x0 = Math.min(x0, -1); x1 = Math.max(x1, 1); y0 = Math.min(y0, -1); y1 = Math.max(y1, 1) }
    const pad = 10
    const s = Math.min((w - 2 * pad) / (x1 - x0 || 1), (h - 2 * pad) / (y1 - y0 || 1))
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
    const X = (x: number) => w / 2 + (x - cx) * s
    const Y = (y: number) => (props.yUp ? h / 2 - (y - cy) * s : h / 2 + (y - cy) * s)
    if (props.axes) {
      ctx.strokeStyle = P.grid
      ctx.lineWidth = 1
      ctx.strokeRect(X(-1), Y(1), 2 * s, 2 * s)
      ctx.beginPath(); ctx.moveTo(X(-1), Y(0)); ctx.lineTo(X(1), Y(0)); ctx.moveTo(X(0), Y(-1)); ctx.lineTo(X(0), Y(1)); ctx.stroke()
    }
    if (props.line) {
      ctx.strokeStyle = P.original
      ctx.lineWidth = 1.5
      ctx.beginPath()
      for (let i = 0; i < n; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(props.xs[i]), Y(props.ys[i]))
      if (props.close) ctx.closePath()
      ctx.stroke()
    }
    if (props.dots) {
      ctx.fillStyle = P.accent
      const r = n > 400 ? 1.1 : 2
      for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(X(props.xs[i]), Y(props.ys[i]), r, 0, 7); ctx.fill() }
      ctx.fillStyle = P.warn
      ctx.beginPath(); ctx.arc(X(props.xs[0]), Y(props.ys[0]), 3.5, 0, 7); ctx.fill()
    }
  }, [props.xs, props.ys, props.yUp, props.dots, props.line, props.close, props.axes, size, theme])
  return (
    <figure className="mini">
      <div ref={box} className="mini-box">
        <canvas ref={ref} role="img" aria-label={props.label} />
      </div>
      <figcaption>{props.caption}</figcaption>
    </figure>
  )
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}
