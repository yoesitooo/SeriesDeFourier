import { describe, expect, it } from 'vitest'
import { closedArcLength, normalize, prepareContour, resampleClosed, type Pt } from '../geometry/resample'
import { analyzeContour, analyzeGraph } from '../math/analysis'
import { runPipeline, type RGBAImage } from '../vision/pipeline'
import { upperEnvelope } from '../geometry/heightFn'

const square: Pt[] = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
]

describe('geometría', () => {
  it('longitud de arco del polígono cerrado', () => {
    expect(closedArcLength(square).total).toBe(40)
  })

  it('remuestreo equiespaciado por longitud de arco', () => {
    const r = resampleClosed(square, 40)
    expect(r.length).toBe(40)
    expect(r[0].x).toBeCloseTo(0.5, 12) // s_0 = S·0.5/M = 0.5
    for (let k = 1; k < r.length; k++) {
      const d = Math.abs(r[k].x - r[k - 1].x) + Math.abs(r[k].y - r[k - 1].y) // en el cuadrado, distancia L1 = 1
      expect(d).toBeCloseTo(1, 9)
    }
  })

  it('normalización a [−1, 1] con eje y hacia arriba', () => {
    const n = normalize([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }])
    expect(Math.max(...n.x)).toBe(1)
    expect(Math.min(...n.x)).toBe(-1)
    expect(n.y[0]).toBeCloseTo(0.5) // y = 0 en pantalla (arriba) -> positivo
    expect(n.scale).toBe(10)
  })

  it('CA-06: un trazo de menos de 8 puntos se ignora sin errores', () => {
    const few = Array.from({ length: 7 }, (_, i) => ({ x: i, y: i * i }))
    expect(prepareContour(few, 1024)).toBeNull()
    expect(analyzeContour(few)).toBeNull()
    expect(analyzeGraph(few)).toBeNull()
    expect(analyzeContour(Array.from({ length: 20 }, () => ({ x: 3, y: 3 })))).toBeNull()
  })
})

describe('cambio de modo', () => {
  it('borde superior de un círculo = semicírculo de arriba sobre [−π, π]', () => {
    const n = 400
    const xs = Array.from({ length: n }, (_, i) => Math.cos((2 * Math.PI * i) / n))
    const ys = Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * i) / n))
    const env = upperEnvelope(xs, ys)
    expect(env.length).toBe(400) // con segmentos, todas las franjas tienen altura
    for (const p of env) {
      expect(p.x).toBeGreaterThanOrEqual(-Math.PI)
      expect(p.x).toBeLessThanOrEqual(Math.PI)
      expect(p.y).toBeGreaterThanOrEqual(0) // solo la mitad de arriba
    }
    // en el centro la altura es el radio (escalado por π)
    const mid = env.reduce((a, p) => (Math.abs(p.x) < Math.abs(a.x) ? p : a))
    expect(mid.y).toBeCloseTo(Math.PI, 1)
    expect(analyzeGraph(env)).not.toBeNull()
  })
})

function diskImage(w: number, h: number, dark: boolean): RGBAImage {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inside = (x - w / 2) ** 2 / (w * 0.3) ** 2 + (y - h / 2) ** 2 / (h * 0.35) ** 2 < 1
      // ruido determinista
      const noise = ((x * 7 + y * 13) % 17) - 8
      const v = (inside === dark ? 40 : 215) + noise
      const j = (y * w + x) * 4
      data[j] = data[j + 1] = data[j + 2] = v
      data[j + 3] = 255
    }
  return { width: w, height: h, data }
}

describe('visión', () => {
  it('CA-05: elipse oscura sobre fondo claro -> curva cerrada', () => {
    const img = diskImage(400, 300, true)
    const res = runPipeline(img, { threshold: null, invert: false })
    expect(res.otsu).toBeGreaterThan(60)
    expect(res.otsu).toBeLessThan(200)
    expect(res.autoInverted).toBe(false)
    expect(res.stages.map((s) => s.id)).toEqual(['original', 'gray', 'blur', 'threshold', 'clean', 'component', 'contour'])
    expect(res.contour.length).toBeGreaterThan(300)
    // contorno cerrado: el último punto es vecino del primero
    const a = res.contour[0]
    const z = res.contour[res.contour.length - 1]
    expect(Math.max(Math.abs(a.x - z.x), Math.abs(a.y - z.y))).toBeLessThanOrEqual(1)
    // y forma una elipse de semiejes ~120 x ~105
    const xs = res.contour.map((p) => p.x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(230)
    expect(res.ms).toBeLessThan(1000)
    const an = analyzeContour(res.contour, { smooth: true })!
    expect(an.err[150]).toBeLessThan(0.02)
  })

  it('objeto claro sobre fondo oscuro: polaridad automática', () => {
    const res = runPipeline(diskImage(200, 150, false), { threshold: null, invert: false })
    expect(res.autoInverted).toBe(true)
    expect(res.componentSize).toBeGreaterThan(5000)
    expect(res.componentSize).toBeLessThan(200 * 150 * 0.5)
  })

  it('caso retrato: la mancha más grande es el cielo; tocando la cara se toma la cara', () => {
    // fondo oscuro, "cielo" claro grande en la esquina, "cara" clara más pequeña en el centro
    const w = 300, h = 400
    const data = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const sky = x + y < 220
        const face = (x - 150) ** 2 / 45 ** 2 + (y - 170) ** 2 / 60 ** 2 < 1
        const v = sky || face ? 200 : 40
        const j = (y * w + x) * 4
        data[j] = data[j + 1] = data[j + 2] = v
        data[j + 3] = 255
      }
    const img = { width: w, height: h, data }
    const auto = runPipeline(img, { threshold: null, invert: false, stages: false })
    expect(auto.picked).toBe('largest')
    const autoXs = auto.contour.map((p) => p.x)
    expect(Math.min(...autoXs)).toBe(0) // tomó el cielo (toca el borde izquierdo)

    const tapped = runPipeline(img, { threshold: null, invert: false, seed: { x: 150, y: 170 }, stages: false })
    expect(tapped.picked).toBe('seed')
    expect(tapped.seedBright).toBe(true)
    const xs = tapped.contour.map((p) => p.x), ys = tapped.contour.map((p) => p.y)
    expect(Math.min(...xs)).toBeGreaterThan(100) // es la cara: un óvalo centrado
    expect(Math.max(...xs)).toBeLessThan(200)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(110)
    expect(Math.abs(tapped.componentSize - Math.PI * 45 * 60)).toBeLessThan(300)

    // tocar el fondo oscuro elige lo oscuro como objeto
    const dark = runPipeline(img, { threshold: null, invert: false, seed: { x: 280, y: 380 }, stages: false })
    expect(dark.seedBright).toBe(false)
  })

  it('imagen vacía no rompe nada', () => {
    const img: RGBAImage = { width: 50, height: 40, data: new Uint8ClampedArray(50 * 40 * 4).fill(255) }
    const res = runPipeline(img, { threshold: null, invert: false, stages: false })
    expect(Array.isArray(res.contour)).toBe(true)
  })
})
