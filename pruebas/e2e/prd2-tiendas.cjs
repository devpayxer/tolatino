// P-2, pieza 4 (DB; plan docs/diseno/plan/productos-p2.md) · Los encargos con fecha de Tiendas, del lado del servidor y con los archivos REALES (apartados,
// apartados-encargo, encargos, encargos-ciclo, encargos-panel, encargos-admin, avisos, recibos, disputas, mi-cuenta y las acciones del panel) contra la base y
// el simulador de pagos, sin servidor, con el rol de la app (RLS y permisos de verdad). Las reglas de su tabla:
//  1-3. Las fechas; nunca «para hoy» ni por el camino de siempre; mínimo; dos por el último lugar; talla obligatoria; total con impuesto, visto antes de pagar.
//  4-5. Lo personalizado lo ven quien encargó y su tienda; no sale en avisos, eventos, auditoría, correos ni en la evidencia de una disputa.
//  6. Confirmar cobra todo; tarjeta rechazada = no queda en pie; sin respuesta = pendiente y el barrido lo termina una vez; cancelar devuelve todo una vez, lo
//     cancele quien sea; confirmar contra cancelar; doble toque.
//  7. Vence en su plazo (24 h o menos) y suelta la tarjeta; uno confirmado no vence como un apartado de 3 días.
//  8. No toca existencias; no sale con los apartados de hoy antes de su día.  9. «Listo» desde su preparación, entregar desde su día y sin cobrar otra vez.
// Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/prd2-tiendas.cjs
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
// El material lo pone la dueña de la base; lo que se prueba corre con el rol de la app.
const db = cargar('apps/web/lib/db.ts').db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `prd2t-${RUN}`, SECRETO = `Para Zenaida ${RUN}`;

const D = cargarApp('apps/web/lib/db.ts');
const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D });
const cobrarReal = PAS.pasarela.cobrar.bind(PAS.pasarela);
let decir = null, antesDeCobrar = null, capturas = 0; // lo que contesta la captura; lo que pasa justo antes de ella; cuántas se pidieron
PAS.pasarela.cobrar = async (...a) => { capturas++; if (antesDeCobrar) { const f = antesDeCobrar; antesDeCobrar = null; await f(); } return decir ?? cobrarReal(...a); };
const NO = (codigo) => ({ ok: false, codigo, mensaje: { es: 'x', en: 'x' } });
let panel = null, sesion = null;
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null },
  'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => sesion, ipCliente: async () => null }, 'apps/web/lib/panel.ts': { accesoPanel: async (id, parte) => (panel && panel.negocio.id === id && panel.partes.includes(parte) ? panel : null) } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const APT = L('apartados'), AE = L('apartados-encargo'), ENC = L('encargos'), CICLO = L('encargos-ciclo'), PANEL = L('encargos-panel'), ADMIN = L('encargos-admin'), DISP = L('disputas'), MC = L('mi-cuenta'), COB = L('cobros');
const ACC = cargarApp('apps/web/app/panel/acciones-encargos.ts', S), AP = cargarApp('apps/web/app/panel/acciones-apartados.ts', S), AC = cargarApp('apps/web/app/(app)/apartado/[num]/acciones.ts', S), AV = cargarApp('apps/web/app/(app)/n/[id]/apartar/acciones.ts', S);

const persona = async (n) => { const id = (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Prd2t') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
  await db.query(`update users set email = $2, email_verified = true, home_city_id = 'hzl' where id = $1::uuid`, [id, `${n.toLowerCase()}-t-${RUN}@ejemplo.test`]); return id; };
const foto = async (u) => { const id = crypto.randomUUID(); await db.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values ($1::uuid, 'user', $2::text, $3, $2::text::uuid, 'visible', true)`, [id, u, `/api/medios/privada/${id}`]); return id; };
const estado = (n) => q1(`select o.id::text, o.status, o.stage, o.cancelled_by as por, o.cancel_reason as motivo, o.scheduled_at, o.respond_by, o.total_cents as total, o.tax_cents as imp, o.pay_mode as pay, o.details,
  (select p.status from payments p where p.operation_id = o.id order by p.id desc limit 1) as pago, (select p.refunded_cents from payments p where p.operation_id = o.id order by p.id desc limit 1) as ref,
  (select count(*)::int from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id) as devs, (select dc.cliente from delivery_codes dc where dc.operation_id = o.id) as codigo from operations o where o.number = $1`, [n]);
const avisos = async (n, tpl) => (await db.query(`select tpl, title, body, href from notifications where ref_id = $1 and tpl = $2 order by id`, [n, tpl])).rows;
const mover = async (op, set) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`update operation_encargos set ${set} where operation_id = $1::bigint`, [op]); await c.query('commit'); } finally { c.release(); } };

(async () => {
  try {
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-TIENDA', $2, 'active', '{shop}')`, [B, `Grabados ${RUN}`]);
    for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["09:00","18:00"]]')`, [B, d]);
    const U = await persona('Encarga'), U2 = await persona('Otra'), DU = await persona('Duena');
    await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, DU]);
    const item = async (es, cents, tax, o = {}) => (await q1(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left, shop_kind) values ($1, 'shop', $2::jsonb, '{"es":"","en":""}', $3, $4, true, 'live', $5, $6, $7) returning id::text`,
      [B, JSON.stringify({ es, en: es }), cents, tax, o.stock == null ? 'none' : 'qty', o.stock ?? 0, o.k ?? null])).id;
    const PLACA = await item('Placa grabada', 3333, 6, { stock: 2 }), RAMO = await item('Ramo', 2000, 0), LISTON = await item('Liston', 500, 0, { stock: 4 }), PLAN = await item('Vajilla', 9000, 0, { k: 'plan' });
    const talla = async (label, n) => (await q1(`insert into item_variants (business_id, item_id, label, stock_left) values ($1, $2::bigint, $3, $4) returning id::text`, [B, RAMO, label, n])).id;
    const ROJO = await talla('Rojo', 0), AZUL = await talla('Azul', 3);
    const existencias = async () => JSON.stringify((await db.query(`select id::text, stock_left from items where business_id = $1 union all select 'v' || id, stock_left from item_variants where business_id = $1 order by 1`, [B])).rows);
    const E0 = await existencias();

    ok((await D.db().query(`select current_user as u`)).rows[0].u === 'tolatino_app', 'corre con el rol de la app');
    console.log('Los ajustes del panel');
    const campos = [{ tipo: 'texto', es: 'Qué grabamos', en: 'What to engrave', req: true, tope: 60 }, { tipo: 'foto', es: 'Foto', en: 'Photo', req: false }], regla = { on: true, lead: 2, pack: 1, min: 1, campos };
    panel = { yo: { id: DU }, negocio: { id: B, city_id: 'hzl' }, partes: ['cat', 'ord', 'pay'] }; // con Cobros: lee qué pasó con el cobro (sin Cobros, recorte-de-cobros.cjs)
    const g = [await ACC.encargoGuardarItem(B, PLACA, regla), await ACC.encargoGuardarItem(B, RAMO, { ...regla, lead: 3, min: 2, campos: [] }), await ACC.encargoGuardarAjustes(B, { cupoDia: 50, diasMax: 30, efectivo: true })];
    ok(g.every((x) => x.ok), 'una tienda guarda la regla de sus productos y sus ajustes', g);
    ok(!(await ACC.encargoGuardarItem(B, PLAN, regla)).ok, 'lo que va en plan de pagos, no');
    ok(!(await ACC.encargoGuardarItem(B, PLACA, { ...regla, campos: [{ ...campos[0], es: 'Llama al 570-555-0134' }] })).ok, 'el nombre de un dato no lleva un teléfono');
    let V = await APT.tiendaVenta(B, U); const vp = V.find((x) => x.id === PLACA), K1 = vp.encargo.campos[0].k, K2 = vp.encargo.campos[1].k;
    ok(vp.encargo.lead === 2 && V.find((x) => x.id === LISTON).encargo === null && V.find((x) => x.id === RAMO).tallas.every((t) => t.quedan > 0), 'la tienda dice qué va por encargo; lo que queda hoy no lo limita');

    const placa = (o = {}) => ({ item: PLACA, qty: 1, v: null, campos: { [K1]: SECRETO, ...(o.foto ? { [K2]: o.foto } : {}) }, ...o.l }), ramo = (qty = 2, v = ROJO) => ({ item: RAMO, qty, v }), liston = { item: LISTON, qty: 1, v: null };
    const cuenta = (ls) => APT.cuentaApartar(U, { negocio: B, lineas: ls.map((l) => ({ item: l.item, qty: l.qty })), como: 'encargo' });
    const encargar = async (u, ls, enc, o = {}) => { sesion = { id: u }; return AV.mandarApartado({ negocio: B, lineas: ls, dia: '', hora: 0, clave: o.clave ?? crypto.randomUUID(), encargo: enc, pago: { pm: o.pm ?? 'pm_sim_visa_4242' }, visto: o.visto ?? (await cuenta(ls)).total, ...(o.p ?? {}) }); };
    const tienda = (n, a) => AP.apartadoAccionPanel(B, n, a), cancelar = (u, n) => APT.apartadoCliente(u, n, { que: 'cancelar' });

    console.log('1 · Quién lo toma y las fechas');
    ok(!(await AV.fechasApartado(B, [{ item: PLACA, qty: 1 }])).ok && !(await encargar(U, [placa()], { fecha: '2031-01-06', hora: '10:00' }, { visto: 1 })).ok && !(await APT.opcionesApartar(B, U)).encargos, 'sin cobro con tarjeta, la tienda no toma encargos');
    await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [B]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    ok((await APT.opcionesApartar(B, U)).encargos, 'con su cobro, sí');
    const F2 = await AV.fechasApartado(B, [{ item: PLACA, qty: 1 }]), F3 = await AV.fechasApartado(B, [{ item: PLACA, qty: 1 }, { item: RAMO, qty: 2 }]);
    ok(F2.ok && F2.lead === 2 && F3.lead === 3 && F3.dias[0].fecha > F2.dias[0].fecha && F2.tarjeta && !F2.efectivo && !!F2.dias[0].dia.en, 'las fechas del servidor: manda la anticipación más larga', F2.msg);
    const dia = (i) => ({ fecha: F3.dias[i].fecha, hora: F3.dias[i].horas[0] }), DIA = dia(2), DIA2 = dia(4);

    console.log('1-3 · Encargarlo');
    let r = await APT.apartar(U, { negocio: B, lineas: [{ item: PLACA, qty: 1 }], dia: (await APT.opcionesApartar(B, U)).dias[1].f, hora: (await APT.opcionesApartar(B, U)).dias[1].horas[0], clave: crypto.randomUUID() }, 'pruebas');
    ok(!r.ok && /por encargo/.test(r.msg.es) && !!r.msg.en, `por el camino de siempre no entra: ni para hoy ni para mañana («${r.msg?.es}»)`);
    const cta = await cuenta([placa(), ramo()]), imp = Math.round(3333 * 0.06);
    ok(cta.ok && cta.sub === 7333 && cta.imp === imp && cta.total === 7333 + imp, 'la cuenta antes de pagar: cada artículo con su impuesto', cta);
    const malos = [await encargar(U, [placa({ l: { campos: {} } })], DIA), await encargar(U, [placa()], { fecha: '2031-01-06', hora: '10:00' }), await encargar(U, [ramo(1)], DIA), await encargar(U, [ramo(2, null)], DIA), await encargar(U, [placa({ l: { campos: { [K1]: 'llama al 570-555-0142' } } })], DIA),
      await encargar(U, [placa()], DIA, { visto: 1 }), await encargar(U, [placa()], DIA, { p: { envio: { pm: 'pm_sim_visa_4242', dir: null } } }), await encargar(U, [placa()], DIA, { p: { pago: null } }), await encargar(U, [liston], DIA), await encargar(U, [placa()], DIA, { pm: 'pm_sim_visa_0002' }), await encargar(U, [{ item: PLAN, qty: 1 }, placa()], DIA)];
    ok(malos.every((x) => !x.ok && x.msg.es && x.msg.en) && malos[0].encargo.campo === K1 && malos[1].encargo.fecha && malos[2].encargo.item === RAMO && malos[3].encargo.item === RAMO, 'falta el texto, una fecha imposible, menos del mínimo, sin color, un teléfono, otro total, con envío, sin tarjeta, nada por encargo, tarjeta rechazada o algo en plan: no, y dice qué corregir', malos.map((x) => x.msg?.es ?? x));
    ok((await q1(`select count(*)::int as n from operations where business_id = $1`, [B])).n === 0, 'nada quedó guardado');
    const F1 = await foto(U), ajena = await foto(U2);
    ok(!(await encargar(U, [placa({ foto: ajena })], DIA)).ok, 'la foto de otra persona, no');
    const a = await encargar(U, [placa({ foto: F1 }), ramo(), liston], DIA, { p: { nota: 'Sin prisa' } }); if (!a.ok) throw new Error(a.msg.es);
    let x = await estado(a.numero); const enc = await q1(`select prep_from from operation_encargos where operation_id = $1::bigint`, [x.id]);
    ok(x.status === 'pending' && x.pago === 'held' && x.details.como === 'encargo' && x.pay === 'app' && x.imp === imp && x.total === 7833 + imp && x.respond_by <= enc.prep_from && x.respond_by - Date.now() <= 864e5 + 5e3 && x.respond_by - Date.now() > 3600e3 && capturas === 0, 'pendiente, retenido el total con su impuesto, para su día, y la tienda contesta en 24 horas o menos', x);
    ok((await existencias()) === E0, 'no toca las existencias (ni un color en cero lo impide)');
    const an = await avisos(a.numero, 'biz_enc_req');
    ok(an.length === 1 && an[0].href === `/panel/${B}/hoy?det=apt:${a.numero}` && an[0].body.includes(a.numero) && !/[{}]/.test(an[0].title + an[0].body), `la tienda lo sabe con su fecha: «${an[0]?.body}»`, an);
    const clave = crypto.randomUUID(), dt = await Promise.all([1, 2, 3].map(() => encargar(U, [placa()], DIA2, { clave }))); x = await estado(dt[0].numero);
    ok(dt.every((y) => y.ok && y.numero === dt[0].numero) && x.pago === 'held' && (await q1(`select count(*)::int as n from operations where business_id = $1`, [B])).n === 2, 'tres toques a la vez: un encargo y su retención sigue', dt);

    console.log('4 · Lo personalizado y dónde sale');
    const mio = await APT.apartadoVista(U, a.numero), suyo = await APT.apartadoPanel(B, a.numero);
    ok(mio.encargo.fecha === DIA.fecha && mio.encargo.cancela.puede && mio.encargo.cobro === 'retenido' && mio.encargo.responde && !mio.pagado && !mio.caja && mio.codigo === null, 'quien encargó: su fecha, su plazo, retenido y sin código todavía', mio.encargo);
    ok([mio, suyo].every((v) => v.encargo.personal.some((p) => p.texto === SECRETO && p.linea === v.lineas[0].id) && v.encargo.personal.some((p) => p.foto?.includes(F1))) && (await APT.apartadoVista(U2, a.numero)) === null, 'el texto y la foto, en su línea, para quien encargó y su tienda; otra persona, nada');
    const act = await APT.apartadosActivos(U, 'es'); ok(act.some((y) => y.numero === a.numero && y.encargo.fecha === DIA.fecha && y.encargo.para.en && y.hasta === null), '«Mis apartados» lleva su fecha y no «te lo guardan hasta»');
    ok((await APT.apartadosNegocio(B)).length === 0 && (await PANEL.encargosPendientes(B)) === 2, 'no se mezcla con los apartados de hoy; los que esperan se cuentan en la agenda');

    console.log('6 · Confirmar cobra todo');
    ok(!(await tienda(a.numero, { que: 'falta', linea: mio.lineas[0].id })).ok && !(await tienda(a.numero, { que: 'talla', linea: mio.lineas[1].id, variante: AZUL })).ok && !(await tienda(a.numero, { que: 'enviado' })).ok && !(await tienda(a.numero, { que: 'listo' })).ok && !(await APT.apartadoCliente(U, a.numero, { que: 'quitar' })).ok && (await estado(a.numero)).status === 'pending', 'un encargo no se cambia a medias ni sigue los pasos de un apartado');
    r = await tienda(a.numero, { que: 'tengo' }); x = await estado(a.numero);
    ok(r.ok && r.cobro === 'cobrado' && x.status === 'confirmed' && x.stage === 'accepted' && x.pago === 'captured' && capturas === 1 && /^\d{4}$/.test(x.codigo), 'confirmado, cobrado una vez y con su código', { r, x });
    ok((await avisos(a.numero, 'enc_ok')).length === 1 && /Se cobraron \$/.test((await avisos(a.numero, 'enc_ok'))[0].body) && (await avisos(a.numero, 'apt_ok')).length === 0 && (await avisos(a.numero, 'enc_ok'))[0].href === `/apartado/${a.numero}`, `el aviso dice la fecha y lo cobrado: «${(await avisos(a.numero, 'enc_ok'))[0]?.body}»`);
    const rec = async (id) => (await db.query(`select html from email_outbox where idem_key = $1`, [`rcpt-ord-${id}`])).rows, rc = await rec(x.id);
    ok(rc.length === 1 && /Para el/.test(rc[0].html) && /Impuesto/.test(rc[0].html) && !rc[0].html.includes(SECRETO), 'el recibo sale al cobrar, con la fecha y el impuesto');
    ok((await APT.apartadoVista(U, a.numero)).codigo === x.codigo && !JSON.stringify(await APT.apartadoPanel(B, a.numero)).includes(`"${x.codigo}"`), 'el código lo ve quien encargó, no la tienda');
    const ag = await PANEL.agendaEncargos(B), e0 = ag.dias.flatMap((d) => d.encargos).find((e) => e.numero === a.numero);
    ok(e0?.clase === 'apt' && e0.estado === 'futuro' && !e0.puedeListo && !e0.puedeEntregar && e0.lineas[0].personal.length === 2 && e0.lineas[1].opts[0].es === 'Rojo' && (await APT.apartadosNegocio(B)).length === 0, 'en la agenda por fecha, con su color y lo personalizado; todavía no con los de hoy', e0);
    ok((await MC.misPlanesRentas(U)).some((o) => o.num === a.numero && o.para === DIA.fecha), 'en «Pedidos» lleva para cuándo es');
    // No es un apartado de 3 días: ni vence por no pasar ni lo cobran o sueltan los barridos de los apartados.
    await db.query(`update operations set ready_at = now() - interval '1 day' where id = $1::bigint`, [x.id]); await APT.barrerApartados({ negocio: B }); await APT.repararApartados(B); await COB.repararPagos(B);
    ok((await estado(a.numero)).status === 'confirmed' && (await estado(a.numero)).pago === 'captured' && (await estado(dt[0].numero)).pago === 'held' && capturas === 1, 'los barridos de los apartados no lo vencen, no lo cobran y no sueltan el que espera');

    console.log('6 · La tarjeta que no se deja cobrar, y la que no contesta');
    decir = NO('card_declined'); r = await tienda(dt[0].numero, { que: 'tengo' }); decir = null; x = await estado(dt[0].numero);
    ok(!r.ok && x.status === 'cancelled' && x.motivo === 'tarjeta' && x.pago === 'released' && (await avisos(dt[0].numero, 'enc_tarjeta')).length === 1 && (await avisos(dt[0].numero, 'biz_enc_tarjeta')).length === 1 && (await avisos(dt[0].numero, 'enc_ok')).length === 0 && (await APT.apartadoVista(U, dt[0].numero)).encargo.sinCobro, 'rechazada: no queda en pie, se suelta y los dos lo saben', { r, x });
    // Un error nuestro (pagos apagados) no es un «no» del banco: queda pendiente; ya «Listo», el barrido también lo cobra.
    const ap = await encargar(U, [placa()], DIA2); decir = NO('apagado'); r = await tienda(ap.numero, { que: 'tengo' }); decir = null; x = await estado(ap.numero);
    ok(r.ok && r.cobro === 'pendiente' && x.status === 'confirmed' && x.pago === 'held' && (await avisos(ap.numero, 'enc_tarjeta')).length === 0, 'con los pagos apagados el encargo queda en pie, con el cobro pendiente', { r, x });
    await db.query(`update operations set stage = 'ready', confirmed_at = now() - interval '2 minutes' where id = $1::bigint`, [x.id]); await CICLO.barrerEncargos();
    ok((await estado(ap.numero)).pago === 'captured', 'uno ya «Listo» con el cobro pendiente también lo cobra el barrido');
    // El proceso muere después de cancelarlo por la tarjeta: el barrido suelta y avisa, sin cobrar.
    const mu = await encargar(U, [placa()], DIA2); x = await estado(mu.numero); const cap0 = capturas;
    await db.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system', cancel_reason = 'tarjeta', confirmed_at = now() - interval '2 minutes', answered_at = now() where id = $1::bigint`, [x.id]);
    await CICLO.barrerEncargos(); x = await estado(mu.numero);
    ok(capturas === cap0 && x.pago === 'released' && x.devs === 0 && (await avisos(mu.numero, 'enc_tarjeta')).length === 1, 'si el proceso muere tras cancelarlo, se suelta y se avisa sin cobrarle nada', { x, capturas, cap0 });
    const p = await encargar(U, [placa()], DIA2); decir = NO('red'); r = await tienda(p.numero, { que: 'tengo' }); x = await estado(p.numero);
    ok(r.ok && r.cobro === 'pendiente' && x.status === 'confirmed' && x.pago === 'held' && (await APT.apartadoVista(U, p.numero)).encargo.cobro === 'pendiente' && (await rec(x.id)).length === 0, 'sin respuesta: confirmado con el cobro pendiente, y se dice');
    await mover(x.id, `prep_from = now() - interval '1 second', cancel_until = now() - interval '1 second', fecha = (now() at time zone 'America/New_York')::date`);
    r = await tienda(p.numero, { que: 'recogio', codigo: x.codigo }); decir = null; ok(!r.ok && /pendiente/.test(r.mensaje.es) && (await estado(p.numero)).status === 'confirmed', `sin cobro no se entrega («${r.mensaje?.es}»)`);
    await db.query(`update operations set confirmed_at = now() - interval '2 minutes' where id = $1::bigint`, [x.id]); await APT.repararApartados(B); ok((await estado(p.numero)).pago === 'held', '… el barrido de los apartados no lo suelta');
    await CICLO.barrerEncargos(); await CICLO.barrerEncargos(); x = await estado(p.numero);
    ok(x.pago === 'captured' && (await avisos(p.numero, 'enc_cobro')).length === 1 && (await rec(x.id)).length === 1, 'el de los encargos lo cobra y lo avisa una sola vez');

    console.log('6 · Cancelar');
    const n1 = await encargar(U, [placa()], DIA2); await tienda(n1.numero, { que: 'tengo' }); sesion = { id: U };
    const cs = await Promise.all([AC.apartadoAccion(n1.numero, 'cancelar'), AC.apartadoAccion(n1.numero, 'cancelar')]); x = await estado(n1.numero);
    ok(cs.some((c) => c.ok && c.devolucion?.e === 'hecha') && x.status === 'cancelled' && x.por === 'user' && x.devs === 1 && x.ref === x.total && (await avisos(n1.numero, 'enc_cx')).length === 1 && (await avisos(n1.numero, 'biz_enc_cx')).length === 1, 'quien encargó, a tiempo y ya cobrado: todo de vuelta, una vez', { cs, x });
    ok(!(await cancelar(U2, a.numero)).ok && (await estado(a.numero)).status === 'confirmed', 'el de otra persona, no');
    const n2 = await encargar(U, [placa()], DIA2); await tienda(n2.numero, { que: 'tengo' });
    panel.partes.pop(); // sin «Cobros» un momento
    const sinCobros = await tienda(n2.numero, { que: 'cancelarEncargo', motivo: 'agotado' });
    ok(!sinCobros.ok && /Cobros/.test(sinCobros.mensaje.es) && (await estado(n2.numero)).status === 'confirmed' && (await estado(n2.numero)).devs === 0, 'un empleado sin «Cobros» no lo cancela: devuelve dinero', sinCobros);
    panel.partes.push('pay');
    ok(!(await tienda(n2.numero, { que: 'cancelarEncargo', motivo: 'nada' })).ok, 'la tienda lo cancela con un motivo de la lista');
    const cn = await Promise.all([1, 2].map(() => tienda(n2.numero, { que: 'cancelarEncargo', motivo: 'otro', texto: 'Se rompió el torno' }))); x = await estado(n2.numero); const cxn = await avisos(n2.numero, 'enc_cx_neg');
    ok(cn.some((c) => c.ok && c.devolucion.e === 'hecha') && x.por === 'business' && x.devs === 1 && x.ref === x.total && cxn.length === 1 && !cxn[0].body.includes('torno'), `la tienda lo cancela: devolución completa, una vez («${cxn[0]?.body}»)`, { cn, x });
    const n3 = await encargar(U, [placa()], DIA2); r = await tienda(n3.numero, { que: 'no' }); x = await estado(n3.numero);
    ok(r.ok && x.status === 'declined' && x.pago === 'released' && (await avisos(n3.numero, 'enc_no')).length === 1 && (await avisos(n3.numero, 'apt_no')).length === 0, 'decir que no suelta la tarjeta y avisa con la fecha');
    ok((await existencias()) === E0, 'ni cancelar ni rechazar mueven las existencias');
    // Cancelado con la pasarela que no contesta y resultó cobrado: el dinero vuelve igual.
    const n4 = await encargar(U, [placa()], DIA2); let real = null; const suelta = decir; decir = null; antesDeCobrar = async () => {}; PAS.pasarela.cobrar = async (...z) => { real = await cobrarReal(...z); return NO('red'); };
    await tienda(n4.numero, { que: 'tengo' }); PAS.pasarela.cobrar = async (...z) => { capturas++; if (antesDeCobrar) { const f = antesDeCobrar; antesDeCobrar = null; await f(); } return decir ?? cobrarReal(...z); }; decir = suelta; antesDeCobrar = null;
    r = await tienda(n4.numero, { que: 'cancelarEncargo', motivo: 'agotado' }); x = await estado(n4.numero);
    ok(real?.ok && r.ok && x.status === 'cancelled' && x.ref === x.total && x.devs === 1, 'cobrado sin que la base lo supiera y cancelado: vuelve todo, una vez', { r, x });

    console.log('6 · Confirmar contra cancelar');
    const suma = [];
    for (let i = 0; i < 6; i++) {
      const c = await encargar(U2, [placa()], DIA2); if (!c.ok) throw new Error(c.msg.es);
      const dos = [() => tienda(c.numero, { que: 'tengo' }), () => cancelar(U2, c.numero)]; if (i % 2) dos.reverse();
      await Promise.all(dos.map((f) => f())); const id = (await estado(c.numero)).id;
      await db.query(`update operations set updated_at = now() - interval '5 minutes' where id = $1::bigint`, [id]); await ENC.barrerEncargosSinDevolver();
      const y = await estado(c.numero); suma.push(y.status === 'cancelled' && (y.pago === 'released' || (y.ref === y.total && y.devs === 1)));
    }
    ok(suma.every(Boolean), `seis carreras: siempre cancelado y sin quedarse con el dinero (${suma})`);
    const cm = await encargar(U2, [placa()], DIA2); antesDeCobrar = () => cancelar(U2, cm.numero); r = await tienda(cm.numero, { que: 'tengo' }); x = await estado(cm.numero);
    if (x.pago === 'captured') { await db.query(`update operations set updated_at = now() - interval '5 minutes' where id = $1::bigint`, [x.id]); await ENC.barrerEncargosSinDevolver(); x = await estado(cm.numero); }
    ok(!r.ok && x.status === 'cancelled' && (x.pago === 'released' || x.ref === x.total) && (await avisos(cm.numero, 'enc_ok')).length === 0, 'cancelado entre confirmar y cobrar: nadie recibe «aceptado» y no se queda el dinero', { r, x });

    console.log('2 · Dos por el último lugar');
    await ACC.encargoGuardarAjustes(B, { cupoDia: 1, diasMax: 30, efectivo: false });
    const D5 = dia(6); sesion = null; const uno = async (u) => APT.apartar(u, { negocio: B, lineas: [placa()], dia: '', hora: 0, clave: crypto.randomUUID(), encargo: D5, pago: { pm: 'pm_sim_visa_4242' }, visto: (await cuenta([placa()])).total }, 'pruebas');
    const dos = await Promise.all([uno(U), uno(U2)]);
    ok(dos.filter((z) => z.ok).length === 1 && dos.find((z) => !z.ok).encargo?.fecha === true && (await q1(`select count(*)::int as n from operation_encargos where business_id = $1 and fecha = $2`, [B, D5.fecha])).n === 1, `entra uno (${dos.map((z) => z.ok ? 'sí' : z.msg.es).join(' · ')})`);
    ok((await q1(`select count(*)::int as n from payments p where p.business_id = $1 and p.status = 'held'`, [B])).n === 1, '… y solo él tiene una retención');

    console.log('7 · Vence');
    const v = dos.find((z) => z.ok).numero; await db.query(`update operations set respond_by = now() - interval '1 second' where number = $1`, [v]);
    r = await tienda(v, { que: 'tengo' }); ok(!r.ok && (await estado(v)).pago === 'held', `pasado su plazo no se acepta («${r.mensaje?.es}»)`);
    await Promise.all([APT.barrerApartados({ negocio: B }), APT.barrerApartados({ negocio: B })]); x = await estado(v);
    ok(x.status === 'expired' && x.pago === 'released' && (await avisos(v, 'enc_exp')).length === 1 && (await avisos(v, 'apt_vence')).length === 0 && (await existencias()) === E0, `vence, suelta la tarjeta y se dice con su fecha: «${(await avisos(v, 'enc_exp'))[0]?.body}»`);

    console.log('8-9 · Su día');
    r = await tienda(a.numero, { que: 'recogio', codigo: (await estado(a.numero)).codigo }); ok(!r.ok && /en su fecha/.test(r.mensaje.es) && !(await tienda(a.numero, { que: 'listo' })).ok, `ni «Listo» ni entregar antes de tiempo («${r.mensaje?.es}»)`);
    x = await estado(a.numero); await db.query(`update operations set confirmed_at = now() - interval '2 days' where id = $1::bigint`, [x.id]); await mover(x.id, `prep_from = now() - interval '1 second', cancel_until = now() - interval '1 second'`);
    await Promise.all([CICLO.barrerEncargos(), CICLO.barrerEncargos()]); x = await estado(a.numero);
    ok(x.stage === 'preparing' && (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'preparing'`, [x.id])).n === 1 && (await avisos(a.numero, 'biz_enc_prep')).length === 1 && (await APT.apartadosNegocio(B)).some((y) => y.numero === a.numero && y.encargo === DIA.fecha), 'empieza su preparación una vez, con su recordatorio, y ya sale con los de hoy');
    r = await cancelar(U, a.numero); ok(!r.ok && (await estado(a.numero)).ref === 0, `empezada la preparación ya no se cancela solo («${r.msg?.es}»)`);
    r = await tienda(a.numero, { que: 'listo' }); ok(r.ok && (await avisos(a.numero, 'enc_listo')).length === 1 && !(await tienda(a.numero, { que: 'listo' })).ok, '«Listo» avisa una vez, con su fecha');
    const s = { id: DU, cities: ['hzl'] }; await db.query(`update businesses set status = 'suspended' where id = $1`, [B]); const ad = await ADMIN.encargosAdmin(s), fila = ad.negocioInactivo.filas.find((f) => f.numero === a.numero); await db.query(`update businesses set status = 'active' where id = $1`, [B]);
    ok(ad.porEntregar.cents >= x.total && fila?.cobrado === x.total && !JSON.stringify(ad).includes(SECRETO), 'el Super Admin: lo cobrado por entregar y los vivos de una tienda suspendida', fila);
    const pid = (await q1(`select id::text from payments where operation_id = $1::bigint`, [x.id])).id;
    const dc = (await db.query(`select column_name as c from information_schema.columns where table_name = 'disputes' and is_nullable = 'NO' and column_default is null and is_identity = 'NO'`)).rows.map((z) => z.c);
    const dv = { payment_id: pid, operation_id: x.id, business_id: B, city_id: 'hzl', amount_cents: x.total, reason: 'product_not_received', stripe_dispute_id: `dp_sim_t${RUN}`, status: 'needs_response', due_by: new Date(Date.now() + 864e5), number: `T${RUN}`, user_id: U };
    const cols = [...new Set([...dc, 'payment_id', 'operation_id', 'status'])].filter((c) => c in dv);
    const di = (await q1(`insert into disputes (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')}) returning id::text`, cols.map((c) => dv[c]))).id, ev = await DISP.evidenciaDe(di);
    ok(/fecha prometida/.test(ev?.resumen ?? '') && !JSON.stringify(ev).includes(SECRETO), 'la evidencia de una disputa lleva la fecha prometida y nada personal');
    await db.query(`update disputes set status = 'won' where id = $1::bigint`, [di]).catch(() => undefined);
    await mover(x.id, `fecha = (now() at time zone 'America/New_York')::date`); const cap = capturas, otro = (k, i) => String((Number(k) + i) % 10000).padStart(4, '0');
    ok(!(await tienda(a.numero, { que: 'recogio' })).ok && !(await tienda(a.numero, { que: 'recogio', codigo: otro(x.codigo, 1) })).ok && !(await tienda(a.numero, { que: 'recogio', identificacion: true })).ok, 'sin código, con otro o con identificación antes de su hora: no');
    const en = await Promise.all([1, 2, 3].map(() => tienda(a.numero, { que: 'recogio', codigo: x.codigo }))); x = await estado(a.numero);
    ok(en.filter((e) => e.ok).length === 1 && x.status === 'done' && x.stage === 'picked_up' && x.details.recogido_con === 'codigo' && x.pago === 'captured' && x.ref === 0 && capturas === cap && (await rec(x.id)).length === 1, 'tres toques con su código: se entrega una vez y no se vuelve a cobrar', { en, x });
    ok((await avisos(a.numero, 'enc_recogido')).length === 1 && (await avisos(a.numero, 'apt_recogido')).length === 0, `«${(await avisos(a.numero, 'enc_recogido'))[0]?.body}»`);
    x = await estado(p.numero); for (let i = 1; i <= 5; i++) r = await tienda(p.numero, { que: 'recogio', codigo: otro(x.codigo, i) });
    ok(r.agotado && !(await tienda(p.numero, { que: 'recogio', codigo: x.codigo })).ok && (await APT.apartadoVista(U, p.numero)).codigoCerrado, 'cinco fallos y el código ya no sirve');
    await db.query(`update operations set scheduled_at = now() - interval '1 minute' where number = $1`, [p.numero]); r = await tienda(p.numero, { que: 'recogio', identificacion: true });
    ok(r.ok && (await estado(p.numero)).details.recogido_con === 'identificacion' && capturas === cap, 'con su identificación, desde su hora', r);

    console.log('5 · Lo personal no sale');
    const fuga = await q1(`select (select count(*)::int from notifications n where n.title || n.body like $2) as a, (select count(*)::int from operation_events e join operations o on o.id = e.operation_id where o.business_id = $1 and e.note::text like $2) as e,
      (select count(*)::int from audit_entries where before::text || after::text like $2) as d, (select count(*)::int from email_outbox where html like $2) as c, (select count(*)::int from operations o where o.business_id = $1 and o.details::text like $2) as o`, [B, `%${SECRETO}%`]);
    ok(Object.values(fuga).every((n) => n === 0), `ni en avisos, eventos, auditoría, correos o la operación (${JSON.stringify(fuga)})`);
    ok((await q1(`select count(*)::int as n from operations o join payments p on p.operation_id = o.id where o.business_id = $1 and o.status in ('cancelled', 'declined', 'expired') and (p.status = 'held' or p.status in ('captured', 'partially_refunded') and p.refunded_cents < p.amount_cents)`, [B])).n === 0, 'ningún encargo que no siguió se quedó con dinero');
    ok((await existencias()) === E0, 'y al final las existencias son las del principio');
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.query(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} prd2-tiendas: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
