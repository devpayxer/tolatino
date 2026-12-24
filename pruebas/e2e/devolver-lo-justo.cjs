// 24 dic · Seguridad · S-95 · Cuánto queda por devolver de un cobro lo dice una sola función (0612 y lib/cobro-queda.ts), y a la persona siempre le vuelve lo justo.
//   Cobro de $30 y una devolución nuestra mandada: el aviso de Stripe llega antes de cerrarla, repetido, después o nunca; $9 y $15; más una hecha desde el panel de Stripe.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/devolver-lo-justo.cjs [--todo: sigue tras un rojo] [--solo comida,encargo,…]
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
const TODO = process.argv.includes('--todo'), SOLO = process.argv.includes('--solo') ? process.argv[process.argv.indexOf('--solo') + 1].split(',') : null, va = (k) => !SOLO || SOLO.includes(k);
let n = 0, mal = 0;
const ok = (x, m) => { n++; if (x) return console.log('  ✓', m); mal++; console.log('  ✗', m); if (!TODO) throw new Error('ASSERT ' + m); };
const app = (f) => cargarApp(`apps/web/lib/${f}.ts`);
(async () => {
  const CO = app('cobros'), ST = app('stripe-eventos'), { pasarela } = app('pagos/pasarela'), { db, tx } = app('db'), { ponerAcceso } = app('acceso-db'), DS = app('devolucion-sola');
  const persona = (nom) => sql(`insert into users (phone, first_name, phone_verified_at) values ('+1${telLibre()}', '${nom}', now()) returning id`).split('\n')[0];
  const U = persona('Rosa'), DUENO = persona('Duena');
  const negocio = (base) => { const id = negocioSinDueno(base, 'Justo').id; sql(`insert into business_members (business_id, user_id, kind, display_name, status) values ('${id}', '${DUENO}', 'owner', 'Duena', 'active') on conflict do nothing`); return id; };
  const BIZ = negocio('barberia-el-primo');
  let seq = Number(String(Date.now()).slice(-7));
  /* Una operación con $30 cobrados en la app. */
  const nace = ({ kind = 'appointment', biz = BIZ, pago = kind === 'appointment' ? 'deposit' : 'full', st = 'confirmed', detalle = null, stage = null, mode = null, det = {}, total = 3000 } = {}) => {
    const num = kind === 'appointment' ? 'C-' + sql(`select nextval('operations_appt_seq')`) : (kind === 'market_order' ? 'M-8' : '8') + String(++seq).padStart(8, '0');
    const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, sent_at, confirmed_at, is_test)
      values ('${num}', '${kind}', 'hzl', '${biz}', '${U}', '${st}', ${detalle ? `'${detalle}'` : 'null'}, ${stage ? `'${stage}'` : 'null'}, ${mode ? `'${mode}'` : 'null'}, now() - interval '1 hour', 30, '${JSON.stringify({ svc: { es: 'Corte', en: 'Cut' }, para: 'me', ...det })}'::jsonb,
        ${total}, ${total}, ${pago === 'deposit' ? 3000 : 0}, 'app', 'captured', gen_random_uuid(), now(), now(), true) returning id`).split('\n')[0];
    sql(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values (${op}, '{"es":"Algo","en":"Thing"}'::jsonb, 1, ${total}, ${total}, 0, '[]'::jsonb)`);
    const pi = `pi_sim_lj_${op}`;
    sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('${pi}', 3000, 0, 'acct_sim_lj', 'succeeded', 3000, 'pm_sim_visa_4242')`);
    const pid = sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      values (${op}, '${U}', '${biz}', 'hzl', '${pago}', 'card', '${pi}', 3000, 3000, 0, 'captured', 'visa', '4242', now(), now(), true) returning id`).split('\n')[0];
    return { num, op, pi, pid, biz };
  };
  const real = (x) => Number(sql(`select refunded_cents from sim_intents where id = '${x.pi}'`)), devs = (x) => sql(`select coalesce(string_agg(r.amount_cents || ' ' || r.status, ', ' order by r.id), 'ninguna') from refunds r where r.payment_id = ${x.pid}`);
  /* Una devolución nuestra que Stripe SÍ hizo y cuya respuesta no llegó: pendiente y mandada. */
  const nuestra = async (x, centavos, k = 'a') => {
    process.env.TOLATINO_SIM_DEVOLVER = 'caida'; await CO.devolverPago({ paymentId: x.pid, centavos, por: 'business', actorId: null, motivo: 'Una parte', idem: `lj-${k}-${x.op}` }); delete process.env.TOLATINO_SIM_DEVOLVER;
    const [id, ref, idem] = sql(`select id || '|' || gateway_ref || '|' || idem_key from refunds where idem_key = 'lj-${k}-${x.op}' and status = 'pending' and sent_at is not null`).split('|');
    const s = await pasarela.devolver(x.pi, centavos, idem, { sinComision: true, meta: { tl_intencion: ref } }); if (!s.ok) throw new Error('la pasarela no la hizo: ' + JSON.stringify(s));
    return id;
  };
  const panel = (x, centavos) => sql(`update sim_intents set refunded_cents = refunded_cents + ${centavos} where id = '${x.pi}'`); // hecha desde el panel de Stripe
  const aviso = (x) => ST.aplicar({ id: `evt_lj_${x.op}_${Math.random()}`, type: 'charge.refunded', data: { object: { payment_intent: x.pi, amount_refunded: real(x) } } });
  const cierra = (id) => CO.ejecutarDevolucionPago(id);
  const deudas = async (x) => { sql(`update refund_dues set created_at = now() - interval '10 minutes', next_at = now() where operation_id = ${x.op}`); await DS.barrerDeudas(x.num); };
  const sistema = (f) => tx(async (c) => { await ponerAcceso(c, { sistema: 'cobros' }); return f(c); });
  /* `pasa`: lo que se prueba, con la devolución en camino. `termina`: lo que el barrido hace después. */
  const ORDENES = [['el aviso antes del cierre', 1, 0], ['el aviso repetido', 2, 1], ['el aviso después', 0, 1], ['sin aviso', 0, 0]];
  const ordenes = async (que, hacer, pasa, termina) => {
    console.log(que);
    for (const parte of [900, 1500]) for (const [orden, antes, despues] of ORDENES) try {
      const x = await hacer(), id = await nuestra(x, parte);
      for (let i = 0; i < antes; i++) await aviso(x);
      await pasa(x, parte); await cierra(id);
      for (let i = 0; i < despues; i++) await aviso(x);
      await termina(x, parte); await aviso(x); await termina(x, parte);
      ok(real(x) === 3000, `$${parte / 100} en camino, ${orden}: vuelven $${real(x) / 100} de $30 (${devs(x)})`);
    } catch (e) { if (/^ASSERT/.test(e.message)) throw e; ok(false, `$${parte / 100} en camino, ${orden}: se cayó: ${e.message}`); }
  };

  if (va('comida')) { const PC = app('pedido-cancelar'), R = negocio('barberia-el-primo');
    await ordenes('Comida · el negocio cancela un pedido aceptado', () => nace({ kind: 'order', biz: R, stage: 'preparing', mode: 'pickup' }),
      async (x) => { const r = await PC.cancelarAceptadoNegocio({ negocio: R, numero: x.num, userId: DUENO, motivo: 'agotado', texto: null, puedeDrive: true }); if (!r.ok) throw new Error(JSON.stringify(r)); }, deudas); }

  if (va('encargo')) { const EN = app('encargos');
    const hacer = () => { const x = nace({ kind: 'order', stage: 'preparing', mode: 'pickup' }); sql(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until, modo) values (${x.op}, '${BIZ}', 'hzl', current_date + 5, now() + interval '3 days', now() + interval '2 days', 'pickup')`); return x; };
    await ordenes('Encargos · el negocio cancela', hacer, async (x) => { const r = await EN.cancelarEncargoNegocio({ negocio: BIZ, numero: x.num, actorId: DUENO, motivo: 'No puedo' }); if (!r.ok) throw new Error(JSON.stringify(r)); },
      async (x) => { sql(`set session_replication_role = replica; update operations set updated_at = now() - interval '5 minutes' where id = ${x.op}`); await EN.barrerEncargosSinDevolver(); await deudas(x); }); }

  if (va('operacion')) {
    const pide = (x, c) => CO.devolverOperacion({ opId: x.op, centavos: c, kinds: ['deposit'], por: 'business', actorId: null, motivo: 'El resto', idem: `resto-${x.op}` });
    await ordenes('Devolver de una operación · el resto', () => nace(), async (x, p) => { const r = await pide(x, 3000 - p); if (r.ok || !/en camino/.test(r.msg.es)) ok(false, `con una en camino dice que espere, no un tope: ${JSON.stringify(r)}`); }, (x, p) => pide(x, 3000 - p));
    const anota = async (x, c) => { const r = await sistema((t) => CO.anotarDevolucionOperacion(t, { opId: x.op, centavos: c, kinds: ['deposit'], por: 'business', actorId: null, motivo: 'El resto', idem: `anota-${x.op}` })); for (const id of r.ok ? r.ids : []) await cierra(id); return r; };
    await ordenes('Lo mismo, anotado en la transacción de quien llama', () => nace(), async (x, p) => { const r = await anota(x, 3000 - p); if (r.ok || !/en camino/.test(r.msg.es)) ok(false, `con una en camino dice que espere, no un tope: ${JSON.stringify(r)}`); }, (x, p) => anota(x, 3000 - p)); }

  // 24 dic · Dos devoluciones de la misma cita a la vez, y el aviso del banco en medio: los cobros antes que la cita, en todos. Una espera a la otra; la base nunca cuenta un bloqueo mutuo.
  if (va('a-la-vez')) { console.log('Dos a la vez, con el aviso del banco');
    const ET = app('ayuda-etapa'), trabas = () => { sql('select pg_stat_force_next_flush()'); return Number(sql('select deadlocks from pg_stat_database where datname = current_database()')); }, antes = trabas();
    for (const [que, banco] of [['la que cierra una devolución', false], ['el aviso del banco', true]]) {
      const fallos = [];
      for (let i = 0; i < 6; i++) {
        const x = nace(), id = await nuestra(x, 900);
        const toma = sistema(async (c) => { await ET.etapaConCandado(c, x.biz, x.op); await c.query('select pg_sleep(0.15)'); return CO.anotarDevolucionOperacion(c, { opId: x.op, centavos: 2100, kinds: ['deposit'], por: 'admin', actorId: null, motivo: 'El resto', idem: `vez-${x.op}` }); });
        const otra = new Promise((r) => setTimeout(r, i * 20)).then(() => (banco ? aviso(x) : cierra(id)));
        for (const r of await Promise.allSettled([toma, otra])) if (r.status === 'rejected') fallos.push(r.reason.message);
        await cierra(id); await aviso(x);
        if (real(x) > 3000) fallos.push(`salieron $${real(x) / 100}`);
      }
      ok(!fallos.length, `quien devuelve desde la cola y ${que}, seis veces: ninguna se cae y nunca salen más de $30${fallos.length ? ` (${fallos.join(' / ')})` : ''}`);
    }
    await new Promise((r) => setTimeout(r, 1200)); ok(trabas() === antes, 'la base no cuenta ningún bloqueo mutuo'); }

  // Seguridad · S-124 · Lo que quedó a medias antes de la 0774: se siembra como lo dejaba la app de antes, se aplica la migración y pasa a revisión del equipo de dinero.
  if (va('a-medias')) { console.log('A medias al actualizar (0774)');
    const DC = app('devolucion-consulta'), mig = require('fs').readFileSync(require('path').join(__dirname, '../../packages/db/migrations/0774_soporte_devuelve_varios_cobros.sql'), 'utf8');
    const fila = (x, idem, st, seg) => sql(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, created_at) values (${x.pid}, 900, 'Una parte', 'admin', '${st}', '${idem}', now() - interval '${seg}') returning id`).split('\n')[0];
    const deAntes = (x, idem, conFallida) => { if (conFallida) fila(x, idem + '~fallida-0', 'failed', '20 minutes'); const id = fila(x, idem, 'pending', '10 minutes');
      sql(`update refunds set sent_at = now(), last_sent_at = now(), gateway_ref = 'refunds:${id}', attempts = 1 where id = ${id}`); return id; };
    const alerta = (s) => sql(`select count(*) from money_alerts where kind = 'refund_stuck' and subject_id = '${s}'`), nota = (s) => sql(`select coalesce((select n.action from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.kind = 'refund_stuck' and a.subject_id = '${s}' order by n.id desc limit 1), '-')`);
    const est = (id) => sql(`select status || ':' || coalesce(sent_key_n::text, 'sin') from refunds where id = ${id}`);
    const x = nace(), id = deAntes(x, `med-${x.op}`, true), y = nace(), idY = deAntes(y, `med-${y.op}`, false), z = nace(), idZ = deAntes(z, `med-${z.op}`, true);
    sql(`insert into money_alerts (kind, subject_id, amount_cents) values ('refund_stuck', '${idZ}', 900)`); sql(`insert into money_alert_notes (alert_id, action, note) select id, 'resuelta_sola', 'Cerrada antes' from money_alerts where kind = 'refund_stuck' and subject_id = '${idZ}'`);
    const cola = nace({ st: 'done', detalle: 'done' }), caso = () => { const h = sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, status) values ('H-8${String(Date.now()).slice(-7)}${Math.floor(Math.random() * 90 + 10)}', ${cola.op}, '${BIZ}', 'hzl', '${U}', 'cobro', 'devolver', 'escalated') returning id`).split('\n')[0];
      return sql(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', '${h}', '${BIZ}', 'hzl') returning id`).split('\n')[0]; };
    const q = caso(), idQ = deAntes(cola, `sop-q${q}`, true); await sistema((c) => c.query(`update refunds set status = 'done', done_at = now(), stripe_refund_id = 're_med_${q}' where id = $1`, [idQ]));
    sql(mig); sql(mig);
    ok(alerta(id) === '1' && est(id) === 'pending:sin', 'la que iba en camino con otra fallida antes: una alerta y nada cambió en ella'); ok(alerta(idY) === '0', 'la que no tiene una fallida antes: sin alerta');
    ok(alerta(idZ) === '1' && nota(idZ) === 'reabierta_sola', 'con su alerta ya cerrada: se reabre, una vez'); ok(alerta(`cola:${q}`) === '1', 'el caso de Colas hecho en parte y abierto: una alerta');
    const r1 = await cierra(id); ok(!r1.ok && r1.enCamino && /equipo de dinero/.test(r1.msg.es) && real(x) === 0, `quien la vuelve a tocar no la manda: ${r1.msg?.es}`);
    await CO.barrerDevolucionesPago(); ok(real(x) === 0 && est(id) === 'pending:sin' && real(z) === 0, 'el barrido tampoco'); ok(real(y) === 900 && est(idY).startsWith('done'), 'la que no estaba en duda sale como siempre');
    const ya = await DC.resolverDevolucion(id, { origen: 'equipo', staff: DUENO, alGuardar: async () => undefined }); ok(ya.quedo === 'sigue' && ya.resultado === 'no_hallado' && est(id) === 'pending:sin', `el equipo puede preguntar desde el primer momento, y todavía no se da por no llegada (${ya.resultado})`);
    sql(`set session_replication_role = replica; update refunds set created_at = now() - interval '40 hours', sent_at = now() - interval '40 hours', last_sent_at = now() - interval '40 hours' where id = ${id}`);
    const v = await DC.resolverDevolucion(id, { origen: 'barrido' }); ok(v.quedo === 'sigue' && real(x) === 0 && est(id) === 'pending:sin' && sql(`select key_n from refunds where id = ${id}`) === '0', `al día siguiente se le pregunta a Stripe y, aunque no la tenga, no sale otra (${v.resultado})`);
    const p = await DC.resolverDevolucion(id, { origen: 'equipo', staff: DUENO, alGuardar: async () => undefined }); ok(p.quedo === 'no_llego' && real(x) === 0 && est(id) === 'failed:sin', `cuando pregunta una persona del equipo, se cierra como no llegada y sigue sin salir nada (${p.quedo})`);
    const otra = await CO.devolverPago({ paymentId: x.pid, centavos: 900, por: 'admin', actorId: null, motivo: 'Otra vez', idem: `med-${x.op}` }); ok(otra.ok && real(x) === 900, 'y al pedirla otra vez, sale una sola');
    process.env.TOLATINO_SIM_DEVOLVER = 'caida'; const w = nace(); fila(w, `med-${w.op}~fallida-0`, 'failed', '20 minutes'); await CO.devolverPago({ paymentId: w.pid, centavos: 900, por: 'admin', actorId: null, motivo: 'Una parte', idem: `med-${w.op}` }); delete process.env.TOLATINO_SIM_DEVOLVER;
    const idW = sql(`select id from refunds where idem_key = 'med-${w.op}'`); ok(est(idW) === 'pending:1', `la que manda la app nueva anota su llave (${est(idW)})`); await cierra(idW); ok(real(w) === 900 && est(idW) === 'done:1', 'y se termina sola con esa misma llave'); }

  if (va('sola')) {
    const debe = (x) => tx((c) => DS.seDebe(c, { opId: x.op, idem: `sal-${x.num}`, motivo: { es: 'Prueba', en: 'Test' }, por: 'policy', actorId: null }));
    await ordenes('Lo que se debe devolver vuelve solo (0610)', () => nace({ st: 'expired' }), async (x) => { await debe(x); await DS.saldar(`sal-${x.num}`); }, deudas); }

  if (va('sobra')) { const SO = app('deposito-sobra');
    const cerrada = (x) => { sql(`update operations set status = 'done', status_detail = 'done', done_at = now(), total_cents = 0 where id = ${x.op}`); };
    const sigue = async (x) => { await SO.barrerSobras(); };
    await ordenes('Auto y Hogar · la visita se cierra y lo cobrado de más vuelve', () => nace({ detalle: 'ready', det: { rubro: 'hogar' } }), cerrada, sigue);
    const RE = app('ayuda-acuerdo'); let h = 0;
    const conRebaja = () => { const x = nace({ detalle: 'ready', det: { rubro: 'hogar' }, pago: 'extra' });
      sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status, reply, reply_at, decision, agreed_cents, agreed_state, agreed_at) values ('H-9${String(Date.now()).slice(-7)}${++h}', ${x.op}, '${BIZ}', 'hzl', '${U}', 'medias', 'answered', 'Va', now(), 'ok', 3000, 'agreed', now())`); return x; };
    await ordenes('Ayuda · la rebaja acordada se aplica al cerrar', conRebaja, async (x) => { cerrada(x); await sistema((c) => RE.aplicarRebaja(c, x.op)); await RE.devolverRebaja(x.op); },
      async () => { await RE.barrerRebajas(); }); }

  if (va('mercado')) { const ME = app('mercado');
    await ordenes('Mercados · cancelado', () => nace({ kind: 'market_order', st: 'cancelled', mode: 'pickup' }), (x) => ME.devolverCancelado(x.op), (x) => ME.devolverCancelado(x.op)); }

  if (va('noentrega')) { const NE = app('encargo-no-entregado');
    const manda = async (x) => { const v = await NE.vistaNoEntrega(x.op, BIZ); return NE.noEntregado({ negocio: BIZ, numero: x.num, userId: DUENO, motivo: 'enc_no_llevado', visto: v?.negocio }); };
    await ordenes('Salió y no se entregó', () => nace({ kind: 'order', stage: 'on_the_way', mode: 'delivery' }), async (x) => { const r = await manda(x); // S-82 · si Stripe todavía no contó la que va, el pedido se cierra y el resto queda como deuda; si ya la contó y no está cerrada, espera.
        if (r.ok ? r.devolucion.e !== 'en_camino' : !/en camino/.test(r.msg.es)) ok(false, `con una en camino lo dice: ${JSON.stringify(r)}`); }, async (x) => { if (sql(`select status from operations where id = ${x.op}`) !== 'cancelled') await manda(x); await deudas(x); }); }

  if (va('ayuda')) { console.log('Lo que ven la persona, el negocio y el equipo'); const AY = app('ayuda-cita'), SP = app('soporte-equipo');
    const x = nace({ st: 'done', detalle: 'done' }); sql(`set session_replication_role = replica; update operations set done_at = now() where id = ${x.op}`);
    const id = await nuestra(x, 900); await aviso(x);
    const tk = 'TK-' + String(Date.now()).slice(-9); sql(`insert into support_cases (number, user_id, business_id, city_id, topic, operation_id, sla_due_at) values ('${tk}', '${U}', '${BIZ}', 'hzl', 'pago', ${x.op}, now() + interval '8 hours')`);
    const staff = { id: persona('Equipo'), role: 'admin', cities: ['hzl'], ciudadesRol: ['hzl'], ver: () => true, puede: () => true };
    const ve = async () => ({ ayuda: (await AY.ayudaDeCita(U, x.num))?.devolvible, soporte: (await SP.casoEquipo(staff, tk))?.pago });
    const a = await ve(); ok(a.ayuda < 2100 && a.soporte?.devuelto > 900, 'mientras no se sabe, nadie ofrece más de lo seguro');
    const r = await CO.devolverPago({ paymentId: x.pid, centavos: 100, por: 'admin', actorId: null, motivo: 'Otra', idem: `mas-${x.op}` }); ok(!r.ok && /en camino/.test(r.msg.es) && real(x) === 900, '… y no sale otra: ' + r.msg?.es);
    await cierra(id); const b = await ve(); ok(b.ayuda === 2100 && b.soporte.devuelto === 900, 'cerrada, quedan $21 para todos'); }

  if (va('orden')) { console.log('Con total y rebaja: la sobra y la rebaja juntas, en cualquier orden'); const SO = app('deposito-sobra'), RE = app('ayuda-acuerdo');
    for (const [que, primero] of [['la rebaja primero', true], ['la sobra primero', false]]) {
      const x = nace({ detalle: 'ready', det: { rubro: 'hogar' } }), id = await nuestra(x, 500); await aviso(x); // quedan $25; total $12 con $6 de rebaja: vuelven $6 y $7
      sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status, reply, reply_at, decision, agreed_cents, agreed_state, agreed_at) values ('H-8${String(Date.now()).slice(-8)}', ${x.op}, '${BIZ}', 'hzl', '${U}', 'medias', 'answered', 'Va', now(), 'ok', 600, 'agreed', now())`);
      sql(`update operations set status = 'done', status_detail = 'done', done_at = now(), total_cents = 1200 where id = ${x.op}`); await sistema((c) => RE.aplicarRebaja(c, x.op));
      ok(sql(`select surplus_cents is null and details ? 'sobraEspera' and (select agreed_state from help_requests where operation_id = operations.id) = 'agreed' from operations where id = ${x.op}`) === 't', `${que}: en duda no se fija nada`);
      await cierra(id); for (const f of primero ? [RE.barrerRebajas, SO.barrerSobras, RE.barrerRebajas] : [SO.barrerSobras, RE.barrerRebajas, SO.barrerSobras]) await f();
      ok(real(x) === 1800, `… y después vuelven $18 y el negocio se queda sus $12 (${devs(x)})`); } }

  if (va('panel')) { console.log('Con otra hecha desde el panel de Stripe, dos seguidas y una resuelta a mano'); const PC = app('pedido-cancelar'), R = negocio('barberia-el-primo'), AL = app('cobro-queda-alertas');
    const cancela = (x) => PC.cancelarAceptadoNegocio({ negocio: R, numero: x.num, userId: DUENO, motivo: 'agotado', texto: null, puedeDrive: true }), pedido = () => nace({ kind: 'order', biz: R, stage: 'preparing', mode: 'pickup' });
    for (const orden of ['antes', 'después']) { const x = pedido(); if (orden === 'antes') { panel(x, 400); await aviso(x); } const id = await nuestra(x, 900); if (orden !== 'antes') panel(x, 400); await aviso(x); await cancela(x); await cierra(id); await aviso(x); await deudas(x); ok(real(x) === 3000, `$4 desde el panel ${orden} de la nuestra de $9: vuelven los $30 (${devs(x)})`); }
    const d = pedido(), i1 = await nuestra(d, 700); await aviso(d); await cierra(i1); const i2 = await nuestra(d, 700, 'b'); await aviso(d); const r = await cancela(d); ok(r.ok && r.devolucion.camino === 1, `la cancelación dice que lo demás va en camino: ${JSON.stringify(r.devolucion)}`); await cierra(i2); await deudas(d); ok(real(d) === 3000, `dos de $7 seguidas: vuelven los $30 (${devs(d)})`);
    ok(sql(`select count(*) from money_alerts where subject_id like '%-${d.op}' or detail::text like '%${d.num}%'`) === '0', '… sin molestar al equipo');
    const m = pedido(), im = await nuestra(m, 900); await aviso(m); sql(`set session_replication_role = replica; update refunds set manual_at = now(), manual_by = '${DUENO}', manual_note = 'Resuelta a mano', sent_at = now() - interval '20 minutes' where id = ${im}`); const rc = await cancela(m); await deudas(m); await deudas(m);
    ok(real(m) === 900 && sql(`select status from refund_dues where operation_id = ${m.op}`) === 'open', 'resuelta a mano: nada sale solo y la deuda sigue abierta'); ok(rc.devolucion.fallidas === 1 && rc.devolucion.camino === 0, '… y no se dice que va en camino');
    await AL.revisarCuentas(); await AL.revisarCuentas(); ok(sql(`select count(*) from money_alerts where subject_id = 'mano:${im}'`) === '1', '… el equipo recibe una sola alerta');
    const rm = await CO.devolverPago({ paymentId: m.pid, centavos: 2100, por: 'admin', actorId: null, motivo: 'Lo que faltaba', idem: `eq-${m.op}` }); await aviso(m); await deudas(m); ok(rm.ok && real(m) === 3000 && sql(`select status from refund_dues where operation_id = ${m.op}`) === 'done', '… y una persona del equipo sí puede devolver lo que falta: la deuda se cierra');
    // Una de $20 resuelta a mano: el equipo devuelve lo que falta desde Transacciones (la operación entera), la sobra se fija y la alerta se cierra sola.
    const h = nace({ detalle: 'ready', det: { rubro: 'hogar' } }), ih = await nuestra(h, 2000); await aviso(h); sql(`set session_replication_role = replica; update refunds set manual_at = now(), manual_by = '${DUENO}', manual_note = 'Resuelta a mano' where id = ${ih}; set session_replication_role = origin; update operations set status = 'done', status_detail = 'done', done_at = now(), total_cents = 500 where id = ${h.op}`);
    await AL.revisarCuentas(); const mas = await CO.devolverOperacion({ opId: h.op, centavos: 1100, kinds: ['deposit'], por: 'admin', actorId: null, motivo: 'De más', idem: `eqm-${h.op}` }), rh = await CO.devolverOperacion({ opId: h.op, centavos: 500, kinds: ['deposit'], por: 'admin', actorId: null, motivo: 'Lo que faltaba', idem: `eqh-${h.op}` });
    ok(!mas.ok && rh.ok && real(h) === 2500, `resuelta a mano, $20 de $30 y total $5: el equipo no puede pasar de $10 y sí devolver los $5 (${mas.msg?.es}; ${rh.msg?.es ?? 'ok'})`);
    await app('deposito-sobra').barrerSobras(); ok(sql(`select surplus_cents is null from operations where id = ${h.op}`) === 't', '… devolver no basta: la cita espera a que la persona marque la alerta');
    const marca = (r, a) => sql(`insert into money_alert_notes (alert_id, action, staff_id, note) select id, '${a}', '${DUENO}', 'Mirado en Stripe' from money_alerts where kind = 'refund_stuck' and subject_id = 'mano:${r}'`);
    marca(ih, 'resuelta'); await app('deposito-sobra').barrerSobras(); ok(real(h) === 2500 && sql(`select surplus_cents from operations where id = ${h.op}`) === '0', '… marcada, la cita deja de esperar y no sale nada de más');
    // El equipo cancela un pedido con una resuelta a mano: el monto lo calcula el servidor, así que tampoco sale nada hasta que alguien lo aclare. Dos partes del equipo, la segunda sigue pudiendo.
    const e = pedido(), ie = await nuestra(e, 900); await aviso(e); sql(`set session_replication_role = replica; update refunds set manual_at = now(), manual_by = '${DUENO}', manual_note = 'Resuelta a mano' where id = ${ie}`);
    const re = await CO.devolverAlCancelar({ id: e.op, pay: 'partially_refunded', pid: e.pid, amount: 3000, refunded: 900 }, { actorId: null, motivo: 'Cancela el equipo', idem: `pcx-${e.op}`, por: 'admin' }); ok(re.e === 'fallida' && re.monto === 2100 && real(e) === 900, 'cancela el equipo con una resuelta a mano: no sale nada solo');
    await AL.revisarCuentas(); for (const [k, c] of [['a', 1000], ['b', 1100]]) { const z = await CO.devolverPago({ paymentId: e.pid, centavos: c, por: 'admin', actorId: null, motivo: 'Parte', idem: `eq${k}-${e.op}` }); ok(z.ok, `… el equipo devuelve $${c / 100}`); await deudas(e); } await aviso(e); await deudas(e); ok(real(e) === 3000 && sql(`select status from refund_dues where operation_id = ${e.op}`) === 'done', '… en dos partes, $30 justos, y la deuda se cierra');
    // «En camino» que pasa a resolverse a mano: se cierra una alerta y nace la otra. Marcada sin devolver, sale solo lo seguro.
    const j = pedido(), ij = await nuestra(j, 900); await aviso(j); sql(`set session_replication_role = replica; update refunds set sent_at = now() - interval '20 minutes' where id = ${ij}`); await AL.revisarCuentas(); await cancela(j); sql(`set session_replication_role = replica; update refunds set manual_at = now(), manual_by = '${DUENO}', manual_note = 'Resuelta a mano' where id = ${ij}`); await AL.revisarCuentas();
    ok(sql(`select string_agg(split_part(a.subject_id, ':', 1) || '=' || coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.id desc limit 1), 'abierta'), ' ' order by a.id) from money_alerts a where a.subject_id in ('cuenta:${ij}', 'mano:${ij}')`) === 'cuenta=resuelta_sola mano=abierta', 'de «en camino» a «a mano»: una alerta se cierra y la otra dice qué hacer');
    marca(ij, 'resuelta'); await deudas(j); await aviso(j); await deudas(j); ok(real(j) === 2100 && sql(`select status from refund_dues where operation_id = ${j.op}`) === 'done', `… marcada sin devolver nada: salen solos los $12 seguros, nunca más de $30 con lo de a mano (${devs(j)})`);
    // Todo va en una que no termina: no se dice «hecha», y si esa no llega, lo termina la deuda.
    const w = pedido(), iw = await nuestra(w, 3000), rw = await cancela(w); ok(rw.devolucion.camino === 1 && rw.devolucion.hechas === 0, 'los $30 en camino al cancelar: «va en camino», no «hecha»'); await cierra(iw); await deudas(w); ok(real(w) === 3000 && sql(`select status from refund_dues where operation_id = ${w.op}`) === 'done', '… y al terminar vuelven $30 una sola vez');
    // El repaso único de la 0612: se lista una vez y no se paga sola.
    const v = nace({ st: 'cancelled' }), iv = await nuestra(v, 900); await cierra(iv); sql(`set session_replication_role = replica; update operations set cancelled_at = now() - interval '9 days', status = 'cancelled' where id = ${v.op}; update refunds set created_at = now() - interval '9 days 1 minute', done_at = now() - interval '9 days' + interval '1 minute' where id = ${iv};`);
    await AL.revisarCuentas(); await AL.revisarCuentas(); ok(sql(`select count(*) || '|' || max(amount_cents) from money_alerts where subject_id = 'corta:${v.pid}'`) === '1|2100' && real(v) === 900, 'el repaso único: el equipo la ve una vez, con $21, y nada se paga solo'); }

  console.log(`\n${n} comprobaciones${mal ? `, ${mal} mal` : ': siempre vuelve lo justo'}`); await db().end?.(); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
