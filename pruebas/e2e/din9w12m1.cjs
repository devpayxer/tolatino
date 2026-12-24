// 6 dic (9w-12m1) · El dinero del reparto y del Mandao: cierre de lo bajo de 9w-12j1/j2/j4, de punta a punta contra la base de pruebas, con los archivos
// REALES (apps/web/lib/repartidor-dinero.ts, repartidor-ofertas.ts, mandao-cliente.ts, mandao-barrido.ts, dinero-alertas.ts) en UNA transacción que se
// deshace al final (la parte del pool usa su propio pool y no escribe nada). Stripe es de mentira.
//   1. «Entregado» con el asiento del viaje que lanza en el toque: lo de después (la propina) ya está registrado y, al correr, cobra la propina y asienta
//      el viaje y la propina (antes el after() no se registraba y la propina esperaba al barrido).
//   2. La alerta asiento-viejo con el barrido parado: va desde la marca de la última vuelta (reparto_barrido_marca), no en una franja fija de 14 a 16 días;
//      la marca avanza a hace 14 días, se queda en el primero que falló y lo vuelve a mirar.
//   3. La propina sin viaje cobrado: a los 7 días (Stripe ya la soltó) pasa a «released» y su alerta se cierra sola; antes de los 7 no se toca; la que Stripe
//      no suelta queda «soltar:dejada» y no se reintenta en cada vuelta.
//   4. El candado de tramo con cupo: 12 a la vez con un pool de 10 (cada una ocupa 2 conexiones) ya no se quedan sin conexión; a lo sumo
//      CANDADO_TRAMO_MAX a la vez; sin turno a tiempo, no suelta y dice lo que queda.
//   5. El filtro «repartidor» de las alertas de dinero sale del índice parcial money_alerts_del_repartidor (0300) y trae solo lo suyo.
//   6. La vuelta cuyo pago el banco pidió verificar y nadie confirmó, con la ida ya aceptada: se cancela sola sin cargo, se avisa una vez y la ida sigue.
//      Y la verificación confirmada justo al vencer: antes del barrido, nada se cancela; en medio (el barrido ya canceló), lo retenido se suelta igual.
//      Revisión de 9w-12m1 · Si el proceso muere entre el commit y el aviso, la vuelta siguiente del barrido avisa (la misma llave) y suelta. En (2), dos
//      barridos a la vez no se pisan la marca.
//   7. (con datos GUARDADOS y dos conexiones de verdad; lo confirmado se deshace al final) La carrera con quien confirma el pago: si confirmó y tiene la
//      fila, el barrido espera y no cancela nada; si el barrido tiene la fila, quien confirma espera y lo que retuvo se suelta.
// Uso: DATABASE_URL=… node pruebas/e2e/din9w12m1.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { Pool } = require(require('path').join(ENT.RAIZ, 'apps/web/node_modules/pg'));
const { preparar, prepararGuardado } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const { candadoCon } = require('../lib/candado-tramo.cjs');

// 7 · Quien confirma el pago, en SU propia conexión (no la del helper, que se deshace): toma la fila del cobro, deja correr «mientras» (el barrido, que
// tiene que esperarla) y confirma: pending → held, como retenerTramo al volver de la hoja.
async function confirmaConLaFila(C2, cobroId, confirma, mientras) {
  await C2.query('begin');
  await C2.query(`select 1 from leg_charges where id = $1::bigint for update`, [cobroId]);
  const r = await mientras();
  await C2.query(confirma, [cobroId]);
  await C2.query('commit');
  return r;
}

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();

(async () => {
  let X = null, pool = null;
  try {
    X = await preparar();
    const { v1, suelta, atrasar, pide, indep, uIndep, otroRep, recorrer } = X;
    const K = await montarMandao(X);
    await suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    const { PAGOS, contacto, base, pedir, legs } = K;
    // Stripe de mentira para ESTE repartidor-dinero: lo que contesta cada captura (STRIPE[pi]) y cada suelta (SUELTA[pi]; sin nada, «liberada»).
    const STRIPE = {}, SUELTA = {};
    const PAS = completarPasarela({ ...K.PAS, capturarPlataforma: async (pi, monto) => { PAGOS.push({ que: 'capturar', pi, monto }); const q = STRIPE[pi];
      if (Array.isArray(q) && q.length) return q.shift(); return { ok: true, cobrado: monto }; } }, X.B);
    const DA = cargar('apps/web/lib/dinero-alertas.ts', { './db': X.B, './avisos': { avisarMuchos: async () => true, avisar: async () => true } });
    const CANDADO = candadoCon(X.B, () => RD);
    const RD = cargar('apps/web/lib/repartidor-dinero.ts', { './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': X.B, './admin': { auditar: async () => {} }, './cobro-fuera': { SIN_RESPUESTA: new Set(['sin_respuesta']), VIEJO: { es: 'viejo', en: 'old' } },
      './pagos/pasarela': { pasarela: PAS }, './pagos/verificacion': { pideVerificar: () => null },
      './cobros': { soltarSuelta: async (pi) => { PAGOS.push({ que: 'soltar', pi }); return SUELTA[pi] ?? { e: 'liberada' }; }, capturaSinRespuesta: (r) => !!r && !r.ok && ['red', 'api_error'].includes(r.codigo), HORAS_LLAVE_STRIPE: 24, llaveDe: (a) => a },
      './dinero-alertas': DA, './avisos': { avisar: async () => true }, './repartidor-ofertas': CANDADO });
    const MB = cargar('apps/web/lib/mandao-barrido.ts', { './db': X.B, './fotos-privadas': { borrarConVariantes: async () => {} }, './medios': { mediosListos: () => false },
      './barrido-uno': cargar('apps/web/lib/barrido-uno.ts', { './db': X.B }), './mandao-cliente': K.M, './repartidor-dinero': RD, './dinero-alertas': DA, './avisos': { avisar: async () => true }, './repartidor-ofertas': CANDADO });
    const dir = await K.casa(pide);
    const rosa = await contacto(pide, 'Rosa Gómez');
    const cobro = async (leg, kind) => (await suelta(`select c.id::text, c.status, c.pi, c.amount_cents as monto, c.driver_cents as drv_c, c.failure_code as fc from leg_charges c
      where c.leg_id = $1::bigint and c.kind = $2 order by c.id desc limit 1`, [leg, kind])).rows[0] ?? null;
    const alertas = async (sujeto) => (await suelta(`select a.id::text, a.kind, a.detail as d, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult
      from money_alerts a where a.subject_id = $1`, [sujeto])).rows;
    const libro = async (leg) => v1(`select count(*)::int as n, coalesce(sum(amount_cents) filter (where kind = 'tip'), 0)::int as tip from driver_ledger where leg_id = $1::bigint`, [leg]);
    const barrer = async () => { try { await RD.capturasTramoAlLibro(); return null; } catch (e) { return String(e?.message ?? e).slice(0, 200); } };
    const entregado = async (o = {}) => {
      const { r } = await pedir(pide, base(pide, rosa, dir, o));
      if (!r.ok) throw new Error(`pedir: ${r.msg.es}`);
      const [l] = await legs(r.numero);
      await recorrer(l.id, indep, uIndep);
      return { numero: r.numero, leg: l.id };
    };

    console.log('\n1. «Entregado» con el asiento del viaje que lanza en el toque');
    const e1 = await entregado({ propinaCents: 250 });
    await MB.capturarAlRecoger(e1.leg);
    const p1 = await cobro(e1.leg, 'tip');
    const dbR = X.B.db;
    let lanzo = 0, tarea = null;
    X.B.db = () => { const d = dbR(); return { query: async (q, p) => { if (!lanzo && /insert into driver_ledger/.test(q)) { lanzo = 1; throw new Error('corte de la base'); } return d.query(q, p); } }; };
    let r1;
    try { r1 = await RD.asentarEntrega(e1.leg, { luego: (f) => { tarea = f; } }).then(() => 'contestó', (e) => e.message); } finally { X.B.db = dbR; }
    ok(r1 === 'corte de la base' && lanzo === 1 && typeof tarea === 'function' && (await libro(e1.leg)).n === 0,
      `el asiento del viaje lanza en el toque («${r1}») y lo de después YA está registrado (antes no: la propina esperaba al barrido)`);
    await tarea();
    const l1 = await libro(e1.leg);
    ok((await cobro(e1.leg, 'tip')).status === 'captured' && l1.n === 2 && l1.tip === 250 && PAGOS.filter((p) => p.que === 'capturar' && p.pi === p1.pi).length === 1,
      `al contestar: la propina cobrada una vez y el viaje y la propina en el libro (${l1.n} asientos, propina ${l1.tip} ¢)`);
    await tarea();
    ok((await libro(e1.leg)).n === 2, 'si corre otra vez, no asienta dos veces');

    console.log('\n2. La alerta asiento-viejo con el barrido parado');
    const marca = (iso) => suelta(`update reparto_barrido_marca set hasta = ${iso} where k = 'asiento_viejo'`);
    const leerMarca = async () => v1(`select hasta, hasta > now() - interval '14 days 1 minute' and hasta <= now() - interval '14 days' as al_dia from reparto_barrido_marca where k = 'asiento_viejo'`);
    ok(!!(await leerMarca()), 'la marca existe (0300)');
    const viejo = async (dias) => { const e = await entregado(); await MB.capturarAlRecoger(e.leg); const c = await cobro(e.leg, 'leg');
      await atrasar(`update leg_charges set captured_at = now() - ($2 || ' days')::interval where id = $1::bigint`, [c.id, String(dias)]); return { ...e, c }; };
    const v19 = await viejo(19);
    await marca(`now() - interval '14 days'`);
    await barrer();
    ok(!(await alertas(`asiento-viejo:${v19.c.id}`)).length, 'control: con el barrido al día (marca de hace 14 días), uno de hace 19 no se vuelve a mirar (la franja es de 2 días)');
    await marca(`now() - interval '21 days'`);
    const eB = await barrer();
    const a19 = await alertas(`asiento-viejo:${v19.c.id}`), m1 = await leerMarca();
    ok(!eB && a19.length === 1 && a19[0].kind === 'gateway_review' && (await libro(v19.leg)).n === 0,
      `el barrido estuvo parado 7 días (marca de hace 21): el de hace 19 días ya tiene su alerta asiento-viejo (antes cruzaba sin alerta)${eB ? ' · ' + eB : ''}`);
    ok(m1.al_dia === true, 'y la marca avanzó a hace 14 días');
    await barrer();
    ok((await alertas(`asiento-viejo:${v19.c.id}`)).length === 1, 'otra vuelta: la misma alerta, una sola');
    // El primero cuya alerta falla: la marca se queda ahí y la vuelta siguiente lo vuelve a mirar.
    const v18 = await viejo(18), v17 = await viejo(17);
    await marca(`now() - interval '20 days'`);
    const realA = DA.alertar;
    DA.alertar = async (k, sj, x) => { if (sj === `asiento-viejo:${v18.c.id}`) throw new Error('la alerta no se anotó'); return realA(k, sj, x); };
    let eF;
    try { eF = await barrer(); } finally { DA.alertar = realA; }
    const m2 = await v1(`select m.hasta = c.captured_at as igual from reparto_barrido_marca m, leg_charges c where m.k = 'asiento_viejo' and c.id = $1::bigint`, [v18.c.id]);
    ok(/asiento viejo/.test(eF ?? '') && !(await alertas(`asiento-viejo:${v18.c.id}`)).length && (await alertas(`asiento-viejo:${v17.c.id}`)).length === 1 && m2.igual === true,
      `la alerta de uno falla («${(eF ?? '').slice(0, 60)}…»): los demás siguen y la marca se queda en el que falló`);
    await barrer();
    ok((await alertas(`asiento-viejo:${v18.c.id}`)).length === 1 && (await leerMarca()).al_dia === true, 'la vuelta siguiente lo alerta y la marca vuelve a hace 14 días');
    // Revisión de 9w-12m1 · Dos barridos a la vez: mientras este corría, otro movió la marca (aquí, a hace 15 días). Este no se la pisa.
    await marca(`now() - interval '20 days'`);
    const dbB = X.B.db;
    let otro = 0;
    X.B.db = () => { const d = dbB(); return { ...d, query: async (q, p) => {
      if (!otro && /update reparto_barrido_marca set hasta = \$1/.test(q)) { otro = 1; await d.query(`update reparto_barrido_marca set hasta = now() - interval '15 days' where k = 'asiento_viejo'`); }
      return d.query(q, p); } }; };
    let eO;
    try { eO = await barrer(); } finally { X.B.db = dbB; }
    const m3 = await v1(`select hasta = now() - interval '15 days' as del_otro from reparto_barrido_marca where k = 'asiento_viejo'`);
    ok(otro === 1 && !eO && m3.del_otro === true, 'dos barridos a la vez: el otro movió la marca mientras este corría y este no se la pisa (solo la mueve si sigue siendo la que leyó)');
    await barrer();
    ok((await leerMarca()).al_dia === true, 'y la vuelta siguiente, sola, la lleva a hace 14 días');

    console.log('\n3. La propina sin viaje cobrado, a los 7 días');
    const huerfana = async (cents) => {
      const e = await entregado({ propinaCents: cents });
      const c = await cobro(e.leg, 'leg'), p = await cobro(e.leg, 'tip');
      STRIPE[c.pi] = [{ ok: false, codigo: 'canceled' }];
      await MB.capturarAlRecoger(e.leg);
      await atrasar(`update delivery_legs set status_at = now() - interval '6 minutes' where id = $1::bigint`, [e.leg]);
      return { ...e, p };
    };
    const h1 = await huerfana(300), h2 = await huerfana(150);
    await barrer();
    ok((await alertas(`propina-sin-viaje:${h1.p.id}`)).length === 1 && (await cobro(h1.leg, 'tip')).status === 'held', 'la propina sin viaje cobrado: retenida y con su alerta (como en 9w-12j2)');
    await atrasar(`update leg_charges set held_at = now() - interval '6 days' where id = any($1::bigint[])`, [[h1.p.id, h2.p.id]]);
    await barrer();
    ok((await cobro(h1.leg, 'tip')).status === 'held' && !PAGOS.some((p) => p.que === 'soltar' && p.pi === h1.p.pi), 'a los 6 días no se toca (a quién va lo decide una persona; Stripe aún la tiene)');
    await atrasar(`update leg_charges set held_at = now() - interval '8 days' where id = any($1::bigint[])`, [[h1.p.id, h2.p.id]]);
    SUELTA[h2.p.pi] = { e: 'retenida', alertada: true };
    const e3 = await barrer();
    const q1 = await cobro(h1.leg, 'tip'), a1 = await alertas(`propina-sin-viaje:${h1.p.id}`);
    ok(!e3 && q1.status === 'released' && a1.length === 1 && a1[0].ult === 'resuelta_sola' && PAGOS.filter((p) => p.que === 'soltar' && p.pi === h1.p.pi).length === 1 && (await libro(h1.leg)).tip === 0,
      `a los 8 días: «released» en la base (Stripe ya la soltó), sin cobrar a nadie, y la alerta se cerró sola (${q1.status}, ${a1[0]?.ult})${e3 ? ' · ' + e3 : ''}`);
    const q2 = await cobro(h2.leg, 'tip'), n2 = PAGOS.filter((p) => p.que === 'soltar' && p.pi === h2.p.pi).length;
    ok(q2.status === 'held' && q2.fc === 'soltar:dejada' && n2 === 1 && (await alertas(`propina-sin-viaje:${h2.p.id}`))[0]?.ult === null, `la que Stripe no suelta: «soltar:dejada», con su alerta abierta (${q2.fc})`);
    await barrer();
    ok(PAGOS.filter((p) => p.que === 'soltar' && p.pi === h2.p.pi).length === n2, 'y no se le vuelve a pedir a Stripe en cada vuelta');

    console.log('\n4. El candado de tramo con cupo: el pool no se agota');
    pool = new Pool({ connectionString: ENT.DBURL, max: 10, connectionTimeoutMillis: 3000 });
    let dentro = 0, maxDentro = 0;
    const RDf = { sinRepartidorDetalle: async (t) => { dentro++; maxDentro = Math.max(maxDentro, dentro);
      try { await pool.query(`select pg_sleep($1::float)`, [Number(t) >= 9290 ? 1.5 : 0.4]); return { soltados: 1, quedan: 0, deja: true }; } finally { dentro--; } } };
    const OF = cargar('apps/web/lib/repartidor-ofertas.ts', { './repartidor-pase': require('../lib/pase-real.cjs')({ db: () => pool, tx: X.B.tx }), './db': { db: () => pool, tx: X.B.tx }, './admin': { auditar: async () => {} }, './reparto-comun': {}, './ruta': {}, './config': { valor: async () => 0 },
      './ruta-servidor': {}, './avisos': { avisar: async () => true, avisarNegocio: async () => true }, './repartidor-dinero': RDf });
    const tA = Date.now();
    const R = await Promise.all(Array.from({ length: 12 }, (_, i) => OF.soltarTramoConCandado(String(9201 + i)).catch((e) => ({ e: String(e?.message ?? e) }))));
    const sA = (Date.now() - tA) / 1000;
    ok(R.every((x) => x.soltados === 1) && maxDentro <= OF.CANDADO_TRAMO_MAX && maxDentro >= 2,
      `12 a la vez con un pool de 10: todas sueltan (antes se quedaban sin la segunda conexión y fallaban a los 3 s); a lo sumo ${maxDentro} de ${OF.CANDADO_TRAMO_MAX} a la vez · ${sA.toFixed(1)} s${R.find((x) => x.e) ? ' · ' + R.find((x) => x.e).e : ''}`);
    ok(pool.totalCount <= 2 * OF.CANDADO_TRAMO_MAX, `el pool nunca pasó de ${2 * OF.CANDADO_TRAMO_MAX} conexiones (${pool.totalCount})`);
    // Tres que tardan ocupan el cupo: la cuarta, con la espera corta de una petición web, no suelta y dice lo que queda.
    maxDentro = 0;
    const largas = [9290, 9291, 9292].map((t) => OF.soltarTramoConCandado(String(t)));
    await new Promise((r) => setTimeout(r, 150));
    const tB = Date.now();
    const corta = await OF.soltarTramoConCandado('9293', { esperaMs: 300 });
    const sB = Date.now() - tB;
    ok(corta.soltados === 0 && corta.deja === false && corta.quedan === 0 && sB < 1200 && dentro === 3,
      `sin turno en su espera (300 ms) no suelta ni toma conexión: dice lo que queda (${JSON.stringify(corta)}, ${sB} ms)`);
    const L3 = await Promise.all(largas);
    ok(L3.every((x) => x.soltados === 1), 'las que tenían el turno terminan bien');
    ok((await OF.soltarTramoConCandado('9294', { esperaMs: 300 })).soltados === 1, 'y con el cupo libre, la siguiente entra');

    console.log('\n5. El filtro «repartidor» de las alertas de dinero, por índice');
    for (const [k, sj] of [['transfer_stuck', 'driver_payouts:990101'], ['refund_stuck', 'leg_charge_refunds:990102'], ['refund_stuck', '990103']])
      await suelta(`insert into money_alerts (kind, subject_id, amount_cents, detail) values ($1, $2, 100, '{"es":"prueba","en":"test"}'::jsonb) on conflict do nothing`, [k, sj]);
    await suelta(`set local enable_seqscan = off`);
    const plan = (await suelta(`explain select a.id from money_alerts a where ${DA.SOLO_REPARTIDOR} order by a.id desc limit 21`)).rows.map((x) => x['QUERY PLAN']).join(' ');
    await suelta(`set local enable_seqscan = on`);
    ok(/money_alerts_del_repartidor/.test(plan), `la página sale del índice parcial money_alerts_del_repartidor (${plan.slice(0, 90)}…)`);
    const ST = { id: X.admin, cities: [], role: 'admin', puede: () => true };
    const sR = (await DA.alertasDinero(ST, true, null, 50, 14, 'repartidor')).filas.map((x) => x.sujeto);
    const sT = (await DA.alertasDinero(ST, true, null, 200, 14)).filas.map((x) => x.sujeto);
    ok(sR.includes('driver_payouts:990101') && sR.includes('leg_charge_refunds:990102') && !sR.includes('990103') && sT.includes('990103'), `solo lo del repartidor (${sR.length}); control: la lista de todo sigue viendo lo demás`);

    console.log('\n6. La vuelta sin pago verificado, con la ida ya aceptada');
    const { H, M, AVISOS } = K;
    let nV = 0;
    const verificacion = async (cobroId, vencida) => {
      const c = await v1(`select pi, amount_cents as monto from leg_charges where id = $1::bigint`, [cobroId]);
      await suelta(`insert into payment_actions (pi, base_idem, idem, user_id, city_id, kind, amount_cents, expires_at)
        values ($1, $2, $3, $4::uuid, 'hzl', 'en_sesion', $5, now() + ($6 || ' minutes')::interval)
        on conflict (pi) do update set expires_at = excluded.expires_at`, [c.pi, `tramo-${cobroId}`, `tramo-${cobroId}-m${++nV}`, pide, c.monto, vencida ? '-5' : '10']);
    };
    const estado = async (leg) => (await v1(`select status from delivery_legs where id = $1::bigint`, [leg])).status;
    // Un Mandao con vuelta: la ida se retiene y el banco pide verificar la VUELTA; la ida sale y la acepta un repartidor.
    const conVuelta = async (nombre) => {
      const c = await contacto(pide, nombre);
      let n = 0;
      H.alRetener = async (o) => (o.meta.kind === 'leg' && ++n === 2 ? { ok: true, estado: 'accion', pi: `pi_3ds_${o.idem}` } : null);
      let r;
      try { ({ r } = await pedir(pide, base(pide, c, dir, { vuelta: true }))); } finally { H.alRetener = null; }
      if (!r.ok) throw new Error(`pedir: ${r.msg.es}`);
      const [ida, dos] = await legs(r.numero);
      const cv = await cobro(dos.id, 'leg');
      return { numero: r.numero, ida: ida.id, dos: dos.id, cv, ci: await cobro(ida.id, 'leg') };
    };
    const v = await conVuelta('Vera Vuelta');
    ok(v.cv?.status === 'pending' && !!v.cv.pi && v.ci?.status === 'held' && await estado(v.dos) === 'scheduled', 'la ida retenida y la vuelta pendiente de verificar (programada)');
    await X.D.buscarRepartidor(v.ida);
    const asg = await X.asignar(v.ida, otroRep);
    ok(asg.ok && await estado(v.ida) === 'accepted', `la ida la aceptó un repartidor (${await estado(v.ida)})`);
    await verificacion(v.cv.id, false);
    await K.MB.barrerMandao();
    ok(await estado(v.dos) === 'scheduled' && (await cobro(v.dos, 'leg')).status === 'pending', 'con la verificación viva (todavía puede confirmar), nada cambia');
    await verificacion(v.cv.id, true);
    const nAv = AVISOS.length;
    await K.MB.barrerMandao();
    const av = AVISOS.slice(nAv).filter((x) => x[1] === 'mandao_vuelta_sin_pago');
    const qv = await cobro(v.dos, 'leg'), qi = await cobro(v.ida, 'leg');
    ok(await estado(v.dos) === 'cancelled' && qv.status === 'failed' && await estado(v.ida) === 'accepted' && qi.status === 'held',
      `vencida: la vuelta se cancela sola, sin cargo (${await estado(v.dos)}, ${qv.status}/${qv.fc}); la ida sigue con su dinero (${await estado(v.ida)}, ${qi.status}) — antes quedaba programada sin dinero hasta «nadie lo tomó»`);
    ok(av.length === 1 && av[0][0] === pide && av[0][2].numero === v.numero && av[0][3]?.unaVez === `mdo-vuelta-verif:${await K.op(v.numero)}`, 'quien pidió recibe su aviso (mandao_vuelta_sin_pago), una vez');
    const tpl = await v1(`select title, body from notif_templates where key = 'mandao_vuelta_sin_pago'`);
    ok(!!tpl && /\{numero\}/.test(tpl.body.es) && /\{numero\}/.test(tpl.body.en) && /sin cargo/.test(tpl.body.es) && /no charge/.test(tpl.body.en), `la plantilla ES/EN: «${tpl?.body.es.slice(0, 70)}…»`);
    await K.MB.barrerMandao();
    ok(AVISOS.slice(nAv).filter((x) => x[1] === 'mandao_vuelta_sin_pago').length === 1 && await estado(v.ida) === 'accepted', 'otra vuelta del barrido: ni otro aviso ni toca la ida');

    // La verificación confirmada justo al vencer (LAUNCH 9w-12j1: sin prueba propia).
    // (a) Antes de que el barrido la mire: el cobro ya está retenido y nada se cancela.
    const w = await conVuelta('Wendy Confirma');
    await X.D.buscarRepartidor(w.ida);
    await X.asignar(w.ida, otroRep);
    await verificacion(w.cv.id, true);
    await suelta(`update leg_charges set status = 'held', failure_code = null where id = $1::bigint and status = 'pending'`, [w.cv.id]);   // lo que hace retenerTramo al volver de la hoja
    await K.MB.barrerMandao();
    ok(await estado(w.dos) === 'scheduled' && (await cobro(w.dos, 'leg')).status === 'held', 'confirmada antes de que el barrido la mire: la vuelta sigue programada con su retención');
    // (b) En medio: el barrido ya decidió cancelar (bajo el candado) y la confirmación llega antes de soltar. Lo retenido se suelta igual: nunca queda
    // dinero retenido de un tramo cancelado.
    const z = await conVuelta('Zoe Medio');
    await X.D.buscarRepartidor(z.ida);
    await X.asignar(z.ida, otroRep);
    await verificacion(z.cv.id, true);
    const dbM = X.B.db;
    let cruzo = 0;
    X.B.db = () => { const d = dbM(); return { query: async (q, p) => {
      if (!cruzo && /pg_try_advisory_lock/.test(q)) { cruzo = 1; await d.query(`update leg_charges set status = 'held', failure_code = null where id = $1::bigint and status = 'pending'`, [z.cv.id]); }
      return d.query(q, p); } }; };
    let rz;
    try { rz = await M.verificacionVencida(z.cv.id); } finally { X.B.db = dbM; }
    const qz = await cobro(z.dos, 'leg');
    ok(cruzo === 1 && rz === 'vuelta_cancelada' && await estado(z.dos) === 'cancelled' && qz.status === 'released' && PAGOS.some((p) => p.que === 'soltar' && p.pi === z.cv.pi),
      `confirmada entre la decisión y la suelta: la vuelta cancelada y lo que alcanzó a retenerse, soltado (${rz}, ${qz.status})`);
    ok(!(await v1(`select count(*)::int as n from leg_charges where leg_id = $1::bigint and status in ('held', 'pending')`, [z.dos])).n, 'nada queda retenido de la vuelta cancelada');
    // Y el Mandao entero (nada salió todavía: la ida programada) con la confirmación en medio: cancelado y nada retenido.
    const c2 = await contacto(pide, 'Dora Medio');
    H.alRetener = async (o) => (o.meta.kind === 'leg' ? { ok: true, estado: 'accion', pi: `pi_3ds_${o.idem}` } : null);
    let rd2;
    // Un solo reloj para las dos puntas: con dos Date.now() la ventana salía de 2 h y unos milisegundos y el servidor la rechazaba («hasta 2 horas»).
    const t0 = Date.now();
    try { ({ r: rd2 } = await pedir(pide, base(pide, c2, dir, { cuando: 'later', ventana: { desde: new Date(t0 + 30 * 3600_000).toISOString(), hasta: new Date(t0 + 32 * 3600_000).toISOString() } }))); } finally { H.alRetener = null; }
    if (!rd2?.ok) throw new Error(`pedir (programado): ${rd2?.msg?.es}`);
    const [d1] = await legs(rd2.numero);
    const cd = await cobro(d1.id, 'leg');
    await verificacion(cd.id, true);
    cruzo = 0;
    X.B.db = () => { const d = dbM(); return { query: async (q, p) => {
      if (!cruzo && /pg_try_advisory_lock/.test(q)) { cruzo = 1; await d.query(`update leg_charges set status = 'held', failure_code = null where id = $1::bigint and status = 'pending'`, [cd.id]); }
      return d.query(q, p); } }; };
    let rc;
    try { rc = await M.verificacionVencida(cd.id); } finally { X.B.db = dbM; }
    ok(cruzo === 1 && rc === 'cancelado' && await estado(d1.id) === 'cancelled' && (await cobro(d1.id, 'leg')).status === 'released',
      `«verificar» vencido al pedir con la confirmación en medio: cancelado sin cargo y lo retenido, soltado (${rc}, ${(await cobro(d1.id, 'leg')).status})`);
    // Revisión de 9w-12m1 · El proceso muere justo después del commit (ni aviso ni suelta): la vuelta queda cancelada con su cobro pendiente. La vuelta
    // siguiente del barrido lo ve por la nota del cambio de estado, avisa (con la MISMA llave unaVez: nunca dos) y suelta.
    const rr = await conVuelta('Rita Reentra');
    await X.D.buscarRepartidor(rr.ida);
    await X.asignar(rr.ida, otroRep);
    await verificacion(rr.cv.id, true);
    const idaR = await estado(rr.ida);   // en marcha (ofrecida o aceptada: otroRep puede llevar ya otra)
    const nR = AVISOS.length, murio = () => { throw new Error('el proceso murió'); };
    AVISOS.push = murio;
    X.B.db = () => ({ query: async () => murio(), connect: async () => murio() });
    let rR;
    try { rR = await M.verificacionVencida(rr.cv.id); } finally { X.B.db = dbM; delete AVISOS.push; }
    const qR1 = await cobro(rr.dos, 'leg');
    ok(rR === 'vuelta_cancelada' && await estado(rr.dos) === 'cancelled' && qR1.status === 'pending' && AVISOS.length === nR,
      `el proceso muere tras el commit: la vuelta cancelada, su cobro todavía pendiente y sin aviso (${rR}, ${qR1.status})`);
    const nPR = PAGOS.length;
    await K.MB.barrerMandao();
    const avR = AVISOS.slice(nR).filter((x) => x[1] === 'mandao_vuelta_sin_pago'), qR2 = await cobro(rr.dos, 'leg');
    ok(avR.length === 1 && avR[0][3]?.unaVez === `mdo-vuelta-verif:${await K.op(rr.numero)}` && qR2.status === 'failed' && PAGOS.slice(nPR).some((p) => p.que === 'soltar' && p.pi === rr.cv.pi)
      && ['offered', 'accepted'].includes(idaR) && await estado(rr.ida) === idaR, `la vuelta siguiente del barrido avisa (la misma llave) y suelta (${qR2.status}/${qR2.fc}); la ida sigue como estaba (${idaR})`);
    await K.MB.barrerMandao();
    ok(AVISOS.slice(nR).filter((x) => x[1] === 'mandao_vuelta_sin_pago').length === 1, 'y después ya no la vuelve a mirar');
  } catch (e) {
    fallas++; console.log(`  ✗ error: ${e?.stack ?? e}`);
  } finally {
    if (pool) await pool.end().catch(() => null);
    if (X) await X.cerrar();
  }
  // 7. La carrera con quien confirma el pago (revisión de 9w-12m1): datos GUARDADOS (prepararGuardado; cerrar() deshace lo confirmado) y dos conexiones de
  // verdad. Quien confirma (retenerTramo › pending → held) no toma el candado del tramo: solo la fila del cobro (for update of c) ordena los dos.
  let XG = null, C2 = null, C3 = null;
  try {
    console.log('\n7. La carrera con quien confirma el pago (dos conexiones, datos guardados)');
    XG = await prepararGuardado();
    const { Client } = require(require('path').join(ENT.RAIZ, 'apps/web/node_modules/pg'));
    C2 = new Client({ connectionString: ENT.DBURL }); await C2.connect();
    C3 = new Client({ connectionString: ENT.DBURL }); await C3.connect();
    const KG = await montarMandao(XG);
    await XG.suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    const dirG = await KG.casa(XG.pide);
    const cobroG = async (leg) => XG.v1(`select c.id::text, c.status, c.pi, c.failure_code as fc from leg_charges c where c.leg_id = $1::bigint and c.kind = 'leg' order by c.id desc limit 1`, [leg]);
    const estadoG = async (leg) => (await XG.v1(`select status from delivery_legs where id = $1::bigint`, [leg])).status;
    let nG = 0;
    const vueltaG = async (nombre, drv) => {
      const c = await KG.contacto(XG.pide, nombre);
      let n = 0;
      KG.H.alRetener = async (o) => (o.meta.kind === 'leg' && ++n === 2 ? { ok: true, estado: 'accion', pi: `pi_3ds_${o.idem}` } : null);
      let r;
      try { ({ r } = await KG.pedir(XG.pide, KG.base(XG.pide, c, dirG, { vuelta: true }))); } finally { KG.H.alRetener = null; }
      if (!r.ok) throw new Error(`pedir: ${r.msg.es}`);
      const [ida, dos] = await KG.legs(r.numero);
      await XG.D.buscarRepartidor(ida.id);
      const a = await XG.asignar(ida.id, drv);
      if (!a.ok) throw new Error(`asignar: ${a.msg?.es}`);
      const cv = await cobroG(dos.id);
      await XG.suelta(`insert into payment_actions (pi, base_idem, idem, user_id, city_id, kind, amount_cents, expires_at)
        select c.pi, 'tramo-' || c.id, 'tramo-' || c.id || '-g' || $2, $3::uuid, 'hzl', 'en_sesion', c.amount_cents, now() - interval '5 minutes' from leg_charges c where c.id = $1::bigint`, [cv.id, String(++nG), XG.pide]);
      await XG.publicar();
      return { numero: r.numero, ida: ida.id, dos: dos.id, cv };
    };
    const espera = async (pid) => { for (let i = 0; i < 50; i++) {
      if ((await C3.query(`select 1 from pg_stat_activity where pid = $1 and wait_event_type = 'Lock'`, [pid])).rowCount) return true;
      await new Promise((r) => setTimeout(r, 100)); } return false; };
    const CONFIRMA = `update leg_charges set status = 'held', failure_code = null where id = $1::bigint and status = 'pending'`;   // lo que hace retenerTramo al volver de la hoja

    // (a) Quien confirma tiene la fila (Stripe ya dijo que sí): el barrido espera; al confirmar, la vuelta ya no está pendiente y no se cancela nada.
    const a = await vueltaG('Ana Carrera', XG.otroRep);
    const { pa, esperoA } = await confirmaConLaFila(C2, a.cv.id, CONFIRMA, async () => {
      const pa = KG.M.verificacionVencida(a.cv.id);
      return { pa, esperoA: await espera(XG.C.processID) };
    });
    const ra = await pa;
    const qa = await cobroG(a.dos);
    ok(esperoA && ra === 'nada' && await estadoG(a.dos) === 'scheduled' && qa.status === 'held' && await estadoG(a.ida) === 'accepted',
      `confirmada con la fila tomada: el barrido esperó (${esperoA}) y, al soltarla, no canceló nada (${ra}; la vuelta ${await estadoG(a.dos)} con su retención ${qa.status}) — antes la cancelaba con el pago retenido y avisaba «sin cargo»`);

    // (b) El barrido tiene la fila: quien confirma espera hasta su commit; su retención cae sobre la vuelta ya cancelada y se suelta en el acto.
    const b = await vueltaG('Bea Espera', XG.indep);   // otro repartidor: uno lleva un viaje a la vez
    const qOrig = XG.C.query, txM = XG.B.tx;
    let confP = null, confR = null, esperoB = false, una = 0;
    XG.C.query = function (q, ...r) {
      const res = qOrig.call(this, q, ...r);
      if (!confP && typeof q === 'string' && /for update of c/.test(q)) confP = res.then(() => C2.query(CONFIRMA, [b.cv.id]));
      return res;
    };
    // El commit de la transacción de verdad: aquí, publicar() justo al salir de la del barrido (y entonces la confirmación que esperaba sigue).
    XG.B.tx = async (f) => { const r = await txM(f); if (!una++) { esperoB = await espera(C2.processID); await XG.publicar(); if (confP) confR = await confP; } return r; };
    let rb;
    try { rb = await KG.M.verificacionVencida(b.cv.id); } finally { XG.C.query = qOrig; XG.B.tx = txM; }
    const qb = await cobroG(b.dos);
    ok(esperoB && confR?.rowCount === 1 && rb === 'vuelta_cancelada' && await estadoG(b.dos) === 'cancelled' && qb.status === 'released' && KG.PAGOS.some((p) => p.que === 'soltar' && p.pi === b.cv.pi),
      `el barrido con la fila: quien confirma esperó a su commit (${esperoB}) y lo que retuvo sobre la vuelta cancelada se soltó (${rb}, ${qb.status})`);
    ok(!(await XG.v1(`select count(*)::int as n from leg_charges where leg_id = $1::bigint and status in ('held', 'pending')`, [b.dos])).n && await estadoG(b.ida) === 'accepted',
      'nada queda retenido de la vuelta cancelada y la ida sigue');
  } catch (e) {
    fallas++; console.log(`  ✗ error (7): ${e?.stack ?? e}`);
  } finally {
    if (C2) { await C2.query('rollback').catch(() => null); await C2.end().catch(() => null); }
    if (C3) await C3.end().catch(() => null);
    if (XG) { try { const r = await XG.cerrar(); ok(true, 'la base quedó como estaba (lo confirmado, deshecho y comparado con la foto)'); } catch (e) { fallas++; console.log(`  ✗ ${e.message}`); } }
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${fallas} fallas · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
