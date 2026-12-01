import { useMemo, useState } from 'react'
import { useStore } from '../../state/store'
import { minMForError } from '../../math/fourier'
import { fmt } from '../../lib/format'
import { Tex } from '../Tex'
import { LineChart, type ChartSeries } from '../LineChart'

const EPS = [0.1, 0.05, 0.02, 0.01, 0.005, 0.001]

export function ErrorTab() {
  const an = useStore((s) => s.analysis)
  const m = useStore((s) => s.m)
  const setM = useStore((s) => s.setM)
  const [eps, setEps] = useState(0.01)

  const spectrum = useMemo<ChartSeries[] | null>(() => {
    if (!an) return null
    const ns = Float64Array.from({ length: an.N }, (_, i) => i + 1)
    return an.series.map((s, i) => ({
      x: ns,
      y: s.amp.subarray(1),
      stem: true,
      label: an.mode === 'contour' ? `A_n de ${s.name}(t)` : 'A_n',
      color: i ? 'var(--s2)' : 'var(--accent)',
      width: 1.6,
    }))
  }, [an])
  const ms = useMemo(() => (an ? Float64Array.from({ length: an.N + 1 }, (_, i) => i) : null), [an])

  if (!an || !spectrum || !ms) return <p className="muted">Aún no hay figura.</p>
  const need = minMForError(an.err, eps)
  const contour = an.mode === 'contour'

  return (
    <div className="tab-body">
      <section className="formula-card">
        <p className="label">Error cuadrático medio</p>
        <Tex
          block
          tex={
            contour
              ? `\\mathrm{ECM}(m) = \\sqrt{\\frac{1}{M}\\sum_{k=0}^{M-1}\\Big[(x_k - S_m^x(t_k))^2 + (y_k - S_m^y(t_k))^2\\Big]}`
              : `\\mathrm{ECM}(m) = \\sqrt{\\frac{1}{M}\\sum_{k=0}^{M-1}(f_k - S_m(x_k))^2}`
          }
        />
        <p className="check-line">
          ECM({m}) = <b data-testid="ecm-value">{fmt(an.err[m])}</b> · ECM(1) = {fmt(an.err[1])} · ECM({an.N}) = {fmt(an.err[an.N])}
        </p>
      </section>

      <section>
        <h3>ECM contra m (escala logarítmica)</h3>
        <LineChart
          ariaLabel="Error contra m"
          series={[{ x: ms.subarray(1), y: an.err.subarray(1), color: 'var(--accent)', width: 2 }]}
          logY
          markerX={m}
          xLabel="m"
          height={170}
        />
      </section>

      <section>
        <h3>¿Cuántos términos hacen falta?</h3>
        <div className="ctx-row wrap">
          <label htmlFor="eps" className="small">Error objetivo</label>
          <select id="eps" value={eps} onChange={(e) => setEps(+e.target.value)}>
            {EPS.map((e) => (
              <option key={e} value={e}>{e}</option>
            ))}
          </select>
          <span>
            {need >= 0 ? (
              <>mínimo m = <b>{need}</b></>
            ) : (
              <>no se alcanza con m ≤ {an.N}</>
            )}
          </span>
          {need > 0 && <button className="chip" onClick={() => setM(need)}>ir a m = {need}</button>}
        </div>
      </section>

      <section>
        <h3>Espectro de amplitudes</h3>
        <Tex block tex={`A_n = \\sqrt{a_n^2 + b_n^2}`} />
        <LineChart ariaLabel="Espectro de amplitudes" series={spectrum} markerX={m} xLabel="n" height={170} />
        <p className="muted small">
          Las amplitudes caen rápido en figuras suaves y lento donde hay esquinas o saltos: por eso esas figuras necesitan más términos.
        </p>
      </section>
    </div>
  )
}
