// 1 ene (MT) · La flecha de volver nunca da vueltas (apps/web/lib/volver-atras.ts). Fallo del fundador: Urgencia → flecha → el negocio → flecha → Urgencia… sin fin.
// Por familia (comida, tienda, auto con urgencia, hogar, belleza, renta, evento, empleo), en los dos diseños (cliente.limpio encendido y apagado), teléfono y computadora:
//   A · Inicio → lista → negocio → pantalla de dentro; flecha y flecha: se sale a la lista, y el historial no crece ni una entrada.   B · por enlace directo a la de dentro.
//   C · recargando en la de dentro.   D · el «atrás» del navegador después de la flecha no regresa a la pantalla que se dejó.
//   H · el teléfono lento: con la CPU frenada, y con un retroceso que tarda más (o casi lo mismo) que la espera, se vuelve igual y a la pestaña pedida.
//   I · la pestaña pedida aguanta que la vuelta cargue la página entera: tocando con prisa (antes de que Next marque la entrada) y llegando a la de dentro con una carga entera.
//   E · la pestaña del negocio que pide la pantalla de dentro (?tab=) sigue.   F · la solicitud enviada (/pre) y una dos niveles adentro.   G · el panel: cerrar un detalle no suma entradas.
// Uso: node pruebas/e2e/volver-sin-vueltas.cjs   (base y app arriba; MOTOR=webkit la corre en el motor del iPhone; SOLO=nuevo, siempre o panel, una parte; FRENO=10 frena la CPU en toda la prueba).
const ENT = require('../lib/entorno.cjs');
const PW = require('playwright'); const { execSync } = require('child_process');
const NN = require('../lib/negocio-nuevo.cjs'); const { hidratado } = require('../lib/hidratado.cjs');
const B = ENT.B, TEL = NN.telLibre(), FL = 'cliente.limpio';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
let n = 0; const mal = [], ok = (c, m) => { if (c) { n++; console.log('  ✓', m); } else { mal.push(m); console.log('  ✗', m); } };
// La CPU del navegador, tantas veces más lenta (solo Chromium). FRENO=10 corre TODA la prueba así.
const FRENO = Number(process.env.FRENO) || 1, frena = async (p, rate) => { if (!process.env.MOTOR || process.env.MOTOR === 'chromium') await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate }); };
const ruta = (p) => new URL(p.url()).pathname, largo = (p) => p.evaluate(() => history.length);
const llega = (p, f, ms = FRENO > 1 ? 60000 : 12000) => p.waitForURL((u) => f(u.pathname, u), { timeout: ms, waitUntil: 'commit' }).then(() => true, () => false);
// Ir como lo hace un toque: por el enrutador de la app, sin recargar.
const ir = async (p, h) => { const q = new URL(h, B).pathname; await p.evaluate((x) => window.next.router.push(x), h); if (!(await llega(p, (r) => r === q))) throw new Error(`no abrió ${h}: sigue en ${p.url()}`); await flecha(p); };
// En la computadora de siempre, la flecha lleva el nombre de a dónde va: el negocio (apartar, la vacante) o «EVENTOS EN HAZLETON».
const FLECHA = `[aria-label^="Volver"]:not([data-pieza="volver-arriba"]):visible, [aria-label="Eventos"]:visible, button:has-text("Volver"):visible, button:has-text("EVENTOS EN"):visible, ${sql(`select string_agg(quote_ident(name), '|') from businesses where id in ('ferreteria-central', (select business_id from job_postings where status = 'live' order by id limit 1))`).split('|').map((s) => `button:text-is("${s.replace(/"/g, '')}"):visible`).join(', ')}`;
const flecha = async (p) => { const l = p.locator(FLECHA).first(); await hidratado(l); await p.waitForTimeout(150); return l; };
// La dirección cambia antes que el dibujo: se da por vuelta cuando la flecha que se tocó ya no está (la pantalla de antes se fue).
const vuelve = async (p) => { const antes = ruta(p), f = await (await flecha(p)).elementHandle(); await f.click(); await llega(p, (r) => r !== antes); await p.waitForFunction((e) => !e.isConnected, f, { timeout: 8000 }).catch(() => null); await p.waitForTimeout(350); return ruta(p); };
// Un toque antes de que la página esté viva se pierde: se espera a que algo suyo ya responda.
const viva = async (p) => { await p.waitForFunction(() => window.next?.router); await hidratado(p.locator('button:visible').first()); await p.waitForTimeout(150); };
const renta = sql(`select min(id) from items where business_id = 'renta-camionetas-hzl' and module = 'renta' and sell and status = 'live' and removed_at is null`);

const evento = sql(`select e.slug from events e join event_dates d on d.event_id = e.id where e.status = 'live' and d.starts_at > now() + interval '1 day' order by d.starts_at, e.slug limit 1`);
const vacante = sql(`select business_id || '/empleo/' || id from job_postings where status = 'live' order by id limit 1`), negV = vacante.split('/')[0];
const FAM = [
  ['comida', '/c/comida', 'el-fogon', '/n/el-fogon/resena'],
  ['tienda', '/c/tiendas', 'ferreteria-central', '/n/ferreteria-central/apartar'],
  ['auto · urgencia', '/c/autos', 'gruas-el-primo', '/emergencia?r=auto&b=gruas-el-primo'],
  ['hogar · urgencia', '/c/hogar', 'destapes-express', '/emergencia?b=destapes-express'],
  ['belleza', '/c/belleza', 'barberia-quisqueya', `/n/barberia-quisqueya/resena`],
  ['renta', '/c/transporte', 'renta-camionetas-hzl', `/n/renta-camionetas-hzl/rentar?a=${renta}`],
  ['evento', '/eventos', null, `/eventos/${evento}`],
  ['empleo', '/c/comida', negV, `/n/${vacante}`],
];
const slugs = Object.fromEntries(sql(`select b.id || '|' || (c.short->>'es') from businesses b join categories c on c.id = b.category_id where b.id in (${FAM.filter((f) => f[2]).map((f) => `'${f[2]}'`).join(',')})`).split('\n').map((l) => l.split('|')).map(([b, s]) => [b, '/c/' + s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')]));

(async () => {
  const antes = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = '${FL}'`).split('|');
  const br = await PW[process.env.MOTOR || 'chromium'].launch();
  const num = 'Z-8' + String(Date.now()).slice(-7);
  try {
    const c0 = await br.newContext({ locale: 'es-US' }), p0 = await c0.newPage();
    await NN.entrarComo(p0, TEL); const estado = await c0.storageState(); await c0.close();
    const yo = sql(`select id from users where phone = '+1${TEL}'`);
    // F · una solicitud ya enviada a la grúa (lo del video, sin pasar por el formulario).
    sql(`with r as (insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by, status) values ('${num}', 'pz', '${yo}', 'hzl', 'NEG-AUTO', 'auto', '{"pieza":"Llanta 225/65R17","medida":"225/65R17","n":1,"pref":"cualquiera","llanta":{"medida":"225/65R17","n":1,"pref":"cualquiera"},"svc":{"es":"Llanta","en":"Tire"}}', now() + interval '1 day', 'sent') returning id) insert into request_targets (request_id, business_id, status, notified_at) select id, 'gruas-el-primo', 'sent', now() from r`);
    FAM.push(['solicitud enviada', '/c/autos', 'gruas-el-primo', `/pre/${num}`]);
    for (const limpio of process.env.SOLO === 'panel' ? [] : process.env.SOLO === 'siempre' ? [false] : process.env.SOLO === 'nuevo' ? [true] : [true, false]) { sql(`update feature_flags set enabled = ${limpio}, scope = 'all', cities = '{}' where key = '${FL}'`); await Promise.all([390, 1440].map(async (w) => {
      const D = `${limpio ? 'nuevo' : 'de siempre'} ${w}`;
      const tab = async () => { const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: 'es-US', storageState: estado, ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) }), p = await c.newPage(); if (FRENO > 1) await frena(p, FRENO); return p; };
      // Las familias, a la vez de dos en dos.
      const cola = [...FAM], obra = async () => { for (let f; (f = cola.shift());) await familia(f).catch((e) => ok(false, `${D} · ${f[0]}: ${e.message.split('\n')[0]}`)); };
      const familia = async ([nom, , neg, dentro]) => {
        const T = `${D} · ${nom}`, lista = neg ? slugs[neg] : '/eventos', arriba = neg ? `/n/${neg}` : '/eventos', q = new URL(dentro, B).pathname, p = await tab();
        // A · desde la lista
        await p.goto(B + '/negocios'); await viva(p);
        await p.evaluate((x) => window.next.router.push(x), lista); if (!(await llega(p, (r) => r === lista))) throw new Error(`no abrió la lista ${lista}`); await viva(p); await p.waitForTimeout(400);
        if (neg) await ir(p, arriba);
        await ir(p, dentro); const h0 = await largo(p);
        ok((await vuelve(p)) === arriba, `${T}: la flecha de dentro lleva a ${arriba} (está en ${ruta(p)})`);
        if (neg) { const r = await vuelve(p); ok(r === lista, `${T}: la del negocio sale a la lista ${lista} (está en ${r})`); }
        ok((await largo(p)) === h0, `${T}: volver no añadió entradas al historial`);
        // D · el atrás del navegador sigue hacia afuera
        await p.goBack().catch(() => null); await p.waitForTimeout(300); ok(ruta(p) !== q, `${T}: el atrás del navegador no regresa a la de dentro (${ruta(p)})`);
        // B · enlace directo, y C · recargando
        for (const recarga of [false, true]) {
          const p2 = await tab();
          await p2.goto(B + (recarga && neg ? arriba : dentro)); await viva(p2); if (recarga) { if (neg) await ir(p2, dentro); await p2.reload(); await viva(p2); }
          const a = await vuelve(p2), b = neg ? await vuelve(p2) : a, k = neg ? await vuelve(p2).catch(() => 'sin flecha') : '';
          ok(a === arriba && (!neg || b === lista), `${T}: ${recarga ? 'recargada' : 'enlace directo'}, sale: ${a} → ${b}`); if (neg) ok(k !== arriba && k !== q, `${T}: y no regresa (${k})`);
          await p2.context().close();
        }
        await p.context().close();
      };
      // E · la pestaña: el negocio abierto en otra, la urgencia pide Servicios (?tab=svc) y a esa se vuelve, también en la dirección.
      const pestana = async () => {
        const p = await tab(); await p.goto(B + '/n/gruas-el-primo'); await viva(p); await flecha(p);
        await ir(p, '/emergencia?r=auto&b=gruas-el-primo'); await vuelve(p); await llega(p, (r, u) => u.searchParams.get('tab') === 'svc');
        ok(p.url().includes('tab=svc') && ruta(p) === '/n/gruas-el-primo', `${D} · pestaña: vuelve a Servicios (${p.url().replace(B, '')})`);
        const on = await p.locator('[role=tab][aria-selected=true]:visible, [aria-current=true]:visible').allInnerTexts(); ok(!on.some((t) => /resumen/i.test(t)), `${D} · pestaña: la abierta no es el resumen (${on.join(' / ')})`);
        // Entrado a mitad: el visor de fotos del negocio, dos niveles seguidos.
        await ir(p, '/n/gruas-el-primo/resena'); await ir(p, '/emergencia?r=auto&b=gruas-el-primo'); const r = await vuelve(p); ok(r === '/n/gruas-el-primo', `${D} · dos niveles adentro: la flecha va a su pantalla de arriba (${r})`);
        const h = await largo(p); const r2 = await vuelve(p); ok(r2 === slugs['gruas-el-primo'] && (await largo(p)) === h, `${D} · sin nada antes, el negocio sale a la lista de su categoría (${r2})`);
        await p.context().close();
      };
      // I · 2 ene · La causa de la pestaña perdida (3 de 6 vueltas con la CPU a 4x): al volver, la página se cargaba entera y salía «Resumen».
      const entera = async (como) => {
        const p = await tab(), URG = '/emergencia?r=auto&b=gruas-el-primo', C = `${D} · ${como}`; let cargas = 0; p.on('domcontentloaded', () => cargas++);
        if (como === 'con prisa') { await frena(p, Math.max(4, FRENO)); await p.addInitScript((u) => { if (sessionStorage.getItem('prisa')) return; const z = setInterval(() => { if (!window.next?.router || history.state?.__NA || ![...document.querySelectorAll('button')].some((e) => Object.keys(e).some((k) => k.startsWith('__reactProps')))) return; clearInterval(z); sessionStorage.setItem('prisa', '1'); window.next.router.push(u); }, 0); }, URG); }
        await p.goto(B + '/n/gruas-el-primo'); if (como !== 'con prisa') { await viva(p); await p.waitForFunction(() => history.state?.__NA); await Promise.all([p.waitForURL((u) => u.pathname === '/emergencia', { waitUntil: 'load' }), p.evaluate((u) => { location.href = u; }, URG)]); }
        // Un toque con prisa se puede perder (es otro fallo, no el de la vuelta): se vuelve a intentar desde cero.
        for (let k = 0; !(await llega(p, (r) => r === '/emergencia', 12000)) && k < 4; k++) { await p.evaluate(() => sessionStorage.clear()); await p.goto(B + '/n/gruas-el-primo'); }
        await viva(p); await p.evaluate(() => localStorage.setItem('tl-prueba-escrito', 'sigue'));
        const h = await largo(p), f = await flecha(p), antes = cargas; await f.click(); ok(await llega(p, (r, u) => r === '/n/gruas-el-primo' && u.searchParams.get('tab') === 'svc', 20000), `${C}: vuelve a Servicios (${p.url().replace(B, '')})`);
        // Con la máquina cargada tarda en colocarse en su parte: se espera a que deje el resumen y luego se exige que se quede.
        const abierta = () => p.locator('[role=tab][aria-selected=true]:visible, [aria-current=true]:visible').allInnerTexts().catch(() => ['resumen']);
        await p.waitForTimeout(1500); await viva(p); for (let k = 0; k < 40 && (await abierta()).some((x) => /resumen/i.test(x)); k++) await p.waitForTimeout(500);
        await p.waitForTimeout(1500); const L = await abierta();
        ok(cargas > antes, `${C}: la vuelta cargó la página entera, que es lo que se prueba`); ok(p.url().includes('tab=svc') && !L.some((t) => /resumen/i.test(t)), `${C}: y se queda en Servicios (${L.join(' / ')})`);
        ok((await largo(p)) === h, `${C}: sin sumar entradas`);
        ok(await p.evaluate(() => sessionStorage.getItem('tl.vuelta') === null && localStorage.getItem('tl-prueba-escrito') === 'sigue'), `${C}: la vuelta guardada se usó una vez y lo guardado en el teléfono sigue`);
        // Otra vez seguida, y adelante: la de dentro se abre y su flecha vuelve a Servicios.
        for (const paso of ['otra vez', 'adelante']) {
          if (paso === 'otra vez') await ir(p, URG); else { await p.goForward(); await llega(p, (r) => r === '/emergencia'); await flecha(p); }
          ok((await vuelve(p)) === '/n/gruas-el-primo' && await llega(p, (r, u) => u.searchParams.get('tab') === 'svc', 20000), `${C}: ${paso}, vuelve a Servicios (${p.url().replace(B, '')})`);
        }
        const r2 = await vuelve(p); ok(r2 === slugs['gruas-el-primo'], `${C}: y la siguiente flecha sale a la lista (${r2})`); await p.context().close();
      };
      // Una vuelta que no llegó a hacerse porque la persona tocó otra cosa se olvida: no cambia la pantalla a la que vaya después.
      const olvida = async () => {
        const p = await tab(); await p.addInitScript(() => { const g = History.prototype.go; History.prototype.go = function (k) { if (!window.__sordo) g.call(this, k); }; });
        await p.goto(B + '/n/gruas-el-primo'); await viva(p); await p.waitForFunction(() => history.state?.__NA); await ir(p, '/emergencia?r=auto&b=gruas-el-primo');
        await p.evaluate(() => { window.__sordo = true; }); await (await flecha(p)).click(); await p.waitForTimeout(300); const hubo = await p.evaluate(() => sessionStorage.getItem('tl.vuelta') !== null);
        await p.evaluate(() => window.next.router.push('/negocios')); await llega(p, (r) => r === '/negocios'); await p.waitForTimeout(500);
        ok(hubo && await p.evaluate(() => sessionStorage.getItem('tl.vuelta') === null), `${D} · olvida: al tocar otra cosa, la vuelta guardada se descarta`);
        await p.evaluate(() => { window.__sordo = false; history.go(-2); }); await llega(p, (r) => r === '/n/gruas-el-primo'); await p.waitForTimeout(1500); ok(!p.url().includes('tab='), `${D} · olvida: y el negocio se abre como estaba (${p.url().replace(B, '')})`);
        await p.context().close();
      };
      // Si el navegador rescata la página de su memoria, sigue como estaba: no se recarga (se perdería lo escrito) y la vuelta guardada se descarta.
      const rescatada = async () => {
        const p = await tab(); await p.goto(B + '/n/gruas-el-primo'); await viva(p); let cargas = 0; p.on('domcontentloaded', () => cargas++);
        const q = await p.evaluate(() => { window.__escrito = 'sigue'; sessionStorage.setItem('tl.vuelta', JSON.stringify({ i: history.state.tlI, a: '/n/gruas-el-primo?tab=svc', t: Date.now() })); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); return sessionStorage.getItem('tl.vuelta'); });
        await p.waitForTimeout(1500); ok(q === null && cargas === 0 && await p.evaluate(() => window.__escrito === 'sigue'), `${D} · rescatada de la memoria: no se recarga y la vuelta se descarta`); await p.context().close();
      };
      // H · 2 ene (main en rojo, 53236567822) · El teléfono lento. El retroceso de la flecha tarda lo que se pide; la CPU, frenada 6 veces.
      const lento = async (tarda) => {
        const p = await tab(); await p.addInitScript((ms) => { const g = History.prototype.go; History.prototype.go = function (k) { setTimeout(() => g.call(this, k), ms); }; }, tarda);
        await frena(p, Math.max(6, FRENO));
        // Aquí se mira la vuelta, no el toque recién abierta la página (eso lo miran las demás): se empieza con el enrutador montado (__NA).
        await p.goto(B + '/n/gruas-el-primo'); await viva(p); await p.waitForFunction(() => history.state?.__NA); await p.evaluate(() => window.next.router.push('/emergencia?r=auto&b=gruas-el-primo')); ok(await llega(p, (r) => r === '/emergencia', 40000), `${D} · lento ${tarda}: el toque abre la urgencia`);
        const h = await largo(p); await (await flecha(p)).click(); await p.waitForTimeout(tarda + 1500);
        ok(await llega(p, (r, u) => r === '/n/gruas-el-primo' && u.searchParams.get('tab') === 'svc', 40000), `${D} · lento ${tarda}: vuelve a Servicios (${p.url().replace(B, '')})`);
        const on = p.locator('[role=tab][aria-selected=true]:visible, [aria-current=true]:visible'); await p.waitForTimeout(1500); const L = await on.allInnerTexts(); ok(p.url().includes('tab=svc') && !L.some((t) => /resumen/i.test(t)), `${D} · lento ${tarda}: y se queda ahí, no en el resumen (${L.join(' / ')})`);
        ok((await largo(p)) === h, `${D} · lento ${tarda}: sin sumar entradas`); await p.context().close();
      };
      await Promise.all([obra(), obra(), pestana().catch((e) => ok(false, `${D} · pestaña: ${e.message.split('\n')[0]}`))]);
      for (const como of ['con prisa', 'por otra carga']) await entera(como).catch((e) => ok(false, `${D} · ${como}: ${e.message.split('\n')[0]}`));
      await olvida().catch((e) => ok(false, `${D} · olvida: ${e.message.split('\n')[0]}`));
      await rescatada().catch((e) => ok(false, `${D} · rescatada: ${e.message.split('\n')[0]}`));
      for (const ms of [2500, 6000]) await lento(ms).catch((e) => ok(false, `${D} · lento ${ms}: ${e.message.split('\n')[0]}`));
    })); }
    // G · el panel, en el teléfono: la flecha de una herramienta vuelve a la lista sin sumar entradas.
    const telD = sql(`select u.phone from business_members m join users u on u.id = m.user_id where m.business_id = 'gruas-el-primo' and m.kind = 'owner' and m.status = 'active' limit 1`).replace('+1', '');
    const cp = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-US', isMobile: true, hasTouch: true }), pp = await cp.newPage(); await NN.entrarComo(pp, telD);
    await pp.goto(B + '/panel/gruas-el-primo/vendes'); await hidratado(pp.getByText('Servicios', { exact: true }).filter({ visible: true }).first());
    await pp.evaluate(() => window.next.router.push('/panel/gruas-el-primo/vendes/servicios')); await llega(pp, (r) => r.endsWith('/servicios'));
    const at = pp.locator('[aria-label="Atrás"]:visible, [aria-label="Volver"]:visible, button:has-text("Volver"):visible').first(); await hidratado(at); const hp = await largo(pp); await at.click(); await llega(pp, (r) => r.endsWith('/vendes')); await pp.waitForTimeout(300);
    ok(ruta(pp) === '/panel/gruas-el-primo/vendes' && (await largo(pp)) === hp, `panel: la flecha de Servicios vuelve a la lista sin sumar entradas (${ruta(pp)}, ${hp} → ${await largo(pp)})`);
    await cp.close();
  } finally {
    sql(`set session_replication_role = replica; delete from request_targets where request_id in (select id from service_requests where number = '${num}'); delete from service_requests where number = '${num}'`);
    sql(`update feature_flags set enabled = ${antes[0]}, scope = '${antes[1]}', cities = '${antes[2]}' where key = '${FL}'`);
    await br.close();
  }
  console.log(mal.length ? `\n✗ ${mal.length} fallas, ${n} bien` : `\n✓ volver-sin-vueltas: ${n} comprobaciones`); process.exit(mal.length ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
