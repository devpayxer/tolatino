// 11 dic (9dd-5; decisión BN; plan doordash-drive.md §7) · La SEGUNDA ETAPA del reparto, APAGADA (platform_config «reparto_etapa» = 1, migración 0410): el repartidor
// independiente de To'Latino, Envíos y Mandao (con la llamada oculta, el chat del cliente y «Cobrar ahora») no se ven, no se encienden y no hacen nada; el repartidor FIJO
// del negocio entrega como siempre. De punta a punta contra el servidor servido y SU base (Chromium; 390 × 844 y 1280):
//   0. Preparar en la etapa 2 (la de las pruebas): los siete interruptores ENCENDIDOS en su fila (peor caso: encendidos y aun así cerrados), los números de las acciones de
//      servidor que se van a llamar directo (como las llamaría quien no usa la pantalla) y el contraste: con la etapa 2 sí se ve Mandao, Envíos, el alta y «Sistema › Flags».
//   1. Etapa 1 («como producción»): la base cuenta apagados los siete aunque su fila diga que no (flag_en_ciudad y flag_para); uno que no es de la segunda etapa sigue igual.
//   2. Las entradas no aparecen: /mandao dice «llega pronto» y no abre el asistente; el link /envio/… no abre; el panel no tiene Envíos; Mi cuenta no ofrece «Reparte con
//      To'Latino» y la app del Repartidor no ofrece el alta; el Super Admin ve los siete como «Segunda etapa», sin interruptor.
//   3. Las acciones rechazan aunque se llamen directo: las rutas de subida y de llamada (403) y las acciones de servidor de Mandao, «Cobrar ahora» y el alta; y el Super Admin
//      con la pantalla vieja (abierta con la etapa 2) no puede encender un interruptor de la segunda etapa.
//   4. La base no deja encenderlos a mano; apagar siempre se puede.
//   5. El FIJO entrega normal con la etapa 1: el dueño invita a Juan, Juan entra al equipo, Marisol pide a domicilio en efectivo, el negocio acepta y asigna, Juan recoge,
//      llega, cobra y entrega; el cliente ve «Juan llegó con tu pedido».
// Al terminar, pase lo que pase, la etapa y los siete interruptores vuelven a como estaban. Uso: PRUEBAS_URL=… PRUEBAS_SALIDA=… PRUEBAS_DB_CONT=… node pruebas/e2e/etapa1.cjs  (CAPE1=carpeta de capturas)
const ENT = require('../lib/entorno.cjs');
require('../lib/negocio-nuevo.cjs').sinTopeDePedidos('5705550122'); // lo que Marisol pidió en otras pruebas no cuenta en su tope de hoy (24 dic)
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const OUT = process.env.CAPE1 || path.join(ENT.S, 'cap', 'etapa1'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B, BIZ = 'sabor-dominicano', P = '/panel/' + BIZ;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const sqlFalla = (q) => { try { execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['ignore', 'pipe', 'pipe'] }); return null; } catch (e) { return String(e.stderr || e.message); } };
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await esp(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await esp(300); } return false; };
const texto = async (p) => (await p.innerText('body').catch(() => '')).replace(/\s+/g, ' ');
const contiene = (p, t, ms = 12000) => espera(async () => (t instanceof RegExp ? t.test(await texto(p)) : (await texto(p)).includes(t)), ms);
const boton = (p, t) => p.locator('button, [role=button]').filter({ hasText: t instanceof RegExp ? t : new RegExp(`^${t}$`) });
const SEIS = ['reparto.independientes', 'reparto.envios', 'reparto.mandao', 'reparto.llamada_oculta', 'reparto.chat_cliente', 'repartidor.cobrar_ahora', 'repartidor.dinero'];
const LISTA = SEIS.map((k) => `'${k}'`).join(', ');
const ADM = '5705550199', MARISOL = "(select id from users where phone='+15705550122')", DUENO = '5705550133', JUAN_TEL = '5705550166', NUEVA = '5705550177', MARI = '5705550122';
const setEtapa = (e) => sql(`update platform_config set value = '${e}'::jsonb, updated_at = now() where key = 'reparto_etapa'`);
const shot = async (p, nombre, w) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `${nombre}-${w}.png`), fullPage: true }); };
const t0 = Date.now();

// El número de una acción de servidor, leído de los archivos que la pantalla ya cargó (así la llamaría quien no usa la pantalla), y la llamada directa con la sesión de la página.
const ids = async (p, nombres) => {
  const urls = await p.evaluate(() => [...new Set([...document.querySelectorAll('script[src]')].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /\.js(\?|$)/.test(u))))]);
  const out = {};
  for (const u of urls) {
    const t = await p.evaluate(async (x) => (await fetch(x)).text().catch(() => ''), u);
    for (const nombre of nombres) { if (out[nombre]) continue; const m = new RegExp(`"([0-9a-f]{40,})"[^"]{0,120}?"${nombre}"`).exec(t) ?? new RegExp(`"${nombre}"[^"]{0,120}?"([0-9a-f]{40,})"`).exec(t); if (m) out[nombre] = m[1]; }
  }
  return out;
};
const llamar = (p, id, args) => p.evaluate(async ([id, args]) => { const r = await fetch(location.pathname, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return { st: r.status, t: await r.text() }; }, [id, args]);
const rechazo = (r) => r.st === 200 && /"ok":false/.test(r.t) && /segunda etapa|second stage|pronto|coming soon|Entra para seguir|Sign in to continue/i.test(r.t);

(async () => {
  const etapa0 = sql(`select value #>> '{}' from platform_config where key = 'reparto_etapa'`);
  const flags0 = sql(`select key || '|' || enabled::text || '|' || scope || '|' || coalesce(array_to_string(cities, ','), '') from feature_flags where key in (${LISTA}) order by key`).split('\n').filter(Boolean);
  const quitados = []; // id|status|online de los repartidores que el paso 5 quita (restaurarBase los devuelve)
  const restaurarBase = () => {
    try {
      setEtapa(Number(etapa0) >= 2 ? 2 : 1); // solo lo justo para devolver los interruptores como estaban
      for (const l of flags0) { const [k, e, s, c] = l.split('|'); sql(`update feature_flags set enabled = ${e}, scope = '${s}', cities = '{${c}}' where key = '${k}'`); }
      setEtapa(Number(etapa0) || 1); // la etapa que encontró, no una fija
    } catch (e) { console.error('no se pudo restaurar la etapa', e.message); }
    try {
      sql(`update delivery_settings set delivery=false, pay_cash_delivery=false where business_id='${BIZ}'`); sql(`update business_hours set ranges='[["11:00","21:00"]]'::jsonb where business_id='${BIZ}' and module=''`);
      sql(`update delivery_drivers set status = 'removed', removed_at = coalesce(removed_at, now()), removed_reason = coalesce(removed_reason, 'prueba etapa1'), online = false where phone = '+1${JUAN_TEL}' and status <> 'removed'`);
    } catch {}
    // Los repartidores que el paso 5 quitó vuelven como estaban (CI 50083752591: perm-panel-miembro, después en la misma parte, no encontraba ningún
    // repartidor activo de la semilla). Uno por uno: si alguno ya no puede volver (su número se volvió a usar), se dice y siguen los demás.
    for (const l of quitados) {
      const [id, st, on] = l.split('|');
      try { sql(`update delivery_drivers set status = '${st}', removed_at = null, removed_reason = null, online = ${on} where id = ${id} and status = 'removed' and removed_reason = 'prueba etapa1'`); }
      catch (e) { console.error(`no se pudo devolver el repartidor ${id}`, e.message); }
    }
  };
  let br = null; const err = [];
  try {
    ok(etapa0 === '2', `la base de pruebas está en la etapa 2 (la semilla 0067): ${etapa0}`);
    // ── 0. Preparar en la etapa 2: los siete ENCENDIDOS en su fila ──
    sql(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key in (${LISTA})`);
    ok(sql(`select count(*) from feature_flags where key in (${LISTA}) and enabled`) === '7', 'los siete interruptores de la segunda etapa están ENCENDIDOS en su fila (peor caso)');
    ok(SEIS.every((k) => sql(`select flag_en_ciudad('${k}', 'hzl')`) === 't'), 'con la etapa 2, la base los cuenta encendidos (como hasta hoy)');
    br = await chromium.launch();
    const movil = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-US' }, escritorio = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'es-US' };
    const nueva = async (dev, tag) => { const c = await br.newContext(dev); const p = await c.newPage(); p.on('pageerror', (e) => err.push(tag + ' ' + e.message)); return p; };
    sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${NUEVA}', now(), 'Nora', 'Prueba', 'hzl', 'es', true) on conflict (phone) do update set first_name = 'Nora', home_city_id = 'hzl'`);

    // Contraste con la etapa 2: Mandao, el alta y Envíos SÍ se ven; el Super Admin enseña los interruptores con su palanca.
    const nora = await nueva(movil, 'nora'); await entrar(nora, NUEVA);
    await nora.goto(B + '/mandao'); ok(await contiene(nora, 'Mandar algo'), 'etapa 2: /mandao enseña «Mandar algo»');
    const idsM = await ids(nora, ['mAgregarGente']); ok(!!idsM.mAgregarGente, 'se encontró el número de la acción mAgregarGente en lo que cargó /mandao');
    await nora.goto(B + '/cuenta'); ok(await contiene(nora, "Reparte con To'Latino"), "etapa 2: Mi cuenta ofrece «Reparte con To'Latino»");
    await nora.goto(B + '/repartidor'); ok(await contiene(nora, 'Reparte como independiente'), 'etapa 2: la app del Repartidor ofrece el alta del independiente');
    const idsR = await ids(nora, ['repCobrarAhora', 'repAltaVehiculo', 'repCuentaPagos']); ok(!!idsR.repCobrarAhora && !!idsR.repAltaVehiculo && !!idsR.repCuentaPagos, 'se encontraron los números de repCobrarAhora, repAltaVehiculo y repCuentaPagos en lo que cargó /repartidor');
    const dueno = await nueva(escritorio, 'dueno'); await entrar(dueno, DUENO);
    const r2 = await dueno.goto(B + P + '/envios'); ok(r2 && r2.status() === 200 && await contiene(dueno, 'Envíos'), 'etapa 2: el panel tiene Envíos');
    const adm = await nueva(escritorio, 'adm'); await entrar(adm, ADM);
    await adm.goto(B + '/admin/sistema/flags'); await adm.getByText(/reparto\.mandao/).first().waitFor();
    ok(!(await contiene(adm, 'SEGUNDA ETAPA', 800)), 'etapa 2: el Super Admin no marca ninguno como «Segunda etapa»');

    // ── 1. La etapa 1 («como producción»): los siete, encendidos en su fila, cuentan APAGADOS ──
    setEtapa(1);
    ok(sql(`select reparto_etapa_actual()`) === '1', 'la etapa vigente es 1');
    const UIND = sql(`select id from users where phone = '+1${NUEVA}'`);
    ok(SEIS.every((k) => sql(`select flag_en_ciudad('${k}', 'hzl')`) === 'f'), 'etapa 1: flag_en_ciudad dice apagado en los siete, aunque su fila diga encendido');
    ok(SEIS.every((k) => sql(`select flag_para('${k}', '${UIND}')`) === 'f'), 'etapa 1: flag_para (por persona) dice apagado en los siete');
    ok(sql(`select count(*) from feature_flags where key in (${LISTA}) and enabled`) === '7', 'las filas siguen encendidas: lo que cierra es la etapa, no el borrado');
    ok(sql(`select flag_en_ciudad('app.errores', 'hzl')`) === 't', 'un interruptor que no es de la segunda etapa (app.errores) sigue igual');
    ok(sql(`select repartidor_dinero_on('${UIND}')`) === 'f', 'etapa 1: repartidor_dinero_on (el dinero del independiente, repartidor.dinero) dice apagado aunque su fila esté encendida');

    // ── 2. Las entradas no aparecen ──
    console.log('2 · Las entradas');
    await nora.goto(B + '/mandao'); ok(await contiene(nora, 'Mandao llega pronto'), 'etapa 1: /mandao dice «Mandao llega pronto»');
    ok(!(await contiene(nora, 'Mandar algo', 600)) && !(await contiene(nora, 'TU GENTE', 300)), 'etapa 1: no hay asistente ni «Tu gente»');
    await shot(nora, 'mandao-pronto', 390);
    { const dsk = await nueva(escritorio, 'nora-esc'); await entrar(dsk, NUEVA); await dsk.goto(B + '/mandao'); ok(await contiene(dsk, 'Mandao llega pronto'), 'etapa 1: /mandao en computadora también dice «Mandao llega pronto»'); await shot(dsk, 'mandao-pronto', 1280); }
    const n390 = sql(`select count(*) from mandao_contacts where user_id = '${UIND}'`);
    await nora.goto(B + '/envio/AAAAAAAAAAAAAAAAAAAAAA'); ok(await contiene(nora, 'Este link ya no abre'), 'etapa 1: el link /envio/… no abre («Este link ya no abre»)');
    await nora.goto(B + '/cuenta'); await esp(1200); ok(!(await contiene(nora, "Reparte con To'Latino", 600)), "etapa 1: Mi cuenta no ofrece «Reparte con To'Latino»");
    await nora.goto(B + '/repartir'); ok(!(await contiene(nora, 'Reparte como independiente', 800)), 'etapa 1: /repartir no lleva a un alta');
    await nora.goto(B + '/repartidor'); ok(await contiene(nora, 'Para repartir, entra al equipo del negocio') && !(await contiene(nora, 'Reparte como independiente', 600)), 'etapa 1: la app del Repartidor solo enseña lo del fijo (entrar con el código del negocio)');
    await shot(nora, 'repartidor-sin-alta', 390);
    const r1 = await dueno.goto(B + P + '/envios'); ok(r1 && (r1.status() === 404 || !(await contiene(dueno, 'Cancelar el envío', 600))) && !(await dueno.locator('nav a[href$="/envios"]').count()), 'etapa 1: el panel no tiene la ruta de Envíos ni su entrada');
    await shot(dueno, 'panel-sin-envios', 1280);
    await adm.goto(B + '/admin/sistema/flags'); await adm.getByText(/reparto\.mandao/).first().waitFor();
    const etiquetas = await adm.getByText('SEGUNDA ETAPA', { exact: true }).count();
    ok(etiquetas === 7, `etapa 1: el Super Admin marca los siete como «Segunda etapa» (${etiquetas})`);
    ok(await contiene(adm, 'no se enciende mientras el reparto esté en la etapa 1'), 'dice la razón: no se enciende mientras el reparto esté en la etapa 1');
    await adm.getByText(/reparto\.mandao/).first().click({ trial: false }).catch(() => {}); await esp(500);
    ok(!(await contiene(adm, 'PORCENTAJE DE PERSONAS', 400)) && !(await vis(boton(adm, 'Guardar'))), 'y no abre el editor ni tiene palanca para encenderlo');
    await shot(adm, 'admin-flags-segunda-etapa', 1280);
    const adm2 = await nueva(movil, 'adm2'); await entrar(adm2, ADM); await adm2.goto(B + '/admin/sistema/flags'); await adm2.getByText(/reparto\.mandao/).first().waitFor(); await shot(adm2, 'admin-flags-segunda-etapa', 390);

    // ── 3. Las acciones rechazan aunque se llamen directo ──
    console.log('3 · Las acciones');
    const foto = await api(nora, '/api/mandao/foto', {}); ok(foto.st === 403 && /pronto|segunda etapa/i.test(foto.mensaje?.es ?? ''), `POST /api/mandao/foto: 403 «${foto.mensaje?.es}»`);
    const doc = await api(nora, '/api/repartidor/documento', {}); ok(doc.st === 403 && /segunda etapa/i.test(doc.mensaje?.es ?? ''), `POST /api/repartidor/documento: 403 «${doc.mensaje?.es}»`);
    const lla = await api(nora, '/api/llamada', { tramo: '1', a: 'driver' }); ok(lla.st === 403 && /segunda etapa/i.test(lla.mensaje?.es ?? ''), `POST /api/llamada: 403 «${lla.mensaje?.es}»`);
    await nora.goto(B + '/mandao');
    let r = await llamar(nora, idsM.mAgregarGente, ['Rosa Gómez', 'Rosa', '(570) 555-0188']); ok(rechazo(r), 'acción de servidor mAgregarGente (Mandao): rechaza con la etapa 1');
    ok(sql(`select count(*) from mandao_contacts where user_id = '${UIND}'`) === n390, 'y no guardó a nadie en «Tu gente»');
    r = await llamar(nora, idsR.repCobrarAhora, [500, 'tk-etapa1', 0]); ok(rechazo(r) && /segunda etapa|second stage/i.test(r.t), 'acción de servidor repCobrarAhora («Cobrar ahora»): rechaza con la etapa 1');
    ok(sql(`select count(*) from driver_payouts p where p.user_id = '${UIND}'`) === '0', 'y no se creó ningún pago');
    r = await llamar(nora, idsR.repAltaVehiculo, [{ nombre: 'Nora', tipo: 'moto', marca: 'Honda', modelo: 'Civic', anio: '2020', color: 'Gris', placa: 'ABC123', bolsa: false }]); ok(rechazo(r) && /segunda etapa|second stage/i.test(r.t), 'acción de servidor repAltaVehiculo (alta del independiente): rechaza con la etapa 1');
    ok(sql(`select count(*) from driver_profiles where user_id = '${UIND}'`) === '0', 'y no se creó ningún perfil');
    sql(`delete from driver_stripe_accounts where user_id = '${UIND}'`);
    r = await llamar(nora, idsR.repCuentaPagos, []); ok(rechazo(r) && /segunda etapa|second stage/i.test(r.t), 'acción de servidor repCuentaPagos (cuentas Stripe Connect del independiente): rechaza con la etapa 1, aunque repartidor.dinero esté encendido en su fila');
    ok(sql(`select count(*) from driver_stripe_accounts where user_id = '${UIND}'`) === '0', 'y no se creó ninguna cuenta de pagos');
    // El ajuste al libro del independiente (Super Admin): sin la segunda etapa, no entra al libro.
    const UDRV = sql(`select user_id from driver_profiles order by created_at, user_id limit 1`) || UIND; await adm.goto(B + '/admin/repartidores/' + UDRV); const idsA = await ids(adm, ['repAjuste']);
    if (idsA.repAjuste) { const L0 = sql(`select count(*) from driver_ledger`); r = await llamar(adm, idsA.repAjuste, [UDRV, '5.00', 'Prueba etapa 1', 'etapa1-aj']); ok(rechazo(r) && /segunda etapa|second stage/i.test(r.t) && sql(`select count(*) from driver_ledger`) === L0, 'acción de servidor repAjuste (libro del independiente): rechaza con la etapa 1 y no escribe en el libro'); }
    else console.log('  · repAjuste: la pantalla del 360° de un repartidor no cargó su número; solo lo cubren el guardián y su al revés');
    // La pantalla del Super Admin que se abrió con la etapa 2: confirmar el cambio con la etapa 1 ya no enciende nada (el servidor lo dice; no es la base la que contesta).
    setEtapa(2); sql(`update feature_flags set enabled = false where key = 'reparto.mandao'`);
    await adm.goto(B + '/admin/sistema/flags'); await clic(adm.getByText(/reparto\.mandao/).first()); await clic(adm.getByText('Encendido', { exact: true })); await clic(boton(adm, 'Guardar'));
    await adm.getByText('Prueba con pocas personas antes de abrirlo a todos.', { exact: true }).waitFor();
    setEtapa(1);
    await clic(adm.getByText('Prueba con pocas personas antes de abrirlo a todos.', { exact: true })); await clic(boton(adm, 'Guardar').last());
    ok(await contiene(adm, 'Esto llega en la segunda etapa'), 'Super Admin con la pantalla vieja: «Esto llega en la segunda etapa. Todavía no está disponible.»');
    ok(sql(`select enabled::text from feature_flags where key = 'reparto.mandao'`) === 'false' && sql(`select count(*) from audit_entries where action = 'sistema.flag' and target_id = 'reparto.mandao' and at > now() - interval '2 minutes'`) === '0', 'el interruptor no cambió y no quedó auditoría de un cambio que no pasó');
    await shot(adm, 'admin-flag-rechazado', 1280);

    // ── 4. La base no los deja encender a mano; apagar siempre se puede ──
    console.log('4 · La base');
    sql(`update feature_flags set enabled = false where key in (${LISTA})`);
    ok(sql(`select count(*) from feature_flags where key in (${LISTA}) and not enabled`) === '7', 'apagarlos con la etapa 1 siempre se puede');
    for (const k of SEIS) { const e = sqlFalla(`update feature_flags set enabled = true where key = '${k}'`); ok(!!e && /segunda etapa|segunda_etapa/.test(e), `${k}: la base no lo deja encender (${(e ?? '').split('\n')[0].slice(0, 80)})`); }
    ok(sqlFalla(`insert into feature_flags (key, enabled) values ('reparto.zz_prueba_etapa1', true)`) === null && true, 'una clave que no es de la segunda etapa sí se puede crear encendida');
    sql(`delete from feature_flags where key = 'reparto.zz_prueba_etapa1'`);
    ok(sql(`select count(*) from platform_config where key = 'reparto_etapa' and value = '1'::jsonb`) === '1', 'la etapa sigue en 1');
    // La clave de la etapa no la toca la app: con el rol de la app (tolatino_app) ni se cambia, ni se borra, ni se vuelve a crear; el dueño (migraciones) sí puede.
    for (const [que, q] of [['cambiarla', `update platform_config set value = '2'::jsonb where key = 'reparto_etapa'`], ['borrarla', `delete from platform_config where key = 'reparto_etapa'`]]) {
      const e = sqlFalla(`set role tolatino_app; ${q}`);
      ok(!!e && /reparto_etapa/.test(e), `el rol de la app no puede ${que}: ${(e ?? '').split('\n')[0].slice(0, 90)}`);
    }
    ok(sql(`select value #>> '{}' from platform_config where key = 'reparto_etapa'`) === '1', 'tras los intentos de la app la etapa sigue en 1');
    ok(sqlFalla(`set role tolatino_app; update platform_config set note = note where key = 'free_ops_cap'`) === null, 'las demás claves de platform_config el rol de la app sí las puede escribir (el candado es solo de reparto_etapa)');
    // 9al-5 (0442): «entorno» y «alcohol.abogado_ok» tienen su propio candado (platform_config_alcohol_abogado); la app tampoco las escribe.
    { const e = sqlFalla(`set role tolatino_app; update platform_config set note = note where key = 'entorno'`); ok(!!e && /entorno/.test(e), `el rol de la app tampoco escribe «entorno»: ${(e ?? '').split('\n')[0].slice(0, 90)}`); }

    // ── 5. El FIJO entrega normal con la etapa 1 (como rep2l, pero con la etapa cerrada) ──
    console.log('5 · El repartidor del negocio entrega con la etapa 1');
    sql(`update business_hours set ranges='[["00:00","00:00"]]'::jsonb, open=true where business_id='${BIZ}' and module=''`);
    sql(`update delivery_settings set delivery=true, pickup=true, pay_cash_delivery=true, pay_card=false, ask_tip=true, zone_mi=3, fee_cents=300, free_over_cents=4000, min_order_cents=0, travel_min=15, last_delivery_min=0, who='team', external_app=null, auto_accept=false, proof=false, pickup_code=false where business_id='${BIZ}'`);
    sql(`update businesses set modules_off = modules_off - 'delivery' where id='${BIZ}'`);
    sql(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where business_id='${BIZ}'`); sql(`update menu_settings set pause_until = null where business_id='${BIZ}'`);
    sql(`update operations set respond_by = now() - interval '1 minute' where user_id = ${MARISOL} and status = 'pending'`);
    const aQuitar = `status <> 'removed' and (user_id is null or user_id not in (select user_id from review_accounts))`;
    quitados.push(...sql(`select id || '|' || status || '|' || online::text from delivery_drivers where ${aQuitar} and phone is distinct from '+1${JUAN_TEL}'`).split('\n').filter(Boolean));
    sql(`update delivery_drivers set status = 'removed', removed_at = now(), removed_reason = 'prueba etapa1', online = false where ${aQuitar}`);
    // Los envíos (shipment) no: su repartidor sale de su tramo (trip_runs, abajo) y la base no deja cambiarlo aquí (operations_repartidor_tramo).
    sql(`update operations set driver_id = null where driver_id is not null and kind <> 'shipment'`); sql(`update trip_runs set driver_id = null where driver_id is not null`);
    const dd = await nueva({ ...escritorio, viewport: { width: 1440, height: 900 } }, 'panel'); await entrar(dd, DUENO);
    await dd.goto(B + P + '/entrega'); await dd.getByText(/TUS REPARTIDORES/).first().waitFor();
    await clic(dd.getByText('Invitar repartidor', { exact: true }));
    // Por su etiqueta: Entrega trae otros campos debajo (9al-7, la licencia de licor).
    await dd.getByLabel('NOMBRE', { exact: true }).fill('Juan Repartidor'); await dd.getByLabel('TELÉFONO · CON ESE NÚMERO ENTRA', { exact: true }).fill('(570) 555-0166');
    await clic(dd.getByText('Crear código', { exact: true })); await dd.getByText(/Dale este código: [A-Z0-9]{6}/).first().waitFor();
    const codigo = sql(`select invite_code from delivery_drivers where phone = '+1${JUAN_TEL}' and status <> 'removed'`);
    ok(/^[A-HJ-NP-Z2-9]{6}$/.test(codigo), `el dueño crea el código del equipo (${codigo}) con la etapa 1`);
    await shot(dd, 'fijo-entrega-invitar', 1280);
    const j = await nueva(movil, 'repartidor'); await entrar(j, JUAN_TEL); sql(`update users set first_name = 'Juan', last_name = 'Repartidor' where phone = '+1${JUAN_TEL}'`);
    await j.goto(B + '/repartidor'); await j.getByText(/CÓDIGO DEL NEGOCIO/).first().waitFor();
    await j.locator('input').first().fill(codigo.toLowerCase()); await clic(j.getByText('Moto', { exact: true })); await clic(j.getByText('Entrar al equipo', { exact: true }));
    await j.getByText('Desconectado', { exact: true }).first().waitFor();
    ok(sql(`select status || '|' || vehicle from delivery_drivers where phone = '+1${JUAN_TEL}' and status <> 'removed'`) === 'active|moto', 'Juan entra al equipo del negocio (moto) con la etapa 1');
    ok(!(await contiene(j, 'Reparte como independiente', 500)), 'y la app no le ofrece ser independiente');
    await clic(j.getByRole('button', { name: 'Conectarme', exact: true })); await j.getByText('Buscando pedidos', { exact: true }).first().waitFor();
    await shot(j, 'fijo-buscando', 390);
    const m = await nueva(movil, 'cliente'); await entrar(m, MARI);
    sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) select u.id, 'casa', '112 W Oak St', '18201', ST_SetSRID(ST_MakePoint(-75.9775, 40.9584), 4326)::geography, 'numero', 'hzl', false from users u where u.phone = '+15705550122' and not exists (select 1 from user_addresses a where a.user_id = u.id and a.label = 'casa')`);
    await m.goto(B + '/n/' + BIZ); await m.evaluate(() => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ 'sabor-dominicano': { at: Date.now(), lines: [{ id: '7', ch: {}, q: 1, nt: '', k: {} }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ 'sabor-dominicano': 'delivery' })); });
    await m.goto(B + '/n/' + BIZ + '/pagar'); await m.getByText(/Casa · /).first().waitFor();
    await m.locator('[data-screen-label="Checkout · barra"]').getByText(/^Enviar pedido/).click(); await m.waitForURL(/\/pedido\/\d+$/); const n1 = m.url().split('/').pop();
    const op = (c = "status||'|'||coalesce(stage,'-')") => sql(`select ${c} from operations where number='${n1}'`);
    ok(op("mode||'|'||pay_mode") === 'delivery|entrega', `Marisol pide a domicilio, efectivo (#${n1}) con la etapa 1`);
    const total = +sql(`select total_cents from operations where number = '${n1}'`);
    await dd.goto(B + P + '/hoy?det=ped:' + n1); const det = dd.locator('aside[data-screen-label="Panel v2 · detalle"]');
    await clic(det.getByText('Aceptar', { exact: true })); await dd.waitForTimeout(800);
    await dd.goto(B + P + '/hoy?det=ped:' + n1); await det.getByText(/¿QUIÉN LO LLEVA\?/).waitFor();
    ok(!(await contiene(dd, 'independientes', 400)), 'el negocio no ve «independientes» al elegir quién lo lleva');
    await shot(dd, 'fijo-asignar', 1280);
    await clic(det.getByText('Asignar', { exact: true })); await dd.getByText(/Asignado a Juan/).first().waitFor();
    ok(sql(`select d.display_name from operations o join delivery_drivers d on d.id = o.driver_id where o.number = '${n1}'`) === 'Juan Repartidor', 'el negocio se lo asigna a Juan');
    await j.goto(B + '/repartidor'); await j.getByText(`#${n1}`, { exact: false }).first().waitFor(); await clic(j.getByText(new RegExp(`#${n1} ·`)));
    await j.getByText('Recogí, voy en camino').first().waitFor();
    await clic(j.getByRole('button', { name: 'Recogí, voy en camino' })); await j.getByRole('button', { name: 'Llegué' }).first().waitFor();
    ok(op() === 'confirmed|on_the_way', 'Juan recoge: en camino');
    await clic(j.getByRole('button', { name: 'Llegué' })); await j.getByRole('button', { name: /^Cobrar \$/ }).first().waitFor();
    await m.goto(B + '/pedido/' + n1); ok(await contiene(m, /Juan llegó con tu pedido/), 'el cliente ve «Juan llegó con tu pedido»');
    ok(!(await contiene(m, 'Llamar al repartidor', 500)), 'y no hay «Llamar al repartidor» con número oculto (es de la segunda etapa)');
    await clic(j.getByRole('button', { name: /^Cobrar \$/ })); await shot(j, 'fijo-cobro', 390);
    await clic(j.getByRole('button', { name: /^Cobré \$.* · Entregado$/ })); await j.getByText(/Entregado\. Gracias/).first().waitFor();
    ok(op("status||'|'||stage||'|'||cash_collected_cents") === `done|delivered|${total}`, 'el repartidor del negocio entrega y el efectivo cobrado queda registrado');
    await shot(m, 'fijo-entregado-cliente', 390);
    ok(err.length === 0, 'sin errores de página: ' + err.join(' | '));
    console.log(`OK · ${n} comprobaciones · ${Math.round((Date.now() - t0) / 1000)} s`);
  } finally { restaurarBase(); if (br) await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
