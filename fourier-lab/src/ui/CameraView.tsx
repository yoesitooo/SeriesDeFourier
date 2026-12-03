import { useEffect, useRef, useState } from 'react'
import { activeFacing, captureFrame, listCameras, start, stop, type Facing } from '../camera/camera'
import { runPipeline } from '../vision/pipeline'
import { useStore } from '../state/store'
import { palette, setupCanvas, useSize } from './canvasUtil'
import { runPhoto } from './photoFlow'

const coarse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

function errorMessage(e: unknown): string {
  const name = (e as { name?: string })?.name
  if (!window.isSecureContext) return 'La cámara solo funciona con HTTPS. Abre la app con https:// (npm run dev:phone).'
  if (name === 'NotAllowedError') return 'Permiso de cámara denegado. Puedes usar "Subir foto" o la cámara nativa.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No se encontró una cámara disponible.'
  if (name === 'NotReadableError') return 'La cámara está ocupada por otra aplicación.'
  return 'No se pudo abrir la cámara: ' + String((e as Error)?.message ?? e)
}

export function CameraView() {
  const open = useStore((s) => s.cameraOpen)
  return open ? <CameraInner /> : null
}

function CameraInner() {
  const setCameraOpen = useStore((s) => s.setCameraOpen)
  const setInput = useStore((s) => s.setInput)
  const video = useRef<HTMLVideoElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const [box, size] = useSize<HTMLDivElement>()
  const [facing, setFacing] = useState<Facing>('environment')
  const [deviceId, setDeviceId] = useState<string | undefined>()
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [mirrored, setMirrored] = useState(false)
  const [liveContour, setLiveContour] = useState(true)

  // abrir / cambiar de cámara
  useEffect(() => {
    let cancelled = false
    setReady(false)
    setError(null)
    start({ facing, deviceId })
      .then(async (stream) => {
        if (cancelled) return
        const v = video.current!
        v.srcObject = stream
        await v.play().catch(() => {})
        const real = activeFacing(stream)
        // frontal -> vista espejada (como un espejo). Webcams de portátil no informan su cara: también se espejan.
        setMirrored(real === 'user' || (real === null && (facing === 'user' || !coarse())))
        setDevices(await listCameras())
        setReady(true)
      })
      .catch((e) => !cancelled && setError(errorMessage(e)))
    return () => {
      cancelled = true
    }
  }, [facing, deviceId])

  useEffect(() => () => stop(), [])

  // contorno en vivo: Otsu + Moore sobre un cuadro de ~160 px, unas 8 veces por segundo
  useEffect(() => {
    if (!ready || !liveContour) {
      if (overlay.current && size.w) setupCanvas(overlay.current, size.w, size.h)
      return
    }
    let busy = false
    let alive = true
    const id = setInterval(async () => {
      const v = video.current
      const c = overlay.current
      if (busy || !v || !c || !v.videoWidth || !size.w) return
      busy = true
      const small = captureFrame(v, 160)
      // mismo método que la foto; "toca el objeto" no tiene punto en vivo: se usa contraste
      const method = useStore.getState().photo.method
      let res
      try {
        if (method === 'person') {
          const ai = await import('../vision/ai')
          const prob = await ai.personProbability(small)
          res = runPipeline(small, { threshold: null, invert: false, stages: false, method, prob, clean: 1 })
        } else {
          res = runPipeline(small, { threshold: null, invert: false, stages: false, method: method === 'color' ? 'color' : 'contrast', clean: 1 })
        }
      } catch {
        busy = false
        return
      }
      busy = false
      if (!alive) return
      const ctx = setupCanvas(c, size.w, size.h)
      // el video se muestra con object-fit: contain
      const sc = Math.min(size.w / v.videoWidth, size.h / v.videoHeight)
      const dw = v.videoWidth * sc, dh = v.videoHeight * sc
      const ox = (size.w - dw) / 2, oy = (size.h - dh) / 2
      const k = dw / small.width
      ctx.beginPath()
      res.contour.forEach((p, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, ox + (p.x + 0.5) * k, oy + (p.y + 0.5) * k))
      ctx.closePath()
      ctx.lineJoin = 'round'
      ctx.strokeStyle = palette().accent
      ctx.globalAlpha = 0.25
      ctx.lineWidth = 10
      ctx.stroke()
      ctx.globalAlpha = 1
      ctx.lineWidth = 3
      ctx.stroke()
    }, 125)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [ready, liveContour, size])

  const capture = () => {
    const v = video.current
    if (!v || !v.videoWidth) return
    const img = captureFrame(v, 512) // sin espejo: orientación real
    stop()
    setCameraOpen(false)
    setInput('photo')
    runPhoto(img)
  }

  const canSwitch = devices.length > 1
  return (
    <div className="camera" role="dialog" aria-modal="true" aria-label="Cámara">
      <div ref={box} className={`camera-view ${mirrored ? 'mirrored' : ''}`}>
        <video ref={video} playsInline muted autoPlay data-testid="camera-video" />
        <canvas ref={overlay} className="camera-overlay" />
      </div>
      {error && <div className="camera-error" role="alert">{error}</div>}
      <div className="camera-bar">
        <button className="btn" onClick={() => { stop(); setCameraOpen(false) }}>
          Cerrar
        </button>
        {canSwitch && (
          <button
            className="btn"
            data-testid="switch-camera"
            onClick={() => {
              setDeviceId(undefined)
              setFacing((f) => (f === 'user' ? 'environment' : 'user'))
            }}
          >
            ⇄ {facing === 'user' ? 'Trasera' : 'Frontal'}
          </button>
        )}
        {devices.length > 2 && (
          <select
            aria-label="Elegir cámara"
            value={deviceId ?? ''}
            onChange={(e) => setDeviceId(e.target.value || undefined)}
          >
            <option value="">Automática</option>
            {devices.map((d, i) => (
              <option key={d.deviceId || i} value={d.deviceId}>
                {d.label || `Cámara ${i + 1}`}
              </option>
            ))}
          </select>
        )}
        <label className="check">
          <input type="checkbox" checked={liveContour} onChange={(e) => setLiveContour(e.target.checked)} />
          contorno en vivo
        </label>
        <button className="btn primary shutter" onClick={capture} disabled={!ready} data-testid="capture">
          Capturar
        </button>
      </div>
    </div>
  )
}
