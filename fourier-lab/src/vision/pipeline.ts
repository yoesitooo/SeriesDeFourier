// Detección de silueta hecha a mano, para poder mostrar cada etapa (RF-02, RF-12):
// gris -> desenfoque 3x3 -> umbral de Otsu -> componente conexa mayor -> contorno de Moore.
// Sin dependencias del DOM: corre en el Web Worker y en las pruebas (Node).

import type { Pt } from '../geometry/resample'

export interface RGBAImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

export interface VisionParams {
  /** umbral manual 0..255; null = usar Otsu */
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
  otsu: number
  threshold: number
  autoInverted: boolean
  invert: boolean
  componentSize: number
  /** cómo se eligió el objeto */
  picked: 'largest' | 'seed'
  /** el punto tocado era claro: el objeto son los píxeles por encima del umbral */
  seedBright: boolean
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

function maskImage(m: Uint8Array, w: number, h: number, fg: [number, number, number], other?: Uint8Array): RGBAImage {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0, j = 0; i < m.length; i++, j += 4) {
    if (m[i]) { data[j] = fg[0]; data[j + 1] = fg[1]; data[j + 2] = fg[2] }
    else if (other && other[i]) { data[j] = data[j + 1] = data[j + 2] = 90 }
    else { data[j] = data[j + 1] = data[j + 2] = 18 }
    data[j + 3] = 255
  }
  return { width: w, height: h, data }
}

function contourImage(src: RGBAImage, contour: Pt[]): RGBAImage {
  const { width: w, height: h } = src
  const data = new Uint8ClampedArray(src.data.length)
  for (let j = 0; j < data.length; j += 4) {
    data[j] = src.data[j] * 0.45
    data[j + 1] = src.data[j + 1] * 0.45
    data[j + 2] = src.data[j + 2] * 0.45
    data[j + 3] = 255
  }
  for (const p of contour) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = p.x + dx, y = p.y + dy
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      const j = (y * w + x) * 4
      data[j] = 255; data[j + 1] = 90; data[j + 2] = 90
    }
  }
  return { width: w, height: h, data }
}

export function runPipeline(img: RGBAImage, params: VisionParams): VisionResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const { width: w, height: h } = img
  const wantStages = params.stages !== false
  const gray = toGray(img)
  const blurred = blur3(gray, w, h)
  const otsuT = otsu(blurred)
  const thr = params.threshold ?? otsuT

  const bin = new Uint8Array(w * h)
  for (let i = 0; i < bin.length; i++) bin[i] = blurred[i] <= thr ? 1 : 0

  const seed = params.seed
  const seedIdx = seed
    ? Math.min(h - 1, Math.max(0, Math.round(seed.y))) * w + Math.min(w - 1, Math.max(0, Math.round(seed.x)))
    : -1
  const seedBright = seedIdx >= 0 && blurred[seedIdx] > thr

  let autoInverted = false
  let flip: boolean
  if (seedIdx >= 0) {
    // Punto tocado: el objeto es del mismo lado del umbral que ese píxel.
    flip = seedBright
  } else {
    // Polaridad automática: el objeto no debería ocupar la mayor parte del borde de la imagen.
    let border = 0, borderFg = 0
    for (let x = 0; x < w; x++) { border += 2; borderFg += bin[x] + bin[(h - 1) * w + x] }
    for (let y = 1; y < h - 1; y++) { border += 2; borderFg += bin[y * w] + bin[y * w + w - 1] }
    autoInverted = borderFg > border / 2
    flip = autoInverted !== params.invert
  }
  if (flip) for (let i = 0; i < bin.length; i++) bin[i] = 1 - bin[i]

  const { mask: comp, size } = seedIdx >= 0 ? componentAt(bin, w, h, seedIdx) : largestComponent(bin, w, h)
  const contour = size >= 20 ? mooreTrace(comp, w, h) : []

  const stages: Stage[] = []
  if (wantStages) {
    stages.push({ id: 'original', label: 'Original', info: `${w}×${h} px`, image: { width: w, height: h, data: new Uint8ClampedArray(img.data) } })
    stages.push({ id: 'gray', label: 'Gris', info: 'G = 0.299R + 0.587G + 0.114B', image: grayImage(gray, w, h) })
    stages.push({ id: 'blur', label: 'Suavizado 3×3', info: 'media de 9 vecinos', image: grayImage(blurred, w, h) })
    stages.push({
      id: 'threshold',
      label: 'Umbral',
      info: `Otsu = ${otsuT}${params.threshold != null ? `, manual = ${thr}` : ''}${flip ? (seedIdx >= 0 ? ', objeto claro' : ', invertido') : ''}`,
      image: maskImage(bin, w, h, [255, 255, 255]),
    })
    stages.push({
      id: 'component',
      label: seedIdx >= 0 ? 'Mancha tocada' : 'Componente mayor',
      info: `${size} px`,
      image: maskImage(comp, w, h, [94, 234, 212], bin),
    })
    stages.push({ id: 'contour', label: 'Contorno (Moore)', info: `${contour.length} puntos`, image: contourImage(img, contour) })
  }
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  return {
    width: w,
    height: h,
    otsu: otsuT,
    threshold: thr,
    autoInverted,
    invert: params.invert,
    componentSize: size,
    picked: seedIdx >= 0 ? 'seed' : 'largest',
    seedBright,
    contour,
    stages,
    ms: t1 - t0,
  }
}
