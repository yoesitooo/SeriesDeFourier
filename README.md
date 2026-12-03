# Series de Fourier: Fourier Lab

Proyecto de Matemáticas Especiales. Fourier Lab es una app web donde se dibuja, fotografía o elige una figura, y se calcula su serie de Fourier mostrando cada operación: los coeficientes aₙ y bₙ término a término, las sumas parciales Sₘ y el error.

| Carpeta / archivo | Contenido |
| --- | --- |
| [`fourier-lab/`](fourier-lab/) | La app (Vite + React + TypeScript). Instrucciones en su [README](fourier-lab/README.md) |
| `Exposicion Fourier Lab.html` | Exposición de 5 minutos para 3 personas (se abre en el navegador; tecla **N** muestra el guion) |
| `Guia de calculos Fourier Lab.html` | Guía de estudio: la operación completa paso a paso, con los números reales del corazón |
| `PRD Fourier Lab, ….md` | Requisitos del producto |
| `Stack Fourier Lab, portatil y celular.md` | Decisiones técnicas: portátil, celular y ambas cámaras |

## Arranque rápido

```bash
cd fourier-lab
npm install
npm run dev          # portátil: http://localhost:5173
npm run dev:phone    # celular en la misma wifi, por HTTPS (necesario para la cámara)
npm test             # pruebas de las cuentas
```
