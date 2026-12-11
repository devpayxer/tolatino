// W2 · PANEL › ENVÍOS, lo que faltaba de las pantallas aprobadas de 9w, de punta a punta (Chromium, 390 × 844; ANCHO=1280 para escritorio) contra el servidor servido y
// SU base (prepararGuardado: lo confirmado se deshace al cerrar). Con «reparto.envios» encendido:
//   A. «Nadie lo tomó»: «Cancelar el envío» pide su confirmación («Sí, cancelar y devolver todo») y cancela; con lo solo retenido dice «No se cobró nada».
//   B. Lo ya cobrado de un envío que busca repartidor se devuelve completo desde la pantalla (la base: devolución hecha, cobro devuelto, auditoría).
//   C. «Compartir el seguimiento» (link «follow»), la búsqueda en vivo y «Asignar a mi equipo».
//   D. «Si no hay repartidor» (interruptor apagado: lo dice y no guarda; encendido: guarda y queda en la auditoría).
//   E. Un repartidor: proponer términos (y el error del servidor) y la confirmación de quitar.
//   F. «Llamar al repartidor» (simulador de la voz): da el PIN de ese intento.
// Uso: PRUEBAS_URL=… PRUEBAS_SALIDA=… PRUEBAS_DB_CONT=… node pruebas/e2e/pan9w2.cjs  (CAPCON=carpeta de capturas, ANCHO=1280)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const OUT = process.env.CAPCON || path.join(ENT.S, 'cap', 'pan9w2'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B, W = Number(process.env.ANCHO || 390), t0 = Date.now();
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { n++; if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const visible = async (p, t, k = 40) => { for (let i = 0; i < k; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
const shot = async (p, nombre) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `${nombre}-${W}.png`) }); };
const boton = (p, t) => p.getByRole('button', { name: t }).first();
(async () => {
  let X = null, br = null; const err = [];
  try {
    X = await prepararGuardado();
    const { v1, suelta, atrasar, publicar, pide, NEG, nuevo, tramos, abrir, retener, P, lugar, E, fijo, asignar } = X;
    const neg = { userId: pide, negocio: NEG };
    const mk = async (que) => { const s = await nuevo(neg, { ciudad: 'hzl', tipo: 'deliver', paga: 'business', que, miLugar: lugar(P.sur, '310 S Church St') }); const [t] = await tramos(s.id); await abrir(s.id, t.id); const num = (await v1(`select number from operations where id = $1::bigint`, [s.id])).number; return { s, t, num }; };
    const dueno = (await v1(`select u.phone from users u join businesses b on b.owner_user_id = u.id where b.id = $1`, [NEG])).phone;
    // A: nadie lo tomó, con lo retenido. B: buscando, con el viaje ya cobrado. C: buscando (compartir, búsqueda, asignar). F: con el repartidor del negocio en camino.
    const A = await mk('Llaves de la casa'); await retener(A.t.id); await E.moverTramo({ userId: null, papel: 'system' }, A.t.id, 'no_driver');
    const Bq = await mk('Caja de pan'); await retener(Bq.t.id);
    const kb = (await v1(`select id::text, amount_cents as monto from leg_charges where leg_id = $1::bigint and kind = 'leg'`, [Bq.t.id]));
    await atrasar(`update leg_charges set status = 'captured', captured_at = now(), driver_user = $2::uuid where id = $1::bigint`, [kb.id, X.uIndep]);
    await suelta(`update sim_intents i set status = 'succeeded', captured_cents = c.amount_cents from leg_charges c where c.id = $1::bigint and i.id = c.pi`, [kb.id]);
    const Cq = await mk('Vestido para arreglar');
    const Fq = await mk('Pan del fijo'); const as = await asignar(Fq.t.id, fijo); if (!as.ok) throw new Error('asignar: ' + (as.msg?.es ?? ''));
    await publicar();
    await suelta(`select set_config('tl.despacho', '1', true)`); await atrasar(`insert into delivery_searches (leg_id, operation_id, city_id, deadline_at) values ($1::bigint, $2::bigint, 'hzl', now() + interval '12 minutes') on conflict do nothing`, [Cq.t.id, Cq.s.id]); await publicar();
    sql(`update feature_flags set enabled = true, scope = 'all' where key in ('reparto.envios', 'reparto.llamada_oculta')`);
    sql(`update feature_flags set enabled = false where key = 'reparto.independientes'`);
    const dev = W >= 1000 ? { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'es-US' } : { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-US' };
    br = await chromium.launch();
    // Los permisos de portapapeles solo existen en Chromium (WebKit: «Unknown permission: clipboard-write»). En WebKit se comprueba lo mismo por otra vía:
    // un registro delante de navigator.clipboard.writeText guarda lo que la app mandó copiar (y lo sigue mandando al portapapeles real).
    const esWebkit = br.browserType().name() === 'webkit';
    const c = await br.newContext(esWebkit ? { ...dev } : { ...dev, permissions: ['clipboard-read', 'clipboard-write'] });
    // Lo mismo con «Llamar al repartidor»: la app muestra el PIN y luego asigna location.href = «tel:…»; en Chromium eso no navega, pero el WebKit de Playwright (sin app de
    // llamadas) recarga la página y se lleva el aviso. Un observador anota en sessionStorage (sobrevive a la recarga) todo aviso [role=status] que pase por la pantalla.
    if (esWebkit) await c.addInitScript(() => { const vi = () => { try { const t = [...document.querySelectorAll('[role=status]')].map((e) => e.textContent).join(' | '); if (t) sessionStorage.setItem('tl_aviso', (sessionStorage.getItem('tl_aviso') || '') + ' | ' + t); } catch { /* sin storage */ } }; new MutationObserver(vi).observe(document, { childList: true, subtree: true, characterData: true }); });
    if (esWebkit) await c.addInitScript(() => { const cb = navigator.clipboard; if (!cb) return; const w = cb.writeText.bind(cb); window.__copiado = ''; cb.writeText = (t) => { window.__copiado = String(t); return w(t).catch(() => {}); }; });
    const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
    await entrar(p, dueno);

    console.log('\nA. «Nadie lo tomó»: cancelar con confirmación');
    await p.goto(B + `/panel/${NEG}/envios?det=env:${A.num}`); ok(await visible(p, 'Nadie lo tomó. No se te cobró nada'), 'el detalle dice «Nadie lo tomó»');
    ok(await visible(p, 'se devuelve completo'), 'dice que lo ya cobrado se devuelve completo');
    ok(await visible(p, 'Asignar a mi equipo'.toUpperCase()), 'ofrece «Asignar a mi equipo»');
    await shot(p, 'nadie-detalle');
    await boton(p, 'Cancelar el envío').click(); ok(await visible(p, 'Sí, cancelar y devolver todo'), 'cancelar pide su confirmación');
    ok(await visible(p, 'Se cancela el envío y, si ya se había cobrado algo, se devuelve completo'), 'la confirmación dice qué pasa con el dinero');
    ok(sql(`select status from delivery_legs where id = ${A.t.id}`) === 'no_driver', 'sin confirmar no se cancela nada');
    await shot(p, 'nadie-confirmar');
    await boton(p, 'No, volver').click(); ok(!(await p.getByText('Sí, cancelar y devolver todo').first().isVisible().catch(() => false)), '«No, volver» cierra la confirmación');
    await boton(p, 'Cancelar el envío').click(); await boton(p, 'Sí, cancelar y devolver todo').click(); ok(await visible(p, 'Envío cancelado. No se cobró nada.'), 'cancelado: «No se cobró nada»');
    await esp(700); ok(sql(`select status from delivery_legs where id = ${A.t.id}`) === 'cancelled', 'en la base el tramo quedó cancelado');
    ok(sql(`select count(*) from audit_entries where action = 'envio.cancelar_devolucion' and after->>'envio' = '${A.num}'`) === '1', 'quedó en la auditoría con su llave');
    ok(sql(`select count(*) from leg_charges where leg_id = ${A.t.id} and status = 'held'`) === '0', 'lo retenido se soltó');
    await shot(p, 'nadie-cancelado');

    console.log('\nB. Lo ya cobrado se devuelve completo');
    await p.goto(B + `/panel/${NEG}/envios?det=env:${Bq.num}`); ok(await visible(p, 'Cancelar · gratis'), 'buscando: «Cancelar · gratis»');
    await boton(p, 'Cancelar · gratis').click(); await boton(p, 'Sí, cancelar y devolver todo').click();
    ok(await visible(p, 'Se devolvieron $'), 'cancelado: dice cuánto se devolvió');
    await esp(700);
    ok(sql(`select status || ':' || amount_cents from leg_charge_refunds where charge_id = ${kb.id}`) === `done:${kb.monto}`, `en la base: devolución hecha por todo lo cobrado (${kb.monto} ¢)`);
    ok(sql(`select status from leg_charges where id = ${kb.id}`) === 'refunded', 'el cobro quedó devuelto');
    ok(sql(`select count(*) from leg_charge_refunds where charge_id = ${kb.id}`) === '1', 'una sola devolución (la llave no se repite)');
    await shot(p, 'devuelto');

    console.log('\nC. Compartir, búsqueda en vivo y asignar a mi equipo');
    await p.goto(B + `/panel/${NEG}/envios?det=env:${Cq.num}`); ok(await visible(p, 'Buscando un repartidor independiente'), 'la búsqueda en vivo dice cuánto falta');
    ok(await visible(p, 'Quedan unos 1') || await visible(p, 'quedan unos 1'), 'con los minutos que cuenta la base');
    ok(!(await p.getByText('@').first().isVisible().catch(() => false)), 'sin nombres de repartidores');
    await shot(p, 'buscando-detalle');
    await boton(p, 'Compartir el seguimiento').click(); ok(await visible(p, 'Link de seguimiento copiado'), 'compartir avisa');
    await esp(600); ok(sql(`select count(*) from shipment_links where operation_id = ${Cq.s.id} and role = 'follow' and revoked_at is null`) === '1', 'en la base hay 1 link de seguimiento');
    const copiado = await p.evaluate(() => (window.__copiado !== undefined ? window.__copiado : navigator.clipboard.readText().catch(() => '')));
    ok(/\/envio\/[A-Za-z0-9_-]{16,}$/.test(copiado), 'quedó copiado un link /envio/…');
    ok(await visible(p, 'ASIGNAR A MI EQUIPO'), 'ofrece asignar a alguien de su equipo');
    const otro = sql(`insert into delivery_drivers (business_id, user_id, display_name, status, accepted_at, online) values ('${NEG}', '${X.otroUsuario}', 'Nora Fija', 'active', now(), true) returning id`).split('\n')[0]; await p.reload(); await visible(p, 'ASIGNAR A MI EQUIPO');
    const nomF = sql(`select display_name from delivery_drivers where id = ${otro}`);
    await p.getByText(nomF).first().click(); ok(await visible(p, 'Asignado a tu equipo', 16), 'asignar avisa');
    await esp(800); ok(sql(`select status from delivery_legs where id = ${Cq.t.id}`) === 'offered', 'en la base el tramo está ofrecido');
    ok(Number(sql(`select count(*) from delivery_offer_targets where leg_id = ${Cq.t.id} and driver_id = ${otro}`)) === 1, 'y la oferta es para ese repartidor');

    console.log('\nD. Si no hay repartidor');
    await p.goto(B + `/panel/${NEG}/envios`); await p.getByText('Si no hay repartidor').first().click(); ok(await visible(p, 'Mandarlo a independientes'), 'abre «Si no hay repartidor»');
    ok(await visible(p, 'todavía no están encendidos en tu ciudad'), 'con el interruptor apagado lo dice');
    await shot(p, 'sin-repartidor-apagado');
    await p.getByText('Mandarlo a independientes').first().click(); ok(await visible(p, 'todavía no están encendidos en tu ciudad'), 'apagado: no deja elegirlo');
    await esp(500); ok(sql(`select coalesce((select fallback from delivery_settings where business_id = '${NEG}'), 'wait')`) === 'wait', 'en la base sigue «esperar»');
    sql(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.independientes'`);
    await p.reload(); await p.getByText('Mandarlo a independientes').first().click(); ok(await visible(p, 'Listo: si tu equipo no puede, se manda a independientes.'), 'encendido: guarda');
    await esp(600); ok(sql(`select fallback from delivery_settings where business_id = '${NEG}'`) === 'independent', 'en la base quedó «independent»');
    ok(sql(`select count(*) from audit_entries where action = 'entrega.sin_repartidor' and target_id = '${NEG}'`) === '1', 'con su auditoría');
    await p.reload(); ok(await visible(p, 'El cargo es el de la tarifa de tu ciudad') || await visible(p, 'Solo se cobra cuando alguien lo toma'), 'dice qué pasa con el cobro');
    await shot(p, 'sin-repartidor');
    await p.getByText('Esperar a mi equipo').first().click(); ok(await visible(p, 'Listo: si tu equipo no puede, el pedido espera.'), 'volver a esperar guarda');

    console.log('\nE. Un repartidor: proponer términos');
    await p.goto(B + `/panel/${NEG}/entrega?det=rep:${fijo}`); ok(await visible(p, 'Proponer los nuevos'), 'abre el repartidor con «Proponer los nuevos»');
    await shot(p, 'repartidor-terminos');
    const turno = p.getByLabel('TURNO', { exact: true }), pago = p.getByLabel('PAGO POR ENTREGA', { exact: true });
    await turno.fill('Viernes y sábado, 5 a 10 PM'); await pago.fill('150');
    await boton(p, 'Proponer los nuevos').click(); ok(await visible(p, 'El pago por entrega va de $0 a $100.'), 'el pago fuera de límite: el mensaje del servidor');
    await pago.fill('6.50'); await boton(p, 'Proponer los nuevos').click(); ok(await visible(p, 'Propuesta enviada'), 'propuesta enviada');
    await esp(600); ok(sql(`select shift || ':' || pay_per_delivery_cents || ':' || pay_period from driver_terms where driver_id = ${fijo} and accepted_at is null and rejected_at is null and ended_at is null`) === 'Viernes y sábado, 5 a 10 PM:650:weekly', 'en la base: la propuesta, en centavos exactos');
    ok(sql(`select count(*) from audit_entries where action = 'repartidor.proponer_terminos' and target_id = '${NEG}'`) === '1', 'con su auditoría');
    await boton(p, 'Quitar del equipo').click(); ok(await visible(p, 'Sí, quitarlo'), 'quitar pide su confirmación'); await boton(p, 'No').click(); ok(sql(`select status from delivery_drivers where id = ${fijo}`) === 'active', 'sin confirmar no se quita a nadie');

    console.log('\nF. Llamar al repartidor');
    await p.goto(B + `/panel/${NEG}/envios?det=env:${Fq.num}`); ok(await visible(p, 'Llamar al repartidor'), 'con su repartidor en camino: «Llamar al repartidor»');
    await shot(p, 'llamar');
    await p.route('**/tel:*', (r) => r.abort()).catch(() => {});
    await boton(p, 'Llamar al repartidor').click();
    ok(esWebkit ? await (async () => { for (let i = 0; i < 40; i++) { if (/PIN de esta llamada: \d+/.test(await p.evaluate(() => sessionStorage.getItem('tl_aviso') || '').catch(() => ''))) return true; await esp(250); } return false; })() : await visible(p, 'PIN de esta llamada'), 'da el PIN de ese intento');
    await esp(500); ok(Number(sql(`select count(*) from masked_calls where leg_id = ${Fq.t.id}`)) === 1, 'queda su intento de llamada');
    { const h = await p.content(); const tel = sql(`select u.phone from users u join delivery_drivers d on d.user_id = u.id where d.id = ${fijo}`).replace(/\D/g, '').slice(-10); ok(tel.length === 10 && !h.includes(tel) && !h.includes(`(${tel.slice(0, 3)}) ${tel.slice(3, 6)}-${tel.slice(6)}`), 'el teléfono del repartidor no está en la página'); }
    ok(!err.length, 'sin errores de página' + (err.length ? ': ' + err[0] : ''));
    console.log(`\n${n} comprobaciones · ${Math.round((Date.now() - t0) / 1000)} s`);
  } finally { await br?.close().catch(() => {}); if (X) await X.cerrar(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
