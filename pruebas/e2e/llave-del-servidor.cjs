// Seguridad · S-65 · La llave de un cobro, un pedido o una devolución la da y la guarda el servidor (lib/llave-servidor.ts, 1170). Con los archivos reales y el simulador de pagos: viaje, renta,
// «un día más», devolución, ajuste a un repartidor, precio de una mudanza y cambio de hora de una cita; y quién ve la llave (RLS). Cuenta filas, no textos. Precondiciones propias (corre dos veces seguidas). Guardián: reintentoNoRepite.
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre, tarjeta } = require('../lib/negocio-nuevo.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
const VAN = 'van-express-nyc', RUN = crypto.randomBytes(4).toString('hex'), id = () => crypto.randomUUID();
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 400)}`); } };
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
// Los motores corren con el rol de la app (con RLS), como el sandbox; la preparación y las cuentas, como la dueña de la base.
const DA = cargar('apps/web/lib/db.ts'), app = DA.db();
if (app === db) { console.error('✗ los motores usan la misma conexión que la preparación: no probaría la RLS'); process.exit(1); }
app.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => process.exit(1)); });
const n = async (s, v) => Number((await q1(`select count(*)::int as n from ${s}`, v)).n);
const SES = { staff: null };
const avisos = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : k === '__esModule' ? true : async () => undefined) });
const auditar = (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
const STUBS = {
  'apps/web/lib/db.ts': DA, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/admin.ts': { staff: async () => SES.staff, requerir: async () => SES.staff, auditar },
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const lib = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS);
const persona = async (nom) => {
  const tel = telLibre();
  return { id: (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'Llave', 'hzl', 'es', true) returning id::text`, [`+1${tel}`, nom])).id, tel, pm: tarjeta(tel) };
};

(async () => {
  const fin = [];
  try {
    const K = lib('llave-servidor'), C = await persona('Clara'), OTRA = await persona('Olga'), F = await persona('Finanzas'), DU = await persona('Dora'), T = `llave-${RUN}`;
    const cobra = (b) => db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)
      on conflict (business_id) do update set status = 'enabled', charges_enabled = true, payouts_enabled = true, simulated = true`, [b]);
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-HOGAR', $2, 'active', '{svc,renta}')`, [T, `Llave ${RUN}`]);
    await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [T, DU.id]);
    for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [T, d]);
    await cobra(T);
    const estado = async (k) => (await q1(`select status as st, result, seen_at is not null as vista from action_keys where id = $1::uuid`, [k]));

    console.log('1 · Un viaje: la respuesta se pierde y se vuelve a abrir');
    {
      const V = lib('viajes'); await cobra(VAN);
      const it = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status, duration_min) values ($1, 'svc', $2::jsonb, 6000, 'priv', '{}', true, 'live', 60) returning id::text`, [VAN, JSON.stringify({ es: `Viaje ${RUN}`, en: `Trip ${RUN}` })])).id;
      fin.push(() => db.query(`update items set removed_at = now(), status = 'hidden' where id = $1::bigint`, [it]));
      const dir = (await q1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '100 W Broad St', '18201', 'hzl') returning id::text`, [C.id])).id, dia = (await q1(`select ((now() at time zone 'America/New_York')::date + 2)::text as d`)).d;
      const pedir = (clave, m = 720) => V.reservarViaje(C.id, VAN, { svc: it, day: dia, m, adults: 2, kids: 0, bagsExtra: 0, pickup: dir, pm: C.pm, clave, visto: { total: 6000 } }, 'pruebas');
      const viajes = () => n(`operations where user_id = $1 and kind = 'trip'`, [C.id]), abre = (como) => K.darLlave(C.id, 'viaje', VAN, como);
      const dos = await Promise.all([abre(), abre()]), a = dos[0].clave;
      ok(!!a && dos[1].clave === a && (await abre()).clave === a, 'al recargar y en otro teléfono suyo a la vez: la misma llave', dos);
      ok((await K.darLlave(OTRA.id, 'viaje', VAN)).clave !== a, 'otra persona recibe la suya');
      const r = await pedir(a); if (r.ok) fin.push(() => V.viajeCliente(C.id, r.numero, 'cancelar'));
      const h = await abre();
      ok(r.ok && h.clave === null && h.hecho?.numero === r.numero && h.hecho.ver === `/viaje/${r.numero}` && await viajes() === 1, 'al reabrir no hay llave: se enseña lo que ya se pidió', { r, h });
      const x = await abre({ no: a });
      ok(x.clave === null && x.hecho?.numero === r.numero && (await estado(a)).st === 'done', 'cambiar la llave de algo que sí se hizo tampoco da otra: lo enseña', x);
      const rep = await pedir(a);
      ok(rep.ok && rep.numero === r.numero && await viajes() === 1, 'la misma llave contesta el mismo viaje', rep);
      const b = await abre({ otro: true });
      ok(!!b.clave && b.clave !== a && (await estado(a)).vista, '«Hacer otro»: llave nueva y lo anterior queda visto', b);
      const r2 = await Promise.all([pedir(b.clave, 840), pedir(b.clave, 840)]); if (r2[0].ok) fin.push(() => V.viajeCliente(C.id, r2[0].numero, 'cancelar'));
      ok(r2.every((y) => y.ok) && r2[0].numero === r2[1].numero && r2[0].numero !== r.numero && await viajes() === 2, 'dos a propósito: dos viajes; dos envíos a la vez del segundo: uno', r2);
      ok((await K.llaveVista(C.id, b.clave)).antes === false && (await K.llaveVista(C.id, b.clave)).antes === true, 'la primera pantalla que lo enseña es la que lo cuenta como nuevo');
      const c = (await abre()).clave, d = (await abre({ no: c })).clave, viejo = await pedir(c, 960);
      ok(!!d && d !== c && !viejo.ok && await viajes() === 2, 'una llave que se cambió ya no pide nada', viejo);
      const vieja = await pedir(id(), 960); if (vieja.ok) fin.push(() => V.viajeCliente(C.id, vieja.numero, 'cancelar'));
      ok(vieja.ok && await viajes() === 3, 'una versión anterior de la app, con su propia llave, sigue pidiendo', vieja);
      const e = (await K.darLlave(C.id, 'viaje', VAN)).clave, carrera = await Promise.all([pedir(e, 1080), abre({ no: e })]), quedo = (await estado(e)).st;
      if (carrera[0].ok) fin.push(() => V.viajeCliente(C.id, carrera[0].numero, 'cancelar'));
      ok(carrera[0].ok ? quedo === 'done' && carrera[1].hecho?.numero === carrera[0].numero : quedo === 'no' && !!carrera[1].clave && carrera[1].clave !== e, 'pedir y cambiar la llave a la vez: o se hizo y se enseña, o no se hizo y hay otra', { carrera, quedo });
      const f1 = (await K.darLlave(C.id, 'viaje', VAN, { otro: true })).clave, verif = (st) => db.query(`insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, status, expires_at)
        values ($1, $2, $2, $3, $4, 'hzl', 'en_sesion', 6000, $5, $6, now() + interval '20 minutes')`, [`pi_sim_${id()}`, `viaje-${f1}-${id()}`, C.id, VAN, C.pm, st]);
      await verif('pendiente');
      ok((await abre({ no: f1 })).clave === f1 && (await estado(f1)).st === 'open', 'con el banco verificando un cobro de esa llave, no se cambia');
      await db.query(`update payment_actions set status = 'fallo' where user_id = $1 and base_idem like $2`, [C.id, `viaje-${f1}-%`]);
      const f2 = (await abre({ no: f1 })).clave; ok(!!f2 && f2 !== f1, 'cuando el banco dijo que no, sí');
      const otroTipo = (await K.darLlave(C.id, 'fiesta', VAN)).clave, otroSobre = (await K.darLlave(C.id, 'viaje', T)).clave, t0 = await viajes();
      const m1 = await pedir(otroTipo, 600), m2 = await pedir(otroSobre, 600);
      ok(!m1.ok && !m2.ok && await viajes() === t0 && (await estado(otroTipo)).st === 'open', 'una llave de otra clase o de otro negocio no pide este viaje', { m1, m2 });
      ok(!(await K.darLlave(C.id, 'lo-que-sea', VAN)).ok && !(await K.darLlave(C.id, 'viaje', "x' or 1")).ok, 'una clase o un sobre que no existen no dan llave');
    }

    console.log('2 · Una renta y «un día más»');
    {
      const RE = lib('rentas');
      const it = (await q1(`insert into items (business_id, module, name, price_cents, deposit_cents, stock_mode, stock_left, sell, status) values ($1, 'renta', '{"es":"Taladro","en":"Drill"}', 3000, 5000, 'qty', 3, true, 'live') returning id::text`, [T])).id;
      const o = await RE.opcionesRenta(T, it), clave = (await K.darLlave(C.id, 'renta', `${T}:${it}`)).clave;
      const apartar = (visto = { total: 3000, deposito: 5000 }) => RE.apartarRenta(C.id, { negocio: T, item: it, dias: 1, recoger: o.dias[0].f, pm: C.pm, clave, visto }, 'pruebas');
      // La pantalla manda el precio y el depósito que enseña (S-48): sin ellos, o con los de antes, no se aparta y la misma llave sigue sirviendo.
      const sin = [await apartar(null), await apartar({ total: 2900, deposito: 5000 }), await apartar({ total: 3000, deposito: 4000 })];
      ok(sin.every((x) => !x.ok && x.cambio) && await n(`rentals where user_id = $1`, [C.id]) === 0, 'sin el precio que se veía, o con uno viejo: no se aparta', sin);
      const r = await Promise.all([apartar(), apartar()]), h = await K.darLlave(C.id, 'renta', `${T}:${it}`);
      ok(r.every((x) => x.ok) && r[0].numero === r[1].numero && await n(`rentals where user_id = $1`, [C.id]) === 1 && h.hecho?.numero === r[0].numero, 'dos envíos a la vez: una renta; al reabrir se enseña', { r, h });
      const num = r[0].numero;
      // De noche, con el negocio ya cerrado, el primer día para recoger es mañana: aquí se recoge hoy a cualquier hora (días de la ciudad, no de la base).
      await db.query(`update rentals r set pick_on = pick_on - x.n, due_on = due_on - x.n from (select r2.id, greatest(0, r2.pick_on - (now() at time zone c.timezone)::date) as n from rentals r2 join operations o on o.id = r2.operation_id join cities c on c.id = o.city_id where o.number = $1) x where r.id = x.id`, [num]);
      const rec = await RE.rentaNegocio(T, num, { que: 'recogio' }, DU.id);
      const due = async () => (await q1(`select r.due_on::text as d from rentals r join operations o on o.id = r.operation_id where o.number = $1`, [num])).d;
      const veces = () => n(`offsession_charges q join operations o on o.id = q.operation_id where o.number = $1 and q.detail->>'que' = 'dia'`, [num]);
      const abre = (como) => K.darLlave(C.id, 'renta_dia', num, como), k1 = (await abre()).clave;
      const mas = (k, hasta) => RE.rentaCliente(C.id, num, 'dia', undefined, k, undefined, hasta), antes = await due();
      const d1 = await mas(k1, antes), d2 = await mas(k1, antes), h2 = await abre();
      ok(rec.ok && d1.ok && d2.ok && await veces() === 1 && await due() !== antes, 'el mismo toque dos veces: un día y un cobro', { rec, d1, d2, v: await veces() });
      ok(h2.clave === null && !!h2.hecho, 'si no llegó a verlo, al reabrir se le dice', h2);
      const k2 = (await abre({ otro: true })).clave, d3 = await mas(k2, await due());
      ok(!!k2 && k2 !== k1 && d3.ok && await veces() === 2, 'otro día a propósito: otro cobro', { d3, v: await veces() });
    }

    console.log('3 · Una devolución del equipo');
    SES.staff = { id: F.id, role: 'admin', roleName: 'Finanzas', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['sop'], puede: () => true };
    {
      const ATX = cargarApp('apps/web/app/admin/acciones-tx.ts', STUBS), pi = `pi_sim_llave_${RUN}`;
      const o = await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, done_at, client_key, is_test)
        values (nextval('operations_order_seq')::text, 'order', 'hzl', $1, $2, 'done', 'picked_up', 'pickup', 'app', 5000, 0, 5000, now() - interval '3 hours', now() - interval '2 hours', gen_random_uuid(), true) returning id::text, number`, [T, C.id]);
      await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ($1, 5000, 400, $2, 'succeeded', 5000, 'pm_sim_visa_4242')`, [pi, `acct_sim_${T}`]);
      const pid = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated, seq)
        values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 5000, 5000, 400, 'captured', 'visa', '4242', now() - interval '2 hours', true, 1) returning id::text`, [o.id, C.id, T, pi])).id;
      const filas = () => n(`refunds where payment_id = $1::bigint`, [pid]), abre = (como) => K.darLlave(F.id, 'devolucion_tx', o.number, como);
      const k = (await abre()).clave, dev = (kk, v) => ATX.devolverTx(o.number, '5.00', 'Llegó incompleto', kk, v);
      const a = await dev(k, 0), h = await abre(), a2 = await dev(k, 0);
      ok(a.ok && a2.ok && h.clave === null && !!h.hecho && await filas() === 1, 'sale una vez; al reabrir la hoja se dice que ya salió', { a, a2, h });
      const mal = await ATX.devolverTx(o.number, '7.00', 'Llegó incompleto', k, 500), menos = await ATX.devolverTx(o.number, '3.00', 'Llegó incompleto', k, 500);
      ok(!mal.ok && !menos.ok && /devolvieron \$5\./.test(mal.mensaje) && /devolvieron \$5\./.test(menos.mensaje) && await filas() === 1, 'la misma llave con otro monto: que no, con lo que ya se devolvió', { mal, menos });
      const CO = lib('cobros'), directo = await CO.devolverPago({ paymentId: pid, centavos: 900, por: 'admin', actorId: F.id, motivo: 'Llegó incompleto', idem: `adm-${k}-p${pid}` });
      ok(!directo.ok && /devolvieron \$5\./.test(directo.msg.es) && await filas() === 1, 'el motor tampoco dice «listo» con otro monto', directo);
      const ajena = (await K.darLlave(F.id, 'devolucion_tx', 'otra-operacion')).clave, d9 = await dev(ajena, 500);
      ok(!d9.ok && await filas() === 1, 'la llave de otra operación no devuelve esta', d9);
      const k2 = (await abre({ otro: true })).clave, b = await dev(k2, 500);
      ok(b.ok && k2 !== k && await filas() === 2, 'otra a propósito sí sale', b);
    }

    console.log('4 · Un ajuste al saldo de un repartidor');
    {
      const RD = lib('repartidor-dinero'), R = await persona('Rolando');
      await db.query(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', 'Rolando')`, [R.id]);
      const filas = async () => (await n(`driver_ledger where user_id = $1`, [R.id])) + (await n(`driver_adjust_requests where user_id = $1`, [R.id]));
      const abre = (como) => K.darLlave(F.id, 'ajuste_rep', R.id, como), k = (await abre()).clave;
      const aj = (llave, centavos, nota) => RD.asientoDelEquipo(SES.staff, { repartidor: R.id, clase: 'adjustment', centavos, nota, llave: `adm-${llave}` });
      const dos = await Promise.all([aj(k, 100, 'Bono por la lluvia'), aj(k, 100, 'Bono por la lluvia')]), h = await abre();
      ok(dos.every((x) => x.ok) && await filas() === 1 && h.clave === null && !!h.hecho, 'dos a la vez: un asiento; al reabrir se dice', { dos, h, f: await filas() });
      const mal = await aj(k, 250, 'Bono por la lluvia');
      ok(!mal.ok && await filas() === 1, 'la misma llave con otro monto: que no', mal);
      const R2 = await persona('Ramiro'); await db.query(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', 'Ramiro')`, [R2.id]);
      const kR2 = (await K.darLlave(F.id, 'ajuste_rep', R2.id)).clave, cruz = await aj(kR2, 100, 'Bono cruzado');
      ok(!cruz.ok && await filas() === 1, 'la llave de otro repartidor no anota en este', cruz);
      const k2 = (await abre({ otro: true })).clave, k3 = (await abre({ no: k2 })).clave, viejo = await aj(k2, 150, 'Bono por la nieve'), otro = await aj(k3, 150, 'Bono por la nieve');
      ok(!viejo.ok && otro.ok && await filas() === 2, 'la llave cambiada no anota; la que da el servidor sí', { viejo, otro });
    }

    console.log('5 · Aceptar el precio de una mudanza');
    {
      const EN = lib('envios'), num = `V-${Date.now() % 1e9}`; await cobra(VAN);
      const mud = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status, duration_min) values ($1, 'svc', $2::jsonb, 6000, 'priv', '{}', true, 'live', 60) returning id::text`, [VAN, JSON.stringify({ es: `Mudanza ${RUN}`, en: `Move ${RUN}` })])).id;
      fin.push(() => db.query(`update items set removed_at = now(), status = 'hidden' where id = $1::bigint`, [mud]));
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, details, total_cents, pay_mode, respond_by, client_key, is_test) values ($1, 'trip', 'hzl', $2, $3, 'pending', 'precio', now() + interval '9 days', jsonb_build_object('k', 'cotiza', 'svc', '{"es":"Mudanza","en":"Move"}'::jsonb, 'svcId', $4::text), 0, 'app', now() + interval '1 day', gen_random_uuid(), true) returning id::text`, [num, VAN, C.id, mud])).id;
      const precio = (v) => db.query(`insert into written_totals (operation_id, business_id, city_id, version, fee_cents, total_cents, valid_until, status) values ($1::bigint, $2, 'hzl', $3, 50000, 50000, now() + interval '1 day', 'sent')`, [op, VAN, v]);
      const pagos = () => n(`payments where operation_id = $1::bigint`, [op]), k = (await K.darLlave(C.id, 'viaje_precio', num)).clave, acepta = (v, kk) => EN.aceptarPrecio(C.id, num, v, C.pm, null, kk);
      await precio(1); const a = await acepta(1, k), p1 = await pagos();
      ok(a.ok && p1 === 1 && (await estado(k)).st === 'done', 'se acepta y se retiene una vez', { a, p1 });
      const otra = await acepta(2, k);
      ok(otra.ok && await pagos() === 1, 'la misma llave otra vez contesta lo que ya se hizo: no vuelve a retener', otra);
    }

    console.log('6 · Cambiar la hora de una cita');
    {
      const CI = lib('citas'), S = `llaves-${RUN}`;
      await db.query(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, operation, address, geo, filter_values, modules_on, category_attrs, is_demo, owner_user_id, svc_model)
        select $1, city_id, category_id, subcategory_ids, $3, 'active', 'self', 'local', address, geo, '{}', array['svc','citas','staff'], '{}'::jsonb, false, $2, 'emp' from businesses where id = 'barberia-el-primo'`, [S, DU.id, `Salón ${RUN}`]);
      await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do nothing`, [S]);
      await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["08:00","20:00"]]'::jsonb from generate_series(0, 6) d`, [S]);
      await db.query(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, takes_bookings, panel_access, sort, same_as_business_hours) values ($1, $2, 'owner', 'Dora', 'active', true, true, '{all}', 0, true)`, [S, DU.id]);
      await cobra(S); await db.query(`insert into booking_policies (business_id, deposit_cents, auto_approve) values ($1, 0, false) on conflict (business_id) do update set deposit_cents = 0, auto_approve = false`, [S]);
      const svc = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell) values ($1, 'svc', '{"es":"Corte","en":"Cut"}', 5000, 'fijo', 60, true) returning id::text`, [S])).id;
      const cita = (clave, m, cambiar = null) => CI.enviarCita(C.id, S, { svc, opts: {}, adds: [], con: 'any', i: 3, m, para: 'me', clave, pm: null, cambiar }, 'pruebas');
      const c = await cita((await K.darLlave(C.id, 'cita', S)).clave, 600), hora = async () => (await q1(`select scheduled_at::text as t from operations where number = $1`, [c.numero]))?.t;
      const k = (await K.darLlave(C.id, 'cita', `${S}:${c.numero}`)).clave, a = await cita(k, 660, c.numero), h1 = await hora(), b = await cita(k, 780, c.numero);
      ok(c.ok && a.ok && b.ok && b.numero === c.numero && await hora() === h1, 'la misma llave no mueve la cita dos veces', { c, a, b });
      const suelta = (await K.darLlave(C.id, 'cita', S, { otro: true })).clave, cruz = await cita(suelta, 840, c.numero);
      ok(!!suelta && !cruz.ok && await hora() === h1, 'la llave de pedir una cita no cambia otra', cruz);
    }

    console.log('7 · Quién ve la llave (con el rol de la app)');
    {
      const AC = lib('acceso-db'), k = (await K.darLlave(C.id, 'plan', `${T}:1`)).clave;
      const como = async (declara, fn) => { const c = await app.connect(); try { await c.query('begin'); if (declara) await AC.ponerAcceso(c, declara); return await fn(c); } finally { await c.query('rollback').catch(() => undefined); c.release(); } };
      const ve = (d) => como(d, async (c) => (await c.query(`select 1 from action_keys where id = $1::uuid`, [k])).rowCount);
      ok(await ve(null) === 0 && await ve({ usuario: OTRA.id }) === 0 && await ve({ negocio: T }) === 0 && await ve({ usuario: C.id }) === 1 && await ve({ sistema: 'purga-llaves' }) === 1, 'sin declarar, otra persona y un negocio: ninguna; ella y el sistema: la suya');
      ok((await app.query('select session_user as u')).rows[0].u === 'tolatino_app', 'los motores de esta prueba entran con el rol de la app');
      const mira = (d) => como(d, async (c) => { const a = await K.llaveCambiada(c, C.id, k, 'plan', `${T}:1`), b = await K.llaveCambiada(c, C.id, k, 'plan', `${T}:2`); await K.cerrarLlave(c, C.id, k, 'plan', `${T}:1`, { numero: 'P-1' }); return { a, b: !!b, h: await K.llaveHecha(c, C.id, k) }; }).catch((e) => ({ cod: e.code }));
      for (const [d, que] of [[{ usuario: C.id }, 'como ella'], [{ equipo: F.id }, 'como el equipo'], [{ sistema: 'cobros' }, 'como el sistema']]) { const x = await mira(d); ok(x.a === null && x.b && x.h?.numero === 'P-1', `el motor ${que}: mira y cierra la llave`, x); }
      for (const [d, que] of [[null, 'sin declarar'], [{ negocio: T }, 'como un negocio'], [{ usuario: OTRA.id }, 'como otra persona']]) { const x = await mira(d); ok(x.cod === '42501', `el motor ${que}: se para, no la da por ajena`, x); }
    }
  } catch (e) { fallas++; console.log('  ✗ ' + (e.stack || e.message).split('\n').slice(0, 5).join(' · ')); }
  finally { for (const f of fin.reverse()) await Promise.resolve().then(f).catch((e) => { fallas++; console.log('  ✗ al dejarlo como estaba: ' + e.message); }); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${fallas ? 'FALLA' : 'OK'}`);
  process.exit(fallas ? 1 : 0);
})();
