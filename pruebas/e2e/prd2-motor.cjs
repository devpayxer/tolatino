// P-2 (DB; plan docs/diseno/plan/productos-p2.md) · El motor de los encargos con fecha (lib/encargos.ts) contra la base de pruebas, con los archivos REALES
// (encargos, encargos-comun, cobros, dias-especiales, nota-linea, fotos-privadas, purgar) y una pasarela de mentira, sin servidor. Reglas de su tabla:
//  1. Fechas: anticipación + plazo, cerrado, días especiales, tope; «Cerrar por hoy», pausa y último pedido no bloquean; otra fecha se rechaza.
//  2. Cupo con candado: dos a la vez por el último lugar, entra uno; la base lo repite; cancelar lo devuelve.  3. Mínimo en paquetes.
//  4-5. La foto y el texto: quién los ve (RLS de verdad, como tolatino_app), 30 días, tope, teléfonos; la cuenta borrada espera a que termine.
//  6. Cancelar devuelve todo una vez; fuera de plazo no; carreras con aceptar y con la captura; el barrido.  7. El plazo para contestar es ≤ 24 h.
//  9. Cambio de hora y medianoche con el reloj del negocio (el «now()» de las consultas se fija: vale cualquier día).
// Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/prd2-motor.cjs
const ENT = require('../lib/entorno.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { declarar } = require('../lib/acceso-firmado.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `prd2-${RUN}`, OTRO = `prd2-otro-${RUN}`;

const D = cargar('apps/web/lib/db.ts'), db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const avisos = { avisar: async () => true, avisarMuchos: async () => undefined, avisarNegocio: async () => true };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
const P = completarPasarela({
  modo: () => 'simulador', devueltas: [], liberadas: [], yaCobrada: new Map(), alCobrar: null, decir: null,
  async cobrar(pi, n) { if (this.alCobrar) await this.alCobrar(pi); return { ok: true, cobrado: n }; },
  async liberar(pi) { this.liberadas.push(pi); return this.yaCobrada.has(pi) ? { ok: false, codigo: 'ya_cobrado', cobrado: this.yaCobrada.get(pi) } : { ok: true }; },
  async devolver(pi, n, llave) { if (this.decir) return this.decir; const ya = this.devueltas.find((x) => x.llave === llave); if (!ya) this.devueltas.push({ pi, n, llave }); return { ok: true, id: `re_prd2_${llave}` }; },
});
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': {}, './devolucion-consulta': {} });
const NOTA = cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') });
const COMUN = cargar('apps/web/lib/encargos-comun.ts', { './nota-linea': NOTA });
const vista = { on: false };
// S-82 · Lo que devuelve solo, de verdad, con esta base y esta pasarela.
const SOLA = cargar('apps/web/lib/devolucion-sola.ts', { './db': D, './cobros': cobros, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './dinero-comun': cargar('apps/web/lib/dinero-comun.ts'), './avisos': avisos, './dinero-alertas': alertas });
const SALT = cargar('apps/web/lib/salida-tienda.ts', { './db': D, './cobros': cobros, './devolucion-sola': SOLA, './avisos': avisos });
const E = cargar('apps/web/lib/encargos.ts', { './devolucion-sola': SOLA, './salida-tienda': SALT, './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts'), './db': D, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './cobros': cobros, './config': { cfgSql: (k) => `cfg_int('${k}')` }, './dias-especiales': cargar('apps/web/lib/dias-especiales.ts'),
  './encargos-comun': COMUN, './vista-equipo': { soloLectura: () => vista.on }, './dinero-alertas': alertas });
const medios = { mediosListos: () => true }, V = { ANCHOS: [320, 640, 1080, 1600], cifrasGuardadas: async () => ({}), clavesVariantes: () => [] }, borde = { encolarBorde: async () => [], purgarBordeYa() {} };
const FP = cargar('apps/web/lib/fotos-privadas.ts', { './db': D, './medios': medios, './fotos-variantes': V, './borde': borde });
const PG = cargar('apps/web/lib/datos/purgar.ts', { '../db': D, './mapa': { mapa: async () => [], ident: (x) => `"${x}"` }, '../mensajes-vecinos': { MENSAJES_DE: 'select 1' } });

const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Prd2') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
const item = async (es, o = {}) => (await q1(`insert into items (business_id, module, name, price_cents, channels, avail, av, sold_out, sold_out_until, sold_out_at, age_min) values ($1, 'menu', $2::jsonb, 1000, '{pick}', $3, $4::jsonb, $5, $6, now(), 0) returning id::text`,
  [o.negocio ?? B, JSON.stringify({ es, en: es }), o.av ? 'own' : 'siempre', o.av ? JSON.stringify(o.av) : null, !!o.agotado, o.agotado ?? 'hoy'])).id;
const encargo = (id, o) => db.query(`insert into item_encargo (item_id, enabled, lead_days, pack, min_packs, campos) values ($1::bigint, true, $2, $3, $4, $5::jsonb)`, [id, o.lead, o.pack ?? 1, o.min ?? 1, JSON.stringify(o.campos ?? [])]);
const foto = async (u, x = {}) => { const id = crypto.randomUUID(); await db.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values ($1::uuid, 'user', $2::text, $3, $2::text::uuid, $4, $5)`, [id, u, `/api/medios/privada/${id}`, x.status ?? 'visible', x.privada ?? true]); return id; };
// El reloj de las consultas del motor, fijo: `now()` pasa a ser ese momento (las del cupo usan clock_timestamp y no cambian).
const enEl = (ts, c = db) => ({ query: (s, v) => c.query(s.replace(/\bnow\(\)/g, `timestamptz '${ts}'`), v) });
const no = async (p, hint) => { try { await p; return false; } catch (e) { return hint ? e.hint === hint : true; } };

(async () => {
  try {
    for (const b of [B, OTRO]) {
      await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}')`, [b, `Prueba encargos ${RUN}`]);
      for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, $3, $4::jsonb)`, [b, d, d !== 0, d !== 0 ? '[["09:00","18:00"]]' : '[]']);
    }
    await db.query(`insert into encargo_settings (business_id, city_id, cap_dia) values ($1, 'hzl', 2)`, [B]);
    const U = await persona('Encarga'), U2 = await persona('Otra'), DUENA = await persona('Dueña'), AJENA = await persona('Ajena');
    await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña'), ($3, $4, 'owner', 'active', 'Ajena')`, [B, DUENA, OTRO, AJENA]);
    const CAMPOS = [{ k: 'mensaje', tipo: 'texto', es: 'Qué escribimos', en: 'What to write', req: true, tope: 20 }, { k: 'ref', tipo: 'foto', es: 'Foto', en: 'Photo', req: false }];
    const PASTEL = await item('Pastel prd2'), TAMAL = await item('Tamales prd2'), HOY = await item('Café prd2');
    await encargo(PASTEL, { lead: 2, campos: CAMPOS }); await encargo(TAMAL, { lead: 4, pack: 12, min: 2 });
    const pastel = (m = 'Feliz día Ana', ref) => ({ item: PASTEL, q: 1, campos: { mensaje: m, ...(ref ? { ref } : {}) } });
    const T0 = '2027-01-04 15:00:00-05'; // un lunes, 3 PM
    const fechas = async (ls, t = T0, b = B) => { const r = await E.fechasPosibles(enEl(t), b, ls); return r.ok ? Object.fromEntries(r.dias.map((d) => [d.fecha, d])) : r; };

    console.log('1 · Las fechas las dice el servidor');
    let F = await fechas([pastel()]);
    ok(!F['2027-01-06'] && F['2027-01-07']?.horas[0] === '15:00', `2 días + 24 h desde el lunes a las 3 PM: el jueves a las 3 PM es la primera (${Object.keys(F)[0]} ${F[Object.keys(F)[0]]?.horas[0]})`);
    ok(F['2027-01-08'].horas[0] === '09:00' && F['2027-01-08'].horas.at(-1) === '17:30', 'el viernes entero: de abrir a 30 minutos antes de cerrar');
    ok(!F['2027-01-10'] && !!F['2027-02-03'] && !F['2027-02-04'], 'el domingo cerrado no sale; 30 días adelante sí y 31 no');
    F = await fechas([pastel(), { item: TAMAL, q: 2 }, { item: HOY, q: 1 }]);
    ok(!F['2027-01-08'] && F['2027-01-09']?.horas[0] === '15:00', 'con tamales (4 días) y un café de hoy: manda la anticipación más larga y todo va para esa fecha');
    await db.query(`insert into special_hours (business_id, kind, date_from, date_to, closed, ranges) values ($1, 'holiday', '2027-01-12', '2027-01-12', true, '[]'), ($1, 'own', '2027-01-13', '2027-01-13', false, '[["10:00","12:00"]]')`, [B]);
    F = await fechas([pastel()]);
    ok(!F['2027-01-12'] && F['2027-01-13'].horas.join() === '10:00,10:30,11:00,11:30', 'el feriado no sale y el día con horas propias da las suyas');
    await db.query(`update businesses set closed_on = (now() at time zone 'America/New_York')::date, temp_closed_until = now() + interval '3 hours' where id = $1`, [B]);
    await db.query(`insert into menu_settings (business_id, pause_until, last_min) values ($1, now() + interval '2 hours', 30) on conflict (business_id) do update set pause_until = excluded.pause_until, last_min = 30`, [B]);
    ok(JSON.stringify(await fechas([pastel()])) === JSON.stringify(F), '«Cerrar por hoy», la pausa y el último pedido no cambian nada');
    await db.query(`update businesses set closed_on = null, temp_closed_until = null where id = $1`, [B]);
    const SAB = await item('Solo sábados prd2', { av: { d: [6], f: 600, t: 720 } }), NUNCA = await item('Agotado prd2', { agotado: 'manual' }), HOYNO = await item('Agotado hoy prd2', { agotado: 'hoy' });
    F = await fechas([pastel(), { item: SAB, q: 1 }]);
    ok(Object.keys(F)[0] === '2027-01-09' && F['2027-01-09'].horas.join() === '10:00,10:30,11:00,11:30' && !F['2027-01-11'], 'un producto con su propio horario limita los días y las horas');
    ok((await fechas([pastel(), { item: NUNCA, q: 1 }])).msg?.es.includes('agotado') && !!(await fechas([pastel(), { item: HOYNO, q: 1 }]))['2027-01-08'], 'agotado sin fecha no se puede; agotado solo hoy, sí');
    ok((await E.reglasCarrito(db, B, [{ item: HOY, q: 1 }])).hay === false && (await E.fechasPosibles(db, B, [{ item: HOY, q: 1 }])).ok === false, 'sin nada por encargo, es el pedido de siempre');
    const flag = await q1(`select enabled from feature_flags where key = 'productos.encargos'`);
    ok(flag.enabled, 'productos.encargos está encendido en pruebas');

    console.log('7 y 9 · Plazos, cambio de hora y medianoche');
    const pl = (t, fecha, hora, lead, tz = 'America/Denver') => E.plazos(enEl(t), { negocio: B, tz, fecha, hora, lead, responderH: 24 });
    let p = await pl('2027-03-01 12:00Z', '2027-03-15', '10:00', 2);
    ok(p.para === '2027-03-15T16:00:00.000Z' && p.prepFrom === '2027-03-13T17:00:00.000Z' && p.cancelUntil === p.prepFrom, `Denver, pasando al horario de verano: la preparación empieza a las 10 AM de allá (${p.prepFrom})`);
    ok(p.respondBy === '2027-03-02T12:00:00.000Z', 'contesta en 24 h');
    p = await pl('2027-03-13 05:00Z', '2027-03-15', '10:00', 2);
    ok(p.respondBy === p.prepFrom, 'si la preparación empieza antes de 24 h, contesta antes de que empiece');
    p = await pl('2027-10-20 12:00Z', '2027-11-08', '00:30', 1, 'America/Chicago');
    ok(p.para === '2027-11-08T06:30:00.000Z' && p.prepFrom === '2027-11-07T05:30:00.000Z', `Chicago, saliendo del verano y de madrugada (${p.prepFrom})`);
    ok(COMUN.horasDeRecogida([['18:00', '02:00']], [['18:00', '02:00']]).map(COMUN.horaTexto).join() === '00:00,00:30,01:00,01:30,18:00,18:30,19:00,19:30,20:00,20:30,21:00,21:30,22:00,22:30,23:00,23:30', 'un horario que pasa de medianoche: la madrugada cuenta en el día en que cae');
    ok(COMUN.horasDeRecogida([['00:00', '00:00']], [['00:00', '00:00']]).length === 48, 'abierto 24 horas: el día entero');
    await db.query(`update business_hours set ranges = '[["00:00","06:00"]]', open = true where business_id = $1`, [OTRO]);
    const P3 = await item('Pan prd2', { negocio: OTRO }); await encargo(P3, { lead: 1 });
    F = await fechas([{ item: P3, q: 1 }], '2027-03-05 12:00Z', OTRO);
    ok(F['2027-03-13'].horas.includes('02:30') && !F['2027-03-14'].horas.includes('02:00') && !F['2027-03-14'].horas.includes('02:30') && F['2027-03-14'].horas.includes('03:00'), 'el 14 de marzo no existen las 2:00 ni las 2:30: no se ofrecen');
    const c0 = await db.connect();
    try { // Otra zona: el reloj es el de la ciudad del negocio, no uno fijo.
      await c0.query('begin'); await c0.query(`update cities set timezone = 'America/Los_Angeles' where id = 'hzl'`);
      const r = await E.fechasPosibles(enEl(T0, c0), B, [pastel()]);
      ok(r.dias[0].fecha === '2027-01-07' && r.dias[0].horas[0] === '12:00', `en Los Ángeles, a la misma hora del mundo, la primera es el jueves a mediodía (${r.dias[0].horas[0]})`);
    } finally { await c0.query('rollback'); c0.release(); }

    console.log('3 · Paquetes');
    const r1 = await E.reglasCarrito(db, B, [{ item: TAMAL, q: 1 }]);
    ok(!r1.ok && r1.msg.es === '«Tamales prd2» se encarga desde 2 paquetes de 12.' && r1.msg.en.includes('2 packs of 12'), r1.msg?.es);
    ok((await E.reglasCarrito(db, B, [{ item: TAMAL, q: 1 }, { item: TAMAL, q: 1 }])).ok && !(await E.reglasCarrito(db, B, [{ item: TAMAL, q: 2.5 }])).ok, 'dos líneas de una suman el mínimo; media, no');
    ok(await no(encargo(await item('x1 prd2'), { lead: 61 })) && await no(encargo(await item('x2 prd2'), { lead: 1, pack: 5 })) && await no(encargo(await item('x3 prd2'), { lead: 1, campos: [...CAMPOS, { k: 'z', tipo: 'texto', es: 'Tres', en: 'Three', req: false, tope: 5 }] })), 'la base: hasta 60 días, paquetes de 1, 6, 12 o 24 y 2 campos');
    const RON = await item('Ron prd2'); await db.query(`update items set restricted = 'alcohol' where id = $1::bigint`, [RON]);
    ok(await no(encargo(RON, { lead: 1 }), 'encargo_alcohol') && !(await E.reglasCarrito(db, B, [pastel(), { item: RON, q: 1 }])).ok, 'el alcohol nunca es por encargo, ni mezclado');

    // Un día cercano de verdad para guardar (la base mira el reloj real).
    const real = (await E.fechasPosibles(db, B, [pastel()])).dias, DIA = real[2].fecha, HORA = real[2].horas[0], DIA2 = real[4].fecha;
    let n = 0;
    // Lo que harán las piezas de Comida y Tiendas: reservar, insertar la operación y sus líneas, guardar.
    const crear = async (u, ls, fecha = DIA, o = {}) => D.tx(async (c) => {
      const r = await E.reservarEncargo(c, { negocio: B, userId: u, lineas: ls, fecha, hora: HORA, modo: o.modo });
      if (!r.ok) return r;
      if (o.espera) await o.espera();
      const num = (await c.query(`select nextval('operations_order_seq')::text as n`)).rows[0].n;
      const op = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, pay_mode, respond_by, client_key, subtotal_cents, total_cents, is_test)
        values ($1, 'order', 'hzl', $2, $3, 'pending', 'sent', 'pickup', $4, 'app', $5, gen_random_uuid(), 1000, 1000, true) returning id::text`, [num, B, u, r.plan.para, r.plan.respondBy])).rows[0].id;
      const lineas = [];
      for (const l of ls) lineas.push((await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents) values ($1, $2, '{"es":"x","en":"x"}', $3, 1000, 1000) returning id::text`, [op, l.item, l.q])).rows[0].id);
      await E.guardarEncargo(c, { opId: op, userId: u, plan: r.plan, lineas });
      const pi = `pi_prd2_${RUN}_${++n}`;
      await cobros.registrarRetencion(c, { opId: op, userId: u, negocio: B, city: 'hzl', total: 1000, comision: 0, r: { ok: true, pi, estado: 'retenido', marca: 'visa', ultimos4: '4242', huella: null } });
      return { ok: true, op, num, pi, lineas, plan: r.plan };
    });
    const aceptar = async (x, cobra = true) => { const u = await db.query(`update operations set status = 'confirmed', stage = 'accepted', confirmed_at = now(), answered_at = now() where id = $1::bigint and status = 'pending'`, [x.op]); if (u.rowCount && cobra) await cobros.cobrarOperacion(x.op); return u.rowCount === 1; };
    const pago = (x) => q1(`select status as st, amount_cents::int as amt, refunded_cents::int as ref from payments where operation_id = $1::bigint`, [x.op]);
    const dev = (x) => P.devueltas.filter((d) => d.pi === x.pi);
    const libera = (fecha) => db.query(`update operations o set status = 'expired', updated_at = now() from operation_encargos e where e.operation_id = o.id and e.business_id = $1 and e.fecha = $2 and o.status in ('pending', 'confirmed')`, [B, fecha]);

    console.log('1, 4 y 5 · Lo que se rechaza al reservar');
    const mal = async (ls, fecha, re, o) => { const r = await crear(U, ls, fecha, o); ok(!r.ok && re.test(r.msg.es) && !!r.msg.en, r.msg?.es ?? 'entró'); return r; };
    await mal([pastel()], (await q1(`select (now() at time zone 'America/New_York')::date::text as d`)).d, /ya no se puede/);
    await mal([pastel()], '2031-01-06', /ya no se puede/); await mal([pastel()], '2031-02-31', /Elige el día/); await mal([pastel()], "x'", /Elige el día/);
    await mal([pastel('')], DIA, /Falta «Qué escribimos»/); await mal([pastel('x'.repeat(21))], DIA, /hasta 20 letras/);
    await mal([pastel('llama 570-555-0123')], DIA, /no van teléfonos/); await mal([pastel('mira www.sitio.net')], DIA, /no van teléfonos/);
    await mal([{ item: PASTEL, q: 1, campos: { mensaje: 'Ana', otro: 'x' } }], DIA, /El producto cambió/);
    await mal([pastel('Ana', await foto(U2))], DIA, /Sube la foto otra vez/); await mal([pastel('Ana', await foto(U, { status: 'review' }))], DIA, /Sube la foto otra vez/); await mal([pastel('Ana', await foto(U, { privada: false }))], DIA, /Sube la foto otra vez/);
    const rd = await mal([pastel()], DIA, /solo para recoger/, { modo: 'delivery' });
    ok(rd.modo === true && (await q1(`select count(*)::int as n from operation_encargos where business_id = $1`, [B])).n === 0, 'la entrega se rechaza por ahora y nada quedó guardado');

    console.log('2 · Cupo');
    const [a, b2, c3] = await Promise.all([crear(U, [pastel()]), crear(U2, [pastel()]), crear(U, [{ item: TAMAL, q: 2 }], DIA)].map((x) => x.catch((e) => ({ ok: false, msg: { es: e.message } }))));
    ok([a, b2].filter((x) => x.ok).length + (c3.ok ? 1 : 0) === 2, `tres a la vez con cupo de 2: entran dos (${[a, b2, c3].map((x) => x.ok ? 'sí' : x.msg.es).join(' · ')})`);
    ok((await E.fechasPosibles(db, B, [pastel()])).dias.find((d) => d.fecha === DIA).lleno === true, 'el día sale sin cupo');
    const x0 = [a, b2, c3].find((x) => x.ok);
    ok(await no(D.tx(async (c) => { const o = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, pay_mode, client_key) values (nextval('operations_order_seq')::text, 'order', 'hzl', $1, $2, 'pending', 'pickup', 'app', gen_random_uuid()) returning id`, [B, U])).rows[0].id;
      await c.query(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until) values ($1, $2, 'hzl', $3, now(), now())`, [o, B, DIA]); }), 'encargo_lleno'), 'la base tampoco deja pasar el tercero');
    ok(await no(db.query(`update operation_encargos set fecha = fecha + 1 where operation_id = $1::bigint`, [x0.op])) && await no(db.query(`update operation_encargos set cobro_pct = 50 where operation_id = $1::bigint`, [x0.op])), 'la fecha no se cambia y se cobra el 100 %');
    const cx0 = await E.cancelarEncargo((await q1(`select user_id::text as u from operations where id = $1::bigint`, [x0.op])).u, x0.num, 'otra');
    ok(cx0.ok && !cx0.aceptado && cx0.devolucion.e === 'liberada' && (await pago(x0)).st === 'released', 'cancelar sin aceptar: se suelta la tarjeta');
    ok((await E.fechasPosibles(db, B, [pastel()])).dias.find((d) => d.fecha === DIA).quedan === 1, '… y su lugar vuelve');
    await libera(DIA);

    console.log('6 · Cancelar con lo cobrado');
    const v = await crear(U, [pastel('Feliz día Ana', await foto(U))]);
    ok(v.ok && await aceptar(v) && (await pago(v)).st === 'captured', 'aceptado: cobrado entero');
    ok((await E.puedeCancelar(db, v.op, U)).puede && (await E.puedeCancelar(db, v.op, U2)) === null && !(await E.cancelarEncargo(U2, v.num, null)).ok, 'puede quien encargó; otra persona, no');
    const dos = await Promise.all([E.cancelarEncargo(U, v.num, 'otra'), E.cancelarEncargo(U, v.num, 'otra')]);
    const otra = await E.cancelarEncargo(U, v.num, 'otra');
    ok(dos.every((x) => x.ok) && otra.ya && dev(v).length === 1 && dev(v)[0].n === 1000 && dev(v)[0].llave.startsWith(`ccx-${v.op}-p`) && (await pago(v)).ref === 1000, `tres toques: una sola devolución de todo (${dos.map((x) => x.devolucion?.e)})`);
    ok((await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'cancelled'`, [v.op])).n === 1, '… y un solo evento');
    const tarde = await crear(U, [pastel()]); await aceptar(tarde);
    await db.query(`set session_replication_role = replica; update operation_encargos set cancel_until = now() - interval '1 minute', prep_from = now() - interval '1 minute' where operation_id = ${tarde.op}; set session_replication_role = default`);
    const rt = await E.cancelarEncargo(U, tarde.num, null);
    ok(!rt.ok && /preparación ya empezó/.test(rt.msg.es) && dev(tarde).length === 0 && (await q1(`select status from operations where id = $1::bigint`, [tarde.op])).status === 'confirmed', `empezada la preparación, no: «${rt.msg?.es}»`);
    await libera(DIA);
    const car = await crear(U, [pastel()]);
    const [acp, cxl] = await Promise.all([aceptar(car), E.cancelarEncargo(U, car.num, null)]);
    await db.query(`update operations set updated_at = now() - interval '5 minutes' where id = $1::bigint`, [car.op]); await E.barrerEncargosSinDevolver();
    const pc = await pago(car);
    ok(cxl.ok && (pc.st === 'released' || pc.ref === 1000), `aceptar y cancelar a la vez (aceptó: ${acp}): nunca queda cobrado (${pc.st}, devuelto ${pc.ref})`);
    // La captura iba en camino: al soltar, la pasarela dice que ya estaba cobrada → se devuelve todo.
    const enc = await crear(U, [pastel()]); await aceptar(enc, false); P.yaCobrada.set(enc.pi, 1000);
    const re = await E.cancelarEncargo(U, enc.num, null);
    const al = await q1(`select (select n.action from money_alert_notes n where n.alert_id = a.id order by n.id desc limit 1) as x from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'cobrada:' || (select id::text from payments where operation_id = $1::bigint)`, [enc.op]);
    ok(re.ok && re.devolucion.e === 'hecha' && dev(enc).length === 1 && (await pago(enc)).ref === 1000 && !al, 'resultó cobrada al soltar: se devuelve todo y el equipo no recibe nada (S-82)');
    // La captura se anota DESPUÉS de cancelar (el proceso que cobraba tardó): lo termina el barrido, una vez.
    const lento = await crear(U, [pastel()]); await aceptar(lento, false);
    await db.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), updated_at = now() - interval '5 minutes' where id = $1::bigint`, [lento.op]);
    await db.query(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint`, [lento.op]);
    await E.barrerEncargosSinDevolver(); await E.barrerEncargosSinDevolver();
    ok(dev(lento).length === 1 && dev(lento)[0].n === 1000 && (await pago(lento)).ref === 1000, 'cancelado y cobrado sin devolver: el barrido lo termina una vez');
    // Sin respuesta de la pasarela: queda en camino, con su llave; el segundo toque la termina y no la repite.
    const red = await crear(U, [pastel()]); await aceptar(red); P.decir = { ok: false, codigo: 'red' };
    const r2 = await E.cancelarEncargo(U, red.num, null); P.decir = null; const r3 = await E.cancelarEncargo(U, red.num, null); for (const f of (await db.query(`select r.id::text as id from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint and r.status = 'pending'`, [red.op])).rows) await cobros.ejecutarDevolucionPago(f.id, { barrido: true });
    ok(r2.devolucion.e === 'en_camino' && ['en_camino', 'hecha'].includes(r3.devolucion.e) && dev(red).length === 1 && (await pago(red)).ref === 1000, 'sin respuesta: en camino; el barrido la termina, una vez');
    ok((await q1(`select count(*)::int as n from operations o join payments p on p.operation_id = o.id where o.business_id = $1 and o.status = 'cancelled' and p.status = 'captured'`, [B])).n === 0, 'ningún encargo cancelado se quedó con el dinero');

    console.log('4 y 5 · Quién ve el texto y la foto');
    const media = await foto(U), s = await crear(U, [pastel('Para mi abuela', media)], DIA2); await aceptar(s);
    const mio = await E.leerPersonalizado(s.op, { usuario: U }), suyo = await E.leerPersonalizado(s.op, { negocio: B });
    ok(mio.length === 2 && mio[0].texto === 'Para mi abuela' && mio[1].foto === `/api/medios/privada/${media}` && mio[0].etiqueta.en === 'What to write' && JSON.stringify(suyo) === JSON.stringify(mio), 'quien encargó y el negocio ven lo mismo');
    vista.on = true; const eq = await E.leerPersonalizado(s.op, { negocio: B }); vista.on = false;
    ok(eq.length === 0 && (await E.leerPersonalizado(s.op, { usuario: U2 })).length === 0 && (await E.leerPersonalizado(s.op, { negocio: OTRO })).length === 0, 'el equipo mirando el panel, otra persona y otro negocio: nada');
    const c = await db.connect();
    const ve = async (quien) => { await c.query('begin'); try { await c.query('set local role tolatino_app'); if (quien) await declarar(c, quien); return (await c.query(`select count(*)::int as n from operation_line_encargo where operation_id = $1::bigint`, [s.op])).rows[0].n; } finally { await c.query('rollback'); } };
    try {
      ok(await ve(`usuario:${U}`) === 2 && await ve(`negocio:${B}`) === 2 && await ve('sistema:purga') === 2, 'la base, como el rol de la app: la persona, su negocio y el sistema');
      ok(await ve(`equipo:${U}`) === 0 && await ve(`usuario:${U2}`) === 0 && await ve(`negocio:${OTRO}`) === 0 && await ve(null) === 0, '… y el equipo, otra persona, otro negocio o sin declarar: cero filas');
    } finally { c.release(); }
    const permiso = (u, equipo) => FP.permisoFotoPrivada(db, media, { userId: u, ...(equipo ? { equipo: async () => ({ id: u, colas: ['sop', 'cuidado', 'salir', 'estafa', 'renta', 'medios'], ciudades: [], vidrio: async () => true }) } : {}) });
    await db.query(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason) select 'H' || $2, id, business_id, city_id, user_id, 'otro' from operations where id = $1::bigint`, [s.op, RUN]);
    ok((await permiso(DUENA)).por === 'negocio' && (await permiso(U)).ok && !(await permiso(AJENA)).ok && !(await permiso(U2, true)).ok, 'la ruta de la foto: el negocio y quien encargó; ni otro negocio ni el equipo');
    ok(!(await crear(U2, [pastel('Ana', media)], DIA2)).ok && !(await crear(U, [pastel('Ana', media)], DIA2)).ok, 'una foto ya usada no se vuelve a usar');

    console.log('5 · La cuenta borrada espera al encargo');
    const purga = async () => { const k = await db.connect(); try { await k.query('begin'); await k.query(`select set_config('tl.purga', 'si', true)`);
      const fuera = (await PG.fotosDe(k, U, null)).some((f) => f.id === media);
      const h = (await k.query(`select set_sql, por_sql, pendiente_sql from data_map where tabla = 'operation_line_encargo'`)).rows[0];
      await k.query(`update operation_line_encargo set ${h.set_sql} where (${h.por_sql}) and operation_id = ${s.op}`, [U]);
      await k.query(`update media set status = 'removed', url = 'privado/borrada', purged_at = now() where id = $1::uuid`, [media]);
      const pend = (await k.query(`select n::int from datos_purga_pendiente_hijas($1::uuid) where tabla = 'operation_line_encargo'`, [U])).rows[0]?.n ?? 0;
      const q = (await k.query(`select (select count(*)::int from operation_line_encargo where operation_id = $1::bigint and num_nonnulls(texto, media_id) = 1) as n, (select purged_at is null from media where id = $2::uuid) as viva`, [s.op, media])).rows[0];
      await k.query('rollback'); return { fuera, pend, ...q }; } finally { k.release(); } };
    let z = await purga();
    ok(!z.fuera && z.n === 2 && z.viva && z.pend > 0, 'con el encargo vivo, el texto y la foto se quedan y la purga queda pendiente');
    await db.query(`update operations set status = 'done', stage = 'picked_up', done_at = now() - interval '29 days' where id = $1::bigint`, [s.op]);
    z = await purga();
    ok(z.fuera && z.n === 0 && !z.viva, 'al terminar, se vacían los dos');
    ok((await permiso(DUENA)).ok && (await E.leerPersonalizado(s.op, { negocio: B }))[1].foto, 'a los 29 días el negocio todavía ve la foto');
    await db.query(`update operations set done_at = now() - interval '31 days' where id = $1::bigint`, [s.op]);
    const v31 = await E.leerPersonalizado(s.op, { negocio: B });
    ok(!(await permiso(DUENA)).ok && v31[1].foto === null && v31[1].fotoVencida && v31[0].texto === 'Para mi abuela' && (await permiso(U)).ok, 'a los 31 ya no (ni en la ruta); quien encargó, sí');
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.query(`update businesses set status = 'suspended' where id = any($1)`, [[B, OTRO]]).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} prd2-motor: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
