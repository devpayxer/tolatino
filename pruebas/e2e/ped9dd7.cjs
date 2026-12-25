// 9dd-7 (11 dic; BN, BS; plan docs/diseno/plan/doordash-drive.md §1.4, §2.6, §4.6) · Lo que ve el CLIENTE de DoorDash Drive, sobre lo servido:
//   1. Con «reparto.drive» APAGADO el pago es el de siempre: sin bloque de DoorDash, el cargo de entrega es el del negocio y la propina dice lo de hoy.
//   2. Encendido (con la regla del negocio y delivery con tarjeta): el MISMO cargo de entrega (el que da el servidor, no el del negocio), la línea de
//      privacidad, el consentimiento de avisos (TCPA) y «100 % para quien te lo lleva» con «después no hay propina». Sin marcarlo no se envía; marcado,
//      el pedido sale con ese cargo, su reparto congelado y el consentimiento anotado.
//   3. Seguimiento (/pedido/N): sin entrega de DoorDash, el de siempre; con ella «Lo lleva DoorDash» (Dasher, hora, «Seguir en el mapa» que abre fuera con
//      su enlace, sin teléfono); en camino; entregado (sin enlace; sin propina posterior; reseña); y «DoorDash no pudo entregarlo» con lo que pasa.
//   4. driveDelPedido y ofertaDriveCliente (los archivos reales): solo el pedido de SU dueño, «cancelada» antes de recoger no es un fallo, la foto
//      de la entrega solo si DoorDash la manda y con tope de espera.
// Teléfono (iPhone 13) y escritorio (1440×900): capturas en $PRUEBAS_CAPTURAS (o <salida>/cap). Precondiciones propias: su negocio, su cliente y su tarjeta;
// enciende «reparto.drive» en hzl solo mientras corre y lo deja como estaba. Corre dos veces seguidas.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const crypto = require('crypto'); const fs = require('fs');
const { entrarComo, telLibre, tarjeta, direccion, abiertoTodoElDia, sql } = require('../lib/negocio-nuevo.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const B = ENT.B, BIZ = 'sabor-dominicano', CAP = process.env.PRUEBAS_CAPTURAS || ENT.S + '/cap';
fs.mkdirSync(CAP, { recursive: true });
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const TEL = { ...devices['iPhone 13'] }, ESC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const shot = (p, nom) => p.screenshot({ path: `${CAP}/${nom}.png`, fullPage: true });
const uid = (t) => sql(`select id from users where phone = '+1${t}'`);
const RUN = crypto.randomBytes(3).toString('hex');

(async () => {
  // ── Precondiciones propias ──
  const flag0 = sql(`select enabled::text || '|' || scope || '|' || coalesce(cities::text, '{}') from feature_flags where key = 'reparto.drive'`).split('|');
  const antesEntrega = sql(`select delivery::text || '|' || pay_card::text || '|' || auto_accept::text || '|' || who || '|' || fee_cents || '|' || pay_cash_delivery::text from delivery_settings where business_id = '${BIZ}'`).split('|');
  sql(`insert into platform_config (key, value, note, updated_by) values ('entorno', '"pruebas"'::jsonb, 'Sandbox (ped9dd7)', 'semilla') on conflict (key) do update set value = excluded.value`);
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${BIZ}', 'acct_sim_${BIZ}', 'enabled', true, true, true)
       on conflict (business_id) do update set status = 'enabled', charges_enabled = true, payouts_enabled = true, simulated = true, payouts_paused = false`);
  sql(`update delivery_settings set delivery = true, pay_card = true, auto_accept = false, who = 'team', fee_cents = 300, free_over_cents = 0, min_order_cents = 0, ask_tip = true where business_id = '${BIZ}'`);
  const volverHoras = abiertoTodoElDia(BIZ);
  sql(`update menu_settings set pause_until = null where business_id = '${BIZ}'`);
  const FLAN = sql(`select id from items where business_id = '${BIZ}' and name->>'es' = 'Flan de leche' and removed_at is null limit 1`);
  sql(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null, channels = array(select distinct unnest(channels || array['dlv','pick'])) where id = ${FLAN}`);
  const VEC = telLibre(), OTRO = telLibre(); const nombre = `Vera${RUN}`;
  const b = await chromium.launch(); const ctxs = [];
  const errs = [];
  let flagPuesta = false;
  const reglaId0 = sql(`select coalesce(max(id), 0) from business_drive_rules where business_id = '${BIZ}'`);
  try {
    const nuevo = async (cfg) => { const c = await b.newContext(cfg); ctxs.push(c); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(p.url().replace(B, '') + ' ' + e.message.slice(0, 40))); return p; };
    const vec = await nuevo(TEL);
    await vec.context().route('https://doordash.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>DoorDash</title>' })); // sin salir a internet
    await entrarComo(vec, VEC, { nombre, apellido: 'Nueve' }); const U = uid(VEC);
    direccion(VEC); tarjeta(VEC, '4242');
    await entrarComo(await nuevo(TEL), OTRO, { nombre: 'Otra', apellido: 'Persona' }); const UO = uid(OTRO);
    const cartear = async (p) => {
      await p.goto(B + '/n/' + BIZ);
      await p.evaluate((f) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ 'sabor-dominicano': { at: Date.now(), lines: [{ id: f, ch: {}, q: 2, nt: '' }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ 'sabor-dominicano': 'delivery' })); }, FLAN);
    };
    const alPago = async (p) => { await cartear(p); await p.goto(B + '/n/' + BIZ + '/pagar'); await p.locator('text=/Retenemos|Se cobran/ >> visible=true').first().waitFor({ timeout: 20000 }); await new Promise((r) => setTimeout(r, 1200)); };

    // ── 1 · Apagado: el pago de siempre ──
    console.log('1 · «reparto.drive» apagado: el pago es el de siempre');
    sql(`update feature_flags set enabled = false where key = 'reparto.drive'`);
    await alPago(vec);
    let t = await texto(vec);
    ok(!/DoorDash/.test(t) && !/data-avisos-drive/.test(t), 'sin bloque ni línea de DoorDash');
    ok(/La propina es para quien te lo entrega; con el equipo del negocio/.test(t) && /Envío \$3(?!\.)/.test(t), 'la propina dice lo de hoy y el envío es el del negocio ($3.00)');
    await shot(vec, '01-pago-apagado-telefono');
    const esc = await nuevo(ESC); await entrarComo(esc, VEC); await alPago(esc); await shot(esc, '01-pago-apagado-computadora');

    // ── 2 · Encendido: el mismo cargo de entrega, privacidad, consentimiento y propina ──
    console.log('2 · Encendido: cargo de entrega de la regla, privacidad, consentimiento y propina');
    sql(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, business_cap_cents, created_by) values ('${BIZ}', 'hzl', 'fallback', 'fixed', 450, 800, '${U}')`);
    sql(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array['hzl']::text[])) where key = 'reparto.drive'`); flagPuesta = true;
    await alPago(vec);
    t = await texto(vec);
    ok(/Envío \$4\.50/.test(t), 'el cargo de entrega es el que da el servidor con la regla ($4.50), no el del negocio ($3.00)');
    ok(/Si lo lleva DoorDash, recibe tu nombre, teléfono, dirección e indicaciones de entrega para llevarlo/.test(t), 'la línea de privacidad: «Si lo lleva DoorDash, recibe tu nombre, teléfono, dirección e indicaciones de entrega para llevarlo»');
    ok(/Acepto recibir por mensaje de texto los avisos de DoorDash/.test(t), 'el consentimiento de avisos de DoorDash y de quien lleve el pedido (TCPA)');
    ok(/100 % para quien te lo lleva/.test(t) && /después de la entrega no se puede dar propina/.test(t), 'la propina: «100 % para quien te lo lleva» y que después no hay propina');
    ok(!/La propina es para quien te lo entrega; con el equipo del negocio/.test(t), 'ya no dice la frase vieja');
    ok(await vec.locator('a[href="/privacidad"]').count() > 0, 'enlace a Privacidad');
    await shot(vec, '02-pago-doordash-telefono');
    await alPago(esc); await shot(esc, '02-pago-doordash-computadora');
    // Sin marcar el consentimiento no se envía.
    const antes = sql(`select count(*) from operations where user_id = '${U}'`);
    await vec.locator('[data-screen-label="Checkout · barra"]').getByText(/Enviar pedido/).click();
    // El mensaje sale dentro de su caja (junto a la casilla que falta) y entero a la vista, no en el recuadro de arriba.
    const falta = vec.locator('[data-avisos-drive] [role="alert"]').filter({ visible: true, hasText: /Marca que aceptas los avisos de DoorDash/ }).first();
    await falta.waitFor({ timeout: 8000 }); await new Promise((r) => setTimeout(r, 1500));
    const [fa, ba] = [await falta.boundingBox(), await vec.locator('[data-screen-label="Checkout · barra"]').boundingBox()];
    ok(fa.y >= 0 && fa.y + fa.height <= ba.y + 1, `el aviso está junto a la casilla y a la vista, sobre la barra (${Math.round(fa.y)} → ${Math.round(fa.y + fa.height)} de ${Math.round(ba.y)})`);
    await vec.screenshot({ path: `${CAP}/03-pago-sin-consentimiento-a-la-vista.png` });
    ok(sql(`select count(*) from operations where user_id = '${U}'`) === antes, 'sin marcar los avisos: aviso en pantalla y no hay pedido');
    await shot(vec, '03-pago-sin-consentimiento-telefono');
    // La acción del servidor SIN el consentimiento (la pantalla lo marcó, pero la petición llega sin él, o con otro valor que no es true): el servidor
    // no envía ni retiene la tarjeta (driveConsentimiento: se exige antes de retenerPedido).
    for (const [que, por] of [['sin avisosDrive', ''], ['avisosDrive: "true" (texto)', ',"avisosDrive":"true"'], ['avisosDrive: false', ',"avisosDrive":false']]) {
      let cambiadas = 0;
      const quita = async (route) => { const q = route.request(), d = q.postData() ?? '';
        if (q.method() === 'POST' && q.headers()['next-action'] && d.includes('"avisosDrive":true')) { cambiadas++; return route.continue({ postData: d.replace(/,"avisosDrive":true/, por) }); }
        return route.continue(); };
      await vec.route('**/*', quita);
      const ops0 = sql(`select count(*) from operations where user_id = '${U}'`), int0 = sql(`select count(*) from sim_intents`), pay0 = sql(`select count(*) from payments where user_id = '${U}'`);
      await clic(vec.locator('[data-avisos-drive] [role="checkbox"]'));
      await vec.locator('[data-screen-label="Checkout · barra"]').getByText(/Enviar pedido/).click();
      await vec.getByText(/Para que DoorDash pueda llevarlo, acepta recibir sus avisos de entrega/).first().waitFor({ timeout: 15000 });
      await vec.unroute('**/*', quita);
      ok(cambiadas >= 1, `la acción del servidor recibió el pedido ${que} (la petición se cambió de verdad)`);
      ok(sql(`select count(*) from operations where user_id = '${U}'`) === ops0 && sql(`select count(*) from sim_intents`) === int0 && sql(`select count(*) from payments where user_id = '${U}'`) === pay0,
        `${que}: el servidor lo rechaza ANTES de retener (ni pedido, ni retención en la pasarela, ni pago)`);
      await clic(vec.locator('[data-avisos-drive] [role="checkbox"]')); // vuelve a quedar sin marcar
    }
    // Con consentimiento sale con el cargo visto y el reparto congelado.
    const enviar = async (p) => { await clic(p.locator('[data-avisos-drive] [role="checkbox"]')); await p.locator('[data-screen-label="Checkout · barra"]').getByText(/Enviar pedido/).click(); await p.waitForURL(/\/pedido\/\d+$/, { timeout: 30000 }).catch(async (e) => { throw new Error('no salió el pedido: ' + (await texto(p)).slice(0, 400)); }); return p.url().split('/').pop(); };
    const N1 = await enviar(vec);
    const f1 = sql(`select o.delivery_cents || '|' || (select count(*) from operation_drive_splits s where s.operation_id = o.id) || '|' || coalesce(o.details->'avisosDrive'->>'aceptoEn', '') from operations o where o.number = '${N1}'`).split('|');
    ok(f1[0] === '450' && f1[1] === '1' && f1[2].length > 10, `pedido #${N1}: entrega $4.50 (la de la regla), reparto congelado y el consentimiento anotado con su hora`);
    // La propina elegida antes de pagar va entera con el pedido (la regla de la base: operation_drive_splits.tip_cents = operations.tip_cents).
    ok(sql(`select (s.tip_cents = o.tip_cents and o.tip_cents > 0)::text from operations o join operation_drive_splits s on s.operation_id = o.id where o.number = '${N1}'`) === 'true', 'la propina que eligió antes de pagar es la del reparto congelado (entera para quien lo lleve)');
    const N2 = await (async () => { await alPago(vec); return enviar(vec); })();
    const N3 = await (async () => { await alPago(vec); return enviar(vec); })();
    // Efectivo no va por DoorDash: el pago en efectivo vuelve al cargo del negocio y sin bloque.
    // COM-25 · Solo se ofrece si el negocio lo acepta al entregar: apagado no sale (el servidor tampoco lo tomaba) y encendido, sí.
    sql(`update delivery_settings set pay_cash_delivery = false where business_id = '${BIZ}'`); await alPago(vec); await vis(vec.getByRole('tab', { name: 'Tarjeta' }));
    ok((await vec.getByRole('tab', { name: 'Tarjeta' }).count()) > 0 && (await vec.getByRole('tab', { name: /Efectivo al recibir/ }).count()) === 0, 'con el efectivo al entregar apagado, solo se ofrece la tarjeta');
    sql(`update delivery_settings set pay_cash_delivery = true where business_id = '${BIZ}'`);
    await alPago(vec); await vec.getByRole('tab', { name: /Efectivo al recibir/ }).click(); await new Promise((r) => setTimeout(r, 800));
    t = await texto(vec);
    ok(!/Si lo lleva DoorDash/.test(t) && /Envío \$3(?!\.)/.test(t), 'en efectivo: sin bloque de DoorDash y el cargo del negocio');

    // ── 3 · Seguimiento ──
    console.log('3 · Seguimiento: «Lo lleva DoorDash»');
    const aceptar = (num) => sql(`update operations set status = 'confirmed', stage = 'accepted', confirmed_at = now(), answered_at = now() where number = '${num}' and kind = 'order'`);
    for (const x of [N1, N2, N3]) aceptar(x);
    const op = (num) => sql(`select id from operations where number = '${num}' and kind = 'order'`);
    const ev = (num, kind) => sql(`insert into operation_events (operation_id, kind, actor, note) values (${op(num)}, '${kind}', 'system', '{"es":"x","en":"x"}')`);
    const nueva = (num) => sql(`insert into drive_deliveries (operation_id, status, dispatch_reason) values (${op(num)}, 'requesting', 'a_mano') returning external_delivery_id`).split('\n')[0];
    const TRACK = 'https://doordash.com/drive/portal/track/' + RUN;
    const acepta = (num) => sql(`update drive_deliveries set status = 'created', fee_cents = 800, tax_cents = 0, tip_cents = (select tip_cents from operations where id = operation_id), tracking_url = '${TRACK}', support_reference = 'DD${RUN}' where operation_id = ${op(num)} and status in ('requesting', 'quote')`);
    const estado = (num, s, extra = '') => sql(`update drive_deliveries set status = '${s}' ${extra} where operation_id = ${op(num)} and status not in ('delivered', 'returned', 'cancelled')`);
    const ver = async (p, num, cfg) => { await p.goto(B + '/pedido/' + num); await p.getByText('PEDIDO #').first().waitFor({ timeout: 15000 }).catch(() => {}); await p.waitForLoadState('networkidle'); return texto(p); };
    // 3a · sin entrega de DoorDash (esperando Dasher): la pantalla de siempre
    await ver(vec, N1); t = await texto(vec);
    ok(!/LO LLEVA DOORDASH|Lo lleva DoorDash/.test(t), 'sin entrega de DoorDash: la pantalla de siempre');
    nueva(N1);
    t = await ver(vec, N1); ok(!/Lo lleva DoorDash/i.test(t), 'pidiendo Dasher (todavía sin aceptar): nada de DoorDash');
    // 3b · asignada
    acepta(N1); estado(N1, 'enroute_to_pickup', `, dasher_name = 'Ana R.', dropoff_eta = now() + interval '25 minutes'`);
    t = await ver(vec, N1);
    ok(/LO LLEVA DOORDASH/.test(t) && /Ana R\. lleva tu pedido/.test(t), 'asignada: «Lo lleva DoorDash» con el nombre corto del Dasher');
    ok(/Seguir en el mapa/.test(t), '«Seguir en el mapa»');
    ok(/no se comparte su teléfono/.test(t), 'sin teléfono del Dasher: dice que el contacto es por el enlace');
    { const cuadro = await vec.locator('[data-drive-lleva]').innerText(); ok(!/\d{3}[-. )]+\d{3}[-. ]\d{4}/.test(cuadro), 'ningún teléfono en el cuadro de DoorDash'); }
    const [popup] = await Promise.all([vec.context().waitForEvent('page', { timeout: 8000 }).catch(() => null), vec.getByRole('button', { name: /Seguir en el mapa/ }).click()]);
    ok(!!popup && popup.url().startsWith('https://doordash.com/drive/portal/track/'), 'abre el enlace de DoorDash FUERA de la app (otra pestaña)');
    if (popup) await popup.close().catch(() => {});
    await shot(vec, '04-seguimiento-asignada-telefono');
    await ver(esc, N1); await shot(esc, '04-seguimiento-asignada-computadora');
    // 3c · en camino
    estado(N1, 'picked_up'); sql(`update operations set stage = 'on_the_way' where number = '${N1}'`); ev(N1, 'on_the_way');
    t = await ver(vec, N1);
    ok(/EN CAMINO|En camino/.test(t) && /Lo lleva DoorDash: Ana R\. Síguelo/.test(t) && !/R\.\./.test(t) && /Seguir en el mapa/.test(t), 'en camino: «Lo lleva DoorDash: Ana R.» y el enlace');
    ok(/LLEGA/.test(t), 'la hora estimada de DoorDash (LLEGA)');
    await shot(vec, '05-seguimiento-en-camino-telefono');
    await ver(esc, N1); await shot(esc, '05-seguimiento-en-camino-computadora');
    // 3d · entregada
    estado(N1, 'delivered'); sql(`update operations set status = 'done', stage = 'delivered', done_at = now() where number = '${N1}'`); ev(N1, 'delivered');
    t = await ver(vec, N1);
    ok(/Entregado/.test(t) && !/Seguir en el mapa/.test(t), 'entregada: sin enlace de seguimiento');
    ok(!/PROPINA PARA|Dar propina|Agregar propina|Deja una propina/i.test(t) && (await vec.locator('[data-propina-posterior]').count()) === 0, 'sin propina posterior en un pedido con DoorDash');
    ok(/Escribir una reseña/.test(t), 'la reseña de siempre');
    ok(!/Ver la foto de la entrega/.test(t), 'sin foto (DoorDash no la mandó): no se muestra el botón');
    await shot(vec, '06-seguimiento-entregada-telefono');
    await ver(esc, N1); await shot(esc, '06-seguimiento-entregada-computadora');
    // 3e · no pudo entregarlo
    nueva(N2); acepta(N2); estado(N2, 'enroute_to_pickup', `, dasher_name = 'Beto M.'`); estado(N2, 'picked_up'); sql(`update operations set stage = 'on_the_way' where number = '${N2}'`); ev(N2, 'on_the_way');
    estado(N2, 'enroute_to_return'); estado(N2, 'returned');
    t = await ver(vec, N2);
    ok(/DoorDash no pudo entregarlo/.test(t) && /no llegó a ti/.test(t) && /To’Latino lo está revisando/.test(t) && /devolvemos lo que corresponda/.test(t), '«DoorDash no pudo entregarlo» y lo que pasa (se revisa, reembolso si no fue tuyo)');
    ok(!/Seguir en el mapa|LLEGA/.test(t), 'sin enlace ni hora de llegada');
    ok(/Escribir al negocio/.test(t), 'puede escribirle al negocio');
    await shot(vec, '07-seguimiento-no-pudo-telefono');
    await ver(esc, N2); await shot(esc, '07-seguimiento-no-pudo-computadora');
    // 3f · cancelada antes de recoger: no es un fallo de DoorDash (el pedido sigue: otro intento o el panel)
    nueva(N3); acepta(N3); estado(N3, 'enroute_to_pickup', `, dasher_name = 'Cris P.'`); estado(N3, 'cancelled', `, cancelled_by = 'doordash', cancel_reason = 'dasher_cancelled'`);
    t = await ver(vec, N3);
    ok(!/DoorDash no pudo entregarlo|Lo lleva DoorDash/.test(t), 'cancelada antes de recoger: no se muestra como fallo ni como «Lo lleva DoorDash»');
    // 3g · solo su dueño
    const otra = await nuevo(TEL); await entrarComo(otra, OTRO); const r = await otra.goto(B + '/pedido/' + N1);
    ok(r.status() === 404, 'otra persona no abre el pedido ni su entrega (404)');
    // 3h · apagado: el pedido sin entregas de DoorDash sigue igual y el interruptor no esconde un pedido ya en curso
    sql(`update feature_flags set enabled = false where key = 'reparto.drive'`);
    t = await ver(vec, N1); ok(/Entregado/.test(t), 'con el interruptor apagado el pedido ya hecho se sigue viendo');

    // ── 4 · Los archivos reales ──
    console.log('4 · driveDelPedido y ofertaDriveCliente (archivos reales)');
    const ED = require('../lib/entorno.cjs'); const D = cargar('apps/web/lib/db.ts'); const q1 = async (s, v = []) => (await D.db().query(s, v)).rows[0];
    let foto = 'https://doordash.com/foto/x.jpg', lecturas = 0, demora = 0;
    const DP = { leerEntregaDrive: async () => { lecturas++; if (demora) await new Promise((x) => setTimeout(x, demora)); return { ok: true, dato: { fotoEntrega: foto } }; }, modoDrive: () => 'simulador' };
    const DC = cargar('apps/web/lib/drive-cliente.ts', { './db': D, './drive-dinero': { reglaDriveDe: async () => null }, './drive-dinero-calculo': { cargoDrive: () => 0, claveDrive: () => '', pedidoParaDrive: () => false }, './drive-proveedor': DP, './pedir': { dirEntrega: async () => null } });
    DC.olvidarFotosDrive();
    const v1 = await DC.driveDelPedido(U, N1);
    ok(v1 && v1.fase === 'entregado' && v1.foto === 'https://doordash.com/foto/x.jpg' && v1.seguimiento === null && v1.horas.entregado, 'entregada: la foto que da DoorDash, sin enlace de seguimiento y con su hora');
    { const l0 = lecturas; for (let i = 0; i < 5; i++) await DC.driveDelPedido(U, N1); ok(lecturas === l0, 'la foto se lee de DoorDash una vez por entrega: el refresco cada 20 s y las recargas no vuelven a DoorDash'); }
    DC.olvidarFotosDrive(); foto = null; ok((await DC.driveDelPedido(U, N1)).foto === null, 'sin foto de DoorDash: null');
    DC.olvidarFotosDrive(); demora = 6000; const t0 = Date.now(); ok((await DC.driveDelPedido(U, N1)).foto === null && Date.now() - t0 < 4500, 'DoorDash tarda: la pantalla no espera más de 2.5 s y sigue sin foto'); demora = 0;
    { const dv0 = sql(`select delivered_at::text from drive_deliveries where operation_id = ${op(N1)} and status = 'delivered'`);
      sql(`update drive_deliveries set delivered_at = now() - interval '8 days' where operation_id = ${op(N1)} and status = 'delivered'`);
      DC.olvidarFotosDrive(); foto = 'https://doordash.com/foto/x.jpg'; const l0 = lecturas;
      ok((await DC.driveDelPedido(U, N1)).foto === null && lecturas === l0, 'entregada hace más de 7 días: no se pregunta a DoorDash (sin foto)');
      sql(`update drive_deliveries set delivered_at = '${dv0}' where operation_id = ${op(N1)} and status = 'delivered'`); }
    ok((await DC.driveDelPedido(UO, N1)) === null, 'otra persona: null (solo el pedido de su dueño)');
    ok((await DC.driveDelPedido(U, '12x')) === null && (await DC.driveDelPedido(U, N3)) === null, 'número inválido y cancelada antes de recoger: null');
    const v2 = await DC.driveDelPedido(U, N2); ok(v2 && v2.fase === 'fallo' && v2.seguimiento === null && v2.llega === null, 'devuelta: fase «fallo», sin enlace ni hora');
    ok(JSON.stringify(v1).indexOf('phone') < 0 && JSON.stringify(v2).indexOf('tel') < 0, 'la vista no lleva ningún teléfono');
    ok((await DC.ofertaDriveCliente(U, BIZ, null, 2400, false)) === null, 'ofertaDriveCliente: sin tarjeta, nunca (en efectivo no va por DoorDash)');
  } finally {
    for (const c of ctxs) await c.close().catch(() => {});
    await b.close();
    sql(`update feature_flags set enabled = ${flag0[0]}, scope = '${flag0[1]}', cities = '${flag0[2]}' where key = 'reparto.drive'`);
    sql(`update delivery_settings set delivery = ${antesEntrega[0]}, pay_card = ${antesEntrega[1]}, auto_accept = ${antesEntrega[2]}, who = '${antesEntrega[3]}', fee_cents = ${antesEntrega[4]}, pay_cash_delivery = ${antesEntrega[5]} where business_id = '${BIZ}'`);
    // Lo que deja: pedidos de prueba cerrados (nada se borra) y su regla queda (solo inserción); la siguiente corrida pone la suya encima.
    sql(`update operations set status = case when status in ('done') then status else 'cancelled' end where user_id in (select id from users where phone in ('+1${VEC}', '+1${OTRO}')) and status in ('pending', 'confirmed')`);
    volverHoras();
    sql(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, business_cap_cents, created_by) select business_id, city_id, 'off', 'fixed', 300, 0, created_by from business_drive_rules where id = (select max(id) from business_drive_rules where business_id = '${BIZ}') and drive_mode <> 'off'`);
  }
  if (errs.length) throw new Error('errores en el navegador: ' + errs.slice(0, 3).join(' | '));
  console.log(`ped9dd7 OK (${n} comprobaciones)`);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
