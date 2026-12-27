// 24 dic (revisión de Comida) · Hoy dice la pausa y deja reanudar, y cuenta la ayuda sin contestar; el atajo «Mucho trabajo» abre Horarios; lo que no se entregó no dice «Lo cancelaste»;
// la página del negocio en pausa no promete hora de llegada; sin el pin en el mapa no se ofrece delivery y el dueño lo sabe.
// Uso: node pruebas/correr.mjs c6-panel-hoy · Capturas en <salida>/cap/hoy-*.png
const ENT = require('../lib/entorno.cjs');
const path = require('path'), crypto = require('crypto');
const { chromium, devices } = require('playwright');
const F = require('./c6-culpas-base.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const U = ENT.B, CAP = path.join(ENT.S, 'cap', 'hoy-'), BIZ = 'sabor-dominicano';
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const vis = (p, t) => p.getByText(t).locator('visible=true').first();
(async () => {
  let br, geo, dlv; const err = [];
  try {
    br = await chromium.launch();
    const abre = async (tel, movil, lang = 'es') => {
      const c = await br.newContext(movil ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: U }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
      if (tel) { await p.goto(`${U}/entrar`); await F.q('delete from otp_codes where phone = $1', [`+1${tel}`]); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); }
      return p;
    };
    const t = await abre('5705550133', true), P = `${U}/panel/${BIZ}`;
    dlv = await F.q1(`select delivery from delivery_settings where business_id = $1`, [BIZ]);
    // 1 · La pausa
    await F.q(`insert into menu_settings (business_id, pause_until, pause_kind) values ($1, now() + interval '1 hour', '60') on conflict (business_id) do update set pause_until = excluded.pause_until, pause_kind = '60'`, [BIZ]);
    await t.goto(`${P}/hoy`); await vis(t, /Pedidos en línea en pausa hasta/).waitFor(); await t.screenshot({ path: `${CAP}pausa-tel.png` });
    ok(true, 'Hoy dice que los pedidos están en pausa');
    const cli = await abre(null, true); await cli.goto(`${U}/n/${BIZ}`); await vis(cli, /PEDIDOS EN LÍNEA EN PAUSA/i).waitFor(); const f = await cli.locator('body').innerText();
    ok(!/LLEGA ENTRE|LISTO A LAS/i.test(f), 'la página en pausa no promete hora', f.match(/LLEGA ENTRE.*|LISTO A LAS.*/i)?.[0]); await cli.screenshot({ path: `${CAP}ficha-pausa-tel.png` });
    const d = await abre('5705550133', false, 'en'); await d.goto(`${P}/hoy`); await vis(d, /Online orders paused until/).waitFor(); await d.screenshot({ path: `${CAP}pausa-comp.png` }); ok(true, 'computadora, en inglés');
    await t.getByText('Reanudar', { exact: true }).locator('visible=true').first().click();
    let n = 1; for (let k = 0; k < 40 && n; k++) { n = (await F.q1(`select count(*)::int as n from menu_settings where business_id = $1 and pause_until > now()`, [BIZ])).n; if (n) await t.waitForTimeout(150); }
    ok(!n, '«Reanudar» la quita desde Hoy');
    // 2 · El atajo
    await t.goto(`${P}/vendes/pedidos`); await vis(t, 'Mucho trabajo y último pedido').click(); await vis(t, /PAUSAR PEDIDOS EN LÍNEA/).waitFor(); ok(/\/menu/.test(t.url()), 'el atajo abre Horarios, no los platos', t.url());
    // 3 · Ayuda sin contestar y lo no entregado
    const u = (await F.q1(`insert into users (phone, first_name, last_name) values ($1, 'Nora', 'Hoy') returning id::text`, [await F.telNuevo()])).id;
    const pedido = async (st, extra = '') => { const num = String(1e11 + crypto.randomInt(0, 8e11));
      return { num, op: (await F.q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, sent_at${extra ? ', cancelled_at, cancelled_by, cancel_reason' : ', done_at'})
        select $1, 'order', b.city_id, b.id, $3::uuid, $4, $5, 'delivery', 1000, 0, 1000, 'entrega', $6, true, now(), now(), now()${extra} from businesses b where b.id = $2 returning id::text`, [num, BIZ, u, st, st === 'done' ? 'delivered' : 'on_the_way', crypto.randomUUID()])).op ?? null }; };
    const ay = await pedido('done'); ay.op = (await F.q1(`select id::text from operations where number = $1`, [ay.num])).id;
    const cuenta = async () => { await t.goto(`${P}/hoy`); return Number((await vis(t, /^ESPERAN TU RESPUESTA$/).locator('xpath=..').innerText()).match(/\n(\d+)/)?.[1]); };
    const antes = await cuenta();
    await F.q(`insert into help_requests (number, operation_id, business_id, user_id, city_id, reason, wants, items, status) select $2, o.id, o.business_id, o.user_id, o.city_id, 'nollego', 'devolver', '[]'::jsonb, 'open' from operations o where o.id = $1::bigint`, [ay.op, `H-${crypto.randomInt(700000, 999999)}`]);
    const luego = await cuenta(); ok(luego === antes + 1, 'un «No me llegó» sin contestar cuenta en «Esperan tu respuesta»', { antes, luego });
    await t.goto(`${P}/hoy?det=ped:${ay.num}`); await vis(t, 'Pide que le devuelvan el dinero del pedido').waitFor(); ok(true, 'sin platos elegidos, dice «el dinero del pedido»');
    const ne = await pedido('cancelled', `, 'business', 'enc_no_llevado'`);
    await t.goto(`${P}/hoy?det=ped:${ne.num}`); await vis(t, /No se entregó a las/).waitFor(); ok(!/Lo cancelaste a las/.test(await t.locator('body').innerText()), 'lo que no se entregó no dice «Lo cancelaste»');
    // 4 · Sin el pin
    geo = await F.q1(`select st_astext(geo) as g from businesses where id = $1`, [BIZ]);
    await F.q(`update delivery_settings set delivery = true where business_id = $1`, [BIZ]); await F.q(`update businesses set geo = null where id = $1`, [BIZ]);
    ok((await F.q1(`select geo_publico is null as x from businesses where id = $1`, [BIZ])).x, 'preparado: el local queda sin punto');
    await t.goto(`${P}/entrega`); await vis(t, /No ubicamos tu local en el mapa/).waitFor(); await t.screenshot({ path: `${CAP}sin-pin-tel.png` }); ok(true, 'Entrega le dice al dueño que ponga el pin');
    await cli.goto(`${U}/n/${BIZ}?tab=menu`); await cli.waitForTimeout(800); ok(!/LLEGA ENTRE/i.test(await cli.locator('body').innerText()), 'la página no ofrece delivery sin punto');
    ok(!err.length, 'sin errores de JavaScript', err);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e?.stack ?? e); }
  finally {
    if (geo?.g) await F.q(`update businesses set geo = st_geogfromtext('SRID=4326;' || $2) where id = $1`, [BIZ, geo.g]).catch((e) => console.log(e.message));
    if (dlv) await F.q(`update delivery_settings set delivery = $2 where business_id = $1`, [BIZ, dlv.delivery]).catch(() => undefined);
    await F.q(`update help_requests set status = 'resolved' where business_id = $1 and status = 'open' and reason = 'nollego' and user_id in (select id from users where last_name = 'Hoy')`, [BIZ]).catch(() => undefined);
    if (br) await br.close();
    await F.fin();
  }
  console.log(`\n${fallas ? '✗' : '✓'} c6-panel-hoy: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
