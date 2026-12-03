import { useEffect } from 'react'
import { useStore } from '../state/store'
import { PRESETS } from '../data/presets'
import { InputBar } from './InputBar'
import { FigureCanvas } from './FigureCanvas'
import { Controls } from './Controls'
import { OperationsPanel } from './OperationsPanel'
import { CameraView } from './CameraView'
import { Spectrum } from './Spectrum'
import { Timer, usePresentation, useShortcuts } from './presentation'

export function App() {
  const theme = useStore((s) => s.theme)
  const presentation = useStore((s) => s.presentation)
  const sheetOpen = useStore((s) => s.sheetOpen)
  const source = useStore((s) => s.source)
  const toast = useStore((s) => s.toast)
  const { setTheme, setPresentation } = useStore.getState()
  usePresentation()
  useShortcuts()

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0f1420' : '#f6f7fb')
  }, [theme])

  useEffect(() => {
    if (!useStore.getState().analysis) useStore.getState().loadPreset(PRESETS[0])
  }, [])

  return (
    <div className={`app ${presentation ? 'presenting' : ''} ${sheetOpen ? 'sheet-open' : ''}`}>
      <header className="topbar">
        <h1>
          <svg viewBox="0 0 64 64" aria-hidden width="22" height="22">
            <path d="M6 36 C14 10, 20 10, 26 32 S38 54, 44 28 S52 16, 58 26" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
          </svg>
          Fourier Lab
        </h1>
        {source.label && <span className="source" data-testid="source-label">{source.label}</span>}
        <div className="spacer" />
        {presentation && <Timer />}
        <button
          className="btn icon ghost"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label={theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}
          title="Cambiar tema"
        >
          {theme === 'dark' ? '☀' : '☾'}
        </button>
        <button className="btn ghost" onClick={() => setPresentation(!presentation)} title="Presentación (P)">
          {presentation ? 'Salir' : 'Presentar'}
        </button>
      </header>
      <main className="workspace">
        <div className="left">
          <InputBar />
          <FigureCanvas />
          <Spectrum />
          <Controls />
        </div>
        <OperationsPanel />
      </main>
      <CameraView />
      {toast && (
        <div className="toast" role="status" data-testid="toast" key={toast}>
          {toast}
        </div>
      )}
    </div>
  )
}
