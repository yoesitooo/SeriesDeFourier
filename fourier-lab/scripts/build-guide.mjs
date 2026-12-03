// Genera "Guia de calculos Fourier Lab.html": la operación completa, paso a paso,
// con los números reales del corazón calculados por el código de la app.
// Uso: node scripts/build-guide.mjs   (o npm run guide)
import katex from 'katex'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { computeData } from './presentation-data.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, '..', 'Guia de calculos Fourier Lab.html')
const d = await computeData()
const M = d.M
const H = d.heart
const T = d.trace
const R = String.raw

// ---------- utilidades ----------
const K = (s, display = false) => katex.renderToString(s, { displayMode: display, throwOnError: true, strict: false })
const KD = (s) => `<div class="math">${K(s, true)}</div>`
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
const num = (v, dec = 6) => fmt(v, dec).replace('-', '−')
const zero = (v, dec = 6) => (Math.abs(v) < 1e-9 ? '≈ 0' : num(v, dec))

const kdir = join(ROOT, 'node_modules', 'katex', 'dist')
const katexCss = readFileSync(join(kdir, 'katex.min.css'), 'utf8').replace(
  /src:url\(fonts\/([^)]+\.woff2)\) format\("woff2"\)[^;}]*/g,
  (_, f) => `src:url(data:font/woff2;base64,${readFileSync(join(kdir, 'fonts', f)).toString('base64')}) format("woff2")`,
)

function plot({ w, h, series, xr, yr, xticks = [], yticks = [], log = false, pad = [46, 14, 12, 30], marks = [], label }) {
  const [pl, pr, pt, pb] = pad
  const fy = (v) => (log ? Math.log10(v) : v)
  const X = (x) => pl + ((x - xr[0]) / (xr[1] - xr[0])) * (w - pl - pr)
  const Y = (y) => pt + (1 - (fy(y) - fy(yr[0])) / (fy(yr[1]) - fy(yr[0]))) * (h - pt - pb)
  let s = `<svg viewBox="0 0 ${w} ${h}" class="plot" role="img" aria-label="${label}">`
  for (const t of yticks) {
    s += `<line x1="${pl}" x2="${w - pr}" y1="${Y(t.v).toFixed(1)}" y2="${Y(t.v).toFixed(1)}" class="grid"/>`
    s += `<text x="${pl - 6}" y="${Y(t.v).toFixed(1)}" class="tick" text-anchor="end" dominant-baseline="middle">${t.label}</text>`
  }
  for (const t of xticks) {
    s += `<line y1="${pt}" y2="${h - pb}" x1="${X(t.v).toFixed(1)}" x2="${X(t.v).toFixed(1)}" class="grid"/>`
    s += `<text x="${X(t.v).toFixed(1)}" y="${h - pb + 17}" class="tick" text-anchor="middle">${t.label}</text>`
  }
  if (!log && yr[0] < 0 && yr[1] > 0) s += `<line x1="${pl}" x2="${w - pr}" y1="${Y(0)}" y2="${Y(0)}" class="axis"/>`
  for (const ser of series) {
    const step = Math.max(1, Math.floor(ser.ys.length / 400))
    let p = ''
    for (let i = 0; i < ser.ys.length; i += step) p += `${p ? 'L' : 'M'}${X(ser.xs[i]).toFixed(1)},${Y(ser.ys[i]).toFixed(1)}`
    s += `<path d="${p}" fill="none" stroke="${ser.color}" stroke-width="${ser.width ?? 2}" stroke-linejoin="round" stroke-linecap="round"/>`
  }
  for (const m of marks) {
    s += `<circle cx="${X(m.x).toFixed(1)}" cy="${Y(m.y).toFixed(1)}" r="${m.r ?? 4.5}" fill="${m.color}"/>`
    if (m.label) s += `<text x="${(X(m.x) + (m.dx ?? 8)).toFixed(1)}" y="${(Y(m.y) + (m.dy ?? -8)).toFixed(1)}" class="mark" text-anchor="${m.anchor ?? 'start'}">${m.label}</text>`
  }
  return s + '</svg>'
}

function shape({ size = 260, curves, marks = [], box = true, lim = 1.12, label }) {
  const X = (x) => (size / 2) * (1 + x / lim)
  const Y = (y) => (size / 2) * (1 - y / lim)
  let s = `<svg viewBox="0 0 ${size} ${size}" class="shape" role="img" aria-label="${label}">`
  if (box) {
    s += `<rect x="${X(-1)}" y="${Y(1)}" width="${X(1) - X(-1)}" height="${Y(-1) - Y(1)}" class="grid" fill="none"/>`
    s += `<line x1="${X(-1)}" x2="${X(1)}" y1="${Y(0)}" y2="${Y(0)}" class="grid"/><line y1="${Y(-1)}" y2="${Y(1)}" x1="${X(0)}" x2="${X(0)}" class="grid"/>`
  }
  for (const c of curves) {
    if (c.dots) {
      for (let i = 0; i < c.x.length; i += c.dots) s += `<circle cx="${X(c.x[i]).toFixed(1)}" cy="${Y(c.y[i]).toFixed(1)}" r="2.1" fill="${c.color}"/>`
      continue
    }
    const step = Math.max(1, Math.floor(c.x.length / 360))
    let p = ''
    for (let i = 0; i < c.x.length; i += step) p += `${p ? 'L' : 'M'}${X(c.x[i]).toFixed(1)},${Y(c.y[i]).toFixed(1)}`
    s += `<path d="${p}Z" fill="none" stroke="${c.color}" stroke-width="${c.width ?? 2.5}" stroke-linejoin="round"/>`
  }
  for (const m of marks) {
    s += `<circle cx="${X(m.x).toFixed(1)}" cy="${Y(m.y).toFixed(1)}" r="${m.r ?? 5}" fill="${m.color}"/>`
    if (m.label) s += `<text x="${(X(m.x) + (m.dx ?? 9)).toFixed(1)}" y="${(Y(m.y) + (m.dy ?? 4)).toFixed(1)}" class="mark" text-anchor="${m.anchor ?? 'start'}">${m.label}</text>`
  }
  return s + '</svg>'
}

const C = { accent: 'var(--accent)', orig: 'var(--original)', x: 'var(--cx)', y: 'var(--cy)', warn: 'var(--warn)' }
const PI_TICKS = [
  { v: -Math.PI, label: '−π' }, { v: -Math.PI / 2, label: '−π/2' }, { v: 0, label: '0' }, { v: Math.PI / 2, label: 'π/2' }, { v: Math.PI, label: 'π' },
]

// ---------- figuras ----------

// 1. tramos y puntos medios
const tramos = (() => {
  const w = 640, h = 112, pl = 30, pr = 30, n = 5
  const step = (w - pl - pr) / n
  let s = `<svg viewBox="0 0 ${w} ${h}" class="plot" role="img" aria-label="Primeros tramos del intervalo y sus puntos medios">`
  s += `<line x1="${pl}" x2="${w - pr}" y1="56" y2="56" class="axis"/>`
  for (let i = 0; i <= n; i++) {
    const x = pl + i * step
    s += `<line x1="${x}" x2="${x}" y1="44" y2="68" class="axis"/>`
  }
  s += `<text x="${pl}" y="90" class="tick" text-anchor="middle">−π</text>`
  s += `<text x="${pl + step}" y="90" class="tick" text-anchor="middle">−π + Δt</text>`
  s += `<text x="${pl + 2 * step}" y="90" class="tick" text-anchor="middle">−π + 2Δt</text>`
  s += `<text x="${w - pr}" y="90" class="tick" text-anchor="middle">…</text>`
  for (let i = 0; i < n; i++) {
    const x = pl + (i + 0.5) * step
    s += `<circle cx="${x}" cy="56" r="6" fill="var(--warn)"/>`
    s += `<text x="${x}" y="32" class="mark" text-anchor="middle">t${['₀', '₁', '₂', '₃', '₄'][i]}</text>`
  }
  s += `<text x="${pl + step / 2}" y="108" class="tick" text-anchor="middle">${num(H.t[0])}</text>`
  return s + '</svg>'
})()

const heartPts = shape({
  size: 280,
  label: 'Los 1024 puntos del corazón',
  curves: [{ x: H.x, y: H.y, color: C.accent, dots: 8 }],
  marks: [
    { x: H.x[0], y: H.y[0], color: C.warn, label: 'k = 0', dx: 0, dy: 20, anchor: 'middle' },
    { x: H.x[256], y: H.y[256], color: C.warn, label: 'k = 256', dx: 9, dy: 4 },
    { x: H.x[512], y: H.y[512], color: C.warn, label: 'k = 512', dx: 0, dy: 20, anchor: 'middle' },
    { x: H.x[768], y: H.y[768], color: C.warn, label: 'k = 768', dx: -9, dy: 4, anchor: 'end' },
  ],
})
const xyPlot = plot({
  w: 620, h: 230, xr: [-Math.PI, Math.PI], yr: [-1.15, 1.15], xticks: PI_TICKS, label: 'x(t) e y(t) del corazón',
  yticks: [{ v: -1, label: '−1' }, { v: 0, label: '0' }, { v: 1, label: '1' }],
  series: [{ xs: H.t, ys: H.x, color: C.x, width: 3 }, { xs: H.t, ys: H.y, color: C.y, width: 3 }],
})
const cumPlot = plot({
  w: 620, h: 220, xr: [0, M - 1], yr: [-30, 480], label: 'Suma acumulada de los productos de b1',
  xticks: [0, 256, 512, 768].map((v) => ({ v, label: String(v) })),
  yticks: [0, 100, 200, 300, 400].map((v) => ({ v, label: String(v) })),
  series: [{ xs: T.cumulative.map((_, i) => i), ys: T.cumulative, color: C.accent, width: 3 }],
  marks: [{ x: M - 1, y: T.sum, color: C.warn, label: `Σ = ${num(T.sum, 3)}`, dx: -8, dy: -12, anchor: 'end' }],
})
const s1Fig = shape({
  size: 260,
  label: 'El corazón y su suma parcial S1, una elipse',
  curves: [{ x: H.x, y: H.y, color: C.orig, width: 7 }, { x: H.partials[1].x, y: H.partials[1].y, color: C.accent, width: 3 }],
})
const multiples = [1, 3, 10, 50]
  .map((m) => `<figure class="sm">${shape({ size: 200, box: false, label: `Suma parcial S${m}`, curves: [{ x: H.x, y: H.y, color: C.orig, width: 6 }, { x: H.partials[m].x, y: H.partials[m].y, color: C.accent, width: 2.6 }] })}<figcaption>${K(`S_{${m}}`)}</figcaption></figure>`)
  .join('')
const errPlot = plot({
  w: 620, h: 230, xr: [1, 150], yr: [1e-4, 0.4], log: true, label: 'Error cuadrático medio contra m',
  xticks: [1, 30, 60, 90, 120, 150].map((v) => ({ v, label: String(v) })),
  yticks: [1e-4, 1e-3, 1e-2, 1e-1].map((v) => ({ v, label: v >= 0.01 ? String(v) : v.toExponential(0).replace('e-', 'e−') })),
  series: [{ xs: H.err.map((_, i) => i).slice(1), ys: H.err.slice(1), color: C.accent, width: 3 }],
  marks: [1, 10, 50].map((m) => ({ x: m, y: H.err[m], color: C.warn, label: `m = ${m}` })),
})

// ---------- tablas ----------
const xyRows = [0, 256, 512, 768]
  .map((k) => `<tr><td>${k}</td><td>${num(H.t[k])}</td><td>${num(H.x[k])}</td><td>${num(H.y[k])}</td></tr>`)
  .join('')
const row = (r) =>
  `<tr><td>${r.k}</td><td>${num(r.t)}</td><td>${num(r.g)}</td><td>${num(r.basis)}</td><td class="hl">${num(r.product)}</td><td>${num(r.cumulative, 4)}</td></tr>`
const dots = '<tr class="dots"><td colspan="6">⋮</td></tr>'
const traceTable = `${T.rows.map(row).join('')}${dots}${row(T.mid[0])}${dots}${row(T.mid[1])}${dots}${row(T.last)}`
const coefTable = H.coefRows
  .map((c) => `<tr><td>${c.n}</td><td class="muted">${zero(c.ax)}</td><td>${c.n ? zero(c.bx) : '—'}</td><td>${zero(c.ay)}</td><td class="muted">${c.n ? zero(c.by) : '—'}</td></tr>`)
  .join('')
const errRows = [1, 3, 5, 10, 30, 50, 150].map((m) => `<tr><td>${m}</td><td>${num(H.err[m])}</td></tr>`).join('')

const a0y2 = H.coefRows[0].ay / 2
const b1x = H.b1x
const a1y = H.a1y

// ---------- página ----------
const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cálculos de Fourier Lab</title>
<meta name="description" content="Guía de estudio: la operación completa de Fourier Lab, paso a paso, con los números reales del corazón.">
<style>${katexCss}</style>
<style>
:root{
  --bg:#f5f6f9; --paper:#ffffff; --fg:#131a26; --muted:#5b6577; --line:#dfe3ea; --soft:#f1f3f7;
  --accent:#0d9488; --accent-soft:#e3f4f2; --original:#c3ccd8; --warn:#ea580c; --cx:#2563eb; --cy:#db2777;
  color-scheme:light;
}
@media (prefers-color-scheme: dark){
  :root:not([data-theme="light"]){
    --bg:#0e131d; --paper:#151b27; --fg:#e6eaf2; --muted:#93a0b5; --line:#283146; --soft:#1b2232;
    --accent:#2dd4bf; --accent-soft:#12302d; --original:#4a5568; --warn:#fb923c; --cx:#60a5fa; --cy:#f472b6;
    color-scheme:dark;
  }
}
:root[data-theme="dark"]{
  --bg:#0e131d; --paper:#151b27; --fg:#e6eaf2; --muted:#93a0b5; --line:#283146; --soft:#1b2232;
  --accent:#2dd4bf; --accent-soft:#12302d; --original:#4a5568; --warn:#fb923c; --cx:#60a5fa; --cy:#f472b6;
  color-scheme:dark;
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:860px;margin:0 auto;padding:32px 16px 64px}
header.top{margin-bottom:22px}
.eyebrow{margin:0;font-size:13px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--accent)}
h1{font-size:clamp(28px,5vw,40px);line-height:1.15;margin:6px 0 10px;letter-spacing:-.01em}
.lead{margin:0;color:var(--muted);font-size:18px}
nav.toc{display:flex;flex-wrap:wrap;gap:8px;margin:20px 0 6px}
nav.toc a{text-decoration:none;color:var(--fg);background:var(--paper);border:1px solid var(--line);border-radius:999px;padding:5px 12px;font-size:14px}
nav.toc a:hover{border-color:var(--accent)}
section{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:22px 24px;margin-top:18px;scroll-margin-top:12px}
h2{font-size:23px;margin:0 0 8px}
h2 .n{display:inline-grid;margin-right:10px;vertical-align:3px;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--accent);color:var(--paper);font-size:15px}
h3{font-size:17px;margin:18px 0 6px}
p{margin:8px 0}
.muted{color:var(--muted)}
.math{overflow-x:auto;overflow-y:hidden;padding:2px 0;-webkit-overflow-scrolling:touch}
.math .katex-display{margin:.5em 0}
.katex{font-size:1.07em;text-transform:none}
.example{background:var(--soft);border:1px solid var(--line);border-left:4px solid var(--warn);border-radius:10px;padding:10px 16px;margin:12px 0}
.example .tag,.key .tag{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--warn)}
.key{background:var(--accent-soft);border-radius:10px;padding:10px 16px;margin:12px 0}
.key .tag{color:var(--accent)}
ol.recipe{margin:8px 0;padding-left:24px}
ol.recipe li{margin:3px 0}
.table-wrap{overflow-x:auto;margin:10px 0;border:1px solid var(--line);border-radius:10px}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;font-size:15px}
th,td{padding:6px 10px;text-align:right;border-bottom:1px solid var(--line);white-space:nowrap}
th{background:var(--soft);color:var(--muted);font-weight:600}
td:first-child,th:first-child{text-align:left}
td{font-family:ui-monospace,"Cascadia Mono",Consolas,monospace}
td.hl{color:var(--accent);font-weight:700}
td.muted{color:var(--muted)}
tr.dots td{text-align:center;color:var(--muted);padding:0;line-height:1.1}
tbody tr:last-child td{border-bottom:0}
.plot,.shape{display:block;width:100%;height:auto}
.plot .grid,.shape .grid{stroke:var(--line);stroke-width:1}
.plot .axis{stroke:var(--muted);stroke-width:1.2}
.plot .tick{font-size:13px;fill:var(--muted)}
.plot .mark,.shape .mark{font-size:14px;fill:var(--fg);font-weight:600}
.fig{margin:12px 0}
.fig figcaption,.cap{font-size:14px;color:var(--muted);text-align:center;margin-top:2px}
.two{display:grid;grid-template-columns:minmax(0,280px) minmax(0,1fr);gap:20px;align-items:center}
.two .shape{max-width:280px;margin:0 auto}
.legend{display:flex;gap:16px;justify-content:center;font-size:14px;color:var(--muted)}
.sw{display:inline-block;width:20px;height:5px;border-radius:3px;vertical-align:middle;margin-right:5px}
.sm-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:10px 0}
.sm{margin:0;text-align:center}
.sm figcaption{font-size:14px;color:var(--muted)}
.inputs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:10px}
.inputs div{background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:10px 14px;font-size:15px}
.inputs b{display:block;margin-bottom:4px}
.summary{text-align:center}
.summary .math .katex-display{font-size:1.15em}
.say{font-size:18px;max-width:640px;margin:10px auto 0}
footer{margin-top:24px;font-size:13px;color:var(--muted);text-align:center}
@media (max-width:640px){
  body{font-size:16px}
  section{padding:18px 16px}
  .two{grid-template-columns:1fr}
  .sm-row{grid-template-columns:repeat(2,minmax(0,1fr))}
  .inputs{grid-template-columns:1fr}
  th,td{padding:5px 8px;font-size:13.5px}
}
@media print{
  body{background:#fff}
  section{break-inside:avoid;border-color:#ccc}
  nav.toc{display:none}
}
</style>
</head>
<body>
<main>
<header class="top">
  <p class="eyebrow">Fourier Lab · guía de estudio</p>
  <h1>Cómo se calcula todo, paso a paso</h1>
  <p class="lead">Todo sale de una sola operación que se repite: multiplicar los valores de la figura por un coseno o un seno, sumar y escalar. Los números son los reales del corazón, iguales a los que muestra la app.</p>
  <nav class="toc" aria-label="Contenido">
    <a href="#tk">1 · Puntos t<sub>k</sub></a><a href="#xk">2 · Valores x<sub>k</sub>, y<sub>k</sub></a><a href="#coef">3 · Coeficientes</a><a href="#sm">4 · Suma parcial</a><a href="#ecm">5 · Error</a><a href="#entrada">Según la entrada</a><a href="#resumen">Resumen</a>
  </nav>
</header>

<section id="tk">
  <h2><span class="n">1</span>Los puntos donde se mide: ${K('t_k')}</h2>
  <p>La figura se recorre con un parámetro ${K('t')} que va de ${K(R`-\pi`)} a ${K(R`\pi`)}. Ese intervalo se parte en ${K(`M = ${M}`)} tramos iguales y se mide en el <b>centro</b> de cada uno:</p>
  ${KD(R`t_k = -\pi + 2\pi\,\frac{k + 0.5}{${M}}, \qquad k = 0, 1, \dots, ${M - 1}, \qquad \Delta t = \frac{2\pi}{${M}} = ${tex((2 * Math.PI) / M, 7)}`)}
  <figure class="fig">${tramos}<figcaption>Cada punto naranja es un ${K('t_k')}: el centro de su tramo. Por eso aparece el ${K('+0.5')}.</figcaption></figure>
  <div class="example"><span class="tag">Ejemplo</span>
    ${KD(R`t_0 = -\pi + 2\pi\cdot\frac{0.5}{${M}} = ${tex(H.t[0])}, \qquad t_1 = ${tex(H.t[1])}, \qquad t_{${M - 1}} = ${tex(H.t[M - 1])}`)}
  </div>
</section>

<section id="xk">
  <h2><span class="n">2</span>Los valores de la figura: ${K('x_k')} y ${K('y_k')}</h2>
  <p>En cada ${K('t_k')} se mira <b>dónde está el punto</b> de la figura, ya centrada y escalada a ${K('[-1, 1]')}. Así la figura queda convertida en <b>dos listas de ${M} números</b>: esas son las funciones ${K('x(t)')} e ${K('y(t)')}, las funciones de altura.</p>
  <div class="two">
    ${heartPts}
    <div class="table-wrap"><table>
      <thead><tr><th>k</th><th>t<sub>k</sub></th><th>x<sub>k</sub></th><th>y<sub>k</sub></th></tr></thead>
      <tbody>${xyRows}</tbody>
    </table></div>
  </div>
  <figure class="fig">${xyPlot}
    <figcaption class="legend"><span><span class="sw" style="background:var(--cx)"></span>${K('x(t)')}</span><span><span class="sw" style="background:var(--cy)"></span>${K('y(t)')}</span></figcaption>
  </figure>
  <p class="muted">Los puntos se reparten a la misma distancia sobre el contorno (por longitud de arco), así que no importa la velocidad con que se dibujó.</p>
</section>

<section id="coef">
  <h2><span class="n">3</span>Los coeficientes: la operación central</h2>
  <p>La definición es una integral:</p>
  ${KD(R`a_n = \frac{1}{\pi}\int_{-\pi}^{\pi} x(t)\cos(nt)\,dt \qquad\qquad b_n = \frac{1}{\pi}\int_{-\pi}^{\pi} x(t)\sin(nt)\,dt`)}
  <p>El computador cambia la integral por una suma de rectángulos (regla del punto medio): cada tramo aporta <b>valor × ancho</b>.</p>
  ${KD(R`a_n \approx \frac{1}{\pi}\sum_{k=0}^{M-1} x_k\cos(n t_k)\,\Delta t = \frac{1}{\pi}\cdot\frac{2\pi}{M}\sum_{k=0}^{M-1} x_k\cos(n t_k)`)}
  <div class="key"><span class="tag">Las fórmulas que usa la app</span>
    ${KD(R`a_n = \frac{2}{${M}}\sum_{k=0}^{${M - 1}} x_k\cos(n\,t_k) \qquad b_n = \frac{2}{${M}}\sum_{k=0}^{${M - 1}} x_k\sin(n\,t_k) \qquad a_0 = \frac{2}{${M}}\sum_{k=0}^{${M - 1}} x_k`)}
    <p>El término constante de la serie es ${K('a_0/2')}: el <b>promedio</b> de los ${K('x_k')}.</p>
  </div>

  <h3>La receta para un coeficiente</h3>
  <ol class="recipe">
    <li>Para cada ${K('k')}, calcular ${K(R`n\cdot t_k`)}.</li>
    <li>Sacar su coseno (para ${K('a_n')}) o su seno (para ${K('b_n')}).</li>
    <li>Multiplicarlo por ${K('x_k')}.</li>
    <li>Sumar los ${M} productos.</li>
    <li>Multiplicar la suma por ${K(R`2/${M}`)}.</li>
  </ol>

  <div class="example"><span class="tag">Ejemplo real: ${K('b_1')} de ${K('x(t)')} del corazón</span>
    ${KD(R`b_1 = \frac{2}{${M}}\sum_{k=0}^{${M - 1}} x_k\,\sin(t_k)`)}
    <div class="table-wrap"><table>
      <thead><tr><th>k</th><th>t<sub>k</sub></th><th>x<sub>k</sub></th><th>sin(t<sub>k</sub>)</th><th>producto</th><th>acumulado</th></tr></thead>
      <tbody>${traceTable}</tbody>
    </table></div>
    ${KD(R`\sum \text{productos} = ${tex(T.sum)} \quad\Rightarrow\quad b_1 = \frac{2}{${M}}\cdot ${tex(T.sum)} = \boxed{${tex(T.value)}}`)}
  </div>
  <figure class="fig">${cumPlot}<figcaption>Cómo se van acumulando los ${M} productos de ${K('b_1')}.</figcaption></figure>
  <p>Los productos grandes salen donde la figura <b>se parece a la onda</b>: en ${K(R`t \approx -\pi/2`)} (k = 256), ${K('x')} vale casi ${K('-1')} y el seno también, así que el producto es casi ${K('1')}. En las puntas del corazón (${K(R`t \approx 0, \pm\pi`)}), ${K('x')} vale casi 0 y no aportan. Eso mide un coeficiente: <b>cuánto se parece la figura a ${K(R`\cos(nt)`)} o a ${K(R`\sin(nt)`)}</b>.</p>

  <h3>Se repite para todo</h3>
  <p>Lo mismo para ${K('n = 0, 1, \\dots, 150')}, con coseno y con seno, para ${K('x')} y para ${K('y')}: unas ${Math.round((M * 151 * 4) / 1000)} mil multiplicaciones. Los primeros resultados:</p>
  <div class="table-wrap"><table>
    <thead><tr><th>n</th><th>a<sub>n</sub> de x</th><th>b<sub>n</sub> de x</th><th>a<sub>n</sub> de y</th><th>b<sub>n</sub> de y</th></tr></thead>
    <tbody>${coefTable}</tbody>
  </table></div>
  <p class="muted">El corazón es simétrico: ${K('x(t)')} es impar, así que sus ${K('a_n')} dan 0; ${K('y(t)')} es par, así que sus ${K('b_n')} dan 0.</p>
</section>

<section id="sm">
  <h2><span class="n">4</span>La suma parcial ${K('S_m')}: reconstruir la figura</h2>
  <p>Con los coeficientes se suman ondas, desde la más lenta hasta la número ${K('m')}:</p>
  ${KD(R`S_m(t) = \frac{a_0}{2} + \sum_{n=1}^{m}\big[a_n\cos(nt) + b_n\sin(nt)\big]`)}
  <p>Se hace una vez con los coeficientes de ${K('x')} y otra con los de ${K('y')}, y se dibujan los puntos ${K(R`\big(S_m^x(t_k),\,S_m^y(t_k)\big)`)}.</p>
  <div class="example"><span class="tag">Ejemplo: m = 1</span>
    <div class="two">
      ${s1Fig}
      <div>
        <p>Con los coeficientes de la tabla (los que dan ≈ 0 se van):</p>
        ${KD(R`S_1^x(t) = \underbrace{\tfrac{a_0}{2}}_{\approx 0} + \underbrace{a_1}_{\approx 0}\cos t + ${tex(b1x, 4)}\,\sin t`)}
        ${KD(R`S_1^y(t) = ${tex(a0y2, 4)} + ${tex(a1y, 4)}\,\cos t + \underbrace{b_1}_{\approx 0}\sin t`)}
        <p>Un seno en ${K('x')} y un coseno en ${K('y')}: es una <b>elipse</b>. Por eso con ${K('m = 1')} se ve una elipse.</p>
      </div>
    </div>
  </div>
  <p>Cada término que se agrega suma una onda más rápida que corrige detalles:</p>
  <div class="sm-row">${multiples}</div>
</section>

<section id="ecm">
  <h2><span class="n">5</span>El error: cuánto se parece</h2>
  <p>En cada punto se mide la distancia entre la figura real y la reconstruida, y se saca la raíz del promedio de los cuadrados:</p>
  ${KD(R`\mathrm{ECM}(m) = \sqrt{\frac{1}{${M}}\sum_{k=0}^{${M - 1}}\Big[\big(x_k - S_m^x(t_k)\big)^2 + \big(y_k - S_m^y(t_k)\big)^2\Big]}`)}
  <div class="two">
    <div class="table-wrap"><table>
      <thead><tr><th>m</th><th>ECM(m)</th></tr></thead>
      <tbody>${errRows}</tbody>
    </table></div>
    <figure class="fig">${errPlot}<figcaption>En escala logarítmica: el error baja al agregar términos.</figcaption></figure>
  </div>
</section>

<section id="entrada">
  <h2>Lo que cambia según la entrada</h2>
  <p>Solo cambia el <b>paso 2</b>: cómo se obtienen los ${K('x_k')}. Los pasos 1, 3, 4 y 5 son siempre los mismos.</p>
  <div class="inputs">
    <div><b>Dibujo</b>Los puntos del trazo, empezando donde se apoyó el dedo o el mouse.</div>
    <div><b>Foto</b>El borde que sale de gris → suavizado → umbral de Otsu → mancha elegida → contorno de Moore.</div>
    <div><b>Modo f(x)</b>Una sola lista ${K(R`f_k = f(x_k)`)}, con ${K(R`x_k = t_k`)}. Las fórmulas son las mismas, cambiando ${K('x_k')} por ${K('f_k')}.</div>
  </div>
</section>

<section id="resumen" class="summary">
  <h2>En una línea</h2>
  ${KD(R`a_n = \frac{2}{M}\sum_{k=0}^{M-1} x_k\cos(n\,t_k), \qquad t_k = -\pi + 2\pi\,\frac{k + 0.5}{M}`)}
  <p class="say">Cada coeficiente es ${K(R`2/${M}`)} por la suma de <b>(valor de la figura) × (coseno o seno de ${K(R`n\,t_k`)})</b> en los ${M} puntos, y la figura se reconstruye sumando esas ondas.</p>
</section>

<footer>Números calculados con el código de Fourier Lab (src/math). Se regenera con <code>npm run guide</code>.</footer>
</main>
</body>
</html>`

writeFileSync(OUT, html)
console.log(`Escrito ${OUT} (${(html.length / 1024).toFixed(0)} KB)`)
