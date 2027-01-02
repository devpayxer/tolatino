// 0829 · «Entregado» en el panel del negocio con un cobro en efectivo por decidir: el panel lo dice en palabras y el pedido queda igual; decidido el cobro, el mismo botón lo cierra.
// En la pantalla real, teléfono (español) y computadora (inglés). Negocio, dueña, clienta, repartidor y pedidos propios de esta corrida. Uso: node pruebas/e2e/cobro-tardio-panel-ui.cjs
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium, devices } = require('playwright'), crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs'); const { medios } = require('../lib/negocio-nuevo.cjs'); const { telNuevo } = require('../lib/telefono-libre.cjs'); const { hidratado } = require('../lib/hidratado.cjs'); const { conSuAncho } = require('../lib/su-ancho.cjs'); // un clic antes de que React conecte la página se pierde (WebKit, 27 dic)
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const URL_ = ENT.B, OUT = ENT.S + '/cap/', N = `cobui-${crypto.randomBytes(4).toString('hex')}`, D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S), R = L('repartidor'), CT = L('cobro-tardio');
let n = 0; const ok = (c, m, d) => { if (!c) throw new Error(`✗ ${m} ${d === undefined ? '' : JSON.stringify(d).slice(0, 400)}`); n++; console.log('  ✓', m); };
const persona = async (nombre) => { const tel = await telNuevo(q1); return { tel: tel.replace(/^\+1/, ''), id: (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'Prueba', 'hzl', 'es', true) returning id::text`, [tel, nombre])).id }; };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(URL_ + '/entrar'); await q('delete from otp_codes where phone = $1', ['+1' + tel]); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); const v = await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); if (!v.ok) throw new Error('no entró: ' + JSON.stringify([a, v]).slice(0, 200)); };
const op = (x) => q1(`select status, stage, driver_id::text as drv, (select count(*)::int from operation_events e where e.operation_id = o.id and e.kind = 'delivered') as rastro from operations o where number = $1`, [x]);
(async () => {
  let b;
  try {
    const DUE = await persona('Dora'), CLI = await persona('Rosa'), ANA = await persona('Ana');
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201')`, [N, `Cocina ${N}`]);
    await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_delivery, who, proof, auto_offer) values ($1, true, true, true, true, 'team', false, false) on conflict (business_id) do update set delivery = true, who = 'team', proof = false, auto_offer = false`, [N]);
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [N, DUE.id]);
    const drv = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind) select $1, 'hzl', id, 'Ana', phone, 'active', 'fixed' from users where id = $2::uuid returning id::text`, [N, ANA.id])).id;
    // Un pedido en efectivo en camino: Ana lo llevaba, se le quitó y después subió lo que cobró.
    const pedido = async () => { const x = String(1e11 + crypto.randomInt(0, 8e11));
      await q(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, tip_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, ready_at, driver_id, details)
        values ($1, 'order', 'hzl', $2, $3::uuid, 'confirmed', 'on_the_way', 'delivery', 2000, 0, 300, 2300, 'entrega', $4, true, now() - interval '40 minutes', now() - interval '20 minutes', $5::bigint, '{"to":{"street":"112 W Oak St","zip":"18201"}}'::jsonb)`, [x, N, CLI.id, crypto.randomUUID(), drv]);
      await R.asignarRepartidor(N, x, null, DUE.id); const r = await R.pasoRepartidor(ANA.id, x, 'entregado', 2300, {}); if (!r.guardado) throw new Error(`no se guardó: ${JSON.stringify(r)}`); return x; };
    const decide = async (x) => CT.resolverCobro({ negocio: N, userId: DUE.id, cobros: true }, (await q1(`select l.id::text from delivery_late_steps l join operations o on o.id = l.operation_id where o.number = $1 and l.status = 'open'`, [x])).id, 'no_cobro', { motivo: 'La clienta dice que no pagó' });
    b = await chromium.launch();
    for (const [k, o, boton, aviso] of [['tel', { ...devices['iPhone 13'], locale: 'es-US' }, 'Entregado', 'Un repartidor dice que ya cobró este pedido. Primero decide qué pasó con ese cobro.'],
      ['pc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'en-US' }, 'Delivered', 'A driver says they already collected cash for this order. First decide what happened with that payment.']]) {
      const x = await pedido(), cx = await b.newContext(o), err = []; await medios(cx); const p = await cx.newPage(); p.on('pageerror', (e) => err.push(e.message));
      await entrar(p, DUE.tel); if (k === 'pc') await cx.addCookies([{ name: 'tl_lang', value: 'en', url: URL_ }]);
      const V = (l) => l.filter({ visible: true }).first(), antes = await op(x);
      await p.goto(`${URL_}/panel/${N}/hoy?det=ped:${x}`); await conSuAncho(p); /* un iPad se pinta primero a 820 y vuelve a pintarse al medir */ const B = V(p.getByRole('button', { name: boton, exact: true })); await B.waitFor();
      // El recuadro del cobro llega con el pedido: desde que se ve el botón no se mueve nada (si llega después, un toque cae en otro).
      // Se mide su sitio sin la entrada deslizante de la ficha y sin redondear: sumar offsetTop cambia 1 px al acabar esa entrada aunque nada se mueva (2 ene, 1216 → 1217).
      const caja = V(p.getByText(k === 'pc' ? /cash payment to decide/i : /cobro en efectivo por decidir/i)), ya = await caja.isVisible(), donde = () => B.evaluate((e) => { let y = e.getBoundingClientRect().top + scrollY; for (let n = e; n; n = n.parentElement) { const t = getComputedStyle(n).transform; if (t !== 'none') y -= new DOMMatrix(t).m42; } return y; }), y0 = await donde(), ys = [];
      if (k === 'pc') { const h = await (await cx.request.get(p.url())).text(); ok(/CASH PAYMENTS TO DECIDE/.test(h), 'la lista de «Hoy», al lado, también viene en la página'); }
      for (let i = 0; i < 30; i++) { ys.push(await donde()); await p.waitForTimeout(100); }
      ok(ya && ys.every((y) => Math.abs(y - y0) < 0.5), `el recuadro del cobro sale con el pedido y los botones no se mueven (${k})`, { ya, y0, ys: [...new Set(ys)] });
      await (await hidratado(B)).click(); const T = V(p.getByText(aviso, { exact: false })); await T.waitFor({ timeout: 10000 }); await p.waitForTimeout(500); const c = await T.boundingBox(); await p.screenshot({ path: `${OUT}cobro-tardio-panel-${k}.png` });
      ok(JSON.stringify(await op(x)) === JSON.stringify(antes) && antes.status === 'confirmed' && antes.rastro === 0, `«${boton}»: el panel dice por qué no y el pedido queda igual (${k})`, await op(x));
      ok(!!c && c.x >= 0 && c.x + c.width <= await p.evaluate(() => innerWidth), /* el de verdad: en la tableta del CI no es el que se pidió */ `el aviso se lee entero (${k})`, c);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no se desborda (${k})`);
      const d = await decide(x); if (!d.ok) throw new Error('no se decidió: ' + JSON.stringify(d));
      await p.reload(); await V(p.getByText(/COBRO DECIDIDO|PAYMENT DECIDED/)).waitFor({ timeout: 15000 }); await (await hidratado(B)).click(); let f; for (let i = 0; i < 40; i++) { f = await op(x); if (f.status === 'done' || f.rastro) break; await p.waitForTimeout(250); }
      ok(f.rastro === 1 && f.stage !== 'on_the_way', `decidido el cobro, el mismo botón lo entrega una vez (${k})`, f); ok(!err.length, `sin errores en la página (${k})`, err); await cx.close();
    }
    console.log(`✓ cobro-tardio-panel-ui: ${n}/${n}`);
  } finally { await b?.close(); await q(`update delivery_drivers set status = 'removed', online = false where business_id = $1`, [N]).catch(() => undefined); await db.end().catch(() => undefined); }
})().catch((e) => { console.error('FALLO', e.message.split('\n').slice(0, 6).join(' | ')); process.exit(1); });
