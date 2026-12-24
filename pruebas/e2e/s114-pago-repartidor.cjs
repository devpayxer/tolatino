// Seguridad · S-114 (24 dic) · Los pagos a un repartidor, con los archivos REALES (lib/repartidor-dinero.ts, repartidor-freno.ts, repartidor-admin.ts) y el simulador:
//   · cada pago se vuelve a mirar antes de mandarse, también el que espera un reintento: en pausa, en revisión o con lo suyo en disputa espera, tal cual, y el equipo lo ve una vez;
//   · un baneo o una suspensión por seguridad o fraude abre una revisión de 7 días; una leve no toca nada; su saldo no cambia y la persona lo lee;
//   · reanudar lo decide el equipo y lo que esperaba sale una sola vez; un pedido devuelto o una disputa perdida no le quitan nada.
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
  const q = (...a) => enFila(() => conSp(() => C.query(...a))), v1 = async (t, p = []) => (await q(t, p)).rows[0];
  const B = { db: () => ({ query: q }), tx: (f) => enFila(() => conSp(() => f(C))) };
  try {
    // La pasarela de ESTA prueba: cuenta lo que se le manda y puede no contestar, o hacer algo justo después de transferir.
    let mudo = false, alTransferir = null; const mandado = [];
    const { RD, avisados } = M.montar(B, { pasarelaRD: (P) => ({ ...P, pasarela: new Proxy(P.pasarela, { get: (o, k) => k === 'transferir' ? async (x) => { mandado.push(['tr', x.meta.driver_payout]); if (mudo) return { ok: false, codigo: 'red' }; const r = await o.transferir(x); if (alTransferir) { const f = alTransferir; alTransferir = null; await f(); } return r; }
      : k === 'pagarCuentaRepartidor' ? async (x) => { mandado.push(['po', x.meta.driver_payout]); return o.pagarCuentaRepartidor(x); } : typeof o[k] === 'function' ? o[k].bind(o) : o[k] }) }) });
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

    console.log('3 · Un cobro en disputa');
    { const { u, cobro } = await con('Dora'), id = await crear(u), m = (await pago(id)).m;
      const pone = (st) => q(`update disputes set status = $2 where leg_charge_id = $1::bigint`, [cobro, st]);
      await q(`set local session_replication_role = replica`); await q(`insert into disputes (stripe_dispute_id, city_id, leg_charge_id, amount_cents, status, reason) values ($1, 'hzl', $2::bigint, $3, 'needs_response', 'fraudulent')`, [`dp_s114_${cobro}`, cobro, m]);
      await RD.ejecutarPago(id); ok((await pago(id)).st === 'created' && veces(id) === '' && !!(await alerta(u)), 'con lo suyo en disputa espera y el equipo lo ve', await pago(id));
      await pone('lost'); await q(`set local session_replication_role = origin`); await RD.ejecutarPago(id);
      ok((await pago(id)).st === 'in_transit' && (await pago(id)).m === m, 'perdida la disputa, cobra completo: To’Latino absorbe'); }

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
      const F = cargar('apps/web/lib/repartidor-freno.ts', { './zona': cargar('apps/web/lib/zona.ts'), './db': B, './admin': { auditar }, './avisos': avis, './dinero-alertas': alertas });
      await q(`set local session_replication_role = replica`); await q(`update driver_pay_holds set review_by = now() - interval '1 hour' where user_id = $1::uuid`, [u]); await q(`set local session_replication_role = origin`);
      await F.avisarRevision(u); await F.avisarRevision(u); ok(!!(await alerta(u, 'repartidor-vencida')) && (await rev(u)).n === 1, 'pasados los 7 días el equipo recibe otra alerta; nada sale solo');
      const nv = async () => Number((await v1(`select count(*)::int as n from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.subject_id = $1`, [`repartidor-vencida:${u}`])).n), n0 = await nv();
      await q(`set local session_replication_role = replica`); await q(`update money_alerts set at = now() - interval '25 hours' where subject_id = $1`, [`repartidor-vencida:${u}`]); await q(`set local session_replication_role = origin`);
      await F.avisarRevision(u); await F.avisarRevision(u); ok(n0 === 0 && (await nv()) === 1, 'y se le recuerda una vez al día mientras nadie decida', [n0, await nv()]);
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

    console.log('6 · Levantar la sanción');
    { const { u } = await con('Hugo'); await AD.sancionar(S, u, 'suspension_grave', 30, 'Reporte de fraude por aclarar', null); const id = (await v1(`select id::text from driver_sanctions where user_id = $1::uuid`, [u])).id;
      const r = await AD.levantarSancion({ ...S, puede: (a) => a !== 'tx' }, id, 'Fue un error'); ok(r.ok && (await rev(u)).n === 1, 'quien no decide pagos la levanta, y la revisión sigue en la cola', r);
      const k = await con('Iris'); await AD.sancionar(S, k.u, 'suspension_grave', 30, 'Reporte de fraude por aclarar', null); const i2 = (await v1(`select id::text from driver_sanctions where user_id = $1::uuid`, [k.u])).id;
      await AD.levantarSancion(S, i2, 'Fue un error'); ok((await rev(k.u)).n === 0 && dichos(k.u, 'drv_pago_revisado') === 1, 'quien sí los decide cierra las dos cosas'); }

    console.log('7 · La base lo cuida aunque nadie pase por la pantalla');
    { const { u } = await con('Juan'); const no = async (t, p, re) => { try { await q(t, p); return false; } catch (e) { return re.test(e.message); } };
      await q(`insert into driver_sanctions (user_id, city_id, kind, reason, by_user) values ($1::uuid, 'hzl', 'baneo', 'A mano', $2::uuid)`, [u, E1]); ok((await rev(u)).n === 1, 'un baneo escrito a mano también abre la revisión');
      ok(await no(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, stripe_account_id, idempotency_key) values ($1::uuid, null, 'weekly', '2031-W50', 0, null, 'x')`, [u], /en revisión/), 'no nace un pago');
      ok(await no(`update driver_pay_holds set review_by = now() + interval '90 days' where user_id = $1::uuid`, [u], /solo se cierra/) && await no(`delete from driver_pay_holds where user_id = $1::uuid`, [u], /nada se borra/), 'la revisión no se alarga ni se borra'); }
  } catch (e) { fallas++; console.log(`  ✗ excepción: ${e.stack}`); }
  await cola.catch(() => {}); await C.query('rollback').catch(() => {});

  console.log('8 · A la vez: sancionar mientras se decide mandar');
  const D1 = new Client({ connectionString: ENT.DBURL }), D2 = new Client({ connectionString: ENT.DBURL }); await D1.connect(); await D2.connect();
  let paso = null;
  try {
    const u = (await D1.query(`select u.id::text as u from users u where not exists (select 1 from driver_stripe_accounts a where a.user_id = u.id) and not exists (select 1 from staff_members s where s.user_id = u.id) order by u.id limit 1`)).rows[0]?.u, by = (await D1.query(`select user_id::text as u from staff_members where role = 'admin' and status = 'active' order by user_id limit 1`)).rows[0].u;
    // Una cuenta de pagos de paso (las dos conexiones tienen que verla): se quita al final.
    { paso = u; await D1.query(`set session_replication_role = replica`); await D1.query(`insert into driver_stripe_accounts (user_id, city_id, stripe_account_id, simulated) values ($1::uuid, 'hzl', 'acct_sim_s114', true)`, [u]); await D1.query(`set session_replication_role = origin`); await D1.query('begin'); await D1.query(`select 1 from driver_stripe_accounts where user_id = $1::uuid for update`, [u]); await D2.query('begin'); let listo = false;
      const p = D2.query(`insert into driver_sanctions (user_id, city_id, kind, reason, by_user) values ($1::uuid, 'hzl', 'baneo', 'S-114', $2::uuid)`, [u, by]).then(() => { listo = true; });
      await new Promise((r) => setTimeout(r, 400)); ok(!listo, 'la sanción espera al pago que se está decidiendo'); await D1.query('commit'); await p; ok(listo, 'y entra en cuanto termina'); await D2.query('rollback'); }
  } catch (e) { fallas++; console.log(`  ✗ excepción: ${e.stack}`); } finally { await D1.query('rollback').catch(() => {}); await D2.query('rollback').catch(() => {}); if (paso) { await D1.query(`set session_replication_role = replica`); await D1.query(`delete from driver_stripe_accounts where user_id = $1::uuid and stripe_account_id = 'acct_sim_s114'`, [paso]); } await D1.end(); await D2.end(); await C.end(); }
  console.log(`\n${fallas ? '✗' : '✓'} s114-pago-repartidor: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
