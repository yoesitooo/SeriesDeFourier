// Capturas de cada diapositiva para revisión. Uso: node scripts/shoot-presentation.mjs
import puppeteer from 'puppeteer-core'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'

const here = dirname(fileURLToPath(import.meta.url))
const file = pathToFileURL(join(here, '..', '..', 'Exposicion Fourier Lab.html')).href
const out = join(here, 'out', 'slides')
mkdirSync(out, { recursive: true })
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
const p = await b.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await p.setViewport({ width: 1366, height: 768 })
await p.goto(file + '#1', { waitUntil: 'load' })
const n = await p.$$eval('.slide', (s) => s.length)
for (let k = 1; k <= n; k++) {
  await p.goto(file + '#' + k, { waitUntil: 'load' })
  await p.evaluate(() => document.fonts.ready)
  // ¿algo se sale de la diapositiva?
  const overflow = await p.evaluate(() => {
    const s = document.querySelector('.slide.on')
    const c = s.querySelector('.content')
    return { scroll: c.scrollHeight - c.clientHeight, wide: c.scrollWidth - c.clientWidth }
  })
  await p.screenshot({ path: join(out, `slide-${String(k).padStart(2, '0')}.png`) })
  console.log(`slide ${k}: overflow alto ${overflow.scroll}px, ancho ${overflow.wide}px`)
}
// notas
await p.keyboard.press('n')
await p.screenshot({ path: join(out, 'notes.png') })
await b.close()
console.log(errors.length ? 'ERRORES: ' + errors.join(' | ') : 'sin errores')
