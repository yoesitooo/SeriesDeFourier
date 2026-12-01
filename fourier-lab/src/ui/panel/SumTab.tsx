import { useMemo, useState } from 'react'
import { useStore } from '../../state/store'
import { partial, term } from '../../math/fourier'
import { fmt, fmtTex } from '../../lib/format'
import { Tex } from '../Tex'
import { LineChart, type ChartSeries } from '../LineChart'
import { PI_TICKS, Seg, termTex, varInfo } from './common'

const TERM_COLORS = ['var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)']

export function SumTab() {
  const an = useStore((s) => s.analysis)
  const m = useStore((s) => s.m)
  const [variable, setVariable] = useState(0)
  const [k, setK] = useState(128)
  const series = an ? an.series[Math.min(variable, an.series.length - 1)] : null

  const chart = useMemo<ChartSeries[] | null>(() => {
    if (!an || !series) return null
    const out: ChartSeries[] = [{ x: an.t, y: series.g, label: 'original', color: 'var(--original)', width: 3.5 }]
    for (let n = 1; n <= Math.min(m, 4); n++) {
      out.push({ x: an.t, y: term(series.c, n, an.t), label: `término ${n}`, color: TERM_COLORS[n - 1], width: 1.2, dash: [4, 3] })
    }
    out.push({ x: an.t, y: partial(series.c, m, an.t), label: `S${m}`, color: 'var(--accent)', width: 2.2 })
    return out
  }, [an, series, m])

  if (!an || !series || !chart) return <p className="muted">Aún no hay figura.</p>
  const { v, arg } = varInfo(an, series)
  const c = series.c
  const sup = an.mode === 'contour' ? `^{${v}}` : ''

  // S_m escrita con sus términos
  const shown = Math.min(m, 3)
  let tex = `S_{${m}}${sup}(${arg}) = ${fmtTex(c.a[0] / 2, 4)}`
  for (let n = 1; n <= shown; n++) tex += ` ${termTex(c.a[n], c.b[n], n, arg)}`
  if (m > 4) tex += ' + \\cdots'
  if (m > 3) tex += ` ${termTex(c.a[m], c.b[m], m, arg)}`

  // evaluación en un punto t_k, término a término
  const kk = Math.min(k, an.M - 1)
  const tk = an.t[kk]
  const steps: { n: number; a: number; b: number; value: number; acc: number }[] = []
  let acc = c.a[0] / 2
  steps.push({ n: 0, a: c.a[0] / 2, b: 0, value: c.a[0] / 2, acc })
  for (let n = 1; n <= m; n++) {
    const a = c.a[n] * Math.cos(n * tk)
    const b = c.b[n] * Math.sin(n * tk)
    acc += a + b
    steps.push({ n, a, b, value: a + b, acc })
  }

  return (
    <div className="tab-body">
      {an.mode === 'contour' && (
        <Seg label="Variable" value={variable} options={[{ v: 0, label: 'x(t)' }, { v: 1, label: 'y(t)' }]} onChange={setVariable} />
      )}
      <section className="formula-card">
        <p className="label">Suma parcial</p>
        <Tex block tex={`S_m(${arg}) = \\frac{a_0}{2} + \\sum_{n=1}^{m}\\big[a_n\\cos(n${arg}) + b_n\\sin(n${arg})\\big]`} />
        <p className="label">Con m = {m} y los coeficientes de la figura</p>
        <Tex block tex={tex} />
        {an.mode === 'contour' && (
          <p className="muted small">
            La figura dibujada es la curva (S<sub>m</sub><sup>x</sup>(t), S<sub>m</sub><sup>y</sup>(t)) para t de −π a π.
          </p>
        )}
      </section>

      <section>
        <h3>Cada término por separado y su suma</h3>
        <LineChart ariaLabel="Términos y suma parcial" series={chart} xTicks={PI_TICKS} xLabel={arg} height={190} />
        {m > 4 && <p className="muted small">Se dibujan los términos 1 a 4; S<sub>{m}</sub> incluye los {m}.</p>}
      </section>

      <section>
        <h3>Evaluar S<sub>{m}</sub> en un punto</h3>
        <div className="ctx-row">
          <label htmlFor="kpt" className="small">k = {kk}</label>
          <input id="kpt" type="range" min={0} max={an.M - 1} value={kk} onChange={(e) => setK(+e.target.value)} />
        </div>
        <Tex
          block
          tex={`${arg}_{${kk}} = ${fmtTex(tk)},\\quad S_{${m}}${sup}(${arg}_{${kk}}) = ${fmtTex(acc)},\\quad ${v}_{${kk}} = ${fmtTex(series.g[kk])},\\quad \\text{diferencia} = ${fmtTex(series.g[kk] - acc)}`}
        />
        <div className="table-wrap tall">
          <table className="num">
            <thead>
              <tr>
                <th>n</th>
                <th>a_n cos(n{arg})</th>
                <th>b_n sin(n{arg})</th>
                <th>término</th>
                <th>acumulado</th>
              </tr>
            </thead>
            <tbody>
              {steps.map((s) => (
                <tr key={s.n}>
                  <td>{s.n === 0 ? '0 (a₀/2)' : s.n}</td>
                  <td>{fmt(s.a)}</td>
                  <td>{s.n === 0 ? '—' : fmt(s.b)}</td>
                  <td>{fmt(s.value)}</td>
                  <td>{fmt(s.acc)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
