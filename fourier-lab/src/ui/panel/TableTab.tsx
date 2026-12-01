import { useStore } from '../../state/store'
import { fmt } from '../../lib/format'
import { copyText } from './common'

export function TableTab() {
  const an = useStore((s) => s.analysis)
  const m = useStore((s) => s.m)
  const coef = useStore((s) => s.coef)
  const openCoef = useStore((s) => s.openCoef)
  const showToast = useStore((s) => s.showToast)
  if (!an) return <p className="muted">Aún no hay figura.</p>
  const rows = Array.from({ length: Math.min(m, an.N) + 1 }, (_, n) => n)
  const contour = an.mode === 'contour'
  const [sx, sy] = an.series

  const headers = contour
    ? ['n', 'a_n (x)', 'b_n (x)', 'a_n (y)', 'b_n (y)', '√(a²+b²) x', '√(a²+b²) y']
    : ['n', 'a_n', 'b_n', '√(a_n²+b_n²)', 'c_n = (a_n − i b_n)/2']
  const cells = (n: number): string[] => {
    if (contour) {
      return [String(n), fmt(sx.c.a[n]), fmt(sx.c.b[n]), fmt(sy!.c.a[n]), fmt(sy!.c.b[n]), fmt(sx.amp[n]), fmt(sy!.amp[n])]
    }
    const a = sx.c.a[n], b = sx.c.b[n]
    const re = n === 0 ? a / 2 : a / 2
    const im = n === 0 ? 0 : -b / 2
    return [String(n), fmt(a), fmt(b), fmt(sx.amp[n]), `${fmt(re, 4)} ${im < 0 ? '−' : '+'} ${fmt(Math.abs(im), 4)} i`]
  }

  const copy = async () => {
    const tsv = [headers.join('\t'), ...rows.map((n) => cells(n).join('\t'))].join('\n')
    showToast((await copyText(tsv)) ? `Tabla copiada (n = 0..${m})` : 'No se pudo copiar')
  }

  return (
    <div className="tab-body">
      <div className="row-between">
        <p className="muted small">
          n = 0..{m}. El término constante es a₀/2. Toca una fila para ver su cálculo.
        </p>
        <button className="btn" onClick={copy}>Copiar TSV</button>
      </div>
      <div className="table-wrap">
        <table className="num" data-testid="coef-table">
          <thead>
            <tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((n) => (
              <tr
                key={n}
                className={`clickable ${coef.n === n ? 'sel' : ''}`}
                onClick={() => openCoef(n)}
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && openCoef(n)}
              >
                {cells(n).map((c, i) => <td key={i}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
