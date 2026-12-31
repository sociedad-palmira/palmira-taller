/* Palmira · cantidades de un proyecto (formato palmira-taller), para cotizar.
   Sirve igual para los proyectos del diseñador y para los que vienen de SketchUp.
   - Tableros: mismo dimensionado que el optimizador (franjas de guillotina, con veta, refilado y corte de sierra).
   - Tapacantos: metros por canto, con 5 cm de más por cada lado (lo mismo que el optimizador), y su espesor si el archivo lo trae.
   - Herrajes en unidades de compra, como la lista de materiales del diseñador: patas en juegos de 4, correderas en pares,
     perfiles gola en barras, zócalo en tiras, LED en rollos.
   - Cubiertas y respaldos en m² (van a la marmolería); regrueso en metros. */
(function (raiz){
  const r1 = v => Math.round(v * 10) / 10;
  const sinAcentos = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const CUB_T = { cuarzo: ['Cuarzo', 20], granito: ['Granito', 20], sinterizada: ['Piedra sinterizada', 12], marmol: ['Mármol', 20], caliza: ['Caliza', 20] };

  /* tablero de un material: el que eligió el diseñador, o el primero que trae el archivo de SketchUp */
  function tableroDe(raw, mat){
    const aj = raw.configurador && raw.configurador.estado && raw.configurador.estado.aj;
    if (aj && aj.tablero && +aj.tablero.L > 0 && +aj.tablero.A > 0) return [Math.max(+aj.tablero.L, +aj.tablero.A), Math.min(+aj.tablero.L, +aj.tablero.A)];
    const m = (raw.materiales || []).find(x => x.nombre === mat);
    const s = m && m.tableros && m.tableros[0];
    const nums = s ? String(s).match(/\d+(?:[.,]\d+)?/g) : null;
    if (nums && nums.length >= 2){ const a = parseFloat(nums[0].replace(',', '.')), b = parseFloat(nums[1].replace(',', '.')); return [Math.max(a, b), Math.min(a, b)]; }
    return [2440, 1830];
  }

  /* dimensionado: igual que empacar() del optimizador, sin sobrantes */
  function orientaciones(p, bd){
    if (p.veta) return bd.vetaX ? [[p.L, p.A]] : [[p.A, p.L]];
    const a = p.L >= p.A ? [p.L, p.A] : [p.A, p.L];
    return [a, [a[1], a[0]]];
  }
  function colocar(bd, p, K){
    const ops = orientaciones(p, bd);
    for (const [w, h] of ops) for (const st of bd.strips) if (h <= st.h && st.x + w <= bd.Lb - bd.t){ st.x += w + K; bd.area += w * h; return true; }
    for (const [w, h] of ops) if (bd.y + h <= bd.Ab - bd.t && bd.t + w <= bd.Lb - bd.t){ const st = { y: bd.y, h, x: bd.t }; bd.strips.push(st); bd.y += h + K; st.x += w + K; bd.area += w * h; return true; }
    return false;
  }
  function planchas(piezas, Lb, Ab, K, T){
    const alto = p => p.veta ? p.A : Math.min(p.L, p.A);
    let pend = piezas.slice().sort((a, b) => alto(b) - alto(a) || Math.max(b.L, b.A) - Math.max(a.L, a.A));
    const tabs = [], malas = [];
    while (pend.length){
      const bd = { Lb, Ab, t: T, vetaX: true, strips: [], y: T, area: 0 }, antes = pend.length;
      pend = pend.filter(p => !colocar(bd, p, K));
      if (pend.length === antes){ malas.push(...pend); break; }
      tabs.push(bd);
    }
    return { n: tabs.length, uso: tabs.length ? tabs.reduce((s, b) => s + b.area, 0) / (tabs.length * Lb * Ab) : 0, noCaben: malas.length };
  }
  /* dos cajas [x0,y0,z0,x1,y1,z1] que se tocan por un costado: largo del contacto y eje en que se mide (0 = x, 1 = y) */
  function contacto(a, b){
    const t = 3; if (Math.min(a[5], b[5]) - Math.max(a[2], b[2]) < -t) return null;
    if (Math.abs(a[3] - b[0]) <= t || Math.abs(b[3] - a[0]) <= t){ const l = Math.min(a[4], b[4]) - Math.max(a[1], b[1]); if (l > t) return { eje: 1, l }; }
    if (Math.abs(a[4] - b[1]) <= t || Math.abs(b[4] - a[1]) <= t){ const l = Math.min(a[3], b[3]) - Math.max(a[0], b[0]); if (l > t) return { eje: 0, l }; }
    return null;
  }
  /* barras (perfiles, zócalo): primero el tramo más largo, en la primera barra donde quepa */
  function barras(largos, barra, corte){
    const bs = [];
    for (const l of largos.slice().sort((a, b) => b - a)){
      const i = bs.findIndex(x => x + l <= barra + 0.01);
      if (i >= 0) bs[i] += l + corte; else bs.push(l + corte);
    }
    return bs.length;
  }

  function calcular(raw, opts = {}){
    if (!raw || raw.formato !== 'palmira-taller' || !Array.isArray(raw.muebles)) throw new Error('No es un proyecto de Palmira.');
    const est = raw.configurador && raw.configurador.estado, aj = (est && est.aj) || {};
    const K = opts.kerf != null ? +opts.kerf : (aj.tablero && aj.tablero.sierra != null ? +aj.tablero.sierra : 4);
    const T = opts.refilado != null ? +opts.refilado : (aj.tablero && aj.tablero.refilado != null ? +aj.tablero.refilado : 10);
    const mats = {}; (raw.materiales || []).forEach(m => { mats[m.nombre] = m; });

    /* tableros y tapacantos */
    const grupos = new Map(), cantos = new Map(); let nPiezas = 0;
    for (const m of raw.muebles) for (const t of m.tablas || []){
      const k = t.material + '|' + t.espesor;
      if (!grupos.has(k)) grupos.set(k, { mat: t.material, E: +t.espesor, piezas: [], m2: 0 });
      const g = grupos.get(k), veta = !!(mats[t.material] && mats[t.material].veta);
      g.piezas.push({ L: +t.largo, A: +t.ancho, veta }); g.m2 += t.largo * t.ancho / 1e6; nPiezas++;
      const c = t.cantos || {};
      for (const [lado, med] of [['largo1', t.largo], ['largo2', t.largo], ['ancho1', t.ancho], ['ancho2', t.ancho]])
        if (c[lado]) cantos.set(c[lado], (cantos.get(c[lado]) || 0) + (+med + 50) / 1000);
    }
    const tableros = [...grupos.values()].map(g => {
      const [Lb, Ab] = tableroDe(raw, g.mat), p = planchas(g.piezas, Lb, Ab, K, T);
      return { mat: g.mat, E: g.E, planchas: p.n, piezas: g.piezas.length, m2: r1(g.m2 * 100) / 100, uso: Math.round(p.uso * 100), noCaben: p.noCaben, tablero: [Lb, Ab] };
    }).sort((a, b) => b.planchas - a.planchas || b.E - a.E);

    /* herrajes, como la lista de compra del diseñador */
    const cuenta = new Map(), perfiles = new Map();
    const golaCol = est ? (aj.golaCol === 'aluminio' ? 'natural' : 'negro') : '';   // en el diseñador el gola es negro si no se eligió otro
    for (const m of raw.muebles) for (const h of m.herrajes || []){
      const q = +h.cantidad || 0; if (!q) continue;
      if (h.barra_mm){
        const tipo = /^Manilla gola/i.test(h.nombre) ? 'Manilla gola para aéreo' : /alto/i.test(h.nombre) ? 'Perfil gola módulo alto' : /aluminio C/i.test(h.nombre) ? 'Perfil gola de aluminio C' : 'Perfil gola de aluminio L';
        const k = tipo + '|' + h.barra_mm;
        if (!perfiles.has(k)) perfiles.set(k, { tipo, barra: +h.barra_mm, largos: [] });
        for (let i = 0; i < q; i++) perfiles.get(k).largos.push(+h.largo_mm || 0);
        continue;
      }
      const mp = String(h.nombre).match(/^Pata regulable( con clic)? ([\d.,]+ cm)$/);
      const nom = mp ? `Pata regulable ${mp[2]}` : h.nombre;
      cuenta.set(nom, (cuenta.get(nom) || 0) + q);
    }
    const herrajes = [];
    for (const [nom, n] of cuenta){
      if (/^Pata regulable/.test(nom)) herrajes.push({ clave: nom, nombre: nom, cant: Math.ceil(n / 4), unidad: 'juego de 4', detalle: `${n} patas` });
      else if (/^Corredera/i.test(nom)) herrajes.push({ clave: nom, nombre: nom, cant: Math.ceil(n / 2), unidad: 'par', detalle: `${n} correderas` });
      else herrajes.push({ clave: nom, nombre: nom, cant: n, unidad: 'unidad', detalle: '' });
    }
    for (const p of perfiles.values()){
      const nom = golaCol ? `${p.tipo} ${golaCol}` : p.tipo, total = p.largos.reduce((s, v) => s + v, 0);
      herrajes.push({ clave: nom, nombre: nom, cant: barras(p.largos, p.barra, 5), unidad: `barra de ${r1(p.barra / 10)} cm`, detalle: `${String(r1(total / 1000)).replace('.', ',')} m en ${p.largos.length} tramo${p.largos.length > 1 ? 's' : ''}` });
    }
    const rk = k => /^Pata/.test(k) ? 0 : /^Bisagra/.test(k) ? (/macro|165/i.test(k) ? 2 : 1) : /^Corredera/.test(k) ? 3 : /^Tirador/.test(k) ? 4 : /gola/i.test(k) ? 6 : 5;
    herrajes.sort((a, b) => rk(a.nombre) - rk(b.nombre) || a.nombre.localeCompare(b.nombre, 'es'));

    /* zócalo, cubiertas, LED */
    let zocalo = null;
    if (raw.zocalo && Array.isArray(raw.zocalo.tramos) && raw.zocalo.tramos.length){
      const ls = raw.zocalo.tramos.map(t => +t.largo || 0), tira = +raw.zocalo.tira_mm || 2000;
      zocalo = { nombre: raw.zocalo.material || 'Zócalo', cant: barras(ls, tira, 5), unidad: `tira de ${r1(tira / 10)} cm`, m: Math.round(ls.reduce((s, v) => s + v, 0) / 10) / 100 };
    }
    /* cubiertas: la cubierta se cobra por metro lineal, medido por el lado de la pared. En una esquina, el tramo que llega
       al otro suma la profundidad del otro (cubierta en L de 2.090 y 2.140 por pared = 4,23 m lineales).
       El metro lineal de cubierta ya incluye el respaldo bajo y el regrueso; el respaldo completo (todo el espacio entre
       muebles bajos y aéreos) se cobra aparte, también por metro lineal. */
    const cubs = new Map(), pzs = raw.cubiertas || [];
    for (const c of pzs){
      const k = c.mat || 'Cubierta';
      if (!cubs.has(k)) cubs.set(k, { mat: k, ml: 0, tramos: [], m2: 0, respMl: 0, respCompMl: 0, regrueso: 0, piezas: 0 });
      const o = cubs.get(k), L = +c.largo || 0, A = +c.ancho || 0; o.piezas++;
      if (c.tipo === 'regrueso') o.regrueso += L / 1000;
      else if (c.tipo === 'respaldo') o.respMl += L / 1000;
      else if (c.tipo === 'respaldo completo') o.respCompMl += L / 1000;
      else o.m2 += L * A / 1e6;
    }
    for (const o of cubs.values()){
      const ts = pzs.filter(p => (p.mat || 'Cubierta') === o.mat && (p.tipo === 'cubierta' || !p.tipo)).map(p => ({ p, L: +p.largo || 0, extra: 0, b: Array.isArray(p.caja_mm) && p.caja_mm.length === 6 ? p.caja_mm.map(Number) : null }));
      for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++){
        const a = ts[i], c = ts[j]; if (!a.b || !c.b || a.p.pared === c.p.pared) continue;
        const t = contacto(a.b, c.b); if (!t) continue;
        const ea = a.b[3 + t.eje] - a.b[t.eje], ec = c.b[3 + t.eje] - c.b[t.eje];
        (ea <= ec ? a : c).extra += t.l;
      }
      o.tramos = ts.map(x => Math.round(x.L + x.extra)); o.ml = o.tramos.reduce((s, v) => s + v, 0) / 1000;
    }
    const r2 = v => Math.round(v * 100) / 100;
    const cubiertas = [...cubs.values()].map(o => ({ ...o, ml: r2(o.ml), m2: r2(o.m2), respMl: r2(o.respMl), respCompMl: r2(o.respCompMl), regrueso: r1(o.regrueso) }));
    /* lo que el cliente ve de la cubierta: material, color, espesor, respaldo y regrueso (del diseñador) */
    let cubInfo = null;
    if (est && est.cub && cubiertas.length){
      const C = { mat: 'cuarzo', col: 'blanco', color: '', resp: 'bajo', altoResp: 60, regrueso: false, distAereo: 600, ...est.cub };
      const T = CUB_T[C.mat] || CUB_T.cuarzo, tipos = new Set((raw.cubiertas || []).map(p => p.tipo));
      const gen = (C.mat === 'sinterizada' ? { blanco: 'blanca', negro: 'negra', beige: 'beige' } : { blanco: 'blanco', negro: 'negro', beige: 'beige' })[C.col] || 'blanco';
      cubInfo = { tipo: T[0], color: String(C.color || '').trim() || gen.charAt(0).toUpperCase() + gen.slice(1), esp: T[1],
        resp: tipos.has('respaldo completo') ? 'completo' : tipos.has('respaldo') ? 'bajo' : 'no', altoResp: +C.altoResp || 0, distAereo: +C.distAereo || 0,
        regrueso: tipos.has('regrueso'), cascadas: (raw.cubiertas || []).filter(p => /cascada/i.test(p.tipo || '')).length };
    }
    /* luz LED: cada punto es un conjunto de tira, fuente de poder y sensor (el diseñador pone uno por cada 10 m de tira) */
    let led = null;
    if (raw.led && +raw.led.metros > 0){
      const l = raw.led, fuentes = +l.fuentes_100w || 0, sensores = +l.sensores || 0;
      led = { tono: l.tono_k, metros: +l.metros, rollos10: (l.rollos && +l.rollos['10m']) || 0, rollos5: (l.rollos && +l.rollos['5m']) || 0, perfiles: +l.perfiles_2m || 0, fuentes, sensores,
        puntos: Math.max(fuentes, sensores, 1), zonas: [...new Set((l.tramos || []).map(t => t.zona).filter(Boolean))] };
    }

    /* módulos (para la descripción) */
    const modulos = est && Array.isArray(est.muebles) ? est.muebles.map(m => ({ cod: m.cod || '', tipo: m.tipo || '' }))
      : [...new Set(raw.muebles.map(m => m.nombre))].map(n => ({ cod: n, tipo: '' }));

    return { nombre: (raw.proyecto && raw.proyecto.nombre) || 'Proyecto', exportado: (raw.proyecto && raw.proyecto.exportado) || '',
      origen: est ? 'disenador' : 'sketchup', modulos, piezas: nPiezas, tableros,
      cantos: [...cantos].map(([nombre, m]) => ({ nombre, m: r1(m), esp: mats[nombre] && +mats[nombre].espesor_mm > 0 ? +mats[nombre].espesor_mm : null })).sort((a, b) => b.m - a.m),
      herrajes, zocalo, cubiertas, cubInfo, led, espacio: est && est.esp ? { W: est.esp.W, L: est.esp.L, alto: est.esp.alto } : null,
      aj: est ? { tirador: aj.tirador, tirAereo: aj.tirAereo, matFrente: aj.matFrente, matCasco: aj.matCasco, golaCol: aj.golaCol, led: aj.led } : null };
  }

  /* marca de un material: la última palabra en mayúsculas ("Blanco VESTO" → VESTO) */
  function marcaDe(mat){
    const ps = sinAcentos(mat).trim().split(/\s+/);
    const w = ps.reverse().find(x => /^[A-Z][A-Z0-9-]{2,}$/.test(x));
    return w || '';
  }

  const api = { calcular, marcaDe, barras, planchas };
  if (typeof module === 'object' && module.exports) module.exports = api; else raiz.PalmiraCantidades = api;
})(typeof window !== 'undefined' ? window : this);
