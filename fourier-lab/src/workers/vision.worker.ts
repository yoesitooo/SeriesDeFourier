/// <reference lib="webworker" />
import { runPipeline, type RGBAImage, type VisionParams } from '../vision/pipeline'

self.onmessage = (e: MessageEvent<{ id: number; image: RGBAImage; params: VisionParams }>) => {
  const { id, image, params } = e.data
  try {
    const result = runPipeline(image, params)
    const transfer = result.stages.map((s) => s.image.data.buffer as ArrayBuffer)
    ;(self as unknown as Worker).postMessage({ id, result }, transfer)
  } catch (err) {
    ;(self as unknown as Worker).postMessage({ id, error: String(err) })
  }
}
