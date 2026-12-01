// Serie de Fourier por sumas directas (regla del punto medio). Sin FFT:
// cada producto g_k·cos(n t_k) existe y puede mostrarse (ver trace.ts).

export const M_DEFAULT = 1024
export const N_DEFAULT = 150

/** t_k = −π + 2π(k + 0.5)/M, k = 0..M−1 */
export function tGrid(M: number = M_DEFAULT): Float64Array {
  const t = new Float64Array(M)
  for (let k = 0; k < M; k++) t[k] = -Math.PI + (2 * Math.PI * (k + 0.5)) / M
  return t
}

export interface Coefficients {
  /** a[0] = a_0 (el término constante de la serie es a_0/2); a[n] para n = 1..N */
  a: Float64Array
  /** b[0] = 0 siempre; b[n] para n = 1..N */
  b: Float64Array
  N: number
}

/**
 * a_n = (1/π)∫ g(t) cos(nt) dt ≈ (2/M) Σ g_k cos(n t_k)
 * b_n = (1/π)∫ g(t) sin(nt) dt ≈ (2/M) Σ g_k sin(n t_k)
 * Mismo orden de suma que traceCoefficient(), así ambos valores coinciden exactamente.
 */
export function coeffs(g: Float64Array, t: Float64Array, N: number = N_DEFAULT): Coefficients {
  const M = g.length
  const a = new Float64Array(N + 1)
  const b = new Float64Array(N + 1)
  for (let n = 0; n <= N; n++) {
    let sa = 0
    let sb = 0
    for (let k = 0; k < M; k++) {
      sa += g[k] * Math.cos(n * t[k])
      sb += g[k] * Math.sin(n * t[k])
    }
    a[n] = (2 / M) * sa
    b[n] = n === 0 ? 0 : (2 / M) * sb
  }
  return { a, b, N }
}

/** S_m(t) = a_0/2 + Σ_{n=1..m} [a_n cos(nt) + b_n sin(nt)], evaluada en los t dados. */
export function partial(c: Coefficients, m: number, t: Float64Array): Float64Array {
  const out = new Float64Array(t.length)
  const mm = Math.min(m, c.N)
  for (let k = 0; k < t.length; k++) {
    let s = c.a[0] / 2
    for (let n = 1; n <= mm; n++) s += c.a[n] * Math.cos(n * t[k]) + c.b[n] * Math.sin(n * t[k])
    out[k] = s
  }
  return out
}

/** Un solo término a_n cos(nt) + b_n sin(nt) (n = 0 -> a_0/2). */
export function term(c: Coefficients, n: number, t: Float64Array): Float64Array {
  const out = new Float64Array(t.length)
  for (let k = 0; k < t.length; k++) {
    out[k] = n === 0 ? c.a[0] / 2 : c.a[n] * Math.cos(n * t[k]) + c.b[n] * Math.sin(n * t[k])
  }
  return out
}

/**
 * ECM(m) = sqrt( promedio_k [ (x_k − S_m^x(t_k))² + (y_k − S_m^y(t_k))² ] ), m = 0..N.
 * Para una sola variable (modo gráfica) se pasa solo la serie de x.
 */
export function errorCurve(
  series: { g: Float64Array; c: Coefficients }[],
  t: Float64Array,
): Float64Array {
  const N = series[0].c.N
  const M = t.length
  const err = new Float64Array(N + 1)
  // residuo r_k = g_k − S_m(t_k), actualizado término a término
  const res = series.map(({ g, c }) => {
    const r = new Float64Array(M)
    for (let k = 0; k < M; k++) r[k] = g[k] - c.a[0] / 2
    return r
  })
  for (let m = 0; m <= N; m++) {
    if (m > 0) {
      series.forEach(({ c }, i) => {
        const r = res[i]
        for (let k = 0; k < M; k++) r[k] -= c.a[m] * Math.cos(m * t[k]) + c.b[m] * Math.sin(m * t[k])
      })
    }
    let s = 0
    for (const r of res) for (let k = 0; k < M; k++) s += r[k] * r[k]
    err[m] = Math.sqrt(s / M)
  }
  return err
}

/** Amplitud A_n = sqrt(a_n² + b_n²) (n = 0 -> |a_0/2|). */
export function amplitudes(c: Coefficients): Float64Array {
  const A = new Float64Array(c.N + 1)
  A[0] = Math.abs(c.a[0] / 2)
  for (let n = 1; n <= c.N; n++) A[n] = Math.hypot(c.a[n], c.b[n])
  return A
}

/** Menor m con ECM(m) < eps, o −1 si no se alcanza. */
export function minMForError(err: Float64Array, eps: number): number {
  for (let m = 0; m < err.length; m++) if (err[m] < eps) return m
  return -1
}
