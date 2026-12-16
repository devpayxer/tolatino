// 14 dic (Seguridad · S-11, el botón) · «Llamar» solo se dibuja si el servidor va a dejar llamar: la persona que llama tiene su teléfono verificado de EE. UU.,
// el destino de la otra parte es un destino de EE. UU. validado (lib/destino-eeuu.ts), hay presupuesto (tope del mes) y lo de siempre (interruptor, entrega activa,
// parte del viaje). Con los archivos REALES (apps/web/lib/llamada.ts y el simulador de Telnyx), contra la base de pruebas.
//   A. El servidor, en UNA transacción que se deshace: tramo del Mandao, pedido de comida y lista del repartidor. Destino válido → hay «Llamar» y la ruta que
//      inicia la llamada deja pasar; destino fuera de la lista, teléfono de quien llama sin verificar o tope del mes agotado → sin «Llamar» y la ruta niega igual.
//      El presupuesto del mensaje corto (sin «Llamar») no le quita el botón a las llamadas de los pedidos.
//   B. Las pantallas servidas (pruebas/servir/servir.sh): el seguimiento del pedido (cliente) y el viaje del repartidor, con y sin botón; sin botón, el chat
//      (con «reparto.chat_cliente» encendido) y el aviso de siempre. 390x844 y 1280x800, con captura (LLA_BOTON_CAPTURAS=carpeta).
// Uso: node pruebas/e2e/lla-boton.cjs   (LLA_BOTON_PARTE=A|B para una sola parte)
const ENT = require('../lib/entorno.cjs');
const { preparar: prepararLlamada } = require('../lib/llamada-prueba.cjs');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
if (process.env.STRIPE_SECRET_KEY) { console.error('✗ esta prueba corre contra el simulador: quita STRIPE_SECRET_KEY'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();
const FUERA = '+14605550123';   // Canadá (460): fuera de la lista de EE. UU.
const pedidoCon = async (X, { cliente, driver }) => {
  const { v1 } = X;
  const num = (await v1(`select nextval('operations_order_seq')::text as n`)).n;
  const id = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, confirmed_at, client_key, is_test, details, driver_id)
    values ($1, 'order', 'hzl', $2, $3::uuid, 'confirmed', 'accepted', 'delivery', 'app', 1000, 0, 1000, now(), now(), gen_random_uuid(), true, '{"to":{"street":"120 N Wyoming St","apt":"2B","zip":"18201"}}'::jsonb, $4::bigint) returning id::text`,
    [num, X.NEG, cliente, driver])).id;
  return { id, numero: num };
};

async function parteA() {
  console.log('A. El servidor decide si hay «Llamar»');
  let X = null;
  try {
    X = await prepararLlamada();
    const { L, suelta, config, telDe, mandaoAceptado, pide, uFijo, uIndep, fijo, indep } = X;
    const poner = (u, t) => suelta(`update users set phone = $2 where id = $1::uuid`, [u, t]);

    console.log('\nA1. El tramo del Mandao: destino válido → «Llamar»; destino fuera de EE. UU. → sin «Llamar» y la ruta niega');
    const m = await mandaoAceptado();
    const d1 = await L.llamadaDisponible({ userId: uIndep }, m.leg);
    ok(d1.includes('counterpart') && d1.includes('requester'), `destino válido: el repartidor ve «Llamar» (${d1.join()})`);
    const cifrado = X.CIF.cifrar(FUERA);   // la otra persona, con un número fuera de la lista (en una transacción que se deshace)
    const mFuera = m;
    await X.atrasar(`update shipment_parties set phone_enc = $2 where operation_id = $1::bigint and role = 'counterpart'`, [m.op, cifrado]);
    const d2 = await L.llamadaDisponible({ userId: uIndep }, mFuera.leg);
    ok(!d2.includes('counterpart') && d2.includes('requester'), `la otra persona con un número fuera de la lista: sin «Llamar» a ella; a quien pidió, sí (${d2.join()})`);
    const n0 = (await suelta(`select count(*)::int as n from masked_calls where leg_id = $1::bigint`, [mFuera.leg])).rows[0].n;
    const r2 = await L.pedirLlamada({ userId: uIndep }, mFuera.leg, 'counterpart');
    const n1 = (await suelta(`select count(*)::int as n from masked_calls where leg_id = $1::bigint`, [mFuera.leg])).rows[0].n;
    ok(!r2.ok && n1 === n0, 'y la ruta que inicia la llamada niega igual (sin intento en la base)');
    await X.atrasar(`update shipment_parties set phone_enc = $2 where operation_id = $1::bigint and role = 'counterpart'`, [m.op, X.CIF.cifrar(m.tel)]);
    ok((await L.llamadaDisponible({ userId: uIndep }, m.leg)).includes('counterpart') && (await L.pedirLlamada({ userId: uIndep }, m.leg, 'counterpart')).ok, 'control: con el destino válido otra vez, el botón vuelve y la misma ruta deja llamar');

    console.log('\nA1b. El link de la otra persona: se valida el link antes que el destino');
    const DISP = 'dispositivo-lla-boton-0001', LINK_NO = 'Este link ya no sirve.';
    const lk = await X.E.nuevoLink({ userId: pide }, m.numero, 'counterpart');
    await X.E.verLink(lk.token, DISP);
    ok(JSON.stringify(await L.tramosParaLlamarDesdeLink(lk.token, DISP)) === JSON.stringify([String(m.leg)]) && (await L.pedirLlamadaDesdeLink(lk.token, DISP, m.leg)).ok, 'destino válido: el link tiene «Llamar» y la ruta deja llamar');
    const telRep = await telDe(uIndep);
    await poner(uIndep, FUERA);
    const nLk = async () => (await suelta(`select count(*)::int as n from masked_calls where leg_id = $1::bigint`, [m.leg])).rows[0].n;
    const nAntes = await nLk();
    const rSin = await L.pedirLlamadaDesdeLink(lk.token, DISP, m.leg);
    ok((await L.tramosParaLlamarDesdeLink(lk.token, DISP)).length === 0 && !rSin.ok && rSin.msg.es === LINK_NO && (await nLk()) === nAntes, 'el repartidor con un destino fuera de la lista: sin tramo en el link, la ruta niega con «Este link ya no sirve.» y sin intento');
    const falso = 'A'.repeat(22);
    const rA = await L.pedirLlamadaDesdeLink(falso, DISP, m.leg);
    await poner(uIndep, telRep);
    const rB = await L.pedirLlamadaDesdeLink(falso, DISP, m.leg), rC = await L.pedirLlamadaDesdeLink(lk.token, DISP, '999999999');
    ok(!rA.ok && !rB.ok && !rC.ok && rA.msg.es === LINK_NO && rB.msg.es === LINK_NO && rC.msg.es === LINK_NO, 'un token que no es del tramo, o un tramo que no es del link: la misma respuesta con o sin destino válido');

    console.log('\nA2. Teléfono de quien llama sin verificar → sin «Llamar»');
    const tIn = await telDe(uIndep);
    await suelta(`update users set phone_verified_at = null where id = $1::uuid`, [uIndep]);
    ok((await L.llamadaDisponible({ userId: uIndep }, m.leg)).length === 0 && !(await L.pedirLlamada({ userId: uIndep }, m.leg, 'counterpart')).ok, 'sin teléfono verificado: sin botón y la ruta niega');
    await suelta(`update users set phone_verified_at = now() where id = $1::uuid`, [uIndep]);
    ok((await L.llamadaDisponible({ userId: uIndep }, m.leg)).length > 0, `verificado otra vez: el botón vuelve (${tIn ? 'con teléfono' : ''})`);

    console.log('\nA3. El pedido de comida: destino válido, destino fuera de la lista y la lista del repartidor');
    const ped = await pedidoCon(X, { cliente: pide, driver: fijo });
    ok(JSON.stringify(await L.llamadaDisponiblePedido(uFijo, ped.numero)) === '["customer"]' && JSON.stringify(await L.llamadaDisponiblePedido(pide, ped.numero)) === '["driver"]', 'destino válido: el repartidor y el cliente ven «Llamar»');
    ok((await L.pedidosParaLlamar(uFijo, [ped.numero])).join() === ped.numero, 'la lista del repartidor trae el pedido');
    const telPide = await telDe(pide);
    await poner(pide, FUERA);
    ok((await L.llamadaDisponiblePedido(uFijo, ped.numero)).length === 0 && (await L.pedidosParaLlamar(uFijo, [ped.numero])).length === 0, 'el cliente con un número fuera de la lista: el repartidor no ve «Llamar»');
    ok(!(await L.pedirLlamadaPedido(uFijo, ped.numero)).ok, 'y la ruta niega igual');
    await poner(pide, telPide);
    const telFijo = await telDe(uFijo);
    await poner(uFijo, FUERA);
    ok((await L.llamadaDisponiblePedido(pide, ped.numero)).length === 0 && !(await L.pedirLlamadaPedido(pide, ped.numero)).ok, 'el repartidor con un número fuera de la lista: el cliente no ve «Llamar» y la ruta niega');
    await poner(uFijo, telFijo);
    ok((await L.llamadaDisponiblePedido(pide, ped.numero)).length === 1, 'control: con los números de vuelta, el botón vuelve');

    console.log('\nA4. Presupuesto');
    await config('llamada_sin_intento_hora_total', 0); await config('llamada_sin_intento_dia_total', 0);
    ok((await L.llamadaDisponiblePedido(pide, ped.numero)).length === 1, 'el presupuesto del mensaje corto agotado no le quita el botón a las llamadas de los pedidos');
    await config('llamada_tope_mes_cents', 0);
    ok((await L.llamadaDisponiblePedido(pide, ped.numero)).length === 0 && (await L.llamadaDisponible({ userId: uIndep }, m.leg)).length === 0 && (await L.pedidosParaLlamar(uFijo, [ped.numero])).length === 0, 'con el tope del mes agotado: sin «Llamar» en el pedido, el tramo y la lista');
    ok(!(await L.pedirLlamadaPedido(pide, ped.numero)).ok && !(await L.pedirLlamada({ userId: uIndep }, m.leg, 'counterpart')).ok, 'y las rutas niegan igual');
  } catch (e) {
    ok(false, `se cortó (A): ${e.stack || e.message}`);
  } finally { if (X) await X.cerrar(); }
}

async function parteB() {
  console.log('\nB. Las pantallas servidas, con y sin «Llamar» (390x844 y 1280x800)');
  const { chromium } = require('playwright');
  const OUT = `${(process.env.LLA_BOTON_CAPTURAS || path.join(ENT.OUT ?? ENT.S, 'lla-boton')).replace(/\/$/, '')}/`;
  fs.mkdirSync(OUT, { recursive: true });
  const B = ENT.B;
  const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
  const api = (pg, u, b) => pg.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
  const entrar = async (pg, tel) => { await pg.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(pg, '/api/cuenta/codigo', { telefono: tel }); await api(pg, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const espera = async (f, ms = 20000) => { const t1 = Date.now(); while (Date.now() - t1 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
  const X = await prepararGuardado();
  let br = null, flagAntes = null;
  try {
    const { suelta, v1, pide, uIndep, indep, publicar } = X;
    await suelta(`insert into feature_flags (key, enabled) values ('reparto.llamada_oculta', false) on conflict (key) do nothing`);
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.llamada_oculta'`);
    await suelta(`insert into feature_flags (key, enabled) values ('reparto.chat_cliente', false) on conflict (key) do nothing`);
    flagAntes = (await v1(`select enabled, scope, cities from feature_flags where key = 'reparto.chat_cliente'`));
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.chat_cliente'`);
    const ped = await pedidoCon(X, { cliente: pide, driver: indep });
    await suelta(`update operations set ready_at = now() where id = $1::bigint`, [ped.id]);
    await publicar();
    const tel = async (u) => (await v1(`select phone as t from users where id = $1::uuid`, [u])).t;
    const telPide = await tel(pide), telInes = await tel(uIndep);
    const ponerTel = async (u, t) => { await suelta(`update users set phone = $2 where id = $1::uuid`, [u, t]); await publicar(); };
    br = await chromium.launch();
    const VISTAS = [['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }],
      ['computadora', 'esc', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'es-US' }]];
    const PANTALLAS = [['el seguimiento del pedido', 'pedido', telPide, `/pedido/${ped.numero}`, 'Llamar', /^Llamar$/, uIndep, telInes],
      ['el viaje del repartidor', 'repartidor', telInes, `/repartidor?p=${ped.numero}`, 'Llamar al cliente', /^Llamar al cliente$/, pide, telPide]];
    for (const estado of ['con', 'sin']) {
      for (const [pantalla, ruta, tl, ver, , re, otro, telOtro] of PANTALLAS) {
        // «sin»: el teléfono de la OTRA parte fuera de la lista de EE. UU. (el servidor no dejaría llamar); quien mira entra con el suyo, que no cambia.
        if (estado === 'sin') await ponerTel(otro, FUERA);
        for (const [nom, corto, o] of VISTAS) {
          const ctx = await br.newContext(o), pg = await ctx.newPage();
          await entrar(pg, tl);
          await pg.goto(B + ver, { waitUntil: 'domcontentloaded', timeout: 60000 });
          const boton = pg.getByRole('button', { name: re });
          const hay = await espera(async () => (await boton.count()) > 0, estado === 'con' ? 20000 : 4000);
          const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
          if (estado === 'sin') await dormir(1500);
          ok(estado === 'con' ? hay : (await boton.count()) === 0, `${pantalla} · ${nom}: ${estado === 'con' ? 'con' : 'sin'} «${ruta === 'pedido' ? 'Llamar' : 'Llamar al cliente'}»`);
          if (estado === 'sin' && ruta === 'pedido') ok(/La llamada no está disponible ahora/.test(await txt()) && (await pg.getByRole('button', { name: 'Chat', exact: true }).count()) > 0, `${pantalla} · ${nom}: sin «Llamar» se ofrece el chat y el aviso de siempre`);
          // La captura, en el lugar donde está (o estaría) «Llamar»: en el pedido, el contacto con el repartidor; en el viaje, junto a «Abrir mapa».
          await (ruta === 'pedido' ? pg.locator('[data-contacto-repartidor], [data-llamar-repartidor]').first() : pg.getByRole('button', { name: 'Abrir mapa' }).first()).scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => null);
          await pg.evaluate(() => window.scrollBy(0, 140)).catch(() => null);
          await pg.waitForTimeout(300);
          await pg.screenshot({ path: `${OUT}${ruta}-${estado}-boton-${corto}.png` });
          ok(!(await txt()).includes(telOtro.slice(-10)), `${pantalla} · ${nom}: el teléfono del otro no está en la pantalla`);
          ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${pantalla} · ${nom}: sin scroll horizontal`);
          await ctx.close();
        }
        if (estado === 'sin') await ponerTel(otro, telOtro);
      }
    }
  } catch (e) {
    ok(false, `se cortó (B): ${e.stack || e.message}`);
  } finally {
    try { if (flagAntes) await X.suelta(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.chat_cliente'`, [flagAntes.enabled, flagAntes.scope, flagAntes.cities]); } catch { /* sigue */ }
    if (br) await br.close(); await X.cerrar();
  }
}

(async () => {
  const solo = process.env.LLA_BOTON_PARTE;
  if (solo !== 'B') await parteA();
  if (solo !== 'A') await parteB();
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
