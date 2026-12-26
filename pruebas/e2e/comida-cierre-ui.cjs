// COM-27, 28, 30 a 36 (cierre de Comida, 25 dic) · En pantalla: «En cocina» dice los platos y la nota sin abrir el pedido; ya listo no se habla de los minutos de más; la comisión de un
// cobro devuelto en parte es la misma que suma la semana; lo liberado no lleva comisión en Transacciones; si el cliente cancela su mesa, el restaurante recibe su aviso; y la página solo ofrece lo
// que se puede pedir. Teléfono (ES) y computadora (EN). Uso: node pruebas/correr.mjs comida-cierre-ui · Capturas en <salida>/cap/cierre-*.png
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const path = require('path'), crypto = require('crypto');
const { chromium, devices } = require('playwright');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const U = ENT.B, CAP = path.join(ENT.S, 'cap', 'cierre-'), RUN = crypto.randomBytes(3).toString('hex'), B = `cierreui-${RUN}`, B2 = `cierresin-${RUN}`;
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D }), 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const vis = (p, t) => p.getByText(t).locator('visible=true').first(), boton = (p, n) => p.getByRole('button', { name: n }).locator('visible=true').first();
const persona = async (n) => { const tel = await require('../lib/telefono-libre.cjs').telNuevo(q1); return { tel, id: (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, $2, 'Cierre', 'hzl') returning id::text`, [tel, n])).id }; };
const est = (n) => q1(`select o.id::text, o.status, o.stage, o.extra_min as mas, p.status as pago, p.amount_cents as a, p.refunded_cents as r, p.fee_cents as f, p.service_cents as s from operations o left join payments p on p.operation_id = o.id where o.number = $1`, [n]);
const hasta = async (n, f, m) => { let x; for (let k = 0; k < 75; k++) { x = await est(n); if (f(x)) return x; await new Promise((r) => setTimeout(r, 200)); } throw new Error(`${m} · ${JSON.stringify(x)}`); };
const usd = (c) => `$${(c / 100).toFixed(2).replace(/\.00$/, '')}`, NOTA = 'Soy alérgica al maní, por favor laven la tabla antes de cortar', PLATO = 'Sin cebolla';
(async () => {
  let br; const err = [];
  try {
    const cli = await persona('Pide'), dueno = await persona('Duena');
    for (const [b, tarjeta] of [[B, true], [B2, false]]) {
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address, phone, filter_values) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos,delivery,mesas}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201', '+15705550100', '{delivery,pickup}')`, [b, `Fonda ${b.slice(6)}`]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]')`, [b, d]);
      await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_pickup, pay_cash_delivery, who) values ($1, true, true, $2, true, false, 'team') on conflict (business_id) do update set pickup = true, delivery = true, pay_card = $2, pay_cash_pickup = true, pay_cash_delivery = false`, [b, tarjeta]);
      await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [b, dueno.id]);
    }
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const plato = async (b, es, en, c) => { const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Platos","en":"Items"}') returning id::text`, [b])).id;
      return (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels) values ($1, 'menu', $2::bigint, $3::jsonb, $4, 6, '{pick,dlv}') returning id::text`, [b, sec, JSON.stringify({ es, en }), c])).id; };
    const it = await plato(B, 'Pollo en salsa', 'Chicken in sauce', 2000), it2 = await plato(B, 'Arroz blanco', 'White rice', 500); await plato(B2, 'Sancocho', 'Stew', 900);
    const RC = await L('margenes').reglaCargos(db, 'hzl'), k = L('margenes-calculo').cargosDe(RC, 4500, true), tasa = async (i) => (await q1(`select tasa_articulo($1::bigint, 'hzl')::float as t`, [i])).t;
    const tax = Math.round(4000 * (await tasa(it)) / 100) + Math.round(500 * (await tasa(it2)) / 100);
    const pide = async () => { const r = await L('pedir').crearPedido(cli.id, { negocio: B, lineas: [{ item: it, ch: {}, q: 2, nota: PLATO }, { item: it2, ch: {}, q: 1 }], cuando: 'asap', nota: NOTA, clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' }, regla: RC.regla, visto: { envio: 0, propina: 0, total: 4500 + tax + k.servicio + k.pequeno } }, 'pruebas');
      if (!r.ok) throw new Error(r.msg.es); return r.numero; };
    br = await chromium.launch();
    const abre = async (u, movil, lang = 'es') => { const c = await br.newContext(movil ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }); await c.addCookies([{ name: 'tl_lang', value: lang, url: U }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await p.goto(`${U}/entrar`); await q('delete from otp_codes where phone = $1', [u.tel]); const t = u.tel.replace(/^\+1/, ''), a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); return p; };
    const foto = async (p, n, l) => { if (l) await l.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({ path: `${CAP}${n}.png` }); };
    const ct = await abre(cli, true), cc = await abre(cli, false, 'en'), nt = await abre(dueno, true), nc = await abre(dueno, false, 'en'), P = `${U}/panel/${B}`;
    const LOS2 = [[nt, 'tel', 'es'], [nc, 'comp', 'en']], fila = (p, n) => p.locator('[role=listitem]', { hasText: `#${n}` }).locator('visible=true').first();

    console.log('COM-31 · «En cocina»'); const n = await pide();
    await nt.goto(`${P}/hoy?h=pend`); await fila(nt, n).waitFor(); ok(!(await fila(nt, n).innerText()).includes('maní'), 'por aceptar: dice que trae una nota, y se lee al abrirlo');
    await fila(nt, n).getByRole('button', { name: 'Aceptar', exact: true }).click(); const cob = await hasta(n, (x) => x.pago === 'captured', 'no cobró');
    for (const [p, nom, lang] of LOS2) { await p.goto(`${P}/hoy?h=cocina`); await fila(p, n).waitFor(); const t = (await fila(p, n).innerText()).replace(/\s+/g, ' ');
      ok((lang === 'es' ? /2 × Pollo en salsa, Arroz blanco/ : /2 × Chicken in sauce, White rice/).test(t) && t.includes(NOTA) && t.includes(PLATO), `en cocina (${nom}): los platos y la nota entera, sin abrirlo`, t); await foto(p, `31-cocina-${nom}`, fila(p, n)); }

    console.log('COM-28 · los minutos de más'); await nt.goto(`${P}/hoy?det=ped:${n}`); await boton(nt, '+15 min').click(); await hasta(n, (x) => x.mas === 15, 'no sumó');
    await ct.goto(`${U}/pedido/${n}`); await ct.locator('[data-mas-min]').locator('visible=true').first().waitFor(); ok(true, 'en cocina: el cliente lee la hora nueva');
    await nt.goto(`${P}/hoy?det=ped:${n}`); await boton(nt, /listo/i).click(); await hasta(n, (x) => x.stage === 'ready', 'no quedó listo');
    for (const [p, nom] of [[ct, 'tel'], [cc, 'comp']]) { await p.goto(`${U}/pedido/${n}`); await vis(p, `#${n}`).waitFor(); await p.waitForTimeout(600); ok(!await p.locator('[data-mas-min]').locator('visible=true').count(), `listo (${nom}): ya no habla de los minutos`); await foto(p, `28-listo-${nom}`); }

    console.log('COM-27 · Cobros');
    await nt.goto(`${P}/hoy?det=ped:${n}`); await boton(nt, 'Devolver dinero').click(); await nt.getByLabel(/MONTO/).locator('visible=true').first().fill('20'); await nt.getByLabel(/MOTIVO/).locator('visible=true').first().fill('Faltó un plato'); await boton(nt, /^Devolver/).click();
    const x = await hasta(n, (z) => z.r === 2000, 'no devolvió'), queda = (c) => Math.trunc(c * (x.a - x.r) / x.a), com = queda(x.f) - queda(x.s), srv = queda(x.s), semana = (await L('cobros').cobrosPanel(B)).semana;
    ok(cob.f > 0 && com > 0 && semana.servicio === srv && semana.comision - (semana.comision === com ? 0 : srv) === com, 'la semana, con un solo cobro, dice esa comisión', { com, srv, semana, x });
    for (const [p, nom, lang] of LOS2) { await p.goto(`${P}/cobros`); await fila(p, n).waitFor(); const t = (await fila(p, n).innerText()).replace(/\s+/g, ' ');
      ok(t.includes(`${lang === 'es' ? 'comisión' : 'fee'} ${usd(com)}`) && t.includes(`${lang === 'es' ? '(de To’Latino)' : '(To’Latino’s)'} ${usd(srv)}`), `cobros (${nom}): la línea dice ${usd(com)} y ${usd(srv)}, como la semana`, t); await foto(p, `27-cobros-${nom}`, fila(p, n)); }

    ok(!/Encender la tarjeta en Pedidos/.test(await nt.locator('body').innerText()) && !/Turn on cards in Orders/.test(await nc.locator('body').innerText()), 'COM-35 · ya encendida, no ofrece encenderla');
    await q(`update delivery_settings set pay_card = false where business_id = $1`, [B]); await nt.goto(`${P}/cobros`); await vis(nt, 'Encender la tarjeta en Pedidos').waitFor(); ok(true, 'apagada: sí lo ofrece'); await q(`update delivery_settings set pay_card = true where business_id = $1`, [B]);

    console.log('COM-34 · «Así lo ve el cliente»');
    for (const [cp, cd, es1, es2, en1, en2] of [[true, false, 'Paga con tarjeta en la app o en efectivo al recoger.', /Paga el delivery con tarjeta en la app/, 'Pays by card in the app or cash at pickup.', /Pays for delivery by card in the app/], [false, true, 'Paga con tarjeta en la app.', /Paga con tarjeta en la app o en efectivo al recibir/, 'Pays by card in the app.', /Pays by card in the app or cash on delivery/]]) {
      await q(`update delivery_settings set pay_cash_pickup = $2, pay_cash_delivery = $3 where business_id = $1`, [B, cp, cd]);
      for (const [p, nom, lang] of LOS2) { await p.goto(`${P}/vendes/pedidos`); const l = p.getByText(lang === 'es' ? es1 : en1, { exact: true }).locator('visible=true').first(); await l.waitFor(); const t = await p.locator('body').innerText();
        ok((lang === 'es' ? es2 : en2).test(t) && !/No tiene cómo pagar|No way to pay/.test(t), `efectivo al recoger ${cp ? 'sí' : 'no'}, al entregar ${cd ? 'sí' : 'no'} (${nom}): nombra las formas que hay`); await foto(p, `34-cliente-${cp ? 'a' : 'b'}-${nom}`, l); } }
    await q(`update delivery_settings set pay_cash_pickup = true, pay_cash_delivery = false where business_id = $1`, [B]);

    console.log('COM-36 · el repartidor'); { const rep = await persona('Reparte'), d = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind) values ($1, 'hzl', $2::uuid, 'Reparte Cierre', $3, 'active', 'fixed') returning id`, [B, rep.id, rep.tel])).id, base = String(Date.now()).slice(-10);
      const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica');
        for (const [num, st, stage, dado] of [[`91${base}`, 'done', 'delivered', 2000], [`92${base}`, 'confirmed', 'on_the_way', null]]) await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, driver_id, subtotal_cents, total_cents, cash_collected_cents, cash_collected_at, confirmed_at, promised_at, done_at, details, client_key, is_test) values ($1, 'order', 'hzl', $2, $3, $4, $5, 'delivery', 'entrega', $6, 2656, 2656, $7::int, case when $7::int is null then null else now() end, now(), now(), case when $7::int is null then null else now() end, '{"address":{"street":"420 N Wyoming St","zip":"18201"}}'::jsonb, gen_random_uuid(), true)`, [num, B, cli.id, st, stage, d, dado]);
        await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
      const rt = await abre(rep, true), rc = await abre(rep, false, 'en');
      for (const [p, nom, a, b] of [[rt, 'tel', 'cobraste $20', 'cobrar $26.56'], [rc, 'comp', 'you collected $20', 'collect $26.56']]) { await p.goto(`${U}/repartidor`); await p.getByText(nom === 'tel' ? 'PEDIDOS' : 'ORDERS', { exact: true }).locator('visible=true').last().click(); await vis(p, /ENTREGADOS HOY|DELIVERED TODAY/).waitFor(); const t = (await p.locator('body').innerText()).replace(/\s+/g, ' '); await foto(p, `36-repartidor-${nom}`);
        ok(t.includes(a) && t.split(b).length === 2, `repartidor (${nom}): el entregado dice lo que se anotó y el que falta, lo que se cobra`, t.slice(0, 700)); } }

    console.log('COM-32 · Transacciones'); const m = await pide(); const pc = await L('pedidos').cambiarPaso(B, m, 'rechazar', dueno.id, undefined, { motivo: { m: 'cierre', t: '' } }); if (!pc.ok) throw new Error(JSON.stringify(pc));
    const lib = await hasta(m, (z) => z.pago === 'released', 'no soltó'); const T = L('admin-tx'), eq = { id: dueno.id, cities: [], ciudadesRol: [], puede: () => true }, tx = async (num) => (await T.listaTx(eq, T.leerFiltrosTx({ q: num }))).filas.find((f) => f.num === num);
    ok(lib.f > lib.s && (await tx(m)).comision === 0, 'liberado: sin comisión', { lib, c: (await tx(m)).comision }); ok((await tx(n)).comision === com, 'devuelto en parte: la misma comisión que ve el negocio', (await tx(n)).comision);

    console.log('COM-30 · la mesa que cancela el cliente'); const R = `R-${String(Date.now()).slice(-9)}`;
    await q(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, pay_mode, confirmed_at, client_key, is_test) values ($1, 'table', 'hzl', $2, $3, 'confirmed', now() + interval '3 days', 90, 4, '{}'::jsonb, 'none', now(), gen_random_uuid(), true)`, [R, B, cli.id]);
    await ct.goto(`${U}/reserva/${R}`); await boton(ct, 'Cancelar reservación').click(); await boton(ct, 'Sí, cancelar').click(); await vis(ct, /ya lo sabe/).waitFor(); await foto(ct, '30-cliente-tel');
    let av; for (let i = 0; i < 40 && !(av = (await q(`select title, body from notifications where user_id = $1::uuid and tpl = 'biz_rsv_cx'`, [dueno.id]))).length; i++) await new Promise((r) => setTimeout(r, 200));
    ok(av.length === 1 && av[0].body.includes(R) && /Pide/.test(av[0].body), 'el restaurante recibe un aviso, con quién y cuál', av);
    for (const [p, nom, lang] of LOS2) { await p.goto(`${U}/avisos`); const a = vis(p, lang === 'es' ? 'Cancelaron una mesa' : /A table was cancelled|Cancelaron una mesa/); await a.waitFor({ timeout: 15000 }); await foto(p, `30-aviso-${nom}`, a); }

    console.log('COM-33 · lo que se puede pedir');
    for (const [p, nom, lang] of [[ct, 'tel', 'es'], [cc, 'comp', 'en']]) for (const [b, dlv] of [[B2, false], [B, true]]) { await p.goto(`${U}/n/${b}`); await p.getByRole('button', { name: /^(Pedir|Ordenar|Order)\b/ }).locator('visible=true').first().waitFor({ timeout: 15000 }).catch(() => 0); await p.waitForTimeout(600);
      const t = (await p.locator('body').innerText()).replace(/\s+/g, ' '), dice = (lang === 'es' ? /Delivery o recoger/ : /Delivery or pickup/i).test(t); ok(dice === dlv && (dlv || (lang === 'es' ? /Para recoger\./ : /Pickup\./).test(t)), `página (${nom}): ${dlv ? 'con tarjeta sigue diciendo las dos' : 'sin cómo cobrar un delivery, solo recoger'}`, t.slice(0, 700)); if (!dlv) await foto(p, `33-pagina-${nom}`, vis(p, lang === 'es' ? /Para recoger\./ : /Pickup\./)); }
    ok(!err.length, 'sin errores de JavaScript', err);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e?.stack ?? e); for (const c of br?.contexts() ?? []) for (const p of c.pages()) console.log('   ·', p.url(), (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 700)); }
  finally { await q(`update businesses set status = 'suspended' where id = any($1)`, [[B, B2]]).catch(() => undefined); if (br) await br.close(); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} comida-cierre-ui: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
