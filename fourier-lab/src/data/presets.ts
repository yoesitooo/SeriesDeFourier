// Figuras guardadas. Contornos en coordenadas de pantalla (y hacia abajo), como un trazo;
// gráficas en coordenadas matemáticas sobre [−π, π].

import type { Pt } from '../geometry/resample'

export interface Preset {
  id: string
  name: string
  mode: 'contour' | 'graph'
  points: Pt[]
  /** se suaviza como una foto (para contornos de píxeles) */
  smooth?: boolean
}

const flip = (pts: [number, number][]): Pt[] => pts.map(([x, y]) => ({ x: x * 100, y: -y * 100 }))

/** Agrega puntos intermedios en cada lado, como si el polígono se hubiera trazado a mano. */
function densify(pts: [number, number][], perEdge = 24): [number, number][] {
  const out: [number, number][] = []
  pts.forEach(([x, y], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length]
    for (let j = 0; j < perEdge; j++) out.push([x + ((x2 - x) * j) / perEdge, y + ((y2 - y) * j) / perEdge])
  })
  return out
}

function sample(n: number, f: (t: number) => [number, number]): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) out.push(f((2 * Math.PI * i) / n - Math.PI))
  return out
}

const heart = sample(400, (t) => [
  16 * Math.sin(t) ** 3,
  13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t),
]).map(([x, y]) => [x / 16, y / 16] as [number, number])

const star: [number, number][] = []
for (let i = 0; i < 10; i++) {
  const r = i % 2 === 0 ? 1 : 0.4
  const a = Math.PI / 2 + (i * Math.PI) / 5
  star.push([r * Math.cos(a), r * Math.sin(a)])
}

const circle = sample(240, (t) => [Math.cos(t), Math.sin(t)])

const house: [number, number][] = [
  [-1, -1], [1, -1], [1, 0.2], [0.65, 0.52], [0.65, 0.95], [0.4, 0.95],
  [0.4, 0.75], [0, 1.1], [-1, 0.2],
]

const square: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
const triangle: [number, number][] = [[-1, -0.8], [1, -0.8], [0, 1]]

const thermos: [number, number][] = [
  [-0.42, -1.4], [0.42, -1.4], [0.45, -1.3], [0.45, 0.78], [0.3, 0.92],
  [0.3, 1.0], [0.36, 1.02], [0.36, 1.35], [-0.36, 1.35], [-0.36, 1.02],
  [-0.3, 1.0], [-0.3, 0.92], [-0.45, 0.78], [-0.45, -1.3],
]

const line = (n: number, f: (x: number) => number): Pt[] => {
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const x = -Math.PI + (2 * Math.PI * i) / n
    out.push({ x, y: f(x) })
  }
  return out
}

export const PRESETS: Preset[] = [
  { id: 'corazon', name: 'Corazón', mode: 'contour', points: flip(heart) },
  { id: 'estrella', name: 'Estrella', mode: 'contour', points: flip(densify(star)) },
  { id: 'casa', name: 'Casa', mode: 'contour', points: flip(densify(house)) },
  { id: 'cuadrado', name: 'Cuadrado', mode: 'contour', points: flip(densify(square)) },
  { id: 'triangulo', name: 'Triángulo', mode: 'contour', points: flip(densify(triangle)) },
  { id: 'circulo', name: 'Círculo', mode: 'contour', points: flip(circle) },
  { id: 'termo', name: 'Termo', mode: 'contour', points: flip(densify(thermos, 10)) },
  { id: 'sierra', name: 'f(x) = x', mode: 'graph', points: line(400, (x) => x) },
  {
    id: 'cuadrada',
    name: 'Onda cuadrada (Gibbs)',
    mode: 'graph',
    points: [
      ...line(200, () => -1).filter((p) => p.x < -0.002),
      ...line(200, () => 1).filter((p) => p.x > 0.002),
    ],
  },
  { id: 'abs', name: 'f(x) = |x|', mode: 'graph', points: line(400, (x) => Math.abs(x)) },
  { id: 'parabola', name: 'f(x) = x²/π', mode: 'graph', points: line(400, (x) => (x * x) / Math.PI) },
]

// ---- figuras del usuario (localStorage, RF-03) ----

const KEY = 'fourierlab.saved.v1'

export function loadSaved(): Preset[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as Preset[]) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function saveFigure(p: Omit<Preset, 'id'>): Preset[] {
  const list = loadSaved()
  const item: Preset = { ...p, id: 'u' + Date.now().toString(36) }
  // redondear para no llenar el almacenamiento
  item.points = p.points.map((q) => ({ x: Math.round(q.x * 1000) / 1000, y: Math.round(q.y * 1000) / 1000 }))
  const next = [item, ...list].slice(0, 30)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* almacenamiento lleno o bloqueado */
  }
  return next
}

export function deleteSaved(id: string): Preset[] {
  const next = loadSaved().filter((p) => p.id !== id)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* ignorar */
  }
  return next
}
