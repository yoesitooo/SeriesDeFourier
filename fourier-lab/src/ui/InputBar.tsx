import { useRef } from 'react'
import { useStore, type InputKind } from '../state/store'
import { deleteSaved, PRESETS, saveFigure } from '../data/presets'
import { cameraSupported } from '../camera/camera'
import { loadPhotoFile, runPhoto } from './photoFlow'

const coarse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

function FileButton(props: { label: string; capture?: 'user' | 'environment'; testid: string; primary?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button className={`btn ${props.primary ? 'primary' : ''}`} onClick={() => ref.current?.click()}>
        {props.label}
      </button>
      <input
        ref={ref}
        data-testid={props.testid}
        type="file"
        accept="image/*"
        capture={props.capture}
        hidden
        onChange={(e) => {
          loadPhotoFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </>
  )
}

function PhotoRow() {
  const photo = useStore((s) => s.photo)
  const setPhoto = useStore((s) => s.setPhoto)
  const setCameraOpen = useStore((s) => s.setCameraOpen)
  const live = cameraSupported()
  const mobile = coarse()
  const thr = photo.threshold ?? photo.result?.otsu ?? 128
  return (
    <div className="ctx-col">
      <div className="ctx-row">
        {live && (
          <button className="btn primary" onClick={() => setCameraOpen(true)} data-testid="open-camera">
            📷 Cámara en vivo
          </button>
        )}
        {mobile && <FileButton label="Trasera (nativa)" capture="environment" testid="file-back" />}
        {mobile && <FileButton label="Frontal (nativa)" capture="user" testid="file-front" />}
        <FileButton label="Subir foto" testid="file-upload" primary={!live} />
      </div>
      {photo.image && (
        <div className="ctx-row threshold-row">
          <label htmlFor="thr">Umbral {thr}</label>
          <input
            id="thr"
            type="range"
            min={0}
            max={255}
            value={thr}
            onChange={(e) => {
              setPhoto({ threshold: +e.target.value })
              runPhoto()
            }}
          />
          <button
            className="chip"
            onClick={() => {
              setPhoto({ threshold: null })
              runPhoto()
            }}
          >
            Otsu
          </button>
          <label className="check" title={photo.seed ? 'El punto que tocaste ya decide qué es objeto' : undefined}>
            <input
              type="checkbox"
              checked={photo.invert}
              disabled={!!photo.seed}
              onChange={(e) => {
                setPhoto({ invert: e.target.checked })
                runPhoto()
              }}
            />
            invertir
          </label>
          {photo.seed && (
            <button className="chip on" onClick={() => { setPhoto({ seed: null }); runPhoto() }} title="Volver a la mancha más grande">
              objeto tocado ✕
            </button>
          )}
          {photo.busy && <span className="muted">procesando…</span>}
          {!photo.busy && photo.result && <span className="muted">{Math.round(photo.result.ms)} ms</span>}
        </div>
      )}
      {!photo.image && <p className="muted small">Objeto sobre fondo liso y con buen contraste. Se toma solo el contorno exterior.</p>}
    </div>
  )
}

function PresetRow() {
  const saved = useStore((s) => s.saved)
  const source = useStore((s) => s.source)
  const mode = useStore((s) => s.mode)
  const loadPreset = useStore((s) => s.loadPreset)
  const setSaved = useStore((s) => s.setSaved)
  const list = PRESETS.filter((p) => p.mode === mode)
  const mine = saved.filter((p) => p.mode === mode)
  return (
    <div className="ctx-row scroll-x" role="list">
      {list.map((p) => (
        <button
          key={p.id}
          role="listitem"
          className={`chip ${source.kind === 'preset' && source.label === p.name ? 'on' : ''}`}
          onClick={() => loadPreset(p)}
        >
          {p.name}
        </button>
      ))}
      {mine.map((p) => (
        <span key={p.id} className={`chip saved ${source.label === p.name ? 'on' : ''}`} role="listitem">
          <button onClick={() => loadPreset(p)}>★ {p.name}</button>
          <button aria-label={`Borrar ${p.name}`} onClick={() => setSaved(deleteSaved(p.id))}>
            ×
          </button>
        </span>
      ))}
    </div>
  )
}

function DrawRow() {
  const origin = useStore((s) => s.origin)
  const source = useStore((s) => s.source)
  const mode = useStore((s) => s.mode)
  const setSaved = useStore((s) => s.setSaved)
  const showToast = useStore((s) => s.showToast)
  const canSave = !!origin && origin.kind === 'draw' && source.kind === 'draw'
  return (
    <div className="ctx-row">
      <span className="muted small">
        {mode === 'graph' ? 'Una sola curva, de izquierda a derecha.' : 'Un solo trazo cerrado. Con menos de 8 puntos se ignora.'}
      </span>
      <button
        className="btn"
        disabled={!canSave}
        onClick={() => {
          if (!origin) return
          const name = window.prompt('Nombre de la figura', `Mi figura ${useStore.getState().saved.length + 1}`)
          if (!name) return
          setSaved(saveFigure({ name, mode: origin.mode, points: origin.points }))
          showToast(`"${name}" guardada en este navegador`)
        }}
      >
        Guardar dibujo
      </button>
    </div>
  )
}

const INPUTS: { id: InputKind; label: string }[] = [
  { id: 'preset', label: 'Guardadas' },
  { id: 'draw', label: 'Dibujar' },
  { id: 'photo', label: 'Foto' },
]

export function InputBar() {
  const input = useStore((s) => s.input)
  const mode = useStore((s) => s.mode)
  const setInput = useStore((s) => s.setInput)
  const setMode = useStore((s) => s.setMode)
  return (
    <section className="inputbar" aria-label="Entrada">
      <div className="ctx-row">
        <div className="seg" role="tablist" aria-label="Origen de la figura">
          {INPUTS.map((i) => (
            <button key={i.id} role="tab" aria-selected={input === i.id} className={input === i.id ? 'on' : ''} onClick={() => setInput(i.id)}>
              {i.label}
            </button>
          ))}
        </div>
        <div className="seg" role="tablist" aria-label="Modo">
          <button role="tab" aria-selected={mode === 'contour'} className={mode === 'contour' ? 'on' : ''} onClick={() => setMode('contour')}>
            Contorno
          </button>
          <button
            role="tab"
            aria-selected={mode === 'graph'}
            className={mode === 'graph' ? 'on' : ''}
            onClick={() => setMode('graph')}
          >
            Gráfica f(x)
          </button>
        </div>
      </div>
      {input === 'preset' && <PresetRow />}
      {input === 'draw' && <DrawRow />}
      {input === 'photo' && <PhotoRow />}
    </section>
  )
}
