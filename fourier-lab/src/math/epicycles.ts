// Epiciclos: la misma suma parcial S_m vista como círculos que giran.
//
// Real (x e y por separado): cada término a_n cos(nt) + b_n sin(nt) = A_n cos(nt − φ_n),
// con A_n = √(a_n² + b_n²) y φ_n = atan2(b_n, a_n). Es la proyección de un vector de largo A_n
// que gira n veces por vuelta: un círculo por término.
//
// Complejo: z(t) = x(t) + i·y(t) = Σ_{n=−m..m} c_n e^{int}, con
//   c_0  = (a_0^x + i a_0^y)/2
//   c_n  = [(a_n^x + b_n^y) + i(a_n^y − b_n^x)]/2
//   c_−n = [(a_n^x − b_n^y) + i(b_n^x + a_n^y)]/2
// Son los mismos coeficientes reordenados: la punta de la cadena dibuja exactamente S_m.

import type { Coefficients } from './fourier'

export interface Phasor {
  /** frecuencia (vueltas por periodo); negativa = gira al revés */
  n: number
  /** radio */
  r: number
  /** fase inicial: el vector en t es r·(cos(n t − phase), sin(n t − phase)) */
  phase: number
}

/** Círculos de una serie real, del más grande al más chico. */
export function realPhasors(c: Coefficients, m: number): Phasor[] {
  const out: Phasor[] = []
  for (let n = 1; n <= Math.min(m, c.N); n++) {
    const r = Math.hypot(c.a[n], c.b[n])
    if (r > 0) out.push({ n, r, phase: Math.atan2(c.b[n], c.a[n]) })
  }
  return out.sort((p, q) => q.r - p.r)
}

/** Círculos complejos de (x(t), y(t)), del más grande al más chico (sin c_0, que es el centro). */
export function complexPhasors(cx: Coefficients, cy: Coefficients, m: number): Phasor[] {
  const out: Phasor[] = []
  const N = Math.min(m, cx.N, cy.N)
  for (let n = 1; n <= N; n++) {
    const ax = cx.a[n], bx = cx.b[n], ay = cy.a[n], by = cy.b[n]
    const pr = (ax + by) / 2, pi = (ay - bx) / 2 // c_n
    const nr = (ax - by) / 2, ni = (bx + ay) / 2 // c_−n
    // c·e^{ift} = |c|·(cos(ft + arg c), sin(ft + arg c)) -> phase = −arg c
    const rp = Math.hypot(pr, pi)
    const rn = Math.hypot(nr, ni)
    if (rp > 0) out.push({ n, r: rp, phase: -Math.atan2(pi, pr) })
    if (rn > 0) out.push({ n: -n, r: rn, phase: -Math.atan2(ni, nr) })
  }
  return out.sort((p, q) => q.r - p.r)
}

/** Punta de la cadena en el instante t (en las mismas unidades que los coeficientes). */
export function chainTip(ph: Phasor[], t: number, x0 = 0, y0 = 0): { x: number; y: number } {
  let x = x0, y = y0
  for (const p of ph) {
    const a = p.n * t - p.phase
    x += p.r * Math.cos(a)
    y += p.r * Math.sin(a)
  }
  return { x, y }
}

export const totalRadius = (ph: Phasor[]) => ph.reduce((s, p) => s + p.r, 0)
