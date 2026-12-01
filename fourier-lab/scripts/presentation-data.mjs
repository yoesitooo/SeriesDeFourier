// Calcula los números de la exposición con el MISMO código de la app (src/math, src/geometry).
import { createServer } from 'vite'

export async function computeData() {
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
  try {
    const { analyzeContour, analyzeGraph } = await server.ssrLoadModule('/src/math/analysis.ts')
    const { coeffs, partial, tGrid } = await server.ssrLoadModule('/src/math/fourier.ts')
    const { traceCoefficient } = await server.ssrLoadModule('/src/math/trace.ts')
    const { PRESETS } = await server.ssrLoadModule('/src/data/presets.ts')

    const heart = analyzeContour(PRESETS.find((p) => p.id === 'corazon').points)
    const [sx, sy] = heart.series
    const tr = traceCoefficient(sx.g, heart.t, 'b', 1)
    const pick = (r) => ({ k: r.k, t: r.t, g: r.g, basis: r.basis, product: r.product, cumulative: r.cumulative })

    const partials = Object.fromEntries(
      [1, 3, 10, 50].map((m) => [m, { x: Array.from(partial(sx.c, m, heart.t)), y: Array.from(partial(sy.c, m, heart.t)), err: heart.err[m] }]),
    )

    // validaciones
    const t = tGrid(1024)
    const sin3 = coeffs(t.map((tk) => 16 * Math.sin(tk) ** 3), t, 5)
    const lin = coeffs(new Float64Array(t), t, 5)
    const wave = analyzeGraph(PRESETS.find((p) => p.id === 'cuadrada').points)
    const s40 = Array.from(partial(wave.series[0].c, 40, wave.t))

    return {
      M: heart.M,
      heart: {
        perimeter: heart.prep.perimeter,
        ds: heart.prep.ds,
        scale: heart.prep.scale,
        center: heart.prep.center,
        rawCount: heart.prep.cleaned.length,
        x: Array.from(sx.g),
        y: Array.from(sy.g),
        t: Array.from(heart.t),
        b1x: sx.c.b[1],
        a1y: sy.c.a[1],
        coefRows: [0, 1, 2, 3, 4, 5].map((n) => ({ n, ax: sx.c.a[n], bx: sx.c.b[n], ay: sy.c.a[n], by: sy.c.b[n] })),
        err: Array.from(heart.err),
        partials,
      },
      trace: {
        rows: [0, 1, 2].map((k) => pick(tr.rows[k])),
        last: pick(tr.rows[tr.M - 1]),
        mid: [256, 768].map((k) => pick(tr.rows[k])),
        cumulative: tr.rows.map((r) => r.cumulative),
        sum: tr.sum,
        value: tr.value,
      },
      sin3: { b1: sin3.b[1], b3: sin3.b[3], b2: sin3.b[2], a1: sin3.a[1] },
      linear: [1, 2, 3, 4, 5].map((n) => ({ n, num: lin.b[n], exact: (2 * (-1) ** (n + 1)) / n })),
      wave: { x: Array.from(wave.prep.xs), f: Array.from(wave.prep.f), s40, max: Math.max(...s40) },
    }
  } finally {
    await server.close()
  }
}
