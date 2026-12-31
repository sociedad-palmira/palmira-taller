# Palmira · Taller

Herramientas del taller de Palmira Diseño & Mueblería. Página: https://taller.somospalmira.cl/ (la dirección antigua, sociedad-palmira.github.io/palmira-taller, redirige aquí)

- **`/` Menú**: entrada a las herramientas y cuenta del taller. Los QR de las etiquetas (`taller.somospalmira.cl/#proyecto/pieza`, y los antiguos con la dirección de GitHub) pasan solos al optimizador.
- **`/disenador/` Diseñador de cocinas**: espacio, módulos, 3D, despiece, materiales, luz LED y foto. Con «Cortar en el optimizador» el proyecto pasa directo al optimizador.
- **`/optimizador/` Optimizador de cortes**: dimensionado de tableros para la escuadradora (con veta, refilado y sobrantes) a partir del diseñador, del archivo que exporta el plugin de SketchUp o de trabajos ingresados a mano; etiquetas de 60 × 40 mm con QR que muestra el mueble en 3D (Xprinter por Bluetooth o USB); orden de corte, sobrantes, tapacantos y servicios de corte y enchape.
- **Cotizador**: próximamente.

## Datos

Todo usa la misma base de datos (Firebase, proyecto `palmira-taller`) y la misma cuenta del taller: si entras en una página, quedas dentro en todas en ese equipo.

| Colección | Qué guarda |
|---|---|
| `proyectos`, `proyectos_lista` | Proyectos del optimizador (el QR de una etiqueta lee `proyectos/{id}` sin cuenta) |
| `disenos`, `disenos_estado` | Proyectos del diseñador (cada documento va como texto JSON en el campo `j`) |
| `disenos_colores`, `disenos_archivos` | Colores propios del diseñador y la foto de su textura |
| `disenos_errores` | Errores del 3D, para revisarlos |

Los trabajos, sobrantes e inventario del optimizador se guardan además en cada equipo.

## Diseñador

`disenador/index.html` se arma a partir del configurador que se trabaja con Claude: no se edita a mano. `disenador/puente.js` le da la base de datos, la cuenta, el dictado del navegador y las descargas. Lo que necesita a Claude (diseñar con Claude, revisar el dictado con Claude) no aparece en la página. `disenador/tex/` tiene el catálogo de colores de melamina y cubiertas.
