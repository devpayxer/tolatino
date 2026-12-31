// S-89 · En pantalla: un pedido que pasó su hora sin estar listo. El panel dice «VA TARDE» y propone otra hora; el cliente la acepta, sigue esperando o cancela y le vuelve todo; y el que está
// listo y nadie recoge se cierra desde el panel. Teléfono y computadora, en los dos idiomas. Las reglas y el dinero: c6-tarde-base.cjs.
// Uso: node pruebas/correr.mjs c6-tarde · Capturas en <salida>/cap/tarde-*.png
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const path = require('path'), crypto = require('crypto');
const { chromium, devices } = require('playwright');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const U = ENT.B, CAP = path.join(ENT.S, 'cap', 'tarde-'), RUN = crypto.randomBytes(3).toString('hex'), B = `tardeui-${RUN}`;
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D }), 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const vis = (p, t) => p.getByText(t).locator('visible=true').first(), boton = (p, n) => p.getByRole('button', { name: n }).locator('visible=true').first();
const persona = async (n) => { const tel = await require('../lib/telefono-libre.cjs').telNuevo(q1); return { tel, id: (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, $2, 'Tarde', 'hzl') returning id::text`, [tel, n])).id }; };
const est = (n) => q1(`select o.id::text, o.status, o.cancel_reason as motivo, (select p.amount_cents - p.refunded_cents from payments p where p.operation_id = o.id order by p.id desc limit 1) as queda from operations o where o.number = $1`, [n]);
const hasta = async (n, f, m) => { let x; for (let k = 0; k < 60; k++) { x = await est(n); if (f(x)) return x; await new Promise((r) => setTimeout(r, 200)); } throw new Error(`${m} · ${JSON.stringify(x)}`); };
const mueve = async (n, sql, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(sql, [n, ...v]); await c.query('commit'); } finally { c.release(); } };
const era = (n, min) => mueve(n, `update operations set ready_at = now() - make_interval(mins => $2::int), promised_at = now() - make_interval(mins => $2::int) where number = $1`, [min]);
(async () => {
  let br; const err = [];
  try {
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201')`, [B, `Cocina ${RUN}`]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]')`, [B, d]);
    await q(`insert into delivery_settings (business_id, pickup, pay_card) values ($1, true, true) on conflict (business_id) do update set pickup = true, pay_card = true`, [B]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const cli = await persona('Pide'), dueno = await persona('Duena');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, dueno.id]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Platos","en":"Items"}') returning id::text`, [B])).id;
    const it = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels) values ($1, 'menu', $2::bigint, '{"es":"Pollo en salsa","en":"Chicken in sauce"}', 2000, 6, '{pick,dlv}') returning id::text`, [B, sec])).id;
    const RC = await L('margenes').reglaCargos(db, 'hzl'), k = L('margenes-calculo').cargosDe(RC, 2000, true), tax = Math.round(2000 * (await q1(`select tasa_articulo($1::bigint, 'hzl')::float as t`, [it])).t / 100);
    const pide = async () => { const r = await L('pedir').crearPedido(cli.id, { negocio: B, lineas: [{ item: it, ch: {}, q: 1 }], cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' }, regla: RC.regla, visto: { envio: 0, propina: 0, total: 2000 + tax + k.servicio + k.pequeno } }, 'pruebas');
      if (!r.ok) throw new Error(r.msg.es); const a = await L('pedidos').cambiarPaso(B, r.numero, 'aceptar', dueno.id); if (!a.ok) throw new Error(a.msg.es); await L('cobros').cobrarOperacion((await est(r.numero)).id); return r.numero; };
    br = await chromium.launch();
    const abre = async (u, movil, lang = 'es') => { const c = await br.newContext(movil ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }); await c.addCookies([{ name: 'tl_lang', value: lang, url: U }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await p.goto(`${U}/entrar`); await q('delete from otp_codes where phone = $1', [u.tel]); const t = u.tel.replace(/^\+1/, ''), a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); return p; };
    // La página se refresca sola: si repinta justo al desplazarse, ese elemento ya no está y se busca otra vez el de ahora.
    const verla = async (l, v = 5) => { try { await l.scrollIntoViewIfNeeded(); } catch (e) { if (!v || !/not attached/.test(String(e?.message))) throw e; await l.waitFor(); await verla(l, v - 1); } };
    const foto = async (p, n, l) => { if (l) await verla(l); await p.waitForTimeout(400); await p.screenshot({ path: `${CAP}${n}.png` }); };
    const ct = await abre(cli, true), cc = await abre(cli, false, 'en'), nt = await abre(dueno, true), nc = await abre(dueno, false, 'en'), P = `${U}/panel/${B}/hoy`;

    let n = await pide(); await era(n, 16); await ct.goto(`${U}/pedido/${n}`); await vis(ct, 'Tu pedido se está tardando').waitFor();
    ok(await ct.locator('[data-tarde=espera]').isVisible() && !(await boton(ct, /devuelvan todo/).count()), 'a los 16 min: va tarde, y todavía no hay botón de cancelar'); await foto(ct, '1-cliente-espera-tel', ct.locator('[data-tarde]'));
    await nt.goto(P); await vis(nt, 'VA TARDE').waitFor(); await foto(nt, '2-hoy-tel', vis(nt, 'VA TARDE')); ok(true, 'Hoy lo marca «VA TARDE»');
    await nt.goto(`${P}?det=ped:${n}`); await boton(nt, 'Proponer otra hora').click(); ok(await boton(nt, 'Elige una hora').isDisabled(), 'sin elegir no se envía');
    await boton(nt, /^\d+:\d\d [AP]M$/).click(); await foto(nt, '3-propone-tel', boton(nt, /^Proponer las? /)); const dijo = (await boton(nt, /^Proponer las? /).innerText()).match(/\d+:\d\d [AP]M/)[0]; await boton(nt, /^Proponer las? /).click(); await vis(nt, /El cliente todavía no contesta/).waitFor();
    ok((await vis(nt, /El cliente todavía no contesta/).innerText()).includes(dijo), `la hora propuesta es la del botón (${dijo})`); ok(true, 'propuesta: el panel espera al cliente');
    await cc.goto(`${U}/pedido/${n}`); await vis(cc, 'The business suggests another time').waitFor(); await foto(cc, '4-cliente-decide-comp', cc.locator('[data-tarde=propone]')); await boton(cc, 'That works').click(); await cc.locator('[data-tarde=acepto]').waitFor(); ok(true, 'el cliente la acepta en computadora, en inglés');
    await nc.goto(`${P}?det=ped:${n}`); await vis(nc, /The client accepted the new time/).waitFor(); await foto(nc, '5-aceptada-comp', vis(nc, /The client accepted/)); ok(true, 'y el panel lo sabe');

    n = await pide(); await era(n, 35); await ct.goto(`${U}/pedido/${n}`); await ct.locator('[data-tarde=puede]').waitFor(); await boton(ct, 'Seguir esperando').click(); await vis(ct, /Nos dijiste que sigues esperando/).waitFor(); ok(await boton(ct, 'Cancelar y que me devuelvan todo').isVisible(), 'seguir esperando no le quita poder cancelar');
    await boton(ct, 'Cancelar y que me devuelvan todo').click(); await vis(ct, /¿Cancelar el pedido\?/).waitFor(); await foto(ct, '6-confirma-tel', ct.locator('[data-tarde]')); ok((await est(n)).status === 'confirmed', 'un toque no cancela: pregunta');
    await boton(ct, 'Sí, cancelar').click(); const x = await hasta(n, (z) => z.status === 'cancelled' && z.queda === 0, 'no volvió todo'); ok(x.motivo === 'sin_listo', 'cancelado y con todo de vuelta', x);
    await vis(ct, 'Pedido cancelado').waitFor(); await vis(ct, /Te devolvimos/).waitFor(); await foto(ct, '7-cancelado-tel'); ok(!(await ct.locator('[data-tarde]').count()), 'su página dice qué volvió');
    await nt.goto(`${P}?det=ped:${n}`); await vis(nt, /El cliente canceló este pedido/).waitFor(); await foto(nt, '8-panel-cancelado-tel', vis(nt, /El cliente canceló este pedido/)); ok(true, 'el panel dice por qué');

    n = await pide(); const l = await L('pedidos').cambiarPaso(B, n, 'listo', dueno.id); if (!l.ok) throw new Error(l.msg.es);
    await ct.goto(`${U}/pedido/${n}`); await cc.goto(`${U}/pedido/${n}`); const gt = ct.locator('[data-guarda]').locator('visible=true').first(), gc = cc.locator('[data-guarda]').locator('visible=true').first(); await gt.waitFor(); await gc.waitFor();
    ok(/^Te lo guardan hasta .*no se devuelve/.test(await gt.innerText()) && /^They will hold it until .*not refunded/.test(await gc.innerText()), `listo: su pedido dice hasta cuándo se guarda («${await gt.innerText()}»)`); const eta = (await ct.locator('[data-eta]').locator('visible=true').first().locator('xpath=..').innerText()).replace(/\s+/g, ' '), real = (await q(`select to_char(max(at) at time zone 'America/New_York', 'FMHH12:MI AM') as h from operation_events where kind = 'ready' and operation_id = (select id from operations where number = $1)`, [n]))[0].h; ok(eta === `LISTO DESDE LAS ${real}`, `y desde qué hora está listo, no la que se había calculado («${eta}»)`); await foto(ct, '8b-listo-tel', gt); await foto(cc, '8b-listo-comp', gc);
    await era(n, 40); await mueve(n, `update operation_events set at = now() - make_interval(mins => $2::int) where kind = 'ready' and operation_id = (select id from operations where number = $1)`, [40]);
    const guarda = (h) => q(`insert into operation_delays (operation_id, business_id, city_id, hold_until) select id, business_id, city_id, now() + make_interval(hours => $2::int) from operations where number = $1 on conflict (operation_id) do update set hold_until = excluded.hold_until`, [n, h]);
    await q(`insert into notif_once (key, at) select 'ord_sin_recoger:' || id, now() - interval '61 minutes' from operations where number = $1 on conflict (key) do update set at = excluded.at`, [n]); await guarda(3);
    await nt.goto(`${P}?det=ped:${n}`); await vis(nt, /se le guarda hasta/).waitFor(); ok(!(await boton(nt, 'Nadie lo recogió').count()), 'mientras se le guarda, no se puede cerrar'); await foto(nt, '9a-guarda-tel', boton(nt, /^Guardarlo hasta/)); await boton(nt, /^Guardarlo hasta/).click(); await vis(nt, /Ya se lo dijimos al cliente/).waitFor(); ok(true, 'el negocio le da más tiempo');
    await guarda(-1);
    await nc.goto(`${P}?det=ped:${n}`); await boton(nc, 'Nobody picked it up').click(); await vis(nc, /nothing is refunded/).waitFor(); await foto(nc, '9-norecogido-comp', boton(nc, 'Confirm and close')); await boton(nc, 'Confirm and close').click();
    const z = await hasta(n, (w) => w.status === 'cancelled', 'no se cerró'); ok(z.motivo === 'no_recogido' && z.queda > 0, 'se cierra y lo cobrado se queda', z);
    await ct.goto(`${U}/pedido/${n}`); await vis(ct, 'Nadie lo recogió').waitFor(); await foto(ct, '10-norecogido-tel'); await ct.goto(`${U}/pedido/${n}/ayuda?de=compa`); await vis(ct, 'No estaba listo').waitFor(); await foto(ct, '11-ayuda-tel'); ok(true, 'el cliente lo ve y puede decir que no estaba listo');
    ok(!err.length, 'sin errores de JavaScript', err);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e?.stack ?? e); }
  finally { await q(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); if (br) await br.close(); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} c6-tarde: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
