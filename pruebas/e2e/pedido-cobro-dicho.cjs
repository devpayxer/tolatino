// 25 dic (dinero) · Un pedido de comida con tarjeta dice lo que pasó con el cobro, y una retención que no llegó a pedido se suelta sin tocar la de otro.
// Con el servidor de verdad (pedir, pedidos, repartidor, cobros, avisos, recibos y la pasarela simulada) contra la base de la prueba, confirmando cada operación:
//   A · cobrado: un solo cobro, «PAGADO» y el recibo al entregar.      B · el banco no contesta: ni recibo ni «cobrado»; cuando el barrido cobra, el recibo sale una vez.
//   C · ya no se deja cobrar: a quien pidió y al negocio, una vez; sin recibo.      D · el aviso que no quedó lo manda el barrido.
//   E · no se guarda: se suelta y el mismo envío retiene de nuevo.     F · la pasarela calla al soltar.   G · se guarda y se pierde la respuesta: la retención sigue.   H · doble toque.
//   P · pasado el plazo decide el negocio: esperar, cobrar en persona o cancelar sin que cuente en su tasa.
//   O · con un «no» claro del banco no sale (restaurante, repartidor, DoorDash) y con otra tarjeta sí.   J · el repartidor propio.   M · el cobro o la cancelación los anota el aviso de la pasarela.
const ENT = require('../lib/entorno.cjs');
const { randomUUID } = require('crypto');
const { cargarApp, baseDelCodigo } = require('../lib/ts-servidor.cjs'); // baseDelCodigo: la conexión del servidor, no la de la prueba
let mal = 0, n = 0;
const ok = (c, t, x) => { n++; if (!c) mal++; console.log(`  ${c ? '✓' : '✗'} ${t}${c ? '' : ` → ${JSON.stringify(x)}`}`); };
(async () => {
  const T = await require('../lib/citas-de-verdad.cjs')({ prefijo: 'pcd' }), { q, v1 } = T;
  const nh = { cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Map([['host', 'pruebas.local']]) };
  const ST = { 'apps/web/lib/db.ts': T.DB, 'next/headers': nh, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, marcarSoloLectura() {} } };
  const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', ST); ST['apps/web/lib/pagos/pasarela.ts'] = PAS;
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, ST), P = PAS.pasarela, lib0 = P.liberar, cob0 = P.cobrar;
  const sinFalla = async () => { await q('drop trigger if exists zz_pcd on operations'); await q('drop function if exists pcd_falla()'); await q('drop sequence if exists pcd_veces'); };
  try {
    await sinFalla();
    const N = await T.negocio('NEG-FOOD', { auto: false, dep: 0 });
    await q(`update businesses set modules_on = '{menu,pedidos,delivery}' where id = $1`, [N]);
    await q(`update business_hours set ranges = '[["00:00","24:00"]]' where business_id = $1`, [N]);
    await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_pickup, auto_accept) values ($1, true, true, true, true, false) on conflict (business_id) do update set pickup = true, delivery = true, pay_card = true, auto_accept = false`, [N]);
    await q(`insert into menu_settings (business_id, last_min) values ($1, 0) on conflict (business_id) do update set last_min = 0`, [N]);
    const sec = (await v1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [N])).id;
    const it = (await v1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, '{"es":"Arroz","en":"Rice"}', 1000, 0, '{pick,dlv}', 'none') returning id::text`, [N, sec])).id;
    const PI = L('pedir'), PD = L('pedidos'), CO = L('cobros'), SC = L('pedido-sin-cobro'), REP = L('repartidor'), RC = await L('margenes').reglaCargos(T.DB.db(), 'hzl'), K = L('margenes-calculo').cargosDe(RC, 1000, true);
    const uno = async (l4) => { const u = await T.persona('Pide'); await q('update users set email = $2, email_verified = true where id = $1', [u, `pcd-${randomUUID().slice(0, 8)}@example.com`]); return [u, await T.tarjeta(u, l4), randomUUID()]; };
    const enviar = (u, pm, clave, mas = {}) => PI.crearPedido(u, { negocio: N, lineas: [{ item: it, ch: {}, q: 1 }], cuando: 'asap', clave, modo: 'pickup', pago: { tipo: 'tarjeta', pm }, regla: RC.regla, visto: { envio: 0, propina: 0, total: 1000 + K.servicio + K.pequeno }, ...mas }, 'pruebas').catch((e) => ({ ok: false, tiro: e.message }));
    const est = async (num, u) => {
      const o = await v1(`select o.id::text, o.status, p.id::text as pid, p.status as pago, s.status as sim, s.captured_cents as cap, p.stripe_payment_intent as pi from operations o left join payments p on p.operation_id = o.id left join sim_intents s on s.id = p.stripe_payment_intent where o.number = $1`, [num]);
      o.recibos = (await q(`select text_body as t from email_outbox where idem_key = 'rcpt-ord-' || $1`, [o.id])).rows.map((x) => x.t);
      o.cli = (await T.avisos(u, num)).filter((x) => x.tpl === 'ord_sin_cobro'); o.neg = (await T.avisos(T.duena, num)).filter((x) => x.tpl === 'biz_ord_sin_cobro');
      o.vista = (await PI.pedidoDe(u, num, 'es')).pago.estado; o.panel = (await CO.pagoDe(o.id, { negocio: N })).estado; return o;
    };
    const paso = (num, p) => PD.cambiarPaso(N, num, p, T.duena), sims = async (pm) => (await q('select id, status from sim_intents where card = $1 order by id', [pm])).rows;
    const cancelado = (pi) => q(`update sim_intents set status = 'canceled' where id = $1`, [pi]);
    const pedido = async (l4) => { const [u, pm, k] = await uno(l4), r = await enviar(u, pm, k); if (!r.ok) throw new Error(`no se pudo pedir: ${JSON.stringify(r)}`); return { u, pm, num: r.numero, ...(await est(r.numero, u)) }; };

    console.log('A · cobrado');
    { const o = await pedido(); await paso(o.num, 'aceptar'); await paso(o.num, 'listo'); await paso(o.num, 'entregado'); const e = await est(o.num, o.u);
      ok(e.pago === 'captured' && e.vista === 'captured' && e.panel === 'captured' && e.cap > 0, 'se cobró una vez y así se ve en los dos lados', e);
      ok(e.recibos.length === 1 && /Pagado con Visa/.test(e.recibos[0]) && !e.cli.length && !e.neg.length, 'el recibo sale al entregar y nadie recibe «no se pudo cobrar»', e); }

    console.log('B · el banco no contesta');
    { const o = await pedido('0404'); await paso(o.num, 'aceptar'); await paso(o.num, 'listo'); await paso(o.num, 'entregado'); let e = await est(o.num, o.u);
      ok(e.pago === 'held' && !e.recibos.length, 'entregado y sin cobrar: no hay recibo', e); ok(!e.cli.length && !e.neg.length && e.vista === 'held', 'todavía se puede cobrar: a nadie se le dice que no', e);
      await q(`update sim_intents set card = replace(card, '_0404_', '_4242_') where id = $1`, [e.pi]); await CO.repararPagos(N); await CO.repararPagos(N); e = await est(o.num, o.u);
      ok(e.pago === 'captured' && e.recibos.length === 1 && /Pagado con Visa/.test(e.recibos[0]), 'cuando el barrido lo cobra, el recibo sale una sola vez', e); }

    console.log('C · la tarjeta ya no se deja cobrar');
    { const o = await pedido(); await cancelado(o.pi); await paso(o.num, 'aceptar'); let e = await est(o.num, o.u);
      ok(e.status === 'confirmed' && e.vista === 'failed' && e.panel === 'failed', 'el pedido sigue en pie y los dos lados dicen que no se cobró', e);
      ok(e.cli.length === 1 && /no se te cobró nada/.test(e.cli[0].body) && e.neg.length === 1 && /otra tarjeta/.test(e.cli[0].body) && /No lo entregues/.test(e.neg[0].body), 'lo saben quien pidió y el negocio', e);
      await paso(o.num, 'listo'); await paso(o.num, 'entregado'); await CO.repararPagos(N); await SC.decirSinCobro(e.id); await SC.barrerSinCobro(); e = await est(o.num, o.u);
      ok(e.status === 'confirmed' && e.cli.length === 1 && e.neg.length === 1 && !e.recibos.length, 'no se entrega, y ni segundo aviso ni recibo', e); }
    { await q('update delivery_settings set auto_accept = true where business_id = $1', [N]); P.cobrar = async (pi, ...a) => { await cancelado(pi); return cob0.call(P, pi, ...a); };
      const o = await pedido(); P.cobrar = cob0; await q('update delivery_settings set auto_accept = false where business_id = $1', [N]);
      ok(o.status === 'confirmed' && o.cli.length === 1 && o.neg.length === 1 && o.vista === 'failed', 'el que se acepta solo, igual', o); }

    console.log('D · el aviso que no quedó');
    { const o = await pedido(); await cancelado(o.pi); await q(`update operations set status = 'confirmed', stage = 'accepted', confirmed_at = now() where id = $1::bigint`, [o.id]); await q(`update payments set failure_code = 'canceled', updated_at = now() where id = $1::bigint`, [o.pid]);
      await Promise.all([SC.barrerSinCobro(), SC.barrerSinCobro(), SC.decirSinCobro(o.id)]); await SC.barrerSinCobro(); const e = await est(o.num, o.u);
      ok(e.cli.length === 1 && e.neg.length === 1, 'el barrido lo manda, y tres a la vez no lo repiten', e); }

    const falla = async (clave) => { await sinFalla(); await q('create sequence pcd_veces'); await q('grant usage on sequence pcd_veces to public');
      await q(`create function pcd_falla() returns trigger language plpgsql as $$ begin if new.client_key = '${clave}' and nextval('pcd_veces') = 1 then raise exception 'prueba: se corto al guardar'; end if; return new; end $$`);
      await q('create trigger zz_pcd before insert on operations for each row execute function pcd_falla()'); };
    const sueltaAbierta = async (pm) => (await q(`select subject_id from money_alerts where kind = 'hold_stuck' and subject_id in (select 'suelta:' || id from sim_intents where card = $1)`, [pm])).rows;
    const cierra = async (t, u, pm, k) => { const o = await v1('select number from operations where client_key = $1', [k]); if (!o) return ok(false, `${t}: hay pedido`, await sims(pm)); const a = await est(o.number, u);
      ok(a.pago === 'held' && a.sim === 'requires_capture', `${t}: su retención está viva`, a); await paso(o.number, 'aceptar'); const e = await est(o.number, u); ok(e.pago === 'captured' && e.cap > 0, `${t}: al aceptar se cobra`, e);
      ok(!(await sims(pm)).some((x) => x.status === 'requires_capture'), `${t}: no queda nada más retenido`, await sims(pm)); return e; };
    console.log('E · no se guarda');
    { const [u, pm, k] = await uno(); await falla(k); const r = await enviar(u, pm, k); ok(!r.ok && (await sims(pm)).every((x) => x.status === 'canceled'), 'se suelta', await sims(pm)); ok((await enviar(u, pm, k)).ok, 'el mismo envío entra después', null); await sinFalla(); await cierra('otra vez', u, pm, k); }
    console.log('F · no se guarda y la pasarela no contesta al soltar');
    { const [u, pm, k] = await uno(); await falla(k); P.liberar = async () => ({ ok: false, codigo: 'red' }); await enviar(u, pm, k); const ab = await sueltaAbierta(pm); P.liberar = lib0; const r = await enviar(u, pm, k); await sinFalla(); ok(ab.length === 1, 'el equipo tiene su alerta', ab);
      if (r.ok) { const e = await cierra('otra vez', u, pm, k); ok(!(await sueltaAbierta(pm)).some((x) => x.subject_id === `suelta:${e?.pi}`), 'la alerta abierta nunca es la de un pedido vivo', await sueltaAbierta(pm)); }
      else ok(!(await sims(pm)).some((x) => x.status === 'requires_capture' && !ab.some((y) => y.subject_id === `suelta:${x.id}`)), 'si no entra, lo retenido tiene su alerta', { r, s: await sims(pm) }); }
    console.log('G · se guarda y se pierde la respuesta');
    { const [u, pm, k] = await uno(), pool = baseDelCodigo(T.DB).db(), con = pool.connect.bind(pool);
      pool.connect = async (...a) => { const c = await con(...a); if (!c || a.length) return c; const q0 = c.query.bind(c), rel = c.release.bind(c); let mio = false;
        c.query = (s, ...r) => { if (typeof s === 'string' && /pedido:/.test(s)) mio = true; if (mio && s === 'commit') { mio = false; return q0('commit').then(() => { throw new Error('prueba: se perdio la respuesta'); }); } return q0(s, ...r); };
        c.release = (...z) => { c.query = q0; c.release = rel; return rel(...z); }; return c; };
      await enviar(u, pm, k); pool.connect = con; const r = await enviar(u, pm, k); ok(r.ok, 'el segundo envío contesta con el mismo pedido', r); await cierra('el pedido guardado', u, pm, k); }
    console.log('H · doble toque, el primero falla');
    for (const lento of [0, 1500]) { const [u, pm, k] = await uno(); await falla(k); P.liberar = async (...a) => { await new Promise((r) => setTimeout(r, lento)); return lib0.apply(P, a); }; const D = await Promise.all([enviar(u, pm, k), enviar(u, pm, k)]); P.liberar = lib0; await sinFalla();
      ok(D.filter((x) => x.ok).length === 1, `entra uno (soltar tarda ${lento} ms)`, D); await cierra(`${lento} ms`, u, pm, k); }

    const GR = L('guardia-retencion'), pool = baseDelCodigo(T.DB).db();
    // Una conexión cuyo commit pierde la respuesta; `tarde`: la base lo confirma ms después de que quien lo pidió ya se dio por cortado.
    const conCorte = async (hace) => { const con = pool.connect.bind(pool);
      pool.connect = async (...a) => { const c = await con(...a); if (!c || a.length) return c; const q0 = c.query.bind(c), rel = c.release.bind(c); let mio = false, espera = null;
        c.query = (s, ...r) => { if (typeof s === 'string' && /pedido:/.test(s)) mio = true; if (mio && s === 'commit') { mio = false; espera = hace(q0); espera.catch(() => undefined); return Promise.reject(new Error('prueba: se perdio la respuesta')); } if (espera && s === 'rollback') return Promise.reject(new Error('prueba: sin conexion')); return q0(s, ...r); };
        c.release = (...z) => { const fin = () => { c.query = q0; c.release = rel; return rel(...z); }; if (espera) espera.then(fin, fin); else return fin(); }; return c; };
      return () => { pool.connect = con; }; };
    const duerme = (ms) => new Promise((r) => setTimeout(r, ms)), cerradas = async (pi) => (await v1(`select count(*)::int as n from money_alerts a join money_alert_notes w on w.alert_id = a.id and w.action = 'resuelta_sola' where a.subject_id = 'suelta:' || $1`, [pi])).n;
    console.log('I · el commit entra tarde, no entra, o no se sabe');
    { const [u, pm, k] = await uno(), quita = await conCorte(async (q0) => { await duerme(900); return q0('commit'); }); await enviar(u, pm, k); quita(); await cierra('el commit que entró 900 ms después', u, pm, k); }
    { const [u, pm, k] = await uno(), quita = await conCorte((q0) => q0('rollback')); const r = await enviar(u, pm, k); quita(); ok(!r.ok && (await sims(pm)).every((x) => x.status === 'canceled'), 'el commit que no entró: se suelta', await sims(pm)); ok((await enviar(u, pm, k)).ok, 'y el mismo envío entra después', null); await cierra('el segundo', u, pm, k); }
    { const [u, pm, k] = await uno(), quita = await conCorte(async (q0) => { await duerme(9000); return q0('commit'); }); await enviar(u, pm, k); quita(); const s = await sims(pm); ok(s.length === 1 && s[0].status === 'requires_capture' && (await sueltaAbierta(pm)).length === 1, 'no se sabe: no se suelta y queda la alerta', s);
      ok(/pi_sim_/.test((await v1(`select detail->>'es' as d from money_alerts where subject_id = 'suelta:' || $1`, [s[0].id])).d) && !/#\d/.test((await v1(`select detail->>'es' as d from money_alerts where subject_id = 'suelta:' || $1`, [s[0].id])).d), 'la alerta nombra la retención, no un pedido que quizá no exista', null);
      await duerme(3000); await GR.cerrarSueltasGuardadas(); ok((await cerradas(s[0].id)) === 1, 'el pedido quedó guardado: el barrido cierra la alerta sola', null); await cierra('el que tardó 9 s', u, pm, k); }
    console.log('K · la misma regla dentro de una transacción que lleva otro');
    for (const [t, fin] of [['tira', () => { throw new Error('prueba'); }], ['devuelve «no»', () => ({ ok: false })]]) { const [u, pm, k] = await uno(); let pi = null;
      await GR.txConRetencion(async (c, g) => { const T0 = await v1('select stripe_account_id as a from stripe_accounts where business_id = $1', [N]); const r = await CO.retenerPedido({ negocio: N, cuenta: T0.a, clave: k, total: 1500, subtotal: 1500, pm, userId: u, numero: 'x' }, c); pi = r.pi; await g.tomar({ pi, que: { es: 'Prueba', en: 'Test' }, monto: 1500, persona: u, negocio: N, llave: r.llave }); await c.query(`update businesses set phone = '+15705550199' where id = $1`, [N]); return fin(); }).catch(() => undefined);
      ok(pi && (await sims(pm)).every((x) => x.status === 'canceled') && (await v1('select phone from businesses where id = $1', [N])).phone !== '+15705550199', `si ${t}, se suelta y no se guarda nada`, await sims(pm)); }
    console.log('L · la retención sale y su respuesta se pierde');
    { const [u, pm, k] = await uno(), I = L('pagos/intento-tarjeta'); const r = await enviar(u, pm, k); const id = (await sims(pm))[0].id; ok(r.ok, 'pedido de referencia', r);
      const viejo = async (kk, uu, pp) => { await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, card, metadata) select $1, amount_cents, fee_cents, destination, 'requires_capture', $2, metadata || jsonb_build_object('tl_intencion', 'card_attempts:' || $3::text) from sim_intents where id = $4`, [`pi_sim_perdida_${kk}`, pp, (await v1(`insert into card_attempts (base_idem, grp, n, user_id, pm, amount_cents, status, sent_at) values ($1, $2, 0, $3::uuid, $4, 1360, 'sin_respuesta', now() - interval '15 minutes') returning id::text`, [`ord-${kk}-${pp.slice(-24)}`, `ord-${kk}-*`, uu, pp])).id, id]); };
      const [u2, pm2, k2] = await uno(); await viejo(k2, u2, pm2); for (let i = 0; i < 10 && (await v1('select status from card_attempts where user_id = $1::uuid', [u2])).status !== 'soltado'; i++) await PAS.barrerSinRespuesta(); /* toma 30 por pasada: en una base con más pendientes, la suya sale en la siguiente */ const s = await sims(pm2), a = await v1('select status from card_attempts where user_id = $1::uuid', [u2]);
      ok(s.length === 1 && s[0].status === 'canceled' && a.status === 'soltado', 'el barrido pregunta, la encuentra y la suelta', { s, a }); const e = await est(r.numero, u); ok(e.sim === 'requires_capture' && e.pago === 'held', 'la de un pedido vivo ni la mira', e); void I; }
    { // El banco retiene y su respuesta se corta de verdad: se guarda el intento en la pasarela y quien lo pidió recibe un corte.
      const q0 = pool.query.bind(pool); let corta = true; pool.query = async (s, ...r) => { const x = await q0(s, ...r); if (corta && typeof s === 'string' && /insert into sim_intents/.test(s)) { corta = false; throw new Error('prueba: se cortó la respuesta del banco'); } return x; };
      const [u, pm, k] = await uno(), r = await enviar(u, pm, k); pool.query = q0; const s = await sims(pm);
      ok(!corta && !r.ok && !r.numero && s.length === 1 && s[0].status === 'requires_capture', 'se cortó con el dinero ya retenido y sin pedido', { corta, r, s });
      await PAS.barrerSinRespuesta(); ok((await sims(pm))[0].status === 'requires_capture', 'antes de 10 minutos el barrido no la toca: la persona puede volver', await sims(pm));
      await q(`update card_attempts set sent_at = now() - interval '15 minutes' where user_id = $1::uuid`, [u]); for (let i = 0; i < 10 && (await sims(pm))[0].status !== 'canceled'; i++) await PAS.barrerSinRespuesta(); ok((await sims(pm))[0].status === 'canceled', 'después la encuentra y la suelta', await sims(pm));
      ok((await enviar(u, pm, k)).ok && (await sims(pm)).filter((x) => x.status === 'requires_capture').length === 1, 'y el mismo envío entra con una sola retención', await sims(pm)); }
    { const [u, pm, k] = await uno(), cta = (await v1('select stripe_account_id as a from stripe_accounts where business_id = $1', [N])).a, c0 = await pool.connect(); await c0.query('begin'); const r = await CO.retenerPedido({ negocio: N, cuenta: cta, clave: k, total: 1500, subtotal: 1500, pm, userId: u, numero: 'x' }, c0); await c0.query('rollback'); c0.release();
      const vivo = await pedido(), hace = (quien) => q(`update card_attempts set sent_at = now() - interval '15 minutes' where user_id = $1::uuid`, [quien]); await hace(u); await hace(vivo.u); await PAS.barrerSinRespuesta();
      const e = await est(vivo.num, vivo.u); ok(r.ok && (await sims(pm))[0].status === 'canceled' && e.sim === 'requires_capture', 'el proceso murió entre retener y guardar: se suelta, y la de un pedido guardado no', { s: await sims(pm), e }); }
    console.log('N · dos envíos comparten la retención: uno la suelta y el otro la guarda');
    { const cta = (await v1('select stripe_account_id as a from stripe_accounts where business_id = $1', [N])).a;
      const suelta = async () => { const [u, pm, k] = await uno(), c0 = await pool.connect(); await c0.query('begin'); const r = await CO.retenerPedido({ negocio: N, cuenta: cta, clave: k, total: 1500, subtotal: 1500, pm, userId: u, numero: 'x' }, c0); await c0.query('rollback'); c0.release(); return { pm, r: { pi: r.pi, que: { es: 'Prueba', en: 'Test' }, monto: 1500, persona: u, negocio: N, llave: r.llave } }; };
      const estado = async (pi) => (await v1('select status from sim_intents where id = $1', [pi])).status;
      const a = await suelta(), c1 = await pool.connect(), g1 = GR.guardia(c1); await c1.query('begin'); await g1.tomar(a.r); await CO.soltarSuelta(a.r.pi, { ...a.r, sinGuardar: true }); let tiro = null; try { await g1.guardar(); } catch (e) { tiro = String(e.message); await g1.fallo(); } c1.release();
      ok(/se está soltando/.test(tiro || '') && (await estado(a.r.pi)) === 'canceled', 'soltada primero: el otro no se guarda con ella', tiro);
      const ref = await pedido(), b = await suelta(), c2 = await pool.connect(), g2 = GR.guardia(c2); await c2.query('begin'); await g2.tomar(b.r); await c2.query(`select pg_advisory_xact_lock(hashtext($1))`, [CO.candadoRetencion(b.r.pi)]);
      await L('acceso-db').ponerAcceso(c2, { sistema: 'cobros' }); /* guarda como el servidor: diciendo quién pide */ let acabo = false; const s = CO.soltarSuelta(b.r.pi, { ...b.r, sinGuardar: true }).then((x) => { acabo = true; return x; }); await duerme(700); const antes = [acabo, await estado(b.r.pi)];
      const u2 = await c2.query('update payments set stripe_payment_intent = $2 where id = $1::bigint', [ref.pid, b.r.pi]); await c2.query('commit'); c2.release(); const fin = await s;
      ok(!antes[0] && antes[1] === 'requires_capture' && u2.rowCount === 1 && fin.e === 'retenida' && (await estado(b.r.pi)) === 'requires_capture', 'guardándose en ese instante: se espera, se ve y no se suelta', { antes, fin, u2: u2.rowCount }); }
    console.log('M · lo anota el aviso de la pasarela');
    { const SE = L('stripe-eventos'), ev = (type, id) => SE.aplicar({ id: `evt_${randomUUID()}`, type, created: Math.floor(Date.now() / 1000), livemode: false, data: { object: { id } } }), CP = L('como-se-pago');
      const lista = async (id) => CP.comoSePago({ c: (await v1(`select ${CP.COBRO_SQL} as c from operations o where o.id = $1::bigint`, [id])).c, pm: 'app', en: 'vivo', delivery: false }, (es) => es);
      const o = await pedido('0404'); await paso(o.num, 'aceptar'); await paso(o.num, 'listo'); await paso(o.num, 'entregado'); await ev('payment_intent.succeeded', o.pi); await ev('payment_intent.succeeded', o.pi); let e = await est(o.num, o.u);
      ok(e.pago === 'captured' && e.recibos.length === 1, 'cobrado por el aviso: el recibo sale, una vez', e);
      // El vigilante mira las que tienen más de 3 minutos: se le pone la edad y se le deja mirar hasta que le toque a esta.
      const VI = L('cobro-dicho'), mira = async (z) => { await q(`update payments set held_at = now() - interval '1 hour' where id = $1::bigint`, [z.pid]); for (let i = 0; i < 60 && (await v1(`select hold_checked_at as h from payments where id = $1::bigint`, [z.pid])).h === null; i++) await VI.vigilarRetenciones(); };
      const c = await pedido('0404'); await paso(c.num, 'aceptar'); await cancelado(c.pi); await ev('payment_intent.canceled', c.pi); await ev('payment_intent.canceled', c.pi); await mira(c); await SC.barrerSinCobro(); e = await est(c.num, c.u);
      const gen = (await T.avisos(c.u, c.num)).filter((x) => /^cobro_/.test(x.tpl)).length + (await T.avisos(T.duena, c.num)).filter((x) => x.tpl === 'biz_cobro_no').length; ok(!gen, 'y no le llega además el aviso general', gen);
      ok(e.vista === 'failed' && e.panel === 'failed' && e.cli.length === 1 && e.neg.length === 1 && !e.recibos.length && (await lista(c.id)) === 'NO SE PUDO COBRAR', 'cancelada la retención de un pedido aceptado: los dos lados lo dicen y a cada quien le llega una vez', e);
      const d = await pedido('0404'); await paso(d.num, 'aceptar'); await paso(d.num, 'listo'); await paso(d.num, 'entregado'); await cancelado(d.pi); await ev('payment_intent.canceled', d.pi); await SC.barrerSinCobro(); e = await est(d.num, d.u);
      ok(e.pago === 'released' && e.vista === 'failed' && e.cli.length === 1 && e.neg.length === 1, 'cancelada la de uno ya entregado: también se dice, una vez', e);
      // S-150 · Y el equipo de dinero tiene su alerta, que no se cierra sola al quedar suelta.
      await L('dinero-alertas').cerrarAlertasResueltas(); const ale = (await q(`select (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'cobrar:' || $1::text`, [d.pid])).rows;
      ok(ale.length === 1 && !/^resuelta/.test(ale[0].ult ?? ''), 'y el equipo de dinero tiene una alerta abierta', ale);
      const s = await pedido(); await cancelado(s.pi); await ev('payment_intent.canceled', s.pi); await mira(s); e = await est(s.num, s.u); const solto = (await T.avisos(s.u, s.num)).filter((x) => x.tpl === 'cobro_solto').length;
      ok(e.status === 'pending' && !e.cli.length && !e.neg.length && solto === 1, 'la de una solicitud sin aceptar: sigue en pie y se le dice que lo retenido se soltó', { e, solto });
      // Un encargo sin aceptar: al aceptarlo se cancelaría, así que a nadie se le dice que se pongan de acuerdo después.
      const g = await pedido(); await q(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until, modo) select o.id, o.business_id, o.city_id, current_date + 3, now() + interval '2 days', now() + interval '1 day', 'pickup' from operations o where o.number = $1`, [g.num]);
      await cancelado(g.pi); await ev('payment_intent.canceled', g.pi); await mira(g); const ga = await T.avisos(g.u, g.num), gn = (await q(`select body as b from notifications where ref_id = $1 and tpl = 'biz_cobro_no'`, [g.num])).rows;
      ok(!ga.some((x) => x.tpl === 'cobro_solto') && ga.filter((x) => x.tpl === 'cobro_no' && /pídelo otra vez con otra/.test(JSON.stringify(x))).length === 1 && gn.length >= 1 && gn.every((x) => /se cancela solo/.test(x.b) && !/ponte de acuerdo/.test(x.b)), 'la de un encargo sin aceptar: el cliente lee que lo pida otra vez, y el negocio que al aceptarlo se cancela', { ga, gn }); }
    console.log('O · con la tarjeta muerta no sale, y con otra sí');
    { process.env.TOLATINO_DRIVE_SIMULADOR = '1';
      const OT = L('otra-tarjeta'), SE = L('stripe-eventos'), DD = L('drive-despacho'), rep = await T.persona('Rolo');
      const did = (await v1(`insert into delivery_drivers (business_id, user_id, display_name, status) values ($1, $2, 'Rolo', 'active') returning id::text`, [N, rep])).id;
      const muere = async (o) => { await cancelado(o.pi); await SE.aplicar({ id: `evt_${randomUUID()}`, type: 'payment_intent.canceled', created: Math.floor(Date.now() / 1000), livemode: false, data: { object: { id: o.pi } } }); };
      const st = async (o) => v1('select status, stage from operations where id = $1::bigint', [o.id]);
      const envio = async (o, conRep) => q(`update operations set mode = 'delivery', driver_id = $2::bigint where id = $1::bigint`, [o.id, conRep ? did : null]);
      const nada = (r) => !r.ok && /pago/.test(r.msg.es) && /payment/.test(r.msg.en), puertas = {
        'recoger en el local': { prep: async (o) => { await paso(o.num, 'listo'); }, sale: (o) => paso(o.num, 'entregado'), fin: 'done' },
        'el restaurante lo manda': { prep: (o) => envio(o, false), sale: (o) => paso(o.num, 'encamino'), fin: 'confirmed' },
        'el restaurante lo cierra sin mandarlo': { prep: (o) => envio(o, false), sale: (o) => paso(o.num, 'entregado'), fin: 'done' },
        'el repartidor lo recoge': { prep: (o) => envio(o, true), sale: (o) => REP.pasoRepartidor(rep, o.num, 'recogi'), fin: 'confirmed' } };
      for (const [t, d] of Object.entries(puertas)) {
        const o = await pedido('0404'); await paso(o.num, 'aceptar'); await d.prep(o); const a = await st(o); await muere(o);
        const r = await d.sale(o), b = await st(o), e = await est(o.num, o.u); ok(nada(r) && b.status === 'confirmed' && b.stage === a.stage && e.cap === 0, `${t}: no sale`, { r, a, b });
        if (/repartidor/.test(t)) ok(!/\$|tarjeta|banco/.test(r.msg.es), 'y al repartidor no se le habla de montos ni de la tarjeta', r);
        ok(e.cli.length === 1 && e.neg.length === 1, `${t}: lo saben los dos, una vez`, { c: e.cli.length, n: e.neg.length });
        const pm2 = await T.tarjeta(o.u), f = await OT.faltaTarjeta({ usuario: o.u }, o.num), D = await Promise.all([OT.pagarConOtra(o.u, o.num, pm2, f), OT.pagarConOtra(o.u, o.num, pm2, f)]), e2 = await est(o.num, o.u);
        ok(f > 0 && D.some((x) => x.ok) && e2.pago === 'captured' && e2.cap === f && (await sims(pm2)).filter((x) => x.status === 'succeeded').length === 1 && (await sims(pm2)).every((x) => x.status !== 'requires_capture'), `${t}: con otra tarjeta se cobra una sola vez, lo mismo`, { f, D, e2, s: await sims(pm2) });
        const r2 = await d.sale(o), c = await st(o); ok(r2.ok && c.status === d.fin && (d.fin === 'done' || c.stage === 'on_the_way'), `${t}: y ya sale`, { r2, c }); }
      { const o = await pedido('0404'); await paso(o.num, 'aceptar'); await envio(o, false); await muere(o); const m = await DD.mandarDrive(o.id, 'siempre'), n0 = (await v1('select count(*)::int as n from drive_deliveries where operation_id = $1::bigint', [o.id])).n;
        ok(!m.ok && m.motivo === 'sin_cobro' && !m.panel && n0 === 0, 'DoorDash: no se le pide', m); const pm2 = await T.tarjeta(o.u); await OT.pagarConOtra(o.u, o.num, pm2, await OT.faltaTarjeta({ usuario: o.u }, o.num));
        const m2 = await DD.mandarDrive(o.id, 'siempre'); ok(m2.ok || m2.motivo !== 'sin_cobro', 'DoorDash: pagado con otra, ya no lo frena el cobro', m2); }
      { const o = await pedido('0404'); await paso(o.num, 'aceptar'); await envio(o, true); await REP.pasoRepartidor(rep, o.num, 'recogi'); await muere(o); const r = await REP.pasoRepartidor(rep, o.num, 'entregado');
        ok(r.ok && (await st(o)).status === 'done', 'el que ya iba en camino se termina', r); }
      { const o = await pedido('0404'); await paso(o.num, 'aceptar'); await paso(o.num, 'listo'); const r = await paso(o.num, 'entregado'); ok(r.ok, 'si el banco solo no contesta, sale: el barrido lo cobra', r); }
      { const o = await pedido('0404'); await paso(o.num, 'aceptar'); await muere(o); await paso(o.num, 'entregado'); const f = await OT.faltaTarjeta({ usuario: o.u }, o.num), otro = await T.persona('Otra'), pmO = await T.tarjeta(otro);
        const mala = await OT.pagarConOtra(o.u, o.num, await T.tarjeta(o.u, '0002'), f), ajena = await OT.pagarConOtra(otro, o.num, pmO, f), menos = await OT.pagarConOtra(o.u, o.num, await T.tarjeta(o.u), f - 100);
        ok(!mala.ok && !ajena.ok && !menos.ok && (await est(o.num, o.u)).cap === 0 && (await OT.faltaTarjeta({ usuario: o.u }, o.num)) === f, 'ni una rechazada, ni otra persona, ni un monto que no se vio', { mala, ajena, menos });
        const cx = await L('pedido-cancelar').cancelarAceptadoNegocio({ negocio: N, numero: o.num, userId: T.duena, motivo: 'cierre', texto: null, puedeDrive: true }); ok(cx.ok && (await st(o)).status === 'cancelled' && !(await est(o.num, o.u)).cap, 'o el negocio lo cancela, sin cobro', cx);
        ok((await OT.faltaTarjeta({ usuario: o.u }, o.num)) === 0, 'y ya no se le pide otra tarjeta', null); }
      { const o = await pedido('0404'); await paso(o.num, 'aceptar'); await muere(o); await paso(o.num, 'entregado'); const r = await OT.pagarConOtra(o.u, o.num, await T.tarjeta(o.u, '0404'), await OT.faltaTarjeta({ usuario: o.u }, o.num)), av = (await T.avisos(T.duena, o.num)).filter((x) => x.tpl === 'biz_otra_tarjeta');
        ok(r.ok && av.length === 1 && /todavía no confirma/.test(av[0].body) && !/se cobraron/.test(av[0].body), 'con otra tarjeta y el banco callado: «todavía no confirma», no «se cobró»', { r, av }); }
      { const o = await pedido('0404'); await paso(o.num, 'aceptar'); const nuevo = `pi_sim_nuevo_${randomUUID().slice(0, 12)}`; // mientras se pregunta por la de antes, la persona puso otra: ese «no» no es de la nueva
        P.cobrar = async () => { await q('update payments set stripe_payment_intent = $2 where id = $1::bigint', [o.pid, nuevo]); return { ok: false, codigo: 'canceled' }; }; const r = await CO.cobrarOperacion(o.id); P.cobrar = cob0;
        const x = await v1(`select failure_code as f, (select count(*)::int from money_alerts where kind = 'hold_stuck' and subject_id = 'cobrar:' || p.id and created_at > now() - interval '1 minute') as a from payments p where id = $1::bigint`, [o.pid]);
        ok(!r.ok && x.f !== 'canceled' && x.a === 0 && !(await est(o.num, o.u)).cli.length, 'el «no» de la tarjeta de antes no alerta ni avisa sobre la nueva', { r, x }); await q('update payments set stripe_payment_intent = $2 where id = $1::bigint', [o.pid, o.pi]); }
      { const o = await pedido('0404'); await paso(o.num, 'aceptar'); await muere(o); await paso(o.num, 'entregado'); const f = await OT.faltaTarjeta({ usuario: o.u }, o.num); P.cobrar = async (pi, ...a) => { await cancelado(pi); return cob0.call(P, pi, ...a); };
        const r = await OT.pagarConOtra(o.u, o.num, await T.tarjeta(o.u), f); P.cobrar = cob0; const e = await est(o.num, o.u), s = await paso(o.num, 'entregado');
        ok(!r.ok && e.cli.length === 2 && e.neg.length === 2 && nada(s) && (await OT.faltaTarjeta({ usuario: o.u }, o.num)) === f, 'la segunda tarjeta tampoco se deja: se dice otra vez y sigue sin salir', { r, c: e.cli.length, n: e.neg.length, s }); }
      console.log('P · el cliente no pone otra tarjeta a tiempo');
      const VI = L('cobro-dicho'), mira = async (z) => { await q(`update payments set held_at = now() - interval '1 hour' where id = $1::bigint`, [z.pid]); for (let i = 0; i < 60 && (await v1(`select hold_checked_at as h from payments where id = $1::bigint`, [z.pid])).h === null; i++) await VI.vigilarRetenciones(); };
      const vence = async (o) => { const c = await T.DB.db().connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); const r = await c.query(`update notif_once set at = now() - interval '11 minutes' where key = 'ord_sin_cobro:' || $1 || ':' || $2 || ':' || $3`, [o.id, o.pi, o.u]); await c.query('commit'); if (r.rowCount !== 1) throw new Error('el plazo no empezó'); } finally { c.release(); } };
      const audita = async () => undefined, enPersona = (o) => OT.cobrarEnPersona(N, o.num, T.duena, audita);
      const muerto = async (prep) => { const o = await pedido('0404'); await paso(o.num, 'aceptar'); if (prep) await prep(o); await muere(o); await mira(o); return o; }, det = async (o) => (await PD.pedidoNegocio(N, o.num)).sinCobro, CX = L('pedido-cancelar'), sinRep = await T.persona('Fuera');
      const cancela = (o, motivo) => CX.cancelarAceptadoNegocio({ negocio: N, numero: o.num, userId: T.duena, motivo, texto: null, puedeDrive: true }), tasa = async () => Number((await v1('select cancelados as n from tasa_cancelacion_negocio($1, 30)', [N])).n);
      ok(K.servicio + K.pequeno > 0, 'el pedido con tarjeta lleva cargos de la app', K); // en persona no van
      for (const [t, prep, modo, sale] of [['para recoger', null, 'local', (o) => paso(o.num, 'entregado')], ['con el repartidor del negocio', (o) => envio(o, true), 'entrega', (o) => REP.pasoRepartidor(rep, o.num, 'recogi')]]) {
        const o = await muerto(prep), a = await det(o), antes = await enPersona(o), cx0 = await cancela(o, 'sin_pago'); ok(a && !a.decide && a.hasta && !antes.ok && !cx0.ok && (await st(o)).status === 'confirmed', `${t}: dentro del plazo no se cobra en persona ni se cancela por eso`, { a, antes, cx0 });
        if (prep) { const m = (await REP.misEntregas(rep)).find((x) => x.numero === o.num); ok(m?.espera === true && m.efectivo === null, 'el repartidor lee que espere', m); }
        await vence(o); await SC.barrerSinCobro(); await SC.barrerSinCobro(); const av = (await T.avisos(T.duena, o.num)).filter((x) => x.tpl === 'biz_ord_sin_cobro'), b = await det(o);
        ok(b.decide && b.persona && av.length === 2 && av.some((x) => /decide/.test(x.body)), `${t}: pasado el plazo el negocio recibe un aviso más, uno solo, y decide`, { b, av });
        { const todo = await PD.pedidoNegocio(N, o.num), x = PD.sinLoDeCobros(todo); ok(todo.pago.ultimos4 && todo.pago.monto > 0 && todo.sinCobro.enPersona > 0 && x.pago.estado === 'failed' && x.sinCobro.decide && ![x.pago.ultimos4, x.pago.marca, x.pago.monto, x.pago.devuelto, x.pago.banco, x.pago.id, x.sinCobro.enPersona].some(Boolean), `${t}: a quien no lleva Cobros no le llega la tarjeta ni el monto, y sí que no salga`, { todo: todo.pago, x: x.pago, s: x.sinCobro }); }
        const D = await Promise.all([enPersona(o), enPersona(o)]), op = await v1('select pay_mode, total_cents - service_fee_cents - small_order_fee_cents as t, total_cents as antes from operations where id = $1::bigint', [o.id]), s = (await v1('select status from sim_intents where id = $1', [o.pi])).status, cli = (await T.avisos(o.u, o.num)).filter((x) => x.tpl === 'ord_sin_cobro');
        ok(D.filter((x) => x.ok).length === 1 && D.find((x) => x.ok).monto === op.t && b.enPersona === op.t && op.antes - op.t === K.servicio + K.pequeno && op.pay_mode === modo && s === 'canceled' && cli.length === 2 && cli.some((x) => /en efectivo|en el local/.test(x.body) && [op.antes, op.t].every((c) => x.body.includes(`$${(c / 100).toFixed(2).replace(/\.00$/, '')}`))), `${t}: se cobra en persona, una vez, sin los cargos de la app, y el cliente lee lo que falló y lo que paga`, { D, op, s, cli });
        const f = await OT.faltaTarjeta({ usuario: o.u }, o.num), otra = await OT.pagarConOtra(o.u, o.num, await T.tarjeta(o.u), op.t), v = await PI.pedidoDe(o.u, o.num, 'es'); ok(f === 0 && !otra.ok && v.pago === null && v.servicio === null && v.pequeno === null && Math.round(Number(v.total.replace(/[^\d.]/g, '')) * 100) === op.t && (await PD.pedidoNegocio(N, o.num)).amt === op.t && (await CO.pagoDe(o.id, { negocio: N })) === null, `${t}: y ya no se le cobra a ninguna tarjeta`, { f, otra, p: v.pago });
        { const eq = { id: T.duena, cities: [], puede: (k) => k === 'tx' }, b2 = JSON.stringify(await L('admin-buscar').buscarTodo(eq, o.num)), usd = (c) => `$${(c / 100).toFixed(2)}`; ok(b2.includes(o.num) && b2.includes(usd(op.t)) && !b2.includes(usd(op.antes)), `${t}: el equipo también lee lo que se paga`, { b2, ...op }); }
        if (prep) { const m = (await REP.misEntregas(rep)).find((x) => x.numero === o.num); ok(m?.espera === false && m.efectivo === op.t, 'el repartidor lee cuánto cobra', m); }
        const r = await sale(o); ok(r.ok, `${t}: y ya sale`, r); }
      { const o = await muerto(); await vence(o); const f = await OT.faltaTarjeta({ usuario: o.u }, o.num), pm2 = await T.tarjeta(o.u), [a, b] = await Promise.all([OT.pagarConOtra(o.u, o.num, pm2, f), enPersona(o)]), op = await v1('select pay_mode from operations where id = $1::bigint', [o.id]), cobr = (await sims(pm2)).filter((x) => x.status === 'succeeded').length, vivas = (await sims(pm2)).filter((x) => x.status === 'requires_capture').length;
        ok(a.ok !== b.ok && !vivas && (a.ok ? op.pay_mode === 'app' && cobr === 1 : op.pay_mode === 'local' && cobr === 0), 'la otra tarjeta y «en persona» a la vez: solo una', { a, b, op, cobr, vivas }); }
      { const o = await muerto(); await vence(o); const f = await OT.faltaTarjeta({ usuario: o.u }, o.num), r = await OT.pagarConOtra(o.u, o.num, await T.tarjeta(o.u), f), cx = await cancela(o, 'sin_pago'); ok(r.ok && !cx.ok && (await st(o)).status === 'confirmed', 'esperar vale: paga después del plazo, y ya no se cancela por eso', { r, cx }); }
      { const t0 = await tasa(), o = await muerto(); await vence(o); const cx = await cancela(o, 'sin_pago'), t1 = await tasa(), o2 = await muerto(), cx2 = await cancela(o2, 'cierre'), t2 = await tasa(); ok(cx.ok && t1 === t0 && cx2.ok && t2 === t0 + 1, 'cancelarlo por eso no cuenta en su tasa; por otro motivo, sí', { cx, t0, t1, t2 });
        // Lo cierra el reloj: nadie lo sacó porque no debía salir. Lo dice así a los dos y no cuenta en su tasa; con la tarjeta bien, sí cuenta.
        { const PC = L('pedido-cancelar'), PT = L('pedido-tarde'), PN = L('pedidos'), porHora = async (y) => { const c = await T.DB.db().connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`update operations set promised_at = now() - interval '9 hours', ready_at = now() - interval '9 hours', confirmed_at = now() - interval '10 hours' where id = $1::bigint`, [y.id]); await c.query('commit'); } finally { c.release(); }
            await q(`insert into operation_delays (operation_id, business_id, city_id, warned_at) values ($1::bigint, $2, 'hzl', now() - interval '8 hours') on conflict (operation_id) do update set warned_at = excluded.warned_at`, [y.id, N]); return PC.cancelarTardeSolo(y.num); };
          const v = await pedido(), t3 = await tasa(); await paso(v.num, 'aceptar'); const z = await muerto(), rz = await porHora(z), t4 = await tasa(), rv = await porHora(v), t5 = await tasa(), mz = await v1('select cancel_reason as m from operations where id = $1::bigint', [z.id]), mv = await v1('select cancel_reason as m from operations where id = $1::bigint', [v.id]);
          ok(rz.ok && rv.ok && mz.m === 'sin_pago' && mv.m === 'sin_listo' && t4 === t3 && t5 === t3 + 1, 'el que cierra el reloj con la tarjeta sin cobrar dice eso y no cuenta; con la tarjeta bien, sí', { rz, rv, mz, mv, t3, t4, t5 });
          const ac = (await T.avisos(z.u, z.num)).filter((x) => x.tpl === 'ord_cx_tarde'), an = (await T.avisos(T.duena, z.num)).filter((x) => x.tpl === 'biz_cx_tarde'), ct = await PT.cierreTarde({ usuario: z.u }, z.num), pn = await PN.pedidoNegocio(N, z.num);
          ok(ac.length === 1 && /no se pudo cobrar tu tarjeta/.test(ac[0].body) && an.length === 1 && /no se pudo cobrar la tarjeta/.test(an[0].body) && ct?.cliente.m === 'sin_pago' && pn.cierreTarde?.m === 'sin_pago' && !/tu tarjeta|your card/i.test(JSON.stringify(pn.tl)) && /cobrar la tarjeta/.test(JSON.stringify(pn.tl)), 'y lo leen igual los dos, en el aviso y en el pedido', { ac, an, ct, pn: pn.cierreTarde, tl: pn.tl }); }
        ok((await T.avisos(o.u, o.num)).some((x) => x.tpl === 'ord_cx_neg' && /No se pudo cobrar tu tarjeta/i.test(x.body)), 'y el cliente lee por qué', await T.avisos(o.u, o.num)); }
      // KU · Al repartidor fijo que iba por él: que ya no hay que entregarlo y que su pago lo ve con el negocio, en el aviso y en su app, y nada del cobro ni de quien pidió. Por otro motivo, el aviso de siempre.
      { const gana = async () => JSON.stringify(await REP.misGanancias(rep)), libro = async () => (await v1('select count(*)::int as n from driver_ledger where user_id = $1::uuid', [rep])).n, g0 = await gana(), l0 = await libro();
        const o = await muerto((z) => envio(z, true)); await vence(o); const cx = await cancela(o, 'sin_pago'), o2 = await muerto((z) => envio(z, true)), cx2 = await cancela(o2, 'cierre');
        const a = await T.avisos(rep, o.num), b = await T.avisos(rep, o2.num), app = await REP.misCanceladosSinPago(rep), en = await v1(`select body->>'en' as b from notif_templates where key = 'drv_cx_viaje'`);
        ok(cx.ok && a.length === 1 && a[0].tpl === 'drv_cx_viaje' && new RegExp(`Se canceló el pedido #${o.num} de .+\\. Ya no hay que entregarlo\\. Tu pago lo ves con el negocio\\.$`).test(a[0].body) && !/tarjeta|cobr|\$|cliente/i.test(a[0].body) && /Your pay is between you and the business\.$/.test(en.b) && !/card|charge|client|customer/i.test(en.b), 'el repartidor fijo lee que ya no hay que entregarlo y que su pago lo ve con el negocio, y nada de la tarjeta', { cx, a, en });
        ok(app.some((x) => x.n === o.num) && !app.some((x) => x.n === o2.num) && !(await REP.misEntregas(rep)).some((x) => x.numero === o.num && x.status === 'confirmed') && !(await REP.misCanceladosSinPago(sinRep)).some((x) => x.n === o.num), 'su app también, solo la suya y solo la de ese motivo', app);
        ok(cx2.ok && b.length === 1 && b[0].tpl === 'drv_ord_cx' && !/Tu pago/.test(b[0].body), 'cancelado por otra cosa: el aviso de siempre', { cx2, b });
        ok(g0 === await gana() && l0 === await libro(), 'y ese viaje no suma nada en sus ganancias ni en el libro', { g0, l0 }); }
      { await q(`update delivery_settings set who = 'external' where business_id = $1`, [N]); const o = await muerto((z) => envio(z, false)); await vence(o); const b = await det(o), r = await enPersona(o); ok(b.decide && !b.persona && !r.ok, 'con una app de fuera no hay a quién pagarle: no se ofrece ni entra', { b, r }); await q(`update delivery_settings set who = 'team' where business_id = $1`, [N]);
        const ajeno = await OT.cobrarEnPersona('otro-negocio', o.num, sinRep, audita); ok(!ajeno.ok, 'otro negocio no lo toca', ajeno); }
      { const o = await muerto(); await vence(o); P.liberar = async () => ({ ok: false, codigo: 'red' }); const r = await enPersona(o); P.liberar = lib0; const op = await v1('select pay_mode from operations where id = $1::bigint', [o.id]); ok(r.ok || op.pay_mode === 'app', 'si el banco calla al soltar, no se manda a pagar otra vez', { r, op }); }
      delete process.env.TOLATINO_DRIVE_SIMULADOR; }
    console.log('J · el repartidor propio');
    { const [u, pm, k] = await uno('0404'), r = await enviar(u, pm, k), e0 = await est(r.numero, u), rep = await T.persona('Rita');
      const d = (await v1(`insert into delivery_drivers (business_id, user_id, display_name, status) values ($1, $2, 'Rita', 'active') returning id::text`, [N, rep])).id;
      await q(`update operations set status = 'confirmed', stage = 'on_the_way', mode = 'delivery', confirmed_at = now(), driver_id = $2::bigint where id = $1::bigint`, [e0.id, d]);
      const x = (await REP.misEntregas(rep)).find((y) => y.numero === r.numero); ok(x && x.sinCobrar === true && x.efectivo === null, 'sin cobrar todavía: no le dice «pagado»', x);
      await q(`update sim_intents set card = replace(card, '_0404_', '_4242_') where id = $1`, [e0.pi]); await CO.cobrarOperacion(e0.id); const y = (await REP.misEntregas(rep)).find((z) => z.numero === r.numero); ok(y && y.sinCobrar === false && y.pagado, 'cobrado: ya lo dice', y); }
  } catch (e) { mal++; console.log('  ✗ se cortó:', e.stack); } finally { P.liberar = lib0; P.cobrar = cob0; await sinFalla().catch(() => undefined); await T.cerrar(); }
  console.log(mal ? `pedido-cobro-dicho: ${mal} de ${n} mal` : `pedido-cobro-dicho: ${n} bien`); process.exit(mal ? 1 : 0);
})();
