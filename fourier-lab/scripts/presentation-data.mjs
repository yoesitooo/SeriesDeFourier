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

    // ---- ¿De qué depende? Punto inicial y sentido ----
    const { normalize, resampleClosed } = await server.ssrLoadModule('/src/geometry/resample.ts')
    const { errorCurve, amplitudes } = await server.ssrLoadModule('/src/math/fourier.ts')
    const M = heart.M
    const shift = (g, s) => Float64Array.from({ length: M }, (_, k) => g[(k + s) % M])
    const rev = (g) => Float64Array.from({ length: M }, (_, k) => g[M - 1 - k])
    const variants = {
      original: [sx.g, sy.g],
      shifted: [shift(sx.g, 256), shift(sy.g, 256)], // empieza 256 puntos después: τ = π/2
      reversed: [rev(sx.g), rev(sy.g)], // mismo inicio (casi), sentido contrario
    }
    const dep = Object.fromEntries(
      Object.entries(variants).map(([name, [gx, gy]]) => {
        const cx = coeffs(gx, heart.t, 150), cy = coeffs(gy, heart.t, 150)
        const ax = amplitudes(cx)
        const s10 = { x: Array.from(partial(cx, 10, heart.t)), y: Array.from(partial(cy, 10, heart.t)) }
        return [name, {
          rows: [1, 2, 3].map((n) => ({ n, a: cx.a[n], b: cx.b[n], A: ax[n] })),
          start: { x: gx[0], y: gy[0] },
          err10: errorCurve([{ g: gx, c: cx }, { g: gy, c: cy }], heart.t)[10],
          s10,
        }]
      }),
    )
    // S_10 dibujada: misma figura (distancia máxima de cada punto de una a la otra curva)
    const sameShape = (A, B) => {
      let worst = 0
      for (let i = 0; i < M; i += 4) {
        let best = Infinity
        for (let j = 0; j < M; j++) best = Math.min(best, Math.hypot(A.x[i] - B.x[j], A.y[i] - B.y[j]))
        worst = Math.max(worst, best)
      }
      return worst
    }
    dep.shapeDiffShifted = sameShape(dep.original.s10, dep.shifted.s10)
    dep.shapeDiffReversed = sameShape(dep.original.s10, dep.reversed.s10)
    dep.centroid = { x: sx.c.a[0] / 2, y: sy.c.a[0] / 2 }

    // ---- ¿Tiene que ser cerrada? Una línea abierta (arco) de tres formas ----
    const arc = Array.from({ length: 200 }, (_, i) => {
      const a = (Math.PI * i) / 199 // de (1,0) a (−1,0) por arriba
      return { x: 100 * Math.cos(a), y: -100 * Math.sin(a) - 0.3 * 100 * Math.sin(3 * a) * Math.cos(a) }
    })
    const seriesOf = (gx, gy, tt) => {
      const cx = coeffs(gx, tt, 150), cy = coeffs(gy, tt, 150)
      const err = errorCurve([{ g: gx, c: cx }, { g: gy, c: cy }], tt)
      return {
        x: Array.from(gx), y: Array.from(gy),
        s10: { x: Array.from(partial(cx, 10, tt)), y: Array.from(partial(cy, 10, tt)) },
        err10: err[10], err50: err[50],
        A: [1, 5, 10, 20, 40].map((n) => ({ n, A: Math.hypot(cx.a[n], cx.b[n], cy.a[n], cy.b[n]) })),
        maxB: Math.max(...Array.from(cx.b).map(Math.abs), ...Array.from(cy.b).map(Math.abs)),
      }
    }
    // (1) sin cerrar: se recorre solo el arco y se "repite" -> salto en t = ±π
    const openRes = (() => {
      const n = arc.length
      const cum = [0]
      for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(arc[i].x - arc[i - 1].x, arc[i].y - arc[i - 1].y))
      const S = cum[n - 1]
      const pts = []
      let i = 0
      for (let k = 0; k < M; k++) {
        const s = (S * (k + 0.5)) / M
        while (i < n - 2 && cum[i + 1] < s) i++
        const u = (s - cum[i]) / (cum[i + 1] - cum[i])
        pts.push({ x: arc[i].x + u * (arc[i + 1].x - arc[i].x), y: arc[i].y + u * (arc[i + 1].y - arc[i].y) })
      }
      return pts
    })()
    const openN = normalize(openRes)
    const lineOpen = seriesOf(openN.x, openN.y, heart.t)
    // (2) cerrar con una recta (lo que hace la app)
    const closedA = analyzeContour(arc)
    const lineClosed = seriesOf(closedA.prep.x, closedA.prep.y, heart.t)
    // (3) ida y vuelta (extensión par): A -> B -> A
    const back = analyzeContour(arc.concat(arc.slice(1, -1).reverse()))
    const lineBack = seriesOf(back.prep.x, back.prep.y, heart.t)
    void resampleClosed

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
      dep,
      line: { open: lineOpen, closed: lineClosed, back: lineBack },
    }
  } finally {
    await server.close()
  }
}
