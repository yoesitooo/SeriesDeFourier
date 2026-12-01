// Une geometría + Fourier en un solo objeto que consume la interfaz.

import { amplitudes, coeffs, errorCurve, M_DEFAULT, N_DEFAULT, tGrid, type Coefficients } from './fourier'
import { prepareContour, type ContourPrep, type Pt } from '../geometry/resample'
import { prepareGraph, type GraphPrep } from '../geometry/heightFn'

export type VarName = 'x' | 'y' | 'f'

export interface SeriesData {
  name: VarName
  g: Float64Array
  c: Coefficients
  amp: Float64Array
}

interface Base {
  M: number
  N: number
  t: Float64Array
  err: Float64Array
}

export interface ContourAnalysis extends Base {
  mode: 'contour'
  prep: ContourPrep
  series: [SeriesData, SeriesData]
}

export interface GraphAnalysis extends Base {
  mode: 'graph'
  prep: GraphPrep
  series: [SeriesData]
  L: number
}

export type Analysis = ContourAnalysis | GraphAnalysis

const T_CACHE = new Map<number, Float64Array>()
export function sharedT(M: number): Float64Array {
  let t = T_CACHE.get(M)
  if (!t) T_CACHE.set(M, (t = tGrid(M)))
  return t
}

function series(name: VarName, g: Float64Array, t: Float64Array, N: number): SeriesData {
  const c = coeffs(g, t, N)
  return { name, g, c, amp: amplitudes(c) }
}

export function analyzeContour(
  points: Pt[],
  opts: { M?: number; N?: number; smooth?: boolean } = {},
): ContourAnalysis | null {
  const M = opts.M ?? M_DEFAULT
  const N = opts.N ?? N_DEFAULT
  const prep = prepareContour(points, M, { smooth: opts.smooth })
  if (!prep) return null
  const t = sharedT(M)
  const sx = series('x', prep.x, t, N)
  const sy = series('y', prep.y, t, N)
  const err = errorCurve([sx, sy], t)
  return { mode: 'contour', M, N, t, prep, series: [sx, sy], err }
}

export function analyzeGraph(
  points: Pt[],
  L: number = Math.PI,
  opts: { M?: number; N?: number } = {},
): GraphAnalysis | null {
  const M = opts.M ?? M_DEFAULT
  const N = opts.N ?? N_DEFAULT
  const t = sharedT(M)
  const prep = prepareGraph(points, L, t)
  if (!prep) return null
  const sf = series('f', prep.f, t, N)
  const err = errorCurve([sf], t)
  return { mode: 'graph', M, N, t, prep, series: [sf], err, L }
}
