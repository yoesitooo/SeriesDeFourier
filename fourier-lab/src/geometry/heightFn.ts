// Modo gráfica f(x): ordenar por x, promediar los y repetidos e interpolar en M puntos de [−L, L].

import type { Pt } from './resample'
import { MIN_POINTS } from './resample'

export interface GraphPrep {
  raw: Pt[]
  /** puntos ordenados por x, con los y repetidos promediados */
  cleaned: Pt[]
  L: number
  M: number
  /** x_k = L·t_k/π */
  xs: Float64Array
  /** f_k = f(x_k) */
  f: Float64Array
  /** rango de x realmente dibujado */
  drawnFrom: number
  drawnTo: number
}

/**
 * Función de altura de una figura cerrada: para cada x, el y más alto del contorno (borde superior).
 * Recibe el contorno normalizado (y hacia arriba) y lo estira a x ∈ [−L, L], manteniendo la proporción.
 */
export function upperEnvelope(x: ArrayLike<number>, y: ArrayLike<number>, L: number = Math.PI, bins = 400): Pt[] {
  let min = Infinity, max = -Infinity
  for (let k = 0; k < x.length; k++) {
    if (x[k] < min) min = x[k]
    if (x[k] > max) max = x[k]
  }
  const w = max - min
  if (!(w > 0)) return []
  const s = (2 * L) / w
  const top = new Float64Array(bins).fill(-Infinity)
  const bin = (v: number) => Math.max(0, Math.min(bins - 1, Math.floor(((v - min) / w) * bins)))
  const up = (b: number, v: number) => {
    if (v > top[b]) top[b] = v
  }
  // Se recorren los segmentos (no solo los puntos): así ninguna franja de x
  // queda solo con puntos del borde inferior.
  const n = x.length
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const x0 = x[i], y0 = y[i], x1 = x[j], y1 = y[j]
    up(bin(x0), y0)
    up(bin(x1), y1)
    const lo = Math.min(x0, x1), hi = Math.max(x0, x1)
    if (!(hi > lo)) continue
    for (let b = bin(lo); b <= bin(hi); b++) {
      const c = min + ((b + 0.5) / bins) * w
      if (c >= lo && c <= hi) up(b, y0 + ((c - x0) / (x1 - x0)) * (y1 - y0))
    }
  }
  const out: Pt[] = []
  for (let b = 0; b < bins; b++) {
    if (Number.isFinite(top[b])) out.push({ x: -L + ((b + 0.5) / bins) * 2 * L, y: top[b] * s })
  }
  return out
}

export function prepareGraph(raw: Pt[], L: number, t: Float64Array): GraphPrep | null {
  const M = t.length
  if (raw.length < MIN_POINTS) return null
  const sorted = raw.slice().sort((p, q) => p.x - q.x)
  const tol = (2 * L) / 4000
  const cleaned: Pt[] = []
  let sx = 0, sy = 0, cnt = 0, x0 = sorted[0].x
  const flush = () => {
    if (cnt) cleaned.push({ x: sx / cnt, y: sy / cnt })
  }
  for (const p of sorted) {
    if (p.x - x0 > tol) {
      flush()
      sx = sy = cnt = 0
      x0 = p.x
    }
    sx += p.x
    sy += p.y
    cnt++
  }
  flush()
  if (cleaned.length < 2) return null
  const drawnFrom = cleaned[0].x
  const drawnTo = cleaned[cleaned.length - 1].x
  if (!(drawnTo - drawnFrom > 0)) return null

  const xs = new Float64Array(M)
  const f = new Float64Array(M)
  let j = 0
  for (let k = 0; k < M; k++) {
    const x = (L * t[k]) / Math.PI
    xs[k] = x
    if (x <= drawnFrom) f[k] = cleaned[0].y
    else if (x >= drawnTo) f[k] = cleaned[cleaned.length - 1].y
    else {
      while (j < cleaned.length - 2 && cleaned[j + 1].x < x) j++
      const p = cleaned[j]
      const q = cleaned[j + 1]
      const u = (x - p.x) / (q.x - p.x)
      f[k] = p.y + u * (q.y - p.y)
    }
  }
  return { raw, cleaned, L, M, xs, f, drawnFrom, drawnTo }
}
