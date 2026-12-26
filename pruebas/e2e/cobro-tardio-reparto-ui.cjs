// REP-1 · De punta a punta en pantalla, con el repartidor SIN SEÑAL de verdad (contexto offline): cobra sin señal, le quitan el pedido, vuelve la señal, el negocio decide y los dos lo ven.
// Con dos teléfonos: a quien lo lleva ahora no se le pide cobrar; «No cobró», «No estoy de acuerdo» y decide el equipo. Y el aviso antes de quitarle un pedido en efectivo.
// Negocio, personas y pedidos propios de esta corrida. Uso: node pruebas/e2e/cobro-tardio-reparto-ui.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'), crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs'); const { telNuevo } = require('../lib/telefono-libre.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const URL_ = ENT.B, OUT = ENT.S + '/cap/', N = `cobrep-${crypto.randomBytes(4).toString('hex')}`, D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
const R = cargarApp('apps/web/lib/repartidor.ts', S), CT = cargarApp('apps/web/lib/cobro-tardio.ts', S);
let n = 0; const ok = (c, m, d) => { if (!c) throw new Error(`✗ ${m} ${d === undefined ? '' : JSON.stringify(d).slice(0, 400)}`); n++; console.log('  ✓', m); };
const persona = async (nombre) => { const tel = await telNuevo(q1); return { tel: tel.replace(/^\+1/, ''), id: (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'Prueba', 'hzl', 'es', true) returning id::text`, [tel, nombre])).id }; };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(URL_ + '/entrar'); await q('delete from otp_codes where phone = $1', ['+1' + tel]); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); const v = await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); if (!v.ok) throw new Error('no entró: ' + JSON.stringify([a, v]).slice(0, 200)); };
const op = (x) => q1(`select status, driver_id::text as drv, cash_collected_cents as cash from operations where number = $1`, [x]);
const cobro = (x) => q1(`select l.status, l.outcome, l.disputed_at is not null as disputa from delivery_late_steps l join operations o on o.id = l.operation_id where o.number = $1 order by l.id desc limit 1`, [x]);
const hasta = async (f, seg = 30) => { for (let i = 0; i < seg * 4; i++) { const v = await f(); if (v) return v; await new Promise((r) => setTimeout(r, 250)); } return false; };
const ve = (p, t, ms = 25000) => p.getByText(t).first().waitFor({ timeout: ms }).then(() => true, () => false);
(async () => {
  let b, mfa;
  const errores = [];
  try {
    const DUE = await persona('Dora'), CLI = await persona('Rosa'), ANA = await persona('Ana'), BETO = await persona('Beto'), EQ = await persona('Eqa');
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', array['hzl']::text[]) on conflict (user_id) do update set status = 'active', role = 'admin', cities = excluded.cities`, [EQ.id]);
    await q(`insert into staff_mfa_pruebas (phone) values ($1) on conflict do nothing`, ['+1' + EQ.tel]); mfa = '+1' + EQ.tel; // entra como el equipo de pruebas, sin app de códigos
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201')`, [N, `Cocina ${N}`]);
    await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_delivery, who, proof, auto_offer) values ($1, true, true, true, true, 'team', false, false) on conflict (business_id) do update set delivery = true, who = 'team', proof = false, auto_offer = false`, [N]);
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [N, DUE.id]);
    const drv = async (u, nombre) => (await q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind) select $1, 'hzl', id, $3, phone, 'active', 'fixed' from users where id = $2::uuid returning id::text`, [N, u.id, nombre])).id;
    const da = await drv(ANA, 'Ana'), db_ = await drv(BETO, 'Beto');
    const pedido = async (stage) => { const x = String(1e11 + crypto.randomInt(0, 8e11));
      await q(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, tip_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, ready_at, driver_id, details)
        values ($1, 'order', 'hzl', $2, $3::uuid, 'confirmed', $6, 'delivery', 2000, 0, 300, 2300, 'entrega', $4, true, now() - interval '40 minutes', now() - interval '20 minutes', $5::bigint, '{"to":{"street":"112 W Oak St","zip":"18201"}}'::jsonb)`, [x, N, CLI.id, crypto.randomUUID(), da, stage]);
      if (stage === 'on_the_way') { const r = await R.pasoRepartidor(ANA.id, x, 'llegue'); if (!r.ok) throw new Error('llegue: ' + JSON.stringify(r)); }
      return x; };
    b = await chromium.launch();
    const nuevo = async (tel, w) => { const cx = await b.newContext(w === 390 ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, locale: 'es-US' } : { viewport: { width: 1280, height: 900 }, locale: 'es-US' }), p = await cx.newPage();
      p.on('pageerror', (e) => errores.push(String(e))); p.on('dialog', (d) => { p.ultimoAviso = d.message(); void (p.rechazar ? d.dismiss() : d.accept()); }); await entrar(p, tel); return { cx, p }; };
    const cap = async (p, nombre) => { await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}rep1-${nombre}.png`, fullPage: true }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no se desborda: ${nombre}`); };
    const panel = (x) => `${URL_}/panel/${N}/hoy?det=ped:${x}`;
    const A = await nuevo(ANA.tel, 390), B = await nuevo(BETO.tel, 390), O = await nuevo(DUE.tel, 390), W = await nuevo(DUE.tel, 1280);

    // 1 · Antes de quitarle un pedido en efectivo, el panel avisa; si se cancela el aviso, no cambia nada.
    const listo = await pedido(null);
    W.p.rechazar = true; await W.p.goto(panel(listo), { waitUntil: 'networkidle' }); await W.p.getByRole('button', { name: 'Cambiar', exact: true }).click(); await W.p.waitForTimeout(800);
    ok(/sin señal|no tiene señal/i.test(W.p.ultimoAviso ?? '') && (await op(listo)).drv === da, 'aviso antes de quitar un pedido en efectivo; al decir que no, sigue suyo', W.p.ultimoAviso);
    W.p.rechazar = false;
    await q(`update operations set driver_id = null where number = $1`, [listo]);

    // 2 · Sin señal: cobra, se lo quitan, vuelve la señal, la dueña decide y los dos lo ven.
    const x = await pedido('on_the_way');
    await A.p.goto(`${URL_}/repartidor?p=${x}`, { waitUntil: 'networkidle' });
    await A.p.getByRole('button', { name: /^Cobrar \$23(\.00)?\b/ }).click();
    await A.cx.setOffline(true);
    await A.p.getByRole('button', { name: /^Cobré \$23(\.00)?\b/ }).click();
    ok(await ve(A.p, /está guardado en este teléfono/), 'sin señal: el cobro queda guardado y no se vuelve a pedir');
    ok(await A.p.getByRole('button', { name: /^Cobrar \$/ }).count() === 0, 'sin señal: ya no ofrece cobrar otra vez');
    await cap(A.p, 'repartidor-sin-senal-390');
    const q1r = await R.asignarRepartidor(N, x, null, DUE.id); ok(q1r.ok, 'el negocio le quita el pedido', q1r);
    await A.cx.setOffline(false);
    ok(await hasta(async () => (await cobro(x))?.status === 'open'), 'al volver la señal, lo que marcó se guarda como cobro por decidir');
    ok(await ve(A.p, /Lo guardamos: lo aclara el negocio/), 'el repartidor lo ve: lo aclara el negocio');
    ok(await ve(A.p, /ya no es tuyo/), 'y se le dice que el pedido ya no es suyo, sin saltar a Inicio');
    await cap(A.p, 'repartidor-lo-aclara-y-quitado-390');
    for (const [V, w] of [[O, 390], [W, 1280]]) { await V.p.goto(panel(x), { waitUntil: 'networkidle' }); ok(await ve(V.p, /COBRO EN EFECTIVO POR DECIDIR/i), `panel ${w}: el cobro por decidir`); await cap(V.p, `panel-por-decidir-${w}`); }
    await W.p.goto(`${URL_}/panel/${N}/hoy`, { waitUntil: 'networkidle' }); ok(await ve(W.p, /COBROS EN EFECTIVO POR DECIDIR/i), 'Hoy lo lista'); await cap(W.p, 'panel-hoy-1280');
    await O.p.getByRole('button', { name: 'Ya cobró', exact: true }).click();
    await O.p.getByRole('button', { name: /^Confirmar: ya cobró \$23(\.00)?\b/ }).click();
    ok(await hasta(async () => (await op(x)).status === 'done') && (await op(x)).cash === 2300, '«Ya cobró» cierra el pedido con su efectivo', await op(x));
    ok(await ve(O.p, /COBRO DECIDIDO/i), 'la dueña ve lo decidido');
    await A.p.goto(`${URL_}/repartidor`, { waitUntil: 'networkidle' }); ok(await ve(A.p, /quedó como cobrado por ti/), 'y el repartidor también'); await cap(A.p, 'repartidor-decision-390');
    await W.p.goto(`${URL_}/panel/${N}/entrega`, { waitUntil: 'networkidle' }); ok(await ve(W.p, /COBROS QUE SUBIERON TARDE/i), 'Entrega: el corte muestra el cobro que subió tarde'); await cap(W.p, 'panel-entrega-corte-1280');

    // 3 · Dos teléfonos: a quien lo lleva ahora no se le pide cobrar; «No cobró», no está de acuerdo y decide el equipo.
    const y = await pedido('on_the_way');
    await A.p.goto(`${URL_}/repartidor?p=${y}`, { waitUntil: 'networkidle' });
    await A.p.getByRole('button', { name: /^Cobrar \$23(\.00)?\b/ }).click(); await A.cx.setOffline(true);
    await A.p.getByRole('button', { name: /^Cobré \$23(\.00)?\b/ }).click(); await ve(A.p, /está guardado/);
    await q(`update operations set driver_id = $2::bigint where number = $1`, [y, db_]);
    await B.p.goto(`${URL_}/repartidor?p=${y}`, { waitUntil: 'networkidle' }); ok(await ve(B.p, /Cobrar \$23(\.00)?\b/), 'antes de que suba, quien lo lleva ve el cobro');
    await A.cx.setOffline(false);
    ok(await hasta(async () => (await cobro(y))?.status === 'open'), 'sube lo del primero');
    ok(await ve(B.p, /No cobres/, 40000), 'el segundo teléfono se entera solo: no cobres');
    ok(await B.p.getByRole('button', { name: /^Cobrar \$/ }).count() === 0, 'y no se le pide cobrar');
    await cap(B.p, 'repartidor-no-cobres-390');
    await B.p.getByRole('button', { name: 'Ya me pagaron a mí' }).click(); ok(await ve(B.p, /SE DEBÍA COBRAR \$23(\.00)?\b/i), '«Ya me pagaron a mí»: dice lo que se debía cobrar');
    const caja = B.p.locator('input:visible').last(); await caja.fill('30'); ok(await B.p.getByRole('button', { name: /^Escribe hasta \$23(\.00)?\b/ }).isDisabled() && await B.p.getByRole('button', { name: /^Cobré/ }).count() === 0, 'y no pasa de ahí');
    await cap(B.p, 'repartidor-ya-me-pagaron-tope-390'); await caja.fill('23'); ok(await B.p.getByRole('button', { name: /^Cobré \$23(\.00)?\b/ }).isEnabled(), 'con el total, sí');
    await B.p.setViewportSize({ width: 1280, height: 900 }); await cap(B.p, 'repartidor-ya-me-pagaron-1280'); await B.p.setViewportSize({ width: 390, height: 844 });
    await W.p.goto(panel(y), { waitUntil: 'networkidle' });
    await W.p.getByRole('button', { name: 'No cobró', exact: true }).click();
    await W.p.locator('textarea').last().fill('La clienta dice que no pagó');
    await W.p.getByRole('button', { name: 'Confirmar: no cobró' }).click();
    ok(await hasta(async () => (await cobro(y)).outcome === 'no_cobro'), '«No cobró» con su motivo');
    await A.p.goto(`${URL_}/repartidor`, { waitUntil: 'networkidle' });
    await A.p.getByRole('button', { name: 'No estoy de acuerdo' }).first().click();
    await A.p.locator('textarea').last().fill('Sí me pagó en la puerta');
    await A.p.getByRole('button', { name: 'Enviar al equipo' }).click();
    ok(await hasta(async () => (await cobro(y)).disputa), '«No estoy de acuerdo» llega al equipo');
    for (const w of [1280, 390]) {
      const E = await nuevo(EQ.tel, w); await E.p.goto(`${URL_}/admin/repartidores?tab=cobros`, { waitUntil: 'networkidle' });
      ok(await ve(E.p, new RegExp(y)), `Super Admin ${w}: el caso sin decidir sale con su enlace`); await E.p.getByText(new RegExp(`${y}`)).first().click();
      ok(await ve(E.p, /no está de acuerdo/), `Super Admin ${w}: se ve el desacuerdo`); await cap(E.p, `admin-cobro-${w}`);
      if (w === 390) { await E.p.getByRole('button', { name: 'Ya cobró', exact: true }).click(); await E.p.getByRole('button', { name: /^Confirmar: ya cobró/ }).click(); ok(await hasta(async () => (await cobro(y)).outcome === 'cobro'), 'el equipo decide'); }
      await E.cx.close();
    }
    // 4 · El cliente pagó dos veces: queda por devolver, a la vista, hasta que el negocio lo marca.
    const z = await pedido('on_the_way'); await q(`update operations set driver_id = $2::bigint where number = $1`, [z, db_]);
    { const r1 = await R.pasoRepartidor(BETO.id, z, 'entregado', 2300, {}); if (!r1.ok) throw new Error('cobra el segundo: ' + JSON.stringify(r1)); await R.pasoRepartidor(ANA.id, z, 'entregado', 2300, {});
      const f = (await CT.listarCobros({ negocio: N, userId: DUE.id, cobros: true }, { numero: z })).filas[0]; const r2 = await CT.resolverCobro({ negocio: N, userId: DUE.id, cobros: true }, f.id, 'cobro', { motivo: '', monto: 2300 }); ok(r2.ok && r2.devolver === 2300, 'pagado dos veces: hay que devolver $23.00', r2); }
    for (const [V, w] of [[O, 390], [W, 1280]]) { await V.p.goto(panel(z), { waitUntil: 'networkidle' }); ok(await ve(V.p, /Falta devolverle \$23(\.00)?\b/), `panel ${w}: lo que falta devolver`); await cap(V.p, `panel-por-devolver-${w}`); }
    await O.p.getByRole('button', { name: /^Ya le devolví \$23(\.00)?\b/ }).click(); ok(await ve(O.p, /Devuelto al cliente: \$23(\.00)?\b/), 'marcado: queda dicho'); await cap(O.p, 'panel-devuelto-390');
    { await R.pasoRepartidor(ANA.id, z, 'entregado', 2000, {}); const Q = { negocio: N, userId: DUE.id, cobros: true }, f = (await CT.listarCobros(Q, { numero: z })).filas[0]; await CT.resolverCobro(Q, f.id, 'cobro', { motivo: '', monto: 2000 }); }
    for (const [V, w] of [[O, 390], [W, 1280]]) { await V.p.goto(panel(z), { waitUntil: 'networkidle' }); ok(await ve(V.p, /se le devolvieron \$3(\.00)? de más/), `panel ${w}: corregido a $20, dice que sobran $3`); await cap(V.p, `panel-corregido-${w}`); }
    { await R.pasoRepartidor(ANA.id, z, 'entregado', 1500, {}); const Q = { negocio: N, userId: DUE.id, cobros: true }, f = (await CT.listarCobros(Q, { numero: z })).filas[0]; await CT.resolverCobro(Q, f.id, 'no_cobro', { motivo: 'no fue así' }); }
    await A.p.goto(`${URL_}/repartidor`, { waitUntil: 'networkidle' }); ok(await ve(A.p, /este monto no cuenta\. Sigue lo ya decidido: \$20/), 'el repartidor ve que el monto nuevo no cuenta y cuál sigue'); await cap(A.p, 'repartidor-sigue-el-de-antes-390');
    await O.p.goto(`${URL_}/panel/${N}/entrega`, { waitUntil: 'networkidle' }); await ve(O.p, /COBROS QUE SUBIERON TARDE/i); await cap(O.p, 'panel-entrega-corte-390');
    ok(!errores.length, 'sin errores en las páginas', errores);
    console.log(`✓ cobro-tardio-reparto-ui: ${n}/${n}`);
  } finally { await b?.close(); if (mfa) await q(`delete from staff_mfa_pruebas where phone = $1`, [mfa]).catch(() => undefined); await q(`update delivery_drivers set status = 'removed', online = false where business_id = $1`, [N]).catch(() => undefined); await db.end().catch(() => undefined); }
})().catch((e) => { console.error('FALLO', e.message.split('\n').slice(0, 6).join(' | ')); process.exit(1); });
