// Genera "Exposicion Fourier Lab.html": diapositivas para 3 personas, con las cuentas reales
// calculadas por el mismo código de la app. Archivo único, funciona sin internet.
// Uso: node scripts/build-presentation.mjs
import katex from 'katex'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { computeData } from './presentation-data.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, '..', 'Exposicion Fourier Lab.html')
const d = await computeData()
const M = d.M

// ---------- utilidades ----------
const K = (tex, display = false) => katex.renderToString(tex, { displayMode: display, throwOnError: true, strict: false })
const KD = (tex) => K(tex, true)
const fmt = (v, dec = 6) => {
  if (v === 0) return '0'
  if (Math.abs(v) < 1e-3) return v.toExponential(3)
  return v.toFixed(dec)
}
const tex = (v, dec = 6) => {
  const s = fmt(v, dec)
  const m = s.match(/^(-?[\d.]+)e([+-]\d+)$/)
  return m ? `${m[1]}\\times10^{${parseInt(m[2], 10)}}` : s
}
const ptex = (v, dec = 6) => (v < 0 ? `(${tex(v, dec)})` : tex(v, dec))
const num = (v, dec = 6) => fmt(v, dec).replace('-', '−')

// Inserta las fuentes de KaTeX (woff2) en el CSS para no depender de internet
const kdir = join(ROOT, 'node_modules', 'katex', 'dist')
const katexCss = readFileSync(join(kdir, 'katex.min.css'), 'utf8').replace(
  /src:url\(fonts\/([^)]+\.woff2)\) format\("woff2"\)[^;}]*/g,
  (_, f) => `src:url(data:font/woff2;base64,${readFileSync(join(kdir, 'fonts', f)).toString('base64')}) format("woff2")`,
)

/** Gráfico de líneas en SVG con ejes. */
function plot({ w, h, series, xr, yr, xticks = [], yticks = [], log = false, pad = [44, 14, 14, 30], xlabel = '', marks = [] }) {
  const [pl, pr, pt, pb] = pad
  const fy = (v) => (log ? Math.log10(v) : v)
  const X = (x) => pl + ((x - xr[0]) / (xr[1] - xr[0])) * (w - pl - pr)
  const Y = (y) => pt + (1 - (fy(y) - fy(yr[0])) / (fy(yr[1]) - fy(yr[0]))) * (h - pt - pb)
  let s = `<svg viewBox="0 0 ${w} ${h}" class="plot" role="img">`
  for (const t of yticks) {
    s += `<line x1="${pl}" x2="${w - pr}" y1="${Y(t.v).toFixed(1)}" y2="${Y(t.v).toFixed(1)}" class="grid"/>`
    s += `<text x="${pl - 6}" y="${Y(t.v).toFixed(1)}" class="tick" text-anchor="end" dominant-baseline="middle">${t.label}</text>`
  }
  for (const t of xticks) {
    s += `<line y1="${pt}" y2="${h - pb}" x1="${X(t.v).toFixed(1)}" x2="${X(t.v).toFixed(1)}" class="grid"/>`
    s += `<text x="${X(t.v).toFixed(1)}" y="${h - pb + 16}" class="tick" text-anchor="middle">${t.label}</text>`
  }
  if (!log && yr[0] < 0 && yr[1] > 0) s += `<line x1="${pl}" x2="${w - pr}" y1="${Y(0)}" y2="${Y(0)}" class="axis"/>`
  if (xlabel) s += `<text x="${w - pr}" y="${h - pb + 16}" class="tick" text-anchor="end">${xlabel}</text>`
  for (const ser of series) {
    const step = Math.max(1, Math.floor(ser.ys.length / (ser.max ?? 400)))
    let p = ''
    for (let i = 0; i < ser.ys.length; i += step) p += `${p ? 'L' : 'M'}${X(ser.xs[i]).toFixed(1)},${Y(ser.ys[i]).toFixed(1)}`
    const last = ser.ys.length - 1
    if (last % step) p += `L${X(ser.xs[last]).toFixed(1)},${Y(ser.ys[last]).toFixed(1)}`
    s += `<path d="${p}" fill="none" stroke="${ser.color}" stroke-width="${ser.width ?? 2}" ${ser.dash ? `stroke-dasharray="${ser.dash}"` : ''} stroke-linejoin="round" stroke-linecap="round"/>`
  }
  for (const m of marks) {
    s += `<circle cx="${X(m.x).toFixed(1)}" cy="${Y(m.y).toFixed(1)}" r="${m.r ?? 4}" fill="${m.color}"/>`
    if (m.label) s += `<text x="${(X(m.x) + (m.dx ?? 8)).toFixed(1)}" y="${(Y(m.y) + (m.dy ?? -8)).toFixed(1)}" class="mark" text-anchor="${m.anchor ?? 'start'}">${m.label}</text>`
  }
  return s + '</svg>'
}

/** Curva cerrada (x, y) en [-1, 1], eje y hacia arriba. */
function shape({ size = 260, curves, marks = [], box = true, lim = 1.12, crop = null }) {
  const X = (x) => (size / 2) * (1 + x / lim)
  const Y = (y) => (size / 2) * (1 - y / lim)
  const vb = crop ? `0 ${Y(crop[1]).toFixed(1)} ${size} ${(Y(crop[0]) - Y(crop[1])).toFixed(1)}` : `0 0 ${size} ${size}`
  let s = `<svg viewBox="${vb}" class="shape" role="img">`
  if (box) {
    s += `<rect x="${X(-1)}" y="${Y(1)}" width="${X(1) - X(-1)}" height="${Y(-1) - Y(1)}" class="grid" fill="none"/>`
    s += `<line x1="${X(-1)}" x2="${X(1)}" y1="${Y(0)}" y2="${Y(0)}" class="grid"/><line y1="${Y(-1)}" y2="${Y(1)}" x1="${X(0)}" x2="${X(0)}" class="grid"/>`
  }
  for (const c of curves) {
    const step = Math.max(1, Math.floor(c.x.length / 360))
    let p = ''
    for (let i = 0; i < c.x.length; i += step) p += `${p ? 'L' : 'M'}${X(c.x[i]).toFixed(1)},${Y(c.y[i]).toFixed(1)}`
    s += `<path d="${p}${c.open ? '' : 'Z'}" fill="none" stroke="${c.color}" stroke-width="${c.width ?? 2.5}" stroke-linejoin="round" stroke-linecap="round"/>`
  }
  for (const m of marks) {
    s += `<circle cx="${X(m.x)}" cy="${Y(m.y)}" r="${m.r ?? 5}" fill="${m.color}"/>`
    if (m.label) s += `<text x="${X(m.x) + (m.dx ?? 9)}" y="${Y(m.y) + (m.dy ?? 4)}" class="mark">${m.label}</text>`
  }
  return s + '</svg>'
}

const C = { accent: 'var(--accent)', orig: 'var(--original)', p1: 'var(--p1)', p2: 'var(--p2)', p3: 'var(--p3)', warn: 'var(--warn)' }
const H = d.heart
const T = d.trace
const PI_TICKS = [
  { v: -Math.PI, label: '−π' }, { v: -Math.PI / 2, label: '−π/2' }, { v: 0, label: '0' }, { v: Math.PI / 2, label: 'π/2' }, { v: Math.PI, label: 'π' },
]

// ---------- figuras ----------
const heartCover = shape({ size: 360, curves: [{ x: H.x, y: H.y, color: C.orig, width: 7 }, { x: H.partials[10].x, y: H.partials[10].y, color: C.accent, width: 3.5 }], box: false })
const heartPoints = (() => {
  // los 1024 puntos remuestreados, con el inicio t = −π
  const size = 280, lim = 1.12
  const X = (x) => (size / 2) * (1 + x / lim), Y = (y) => (size / 2) * (1 - y / lim)
  let s = `<svg viewBox="0 0 ${size} ${size}" class="shape" role="img">`
  s += `<rect x="${X(-1)}" y="${Y(1)}" width="${X(1) - X(-1)}" height="${Y(-1) - Y(1)}" class="grid" fill="none"/>`
  s += `<line x1="${X(-1)}" x2="${X(1)}" y1="${Y(0)}" y2="${Y(0)}" class="grid"/><line y1="${Y(-1)}" y2="${Y(1)}" x1="${X(0)}" x2="${X(0)}" class="grid"/>`
  for (let k = 0; k < M; k += 8) s += `<circle cx="${X(H.x[k]).toFixed(1)}" cy="${Y(H.y[k]).toFixed(1)}" r="2.2" fill="var(--accent)"/>`
  const marks = [
    { k: 0, label: 't₀ ≈ −π' },
    { k: 256, label: 't₂₅₆ ≈ −π/2' },
    { k: 768, label: 't₇₆₈ ≈ π/2' },
  ]
  for (const m of marks) {
    const left = H.x[m.k] > 0.2
    s += `<circle cx="${X(H.x[m.k])}" cy="${Y(H.y[m.k])}" r="5.5" fill="var(--warn)"/>`
    s += `<text x="${X(H.x[m.k]) + (left ? -9 : 9)}" y="${Y(H.y[m.k]) + (m.k === 0 ? 18 : 4)}" class="mark" text-anchor="${left ? 'end' : m.k === 0 ? 'middle' : 'start'}">${m.label}</text>`
  }
  s += `<text x="${X(1) - 2}" y="${Y(0) + 14}" class="tick" text-anchor="end">1</text><text x="${X(0) + 5}" y="${Y(1) + 12}" class="tick">1</text>`
  return s + '</svg>'
})()
const xyPlot = plot({
  w: 560, h: 250, xr: [-Math.PI, Math.PI], yr: [-1.15, 1.15], xticks: PI_TICKS,
  yticks: [{ v: -1, label: '−1' }, { v: 0, label: '0' }, { v: 1, label: '1' }],
  series: [{ xs: H.t, ys: H.x, color: C.p1, width: 3 }, { xs: H.t, ys: H.y, color: C.p2, width: 3 }],
})
const cumPlot = plot({
  w: 520, h: 210, xr: [0, M - 1], yr: [-30, 480], xticks: [0, 256, 512, 768].map((v) => ({ v, label: String(v) })),
  yticks: [0, 100, 200, 300, 400].map((v) => ({ v, label: String(v) })),
  series: [{ xs: T.cumulative.map((_, i) => i), ys: T.cumulative, color: C.accent, width: 3 }],
  marks: [{ x: M - 1, y: T.sum, color: C.warn, label: `Σ = ${num(T.sum, 3)}`, dx: -8, dy: -12, anchor: 'end' }],
  xlabel: 'k',
})
const smallMultiples = [1, 3, 10, 50]
  .map((m) => `<figure class="sm">${shape({ size: 200, curves: [{ x: H.x, y: H.y, color: C.orig, width: 6 }, { x: H.partials[m].x, y: H.partials[m].y, color: C.accent, width: 2.6 }], box: false })}<figcaption>${K(`S_{${m}}`)} · ECM ${num(H.partials[m].err, 4)}</figcaption></figure>`)
  .join('')
const errPlot = plot({
  w: 520, h: 250, xr: [1, 150], yr: [1e-4, 0.4], log: true,
  xticks: [1, 30, 60, 90, 120, 150].map((v) => ({ v, label: String(v) })),
  yticks: [1e-4, 1e-3, 1e-2, 1e-1].map((v) => ({ v, label: v >= 0.01 ? String(v) : v.toExponential(0).replace('e-', 'e−') })),
  series: [{ xs: H.err.map((_, i) => i).slice(1), ys: H.err.slice(1), color: C.accent, width: 3 }],
  marks: [10, 50].map((m) => ({ x: m, y: H.err[m], color: C.warn, label: `m=${m}: ${num(H.err[m], 4)}` })),

})
const gibbsIdx = d.wave.s40.indexOf(d.wave.max)
const gibbsPlot = plot({
  w: 520, h: 250, xr: [-Math.PI, Math.PI], yr: [-1.45, 1.45], xticks: PI_TICKS,
  yticks: [{ v: -1, label: '−1' }, { v: 0, label: '0' }, { v: 1, label: '1' }],
  series: [{ xs: d.wave.x, ys: d.wave.f, color: C.orig, width: 6 }, { xs: d.wave.x, ys: d.wave.s40, color: C.accent, width: 2.2, max: 1024 }],
  marks: [{ x: d.wave.x[gibbsIdx], y: d.wave.max, color: C.warn, label: `${num(d.wave.max, 3)} (≈ 9 % del salto)`, dx: -10, dy: -10, anchor: 'end' }],
})

// ---------- ¿de qué depende? ----------
const D = d.dep
const depFig = shape({
  size: 250,
  curves: [{ x: H.x, y: H.y, color: C.orig, width: 7 }, { x: D.original.s10.x, y: D.original.s10.y, color: C.accent, width: 2.6 }],
  marks: [
    { x: D.original.start.x, y: D.original.start.y, color: C.warn, r: 6, label: 'inicio A', dx: 10, dy: 5 },
    { x: D.shifted.start.x, y: D.shifted.start.y, color: C.p3, r: 6, label: 'inicio B', dx: 10, dy: 5 },
  ],
  box: false,
})
const depRow = (n) => {
  const o = D.original.rows[n - 1], s = D.shifted.rows[n - 1], r = D.reversed.rows[n - 1]
  const z = (v) => (Math.abs(v) < 1e-9 ? '≈ 0' : num(v))
  return `<tr><td>${n}</td><td>${z(o.a)}</td><td>${z(o.b)}</td><td class="sep-l">${z(s.a)}</td><td>${z(s.b)}</td><td class="sep-l">${z(r.a)}</td><td>${z(r.b)}</td><td class="sep-l"><b>${num(o.A)}</b></td></tr>`
}
const depTable = `<table class="num small"><thead>
<tr><th></th><th colspan="2">inicio A</th><th colspan="2" class="sep-l">inicio B (τ = π/2)</th><th colspan="2" class="sep-l">A, al revés</th><th class="sep-l">${'A<sub>n</sub>'}</th></tr>
<tr><th>n</th><th>a<sub>n</sub></th><th>b<sub>n</sub></th><th class="sep-l">a<sub>n</sub></th><th>b<sub>n</sub></th><th class="sep-l">a<sub>n</sub></th><th>b<sub>n</sub></th><th class="sep-l">los tres</th></tr></thead>
<tbody>${[1, 2, 3].map(depRow).join('')}</tbody></table>`

// ---------- ¿tiene que ser cerrada? ----------
const LN = d.line
const lineFig = (v, openOriginal) =>
  shape({
    size: 260,
    lim: 1.12,
    crop: [-0.78, 0.78],
    curves: [
      { x: v.x, y: v.y, color: C.orig, width: 7, open: openOriginal },
      { x: v.s10.x, y: v.s10.y, color: C.accent, width: 2.4 },
    ],
    box: false,
  })
const aList = (v) => v.A.filter((a) => [10, 20, 40].includes(a.n)).map((a) => `${K(`A_{${a.n}}`)} = ${num(a.A, 4)}`).join(' · ')

// ---------- tabla del ejemplo b_1 ----------
const row = (r) =>
  `<tr><td>${r.k}</td><td>${num(r.t)}</td><td>${num(r.g)}</td><td>${num(r.basis)}</td><td>${num(r.product)}</td><td>${num(r.cumulative, 4)}</td></tr>`
const traceTable = `<table class="num"><thead><tr><th>k</th><th>t<sub>k</sub></th><th>x<sub>k</sub></th><th>sin(t<sub>k</sub>)</th><th>producto</th><th>acumulado</th></tr></thead><tbody>
${T.rows.map(row).join('')}
<tr class="dots"><td colspan="6">⋮</td></tr>
${row(T.mid[0])}
<tr class="dots"><td colspan="6">⋮</td></tr>
${row(T.mid[1])}
<tr class="dots"><td colspan="6">⋮</td></tr>
${row(T.last)}
</tbody></table>`

const coefTable = `<table class="num small"><thead><tr><th>n</th><th>a<sub>n</sub> de x</th><th>b<sub>n</sub> de x</th><th>a<sub>n</sub> de y</th><th>b<sub>n</sub> de y</th></tr></thead><tbody>
${H.coefRows.map((c) => `<tr><td>${c.n}</td><td class="zero">≈ 0</td><td>${c.n ? num(c.bx, 6) : '—'}</td><td>${num(c.ay, 6)}</td><td class="zero">${c.n ? "≈ 0" : "—"}</td></tr>`).join('')}
</tbody></table>`

const linTable = `<table class="num small"><thead><tr><th>n</th><th>exacto 2(−1)<sup>n+1</sup>/n</th><th>programa</th><th>error</th></tr></thead><tbody>
${d.linear.map((r) => `<tr><td>${r.n}</td><td>${num(r.exact)}</td><td>${num(r.num)}</td><td>${num(Math.abs(r.num - r.exact), 2)}</td></tr>`).join('')}
</tbody></table>`

// ---------- diapositivas ----------
// p: 1, 2, 3 = integrante que habla. time: segundos sugeridos.
const slides = [
  {
    p: 1, time: 15, title: 'Portada',
    body: `<div class="cover">
      <div>
        <p class="eyebrow">Matemáticas Especiales · Series de Fourier</p>
        <h1>Fourier Lab</h1>
        <p class="lead">De un dibujo o una foto a su serie de Fourier, con cada cuenta a la vista.</p>
        <ul class="team">
          <li><span class="dot p1"></span><b data-person="1"></b> — la figura como función</li>
          <li><span class="dot p2"></span><b data-person="2"></b> — cómo se calcula un coeficiente</li>
          <li><span class="dot p3"></span><b data-person="3"></b> — sumas parciales y demo</li>
        </ul>
      </div>
      <figure class="cover-fig">${heartCover}<figcaption><span class="sw orig"></span>figura &nbsp; <span class="sw acc"></span>${K('S_{10}')}</figcaption></figure>
    </div>`,
    notes: `Buenos días. Somos <b data-person="1"></b>, <b data-person="2"></b> y <b data-person="3"></b>. Hicimos <b>Fourier Lab</b>: una app web donde uno dibuja o fotografía una figura y el computador calcula su serie de Fourier mostrando cada operación. Yo explico cómo convertimos la figura en funciones; <b data-person="2"></b>, cómo se calcula un coeficiente; y <b data-person="3"></b>, las sumas parciales con la demo.`,
  },
  {
    p: 1, time: 15, title: 'Qué hace',
    body: `<h2>Qué hace la app</h2>
    <ol class="flow">
      <li><b>Figura</b><span>dibujo con mouse o dedo, foto (cámara frontal o trasera) o figura guardada</span></li>
      <li><b>Funciones</b><span>el contorno se vuelve dos funciones ${K('x(t)')} y ${K('y(t)')} con ${M} puntos</span></li>
      <li><b>Coeficientes</b><span>${K('a_n')} y ${K('b_n')} para ${K('n = 0,\\dots,150')}, con sumas directas</span></li>
      <li><b>Sumas parciales</b><span>${K('S_m')} dibujada sobre la figura; se mueve ${K('m')} y se ve cómo se forma</span></li>
    </ol>
    <p class="callout">No usamos FFT: cada producto ${K('x_k\\cos(n t_k)')} existe en memoria y se puede mostrar. Lo que se ve en pantalla es exactamente lo que se calculó.</p>`,
    notes: `El proceso tiene cuatro pasos: la figura, convertirla en funciones, calcular los coeficientes y armar las sumas parciales. Una decisión importante: no usamos la FFT, que es una caja negra. Calculamos cada coeficiente con una suma directa, así cada producto se puede mostrar en pantalla. Funciona en el portátil y en el celular, con ambas cámaras.`,
  },
  {
    p: 1, time: 30, title: 'De la figura a x(t), y(t)',
    body: `<h2>De la figura a dos funciones: ${K('x(t)')} y ${K('y(t)')}</h2>
    <div class="cols">
      <div class="col-fig">${heartPoints}<p class="cap">${M} puntos a la misma distancia. ${K('t_0')}: donde empezó el trazo; el orden de los puntos es el sentido en que se dibujó.</p></div>
      <div>
        <ol class="steps dense">
          <li><b>Punto inicial</b> (${K('t = -\\pi')}): en un dibujo, el primer punto que tocó el dedo o el mouse; en una foto, el primer píxel del objeto leyendo la imagen de arriba abajo y de izquierda a derecha; en una figura guardada, su primer punto. <b>Sentido:</b> el del trazo (en la foto, horario).</li>
          <li><b>Cerrar y medir:</b> se une el último punto con el primero. ${K(`S = \\sum \\lVert P_{i+1}-P_i\\rVert = ${tex(H.perimeter, 2)}`)} px</li>
          <li><b>Remuestrear por longitud de arco:</b> ${K(`s_k = S\\,\\tfrac{k+0.5}{M}`)}, ${K(`\\Delta s = ${tex(H.ds, 4)}`)} px. Así ${K('t')} avanza igual que la distancia recorrida: <b>no importa la velocidad con que se dibujó</b> ni cuántos puntos capturó la pantalla.</li>
          <li><b>Normalizar:</b> ${K('x_k = \\tfrac{p_x - c_x}{e}')}, ${K('y_k = -\\tfrac{p_y - c_y}{e}')}; ${K('c')} = centro del rectángulo envolvente, ${K(`e = ${tex(H.scale, 2)}`)} px (mitad del lado mayor). El signo − porque en pantalla ${K('y')} crece hacia abajo.</li>
          <li><b>Parámetro:</b> ${K(`t_k = -\\pi + 2\\pi\\,\\tfrac{k+0.5}{${M}}`)}; el ${K('+0.5')} pone cada ${K('t_k')} en el <b>centro</b> de su tramo (regla del punto medio). ${K(`t_0 = ${tex(H.t[0])}`)}</li>
        </ol>
        ${plot({
          w: 560, h: 170, xr: [-Math.PI, Math.PI], yr: [-1.15, 1.15], xticks: PI_TICKS, pad: [44, 14, 8, 26],
          yticks: [{ v: -1, label: '−1' }, { v: 0, label: '0' }, { v: 1, label: '1' }],
          series: [{ xs: H.t, ys: H.x, color: C.p1, width: 3 }, { xs: H.t, ys: H.y, color: C.p2, width: 3 }],
        })}
        <p class="legend"><span class="sw p1"></span>${K('x(t)')} &nbsp; <span class="sw p2"></span>${K('y(t)')} &nbsp; — periódicas de periodo ${K('2\\pi')}: son las funciones de altura</p>
      </div>
    </div>`,
    notes: `Un corazón no es una función y = f(x): para un mismo x hay varios y. Por eso lo <b>recorremos</b> y obtenemos dos funciones. Primero se decide <b>dónde empieza</b>: en un dibujo, donde apoyé el dedo; en una foto, el primer píxel del objeto leyendo la imagen como un libro; y el sentido es el del trazo. Se cierra el trazo y se mide: 638 píxeles. Luego se ponen 1024 puntos a la <b>misma distancia</b>; así da igual si dibujé rápido o lento. Se centra y se escala a [−1, 1], y al punto k le toca t_k, en el centro de su tramo. El resultado son x(t) e y(t): <b>las funciones de altura</b> a las que les sacamos la serie.`,
  },
  {
    p: 1, time: 30, title: '¿De qué depende?',
    body: `<h2>¿De qué depende el resultado?</h2>
    <div class="cols dep">
      <div>
        <table class="dep-table">
          <thead><tr><th>Decisión</th><th>¿Cambia ${K('a_n, b_n')}?</th><th>¿Cambia la figura ${K('S_m')} y ${K('A_n')}?</th></tr></thead>
          <tbody>
            <tr><td>Punto inicial</td><td>Sí: se «rotan»</td><td class="no">No</td></tr>
            <tr><td>Sentido del recorrido</td><td>Sí: ${K('b_n \\to -b_n')}</td><td class="no">No</td></tr>
            <tr><td>Posición (centrar)</td><td>Solo ${K('a_0')}</td><td class="no">No, solo se traslada</td></tr>
            <tr><td>Tamaño (escalar)</td><td>Todos × el mismo factor</td><td class="no">No, solo se escala</td></tr>
            <tr><td>Velocidad del trazo, nº de puntos</td><td class="no">No (longitud de arco)</td><td class="no">No</td></tr>
            <tr class="yes"><td>La forma</td><td>Sí</td><td>Sí: es lo único que importa</td></tr>
          </tbody>
        </table>
        <p class="small">${K('A_n = \\sqrt{a_n^2 + b_n^2}')} es la amplitud de la frecuencia ${K('n')}.<br>${K('a_0/2')} es el promedio de la curva: su centro. En el corazón, ${K(`a_0/2 \\text{ de } y = ${tex(D.centroid.y, 4)}`)}: el centro queda arriba del centro del rectángulo porque los lóbulos tienen más contorno.</p>
      </div>
      <div>
        ${depFig}
        ${depTable}
        <p class="small">Empezar en B (256 puntos después, ${K('\\tau = \\pi/2')}) cambia ${K('b_1 = ' + tex(D.original.rows[0].b))} por ${K('a_1 = ' + tex(D.shifted.rows[0].a))}; la amplitud y el error no cambian: ${K(`\\mathrm{ECM}(10) = ${tex(D.original.err10, 6)}`)} en los tres casos.</p>
      </div>
    </div>`,
    notes: `¿Y si empiezo a dibujar en otro punto? Los coeficientes sueltos cambian: si empiezo un cuarto de vuelta después, el b_1 = 0.8726 pasa a ser a_1 = 0.8726. Pero <b>la amplitud A_n, el error y la figura S_m son idénticos</b>: es la misma curva recorrida desde otro lugar. Si la recorro al revés, solo cambia el signo de los b_n. Centrar solo afecta a a_0, y escalar multiplica todo por el mismo número. Y por remuestrear por longitud de arco, la velocidad del dibujo no importa. <b>Lo único que de verdad determina el resultado es la forma.</b>`,
  },
  {
    p: 2, time: 25, title: 'Los coeficientes',
    body: `<h2>Cómo se calcula un coeficiente</h2>
    <div class="formula-grid">
      <div class="card"><p class="label">Definición</p>
        ${KD('a_n = \\frac{1}{\\pi}\\int_{-\\pi}^{\\pi} x(t)\\cos(nt)\\,dt \\qquad b_n = \\frac{1}{\\pi}\\int_{-\\pi}^{\\pi} x(t)\\sin(nt)\\,dt')}
      </div>
      <div class="card"><p class="label">Regla del punto medio: la integral se vuelve una suma</p>
        ${KD(`\\int_{-\\pi}^{\\pi} g(t)\\,dt \\approx \\sum_{k=0}^{M-1} g(t_k)\\,\\Delta t, \\qquad \\Delta t = \\frac{2\\pi}{M}`)}
        ${KD(`a_n \\approx \\frac{1}{\\pi}\\cdot\\frac{2\\pi}{M}\\sum_{k=0}^{M-1} x_k\\cos(n t_k) = \\boxed{\\frac{2}{M}\\sum_{k=0}^{M-1} x_k\\cos(n t_k)}`)}
      </div>
    </div>
      <div class="card"><p class="label">Qué significa</p>
        <p>${K('a_n')} es el doble del <b>promedio</b> de ${K('x(t)\\cos(nt)')}: mide cuánto se parece la figura a la onda ${K('\\cos(nt)')}. Si se parecen, los productos tienen el mismo signo y se acumulan; si no, se cancelan.</p>
      </div>
    <p class="callout">Con ${K(`M = ${M}`)} y ${K('n \\le 150')} son unos 600 mil productos: el navegador los hace en milisegundos. Lo mismo para ${K('y(t)')}. El término constante es ${K('a_0/2')}, el promedio.</p>`,
    notes: `Los coeficientes se definen con integrales. El computador no integra de forma simbólica: usa la <b>regla del punto medio</b>. Partimos [−π, π] en 1024 pedazos de ancho Δt = 2π/1024 y evaluamos en el centro de cada pedazo, que es justamente t_k. Al multiplicar 1/π por 2π/M queda <b>2/M</b>. Entonces a_n es 2/M por la suma de x_k por coseno de n t_k. Esa es la fórmula que usa el programa y la que podemos defender.`,
  },
  {
    p: 2, time: 35, title: 'Ejemplo b₁',
    body: `<h2>Ejemplo: ${K('b_1')} de ${K('x(t)')} del corazón</h2>
    ${KD(`b_1 \\approx \\frac{2}{${M}}\\sum_{k=0}^{${M - 1}} x_k\\sin(t_k) = \\frac{2}{${M}}\\Big[${ptex(T.rows[0].g, 4)}${ptex(T.rows[0].basis, 4)} + \\cdots + ${ptex(T.mid[0].g, 4)}${ptex(T.mid[0].basis, 4)} + \\cdots\\Big]`)}
    <div class="cols tight">
      <div>${traceTable}</div>
      <div>
        ${cumPlot}
        <p class="cap">Suma acumulada de los ${M} productos</p>
        ${KD(`b_1 = \\frac{2}{${M}}\\,(${tex(T.sum)}) = \\boxed{${tex(T.value)}}`)}
      </div>
    </div>
    <p class="callout">Cerca de ${K('t = \\pm\\pi/2')}, ${K('x_k')} y ${K('\\sin t_k')} valen casi ${K('\\mp 1')} a la vez: el producto ≈ 1 y la suma sube. Cerca de ${K('t = 0')} y ${K('t = \\pm\\pi')} (las puntas del corazón) aportan casi nada: por eso la curva acumulada tiene escalones.</p>`,
    notes: `Ejemplo concreto: b_1 de x(t). Para k = 0, t_0 = −3.1385; ahí estamos en la punta de abajo del corazón, x vale casi 0 y el producto es casi 0. En t ≈ −π/2, el punto 256, x vale −1 y el seno vale −1: el producto es casi 1. En π/2 pasa lo mismo con los signos al revés. La gráfica muestra cómo se acumulan los 1024 productos: suman 446.75. Multiplicando por 2/1024, <b>b_1 = 0.872558</b>. La app muestra esta misma tabla para cualquier n, y el valor coincide con la tabla de coeficientes.`,
  },
  {
    p: 2, time: 20, title: 'Validación',
    body: `<h2>¿Cómo sabemos que las cuentas están bien?</h2>
    <div class="cols three">
      <div class="card"><p class="label">1 · Identidad trigonométrica</p>
        ${KD('\\sin 3t = 3\\sin t - 4\\sin^3 t')}
        ${KD('\\Rightarrow\\ 16\\sin^3 t = 12\\sin t - 4\\sin 3t')}
        <p>Exacto: ${K('b_1 = 12')}, ${K('b_3 = -4')} y el resto 0.</p>
        <p>Programa: ${K(`b_1 = ${tex(d.sin3.b1, 6)}`)}, ${K(`b_3 = ${tex(d.sin3.b3, 6)}`)}</p>
      </div>
      <div class="card"><p class="label">2 · Integración por partes</p>
        ${KD('b_n = \\frac{1}{\\pi}\\int_{-\\pi}^{\\pi} x\\sin(nx)\\,dx = \\frac{1}{\\pi}\\Big[-\\frac{x\\cos nx}{n}\\Big]_{-\\pi}^{\\pi} + \\frac{1}{n\\pi}\\underbrace{\\int_{-\\pi}^{\\pi}\\cos nx\\,dx}_{=\\,0}')}
        ${KD('= -\\frac{2\\cos n\\pi}{n} = \\frac{2(-1)^{n+1}}{n}')}
        ${linTable}
      </div>
      <div class="card"><p class="label">3 · Simetría del corazón</p>
        ${coefTable}
        <p class="small">${K('x(t)')} es impar ⇒ ${K('a_n \\approx 0')}; ${K('y(t)')} es par ⇒ ${K('b_n \\approx 0')} (el programa da ≈ 10⁻¹⁶).</p>
      </div>
    </div>
    <p class="foot">17 pruebas automáticas, entre ellas que el detalle de cada coeficiente coincide con la tabla a ${K('10^{-9}')}.</p>`,
    notes: `Comprobamos las cuentas de tres formas. Uno: como sin³t = (3 sin t − sin 3t)/4, la función 16 sin³t tiene b_1 = 12 y b_3 = −4 exactos, y el programa da eso. Dos: para f(x) = x, integrando por partes, b_n = 2(−1)^(n+1)/n; el error del programa es del orden de 10⁻⁵. Tres: el corazón es simétrico, x(t) es impar, así que sus a_n deben ser cero, y lo son. ${'Paso la palabra a <b data-person="3"></b>.'}`,
  },
  {
    p: 3, time: 20, title: 'Sumas parciales',
    body: `<h2>Sumas parciales: cómo se forma el contorno</h2>
    ${KD('S_m(t) = \\frac{a_0}{2} + \\sum_{n=1}^{m}\\big[a_n\\cos(nt) + b_n\\sin(nt)\\big] \\qquad\\text{figura} = \\big(S_m^x(t),\\,S_m^y(t)\\big)')}
    <div class="sm-row">${smallMultiples}</div>
    <p class="callout">${K('S_1')} es una elipse; con ${K('m = 10')} ya se reconoce el corazón y con ${K('m = 50')} el error es de ${num(H.err[50], 4)}. Las esquinas son lo último en formarse.</p>`,
    notes: `Con los coeficientes armamos la suma parcial S_m: a_0/2 más m términos de coseno y seno. Lo hacemos para x y para y, y dibujamos la curva. Con m = 1 sale una elipse; con 3 aparece la forma; con 10 ya es un corazón; con 50 casi no se distingue. La punta y el pico de arriba son lo último en formarse, porque ahí la curva cambia de dirección de golpe.`,
  },
  {
    p: 3, time: 20, title: 'Error y Gibbs',
    body: `<h2>Error y fenómeno de Gibbs</h2>
    <div class="cols two">
      <div>
        ${KD('\\mathrm{ECM}(m) = \\sqrt{\\tfrac{1}{M}\\textstyle\\sum_k \\big[(x_k - S_m^x)^2 + (y_k - S_m^y)^2\\big]}')}
        ${errPlot}
        <p class="cap">Corazón: el error baja cuando se agregan términos</p>
      </div>
      <div>
        <p class="label">Onda cuadrada, ${K('S_{40}')}</p>
        ${gibbsPlot}
        <p class="cap">Junto al salto, la suma se pasa ≈ 9 %, sin importar cuánto crezca ${K('m')}</p>
      </div>
    </div>`,
    notes: `Medimos el error cuadrático medio contra m. En escala logarítmica se ve que baja de forma constante. Donde la función <b>salta</b>, como en la onda cuadrada, aparece el fenómeno de Gibbs: la suma parcial se pasa cerca de un 9 % del salto, aquí llega a 1.179, y eso no desaparece aunque aumente m; solo se angosta.`,
  },
  {
    p: 3, time: 25, title: '¿Tiene que ser cerrada?',
    body: `<h2>¿Tiene que ser una figura cerrada?</h2>
    <p class="lead-sm"><b>No, pero la serie siempre la cierra:</b> es periódica, ${K('S_m(-\\pi) = S_m(\\pi)')}. Si la línea no termina donde empezó, la pregunta es <b>cómo</b> se cierra. Ejemplo: un arco abierto, con ${K('S_{10}')}:</p>
    <div class="cols three-eq">
      <div class="opt bad">
        ${lineFig(LN.open, true)}
        <h4>1 · Sin cerrar</h4>
        <p>${K('x(\\pi) \\ne x(-\\pi)')}: hay un <b>salto</b> ⇒ Gibbs. La serie igual cruza de un extremo al otro, con ondas.</p>
        <p class="nums">${K('A_n \\sim 1/n')} (a la mitad al doblar ${K('n')}): ${aList(LN.open)}</p>
        <p class="nums">${K(`\\mathrm{ECM}(10) = ${tex(LN.open.err10, 4)}`)}</p>
      </div>
      <div class="opt good">
        ${lineFig(LN.closed, false)}
        <h4>2 · Cerrar con una recta <span class="tag">la app</span></h4>
        <p>Continua, solo con esquinas. Converge rápido, pero la recta pasa a ser parte de la figura.</p>
        <p class="nums">${K('A_n \\sim 1/n^2')} (a la cuarta parte): ${aList(LN.closed)}</p>
        <p class="nums">${K(`\\mathrm{ECM}(10) = ${tex(LN.closed.err10, 4)}`)}</p>
      </div>
      <div class="opt good">
        ${lineFig(LN.back, false)}
        <h4>3 · Ida y vuelta</h4>
        <p>${K('x(-t) = x(t)')}: <b>extensión par</b> ⇒ solo cosenos, ${K('b_n = 0')} (el programa da ${K(tex(LN.back.maxB, 1))}). Sin recta extra.</p>
        <p class="nums">${K('A_n \\sim 1/n^2')}: ${aList(LN.back)}</p>
        <p class="nums">${K(`\\mathrm{ECM}(10) = ${tex(LN.back.err10, 4)}`)}</p>
      </div>
    </div>
    <p class="foot">En el modo ${K('f(x)')} la gráfica también es una línea: su extensión periódica salta si ${K('f(-\\pi) \\ne f(\\pi)')}. Por eso ${K('f(x) = x')} tiene Gibbs en ${K('\\pm\\pi')} y ${K('|x|')} no.</p>`,
    notes: `¿Tiene que ser cerrada? <b>No, pero Fourier siempre la cierra</b>, porque la serie es periódica: en t = −π y en t = π vale lo mismo. Con una línea abierta hay tres opciones. Uno: no cerrarla. Entonces hay un salto, la serie cruza igual de un extremo al otro y aparece Gibbs; los coeficientes bajan como 1/n y el error con 10 términos es 0.139. Dos: cerrarla con una recta, que es lo que hace la app. Ya no hay salto, los coeficientes bajan como 1/n² y el error es 20 veces menor; el costo es que la recta aparece en el dibujo. Tres: ir y volver por la misma línea. La función queda par, así que solo hay cosenos (todos los b_n dan cero) y tampoco hay salto. Es la extensión par que vimos en clase.`,
  },
  {
    p: 3, time: 40, title: 'Demo en vivo',
    body: `<h2>Demo en vivo</h2>
    <ol class="demo">
      <li><b>Dibujar</b> una figura con el dedo o el mouse <span class="t">8 s</span></li>
      <li><b>Mover ${K('m')}</b>: 1 → 3 → 10 → 30, y luego el botón ▶ para animar <span class="t">10 s</span></li>
      <li><b>Tabla</b> → clic en ${K('n = 3')} → pestaña <b>Coeficiente</b>: fórmula, ${K('n')} sustituido, los ${M} productos y la suma acumulada <span class="t">15 s</span></li>
      <li><b>Gráfica f(x)</b>: el mismo dibujo como función de altura (su borde superior) <span class="t">7 s</span></li>
    </ol>
    <p class="callout">Atajos: ← → cambian ${K('m')}, 1 · 3 · 5 · 0 = m 1, 3, 5, 10, espacio anima, P modo presentación.</p>`,
    notes: `Ahora la demo. [Cambiar a la app]. Dibujo una figura... muevo m: 1, 3, 10, 30, y animo. Abro la tabla, toco n = 3 y en la pestaña Coeficiente se ve la fórmula con n sustituido, los 1024 productos y su suma, que coincide con la tabla. Por último paso a Gráfica f(x): el mismo dibujo, ahora como función de altura (su borde superior). Si sobra tiempo: una foto con el celular.`,
  },
  {
    p: 3, time: 10, title: 'Cierre',
    body: `<div class="closing">
      <p class="eyebrow">En una línea</p>
      ${KD(`a_n \\approx \\frac{2}{M}\\sum_{k=0}^{M-1} x_k\\cos(n\\,t_k), \\qquad t_k = -\\pi + 2\\pi\\,\\frac{k+0.5}{M}`)}
      <p class="lead">El computador hace las 600 mil multiplicaciones; nosotros sabemos qué es cada una.</p>
      <p class="thanks">¿Preguntas?</p>
    </div>`,
    notes: `Para cerrar: cada coeficiente es 2/M por la suma de la función por el coseno o el seno en los 1024 puntos t_k. El computador hace las cuentas, pero cada una se puede ver y explicar. Gracias, ¿preguntas?`,
  },

  // ======== RESPALDO: solo si preguntan (no cuentan en los 5 minutos) ========
  {
    p: 1, time: 0, backup: true, title: 'Respaldo: punto inicial y sentido',
    body: `<h2>Por qué el punto inicial no cambia la figura</h2>
    <p class="label">Empezar ${K('\\tau')} más adelante: ${K('\\tilde g(t) = g(t+\\tau)')}</p>
    ${KD('a_n\\cos n(t+\\tau) + b_n\\sin n(t+\\tau) = \\underbrace{(a_n\\cos n\\tau + b_n\\sin n\\tau)}_{\\tilde a_n}\\cos nt + \\underbrace{(b_n\\cos n\\tau - a_n\\sin n\\tau)}_{\\tilde b_n}\\sin nt')}
    <div class="cols two">
      <div>
        ${KD('\\begin{pmatrix}\\tilde a_n\\\\ \\tilde b_n\\end{pmatrix} = \\begin{pmatrix}\\cos n\\tau & \\sin n\\tau\\\\ -\\sin n\\tau & \\cos n\\tau\\end{pmatrix}\\begin{pmatrix}a_n\\\\ b_n\\end{pmatrix} \\Rightarrow \\tilde a_n^2 + \\tilde b_n^2 = a_n^2 + b_n^2')}
        <p>Es una <b>rotación</b> de ${K('(a_n, b_n)')} en un ángulo ${K('n\\tau')}: cambian los números, no la amplitud. Y ${K('\\tilde S_m(t) = S_m(t+\\tau)')}: los mismos puntos, recorridos desde otro lugar.</p>
        <p class="label">Recorrer al revés: ${K('\\tilde g(t) = g(-t)')}</p>
        <p>${K('\\cos')} es par y ${K('\\sin')} es impar ⇒ ${K('\\tilde a_n = a_n')}, ${K('\\tilde b_n = -b_n')}.</p>
      </div>
      <div>
        <p class="label">En los ${M} puntos es exacto</p>
        <p>Correr el inicio 256 puntos es ${K(`\\tau = 256\\cdot\\tfrac{2\\pi}{${M}} = \\tfrac{\\pi}{2}`)}; invertir es ${K('k \\to M-1-k')}, y ${K('t_{M-1-k} = -t_k')}.</p>
        ${depTable}
        <p>Con ${K('n = 1')}: ${K(`\\tilde a_1 = a_1\\cos\\tfrac{\\pi}{2} + b_1\\sin\\tfrac{\\pi}{2} = b_1 = ${tex(D.original.rows[0].b)}`)}. Distancia máxima entre los dibujos de ${K('S_{10}')}: ${K(tex(D.shapeDiffShifted, 1))}: la <b>misma</b> curva.</p>
      </div>
    </div>`,
    notes: `Si preguntan por el punto inicial: correr el inicio equivale a cambiar t por t + τ. Al expandir cos n(t+τ) y sin n(t+τ) se ve que el par (a_n, b_n) se rota un ángulo nτ, así que a_n² + b_n² no cambia. La suma parcial es la misma curva recorrida desde otro lugar. Recorrer al revés es cambiar t por −t: los cosenos no cambian y los senos cambian de signo.`,
  },
  {
    p: 2, time: 0, backup: true, title: 'Respaldo: punto medio y M',
    body: `<h2>Por qué la suma da exacto y por qué ${K(`M = ${M}`)}</h2>
    <div class="cols two">
      <div>
        <p class="label">Ortogonalidad discreta</p>
        <p>Con ${K('t_k = -\\pi + 2\\pi\\frac{k+0.5}{M}')}, la suma de una onda sobre los ${M} puntos se cancela (serie geométrica de raíces de la unidad):</p>
        ${KD('\\sum_{k=0}^{M-1} e^{\\,i j t_k} = 0 \\quad\\text{si } j \\text{ no es múltiplo de } M')}
        ${KD('\\Rightarrow\\ \\frac{2}{M}\\sum_{k=0}^{M-1}\\cos(n t_k)\\cos(m t_k) = \\delta_{nm}, \\qquad 1 \\le n, m,\\ n+m < M')}
        <p>Igual que las integrales. Por eso, si ${K('x(t)')} es un polinomio trigonométrico de grado ${K('< M/2')}, la suma da los coeficientes <b>exactos</b>: ${K('16\\sin^3 t')} da 12 y −4 sin error.</p>
      </div>
      <div>
        <p class="label">Aliasing: el límite de ${K('n')}</p>
        ${KD(`e^{\\,i M t_k} = e^{-iM\\pi}\\,e^{\\,i\\pi(2k+1)} = -1 \\;\\Rightarrow\\; \\cos\\big((M-n)t_k\\big) = -\\cos(n t_k)`)}
        <p>En los ${M} puntos la frecuencia ${K('M-n')} no se distingue de ${K('n')}: solo tiene sentido ${K(`n < M/2 = ${M / 2}`)}. Usamos ${K('n \\le 150')}, con margen.</p>
        <p class="label">Cuando hay saltos</p>
        <p>Si la función salta (como ${K('f(x) = x')} en ${K('\\pm\\pi')}), el punto medio ya no es exacto: el error baja como ${K('h^2')}, con ${K('h = 2\\pi/M')}. Para ${K('f(x) = x')} el error es del orden de ${K('10^{-5}')}.</p>
      </div>
    </div>`,
    notes: `Si preguntan por qué la suma da exacto: en estos 1024 puntos, cosenos de distinta frecuencia siguen siendo ortogonales, igual que con la integral. Por eso un polinomio trigonométrico de grado menor que 512 se recupera sin error. El límite es el aliasing: en esos puntos, la frecuencia 1024 − n se ve igual que n, así que n tiene que ser menor que 512; usamos 150.`,
  },
  {
    p: 1, time: 0, backup: true, title: 'Respaldo: contorno de una foto',
    body: `<h2>Cómo se halla el contorno de una foto</h2>
    <ol class="steps photo">
      <li><b>Gris:</b> ${K('G = 0.299R + 0.587G + 0.114B')} (brillo que percibe el ojo).</li>
      <li><b>Suavizado 3×3:</b> cada píxel pasa a ser el promedio de sus 9 vecinos; quita el ruido.</li>
      <li><b>Umbral de Otsu:</b> prueba todos los umbrales ${K('T')} y se queda con el que mejor separa dos grupos de grises:
        ${KD('T^* = \\arg\\max_T\\ w_0(T)\\,w_1(T)\\,\\big(\\mu_0(T) - \\mu_1(T)\\big)^2')}
        ${K('w')}: fracción de píxeles de cada grupo, ${K('\\mu')}: su gris promedio. Objeto = gris ≤ ${K('T^*')}; si el «objeto» ocupa casi todo el borde de la imagen, se invierte (era el fondo).</li>
      <li><b>¿Cuál mancha?</b> Se agrupan los píxeles del objeto que se tocan (8 vecinos). Automático: el grupo <b>más grande</b>. Si el usuario <b>toca el objeto</b>, se usa el grupo que contiene ese píxel, y su brillo decide si el objeto es lo claro o lo oscuro. La app no «reconoce» caras: separa por brillo. En un retrato con fondo de árboles, la mancha clara más grande era el cielo; tocando la cara se toma la cara.</li>
      <li><b>Contorno de Moore:</b> el <b>inicio</b> es el primer píxel del objeto leyendo de arriba abajo y de izquierda a derecha (su vecino izquierdo es fondo). Desde cada píxel se revisan sus 8 vecinos en sentido horario, empezando por el que se acaba de dejar; el primero que es objeto es el siguiente punto. Se para al volver al inicio entrando igual (criterio de Jacob).</li>
      <li><b>Media móvil de 3 puntos</b> para quitar la escalera de píxeles. Desde aquí, todo es igual que con un dibujo.</li>
    </ol>`,
    notes: `Si preguntan por la foto: la pasamos a gris, la suavizamos y elegimos el umbral con el método de Otsu, que maximiza la separación entre el grupo oscuro y el claro. Nos quedamos con la mancha más grande y seguimos su borde con el algoritmo de Moore, que empieza en el primer píxel de arriba a la izquierda y gira en sentido horario. Ese punto de partida es el t = −π de la foto.`,
  },
]

const main = slides.filter((s) => !s.backup)
const total = main.reduce((s, x) => s + x.time, 0)
const per = [1, 2, 3].map((p) => main.filter((s) => s.p === p).reduce((a, s) => a + s.time, 0))
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
console.log(`Tiempo total ${mmss(total)} · por persona ${per.map(mmss).join(' / ')}`)

let backupNo = 0
const slideHtml = slides
  .map(
    (s, i) => `<section class="slide${s.backup ? ' backup' : ''}" data-p="${s.p}" data-time="${s.time}" aria-label="Diapositiva ${i + 1}: ${s.title}">
  <header class="who">${s.backup ? '<span class="tag">Respaldo · solo si preguntan</span>' : ''}<span class="dot p${s.p}"></span><b data-person="${s.p}"></b>${s.backup ? '' : `<span class="sep">·</span>${mmss(s.time)}`}</header>
  <div class="content">${s.body}</div>
  <footer><span>Fourier Lab</span><span>${s.backup ? `Respaldo R${++backupNo}` : `${i + 1} / ${main.length}`}</span></footer>
  <aside class="notes">${s.notes}</aside>
</section>`,
  )
  .join('\n')

const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Exposición Fourier Lab</title>
<meta name="description" content="Fourier Lab: exposición de 5 minutos para 3 personas, con las cuentas de los coeficientes y las sumas parciales.">
<style>${katexCss}</style>
<style>
:root{
  --bg:#e9ecf2; --paper:#ffffff; --fg:#121826; --muted:#5a6475; --line:#dde2ea; --soft:#f3f5f9;
  --accent:#0d9488; --original:#c3ccd8; --warn:#ea580c;
  --p1:#2563eb; --p2:#db2777; --p3:#7c3aed;
}
@media (prefers-color-scheme: dark){ :root:not([data-theme="light"]){ --bg:#0b0f18; } }
:root[data-theme="dark"]{ --bg:#0b0f18; }
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow:hidden}
.deck{position:fixed;left:50%;top:50%;width:1280px;height:720px;transform-origin:center}
.slide{position:absolute;inset:0;background:var(--paper);border-radius:18px;box-shadow:0 10px 40px rgba(0,0,0,.18);padding:58px 64px 46px;display:none;flex-direction:column;overflow:hidden}
.slide.on{display:flex}
.slide::before{content:"";position:absolute;left:0;top:0;bottom:0;width:10px}
.slide[data-p="1"]::before{background:var(--p1)} .slide[data-p="2"]::before{background:var(--p2)} .slide[data-p="3"]::before{background:var(--p3)}
.who{position:absolute;top:18px;right:28px;font-size:15px;color:var(--muted);display:flex;align-items:center;gap:8px}
.who b{color:var(--fg)} .who .sep{opacity:.5}
footer{position:absolute;left:64px;right:28px;bottom:14px;display:flex;justify-content:space-between;font-size:13px;color:var(--muted)}
.content{flex:1;min-height:0;display:flex;flex-direction:column;gap:14px}
.notes{display:none}
h1{font-size:88px;margin:6px 0 10px;letter-spacing:-.02em;line-height:1}
h2{font-size:38px;margin:0 0 4px;letter-spacing:-.01em}
.eyebrow{font-size:16px;text-transform:uppercase;letter-spacing:.12em;color:var(--accent);font-weight:700;margin:0}
.lead{font-size:26px;color:var(--muted);margin:0 0 26px;max-width:640px;line-height:1.35}
.dot{display:inline-block;width:12px;height:12px;border-radius:50%}
.dot.p1{background:var(--p1)} .dot.p2{background:var(--p2)} .dot.p3{background:var(--p3)}
.team{list-style:none;padding:0;margin:0;display:grid;gap:12px;font-size:21px}
.team li{display:flex;align-items:center;gap:12px}
.cover{display:grid;grid-template-columns:1.25fr 1fr;align-items:center;height:100%}
.cover-fig{margin:0;text-align:center}
.cover-fig svg{width:390px}
figcaption,.cap{font-size:15px;color:var(--muted);margin:2px 0 0;text-align:center}
.sw{display:inline-block;width:22px;height:6px;border-radius:3px;vertical-align:middle;margin-right:4px}
.sw.orig{background:var(--original)} .sw.acc{background:var(--accent)} .sw.p1{background:var(--p1)} .sw.p2{background:var(--p2)}
.flow{list-style:none;padding:0;margin:18px 0 8px;display:grid;grid-template-columns:repeat(4,1fr);gap:18px;counter-reset:f}
.flow li{background:var(--soft);border:1px solid var(--line);border-radius:14px;padding:22px 20px;position:relative;counter-increment:f;font-size:19px;line-height:1.4}
.flow li::before{content:counter(f);position:absolute;top:-16px;left:18px;width:32px;height:32px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center;font-weight:700}
.flow li:not(:last-child)::after{content:"→";position:absolute;right:-17px;top:50%;transform:translateY(-50%);color:var(--muted);font-size:22px}
.flow b{display:block;font-size:23px;margin-bottom:8px}
.flow span{color:var(--muted)}
.callout{margin:auto 0 0;background:color-mix(in srgb,var(--accent) 10%,white);border-left:5px solid var(--accent);border-radius:10px;padding:14px 18px;font-size:19px;line-height:1.45}
.foot{margin:auto 0 0;font-size:16px;color:var(--muted)}
.cols{display:grid;grid-template-columns:300px 1fr;gap:34px;align-items:start}
.cols.two{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:34px}
.katex{text-transform:none}
.steps.dense{font-size:15.5px;line-height:1.42;gap:5px;margin-bottom:2px}
.steps.photo{font-size:19px;line-height:1.5;gap:10px;margin-top:6px}
.cols.dep{grid-template-columns:1.15fr 1fr;gap:28px}
.cols.dep .shape{width:180px;display:block;margin:-6px auto 2px}
.dep-table{border-collapse:collapse;width:100%;font-size:16.5px}
.dep-table th{text-align:left;font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);padding:6px 8px;border-bottom:2px solid var(--line)}
.dep-table td{padding:8px;border-bottom:1px solid var(--line);vertical-align:top}
.dep-table td.no{color:var(--accent);font-weight:600}
.dep-table tr.yes td{background:color-mix(in srgb,var(--warn) 12%,white);font-weight:700}
th.sep-l,td.sep-l{border-left:1px solid var(--line)}
.lead-sm{font-size:18px;margin:0;line-height:1.45}
.cols.three-eq{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.opt{border:1px solid var(--line);border-radius:14px;padding:6px 14px 10px;background:var(--soft)}
.opt.bad{border-color:color-mix(in srgb,var(--warn) 45%,white)}
.opt .shape{width:100%;max-width:300px;display:block;margin:4px auto 0}
.opt h4{margin:2px 0 4px;font-size:18px}
.opt p{margin:3px 0;font-size:14.5px;line-height:1.4}
.opt p.nums{font-size:13.5px;color:var(--muted)}
.tag{display:inline-block;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#fff;background:var(--accent);border-radius:999px;padding:2px 8px;vertical-align:middle;margin-right:6px}
.slide.backup{background:#fbfbfd}
.slide.backup .tag{background:var(--muted)}
.slide.backup p{font-size:16.5px;line-height:1.45;margin:6px 0}
.cols.tight{grid-template-columns:1.1fr 1fr;gap:26px}
.cols.three{grid-template-columns:minmax(0,.8fr) minmax(0,1.3fr) minmax(0,1fr);gap:16px}
.cols.three .katex-display{font-size:.92em}
.col-fig svg{width:300px}
.steps{margin:0 0 4px;padding-left:22px;font-size:18px;line-height:1.5;display:grid;gap:4px}
.legend{font-size:16px;color:var(--muted);margin:0;text-align:center}
.plot{width:100%;height:auto;display:block}
.plot .grid,.shape .grid{stroke:var(--line);stroke-width:1}
.plot .axis{stroke:#9aa3b2;stroke-width:1}
.plot .tick{font-size:13px;fill:var(--muted)}
.plot .mark,.shape .mark{font-size:14px;fill:var(--fg);font-weight:600}
.shape .tick{font-size:12px;fill:var(--muted)}
.formula-grid{display:grid;gap:16px}
.card{background:var(--soft);border:1px solid var(--line);border-radius:14px;padding:14px 18px}
.card p{margin:6px 0;font-size:17px}
.label{font-size:13px!important;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);font-weight:700;margin:0 0 4px!important}
.katex{font-size:1.12em}
.katex-display{margin:.45em 0}
table.num{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;font-size:16px}
table.num th,table.num td{padding:5px 9px;text-align:right;border-bottom:1px solid var(--line);white-space:nowrap}
table.num th{color:var(--muted);font-weight:600;background:var(--soft)}
table.num td:first-child,table.num th:first-child{text-align:left}
table.num td{font-family:ui-monospace,"Cascadia Mono",Consolas,monospace}
table.num tr.dots td{text-align:center;color:var(--muted);padding:0;border:0;line-height:1}
table.num.small{font-size:14px} table.num.small th,table.num.small td{padding:4px 7px}
td.zero{color:var(--muted)}
.small{font-size:15px!important;color:var(--muted)}
.sm-row{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
.sm{margin:0;text-align:center} .sm svg{width:100%;max-width:270px}
.demo{margin:10px 0;padding-left:28px;font-size:24px;line-height:1.5;display:grid;gap:14px}
.demo .t{font-size:16px;color:var(--muted);background:var(--soft);border:1px solid var(--line);border-radius:999px;padding:2px 10px;margin-left:8px;vertical-align:middle}
.closing{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;height:100%;gap:10px}
.closing .katex-display{font-size:1.45em}
.closing .lead{margin:18px 0 0;max-width:820px}
.thanks{font-size:44px;font-weight:700;margin:24px 0 0}
/* controles */
.bar{position:fixed;left:0;right:0;bottom:0;display:flex;align-items:center;gap:8px;padding:8px 12px;font-size:14px;color:#c9d1de;background:rgba(10,14,22,.82);backdrop-filter:blur(6px);transform:translateY(100%);transition:transform .2s}
body.show-bar .bar,.bar:focus-within{transform:none}
.bar button{background:#1f2937;color:#fff;border:1px solid #374151;border-radius:8px;min-height:36px;padding:0 12px;font:inherit;cursor:pointer}
.bar .sp{flex:1}
.progress{position:fixed;left:0;top:0;height:4px;background:var(--accent);transition:width .25s}
.notes-panel{position:fixed;left:0;right:0;bottom:0;max-height:38vh;overflow:auto;background:#111827;color:#e5e7eb;padding:16px 22px 60px;font-size:18px;line-height:1.5;display:none;border-top:3px solid var(--accent)}
body.notes-on .notes-panel{display:block}
.notes-panel .who-n{font-size:14px;text-transform:uppercase;letter-spacing:.08em;color:#9ca3af;margin-bottom:6px}
.rotate{display:none}
@media (orientation:portrait) and (max-width:700px){.rotate{display:block;position:fixed;top:8px;left:50%;transform:translateX(-50%);background:#111827;color:#fff;padding:6px 12px;border-radius:999px;font-size:13px;z-index:5}}
@media print{
  html,body{overflow:visible;background:#fff}
  .deck{position:static;transform:none!important;width:auto;height:auto}
  .slide{display:flex!important;position:relative;width:1280px;height:720px;page-break-after:always;box-shadow:none}
  .bar,.progress,.notes-panel,.rotate{display:none!important}
}
</style>
</head>
<body>
<div class="progress" id="progress"></div>
<div class="rotate">Gira el celular para ver la exposición</div>
<main class="deck" id="deck">
${slideHtml}
</main>
<div class="notes-panel" id="notes" aria-live="polite"></div>
<nav class="bar" aria-label="Controles">
  <button id="prev" aria-label="Anterior">‹</button>
  <button id="next" aria-label="Siguiente">›</button>
  <span id="pos"></span>
  <span class="sp"></span>
  <span id="clock">0:00 / ${mmss(total)}</span>
  <button id="btn-notes">Guion (N)</button>
  <button id="btn-fs">Pantalla completa (F)</button>
</nav>
<script>
// ====== Cambia aquí los nombres del equipo ======
const EQUIPO = ['Integrante 1', 'Integrante 2', 'Integrante 3'];
// ================================================
document.querySelectorAll('[data-person]').forEach(function (el) { el.textContent = EQUIPO[+el.dataset.person - 1]; });

const slides = Array.from(document.querySelectorAll('.slide'));
const deck = document.getElementById('deck');
const notes = document.getElementById('notes');
let i = 0;
try { const h = parseInt(location.hash.slice(1), 10); if (h >= 1 && h <= slides.length) i = h - 1; } catch (e) {}

function fit() {
  const s = Math.min(innerWidth / 1300, (innerHeight - (document.body.classList.contains('notes-on') ? innerHeight * 0.38 : 0)) / 740);
  const off = document.body.classList.contains('notes-on') ? -innerHeight * 0.19 : 0;
  deck.style.transform = 'translate(-50%, calc(-50% + ' + off + 'px)) scale(' + s + ')';
}
function show(n) {
  i = Math.max(0, Math.min(slides.length - 1, n));
  slides.forEach(function (s, k) { s.classList.toggle('on', k === i); });
  const s = slides[i];
  notes.innerHTML = '<div class="who-n">' + EQUIPO[+s.dataset.p - 1] + ' · diapositiva ' + (i + 1) + '</div>' + s.querySelector('.notes').innerHTML;
  document.getElementById('pos').textContent = (i + 1) + ' / ' + slides.length;
  document.getElementById('progress').style.width = ((i + 1) / slides.length * 100) + '%';
  try { history.replaceState(null, '', '#' + (i + 1)); } catch (e) {}
}
function toggleNotes() { document.body.classList.toggle('notes-on'); fit(); }
function fullscreen() { if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(function () {}); else document.exitFullscreen(); }

// cronómetro: arranca con la primera tecla o toque
let start = 0;
setInterval(function () {
  if (!start) return;
  const s = Math.floor((Date.now() - start) / 1000);
  document.getElementById('clock').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' / ${mmss(total)}';
}, 500);
function go(n) { if (!start) start = Date.now(); show(n); }

addEventListener('keydown', function (e) {
  if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { go(i + 1); e.preventDefault(); }
  else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { go(i - 1); e.preventDefault(); }
  else if (e.key === 'Home') go(0);
  else if (e.key === 'End') go(slides.length - 1);
  else if (e.key === 'n' || e.key === 'N') toggleNotes();
  else if (e.key === 'f' || e.key === 'F') fullscreen();
});
document.getElementById('prev').onclick = function () { go(i - 1); };
document.getElementById('next').onclick = function () { go(i + 1); };
document.getElementById('btn-notes').onclick = toggleNotes;
document.getElementById('btn-fs').onclick = fullscreen;
deck.addEventListener('click', function (e) { if (e.clientX > innerWidth / 3) go(i + 1); else go(i - 1); });
let tx = null;
addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; }, { passive: true });
addEventListener('touchend', function (e) { if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 50) go(i + (dx < 0 ? 1 : -1)); tx = null; });
let hideT;
addEventListener('mousemove', function () { document.body.classList.add('show-bar'); clearTimeout(hideT); hideT = setTimeout(function () { document.body.classList.remove('show-bar'); }, 2000); });
addEventListener('resize', fit);
addEventListener('hashchange', function () { const h = parseInt(location.hash.slice(1), 10); if (h >= 1 && h <= slides.length && h - 1 !== i) show(h - 1); });
fit(); show(i);
</script>
</body>
</html>`

writeFileSync(OUT, html)
console.log(`Escrito ${OUT} (${(html.length / 1024).toFixed(0)} KB)`)
