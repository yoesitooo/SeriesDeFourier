import { useEffect, useRef, useState } from 'react'

/** Tamaño CSS del contenedor, observado con ResizeObserver. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      const r = e.contentRect
      setSize((s) => (Math.abs(s.w - r.width) < 0.5 && Math.abs(s.h - r.height) < 0.5 ? s : { w: r.width, h: r.height }))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

/** Prepara un canvas nítido (escala por devicePixelRatio) y devuelve su contexto en px CSS. */
export function setupCanvas(c: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  const dpr = Math.min(window.devicePixelRatio || 1, 3)
  const W = Math.max(1, Math.round(w * dpr))
  const H = Math.max(1, Math.round(h * dpr))
  if (c.width !== W) c.width = W
  if (c.height !== H) c.height = H
  c.style.width = `${w}px`
  c.style.height = `${h}px`
  const ctx = c.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return ctx
}

export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888'
}

export interface Palette {
  bg: string
  fg: string
  muted: string
  grid: string
  accent: string
  accent2: string
  original: string
  warn: string
  series: string[]
}

let cached: { key: string; p: Palette } | null = null

/** Colores del tema actual (se leen del CSS una vez por tema: el lienzo pide la paleta en cada cuadro). */
export function palette(): Palette {
  const key = document.documentElement.dataset.theme ?? ''
  if (cached && cached.key === key) return cached.p
  cached = { key, p: readPalette() }
  return cached.p
}

function readPalette(): Palette {
  return {
    bg: cssVar('--surface'),
    fg: cssVar('--fg'),
    muted: cssVar('--muted'),
    grid: cssVar('--grid'),
    accent: cssVar('--accent'),
    accent2: cssVar('--accent-2'),
    original: cssVar('--original'),
    warn: cssVar('--warn'),
    series: [cssVar('--s1'), cssVar('--s2'), cssVar('--s3'), cssVar('--s4'), cssVar('--s5')],
  }
}
