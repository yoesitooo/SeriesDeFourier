// Prepara los archivos de la IA de segmentación (MediaPipe) en public/:
//   public/mediapipe/  <- runtime WASM copiado de node_modules
//   public/models/     <- modelos .tflite descargados una sola vez
// Se ejecuta solo antes de `npm run dev` y `npm run build`. Si no hay red, la app sigue
// funcionando: los métodos clásicos no lo necesitan y la IA intenta bajar el modelo en línea.
import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PUB = join(ROOT, 'public')
const WASM_SRC = join(ROOT, 'node_modules/@mediapipe/tasks-vision/wasm')
const WASM_DST = join(PUB, 'mediapipe')
const MODELS_DST = join(PUB, 'models')

export const MODELS = {
  'selfie_segmenter.tflite':
    'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
  'magic_touch.tflite':
    'https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/latest/magic_touch.tflite',
}

mkdirSync(WASM_DST, { recursive: true })
mkdirSync(MODELS_DST, { recursive: true })

for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  const src = join(WASM_SRC, f)
  const dst = join(WASM_DST, f)
  if (!existsSync(src)) {
    console.warn(`[modelos] falta ${src}: ¿se corrió npm install?`)
    continue
  }
  if (!existsSync(dst) || statSync(dst).size !== statSync(src).size) copyFileSync(src, dst)
}

for (const [name, url] of Object.entries(MODELS)) {
  const dst = join(MODELS_DST, name)
  if (existsSync(dst) && statSync(dst).size > 1000) continue
  try {
    process.stdout.write(`[modelos] descargando ${name}… `)
    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    writeFileSync(dst, Buffer.from(await res.arrayBuffer()))
    console.log('listo')
  } catch (e) {
    console.log(`sin conexión (${e.message}); la app lo pedirá en línea`)
  }
}
