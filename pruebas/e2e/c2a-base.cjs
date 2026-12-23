// 19 dic (C-2a · base y reglas; plan C-2a §1-§4, §6 y §7) · Lo que la base decide sola para cotizar a hasta 3 en Auto y preguntar por una pieza
// (migraciones 0494 y 0495), sin pantalla y todo en UNA transacción que se deshace al final (la base queda como estaba):
//   1. Una cotización («pq») y una pieza («pz», número Z-) de Auto entran sin casa, dirección ni punto; con casa o con dirección, la base las niega.
//      Una pieza de Hogar o con número Q- tampoco cabe. Un presupuesto de Hogar con casa sigue entrando; sin casa, no (sin cambio).
//   2. La respuesta de una pieza: «ten» y «con» con precio en centavos, condición y garantía; «con» con sus días; «no» sin precio. La base niega
//      precio 0 o de más, condición fuera de lista, garantía fuera de rango, «con» sin días, «ten» con días, «no» con precio, «rng» en una pieza y
//      «ten» en una cotización.
//   3. La clave de doble toque es única por persona: la misma clave de la misma persona choca; la de otra persona, no.
//   4. Configuración: sol_pq_n no admite 4 (máximo 3 en la base) y las llaves e interruptores nuevos están con su texto ES/EN.
//   5. La regla común (apps/web/lib/solicitudes-comun.ts): admitePq, admitePz y formaPz dicen lo mismo que la base.
// Usa los negocios de la semilla (taller-hermanos-pena, llantera-el-cibao, lube-express-hazleton; un negocio de Hogar de Hazleton).
// Uso: node pruebas/e2e/c2a-base.cjs   (lee la base de pruebas como las demás: pruebas/lib/entorno.cjs)
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let n = 0;
  const v1 = async (q, p) => (await C.query(q, p)).rows[0];
  // Cada intento en su propio savepoint: lo que la base niega no tumba la transacción de la prueba. Devuelve null si entró, o el mensaje.
  const intenta = async (q, p) => {
    const sp = `c2a_${++n}`;
    await C.query(`savepoint ${sp}`);
    try { await C.query(q, p); await C.query(`release savepoint ${sp}`); return null; } catch (e) { await C.query(`rollback to savepoint ${sp}`); return String(e.message || e); }
  };
  const corto = (e) => (e ? e.slice(0, 90) : 'ENTRÓ');
  try {
    await C.query('begin');
    const usuario = async (nombre) => (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text as id`,
      [await tel.telNuevo((q, p) => v1(q, p)), nombre])).id;
    const ana = await usuario('Ana'), beto = await usuario('Beto');
    const veh = (await v1(`insert into user_vehicles (user_id, year, make, model, is_default) values ($1::uuid, 2016, 'Honda', 'Civic', true) returning id::text as id`, [ana])).id;
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, is_default) values ($1::uuid, '300 S Church St', '18201', true) returning id::text as id`, [ana])).id;
    const casa = (await v1(`insert into user_homes (user_id, address_id, is_default) values ($1::uuid, $2::uuid, true) returning id::text as id`, [ana, dir])).id;
    const hogar = (await v1(`select id from businesses where category_id = 'NEG-HOGAR' and city_id = 'hzl' and status = 'active' order by id limit 1`)).id;
    const num = async (pre) => `${pre}-${(await v1(`select nextval('service_request_seq')::text as n`)).n}`;
    const clave = () => require('crypto').randomUUID();
    // Una solicitud: modo, rubro, número y lo que lleve de lugar. Devuelve su id (o null) y el error.
    const pedir = async (o) => {
      const numero = await num(o.pre), form = JSON.stringify({ clave: o.clave ?? clave(), svc: { es: 'Prueba', en: 'Test' } });
      const e = await intenta(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, vehicle_id, home_id, address_text, address_geom, form, respond_by)
        values ($1, $2, $3::uuid, 'hzl', $4, $5, $6::uuid, $7::uuid, $8, case when $8::text is null then null else st_setsrid(st_makepoint(-75.97, 40.95), 4326)::geography end, $9::jsonb, now() + interval '24 hours')`,
        [numero, o.mode, o.user ?? ana, o.rubro === 'auto' ? 'NEG-AUTO' : 'NEG-HOGAR', o.rubro, o.veh ?? null, o.casa ?? null, o.dir ?? null, form]);
      return { e, id: e ? null : (await v1(`select id::text as id from service_requests where number = $1`, [numero])).id };
    };

    parte('1. Auto va al taller: sin casa, dirección ni punto');
    const pq = await pedir({ pre: 'Q', mode: 'pq', rubro: 'auto', veh });
    ok(!pq.e, `una cotización de Auto entra sin casa ni dirección (${corto(pq.e)})`);
    const pz = await pedir({ pre: 'Z', mode: 'pz', rubro: 'auto', veh });
    ok(!pz.e, `una pieza de Auto (Z-) entra sin casa ni dirección (${corto(pz.e)})`);
    for (const [m, p] of [['pq', 'Q'], ['pz', 'Z']]) {
      const conCasa = await pedir({ pre: p, mode: m, rubro: 'auto', veh, casa });
      ok(/service_requests_auto_al_taller_chk/.test(conCasa.e ?? ''), `${m} de Auto con casa: la base lo niega (${corto(conCasa.e)})`);
      const conDir = await pedir({ pre: p, mode: m, rubro: 'auto', veh, dir: '300 S Church St' });
      ok(/service_requests_auto_al_taller_chk/.test(conDir.e ?? ''), `${m} de Auto con dirección y punto: la base lo niega (${corto(conDir.e)})`);
    }
    const pzHogar = await pedir({ pre: 'Z', mode: 'pz', rubro: 'hogar', casa });
    ok(/service_requests_pz_chk/.test(pzHogar.e ?? ''), `una pieza de Hogar no cabe (${corto(pzHogar.e)})`);
    const pzQ = await pedir({ pre: 'Q', mode: 'pz', rubro: 'auto', veh });
    ok(/service_requests_pz_chk/.test(pzQ.e ?? ''), `una pieza con número Q- no cabe (${corto(pzQ.e)})`);
    const pqZ = await pedir({ pre: 'Z', mode: 'pq', rubro: 'auto', veh });
    ok(/service_requests_pz_chk/.test(pqZ.e ?? ''), `una cotización con número Z- no cabe (${corto(pqZ.e)})`);
    const pqHogar = await pedir({ pre: 'Q', mode: 'pq', rubro: 'hogar', casa });
    ok(!pqHogar.e, `Hogar sigue igual: un presupuesto con casa entra (${corto(pqHogar.e)})`);
    const pqHogarSin = await pedir({ pre: 'Q', mode: 'pq', rubro: 'hogar' });
    ok(/service_requests_lugar_chk/.test(pqHogarSin.e ?? ''), `Hogar sigue igual: un presupuesto sin casa no entra (${corto(pqHogarSin.e)})`);

    parte('2. La respuesta de una pieza tiene su forma en la base');
    const destino = async (rid, negocio) => (await v1(`insert into request_targets (request_id, business_id, sort) values ($1::bigint, $2, 0) returning id::text as id`, [rid, negocio])).id;
    const tPz = await destino(pz.id, 'llantera-el-cibao'), tPz2 = await destino(pz.id, 'taller-hermanos-pena'), tPz3 = await destino(pz.id, 'lube-express-hazleton');
    const tPq = await destino(pq.id, 'taller-hermanos-pena'), tHogar = await destino(pqHogar.id, hogar);
    const responde = (t, st, r) => intenta(`update request_targets set status = $2, reply = $3::jsonb, answered_at = now() where id = $1::bigint`, [t, st, r == null ? null : JSON.stringify(r)]);
    const bien = { precio: 12999, cond: 'usada', gar: 90, nota: 'Del mismo año.' };
    const forma = /la respuesta de una pieza|la nota de una pieza|«no» no lleva precio|ten, con o no|solo la respuesta de una pieza|request_targets_status_check/;
    const malos = [
      ['precio 0', 'ten', { ...bien, precio: 0 }], ['precio de más ($50,000.01)', 'ten', { ...bien, precio: 5000001 }], ['precio con centavos partidos', 'ten', { ...bien, precio: 12.5 }],
      ['precio en texto', 'ten', { ...bien, precio: '12999' }], ['sin precio', 'ten', { cond: 'nueva', gar: 0 }], ['condición fuera de lista', 'ten', { ...bien, cond: 'casi-nueva' }],
      ['garantía negativa', 'ten', { ...bien, gar: -1 }], ['garantía de más', 'ten', { ...bien, gar: 3651 }], ['«con» sin días', 'con', bien],
      ['«con» con 61 días', 'con', { ...bien, dias: 61 }], ['«con» con 0 días', 'con', { ...bien, dias: 0 }], ['«ten» con días', 'ten', { ...bien, dias: 3 }],
      ['«no» con precio', 'no', { precio: 100 }], ['nota de más de 300', 'ten', { ...bien, nota: 'x'.repeat(301) }], ['«ten» sin respuesta', 'ten', null],
      ['«rng» en una pieza', 'rng', { lo: 100, hi: 200 }], ['«see» en una pieza', 'see', { lo: 100, hi: 200 }],
    ];
    for (const [que, st, r] of malos) { const e = await responde(tPz, st, r); ok(forma.test(e ?? ''), `${que}: la base lo niega (${corto(e)})`); }
    const eTen = await responde(tPz, 'ten', bien);
    ok(!eTen, `«ten» con precio, condición y garantía entra (${corto(eTen)})`);
    const eCon = await responde(tPz2, 'con', { precio: 5000000, cond: 'recon', gar: 3650, dias: 60, nota: null });
    ok(!eCon, `«con» en los topes (precio $50,000, garantía 3650, 60 días) entra (${corto(eCon)})`);
    const eNo = await responde(tPz3, 'no', { nota: 'No la tenemos.' });
    ok(!eNo, `«no» sin precio entra (${corto(eNo)})`);
    const eCierra = await intenta(`update request_targets set status = 'closed' where id = $1::bigint`, [tPz]);
    ok(!eCierra, `una pieza respondida se cierra después con su respuesta intacta (${corto(eCierra)})`);
    const eTenPq = await responde(tPq, 'ten', bien);
    ok(forma.test(eTenPq ?? ''), `«ten» en una cotización: la base lo niega (${corto(eTenPq)})`);
    const eConHogar = await responde(tHogar, 'con', { ...bien, dias: 3 });
    ok(forma.test(eConHogar ?? ''), `«con» en un presupuesto de Hogar: la base lo niega (${corto(eConHogar)})`);
    const eRng = await responde(tPq, 'rng', { lo: 10000, hi: 20000, inc: [], chg: [], nota: '', visita: null, dias: null });
    ok(!eRng, `una cotización se sigue respondiendo con rango (${corto(eRng)})`);
    const eRngHogar = await responde(tHogar, 'see', { lo: 10000, hi: 90000, inc: [], chg: [], nota: '', visita: 0, dias: null });
    ok(!eRngHogar, `Hogar sigue igual: «hay que verlo» entra (${corto(eRngHogar)})`);

    parte('3. La clave de doble toque es única por persona');
    const k = clave();
    const k1 = await pedir({ pre: 'Q', mode: 'pq', rubro: 'auto', veh, clave: k });
    ok(!k1.e, `la primera con esa clave entra (${corto(k1.e)})`);
    const k2 = await pedir({ pre: 'Z', mode: 'pz', rubro: 'auto', veh, clave: k });
    ok(/service_requests_clave_uidx/.test(k2.e ?? ''), `la misma clave de la misma persona choca con el índice (${corto(k2.e)})`);
    const k3 = await pedir({ pre: 'Q', mode: 'pq', rubro: 'auto', user: beto, clave: k });
    ok(!k3.e, `la misma clave de otra persona entra (${corto(k3.e)})`);
    const ix = await v1(`select x.indisunique as u, x.indisvalid as v from pg_index x join pg_class c on c.oid = x.indexrelid where c.relname = 'service_requests_clave_uidx'`);
    ok(ix && ix.u && ix.v, 'el índice existe, es único y está válido');

    // La cola del equipo (cotizaciones, piezas y traslados —MODOS_AUTO, 0500—, por cursor created_at, id) tiene su índice parcial.
    const cola = await v1(`select indexdef as d from pg_indexes where tablename = 'service_requests' and indexname = 'service_requests_cola_cot_idx'`);
    ok(cola && /\(created_at DESC, id DESC\)/.test(cola.d) && /mode = ANY \(ARRAY\['pq'::text, 'pz'::text, 'tr'::text\]\)/.test(cola.d), `la cola del equipo tiene su índice (${cola?.d ?? 'no está'})`);

    parte('4. Configuración: topes en la base y su texto');
    const llaves = (await C.query(`select key, min::int, max::int, def::int, label ? 'es' and label ? 'en' and help ? 'es' and help ? 'en' as bi from config_keys
      where key in ('sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg', 'sol_pz_h', 'sol_pz_vale_h', 'sol_pq_auto', 'sol_pz') order by key, def`)).rows;
    ok(llaves.length === 8 && llaves.every((x) => x.bi), `las ocho llaves están con su texto ES/EN (${llaves.length})`);
    const n3 = llaves.find((x) => x.key === 'sol_pq_n');
    ok(n3 && n3.min === 1 && n3.max === 3 && n3.def === 3, 'sol_pq_n: de 1 a 3, de fábrica 3');
    ok(['sol_pq_auto', 'sol_pz'].every((x) => { const r = llaves.find((y) => y.key === x); return r && r.min === 0 && r.max === 1 && r.def === 1; }), 'los dos interruptores son 0/1, encendidos de fábrica');
    const e4 = await intenta(`insert into platform_config (key, value, updated_at) values ('sol_pq_n', to_jsonb(4), now()) on conflict (key) do update set value = excluded.value, updated_at = now()`);
    const vale4 = Number((await v1(`select cfg_int('sol_pq_n') as n`)).n);
    ok(e4 !== null && vale4 <= 3, `sol_pq_n no admite 4: la base lo niega y lo que vale queda en 3 o menos (${corto(e4)}; vale ${vale4})`);
    const av = (await C.query(`select key from notif_templates where key in ('biz_pz', 'pz_resp', 'pz_cerrado') and title ? 'es' and title ? 'en' and body ? 'es' and body ? 'en' order by key`)).rows.map((x) => x.key).join(',');
    ok(av === 'biz_pz,pz_cerrado,pz_resp', `los avisos de la pieza están con ES/EN (${av})`);

    parte('5. La regla común dice lo mismo que la base');
    const R = cargar('apps/web/lib/solicitudes-comun.ts');
    ok(R.admitePq('hogar', 'pres', null) && !R.admitePq('hogar', 'cotiza', null), 'Hogar: solo el servicio de presupuesto');
    ok(R.admitePq('auto', 'cotiza', { cta: 'cotizar' }) && !R.admitePq('auto', 'cotiza', { cta: 'reservar' }) && !R.admitePq('auto', 'desde', { cta: 'cotizar' }) && !R.admitePq('auto', 'cotiza', null), 'Auto: se cotiza y su perfil tiene «cotizar»');
    ok(R.admitePz({ cta: 'piezas' }) && !R.admitePz({ cta: 'cotizar' }) && !R.admitePz(null), 'pieza: solo el perfil con «piezas»');
    ok(malos.filter(([, st]) => R.PZ_ESTADOS.includes(st)).every(([, st, r]) => !R.formaPz(st, r)), 'formaPz niega los mismos casos que la base');
    ok(R.formaPz('ten', bien) && R.formaPz('con', { ...bien, dias: 60 }) && R.formaPz('no', { nota: 'No.' }) && R.formaPz('no', null), 'formaPz admite los mismos casos que la base');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cayó: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`);
  } finally {
    try { await C.query('rollback'); } catch { /* ya cerrada */ }
    await C.end();
  }
  console.log(`\n${fallas ? '✗' : '✓'} c2a-base: ${checks - fallas}/${checks} (${fallas} fallas)`);
  process.exit(fallas ? 1 : 0);
})();
