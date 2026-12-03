// Detección de silueta, con cada etapa a la vista (RF-02, RF-12).
//
//   imagen -> "mapa" (un número 0..255 por píxel) -> umbral -> limpieza morfológica
//          -> mancha elegida + huecos rellenos -> contorno de Moore
//
// El mapa depende del método:
//   contrast : gris suavizado 3×3 (objeto = lo oscuro, o lo claro si se invierte)
//   color    : distancia de cada píxel al color del fondo (estimado en el borde de la foto)
//   person   : probabilidad de "persona" que da la IA (MediaPipe, calculada fuera de aquí)
//   touch    : probabilidad de "objeto tocado" que da la IA (magic touch, idem)
// Sin dependencias del DOM: corre en el Web Worker y en las pruebas (Node).

import type { Pt } from '../geometry/resample'

export interface RGBAImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

export type VisionMethod = 'contrast' | 'color' | 'person' | 'touch'
export const AI_METHODS: VisionMethod[] = ['person', 'touch']

export interface VisionParams {
  /** umbral manual 0..255; null = automático (Otsu, o 128 con la IA) */
  threshold: number | null
  /** invertir objeto/fondo después de la detección automática */
  invert: boolean
  /** generar imágenes de cada etapa (false en el contorno en vivo) */
  stages?: boolean
  /**
   * Punto tocado por el usuario (en píxeles de la imagen). Si existe, el objeto es la mancha
   * que contiene ese punto (en vez de la más grande) y su brillo decide la polaridad.
   */
  seed?: Pt | null
  /** método del mapa; por defecto 'contrast' */
  method?: VisionMethod
  /** probabilidad 0..255 por píxel (obligatoria con los métodos de IA) */
  prob?: Uint8Array | null
  /** radio de la limpieza morfológica en píxeles (0 = sin limpieza); por defecto 2 */
  clean?: number
}

export interface Stage {
  id: string
  label: string
  info: string
  image: RGBAImage
}

export interface VisionResult {
  width: number
  height: number
  method: VisionMethod
  /** umbral automático (Otsu o 128) */
  otsu: number
  threshold: number
  autoInverted: boolean
  invert: boolean
  componentSize: number
  /** píxeles agregados al rellenar huecos */
  holesFilled: number
  /** cómo se eligió el objeto */
  picked: 'largest' | 'seed'
  /** el punto tocado era claro: el objeto son los píxeles por encima del umbral */
  seedBright: boolean
  /** color de fondo estimado (método color) */
  background?: [number, number, number]
  contour: Pt[]
  stages: Stage[]
  ms: number
}

export function toGray(img: RGBAImage): Uint8Array {
  const { width: w, height: h, data } = img
  const g = new Uint8Array(w * h)
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    g[i] = Math.round(0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2])
  }
  return g
}

/** Media de la ventana 3x3 (bordes replicados). */
export function blur3(src: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy))
        for (let dx = -1; dx <= 1; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx))
          s += src[yy * w + xx]
        }
      }
      out[y * w + x] = Math.round(s / 9)
    }
  }
  return out
}

/** Umbral de Otsu: maximiza la varianza entre clases. Clase objeto = valores <= umbral. */
export function otsu(gray: Uint8Array): number {
  const hist = new Float64Array(256)
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++
  const total = gray.length
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let sumB = 0, wB = 0, best = -1, thr = 127
  for (let t = 0; t < 256; t++) {
    wB += hist[t]
    if (!wB) continue
    const wF = total - wB
    if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB
    const mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) * (mB - mF)
    if (between > best) {
      best = between
      thr = t
    }
  }
  return thr
}

// ---------- mapa de color ----------

const median = (v: number[]) => {
  const s = v.slice().sort((a, b) => a - b)
  return s[s.length >> 1] ?? 0
}

/**
 * Color del fondo = mediana (por canal) de los píxeles del borde de la foto.
 * Mapa = distancia euclídea RGB a ese color, estirada a 0..255.
 */
export function colorDistance(img: RGBAImage): { map: Uint8Array; bg: [number, number, number] } {
  const { width: w, height: h, data } = img
  const R: number[] = [], G: number[] = [], B: number[] = []
  const push = (x: number, y: number) => {
    const j = (y * w + x) * 4
    R.push(data[j]); G.push(data[j + 1]); B.push(data[j + 2])
  }
  const band = Math.max(1, Math.round(Math.min(w, h) * 0.02))
  for (let b = 0; b < band; b++) {
    for (let x = 0; x < w; x++) { push(x, b); push(x, h - 1 - b) }
    for (let y = band; y < h - band; y++) { push(b, y); push(w - 1 - b, y) }
  }
  const bg: [number, number, number] = [median(R), median(G), median(B)]
  const d = new Float32Array(w * h)
  let max = 1
  for (let i = 0, j = 0; i < d.length; i++, j += 4) {
    const v = Math.hypot(data[j] - bg[0], data[j + 1] - bg[1], data[j + 2] - bg[2])
    d[i] = v
    if (v > max) max = v
  }
  const map = new Uint8Array(w * h)
  for (let i = 0; i < d.length; i++) map[i] = Math.round((d[i] / max) * 255)
  return { map, bg }
}

// ---------- morfología binaria (ventana cuadrada de lado 2r+1) ----------

/** Pasada separable: cuenta unos en la ventana; dilata (algún 1) o erosiona (todos 1). */
function morph1D(src: Uint8Array, w: number, h: number, r: number, dilate: boolean, horizontal: boolean): Uint8Array {
  const out = new Uint8Array(w * h)
  const len = horizontal ? w : h
  const lines = horizontal ? h : w
  const pre = new Int32Array(len + 1)
  for (let l = 0; l < lines; l++) {
    const idx = (i: number) => (horizontal ? l * w + i : i * w + l)
    for (let i = 0; i < len; i++) pre[i + 1] = pre[i] + src[idx(i)]
    for (let i = 0; i < len; i++) {
      const a = Math.max(0, i - r), b = Math.min(len - 1, i + r)
      const count = pre[b + 1] - pre[a]
      out[idx(i)] = dilate ? (count > 0 ? 1 : 0) : count === b - a + 1 ? 1 : 0
    }
  }
  return out
}
export const dilate = (m: Uint8Array, w: number, h: number, r: number) =>
  r <= 0 ? m.slice() : morph1D(morph1D(m, w, h, r, true, true), w, h, r, true, false)
export const erode = (m: Uint8Array, w: number, h: number, r: number) =>
  r <= 0 ? m.slice() : morph1D(morph1D(m, w, h, r, false, true), w, h, r, false, false)

/** Cierre (une partes separadas por grietas finas) y luego apertura (quita pelusas). */
export function cleanMask(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return m.slice()
  const closed = erode(dilate(m, w, h, r), w, h, r)
  const ro = Math.max(1, Math.round(r / 2))
  return dilate(erode(closed, w, h, ro), w, h, ro)
}

/** Rellena los huecos: todo el fondo que no se alcanza desde el borde pasa a ser objeto. */
export function fillHoles(m: Uint8Array, w: number, h: number): { mask: Uint8Array; filled: number } {
  const outside = new Uint8Array(w * h)
  const stack = new Int32Array(w * h)
  let top = 0
  const seed = (i: number) => {
    if (!m[i] && !outside[i]) { outside[i] = 1; stack[top++] = i }
  }
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1) }
  while (top) {
    const p = stack[--top]
    const px = p % w, py = (p - px) / w
    if (px > 0) seed(p - 1)
    if (px < w - 1) seed(p + 1)
    if (py > 0) seed(p - w)
    if (py < h - 1) seed(p + w)
  }
  const mask = new Uint8Array(w * h)
  let filled = 0
  for (let i = 0; i < mask.length; i++) {
    mask[i] = m[i] || !outside[i] ? 1 : 0
    if (!m[i] && mask[i]) filled++
  }
  return { mask, filled }
}

/** Componente conexa (vecindad 8) que contiene el píxel `start`. */
export function componentAt(mask: Uint8Array, w: number, h: number, start: number): { mask: Uint8Array; size: number } {
  const out = new Uint8Array(w * h)
  if (start < 0 || start >= mask.length || !mask[start]) return { mask: out, size: 0 }
  const stack = new Int32Array(w * h)
  let top = 0, size = 0
  stack[top++] = start
  out[start] = 1
  while (top) {
    const p = stack[--top]
    size++
    const px = p % w, py = (p - px) / w
    for (let dy = -1; dy <= 1; dy++) {
      const yy = py + dy
      if (yy < 0 || yy >= h) continue
      for (let dx = -1; dx <= 1; dx++) {
        const xx = px + dx
        if (xx < 0 || xx >= w) continue
        const q = yy * w + xx
        if (mask[q] && !out[q]) {
          out[q] = 1
          stack[top++] = q
        }
      }
    }
  }
  return { mask: out, size }
}

/** Píxel de la máscara más cercano a `start` (si el toque cayó justo fuera del objeto). */
function nearestOn(mask: Uint8Array, w: number, h: number, start: number, maxR: number): number {
  if (mask[start]) return start
  const sx = start % w, sy = (start - sx) / w
  for (let r = 1; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        const x = sx + dx, y = sy + dy
        if (x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x]) return y * w + x
      }
    }
  }
  return start
}

/** Componente conexa mayor (vecindad 8). Devuelve una máscara solo con ella. */
export function largestComponent(mask: Uint8Array, w: number, h: number): { mask: Uint8Array; size: number } {
  const labels = new Int32Array(w * h)
  const stack = new Int32Array(w * h)
  let bestLabel = 0, bestSize = 0, label = 0
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || labels[i]) continue
    label++
    let top = 0, size = 0
    stack[top++] = i
    labels[i] = label
    while (top) {
      const p = stack[--top]
      size++
      const px = p % w, py = (p - px) / w
      for (let dy = -1; dy <= 1; dy++) {
        const yy = py + dy
        if (yy < 0 || yy >= h) continue
        for (let dx = -1; dx <= 1; dx++) {
          const xx = px + dx
          if (xx < 0 || xx >= w) continue
          const q = yy * w + xx
          if (mask[q] && !labels[q]) {
            labels[q] = label
            stack[top++] = q
          }
        }
      }
    }
    if (size > bestSize) {
      bestSize = size
      bestLabel = label
    }
  }
  const out = new Uint8Array(w * h)
  if (bestLabel) for (let i = 0; i < out.length; i++) out[i] = labels[i] === bestLabel ? 1 : 0
  return { mask: out, size: bestSize }
}

// Vecinos en sentido horario (con y hacia abajo): O, NO, N, NE, E, SE, S, SO
const DX = [-1, -1, 0, 1, 1, 1, 0, -1]
const DY = [0, -1, -1, -1, 0, 1, 1, 1]
const dirOf = (dx: number, dy: number) => {
  for (let i = 0; i < 8; i++) if (DX[i] === dx && DY[i] === dy) return i
  return 0
}

/** Seguimiento de contorno de Moore sobre una máscara de una sola componente. */
export function mooreTrace(mask: Uint8Array, w: number, h: number): Pt[] {
  let start = -1
  for (let i = 0; i < mask.length; i++) if (mask[i]) { start = i; break }
  if (start < 0) return []
  const sx = start % w, sy = (start - sx) / w
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1

  const out: Pt[] = []
  let px = sx, py = sy
  let back = 0 // el vecino oeste del primer píxel es fondo
  let secondX = -1, secondY = -1
  const maxIter = 4 * w * h + 8
  for (let iter = 0; iter < maxIter; iter++) {
    let found = -1
    for (let j = 1; j <= 8; j++) {
      const d = (back + j) % 8
      if (inside(px + DX[d], py + DY[d])) { found = d; break }
    }
    if (found < 0) { out.push({ x: px, y: py }); break } // píxel aislado
    const nx = px + DX[found], ny = py + DY[found]
    const prev = (found + 7) % 8
    const cx = px + DX[prev], cy = py + DY[prev]
    if (px === sx && py === sy) {
      if (secondX < 0) { secondX = nx; secondY = ny }
      else if (nx === secondX && ny === secondY) break // vuelta completa (criterio de Jacob)
    }
    out.push({ x: px, y: py })
    back = dirOf(cx - nx, cy - ny)
    px = nx
    py = ny
  }
  return out
}

// ---------- imágenes de las etapas ----------

function grayImage(g: Uint8Array, w: number, h: number): RGBAImage {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    data[j] = data[j + 1] = data[j + 2] = g[i]
    data[j + 3] = 255
  }
  return { width: w, height: h, data }
}

/** Mapa de calor: azul noche -> turquesa -> amarillo. */
const HEAT: [number, number, number][] = [[12, 16, 40], [40, 60, 160], [30, 180, 190], [94, 234, 212], [250, 220, 90]]
function heatImage(g: Uint8Array, w: number, h: number): RGBAImage {
  const lut = new Uint8ClampedArray(256 * 3)
  for (let v = 0; v < 256; v++) {
    const u = (v / 255) * (HEAT.length - 1)
    const i = Math.min(HEAT.length - 2, Math.floor(u)), f = u - i
    for (let c = 0; c < 3; c++) lut[v * 3 + c] = HEAT[i][c] + (HEAT[i + 1][c] - HEAT[i][c]) * f
  }
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    data[j] = lut[g[i] * 3]; data[j + 1] = lut[g[i] * 3 + 1]; data[j + 2] = lut[g[i] * 3 + 2]
    data[j + 3] = 255
  }
  return { width: w, height: h, data }
}

function maskImage(m: Uint8Array, w: number, h: number, fg: [number, number, number], other?: Uint8Array, otherColor = 90): RGBAImage {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0, j = 0; i < m.length; i++, j += 4) {
    if (m[i]) { data[j] = fg[0]; data[j + 1] = fg[1]; data[j + 2] = fg[2] }
    else if (other && other[i]) { data[j] = data[j + 1] = data[j + 2] = otherColor }
    else { data[j] = data[j + 1] = data[j + 2] = 18 }
    data[j + 3] = 255
  }
  return { width: w, height: h, data }
}

/** Antes/después de la limpieza: blanco = se queda, rojo = se quitó, verde = se agregó. */
function diffImage(before: Uint8Array, after: Uint8Array, w: number, h: number): RGBAImage {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0, j = 0; i < before.length; i++, j += 4) {
    const a = before[i], b = after[i]
    const c = a && b ? [235, 238, 245] : a ? [244, 63, 94] : b ? [52, 211, 153] : [18, 18, 18]
    data[j] = c[0]; data[j + 1] = c[1]; data[j + 2] = c[2]; data[j + 3] = 255
  }
  return { width: w, height: h, data }
}

function contourImage(src: RGBAImage, contour: Pt[], comp: Uint8Array): RGBAImage {
  const { width: w, height: h } = src
  const data = new Uint8ClampedArray(src.data.length)
  for (let i = 0, j = 0; j < data.length; i++, j += 4) {
    // fondo apagado, objeto con un tinte turquesa
    const k = comp[i] ? 0.85 : 0.35
    data[j] = src.data[j] * k
    data[j + 1] = src.data[j + 1] * k + (comp[i] ? 25 : 0)
    data[j + 2] = src.data[j + 2] * k + (comp[i] ? 20 : 0)
    data[j + 3] = 255
  }
  for (const p of contour) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = p.x + dx, y = p.y + dy
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      const j = (y * w + x) * 4
      data[j] = 255; data[j + 1] = 200; data[j + 2] = 60
    }
  }
  return { width: w, height: h, data }
}

const METHOD_LABEL: Record<VisionMethod, string> = {
  contrast: 'Contraste',
  color: 'Color de fondo',
  person: 'Persona (IA)',
  touch: 'Objeto tocado (IA)',
}

export function runPipeline(img: RGBAImage, params: VisionParams): VisionResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const { width: w, height: h } = img
  const method: VisionMethod = params.method ?? 'contrast'
  const ai = AI_METHODS.includes(method)
  if (ai && (!params.prob || params.prob.length !== w * h)) throw new Error('falta la máscara de la IA')
  const wantStages = params.stages !== false
  const stages: Stage[] = []
  if (wantStages) stages.push({ id: 'original', label: 'Original', info: `${w}×${h} px · ${METHOD_LABEL[method]}`, image: { width: w, height: h, data: new Uint8ClampedArray(img.data) } })

  // 1. mapa
  let map: Uint8Array
  let background: [number, number, number] | undefined
  if (method === 'contrast') {
    const gray = toGray(img)
    map = blur3(gray, w, h)
    if (wantStages) {
      stages.push({ id: 'gray', label: 'Gris', info: '0.299R + 0.587G + 0.114B', image: grayImage(gray, w, h) })
      stages.push({ id: 'blur', label: 'Suavizado 3×3', info: 'media de 9 vecinos', image: grayImage(map, w, h) })
    }
  } else if (method === 'color') {
    const cd = colorDistance(img)
    map = blur3(cd.map, w, h)
    background = cd.bg
    if (wantStages) stages.push({ id: 'distance', label: 'Distancia al fondo', info: `fondo ≈ rgb(${cd.bg.join(', ')})`, image: heatImage(map, w, h) })
  } else {
    map = params.prob!
    if (wantStages) stages.push({ id: 'ai', label: method === 'person' ? 'IA: ¿persona?' : 'IA: ¿objeto?', info: 'probabilidad 0 → 1 por píxel', image: heatImage(map, w, h) })
  }

  // 2. umbral. En contraste el objeto es lo oscuro (≤ umbral); en los demás, lo alto (> umbral).
  const autoT = ai ? 128 : otsu(map)
  const thr = params.threshold ?? autoT
  const lowIsObject = method === 'contrast'
  const bin = new Uint8Array(w * h)
  for (let i = 0; i < bin.length; i++) bin[i] = (map[i] <= thr) === lowIsObject ? 1 : 0

  const seed = params.seed
  const seedIdx = seed
    ? Math.min(h - 1, Math.max(0, Math.round(seed.y))) * w + Math.min(w - 1, Math.max(0, Math.round(seed.x)))
    : -1
  const seedBright = seedIdx >= 0 && map[seedIdx] > thr

  let autoInverted = false
  let flip = false
  if (method === 'contrast' && seedIdx >= 0) {
    // Punto tocado: el objeto es del mismo lado del umbral que ese píxel.
    flip = seedBright
  } else if (method === 'contrast') {
    // Polaridad automática: el objeto no debería ocupar la mayor parte del borde de la imagen.
    let border = 0, borderFg = 0
    for (let x = 0; x < w; x++) { border += 2; borderFg += bin[x] + bin[(h - 1) * w + x] }
    for (let y = 1; y < h - 1; y++) { border += 2; borderFg += bin[y * w] + bin[y * w + w - 1] }
    autoInverted = borderFg > border / 2
    flip = autoInverted !== params.invert
  } else if (method === 'color') {
    flip = params.invert
  }
  if (flip) for (let i = 0; i < bin.length; i++) bin[i] = 1 - bin[i]
  if (wantStages) {
    const how = method === 'contrast' ? (flip ? (seedIdx >= 0 ? 'objeto claro' : 'invertido') : 'objeto oscuro') : flip ? 'invertido' : 'objeto = valores altos'
    stages.push({
      id: 'threshold',
      label: 'Umbral',
      info: `${ai ? 'p > 0.5' : `Otsu = ${autoT}`}${params.threshold != null ? `, manual = ${thr}` : ''} · ${how}`,
      image: maskImage(bin, w, h, [255, 255, 255]),
    })
  }

  // 3. limpieza morfológica
  const r = Math.max(0, Math.round(params.clean ?? 2))
  const cleaned = cleanMask(bin, w, h, r)
  if (wantStages && r > 0) {
    stages.push({ id: 'clean', label: 'Limpieza', info: `cierre + apertura, radio ${r} px`, image: diffImage(bin, cleaned, w, h) })
  }

  // 4. mancha elegida + huecos rellenos
  const start = seedIdx >= 0 ? nearestOn(cleaned, w, h, seedIdx, Math.max(4, r * 3)) : -1
  const { mask: comp0, size: size0 } = seedIdx >= 0 ? componentAt(cleaned, w, h, start) : largestComponent(cleaned, w, h)
  const { mask: comp, filled } = size0 ? fillHoles(comp0, w, h) : { mask: comp0, filled: 0 }
  const size = size0 + filled
  if (wantStages) {
    stages.push({
      id: 'component',
      label: seedIdx >= 0 ? 'Mancha tocada' : 'Mancha mayor',
      info: `${size} px${filled ? ` (+${filled} de huecos)` : ''}`,
      image: maskImage(comp, w, h, [94, 234, 212], cleaned),
    })
  }

  // 5. contorno
  const contour = size >= 20 ? mooreTrace(comp, w, h) : []
  if (wantStages) stages.push({ id: 'contour', label: 'Contorno (Moore)', info: `${contour.length} puntos`, image: contourImage(img, contour, comp) })

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  return {
    width: w,
    height: h,
    method,
    otsu: autoT,
    threshold: thr,
    autoInverted,
    invert: params.invert,
    componentSize: size,
    holesFilled: filled,
    picked: seedIdx >= 0 ? 'seed' : 'largest',
    seedBright,
    background,
    contour,
    stages,
    ms: t1 - t0,
  }
}
