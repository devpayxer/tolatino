// 7 dic (9w-12p1) · LAUNCH «Llamar en los pedidos de comida y del mercado (9w-6)». La llamada con número oculto entre el repartidor y el cliente de un
// pedido de comida o del envío del mercado (los pedidos no usan tramos, 0271), con LAS MISMAS reglas que un tramo (migración 0306), de punta a punta contra la base
// de pruebas con los archivos REALES (apps/web/lib/llamada.ts con el SIMULADOR de Telnyx), cada parte en UNA transacción que se deshace al final.
//   A. La base y el servidor de la llamada: solo con la entrega activa («confirmed» con su repartidor), cada quien llama desde SU teléfono y el puente va al
//      teléfono del OTRO sin que nadie lo vea (el simulador anota solo su huella), con «A» se puentea, sin verificar pide el PIN, PIN mal → bloqueada, la
//      entrega que termina a media espera no se puentea, el interruptor, los topes (viaje, ráfaga y mes), quien no es parte, y la llamada_tomar vieja no toma
//      un intento de un pedido. Comida y mercado.
//   B. Las pantallas servidas (necesita el servidor: pruebas/servir/servir.sh): «Llamar al cliente» en el viaje del repartidor y «Llamar al repartidor» en el
//      seguimiento del pedido (comida y mercado), con el PIN junto al botón; 390 y 1440, ES y EN, con captura (LLA9W12P1_CAPTURAS=carpeta; si no, la salida).
// Uso: DATABASE_URL=… node pruebas/e2e/lla9w12p1.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { preparar: prepararLlamada } = require('../lib/llamada-prueba.cjs');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
if (process.env.STRIPE_SECRET_KEY) { console.error('✗ esta prueba corre contra el simulador: quita STRIPE_SECRET_KEY'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();
let nPed = 0;
// Un pedido a domicilio ya aceptado y con su repartidor: comida (kind 'order') o envío del mercado (kind 'market_order'), de `cliente`, llevado por la fila `driver`.
const pedidoCon = async (X, { cliente, driver, kind = 'order', status = 'confirmed' }) => {
  const { v1 } = X;
  const num = kind === 'order' ? (await v1(`select nextval('operations_order_seq')::text as n`)).n : `M-${String(Math.floor(Math.random() * 1e7) + nPed++).padStart(7, '0')}`;
  const id = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, confirmed_at, status_detail, client_key, is_test, details, driver_id)
    values ($1, $2, 'hzl', $3, $4::uuid, $5, 'accepted', 'delivery', 'app', 1000, 0, 1000, now(), now(), $6, gen_random_uuid(), true, '{"to":{"street":"120 N Wyoming St","apt":"2B","zip":"18201"}}'::jsonb, $7::bigint) returning id::text`,
    [num, kind, X.NEG, cliente, status, kind === 'market_order' ? 'listo' : null, driver])).id;
  return { id, numero: num };
};

async function parteA() {
  let X = null;
  try {
    X = await prepararLlamada();
    const { L, V, CIF, suelta, v1, atrasar, config, telDe, llamadas, ordenes, pide, otroUsuario, uFijo, uIndep, fijo, indep } = X;
    const NUM = V.numeroVoz(), telPide = await telDe(pide), telFijo = await telDe(uFijo), telInes = await telDe(uIndep);
    const filas = async (id) => (await suelta(`select id::text, caller_role as de, callee_role as a, status, end_reason as motivo, order_id::text as pedido, leg_id::text as tramo, operation_id::text as op, duration_sec as d, cost_cents as c,
      pin_hash is not null as con_pin, pin_tries as intentos, caller_user::text as quien from masked_calls where order_id = $1::bigint order by masked_calls.id`, [id])).rows;
    const ultima = async (id) => (await filas(id)).at(-1);
    const olvidar = (id) => atrasar(`update masked_calls set created_at = created_at - interval '11 minutes' where order_id = $1::bigint`, [id]);
    const vencer = async (id) => { await suelta(`select set_config('tl.llamada', '1', true)`); await suelta(`update masked_calls set status = 'expired' where order_id = $1::bigint and status = 'intent'`, [id]); await suelta(`select set_config('tl.llamada', '0', true)`); };
    const otroPin = (p) => String((Number(p) + 37) % 100).padStart(2, '0');
    await config('llamada_max_tramo', 20);

    console.log('\nA1. ¿Hay «Llamar»? Solo quien es parte del pedido, con la entrega activa');
    const ped = await pedidoCon(X, { cliente: pide, driver: fijo });
    ok(JSON.stringify(await L.llamadaDisponiblePedido(uFijo, ped.numero)) === '["customer"]', 'el repartidor del pedido puede llamar al cliente');
    ok(JSON.stringify(await L.llamadaDisponiblePedido(pide, ped.numero)) === '["driver"]', 'el cliente puede llamar al repartidor');
    ok((await L.llamadaDisponiblePedido(otroUsuario, ped.numero)).length === 0 && (await L.llamadaDisponiblePedido(uIndep, ped.numero)).length === 0, 'otra persona, y otro repartidor, no');
    ok((await L.pedidosParaLlamar(uFijo, [ped.numero, '99999999'])).join() === ped.numero && (await L.pedidosParaLlamar(uIndep, [ped.numero])).length === 0, 'la lista del repartidor trae solo SUS pedidos activos');
    const hecho = await pedidoCon(X, { cliente: pide, driver: fijo, status: 'done' }), sinRep = await pedidoCon(X, { cliente: pide, driver: null });
    ok((await L.llamadaDisponiblePedido(pide, hecho.numero)).length === 0 && (await L.llamadaDisponiblePedido(pide, sinRep.numero)).length === 0, 'un pedido entregado, o sin repartidor, no');
    const rec = await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, confirmed_at, client_key, is_test, details, driver_id)
      values (nextval('operations_order_seq')::text, 'order', 'hzl', $1, $2::uuid, 'confirmed', 'accepted', 'pickup', 'app', 1000, 0, 1000, now(), now(), gen_random_uuid(), true, '{}'::jsonb, $3::bigint) returning number`, [X.NEG, pide, fijo]);
    ok((await L.llamadaDisponiblePedido(pide, rec.number)).length === 0, 'un pedido para recoger (sin entrega a domicilio), no');

    console.log('\nA2. «Llamar»: el número de To\'Latino y un PIN; en la base, del pedido (no de un tramo) y solo la huella del PIN');
    const i1 = await L.pedirLlamadaPedido(uFijo, ped.numero);
    const f1 = await ultima(ped.id);
    ok(i1.ok && i1.numero === NUM && /^\d{2}$/.test(i1.pin) && !JSON.stringify(i1).includes(telPide.slice(2)), `devuelve el número de To'Latino y un PIN de 2 dígitos, nunca el del cliente (${i1.ok ? 'PIN de 2' : i1.msg.es})`);
    ok(f1.de === 'driver' && f1.a === 'customer' && f1.pedido === ped.id && f1.tramo === null && f1.op === null && f1.con_pin && f1.status === 'intent' && f1.quien === uFijo, 'queda el intento del pedido: del repartidor al cliente, con su PIN, sin tramo');
    const k1 = await v1(`select pin_salt as sal, pin_hash as h from masked_calls where order_id = $1::bigint`, [ped.id]);
    ok(k1.h === CIF.huella(`llamada-pin:${k1.sal}:${i1.pin}`), 'del PIN solo su huella con sal');

    console.log('\nA3. Con el número verificado por la red («A»): se puentea al cliente, sin que nadie lo vea');
    let antes = V.ordenesSimulador().length;
    const s1 = await L.simularLlamada(telFijo, { atestacion: 'A', segundos: 45 });
    const o1 = ordenes(antes), t1 = o1.find((x) => x.accion === 'transfer');
    ok(s1?.resultado === 'puenteada' && s1.estado === 'completed' && s1.pedidos === 0, `puenteada sin pedir el PIN (${s1?.resultado}, ${s1?.estado})`);
    ok(t1?.aHuella === CIF.huella(telPide) && !JSON.stringify(o1).includes(telPide.slice(2)), 'el puente va al teléfono del CLIENTE (el simulador anota solo su huella)');
    const c1 = await ultima(ped.id);
    ok(c1.status === 'completed' && c1.d >= 44 && c1.c > 0, `queda la llamada con su duración y su costo (${c1.d} s, ${c1.c} ¢)`);
    ok((await v1(`select llamadas::int from llamada_costo_mes()`)).llamadas >= 1, 'cuenta en el costo del mes, como las de los tramos');

    console.log('\nA4. El cliente llama al repartidor; el número no viene verificado («C»): pide el PIN');
    await olvidar(ped.id);
    const i2 = await L.pedirLlamadaPedido(pide, ped.numero);
    antes = V.ordenesSimulador().length;
    const s2 = await L.simularLlamada(telPide, { atestacion: 'C', pin: [i2.pin], segundos: 61 });
    const o2 = ordenes(antes);
    ok(s2?.resultado === 'puenteada' && s2.pedidos === 1 && o2.map((x) => x.accion).join(' → ').startsWith('answer → gather_using_speak → transfer'), `contesta, pide el PIN y con el correcto puentea (${o2.map((x) => x.accion).join(' → ')})`);
    ok(o2.find((x) => x.accion === 'transfer')?.aHuella === CIF.huella(telFijo), 'el puente va al teléfono del REPARTIDOR');
    ok(o2.filter((x) => x.accion === 'gather_using_speak').every((x) => !/\d/.test(x.texto ?? '')), 'lo que dice no lleva ningún número');

    console.log('\nA5. Quien falsifica el número: el PIN mal hasta el tope y cuelga');
    await olvidar(ped.id);
    const i3 = await L.pedirLlamadaPedido(uFijo, ped.numero), malo = otroPin(i3.pin);
    antes = V.ordenesSimulador().length;
    const s3 = await L.simularLlamada(telFijo, { atestacion: 'B', pin: [malo, malo, malo, i3.pin] });
    const f3 = await ultima(ped.id);
    ok(s3?.resultado === 'pin_fin' && f3.status === 'blocked' && f3.motivo === 'pin_malo' && f3.intentos === 3 && !ordenes(antes).some((x) => x.accion === 'transfer'), `tres veces mal: bloqueada y no se puentea (${s3?.resultado}, ${f3.motivo})`);

    console.log('\nA6. El PIN bien, pero la entrega ya terminó (o ya no es suya): no se puentea');
    const ped6 = await pedidoCon(X, { cliente: pide, driver: fijo });
    const i4 = await L.pedirLlamadaPedido(uFijo, ped6.numero);
    await suelta(`update operations set status = 'cancelled' where id = $1::bigint`, [ped6.id]);
    antes = V.ordenesSimulador().length;
    const s4 = await L.simularLlamada(telFijo, { atestacion: 'C', pin: [i4.pin] });
    const f4 = await ultima(ped6.id);
    ok(['pin_fin', 'rechazada', 'sin_intento'].includes(s4?.resultado) && f4.status === 'blocked' && f4.motivo === 'viaje_terminado' && !ordenes(antes).some((x) => x.accion === 'transfer'), `entrega terminada: bloqueada (${f4.motivo})`);
    const m4 = await L.pedirLlamadaPedido(uFijo, ped6.numero);
    ok(!m4.ok && /ya no está activo/.test(m4.msg.es), `y «Llamar» ya no deja intentar (${m4.ok ? 'pasó' : m4.msg.es})`);
    const ped6b = await pedidoCon(X, { cliente: pide, driver: fijo });
    const i4b = await L.pedirLlamadaPedido(uFijo, ped6b.numero);
    await suelta(`update operations set driver_id = $2::bigint where id = $1::bigint`, [ped6b.id, indep]);
    antes = V.ordenesSimulador().length;
    const s4b = await L.simularLlamada(telFijo, { atestacion: 'C', pin: [i4b.pin] });
    const f4b = await ultima(ped6b.id);
    ok(['pin_fin', 'rechazada', 'sin_intento'].includes(s4b?.resultado) && f4b.status === 'blocked' && f4b.motivo === 'sin_parte' && !ordenes(antes).some((x) => x.accion === 'transfer'), `reasignado a otro repartidor a media espera: bloqueada (${f4b.motivo})`);

    console.log('\nA7. Quien no es parte no puede; sin PIN en el intento no se toma por la vieja');
    ok(!(await L.pedirLlamadaPedido(otroUsuario, ped.numero)).ok && !(await L.pedirLlamadaPedido(uIndep, ped.numero)).ok, 'otra persona y otro repartidor: no');
    ok(!(await L.pedirLlamadaPedido(pide, '000')).ok && !(await L.pedirLlamadaPedido(pide, "1 or 1=1")).ok, 'un número de pedido que no existe o mal escrito: no');
    await olvidar(ped.id);
    const i5 = await L.pedirLlamadaPedido(pide, ped.numero), huellaPide = CIF.huella(telPide);
    const viejo = await suelta(`select count(*)::int as n from llamada_tomar($1, 'v3:sim-vieja-0000000001', 'simulador')`, [huellaPide]);
    ok(i5.ok && viejo.rows[0].n === 0 && (await ultima(ped.id)).status === 'intent', 'llamada_tomar (la de la app anterior) no toma el intento de un pedido: queda «intent»');
    await vencer(ped.id);

    console.log('\nA8. Los mismos topes: del viaje, la ráfaga y el del mes');
    const ped2 = await pedidoCon(X, { cliente: pide, driver: indep });
    await config('llamada_max_tramo', 2);
    const r2 = [];
    for (let k = 0; k < 3; k++) { await olvidar(ped2.id); const r = await L.pedirLlamadaPedido(uIndep, ped2.numero); r2.push(r); if (r.ok) await L.simularLlamada(telInes, { atestacion: 'A', segundos: 5 }); }
    ok(r2[0].ok && r2[1].ok && !r2[2].ok && /Ya hiciste las llamadas de este viaje/.test(r2[2].msg?.es ?? ''), `con el tope por viaje en 2: la tercera dice que ya hiciste las de este viaje (${r2.map((x) => (x.ok ? 'ok' : 'no')).join(',')})`);
    await config('llamada_max_tramo', 20); await config('llamada_rafaga_10min', 2);
    await atrasar(`update masked_calls set created_at = created_at - interval '11 minutes'`);
    const ped3 = await pedidoCon(X, { cliente: pide, driver: indep });
    const r3 = [await L.pedirLlamadaPedido(pide, ped3.numero), await L.pedirLlamadaPedido(pide, ped3.numero), await L.pedirLlamadaPedido(pide, ped3.numero)];
    ok(r3[0].ok && r3[1].ok && !r3[2].ok && /muchas veces/.test(r3[2].msg?.es ?? ''), `la ráfaga (2 en 10 minutos): la tercera espera (${r3.map((x) => (x.ok ? 'ok' : 'no')).join(',')})`);
    await config('llamada_rafaga_10min', 4); await vencer(ped3.id);
    await config('llamada_tope_mes_cents', 1);
    ok((await L.llamadaDisponiblePedido(uFijo, ped.numero)).length === 0 && !(await L.pedirLlamadaPedido(uFijo, ped.numero)).ok, 'con el tope del mes alcanzado: sin botón y la base no deja intentar');
    await config('llamada_tope_mes_cents', 5000);

    console.log('\nA9. El mismo interruptor');
    await suelta(`update feature_flags set enabled = false where key = 'reparto.llamada_oculta'`);
    ok((await L.llamadaDisponiblePedido(uFijo, ped.numero)).length === 0 && !(await L.pedirLlamadaPedido(uFijo, ped.numero)).ok, 'apagado: sin botón y no se puede intentar (nunca cae al número real)');
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.llamada_oculta'`);
    ok((await L.llamadaDisponiblePedido(uFijo, ped.numero)).length === 1, 'encendido otra vez: hay botón');

    console.log('\nA10. El envío del mercado, igual');
    const mer = await pedidoCon(X, { cliente: pide, driver: fijo, kind: 'market_order' });
    ok(JSON.stringify(await L.llamadaDisponiblePedido(pide, mer.numero)) === '["driver"]' && JSON.stringify(await L.llamadaDisponiblePedido(uFijo, mer.numero)) === '["customer"]', 'cliente y repartidor del pedido del mercado pueden llamar');
    await olvidar(mer.id);
    const im = await L.pedirLlamadaPedido(pide, mer.numero);
    antes = V.ordenesSimulador().length;
    const sm = await L.simularLlamada(telPide, { atestacion: 'A', segundos: 30 });
    ok(im.ok && sm?.resultado === 'puenteada' && ordenes(antes).find((x) => x.accion === 'transfer')?.aHuella === CIF.huella(telFijo), 'la llamada del cliente del mercado se puentea al repartidor');

    console.log('\nA11. La base cuida la forma');
    const mal = async (q, p) => (await X.falla(q, p)) ?? 'pasó';
    await suelta(`select set_config('tl.llamada', '1', true)`);
    const m1 = await mal(`insert into masked_calls (city_id, order_id, leg_id, operation_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at, pin_salt, pin_hash)
      select 'hzl', $1::bigint, 1::bigint, $1::bigint, 'driver', $2::uuid, 'customer', repeat('a', 64), 'simulador', now(), repeat('a', 32), repeat('b', 64)`, [ped.id, uFijo]);
    ok(/masked_calls_destino/.test(m1), `de un pedido Y de un tramo a la vez: no (${m1.slice(0, 70)})`);
    await suelta(`select set_config('tl.llamada', '1', true)`);
    const m2 = await mal(`insert into masked_calls (city_id, order_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at) values ('hzl', $1::bigint, 'driver', $2::uuid, 'customer', repeat('c', 64), 'simulador', now())`, [ped.id, uFijo]);
    ok(/masked_calls_pedido_pin|violates check/.test(m2), `un intento de un pedido sin PIN: no (${m2.slice(0, 70)})`);
    const m3 = await mal(`insert into masked_calls (city_id, order_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at, pin_salt, pin_hash) values ('hzl', $1::bigint, 'driver', $2::uuid, 'requester', repeat('d', 64), 'simulador', now(), repeat('a', 32), repeat('b', 64))`, [ped.id, uFijo]);
    ok(/masked_calls_pedido_papeles|violates check/.test(m3), `un pedido con el papel de un tramo: no (${m3.slice(0, 70)})`);
    await suelta(`select set_config('tl.llamada', '1', true)`);
    const m4b = await mal(`update masked_calls set order_id = $2::bigint where order_id = $1::bigint`, [ped.id, mer.id]);
    ok(/no cambian/.test(m4b), `a qué pedido pertenece una llamada no se cambia a mano (${m4b.slice(0, 70)})`);
    ok((await llamadas('0')).length === 0, 'las llamadas de pedidos no aparecen como llamadas de un tramo');
  } catch (e) {
    ok(false, `se cortó (A): ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar().catch(() => {});
  }
}

async function parteB() {
  console.log('\nB. Las pantallas servidas: «Llamar al cliente» y «Llamar al repartidor» (390 y 1440, ES y EN)');
  const { chromium } = require('playwright');
  const OUT = process.env.LLA9W12P1_CAPTURAS ? `${process.env.LLA9W12P1_CAPTURAS.replace(/\/$/, '')}/` : path.join(ENT.OUT ?? ENT.S, 'lla9w12p1') + '/';
  fs.mkdirSync(OUT, { recursive: true });
  const B = ENT.B;
  const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
  const api = (pg, u, b) => pg.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
  const entrar = async (pg, tel) => { await pg.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(pg, '/api/cuenta/codigo', { telefono: tel }); await api(pg, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const espera = async (f, ms = 20000) => { const t1 = Date.now(); while (Date.now() - t1 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
  const X = await prepararGuardado();
  let br = null;
  try {
    const { suelta, v1, pide, uIndep, indep, publicar, otroUsuario } = X;
    await suelta(`insert into feature_flags (key, enabled) values ('reparto.llamada_oculta', false) on conflict (key) do nothing`);
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.llamada_oculta'`);
    const comida = await pedidoCon(X, { cliente: pide, driver: indep });
    await suelta(`update operations set ready_at = now() where id = $1::bigint`, [comida.id]);
    const merc = await pedidoCon(X, { cliente: pide, driver: indep, kind: 'market_order' });   // el envío del mercado, ya «listo» y con su repartidor
    await publicar();
    const tel10 = async (u) => (await v1(`select right(phone, 10) as t from users where id = $1::uuid`, [u])).t;
    const telPide = await tel10(pide), telInes = await tel10(uIndep), telOtro = await tel10(otroUsuario);
    const intentos = async (c) => (await v1(`select count(*)::int as n from masked_calls where order_id = $1::bigint and pin_hash is not null`, [c.id])).n;
    br = await chromium.launch();
    const VISTAS = [
      ['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, false],
      ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'es-US' }, false],
      ['teléfono en inglés', 'tel-en', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' }, true]];
    for (const [pantalla, ruta, tel, ver, ped] of [['el viaje del repartidor (comida)', 'repartidor', telInes, (c) => `/repartidor?p=${c.numero}`, comida], ['el viaje del repartidor (mercado)', 'repartidor-merc', telInes, (c) => `/repartidor?p=${c.numero}`, merc], ['el seguimiento del pedido (comida)', 'pedido', telPide, (c) => `/pedido/${c.numero}`, comida],
      ['el seguimiento del pedido del mercado', 'mercado', telPide, (c) => `/mercado/${c.numero}`, merc], ['un desconocido en el pedido', 'ajeno', telOtro, (c) => `/pedido/${c.numero}`, comida]]) {
      for (const [nom, corto, o, en] of VISTAS) {
        if (ruta === 'ajeno' && corto !== 'tel') continue;
        const ctx = await br.newContext(o), pg = await ctx.newPage();
        if (en) await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
        await pg.addInitScript(() => { window.__tel = null; document.addEventListener('click', (e) => { const x = e.target.closest?.('a[href^="tel:"]'); if (x) { window.__tel = x.getAttribute('href'); e.preventDefault(); } }, true); });
        await entrar(pg, tel);
        await pg.goto(B + ver(ped), { waitUntil: 'domcontentloaded', timeout: 60000 });
        const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
        const etiqueta = ruta.startsWith('repartidor') ? (en ? 'Call the customer' : 'Llamar al cliente') : (en ? 'Call the driver' : 'Llamar al repartidor');
        const boton = pg.getByRole('button', { name: etiqueta, exact: true });
        if (ruta === 'ajeno') { await dormir(2500); ok((await boton.count()) === 0, `${pantalla} · ${nom}: sin «${etiqueta}» (no es su pedido)`); await ctx.close(); continue; }
        const hay = await espera(async () => (await boton.count()) > 0);
        if (!hay) { ok(false, `${pantalla} · ${nom}: no encontré «${etiqueta}»`); await pg.screenshot({ path: `${OUT}${ruta}-sin-boton-${corto}.png`, fullPage: true }); await ctx.close(); continue; }
        // 24 dic · Sin señal, el porqué sale junto al botón y se trae a la vista (lib/ver-aviso.ts); con señal, la llamada sigue como siempre.
        if (!ruta.startsWith('repartidor')) {
          await ctx.setOffline(true); await boton.first().click().catch(() => null);
          const mal = pg.getByRole('alert').filter({ visible: true, hasText: en ? 'Could not. Check your signal.' : 'No se pudo. Revisa tu señal.' });
          const sale = await espera(async () => (await mal.count()) === 1, 15000); await dormir(1200);
          const [c, b] = [await mal.first().boundingBox().catch(() => null), await boton.first().boundingBox().catch(() => null)];
          await pg.screenshot({ path: `${OUT}${ruta}-sin-senal-${corto}.png` });
          ok(sale && c && b && c.y >= 0 && c.y + c.height <= pg.viewportSize().height && Math.abs(c.y - b.y) < 400, `${pantalla} · ${nom}: sin señal, el porqué sale cerca de «${etiqueta}» y a la vista`);
          await ctx.setOffline(false);
        }
        const antes = await intentos(ped);
        await boton.first().click().catch(() => null);
        const re = /PIN(?: de esta llamada:| for this call:)? (\d{2})/;
        const visto = await espera(async () => re.test(await txt()), 15000);
        const pin = (await txt()).match(re)?.[1];
        await pg.waitForTimeout(400);
        await pg.locator('[data-pin-llamada]').first().scrollIntoViewIfNeeded().catch(() => null);
        await pg.screenshot({ path: `${OUT}${ruta}-pin-${corto}.png` });
        const k = await v1(`select pin_salt as sal, pin_hash as h from masked_calls where order_id = $1::bigint order by id desc limit 1`, [ped.id]);
        ok(visto && /^\d{2}$/.test(pin ?? '') && (await intentos(ped)) === antes + 1 && k.h === X.CIF.huella(`llamada-pin:${k.sal}:${pin}`), `${pantalla} · ${nom}: tras «${etiqueta}», el PIN del servidor a la vista (${pin ? 'PIN de 2' : 'sin PIN'}; en la base solo su huella)`);
        const cuerpo = await txt();
        ok(!cuerpo.includes(ruta.startsWith('repartidor') ? telPide : telInes), `${pantalla} · ${nom}: el teléfono del otro no está en la pantalla`);
        ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${pantalla} · ${nom}: sin scroll horizontal`);
        await ctx.close();
        await X.atrasar(`update masked_calls set created_at = created_at - interval '11 minutes', status = case when status = 'intent' then 'expired' else status end where order_id = $1::bigint`, [ped.id]);
        await publicar();
      }
    }
    // La entrega termina: el botón desaparece del seguimiento.
    await X.atrasar(`update operations set status = 'done', done_at = now() where id = $1::bigint`, [comida.id]);
    await publicar();
    const ctx = await br.newContext(VISTAS[0][2]), pg = await ctx.newPage();
    await entrar(pg, telPide);
    await pg.goto(B + `/pedido/${comida.numero}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await dormir(2500);
    ok((await pg.getByRole('button', { name: 'Llamar al repartidor', exact: true }).count()) === 0, 'entregado: ya no hay «Llamar al repartidor»');
    await ctx.close();
  } catch (e) {
    ok(false, `se cortó (B): ${e.stack || e.message}`);
  } finally { if (br) await br.close(); await X.cerrar(); }
}

(async () => {
  const solo = process.env.LLA9W12P1_PARTE;   // «A» o «B» para correr solo esa parte (sin ella, las dos)
  if (solo !== 'B') await parteA();
  if (solo !== 'A') await parteB();
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
