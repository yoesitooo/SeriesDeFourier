// Segmentación con IA (MediaPipe, todo en el navegador; sin servidor).
//   person: "selfie segmenter" -> probabilidad de que cada píxel sea parte de una persona
//   touch : "magic touch"      -> probabilidad de que cada píxel sea parte del objeto tocado
// Devuelve un mapa 0..255 del mismo tamaño que la imagen; el resto del pipeline (umbral,
// limpieza, contorno de Moore) es el mismo que con los métodos clásicos.
// El paquete (~150 KB) y el runtime WASM se cargan solo la primera vez que se usa la IA.

import type { RGBAImage } from './pipeline'
import type { Pt } from '../geometry/resample'

type Vision = typeof import('@mediapipe/tasks-vision')
type Fileset = Awaited<ReturnType<Vision['FilesetResolver']['forVisionTasks']>>
type MPMaskLike = { width: number; height: number; getAsFloat32Array(): Float32Array }

const REMOTE = {
  selfie: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
  touch: 'https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/latest/magic_touch.tflite',
}

const local = (p: string) => new URL(p, document.baseURI).href

let visionP: Promise<{ vision: Vision; fileset: Fileset }> | null = null
function loadVision() {
  visionP ??= (async () => {
    const vision = await import('@mediapipe/tasks-vision')
    const fileset = await vision.FilesetResolver.forVisionTasks(local('mediapipe'))
    return { vision, fileset }
  })().catch((e) => {
    visionP = null
    throw e
  })
  return visionP
}

/** Modelo local (public/models) si existe; si no, el oficial en línea. */
async function modelPath(name: 'selfie' | 'touch'): Promise<string> {
  const file = local(`models/${name === 'selfie' ? 'selfie_segmenter' : 'magic_touch'}.tflite`)
  try {
    const r = await fetch(file, { method: 'HEAD' })
    const type = r.headers.get('content-type') ?? ''
    if (r.ok && !type.includes('text/html')) return file
  } catch {
    /* sin archivo local */
  }
  return REMOTE[name]
}

type Segmenter = import('@mediapipe/tasks-vision').ImageSegmenter
type Interactive = import('@mediapipe/tasks-vision').InteractiveSegmenterLegacy
let selfieP: Promise<Segmenter> | null = null
let touchP: Promise<Interactive> | null = null

function getSelfie() {
  selfieP ??= (async () => {
    const { vision, fileset } = await loadVision()
    return vision.ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: await modelPath('selfie'), delegate: 'CPU' },
      runningMode: 'IMAGE',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    })
  })().catch((e) => {
    selfieP = null
    throw e
  })
  return selfieP
}

function getTouch() {
  touchP ??= (async () => {
    const { vision, fileset } = await loadVision()
    return vision.InteractiveSegmenterLegacy.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: await modelPath('touch'), delegate: 'CPU' },
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    })
  })().catch((e) => {
    touchP = null
    throw e
  })
  return touchP
}

/** Lleva la máscara (que puede venir en otra resolución) al tamaño de la imagen, a 0..255. */
function toBytes(mask: MPMaskLike, w: number, h: number): Uint8Array {
  const f = mask.getAsFloat32Array()
  const out = new Uint8Array(w * h)
  const mw = mask.width, mh = mask.height
  for (let y = 0; y < h; y++) {
    const my = Math.min(mh - 1, Math.floor(((y + 0.5) * mh) / h))
    for (let x = 0; x < w; x++) {
      const mx = Math.min(mw - 1, Math.floor(((x + 0.5) * mw) / w))
      out[y * w + x] = Math.max(0, Math.min(255, Math.round(f[my * mw + mx] * 255)))
    }
  }
  return out
}

const toImageData = (img: RGBAImage) => new ImageData(new Uint8ClampedArray(img.data), img.width, img.height)

/** ¿Ya está cargado el modelo? (para avisar "descargando IA…" solo la primera vez) */
export const aiReady = { person: false, touch: false }

export async function personProbability(img: RGBAImage): Promise<Uint8Array> {
  const seg = await getSelfie()
  aiReady.person = true
  const res = seg.segment(toImageData(img))
  try {
    const masks = res.confidenceMasks ?? []
    if (!masks.length) throw new Error('la IA no devolvió máscara')
    // el modelo de selfie da una sola máscara (persona); si diera fondo/persona, la persona es la última
    return toBytes(masks[masks.length - 1], img.width, img.height)
  } finally {
    res.close()
  }
}

export async function touchProbability(img: RGBAImage, p: Pt): Promise<Uint8Array> {
  const seg = await getTouch()
  aiReady.touch = true
  const res = seg.segment(toImageData(img), {
    keypoint: { x: Math.min(1, Math.max(0, p.x / img.width)), y: Math.min(1, Math.max(0, p.y / img.height)) },
  })
  try {
    const masks = res.confidenceMasks ?? []
    if (!masks.length) throw new Error('la IA no devolvió máscara')
    return toBytes(masks[masks.length - 1], img.width, img.height)
  } finally {
    res.close()
  }
}
