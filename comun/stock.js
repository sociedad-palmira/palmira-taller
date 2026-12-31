/* Palmira · stock del taller: movimientos del inventario y lo que necesitan los proyectos.
   Cada material del inventario es un documento inventario/{id} con la misma clave que la lista de precios y las líneas de las
   cotizaciones (PalmiraMateriales.armar). Cada cambio de cantidad queda en movimientos/{id}: compra, fabricación, devolución o ajuste.
   Lo usan el inventario (compras y ajustes) y el cotizador (al pasar un proyecto a «En fabricación»). Necesita materiales.js. */
(function (raiz){
'use strict';
const M = () => raiz.PalmiraMateriales;
const r3 = v => Math.round(v * 1000) / 1000;
const limpio = o => JSON.parse(JSON.stringify(o));

/* estados de una cotización: aceptada = reserva sus materiales; en fabricación y terminada = ya los descontó del inventario */
const ESTADOS = { borrador: 'Borrador', enviada: 'Enviada', aceptada: 'Aceptada', fabricacion: 'En fabricación', terminada: 'Terminada', rechazada: 'Rechazada' };
const DESCUENTA = new Set(['fabricacion', 'terminada']);

/* líneas de una cotización que mueven stock: incluidas, con material de la lista (no las escritas a mano) */
const lineasStock = c => (c.lineas || []).filter(l => !l.excluir && !l.manual && l.clave && +l.cant > 0);

/* lo que necesitan unas cotizaciones, sumado por material */
function necesidades(cots){
  const m = new Map();
  for (const c of cots) for (const l of lineasStock(c)){
    if (!m.has(l.clave)) m.set(l.clave, { clave: l.clave, tipo: l.tipo || null, f: l.f || null, cat: l.cat, nombre: l.nombre, unidad: l.unidad, cant: 0, proyectos: [] });
    const o = m.get(l.clave); o.cant = r3(o.cant + +l.cant); o.proyectos.push({ id: c.id, numero: c.numero || null, nombre: (c.proyecto && c.proyecto.nombre) || '', cliente: (c.cliente && c.cliente.nombre) || '', cant: +l.cant });
  }
  return m;
}

/* aplica cambios de cantidad al inventario y deja cada uno en movimientos.
   items: [{ clave, tipo, f, cat, nombre, unidad, cant (con signo), precio? }]; ref: { tipo, id, numero, nombre, nota } */
async function mover(db, items, ref, por){
  const vivos = items.filter(x => x && x.clave && Math.abs(+x.cant) > 1e-9);
  if (!vivos.length) return [];
  const MM = M(), ahora = Date.now(), lote = db.batch(), hechos = [];
  const docs = await Promise.all(vivos.map(x => db.collection('inventario').doc(MM.idDe(x.clave)).get()));
  vivos.forEach((x, i) => {
    const d = docs[i], antes = d.exists ? +d.data().cant || 0 : 0, despues = r3(antes + +x.cant), viejo = d.exists ? d.data() : {};
    const doc = limpio({ ...viejo, clave: x.clave, tipo: x.tipo || viejo.tipo || null, f: x.f || viejo.f || null, cat: x.cat || viejo.cat || 'otro',
      nombre: x.nombre || viejo.nombre, unidad: x.unidad || viejo.unidad || 'unidad', cant: despues,
      precio: +x.precio > 0 ? Math.round(+x.precio) : (viejo.precio || 0), actualizado: ahora, por: por || '' });
    lote.set(db.collection('inventario').doc(MM.idDe(x.clave)), doc);
    const mov = limpio({ fecha: ahora, tipo: ref.tipo, clave: x.clave, nombre: doc.nombre, unidad: doc.unidad, cant: r3(+x.cant), antes, despues,
      precio: +x.precio > 0 ? Math.round(+x.precio) : null, ref: { id: ref.id || null, numero: ref.numero || null, nombre: ref.nombre || '' }, nota: ref.nota || '', por: por || '' });
    lote.set(db.collection('movimientos').doc(), mov);
    hechos.push(mov);
  });
  await lote.commit();
  return hechos;
}

/* cuánto tiene que cambiar el inventario para que una cotización quede al día con su estado:
   en fabricación o terminada descuenta sus líneas; en cualquier otro estado devuelve lo que había descontado.
   c.inventario.lineas guarda lo descontado hasta ahora. */
function diferencia(c){
  const objetivo = DESCUENTA.has(c.estado) ? necesidades([c]) : new Map();
  const hecho = new Map(((c.inventario && c.inventario.lineas) || []).map(l => [l.clave, l]));
  const out = [];
  for (const [k, o] of objetivo){ const d = r3(o.cant - (hecho.has(k) ? +hecho.get(k).cant : 0)); if (Math.abs(d) > 1e-9) out.push({ ...o, cant: -d }); }
  for (const [k, l] of hecho) if (!objetivo.has(k) && +l.cant) out.push({ clave: k, tipo: l.tipo || null, f: l.f || null, cat: l.cat, nombre: l.nombre, unidad: l.unidad, cant: +l.cant });
  return { cambios: out, lineas: [...objetivo.values()].map(o => ({ clave: o.clave, tipo: o.tipo, f: o.f, cat: o.cat, nombre: o.nombre, unidad: o.unidad, cant: o.cant })) };
}

raiz.PalmiraStock = { ESTADOS, DESCUENTA, lineasStock, necesidades, mover, diferencia };
})(window);
