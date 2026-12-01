import { useStore, type TabId } from '../state/store'
import { PrepTab } from './panel/PrepTab'
import { TableTab } from './panel/TableTab'
import { CoefTab } from './panel/CoefTab'
import { SumTab } from './panel/SumTab'
import { ErrorTab } from './panel/ErrorTab'

const TABS: { id: TabId; label: string }[] = [
  { id: 'prep', label: 'Preparación' },
  { id: 'table', label: 'Tabla' },
  { id: 'coef', label: 'Coeficiente' },
  { id: 'sum', label: 'Suma Sₘ' },
  { id: 'error', label: 'Error' },
]

export function OperationsPanel() {
  const tab = useStore((s) => s.tab)
  const open = useStore((s) => s.sheetOpen)
  const { setTab, setSheetOpen } = useStore.getState()
  return (
    <aside className={`panel ${open ? 'open' : ''}`} aria-label="Operaciones detalladas">
      <button className="sheet-handle" onClick={() => setSheetOpen(!open)} aria-expanded={open}>
        <span className="grip" aria-hidden />
        Operaciones detalladas {open ? '▾' : '▴'}
      </button>
      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? 'on' : ''}
            data-testid={`tab-${t.id}`}
            onClick={() => {
              setTab(t.id)
              setSheetOpen(true)
            }}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <div className="panel-body" role="tabpanel">
        {tab === 'prep' && <PrepTab />}
        {tab === 'table' && <TableTab />}
        {tab === 'coef' && <CoefTab />}
        {tab === 'sum' && <SumTab />}
        {tab === 'error' && <ErrorTab />}
      </div>
    </aside>
  )
}
