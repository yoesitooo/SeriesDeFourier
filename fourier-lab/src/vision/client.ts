// Ejecuta el pipeline en un Web Worker (y en el hilo principal si el worker no está disponible).

import { runPipeline, type RGBAImage, type VisionParams, type VisionResult } from './pipeline'

let worker: Worker | null = null
let failed = false
let seq = 0
const pending = new Map<number, { resolve: (r: VisionResult) => void; reject: (e: Error) => void }>()

function getWorker(): Worker | null {
  if (failed) return null
  if (worker) return worker
  try {
    worker = new Worker(new URL('../workers/vision.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; result?: VisionResult; error?: string }>) => {
      const p = pending.get(e.data.id)
      if (!p) return
      pending.delete(e.data.id)
      if (e.data.result) p.resolve(e.data.result)
      else p.reject(new Error(e.data.error ?? 'error en el worker'))
    }
    worker.onerror = () => {
      failed = true
      worker = null
    }
    return worker
  } catch {
    failed = true
    return null
  }
}

export function processImage(image: RGBAImage, params: VisionParams): Promise<VisionResult> {
  const w = getWorker()
  if (!w) return Promise.resolve(runPipeline(image, params))
  const id = ++seq
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    // se envía una copia: la imagen original se conserva para reprocesar con otro umbral
    const copy: RGBAImage = { width: image.width, height: image.height, data: new Uint8ClampedArray(image.data) }
    w.postMessage({ id, image: copy, params }, [copy.data.buffer])
  }).catch(() => runPipeline(image, params)) as Promise<VisionResult>
}
