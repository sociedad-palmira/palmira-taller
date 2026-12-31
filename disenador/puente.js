/* Diseñador en la página de Palmira.
   El diseñador nació como app de Claude, que le entrega base de datos, archivos, cuenta, dictado y descargas.
   Aquí este puente hace ese papel con la base de datos del taller (Firebase, la misma cuenta del optimizador),
   el dictado del navegador y las descargas normales. Lo que necesita a Claude (diseñar con Claude, revisar el
   dictado con Claude) no aparece en la página. Necesita ../comun/nube.js cargado antes. */
(function(){
  const N = window.PalmiraNube;

  // Colecciones del diseñador en Firestore: con nombre propio para no mezclarse con las del optimizador
  const COL = { proyectos: 'disenos', estados: 'disenos_estado', colores: 'disenos_colores', errores: 'disenos_errores' };
  const ARCH = 'disenos_archivos';                       // texturas de colores propios subidas desde el diseñador
  const colDe = c => COL[c] || ('disenos_' + c);

  // Firestore no acepta listas dentro de listas: cada documento se guarda como texto JSON (j),
  // y aparte los campos que sirven para ordenar o para reconocerlo en la consola de Firebase.
  const CAMPOS = ['actualizado', 'creado', 'nombre', 'n'];
  const enc = d => {
    const o = { j: JSON.stringify(d) };
    if (d && typeof d === 'object') for (const k of CAMPOS) if (typeof d[k] === 'number' || typeof d[k] === 'string') o[k] = d[k];
    return o;
  };
  const dec = x => (x && typeof x.j === 'string') ? JSON.parse(x.j) : (x || undefined);
  const limpio = d => JSON.parse(JSON.stringify(d));
  const meta = s => ({ fromCache: !!(s && s.metadata && s.metadata.fromCache), hasPendingWrites: !!(s && s.metadata && s.metadata.hasPendingWrites) });
  const foto = s => ({ id: s.id, exists: !!s.exists, data: () => s.exists ? dec(s.data()) : undefined, metadata: meta(s) });
  const lista = q => {
    const docs = q.docs.map(foto);
    return { docs, size: docs.length, empty: !docs.length, metadata: meta(q),
      docChanges: () => (q.docChanges ? q.docChanges() : []).map(c => ({ type: c.type, doc: foto(c.doc) })) };
  };
  const error = e => {
    if (e && e.__puente) return e;
    const o = new Error((e && e.message) || String(e)); o.code = String((e && e.code) || '').replace(/^firestore\//, '').replace(/-/g, '_'); o.__puente = true;
    return o;
  };
  const intento = fn => async (...a) => { try { return await fn(...a); } catch(e){ throw error(e); } };

  /* ---------- base de datos ---------- */
  const ARCHC = new Map();
  window.PALMIRA_BLOB = a => ARCHC.get(a) || null;     // dirección de la textura de un color propio
  async function precargar(db, q){
    const falta = new Set();
    for (const s of q.docs){ const d = dec(s.data()); if (d && typeof d.a === 'string' && !ARCHC.has(d.a)) falta.add(d.a); }
    await Promise.all([...falta].map(async a => {
      try { const s = await db.collection(ARCH).doc(a).get(); if (s.exists && s.data().u) ARCHC.set(a, s.data().u); } catch(e){ console.error(e); }
    }));
  }
  function ref(db, path){
    const p = String(path).split('/'), r = db.collection(colDe(p[0])).doc(p.slice(1).join('/'));
    return {
      id: r.id, path,
      get: intento(async () => foto(await r.get())),
      set: intento(async d => { await r.set(enc(limpio(d))); }),
      update: intento(async d => {
        const s = await r.get();
        if (!s.exists){ const e = new Error('No existe.'); e.code = 'not_found'; e.__puente = true; throw e; }
        await r.set(enc({ ...dec(s.data()), ...limpio(d) }));
      }),
      delete: intento(async () => { await r.delete(); }),
      onSnapshot: (cb, mal) => r.onSnapshot({ includeMetadataChanges: true }, s => cb(foto(s)), e => { console.error(e); if (mal) mal(error(e)); })
    };
  }
  function consulta(db, c, fq){
    fq = fq || db.collection(colDe(c));
    return {
      orderBy: (f, dir) => consulta(db, c, fq.orderBy(f, dir)),
      limit: n => consulta(db, c, fq.limit(n)),
      doc: id => ref(db, c + '/' + id),
      get: intento(async () => { const q = await fq.get(); if (c === 'colores') await precargar(db, q); return lista(q); }),
      onSnapshot(cb, mal){
        let turno = 0;
        return fq.onSnapshot({ includeMetadataChanges: true }, async q => {
          const t = ++turno;
          try { if (c === 'colores') await precargar(db, q); if (t === turno) cb(lista(q)); } catch(e){ console.error(e); }
        }, e => { console.error(e); if (mal) mal(error(e)); });
      }
    };
  }
  const base = db => ({ doc: path => ref(db, path), collection: c => consulta(db, c) });

  /* ---------- archivos: la foto de un color propio se achica y se guarda en la base de datos ---------- */
  async function comprimir(blob){
    const bm = await createImageBitmap(blob);
    let lado = 1600, cal = 0.86, url = '';
    for (let i = 0; i < 7; i++){
      const k = Math.min(1, lado / Math.max(bm.width, bm.height)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(bm.width * k)); cv.height = Math.max(1, Math.round(bm.height * k));
      cv.getContext('2d').drawImage(bm, 0, 0, cv.width, cv.height);
      url = cv.toDataURL('image/jpeg', cal);
      if (url.length < 700000) break;
      lado = Math.round(lado * 0.8); cal = Math.max(0.6, cal - 0.06);
    }
    if (bm.close) bm.close();
    return url;
  }
  const archivos = db => ({
    upload: intento(async blob => {
      const url = await comprimir(blob), id = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      await db.collection(ARCH).doc(id).set({ u: url, creado: Date.now(), por: (N.usuario && N.usuario.email) || '' });
      ARCHC.set(id, url);
      return { id, url, sizeBytes: Math.round(url.length * 0.75), contentType: 'image/jpeg' };
    }),
    delete: intento(async id => { await db.collection(ARCH).doc(String(id)).delete(); ARCHC.delete(id); }),
    list: async () => ({ assets: [], usage: 0 })
  });

  /* ---------- descargas ---------- */
  const descargas = {
    save: async ({ filename, data, mimeType }) => {
      const tipo = mimeType || (/\.json$/i.test(filename) ? 'application/json' : 'text/plain;charset=utf-8');
      const blob = data instanceof Blob ? data : new Blob([data], { type: tipo });
      const a = document.createElement('a'), u = URL.createObjectURL(blob);
      a.href = u; a.download = filename || 'archivo'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000);
      return { ok: true };
    }
  };

  /* ---------- dictado: el reconocimiento de voz del navegador (Chrome en Android y computador) ---------- */
  function dictado(){
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    const H = { p: new Set(), f: new Set(), s: new Set() };
    const emitir = (set, v) => set.forEach(fn => { try { fn(v); } catch(e){ console.error(e); } });
    let rec = null;
    const quitar = (set, fn) => () => set.delete(fn);
    return {
      onPartial: fn => (H.p.add(fn), quitar(H.p, fn)),
      onFinal: fn => (H.f.add(fn), quitar(H.f, fn)),
      onState: fn => (H.s.add(fn), quitar(H.s, fn)),
      start: () => new Promise((ok, mal) => {
        if (rec){ ok(); return; }
        const r = new SR(); rec = r; let empezo = false;
        r.lang = 'es-CL'; r.continuous = true; r.interimResults = true;
        r.onstart = () => { empezo = true; emitir(H.s, { state: 'listening' }); ok(); };
        r.onresult = e => {
          let parcial = '';
          for (let i = e.resultIndex; i < e.results.length; i++){ const x = e.results[i]; if (x.isFinal) emitir(H.f, { text: x[0].transcript }); else parcial += x[0].transcript; }
          emitir(H.p, { text: parcial });
        };
        r.onerror = e => {
          const code = /not-allowed|service-not-allowed/.test(e.error) ? 'not_granted' : String(e.error || 'error');
          if (!empezo){ const x = new Error(code); x.code = code; mal(x); }
        };
        r.onend = () => { if (rec === r) rec = null; emitir(H.s, { state: 'idle' }); if (!empezo){ const x = new Error('no empezó'); x.code = 'error'; mal(x); } };
        try { r.start(); } catch(e){ rec = null; mal(e); }
      }),
      stop: async () => { if (rec) rec.stop(); }
    };
  }

  /* ---------- lo que el diseñador pide con claude.use(...) ---------- */
  const no = q => { const e = new Error(q || 'No disponible en la página.'); e.code = 'not_available'; return e; };
  async function conCuenta(){
    const { db } = await N.nube();
    if (!N.usuario) throw no('Entra con la cuenta del taller para guardar en la base de datos.');
    return db;
  }
  window.claude = {
    use: async nombre => {
      if (nombre === 'downloads') return descargas;
      if (nombre === 'dictation'){ const d = dictado(); if (!d) throw no(); return d; }
      if (nombre === 'db') return base(await conCuenta());
      if (nombre === 'assets') return archivos(await conCuenta());
      if (nombre === 'user'){ await conCuenta(); return { can: async () => !!N.usuario }; }
      throw no();                                           // sample (Claude): no está en la página
    }
  };

  /* ---------- en la página: entrar o salir recarga el diseñador; botón para cortar en el optimizador ---------- */
  N.nube().then(() => {
    const antes = N.usuario ? N.usuario.uid : null;
    N.alCambiar(u => { if ((u ? u.uid : null) !== antes) location.reload(); });
  }).catch(() => {});

  // proyecto que pasa al optimizador (del diseñador o de SketchUp): queda en este equipo y se abre allá
  window.PALMIRA_CORTAR = txt => {
    try { localStorage.setItem('palmira-taller:desde-disenador', txt); }
    catch(_){ alert('No se pudo pasar el proyecto al optimizador: descárgalo y ábrelo allá con «Abrir proyecto SketchUp».'); return false; }
    location.href = '../optimizador/?desde=disenador';
    return true;
  };
  // proyecto que pasa al cotizador, con los alzados de cada pared (van en la cotización del cliente)
  window.PALMIRA_COTIZAR = (txt, foto, alzados) => {
    const K = 'palmira-taller:a-cotizar', alz = Array.isArray(alzados) ? alzados : [];
    try { localStorage.setItem(K, JSON.stringify({ manifiesto: txt, foto: foto || '', alzados: alz })); }
    catch(_){
      try { localStorage.setItem(K, JSON.stringify({ manifiesto: txt, foto: '', alzados: [] })); }
      catch(__){ alert('No se pudo pasar el proyecto al cotizador: el proyecto es demasiado grande para este navegador.'); return false; }
    }
    location.href = '../cotizador/?desde=disenador';
    return true;
  };
  // en la base de datos del taller caben documentos más grandes que en Claude (proyectos de SketchUp completos)
  window.PALMIRA_MAX_DOC = 750000;

  /* ---------- inventario del taller junto a la lista de materiales: qué hay y qué hay que comprar para este diseño ---------- */
  function inventarioEnDiseno(){
    const Q = window.PalmiraCantidades, M = window.PalmiraMateriales, S = window.PalmiraStock, ancla = document.getElementById('t-herr');
    if (!Q || !M || !S || !ancla) return;
    const caja = document.createElement('div'); caja.id = 'pi-inv'; caja.style.marginTop = '36px'; caja.hidden = true;
    (ancla.closest('.two') || ancla.parentNode).after(caja);
    const esc = M.esc, fmt = M.fmt;
    let INV = new Map(), RES = new Map(), espera = 0, sig = '';
    const pintar = () => {
      const pre = document.getElementById('json'); let raw = null; try { raw = JSON.parse(pre ? pre.textContent : ''); } catch(_){}
      if (!raw || !Array.isArray(raw.muebles) || !raw.muebles.length){ caja.hidden = true; return; }
      let ls = []; try { ls = M.lineasDe(Q.calcular(raw)); } catch(e){ console.error(e); caja.hidden = true; return; }
      const filas = ls.map(l => { const i = INV.get(l.clave), hay = i ? +i.cant || 0 : 0, res = RES.has(l.clave) ? RES.get(l.clave).cant : 0, disp = Math.round((hay - res) * 1000) / 1000;
        return { ...l, hay, res, disp, comprar: Math.max(0, Math.round((l.cant - Math.max(0, disp)) * 1000) / 1000) }; });
      const n = filas.filter(f => f.comprar > 1e-9).length, s2 = JSON.stringify(filas.map(f => [f.clave, f.cant, f.disp]));
      if (s2 === sig && !caja.hidden) return; sig = s2;
      caja.hidden = false;
      caja.innerHTML = `<h2>En el taller</h2><p class="sub" style="margin:-8px 0 8px">${n ? `Hay que comprar ${n} material${n > 1 ? 'es' : ''} para este diseño.` : 'En el taller hay todo lo que necesita este diseño.'}
          «Disponible» es lo que hay en el inventario menos lo reservado para proyectos aceptados. <a href="../inventario/#lista">Ver la lista de compras</a></p>
        <div class="scroll"><table class="stack"><thead><tr><th>Material</th><th class="n">Necesita</th><th class="n">Disponible</th><th class="n">Comprar</th></tr></thead><tbody>
        ${filas.map(f => `<tr><td data-l="Material">${esc(f.nombre)}<small class="h" style="display:block">${esc(f.unidad)}${f.res ? ` · ${fmt(f.res, 2)} reservado` : ''}</small></td>
          <td class="n" data-l="Necesita">${fmt(f.cant, 2)}</td><td class="n" data-l="Disponible">${fmt(f.disp, 2)}</td>
          <td class="n" data-l="Comprar">${f.comprar > 1e-9 ? `<b style="color:var(--bad)">${fmt(f.comprar, 2)}</b>` : '<span style="color:var(--ok)">hay</span>'}</td></tr>`).join('')}
        </tbody></table></div>`;
    };
    const luego = () => { clearTimeout(espera); espera = setTimeout(pintar, 400); };
    N.nube().then(({ db }) => {
      if (!N.usuario) return;
      db.collection('inventario').onSnapshot(q => { INV = new Map(q.docs.map(d => [d.data().clave, d.data()])); sig = ''; luego(); }, e => console.error(e));
      db.collection('cotizaciones').orderBy('actualizada', 'desc').limit(300).onSnapshot(q => { RES = S.necesidades(q.docs.map(d => ({ ...d.data(), id: d.id })).filter(c => c.estado === 'aceptada')); sig = ''; luego(); }, e => console.error(e));
      const pre = document.getElementById('json');
      if (pre) new MutationObserver(luego).observe(pre, { childList: true, characterData: true, subtree: true });
    }).catch(() => {});
  }

  document.addEventListener('DOMContentLoaded', () => {
    // sin la cuenta del taller el proyecto queda solo en este navegador: botón para entrar junto a «Guardar»
    N.nube().then(() => {
      const g = document.getElementById('p-guardar');
      if (N.usuario || !g || document.getElementById('p-entrar')) return;
      const e = document.createElement('button');
      e.type = 'button'; e.className = 'sm pri'; e.id = 'p-entrar'; e.textContent = 'Entrar para guardar en la cuenta';
      e.addEventListener('click', () => N.abrirCuenta());
      g.style.display = 'none'; g.after(e);
    }).catch(() => {});

    const bc = document.getElementById('b-cotizar');
    if (bc) bc.addEventListener('click', async () => {
      const pre = document.getElementById('json'), txt = pre ? pre.textContent : '', st = document.getElementById('s-exp');
      let ok = false; try { const j = JSON.parse(txt); ok = j && Array.isArray(j.muebles) && j.muebles.length > 0; } catch(_){}
      if (!ok){ if (st) st.textContent = 'Todavía no hay muebles para cotizar.'; return; }
      let alz = []; try { if (typeof window.palmiraAlzados === 'function') alz = window.palmiraAlzados(); } catch(_){}
      window.PALMIRA_COTIZAR(txt, null, alz);
    });
    inventarioEnDiseno();
    const b = document.getElementById('b-optim');
    if (!b) return;
    b.addEventListener('click', () => {
      const pre = document.getElementById('json'), txt = pre ? pre.textContent : '';
      const st = document.getElementById('s-exp');
      let ok = false;
      try { const j = JSON.parse(txt); ok = j && Array.isArray(j.muebles) && j.muebles.length > 0; } catch(_){}
      if (!ok){ if (st) st.textContent = 'Todavía no hay muebles para cortar.'; return; }
      window.PALMIRA_CORTAR(txt);
    });
  });
})();
