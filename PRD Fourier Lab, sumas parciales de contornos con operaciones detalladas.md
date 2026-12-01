# PRD: Fourier Lab, sumas parciales de contornos con operaciones detalladas

Nov 30, 2026 · @Jhoe

## 1. Resumen

Fourier Lab es una app web donde el usuario dibuja o fotografía una figura, y la app calcula su serie de Fourier mostrando cada operación intermedia, no solo el resultado. La figura se reconstruye con sumas parciales S\_m que se animan al mover un deslizador de m.

**Problema que resuelve:** el profesor de Matemáticas Especiales pide presentar una figura, su función de altura, los coeficientes y las sumas parciales, y poder justificar el a\_n. Hoy no hay una herramienta que enseñe el cálculo paso a paso a partir de un dibujo.

**Éxito del MVP:**

- Una figura dibujada a mano se convierte en curva y sus coeficientes en menos de 2 segundos.
- Para cualquier n, el usuario puede abrir el cálculo de a\_n o b\_n y ver los valores sustituidos, suma a suma.
- Una presentación de 5 minutos cubre dibujo, coeficientes, sumas parciales y el cálculo detallado de un coeficiente.

## 2. Contexto y requisitos del profesor

La entrega es una presentación de máximo 5 minutos por equipo y vale el 5 % del examen final (que pesa el 30 % de la nota total). Según la transcripción del video, el profesor pide:

- Traer figuras preparadas; dibujar cualquier figura es un extra.
- Mostrar la figura y su función de altura f(x).
- Mostrar la transformada de Fourier y los coeficientes.
- Mover las sumas parciales (índice m) y ver cómo se forma el contorno.
- Los cálculos los hace el computador, pero el equipo debe poder decir cuál es su a\_n y definir los coeficientes.

La versión anterior (prototipo en HTML) ya hace dibujo, foto, ejemplos, tabla de coeficientes y sumas parciales. Este PRD agrega lo que falta: **ver las operaciones detalladas** y **quitar la entrada por función escrita**.

## 3. Alcance

La única forma de crear una figura es **dibujarla, subir una foto o elegir una figura guardada**. No hay caja para escribir f(x).

| Dentro del MVP | Fuera del MVP |
| --- | --- |
| Dibujo libre con mouse o dedo | Escribir funciones o ecuaciones |
| Foto de un objeto sobre fondo liso | Rasgos internos de una cara (ojos, boca) |
| Figuras guardadas (corazón, estrella, casa, etc.) | Varias figuras o curvas a la vez |
| Modo contorno cerrado (x(t), y(t)) | Cuentas y usuarios en servidor |
| Modo gráfica f(x) dibujada de izquierda a derecha | Exportar video o GIF |
| Panel de operaciones detalladas | Epiciclos complejos (posible fase 2) |
| Sumas parciales con deslizador y animación |  |

**Supuesto a confirmar:** entiendo "que no sea con una función" como "la entrada no es una expresión escrita". La app sí calcula la función de altura a partir de lo dibujado.

## 4. Requisitos funcionales

| ID | Requisito | Prioridad |
| --- | --- | --- |
| RF-01 | Lienzo de dibujo con mouse y táctil; el trazo se cierra solo al soltar. | Must |
| RF-02 | Subir o tomar una foto; detectar la silueta del objeto principal con umbral ajustable e inversión. | Must |
| RF-03 | Biblioteca de figuras guardadas, y guardar en el navegador las que el usuario dibuje. | Must |
| RF-04 | Convertir la figura en curva cerrada (x(t), y(t)) con M = 1024 puntos equiespaciados por longitud de arco. | Must |
| RF-05 | Modo gráfica: dibujar de izquierda a derecha una f(x) de un solo valor sobre \[−L, L\]. | Should |
| RF-06 | Calcular a\_0, a\_n y b\_n (para x(t) y y(t), o para f(x)) con n = 1..150. | Must |
| RF-07 | Dibujar la suma parcial S\_m sobre la figura original; deslizador m = 1..150, botón animar, atajos m = 1, 3, 5, 10, 30. | Must |
| RF-08 | Panel de operaciones detalladas (sección 6): elegir un coeficiente y ver su cálculo suma a suma. | Must |
| RF-09 | Mostrar las fórmulas de a\_n y b\_n con las integrales y los límites reales (KaTeX). | Must |
| RF-10 | Tabla de coeficientes hasta n = m; copiar como TSV. | Should |
| RF-11 | Espectro de amplitudes y error cuadrático medio contra m. | Should |
| RF-12 | Etapas del procesamiento de la foto visibles como galería (gris, suavizado, umbral, componente, contorno). | Should |
| RF-13 | Modo presentación: pantalla completa, textos grandes, atajos de teclado para m. | Could |

## 5. Pipeline matemático y operaciones detalladas

Regla de diseño: **no usar FFT en el código principal**. Los coeficientes se calculan con sumas directas, porque así cada término intermedio existe y se puede mostrar. Con M = 1024 y n ≤ 150 son unos 600 mil productos, instantáneo en el navegador.

1. **Captura.** Lista de puntos (px, py) del trazo o del contorno de la foto. Se guarda cruda, sin modificar.
2. **Cierre y longitud de arco.** Se une el último punto con el primero. Longitud acumulada s\_i = suma de las distancias entre puntos consecutivos; total S.
3. **Remuestreo.** M puntos en s\_k = S·(k + 0.5)/M, con k = 0..M−1, por interpolación lineal entre los dos puntos vecinos.
4. **Normalización.** Centrar en el origen y dividir por la mitad del lado mayor del rectángulo envolvente, para que la figura quepa en \[−1, 1\]. El eje y se invierte (hacia arriba).
5. **Parámetro.** t\_k = −π + 2π(k + 0.5)/M. Así x\_k = x(t\_k) y y\_k = y(t\_k).
6. **Coeficientes** (regla del punto medio, que es la integral numérica):

```latex
a_n = \frac{1}{\pi}\int_{-\pi}^{\pi} x(t)\cos(nt)\,dt \approx \frac{2}{M}\sum_{k=0}^{M-1} x_k \cos(n t_k)
```

```latex
b_n = \frac{1}{\pi}\int_{-\pi}^{\pi} x(t)\sin(nt)\,dt \approx \frac{2}{M}\sum_{k=0}^{M-1} x_k \sin(n t_k)
```

Lo mismo para y(t). El término constante es a\_0/2, el promedio de la función.

7. **Suma parcial.**

```latex
S_m(t) = \frac{a_0}{2} + \sum_{n=1}^{m}\big[a_n\cos(nt) + b_n\sin(nt)\big]
```

La figura aproximada es la curva (S\_m^x(t), S\_m^y(t)). 8. **Error.** ECM(m) = raíz del promedio de (x\_k − S\_m^x(t\_k))² + (y\_k − S\_m^y(t\_k))². 9. **Modo gráfica f(x).** El trazo se ordena por x, se promedian los y repetidos y se interpola en M puntos de \[−L, L\]. Se usa x = L·t/π y los coeficientes quedan en la forma con nπx/L.

**Qué debe poder verse del cálculo de un coeficiente** (por ejemplo b\_3 de x(t)):

| Elemento | Ejemplo con n = 3 |
| --- | --- |
| Fórmula general | b\_n = (1/π)∫ x(t) sin(nt) dt |
| Versión discreta con n sustituido | b\_3 ≈ (2/1024) Σ x\_k sin(3 t\_k) |
| Primeros y últimos términos | k = 0: t\_0 = −3.1385, x\_0 (de la figura), sin(3 t\_0) = −0.0092, producto x\_0·sin(3 t\_0); igual para k = 1, 2, 3 y 1021..1023 |
| Suma acumulada | gráfico del acumulado de los 1024 productos |
| Resultado | b\_3 = valor con 6 decimales |
| Comprobación | contribución b\_3 sin(3t) dibujada sobre x(t) |

## 6. Panel de operaciones detalladas (UX)

Es la pieza nueva del producto. Un panel lateral con cuatro pestañas, siempre sincronizado con la figura y con m:

1. **Preparación:** galería de etapas (foto original, gris, suavizado, umbral de Otsu, componente más grande, contorno) o, si es dibujo, puntos crudos, remuestreo y normalización. Cada etapa muestra sus parámetros (umbral, M, factor de escala).
2. **Coeficiente:** selector de tipo (a\_0, a\_n, b\_n), de variable (x o y) y de n. Muestra la fórmula con n sustituido, una tabla paginada de k, t\_k, x\_k, cos(n t\_k) y producto, y la suma acumulada como gráfico. Los botones "primeros 10" y "todos" controlan cuántas filas se ven.
3. **Suma parcial:** S\_m escrita con sus términos, por ejemplo S\_3(t) = a\_0/2 + a\_1 cos t + b\_1 sin t + ... , y cada término dibujado por separado más su suma.
4. **Error y espectro:** ECM(m), amplitud sqrt(a\_n² + b\_n²) por n y el mínimo m necesario para bajar de un error elegido.

**Comportamiento:** al hacer clic en una fila de la tabla de coeficientes se abre esa n en la pestaña 2. Los valores usan 6 decimales y notación científica por debajo de 1e-3. Un botón "Copiar cálculo" entrega el detalle en texto para pegarlo en el informe.

## 7. Arquitectura técnica sugerida

App 100 % en el navegador, sin servidor. Stack: **Vite + TypeScript**, Canvas 2D para dibujar, **KaTeX** para las fórmulas, y la UI en React o en HTML simple (a elección del equipo). La detección de bordes se hace a mano (Otsu + Moore) para poder mostrar cada etapa; OpenCV.js solo si hace falta más robustez.

```text
src/
  math/
    fourier.ts      # coeffs(), partial(), errorCurve(); sumas directas, sin FFT
    trace.ts        # log de operaciones: devuelve cada término k, t_k, g_k, cos, producto
  geometry/
    resample.ts     # longitud de arco, remuestreo, normalización
    heightFn.ts     # modo gráfica f(x): ordenar, promediar, interpolar
  vision/
    pipeline.ts     # gris, blur, Otsu, componente mayor, Moore; guarda cada etapa
  ui/
    DrawCanvas.ts   # dibujo con pointer events
    PhotoInput.ts   # subir foto, umbral, invertir
    OperationsPanel.ts  # las 4 pestañas de la sección 6
    PartialSumView.ts   # figura original + S_m, deslizador, animación
  data/
    presets.ts      # figuras guardadas (puntos)
  tests/
    fourier.test.ts # compara contra coeficientes exactos
```

Separar `math/` de `ui/` es la regla clave: toda operación mostrada en pantalla viene de `trace.ts`, así lo que se ve es exactamente lo que se calculó.

## 8. Requisitos no funcionales y criterios de aceptación

**No funcionales:** corre en Chrome y en el celular sin instalar nada; recalcular coeficientes tras un dibujo tarda menos de 2 s; mover m actualiza la figura a 30 fps o más; los textos son legibles proyectados (mínimo 16 px).

| ID | Criterio de aceptación | Cómo se prueba |
| --- | --- | --- |
| CA-01 | Para x(t) = 16 sin³ t, b\_1 = 12 y b\_3 = −4 con error menor que 1e-3 (antes de normalizar). | Prueba automática |
| CA-02 | Para f(x) = x en \[−π, π\], b\_n = 2(−1)^(n+1)/n con error menor que 1e-3 hasta n = 100. | Prueba automática |
| CA-03 | El detalle de un coeficiente suma los 1024 productos y coincide con el valor de la tabla a 1e-9. | Prueba automática |
| CA-04 | En un cuadrado, S\_40 muestra el rebote de Gibbs cerca de las esquinas. | Visual |
| CA-05 | Una foto de un termo sobre fondo claro produce una curva cerrada en menos de 1 s. | Manual |
| CA-06 | Un trazo de menos de 8 puntos se ignora sin errores. | Manual |
| CA-07 | Demo de 5 minutos: dibujar, ver S\_m, abrir el cálculo de un a\_n y explicar su fórmula. | Ensayo con cronómetro |

## 9. Riesgos y decisiones abiertas

| Riesgo o duda | Impacto | Mitigación |
| --- | --- | --- |
| Foto con fondo desordenado: el contorno sale mal | Alto | Umbral manual, invertir, y un recorte de la zona de interés antes de procesar |
| Una cara tiene bordes internos; la curva cerrada solo toma el contorno exterior | Medio | Dejarlo claro en la UI; fase 2 con puntos faciales |
| Los puntos de la foto salen en escalera (píxeles) | Bajo | Suavizar con media móvil de 3 puntos antes del remuestreo |
| Esquinas agudas: Gibbs y convergencia lenta | Bajo | Mostrarlo como parte de la explicación |
| ¿El profesor espera una sola f(x) para cada figura? | Alto | Preguntar el lunes; el modo gráfica (RF-05) cubre ese caso |
| ¿Se pide la forma compleja c\_n = (a\_n − i b\_n)/2 o la real a\_n, b\_n? | Medio | Mostrar ambas en la tabla; la real es la que pide el profesor |

## 10. Plan por fases y prompt para Antigravity

La presentación es el martes, así que el orden prioriza lo que se ve en los 5 minutos.

1. **Fase 1, núcleo (2 h):** `math/` y `geometry/` con las pruebas CA-01 a CA-03. Sin interfaz.
2. **Fase 2, figura y sumas (2 h):** dibujo, figuras guardadas, S\_m con deslizador y animación (RF-01, 03, 04, 06, 07).
3. **Fase 3, operaciones detalladas (2 h):** el panel de la sección 6 y las fórmulas con KaTeX (RF-08, 09, 10).
4. **Fase 4, foto (1 h):** pipeline de visión con galería de etapas (RF-02, 12).
5. **Fase 5, ensayo (1 h):** modo presentación, cronómetro de 5 minutos y tres figuras listas.

**Prompt inicial para pegar en Antigravity:**

```text
Construye "Fourier Lab", una app web (Vite + TypeScript, sin servidor) que recibe una figura dibujada a mano, una foto o una figura guardada, y calcula su serie de Fourier mostrando cada operación.

Reglas:
- No hay entrada de funciones escritas. Solo dibujo, foto o figuras guardadas.
- La figura se convierte en una curva cerrada de M=1024 puntos equiespaciados por longitud de arco, normalizada a [-1,1]. Parámetro t_k = -pi + 2*pi*(k+0.5)/M.
- Coeficientes con sumas directas, NO con FFT: a_n = (2/M) * sum(x_k*cos(n*t_k)), b_n = (2/M) * sum(x_k*sin(n*t_k)), para x(t) y y(t), n=1..150.
- Suma parcial S_m(t) = a0/2 + sum_{n=1..m}(a_n cos nt + b_n sin nt); dibuja la curva (S_m^x, S_m^y) sobre la figura original, con deslizador m=1..150 y animación.
- Panel de operaciones detalladas: elegir a_n o b_n, variable (x o y) y n; mostrar la fórmula con n sustituido (KaTeX), tabla paginada de k, t_k, x_k, cos(n t_k), producto, y la suma acumulada como gráfico.
- Toda operación mostrada en pantalla debe venir de math/trace.ts, el mismo código que calcula los coeficientes.
- Foto: gris, desenfoque 3x3, umbral de Otsu con ajuste manual e inversión, componente conexa mayor, contorno con Moore; mostrar cada etapa.
- Pruebas: x(t)=16 sin^3 t da b1=12 y b3=-4; f(x)=x en [-pi,pi] da b_n = 2(-1)^(n+1)/n.

Empieza por la Fase 1 (math/ y geometry/ con pruebas) y espera mi revisión antes de hacer la interfaz.
```
