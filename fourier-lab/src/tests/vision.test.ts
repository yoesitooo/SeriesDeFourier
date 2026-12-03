import { describe, expect, it } from 'vitest'
import { cleanMask, fillHoles, runPipeline, type RGBAImage } from '../vision/pipeline'
import { chainTip, complexPhasors, realPhasors } from '../math/epicycles'
import { analyzeContour } from '../math/analysis'
import { partial } from '../math/fourier'
import { PRESETS } from '../data/presets'

function img(w: number, h: number, pix: (x: number, y: number) => [number, number, number]): RGBAImage {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = pix(x, y)
      const j = (y * w + x) * 4
      data[j] = r; data[j + 1] = g; data[j + 2] = b; data[j + 3] = 255
    }
  return { width: w, height: h, data }
}

describe('visión: métodos nuevos', () => {
  it('color: objeto rojo y fondo verde del MISMO gris -> contraste falla, color acierta', () => {
    // gris(rojo 200,60,60) ≈ 102; gris(verde 40,140,70) ≈ 102
    const w = 240, h = 180
    const image = img(w, h, (x, y) => ((x - 120) ** 2 + (y - 90) ** 2 < 55 ** 2 ? [200, 60, 60] : [40, 140, 70]))
    const color = runPipeline(image, { threshold: null, invert: false, method: 'color' })
    expect(color.background).toEqual([40, 140, 70])
    expect(Math.abs(color.componentSize - Math.PI * 55 * 55)).toBeLessThan(400)
    expect(color.stages.map((s) => s.id)).toEqual(['original', 'distance', 'threshold', 'clean', 'component', 'contour'])
  })

  it('limpieza: une un objeto partido por una grieta fina y quita pelusas', () => {
    const w = 100, h = 80
    const m = new Uint8Array(w * h)
    for (let y = 20; y < 60; y++) for (let x = 20; x < 80; x++) if (x !== 50) m[y * w + x] = 1 // grieta de 1 px
    m[5 * w + 5] = 1 // pelusa
    const c = cleanMask(m, w, h, 2)
    expect(c[40 * w + 50]).toBe(1)
    expect(c[5 * w + 5]).toBe(0)
  })

  it('relleno de huecos: un anillo pasa a ser un disco', () => {
    const w = 60, h = 60
    const m = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const r = Math.hypot(x - 30, y - 30)
      if (r < 20 && r > 10) m[y * w + x] = 1
    }
    const { mask, filled } = fillHoles(m, w, h)
    expect(mask[30 * w + 30]).toBe(1)
    expect(filled).toBeGreaterThan(250)
  })

  it('IA: el pipeline usa la probabilidad recibida (umbral 0.5)', () => {
    const w = 120, h = 100
    const image = img(w, h, () => [128, 128, 128]) // la foto no importa: decide la máscara
    const prob = new Uint8Array(w * h)
    for (let y = 10; y < 90; y++) for (let x = 40; x < 80; x++) prob[y * w + x] = 230
    const res = runPipeline(image, { threshold: null, invert: false, method: 'person', prob })
    expect(res.otsu).toBe(128)
    expect(res.componentSize).toBe(40 * 80)
    expect(res.stages[1].id).toBe('ai')
    expect(() => runPipeline(image, { threshold: null, invert: false, method: 'person' })).toThrow()
  })
})

describe('epiciclos', () => {
  const an = analyzeContour(PRESETS.find((p) => p.mode === 'contour')!.points, { smooth: PRESETS[0].smooth })!
  const [cx, cy] = [an.series[0].c, an.series[1].c]
  const m = 12
  const Sx = partial(cx, m, an.t)
  const Sy = partial(cy, m, an.t)
  for (const k of [0, 100, 511, 1023]) {
    const t = an.t[k]
    it(`x e y: la punta de las cadenas es S_m(t_${k})`, () => {
      const px = chainTip(realPhasors(cx, m), t)
      const py = chainTip(realPhasors(cy, m), t)
      expect(cx.a[0] / 2 + px.x).toBeCloseTo(Sx[k], 10)
      expect(cy.a[0] / 2 + py.x).toBeCloseTo(Sy[k], 10)
    })
    it(`complejo: la punta de la cadena es (S_m^x, S_m^y)(t_${k})`, () => {
      const z = chainTip(complexPhasors(cx, cy, m), t, cx.a[0] / 2, cy.a[0] / 2)
      expect(z.x).toBeCloseTo(Sx[k], 10)
      expect(z.y).toBeCloseTo(Sy[k], 10)
    })
  }
})
