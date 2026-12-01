# Stack: Fourier Lab en portátil y celular

Complementa el PRD "Fourier Lab, sumas parciales de contornos con operaciones detalladas". Aquí se decide **con qué se construye** y **cómo funciona igual de bien en un portátil (proyector) y en un celular (dedo + cámaras frontal y trasera)**.

## 1. Decisiones en una tabla

| Capa | Elección | Por qué |
| --- | --- | --- |
| Build | **Vite + TypeScript** | Arranque instantáneo, `--host` para probar en el celular por la red local. |
| UI | **React** (componentes) + **Canvas 2D** (dibujo y curvas) | El panel de 4 pestañas, tablas paginadas y selectores es más fácil en React. Las curvas se pintan en canvas fuera del ciclo de render para mantener 30+ fps. |
| Estado | **Zustand** | Un solo store (figura, coeficientes, m, pestaña, n elegido) que sincroniza figura ↔ panel ↔ tabla sin "prop drilling". |
| Estilos | **Tailwind CSS** | Breakpoints responsive (`sm`, `md`, `lg`) sin escribir media queries a mano. |
| Fórmulas | **KaTeX** | Rápido y sin servidor; RF-09. |
| Gráficos pequeños | **uPlot** | Suma acumulada (1024 puntos), ECM vs m y espectro. Muy liviano y rápido en celular. |
| Cálculo pesado | **Web Worker** (con **Comlink**) | El pipeline de la foto corre fuera del hilo de la UI, así la interfaz no se congela en el celular. |
| Persistencia | **localStorage** (o `idb-keyval` si se guardan fotos) | RF-03: figuras guardadas en el navegador, sin cuentas. |
| Cámara | **getUserMedia** (vista previa en vivo) + `<input capture>` (respaldo) | Ambas cámaras del celular; ver sección 3. |
| App instalable | **vite-plugin-pwa** | Se instala en el celular como app y **funciona sin internet** el día de la presentación. |
| Pruebas | **Vitest** | CA-01 a CA-03 sobre `math/` sin navegador. |
| Hosting | **Vercel, Netlify o GitHub Pages** | HTTPS gratis. **La cámara solo funciona en HTTPS** (o `localhost`). |

Nada de servidor propio: todo corre en el navegador, como pide el PRD.

## 2. Dos pantallas, un mismo código

La app es una sola, con diseño responsive. Lo que cambia es la disposición y el tipo de entrada.

### Portátil (≥ 1024 px, mouse/teclado, proyector)

```text
┌──────────────────────────────────────────────────────────────┐
│ Fourier Lab   [Dibujar] [Foto] [Guardadas]   [Presentación]  │
├───────────────────────────────┬──────────────────────────────┤
│                               │ Preparación│Coef│S_m│Error   │
│   Figura original + S_m       │ ──────────────────────────── │
│   (canvas grande)             │  b_3 ≈ (2/1024) Σ x_k sin(3t_k)│
│                               │  tabla k, t_k, x_k, ...       │
│                               │  gráfico suma acumulada       │
├───────────────────────────────┤                              │
│ m: ●────────── 30  [▶] 1 3 5 10 30                            │
└───────────────────────────────┴──────────────────────────────┘
```

- Figura a la izquierda, panel de operaciones fijo a la derecha.
- Atajos de teclado: `←/→` cambia m, `1 3 5 0` saltos rápidos, `espacio` anima, `F` pantalla completa.
- Modo presentación: Fullscreen API, fuente mínima 18–20 px.

### Celular (< 768 px, dedo, ambas cámaras)

```text
┌─────────────────────┐
│ Fourier Lab    ☰    │
│ [✏️] [📷] [⭐]       │
├─────────────────────┤
│                     │
│   Figura + S_m      │
│   (ancho completo)  │
│                     │
├─────────────────────┤
│ m ●──────── 30  ▶   │  ← barra fija abajo, pulgar
│ 1  3  5  10  30     │
├─────────────────────┤
│ ▲ Operaciones       │  ← hoja inferior que se desliza
└─────────────────────┘
```

- El panel de operaciones es una **hoja inferior (bottom sheet)** con las 4 pestañas; se arrastra hacia arriba para verla completa.
- Deslizador de m y botones con objetivos táctiles de **44 px mínimo**.
- Tablas y fórmulas largas de KaTeX dentro de contenedores con scroll horizontal, nunca desbordan la página.
- En horizontal (landscape) se usa el diseño de dos columnas del portátil.

### Detalles táctiles que hay que cuidar

| Problema en celular | Solución |
| --- | --- |
| Al dibujar, la página hace scroll | `touch-action: none` en el canvas de dibujo |
| "Tirar para recargar" borra el dibujo | `overscroll-behavior: none` en `body` |
| Trazo se corta si el dedo sale del canvas | Pointer Events + `setPointerCapture` |
| Canvas borroso en pantallas retina | Escalar el canvas por `devicePixelRatio` |
| La pantalla se apaga durante la demo | Screen Wake Lock API en modo presentación |
| Dibujo accidental con la palma | Ignorar `pointerType` adicionales mientras hay un trazo activo |

## 3. Cámaras: frontal y trasera

### Dos vías, se implementan ambas

**A. Vista previa en vivo dentro de la app (principal)** con `getUserMedia`:

- Botón **"Cambiar cámara"** que alterna `facingMode: 'environment'` (trasera) y `'user'` (frontal).
- Si el celular tiene varias traseras (gran angular, ultra gran angular, tele), se listan con `enumerateDevices()` y se elige por `deviceId`.
- Permite un extra vistoso: **contorno en vivo** superpuesto al video (Otsu sobre un cuadro reducido a ~160×120, unas 10 veces por segundo). Al tocar "Capturar" se congela ese cuadro y entra al pipeline.

**B. Cámara nativa del sistema (respaldo):**

```html
<input type="file" accept="image/*" capture="environment"> <!-- trasera -->
<input type="file" accept="image/*" capture="user">        <!-- frontal -->
```

Abre la app de cámara del teléfono (mejor enfoque y calidad). En el portátil, `capture` se ignora y aparece el selector de archivos, así que el mismo botón sirve para "subir foto".

### Reglas para que no falle

| Regla | Motivo |
| --- | --- |
| Usar `facingMode: { ideal: ... }`, nunca `exact` | El portátil solo tiene cámara frontal; `exact: 'environment'` lanzaría error. |
| Detener los tracks (`track.stop()`) antes de cambiar de cámara | En muchos Android e iOS no se pueden abrir dos cámaras a la vez. |
| `<video playsinline muted autoplay>` | Sin `playsinline`, iOS abre el video en pantalla completa. |
| Ocultar "Cambiar cámara" si solo hay una | Caso del portátil. |
| Espejar la vista previa de la frontal (CSS `scaleX(-1)`), pero **no** la imagen capturada | El usuario se ve como en un espejo, y la figura calculada queda con la orientación real. |
| Pedir permiso solo al tocar el botón de cámara | Los navegadores bloquean o penalizan permisos pedidos al cargar. |
| Mensaje claro si se niega el permiso | Ofrecer la vía B (cámara nativa / subir foto). |
| Reducir la imagen a ~512 px de lado mayor antes de procesar | Cumple CA-05 (< 1 s) también en celulares de gama media. |
| Respetar la orientación EXIF (`createImageBitmap(file, { imageOrientation: 'from-image' })`) | Las fotos verticales del celular no salen giradas. |

### Módulo propuesto

```ts
// src/camera/camera.ts
listCameras(): Promise<MediaDeviceInfo[]>          // etiquetas visibles tras el primer permiso
start(opts: { facing: 'user' | 'environment'; deviceId?: string }): Promise<MediaStream>
switchCamera(): Promise<MediaStream>               // stop() + start() con la otra cara
captureFrame(video: HTMLVideoElement, maxSide = 512): ImageData  // sin espejo
stop(): void
```

`captureFrame` devuelve `ImageData`, el mismo tipo que recibe `vision/pipeline.ts`. Foto subida, foto nativa y cuadro de video entran por el mismo camino, así la galería de etapas (RF-12) se ve igual en los tres casos.

## 4. Estructura de carpetas (actualizada)

```text
src/
  math/
    fourier.ts        # coeffs(), partial(), errorCurve(); sumas directas, sin FFT
    trace.ts          # log de operaciones por término k
  geometry/
    resample.ts       # longitud de arco, remuestreo, normalización
    heightFn.ts       # modo gráfica f(x)
  vision/
    pipeline.ts       # gris, blur, Otsu, componente mayor, Moore; guarda cada etapa
  camera/
    camera.ts         # getUserMedia, cambio frontal/trasera, captura
    liveContour.ts    # contorno en vivo sobre el video (extra)
  workers/
    vision.worker.ts  # corre pipeline.ts fuera del hilo principal (Comlink)
  state/
    store.ts          # Zustand: figura, coeficientes, m, pestaña, n seleccionado
  ui/
    layout/
      DesktopLayout.tsx   # dos columnas
      MobileLayout.tsx    # figura + barra m + bottom sheet
    DrawCanvas.tsx        # pointer events, touch-action none, DPR
    PhotoInput.tsx        # subir foto + cámara nativa
    CameraView.tsx        # vista previa en vivo, cambiar cámara, capturar
    PartialSumView.tsx    # figura + S_m, deslizador, animación
    OperationsPanel.tsx   # 4 pestañas
    CoefficientTable.tsx  # tabla + copiar TSV
    PresentationMode.tsx  # fullscreen, atajos, wake lock
  data/
    presets.ts
  tests/
    fourier.test.ts
    resample.test.ts
```

La regla del PRD se mantiene: `math/` y `geometry/` no importan nada de `ui/`, y todo lo que el panel muestra sale de `trace.ts`.

## 5. Rendimiento en celular

| Operación | Estrategia | Costo aproximado |
| --- | --- | --- |
| Coeficientes (150 × 1024 × 2 variables) | Sumas directas en `Float64Array`, hilo principal | ~600 mil productos, < 50 ms en celular |
| Mover m | Tabla precalculada de `cos(n t_k)` y `sin(n t_k)`; S_m suma m términos sobre 1024 puntos | < 2 ms por cuadro, holgado para 30–60 fps |
| Animación de m | `requestAnimationFrame`, dibujar directo en canvas (sin re-render de React) | — |
| Foto | Reducir a 512 px y procesar en Web Worker | < 1 s (CA-05) |
| Contorno en vivo | Cuadros de 160×120, ~10 fps | Bajo |

## 6. Entorno de desarrollo y pruebas en el celular

1. `npm create vite@latest fourier-lab -- --template react-ts`
2. Dependencias: `zustand katex uplot comlink` y de desarrollo `tailwindcss vitest vite-plugin-pwa @vitejs/plugin-basic-ssl`.
3. **Probar en el celular por wifi:** `npm run dev -- --host` con `@vitejs/plugin-basic-ssl` activado. Abrir `https://<IP-del-portátil>:5173` en el celular y aceptar el aviso de certificado. Sin HTTPS la cámara **no** se activa.
   - En Windows, permitir el puerto 5173 en el firewall si el celular no carga la página.
4. **Depurar en el celular:**
   - Android: Chrome del PC → `chrome://inspect` con el celular por USB.
   - iPhone: el inspector de Safari necesita un Mac; como alternativa, cargar **eruda** (consola en pantalla) solo en modo desarrollo.
5. **Publicar:** conectar el repo a Vercel o Netlify; cada push da una URL HTTPS. Mostrar un **código QR** de esa URL en la app (modo presentación) para abrirla en cualquier celular del salón.

## 7. Matriz de compatibilidad a probar

| Dispositivo | Navegador | Probar |
| --- | --- | --- |
| Portátil Windows | Chrome / Edge | Dibujo con mouse, foto subida, webcam, modo presentación, atajos |
| Android | Chrome | Dibujo con dedo, cámara trasera y frontal, cambio de cámara, instalar PWA |
| iPhone | Safari | Lo mismo que Android; revisar `playsinline` y permisos de cámara |
| Celular en horizontal | Cualquiera | Diseño de dos columnas, panel legible |
| Sin internet | PWA instalada | La app abre y calcula (plan B el día de la presentación) |

## 8. Ajuste al plan por fases del PRD

Lo responsive se hace desde la fase 2, no al final; arreglarlo después cuesta el doble.

1. **Fase 1, núcleo (2 h):** igual que el PRD. Agregar Vitest.
2. **Fase 2, figura y sumas (2 h):** `DrawCanvas` con pointer events y DPR, store de Zustand, ambos layouts (escritorio y celular) con la barra de m abajo en celular.
3. **Fase 3, operaciones detalladas (2 h):** panel de 4 pestañas; en celular como bottom sheet.
4. **Fase 4, foto y cámaras (1.5 h):** pipeline en worker, `<input capture>` primero (rápido y seguro), luego `CameraView` con cambio frontal/trasera. Contorno en vivo solo si sobra tiempo.
5. **Fase 5, ensayo (1 h):** modo presentación, wake lock, PWA, despliegue en Vercel/Netlify, prueba en la matriz de la sección 7.

## 9. Extra para el prompt de Antigravity

Agregar al final del prompt inicial del PRD:

```text
Stack: Vite + React + TypeScript, Zustand para estado, Tailwind, KaTeX, uPlot, Vitest, vite-plugin-pwa. Sin servidor.

Debe funcionar en portátil y en celular:
- Diseño responsive: en pantallas >= 1024 px, figura a la izquierda y panel de operaciones a la derecha; en celular, figura a ancho completo, barra del deslizador m fija abajo y el panel como hoja inferior deslizable.
- Canvas de dibujo con Pointer Events, setPointerCapture, touch-action: none y escalado por devicePixelRatio.
- Cámara: componente CameraView con getUserMedia, botón para alternar facingMode 'environment' / 'user' (usar ideal, no exact), detener los tracks antes de cambiar, video con playsinline muted, vista previa frontal espejada pero captura sin espejo. Respaldo con <input type="file" accept="image/*" capture="environment"> y otro con capture="user".
- Toda imagen (subida, nativa o cuadro de video) se reduce a 512 px de lado mayor y entra como ImageData a vision/pipeline.ts, que corre en un Web Worker.
- Dev server con --host y @vitejs/plugin-basic-ssl para probar la cámara en el celular por HTTPS.
```

## 10. Estado de la implementación (1 dic 2026)

Construida en la carpeta `fourier-lab/` (ver su README). Fases 1 a 5 hechas. Cambios respecto a este plan:

| Plan | Implementado | Motivo |
| --- | --- | --- |
| Tailwind | CSS propio con variables (tema claro/oscuro) | Menos clases en JSX, mismo resultado responsive |
| uPlot | Gráficos en Canvas 2D propios (`ui/LineChart.tsx`) | Control total del estilo; una dependencia menos |
| Comlink | `postMessage` directo (`vision/client.ts`) | El worker tiene un solo mensaje; no hacía falta |
| CA-04: Gibbs en el cuadrado | Gibbs probado en la **onda cuadrada** (S₄₀ llega a 1.179) | En el contorno de un cuadrado x(t) es continua: no hay salto, solo convergencia lenta en las esquinas. Gibbs aparece donde la función salta |
| 4 pestañas | 5 (se agregó **Tabla** de coeficientes) | RF-10 necesitaba su propio espacio en el celular |
| Código QR en la app | Pendiente | Generar el QR con la URL de Vercel/Netlify cuando se publique |

Verificado: 17 pruebas unitarias y 26 comprobaciones en Chrome real (escritorio, celular vertical y horizontal, dibujo con mouse y dedo, foto en 262 ms, cámara simulada). Lo que no se pudo probar sin un teléfono físico: cambio real entre cámara frontal y trasera, e iPhone/Safari.

## 11. Decisiones abiertas

| Duda | Recomendación |
| --- | --- |
| ¿React o HTML simple? | React: el panel sincronizado con tabla, pestañas y paginación es la pieza principal y se complica sin componentes. |
| ¿Enviar la foto del celular al portátil que proyecta? | Fuera del MVP (necesita algo como PeerJS/WebRTC). Plan simple: abrir la app directamente en el celular, o proyectar el celular. |
| ¿OpenCV.js? | No por ahora (~8 MB). Solo si Otsu + Moore falla con fotos reales. |
| ¿Contorno en vivo sobre el video? | Extra de la fase 4; impresiona en la demo pero no es requisito. |
