// 5 dic (9w-12j2) · El dinero del repartidor contra Stripe, de punta a punta contra la base de pruebas, con los archivos REALES (apps/web/lib/
// repartidor-dinero.ts, dinero-alertas.ts, mandao-barrido.ts, mandao-cliente.ts, reparto-envios.ts; pruebas/lib/envios-prueba.cjs y mandao-prueba.cjs) en
// UNA transacción que se deshace al final. Stripe es de mentira (STRIPE[pi]: lo que contesta cada captura) y las alertas de dinero son las REALES (quedan
// en money_alerts dentro de la transacción; el aviso al equipo se anota).
//   1. La captura que Stripe no contesta (LAUNCH «Lo que la red…», b): cuenta cada intento (capture_tries, 0294); a los CAPTURA_TOPE, UNA alerta
//      captura-tramo:<cobro>; desde ahí el barrido la reintenta cada 30 minutos (no en cada vuelta); cuando Stripe contesta queda cobrada, asentada y la
//      alerta se cierra sola. La base no deja bajar el contador.
//   2. La propina de un tramo entregado sin viaje cobrado a un repartidor (a2, decisión del fundador abierta): no se cobra a nadie, queda retenida y deja
//      UNA alerta propina-sin-viaje:<cobro>; y ya no ocupa el paso de las propinas (las demás se siguen cobrando).
//   3. «Entregado» no espera a Stripe por la propina (d): asentarEntrega con `luego` asienta ya el viaje y la propina se cobra después.
//   4. Lo que sale de la ventana de 14 días de la red sin su asiento (c): UNA alerta asiento-viejo:<cobro> en la franja de 14 a 16 días; fuera de ella no.
//   5. «Ganaste» cuadra a $0.00 (revisión de Fable a 9w-7b): un Mandao entregado con propina y otro devuelto con su vuelta: lo que Stripe cobró es lo que
//      llegó al libro de cada repartidor más lo de To'Latino, centavo a centavo; y la captura al «Recogí» (9w-12c) y la vuelta (9w-12h1) están conectadas.
//   6. Repartidores › Pagos y costos: alertasDinero(…, "repartidor") trae solo lo del dinero del repartidor que espera a Stripe.
//   B. La pantalla servida (necesita el servidor: pruebas/servir/servir.sh): Repartidores › Pagos y costos › «Esperan a Stripe» con un pago que espera a
//      Stripe (con «Preguntar a Stripe ahora», que ofrece el servidor) y una captura de tramo en el tope; lo de otras áreas no sale. 390 y 1440, ES y EN,
//      con captura (DIN9W12J2_CAPTURAS=carpeta; si no, la salida de las pruebas). Lo escrito se confirma para el servidor y se deshace al final.
// Uso: DATABASE_URL=… node pruebas/e2e/din9w12j2.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { preparar, prepararGuardado } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { candadoCon } = require('../lib/candado-tramo.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { v1, suelta, atrasar, falla, pide, indep, uIndep, otroRep, uOtroRep, foto, E, recorrer } = X;
    const K = await montarMandao(X);
    // 6 dic (9w-12l1: cada Mandao manda su link por SMS a quien recibe): esta prueba no es de topes de SMS y pide varios al mismo contacto en el día.
    await X.suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    const { M, PAGOS, contacto, base, pedir, legs } = K;
    // Stripe de mentira: lo que contesta cada captura, por intento (la cola de STRIPE[pi]; sin cola, cobra lo pedido).
    const STRIPE = {};
    const PAS = { ...K.PAS, capturarPlataforma: async (pi, monto) => { PAGOS.push({ que: 'capturar', pi, monto }); const q = STRIPE[pi]; if (q === 'red') return { ok: false, codigo: 'red' };
      if (Array.isArray(q) && q.length) return q.shift(); return { ok: true, cobrado: monto }; } };
    const AVISOS_EQUIPO = [];
    const DA = cargar('apps/web/lib/dinero-alertas.ts', { './db': X.B, './avisos': { avisarMuchos: async (u, tpl, v) => { AVISOS_EQUIPO.push({ u, tpl, v }); return true; }, avisar: async () => true } });
    // 9w-12k1 · Lo retenido de un tramo se suelta SOLO por soltarTramoConCandado (el real), con ESTE repartidor-dinero.ts (pruebas/lib/candado-tramo.cjs).
    const CANDADO = candadoCon(X.B, () => RD);
    const RD = cargar('apps/web/lib/repartidor-dinero.ts', { './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': X.B, './admin': { auditar: async () => {} }, './cobro-fuera': { SIN_RESPUESTA: new Set(['sin_respuesta']), VIEJO: { es: 'viejo', en: 'old' } },
      './pagos/pasarela': { pasarela: PAS }, './pagos/verificacion': { pideVerificar: () => null },
      './cobros': { soltarSuelta: async (pi) => { PAGOS.push({ que: 'soltar', pi }); return { e: 'liberada' }; }, capturaSinRespuesta: (r) => !!r && !r.ok && ['red', 'api_error'].includes(r.codigo), HORAS_LLAVE_STRIPE: 24, llaveDe: (a) => a },
      './dinero-alertas': DA, './avisos': { avisar: async () => true }, './repartidor-ofertas': CANDADO });
    const MB = cargar('apps/web/lib/mandao-barrido.ts', { './db': X.B, './fotos-privadas': { borrarConVariantes: async () => {} }, './medios': { mediosListos: () => false },
      './barrido-uno': cargar('apps/web/lib/barrido-uno.ts', { './db': X.B }), './mandao-cliente': M, './repartidor-dinero': RD, './dinero-alertas': DA, './avisos': { avisar: async () => true }, './repartidor-ofertas': CANDADO });
    const dir = await K.casa(pide);
    const rosa = await contacto(pide, 'Rosa Gómez');
    const cobro = async (leg, kind) => (await suelta(`select c.id::text, c.status, c.pi, c.amount_cents as monto, c.driver_cents as drv_c, c.platform_cents as plat, c.driver_user::text as drv,
      c.failure_code as fc, c.capture_tries as n from leg_charges c where c.leg_id = $1::bigint and c.kind = $2 order by c.id desc limit 1`, [leg, kind])).rows[0] ?? null;
    const alertas = async (sujeto) => (await suelta(`select a.id::text, a.kind, a.detail as d, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult
      from money_alerts a where a.subject_id = $1`, [sujeto])).rows;
    const libro = async (leg) => (await v1(`select count(*)::int as n, coalesce(sum(amount_cents), 0)::int as s, coalesce(sum(amount_cents) filter (where kind = 'tip'), 0)::int as tip from driver_ledger where leg_id = $1::bigint`, [leg]));
    const capturas = (pi) => PAGOS.filter((p) => p.que === 'capturar' && p.pi === pi).length;
    const barrer = async () => { try { await RD.capturasTramoAlLibro(); return null; } catch (e) { return String(e?.message ?? e).slice(0, 200); } };
    // Un Mandao entregado por Inés (el recorrido real: aceptar, llegué, foto, recogí, llegué, código, entregado); el cobro del tramo sigue retenido.
    const entregado = async (o = {}) => {
      const { r } = await pedir(pide, base(pide, rosa, dir, o));
      if (!r.ok) throw new Error(`pedir: ${r.msg.es}`);
      const [l] = await legs(r.numero);
      await recorrer(l.id, indep, uIndep);
      return { numero: r.numero, leg: l.id };
    };

    console.log('\n1. La captura que Stripe no contesta: tope, alerta y cada 30 minutos');
    const T = RD.CAPTURA_TOPE;
    ok(T === 5 && RD.CAPTURA_LENTA_MIN === 30, `el tope: ${T} intentos; después, cada ${RD.CAPTURA_LENTA_MIN} minutos`);
    const e1 = await entregado();
    const c1 = await cobro(e1.leg, 'leg');
    STRIPE[c1.pi] = 'red';
    await MB.capturarAlRecoger(e1.leg);
    let q1 = await cobro(e1.leg, 'leg');
    ok(q1.status === 'held' && q1.fc === 'cobrar:red' && q1.n === 1 && !(await alertas(`captura-tramo:${c1.id}`)).length, `«Recogí» sin respuesta: sigue retenido («${q1.fc}»), 1 intento, sin alerta todavía`);
    for (let k = 2; k <= T; k++) { await atrasar(`update leg_charges set updated_at = now() - interval '2 minutes' where id = $1::bigint`, [c1.id]); const e = await barrer(); if (e) ok(false, `barrido: ${e}`); }
    q1 = await cobro(e1.leg, 'leg');
    let a1 = await alertas(`captura-tramo:${c1.id}`);
    ok(q1.n === T && capturas(c1.pi) === T && q1.status === 'held', `el barrido la reintenta con la misma llave hasta el tope (${q1.n} intentos, ${capturas(c1.pi)} capturas pedidas)`);
    ok(a1.length === 1 && a1[0].kind === 'gateway_review' && a1[0].ult === null && a1[0].d.es.includes(`tramo ${e1.leg}`) && a1[0].d.en.includes(`leg ${e1.leg}`) && /cada 30 minutos/.test(a1[0].d.es),
      `al tope, UNA alerta de dinero captura-tramo:<cobro> (abierta, ES/EN): «${(a1[0]?.d.es ?? '').slice(0, 90)}…»`);
    ok(AVISOS_EQUIPO.length >= 1, 'y el aviso al equipo de dinero');
    await atrasar(`update leg_charges set updated_at = now() - interval '2 minutes' where id = $1::bigint`, [c1.id]);
    await barrer();
    ok(capturas(c1.pi) === T && (await cobro(e1.leg, 'leg')).n === T, 'pasado el tope, a los 2 minutos el barrido ya NO la reintenta (antes: en cada vuelta, para siempre)');
    await atrasar(`update leg_charges set updated_at = now() - interval '31 minutes' where id = $1::bigint`, [c1.id]);
    await barrer();
    ok(capturas(c1.pi) === T + 1 && (await cobro(e1.leg, 'leg')).n === T + 1 && (await alertas(`captura-tramo:${c1.id}`)).length === 1, 'a los 31 minutos, otra vez (y la alerta sigue siendo una)');
    STRIPE[c1.pi] = null;
    await atrasar(`update leg_charges set updated_at = now() - interval '31 minutes' where id = $1::bigint`, [c1.id]);
    const eB = await barrer();
    q1 = await cobro(e1.leg, 'leg'); a1 = await alertas(`captura-tramo:${c1.id}`);
    const l1 = await libro(e1.leg);
    ok(!eB && q1.status === 'captured' && q1.drv === uIndep && l1.n === 1 && l1.s === q1.drv_c, `Stripe contesta: cobrado a Inés y en su libro (${l1.s} ¢)${eB ? ' · ' + eB : ''}`);
    ok(a1.length === 1 && a1[0].ult === 'resuelta_sola', `y la alerta se cerró sola (${a1[0]?.ult})`);
    const bajar = await falla(`update leg_charges set capture_tries = 1 where id = $1::bigint`, [c1.id]);
    ok(/solo crecen/.test(bajar ?? ''), `la base no deja bajar el contador: «${(bajar ?? 'lo dejó').slice(0, 80)}»`);
    const contar = await falla(`update leg_charges set capture_tries = capture_tries + 1 where id = $1::bigint`, [c1.id]);
    ok(/solo se cuenta un intento de captura de lo retenido/.test(contar ?? ''), 'ni contar intentos de lo ya cobrado');
    // Lo que Stripe ya no deja cobrar después de no contestar: se suelta y la alerta de la captura se cierra (el «no» deja la suya).
    const e1b = await entregado();
    const c1b = await cobro(e1b.leg, 'leg');
    STRIPE[c1b.pi] = 'red';
    await MB.capturarAlRecoger(e1b.leg);
    for (let k = 2; k <= T; k++) { await atrasar(`update leg_charges set updated_at = now() - interval '2 minutes' where id = $1::bigint`, [c1b.id]); await barrer(); }
    ok((await alertas(`captura-tramo:${c1b.id}`)).length === 1, 'otro cobro sin respuesta llega al tope: su alerta');
    STRIPE[c1b.pi] = [{ ok: false, codigo: 'canceled' }];
    await atrasar(`update leg_charges set updated_at = now() - interval '31 minutes' where id = $1::bigint`, [c1b.id]);
    await barrer();
    ok((await cobro(e1b.leg, 'leg')).status === 'released' && (await alertas(`captura-tramo:${c1b.id}`))[0]?.ult === 'resuelta_sola' && (await alertas(`cobro-tramo:${c1b.id}`)).length === 1,
      'Stripe contesta que ya no se puede cobrar: se suelta, la alerta de la captura se cierra y el «no» deja la suya (cobro-tramo:)');

    console.log('\n2. La propina de un tramo entregado sin viaje cobrado (a2): retenida y con su alerta, nunca a nadie');
    const e2 = await entregado({ propinaCents: 300 });
    const c2 = await cobro(e2.leg, 'leg'), p2 = await cobro(e2.leg, 'tip');
    STRIPE[c2.pi] = [{ ok: false, codigo: 'canceled' }];
    await MB.capturarAlRecoger(e2.leg);
    ok((await cobro(e2.leg, 'leg')).status === 'released' && p2.status === 'held', 'el banco no dejó cobrar el viaje (soltado); la propina sigue retenida');
    ok((await RD.asentarEntrega(e2.leg)) === 0 && capturas(p2.pi) === 0 && (await cobro(e2.leg, 'tip')).status === 'held', '«Entregado»: sin repartidor que cobrar, la propina no se cobra a nadie');
    // Otro tramo, CON su viaje cobrado y su propina retenida sin intento: el paso de las propinas la cobra (las huérfanas ya no lo tapan).
    const e2c = await entregado({ propinaCents: 175 });
    await MB.capturarAlRecoger(e2c.leg);
    const p2c = await cobro(e2c.leg, 'tip');
    await atrasar(`update delivery_legs set status_at = now() - interval '6 minutes' where id = any($1::bigint[])`, [[e2.leg, e2c.leg]]);
    const eP = await barrer();
    const a2 = await alertas(`propina-sin-viaje:${p2.id}`);
    ok(!eP && a2.length === 1 && a2[0].kind === 'gateway_review' && a2[0].d.es.includes(`tramo ${e2.leg}`) && /no se le cobra a nadie/.test(a2[0].d.es) && /nobody is charged/.test(a2[0].d.en),
      `UNA alerta propina-sin-viaje:<cobro> (ES/EN)${eP ? ' · ' + eP : ''}`);
    ok((await cobro(e2.leg, 'tip')).status === 'held' && capturas(p2.pi) === 0, 'la propina sigue retenida: ni el barrido se la cobra a nadie');
    ok((await cobro(e2c.leg, 'tip')).status === 'captured' && (await libro(e2c.leg)).tip === 175 && capturas(p2c.pi) === 1, 'control: la propina del tramo con su viaje cobrado sí se cobra y se asienta ($1.75)');
    await barrer();
    ok((await alertas(`propina-sin-viaje:${p2.id}`)).length === 1 && capturas(p2.pi) === 0, 'otra vuelta: la misma alerta, sin cobrar nada');

    // Revisión de Fable (5 dic) · El viaje todavía esperando a Stripe (la captura al «Recogí» sin respuesta) NO es una propina sin viaje: sin alerta, y en
    // cuanto Stripe contesta, el viaje y la propina quedan cobrados y asentados.
    const e2d = await entregado({ propinaCents: 225 });
    const c2d = await cobro(e2d.leg, 'leg'), p2d = await cobro(e2d.leg, 'tip');
    STRIPE[c2d.pi] = 'red';
    await MB.capturarAlRecoger(e2d.leg);
    await atrasar(`update delivery_legs set status_at = now() - interval '6 minutes' where id = $1::bigint`, [e2d.leg]);
    await barrer();
    ok((await cobro(e2d.leg, 'leg')).status === 'held' && (await cobro(e2d.leg, 'tip')).status === 'held' && capturas(p2d.pi) === 0 && !(await alertas(`propina-sin-viaje:${p2d.id}`)).length,
      'el viaje sigue esperando a Stripe: la propina espera con él, SIN alerta de «sin viaje» (antes: una falsa a los 5 minutos)');
    STRIPE[c2d.pi] = null;
    await atrasar(`update leg_charges set updated_at = now() - interval '2 minutes' where id = $1::bigint`, [c2d.id]);
    const eD = await barrer();
    const l2d = await libro(e2d.leg);
    ok(!eD && (await cobro(e2d.leg, 'leg')).status === 'captured' && (await cobro(e2d.leg, 'tip')).status === 'captured' && l2d.n === 2 && l2d.tip === 225 && !(await alertas(`propina-sin-viaje:${p2d.id}`)).length,
      `Stripe contesta: en la misma vuelta el viaje y su propina quedan cobrados y en el libro ($2.25), sin alerta${eD ? ' · ' + eD : ''}`);
    // La carrera: otro intento cobra mientras este anota la alerta del tope → la alerta no se queda abierta.
    const e2e = await entregado();
    const c2e = await cobro(e2e.leg, 'leg');
    STRIPE[c2e.pi] = 'red';
    await MB.capturarAlRecoger(e2e.leg);
    for (let k = 2; k < T; k++) { await atrasar(`update leg_charges set updated_at = now() - interval '2 minutes' where id = $1::bigint`, [c2e.id]); await barrer(); }
    ok((await cobro(e2e.leg, 'leg')).n === T - 1 && !(await alertas(`captura-tramo:${c2e.id}`)).length, `un cobro a un intento del tope (${T - 1}), sin alerta`);
    // El intento del tope se queda sin respuesta y, justo antes de que su alerta se anote, otro intento (el toque) lo cobra y cierra (nada: aún no hay
    // alerta). La alerta se anota después: tiene que cerrarse sola, no quedar abierta sobre un cobro ya cobrado.
    const realA = DA.alertarOReabrir;
    let cruzo = false;
    DA.alertarOReabrir = async (k, sj, x) => { if (sj !== `captura-tramo:${c2e.id}`) return realA(k, sj, x); DA.alertarOReabrir = realA; cruzo = true;
      STRIPE[c2e.pi] = null; const otro = await RD.cobrarTramo(c2e.id, uIndep); if (!otro.ok) throw new Error(`el otro intento: ${otro.msg.es}`);
      return realA(k, sj, x); };
    await atrasar(`update leg_charges set updated_at = now() - interval '2 minutes' where id = $1::bigint`, [c2e.id]);
    const rC = await RD.cobrarTramo(c2e.id, uIndep);
    DA.alertarOReabrir = realA;
    const aC = await alertas(`captura-tramo:${c2e.id}`);
    ok(cruzo && !rC.ok && (await cobro(e2e.leg, 'leg')).status === 'captured' && aC.length === 1 && aC[0].ult === 'resuelta_sola',
      `dos intentos a la vez (uno llega al tope sin respuesta, el otro cobra antes de que la alerta se anote): cobrado y la alerta no queda abierta (${aC[0]?.ult ?? 'abierta'})`);

    console.log('\n3. «Entregado» no espera a Stripe por la propina');
    const e3 = await entregado({ propinaCents: 250 });
    await MB.capturarAlRecoger(e3.leg);
    const p3 = await cobro(e3.leg, 'tip');
    let tarea = null;
    const n3 = await RD.asentarEntrega(e3.leg, { luego: (f) => { tarea = f; } });
    ok(n3 === 1 && typeof tarea === 'function' && capturas(p3.pi) === 0 && (await cobro(e3.leg, 'tip')).status === 'held', 'al contestar: el viaje ya en el libro, la propina todavía sin pedir a Stripe');
    await tarea();
    const l3 = await libro(e3.leg);
    ok(capturas(p3.pi) === 1 && (await cobro(e3.leg, 'tip')).status === 'captured' && l3.n === 2 && l3.tip === 250, 'después de contestar: la propina cobrada y en su libro ($2.50)');
    await tarea();
    ok(capturas(p3.pi) === 1 && (await libro(e3.leg)).n === 2, 'si corre dos veces, no cobra ni asienta dos veces');
    // Lo que falla después de contestar deja su alerta (y la red del barrido la cobra luego).
    const e3b = await entregado({ propinaCents: 125 });
    await MB.capturarAlRecoger(e3b.leg);
    const p3b = await cobro(e3b.leg, 'tip');
    STRIPE[p3b.pi] = [{ ok: false, codigo: 'card_declined' }];
    let tarea2 = null;
    await RD.asentarEntrega(e3b.leg, { luego: (f) => { tarea2 = f; } });
    await tarea2();
    ok((await alertas(`cobro-tramo:${p3b.id}`)).length === 1 && (await libro(e3b.leg)).tip === 0, 'la propina que el banco rechaza después: su alerta (cobro-tramo:) y nada al libro');

    console.log('\n4. Lo que sale de la ventana de la red sin su asiento');
    const e4 = await entregado(), e4b = await entregado();
    await MB.capturarAlRecoger(e4.leg); await MB.capturarAlRecoger(e4b.leg);
    const c4 = await cobro(e4.leg, 'leg'), c4b = await cobro(e4b.leg, 'leg');
    await atrasar(`update leg_charges set captured_at = now() - interval '15 days' where id = $1::bigint`, [c4.id]);
    await atrasar(`update leg_charges set captured_at = now() - interval '17 days' where id = $1::bigint`, [c4b.id]);
    // 9w-12m1 · La franja va desde la marca de la última vuelta (reparto_barrido_marca): aquí, el barrido al día (con el barrido parado, din9w12m1 §2).
    await suelta(`update reparto_barrido_marca set hasta = now() - interval '14 days' where k = 'asiento_viejo'`);
    await barrer();
    const a4 = await alertas(`asiento-viejo:${c4.id}`);
    ok((await libro(e4.leg)).n === 0 && a4.length === 1 && a4[0].d.es.includes(`tramo ${e4.leg}`) && /ajuste/.test(a4[0].d.es) && /adjustment/.test(a4[0].d.en),
      'capturado hace 15 días y nunca asentado: la red ya no lo toca y queda UNA alerta asiento-viejo:<cobro>');
    ok(!(await alertas(`asiento-viejo:${c4b.id}`)).length, 'fuera de la franja (17 días) no se vuelve a mirar (la consulta no crece con el historial)');
    await barrer();
    ok((await alertas(`asiento-viejo:${c4.id}`)).length === 1, 'otra vuelta: la misma alerta');
    await atrasar(`update leg_charges set captured_at = now() - interval '13 days' where id = $1::bigint`, [c4.id]);
    await barrer();
    ok((await libro(e4.leg)).n === 1, 'control: dentro de la ventana (13 días) la red lo asienta');

    console.log('\n5. «Ganaste» cuadra a $0.00: entrega con propina y vuelta');
    // (a) La entrega del punto 3 (viaje cobrado al «Recogí» + propina después de contestar). (b) Un Mandao con vuelta que nadie recibió (9w-12h1).
    // Otro contacto: a Rosa ya le llegaron los links de las entregas de arriba y el tope por número (como mucho 10 al día) no se sube más.
    const lola = await contacto(pide, 'Lola Vuelta');
    const { r: m5 } = await pedir(pide, base(pide, lola, dir, { vuelta: true, propinaCents: 200 }));
    if (!m5.ok) throw new Error(`pedir: ${m5.msg.es}`);
    const [a5] = await legs(m5.numero);
    const rep = (u) => ({ userId: u, papel: 'driver' });
    const a = await X.asignar(a5.id, otroRep); if (!a.ok) throw new Error(`asignar: ${a.msg.es}`);
    await X.enElLugar(uOtroRep, a5.id, 'pickup');
    for (const [p, x] of [['at_pickup'], ['foto'], ['picked_up', { bolsa: { revisados: 1, total: 1 } }], ['at_dropoff']]) {
      if (p === 'foto') { const f = await E.pruebaTramo(uOtroRep, a5.id, 'recogida', await foto(uOtroRep, { leg: a5.id })); if (!f.ok) throw new Error(`foto: ${f.msg.es}`); continue; }
      if (p === 'at_dropoff') await X.enElLugar(uOtroRep, a5.id, 'dropoff');
      const r = await E.moverTramo(rep(uOtroRep), a5.id, p, x); if (!r.ok) throw new Error(`${p}: ${r.msg.es}`);
      if (p === 'picked_up') await MB.capturarAlRecoger(a5.id);
    }
    await atrasar(`update delivery_legs set at_dropoff_at = now() - interval '6 minutes' where id = $1::bigint`, [a5.id]);
    await X.intento(uOtroRep, a5.id); await X.enElLugar(uOtroRep, a5.id, 'dropoff');
    const rr = await E.moverTramo(rep(uOtroRep), a5.id, 'returning'); if (!rr.ok) throw new Error(`returning: ${rr.msg.es}`);
    await MB.retenerVuelta(a5.id);
    const fd = await E.pruebaTramo(uOtroRep, a5.id, 'devuelto', await foto(uOtroRep, { leg: a5.id })); if (!fd.ok) throw new Error(`foto devuelto: ${fd.msg.es}`);
    await X.enElLugar(uOtroRep, a5.id, 'pickup');
    const rd = await E.moverTramo(rep(uOtroRep), a5.id, 'returned'); if (!rd.ok) throw new Error(`returned: ${rd.msg.es}`);
    await MB.trasDevolver(a5.id);
    let tarea5 = null;
    await RD.asentarEntrega(a5.id, { luego: (f) => { tarea5 = f; } }); await tarea5();
    const k5 = await v1(`select string_agg(kind || ':' || status, ' ' order by id) as k from leg_charges where leg_id = $1::bigint`, [a5.id]);
    ok(/leg:captured/.test(k5.k) && /return:captured/.test(k5.k) && /tip:captured/.test(k5.k), `la vuelta: viaje cobrado al «Recogí» (9w-12c), vuelta cobrada al «Devuelto» (9w-12h1) y propina (${k5.k})`);
    // El cuadre: por cada cobro capturado de estos tramos, lo que Stripe capturó = lo del repartidor en su libro + lo de To'Latino.
    const legsC = [e3.leg, a5.id];
    const q = await v1(`select coalesce(sum(c.amount_cents), 0)::int as cobrado, coalesce(sum(c.platform_cents), 0)::int as plataforma,
        coalesce((select sum(g.amount_cents) from driver_ledger g where g.charge_id in (select id from leg_charges where leg_id = any($1::bigint[]) and status = 'captured')), 0)::int as libro,
        count(*)::int as n from leg_charges c where c.leg_id = any($1::bigint[]) and c.status = 'captured'`, [legsC]);
    const pis = (await suelta(`select pi, amount_cents as m from leg_charges where leg_id = any($1::bigint[]) and status = 'captured'`, [legsC])).rows;
    const stripe = pis.reduce((s, x) => s + PAGOS.filter((p) => p.que === 'capturar' && p.pi === x.pi).slice(-1).reduce((t, p) => t + p.monto, 0), 0);
    const dif = q.cobrado - q.libro - q.plataforma;
    ok(q.n === 5 && dif === 0 && stripe === q.cobrado, `cuadra: Stripe capturó ${(stripe / 100).toFixed(2)}, libro de los repartidores ${(q.libro / 100).toFixed(2)} + To'Latino ${(q.plataforma / 100).toFixed(2)} → diferencia $${(dif / 100).toFixed(2)} (${q.n} cobros)`);
    const g3 = await libro(e3.leg), g5 = await libro(a5.id);
    ok(g3.s === (await v1(`select coalesce(sum(driver_cents), 0)::int as s from leg_charges where leg_id = $1::bigint and status = 'captured'`, [e3.leg])).s
      && g5.s === (await v1(`select coalesce(sum(driver_cents), 0)::int as s from leg_charges where leg_id = $1::bigint and status = 'captured'`, [a5.id])).s, `«Ganaste» de cada viaje es su libro: ${g3.s} ¢ (entrega + propina) y ${g5.s} ¢ (ida + vuelta + propina)`);

    console.log('\n6. Repartidores › Pagos y costos: lo que espera a Stripe, solo del repartidor');
    for (const [k, sj] of [['transfer_stuck', 'driver_payouts:990001'], ['refund_stuck', 'leg_charge_refunds:990002'], ['transfer_reversal_stuck', 'driver_payout_reversals:990003'], ['transfer_stuck', '990004'], ['refund_stuck', '990005'], ['gateway_review', 'capturado:payments:990006']])
      await suelta(`insert into money_alerts (kind, subject_id, amount_cents, detail) values ($1, $2, 100, '{"es":"prueba","en":"test"}'::jsonb) on conflict do nothing`, [k, sj]);
    const ST = { id: X.admin, cities: [], role: 'admin', puede: () => true };
    const sR = (await DA.alertasDinero(ST, true, null, 50, 14, 'repartidor')).filas.map((x) => x.sujeto);
    const sT = (await DA.alertasDinero(ST, true, null, 200, 14)).filas.map((x) => x.sujeto);
    ok(['driver_payouts:990001', 'leg_charge_refunds:990002', 'driver_payout_reversals:990003'].every((x) => sR.includes(x)) && !sR.some((x) => ['990004', '990005', 'capturado:payments:990006'].includes(x) || /^(propina-sin-viaje|asiento-viejo|cobro-tramo):/.test(x)),
      `solo lo del repartidor que espera a Stripe (${sR.length}: ${sR.slice(0, 4).join(', ')}…)`);
    ok(!sR.includes(`captura-tramo:${c1.id}`), 'la captura que ya se cerró sola no sale (solo abiertas)');
    ok(['990004', '990005', 'driver_payouts:990001'].every((x) => sT.includes(x)), 'control: Planes › Ingresos sigue viendo todas');
    const fila = (await DA.alertasDinero(ST, true, null, 50, 14, 'repartidor')).filas.find((x) => x.sujeto === 'driver_payouts:990001');
    ok(fila && fila.preguntar === false && fila.aMano === false, 'un pago que ya no existe: ni «Preguntar a Stripe» ni «Resolver a mano» (lo decide el servidor)');
  } catch (e) {
    fallas++; console.log(`  ✗ error: ${e?.stack ?? e}`);
  } finally {
    if (X) await X.cerrar();
  }
  if (!process.env.DIN9W12J2_SIN_PANTALLAS) {
    try { await parteB(); } catch (e) { fallas++; console.log(`  ✗ la parte B se cayó: ${e?.stack ?? e}`); }
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${fallas} fallas · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();

async function parteB() {
  console.log('\nB. La pantalla servida: Repartidores › Pagos y costos › «Esperan a Stripe» (390 y 1440, ES y EN)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.DIN9W12J2_CAPTURAS ? `${process.env.DIN9W12J2_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  require('fs').mkdirSync(OUT, { recursive: true });
  const X = await prepararGuardado();
  let br = null;
  try {
    const { B: DB, v1, atrasar, uIndep } = X;
    const DA = cargar('apps/web/lib/dinero-alertas.ts', { './db': DB, './avisos': { avisarMuchos: async () => true, avisar: async () => true } });
    // Un pago del lunes que Stripe no contestó (sigue «creado»: el servidor ofrece preguntarle a Stripe) y una captura de tramo en el tope; y una alerta de
    // otra área (una devolución de un boleto) que aquí no sale.
    const suf = Date.now();
    // Como adm9w12h3: el pago se escribe con `atrasar` (el interruptor del dinero sigue apagado de fábrica; aquí no se manda nada a Stripe).
    await atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, status, idempotency_key, simulated)
      values ($1, 'hzl', 'weekly', '2099-W05', 4250, 0, $2, 'created', $3, true)`, [uIndep, `acct_sim_12j2-${suf}`, `weekly:${uIndep}:2099-W05`]);
    const pago = (await v1(`select id::text from driver_payouts where idempotency_key = $1`, [`weekly:${uIndep}:2099-W05`])).id;
    await DA.alertar('transfer_stuck', `driver_payouts:${pago}`, { monto: 4250, ciudad: 'hzl', detalle: {
      es: `El pago ${pago} del lunes ($42.50) no tuvo respuesta de Stripe en 23 horas: ya no se manda con su llave.`, en: `Monday payout ${pago} ($42.50) got no answer from Stripe in 23 hours: it is no longer sent with its key.` } });
    await DA.alertar('gateway_review', `captura-tramo:9${String(suf).slice(-8)}`, { monto: 819, ciudad: 'hzl', detalle: {
      es: 'El cobro del tramo ($8.19) lleva 5 intentos de cobro sin respuesta de Stripe (red). Míralo en Stripe; se cierra sola cuando Stripe conteste.',
      en: 'The leg charge ($8.19) has had 5 capture attempts with no answer from Stripe (network). Check it in Stripe; it closes by itself when Stripe answers.' } });
    await DA.alertar('refund_stuck', `8${String(suf).slice(-8)}`, { monto: 500, ciudad: 'hzl', detalle: { es: 'Devolución de un boleto (otra área)', en: 'Ticket refund (another area)' } });
    await X.publicar();

    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    br = await chromium.launch();
    for (const [nom, corto, o, en] of [
      ['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, false],
      ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }, false],
      ['teléfono en inglés', 'tel-en', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' }, true]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      if (en) await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]);
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      await pg.goto(ENT.B + '/admin/repartidores/pagos');
      const G = en ? /WAITING ON STRIPE/ : /ESPERAN A STRIPE/;
      const visto = await espera(async () => G.test(await txt()) && new RegExp(`${pago}`).test(await txt()));
      const seccion = pg.getByText(en ? 'WAITING ON STRIPE' : 'ESPERAN A STRIPE', { exact: true }).first();
      await pg.screenshot({ path: `${OUT}pagos-esperan-${corto}.png`, fullPage: true });
      await seccion.scrollIntoViewIfNeeded().catch(() => null);
      await pg.evaluate(() => window.scrollBy(0, -140));   // bajo la barra fija de arriba
      await pg.screenshot({ path: `${OUT}pagos-esperan-vista-${corto}.png` });
      const t = await txt();
      ok(visto && (en ? /got no answer from Stripe in 23 hours/ : /no tuvo respuesta de Stripe en 23 horas/).test(t) && (en ? /5 capture attempts/ : /5 intentos de cobro/).test(t),
        `«${en ? 'Waiting on Stripe' : 'Esperan a Stripe'}»: el pago que espera a Stripe y la captura del tramo en el tope`);
      ok(!/Devolución de un boleto|Ticket refund/.test(t), 'lo de otra área (una devolución de un boleto) no sale aquí');
      const preguntar = pg.getByRole('button', { name: en ? 'Ask Stripe now' : 'Preguntar a Stripe ahora' });
      ok(await preguntar.count() === 1, `«${en ? 'Ask Stripe now' : 'Preguntar a Stripe ahora'}» solo en el pago (lo ofrece el servidor); la captura no lleva acciones`);
      ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin scroll horizontal');
      if (!en) {
        await preguntar.first().click();
        const dlg = await espera(async () => /Preguntar a Stripe qué pasó/.test(await txt()) && /El servidor le pregunta a Stripe/.test(await txt()), 8000);
        await pg.screenshot({ path: `${OUT}pagos-preguntar-${corto}.png` });
        ok(dlg, 'el toque abre la nota antes de preguntar (nada se hace sin ella)');
        await pg.keyboard.press('Escape').catch(() => null);
      }
      await ctx.close();
    }
  } finally { if (br) await br.close(); await X.cerrar(); }
}
