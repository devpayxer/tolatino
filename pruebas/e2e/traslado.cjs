// 21 dic (C-2b, segunda parte: traslado de vehículos, modo «tr»; plan auto-c2b.md §2 y cambios 1, 2, 5, 6, 7, 9, 14) · El SERVIDOR real
// (apps/web/lib/solicitudes.ts, lugar-auto.ts con direcciones.ts, visitas.ts), cargado con pruebas/lib/ts-servidor.cjs, y todo en UNA transacción que se
// deshace al final (la base queda como estaba). Crea sus cuentas, sus direcciones, los códigos postales y los servicios de prueba en negocios de la semilla.
//   1. Candidatos: solo quien cubre el ORIGEN (su zona); sin origen, ninguno; un origen fuera de su zona no lo hace candidato; un negocio sin punto
//      público no es candidato. Millas desde el origen.
//   2. Pedir: la fila es «tr», Q-, con el origen en address_* y el destino en tow_dest + dest_geom; un destino de NJ entra por el centro de su código
//      postal; un código postal que no existe se rechaza; calle de 120 + código postal cabe (160); una nota con dirección se rechaza; un elegido que no
//      cubre el origen se rechaza; aviso biz_tr con millas.
//   2b. Mandar otra vez: con la fecha pasada o el origen fuera de la zona de la ficha, no sale; dentro, biz_tr con millas desde la zona.
//   3. Lo que ve el negocio antes de la cita: zona y millas del origen, zona del destino y ruta; nunca texto, referencia ni punto. Un destino que dijo
//      «no» (o cerrado) y una solicitud cancelada no devuelven zona.
//   4. Reservar con el traslado: la cita toma origen y destino SOLO de la solicitud (f.lugar se ignora), franja de 2 h; con la cita confirmada el
//      elegido ve los dos lugares; al terminar, solo la zona del origen. La persona ve su origen y su destino.
//   5. Borrado de cuenta (data_map) con un traslado en 'sent', 'answered' y 'used': anula origen y destino sin chocar con las reglas de la base.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/traslado.cjs
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const UUID = () => require('crypto').randomUUID();

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0, SOLO = false;
  const conSp = async (f) => { const n = `tr_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = async () => {
    let abierto = null;
    return {
      async query(t, p) {
        if (t === 'begin') { abierto = `trv_${++sp}`; await C.query(`savepoint ${abierto}`); return { rows: [], rowCount: 0 }; }
        if (t === 'commit') { if (abierto) await C.query(`release savepoint ${abierto}`); abierto = null; return { rows: [], rowCount: 0 }; }
        if (t === 'rollback') { if (abierto) { await C.query(`rollback to savepoint ${abierto}`); await C.query(`release savepoint ${abierto}`); } abierto = null; return { rows: [], rowCount: 0 }; }
        return C.query(t, p);
      },
      release() {},
    };
  };
  const tx = (f) => conSp(() => f(C));
  const B = { db: () => ({ query: q, connect: conexion }), tx, txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r.ok && al) await al(c, r); return r; }) };
  const CFG = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v),
    valores: async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await v1(`select cfg_int($1) as v`, [k])).v); return o; } };
  const avisos = [];
  const AV = { avisarNegocio: async (b, k, d, o) => { avisos.push({ b, k, d, o }); }, avisar: async (u, k, d, o) => { avisos.push({ u, k, d, o }); } };
  const PAS = { pasarela: { cuentaUsable: () => 'acct_prueba', cliente: async () => null, retener: async () => ({ ok: true, pi: `pi_prueba_${UUID()}`, estado: 'ok' }) } };
  const COB = { comision: async () => 0, cobrarOperacion: async () => undefined, registrarRetencion: async () => undefined, soltarSuelta: async () => undefined, devolucionesDe: async () => ({ camino: 0, fallida: 0 }) };
  const VER = { bancoPide: () => ({ ok: false, msg: { es: '-', en: '-' } }) };
  const OT = cargar('apps/web/lib/oficios-texto.ts'), SC = cargar('apps/web/lib/solicitudes-comun.ts'), comunSub = cargar('apps/web/lib/catalogo-auto-comun.ts');
  const CS = cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': B, './catalogo-auto-comun': comunSub });
  const DIR = cargar('apps/web/lib/direcciones.ts', { './db': B });
  const LA = cargar('apps/web/lib/lugar-auto.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './direcciones': DIR, './punto': { ZONA_GRADOS: 0.005 }, './vista-equipo': { soloLectura: () => SOLO } });
  const S = cargar('apps/web/lib/solicitudes.ts', { './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts'), './urgencia-ronda': cargar('apps/web/lib/urgencia-ronda.ts', { './config': CFG }), './directorio': { slugCat: (x) => x.toLowerCase() }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './config': CFG, './db': B, './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'), './plazo-txt': cargar('apps/web/lib/plazo-txt.ts'),
    './vista-equipo': { soloLectura: () => SOLO }, './catalogo-sub': CS, './oficios-texto': OT, './solicitudes-comun': SC,
    './fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': {}, './medios': {}, './fotos-variantes': {} }),
    './lugar-auto': LA, './punto': { ZONA_GRADOS: 0.005 }, './avisos': AV,
  });
  const CIT = cargar('apps/web/lib/citas.ts', { './ayuda-etapa': { frenoPorReclamo: async () => null }, './modelo-precios': cargar('apps/web/lib/modelo-precios.ts'), './cita-por-asignar': cargar('apps/web/lib/cita-por-asignar.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './citas-salidas': require('../lib/dobles-salidas.cjs')(), './cambio-cita': cargar('apps/web/lib/cambio-cita.ts'), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './catalogo-sub': CS,
    './dias-especiales': cargar('apps/web/lib/dias-especiales.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'),
    './estimados': { estadoEstimado: async () => null }, './db': B, './acceso-db': { hayAcceso: async () => true, ponerAcceso: async () => undefined, qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => f(C) },
    './config': CFG, './lugar-auto': LA, './pagos/pasarela': PAS, './pagos/verificacion': VER, './cobros': COB, './oficios-texto': OT,
  });
  const OP = cargar('apps/web/lib/oficios-publico.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './esp-etiquetas': { etiquetasDeNegocio: async () => [] },
    './db': B, './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'),
    './catalogo-auto-comun': comunSub, './autos-comun': cargar('apps/web/lib/autos-comun.ts'), './vehiculos': cargar('apps/web/lib/vehiculos.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './db': B, './catalogo-auto-comun': comunSub, './autos-comun': cargar('apps/web/lib/autos-comun.ts') }), './solicitudes': { EMER_AUTO: {} }, './config': CFG,
  });
  const V = cargar('apps/web/lib/visitas.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './solicitudes': S, './db': B, './cobros': COB, './citas': CIT, './oficios-publico': OP, './pagos/pasarela': PAS, './pagos/verificacion': VER, './catalogo-sub': CS, './lugar-auto': LA, './oficios-texto': OT,
  });
  const FICHA = 'taller-hermanos-pena', A = 'lube-express-hazleton', Bz = 'quisqueya-auto-repair', LEJOS = 'frenos-jimenez', SINPUNTO = 'mecanica-los-compadres';
  // Hazleton (centro) y Allentown: el origen cerca y el lejano; el destino de NJ por su código postal.
  const HZ = { lat: 40.9584, lng: -75.9746 }, AL = { lat: 40.6023, lng: -75.4714 }, NWK = { lat: 40.7357, lng: -74.1724 };
  const pt = (p) => `st_setsrid(st_point(${p.lng}, ${p.lat}), 4326)::geography`;
  try {
    await C.query('begin');
    for (const k of ['sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg', 'sol_pq_auto', 'sol_pq_h']) await q(`delete from platform_config where key = $1`, [k]);
    await q(`insert into geo_zips (zip, state, place, geom) values ('07102', 'NJ', 'Newark', st_setsrid(st_point($1, $2), 4326)) on conflict (zip) do update set geom = excluded.geom`, [NWK.lng, NWK.lat]);
    const usuario = async (nombre) => {
      const t = await tel.telNuevo((x, p) => v1(x, p));
      await q(`delete from otp_codes where phone = $1`, [t]);
      return (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text as id`, [t, nombre])).id;
    };
    const ana = await usuario('Ana'), beto = await usuario('Beto'), actor = await usuario('Transportista');
    for (const u of [ana, beto]) await q(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ($1::uuid, 2017, 'honda', 'Civic', 'c', true)`, [u]);
    const dir = async (u, p, calle) => (await v1(`insert into user_addresses (user_id, label, street, zip, geo, city_id, is_default) values ($1::uuid, 'otra', $2, '18201', ${pt(p)}, 'hzl', false) returning id::text as id`, [u, calle])).id;
    const dCerca = await dir(ana, HZ, '100 Calle de Origen'), dLejos = await dir(ana, AL, '5 Calle Lejana'), dBeto = await dir(beto, HZ, '200 Calle de Beto');
    const bi = (es) => JSON.stringify({ es, en: es });
    const tpl = (await v1(`select id from service_templates where subcategory_id = 'NEG-AUTO-39' and key = 'traslado_local_de_un_vehiculo'`)).id;
    const svc = async (b, nombre) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, subcategory_id, template_id, sell, status) values ($1, 'svc', $2::jsonb, 5000, 'cotiza', 60, '{"w":"dom"}'::jsonb, 'NEG-AUTO-39', $3, true, 'live') returning id::text as id`, [b, bi(nombre), tpl])).id;
    for (const b of [FICHA, A, Bz, LEJOS, SINPUNTO]) {
      await q(`delete from business_hours where business_id = $1 and module = ''`, [b]);
      await q(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d`, [b]);
      await q(`update special_hours set status = 'removed' where business_id = $1 and status = 'active'`, [b]).catch(() => undefined);
      await q(`update businesses set status = 'active', city_id = 'hzl', temp_closed_until = null, closed_on = null, modules_off = '{}'::jsonb, modules_on = array(select distinct unnest(modules_on || array['svc', 'citas'])),
                 category_attrs = coalesce(category_attrs, '{}'::jsonb) - 'veh' - 'mk', geo = ${pt(HZ)}, geo_publico = ${pt(HZ)}, service_radius_mi = 15 where id = $1`, [b]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    }
    await q(`update businesses set geo = ${pt(AL)}, geo_publico = ${pt(AL)}, service_radius_mi = 10 where id = $1`, [LEJOS]);
    await q(`update businesses set geo = null where id = $1`, [SINPUNTO]); // el punto público sale de geo (disparador de la 0491)
    await q(`update request_targets set notified_at = notified_at - interval '2 days' where business_id = any($1::text[]) and notified_at > now() - interval '1 day'`, [[FICHA, A, Bz, LEJOS, SINPUNTO]]);
    await q(`insert into booking_policies (business_id, auto_approve, deposit_cents, deposit_kinds) values ($1, false, 0, '{}') on conflict (business_id) do update set auto_approve = false, deposit_cents = 0, deposit_kinds = '{}'`, [A]);
    await q(`insert into business_members (business_id, kind, display_name, status, show_on_page, takes_bookings) values ($1, 'staff', 'Prueba Traslado', 'active', true, true)`, [A]);
    const sF = await svc(FICHA, 'Prueba traslado ficha'), sF2 = await svc(FICHA, 'Prueba traslado ficha 2'), sF3 = await svc(FICHA, 'Prueba traslado ficha 3');
    for (const b of [A, Bz, LEJOS, SINPUNTO]) await svc(b, 'Prueba traslado');
    ok((await v1(`select ask->>'pq' as pq from subcategory_profiles where subcategory_id = 'NEG-AUTO-39'`)).pq === 'traslado', 'el perfil 39 pide la forma «traslado»');
    ok((await v1(`select questions from service_templates where id = $1`, [tpl])).questions.length === 0, 'la plantilla del traslado local ya no pregunta lugares');

    parte('1. Candidatos: quien cubre el origen');
    const ids = async (u, s, origen) => (await S.candidatosPq(u, FICHA, s, null, { origen })).map((x) => x.id);
    const L1 = await S.candidatosPq(ana, FICHA, sF, null, { origen: { dir: dCerca } });
    ok(L1[0]?.id === FICHA && [A, Bz].every((b) => L1.some((x) => x.id === b)), `cubren el origen: la ficha primero, A y B (${L1.map((x) => x.id).join(', ')})`);
    ok(!L1.some((x) => x.id === LEJOS) && !L1.some((x) => x.id === SINPUNTO), 'fuera: el de Allentown (su zona no llega) y el que no tiene punto público');
    ok(L1.every((x) => typeof x.millas === 'number' && x.millas < 1), 'millas desde el origen');
    ok((await ids(ana, sF, null)).length === 0 && (await ids(ana, sF, { street: '1 Nada St', zip: '00001' })).length === 0, 'sin origen o sin ubicarlo, ningún candidato');
    const Llejos = await ids(ana, sF, { dir: dLejos });
    ok(Llejos.length === 0, `un origen fuera de la zona de la ficha: lista vacía, como el envío (${Llejos.join(', ')})`);
    ok((await ids(beto, sF, { dir: dCerca })).length === 0, 'la dirección guardada de otra persona no sirve de origen');

    parte('2. Pedir un traslado');
    const hoy = (await v1(`select (now() at time zone 'America/New_York')::date::text as d`)).d;
    const en = (d) => { const x = new Date(`${hoy}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
    const base = { negocio: FICHA, svc: sF, nota: 'Carro de mi hermano, llevarlo a su casa nueva.', fotos: [], resp: [], origen: { dir: dCerca }, destino: { street: '1 Market St', zip: '07102' }, fecha: en(5), enc: true, rueda: true };
    const pedir = (u, x) => S.pedirPq(u, { ...base, clave: UUID(), ...x });
    const rZip = await pedir(ana, { negocios: [A], destino: { street: '1 Market St', zip: '00001' } });
    ok(!rZip.ok && /no existe/.test(rZip.msg.es), `un código postal que no existe se rechaza (${rZip.ok ? 'ENTRÓ' : rZip.msg.es})`);
    const rNota = await pedir(ana, { negocios: [A], nota: 'Recoger en 123 Main St a las nueve por favor' });
    ok(!rNota.ok && /direcciones/.test(rNota.msg.es), `una nota con dirección se rechaza (${rNota.ok ? 'ENTRÓ' : rNota.msg.es})`);
    const rImposible = await pedir(ana, { negocios: [A], fecha: '2026-02-31' });
    ok(!rImposible.ok && /Elige la fecha/.test(rImposible.msg.es), `una fecha imposible (2026-02-31) se rechaza sin llegar a la base (${rImposible.ok ? 'ENTRÓ' : rImposible.msg.es})`);
    const rFecha = await pedir(ana, { negocios: [A], fecha: en(120) });
    ok(!rFecha.ok && /fecha/.test(rFecha.msg.es), 'una fecha a más de 90 días se rechaza');
    const rRueda = await pedir(ana, { negocios: [A], rueda: 'si' });
    ok(!rRueda.ok && /rueda/.test(rRueda.msg.es), 'sin «¿rueda?» se rechaza');
    const rLejos = await pedir(ana, { negocios: [LEJOS] });
    ok(!rLejos.ok, 'elegir a quien no cubre el origen se rechaza');
    const rOrigenFuera = await pedir(ana, { negocios: [A], origen: { dir: dLejos } });
    ok(!rOrigenFuera.ok && /fuera de la zona/.test(rOrigenFuera.msg.es), `un origen fuera de la zona de la ficha se rechaza (${rOrigenFuera.ok ? 'ENTRÓ' : rOrigenFuera.msg.es})`);
    const r1 = await pedir(ana, { negocios: [A, Bz, FICHA] });
    ok(r1.ok && /^Q-\d+$/.test(r1.numero), `entra (${r1.ok ? r1.numero : r1.msg.es})`);
    const N1 = r1.ok ? r1.numero : '';
    const f1 = await v1(`select id::text, mode, rubro, address_text, address_ref, st_y(address_geom::geometry) as lat, tow_dest, st_y(dest_geom::geometry) as dlat, st_x(dest_geom::geometry) as dlng, form,
                               (select count(*)::int from request_targets t where t.request_id = r.id) as n from service_requests r where number = $1`, [N1]);
    ok(f1 && f1.mode === 'tr' && f1.rubro === 'auto' && f1.n === 3, 'modo «tr», de Auto, a tres');
    ok(f1 && f1.address_text === '100 Calle de Origen, 18201' && Math.abs(f1.lat - HZ.lat) < 1e-6, 'el origen en address_*');
    ok(f1 && f1.tow_dest === '1 Market St, 07102' && Math.abs(f1.dlat - NWK.lat) < 1e-6 && Math.abs(f1.dlng - NWK.lng) < 1e-6, 'el destino de NJ: el texto tal cual y el punto del centro del código postal');
    ok(f1 && f1.form.tr?.fecha === base.fecha && f1.form.tr.enc === true && f1.form.tr.rueda === true && !JSON.stringify(f1.form).match(/Market|Calle de Origen|07102/), 'form lleva fecha, enciende y rueda; ningún lugar');
    const av = avisos.filter((x) => x.k === 'biz_tr' && x.o?.ref?.[1] === N1);
    ok(av.length === 3 && av.every((x) => x.d.mi !== '—' && x.d.horas), `aviso biz_tr a los tres con millas y plazo (${av.map((x) => x.d.mi).join(', ')})`);
    ok([A, Bz, FICHA].every((b) => L1.some((x) => x.id === b)), 'lista = envío: los tres elegidos salen en la lista del mismo origen');
    // Las millas del aviso, desde el centro de la zona (~500 m) del origen, no desde el punto exacto (A está en el punto del origen: exacto = 0).
    const zonaMi = async (b, p) => String((await v1(`select round((st_distance(st_setsrid(st_point(round($2::float8 / 0.005) * 0.005, round($3::float8 / 0.005) * 0.005), 4326)::geography, geo_publico) / 1609.344)::numeric, 1)::float as mi from businesses where id = $1`, [b, p.lng, p.lat])).mi);
    const mA = av.find((x) => x.b === A)?.d.mi, mAz = await zonaMi(A, HZ);
    ok(mA === mAz && mA !== '0' && L1.find((x) => x.id === A)?.millas === 0, `biz_tr: millas desde la zona (${mA}; zona ${mAz}), la lista de la persona exacta (0)`);
    const otra = await pedir(ana, { negocios: [A] });
    ok(otra.ok && otra.numero === N1, 'otro del mismo servicio: devuelve el abierto');
    const largo = '1 ' + 'A'.repeat(118);
    const r120 = await pedir(ana, { svc: sF2, negocios: [A], destino: { street: largo, zip: '07102' } });
    const f120 = r120.ok ? await v1(`select tow_dest from service_requests where number = $1`, [r120.numero]) : null;
    ok(r120.ok && f120.tow_dest === `${largo}, 07102` && f120.tow_dest.length === 127, `calle de 120 + código postal cabe en el destino (${r120.ok ? f120.tow_dest.length : r120.msg.es})`);

    parte('2b. Mandar otra vez un traslado');
    const rB = await pedir(beto, { negocios: [A, FICHA], origen: { dir: dBeto } });
    const NB = rB.ok ? rB.numero : '', idB = rB.ok ? (await v1(`select id::text from service_requests where number = $1`, [NB])).id : '0';
    const vencer = async () => { await q(`update service_requests set status = 'expired', respond_by = now() - interval '1 minute' where id = $1::bigint`, [idB]); await q(`update request_targets set status = 'expired' where request_id = $1::bigint`, [idB]); };
    await vencer();
    await q(`update service_requests set form = jsonb_set(form, '{tr,fecha}', to_jsonb($2::text)) where id = $1::bigint`, [idB, en(-1)]);
    const rePaso = await S.solicitudCliente(beto, NB, 'reenviar');
    ok(rB.ok && !rePaso.ok && rePaso.msg.es === 'La fecha del traslado ya pasó: pídelo otra vez con otra fecha.' && /date has passed/.test(rePaso.msg.en), `con la fecha pasada no se manda otra vez (${rePaso.ok ? 'SALIÓ' : rePaso.msg.es})`);
    await q(`update service_requests set form = jsonb_set(form, '{tr,fecha}', to_jsonb($2::text)), address_geom = ${pt(AL)} where id = $1::bigint`, [idB, base.fecha]);
    const reFuera = await S.solicitudCliente(beto, NB, 'reenviar');
    ok(!reFuera.ok && /fuera de la zona/.test(reFuera.msg.es), `con el origen fuera de la zona de la ficha no se manda otra vez (${reFuera.ok ? 'SALIÓ' : reFuera.msg.es})`);
    await q(`update service_requests set address_geom = ${pt(HZ)} where id = $1::bigint`, [idB]);
    const antes = avisos.length;
    const reOk = await S.solicitudCliente(beto, NB, 'reenviar');
    const avB = avisos.slice(antes).filter((x) => x.k === 'biz_tr');
    ok(reOk.ok && avB.length === 2 && avB.find((x) => x.b === A)?.d.mi === mAz, `dentro y con fecha: sale otra vez, biz_tr con millas desde la zona (${avB.map((x) => x.d.mi).join(', ')})`);
    await S.solicitudCliente(beto, NB, 'cancelar');

    parte('3. Lo que ve el negocio antes de la cita');
    const vA = await LA.lugarCita(C, { negocio: A, solicitudId: f1.id });
    ok(vA && vA.exacto === false && vA.zona && typeof vA.millas === 'number', 'el candidato ve la zona del origen y las millas');
    ok(vA && vA.destZona && Math.abs(vA.destZona.lat - NWK.lat) < 0.01 && typeof vA.ruta === 'number' && vA.ruta > 50, `la zona del destino y la ruta en línea recta (${vA?.ruta} mi)`);
    ok(vA && !('texto' in vA) && !('dest' in vA) && !('destPt' in vA) && !JSON.stringify(vA).match(/Market|Calle|07102/), 'nunca el texto, la referencia ni el punto');
    const pA = await S.solicitudPanel(A, N1);
    ok(pA && pA.lugar && pA.lugar.exacto === false && pA.form.tr?.rueda === true && !JSON.stringify(pA).match(/Market St|Calle de Origen/), 'el detalle del panel: zonas y millas, fecha y si rueda, sin direcciones');
    ok((await LA.lugarCita(C, { negocio: LEJOS, solicitudId: f1.id })) === null, 'un negocio al que no le tocó no ve nada');
    const res = async (b, que, lo, hi) => S.responderSolicitud(b, N1, actor, { que, lo, hi });
    ok((await res(A, 'rng', 30000, 30000)).ok, 'A responde con precio exacto (rango igual)');
    ok((await res(Bz, 'no')).ok && (await res(FICHA, 'rng', 25000, 35000)).ok, 'B dice que no; la ficha responde rango');
    ok(avisos.some((x) => x.k === 'tr_resp'), 'la persona recibe tr_resp');
    ok((await LA.lugarCita(C, { negocio: Bz, solicitudId: f1.id })) === null, 'el que dijo «no» ya no ve zona del origen ni del destino');
    ok((await LA.lugarCita(C, { negocio: A, solicitudId: f1.id }))?.destZona != null, 'el que respondió sigue viendo las dos zonas');
    const mio = await S.solicitudVista(ana, N1);
    ok(mio && mio.mode === 'tr' && mio.lugar?.texto === '100 Calle de Origen, 18201' && mio.lugar?.dest?.texto === '1 Market St, 07102' && mio.form.tr?.fecha === base.fecha, 'la persona ve su origen y su destino');
    const can = await S.solicitudCliente(ana, r120.ok ? r120.numero : '', 'cancelar');
    const id120 = r120.ok ? (await v1(`select id::text from service_requests where number = $1`, [r120.numero])).id : '0';
    ok(can.ok && (await LA.lugarCita(C, { negocio: A, solicitudId: id120 })) === null, 'una solicitud cancelada no devuelve zona');

    parte('4. Reservar con el traslado');
    const sA = (await v1(`select t.item_id::text as i from request_targets t where t.request_id = $1::bigint and t.business_id = $2`, [f1.id, A])).i;
    const cita = await V.enviarVisita(ana, A, { svc: sA, opts: {}, adds: [], z: null, w: null, n: 1, i: 2, m: 600, clave: UUID(), pre: N1, visto: { total: 30000, dep: 0, hasta: null }, lugar: { street: '9 Otra Calle', zip: '18201' } }, 'pruebas');
    ok(cita.ok, `la cita entra con el traslado (${cita.ok ? cita.numero : cita.msg.es})`);
    const op = cita.ok ? await v1(`select id::text, address_text, tow_dest, st_y(dest_geom::geometry) as dlat, duration_min as dur, details->>'dom' as dom, status from operations where number = $1`, [cita.numero]) : null;
    ok(op && op.address_text === '100 Calle de Origen, 18201' && op.tow_dest === '1 Market St, 07102' && Math.abs(op.dlat - NWK.lat) < 1e-6, 'origen y destino salen solo de la solicitud (f.lugar distinto se ignora)');
    ok(op && op.dur === 120 && op.dom === 'true', 'franja de 2 h para recoger, a donde está el carro');
    const sr = await v1(`select status, (select status from request_targets where request_id = $1::bigint and business_id = $2) as ta, (select status from request_targets where request_id = $1::bigint and business_id = $3) as tf from service_requests where id = $1::bigint`, [f1.id, A, FICHA]);
    ok(sr.status === 'used' && sr.ta === 'used' && sr.tf === 'closed', 'la solicitud queda usada, el elegido «used» y los demás cerrados');
    ok((await LA.lugarCita(C, { negocio: FICHA, solicitudId: f1.id })) === null, 'el destino cerrado no ve zona');
    const pend = await LA.lugarCita(C, { negocio: A, opId: op.id });
    ok(pend && pend.exacto === false && pend.destZona != null, 'la cita pendiente: zonas, sin lo exacto');
    await q(`update operations set status = 'confirmed', confirmed_at = now() where id = $1::bigint`, [op.id]);
    const conf = await LA.lugarCita(C, { negocio: A, opId: op.id }), confS = await LA.lugarCita(C, { negocio: A, solicitudId: f1.id });
    ok(conf && conf.exacto && conf.texto === '100 Calle de Origen, 18201' && conf.dest === '1 Market St, 07102' && conf.destPt && Math.abs(conf.destPt.lat - NWK.lat) < 1e-6, 'con la cita confirmada, el elegido ve los dos lugares');
    ok(confS && confS.exacto && confS.dest === '1 Market St, 07102', 'también desde la solicitud');
    SOLO = true;
    const ro = await LA.lugarCita(C, { negocio: A, opId: op.id });
    ok(ro && ro.exacto === false, 'la vista de solo lectura del equipo nunca ve lo exacto');
    SOLO = false;
    await q(`update operations set status = 'done', done_at = now() where id = $1::bigint`, [op.id]);
    const fin = await LA.lugarCita(C, { negocio: A, solicitudId: f1.id }), finO = await LA.lugarCita(C, { negocio: A, opId: op.id });
    ok(fin && fin.exacto === false && fin.zona && fin.destZona === null && fin.ruta === null, 'al terminar, el elegido conserva solo la zona del origen');
    ok(finO && finO.exacto === false && finO.destZona === null, 'y en la cita, nada del destino');
    const mia = await LA.lugarMio(C, ana, { opId: op.id });
    ok(mia && mia.dest?.texto === '1 Market St, 07102', 'la persona ve el destino de su cita');

    parte('5. Borrado de cuenta');
    const r2 = await pedir(ana, { svc: sF3, negocios: [A] });
    const id2 = r2.ok ? (await v1(`select id::text from service_requests where number = $1`, [r2.numero])).id : '0';
    const r3 = await pedir(beto, { svc: sF2, negocios: [A], origen: { dir: dBeto } });
    if (r3.ok) await S.responderSolicitud(A, r3.numero, actor, { que: 'rng', lo: 1000, hi: 2000 });
    const st = async (id) => (await v1(`select status from service_requests where id = $1::bigint`, [id]))?.status;
    ok(r2.ok && (await st(id2)) === 'sent' && r3.ok && (await v1(`select status from service_requests where number = $1`, [r3.numero])).status === 'answered', 'hay traslados en «sent», «answered» y «used»');
    const purga = async (u) => {
      for (const t of ['service_requests', 'operations']) {
        const m = await v1(`select set_sql from data_map where tabla = $1 and columna = 'user_id' and set_sql is not null`, [t]);
        await q(`update ${t} set ${m.set_sql} where user_id = $1::uuid`, [u]);
      }
    };
    let err = null; try { await purga(ana); await purga(beto); } catch (e) { err = e.message; }
    ok(!err, `el borrado no choca con las reglas de la base (${err ?? 'sin error'})`);
    const quedan = await v1(`select count(*) filter (where tow_dest is not null or dest_geom is not null or address_text is not null or address_geom is not null)::int as n,
                                    string_agg(distinct status, ',' order by status) as st from service_requests where user_id = any($1::uuid[]) and mode = 'tr'`, [[ana, beto]]);
    ok(quedan.n === 0 && /cancelled/.test(quedan.st) && /used/.test(quedan.st), `los traslados quedan sin origen ni destino (${quedan.st})`);
    const opq = await v1(`select tow_dest, dest_geom, address_text from operations where id = $1::bigint`, [op.id]);
    ok(opq.tow_dest == null && opq.dest_geom == null && opq.address_text == null, 'la cita del traslado, también');
    let chk = null; try { await q(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by, address_text, address_geom) values ('Q-' || nextval('service_request_seq'), 'tr', $1::uuid, 'hzl', 'NEG-AUTO', 'auto', '{}'::jsonb, now(), 'x', ${pt(HZ)})`, [ana]); } catch (e) { chk = e.constraint || e.message; }
    ok(chk === 'service_requests_tr_chk', `la base no deja un traslado abierto sin destino (${chk})`);
  } finally {
    await C.query('rollback').catch(() => undefined);
    await C.end();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
