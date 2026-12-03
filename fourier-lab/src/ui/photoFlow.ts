import { useStore } from '../state/store'
import { processImage } from '../vision/client'
import { fileToImage } from '../camera/image'
import type { RGBAImage } from '../vision/pipeline'

let seq = 0

/** Corre el pipeline con el umbral/inversión actuales y carga el contorno resultante. */
export async function runPhoto(newImage?: RGBAImage): Promise<void> {
  const st = useStore.getState()
  if (newImage) st.setPhoto({ image: newImage, threshold: null, invert: false, seed: null, result: null })
  const { image, threshold, invert, seed } = useStore.getState().photo
  if (!image) return
  const my = ++seq
  st.setPhoto({ busy: true })
  try {
    const result = await processImage(image, { threshold, invert, seed })
    if (my !== seq) return // llegó un cálculo más nuevo
    useStore.getState().setPhoto({ result, busy: false })
    useStore.getState().loadOrigin({ kind: 'photo', mode: 'contour', points: result.contour, label: 'Foto', smooth: true })
    if (newImage) {
      // mostrar las etapas de inmediato, por si hay que tocar el objeto
      useStore.getState().setTab('prep')
      useStore.getState().showToast('¿No tomó el objeto? Tócalo en cualquier imagen de Preparación.')
    }
  } catch (e) {
    useStore.getState().setPhoto({ busy: false })
    useStore.getState().showToast('No se pudo procesar la foto: ' + String(e))
  }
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
