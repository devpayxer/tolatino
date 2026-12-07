// 6 dic (9w-12n1) · Dos líneas de LAUNCH «→ 9w-12», de punta a punta contra la base de pruebas con los archivos REALES (apps/web/lib/revision-pasarela.ts,
// consulta-pasarela.ts y el simulador de pagos/pasarela.ts, repartidor-dinero.ts, dinero-alertas.ts, mandao-cliente.ts, mandao-barrido.ts y la función
// despacho_programados de 0302), en UNA transacción que se deshace al final. Stripe es el simulador (sim_transfers, sim_transfer_reversals).
//   A. «Restos de "Resolver a mano"» (9w-12j2) · El pago a un repartidor cuya transferencia Stripe tiene VARIAS veces: «Revertir lo que sobra». El servidor
//      vuelve a preguntar a Stripe y decide: vale la primera con el monto del pago (el pago sigue con ella hasta su payout) y cada una de las demás se
//      revierte entera, con su intención propia (driver_payout_extra_reversals). Nada se marca revertido sin el trr_ de Stripe; dos veces no revierte dos
//      veces; sin respuesta sigue en camino y el barrido la termina con la MISMA llave; pasada la llave se le pregunta a Stripe; un «no» queda fallido con
//      su alerta; sin una del monto del pago, o si Stripe ya no dice «varios», no se toca nada; su propia persona y otra ciudad, no. El libro no cambia.
//   B. «El despacho puede arrancar una ida programada con la verificación de su vuelta pendiente» (9w-12m1) · Mientras el banco verifica el pago de la
//      vuelta, despacho_programados no abre la ida; confirmada, sale; vencida, el barrido cancela solo la vuelta (sin cargo, con su aviso) y la ida sigue sola.
// Uso: DATABASE_URL=… node pruebas/e2e/din9w12n1.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path');
const { preparar, prepararGuardado } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const M = require('../lib/repartidor-dinero.cjs');
if (process.env.STRIPE_SECRET_KEY) { console.error('✗ esta prueba corre contra el simulador: quita STRIPE_SECRET_KEY'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();
const SIMS = ['TOLATINO_SIM_PAGO_REPARTIDOR', 'TOLATINO_SIM_DEVOLVER', 'TOLATINO_SIM_CONSULTA'];

(async () => {
  let X = null;
  try {
    for (const k of SIMS) delete process.env[k];
    X = await preparar();
    const { v1, suelta, atrasar, falla } = X;
    const B = X.B;

    // ════════════════════ A ════════════════════
    console.log('\nA. El pago a un repartidor con varias transferencias en Stripe: «Revertir lo que sobra»');
    const { RD, P, alertas, cobros, K } = M.montar(B);
    const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`,
      [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.after ?? null), a.reason ?? null]);
    // La regla «sin respuesta» REAL de lib/cobro-fuera.ts.
    const sr = /export const SIN_RESPUESTA = new Set\(\[([^\]]*)\]\)/.exec(fs.readFileSync(path.join(ENT.RAIZ, 'apps/web/lib/cobro-fuera.ts'), 'utf8'));
    const CF = { SIN_RESPUESTA: new Set([...sr[1].matchAll(/"([^"]+)"/g)].map((m) => m[1])) };
    const RV = cargar('apps/web/lib/revision-pasarela.ts', { './db': B, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './cobro-fuera': CF, './dinero-alertas': alertas,
      './admin': { auditar }, './consulta-pasarela': K, './su-persona': cargar('apps/web/lib/su-persona.ts'), './repartidor-dinero': RD });
    await M.encender(v1);
    const ADM = (await v1(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id limit 1`)).id;
    const SA = { id: ADM, role: 'admin', cities: [], puede: () => true };
    const EQ = { origen: 'equipo', staff: ADM };
    const cli = await M.cliente(v1, 'Cliente N1');
    const base = (Date.now() % 1_000_000_000) * 1000 + 9100;
    let nLeg = 0;
    const ganar = async (drv, metros) => {
      const leg = base + (nLeg++), q = await M.cotizacion(v1, metros);
      await M.tramo((t) => suelta(t), v1, { id: leg, cliente: cli, estado: 'accepted', drv });
      const r = await RD.retenerTramo({ tramo: leg, clase: 'leg', quien: cli, pm: M.PM, llave: `n1-${leg}`, cotizacion: q.id });
      if (!r.ok) throw new Error(`no se retuvo el tramo ${leg}: ${JSON.stringify(r)}`);
      const c = await RD.cobrarTramo(r.cobro, drv);
      if (!c.ok) throw new Error(`no se cobró el tramo ${leg}: ${JSON.stringify(c)}`);
      await M.estadoTramo((t) => suelta(t), v1, leg, 'delivered', drv);
      await RD.asentarEntrega(leg);
    };
    const N = ['Gil', 'Hugo', 'Ivan', 'Juan', 'Kike', 'Lalo', 'Memo'];
    const D = {};
    for (const n of N) D[n] = await M.repartidor(v1, RD, `${n} N1`);
    for (const [i, n] of N.entries()) await ganar(D[n], 1800 + i * 300);
    // 7 dic · La semana que paga el barrido (RD.semanaAPagar): con la semana en curso, el barrido de los lunes pagaba otra vez (guardián semanaDePagoEnPruebas).
    const semana = (await RD.semanaAPagar()).semana;
    await RD.pagarSemana({ semana, forzar: true });
    const pago = {};
    for (const n of N) pago[n] = await v1(`select p.id::text, p.amount_cents as m, p.stripe_account_id as acct from driver_payouts p where p.user_id = $1::uuid and p.kind = 'weekly' and p.week = $2`, [D[n], semana]);
    ok(N.every((n) => pago[n]?.m > 0), `un pago del lunes por repartidor (${N.map((n) => pago[n]?.m).join(', ')} ¢)`);
    // La transferencia salió más de una vez (la llave volvió a valer y Stripe tardó en enseñar la primera): cada una con el dato del pago. La primera, un día antes.
    const meta = (n) => ({ driver_payout: pago[n].id, driver_user: D[n], tl_intencion: `driver_payouts:${pago[n].id}` });
    const transferir = async (n, idem, centavos = pago[n].m, horas = 0) => {
      const t = await P.transferir({ centavos, destino: pago[n].acct, grupo: `drvpago-${pago[n].id}`, idem, meta: meta(n) });
      if (!t.ok) throw new Error(`transferir ${n}: ${JSON.stringify(t)}`);
      if (horas) await atrasar(`update sim_transfers set created_at = now() - make_interval(hours => $2::int) where id = $1`, [t.id, horas]);
      // 9w-12p2 (LAUNCH «din9w12n1 atrasa el pago 26 h sin atrasar su created_at») · El pago nació ANTES que su transferencia: si no, la base (0305) toma la
      // hora de Stripe por imposible (anterior al pago) y la deja en null, y la prueba no comprobaba nada de ella.
      if (horas) await atrasar(`update driver_payouts set created_at = least(created_at, now() - make_interval(hours => $2::int + 1)) where id = $1::bigint`, [pago[n].id, horas]);
      return t.id;
    };
    const atascar = (n) => atrasar(`update driver_payouts set sent_at = now() - interval '25 hours', gateway_ref = 'driver_payouts:' || id, attempts = 1, failure_code = 'red' where id = $1`, [pago[n].id]);
    const dp = (n) => v1(`select status, transfer_id as tr, payout_id as po from driver_payouts where id = $1`, [pago[n].id]);
    const revs = (n) => suelta(`select v.id::text, v.status as st, v.transfer_id as tr, v.kept_transfer_id as vale, v.amount_cents as monto, v.stripe_reversal_id as trr, v.attempts as n,
      v.gateway_ref as gref, v.idem_key as idem, v.staff_id::text as staff, v.note, v.city_id as ciudad from driver_payout_extra_reversals v where v.payout_id = $1 order by v.id`, [pago[n].id]).then((r) => r.rows);
    const revertido = async (tr) => (await v1(`select reversed_cents as r from sim_transfers where id = $1`, [tr])).r;
    const simRevs = async (tr) => (await v1(`select count(*)::int as n from sim_transfer_reversals where transfer_id = $1`, [tr])).n;
    const alerta = async (kind, sujeto) => (await v1(`select a.id::text, a.detail as d, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult
      from money_alerts a where a.kind = $1 and a.subject_id = $2`, [kind, sujeto])) ?? null;
    const libro = async (u) => (await v1(`select count(*)::int as n, coalesce(sum(amount_cents), 0)::bigint::text as s from driver_ledger where user_id = $1::uuid`, [u]));

    console.log('A1 · Dos transferencias para el pago de Gil');
    const g1 = await transferir('Gil', `drvpay-${pago.Gil.id}`, pago.Gil.m, 26), g2 = await transferir('Gil', `drvpay-${pago.Gil.id}-r1`);
    await atascar('Gil');
    const libroAntes = await libro(D.Gil);
    const r0 = await RD.resolverPago(pago.Gil.id, EQ);
    const al0 = await alerta('gateway_review', `driver_payouts:${pago.Gil.id}`);
    ok(r0.resultado === 'varios' && (await dp('Gil')).status === 'created' && !(await dp('Gil')).tr, `la consulta dice «varios» y el pago se queda creado sin transferencia (${r0.resultado}, ${r0.quedo})`);
    ok(!!al0 && /Revertir lo que sobra/.test(al0.d.es) && /Reverse the extra/.test(al0.d.en), `la alerta gateway_review dice qué hacer, ES/EN: «${(al0?.d.es ?? '').slice(0, 90)}…»`);
    const lista = await RV.pagosConVarios(SA);
    const fila = lista.pagos.find((x) => x.pago === pago.Gil.id);
    ok(!!fila && fila.n === 2 && fila.hallados.length === 2 && !fila.suya && fila.monto === pago.Gil.m, `Pagos y costos lo enseña (${fila?.n} transferencias, ${fila?.hallados.map((h) => h.id).join(', ')})`);
    ok(!(await RV.pagosConVarios({ ...SA, cities: ['abe'] })).pagos.some((x) => x.pago === pago.Gil.id), 'a un rol de otra ciudad no le sale');
    ok((await RV.pagosConVarios({ ...SA, id: D.Gil })).pagos.find((x) => x.pago === pago.Gil.id)?.suya === true, 'a su propia persona le sale como suya (la pantalla no ofrece el botón)');

    console.log('A2 · Lo que el servidor no deja');
    const corta = await RV.revertirVarios(SA, pago.Gil.id, 'no');
    ok(!corta.ok && /nota/.test(corta.msg), `sin nota, nada («${corta.msg}»)`);
    const suya = await RV.revertirVarios({ ...SA, id: D.Gil }, pago.Gil.id, 'Lo reviso yo mismo.');
    ok(!suya.ok && /tu cuenta/.test(suya.msg), `sobre su propia persona, no («${suya.msg.slice(0, 60)}…»)`);
    const otra = await RV.revertirVarios({ ...SA, cities: ['abe'] }, pago.Gil.id, 'Lo reviso desde otra ciudad.');
    ok(!otra.ok && /no es de tus ciudades/.test(otra.msg), `de otra ciudad, no («${otra.msg}»)`);
    const raro = await RV.revertirVarios(SA, "1 or 1=1", 'Prueba de entrada rara.');
    ok(!raro.ok, 'un id raro, no');
    ok(!(await revs('Gil')).length && (await dp('Gil')).status === 'created' && !(await dp('Gil')).tr && (await revertido(g2)) === 0, 'y nada cambió: ni el pago, ni reversiones, ni Stripe');

    console.log('A3 · «Revertir lo que sobra»');
    const nC = (await v1(`select count(*)::int as n from gateway_checks where subject_kind = 'driver_payouts' and subject_id = $1 and staff_id = $2::uuid`, [pago.Gil.id, ADM])).n;
    const r1 = await RV.revertirVarios(SA, pago.Gil.id, 'La transferencia salió dos veces; reviso la alerta.');
    const d1 = await dp('Gil'), v1s = await revs('Gil');
    ok(r1.ok && /sigue con/.test(r1.msg) && /1 hecha/.test(r1.msg), `listo: «${r1.msg.slice(0, 120)}…»`);
    ok((await v1(`select count(*)::int as n from gateway_checks where subject_kind = 'driver_payouts' and subject_id = $1 and staff_id = $2::uuid`, [pago.Gil.id, ADM])).n === nC + 1, 'el servidor volvió a preguntar a Stripe (consulta anotada con quien la pidió)');
    ok(d1.status === 'created' && d1.tr === g1, `el pago queda con la PRIMERA del monto del pago (${d1.tr})`);
    ok(v1s.length === 1 && v1s[0].tr === g2 && v1s[0].vale === g1 && v1s[0].st === 'done' && v1s[0].trr === `trr_sim_drvrevx-${v1s[0].id}` && v1s[0].monto === pago.Gil.m
      && v1s[0].idem === `drvrevx-${v1s[0].id}` && v1s[0].gref === `driver_payout_extra_reversals:${v1s[0].id}` && v1s[0].staff === ADM && v1s[0].ciudad === 'hzl',
      `una reversión por la que sobra, hecha con el trr_ de Stripe, su llave y su dato (${v1s[0]?.tr} → ${v1s[0]?.trr})`);
    ok((await revertido(g2)) === pago.Gil.m && (await revertido(g1)) === 0 && (await simRevs(g2)) === 1, 'en Stripe: la que sobra revertida entera y la que vale intacta');
    // Revisión de Sonnet (6 dic): la conciliación la cuenta el día en que Stripe la creó (no el de la decisión).
    const cre = await suelta(`select (v.stripe_created_at = date_trunc('second', t.created_at)) as igual, v.stripe_created_at is not null as hay from driver_payout_extra_reversals v
      join sim_transfers t on t.id = v.transfer_id where v.transfer_id = $1`, [g2]).then((r) => r.rows[0]);
    ok(cre?.hay && cre.igual, 'guarda cuándo creó Stripe la transferencia de más (lo que dijo la consulta)');
    // 9w-12p2 · Y el pago, la hora en que Stripe creó la que vale (la de hace 26 h), no la del servidor: comprobada, nunca null.
    const hv = await v1(`select p.stripe_transferred_at is not null as hay, p.stripe_transferred_at = date_trunc('second', t.created_at) as igual,
        p.stripe_transferred_at < now() - interval '25 hours' as vieja from driver_payouts p join sim_transfers t on t.id = p.transfer_id where p.id = $1`, [pago.Gil.id]);
    ok(hv?.hay === true && hv.igual === true && hv.vieja === true, `el pago guarda la hora de Stripe de la transferencia que vale (${JSON.stringify(hv)})`);
    const au = await v1(`select reason, after from audit_entries where action = 'repartidor.pago.revertir_varios' and target_id = $1`, [pago.Gil.id]);
    ok(!!au && /dos veces/.test(au.reason) && au.after.vale.startsWith(g1) && au.after.revertir.length === 1, 'en la auditoría: quién, su nota, cuál vale y qué se revierte');
    ok(!!(await v1(`select 1 as x from audit_entries where action = 'repartidor.pago.sobra_revertida' and target_id = $1`, [pago.Gil.id])), 'y el cierre de la reversión');
    ok((await alerta('gateway_review', `driver_payouts:${pago.Gil.id}`)).ult === 'resuelta', 'la alerta gateway_review queda resuelta con la nota');
    ok(!(await RV.pagosConVarios(SA)).pagos.some((x) => x.pago === pago.Gil.id), 'y ya no sale en Pagos y costos');
    const otraVez = await RV.revertirVarios(SA, pago.Gil.id, 'Lo pulso otra vez por si acaso.');
    ok(!otraVez.ok && (await revs('Gil')).length === 1 && (await simRevs(g2)) === 1 && (await revertido(g2)) === pago.Gil.m, `pulsar otra vez no revierte otra vez («${otraVez.msg.slice(0, 60)}…»)`);
    const l1 = await libro(D.Gil);
    ok(l1.n === libroAntes.n && l1.s === libroAntes.s, `el libro del repartidor no cambia (${l1.n} asientos, ${l1.s} ¢)`);
    // El pago sigue su camino: con la transferencia que vale, la consulta busca su payout; no llegó → otra llave y sale.
    const r2 = await RD.resolverPago(pago.Gil.id, EQ);
    await RD.ejecutarPago(pago.Gil.id);
    const d2 = await dp('Gil');
    ok(r2.quedo === 'otra_llave' && d2.status === 'in_transit' && !!d2.po && d2.tr === g1, `el pago sigue hasta su payout con la que vale (${r2.quedo}, ${d2.status}, ${d2.po})`);
    ok((await v1(`select count(*)::int as n from sim_transfers where destination = $1`, [pago.Gil.acct])).n === 2 && (await v1(`select count(*)::int as n from sim_payouts where destination = $1`, [pago.Gil.acct])).n === 1,
      'sin otra transferencia y con un solo payout');

    console.log('A4 · Tres transferencias; Stripe no contesta las reversiones');
    const h1 = await transferir('Hugo', `drvpay-${pago.Hugo.id}`, pago.Hugo.m, 30), h2 = await transferir('Hugo', `drvpay-${pago.Hugo.id}-r1`, pago.Hugo.m, 5), h3 = await transferir('Hugo', `drvpay-${pago.Hugo.id}-r2`);
    await atascar('Hugo');
    process.env.TOLATINO_SIM_DEVOLVER = 'caida';
    let r4;
    try { r4 = await RV.revertirVarios(SA, pago.Hugo.id, 'Salió tres veces la transferencia.'); } finally { delete process.env.TOLATINO_SIM_DEVOLVER; }
    let v4 = await revs('Hugo');
    ok(r4.ok && /2 en camino/.test(r4.msg) && (await dp('Hugo')).tr === h1, `decidido; las 2 reversiones quedan en camino («${r4.msg.slice(0, 110)}…»)`);
    ok(v4.length === 2 && v4.every((x) => x.st === 'pending' && x.n === 1 && !x.trr && x.gref) && (await revertido(h2)) === 0 && (await revertido(h3)) === 0,
      'sin respuesta no es «revertida»: pendientes, con su intento y su dato anotado ANTES de ir a Stripe; Stripe sin tocar');
    ok((await RV.barrerReversionesVarios()) === 0 && (await revs('Hugo')).every((x) => x.st === 'pending'), 'el barrido no las toma en sus primeros 2 minutos');
    await atrasar(`update driver_payout_extra_reversals set created_at = now() - interval '3 minutes' where payout_id = $1`, [pago.Hugo.id]);
    const vista = await RV.pagosConVarios(SA);
    ok(v4.every((x) => vista.reversiones.some((y) => y.id === x.id && y.st === 'pending')), 'Pagos y costos enseña las que siguen en camino');
    const nb = await RV.barrerReversionesVarios();
    v4 = await revs('Hugo');
    ok(nb === 2 && v4.every((x) => x.st === 'done' && x.trr === `trr_sim_drvrevx-${x.id}`) && (await revertido(h2)) === pago.Hugo.m && (await revertido(h3)) === pago.Hugo.m && (await simRevs(h2)) === 1 && (await simRevs(h3)) === 1,
      'Stripe contesta: el barrido las termina con la MISMA llave, una reversión por transferencia');
    ok((await RV.barrerReversionesVarios()) === 0 && (await simRevs(h2)) === 1, 'otra vuelta del barrido no hace nada');

    console.log('A5 · Stripe dice que no');
    const j1 = await transferir('Juan', `drvpay-${pago.Juan.id}`, pago.Juan.m, 26), j2 = await transferir('Juan', `drvpay-${pago.Juan.id}-r1`);
    await atascar('Juan');
    await atrasar(`update sim_transfers set reversed_cents = amount_cents where id = $1`, [j2]);   // ya no queda nada que revertir en esa transferencia
    const r5 = await RV.revertirVarios(SA, pago.Juan.id, 'Salió dos veces; reviso con Stripe.');
    const v5 = await revs('Juan');
    ok(r5.ok && /1 que Stripe rechazó/.test(r5.msg) && v5.length === 1 && v5[0].st === 'failed' && !v5[0].trr, `queda fallida, nunca «revertida» (${v5[0]?.st}; «${r5.msg.slice(0, 80)}…»)`);
    const al5 = await alerta('transfer_reversal_stuck', `driver_payout_extra_reversals:${v5[0]?.id}`);
    ok(!!al5 && /Stripe dijo que no/.test(al5.d.es) && /Stripe said no/.test(al5.d.en), 'con su alerta al equipo, ES/EN');
    ok((await RV.pagosConVarios(SA)).reversiones.some((y) => y.id === v5[0]?.id && y.st === 'failed'), 'Pagos y costos la enseña como «no salió»');
    ok((await dp('Juan')).tr === j1, 'el pago sigue con la que vale');

    console.log('A6 · Pasada la llave: se le pregunta a Stripe');
    const k1 = await transferir('Kike', `drvpay-${pago.Kike.id}`, pago.Kike.m, 26), k2 = await transferir('Kike', `drvpay-${pago.Kike.id}-r1`);
    await atascar('Kike');
    process.env.TOLATINO_SIM_DEVOLVER = 'caida';
    try { await RV.revertirVarios(SA, pago.Kike.id, 'Salió dos veces; la reviso.'); } finally { delete process.env.TOLATINO_SIM_DEVOLVER; }
    const [k] = await revs('Kike');
    // Stripe sí la hizo y la respuesta se perdió; un día después.
    const hecha = await P.revertirTransferencia(k2, pago.Kike.m, k.idem, { tl_intencion: k.gref });
    await atrasar(`update driver_payout_extra_reversals set sent_at = now() - interval '25 hours', created_at = now() - interval '25 hours' where id = $1`, [k.id]);
    const nk = await RV.barrerReversionesVarios();
    const [kq] = await revs('Kike');
    ok(hecha.ok && nk === 1 && kq.st === 'done' && kq.trr === hecha.id && (await simRevs(k2)) === 1 && kq.n === 1, `no se manda otra vez con la llave vieja: Stripe dice que salió y se cierra con su trr_ (${kq.trr})`);
    ok(!!(await v1(`select 1 as x from gateway_checks where subject_kind = 'driver_payout_extra_reversals' and subject_id = $1 and result = 'hecho'`, [k.id])), 'la consulta quedó anotada (gateway_checks)');
    ok(!!(await v1(`select 1 as x from audit_entries where action = 'repartidor.pago.sobra_revertida' and target_id = $1 and after->>'origen' = 'consulta a la pasarela'`, [pago.Kike.id])), 'y su cierre en la auditoría, por la consulta');
    ok((await dp('Kike')).tr === k1, 'el pago, con la que vale');

    console.log('A7 · Lo que no se toca');
    await transferir('Lalo', `drvpay-${pago.Lalo.id}`, pago.Lalo.m + 100, 26); await transferir('Lalo', `drvpay-${pago.Lalo.id}-r1`, pago.Lalo.m + 200);
    await atascar('Lalo');
    const r7 = await RV.revertirVarios(SA, pago.Lalo.id, 'Salieron dos con otro monto.');
    ok(!r7.ok && /Ninguna tiene el monto/.test(r7.msg) && !(await revs('Lalo')).length && !(await dp('Lalo')).tr, `ninguna con el monto del pago: no se toca («${r7.msg.slice(0, 70)}…»)`);
    await transferir('Memo', `drvpay-${pago.Memo.id}`, pago.Memo.m, 26);
    await atascar('Memo');
    const r8 = await RV.revertirVarios(SA, pago.Memo.id, 'Creo que salió dos veces.');
    ok(!r8.ok && /no hay varias/.test(r8.msg) && !(await revs('Memo')).length && !(await dp('Memo')).tr, `Stripe ya no dice «varios»: no se toca («${r8.msg.slice(0, 70)}…»)`);
    process.env.TOLATINO_SIM_CONSULTA = 'caida';
    let r9;
    try { r9 = await RV.revertirVarios(SA, pago.Lalo.id, 'Stripe caído, lo intento.'); } finally { delete process.env.TOLATINO_SIM_CONSULTA; }
    ok(!r9.ok && /no contestó/.test(r9.msg), 'Stripe no contesta la consulta: no se cambia nada');
    const fresco = await RV.revertirVarios(SA, pago.Ivan.id, 'Todavía con su llave.');
    ok(!fresco.ok && /con su llave/.test(fresco.msg), `un pago que todavía se manda con su llave, no («${fresco.msg}»)`);

    console.log('A8 · La base lo impone');
    const [g] = await revs('Gil');
    ok(/nada se borra/.test(await falla(`delete from driver_payout_extra_reversals where id = $1`, [g.id]) ?? ''), 'no se borra');
    ok(/solo cambian/.test(await falla(`update driver_payout_extra_reversals set amount_cents = amount_cents + 1 where id = $1`, [g.id]) ?? ''), 'el monto no cambia');
    ok(/de done no se pasa/.test(await falla(`update driver_payout_extra_reversals set status = 'failed' where id = $1`, [g.id]) ?? ''), 'hecha no vuelve atrás');
    ok(/una vez/.test(await falla(`update driver_payout_extra_reversals set stripe_reversal_id = 'trr_otro123' where id = $1`, [g.id]) ?? ''), 'el trr_ se escribe una vez');
    ok(/unique|duplicate|único|duplicada/i.test(await falla(`insert into driver_payout_extra_reversals (payout_id, city_id, kept_transfer_id, transfer_id, amount_cents, idem_key, staff_id, note)
      values ($1, 'hzl', $2, $3, 100, 'drvrevx-0', $4::uuid, 'otra vez la misma')`, [pago.Hugo.id, h1, h2, ADM]) ?? ''), 'la misma transferencia no se revierte dos veces');
    ok(/solo lo que sobra/.test(await falla(`insert into driver_payout_extra_reversals (payout_id, city_id, kept_transfer_id, transfer_id, amount_cents, idem_key, staff_id, note)
      values ($1, 'hzl', 'tr_cualquiera1', 'tr_cualquiera2', 100, 'drvrevx-0', $2::uuid, 'sin decisión')`, [pago.Lalo.id, ADM]) ?? ''), 'sin la decisión (el pago con la que vale), no nace');
    // Una en camino (Stripe no contestó) no se marca hecha a mano sin el trr_ de Stripe.
    const m2 = await transferir('Memo', `drvpay-${pago.Memo.id}-r1`);
    process.env.TOLATINO_SIM_DEVOLVER = 'caida';
    try { await RV.revertirVarios(SA, pago.Memo.id, 'Ahora sí salió dos veces.'); } finally { delete process.env.TOLATINO_SIM_DEVOLVER; }
    const [mp] = await revs('Memo');
    ok(mp?.st === 'pending' && mp.tr === m2, 'otra en camino (Stripe no contestó)');
    ok(/driver_payout_extra_reversals_hecha/.test(await falla(`update driver_payout_extra_reversals set status = 'done' where id = $1`, [mp.id]) ?? ''), 'sin el trr_ de Stripe no se marca hecha (restricción de la base)');
    const fp = await falla(`update driver_payout_extra_reversals set status = 'done' where id = (select id from driver_payout_extra_reversals where status = 'failed' limit 1)`);
    ok(/de failed no se pasa/.test(fp ?? ''), 'una fallida no se marca hecha');

    // ════════════════════ B ════════════════════
    console.log('\nB. La ida programada espera a la verificación de su vuelta');
    const Km = await montarMandao(X);
    await suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    const { H, AVISOS, contacto, pedir, legs } = Km;
    const pide = X.pide;
    const dir = await Km.casa(pide);
    const programados = async () => (await suelta(`select leg_id::text as l from despacho_programados()`)).rows.map((x) => x.l);
    const enUnDia = async (dias, hora) => {
      const v = await v1(`select ((current_date + $1::int) + $2::time) at time zone ci.timezone as d from cities ci where ci.id = 'hzl'`, [dias, hora]);
      return { desde: new Date(v.d).toISOString(), hasta: new Date(new Date(v.d).getTime() + 3600_000).toISOString() };
    };
    const yaToca = (numero) => atrasar(`update shipments s set window_start = now() + interval '5 minutes', window_end = now() + interval '65 minutes' from operations o where o.id = s.operation_id and o.number = $1`, [numero]);
    const estado = async (leg) => (await v1(`select status from delivery_legs where id = $1::bigint`, [leg])).status;
    const cobro = async (leg) => (await v1(`select c.id::text, c.status, c.pi, c.amount_cents as monto from leg_charges c where c.leg_id = $1::bigint and c.kind = 'leg' order by c.id desc limit 1`, [leg]));
    let nV = 0;
    const verificacion = async (cobroId, minutos) => {
      const c = await v1(`select pi, amount_cents as monto from leg_charges where id = $1::bigint`, [cobroId]);
      await suelta(`insert into payment_actions (pi, base_idem, idem, user_id, city_id, kind, amount_cents, expires_at)
        values ($1, $2, $3, $4::uuid, 'hzl', 'en_sesion', $5, now() + ($6 || ' minutes')::interval)
        on conflict (pi) do update set expires_at = excluded.expires_at`, [c.pi, `tramo-${cobroId}`, `tramo-${cobroId}-n${++nV}`, pide, c.monto, String(minutos)]);
    };
    // Un Mandao programado con vuelta: la ida se retiene y el banco pide verificar la VUELTA.
    let hora = 13;
    const programadoConVuelta = async (nombre) => {
      const c = await contacto(pide, nombre);
      let n = 0;
      H.alRetener = async (o) => (o.meta.kind === 'leg' && ++n === 2 ? { ok: true, estado: 'accion', pi: `pi_3ds_${o.idem}` } : null);
      let r;
      try { ({ r } = await pedir(pide, Km.base(pide, c, dir, { vuelta: true, cuando: 'later', ventana: await enUnDia(2, `${hora++}:00`) }))); } finally { H.alRetener = null; }
      if (!r.ok) throw new Error(`pedir: ${r.msg.es}`);
      const [ida, dos] = await legs(r.numero);
      const cv = await cobro(dos.id);
      await verificacion(cv.id, 10);
      await yaToca(r.numero);
      return { numero: r.numero, ida: ida.id, dos: dos.id, cv };
    };
    const a = await programadoConVuelta('Ana Programada');
    ok(await estado(a.ida) === 'scheduled' && await estado(a.dos) === 'scheduled' && (await cobro(a.ida)).status === 'held' && a.cv.status === 'pending' && !!a.cv.pi,
      'la ida programada y retenida; la vuelta espera a que el banco la verifique; llegó la ventana de la ida');
    ok(!(await programados()).includes(a.ida) && await estado(a.ida) === 'scheduled', 'el despacho NO abre la ida mientras la verificación de la vuelta vive (antes salía a buscar)');
    await suelta(`update leg_charges set status = 'held', failure_code = null where id = $1::bigint and status = 'pending'`, [a.cv.id]);   // lo que hace retenerTramo al volver de la hoja
    ok((await programados()).includes(a.ida) && ['searching', 'offered'].includes(await estado(a.ida)) && await estado(a.dos) === 'scheduled', 'confirmada: la ida sale en la siguiente vuelta del despacho y la vuelta sigue programada');

    const b = await programadoConVuelta('Beto Vence');
    await verificacion(b.cv.id, -1);
    ok(!(await programados()).includes(b.ida), 'vencida hace menos de 2 minutos (el barrido todavía no la cierra): la ida sigue esperando');
    await verificacion(b.cv.id, -5);
    const nAv = AVISOS.length;
    await Km.MB.barrerMandao();
    const avB = AVISOS.slice(nAv).filter((x) => x[1] === 'mandao_vuelta_sin_pago');
    const qv = await cobro(b.dos), qi = await cobro(b.ida);
    ok(await estado(b.dos) === 'cancelled' && ['failed', 'released'].includes(qv.status) && await estado(b.ida) === 'scheduled' && qi.status === 'held',
      `vencida: el barrido cancela solo la vuelta, sin cargo (${await estado(b.dos)}, ${qv.status}); la ida sigue programada con su dinero (${await estado(b.ida)}, ${qi.status}) — antes se cancelaba el Mandao entero`);
    ok(avB.length === 1 && avB[0][0] === pide && avB[0][2].numero === b.numero, 'quien pidió recibe «la vuelta se canceló», una vez');
    ok((await programados()).includes(b.ida) && ['searching', 'offered'].includes(await estado(b.ida)), 'y la ida sale sola');
    ok(!AVISOS.slice(nAv).some((x) => x[1] === 'mandao_cancelado' && x[2]?.numero === b.numero), 'sin el aviso de «Mandao cancelado»');
    // Control: sin vuelta pendiente, la ida programada sale como siempre.
    const c0 = await contacto(pide, 'Ceci Sin Vuelta');
    const { r: rc } = await pedir(pide, Km.base(pide, c0, dir, { cuando: 'later', ventana: await enUnDia(2, `${hora++}:00`) }));
    if (!rc.ok) throw new Error(`pedir C: ${rc.msg.es}`);
    await yaToca(rc.numero);
    const [ic] = await legs(rc.numero);
    ok((await programados()).includes(ic.id), 'control: un Mandao programado sin vuelta sale como siempre');
  } catch (e) {
    fallas++;
    console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`);
  } finally {
    for (const k of SIMS) delete process.env[k];
    if (X) await X.cerrar().catch(() => {});
  }
  if (!process.env.DIN9W12N1_SIN_PANTALLAS) {
    try { await parteC(); } catch (e) { fallas++; console.log(`  ✗ la parte C se cayó: ${e?.stack ?? e}`); }
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();

// C. La pantalla servida (necesita el servidor: pruebas/servir/servir.sh): Repartidores › Pagos y costos › «Pagos con varias transferencias» con un pago
//    con varias en Stripe («Revertir lo que sobra», que ofrece el servidor) y lo que sobró sin cerrar (en camino y «no salió»). 390 y 1440, ES y EN, con
//    captura (DIN9W12N1_CAPTURAS=carpeta; si no, la salida de las pruebas). Lo escrito se confirma para el servidor y se deshace al final.
async function parteC() {
  console.log('\nC. La pantalla servida: Repartidores › Pagos y costos › «Pagos con varias transferencias» (390 y 1440, ES y EN)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.DIN9W12N1_CAPTURAS ? `${process.env.DIN9W12N1_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  fs.mkdirSync(OUT, { recursive: true });
  const X = await prepararGuardado();
  let br = null;
  try {
    const { v1, atrasar, uIndep } = X;
    const ADM = (await v1(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id limit 1`)).id;
    const suf = Date.now();
    // Como din9w12j2 (B): se escribe con `atrasar` (el interruptor del dinero sigue apagado de fábrica; aquí no se manda nada a Stripe).
    // (1) Un pago del lunes en camino, pasada su llave, cuya consulta a Stripe dijo «varios» (dos transferencias del monto del pago).
    await atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, status, idempotency_key, simulated, sent_at, gateway_ref, attempts)
      values ($1, 'hzl', 'weekly', '2099-W07', 4250, 0, $2, 'created', $3, true, now() - interval '25 hours', 'driver_payouts:0', 1)`, [uIndep, `acct_sim_12n1-${suf}`, `weekly:${uIndep}:2099-W07`]);
    const pago = (await v1(`select id::text from driver_payouts where idempotency_key = $1`, [`weekly:${uIndep}:2099-W07`])).id;
    await atrasar(`update driver_payouts set gateway_ref = 'driver_payouts:' || id where id = $1`, [pago]);
    const trA = `tr_sim_n1a${suf}`, trB = `tr_sim_n1b${suf}`;
    await atrasar(`insert into gateway_checks (subject_kind, subject_id, lookup, origin, result, found_n, found, city_id, at)
      values ('driver_payouts', $1, $2, 'barrido', 'varios', 2, $3::jsonb, 'hzl', now() - interval '10 minutes')`,
      [pago, `driver_payouts:${pago}`, JSON.stringify([{ id: trA, estado: 'hecho', centavos: 4250, creado: null }, { id: trB, estado: 'hecho', centavos: 4250, creado: null }])]);
    // (2) Lo que sobró de otro pago: una reversión en camino (sin respuesta hace 10 minutos) y otra que Stripe rechazó.
    await atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, status, idempotency_key, simulated, transfer_id, transferred_at, sent_at, gateway_ref, attempts)
      values ($1, 'hzl', 'weekly', '2099-W08', 3100, 0, $2, 'created', $3, true, $4, now() - interval '20 minutes', now() - interval '25 hours', 'driver_payouts:0', 1)`, [uIndep, `acct_sim_12n1-${suf}`, `weekly:${uIndep}:2099-W08`, `tr_sim_n1k${suf}`]);
    const pago2 = (await v1(`select id::text from driver_payouts where idempotency_key = $1`, [`weekly:${uIndep}:2099-W08`])).id;
    await atrasar(`update driver_payouts set gateway_ref = 'driver_payouts:' || id where id = $1`, [pago2]);
    for (const [tr, st, err] of [[`tr_sim_n1c${suf}`, 'pending', 'red'], [`tr_sim_n1d${suf}`, 'failed', 'transfer_already_reversed']]) {
      await atrasar(`insert into driver_payout_extra_reversals (payout_id, city_id, kept_transfer_id, transfer_id, amount_cents, idem_key, status, attempts, last_error, sent_at, staff_id, note, created_at)
        values ($1, 'hzl', $2, $3, 3100, 'drvrevx-0', $4, 1, $5, now() - interval '10 minutes', $6, 'Prueba 9w-12n1: lo que sobró', now() - interval '10 minutes')`,
        [pago2, `tr_sim_n1k${suf}`, tr, st, err, ADM]);
      await atrasar(`update driver_payout_extra_reversals set idem_key = 'drvrevx-' || id where transfer_id = $1`, [tr]);
    }
    await X.publicar();

    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t1 = Date.now(); while (Date.now() - t1 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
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
      const G = en ? 'PAYOUTS WITH SEVERAL TRANSFERS' : 'PAGOS CON VARIAS TRANSFERENCIAS';
      const visto = await espera(async () => (await txt()).includes(G) && (await txt()).includes(trB));
      await pg.screenshot({ path: `${OUT}pagos-varios-${corto}.png`, fullPage: true });
      await pg.getByText(G, { exact: true }).first().scrollIntoViewIfNeeded().catch(() => null);
      await pg.evaluate(() => window.scrollBy(0, -140));   // bajo la barra fija de arriba
      await pg.screenshot({ path: `${OUT}pagos-varios-vista-${corto}.png` });
      const t = await txt();
      ok(visto && t.includes(`${trA} $42.50, ${trB} $42.50`) && (en ? /Stripe has 2 transfers for this payout/ : /Stripe tiene 2 transferencias para este pago/).test(t),
        `«${en ? 'Payouts with several transfers' : 'Pagos con varias transferencias'}»: el pago ${pago} con sus dos transferencias en Stripe`);
      ok((en ? /ON THE WAY/ : /EN CAMINO/).test(t) && (en ? /NOT DONE/ : /NO SALIÓ/).test(t) && t.includes(`tr_sim_n1c${suf}`) && t.includes(`tr_sim_n1d${suf}`)
        && (en ? /Stripe said no \(transfer_already_reversed\)/ : /Stripe dijo que no \(transfer_already_reversed\)/).test(t), 'lo que sobró sin cerrar: en camino y «no salió» con el código de Stripe');
      const rev = pg.getByRole('button', { name: en ? 'Reverse the extra' : 'Revertir lo que sobra' });
      ok(await rev.count() === 1, `«${en ? 'Reverse the extra' : 'Revertir lo que sobra'}» solo en el pago con varias (lo de las reversiones no lleva acciones)`);
      ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin scroll horizontal');
      if (!en) {
        await rev.first().click();
        const dlg = await espera(async () => /El servidor vuelve a preguntar a Stripe/.test(await txt()), 8000);
        await pg.screenshot({ path: `${OUT}pagos-varios-confirmar-${corto}.png` });
        ok(dlg, 'el toque abre la confirmación con la nota antes de revertir (nada se hace sin ella)');
        await pg.keyboard.press('Escape').catch(() => null);
      }
      await ctx.close();
    }
    ok(!(await v1(`select count(*)::int as n from driver_payout_extra_reversals where payout_id = $1`, [pago])).n, 'mirar la pantalla y abrir la confirmación no revierte nada');
  } finally { if (br) await br.close(); await X.cerrar(); }
}
