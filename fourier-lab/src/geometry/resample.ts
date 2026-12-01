// Cierre, longitud de arco, remuestreo equiespaciado y normalización (PRD §5, pasos 2–4).

export interface Pt {
  x: number
  y: number
}

export const MIN_POINTS = 8

/** Quita puntos consecutivos repetidos (segmentos de longitud cero). */
export function dedupe(points: Pt[], eps = 1e-9): Pt[] {
  const out: Pt[] = []
  for (const p of points) {
    const q = out[out.length - 1]
    if (!q || Math.hypot(p.x - q.x, p.y - q.y) > eps) out.push({ x: p.x, y: p.y })
  }
  // el último no debe coincidir con el primero (el cierre se agrega aparte)
  while (out.length > 1) {
    const a = out[0]
    const z = out[out.length - 1]
    if (Math.hypot(a.x - z.x, a.y - z.y) > eps) break
    out.pop()
  }
  return out
}

/** Media móvil circular de 3 puntos (quita la "escalera" de los píxeles). */
export function smooth3(points: Pt[]): Pt[] {
  const n = points.length
  if (n < 3) return points.slice()
  return points.map((p, i) => {
    const a = points[(i - 1 + n) % n]
    const c = points[(i + 1) % n]
    return { x: (a.x + p.x + c.x) / 3, y: (a.y + p.y + c.y) / 3 }
  })
}

/** Longitud acumulada s_i del polígono cerrado P_0..P_{n−1},P_0. cum tiene n+1 valores. */
export function closedArcLength(points: Pt[]): { cum: Float64Array; total: number } {
  const n = points.length
  const cum = new Float64Array(n + 1)
  for (let i = 0; i < n; i++) {
    const p = points[i]
    const q = points[(i + 1) % n]
    cum[i + 1] = cum[i] + Math.hypot(q.x - p.x, q.y - p.y)
  }
  return { cum, total: cum[n] }
}

/** M puntos en s_k = S·(k + 0.5)/M, por interpolación lineal entre vecinos. */
export function resampleClosed(points: Pt[], M: number): Pt[] {
  const n = points.length
  const { cum, total } = closedArcLength(points)
  const out: Pt[] = new Array(M)
  let i = 0
  for (let k = 0; k < M; k++) {
    const s = (total * (k + 0.5)) / M
    while (i < n - 1 && cum[i + 1] < s) i++
    const seg = cum[i + 1] - cum[i]
    const u = seg > 0 ? (s - cum[i]) / seg : 0
    const p = points[i]
    const q = points[(i + 1) % n]
    out[k] = { x: p.x + u * (q.x - p.x), y: p.y + u * (q.y - p.y) }
  }
  return out
}

export interface Normalized {
  x: Float64Array
  y: Float64Array
  center: Pt
  /** mitad del lado mayor del rectángulo envolvente */
  scale: number
}

/** Centra en el origen, divide por la mitad del lado mayor e invierte el eje y. */
export function normalize(points: Pt[]): Normalized {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of points) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }
  const scale = Math.max(maxX - minX, maxY - minY) / 2 || 1
  const x = new Float64Array(points.length)
  const y = new Float64Array(points.length)
  points.forEach((p, k) => {
    x[k] = (p.x - center.x) / scale
    y[k] = -(p.y - center.y) / scale
  })
  return { x, y, center, scale }
}

export interface ContourPrep {
  raw: Pt[]
  cleaned: Pt[]
  smoothed: boolean
  perimeter: number
  ds: number
  resampled: Pt[]
  M: number
  center: Pt
  scale: number
  x: Float64Array
  y: Float64Array
}

/**
 * Pasos 1–4 del pipeline. Devuelve null si el trazo tiene menos de 8 puntos
 * o no encierra longitud (CA-06).
 */
export function prepareContour(raw: Pt[], M: number, opts: { smooth?: boolean } = {}): ContourPrep | null {
  let cleaned = dedupe(raw)
  if (cleaned.length < MIN_POINTS) return null
  if (opts.smooth) cleaned = smooth3(cleaned)
  const { total } = closedArcLength(cleaned)
  if (!(total > 0)) return null
  const resampled = resampleClosed(cleaned, M)
  const { x, y, center, scale } = normalize(resampled)
  return {
    raw,
    cleaned,
    smoothed: !!opts.smooth,
    perimeter: total,
    ds: total / M,
    resampled,
    M,
    center,
    scale,
    x,
    y,
  }
}
