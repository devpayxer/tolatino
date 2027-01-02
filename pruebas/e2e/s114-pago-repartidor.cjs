// Seguridad · S-114 (24 dic) · Los pagos a un repartidor, con los archivos REALES (lib/repartidor-dinero.ts, repartidor-freno.ts, repartidor-admin.ts) y el simulador:
//   · cada pago se vuelve a mirar antes de mandarse, también el que espera un reintento: en pausa o en revisión espera, tal cual, y el equipo lo ve una vez; el cargo de un «Cobrar ahora» que hicimos esperar vuelve solo;
//   · un baneo o una suspensión por seguridad o fraude (o el baneo de la cuenta por lo mismo) abre una revisión de 7 días; una leve no toca nada; pasada su fecha el equipo paga o sigue con su motivo; su saldo no cambia y la persona lo lee;
//   · reanudar lo decide el equipo y lo que esperaba sale una sola vez; una disputa del cliente con su banco no espera nada ni le quita nada: si la marcó como fraude, el equipo lo sabe.
// Todo en una transacción que se deshace; la carrera, en dos conexiones con sus propias filas.
// Uso: node pruebas/e2e/s114-pago-repartidor.cjs   (sin servidor)
const ENT = require('../lib/entorno.cjs'), path = require('path');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
const M = require('../lib/repartidor-dinero.cjs'), { cargar } = require('../lib/ts-servidor.cjs');
if (process.env.STRIPE_SECRET_KEY) { console.error('✗ corre contra el simulador: quita STRIPE_SECRET_KEY'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, x) => { checks++; if (!c) fallas++; console.log(`  ${c ? '✓' : '✗'} ${m}${c || x === undefined ? '' : ` → ${JSON.stringify(x)}`}`); };
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect(); await C.query('begin');
  let sp = 0, cola = Promise.resolve();
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
  // alLeer: lo que pasa justo después de que una ejecución lee el pago (otra ejecución del mismo pago se adelanta).
  let alLeer = null;
  const q = async (...a) => { const r = await enFila(() => conSp(() => C.query(...a))); if (alLeer && /key_n as kn/.test(a[0])) { const f = alLeer; alLeer = null; await f(); } return r; }, v1 = async (t, p = []) => (await q(t, p)).rows[0];
  const B = { db: () => ({ query: q }), tx: (f) => enFila(() => conSp(() => f(C))) };
  try {
    // La pasarela de ESTA prueba: cuenta lo que se le manda y puede no contestar, o hacer algo justo después de transferir.
    let mudo = false, trMuda = false, alTransferir = null, bancoMudo = false; const mandado = [];
    const { RD, avisados } = M.montar(B, { pasarelaRD: (P) => ({ ...P, pasarela: new Proxy(P.pasarela, { get: (o, k) => k === 'transferir' ? async (x) => { mandado.push(['tr', x.meta.driver_payout]); if (mudo) return { ok: false, codigo: 'red' }; const r = await o.transferir(x); if (trMuda) return { ok: false, codigo: 'red' }; if (alTransferir) { const f = alTransferir; alTransferir = null; await f(); } return r; }
      : k === 'pagarCuentaRepartidor' ? async (x) => { mandado.push(['po', x.meta.driver_payout]); const r = await o.pagarCuentaRepartidor(x); return bancoMudo ? { ok: false, codigo: 'red' } : r; } : typeof o[k] === 'function' ? o[k].bind(o) : o[k] }) }) });
    await M.encender(v1);
    const [E1, E2] = (await q(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id limit 2`)).rows.map((x) => x.id);
    const S = { id: E1, role: 'admin', cities: [], puede: () => true };
    const avis = { avisar: async (u, t, v) => { avisados.push({ u, t, v }); return true; }, avisarNegocio: async () => true };
    const auditar = (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, JSON.stringify(a.after ?? null), a.reason ?? null]);
    const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': B, './avisos': { ...avis, avisarMuchos: async () => undefined }, './admin': { auditar }, './repartidor-dinero': RD, './consulta-pasarela': {}, './devolucion-consulta': {} });
    const AD = cargar('apps/web/lib/repartidor-admin.ts', { './db': B, './admin': { auditar }, './reclamos': { enmascarar: (x) => x }, './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './avisos': avis, './dinero-alertas': alertas });
    const cli = await M.cliente(v1, 'Cliente'); let leg = (Date.now() % 1_000_000_000) * 1000;
    // Un repartidor con un viaje cobrado, entregado y asentado.
    const con = async (nombre) => { const u = await M.repartidor(v1, RD, nombre); const cobro = await viaje(u); return { u, cobro }; };
    const viaje = async (u) => { const id = ++leg, z = await M.cotizacion(v1, 8000); await M.tramo((t) => q(t), v1, { id, cliente: cli, estado: 'accepted', drv: u });
      const r = await RD.retenerTramo({ tramo: id, clase: 'leg', quien: cli, pm: M.PM, llave: `s114-${id}`, cotizacion: z.id }); await RD.cobrarTramo(r.cobro, u); await M.estadoTramo((t) => q(t), v1, id, 'delivered', u); await RD.asentarEntrega(id); return r.cobro; };
    let sem = 10; const semana = () => `2031-W${++sem}`;
    const crear = async (u) => { const w = semana(); await RD.pagarSemana({ semana: w, forzar: true }); return (await v1(`select id::text from driver_payouts where user_id = $1::uuid and week = $2`, [u, w]))?.id ?? null; };
    const pago = (id) => v1(`select status as st, attempts as n, sent_at is not null as env, transfer_id is not null as tr, amount_cents as m from driver_payouts where id = $1::bigint`, [id]);
    const alerta = (u, k = 'repartidor') => v1(`select a.id::text, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.id desc limit 1) as ult from money_alerts a where a.kind = 'driver_hold' and a.subject_id = $1`, [`${k}:${u}`]);
    const veces = (id) => mandado.filter((x) => x[1] === id).map((x) => x[0]).join(','), dichos = (u, t) => avisados.filter((x) => x.u === u && x.t === t).length;
    const saldo = async (u) => Number((await v1(`select driver_saldo($1::uuid)::text as s`, [u])).s), rev = (u) => v1(`select count(*)::int as n, bool_or(review_by between now() + interval '6 days 23 hours' and now() + interval '7 days 1 minute') as siete from driver_pay_holds where user_id = $1::uuid and released_at is null`, [u]);

    console.log('1 · En pausa: el que ya estaba creado espera, tal cual');
    { const { u } = await con('Ana'), id = await crear(u); await RD.pausarPagos(S, u, true, 'Datos por confirmar'); const av = avisados.length;
      await RD.ejecutarPago(id); await RD.ejecutarPago(id); const p = await pago(id);
      ok(p.st === 'created' && !p.env && p.n === 0 && veces(id) === '', 'no se manda y queda como estaba', { p, m: veces(id) });
      const a = await alerta(u); ok(a && !a.ult && avisados.slice(av).filter((x) => x.u === u).length === 0, 'el equipo lo ve en sus alertas, una vez', a);
      ok((await alertas.notaAlerta(S, a.id, 'resuelta', 'ya').catch((e) => ({ ok: null, e: String(e) }))).ok === false, 'no se marca resuelta a secas mientras espere');
      await RD.pausarPagos(S, u, false, 'Datos confirmados'); await RD.ejecutarPago(id); await RD.ejecutarPago(id);
      ok((await pago(id)).st === 'in_transit' && veces(id) === 'tr,po' && (await alerta(u)).ult === 'resuelta_sola', 'al reanudar sale una vez y su alerta se cierra sola', { p: await pago(id), m: veces(id) });
      ok(dichos(u, 'drv_pago_revisado') === 0, 'una pausa sin revisión no dice «terminamos de revisar»'); }

    console.log('2 · El que espera un reintento, y el que ya se transfirió');
    { const { u } = await con('Beto'), id = await crear(u); mudo = true; await RD.ejecutarPago(id); mudo = false; ok((await pago(id)).env && veces(id) === 'tr', 'sin respuesta: queda para reintentar');
      await RD.pausarPagos(S, u, true, 'Datos por confirmar'); await RD.ejecutarPago(id); ok(veces(id) === 'tr' && (await pago(id)).st === 'created', 'el reintento también se mira: en pausa no sale', veces(id));
      await RD.pausarPagos(S, u, false, 'Datos confirmados'); await RD.ejecutarPago(id); ok((await pago(id)).st === 'in_transit' && veces(id) === 'tr,tr,po', 'y después sale', veces(id));
      const c = await con('Ciro'), i2 = await crear(c.u); alTransferir = () => RD.pausarPagos(S, c.u, true, 'Datos por confirmar'); await RD.ejecutarPago(i2); let p = await pago(i2);
      ok(p.st === 'created' && p.tr && veces(i2) === 'tr', 'pausado mientras se transfería: no sale de su cuenta al banco', { p, m: veces(i2) });
      await RD.pausarPagos(S, c.u, false, 'Datos confirmados'); await RD.ejecutarPago(i2); ok((await pago(i2)).st === 'in_transit' && veces(i2) === 'tr,po', 'al reanudar sigue desde ahí, sin transferir otra vez', veces(i2)); }

    console.log('3 · Un cobro en disputa: no espera nada; si es por fraude, el equipo lo sabe');
    const disputa = async (cobro, m, motivo) => { await q(`set local session_replication_role = replica`); const d = (await v1(`insert into disputes (stripe_dispute_id, city_id, leg_charge_id, amount_cents, status, reason) values ($1, 'hzl', $2::bigint, $3, 'needs_response', $4) returning id::text`, [`dp_s114_${cobro}`, cobro, m, motivo])).id; await q(`set local session_replication_role = origin`); return d; };
    const deFraude = (d) => v1(`select (select count(*)::int from money_alert_notes n where n.alert_id = a.id) as notas, detail->>'es' as es from money_alerts a where a.kind = 'driver_hold' and a.subject_id = $1`, [`disputa-fraude:${d}`]), F0 = cargar('apps/web/lib/repartidor-freno.ts', { './su-persona': { esSuPersona: async (_c, a, b) => a === b }, './zona': cargar('apps/web/lib/zona.ts'), './db': B, './admin': { auditar }, './avisos': avis, './dinero-alertas': alertas });
    const vuelta = { cada: async (L, _n, f) => { for (const x of L) await f(x); } };
    { const { u, cobro } = await con('Dora'), m0 = await saldo(u), d = await disputa(cobro, m0, 'fraudulent');
      ok(Number((await v1(`select driver_disponible($1::uuid)::text as d`, [u])).d) === m0, 'lo de un viaje en disputa se puede cobrar entero');
      const id = await crear(u); await RD.ejecutarPago(id); const p = await pago(id); ok(p.st === 'in_transit' && p.m === m0 && !(await alerta(u)), 'y su pago del lunes sale completo', p);
      await F0.avisarDisputasDeFraude(vuelta); await F0.avisarDisputasDeFraude(vuelta); const a = await deFraude(d); ok(a && a.notas === 0 && /no reconoce/.test(a.es), 'el equipo lo sabe, una vez', a);
      const an = (await v1(`select id::text from money_alerts where subject_id = $1`, [`disputa-fraude:${d}`])).id; ok((await alertas.notaAlerta(S, an, 'resuelta', 'Revisado: cliente equivocado')).ok, 'y la puede marcar resuelta');
      await F0.terminarRevisiones(vuelta); ok((await v1(`select count(*)::int as n from driver_pay_holds where user_id = $1::uuid`, [u])).n === 0, 'sin abrir ninguna revisión');
      const k = await con('Dino'), d2 = await disputa(k.cobro, 500, 'product_not_received'); await F0.avisarDisputasDeFraude(vuelta); ok(!(await deFraude(d2)), 'una por otra cosa sigue solo en su cola'); }

    console.log('4 · Una suspensión leve no toca sus pagos');
    { const { u } = await con('Eli'), id = await crear(u); const r = await AD.sancionar(S, u, 'suspension', 7, 'Llegó tarde varias veces', null);
      ok(r.ok && (await rev(u)).n === 0, 'sin revisión', r); await RD.ejecutarPago(id); ok((await pago(id)).st === 'in_transit' && dichos(u, 'drv_pago_revision') === 0, 'su pago sale como siempre');
      const g = await AD.sancionar(S, u, 'suspension_grave', 30, 'Reporte de fraude confirmado', null); ok(g.ok && (await rev(u)).n === 1, 'y puede pasar a grave', g);
      ok(!(await AD.sancionar(S, u, 'suspension_grave', 30, 'Reporte de fraude confirmado', null)).ok, 'la misma dos veces, no'); }

    console.log('5 · Una sanción grave: revisión de 7 días, y nada se pierde');
    for (const [nombre, que] of [['Fer', 'suspension_grave'], ['Gabi', 'baneo']]) {
      const { u } = await con(nombre), id = await crear(u); await viaje(u); const antes = await saldo(u);
      const r = await AD.sancionar(S, u, que, 30, 'Reporte de fraude confirmado', null), h = await rev(u);
      ok(r.ok && h.n === 1 && h.siete, `${que}: abre su revisión, de 7 días`, { r, h });
      ok(dichos(u, 'drv_pago_revision') === 1 && !!(await alerta(u)), 'la persona lo lee y el equipo lo tiene en sus alertas');
      ok((await saldo(u)) === antes && (await RD.miSaldo(u)).revision !== null, 'su saldo no cambia y su pantalla dice hasta cuándo');
      await RD.ejecutarPago(id); ok((await pago(id)).st === 'created' && veces(id) === '', 'el pago ya creado espera');
      ok((await crear(u)) === null, 'y no nace otro el lunes'); const ca = await RD.cobrarAhora(u, 500, `s114token${nombre}`); ok(!ca.ok && /Revisamos tus pagos/.test(ca.msg.es), '«Cobrar ahora» lo explica', ca);
      ok((await v1(`select razon from driver_cobro_ahora($1::uuid)`, [u])).razon === 'revision', 'y la pantalla de cobro también');
      const F = cargar('apps/web/lib/repartidor-freno.ts', { './su-persona': { esSuPersona: async (_c, a, b) => a === b }, './zona': cargar('apps/web/lib/zona.ts'), './db': B, './admin': { auditar }, './avisos': avis, './dinero-alertas': alertas });
      await q(`set local session_replication_role = replica`); await q(`update driver_pay_holds set review_by = now() - interval '1 hour' where user_id = $1::uuid`, [u]); await q(`set local session_replication_role = origin`);
      await F.avisarRevision(u); await F.avisarRevision(u); ok(!!(await alerta(u, 'repartidor-vencida')) && (await rev(u)).n === 1, 'pasados los 7 días el equipo recibe otra alerta; nada sale solo');
      const nv = async () => Number((await v1(`select count(*)::int as n from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.subject_id = $1`, [`repartidor-vencida:${u}`])).n), n0 = await nv();
      await q(`set local session_replication_role = replica`); await q(`update money_alerts set at = now() - interval '25 hours' where subject_id = $1`, [`repartidor-vencida:${u}`]); await q(`set local session_replication_role = origin`);
      await F.avisarRevision(u); await F.avisarRevision(u); ok(n0 === 0 && (await nv()) === 1, 'y se le recuerda una vez al día mientras nadie decida', [n0, await nv()]);
      { const L = await alertas.alertasDinero(S, true); ok(L.filas[0].urgente && L.filas.some((x) => x.sujeto === `repartidor-vencida:${u}`), 'va primero en la lista del equipo, como urgente', L.filas.slice(0, 2).map((x) => [x.sujeto, x.urgente])); }
      ok(!(await F.seguirRevision(S, u, ' ')).ok && !(await F.seguirRevision({ ...S, puede: () => false }, u, 'Falta Stripe')).ok && !(await F.seguirRevision({ ...S, id: u }, u, 'Falta Stripe')).ok && !(await F.seguirRevision({ ...S, cities: ['zzz'] }, u, 'Falta Stripe')).ok, 'seguir pide su motivo, el permiso, su ciudad y que no sea su propia cuenta');
      const sg = await F.seguirRevision(S, u, 'Falta la respuesta de Stripe'); await F.avisarRevision(u); ok(sg.ok && (await rev(u)).n === 1 && (await alerta(u, 'repartidor-vencida')).ult === 'resuelta_sola' && (await pago(id)).st === 'created', 'con su motivo sigue en revisión y hoy no se repite', sg);
      await q(`set local session_replication_role = replica`); await q(`update driver_pay_hold_keeps set at = now() - interval '25 hours'`); await q(`set local session_replication_role = origin`);
      await F.avisarRevision(u); ok((await alerta(u, 'repartidor-vencida')).ult === 'reabierta_sola', 'y mañana se vuelve a preguntar');
      const s2 = { ...S, id: E2 ?? E1 }; ok(!(await RD.pausarPagos({ ...s2, puede: () => false }, u, false, 'Revisado todo')).ok && (await rev(u)).n === 1, 'sin el permiso de pagos no se decide');
      const x = await RD.pausarPagos(s2, u, false, 'Revisado: todo lo trabajado le toca'); await RD.ejecutarPago(id);
      ok(x.ok && (await rev(u)).n === 0 && (await pago(id)).st === 'in_transit' && veces(id) === 'tr,po' && dichos(u, 'drv_pago_revisado') === 1, 'decidido: lo que esperaba sale una vez y la persona lo sabe', { x, m: veces(id) });
      ok((await alerta(u)).ult === 'resuelta_sola' && (await alerta(u, 'repartidor-vencida')).ult === 'resuelta_sola', 'sus dos alertas se cierran');
      ok((await crear(u)) !== null && (await saldo(u)) === 0, 'aunque siga sancionado, lo demás se le paga el lunes');
    }

    console.log('5b · Lo que espera puede volver a su saldo, y nada se paga dos veces');
    { const { u } = await con('Lola'), id = await crear(u), m = (await pago(id)).m, r0 = await RD.pagosAlSaldo(S, u, 'Revisar entero'); ok(!r0.ok && (await pago(id)).st === 'created', 'con sus pagos activos no se deshace', r0);
      await AD.sancionar(S, u, 'suspension_grave', 30, 'Reporte de fraude confirmado', null); const r = await RD.pagosAlSaldo(S, u, 'Revisar entero');
      ok(r.ok && r.n === 1 && ['failed', 'reversed'].includes((await pago(id)).st) && (await saldo(u)) === m && (await RD.miSaldo(u)).espera === 0, 'en revisión vuelve entero a su saldo', { r, p: await pago(id), s: await saldo(u), m, e: (await RD.miSaldo(u)).espera });
      await RD.barrerPagos().catch((e) => ok(false, 'el barrido', String(e))); ok(dichos(u, 'drv_pago_fallido') === 0, 'y no se le dice que su banco lo rechazó');
      await RD.pausarPagos(S, u, false, 'Revisado: le toca'); const i2 = await crear(u); await RD.ejecutarPago(id); await RD.ejecutarPago(i2); ok((await pago(i2)).m === m && veces(i2) === 'tr,po' && veces(id) === '', 'al reanudar sale una sola vez, en su próximo pago');
      const k = await con('Mara'), i3 = await crear(k.u); mudo = true; await RD.ejecutarPago(i3); mudo = false; await RD.pausarPagos(S, k.u, true, 'Datos por confirmar');
      ok(!(await RD.pagosAlSaldo(S, k.u, 'Revisar entero')).ok && (await pago(i3)).st === 'created', 'uno que ya se mandó a Stripe no se deshace a mano');
      await q(`set local session_replication_role = replica`); await q(`update driver_payouts set sent_at = now() - interval '3 days', key_from = null where id = $1::bigint`, [i3]); await q(`set local session_replication_role = origin`);
      const kn = async () => (await v1(`select key_n as n from driver_payouts where id = $1::bigint`, [i3])).n, a = await kn(); await RD.ejecutarPago(i3); ok((await kn()) === a && !(await v1(`select 1 as x from money_alerts where kind = 'transfer_stuck' and subject_id = $1`, [`driver_payouts:${i3}`])), 'en espera varios días: ni otra llave ni una alerta de que no sale'); }
    { const u = await M.repartidor(v1, RD, 'Nico'); await q(`set local session_replication_role = replica`); await q(`delete from driver_stripe_accounts where user_id = $1::uuid`, [u]); await q(`insert into delivery_drivers (kind, user_id, city_id, status, display_name) values ('independent', $1::uuid, 'hzl', 'active', 'Nico Prueba')`, [u]); await q(`set local session_replication_role = origin`);
      const r = await AD.sancionar(S, u, 'baneo', 0, 'Reporte de fraude confirmado', null); ok(r.ok && (await rev(u)).n === 0 && dichos(u, 'drv_pago_revision') === 0 && !(await alerta(u)), 'quien no cobra por To’Latino no tiene nada que revisar', r); }

    console.log('5c · «Cobrar ahora» que hicimos esperar: su cargo vuelve solo, una vez');
    { const cobra = async (u, n) => { mudo = true; const x = await RD.cobrarAhora(u, 500, `s114cargo${n}`); mudo = false; return x; }, asientos = async (u) => (await v1(`select count(*)::int as n, coalesce(sum(amount_cents), 0)::int as m from driver_ledger where user_id = $1::uuid and kind = 'cashout_fee_back'`, [u]));
      // Pasa una hora sin tocar el pago (y la consulta anterior queda lejos): el barrido vuelve a preguntar.
      const pasaHora = async (id) => { await q(`set local session_replication_role = replica`); await q(`update driver_payouts set updated_at = now() - interval '61 minutes' where id = $1::bigint`, [id]); await q(`delete from gateway_checks where subject_kind = 'driver_payouts' and subject_id = $1::bigint`, [id]); await q(`set local session_replication_role = origin`); };
      const { u } = await con('Olga'), s0 = await saldo(u), x = await cobra(u, 'olga'); ok(x.ok && x.cargo > 0 && (await saldo(u)) === s0 - 500 - x.cargo && (await asientos(u)).n === 0, 'sin freno, su cargo se queda', x);
      await RD.pausarPagos(S, u, true, 'Datos por confirmar'); await RD.ejecutarPago(x.pago); ok((await asientos(u)).n === 0, 'recién intentado y Stripe no lo tiene: todavía no se sabe, el cargo espera');
      await pasaHora(x.pago); process.env.TOLATINO_SIM_CONSULTA = 'caida'; await RD.ejecutarPago(x.pago); delete process.env.TOLATINO_SIM_CONSULTA; ok((await asientos(u)).n === 0, 'Stripe no contesta: el cargo espera');
      ok((await v1(`select updated_at <= now() - interval '1 hour' as v from driver_payouts where id = $1::bigint`, [x.pago])).v, 'y esperar no toca el pago: la hora desde el último intento sigue contando');
      await pasaHora(x.pago); await RD.ejecutarPago(x.pago); await RD.ejecutarPago(x.pago); const a = await asientos(u);
      ok(a.n === 1 && a.m === x.cargo && (await saldo(u)) === s0 - 500, 'una hora después Stripe dice que no lo tiene: el cargo vuelve a su saldo, una vez', { a, s: await saldo(u) });
      await RD.pausarPagos(S, u, false, 'Datos confirmados'); await RD.ejecutarPago(x.pago); ok((await pago(x.pago)).st === 'in_transit' && (await saldo(u)) === s0 - 500, 'y al reanudar sale, sin cargo');
      const k = await con('Pepe'), k0 = await saldo(k.u), y = await cobra(k.u, 'pepe'); await RD.pausarPagos(S, k.u, true, 'Datos por confirmar'); await pasaHora(y.pago); await RD.ejecutarPago(y.pago); ok((await asientos(k.u)).n === 1, 'a otra persona, igual');
      await q(`update driver_payouts set status = 'failed', failure_code = 'account_closed' where id = $1::bigint`, [y.pago]); ok((await saldo(k.u)) === k0, 'si después falla, vuelve solo su monto: el cargo no se devuelve dos veces', [await saldo(k.u), k0]);
      const no = async (t, p, re) => { try { await q(t, p); return false; } catch (e) { return re.test(e.message); } };
      const z = await con('Remi'), v = await cobra(z.u, 'remi'), z0 = await saldo(z.u); ok(await no(`update driver_payouts set fee_waived_at = now() where id = $1::bigint`, [v.pago], /en pausa o en revisión/), 'sin freno, la base no deja devolver el cargo');
      await q(`update driver_payouts set sent_at = now(), gateway_ref = 'driver_payouts:' || id, transfer_id = 'tr_s114_remi' where id = $1::bigint`, [v.pago]); await RD.pausarPagos(S, z.u, true, 'Datos por confirmar'); await RD.ejecutarPago(v.pago);
      ok((await pago(v.pago)).st === 'created' && (await asientos(z.u)).n === 0 && (await saldo(z.u)) === z0, 'el que ya se había mandado y quizá llegó espera, y su cargo no vuelve');
      const t = await con('Toni'); trMuda = true; const g = await RD.cobrarAhora(t.u, 500, 's114cargotoni'); trMuda = false; const g0 = await saldo(t.u); ok(!(await pago(g.pago)).tr, 'Stripe creó la transferencia y la respuesta se perdió');
      await RD.pausarPagos(S, t.u, true, 'Datos por confirmar'); await pasaHora(g.pago); await q(`update driver_payouts set fee_waived_at = now() where id = $1::bigint`, [g.pago]); ok((await asientos(t.u)).n === 0 && !(await v1(`select fee_waived_at as f from driver_payouts where id = $1::bigint`, [g.pago])).f, 'sin haber preguntado, la base no devuelve el cargo');
      await RD.ejecutarPago(g.pago); ok((await pago(g.pago)).tr && (await asientos(t.u)).n === 0 && (await saldo(t.u)) === g0, 'se le pregunta a Stripe, se anota la que tiene y el cargo no vuelve', await pago(g.pago));
      await q(`update driver_payouts set fee_waived_at = now() where id = $1::bigint`, [g.pago]); ok((await asientos(t.u)).n === 0 && !(await v1(`select fee_waived_at as f from driver_payouts where id = $1::bigint`, [g.pago])).f, 'con transferencia, la base tampoco lo devuelve');
      await RD.pausarPagos(S, t.u, false, 'Datos confirmados'); await RD.ejecutarPago(g.pago); ok((await pago(g.pago)).st === 'in_transit' && veces(g.pago) === 'tr,po', 'y al reanudar sale con esa, sin transferir otra vez', veces(g.pago));
      const d = await con('Sara'), e = await cobra(d.u, 'sara'), e0 = await saldo(d.u);
      alLeer = async () => { bancoMudo = true; await RD.ejecutarPago(e.pago); bancoMudo = false; await RD.pausarPagos(S, d.u, true, 'Datos por confirmar'); }; await RD.ejecutarPago(e.pago);
      ok(veces(e.pago) === 'tr,tr,po' && (await pago(e.pago)).st === 'created' && (await asientos(d.u)).n === 0 && (await saldo(d.u)) === e0, 'dos ejecuciones a la vez: si la otra ya pidió el pago a su banco, el cargo no vuelve', { m: veces(e.pago), a: await asientos(d.u) });
      const w = await con('Quique'), i = await crear(w.u); await RD.pausarPagos(S, w.u, true, 'Datos por confirmar'); await RD.ejecutarPago(i); ok((await asientos(w.u)).n === 0, 'el del lunes no tiene cargo que devolver');
      ok((await v1(`select count(*)::int as n from driver_libro_cuadra() where user_id = any($1::uuid[])`, [[u, k.u, w.u]])).n === 0, 'y el libro cuadra'); }

    console.log('5d · El baneo de la cuenta');
    { const banea = (u, clase) => q(`insert into sanctions (target_kind, target_id, city_id, kind, reason, by_staff, ban_class) values ('user', $1, 'hzl', 'ban', 'S-114', $2::uuid, $3)`, [u, E1, clase]);
      for (const [n, clase, abre] of [['Rosa', 'fraude', 1], ['Saul', 'seguridad', 1], ['Tere', 'otra', 0], ['Uli', null, 0]]) { const { u } = await con(n), i = await crear(u); await banea(u, clase); const h = await rev(u); await RD.ejecutarPago(i);
        ok(h.n === abre && (await pago(i)).st === (abre ? 'created' : 'in_transit') && (!abre || h.siete), abre ? `por ${clase}: abre la revisión de sus pagos` : `${clase ?? 'sin clase'}: sus pagos siguen`, h);
        if (n === 'Rosa') { await F0.terminarRevisiones(vuelta); ok(dichos(u, 'drv_pago_revision') === 1 && !!(await alerta(u)), 'la persona y el equipo lo saben'); await RD.pausarPagos(S, u, false, 'Revisado: le toca'); await RD.ejecutarPago(i); ok((await rev(u)).n === 0 && (await pago(i)).st === 'in_transit', 'y al decidirla, cobra'); } }
      const z = (await v1(`select u.id::text as u from users u where not exists (select 1 from driver_stripe_accounts a where a.user_id = u.id) and not exists (select 1 from staff_members s where s.user_id = u.id) and not exists (select 1 from driver_balances b where b.user_id = u.id) limit 1`)).u; await banea(z, 'fraude'); ok((await rev(z)).n === 0, 'quien no reparte no tiene nada que revisar'); }

    console.log('6 · Levantar la sanción');
    { const { u } = await con('Hugo'); await AD.sancionar(S, u, 'suspension_grave', 30, 'Reporte de fraude por aclarar', null); const id = (await v1(`select id::text from driver_sanctions where user_id = $1::uuid`, [u])).id;
      const r = await AD.levantarSancion({ ...S, puede: (a) => a !== 'tx' }, id, 'Fue un error'); ok(r.ok && (await rev(u)).n === 1, 'quien no decide pagos la levanta, y la revisión sigue en la cola', r);
      const k = await con('Iris'); await AD.sancionar(S, k.u, 'suspension_grave', 30, 'Reporte de fraude por aclarar', null); const i2 = (await v1(`select id::text from driver_sanctions where user_id = $1::uuid`, [k.u])).id;
      await AD.levantarSancion(S, i2, 'Fue un error'); ok((await rev(k.u)).n === 0 && dichos(k.u, 'drv_pago_revisado') === 1, 'quien sí los decide cierra las dos cosas'); }

    console.log('7 · La base lo cuida aunque nadie pase por la pantalla');
    { const { u } = await con('Juan'); const no = async (t, p, re) => { try { await q(t, p); return false; } catch (e) { return re.test(e.message); } };
      await q(`insert into driver_sanctions (user_id, city_id, kind, reason, by_user) values ($1::uuid, 'hzl', 'baneo', 'A mano', $2::uuid)`, [u, E1]); ok((await rev(u)).n === 1, 'un baneo escrito a mano también abre la revisión');
      ok(await no(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, stripe_account_id, idempotency_key) values ($1::uuid, null, 'weekly', '2031-W50', 0, null, 'x')`, [u], /en revisión/), 'no nace un pago');
      ok(await no(`update driver_pay_holds set review_by = now() + interval '90 days' where user_id = $1::uuid`, [u], /solo se cierra/) && await no(`delete from driver_pay_holds where user_id = $1::uuid`, [u], /nada se borra/), 'la revisión no se alarga ni se borra');
      ok(await no(`insert into driver_pay_hold_keeps (hold_id, by_user, note) select id, $2::uuid, 'antes de tiempo' from driver_pay_holds where user_id = $1::uuid`, [u, E1], /ya pasó su fecha/), '«seguir» no existe antes de su fecha'); }
  } catch (e) { fallas++; console.log(`  ✗ excepción: ${e.stack}`); }
  await cola.catch(() => {}); await C.query('rollback').catch(() => {});

  console.log('8 · A la vez: sancionar mientras se decide mandar');
  const D1 = new Client({ connectionString: ENT.DBURL }), D2 = new Client({ connectionString: ENT.DBURL }); await D1.connect(); await D2.connect();
  let paso = null;
  try {
    const u = (await D1.query(`select u.id::text as u from users u where not exists (select 1 from driver_stripe_accounts a where a.user_id = u.id) and not exists (select 1 from staff_members s where s.user_id = u.id) and u.status = 'active' order by u.id limit 1`)).rows[0]?.u, by = (await D1.query(`select user_id::text as u from staff_members where role = 'admin' and status = 'active' order by user_id limit 1`)).rows[0].u;
    // Una cuenta de pagos de paso (las dos conexiones tienen que verla): se quita al final.
    { paso = u; await D1.query(`set session_replication_role = replica`); await D1.query(`insert into driver_stripe_accounts (user_id, city_id, stripe_account_id, simulated) values ($1::uuid, 'hzl', 'acct_sim_s114', true)`, [u]); await D1.query(`set session_replication_role = origin`); await D1.query('begin'); await D1.query(`select 1 from driver_stripe_accounts where user_id = $1::uuid for update`, [u]); await D2.query('begin'); let listo = false;
      const p = D2.query(`insert into driver_sanctions (user_id, city_id, kind, reason, by_user) values ($1::uuid, 'hzl', 'baneo', 'S-114', $2::uuid)`, [u, by]).then(() => { listo = true; });
      p.catch(() => {}); // si la base se niega, lo cuenta el «await p» de abajo y se limpia: no tumba la prueba dejando su fila
      await new Promise((r) => setTimeout(r, 400)); ok(!listo, 'la sanción espera al pago que se está decidiendo'); await D1.query('commit'); await p; ok(listo, 'y entra en cuanto termina'); await D2.query('rollback'); }
  } catch (e) { fallas++; console.log(`  ✗ excepción: ${e.stack}`); } finally { await D1.query('rollback').catch(() => {}); await D2.query('rollback').catch(() => {}); if (paso) { await D1.query(`set session_replication_role = replica`); await D1.query(`delete from driver_stripe_accounts where user_id = $1::uuid and stripe_account_id = 'acct_sim_s114'`, [paso]); } await D1.end(); await D2.end(); await C.end(); }
  console.log(`\n${fallas ? '✗' : '✓'} s114-pago-repartidor: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
