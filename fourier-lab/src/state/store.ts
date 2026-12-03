import { create } from 'zustand'
import { analyzeContour, analyzeGraph, type Analysis } from '../math/analysis'
import type { Pt } from '../geometry/resample'
import { upperEnvelope } from '../geometry/heightFn'
import { loadSaved, PRESETS, type Preset } from '../data/presets'
import type { RGBAImage, VisionMethod, VisionResult } from '../vision/pipeline'

export type Mode = 'contour' | 'graph'
export type InputKind = 'draw' | 'photo' | 'preset'
export type TabId = 'prep' | 'table' | 'coef' | 'sum' | 'error'
export type CoefKind = 'a' | 'b'

/** Lo que el usuario dibujó o fotografió, tal cual. Se conserva al cambiar de modo. */
export interface Origin {
  kind: 'draw' | 'photo'
  mode: Mode
  points: Pt[]
  smooth?: boolean
  label: string
}

/** derived: la figura mostrada se obtuvo convirtiendo el origen al otro modo. */
export type Derived = 'envelope' | 'closed'

/** El origen expresado en el modo pedido. */
function originIn(o: Origin, target: Mode): { pts: Pt[]; smooth?: boolean; derived?: Derived } | null {
  if (o.mode === target) return { pts: o.points, smooth: o.smooth }
  if (target === 'graph') {
    // figura cerrada -> función de altura: el borde superior
    const c = analyzeContour(o.points, { smooth: o.smooth })
    return c ? { pts: upperEnvelope(c.prep.x, c.prep.y), derived: 'envelope' } : null
  }
  // curva f(x) -> contorno: se cierra (y de matemática a pantalla)
  return { pts: o.points.map((p) => ({ x: p.x, y: -p.y })), derived: 'closed' }
}

export interface PhotoState {
  image: RGBAImage | null
  result: VisionResult | null
  threshold: number | null
  invert: boolean
  /** punto tocado sobre la foto (píxeles de la imagen); null = mancha más grande */
  seed: Pt | null
  busy: boolean
  /** cómo se construye el mapa: contraste, color de fondo o IA */
  method: VisionMethod
  /** radio de la limpieza morfológica (px) */
  clean: number
  /** mensaje mientras trabaja (p. ej. "descargando la IA…") */
  status: string | null
}

export type FigureView = 'figure' | 'epicycles'
export type EpiStyle = 'xy' | 'complex'

interface State {
  mode: Mode
  input: InputKind
  analysis: Analysis | null
  source: { kind: 'draw' | 'photo' | 'preset'; label: string; derived?: Derived }
  origin: Origin | null
  m: number
  playing: boolean
  showOriginal: boolean
  tab: TabId
  coef: { kind: CoefKind; variable: number; n: number }
  photo: PhotoState
  /** vista del lienzo principal */
  view: FigureView
  epiStyle: EpiStyle
  /** velocidad de los epiciclos (1 = una vuelta cada 10 s) */
  epiSpeed: number
  /** muestra k resaltada en la figura (animación del coeficiente); null = ninguna */
  probeK: number | null
  cameraOpen: boolean
  presentation: boolean
  theme: 'dark' | 'light'
  sheetOpen: boolean
  toast: string | null
  saved: Preset[]

  setMode: (m: Mode) => void
  setInput: (k: InputKind) => void
  loadPoints: (pts: Pt[], o: { mode: Mode; label: string; kind: 'draw' | 'photo' | 'preset'; smooth?: boolean; derived?: Derived }) => boolean
  /** Carga un dibujo o una foto nuevos y los muestra en el modo actual. */
  loadOrigin: (o: Origin) => boolean
  loadPreset: (p: Preset) => void
  setM: (m: number) => void
  setPlaying: (p: boolean) => void
  setShowOriginal: (v: boolean) => void
  setTab: (t: TabId) => void
  setCoef: (c: Partial<State['coef']>) => void
  openCoef: (n: number, kind?: CoefKind, variable?: number) => void
  setPhoto: (p: Partial<PhotoState>) => void
  setView: (v: FigureView) => void
  setEpiStyle: (v: EpiStyle) => void
  setEpiSpeed: (v: number) => void
  setProbeK: (k: number | null) => void
  setCameraOpen: (v: boolean) => void
  setPresentation: (v: boolean) => void
  setTheme: (t: 'dark' | 'light') => void
  setSheetOpen: (v: boolean) => void
  showToast: (msg: string) => void
  setSaved: (s: Preset[]) => void
}

let toastTimer: ReturnType<typeof setTimeout> | undefined

function showOrigin(o: Origin, target: Mode): boolean {
  const r = originIn(o, target)
  const st = useStore.getState()
  if (!r) {
    st.showToast('No se pudo convertir la figura.')
    return false
  }
  const label = r.derived ? `${o.label} → ${target === 'graph' ? 'f(x)' : 'contorno'}` : o.label
  return st.loadPoints(r.pts, { mode: target, kind: o.kind, label, smooth: r.smooth, derived: r.derived })
}

const initialTheme = (): 'dark' | 'light' => {
  try {
    const t = localStorage.getItem('fourierlab.theme')
    if (t === 'light' || t === 'dark') return t
  } catch {
    /* sin almacenamiento */
  }
  return 'dark'
}

export const useStore = create<State>((set, get) => ({
  mode: 'contour',
  input: 'preset',
  analysis: null,
  source: { kind: 'preset', label: '' },
  origin: null,
  m: 10,
  playing: false,
  showOriginal: true,
  tab: 'coef',
  coef: { kind: 'b', variable: 0, n: 1 },
  photo: { image: null, result: null, threshold: null, invert: false, seed: null, busy: false, method: 'contrast', clean: 2, status: null },
  view: 'figure',
  epiStyle: 'xy',
  epiSpeed: 1,
  probeK: null,
  cameraOpen: false,
  presentation: false,
  theme: initialTheme(),
  sheetOpen: false,
  toast: null,
  saved: loadSaved(),

  setMode: (mode) => {
    const prevMode = get().mode
    if (mode === prevMode) return
    set({ mode })
    const { origin, source } = get()
    if (origin && source.kind !== 'preset') {
      // el dibujo o la foto se conservan: se re-interpretan en el nuevo modo
      const ok = showOrigin(origin, mode)
      if (!ok) set({ mode: prevMode })
      if (ok && origin.mode !== mode) {
        get().showToast(
          mode === 'graph'
            ? 'f(x) = borde superior de tu figura (para cada x, el y más alto)'
            : 'Tu curva f(x) se cerró y se usa como contorno',
        )
      }
      return
    }
    const first = PRESETS.find((p) => p.mode === mode)
    if (get().input !== 'draw' && first) get().loadPreset(first)
    else set({ analysis: null, source: { kind: 'draw', label: '' } })
  },
  setInput: (input) => {
    set({ input })
  },
  loadPoints: (pts, o) => {
    const analysis = o.mode === 'contour' ? analyzeContour(pts, { smooth: o.smooth }) : analyzeGraph(pts, Math.PI)
    if (!analysis) {
      get().showToast(o.kind === 'photo' ? 'No se encontró un contorno claro. Ajusta el umbral o invierte.' : 'Trazo muy corto: se ignora.')
      return false
    }
    const coef = get().coef
    set({
      analysis,
      mode: o.mode,
      source: { kind: o.kind, label: o.label, derived: o.derived },
      coef: { ...coef, variable: o.mode === 'graph' ? 0 : coef.variable },
    })
    return true
  },
  loadOrigin: (o) => {
    const prev = get().origin
    set({ origin: o })
    const ok = showOrigin(o, get().mode)
    if (!ok) set({ origin: prev })
    return ok
  },
  loadPreset: (p) => {
    set({ origin: null })
    get().loadPoints(p.points, { mode: p.mode, label: p.name, kind: 'preset', smooth: p.smooth })
  },
  setM: (m) => set({ m: Math.max(1, Math.min(get().analysis?.N ?? 150, Math.round(m))) }),
  setPlaying: (playing) => set({ playing }),
  setShowOriginal: (showOriginal) => set({ showOriginal }),
  setTab: (tab) => set({ tab }),
  setCoef: (c) => set({ coef: { ...get().coef, ...c } }),
  openCoef: (n, kind, variable) =>
    set({
      tab: 'coef',
      sheetOpen: true,
      coef: {
        kind: kind ?? (n === 0 ? 'a' : get().coef.kind),
        variable: variable ?? get().coef.variable,
        n,
      },
    }),
  setPhoto: (p) => set({ photo: { ...get().photo, ...p } }),
  setView: (view) => set({ view }),
  setEpiStyle: (epiStyle) => set({ epiStyle }),
  setEpiSpeed: (epiSpeed) => set({ epiSpeed }),
  setProbeK: (probeK) => set({ probeK }),
  setCameraOpen: (cameraOpen) => set({ cameraOpen }),
  setPresentation: (presentation) => set({ presentation }),
  setTheme: (theme) => {
    try {
      localStorage.setItem('fourierlab.theme', theme)
    } catch {
      /* ignorar */
    }
    set({ theme })
  },
  setSheetOpen: (sheetOpen) => set({ sheetOpen }),
  showToast: (toast) => {
    clearTimeout(toastTimer)
    set({ toast })
    toastTimer = setTimeout(() => set({ toast: null }), 2800)
  },
  setSaved: (saved) => set({ saved }),
}))
