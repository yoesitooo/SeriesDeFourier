import { useStore } from '../state/store'
import { processImage } from '../vision/client'
import { fileToImage } from '../camera/image'
import type { RGBAImage, VisionMethod } from '../vision/pipeline'
import type { Pt } from '../geometry/resample'

let seq = 0

// La IA es lo más lento: se recuerda su resultado para la última imagen (y punto tocado).
let aiCache: { image: RGBAImage; method: VisionMethod; key: string; prob: Uint8Array } | null = null

async function aiProbability(image: RGBAImage, method: VisionMethod, seed: Pt | null): Promise<Uint8Array> {
  const p = seed ?? { x: image.width / 2, y: image.height / 2 }
  const key = method === 'touch' ? `${Math.round(p.x)},${Math.round(p.y)}` : ''
  if (aiCache && aiCache.image === image && aiCache.method === method && aiCache.key === key) return aiCache.prob
  const ai = await import('../vision/ai')
  const first = method === 'person' ? !ai.aiReady.person : !ai.aiReady.touch
  useStore.getState().setPhoto({ status: first ? 'Cargando la IA (solo la primera vez)…' : 'La IA está mirando la foto…' })
  const prob = method === 'person' ? await ai.personProbability(image) : await ai.touchProbability(image, p)
  aiCache = { image, method, key, prob }
  return prob
}

/** Corre el pipeline con los parámetros actuales y carga el contorno resultante. */
export async function runPhoto(newImage?: RGBAImage): Promise<void> {
  const st = useStore.getState()
  if (newImage) st.setPhoto({ image: newImage, threshold: null, invert: false, seed: null, result: null })
  const { image, threshold, invert, seed, method, clean } = useStore.getState().photo
  if (!image) return
  const my = ++seq
  st.setPhoto({ busy: true, status: null })
  try {
    const ai = method === 'person' || method === 'touch'
    const prob = ai ? await aiProbability(image, method, seed) : null
    if (my !== seq) return
    useStore.getState().setPhoto({ status: null })
    const result = await processImage(image, { threshold, invert, seed, method, prob, clean })
    if (my !== seq) return // llegó un cálculo más nuevo
    useStore.getState().setPhoto({ result, busy: false })
    const ok = useStore.getState().loadOrigin({ kind: 'photo', mode: 'contour', points: result.contour, label: 'Foto', smooth: true })
    if (newImage) {
      // mostrar las etapas de inmediato, por si hay que tocar el objeto
      useStore.getState().setTab('prep')
      if (ok) useStore.getState().showToast('¿No tomó el objeto? Tócalo en la foto o prueba otro método.')
    }
  } catch (e) {
    if (my !== seq) return
    useStore.getState().setPhoto({ busy: false, status: null })
    const msg = String(e instanceof Error ? e.message : e)
    useStore.getState().showToast(
      method === 'person' || method === 'touch'
        ? `No se pudo usar la IA (${msg.slice(0, 60)}). Prueba Contraste o Color.`
        : 'No se pudo procesar la foto: ' + msg,
    )
  }
}

/** Cambia el método y vuelve a procesar. */
export function setMethod(method: VisionMethod) {
  const st = useStore.getState()
  // con "objeto tocado" el toque sirve de pista para la IA; en los demás se conserva
  st.setPhoto({ method, threshold: null, invert: false })
  runPhoto()
}

export async function loadPhotoFile(file: File | undefined | null): Promise<void> {
  if (!file) return
  try {
    const img = await fileToImage(file, 512)
    useStore.getState().setInput('photo')
    await runPhoto(img)
  } catch {
    useStore.getState().showToast('No se pudo leer la imagen.')
  }
}
