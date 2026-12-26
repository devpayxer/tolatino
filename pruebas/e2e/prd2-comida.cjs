// P-2 (DB; plan docs/diseno/plan/productos-p2.md) · Los encargos con fecha de Comida, del lado del servidor y con los archivos REALES (pedir, pedidos,
// pedido-cancelar, encargos-ciclo, encargos-panel, encargos-admin, avisos, recibos, disputas y las acciones del panel) contra la base y el simulador de
// pagos, sin servidor. Las reglas de su tabla:
//  1-3. Las fechas del carrito; nunca «para hoy» por el camino de siempre; mínimo; dos por el último lugar; cerrado, en pausa o agotado hoy no bloquean.
//  4-5. El texto y la foto llegan al negocio y a quien encargó, y no salen en ningún aviso, evento, correo ni en la evidencia de una disputa.
//  6. Aceptar cobra (stage accepted); tarjeta rechazada = no queda aceptado; sin respuesta = pendiente y el barrido lo termina; cancelar devuelve todo una vez,
//     lo cancele quien encargó o el negocio; aceptar contra cancelar; «Devolver» todo de uno vivo se niega.
//  7. Vence en su plazo y suelta la tarjeta.  8. No toca el inventario de hoy; «Volver a pedir» no lo copia; no sale en la cocina antes de su día.
//  9. «Listo» desde su preparación, «Entregado» desde su día; pasa a «En cocina» una vez; el recordatorio, una vez.
// Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/prd2-comida.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `prd2c-${RUN}`, SECRETO = `Feliz dia Zoraida ${RUN}`;

const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D });
const cobrarReal = PAS.pasarela.cobrar.bind(PAS.pasarela);
let decir = null, antesDeCobrar = null; // lo que contesta la captura; o lo que pasa justo antes de ella
PAS.pasarela.cobrar = async (...a) => { if (antesDeCobrar) { const f = antesDeCobrar; antesDeCobrar = null; await f(); } return decir ?? cobrarReal(...a); };
let panel = null;
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null },
  'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null }, 'apps/web/lib/panel.ts': { accesoPanel: async (id, parte) => (panel && panel.negocio.id === id && panel.partes.includes(parte) ? panel : null) } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const PEDIR = L('pedir'), PED = L('pedidos'), CXN = L('pedido-cancelar'), CICLO = L('encargos-ciclo'), PANEL = L('encargos-panel'), ADMIN = L('encargos-admin'), DISP = L('disputas'), MARG = L('margenes'), MC = L('margenes-calculo');
const ACC = cargarApp('apps/web/app/panel/acciones-encargos.ts', S);

const persona = async (n) => { const id = (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Prd2c') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
  await db.query(`update users set email = $2, email_verified = true, home_city_id = 'hzl' where id = $1::uuid`, [id, `${n.toLowerCase()}-${RUN}@ejemplo.test`]); return id; };
const foto = async (u) => { const id = crypto.randomUUID(); await db.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values ($1::uuid, 'user', $2::text, $3, $2::text::uuid, 'visible', true)`, [id, u, `/api/medios/privada/${id}`]); return id; };
const estado = (n) => q1(`select o.id::text, o.status, o.stage, o.cancelled_by as por, o.cancel_reason as motivo, o.scheduled_at, o.ready_at, o.respond_by, o.total_cents as total,
  (select p.status from payments p where p.operation_id = o.id order by p.id desc limit 1) as pago, (select p.refunded_cents from payments p where p.operation_id = o.id order by p.id desc limit 1) as ref,
  (select count(*)::int from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id) as devs from operations o where o.number = $1`, [n]);
const avisos = async (n, tpl) => (await db.query(`select tpl, title, body from notifications where ref_kind = 'order' and ref_id = $1 and ($2::text is null or tpl = $2) order by id`, [n, tpl ?? null])).rows;
// Mover un encargo en el tiempo (la fecha no se cambia: se hace como la base, sin sus disparadores).
const mover = async (op, set) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`update operation_encargos set ${set} where operation_id = $1::bigint`, [op]); await c.query('commit'); } finally { c.release(); } };

(async () => {
  try {
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}')`, [B, `Pasteles ${RUN}`]);
    await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["09:00","18:00"]]')`, [B, d]);
    await db.query(`insert into delivery_settings (business_id, pickup, pay_card, auto_accept) values ($1, true, true, true) on conflict (business_id) do update set pay_card = true, auto_accept = true`, [B]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const U = await persona('Encarga'), U2 = await persona('Otra'), DU = await persona('Duena');
    await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, DU]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [B])).id;
    const item = async (es, o = {}) => (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode, stock_left, sold_out, sold_out_until, sold_out_at, alcohol_class) values ($1, 'menu', $2::bigint, $3::jsonb, 1000, 0, '{pick}', $4, $5, $6, 'hoy', now(), null) returning id::text`,
      [B, sec, JSON.stringify({ es, en: es }), o.stock ? 'qty' : 'none', o.stock ?? 0, !!o.agotado])).id;
    const PASTEL = await item('Pastel', { stock: 5 }), CAFE = await item('Cafe'), HOYNO = await item('Flan', { agotado: true });

    console.log('Los ajustes del panel');
    const campos = [{ tipo: 'texto', es: 'Qué escribimos', en: 'What to write', req: true, tope: 60 }, { tipo: 'foto', es: 'Foto', en: 'Photo', req: false }], regla = { on: true, lead: 2, pack: 1, min: 1, campos };
    ok(!(await ACC.encargoGuardarItem(B, PASTEL, regla)).ok, 'sin acceso al panel no se guarda');
    panel = { yo: { id: DU }, negocio: { id: B, city_id: 'hzl' }, partes: ['ord'] };
    ok(!(await ACC.encargoGuardarItem(B, PASTEL, regla)).ok, 'con «Pedidos» pero sin «Lo que vendes», tampoco');
    panel.partes = ['cat'];
    const malos = [{ ...regla, lead: 0 }, { ...regla, lead: 61 }, { ...regla, lead: 30 }, { ...regla, pack: 5 }, { ...regla, min: 21 }, { ...regla, campos: [...campos, campos[0]] }, { ...regla, campos: [{ ...campos[0], tope: 201 }] }, { ...regla, campos: [{ ...campos[0], es: 'x' }] }];
    const rm = []; for (const x of malos) rm.push(await ACC.encargoGuardarItem(B, PASTEL, x));
    ok(rm.every((r) => !r.ok && r.mensaje.es && r.mensaje.en), `lo que se sale de los topes se rechaza (${rm.filter((r) => !r.ok).length}/${malos.length})`);
    const g = await ACC.encargoGuardarItem(B, PASTEL, regla);
    ok(g.ok && !(await ACC.encargoGuardarItem('otro-negocio', PASTEL, regla)).ok, `se guarda; en otro negocio, no (${g.mensaje?.es ?? 'ok'})`);
    ok(!(await ACC.encargoGuardarAjustes(B, { cupoDia: null, diasMax: 2, efectivo: false })).ok && !(await ACC.encargoGuardarAjustes(B, { cupoDia: 0, diasMax: 30, efectivo: false })).ok && (await ACC.encargoGuardarAjustes(B, { cupoDia: 50, diasMax: 30, efectivo: false })).ok, 'los ajustes: más días que la anticipación, cupo desde 1');
    const aj = await PANEL.ajustesEncargo(B), K1 = aj.items[PASTEL].campos[0].k, K2 = aj.items[PASTEL].campos[1].k;
    ok(aj.on && aj.cupoDia === 50 && K1 !== K2 && (await q1(`select count(*)::int as n from audit_entries where target_id = $1 and action like 'encargo.%'`, [B])).n === 2, 'el panel los lee y cada cambio quedó en la auditoría');

    const RC = await MARG.reglaCargos(db, 'hzl');
    const pedir = (u, lineas, enc, o = {}) => { const sub = lineas.reduce((a, l) => a + l.q * 1000, 0), k = MC.cargosDe(RC, sub, !o.efectivo);
      return PEDIR.crearPedido(u, { negocio: B, lineas, cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: o.efectivo ? { tipo: 'efectivo' } : { tipo: 'tarjeta', pm: o.pm ?? 'pm_sim_visa_4242' }, regla: RC.regla, visto: { envio: 0, propina: 0, total: sub + k.servicio + k.pequeno }, ...(enc ? { encargo: enc } : {}), ...(o.p ?? {}) }, 'pruebas'); };
    const pastel = (t = SECRETO, f) => ({ item: PASTEL, opts: {}, q: 1, campos: { [K1]: t, ...(f ? { [K2]: f } : {}) } }), cafe = { item: CAFE, opts: {}, q: 1 };
    const FE = await PEDIR.fechasEncargo(B, [{ item: PASTEL, q: 1 }, { item: CAFE, q: 1 }]);
    ok(FE.ok && FE.lead === 2 && FE.dias.length > 5 && FE.tarjeta && !FE.efectivo && !!FE.dias[0].dia.en, `las fechas del carrito (${FE.ok ? FE.dias[0].dia.es : FE.msg.es})`);
    const DIA = { fecha: FE.dias[2].fecha, hora: FE.dias[2].horas[0] }, DIA2 = { fecha: FE.dias[4].fecha, hora: FE.dias[4].horas[0] };

    console.log('1-3 · Pedirlo');
    const nada = await pedir(U, [pastel()]);
    ok(!nada.ok && nada.encargo?.fecha === true, `sin fecha no entra: nunca «para hoy» (${nada.msg?.es})`);
    ok(!(await pedir(U, [pastel(), cafe], null, { p: { cuando: '17:00' } })).ok && !(await pedir(U, [cafe], DIA)).ok, 'ni con una hora de hoy; y sin nada por encargo no hay encargo');
    const sinT = await pedir(U, [pastel('')], DIA), lejos = await pedir(U, [pastel()], { fecha: '2031-01-06', hora: '10:00' }), dl = await pedir(U, [pastel()], DIA, { p: { modo: 'delivery' } }), ef = await pedir(U, [pastel()], DIA, { efectivo: true });
    ok(sinT.encargo?.campo === K1 && sinT.encargo?.item === PASTEL && !lejos.ok && lejos.encargo?.fecha && !dl.ok && ef.tarjeta === true, 'falta el texto, una fecha imposible, delivery o efectivo apagado: no, y dice qué corregir');
    const re = await pedir(U, [pastel()], DIA, { pm: 'pm_sim_visa_0002' });
    ok(!re.ok && re.tarjeta === true && (await q1(`select count(*)::int as n from operations where business_id = $1`, [B])).n === 0, 'tarjeta rechazada al retener: nada guardado');
    ok(!(await pedir(U, [pastel()], DIA, { p: { visto: { envio: 0, propina: 0, total: 1 } } })).ok, 'con otro total en pantalla, no se cobra');
    await db.query(`update businesses set closed_on = (now() at time zone 'America/New_York')::date, temp_closed_until = now() + interval '3 hours' where id = $1`, [B]);
    await db.query(`insert into menu_settings (business_id, pause_until, last_min) values ($1, now() + interval '2 hours', 30) on conflict (business_id) do update set pause_until = excluded.pause_until`, [B]);
    const F1 = await foto(U), a = await pedir(U, [pastel(SECRETO, F1), { item: HOYNO, opts: {}, q: 1 }], DIA);
    ok(a.ok, `cerrado por hoy, en pausa y con algo agotado hoy: el encargo entra (${a.msg?.es ?? a.numero})`);
    ok(!(await pedir(U, [cafe])).ok, '… y el pedido de siempre no');
    await db.query(`update businesses set closed_on = null, temp_closed_until = null where id = $1`, [B]); await db.query(`update menu_settings set pause_until = null where business_id = $1`, [B]);
    let x = await estado(a.numero);
    const enc = await q1(`select e.*, e.fecha::text as f, ((e.fecha + $2::time) at time zone 'America/New_York') as para from operation_encargos e where operation_id = $1::bigint`, [x.id, DIA.hora]);
    ok(x.status === 'pending' && x.stage === 'sent' && x.pago === 'held' && enc.f === DIA.fecha && +x.scheduled_at === +enc.para && +x.ready_at === +enc.para && x.respond_by <= enc.prep_from && x.respond_by - Date.now() > 3600e3, 'pendiente, retenido, para su día y hora, con su plazo (no 10 minutos) y sin aceptarse solo aunque el negocio acepte solo');
    ok((await q1(`select stock_left as n from items where id = $1::bigint`, [PASTEL])).n === 5, 'no descuenta el inventario de hoy');
    await CICLO.avisarEncargoNuevo(a.numero);
    const an = (await avisos(a.numero, 'biz_enc_req'))[0];
    ok(!!an && an.body.includes(a.numero) && /\d/.test(an.title) && !/[{}]/.test(an.title + an.body), `el negocio lo sabe con su fecha: «${an?.body}»`);

    console.log('8 · Hoy no los mezcla');
    let h = await PED.pedidosHoy(B, {});
    ok(h.nPend === 0 && h.nEncPend === 1 && (await PED.pedidosPendientes(B)) === 0 && (await PANEL.encargosPendientes(B)) === 1, `los pendientes se cuentan aparte (${h.nPend}/${h.nEncPend})`);
    ok(!(await PED.cambiarPaso(B, a.numero, 'listo', DU)).ok, 'pendiente no se marca «Listo»');

    console.log('6 · Aceptar cobra');
    const ac = await PED.cambiarPaso(B, a.numero, 'aceptar', DU); x = await estado(a.numero);
    ok(ac.ok && ac.cobro === 'cobrado' && x.status === 'confirmed' && x.stage === 'accepted' && x.pago === 'captured', `aceptado (accepted, no preparing) y cobrado (${x.stage}, ${x.pago})`);
    const ao = (await avisos(a.numero, 'enc_ok'))[0], rec = async (id) => (await db.query(`select html, text_body from email_outbox where idem_key = $1`, [`rcpt-ord-${id}`])).rows;
    ok(ao && /Se cobraron \$/.test(ao.body) && (await avisos(a.numero, 'ord_ok')).length === 0, `el aviso dice lo cobrado y la fecha: «${ao?.body}»`);
    const rc = await rec(x.id); ok(rc.length === 1 && /Para el/.test(rc[0].html) && !rc[0].html.includes(SECRETO), 'el recibo sale al cobrar, con la fecha y sin lo personalizado');
    h = await PED.pedidosHoy(B, {});
    ok(h.nEncFuturos === 1 && h.nAgenda === 0 && !JSON.stringify(h).includes('En cocina'), 'aceptado para otro día: no está en la cocina de hoy');
    const li = await PED.cambiarPaso(B, a.numero, 'listo', DU), en = await PED.cambiarPaso(B, a.numero, 'entregado', DU);
    ok(!li.ok && /otro día/.test(li.msg.es) && !en.ok, `ni «Listo» ni «Entregado» antes de tiempo («${li.msg?.es}»)`);
    const det = await PED.pedidoNegocio(B, a.numero), mio = await PEDIR.pedidoDe(U, a.numero, 'es');
    ok(det.personal.some((p) => p.texto === SECRETO && p.linea === det.lineas[0].id) && det.personal.some((p) => p.foto?.includes(F1)) && mio.encargo.personal.length === 2 && mio.encargo.cancela.puede && mio.encargo.futuro, 'el negocio y quien encargó ven el texto y la foto en su línea');
    ok((await PEDIR.pedidoDe(U2, a.numero, 'es')) === null, 'otra persona, nada');
    const ag = await PANEL.agendaEncargos(B), e0 = ag.dias[0]?.encargos[0];
    ok(ag.dias.length === 1 && ag.dias[0].fecha === DIA.fecha && e0.estado === 'futuro' && !e0.puedeListo && e0.lineas[0].personal.length === 2 && ag.dias[0].cuantos === 1 && ag.dias[0].cupo === 50, 'la agenda por fecha, con su cupo y lo personalizado');
    ok((await PED.lineasComoCarrito(U, a.numero)).length === 1 && (await PED.personalizarOtraVez(U, a.numero))?.items[0] === PASTEL && (await PED.personalizarOtraVez(U2, a.numero)) === null, '«Volver a pedir» no copia el pastel: dice que hay que personalizarlo');

    console.log('6 · La tarjeta que no se deja cobrar, y la que no contesta');
    const b = await pedir(U, [pastel()], DIA2); decir = { ok: false, codigo: 'card_declined', mensaje: { es: 'x', en: 'x' } };
    const bn = await PED.cambiarPaso(B, b.numero, 'aceptar', DU); decir = null; x = await estado(b.numero);
    ok(!bn.ok && x.status === 'cancelled' && x.por === 'system' && x.motivo === 'tarjeta' && x.pago === 'released' && x.ref === 0, `rechazada: no queda aceptado y la retención se suelta (${x.status}, ${x.pago})`);
    ok((await avisos(b.numero, 'enc_tarjeta')).length === 1 && (await avisos(b.numero, 'biz_enc_tarjeta')).length === 1 && (await avisos(b.numero, 'enc_ok')).length === 0 && (await PEDIR.pedidoDe(U, b.numero, 'es')).encargo.sinCobro, 'los dos lo saben, y nadie recibe «aceptado»');
    const r = await pedir(U, [pastel()], DIA2); decir = { ok: false, codigo: 'red', mensaje: { es: 'x', en: 'x' } };
    const rn = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); decir = null; x = await estado(r.numero);
    ok(rn.ok && rn.cobro === 'pendiente' && x.status === 'confirmed' && x.pago === 'held' && /pendiente/.test((await avisos(r.numero, 'enc_ok'))[0]?.body) && (await rec(x.id)).length === 0, 'sin respuesta: aceptado con el cobro pendiente, y el aviso lo dice');
    const sc = await pedir(U, [pastel()], DIA2); decir = { ok: false, codigo: 'red', mensaje: { es: 'x', en: 'x' } }; await PED.cambiarPaso(B, sc.numero, 'aceptar', DU); const xs = await estado(sc.numero);
    await mover(xs.id, `prep_from = now() - interval '1 second', cancel_until = now() - interval '1 second', fecha = (now() at time zone 'America/New_York')::date`); await db.query(`update operations set stage = 'ready' where id = $1::bigint`, [xs.id]);
    const s1 = await PED.cambiarPaso(B, sc.numero, 'entregado', DU); decir = null; const v1 = await estado(sc.numero);
    const s2 = await PED.cambiarPaso(B, sc.numero, 'entregado', DU), v2 = await estado(sc.numero);
    ok(!s1.ok && /no está confirmado: todavía no lo entregues/.test(s1.msg.es) && v1.status === 'confirmed' && s2.ok && v2.status === 'done' && v2.pago === 'captured', 'sin cobro no se entrega; al entregar se vuelve a intentar y, cobrado, sí', { s1, v1, s2, v2 });
    await db.query(`update operations set confirmed_at = now() - interval '2 minutes' where id = $1::bigint`, [x.id]);
    await CICLO.barrerEncargos(); await CICLO.barrerEncargos(); x = await estado(r.numero);
    ok(x.pago === 'captured' && (await avisos(r.numero, 'enc_cobro')).length === 1 && (await avisos(r.numero, 'enc_ok')).length === 1 && (await rec(x.id)).length === 1, 'el barrido lo cobra y lo avisa una sola vez');

    console.log('6 · Cancelar');
    const cs = await Promise.all([PED.cancelarDelCliente(U, r.numero, 'otra'), PED.cancelarDelCliente(U, r.numero, 'otra')]); x = await estado(r.numero);
    ok(cs.some((c) => c.ok) && x.status === 'cancelled' && x.devs === 1 && x.ref === x.total, `quien encargó, a tiempo y ya cobrado: todo de vuelta, una vez (${x.ref}/${x.total}, ${x.devs})`);
    const ax = await avisos(r.numero, 'enc_cx'), bx = await avisos(r.numero, 'biz_enc_cx');
    ok(ax.length === 1 && bx.length === 1 && /\$/.test(ax[0].body), `los avisos dicen lo que pasó: «${ax[0]?.body}»`);
    ok(!(await PED.cambiarPaso(B, r.numero, 'aceptar', DU)).ok && (await q1(`select stock_left as n from items where id = $1::bigint`, [PASTEL])).n === 5, 'cancelado no se acepta, y el inventario de hoy no sube');
    const n1 = await pedir(U, [pastel()], DIA2); await PED.cambiarPaso(B, n1.numero, 'aceptar', DU);
    const cn = await Promise.all([1, 2].map(() => CXN.cancelarAceptadoNegocio({ negocio: B, numero: n1.numero, userId: DU, motivo: 'agotado', texto: '', puedeDrive: true }))); x = await estado(n1.numero);
    const an1 = await avisos(n1.numero, 'enc_cx_neg');
    ok(cn.some((c) => c.ok) && x.por === 'business' && x.devs === 1 && x.ref === x.total && an1.length === 1 && (await avisos(n1.numero, 'ord_cx_neg')).length === 0, `lo cancela el negocio: devolución completa, una vez, con su fecha («${an1[0]?.body}»)`);
    const n2 = await pedir(U, [pastel()], DIA2); const rz = await PED.cambiarPaso(B, n2.numero, 'rechazar', DU, undefined, { motivo: { m: 'agotado', t: null } }); await CICLO.avisarPasoEncargo(n2.numero, 'ord_no'); x = await estado(n2.numero);
    ok(rz.ok && x.status === 'declined' && x.pago === 'released' && (await avisos(n2.numero, 'enc_no')).length === 1, 'rechazar suelta la tarjeta y avisa con la fecha');

    console.log('6 · Aceptar contra cancelar');
    const suma = [];
    for (let i = 0; i < 4; i++) {
      const c = await pedir(U2, [pastel()], DIA2); if (!c.ok) throw new Error(c.msg.es);
      const dos = [() => PED.cambiarPaso(B, c.numero, 'aceptar', DU), () => PED.cancelarDelCliente(U2, c.numero, 'otra')]; if (i % 2) dos.reverse();
      await Promise.all(dos.map((f) => f())); const id = (await estado(c.numero)).id;
      await db.query(`update operations set updated_at = now() - interval '5 minutes' where id = $1::bigint`, [id]); await L('encargos').barrerEncargosSinDevolver();
      const y = await estado(c.numero); suma.push(y.status === 'cancelled' && (y.pago === 'released' || (y.ref === y.total && y.devs === 1)));
    }
    ok(suma.every(Boolean), `cuatro carreras: siempre cancelado y sin quedarse con el dinero (${suma})`);
    // La cancelación entra justo entre aceptar y la captura.
    const cm = await pedir(U2, [pastel()], DIA2); antesDeCobrar = () => PED.cancelarDelCliente(U2, cm.numero, 'otra');
    const cr = await PED.cambiarPaso(B, cm.numero, 'aceptar', DU); x = await estado(cm.numero);
    if (x.pago === 'captured') { await db.query(`update operations set updated_at = now() - interval '5 minutes' where id = $1::bigint`, [x.id]); await L('encargos').barrerEncargosSinDevolver(); x = await estado(cm.numero); }
    ok(!cr.ok && x.status === 'cancelled' && (x.pago === 'released' || x.ref === x.total) && (await avisos(cm.numero, 'enc_ok')).length === 0, `cancelado entre aceptar y cobrar: el negocio lo sabe y no hay cobro (${x.pago}; «${cr.msg?.es}»)`);

    console.log('2 · Dos por el último lugar');
    await ACC.encargoGuardarAjustes(B, { cupoDia: 1, diasMax: 30, efectivo: true });
    const D5 = { fecha: FE.dias[6].fecha, hora: FE.dias[6].horas[0] }, dos = await Promise.all([pedir(U, [pastel()], D5), pedir(U2, [pastel()], D5, { efectivo: true })]);
    ok(dos.filter((z) => z.ok).length === 1 && dos.find((z) => !z.ok).encargo?.fecha === true, `entra uno (${dos.map((z) => z.ok ? 'sí' : z.msg.es).join(' · ')})`);
    ok((await q1(`select count(*)::int as n from operation_encargos where business_id = $1 and fecha = $2`, [B, D5.fecha])).n === 1, '… y uno solo quedó guardado');
    const D6 = { fecha: FE.dias[7].fecha, hora: FE.dias[7].horas[0] }, ce = await pedir(U2, [pastel()], D6, { efectivo: true }), cea = await PED.cambiarPaso(B, ce.numero, 'aceptar', DU);
    ok(ce.ok && cea.ok && cea.cobro === 'efectivo' && /efectivo/.test((await avisos(ce.numero, 'enc_ok'))[0]?.body), 'con efectivo encendido por el negocio: aceptado, se paga al recoger');

    console.log('7 · Vence');
    const v = await pedir(U, [pastel()], { fecha: FE.dias[8].fecha, hora: FE.dias[8].horas[0] }); await db.query(`update operations set respond_by = now() - interval '1 second' where number = $1`, [v.numero]);
    ok(!(await PED.cambiarPaso(B, v.numero, 'aceptar', DU)).ok, 'pasado su plazo no se acepta');
    await PED.vencer({ numero: v.numero }); x = await estado(v.numero); const av = await avisos(v.numero, 'enc_exp');
    ok(x.status === 'expired' && x.pago === 'released' && av.length === 1, `vence, suelta la tarjeta y se le dice: «${av[0]?.body}»`);

    console.log('9 · Su día');
    x = await estado(a.numero);
    await db.query(`update operations set confirmed_at = now() - interval '2 days' where id = $1::bigint`, [x.id]); await mover(x.id, `prep_from = now() - interval '1 second', cancel_until = now() - interval '1 second'`);
    await Promise.all([CICLO.barrerEncargos(), CICLO.barrerEncargos()]); await CICLO.barrerEncargos(); x = await estado(a.numero);
    ok(x.stage === 'preparing' && (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'preparing'`, [x.id])).n === 1 && (await avisos(a.numero, 'biz_enc_prep')).length === 1, 'pasa a «En cocina» y el negocio recibe el recordatorio: una vez, aunque corran dos barridos');
    const tarde = await PED.cancelarDelCliente(U, a.numero, 'otra');
    ok(!tarde.ok && (await estado(a.numero)).ref === 0, `empezada la preparación ya no se cancela solo («${tarde.msg?.es}»)`);
    h = await PED.pedidosHoy(B, {}); ok(h.nAgenda === 1, 'ahora sí cuenta en la cocina de hoy');
    const l2 = await PED.cambiarPaso(B, a.numero, 'listo', DU), e2 = await PED.cambiarPaso(B, a.numero, 'entregado', DU);
    ok(l2.ok && !e2.ok && /en su fecha/.test(e2.msg.es), `«Listo» sí; «Entregado», hasta su día («${e2.msg?.es}»)`);
    const s = { id: DU, cities: ['hzl'] }, ad = await ADMIN.encargosAdmin(s); await db.query(`update businesses set status = 'suspended' where id = $1`, [B]);
    const ad2 = await ADMIN.encargosAdmin(s), fila = ad2.negocioInactivo.filas.find((f) => f.numero === a.numero); await db.query(`update businesses set status = 'active' where id = $1`, [B]);
    ok(ad.porEntregar.n >= 1 && ad.porEntregar.cents >= x.total && fila?.cobrado === x.total && !JSON.stringify(ad2).includes(SECRETO) && !(await ADMIN.encargosAdmin({ id: DU, cities: ['alw'] })).negocioInactivo.filas.some((f) => f.numero === a.numero), 'el Super Admin: lo cobrado por entregar y los vivos de un negocio suspendido, solo en sus ciudades');
    const pid = (await q1(`select id::text from payments where operation_id = $1::bigint`, [x.id])).id;
    const dc = (await db.query(`select column_name as c from information_schema.columns where table_name = 'disputes' and is_nullable = 'NO' and column_default is null and is_identity = 'NO'`)).rows.map((z) => z.c);
    const dv = { payment_id: pid, operation_id: x.id, business_id: B, city_id: 'hzl', amount_cents: x.total, reason: 'product_not_received', stripe_dispute_id: `dp_sim_${RUN}`, status: 'needs_response', due_by: new Date(Date.now() + 864e5), number: `D${RUN}`, user_id: U };
    const cols = [...new Set([...dc, 'payment_id', 'operation_id', 'status'])].filter((c) => c in dv);
    const di = (await q1(`insert into disputes (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')}) returning id::text`, cols.map((c) => dv[c]))).id, ev = await DISP.evidenciaDe(di);
    ok(/fecha prometida/.test(ev?.resumen ?? '') && !JSON.stringify(ev).includes(SECRETO) && !JSON.stringify(ev).includes(F1), 'la evidencia de una disputa lleva la fecha prometida y nada personal');
    await db.query(`update disputes set status = 'won' where id = $1::bigint`, [di]).catch(() => undefined);
    await mover(x.id, `fecha = (now() at time zone 'America/New_York')::date`);
    const e3 = await PED.cambiarPaso(B, a.numero, 'entregado', DU); x = await estado(a.numero);
    ok(e3.ok && x.status === 'done' && x.ref === 0 && (await rec(x.id)).length === 1, `en su día se entrega; no hay un segundo recibo (${e3.msg?.es ?? 'ok'})`);

    console.log('4-5 · Lo personal no sale');
    const fuga = await q1(`select (select count(*)::int from notifications n join operations o on o.number = n.ref_id and o.business_id = $1 where n.title || n.body like $2) as a,
      (select count(*)::int from operation_events e join operations o on o.id = e.operation_id where o.business_id = $1 and e.note::text like $2) as e, (select count(*)::int from audit_entries where before::text || after::text like $2) as d,
      (select count(*)::int from email_outbox where html like $2) as c, (select count(*)::int from operation_lines l join operations o on o.id = l.operation_id where o.business_id = $1 and l::text like $2) as l`, [B, `%${SECRETO}%`]);
    ok(Object.values(fuga).every((n) => n === 0), `ni en avisos, eventos, auditoría, correos o las líneas (${JSON.stringify(fuga)})`);
    ok((await q1(`select count(*)::int as n from operations o join payments p on p.operation_id = o.id where o.business_id = $1 and o.status in ('cancelled', 'declined', 'expired') and (p.status = 'held' or p.status in ('captured', 'partially_refunded') and p.refunded_cents < p.amount_cents)`, [B])).n === 0, 'ningún encargo que ya no va se quedó con dinero');
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.query(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} prd2-comida: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
