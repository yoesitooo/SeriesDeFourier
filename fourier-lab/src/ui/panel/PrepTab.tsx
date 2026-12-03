import { useMemo } from 'react'
import { useStore } from '../../state/store'
import { fmt, fmtTex } from '../../lib/format'
import { Tex } from '../Tex'
import { PointsPlot, StageImage } from './common'
import { runPhoto } from '../photoFlow'

const METHOD_TEXT = {
  contrast: { name: 'Contraste', how: 'Cada píxel se pasa a gris y se separa en claro u oscuro con el umbral de Otsu.' },
  color: { name: 'Color de fondo', how: 'El color del fondo es la mediana del borde de la foto; cada píxel vale su distancia a ese color.' },
  person: { name: 'Persona (IA)', how: 'Una red neuronal (MediaPipe, en este navegador) da la probabilidad de que cada píxel sea parte de una persona.' },
  touch: { name: 'Objeto tocado (IA)', how: 'Una red neuronal (MediaPipe "magic touch") recorta el objeto que contiene el punto tocado.' },
} as const

export function PrepTab() {
  const an = useStore((s) => s.analysis)
  const source = useStore((s) => s.source)
  const photo = useStore((s) => s.photo)
  const setPhoto = useStore((s) => s.setPhoto)
  const raw = useMemo(() => {
    if (!an) return null
    const pts = an.mode === 'contour' ? an.prep.cleaned : an.prep.cleaned
    return { xs: pts.map((p) => p.x), ys: pts.map((p) => p.y) }
  }, [an])
  const res = useMemo(() => {
    if (!an || an.mode !== 'contour') return null
    return { xs: an.prep.resampled.map((p) => p.x), ys: an.prep.resampled.map((p) => p.y) }
  }, [an])
  if (!an || !raw) return <p className="muted">Aún no hay figura.</p>

  const showPhoto = source.kind === 'photo' && photo.result
  return (
    <div className="tab-body">
      {showPhoto && photo.result && (
        <section>
          <div className="row-between">
            <h3>Foto → contorno</h3>
            {photo.seed && (
              <button className="chip" onClick={() => { setPhoto({ seed: null }); runPhoto() }}>
                Volver a automático
              </button>
            )}
          </div>
          <p className="pick-hint">
            {photo.method === 'touch'
              ? photo.seed
                ? 'La IA recortó el objeto que tocaste. Toca otro para cambiarlo.'
                : 'Toca el objeto que quieres en cualquiera de estas imágenes y la IA lo recorta.'
              : photo.seed
                ? 'Objeto elegido por ti. Toca otro punto para cambiarlo.'
                : '¿No tomó el objeto que querías? Tócalo en cualquiera de estas imágenes, o prueba otro método arriba.'}
          </p>
          <div className="gallery" key={`${photo.result.method}-${photo.result.width}x${photo.result.height}`}>
            {photo.result.stages.map((s, i) => (
              <StageImage
                key={s.id}
                index={i}
                image={s.image}
                label={s.label}
                info={s.info}
                seed={photo.seed}
                onPick={(p) => {
                  setPhoto({ seed: p })
                  runPhoto()
                }}
              />
            ))}
          </div>
          <ul className="params">
            <li>
              Método: <b>{METHOD_TEXT[photo.result.method].name}</b>. {METHOD_TEXT[photo.result.method].how}
              {photo.result.background && (
                <>
                  {' '}Fondo ≈{' '}
                  <span className="color-dot" style={{ background: `rgb(${photo.result.background.join(',')})` }} />{' '}
                  rgb({photo.result.background.join(', ')}).
                </>
              )}
            </li>
            <li>
              {photo.result.method === 'person' || photo.result.method === 'touch' ? 'Umbral fijo' : 'Umbral de Otsu'}: <b>{photo.result.otsu}</b>
              {photo.threshold != null && <> · manual: <b>{photo.result.threshold}</b></>}
            </li>
            {photo.result.method === 'contrast' &&
              (photo.result.picked === 'seed' ? (
                <li>
                  Objeto = píxeles {photo.result.seedBright ? 'más claros' : 'más oscuros o iguales'} que el umbral, como el punto que tocaste
                </li>
              ) : (
                <li>Objeto = píxeles con gris ≤ umbral{photo.result.autoInverted !== photo.result.invert ? ' (invertido: lo oscuro tocaba casi todo el borde)' : ''}</li>
              ))}
            {photo.clean > 0 && (
              <li>
                Limpieza: cierre (dilatar y erosionar) y apertura con radio <b>{photo.clean}</b> px. En la imagen,{' '}
                <span style={{ color: '#f43f5e' }}>rojo</span> = se quitó, <span style={{ color: '#34d399' }}>verde</span> = se agregó.
              </li>
            )}
            <li>
              {photo.result.picked === 'seed' ? 'Mancha que contiene el punto tocado' : 'Mancha mayor'}: <b>{photo.result.componentSize}</b> px
              {photo.result.holesFilled > 0 && <> (con <b>{photo.result.holesFilled}</b> px de huecos rellenos)</>} · contorno:{' '}
              <b>{photo.result.contour.length}</b> puntos
            </li>
            <li>Tiempo: <b>{Math.round(photo.result.ms)}</b> ms (Web Worker){photo.result.method === 'person' || photo.result.method === 'touch' ? ', más lo que tarda la IA' : ''}</li>
          </ul>
        </section>
      )}

      {an.mode === 'contour' && res && (
        <section>
          <h3>Del trazo a la curva (x(t), y(t))</h3>
          {source.derived === 'closed' && (
            <p className="note">Tu curva f(x) se usa como contorno: se cierra uniendo el último punto con el primero.</p>
          )}
          <div className="mini-row">
            <PointsPlot xs={raw.xs} ys={raw.ys} yUp={false} line dots close label="Puntos crudos"
              caption={<>1. Puntos crudos: <b>{an.prep.cleaned.length}</b>{an.prep.smoothed && ' (suavizados ×3)'}</>} />
            <PointsPlot xs={res.xs} ys={res.ys} yUp={false} dots label="Remuestreo"
              caption={<>2. Remuestreo: <b>M = {an.M}</b> equiespaciados</>} />
            <PointsPlot xs={an.prep.x} ys={an.prep.y} yUp dots axes label="Normalizado"
              caption={<>3. Normalizado a [−1, 1]</>} />
          </div>
          <ol className="steps">
            <li>
              <b>Cierre y longitud de arco.</b> Se une el último punto con el primero.
              <Tex block tex={`S = \\sum_{i} \\lVert P_{i+1}-P_i \\rVert = ${fmtTex(an.prep.perimeter, 2)}\\ \\text{px}`} />
            </li>
            <li>
              <b>Remuestreo.</b> {an.M} puntos a la misma distancia sobre la curva:
              <Tex block tex={`s_k = S\\,\\frac{k+0.5}{M},\\qquad \\Delta s = \\frac{S}{M} = \\frac{${fmtTex(an.prep.perimeter, 2)}}{${an.M}} = ${fmtTex(an.prep.ds, 4)}\\ \\text{px}`} />
            </li>
            <li>
              <b>Normalización.</b> Centro del rectángulo envolvente y mitad del lado mayor:
              <Tex block tex={`x_k = \\frac{p_{x,k} - ${fmtTex(an.prep.center.x, 2)}}{${fmtTex(an.prep.scale, 3)}},\\qquad y_k = -\\frac{p_{y,k} - ${fmtTex(an.prep.center.y, 2)}}{${fmtTex(an.prep.scale, 3)}}`} />
              <span className="muted small">El signo menos invierte el eje y de la pantalla (hacia abajo) al matemático (hacia arriba).</span>
              <Tex block tex={`k=0:\\ p_0 = (${fmtTex(an.prep.resampled[0].x, 2)},\\ ${fmtTex(an.prep.resampled[0].y, 2)}) \\Rightarrow (x_0, y_0) = (${fmtTex(an.prep.x[0], 4)},\\ ${fmtTex(an.prep.y[0], 4)})`} />
            </li>
            <li>
              <b>Parámetro.</b>
              <Tex block tex={`t_k = -\\pi + 2\\pi\\,\\frac{k+0.5}{M},\\qquad t_0 = ${fmtTex(an.t[0], 6)},\\quad t_{${an.M - 1}} = ${fmtTex(an.t[an.M - 1], 6)}`} />
              <span className="muted small">Así x_k = x(t_k), y_k = y(t_k): dos funciones periódicas de periodo 2π.</span>
            </li>
          </ol>
        </section>
      )}

      {an.mode === 'graph' && (
        <section>
          <h3>Del trazo a la función f(x)</h3>
          {source.derived === 'envelope' && (
            <p className="note">
              Tu figura es cerrada, así que no es una función: para un mismo x tiene varios y. Por eso{' '}
              <b>f(x) es su borde superior</b> (para cada x, el y más alto), estirado a [−π, π] sin deformarla.
              Vuelve a <b>Contorno</b> para ver la figura completa como (x(t), y(t)).
            </p>
          )}
          <div className="mini-row">
            <PointsPlot xs={an.prep.raw.map((p) => p.x)} ys={an.prep.raw.map((p) => p.y)} yUp dots label="Trazo"
              caption={<>1. Trazo: <b>{an.prep.raw.length}</b> puntos</>} />
            <PointsPlot xs={raw.xs} ys={raw.ys} yUp line label="Ordenado"
              caption={<>2. Ordenado por x y promediado: <b>{an.prep.cleaned.length}</b></>} />
            <PointsPlot xs={an.prep.xs} ys={an.prep.f} yUp dots label="Muestras"
              caption={<>3. <b>M = {an.M}</b> muestras en [−π, π]</>} />
          </div>
          <ol className="steps">
            <li><b>Ordenar</b> por x y <b>promediar</b> los y que caen en la misma x (un solo valor por x).</li>
            <li>
              <b>Muestrear</b> en los puntos medios, interpolando linealmente:
              <Tex block tex={`x_k = -L + 2L\\,\\frac{k+0.5}{M} = \\frac{L}{\\pi}t_k,\\qquad L = \\pi,\\qquad f_k = f(x_k)`} />
              <span className="muted small">
                Dibujado de x = {fmt(an.prep.drawnFrom, 3)} a {fmt(an.prep.drawnTo, 3)}; fuera de ese rango se repite el valor del extremo.
              </span>
            </li>
          </ol>
        </section>
      )}
    </div>
  )
}
