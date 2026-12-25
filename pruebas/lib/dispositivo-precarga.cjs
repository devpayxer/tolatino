// 9b-2 · Precarga (NODE_OPTIONS=--require …) que pone el dispositivo de PRUEBAS_DISPOSITIVO en TODA prueba de punta a punta sin tocar sus 650
// «newContext»: envuelve chromium.launch (y webkit.launch) de require('playwright'), abre el motor del dispositivo y adapta cada contexto
// (viewport, agente, escala, táctil) según el tipo (ver dispositivos.cjs). Sin la variable no hace nada.
// Anchos (después de la primera corrida en rojo, CI 43785123795):
// - La tableta se usa como se usa de verdad: los contextos de teléfono en vertical (834) y los de escritorio en horizontal (1194), no todo a 834.
// - El agente que una prueba pone A PROPÓSITO (Android, la cáscara de la app, un robot) se respeta: solo se cambia el de los descriptores de
//   Playwright (iPhone/iPad/Pixel…), que es el «teléfono cualquiera» de la prueba.
// - Lo que solo existe en Chromium (cámara falsa, resolución de nombres propia) abre Chromium con el viewport del dispositivo: WebKit no tiene
//   esas banderas y la prueba no probaría nada.
// - WebKit cancela las cargas de la página que se va al navegar y lo dice («Load failed», «… due to access control checks»); Chromium las
//   cancela callado. Solo ESE ruido, y solo en los 3 s después de que la página empieza a navegar, no llega a los oyentes de la prueba.
//   Cualquier otro error (o el mismo lejos de una navegación) llega igual.
// - Una prueba que comprueba algo A un ancho concreto (320 del piso, 640 de una ventana estrecha, una lista de anchos) lo pide con
//   anchoPropio(w, h) de pruebas/lib/entorno.cjs: el viewport lleva la marca ANCHO_PROPIO y aquí se respeta tal cual (el motor, el agente, la
//   escala y el toque siguen siendo los del dispositivo; con escritorioPropio el contexto queda de escritorio con ratón). Lo que vale para cualquier ancho no lo pide: mide contra window.innerWidth /
//   page.viewportSize() y corre al ancho del dispositivo (CI 45330028847: fic9cab, din9t10b y tarAK medían 320/390 a 375 y 834).
const Module = require('module');
const id = process.env.PRUEBAS_DISPOSITIVO;
if (id) {
  const disp = require('./dispositivos.cjs').de(id);
  if (!disp) { console.error(`PRUEBAS_DISPOSITIVO=${id} no existe`); process.exit(2); }
  const orig = Module._load;
  const hechos = new WeakSet();
  let deStock = new Set();
  const agenteDeStock = (ua) => deStock.has(ua);
  // forzado: el motor es Chromium porque la prueba lo necesita (no el del dispositivo): se pone el ancho, la escala y el toque, pero no el
  // agente de Safari (un Chromium que dice ser un iPad mentiría en la etiqueta del aviso, en Wallet…).
  const ANCHO_PROPIO = Symbol.for('tolatino.anchoPropio');
  const adaptar = (o = {}, forzado = false) => {
    if (o.viewport && o.viewport[ANCHO_PROPIO]) {
      // El ancho y el alto son los que la prueba pidió (sin la marca, que Playwright no necesita); lo demás sale del dispositivo como siempre.
      const { width, height } = o.viewport;
      // 'escritorio' (escritorioPropio): el contexto queda como lo pidió la prueba, un escritorio con ratón, en el motor del dispositivo.
      if (o.viewport[ANCHO_PROPIO] === 'escritorio') return { ...o, viewport: { width, height } };
      return { ...adaptar({ ...o, viewport: { width, height } }, forzado), viewport: { width, height } };
    }
    const w = o.viewport?.width ?? (o.userAgent ? 390 : 1280), esTel = w < 600, d = disp.desc;
    if (disp.tipo === 'telefono' && !esTel) return o;
    if (disp.tipo === 'escritorio' && esTel) return o;
    if (disp.tipo === 'escritorio') return { ...o, viewport: { width: d.viewport.width, height: o.viewport?.height ?? d.viewport.height } };
    const vp = disp.tipo === 'tableta' && !esTel ? { width: Math.max(d.viewport.width, d.viewport.height), height: Math.min(d.viewport.width, d.viewport.height) } : d.viewport;
    // Un descriptor de Android (Pixel) en una prueba es a propósito (dir9m: «en Android abre geo:»): el «teléfono cualquiera» es el iPhone.
    const propio = (o.userAgent && (!agenteDeStock(o.userAgent) || /Android/.test(o.userAgent))) || (forzado && !o.userAgent);
    return { ...o, viewport: vp, userAgent: propio ? o.userAgent : d.userAgent, deviceScaleFactor: d.deviceScaleFactor, isMobile: propio ? (o.isMobile ?? d.isMobile) : d.isMobile, hasTouch: d.hasTouch };
  };
  // Lo mismo cuando la página que se va tenía en vuelo el RSC de un enlace (Next lo dice así y cae a navegación normal).
  const RUIDO = /^(?:TypeError: )?Load failed$|due to access control checks\.?$|^Failed to fetch RSC payload for \S+ Falling back to browser navigation\. (?:TypeError: )?Load failed$/;
  const filtrar = (page) => {
    if (disp.motor !== 'webkit' || page.__tlFiltro) return page;
    page.__tlFiltro = true;
    // DIAGNÓSTICO (rama suelta, no se une): qué ve la página cuando una espera pasa de 12 s.
    { const vivas = new Map(), dicho = []; let ult = Date.now(), n = 0;
      page.on('request', (r) => vivas.set(r, Date.now())); for (const e of ['requestfinished', 'requestfailed']) page.on(e, (r) => { vivas.delete(r); if (e === 'requestfailed') dicho.push('FALLÓ ' + r.url().slice(-70) + ' ' + r.failure()?.errorText); });
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') dicho.push(m.text().slice(0, 260)); }); page.on('pageerror', (e) => dicho.push('PAGEERROR ' + e.message.slice(0, 260)));
      page.on('framenavigated', (f) => { if (f === page.mainFrame()) { ult = Date.now(); n = 0; global.__ultima = page; } });
      const T = setInterval(async () => { if (page.isClosed()) return clearInterval(T); if (global.__ultima !== page || Date.now() - ult < 12000 || n++ > 2) return;
        const est = await Promise.race([page.evaluate(async () => { const t0 = performance.now(); let c = 0; const k = () => { c++; requestAnimationFrame(k); }; requestAnimationFrame(k); await new Promise((r) => setTimeout(r, 1000));
          const con = [...document.querySelectorAll('body *')], hid = con.filter((e) => Object.keys(e).some((y) => y.startsWith('__react'))).length;
          return { rs: document.readyState, vis: document.visibilityState, w: innerWidth, rafEn1s: c, ms: Math.round(performance.now() - t0), nodos: con.length, conReact: hid, anim: document.getAnimations().filter((x) => x.playState === 'running').length, texto: document.body.innerText.replace(/\s+/g, ' ').slice(0, 260) }; }), new Promise((r) => setTimeout(() => r('la página no contesta en 6 s'), 6000))]).catch((e) => 'evaluate: ' + e.message.slice(0, 200));
        console.log('  DIAG ' + page.url() + ' ' + JSON.stringify(est) + ' · abiertas: ' + [...vivas].map(([r, t]) => r.url().slice(-60) + ' ' + Math.round((Date.now() - t) / 1000) + 's').slice(0, 8).join(' | ') + ' · dijo: ' + dicho.slice(-6).join(' | ')); }, 4000); T.unref(); }
    let nav = 0;
    page.on('request', (r) => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) nav = Date.now(); });
    page.on('framenavigated', (f) => { if (f === page.mainFrame()) nav = Date.now(); });
    // La respuesta del documento de la última navegación: si «load» no sale pero la página ya está, goto devuelve ESTA (no null), para que
    // la prueba pueda mirar su status (neg9n20 en el iPad, confirmación 44685003383).
    let docResp = null;
    page.on('response', (r) => { try { if (r.request().isNavigationRequest() && r.frame() === page.mainFrame()) docResp = r; } catch { /* marco ido */ } });
    const ruido = (txt) => RUIDO.test(String(txt).trim()) && Date.now() - nav < 3000;
    // WebKit no saca capturas de más de 32767 px de alto (una página larga a 375 de ancho): la captura es para mirar, no es la prueba; va la de la pantalla.
    // Tras una acción, la app a veces navega sola (vuelve a la cola); si la prueba hace goto en ese instante, WebKit lo corta («interrupted by another
    // navigation») donde Chromium deja ganar al goto. La prueba quiere ir a SU dirección: se espera a que la otra termine y se va otra vez (una vez).
    // A veces el goto de WebKit se queda sin empezar (ni respuesta ni cambio de dirección: silla3d, tras tocar una insignia que no hace nada) y
    // vence a los 30 s; Chromium nunca. Si la página sigue donde estaba, se vuelve a ir una vez y se dice en la salida. Si sí llegó y lo que
    // falta es la carga, es un error de verdad y se queda.
    const ir = page.goto.bind(page);
    page.goto = async (u, o) => {
      const antes = page.url(); docResp = null;
      try { return await ir(u, o); } catch (e) {
        if (/interrupted by another navigation/.test(e.message)) { await page.waitForLoadState('load').catch(() => {}); return ir(u, o); }
        if (e.name === 'TimeoutError' && page.url() === antes && antes !== u) { console.log(`  · webkit: la navegación a ${u} no empezó en 30 s; otra vez`); return ir(u, o); }
        // La página sí llegó pero «load» no salió en 30 s (silla3d, app8a, evt6b-6c en el SE y el iPad; Chromium nunca): se dice en qué estaba
        // (estado del documento, imágenes sin terminar, qué recursos siguen abiertos) y se va otra vez UNA vez. Si vuelve a pasar, es un error.
        if (e.name === 'TimeoutError') {
          const est = await page.evaluate(() => ({ rs: document.readyState, img: [...document.images].filter((i) => !i.complete).map((i) => i.currentSrc || i.src).slice(0, 4),
            // Lo que la página pidió y todavía no terminó (las entradas de performance solo aparecen al terminar): fondos CSS, scripts y hojas.
            sinFin: (() => { const hechos = new Set(performance.getEntriesByType('resource').map((r) => r.name));
              const pedidos = [...document.querySelectorAll('*')].flatMap((el) => [...getComputedStyle(el).backgroundImage.matchAll(/url\("?([^")]+)"?\)/g)].map((m) => new URL(m[1], location.href).href))
                .concat([...document.scripts].map((x) => x.src), [...document.querySelectorAll('link[rel=stylesheet],link[rel=preload]')].map((x) => x.href)).filter((u) => u && !u.startsWith('data:'));
              return [...new Set(pedidos)].filter((u) => !hechos.has(u)).slice(0, 6); })(), iframes: document.querySelectorAll('iframe').length })).catch((x) => ({ error: String(x.message).slice(0, 120) }));
          // Si la página ya está (el documento terminó de leerse) y lo único sin terminar son fotos de afuera (pexels de la semilla) o el script
          // «nomodule» que un navegador moderno nunca baja, la prueba sigue: «load» no es lo que prueba, y lo que sí prueba lo espera ella.
          const soloRuido = est.rs && est.rs !== 'loading' && (est.sinFin ?? []).every((x) => !x.startsWith(new URL(u, page.url()).origin) || /\/polyfills-[^/]+\.js$/.test(x));
          console.log(`  · webkit: «load» de ${u} no salió en 30 s (en ${page.url()}): ${JSON.stringify(est)}; ${soloRuido ? 'la página ya está: sigue' : 'otra vez'}`);
          if (soloRuido) return docResp && docResp.url().split('#')[0] === page.url().split('#')[0] ? docResp : null;
          return ir(u, o);
        }
        throw e;
      }
    };
    // waitForURL espera «load» (lo de arriba): si ya se llegó a la dirección y lo único que falta es esa «load» que WebKit no da, la prueba
    // sigue (ayu4z en el iPad: /viaje/V-…/ayuda). Si no se llegó a la dirección, el error se queda.
    const aUrl = page.waitForURL.bind(page);
    page.waitForURL = async (url, o = {}) => {
      try { return await aUrl(url, o); } catch (e) {
        if (e.name !== 'TimeoutError' || (o.waitUntil && o.waitUntil !== 'load')) throw e;
        const llego = await aUrl(url, { waitUntil: 'commit', timeout: 1000 }).then(() => true, () => false);
        const rs = await page.evaluate(() => document.readyState).catch(() => 'loading');
        if (!llego || rs === 'loading') throw e;
        console.log(`  · webkit: «load» de ${page.url()} no salió (waitForURL); la página ya está (${rs}): sigue`);
      }
    };
    // WebKit móvil (el iPad) no tiene rueda del ratón: se desplaza la página, que es lo que hace el dedo.
    const rueda = page.mouse.wheel.bind(page.mouse);
    page.mouse.wheel = async (dx, dy) => { try { return await rueda(dx, dy); } catch (e) { if (!/not supported in mobile WebKit/.test(e.message)) throw e; await page.evaluate(([x, y]) => window.scrollBy(x, y), [dx, dy]); } };
    // Escribir antes de hidratar (evt6a, cre9h, apl9n7 en el SE y el iPad): WebKit da la página por cargada antes de que React conecte el campo;
    // el valor queda pintado pero el estado de React vacío (el botón sigue apagado). Antes de cada fill en WebKit se espera a que ESE campo tenga
    // sus props de React (máx. 10 s). Se parcha una vez el prototipo del Locator; solo actúa en las páginas de WebKit.
    const LP = Object.getPrototypeOf(page.locator('body'));
    if (!LP.__tlFill) {
      const fill = LP.fill;
      LP.fill = async function (v, o) {
        if (this.page().__tlFiltro) await this.evaluate((el) => new Promise((r) => { const t0 = Date.now(); const k = () => (Object.keys(el).some((x) => x.startsWith('__reactProps')) || Date.now() - t0 > 10000 ? r() : setTimeout(k, 100)); k(); }), null, { timeout: 15000 }).catch(() => {});
        return fill.call(this, v, o);
      };
      LP.__tlFill = true;
      // DIAGNÓSTICO 2: un clic que no llega en 6 s dice cuadro a cuadro qué hace el botón y qué pasa al insistir.
      const click = LP.click;
      LP.click = async function (o = {}) {
        if (o.timeout || o.trial || o.force) return click.call(this, o);
        try { return await click.call(this, { ...o, timeout: 8000 }); } catch (e) {
          if (e.name !== 'TimeoutError') throw e;
          const pg = this.page(), el = this;
          console.log('  DIAG2 clic sin llegar: ' + e.message.replace(/\s+/g, ' ').slice(0, 1500));
          const med = async (n) => console.log('  DIAG2 ' + n + ' ' + JSON.stringify(await Promise.race([el.evaluate(async (x) => { const R = [], M = {}; let nm = 0; const mo = new MutationObserver((l) => { nm += l.length; for (const m of l) { const k = m.type + ':' + (m.target.id || m.target.className || m.target.nodeName).toString().slice(0, 40) + ':' + (m.attributeName || ''); M[k] = (M[k] || 0) + 1; } }); mo.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
            const t0 = performance.now(); let c = 0; await new Promise((r) => { const k = () => { const b = x.getBoundingClientRect(); const s = [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 100) / 100).join(','); if (R[R.length - 1] !== s) R.push(s); c++; performance.now() - t0 < 2000 ? requestAnimationFrame(k) : r(); }; requestAnimationFrame(k); setTimeout(r, 4000); }); mo.disconnect();
            const b = x.getBoundingClientRect(), p = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { cuadros: c, cajas: R.length, R: R.slice(0, 8), mutaciones: nm, M: Object.entries(M).slice(0, 8), conectado: x.isConnected, scroll: [scrollX, scrollY, innerWidth, innerHeight, document.documentElement.scrollHeight], encima: p ? (p === x || x.contains(p) ? 'el botón' : p.outerHTML.slice(0, 160)) : 'fuera de la vista', foco: document.hasFocus(), anim: document.getAnimations().map((z) => z.playState + ':' + (z.animationName || z.transitionProperty)).slice(0, 6) }; }), new Promise((r) => setTimeout(() => r('no contesta'), 8000))]).catch((x) => String(x.message).slice(0, 200))));
          await med('caja');
          const prueba = async (n, f) => { const t = Date.now(); const r = await f().then(() => 'sí', (x) => 'no: ' + x.message.replace(/\s+/g, ' ').slice(0, 300)); console.log('  DIAG2 ' + n + ' → ' + r + ' en ' + (Date.now() - t) + ' ms'); return r === 'sí'; };
          await prueba('traer a la vista a mano', () => el.evaluate((x) => x.scrollIntoView({ block: 'center' })));
          if (!await prueba('ensayo tras centrar', () => click.call(el, { trial: true, timeout: 5000 }))) { await pg.bringToFront(); if (!await prueba('ensayo tras traer la página al frente', () => click.call(el, { trial: true, timeout: 5000 }))) await prueba('ensayo tras captura', async () => { await pg.screenshot(); await click.call(el, { trial: true, timeout: 5000 }); }); }
          await med('caja al final');
          return click.call(this, { ...o, timeout: 12000 });
        }
      };
    }
    const shot = page.screenshot.bind(page);
    // WebKit espera las fuentes antes de la captura y, en una página cuyo «load» nunca sale (el polyfills «nomodule», ver arriba), se queda ahí
    // 30 s (noc4d, silla3d en el SE y el iPad). La captura es un registro, no lo que la prueba comprueba: se anota y la prueba sigue.
    page.screenshot = async (o = {}) => { try { return await shot(o); } catch (e) {
      if (o.fullPage && /larger than 32767/.test(e.message)) return shot({ ...o, fullPage: false });
      if (e.name === 'TimeoutError' && /waiting for fonts/.test(e.message)) { console.log(`  · webkit: captura sin hacer (las fuentes no terminan en ${page.url()}): sigue`); return Buffer.alloc(0); }
      throw e; } };
    const on = page.on.bind(page);
    page.on = page.addListener = (ev, fn) => {
      if (ev === 'pageerror') return on(ev, (e) => { if (!ruido(e?.message ?? e)) fn(e); });
      if (ev === 'console') return on(ev, (m) => { if (!(m.type() === 'error' && ruido(m.text()))) fn(m); });
      return on(ev, fn);
    };
    return page;
  };
  const SOLO_CHROMIUM = /^--(?:host-resolver-rules|use-fake-device-for-media-stream|use-fake-ui-for-media-stream|use-file-for-fake-video-capture)/;
  // Una prueba que abre una sesión CDP (el autenticador virtual de las llaves, llave8d) solo corre en Chromium: WebKit no tiene CDP.
  const usaCDP = (() => { try { return /\bnewCDPSession\(/.test(require('fs').readFileSync(process.argv[1], 'utf8')); } catch { return false; } })();
  Module._load = function (request, ...r) {
    const pw = orig.call(this, request, ...r);
    if (request !== 'playwright' && request !== 'playwright-core') return pw;
    if (hechos.has(pw)) return pw;
    hechos.add(pw);
    deStock = new Set(Object.values(pw.devices).map((x) => x.userAgent));
    for (const nombre of ['chromium', 'webkit']) {
      const original = pw[nombre].launch.bind(pw[nombre]);
      pw[nombre].launch = async (opts = {}) => {
        const necesitaChromium = usaCDP || (opts.args ?? []).some((a) => SOLO_CHROMIUM.test(a));
        const motor = necesitaChromium ? 'chromium' : disp.motor;
        // Los argumentos de Chromium (cámara falsa, resolución de nombres) no existen en WebKit.
        const o = motor === 'webkit' ? { ...opts, args: undefined, channel: undefined } : opts;
        if (nombre !== motor) return pw[motor].launch(o); // ya envuelto: adapta sus contextos una sola vez
        const b = await original(o);
        const nc = b.newContext.bind(b);
        b.newContext = async (c) => {
          const ctx = await nc(adaptar(c, motor !== disp.motor));
          const np = ctx.newPage.bind(ctx);
          ctx.newPage = async () => filtrar(await np());
          ctx.on('page', filtrar);
          return ctx;
        };
        b.newPage = async (c) => (await b.newContext(c)).newPage();
        return b;
      };
    }
    return pw;
  };
}
