import { useEffect } from 'react'
import { useStore } from '../state/store'

const QUICK = [1, 3, 5, 10, 30]
const SWEEP_MS = 9000

/** Animación de m: crece más despacio al principio, donde cada término cambia mucho la figura. */
export function useAnimation() {
  const playing = useStore((s) => s.playing)
  useEffect(() => {
    if (!playing) return
    const st = useStore.getState()
    const N = st.analysis?.N ?? 150
    const startM = st.m >= N ? 1 : st.m
    const u0 = Math.sqrt((startM - 1) / (N - 1))
    const t0 = performance.now() - u0 * SWEEP_MS
    let raf = 0
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / SWEEP_MS)
      const m = Math.round(1 + (N - 1) * u * u)
      if (m !== useStore.getState().m) useStore.getState().setM(m)
      if (u >= 1) useStore.getState().setPlaying(false)
      else raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [playing])
}

export function Controls() {
  const m = useStore((s) => s.m)
  const N = useStore((s) => s.analysis?.N ?? 150)
  const playing = useStore((s) => s.playing)
  const showOriginal = useStore((s) => s.showOriginal)
  const { setM, setPlaying, setShowOriginal } = useStore.getState()
  useAnimation()

  return (
    <div className="controls">
      <div className="m-row">
        <label htmlFor="m-slider" className="m-label">
          m = <output data-testid="m-value">{m}</output>
        </label>
        <input
          id="m-slider"
          type="range"
          min={1}
          max={N}
          value={m}
          onChange={(e) => {
            setPlaying(false)
            setM(+e.target.value)
          }}
          aria-label="Número de términos m"
        />
        <button
          className="btn primary icon"
          onClick={() => setPlaying(!playing)}
          aria-label={playing ? 'Pausar animación' : 'Animar m'}
          title="Animar (espacio)"
        >
          {playing ? '❚❚' : '▶'}
        </button>
      </div>
      <div className="quick-row">
        {QUICK.map((q) => (
          <button
            key={q}
            className={`chip ${m === q ? 'on' : ''}`}
            onClick={() => {
              setPlaying(false)
              setM(q)
            }}
          >
            {q}
          </button>
        ))}
        <button className="chip" onClick={() => setM(m - 1)} aria-label="m menos 1">−1</button>
        <button className="chip" onClick={() => setM(m + 1)} aria-label="m más 1">+1</button>
        <label className="check">
          <input type="checkbox" checked={showOriginal} onChange={(e) => setShowOriginal(e.target.checked)} />
          original
        </label>
      </div>
    </div>
  )
}
