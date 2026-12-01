/** 6 decimales; notación científica por debajo de 1e-3 (PRD §6). */
export function fmt(v: number, decimals = 6): string {
  if (!Number.isFinite(v)) return String(v)
  if (v === 0) return '0'
  const a = Math.abs(v)
  if (a < 1e-3) return v.toExponential(3)
  return v.toFixed(decimals)
}

/** Versión para LaTeX: 1.2e-4 -> 1.2\times10^{-4} */
export function fmtTex(v: number, decimals = 6): string {
  const s = fmt(v, decimals)
  const m = s.match(/^(-?[\d.]+)e([+-]\d+)$/)
  if (!m) return s
  return `${m[1]}\\times10^{${parseInt(m[2], 10)}}`
}

/** Envuelve en paréntesis los negativos: (−0.25) */
export function parenTex(v: number, decimals = 6): string {
  const s = fmtTex(v, decimals)
  return v < 0 ? `(${s})` : s
}
