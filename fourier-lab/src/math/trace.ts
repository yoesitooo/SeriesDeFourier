// Registro de operaciones de un coeficiente: cada término k de la suma.
// Todo lo que el panel muestra sale de aquí.

import { fmt } from '../lib/format'

export type CoefKind = 'a' | 'b'

export interface TraceRow {
  k: number
  t: number
  /** valor de la función en t_k (x_k, y_k o f_k) */
  g: number
  /** cos(n t_k) o sin(n t_k) */
  basis: number
  product: number
  cumulative: number
}

export interface CoefTrace {
  kind: CoefKind
  n: number
  M: number
  rows: TraceRow[]
  /** Σ productos */
  sum: number
  /** 2/M */
  factor: number
  /** factor · sum = a_n o b_n */
  value: number
}

export function traceCoefficient(g: Float64Array, t: Float64Array, kind: CoefKind, n: number): CoefTrace {
  const M = g.length
  const rows: TraceRow[] = new Array(M)
  let sum = 0
  for (let k = 0; k < M; k++) {
    const basis = kind === 'a' ? Math.cos(n * t[k]) : Math.sin(n * t[k])
    const product = g[k] * basis
    sum += product
    rows[k] = { k, t: t[k], g: g[k], basis, product, cumulative: sum }
  }
  const factor = 2 / M
  const value = kind === 'b' && n === 0 ? 0 : factor * sum
  return { kind, n, M, rows, sum, factor, value }
}

export interface TraceTextOptions {
  variable: string // 'x', 'y' o 'f'
  graph?: { L: number }
}

/** Texto plano del cálculo, para pegar en el informe. */
export function traceToText(tr: CoefTrace, opt: TraceTextOptions): string {
  const v = opt.variable
  const fn = tr.kind === 'a' ? 'cos' : 'sin'
  const name = `${tr.kind}_${tr.n}`
  const lines: string[] = []
  if (opt.graph) {
    const L = fmt(opt.graph.L)
    lines.push(`${tr.kind}_n = (1/L) ∫_{-L}^{L} f(x) ${fn}(nπx/L) dx,  L = ${L}`)
    lines.push(`Con x = L·t/π:  ${name} ≈ (2/${tr.M}) Σ_{k=0}^{${tr.M - 1}} f_k ${fn}(${tr.n} t_k)`)
  } else {
    lines.push(`${tr.kind}_n = (1/π) ∫_{-π}^{π} ${v}(t) ${fn}(nt) dt`)
    lines.push(`${name} ≈ (2/${tr.M}) Σ_{k=0}^{${tr.M - 1}} ${v}_k ${fn}(${tr.n} t_k)`)
  }
  lines.push(`t_k = −π + 2π(k + 0.5)/${tr.M}`)
  lines.push('')
  lines.push(['k', 't_k', `${v}_k`, `${fn}(${tr.n} t_k)`, 'producto', 'acumulado'].join('\t'))
  const show = (r: TraceRow) =>
    lines.push([r.k, fmt(r.t), fmt(r.g), fmt(r.basis), fmt(r.product), fmt(r.cumulative)].join('\t'))
  const head = tr.rows.slice(0, 4)
  const tail = tr.rows.slice(-3)
  head.forEach(show)
  lines.push('…')
  tail.forEach(show)
  lines.push('')
  lines.push(`Σ productos = ${fmt(tr.sum)}`)
  lines.push(`${name} = (2/${tr.M}) · ${fmt(tr.sum)} = ${fmt(tr.value)}`)
  return lines.join('\n')
}
