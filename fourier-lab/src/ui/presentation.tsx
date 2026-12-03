import { useEffect, useState } from 'react'
import { useStore } from '../state/store'

type WakeLockLike = { release: () => Promise<void> }

/** Pantalla completa + pantalla siempre encendida mientras se presenta. */
export function usePresentation() {
  const presentation = useStore((s) => s.presentation)
  useEffect(() => {
    if (!presentation) return
    let lock: WakeLockLike | null = null
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockLike> } }
    nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {})
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {})
    const onFs = () => {
      if (!document.fullscreenElement) useStore.getState().setPresentation(false)
    }
    document.addEventListener('fullscreenchange', onFs)
    return () => {
      document.removeEventListener('fullscreenchange', onFs)
      lock?.release().catch(() => {})
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    }
  }, [presentation])
}

/** Atajos: ←/→ m∓1, ↑/↓ m±10, 1 3 5 0(=10) T(=30), espacio anima, P presentación. */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const st = useStore.getState()
      const quick: Record<string, number> = { '1': 1, '3': 3, '5': 5, '0': 10, t: 30, T: 30 }
      if (e.key in quick) { st.setPlaying(false); st.setM(quick[e.key]) }
      else if (e.key === 'ArrowRight') { st.setPlaying(false); st.setM(st.m + 1) }
      else if (e.key === 'ArrowLeft') { st.setPlaying(false); st.setM(st.m - 1) }
      else if (e.key === 'ArrowUp') { st.setPlaying(false); st.setM(st.m + 10) }
      else if (e.key === 'ArrowDown') { st.setPlaying(false); st.setM(st.m - 10) }
      else if (e.key === ' ') { if (el?.tagName === 'BUTTON') return; st.setPlaying(!st.playing) }
      else if (e.key === 'p' || e.key === 'P') st.setPresentation(!st.presentation)
      else if (e.key === 'e' || e.key === 'E') st.setView(st.view === 'epicycles' ? 'figure' : 'epicycles')
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/** Cronómetro de 5 minutos para el ensayo (CA-07). */
export function Timer() {
  const [left, setLeft] = useState(300)
  const [running, setRunning] = useState(false)
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000)
    return () => clearInterval(id)
  }, [running])
  const mm = Math.floor(left / 60)
  const ss = String(left % 60).padStart(2, '0')
  return (
    <button
      className={`timer ${left <= 60 ? 'late' : ''}`}
      onClick={() => (left === 0 ? (setLeft(300), setRunning(false)) : setRunning(!running))}
      title="Cronómetro de 5 minutos: clic para iniciar o pausar"
    >
      {running ? '⏱' : '▷'} {mm}:{ss}
    </button>
  )
}
