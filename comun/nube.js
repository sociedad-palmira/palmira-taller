/* Palmira · conexión con la base de datos del taller (Firebase) y cuenta del taller.
   La usan el menú de inicio y el diseñador. El optimizador tiene la suya, con la misma cuenta:
   si entras en una de las páginas, quedas dentro en todas (en ese equipo y navegador). */
(function(){
  const FB_CONFIG = {
    apiKey: 'AIzaSyB7hTF9HkoPx7M-ySS6qpoqOH1a_YOIYcI',
    authDomain: 'palmira-taller.firebaseapp.com',
    projectId: 'palmira-taller',
    storageBucket: 'palmira-taller.firebasestorage.app',
    messagingSenderId: '198627993558',
    appId: '1:198627993558:web:fbcb1aa52c12d2d01ba677'
  };
  const FB_BASE = 'https://cdn.jsdelivr.net/npm/firebase@10.14.1/';
  let listo = null, usuario = null;
  const oyentes = new Set();

  const cargar = src => new Promise((ok, mal) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = ok; s.onerror = () => mal(new Error('sin conexión')); document.head.appendChild(s);
  });

  function nube(){
    if (listo) return listo;
    listo = (async () => {
      if (!window.firebase || !window.firebase.initializeApp) await cargar(FB_BASE + 'firebase-app-compat.js');
      await Promise.all([
        window.firebase.auth ? null : cargar(FB_BASE + 'firebase-auth-compat.js'),
        window.firebase.firestore ? null : cargar(FB_BASE + 'firebase-firestore-compat.js')
      ]);
      const fb = window.firebase;
      const app = fb.apps && fb.apps.length ? fb.app() : fb.initializeApp(FB_CONFIG);
      const auth = fb.auth(), db = fb.firestore();
      try { db.settings({ ignoreUndefinedProperties: true, merge: true }); } catch(_){}
      await new Promise(ok => {
        let primero = true;
        auth.onAuthStateChanged(u => {
          usuario = u || null;
          oyentes.forEach(fn => { try { fn(usuario); } catch(e){ console.error(e); } });
          if (primero){ primero = false; ok(); }
        });
      });
      return { app, auth, db };
    })().catch(e => { listo = null; throw e; });
    return listo;
  }

  function errorNube(e){
    const c = (e && (e.code || e.message)) || '';
    if (/invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/i.test(c)) return 'el correo o la clave no son correctos.';
    if (/too-many-requests/i.test(c)) return 'demasiados intentos. Espera unos minutos.';
    if (/network|sin conexión|unavailable|offline/i.test(c)) return 'no hay conexión a internet.';
    if (/permission-denied|insufficient permissions/i.test(c)) return 'la base de datos no dio permiso (entra con el usuario del taller).';
    return (e && e.message) || 'error desconocido.';
  }

  async function entrar(correo, clave){ const { auth } = await nube(); await auth.signInWithEmailAndPassword(correo, clave); }
  async function salir(){ const { auth } = await nube(); await auth.signOut(); }
  function alCambiar(fn){ oyentes.add(fn); fn(usuario); return () => oyentes.delete(fn); }
  const nombre = u => ((u && u.email) || 'Taller').split('@')[0];

  /* ventana de la cuenta: correo y clave del taller */
  const CSS = `
.pn-scrim{position:fixed;inset:0;z-index:1000;background:rgba(18,20,17,.5);display:flex;align-items:center;justify-content:center;padding:16px}
.pn-scrim[hidden]{display:none}
.pn-box{background:var(--pn-bg,#f7f8f5);color:var(--pn-ink,#171a17);width:min(400px,100%);border-radius:14px;padding:22px;box-shadow:0 12px 40px rgba(0,0,0,.25);font:16px/1.45 system-ui,sans-serif}
.pn-box h2{margin:0 0 4px;font:700 26px/1.1 "Barlow Condensed","Barlow Semi Condensed","Arial Narrow",sans-serif}
.pn-box p{margin:0 0 14px;color:var(--pn-mut,#596059);font-size:15px}
.pn-box label{display:block;font-size:14px;font-weight:600;margin:10px 0 4px}
.pn-box input{width:100%;box-sizing:border-box;min-height:46px;border-radius:10px;border:1px solid var(--pn-line,#c8cdc3);background:var(--pn-in,#fff);color:inherit;padding:0 12px;font:inherit}
.pn-fila{display:flex;gap:10px;justify-content:flex-end;margin-top:18px;flex-wrap:wrap}
.pn-fila button{min-height:46px;padding:0 18px;border-radius:23px;border:1px solid var(--pn-line,#c8cdc3);background:transparent;color:inherit;font:600 15px/1 system-ui,sans-serif;cursor:pointer}
.pn-fila button.pn-si{background:var(--pn-ink,#171a17);color:var(--pn-bg,#f7f8f5);border-color:var(--pn-ink,#171a17)}
.pn-msg{min-height:1.4em;margin-top:12px!important;color:#a5281d!important}
@media (prefers-color-scheme:dark){.pn-box{--pn-bg:#1a1d19;--pn-ink:#eceee8;--pn-mut:#a3aa9f;--pn-line:#353a33;--pn-in:#222621}.pn-msg{color:#ff8a7a!important}}`;
  let hoja = null;
  function armarHoja(){
    if (hoja) return hoja;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    hoja = document.createElement('div'); hoja.className = 'pn-scrim'; hoja.hidden = true;
    hoja.innerHTML = `<div class="pn-box" role="dialog" aria-modal="true" aria-labelledby="pn-tit">
  <form id="pn-fuera">
    <h2 id="pn-tit">Cuenta del taller</h2>
    <p>Con la cuenta del taller, los proyectos se guardan en la base de datos de Palmira y se ven desde cualquier equipo.</p>
    <label for="pn-correo">Correo</label><input id="pn-correo" type="email" autocomplete="username" required>
    <label for="pn-clave">Clave</label><input id="pn-clave" type="password" autocomplete="current-password" required>
    <p class="pn-msg" id="pn-msg1" role="status"></p>
    <div class="pn-fila"><button type="button" data-pn-cerrar>Cancelar</button><button type="submit" class="pn-si">Entrar</button></div>
  </form>
  <div id="pn-dentro" hidden>
    <h2>Cuenta del taller</h2>
    <p>Este equipo está conectado como <b id="pn-quien"></b>.</p>
    <p class="pn-msg" id="pn-msg2" role="status"></p>
    <div class="pn-fila"><button type="button" id="pn-salir">Salir de la cuenta</button><button type="button" class="pn-si" data-pn-cerrar>Listo</button></div>
  </div>
</div>`;
    document.body.appendChild(hoja);
    const $ = s => hoja.querySelector(s);
    hoja.addEventListener('click', e => { if (e.target === hoja || e.target.closest('[data-pn-cerrar]')) cerrar(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !hoja.hidden) cerrar(); });
    $('#pn-fuera').addEventListener('submit', async e => {
      e.preventDefault();
      const b = $('#pn-fuera .pn-si'), m = $('#pn-msg1');
      b.disabled = true; m.textContent = 'Entrando…';
      try { await entrar($('#pn-correo').value.trim(), $('#pn-clave').value); $('#pn-clave').value = ''; m.textContent = ''; cerrar(); window.dispatchEvent(new CustomEvent('palmira:entro')); }
      catch(err){ console.error(err); m.textContent = 'No se pudo entrar: ' + errorNube(err); }
      finally { b.disabled = false; }
    });
    $('#pn-salir').addEventListener('click', async () => {
      try { await salir(); cerrar(); window.dispatchEvent(new CustomEvent('palmira:salio')); }
      catch(err){ $('#pn-msg2').textContent = 'No se pudo salir: ' + errorNube(err); }
    });
    return hoja;
  }
  function cerrar(){ if (hoja) hoja.hidden = true; }
  function abrirCuenta(){
    const h = armarHoja(), $ = s => h.querySelector(s);
    $('#pn-fuera').hidden = !!usuario; $('#pn-dentro').hidden = !usuario;
    $('#pn-msg1').textContent = ''; $('#pn-msg2').textContent = '';
    if (usuario) $('#pn-quien').textContent = usuario.email || 'Taller';
    h.hidden = false;
    (usuario ? $('#pn-dentro .pn-si') : $('#pn-correo')).focus();
    nube().catch(e => { $('#pn-msg1').textContent = 'No se pudo conectar con la base de datos: ' + errorNube(e); });
  }

  /* botón de cuenta: cualquier elemento con data-cuenta muestra "Entrar" o el usuario, y abre la ventana */
  function pintarBotones(){
    document.querySelectorAll('[data-cuenta]').forEach(b => {
      b.innerHTML = usuario ? `<span class="pn-punto" aria-hidden="true"></span>${nombre(usuario).replace(/[<>&"]/g, '')}` : 'Entrar';
      b.title = usuario ? `Cuenta del taller: ${usuario.email}` : 'Entrar con la cuenta del taller';
    });
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-cuenta]')) abrirCuenta(); });
  oyentes.add(pintarBotones);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pintarBotones); else pintarBotones();

  window.PalmiraNube = { nube, entrar, salir, alCambiar, abrirCuenta, errorNube, get usuario(){ return usuario; } };
})();
