// Archivo de imagen (subido o de la cámara nativa) -> RGBAImage reducida.

import type { RGBAImage } from '../vision/pipeline'

async function decode(file: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  if ('createImageBitmap' in window) {
    try {
      // respeta la orientación EXIF de las fotos del celular
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      /* se intenta con <img> */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

export async function fileToImage(file: Blob, maxSide = 512): Promise<RGBAImage> {
  const src = await decode(file)
  const sw = src.width
  const sh = src.height
  const s = Math.min(1, maxSide / Math.max(sw, sh))
  const w = Math.max(1, Math.round(sw * s))
  const h = Math.max(1, Math.round(sh * s))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(src, 0, 0, w, h)
  if ('close' in src && typeof src.close === 'function') src.close()
  const d = ctx.getImageData(0, 0, w, h)
  return { width: w, height: h, data: d.data }
}

export function imageToCanvas(img: RGBAImage, canvas: HTMLCanvasElement): void {
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d')!
  ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0)
}
