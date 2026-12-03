# Fourier Lab

Dibuja, fotografía o elige una figura y mira su serie de Fourier con cada operación a la vista.
Funciona en el portátil y en el celular (cámara frontal y trasera). Sin servidor: todo corre en el navegador.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm install` | Instala dependencias (una sola vez) |
| `npm run dev` | App en el portátil: http://localhost:5173 |
| `npm run dev:phone` | App por HTTPS en la red local, para el celular (ver abajo) |
| `npm test` | 17 pruebas automáticas (CA-01, CA-02, CA-03, CA-06, Gibbs, visión) |
| `npm run build` | Versión de producción en `dist/` (PWA, funciona sin internet) |
| `npm run preview:phone` | Sirve `dist/` por HTTPS en la red local |
| `npm run smoke` | Prueba en Chrome real (escritorio + celular + cámara simulada). Requiere `npx vite preview --port 4173` corriendo |
| `npm run slides` | Regenera `../Exposicion Fourier Lab.html` con los números calculados por la app |

## Usarla en el celular

1. Portátil y celular en la **misma red wifi**.
2. `npm run dev:phone` y abre en el celular la URL `https://<IP-del-portátil>:5173` que aparece en la terminal.
3. Acepta el aviso de certificado ("Avanzado → Continuar"). **Sin HTTPS el navegador no deja usar la cámara.**
4. Si no carga: en Windows, permite Node.js / el puerto 5173 en el Firewall.
5. Opcional: en el menú del navegador, "Agregar a pantalla de inicio" (queda como app y funciona sin internet).

Cámaras: en **Foto → Cámara en vivo** está el botón **⇄** para alternar frontal/trasera (y un selector si el teléfono
tiene varios lentes). También hay botones **Trasera (nativa)** y **Frontal (nativa)** que abren la app de cámara del sistema.

Para publicarla con URL fija y HTTPS: sube la carpeta a GitHub y conéctala a Vercel o Netlify (build `npm run build`, salida `dist`).

## Atajos (modo presentación)

`←/→` m ∓ 1 · `↑/↓` m ± 10 · `1` `3` `5` `0` → m = 1, 3, 5, 10 · `T` → 30 · `espacio` anima · `E` epiciclos · `P` presentación (pantalla completa + cronómetro de 5 min).

## Detección en fotos: cuatro métodos

| Método | Qué usa | Cuándo sirve |
|---|---|---|
| Contraste | gris + umbral de Otsu | objeto oscuro sobre fondo claro (o al revés) |
| Color | distancia al color del fondo (mediana del borde) | objeto de color sobre fondo liso, aunque tengan el mismo gris |
| Persona (IA) | MediaPipe *selfie segmenter* | personas, con cualquier fondo |
| Toca el objeto (IA) | MediaPipe *magic touch* | cualquier objeto: se toca en la foto |

Los cuatro terminan igual y a la vista: umbral → limpieza morfológica (cierre + apertura) → mancha elegida con huecos rellenos → contorno de Moore.
La IA corre en el navegador (sin servidor). `npm run dev` y `npm run build` ejecutan antes `npm run models`, que copia el runtime WASM a
`public/mediapipe/` y descarga los modelos a `public/models/` (no van al repositorio). Sin ellos, la IA los pide en línea.

## Vistas animadas

- **Epiciclos** (botón sobre la figura o tecla `E`): cada término aₙcos(nt)+bₙsin(nt) es un círculo de radio √(aₙ²+bₙ²).
  "x e y" usa una cadena por coordenada (los mismos aₙ, bₙ de la tabla); "complejo" una sola cadena con z = x + iy.
- **La suma, término a término** (pestaña Coeficiente): anima Σ xₖ·cos(n tₖ) y marca el punto k sobre la figura.
- **Espectro** bajo la figura: tamaño de cada término; clic en una barra abre su cálculo.

## Estructura

```text
src/
  math/       fourier.ts (sumas directas, sin FFT), trace.ts (cada término k), epicycles.ts, analysis.ts
  geometry/   resample.ts (longitud de arco, remuestreo, normalización), heightFn.ts (modo f(x))
  vision/     pipeline.ts (mapas, Otsu, morfología, huecos, Moore), ai.ts (MediaPipe), client.ts (Web Worker)
  camera/     camera.ts (getUserMedia frontal/trasera), image.ts (archivo -> imagen reducida)
  state/      store.ts (Zustand)
  ui/         FigureCanvas, Controls, InputBar, CameraView, OperationsPanel + panel/ (5 pestañas)
  data/       presets.ts (figuras guardadas + las del usuario en localStorage)
  tests/      fourier.test.ts, resample.test.ts, vision.test.ts
```

Regla: `math/` y `geometry/` no dependen de la interfaz, y todo lo que el panel muestra sale de `trace.ts`,
el mismo cálculo que llena la tabla (la prueba CA-03 lo verifica a 1e-9).
