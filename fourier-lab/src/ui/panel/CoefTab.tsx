import { useMemo, useState } from 'react'
import { useStore } from '../../state/store'
import { traceCoefficient, traceToText, type TraceRow } from '../../math/trace'
import { term } from '../../math/fourier'
import { fmt, fmtTex, parenTex } from '../../lib/format'
import { Tex } from '../Tex'
import { LineChart } from '../LineChart'
import { copyText, PI_TICKS, Seg, varInfo } from './common'
import { SumAnimation } from './SumAnimation'

type View = 'first' | 'last' | 'all'
const PAGE = 32

export function CoefTab() {
  const an = useStore((s) => s.analysis)
  const coef = useStore((s) => s.coef)
  const setCoef = useStore((s) => s.setCoef)
  const showToast = useStore((s) => s.showToast)
  const [view, setView] = useState<View>('first')
  const [page, setPage] = useState(0)

  const N = an?.N ?? 150
  const isA0 = coef.kind === 'a' && coef.n === 0
  const series = an ? an.series[Math.min(coef.variable, an.series.length - 1)] : null

  const tr = useMemo(
    () => (an && series ? traceCoefficient(series.g, an.t, coef.kind, coef.n) : null),
    [an, series, coef.kind, coef.n],
  )
  const cumulative = useMemo(() => (tr ? Float64Array.from(tr.rows, (r) => r.cumulative) : null), [tr])
  const contribution = useMemo(() => {
    if (!an || !series) return null
    // solo la parte del coeficiente elegido: a_n cos(nt) ó b_n sin(nt)
    const c = { ...series.c, a: new Float64Array(series.c.a.length), b: new Float64Array(series.c.b.length) }
    if (coef.kind === 'a') c.a[coef.n] = series.c.a[coef.n]
    else c.b[coef.n] = series.c.b[coef.n]
    return term(c, coef.n, an.t)
  }, [an, series, coef.kind, coef.n])

  if (!an || !series || !tr || !cumulative || !contribution) return <p className="muted">Aún no hay figura.</p>

  const { v, arg, fx } = varInfo(an, series)
  const graph = an.mode === 'graph'
  const n = coef.n
  const M = an.M
  const fn = coef.kind === 'a' ? 'cos' : 'sin'
  const name = `${coef.kind}_{${n}}`
  const tableValue = coef.kind === 'a' ? series.c.a[n] : series.c.b[n]
  const xk = graph ? 'x_k' : 't_k'

  const general = isA0
    ? `a_0 = \\frac{1}{\\pi}\\int_{-\\pi}^{\\pi} ${fx}\\,d${arg}`
    : `${coef.kind}_n = \\frac{1}{\\pi}\\int_{-\\pi}^{\\pi} ${fx}\\,\\${fn}(n${arg})\\,d${arg}`
  const discrete = isA0
    ? `a_0 \\approx \\frac{2}{${M}}\\sum_{k=0}^{${M - 1}} ${v}_k`
    : `${name} \\approx \\frac{2}{${M}}\\sum_{k=0}^{${M - 1}} ${v}_k\\,\\${fn}(${n}\\,${xk})`
  const r = tr.rows
  const symTerm = (k: number) => (isA0 ? `${v}_{${k}}` : `${v}_{${k}}\\${fn}(${n}${xk.replace('k', `{${k}}`)})`)
  const numTerm = (row: TraceRow) => (isA0 ? parenTex(row.g, 4) : `${parenTex(row.g, 4)}${parenTex(row.basis, 4)}`)
  const expanded = `= \\frac{2}{${M}}\\Big[${symTerm(0)} + ${symTerm(1)} + \\cdots + ${symTerm(M - 1)}\\Big]`
  const numeric = `= \\frac{2}{${M}}\\Big[${numTerm(r[0])} + ${numTerm(r[1])} + \\cdots + ${numTerm(r[M - 1])}\\Big]`
  const result = `= \\frac{2}{${M}}\\,(${fmtTex(tr.sum)}) = \\boxed{${name} = ${fmtTex(tr.value)}}`

  const rows: TraceRow[] =
    view === 'first' ? r.slice(0, 10) : view === 'last' ? r.slice(M - 10) : r.slice(page * PAGE, page * PAGE + PAGE)
  const pages = Math.ceil(M / PAGE)

  const copy = async () => {
    const text = traceToText(tr, { variable: v, graph: graph ? { L: Math.PI } : undefined })
    showToast((await copyText(text)) ? `Cálculo de ${coef.kind}_${n} copiado` : 'No se pudo copiar')
  }

  return (
    <div className="tab-body">
      <div className="ctx-row wrap">
        <Seg
          label="Tipo de coeficiente"
          value={isA0 ? 'a0' : coef.kind}
          options={[
            { v: 'a0', label: <>a<sub>0</sub></> },
            { v: 'a', label: <>a<sub>n</sub></> },
            { v: 'b', label: <>b<sub>n</sub></> },
          ]}
          onChange={(k) =>
            k === 'a0' ? setCoef({ kind: 'a', n: 0 }) : setCoef({ kind: k as 'a' | 'b', n: Math.max(1, coef.n) })
          }
        />
        {an.mode === 'contour' && (
          <Seg
            label="Variable"
            value={coef.variable}
            options={[
              { v: 0, label: 'x(t)' },
              { v: 1, label: 'y(t)' },
            ]}
            onChange={(variable) => setCoef({ variable })}
          />
        )}
        {!isA0 && (
          <div className="stepper">
            <button className="chip" onClick={() => setCoef({ n: Math.max(1, n - 1) })} aria-label="n menos 1">−</button>
            <label>
              n ={' '}
              <input
                type="number"
                min={1}
                max={N}
                value={n}
                data-testid="coef-n"
                onChange={(e) => setCoef({ n: Math.max(1, Math.min(N, +e.target.value || 1)) })}
              />
            </label>
            <button className="chip" onClick={() => setCoef({ n: Math.min(N, n + 1) })} aria-label="n más 1">+</button>
          </div>
        )}
      </div>

      <SumAnimation
        tr={tr}
        v={v}
        arg={graph ? 'x' : 't'}
        name={<>{coef.kind}<sub>{n}</sub></>}
        fnLabel={isA0 ? '1' : `${fn}(${n}·${graph ? 'x' : 't'}_k)`}
      />

      <section className="formula-card" data-testid="coef-formulas">
        <p className="label">Fórmula (integral)</p>
        <Tex block tex={general} />
        <p className="label">Regla del punto medio con n = {n} sustituido</p>
        <Tex block tex={discrete} />
        <Tex block tex={expanded} />
        <p className="label">Con los valores de la figura</p>
        <Tex block tex={numeric} />
        <Tex block tex={result} />
        <p className="check-line">
          Valor en la tabla: <b>{fmt(tableValue)}</b> · diferencia: <b>{fmt(Math.abs(tableValue - tr.value), 3)}</b>
          {isA0 && <> · término constante a₀/2 = <b>{fmt(tr.value / 2)}</b> (promedio de {v})</>}
        </p>
      </section>

      <section>
        <h3>Ejemplo: el término k = 0</h3>
        <Tex
          block
          tex={`${xk.replace('k', '0')} = -\\pi + 2\\pi\\frac{0.5}{${M}} = ${fmtTex(r[0].t)},\\quad ${v}_0 = ${fmtTex(r[0].g)}`}
        />
        {!isA0 && (
          <Tex
            block
            tex={`\\${fn}(${n}\\cdot ${parenTex(r[0].t, 4)}) = ${fmtTex(r[0].basis)},\\quad ${v}_0\\,\\${fn}(${n}${xk.replace('k', '0')}) = ${fmtTex(r[0].product)}`}
          />
        )}
      </section>

      <section>
        <div className="row-between">
          <h3>Los {M} términos de la suma</h3>
          <button className="btn" onClick={copy} data-testid="copy-calc">Copiar cálculo</button>
        </div>
        <div className="ctx-row">
          <Seg
            label="Filas"
            value={view}
            options={[
              { v: 'first', label: 'Primeros 10' },
              { v: 'last', label: 'Últimos 10' },
              { v: 'all', label: 'Todos' },
            ]}
            onChange={(x) => { setView(x); setPage(0) }}
          />
          {view === 'all' && (
            <div className="stepper">
              <button className="chip" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Página anterior">‹</button>
              <span className="small">k {page * PAGE}–{Math.min(M, page * PAGE + PAGE) - 1}</span>
              <button className="chip" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Página siguiente">›</button>
            </div>
          )}
        </div>
        <div className="table-wrap">
          <table className="num" data-testid="trace-table">
            <thead>
              <tr>
                <th>k</th>
                <th>{graph ? 'x_k' : 't_k'}</th>
                <th>{v}_k</th>
                <th>{isA0 ? '1' : `${fn}(${n}${graph ? 'x' : 't'}_k)`}</th>
                <th>producto</th>
                <th>acumulado</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.k}>
                  <td>{row.k}</td>
                  <td>{fmt(row.t)}</td>
                  <td>{fmt(row.g)}</td>
                  <td>{fmt(row.basis)}</td>
                  <td>{fmt(row.product)}</td>
                  <td>{fmt(row.cumulative)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h3>Suma acumulada de los productos</h3>
        <LineChart
          ariaLabel="Suma acumulada"
          series={[{ y: cumulative, label: `Σ productos hasta k (final ${fmt(tr.sum, 4)})`, color: 'var(--accent)' }]}
          xLabel="k"
          height={150}
        />
      </section>

      <section>
        <h3>Comprobación: qué aporta {coef.kind}<sub>{n}</sub></h3>
        <LineChart
          ariaLabel="Contribución del coeficiente"
          series={[
            { x: an.t, y: series.g, label: fx, color: 'var(--original)', width: 3 },
            {
              x: an.t,
              y: contribution,
              label: isA0 ? 'a₀/2' : `${coef.kind}${n}·${fn}(${n}${arg})`,
              color: 'var(--accent)',
              width: 2,
            },
          ]}
          xTicks={PI_TICKS}
          xLabel={graph ? 'x' : 't'}
          height={160}
        />
      </section>
    </div>
  )
}
