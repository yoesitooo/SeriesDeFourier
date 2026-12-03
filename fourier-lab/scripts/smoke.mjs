// Prueba de humo en un navegador real (Chrome sin ventana).
// Uso: npm run build && npx vite preview --port 4173 (en otra terminal) && npm run smoke
import puppeteer from 'puppeteer-core'
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const URL = process.env.APP_URL ?? 'http://localhost:4173/'
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out')
mkdirSync(OUT, { recursive: true })

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && existsSync(p))

// ---- PNG de prueba: "termo" oscuro sobre fondo claro (CA-05) ----
function crc32(buf) {
  let c, crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function makePng(w, h, pix) {
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0
    for (let x = 0; x < w; x++) {
      const [r, g, b] = pix(x, y)
      const o = y * (w * 3 + 1) + 1 + x * 3
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
const W = 1200, H = 900
const png = makePng(W, H, (x, y) => {
  const body = Math.abs(x - 600) < 150 && y > 250 && y < 800
  const cap = Math.abs(x - 600) < 110 && y > 140 && y <= 250
  const round = (x - 600) ** 2 / 150 ** 2 + (y - 800) ** 2 / 60 ** 2 < 1
  const n = ((x * 31 + y * 17) % 23) - 11
  return body || cap || round ? [40 + n, 50 + n, 70 + n] : [225 + (n >> 1), 222 + (n >> 1), 215 + (n >> 1)]
})
const pngPath = join(OUT, 'termo.png')
writeFileSync(pngPath, png)

// ---- utilidades ----
const results = []
const check = (name, ok, extra = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const text = (page, sel) => page.$eval(sel, (e) => e.textContent.trim()).catch(() => null)
async function clickText(page, selector, txt) {
  const els = await page.$$(selector)
  for (const el of els) {
    const t = await el.evaluate((e) => e.textContent.trim())
    if (t === txt || t.startsWith(txt)) { await el.click(); return true }
  }
  throw new Error(`no encontré ${selector} con texto "${txt}"`)
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-first-run'],
})

const errors = []
async function newPage(viewport) {
  const page = await browser.newPage()
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.setViewport(viewport)
  await page.goto(URL, { waitUntil: 'networkidle0' })
  await page.waitForSelector('[data-testid="figure-canvas"]')
  return page
}

try {
  // ================= ESCRITORIO =================
  const page = await newPage({ width: 1366, height: 820, deviceScaleFactor: 1 })
  check('carga con la figura "Corazón"', (await text(page, '[data-testid="source-label"]')) === 'Corazón')
  await page.screenshot({ path: join(OUT, '01-desktop-corazon.png') })

  await clickText(page, '.quick-row .chip', '3')
  check('atajo m = 3', (await text(page, '[data-testid="m-value"]')) === '3')

  // pestaña Coeficiente: diferencia contra la tabla = 0 (CA-03)
  await page.click('[data-testid="tab-coef"]')
  await page.waitForSelector('[data-testid="coef-formulas"]')
  const checkLine = await text(page, '.check-line')
  check('detalle del coeficiente coincide con la tabla', /diferencia: 0/.test(checkLine), checkLine)
  const rowsFirst = await page.$$eval('[data-testid="trace-table"] tbody tr', (r) => r.length)
  check('tabla de términos: primeros 10', rowsFirst === 10)
  await clickText(page, '.seg button', 'Todos')
  const rowsAll = await page.$$eval('[data-testid="trace-table"] tbody tr', (r) => r.length)
  check('tabla de términos paginada (32 por página)', rowsAll === 32)
  await page.screenshot({ path: join(OUT, '02-desktop-coeficiente.png') })

  // tabla -> clic en fila n = 5 abre el coeficiente
  await page.click('[data-testid="tab-table"]')
  await clickText(page, '.quick-row .chip', '10')
  const tableRows = await page.$$('[data-testid="coef-table"] tbody tr')
  check('tabla de coeficientes hasta n = m (11 filas)', tableRows.length === 11)
  await tableRows[5].click()
  await page.waitForSelector('[data-testid="coef-n"]')
  const nVal = await page.$eval('[data-testid="coef-n"]', (e) => e.value)
  check('clic en fila n=5 abre el cálculo de n=5', nVal === '5')

  for (const t of ['sum', 'error', 'prep']) {
    await page.click(`[data-testid="tab-${t}"]`)
    await sleep(150)
    await page.screenshot({ path: join(OUT, `03-desktop-${t}.png`) })
  }
  const ecm = await page.click('[data-testid="tab-error"]').then(() => text(page, '[data-testid="ecm-value"]'))
  check('pestaña de error muestra ECM', !!ecm && !isNaN(parseFloat(ecm)), ecm)

  // animación
  await page.click('button[aria-label="Animar m"]')
  await sleep(1500)
  const mAnim = +(await text(page, '[data-testid="m-value"]'))
  check('la animación avanza m', mAnim > 10, `m = ${mAnim}`)
  await page.click('button[aria-label="Pausar animación"]')

  // rendimiento: 60 cambios de m con el teclado
  await page.click('[data-testid="tab-coef"]')
  await clickText(page, '.quick-row .chip', '30')
  await page.mouse.click(10, 400) // foco fuera de inputs
  const t0 = Date.now()
  for (let i = 0; i < 60; i++) await page.keyboard.press('ArrowRight')
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())))
  const msPerStep = (Date.now() - t0) / 60
  check('mover m es fluido (< 33 ms por cambio = 30 fps)', msPerStep < 33, `${msPerStep.toFixed(1)} ms`)

  // espectro, epiciclos y animación de la suma
  check('espectro visible', !!(await page.$('[data-testid="spectrum"]')))
  await page.click('[data-testid="view-epicycles"]')
  await sleep(1800)
  await page.screenshot({ path: join(OUT, '08-desktop-epiciclos-xy.png') })
  await clickText(page, '.stage-tools button', 'complejo')
  await sleep(1800)
  await page.screenshot({ path: join(OUT, '08b-desktop-epiciclos-complejo.png') })
  await page.click('[data-testid="view-figure"]')
  await page.click('[data-testid="tab-coef"]')
  await page.waitForSelector('[data-testid="sum-animation"]')
  await sleep(2500)
  await page.screenshot({ path: join(OUT, '09-desktop-suma-animada.png') })
  await sleep(5800)
  const finalTxt = await text(page, '.sum-readout')
  check('la animación de la suma termina en el coeficiente', /✓/.test(finalTxt ?? ''), finalTxt)
  await page.screenshot({ path: join(OUT, '09b-desktop-suma-final.png') })

  // dibujo con mouse
  await clickText(page, '.inputbar .seg button', 'Dibujar')
  const box = await (await page.$('[data-testid="figure-canvas"]')).boundingBox()
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2
  await page.mouse.move(cx + 120, cy)
  await page.mouse.down()
  const t1 = Date.now()
  for (let i = 1; i <= 80; i++) {
    const a = (2 * Math.PI * i) / 80
    const r = 120 + 30 * Math.sin(5 * a)
    await page.mouse.move(cx + r * Math.cos(a), cy + r * Math.sin(a))
  }
  await page.mouse.up()
  await sleep(100)
  check('dibujo con mouse -> figura "Dibujo"', (await text(page, '[data-testid="source-label"]')) === 'Dibujo')
  await page.screenshot({ path: join(OUT, '04-desktop-dibujo.png') })
  void t1

  // trazo de menos de 8 puntos (CA-06)
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 3, cy + 2); await page.mouse.up()
  await sleep(100)
  const toast = await text(page, '[data-testid="toast"]')
  check('trazo corto se ignora con aviso', /muy corto/.test(toast ?? ''), toast)

  // el caso reportado: dibujar y pasar a "Gráfica f(x)" no debe borrar el dibujo
  await clickText(page, '.inputbar .seg button', 'Gráfica f(x)')
  await sleep(150)
  check('dibujo -> Gráfica f(x) conserva el dibujo (borde superior)', (await text(page, '[data-testid="source-label"]')) === 'Dibujo → f(x)')
  await page.click('[data-testid="tab-prep"]')
  await sleep(150)
  check('Preparación explica que f(x) es el borde superior', /borde superior/.test(await text(page, '.note') ?? ''))
  await page.screenshot({ path: join(OUT, '04b-desktop-dibujo-fx.png') })
  await clickText(page, '.inputbar .seg button', 'Contorno')
  await sleep(150)
  check('volver a Contorno recupera el dibujo original', (await text(page, '[data-testid="source-label"]')) === 'Dibujo')

  // modo gráfica: onda cuadrada y Gibbs
  await clickText(page, '.inputbar .seg button', 'Guardadas')
  await clickText(page, '.inputbar .seg button', 'Gráfica f(x)')
  await clickText(page, '.inputbar .chip', 'Onda cuadrada')
  await page.mouse.click(10, 400)
  await page.keyboard.press('0'); // m = 10
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowRight') // m = 40
  check('modo gráfica: onda cuadrada con m = 40', (await text(page, '[data-testid="m-value"]')) === '40')
  await page.screenshot({ path: join(OUT, '05-desktop-gibbs.png') })

  // dibujo en modo gráfica
  await clickText(page, '.inputbar .seg button', 'Dibujar')
  await page.mouse.move(box.x + 40, cy)
  await page.mouse.down()
  for (let i = 0; i <= 60; i++) await page.mouse.move(box.x + 40 + ((box.width - 80) * i) / 60, cy - 80 * Math.sin((i / 60) * 2 * Math.PI))
  await page.mouse.up()
  await sleep(100)
  check('dibujo f(x) de izquierda a derecha', (await text(page, '[data-testid="source-label"]')) === 'Dibujo f(x)')

  // foto subida (CA-05)
  await clickText(page, '.inputbar .seg button', 'Contorno')
  await clickText(page, '.inputbar .seg button', 'Foto')
  const input = await page.$('[data-testid="file-upload"]')
  const tPhoto = Date.now()
  await input.uploadFile(pngPath)
  await page.waitForFunction(() => document.querySelector('[data-testid="source-label"]')?.textContent === 'Foto', { timeout: 5000 })
  const photoMs = Date.now() - tPhoto
  check('foto 1200×900 -> contorno cerrado en < 1 s', photoMs < 1000, `${photoMs} ms`)
  await page.click('[data-testid="tab-prep"]')
  await sleep(200)
  const stages = await page.$$eval('.gallery .stage-img', (e) => e.length)
  check('galería con las 7 etapas de la foto (incluye limpieza)', stages === 7)
  await page.click('[data-testid="method-color"]')
  await page.waitForFunction(() => [...document.querySelectorAll('.gallery figcaption strong')].some((e) => e.textContent === 'Distancia al fondo'), { timeout: 5000 }).catch(() => {})
  const colorStages = await page.$$eval('.gallery .stage-img figcaption strong', (e) => Array.from(e, (x) => x.textContent))
  check('método Color: etapa "Distancia al fondo"', colorStages.includes('Distancia al fondo'), colorStages.join(', '))
  await sleep(700)
  await page.screenshot({ path: join(OUT, '06a-desktop-foto-color.png') })
  await page.click('[data-testid="method-contrast"]')
  await sleep(500)
  await clickText(page, '.inputbar .seg button', 'Gráfica f(x)')
  await sleep(150)
  check('foto -> Gráfica f(x) conserva la foto', (await text(page, '[data-testid="source-label"]')) === 'Foto → f(x)')
  await clickText(page, '.inputbar .seg button', 'Contorno')
  await sleep(150)
  check('foto -> Contorno de nuevo', (await text(page, '[data-testid="source-label"]')) === 'Foto')
  await page.screenshot({ path: join(OUT, '06-desktop-foto.png') })

  // cámara en vivo (dispositivo simulado de Chrome)
  await page.click('[data-testid="open-camera"]')
  await page.waitForFunction(() => {
    const v = document.querySelector('[data-testid="camera-video"]')
    return v && v.videoWidth > 0
  }, { timeout: 8000 })
  await sleep(600)
  await page.screenshot({ path: join(OUT, '07-desktop-camara.png') })
  const switchVisible = !!(await page.$('[data-testid="switch-camera"]'))
  check('cámara en vivo abre (1 cámara simulada -> sin botón de cambio)', !switchVisible)
  await page.click('[data-testid="capture"]')
  await sleep(800)
  const camClosed = !(await page.$('.camera'))
  check('capturar cierra la cámara y procesa el cuadro', camClosed)
  await page.close()

  // ================= CELULAR =================
  const phone = await newPage({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  await phone.screenshot({ path: join(OUT, '10-phone-inicio.png') })
  const noHScroll = await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  check('celular: sin scroll horizontal', noHScroll)
  const hasNative = !!(await phone.$('[data-testid="file-back"]'))
  await clickText(phone, '.inputbar .seg button', 'Foto')
  const nativeBack = !!(await phone.$('[data-testid="file-back"]'))
  const nativeFront = !!(await phone.$('[data-testid="file-front"]'))
  check('celular: botones de cámara trasera y frontal nativas', nativeBack && nativeFront)
  void hasNative
  await phone.screenshot({ path: join(OUT, '11-phone-foto.png') })

  // dibujo con el dedo
  await clickText(phone, '.inputbar .seg button', 'Dibujar')
  const pb = await (await phone.$('[data-testid="figure-canvas"]')).boundingBox()
  const px = pb.x + pb.width / 2, py = pb.y + pb.height / 2
  const R = Math.min(pb.width, pb.height) * 0.35
  await phone.touchscreen.touchStart(px + R, py)
  for (let i = 1; i <= 60; i++) {
    const a = (2 * Math.PI * i) / 60
    await phone.touchscreen.touchMove(px + R * Math.cos(a) * (1 + 0.3 * Math.cos(3 * a)), py + R * Math.sin(a))
  }
  await sleep(300) // una persona se detiene antes de levantar el dedo (si no, Chrome lo trata como un 'fling')
  await phone.touchscreen.touchEnd()
  await sleep(150)
  check('celular: dibujo con el dedo', (await text(phone, '[data-testid="source-label"]')) === 'Dibujo')
  const scrolled = await phone.evaluate(() => window.scrollY)
  check('celular: dibujar no desplaza la página', scrolled === 0)
  await phone.screenshot({ path: join(OUT, '12-phone-dibujo.png') })

  // hoja inferior
  await phone.tap('[data-testid="tab-coef"]')
  await sleep(250)
  const sheetOpen = await phone.$eval('.panel', (e) => e.classList.contains('open'))
  check('celular: la hoja de operaciones se abre', sheetOpen)
  const noHScroll2 = await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  check('celular: fórmulas sin desbordar la página', noHScroll2)
  await phone.screenshot({ path: join(OUT, '13-phone-coeficiente.png') })
  await phone.tap('[data-testid="tab-sum"]')
  await sleep(200)
  await phone.screenshot({ path: join(OUT, '14-phone-suma.png') })

  // horizontal
  await phone.setViewport({ width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  await sleep(300)
  const twoCols = await phone.$eval('.workspace', (e) => getComputedStyle(e).flexDirection === 'row')
  check('celular horizontal: dos columnas', twoCols)
  await phone.screenshot({ path: join(OUT, '15-phone-horizontal.png') })
  await phone.close()
} catch (e) {
  check('excepción en la prueba', false, String(e))
} finally {
  await browser.close()
}

const relevant = errors.filter((e) => !/favicon|manifest|service worker|sw\.js/i.test(e))
check('sin errores en la consola', relevant.length === 0, relevant.slice(0, 5).join(' | '))
const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} comprobaciones OK. Capturas en ${OUT}`)
process.exit(failed ? 1 : 0)
