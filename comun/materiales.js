/* Palmira · materiales: tipos de material, claves de precio e inventario, catálogos de color y el formulario para elegirlos.
   Lo comparten el cotizador (lista de precios y líneas), el inventario (stock y compras) y el diseñador (qué hay en el taller).
   Cada material tiene una clave única (armar) que es la misma en la lista de precios, en el inventario y en las cotizaciones. */
(function (raiz){
'use strict';
const sinAcentos = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, d = 1) => (+v || 0).toLocaleString('es-CL', { maximumFractionDigits: d });
const copia = o => JSON.parse(JSON.stringify(o));
/* números escritos a la chilena: 1.234.567 o 2,5 (también acepta 2.5) */
const num = v => { let s = String(v == null ? '' : v).trim().replace(/[$\s%]/g, ''); if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s); return isFinite(n) ? n : 0; };
const Q = () => raiz.PalmiraCantidades || { marcaDe: () => '' };

const norm = s => sinAcentos(s).toLowerCase().replace(/\s+/g, ' ').trim();
const claveDe = (cat, nombre, E) => [cat, norm(nombre), E != null && E !== '' ? String(+E) : ''].join('|');
const idDe = clave => { let h = 2166136261; for (const ch of clave){ h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return norm(clave).replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-|-$/g, '') + '-' + (h >>> 0).toString(36); };

/* colores del diseñador: catálogo de melaminas y cubiertas, y los colores propios que subieron los socios */
const CATALOGO = { mel: [], cub: [], marcas: [], idx: new Map() };
const CUB_TIPOS = { cuarzo: ['Cuarzo', 20], granito: ['Granito', 20], sinterizada: ['Piedra sinterizada', 12], marmol: ['Mármol', 20], caliza: ['Caliza', 20] };
async function cargarCatalogos(DB){
  const mel = [], cub = [];
  try { const j = await (await fetch('../disenador/tex/catalogo.json')).json(); for (const [c, m] of j.colores) mel.push({ n: c + ' ' + m, c, m }); } catch(e){ console.error(e); }
  try { const j = await (await fetch('../disenador/tex/cubiertas/catalogo.json')).json(); for (const [c, m, mt, , , n] of j.colores) cub.push({ n: n || c + ' ' + m, c, m, mt }); } catch(e){ console.error(e); }
  try {
    const q = await DB.collection('disenos_colores').get();
    for (const d of q.docs){
      let x = d.data(); if (typeof x.j === 'string'){ try { x = { ...JSON.parse(x.j), ...x }; } catch(_){} }
      if (!x || typeof x.n !== 'string' || !x.n.trim()) continue;
      const o = { n: x.n.trim(), c: String(x.c || x.n).trim(), m: String(x.m || '').trim(), mt: x.mat || null, propio: true };
      const L = x.t === 'cub' ? cub : mel, i = L.findIndex(c => norm(c.n) === norm(o.n)); if (i >= 0) L[i] = { ...L[i], ...o }; else L.push(o);
    }
  } catch(e){ console.error(e); }
  for (const [mt, [t, esp]] of Object.entries(CUB_TIPOS)) for (const col of ['blanco', 'negro', 'beige']){
    const cc = mt === 'sinterizada' ? { blanco: 'blanca', negro: 'negra', beige: 'beige' }[col] : col;
    cub.push({ n: `${t} ${cc}`, c: `${t} ${cc}`, m: '__g', mt, gen: true });
  }
  CATALOGO.mel = mel; CATALOGO.cub = cub;
  CATALOGO.marcas = [...new Set(mel.map(c => c.m).filter(Boolean))].sort((a, b) => b.length - a.length);
  CATALOGO.idx = new Map(mel.map(c => [norm(c.n), c]));
}
/* marca de un color de melamina: la del catálogo; si no está, la marca conocida con que termina el nombre */
function marcaDeColor(n){
  const c = CATALOGO.idx.get(norm(n)); if (c && c.m) return c.m;
  const k = norm(n), b = CATALOGO.marcas.find(m => k.endsWith(' ' + norm(m)));
  return b || Q().marcaDe(n);
}
const espCub = c => c && c.mt && CUB_TIPOS[c.mt] ? CUB_TIPOS[c.mt][1] : 20;

/* tipos de precio: cada uno arma la clave con que el cotizador lo busca, igual que como lo nombra el diseñador */
const TIPOS = [['melamina', 'Melamina'], ['canto', 'Tapacanto'], ['corredera', 'Correderas'], ['herraje', 'Bisagras, patas y tiradores'], ['gola', 'Perfil gola'],
  ['zocalo', 'Zócalo'], ['cubierta', 'Cubierta'], ['respaldo', 'Respaldo completo'], ['regrueso', 'Regrueso de cubierta'], ['led', 'Luz LED'], ['otro', 'Otro']];
const TIPOS_ALTA = TIPOS.filter(t => t[0] !== 'regrueso');   // el regrueso ya va en el metro lineal de cubierta
const CUBS = ['cubierta', 'respaldo', 'regrueso'];
const ESP_MEL = [15, 18], ESP_CANTO = [0.45, 1, 1.5, 2], LARGOS_CORR = [25, 30, 35, 40, 45, 50, 55, 60];
const HERR_FIJOS = [['Bisagra cazoleta 35 mm', 'unidad', 'Bisagra cazoleta 35 mm'], ['Bisagra cazoleta 35 mm 165° (macro apertura)', 'unidad', 'Bisagra 165° (macro apertura)'],
  ['Pata regulable 10.0 cm', 'juego de 4', 'Patas regulables 10 cm'], ['Pata regulable 15.0 cm', 'juego de 4', 'Patas regulables 15 cm'], ['Tirador de asa 14 cm', 'unidad', 'Tirador de asa 14 cm']];
const GOLAS = [['Perfil gola de aluminio C', 'Perfil C'], ['Perfil gola de aluminio L', 'Perfil L'], ['Perfil gola módulo alto', 'Perfil para módulo alto'], ['Manilla gola para aéreo', 'Manilla gola para aéreo']];
const LEDS = [['rollo 10 m', 'Tira LED, rollo de 10 m', 'rollo'], ['rollo 5 m', 'Tira LED, rollo de 5 m', 'rollo'], ['perfil', 'Perfil de aluminio para LED (2 m)', 'perfil'],
  ['fuente', 'Fuente de poder 100 W', 'unidad'], ['sensor', 'Sensor de encendido', 'unidad']];
const mm = v => `${fmt(v, 2)} mm`;
function armar(tipo, f){
  f = f || {};
  switch (tipo){
    case 'melamina': return f.color
      ? { cat: 'tablero', clave: claveDe('tablero', f.color, f.E), nombre: `Melamina ${f.color} ${mm(f.E)}`, unidad: 'plancha', E: +f.E || null }
      : { cat: 'tablero', clave: claveDe('tablero-marca', f.marca, f.E), nombre: `Melamina ${f.marca} ${mm(f.E)}, todos los colores`, unidad: 'plancha', E: +f.E || null };
    case 'canto': {
      const es = f.esp !== '' && f.esp != null && +f.esp > 0 ? +f.esp : null, et = es ? ' ' + mm(es) : '';
      if (f.marca === '*') return { cat: 'canto', clave: claveDe('canto', '*', es), nombre: `Tapacanto${et}, cualquier color`, unidad: 'metro', E: es };
      if (!f.color) return { cat: 'canto', clave: claveDe('canto-marca', f.marca, es), nombre: `Tapacanto ${f.marca}${et}, todos los colores`, unidad: 'metro', E: es };
      return { cat: 'canto', clave: claveDe('canto', f.color, es), nombre: `Tapacanto ${f.color}${et}`, unidad: 'metro', E: es };
    }
    case 'corredera': { const n = `Corredera ${f.tipo === 'oculta' ? 'oculta' : 'telescópica'} ${+f.largo || 50} cm`; return { cat: 'herraje', clave: claveDe('herraje', n), nombre: n, unidad: 'par' }; }
    case 'herraje': { const h = HERR_FIJOS.find(x => x[0] === f.item) || HERR_FIJOS[0]; return { cat: 'herraje', clave: claveDe('herraje', h[0]), nombre: h[2], unidad: h[1] }; }
    case 'gola': { const n = `${f.perfil || GOLAS[0][0]} ${f.color || 'negro'}`; return { cat: 'herraje', clave: claveDe('herraje', n), nombre: n, unidad: 'barra de 320 cm' }; }
    case 'zocalo': { const n = `Zócalo PVC ${f.color || 'aluminio'} 10 mm`; return { cat: 'zocalo', clave: claveDe('zocalo', n), nombre: n, unidad: 'tira de 200 cm' }; }
    case 'cubierta': case 'respaldo': case 'regrueso': {
      const mat = +f.E > 0 ? `${f.color} ${fmt(f.E, 0)} mm` : String(f.color || ''), E = +f.E || null;
      if (tipo === 'cubierta') return { cat: 'cubierta', clave: claveDe('cubierta', mat), nombre: `Cubierta ${mat}`, unidad: 'metro lineal', E };
      if (tipo === 'respaldo'){ const cl = f.clase === 'bajo' ? 'bajo' : 'completo';
        return { cat: 'cubierta', clave: claveDe('cubierta', `respaldo ${cl} ${mat}`), nombre: `Respaldo ${cl} ${mat}`, unidad: 'metro lineal', E }; }
      return { cat: 'cubierta', clave: claveDe('cubierta', 'regrueso ' + mat), nombre: `Regrueso ${mat}`, unidad: 'metro', E };
    }
    case 'led': { const x = LEDS.find(v => v[0] === f.item) || LEDS[0]; return { cat: 'led', clave: claveDe('led', x[0]), nombre: x[1], unidad: x[2] }; }
    default: return { cat: 'otro', clave: claveDe('herraje', f.nombre), nombre: String(f.nombre || '').trim(), unidad: String(f.unidad || 'unidad').trim() || 'unidad' };
  }
}
/* tipo y datos de un precio guardado sin ellos (precios antiguos), o de un ítem del proyecto */
function inferir(d){
  const n = String(d.nombre || '').trim(), cat = d.cat, k = String(d.clave || ''); let m;
  if (k.startsWith('tablero-marca|') && (m = n.match(/^(?:Melamina )?(.+?) (\d+(?:[.,]\d+)?) mm/))) return ['melamina', { marca: m[1], color: '', E: num(m[2]) }];
  if (cat === 'tablero' && (m = n.replace(/^Melamina /, '').match(/^(.+) (\d+(?:[.,]\d+)?) mm$/))) return ['melamina', { marca: marcaDeColor(m[1]), color: m[1], E: num(m[2]) }];
  if (cat === 'canto'){
    if (n === '*' || /cualquier/i.test(n)) return ['canto', { marca: '*', color: '', esp: d.E || '' }];
    const c = n.replace(/^(Canto|Tapacanto)\s+/i, '').replace(/ \d+(?:[.,]\d+)? mm$/, '');
    return ['canto', { marca: marcaDeColor(c), color: c, esp: d.E || '' }];
  }
  if ((m = n.match(/^Corredera (oculta|telescópica) (\d+(?:[.,]\d+)?) cm$/))) return ['corredera', { tipo: m[1] === 'oculta' ? 'oculta' : 'telescopica', largo: num(m[2]) }];
  { const h = HERR_FIJOS.find(x => x[0] === n || x[2] === n); if (h) return ['herraje', { item: h[0] }]; }
  if ((m = n.match(/^(Perfil gola de aluminio C|Perfil gola de aluminio L|Perfil gola módulo alto|Manilla gola para aéreo) (natural|negro)$/))) return ['gola', { perfil: m[1], color: m[2] }];
  if ((m = n.match(/^Zócalo PVC (aluminio|negro) 10 mm$/))) return ['zocalo', { color: m[1] }];
  if (cat === 'cubierta'){
    const rs = n.match(/^Respaldo (bajo|completo) /i), rg = /^Regrueso /i.test(n), r = n.replace(/^(Cubierta|Regrueso|Respaldo (bajo|completo)) /i, '');
    m = r.match(/^(.+) (\d+(?:[.,]\d+)?) mm$/); const f = m ? { color: m[1], E: num(m[2]) } : { color: r, E: '' };
    return rs ? ['respaldo', { ...f, clase: rs[1].toLowerCase() }] : [rg ? 'regrueso' : 'cubierta', f];
  }
  if (cat === 'led'){ const x = LEDS.find(v => k === claveDe('led', v[0])); if (x) return ['led', { item: x[0] }]; }
  return ['otro', { nombre: n, unidad: d.unidad || 'unidad' }];
}
/* precio de una línea: el suyo exacto y, si no hay, el de la marca o el general */
function candidatas(l){
  const f = l.f || {}, out = [[l.clave, '']];
  if (l.tipo === 'melamina' && f.color){ const mc = f.marca || marcaDeColor(f.color); if (mc) out.push([armar('melamina', { marca: mc, color: '', E: f.E }).clave, `${mc}, todos los colores`]); }
  if (l.tipo === 'canto' && f.color){
    const mc = f.marca || marcaDeColor(f.color);
    if (mc) out.push([armar('canto', { marca: mc, color: '', esp: f.esp }).clave, `tapacanto ${mc}, todos los colores`]);
    out.push([armar('canto', { marca: '*', esp: f.esp }).clave, 'tapacanto de cualquier color'], [claveDe('canto', 'Canto ' + f.color), ''], [claveDe('canto', '*'), 'tapacanto de cualquier color']);
  }
  return out;
}
const tipoDe = p => p.tipo && TIPOS.some(x => x[0] === p.tipo) ? p.tipo : inferir(p)[0];

/* ---------- líneas de materiales de un proyecto (cantidades de PalmiraCantidades.calcular) ---------- */
function lineasDe(c, precioDe){
  const L = [], add = (tipo, f, o) => { const a = armar(tipo, f); L.push({ id: 'l' + L.length, excluir: false, manual: false, precio: 0, tipo, f: copia(f), cat: a.cat, clave: a.clave, nombre: a.nombre, unidad: a.unidad, ...o }); };
  for (const t of c.tableros) add('melamina', { marca: marcaDeColor(t.mat), color: t.mat, E: t.E }, { mat: t.mat, E: t.E, cant: t.planchas,
    detalle: `${t.piezas} piezas, ${fmt(t.m2, 2)} m², ${t.uso} % de aprovechamiento (plancha de ${fmt(t.tablero[0], 0)} × ${fmt(t.tablero[1], 0)})${t.noCaben ? ` · ${t.noCaben} piezas no caben en la plancha` : ''}` });
  for (const k of c.cantos){ const col = String(k.nombre).replace(/^Canto\s+/i, ''); add('canto', { marca: marcaDeColor(col), color: col, esp: k.esp || '' }, { cant: Math.ceil(k.m), detalle: `${fmt(k.m)} m con 5 cm extra por lado` }); }
  for (const h of c.herrajes){ const [t, f] = inferir({ cat: 'herraje', nombre: h.nombre }); add(t, f, { ...(t === 'herraje' ? {} : { nombre: h.nombre }), cant: h.cant, unidad: h.unidad, detalle: h.detalle }); }
  if (c.zocalo){ const [t, f] = inferir({ cat: 'zocalo', nombre: c.zocalo.nombre }); add(t, f, { nombre: c.zocalo.nombre, cant: c.zocalo.cant, unidad: c.zocalo.unidad, detalle: `${fmt(c.zocalo.m, 2)} m` }); }
  for (const cu of c.cubiertas){
    const m = String(cu.mat).match(/^(.+) (\d+(?:[.,]\d+)?) mm$/), f = m ? { color: m[1], E: num(m[2]) } : { color: cu.mat, E: '' };
    const ms = v => fmt(v / 1000, 2);
    /* el metro lineal de cubierta incluye respaldo bajo y regrueso; el respaldo completo va aparte, por metro lineal */
    const inc = [cu.respMl > 0 ? 'respaldo bajo' : '', cu.regrueso > 0 ? 'regrueso' : ''].filter(Boolean);
    if (cu.ml > 0) add('cubierta', f, { cant: cu.ml, detalle: `${cu.tramos.map(ms).join(' + ')} m, medidos por el lado de la pared${inc.length ? '; incluye ' + inc.join(' y ') : ''} (marmolería)` });
    if (cu.respCompMl > 0) add('respaldo', { ...f, clase: 'completo' }, { cant: cu.respCompMl, detalle: 'Entre los muebles bajos y los aéreos' });
  }
  if (c.led){
    const l = c.led, tono = l.tono ? ` ${fmt(l.tono, 0)} K` : '';
    if (l.rollos10) add('led', { item: 'rollo 10 m' }, { nombre: `Tira LED${tono}, rollo de 10 m`, cant: l.rollos10, detalle: `${fmt(l.metros)} m de tira en total` });
    if (l.rollos5) add('led', { item: 'rollo 5 m' }, { nombre: `Tira LED${tono}, rollo de 5 m`, cant: l.rollos5, detalle: '' });
    if (l.perfiles) add('led', { item: 'perfil' }, { cant: l.perfiles, detalle: '' });
    if (l.fuentes) add('led', { item: 'fuente' }, { cant: l.fuentes, detalle: '' });
    if (l.sensores) add('led', { item: 'sensor' }, { cant: l.sensores, detalle: '' });
  }
  for (const l of L){ if (l.cat === 'otro') l.cat = 'herraje'; const p = precioDe ? precioDe(l) : null; if (p) l.precio = p.precio; }
  return L;
}

/* ---------- formulario para elegir un material (prefijo P en los id: np = lista de precios, ni = inventario, nc = compras) ---------- */
const OPC = (vals, sel) => vals.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(t)}</option>`).join('');
const selec = (id, opts, sel) => `<select class="in" id="${id}">${OPC(opts, sel)}</select>`;
/* o.soloColor: sin «todos los colores» ni «cualquier marca» (el inventario y las compras son de un color concreto) */
function camposHTML(t, f, P = 'np', o = {}){
  if (t === 'melamina' || t === 'canto' || CUBS.includes(t)){
    const cub = CUBS.includes(t), L = cub ? CATALOGO.cub : CATALOGO.mel;
    const ms = [...new Set(L.filter(c => c.m && c.m !== '__g').map(c => c.m))].sort((a, b) => a.localeCompare(b, 'es'));
    const hayP = L.some(c => c.propio && !c.m);
    let mOpts = (t === 'canto' && !o.soloColor ? [['*', 'Cualquier marca y color']] : []).concat(ms.map(m => [m, m]), hayP ? [['__p', 'Colores propios']] : [], cub ? [['__g', 'Sin color de catálogo']] : []);
    let mk = f.marca != null && f.marca !== '' ? f.marca : '';
    if (cub && !mk && f.color){ const c = L.find(x => norm(x.n) === norm(f.color)); mk = c ? (c.m || '__p') : '__g'; }
    if (!mk) mk = t === 'canto' && !o.soloColor ? '*' : (mOpts[0] || [''])[0];
    if (mk && !mOpts.some(o => o[0] === mk)) mOpts.push([mk, mk]);
    const cs = L.filter(c => mk === '__p' ? c.propio && !c.m : c.m === mk).sort((a, b) => a.c.localeCompare(b.c, 'es'));
    let cOpts = (cub || mk === '__p' || o.soloColor ? [] : [['', 'Todos los colores de la marca']]).concat(cs.map(c => [c.n, c.c]));
    if (f.color && !cOpts.some(o => norm(o[0]) === norm(f.color))) cOpts.push([f.color, f.color]);
    const colSel = f.color ? (cOpts.find(o => norm(o[0]) === norm(f.color)) || [''])[0] : (cOpts[0] || [''])[0];
    const esps = cub ? [12, 20] : t === 'canto' ? ESP_CANTO : ESP_MEL, ev0 = cub ? f.E : t === 'canto' ? f.esp : f.E, eL = esps.slice();
    if (+ev0 > 0 && !eL.includes(+ev0)) eL.push(+ev0);
    const ev = +ev0 > 0 ? +ev0 : cub ? espCub(L.find(c => c.n === colSel)) : t === 'canto' ? 0.45 : 18;
    const marca = L.length ? `<label class="c">${cub ? 'Marca o tipo' : 'Marca'}${selec(P + '-marca', mOpts, mk)}</label>` : `<label class="c">Marca<input class="in" id="${P}-marca" value="${esc(mk)}"></label>`;
    const color = L.length ? `<label class="c"${mk === '*' ? ' hidden' : ''}>Color${selec(P + '-color', cOpts, colSel)}</label>` : `<label class="c">Color<input class="in" id="${P}-color" value="${esc(f.color || '')}"></label>`;
    return marca + color + `<label class="c">Espesor${selec(P + '-esp', eL.map(v => [v, mm(v)]), ev)}</label>`;
  }
  if (t === 'corredera') return `<label class="c">Tipo${selec(P + '-ct', [['telescopica', 'Telescópica'], ['oculta', 'Oculta']], f.tipo || 'telescopica')}</label>`
    + `<label class="c">Largo${selec(P + '-cl', LARGOS_CORR.concat(+f.largo && !LARGOS_CORR.includes(+f.largo) ? [+f.largo] : []).map(v => [v, v + ' cm']), f.largo || 50)}</label>`;
  if (t === 'herraje') return `<label class="c" style="grid-column:span 2">Herraje${selec(P + '-item', HERR_FIJOS.map(h => [h[0], h[2] + (h[1] === 'juego de 4' ? ' (juego de 4)' : '')]), f.item || HERR_FIJOS[0][0])}</label>`;
  if (t === 'gola') return `<label class="c">Perfil${selec(P + '-gp', GOLAS, f.perfil || GOLAS[0][0])}</label><label class="c">Color${selec(P + '-gc', [['negro', 'Negro'], ['natural', 'Aluminio natural']], f.color || 'negro')}</label>`;
  if (t === 'zocalo') return `<label class="c">Color${selec(P + '-zc', [['aluminio', 'Aluminio'], ['negro', 'Negro']], f.color || 'aluminio')}</label>`;
  if (t === 'led') return `<label class="c" style="grid-column:span 2">Ítem${selec(P + '-item', LEDS.map(x => [x[0], x[1]]), f.item || LEDS[0][0])}</label>`;
  return `<label class="c" style="grid-column:span 2">Nombre<span class="h">Tal como aparece en la cotización</span><input class="in" id="${P}-nom" value="${esc(f.nombre || '')}"></label>`
    + `<label class="c">Unidad<span class="h">&nbsp;</span><input class="in" id="${P}-u" value="${esc(f.unidad || 'unidad')}"></label>`;
}
function leerCampos(t, P = 'np'){
  const v = id => { const el = document.getElementById(id.replace(/^np-/, P + '-')); return el ? el.value : ''; };
  switch (t){
    case 'melamina': return { marca: v('np-marca'), color: v('np-color'), E: num(v('np-esp')) };
    case 'canto': return v('np-marca') === '*' ? { marca: '*', color: '', esp: num(v('np-esp')) } : { marca: v('np-marca'), color: v('np-color'), esp: num(v('np-esp')) };
    case 'cubierta': case 'regrueso': return { marca: v('np-marca'), color: v('np-color'), E: num(v('np-esp')) };
    case 'respaldo': return { clase: 'completo', marca: v('np-marca'), color: v('np-color'), E: num(v('np-esp')) };
    case 'corredera': return { tipo: v('np-ct'), largo: num(v('np-cl')) };
    case 'herraje': case 'led': return { item: v('np-item') };
    case 'gola': return { perfil: v('np-gp'), color: v('np-gc') };
    case 'zocalo': return { color: v('np-zc') };
    default: return { nombre: v('np-nom').trim(), unidad: v('np-u').trim() || 'unidad' };
  }
}
function faltaForm(t, f){
  if ((t === 'melamina' || t === 'canto') && f.marca !== '*' && !f.marca && !f.color) return 'Elige la marca o el color.';
  if ((t === 'melamina') && !(f.E > 0)) return 'Elige el espesor.';
  if (CUBS.includes(t) && !f.color) return 'Elige el color de la cubierta.';
  if (t === 'otro' && !f.nombre) return 'Escribe el nombre, tal como aparece en la cotización.';
  return '';
}
/* formulario vivo dentro de un contenedor: al cambiar la marca se vuelven a pintar los colores; al elegir una cubierta, su espesor */
function crearForm(cont, P, alCambiar, o = {}){
  const st = { tipo: 'melamina', f: {} };
  const pintar = () => { cont.innerHTML = camposHTML(st.tipo, st.f, P, o); if (alCambiar) alCambiar(); };
  cont.addEventListener('change', e => {
    const id = e.target.id || ''; if (!id.startsWith(P + '-')) return;
    const f = leerCampos(st.tipo, P);
    if (id === P + '-marca'){ f.color = ''; if (CUBS.includes(st.tipo)) f.E = ''; st.f = f; pintar(); return; }
    if (id === P + '-color' && CUBS.includes(st.tipo)){ const c = CATALOGO.cub.find(x => x.n === f.color); if (c){ f.E = espCub(c); st.f = f; pintar(); return; } }
    st.f = f; if (alCambiar) alCambiar();
  });
  cont.addEventListener('input', e => { if (alCambiar && /-(nom|u)$/.test(e.target.id || '')) alCambiar(); });
  return { poner(tipo, f){ st.tipo = tipo; st.f = f ? copia(f) : {}; pintar(); }, get tipo(){ return st.tipo; }, leer: () => leerCampos(st.tipo, P), pintar };
}

raiz.PalmiraMateriales = { norm, claveDe, idDe, num, fmt, esc, copia, CATALOGO, CUB_TIPOS, cargarCatalogos, marcaDeColor, espCub,
  TIPOS, TIPOS_ALTA, CUBS, ESP_MEL, ESP_CANTO, LARGOS_CORR, HERR_FIJOS, GOLAS, LEDS, mm, armar, inferir, tipoDe, candidatas, lineasDe,
  OPC, selec, camposHTML, leerCampos, faltaForm, crearForm };
})(window);
