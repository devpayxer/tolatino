// Seguridad · S-65 · La llave de un cobro, un pedido o una devolución la da y la guarda el servidor (lib/llave-servidor.ts, 1170). Con los archivos reales y el simulador de pagos: viaje, renta,
// «un día más», devolución y ajuste a un repartidor. Cuenta filas, no textos. Precondiciones propias (corre dos veces seguidas). Guardián: reintentoNoRepite.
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
const n = async (s, v) => Number((await q1(`select count(*)::int as n from ${s}`, v)).n);
const SES = { staff: null };
const avisos = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : k === '__esModule' ? true : async () => undefined) });
const auditar = (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
const STUBS = {
  'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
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
      const pedir = (clave, m = 720) => V.reservarViaje(C.id, VAN, { svc: it, day: dia, m, adults: 2, kids: 0, bagsExtra: 0, pickup: dir, pm: C.pm, clave }, 'pruebas');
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
      ok(!(await K.darLlave(C.id, 'lo-que-sea', VAN)).ok && !(await K.darLlave(C.id, 'viaje', "x' or 1")).ok, 'una clase o un sobre que no existen no dan llave');
    }

    console.log('2 · Una renta y «un día más»');
    {
      const RE = lib('rentas');
      const it = (await q1(`insert into items (business_id, module, name, price_cents, deposit_cents, stock_mode, stock_left, sell, status) values ($1, 'renta', '{"es":"Taladro","en":"Drill"}', 3000, 5000, 'qty', 3, true, 'live') returning id::text`, [T])).id;
      const o = await RE.opcionesRenta(T, it), clave = (await K.darLlave(C.id, 'renta', `${T}:${it}`)).clave;
      const apartar = () => RE.apartarRenta(C.id, { negocio: T, item: it, dias: 1, recoger: o.dias[0].f, pm: C.pm, clave }, 'pruebas');
      const r = await Promise.all([apartar(), apartar()]), h = await K.darLlave(C.id, 'renta', `${T}:${it}`);
      ok(r.every((x) => x.ok) && r[0].numero === r[1].numero && await n(`rentals where user_id = $1`, [C.id]) === 1 && h.hecho?.numero === r[0].numero, 'dos envíos a la vez: una renta; al reabrir se enseña', { r, h });
      const num = r[0].numero, rec = await RE.rentaNegocio(T, num, { que: 'recogio' }, DU.id);
      const due = async () => (await q1(`select r.due_on::text as d from rentals r join operations o on o.id = r.operation_id where o.number = $1`, [num])).d;
      const veces = () => n(`offsession_charges q join operations o on o.id = q.operation_id where o.number = $1 and q.detail->>'que' = 'dia'`, [num]);
      const abre = (como) => K.darLlave(C.id, 'renta_dia', num, como), k1 = (await abre()).clave;
      const mas = (k, hasta) => RE.rentaCliente(C.id, num, 'dia', undefined, k, hasta), antes = await due();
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
      const k2 = (await abre({ otro: true })).clave, b = await dev(k2, 500);
      ok(b.ok && k2 !== k && await filas() === 2, 'otra a propósito sí sale', b);
    }

    console.log('4 · Un ajuste al saldo de un repartidor');
    {
      const RD = lib('repartidor-dinero'), R = await persona('Rolando');
      await db.query(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', 'Rolando')`, [R.id]);
      const filas = async () => (await n(`driver_ledger where user_id = $1`, [R.id])) + (await n(`driver_adjust_requests where user_id = $1`, [R.id]));
      const abre = (como) => K.darLlave(F.id, 'ajuste_rep', R.id, como), k = (await abre()).clave;
      const aj = (llave, centavos, nota) => RD.asientoDelEquipo(SES.staff, { repartidor: R.id, clase: 'adjustment', centavos, nota, llave });
      const dos = await Promise.all([aj(k, 100, 'Bono por la lluvia'), aj(k, 100, 'Bono por la lluvia')]), h = await abre();
      ok(dos.every((x) => x.ok) && await filas() === 1 && h.clave === null && !!h.hecho, 'dos a la vez: un asiento; al reabrir se dice', { dos, h, f: await filas() });
      const k2 = (await abre({ otro: true })).clave, k3 = (await abre({ no: k2 })).clave, viejo = await aj(k2, 150, 'Bono por la nieve'), otro = await aj(k3, 150, 'Bono por la nieve');
      ok(!viejo.ok && otro.ok && await filas() === 2, 'la llave cambiada no anota; la que da el servidor sí', { viejo, otro });
    }
  } catch (e) { fallas++; console.log('  ✗ ' + (e.stack || e.message).split('\n').slice(0, 5).join(' · ')); }
  finally { for (const f of fin.reverse()) await Promise.resolve().then(f).catch((e) => { fallas++; console.log('  ✗ al dejarlo como estaba: ' + e.message); }); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${fallas ? 'FALLA' : 'OK'}`);
  process.exit(fallas ? 1 : 0);
})();
