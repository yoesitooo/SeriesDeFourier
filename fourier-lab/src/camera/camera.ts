// Cámara frontal y trasera con getUserMedia (sección 3 del documento de stack).

import type { RGBAImage } from '../vision/pipeline'

export type Facing = 'user' | 'environment'

let current: MediaStream | null = null

export const cameraSupported = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext

export async function listCameras(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return []
  const all = await navigator.mediaDevices.enumerateDevices()
  return all.filter((d) => d.kind === 'videoinput')
}

export function stop(): void {
  current?.getTracks().forEach((t) => t.stop())
  current = null
}

/** Usa `ideal` (no `exact`): el portátil solo tiene cámara frontal y `exact` lanzaría error. */
export async function start(opts: { facing: Facing; deviceId?: string }): Promise<MediaStream> {
  stop() // muchos teléfonos no abren dos cámaras a la vez
  const video: MediaTrackConstraints = opts.deviceId
    ? { deviceId: { exact: opts.deviceId } }
    : { facingMode: { ideal: opts.facing } }
  video.width = { ideal: 1280 }
  video.height = { ideal: 720 }
  current = await navigator.mediaDevices.getUserMedia({ video, audio: false })
  return current
}

/** Cara real de la cámara abierta, o null si el navegador no la informa (típico en webcams). */
export function activeFacing(stream: MediaStream): Facing | null {
  const s = stream.getVideoTracks()[0]?.getSettings?.()
  return s?.facingMode === 'user' || s?.facingMode === 'environment' ? s.facingMode : null
}

/** Cuadro actual del video, sin espejo, reducido a maxSide px en el lado mayor. */
export function captureFrame(video: HTMLVideoElement, maxSide = 512): RGBAImage {
  const vw = video.videoWidth || 640
  const vh = video.videoHeight || 480
  const s = Math.min(1, maxSide / Math.max(vw, vh))
  const w = Math.max(1, Math.round(vw * s))
  const h = Math.max(1, Math.round(vh * s))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(video, 0, 0, w, h)
  const d = ctx.getImageData(0, 0, w, h)
  return { width: w, height: h, data: d.data }
}
