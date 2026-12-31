/* Palmira · stock del taller: movimientos del inventario y lo que necesitan los proyectos.
   Cada material del inventario es un documento inventario/{id} con la misma clave que la lista de precios y las líneas de las
   cotizaciones (PalmiraMateriales.armar). Cada cambio de cantidad queda en movimientos/{id}: compra, fabricación, devolución o ajuste.
   Lo usan el inventario (compras y ajustes), el cotizador (al pasar un proyecto a «En fabricación») y el optimizador. Necesita materiales.js.
   Tapacanto: el inventario lleva los metros totales y los rollos (rollos/{id}, los mismos del optimizador) el detalle físico.
   Cada cambio del total se aplica también a los rollos: al usar se descuenta de los rollos abiertos primero; al comprar se
   crean rollos nuevos; al devolver vuelve al último rollo usado. El optimizador hace lo contrario (sus rollos → total). */
(function (raiz){
'use strict';
const M = () => raiz.PalmiraMateriales;
const r3 = v => Math.round(v * 1000) / 1000, r1 = v => Math.round(v * 10) / 10;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esCanto = x => String((x && x.clave) || '').startsWith('canto|');
/* clave de inventario de un rollo del optimizador («Canto Blanco VESTO», 1,5 mm → canto|blanco vesto|1.5) */
function claveDeRollo(r){
  const MM = M(), color = String(r.nom || '').replace(/^\s*(canto|tapacanto)\s+/i, '').trim(), f = { marca: MM.marcaDeColor(color), color, esp: +r.e || '' };
  return { ...MM.armar('canto', f), tipo: 'canto', f };
}
const numCod = (cod, pre) => { const m = new RegExp('^' + pre + '-(\\d+)$').exec(cod || ''); return m ? +m[1] : 0; };
const siguienteCodigo = (lista, pre) => pre + '-' + String(lista.reduce((mx, x) => Math.max(mx, numCod(x.cod, pre)), 0) + 1).padStart(3, '0');
const ultimoUso = r => Math.max(0, ...(r.hist || []).filter(h => h.tipo === 'uso').map(h => Date.parse(h.f) || 0));
/* aplica a los rollos un cambio de metros de un tapacanto; devuelve [{cod, m}] de los rollos tocados */
function ajustarRollos(ROL, x, ref, cambiados){
  const k = x.clave, mis = ROL.filter(r => claveDeRollo(r).clave === k), ahora = new Date().toISOString(), tocados = [], d = r3(+x.cant);
  const f = x.f && x.f.color ? x.f : (M().inferir({ cat: 'canto', nombre: x.nombre || '' })[1] || {});
  const nuevo = m => { const r = { id: uid(), cod: siguienteCodigo(ROL, 'C'), nom: 'Canto ' + (f.color || ''), e: +f.esp || +x.E || 0, ancho: +x.ancho || (mis[0] && +mis[0].ancho) || 22,
    m: r1(m), mIni: r1(m), ubic: x.ubic || '', creado: ahora, hist: [{ f: ahora, tipo: 'ingreso', m: r1(m) }], origen: ref.nombre || '' }; ROL.push(r); mis.push(r); cambiados.set(r.id, r); tocados.push({ cod: r.cod, m: r.m }); };
  if (d < 0){
    let falta = -d;
    const abierto = r => +r.m < +(r.mIni || r.m) - 0.05;
    const orden = mis.filter(r => +r.m > 0.05).sort((a, b) => (abierto(a) === abierto(b) ? +a.m - +b.m : abierto(a) ? -1 : 1));
    for (const r of orden){
      if (falta <= 0.05) break;
      const t = r1(Math.min(+r.m, falta)); if (!(t > 0)) continue;
      r.m = r1(+r.m - t); falta = r3(falta - t);
      (r.hist = r.hist || []).push({ f: ahora, tipo: 'uso', m: -t, trabajo: ref.nombre || ref.nota || '' }); cambiados.set(r.id, r); tocados.push({ cod: r.cod, m: -t });
    }
  } else if (d > 0){
    const n = Math.max(0, Math.round(+x.rollos || 0)) || (ref.tipo === 'compra' ? 1 : 0);
    if (n) for (let i = 0; i < n; i++) nuevo(d / n);
    else {
      const ult = mis.slice().sort((a, b) => ultimoUso(b) - ultimoUso(a) || (+a.m) - (+b.m))[0];
      if (ult){ ult.m = r1(+ult.m + d); (ult.hist = ult.hist || []).push({ f: ahora, tipo: 'devuelto', m: r1(d), trabajo: ref.nombre || ref.nota || '' }); cambiados.set(ult.id, ult); tocados.push({ cod: ult.cod, m: r1(d) }); }
      else nuevo(d);
    }
  }
  return tocados;
}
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
async function mover(db, items, ref, por, opts = {}){
  const vivos = items.filter(x => x && x.clave && Math.abs(+x.cant) > 1e-9);
  if (!vivos.length) return [];
  const MM = M(), ahora = Date.now(), lote = db.batch(), hechos = [];
  const docs = await Promise.all(vivos.map(x => db.collection('inventario').doc(MM.idDe(x.clave)).get()));
  /* tapacanto: los rollos siguen el cambio (salvo que el cambio venga de los rollos, desde el optimizador) */
  const conRollos = !opts.sinRollos && vivos.some(esCanto), ROL = conRollos ? (await db.collection('rollos').get()).docs.map(d => ({ ...d.data(), id: d.id })) : [], cambiados = new Map();
  vivos.forEach((x, i) => {
    const d = docs[i], antes = d.exists ? +d.data().cant || 0 : 0, despues = r3(antes + +x.cant), viejo = d.exists ? d.data() : {};
    const doc = limpio({ ...viejo, clave: x.clave, tipo: x.tipo || viejo.tipo || null, f: x.f || viejo.f || null, cat: x.cat || viejo.cat || 'otro',
      nombre: x.nombre || viejo.nombre, unidad: x.unidad || viejo.unidad || 'unidad', cant: despues,
      precio: +x.precio > 0 ? Math.round(+x.precio) : (viejo.precio || 0), actualizado: ahora, por: por || '' });
    lote.set(db.collection('inventario').doc(MM.idDe(x.clave)), doc);
    const rollos = conRollos && esCanto(x) ? ajustarRollos(ROL, { ...x, f: x.f || doc.f, nombre: doc.nombre }, ref, cambiados) : [];
    const mov = limpio({ fecha: ahora, tipo: ref.tipo, clave: x.clave, nombre: doc.nombre, unidad: doc.unidad, cant: r3(+x.cant), antes, despues,
      precio: +x.precio > 0 ? Math.round(+x.precio) : null, ref: { id: ref.id || null, numero: ref.numero || null, nombre: ref.nombre || '' }, nota: ref.nota || '', por: por || '',
      ...(rollos.length ? { rollos } : {}), ...(x.rollosCods ? { rollos: x.rollosCods } : {}) });
    lote.set(db.collection('movimientos').doc(), mov);
    hechos.push(mov);
  });
  for (const r of cambiados.values()) lote.set(db.collection('rollos').doc(r.id), limpio(r));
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

raiz.PalmiraStock = { ESTADOS, DESCUENTA, lineasStock, necesidades, mover, diferencia, claveDeRollo, siguienteCodigo };
})(window);
