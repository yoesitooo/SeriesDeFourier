import { describe, expect, it } from 'vitest'
import { coeffs, errorCurve, minMForError, partial, tGrid } from '../math/fourier'
import { traceCoefficient } from '../math/trace'
import { analyzeContour, analyzeGraph } from '../math/analysis'
import { PRESETS } from '../data/presets'

const M = 1024
const t = tGrid(M)

describe('tGrid', () => {
  it('t_k = −π + 2π(k+0.5)/M', () => {
    expect(t[0]).toBeCloseTo(-Math.PI + Math.PI / M, 12)
    expect(t[M - 1]).toBeCloseTo(Math.PI - Math.PI / M, 12)
    expect(t[0]).toBeCloseTo(-3.1385, 4) // valor citado en el PRD
  })
})

describe('CA-01: x(t) = 16 sin³ t', () => {
  it('b_1 = 12 y b_3 = −4 (error < 1e-3)', () => {
    const g = t.map((tk) => 16 * Math.sin(tk) ** 3)
    const c = coeffs(g, t, 10)
    expect(Math.abs(c.b[1] - 12)).toBeLessThan(1e-3)
    expect(Math.abs(c.b[3] + 4)).toBeLessThan(1e-3)
    // el resto es ~0
    for (const n of [2, 4, 5, 6]) expect(Math.abs(c.b[n])).toBeLessThan(1e-9)
    for (let n = 0; n <= 10; n++) expect(Math.abs(c.a[n])).toBeLessThan(1e-9)
  })
})

describe('CA-02: f(x) = x en [−π, π]', () => {
  it('b_n = 2(−1)^(n+1)/n con error < 1e-3 hasta n = 100 (sumas directas)', () => {
    const c = coeffs(new Float64Array(t), t, 100)
    for (let n = 1; n <= 100; n++) {
      const exact = (2 * (-1) ** (n + 1)) / n
      expect(Math.abs(c.b[n] - exact)).toBeLessThan(1e-3)
    }
  })
  it('lo mismo pasando por el modo gráfica (ordenar, promediar, interpolar)', () => {
    const sierra = PRESETS.find((p) => p.id === 'sierra')!
    const an = analyzeGraph(sierra.points, Math.PI, { N: 100 })!
    expect(an).not.toBeNull()
    for (let n = 1; n <= 100; n++) {
      const exact = (2 * (-1) ** (n + 1)) / n
      expect(Math.abs(an.series[0].c.b[n] - exact)).toBeLessThan(1e-3)
    }
  })
})

describe('CA-03: el detalle suma los 1024 productos y coincide con la tabla', () => {
  it('a_n y b_n de x(t) e y(t) del corazón, a 1e-9', () => {
    const heart = PRESETS.find((p) => p.id === 'corazon')!
    const an = analyzeContour(heart.points)!
    for (const s of an.series) {
      for (const n of [0, 1, 2, 3, 7, 40, 150]) {
        const ta = traceCoefficient(s.g, an.t, 'a', n)
        const tb = traceCoefficient(s.g, an.t, 'b', n)
        expect(ta.rows.length).toBe(1024)
        expect(Math.abs(ta.value - s.c.a[n])).toBeLessThan(1e-9)
        expect(Math.abs(tb.value - s.c.b[n])).toBeLessThan(1e-9)
        // el acumulado final es la suma
        expect(ta.rows[1023].cumulative).toBe(ta.sum)
      }
    }
  })
})

describe('sumas parciales y error', () => {
  it('S_m reconstruye una serie finita exactamente', () => {
    const g = t.map((tk) => 0.5 + Math.cos(tk) - 0.25 * Math.sin(3 * tk))
    const c = coeffs(g, t, 20)
    const s3 = partial(c, 3, t)
    for (let k = 0; k < M; k += 97) expect(s3[k]).toBeCloseTo(g[k], 10)
  })

  it('el ECM decrece y el corazón queda bien con m = 150', () => {
    const heart = PRESETS.find((p) => p.id === 'corazon')!
    const an = analyzeContour(heart.points)!
    expect(an.err[150]).toBeLessThan(an.err[5])
    expect(an.err[150]).toBeLessThan(5e-3)
    expect(minMForError(an.err, 0.05)).toBeGreaterThan(0)
  })

  it('CA-04: Gibbs. Onda cuadrada: S_40 se pasa ~9 % del salto cerca de la discontinuidad', () => {
    const wave = PRESETS.find((p) => p.id === 'cuadrada')!
    const an = analyzeGraph(wave.points)!
    const s40 = partial(an.series[0].c, 40, an.t)
    const max = Math.max(...s40)
    // salto de 2 -> rebote ≈ 0.0895 · 2 ≈ 0.18 sobre 1
    expect(max).toBeGreaterThan(1.15)
    expect(max).toBeLessThan(1.2)
  })

  it('cuadrado como contorno: x(t) es continua, las esquinas se redondean y el error baja', () => {
    const sq = PRESETS.find((p) => p.id === 'cuadrado')!
    const an = analyzeContour(sq.points)!
    expect(an).not.toBeNull()
    expect(an.err[40]).toBeLessThan(an.err[10])
    expect(an.err[40]).toBeLessThan(0.02)
  })

  it('errorCurve con una sola variable', () => {
    const g = t.map((tk) => Math.sin(tk))
    const c = coeffs(g, t, 5)
    const e = errorCurve([{ g, c }], t)
    expect(e[0]).toBeCloseTo(Math.SQRT1_2, 6)
    expect(e[1]).toBeLessThan(1e-12)
  })
})
