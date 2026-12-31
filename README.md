# Palmira · Taller

Herramientas del taller de Palmira Diseño & Mueblería. Página: https://taller.somospalmira.cl/ (la dirección antigua, sociedad-palmira.github.io/palmira-taller, redirige aquí)

- **`/` Menú**: entrada a las herramientas y cuenta del taller. Los QR de las etiquetas (`taller.somospalmira.cl/#proyecto/pieza`, y los antiguos con la dirección de GitHub) pasan solos al optimizador.
- **`/disenador/` Diseñador de cocinas**: espacio, módulos, 3D, despiece, materiales, luz LED y foto. Con «Cortar en el optimizador» el proyecto pasa directo al optimizador y con «Cotizar», al cotizador (también los proyectos de SketchUp cargados con «Cargar proyecto»).
- **`/optimizador/` Optimizador de cortes**: dimensionado de tableros para la escuadradora (con veta, refilado y sobrantes) a partir del diseñador, del archivo que exporta el plugin de SketchUp o de trabajos ingresados a mano; etiquetas de 60 × 40 mm con QR que muestra el mueble en 3D (Xprinter por Bluetooth o USB); orden de corte, sobrantes, tapacantos y servicios de corte y enchape.
- **`/inventario/` Inventario**: lo que hay en el taller (cantidad y precio), lo reservado por los proyectos aceptados, la lista de compras de los proyectos aceptados que se elijan, las compras (suman al inventario y su precio pasa a la lista de precios) y el registro de movimientos.
- **`/cotizador/` Cotizador**: precio de cada proyecto a partir del diseño. Calcula planchas (con el mismo dimensionado del optimizador), tapacantos, herrajes, zócalo, cubierta y LED; les pone los precios de la lista de precios y suma gastos variables (% de los materiales), maestro y ayudante por días, gastos fijos por día de trabajo, la utilidad según el proyecto (30 % a 45 %) y el IVA. La cotización para el cliente lleva los alzados de cada pared con sus cotas y muestra el valor de los muebles, el de la cubierta (con sus características) y el de la luz LED (ubicación y puntos de luz, que se escriben a mano) por separado, más el total, sin costos ni IVA a la vista, y se imprime o guarda en PDF.

## Datos

Todo usa la misma base de datos (Firebase, proyecto `palmira-taller`) y la misma cuenta del taller: si entras en una página, quedas dentro en todas en ese equipo.

| Colección | Qué guarda |
|---|---|
| `proyectos`, `proyectos_lista` | Proyectos del optimizador (el QR de una etiqueta lee `proyectos/{id}` sin cuenta) |
| `disenos`, `disenos_estado` | Proyectos del diseñador (cada documento va como texto JSON en el campo `j`) |
| `disenos_colores`, `disenos_archivos` | Colores propios del diseñador y la foto de su textura |
| `disenos_errores` | Errores del 3D, para revisarlos |
| `cotizaciones` | Cotizaciones (cliente, líneas con el precio del momento, mano de obra, gastos, utilidad y total). En `cotizaciones/{id}/archivos/proyecto` queda el proyecto que se cotizó |
| `precios` | Lista de precios de materiales y herrajes (con IVA, como en la boleta) |
| `inventario` | Stock del taller: un documento por material, con la misma clave que la lista de precios (`comun/materiales.js`) |
| `movimientos` | Cada cambio del stock: compra, fabricación, devolución o ajuste, con quién y por qué |
| `rollos`, `sobrantes` | Rollos de tapacanto y sobrantes de plancha del optimizador, compartidos entre los equipos; los rollos son el detalle físico del tapacanto del inventario |
| `compras` | Compras ingresadas (proveedor, documento, materiales con cantidad, precio y características) |
| `cotizador/ajustes`, `cotizador/contador` | Costos del taller (gastos fijos, maestro, ayudante, % variables, niveles de utilidad, textos) y el último número de cotización |

Los trabajos manuales del optimizador se guardan solo en cada equipo. Los sobrantes y los rollos de tapacanto, con la cuenta del taller, se comparten (y quedan además como copia en cada equipo); la primera vez que un equipo entra, sube los que tenía guardados solo en él.

## Diseñador

`disenador/index.html` se arma a partir del configurador que se trabaja con Claude: no se edita a mano. `disenador/puente.js` le da la base de datos, la cuenta, el dictado del navegador y las descargas. Lo que necesita a Claude (diseñar con Claude, revisar el dictado con Claude) no aparece en la página. `disenador/tex/` tiene el catálogo de colores de melamina y cubiertas.

## Cotizador

`comun/cantidades.js` saca las cantidades de un proyecto (del diseñador o de SketchUp) y lo usa el cotizador; `comun/logo.svg` es el logo de la cotización. Cada cotización guarda una copia de los precios y costos con que se hizo, así que cambiar la lista o los costos del taller no cambia las cotizaciones ya hechas.

## Más adelante: trabajadores y clientes

Hoy todo es para los socios (cualquier cuenta del taller ve y cambia todo). Para sumar trabajadores con acceso a algunas áreas, y clientes con cuenta propia que diseñen, coticen y pidan dimensionado y enchape solo de sus proyectos, la idea es:

- Guardar en `usuarios/{uid}` el rol de cada cuenta (`socio`, `trabajador`, `cliente`) y cambiar `firestore.rules` para que cada rol vea solo lo suyo.
- Los costos del taller, la lista de precios y el resumen interno de cada cotización quedan solo para socios. Para un cliente, su cotización se arma con precios de venta y muestra solo el total, igual que la cotización que hoy se imprime.
- Los proyectos y cotizaciones de un cliente llevan su `uid` para que solo él los vea.

## Inventario

Una cotización **Aceptada** (con el abono) reserva sus materiales y entra en la lista de compras. Al pasar a **En fabricación** descuenta del inventario lo que lleva; si vuelve a otro estado, lo devuelve, y si cambian sus líneas, al guardar se ajusta la diferencia (`comun/stock.js`). Lo que falta queda en negativo y aparece en la lista de compras. El diseñador muestra, junto a la lista de materiales, qué hay en el taller y qué hay que comprar para ese diseño.

El tapacanto del inventario son los metros totales y los rollos (`rollos`) su detalle: una compra de tapacanto crea rollos con código, al fabricar se descuenta de los rollos abiertos primero, al devolver vuelve al último rollo usado, y lo que se cambia en los rollos desde el optimizador (rollo nuevo, ajuste, descuento al enchapar) cambia el total. Los proyectos que pasan a fabricación en el cotizador ya descuentan su tapacanto, así que en el optimizador «Descontar» es para trabajos que no vienen de una cotización.
