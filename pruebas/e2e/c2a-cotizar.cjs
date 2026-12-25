// 19 dic (C-2a · cotizar un trabajo de Auto a hasta 3 talleres; plan C-2a §3, §4 y §5) · El SERVIDOR real (apps/web/lib/solicitudes.ts con
// catalogo-sub.ts y solicitudes-comun.ts; apps/web/lib/admin-cotizaciones.ts), cargado con pruebas/lib/ts-servidor.cjs, y todo en UNA transacción que
// se deshace al final (la base queda como estaba). Crea sus cuentas, su vehículo, su dirección y los servicios de prueba en talleres de la semilla:
//   1. Candidatos: la misma subcategoría del SERVICIO, misma ciudad; el de la ficha aunque sea Free, primero; fuera el que tiene las cotizaciones en
//      pausa, el Free que no es el de la ficha, el de otra ciudad, el que llegó a su tope del día y el que no atiende ese vehículo. Millas desde el
//      lugar guardado de la persona.
//   2. Pedir: a 4 se niega; a 3 crea 3 destinos; la fila no guarda casa, dirección ni punto; placa y VIN solo si el perfil los pide; el doble toque con
//      la misma clave devuelve la misma; otra del mismo servicio devuelve la abierta; topes por persona (abiertas y al día) con su mensaje; con el
//      interruptor apagado se niega y no hay candidatos.
//   3. Cada taller responde (rango, «hay que verlo», «no lo hacemos»). El detalle del taller vivo trae lo de la tabla del plan y NO el teléfono ni el
//      lugar de la persona; el que dijo «no», nada de la persona; el equipo, sin placa, VIN ni respuestas. Un taller al que no le tocó no la abre.
//   4. Al elegir uno (usarPre, el cierre que usa la cita), los demás quedan cerrados y su detalle ya no trae nada de la persona.
//   5. «Respondidas» del panel: por cursor, sin repetir, en orden, y solo las del negocio. La lista del Super Admin: sin placa, VIN ni lugar.
//   6. Hogar: los candidatos salen igual que con la consulta de antes y el presupuesto se pide igual (con su casa); cancelado, su detalle se cierra.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/c2a-cotizar.cjs   (lee la base de pruebas como las demás: pruebas/lib/entorno.cjs)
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
  const conSp = async (f) => { const n = `c2a_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  // lib/db.ts dentro de la transacción de la prueba: cada tx() es un savepoint.
  // oculta: las búsquedas que el segundo de dos toques simultáneos no ve todavía (la fila del primero sin confirmar).
  let oculta = null;
  const tx = (f) => conSp(() => f(oculta ? { query: (t, p) => (oculta.test(t) ? Promise.resolve({ rows: [], rowCount: 0 }) : C.query(t, p)) } : C));
  const B = { db: () => ({ query: q, connect: async () => ({ query: q, release() {} }) }), tx, txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r.ok && al) await al(c, r); return r; }) };
  const avisos = [];
  const AV = { avisarNegocio: async (b, k, d, o) => { avisos.push({ b, k, d, o }); }, avisar: async (u, k, d, o) => { avisos.push({ u, k, d, o }); } };
  const CFG = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v),
    valores: async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await v1(`select cfg_int($1) as v`, [k])).v); return o; } };
  const comun = cargar('apps/web/lib/solicitudes-comun.ts');
  // Las fotos privadas (el permiso de /api/medios/privada) y la regla del destino vivo, la real.
  const FP = cargar('apps/web/lib/fotos-privadas.ts', { './db': {}, './medios': {}, './fotos-variantes': {} });
  // La casa de una solicitud de Hogar: la regla real (direccionCita y millasCasa).
  const LAR = cargar('apps/web/lib/lugar-auto.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './direcciones': {}, './punto': { ZONA_GRADOS: 0.005 }, './vista-equipo': { soloLectura: () => SOLO } });
  const S = cargar('apps/web/lib/solicitudes.ts', { './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts'), './urgencia-ronda': cargar('apps/web/lib/urgencia-ronda.ts', { './config': CFG }), './directorio': { slugCat: (x) => x.toLowerCase() }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './config': CFG, './db': B, './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'), './plazo-txt': cargar('apps/web/lib/plazo-txt.ts'),
    './vista-equipo': { soloLectura: () => SOLO }, './catalogo-sub': cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': B, './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts') }),
    './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './solicitudes-comun': comun,
    './fotos-privadas': FP,
    './lugar-auto': { lugarCita: async () => null, lugarDe: async () => ({ ok: false, msg: { es: '-', en: '-' } }), lugarMio: async () => null, entradaLugar: () => null, direccionCita: LAR.direccionCita, millasCasa: LAR.millasCasa },
    './punto': { ZONA_GRADOS: 0.005 }, './avisos': AV,
  });
  const ADM = cargar('apps/web/lib/admin-cotizaciones.ts', { './acceso-db': { hayAcceso: async () => true, ponerAcceso: async () => undefined, qAcceso: (_a, t, p) => q(t, p) } });
  const pon = (k, v) => q(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, v]);
  const quita = (k) => q(`delete from platform_config where key = $1`, [k]);
  try {
    await C.query('begin');
    // Lo de fábrica, sin lo que la base local tenga guardado (la prueba no depende de la Configuración local).
    for (const k of ['sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg', 'sol_pq_auto', 'sol_pq_h']) await quita(k);
    const usuario = async (nombre) => {
      const t = await tel.telNuevo((x, p) => v1(x, p));
      await q(`delete from otp_codes where phone = $1`, [t]);
      return { id: (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text as id`, [t, nombre])).id, tel: t };
    };
    const ana = await usuario('Ana'), beto = await usuario('Beto'), cris = await usuario('Cris'), actor = await usuario('Taller');
    const VIN = '1HGCM82633A004352', PLACA = 'C2A123';
    const vehDe = async (u) => (await v1(`insert into user_vehicles (user_id, year, make, model, size, is_default, plate, vin) values ($1::uuid, 2016, 'honda', 'Civic', 'c', true, $2, $3) returning id::text as id`, [u, PLACA, VIN])).id;
    const vAna = await vehDe(ana.id); await vehDe(beto.id);
    // Ana tiene una dirección guardada cerca del centro de Hazleton (solo para sus millas).
    await q(`insert into user_addresses (user_id, label, street, zip, geo, city_id, is_default) values ($1::uuid, 'casa', '100 Calle de Prueba', '18201', st_setsrid(st_point(-75.9746, 40.9584), 4326)::geography, 'hzl', true)`, [ana.id]);
    const foto = async (u) => (await v1(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', $1::text, '/c2a-cotizar-' || gen_random_uuid() || '.jpg', $1::uuid, 'visible') returning id::text as id`, [u])).id;

    // La ficha: un servicio que se cotiza (perfil «cotizar») de un taller Free de la semilla, de la subcategoría NEG-AUTO-17 (el perfil pide el VIN como opcional).
    const FICHA = 'hojalateria-el-chino';
    // Sus servicios propios (la transacción se deshace): la semilla no trae servicios con subcategoría; cada uno con la plantilla de su subcategoría que trae UNA pregunta (la de «Bumper trasero»).
    const nuevoFicha = async (sub) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, template_id, sell, status) values ($1, 'svc', $2::jsonb, 5000, 'cotiza', $3, (select t.id from service_templates t where t.subcategory_id = $3 and t.status = 'on' and jsonb_array_length(t.questions) = 1 order by t.id limit 1), true, 'live') returning id::text as id`, [FICHA, JSON.stringify({ es: `Prueba C-2a ficha ${sub}`, en: `C-2a test ${sub}` }), sub])).id;
    const svc17 = await nuevoFicha('NEG-AUTO-17'), svc16 = await nuevoFicha('NEG-AUTO-16'), svc18 = await nuevoFicha('NEG-AUTO-18');
    ok((await v1(`select count(*)::int as n from subcategory_profiles where subcategory_id = 'NEG-AUTO-17' and cta = 'cotizar'`)).n === 1, 'la subcategoría 17 tiene el perfil «cotizar»');
    // Talleres de la semilla con un servicio de prueba de la MISMA subcategoría (17). Los tres primeros, Pro y para carros Honda: candidatos.
    const T = { A: 'taller-hermanos-pena', Bz: 'lube-express-hazleton', Cq: 'quisqueya-auto-repair', D: 'frenos-jimenez', E: 'mecanica-los-compadres', F: 'llantera-el-cibao', G: 'radiadores-don-nelson', H: 'auto-taller-la-familia', X: 'electro-auto-diagnostico' };
    for (const b of Object.values(T)) {
      await q(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ($1, 'svc', '{"es":"Prueba C-2a","en":"C-2a test"}'::jsonb, 5000, 'cotiza', 'NEG-AUTO-17', true, 'live')`, [b]);
      await q(`update businesses set status = 'active', city_id = 'hzl', modules_off = coalesce(modules_off, '{}'::jsonb) - 'cot',
                 category_attrs = jsonb_set(jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{veh}', '["c","s"]'::jsonb), '{mk}', '["honda","toyota"]'::jsonb) where id = $1`, [b]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    }
    await q(`update businesses set modules_off = '{"cot": {"motivo": "prueba"}}'::jsonb where id = $1`, [T.D]);
    await q(`update business_stats_cache set plan = 'free' where business_id = $1`, [T.E]);
    await q(`update businesses set city_id = 'alw' where id = $1`, [T.F]);
    await q(`update businesses set category_attrs = jsonb_set(category_attrs, '{veh}', '["s","d"]'::jsonb) where id = $1`, [T.H]);
    await q(`update businesses set status = 'active', modules_off = coalesce(modules_off, '{}'::jsonb) - 'cot' where id = $1`, [FICHA]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'free') on conflict (business_id) do update set plan = 'free'`, [FICHA]);
    // Lo que estos talleres recibieron hoy fuera de la prueba no cuenta para su tope del día (dentro de la transacción que se deshace).
    await q(`update request_targets set notified_at = notified_at - interval '2 days' where business_id = any($1::text[]) and notified_at > now() - interval '1 day'`, [[...Object.values(T), FICHA]]);

    parte('1. Candidatos de una cotización de Auto');
    let L = await S.candidatosPq(ana.id, FICHA, svc17), ids = L.map((x) => x.id);
    ok(ids[0] === FICHA, `el de la ficha primero aunque sea Free (${ids[0]})`);
    ok([T.A, T.Bz, T.Cq, T.G, T.X].every((b) => ids.includes(b)), 'los Pro de la misma subcategoría que atienden el carro salen');
    ok(![T.D, T.E, T.F, T.H].some((b) => ids.includes(b)), 'fuera: cotizaciones en pausa, Free que no es la ficha, otra ciudad, no atiende ese vehículo');
    ok(L.every((x) => x.ok === true) && L.length <= 12, 'todos se pueden elegir; hasta 12');
    ok(L.filter((x) => x.millas != null).length > 0, 'millas desde el lugar guardado de la persona');
    ok((await S.candidatosPq(cris.id, FICHA, svc17)).every((x) => x.millas == null), 'sin lugar guardado, sin millas');
    // Sin vehículo guardado, el tamaño elegido (0 carro, 2 van) pasa la regla de clase con TODOS los candidatos (H atiende SUV y van, no carros).
    const zVan = (await S.candidatosPq(cris.id, FICHA, svc17, 2)).map((x) => x.id), zCarro = (await S.candidatosPq(cris.id, FICHA, svc17, 0)).map((x) => x.id);
    ok(zVan.includes(T.H) && !zCarro.includes(T.H) && zCarro.includes(T.A), 'sin vehículo guardado, el tamaño elegido filtra a todos los candidatos');
    // Otra subcategoría del mismo negocio: solo la ficha (nadie más cotiza la 16 en la semilla de prueba).
    ok(!(await S.candidatosPq(ana.id, FICHA, svc16)).some((x) => x.id === T.A), 'la subcategoría es la del servicio, no la del negocio');
    // El tope del día: con 1, el que ya recibió una hoy deja de salir.
    await pon('sol_pq_max_neg', 1);
    const rb = await S.pedirPq(beto.id, { negocio: FICHA, svc: svc17, negocios: [T.G], nota: 'Golpe en la puerta del chofer, quiero precio.', fotos: [await foto(beto.id)], clave: UUID(), resp: [] });
    ok(rb.ok, `otra persona le pide a G (${rb.ok ? rb.numero : rb.msg.es})`);
    ok(!(await S.candidatosPq(ana.id, FICHA, svc17)).some((x) => x.id === T.G), 'el que llegó a su tope del día ya no sale');
    await quita('sol_pq_max_neg');

    parte('2. Pedir a hasta 3');
    const base = { negocio: FICHA, svc: svc17, nota: 'Rayones en el bumper trasero, quiero saber cuánto.', resp: ['Bumper trasero'], seguro: true };
    const antes = Number((await v1(`select count(*)::int as n from service_requests where user_id = $1::uuid`, [ana.id])).n);
    const r4 = await S.pedirPq(ana.id, { ...base, negocios: [FICHA, T.A, T.Bz, T.Cq], fotos: [await foto(ana.id)], clave: UUID() });
    ok(!r4.ok && /Hasta 3/.test(r4.msg.es) && /Up to 3/.test(r4.msg.en), `a 4 se niega (${r4.ok ? 'ENTRÓ' : r4.msg.es})`);
    const rNo = await S.pedirPq(ana.id, { ...base, negocios: [T.A, T.D], fotos: [await foto(ana.id)], clave: UUID() });
    ok(!rNo.ok, 'con uno en pausa se niega');
    ok(Number((await v1(`select count(*)::int as n from service_requests where user_id = $1::uuid`, [ana.id])).n) === antes, 'y no queda nada');
    const sinFoto = await S.pedirPq(ana.id, { ...base, negocios: [T.A], fotos: [], clave: UUID() });
    ok(!sinFoto.ok && /foto/.test(sinFoto.msg.es), 'el perfil pide fotos: sin foto se niega');
    const telLargo = await S.pedirPq(ana.id, { ...base, nota: 'x'.repeat(495) + ' 570-555-0142', negocios: [T.D], fotos: [await foto(ana.id)], clave: UUID() });
    ok(!telLargo.ok && /sin teléfonos/.test(telLargo.msg.es), `un teléfono al final de una nota larga se niega (${telLargo.ok ? 'ENTRÓ' : telLargo.msg.es})`);
    const K1 = UUID(), f1 = await foto(ana.id);
    const r3 = await S.pedirPq(ana.id, { ...base, negocios: [T.A, T.Bz, T.Cq], fotos: [f1], clave: K1 });
    ok(r3.ok && /^Q-\d+$/.test(r3.numero), `a 3 entra (${r3.ok ? r3.numero : r3.msg.es})`);
    const Q1 = r3.ok ? r3.numero : '';
    const fila = await v1(`select mode, rubro, category_id as cat, home_id, address_text, address_ref, address_geom, tow_dest, vehicle_id::text as veh, customer_plate as placa, customer_vin as vin, form, customer_answers as resp,
                                  (select count(*)::int from request_targets t where t.request_id = r.id) as n, (select count(*)::int from media m where m.owner_kind = 'request' and m.owner_id = r.id::text) as fotos
                             from service_requests r where number = $1`, [Q1]);
    ok(fila && fila.n === 3, 'tres destinos');
    ok(fila && fila.mode === 'pq' && fila.rubro === 'auto' && fila.cat === 'NEG-AUTO', 'cotización de Auto (pq, NEG-AUTO)');
    ok(fila && fila.home_id == null && fila.address_text == null && fila.address_ref == null && fila.address_geom == null && fila.tow_dest == null, 'sin casa, dirección ni punto');
    ok(fila && fila.veh === vAna && fila.form.veh?.t === '2016 Honda Civic', 'el vehículo de la persona');
    ok(fila && fila.placa === PLACA && fila.vin === VIN && !('placa' in fila.form) && !('vin' in fila.form), 'el perfil pide el VIN: placa y VIN en sus columnas, nunca en form');
    ok(fila && fila.form.seguro === true && Array.isArray(fila.resp) && fila.resp.length === 1 && fila.fotos === 1, '«va por seguro», respuestas y fotos');
    ok(avisos.filter((x) => x.k === 'biz_pq' && x.o?.ref?.[1] === Q1).length === 3, 'aviso a los tres talleres');
    const otraVez = await S.pedirPq(ana.id, { ...base, negocios: [T.A, T.Bz, T.Cq], fotos: [f1], clave: K1 });
    ok(otraVez.ok && otraVez.numero === Q1, 'doble toque con la misma clave: la misma');
    const mismoSvc = await S.pedirPq(ana.id, { ...base, negocios: [T.A], fotos: [await foto(ana.id)], clave: UUID() });
    ok(mismoSvc.ok && mismoSvc.numero === Q1, 'otra del mismo servicio: devuelve la abierta');
    // Un servicio cuyo perfil NO pide el VIN (16): ni placa ni VIN.
    const r16 = await S.pedirPq(ana.id, { ...base, svc: svc16, negocios: [FICHA], fotos: [await foto(ana.id)], clave: UUID() });
    const f16 = r16.ok ? await v1(`select customer_plate as placa, customer_vin as vin from service_requests where number = $1`, [r16.numero]) : null;
    ok(r16.ok && f16.placa == null && f16.vin == null, 'el perfil no pide el VIN: ni placa ni VIN');
    // Topes por persona: abiertas (2 abiertas con tope 2) y al día (2 de hoy con tope 2).
    await pon('sol_pq_abiertas', 2);
    const rAb = await S.pedirPq(ana.id, { ...base, svc: svc18, negocios: [FICHA], fotos: [await foto(ana.id)], clave: UUID() });
    ok(!rAb.ok && /2 cotizaciones abiertas/.test(rAb.msg.es) && /2 open quote/.test(rAb.msg.en), `tope de abiertas (${rAb.ok ? 'ENTRÓ' : rAb.msg.es})`);
    await quita('sol_pq_abiertas'); await pon('sol_pq_dia', 2);
    const rDia = await S.pedirPq(ana.id, { ...base, svc: svc18, negocios: [FICHA], fotos: [await foto(ana.id)], clave: UUID() });
    ok(!rDia.ok && /Llegaste a 2 cotizaciones hoy/.test(rDia.msg.es) && /2 quote requests today/.test(rDia.msg.en), `tope del día (${rDia.ok ? 'ENTRÓ' : rDia.msg.es})`);
    await quita('sol_pq_dia');
    // A cuántos talleres va: Configuración (sol_pq_n).
    await pon('sol_pq_n', 2);
    const rN = await S.pedirPq(cris.id, { ...base, negocios: [T.A, T.Bz, T.Cq], fotos: [await foto(cris.id)], clave: UUID() });
    ok(!rN.ok && /Hasta 2 talleres/.test(rN.msg.es), 'con sol_pq_n = 2, a 3 se niega');
    await quita('sol_pq_n');
    // El interruptor global apagado.
    await pon('sol_pq_auto', 0);
    ok((await S.candidatosPq(ana.id, FICHA, svc17)).length === 0, 'interruptor apagado: sin candidatos');
    const rOff = await S.pedirPq(cris.id, { ...base, negocios: [T.A], fotos: [await foto(cris.id)], clave: UUID() });
    ok(!rOff.ok && /no se puede pedir cotización/.test(rOff.msg.es), 'interruptor apagado: se niega');
    await quita('sol_pq_auto');
    // Pre-estimado: dos toques con la misma clave al mismo tiempo (el segundo no ve aún la fila del primero): una sola, y el segundo recibe esa.
    const KP = UUID(), pre = { negocio: FICHA, svc: svc17, nota: 'Un golpe en la puerta, quiero un estimado.', cuando: 'sem', resp: ['Puerta'] };
    const p1 = await S.pedirPre(beto.id, { ...pre, fotos: [await foto(beto.id)], clave: KP });
    oculta = /form->>'clave' = \$2|r\.mode = 'pre' and r\.status = 'sent'/;
    const fp2 = await foto(beto.id);
    const p2 = await S.pedirPre(beto.id, { ...pre, fotos: [fp2], clave: KP }).catch((e) => ({ ok: false, msg: { es: e.code || e.message } }));
    oculta = null;
    ok(p1.ok && p2.ok && p2.numero === p1.numero, `pre-estimado con la misma clave a la vez: la misma, sin error (${p1.ok ? p1.numero : p1.msg.es} / ${p2.ok ? p2.numero : p2.msg.es})`);
    ok(Number((await v1(`select count(*)::int as n from service_requests where user_id = $1::uuid and form->>'clave' = $2`, [beto.id, KP])).n) === 1, 'y queda una sola');

    parte('3. Cada taller responde y lo que ve');
    const rA = await S.responderSolicitud(T.A, Q1, actor.id, { que: 'rng', lo: 15000, hi: 25000, inc: ['Pintura'], nota: 'Incluye pulido.' });
    const rB = await S.responderSolicitud(T.Bz, Q1, actor.id, { que: 'see', lo: 10000, hi: 60000 });
    const rC = await S.responderSolicitud(T.Cq, Q1, actor.id, { que: 'no', nota: 'No hacemos pintura.' });
    ok(rA.ok && rB.ok && rC.ok, 'rango, «hay que verlo» y «no lo hacemos»');
    const dA = await S.solicitudPanel(T.A, Q1);
    ok(dA && dA.vivo && dA.quien === 'Ana P.' && dA.form.veh?.t === '2016 Honda Civic' && dA.fotos.length === 1 && dA.form.resp.length === 1 && dA.form.seguro === true, 'el taller vivo: nombre e inicial, vehículo, respuestas, seguro y fotos');
    ok(dA && dA.form.vin === VIN && dA.form.placa === PLACA, 'el taller vivo: placa y VIN (el perfil los pide)');
    const txtA = JSON.stringify(dA);
    ok(!txtA.includes(String(ana.tel).replace(/^\+1/, '').slice(-10)) && !txtA.includes('Calle de Prueba') && dA.lugar == null && dA.form.casa == null, 'ni teléfono ni lugar de la persona');
    const dC = await S.solicitudPanel(T.Cq, Q1);
    ok(dC && !dC.vivo && dC.quien === '' && dC.form.veh == null && dC.fotos.length === 0 && dC.form.vin == null && dC.form.resp.length === 0 && dC.form.nota === '' && dC.reply?.nota === 'No hacemos pintura.', '«no lo hacemos»: su respuesta, nada de la persona');
    SOLO = true;
    const dEq = await S.solicitudPanel(T.A, Q1);
    SOLO = false;
    ok(dEq && dEq.form.vin == null && dEq.form.placa == null && dEq.form.resp.length === 0, 'la vista del equipo: sin placa, VIN ni respuestas');
    ok((await S.solicitudPanel(T.D, Q1)) === null, 'un taller al que no le tocó no la abre');
    const rC2 = await S.solicitudesRespondidas(T.Cq);
    ok(rC2.filas.find((x) => x.numero === Q1)?.estado === 'no', '«Respondidas»: la que respondió «no lo hacemos» sale «no» (E-3), no vista');
    // Las fotos de la solicitud por /api/medios/privada: quien la pidió siempre; cada negocio con su destino vivo; el equipo de Colas en su ciudad.
    await q(`update media set private = true, url = '/api/medios/privada/' || id::text where id = $1::uuid`, [f1]);
    const miembro = async (b) => { const u = await usuario('Miembro'); await q(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2::uuid, 'staff', 'Prueba', '{ord}', 'active')`, [b, u.id]); return u.id; };
    const mA = await miembro(T.A), mB = await miembro(T.Bz), mC = await miembro(T.Cq);
    const permiso = async (u, eq) => { const p = await FP.permisoFotoPrivada({ query: q }, f1, { userId: u, equipo: eq ? async () => eq : undefined }); return p.ok ? p.por : 'no'; };
    ok(await permiso(ana.id) === 'subio' && await permiso(mA) === 'negocio' && await permiso(mB) === 'negocio', 'foto: quien la pidió y los negocios con el destino vivo');
    ok(await permiso(mC) === 'no', 'foto: el que respondió «no lo hacemos» no la ve');
    const eqHzl = { id: beto.id, colas: ['sop'], ciudades: ['hzl'], vidrio: async () => false };
    const pEq = await FP.permisoFotoPrivada({ query: q }, f1, { userId: beto.id, equipo: async () => eqHzl });
    ok(pEq.ok && pEq.por === 'equipo' && pEq.caso.ciudad === 'hzl' && pEq.caso.kind === 'service_request' && pEq.caso.cola === 'cot' && pEq.staff === beto.id, 'foto: el equipo de Colas con la ciudad de la solicitud la ve (con su caso para la constancia)');
    ok(await permiso(beto.id, { ...eqHzl, ciudades: ['alw'] }) === 'no' && await permiso(beto.id, { ...eqHzl, colas: [] }) === 'no', 'foto: el equipo de otra ciudad o sin Colas no la ve');
    // Vencida: el precio de la cotización dejó de valer (valid_until pasó) y la solicitud sigue «answered»: lo de la persona ya no sale.
    const vu = (await v1(`select valid_until::text as v from service_requests where number = $1`, [Q1])).v;
    await q(`update service_requests set valid_until = now() - interval '1 minute' where number = $1`, [Q1]);
    const dV = await S.solicitudPanel(T.A, Q1), rV = await S.solicitudesRespondidas(T.A);
    ok(dV && !dV.vivo && dV.quien === '' && dV.form.veh == null && dV.fotos.length === 0 && dV.form.vin == null && dV.form.placa == null && dV.form.resp.length === 0 && dV.reply?.lo === 15000, 'vencida: el taller ve su respuesta y nada de la persona (ni placa ni VIN)');
    ok(rV.filas.find((x) => x.numero === Q1)?.estado === 'vencida' && rV.filas.find((x) => x.numero === Q1)?.quien === '', '«Respondidas»: vencida y sin el nombre');
    ok(await permiso(mA) === 'no' && await permiso(ana.id) === 'subio', 'vencida: la foto ya no sale al taller; a quien la pidió, sí');
    await q(`update service_requests set valid_until = $2::timestamptz where number = $1`, [Q1, vu]);
    const vis = await S.solicitudVista(ana.id, Q1);
    ok(vis && vis.destinos.length === 3 && vis.destinos.some((x) => x.millas != null), 'la persona compara con millas');

    parte('4. Al elegir uno, los demás se cierran');
    // «Reservar con este» liga la cita solo si es del servicio cotizado (o, con «hay que verlo», del diagnóstico de ese taller).
    const itemDe = async (b) => (await v1(`select t.item_id::text as i from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 and t.business_id = $2`, [Q1, b])).i;
    const nuevo = async (b, k) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ($1, 'svc', '{"es":"Otro C-2a","en":"Other C-2a"}'::jsonb, 5000, $2, 'NEG-AUTO-17', true, 'live') returning id::text as id`, [b, k])).id;
    const itA = await itemDe(T.A), otroA = await nuevo(T.A, 'fijo'), diagA = await nuevo(T.A, 'diag'), diagB = await nuevo(T.Bz, 'diag');
    ok((await tx((c) => S.usarPre(c, ana.id, Q1, T.A, otroA))) === null && (await S.preVigente(ana.id, Q1, T.A, otroA)) === null, 'la cita de otro servicio del taller no lleva la cotización');
    ok((await S.preVigente(ana.id, Q1, T.A, diagA)) === null && (await S.preVigente(ana.id, Q1, T.Bz, diagB))?.num === Q1 && (await S.preVigente(ana.id, Q1, T.A, itA))?.num === Q1,
      'con rango, solo el servicio cotizado; con «hay que verlo», también su diagnóstico');
    const usado = await tx((c) => S.usarPre(c, ana.id, Q1, T.A, itA));
    ok(usado && usado.lo === 15000 && usado.hi === 25000, 'reservar con el rango del elegido');
    const st = (await q(`select t.business_id as b, t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 order by t.sort, t.id`, [Q1])).rows;
    ok(st.find((x) => x.b === T.A)?.status === 'used' && st.find((x) => x.b === T.Bz)?.status === 'closed' && st.find((x) => x.b === T.Cq)?.status === 'no', 'elegido «used», el otro «closed»');
    const dB = await S.solicitudPanel(T.Bz, Q1);
    ok(dB && !dB.vivo && dB.quien === '' && dB.form.veh == null && dB.fotos.length === 0 && dB.form.vin == null && dB.form.placa == null && dB.form.resp.length === 0, 'el cerrado ya no ve nada de la persona');
    ok(dB && dB.numero === Q1 && dB.reply?.lo === 10000 && dB.vence != null, 'el cerrado ve el número, la fecha y su respuesta');
    const dU = await S.solicitudPanel(T.A, Q1);
    ok(dU && dU.vivo && dU.form.veh != null && dU.form.vin === VIN && dU.form.placa === PLACA, 'el elegido ve el vehículo, la placa y el VIN (el perfil los pide)');
    ok(await permiso(mA) === 'negocio' && await permiso(mB) === 'no', 'foto: el elegido sí; el cerrado, no');

    parte('5. «Respondidas» del panel y la lista del Super Admin');
    // 23 respondidas de prueba para el taller X (más las que tenga la base local): se recorren todas por cursor.
    const nuevas = (await q(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by, status)
                               select 'Q-' || nextval('service_request_seq'), 'pq', $1::uuid, 'hzl', 'NEG-AUTO', 'auto', '{"svc":{"es":"Prueba","en":"Test"}}'::jsonb, now() + interval '1 day', 'answered'
                                 from generate_series(1, 23) returning id::text as id, number`, [beto.id])).rows;
    await q(`insert into request_targets (request_id, business_id, status, reply, answered_at) select x::bigint, $2, 'rng', '{"lo":100,"hi":200}'::jsonb, now() - (x::bigint % 7) * interval '1 minute' from unnest($1::text[]) x`, [nuevas.map((x) => x.id), T.X]);
    const esperadas = (await q(`select r.number from request_targets t join service_requests r on r.id = t.request_id where t.business_id = $1 and t.answered_at is not null and r.mode in ('pre', 'pq', 'pz') order by r.number`, [T.X])).rows.map((x) => x.number);
    const vistas = []; let cur = null, pags = 0;
    do { const p = await S.solicitudesRespondidas(T.X, cur); vistas.push(...p.filas); cur = p.sigue; pags++; } while (cur && pags < 50);
    ok(pags >= 2, `pagina por cursor (${pags} páginas)`);
    ok(vistas.length === esperadas.length && new Set(vistas.map((x) => x.numero)).size === vistas.length, `todas, sin repetir (${vistas.length} de ${esperadas.length})`);
    ok(vistas.every((x) => esperadas.includes(x.numero)), 'solo las de ese negocio');
    const rA2 = await S.solicitudesRespondidas(T.A), rB2 = await S.solicitudesRespondidas(T.Bz);
    ok(rA2.filas.find((x) => x.numero === Q1)?.estado === 'elegida' && rB2.filas.find((x) => x.numero === Q1)?.estado === 'cerrada', 'estado: elegida y cerrada');
    ok(rB2.filas.find((x) => x.numero === Q1)?.quien === '', 'cerrada: sin el nombre de la persona');
    ok(!rA2.filas.some((x) => nuevas.some((y) => y.number === x.numero)), 'las de otro negocio no salen');
    const staff = { id: actor.id, cities: [], puede: (s, a) => s === 'colas' && a === 'ver' };
    const adm = await ADM.cotizacionesAdmin(staff, { ciudad: 'hzl' });
    const fq = adm?.filas.find((x) => x.numero === Q1);
    ok(fq && fq.quien === 'Ana P.' && fq.veh === '2016 Honda Civic' && fq.resp.length === 1 && fq.fotos.length === 1 && fq.destinos.length === 3, 'Super Admin: nombre e inicial, vehículo, respuestas, fotos y respuestas de cada taller');
    const tq = JSON.stringify(fq ?? {});
    ok(!tq.includes(VIN) && !tq.includes(PLACA) && !tq.includes('Calle de Prueba'), 'Super Admin: sin placa, VIN ni lugar');
    ok((await ADM.cotizacionesAdmin({ ...staff, puede: () => false }, {})) === null, 'sin «Colas › ver», nada');
    ok((await ADM.cotizacionesAdmin({ ...staff, cities: ['alw'] }, { ciudad: 'hzl' })).filas.length === 0, 'una ciudad fuera del rol, nada');

    parte('6. Hogar sigue igual');
    const hog = await v1(`select b.id as b, i.id::text as i from items i join businesses b on b.id = i.business_id where b.category_id = 'NEG-HOGAR' and b.city_id = 'hzl' and b.status = 'active' and i.svc_kind = 'pres'
                            and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not (coalesce(b.modules_off, '{}'::jsonb) ? 'cot') order by b.id, i.id limit 1`);
    if (!hog) throw new Error('falta la semilla: un negocio de Hogar de Hazleton con un servicio de presupuesto');
    const ad = (await v1(`insert into user_addresses (user_id, label, street, zip, geo, city_id, is_default) values ($1::uuid, 'casa', '200 Calle Hogar', '18201', st_setsrid(st_point(-75.9746, 40.9584), 4326)::geography, 'hzl', true) returning id::text as id`, [cris.id])).id;
    await q(`insert into user_homes (user_id, address_id, is_default) values ($1::uuid, $2::uuid, true)`, [cris.id, ad]);
    // La consulta de antes (sin cambio de resultado).
    const ANTES = `with o as (select b.subcategory_ids as subs, b.city_id from businesses b join items i on i.business_id = b.id where b.id = $1 and i.id = $2::bigint and i.svc_kind = 'pres' and b.category_id = 'NEG-HOGAR'),
          casa as (select a.geo from user_homes h join user_addresses a on a.id = h.address_id where h.user_id = $3::uuid and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1)
     select b.id, b.name as nombre, b.logo_url as foto, p.id::text as item, p.price_cents as visita,
            coalesce((select a.geo is null or b.geo_publico is null or ST_DWithin(a.geo, b.geo_publico, coalesce(b.service_radius_mi, 20) * 1609.344) from casa a), true) as ok,
            (select round((ST_Distance(a.geo, b.geo_publico) / 1609.344)::numeric, 1)::float from casa a where a.geo is not null and b.geo_publico is not null) as millas,
            case when p.svc_attrs ? 'days' then array[(p.svc_attrs->'days'->>0)::int, (p.svc_attrs->'days'->>1)::int] end as dias
       from o, businesses b left join business_stats_cache st on st.business_id = b.id
       join lateral (select i.id, i.price_cents, i.svc_attrs from items i where i.business_id = b.id and i.module = 'svc' and i.svc_kind = 'pres' and i.removed_at is null and i.sell and i.status = 'live'
                      order by (i.id = $2::bigint) desc, i.sort, i.id limit 1) p on true
      where b.category_id = 'NEG-HOGAR' and b.status = 'active' and b.city_id = o.city_id and not (coalesce(b.modules_off, '{}'::jsonb) ? 'cot') and (b.id = $1 or (coalesce(st.plan, 'free') = 'pro' and b.subcategory_ids && o.subs))
      order by (b.id = $1) desc, ok desc, b.name limit 12`;
    const hAntes = (await q(ANTES, [hog.b, hog.i, cris.id])).rows, hAhora = await S.candidatosPq(cris.id, hog.b, hog.i);
    // Los mismos negocios con los mismos datos (la foto: su logo o, sin logo, su primera foto, desde H-2). El orden (del más cerca al más lejos) es la regla de H-2 y la prueba hogar-hasta-3.
    const porId = (l) => JSON.stringify(l.map(({ foto: _f, ...x }) => x).sort((a, b) => (a.id < b.id ? -1 : 1)));
    ok(hAhora.length > 0 && porId(hAhora) === porId(hAntes), `candidatos de Hogar como antes (${hAhora.length})`);
    const rh = await S.pedirPq(cris.id, { negocio: hog.b, svc: hog.i, negocios: [hog.b], areas: ['cocina'], nota: 'Remodelar el gabinete de la cocina.', fotos: [await foto(cris.id)], clave: UUID() });
    const fh = rh.ok ? await v1(`select rubro, category_id as cat, home_id is not null as casa, form->'casa'->>'dir' as dir, form->>'k' as k from service_requests where number = $1`, [rh.numero]) : null;
    ok(rh.ok && fh.rubro === 'hogar' && fh.cat === 'NEG-HOGAR' && fh.casa && /Calle Hogar/.test(fh.dir) && fh.k === 'pres', `presupuesto de Hogar como antes (${rh.ok ? rh.numero : rh.msg.es})`);
    const dh = rh.ok ? await S.solicitudPanel(hog.b, rh.numero) : null;
    ok(dh && dh.vivo && dh.hogar && dh.casa && dh.casa.exacto === false && !JSON.stringify(dh).includes('Calle Hogar'), 'Hogar vivo: el negocio sabe que es para una casa y su zona; la dirección sale con la cita confirmada');
    const cx = rh.ok ? await S.solicitudCliente(cris.id, rh.numero, 'cancelar') : { ok: false };
    const dh2 = rh.ok ? await S.solicitudPanel(hog.b, rh.numero) : null;
    ok(cx.ok && dh2 && !dh2.vivo && dh2.casa == null && dh2.fotos.length === 0 && dh2.quien === '', 'Hogar cancelado: su detalle ya no trae nada de la persona');

    parte('7. Mandar otra vez una cotización de Auto vencida: lo mismo que al pedir');
    const dani = await usuario('Dani'); await vehDe(dani.id);
    for (const b of [T.A, T.Bz]) await q(`update businesses set modules_off = coalesce(modules_off, '{}'::jsonb) - 'cot' where id = $1`, [b]);
    const rq = await S.pedirPq(dani.id, { ...base, negocios: [T.A, T.Bz], fotos: [await foto(dani.id)], clave: UUID() });
    const Qr = rq.ok ? rq.numero : '';
    ok(rq.ok, `cotización (${Qr || (rq.ok ? '' : rq.msg.es)})`);
    const vence = () => q(`update service_requests set respond_by = now() - interval '1 minute' where number = $1`, [Qr]);
    const destQ = async () => Object.fromEntries((await q(`select t.business_id as b, t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 order by t.sort, t.id`, [Qr])).rows.map((x) => [x.b, x.status]));
    await vence(); await pon('sol_pq_auto', 0);
    const reOff = await S.solicitudCliente(dani.id, Qr, 'reenviar');
    ok(!reOff.ok && /no se puede pedir cotización/.test(reOff.msg.es), `interruptor apagado: no se manda otra vez (${reOff.ok ? 'ENTRÓ' : reOff.msg.es})`);
    await quita('sol_pq_auto');
    await q(`update businesses set modules_off = '{"cot": {"motivo": "prueba"}}'::jsonb where id = $1`, [T.Bz]);
    const nAv = avisos.length;
    const re1 = await S.solicitudCliente(dani.id, Qr, 'reenviar'), d1q = await destQ();
    ok(re1.ok && d1q[T.A] === 'sent' && d1q[T.Bz] === 'expired', `otra vez: solo al que sigue siendo candidato (${JSON.stringify(d1q)})`);
    ok(avisos.slice(nAv).filter((x) => x.k === 'biz_pq').map((x) => x.b).join(',') === T.A, 'y solo él recibe el aviso');
    await vence(); await q(`update businesses set modules_off = '{"cot": {"motivo": "prueba"}}'::jsonb where id = $1`, [T.A]);
    const reNadie = await S.solicitudCliente(dani.id, Qr, 'reenviar');
    ok(!reNadie.ok && /ya no recibe cotizaciones/.test(reNadie.msg.es) && Object.values(await destQ()).every((x) => x === 'expired'), `ninguno sigue siendo candidato: lo mismo que al pedir (${reNadie.ok ? 'ENTRÓ' : reNadie.msg.es})`);
    // Hogar: mandarlo otra vez da lo mismo que antes (con el candado de la persona).
    const rh2 = await S.pedirPq(cris.id, { negocio: hog.b, svc: hog.i, negocios: [hog.b], areas: ['cocina'], nota: 'Arreglar la puerta del gabinete.', fotos: [await foto(cris.id)], clave: UUID() });
    if (rh2.ok) await q(`update service_requests set respond_by = now() - interval '1 minute' where number = $1`, [rh2.numero]);
    const reH = rh2.ok ? await S.solicitudCliente(cris.id, rh2.numero, 'reenviar') : { ok: false };
    const sH = rh2.ok ? await v1(`select r.status, (select string_agg(t.status, ',' order by t.id) from request_targets t where t.request_id = r.id) as t from service_requests r where r.number = $1`, [rh2.numero]) : null;
    ok(reH.ok && sH?.status === 'sent' && sH?.t === 'sent', 'Hogar: se manda otra vez como antes');
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
