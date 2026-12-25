// 21 dic (C-2b, segunda parte: flotas, perfil 30; plan auto-c2b.md §3 y cambio 12) · El SERVIDOR real (apps/web/lib/solicitudes.ts con
// solicitudes-comun.ts), cargado con pruebas/lib/ts-servidor.cjs, y todo en UNA transacción que se deshace al final (la base queda como estaba).
//   1. Candidatos: atienden TODAS las clases marcadas (la van cuenta como SUV; sin lista, todas); sin flota válida, ninguno.
//   2. Pedir: n = 0, 201 o 2.5, tipos fuera de la lista o vacíos y «cada» fuera de la lista se rechazan; quien no atiende las clases, también; la fila
//      guarda form.flota validada y no liga el vehículo personal.
//   3. «Mandar otra vez» usa las mismas clases (cambio 12): solo vuelve a quien sigue atendiéndolas.
//   4. El fijo y el diagnóstico del 30 se reservan sin vehículo personal (decisión del encargo B).
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/flota.cjs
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
  const FICHA = 'taller-hermanos-pena', A = 'lube-express-hazleton', Bd = 'quisqueya-auto-repair', Ct = 'frenos-jimenez';
  try {
    await C.query('begin');
    for (const k of ['sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg', 'sol_pq_auto', 'sol_pq_h']) await q(`delete from platform_config where key = $1`, [k]);
    const usuario = async (nombre) => {
      const t = await tel.telNuevo((x, p) => v1(x, p));
      await q(`delete from otp_codes where phone = $1`, [t]);
      return (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text as id`, [t, nombre])).id;
    };
    const ana = await usuario('Ana');
    await q(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ($1::uuid, 2017, 'honda', 'Civic', 'c', true)`, [ana]);
    const bi = (es) => JSON.stringify({ es, en: es });
    const tpl = (await v1(`select id from service_templates where subcategory_id = 'NEG-AUTO-30' and key = 'frenos_de_flota'`)).id;
    const svc = async (b, nombre) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, subcategory_id, template_id, sell, status) values ($1, 'svc', $2::jsonb, 5000, 'cotiza', 60, '{"w":"deja"}'::jsonb, 'NEG-AUTO-30', $3, true, 'live') returning id::text as id`, [b, bi(nombre), tpl])).id;
    // Las clases que atiende cada uno: A carros y SUV; B carros, SUV y diésel; C sin lista (atiende todas); la ficha, solo carros.
    const veh = { [FICHA]: '["c"]', [A]: '["c","s"]', [Bd]: '["c","s","d"]', [Ct]: null };
    for (const b of [FICHA, A, Bd, Ct]) {
      await q(`update businesses set status = 'active', city_id = 'hzl', modules_off = '{}'::jsonb, category_attrs = case when $2::jsonb is null then coalesce(category_attrs, '{}'::jsonb) - 'veh' - 'mk' else jsonb_set(coalesce(category_attrs, '{}'::jsonb) - 'mk', '{veh}', $2::jsonb) end where id = $1`, [b, veh[b]]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    }
    await q(`update request_targets set notified_at = notified_at - interval '2 days' where business_id = any($1::text[]) and notified_at > now() - interval '1 day'`, [[FICHA, A, Bd, Ct]]);
    const sF = await svc(FICHA, 'Prueba flota ficha'), sF2 = await svc(FICHA, 'Prueba flota ficha 2');
    for (const b of [A, Bd, Ct]) await svc(b, 'Prueba flota');
    const perfil = await v1(`select ask from subcategory_profiles where subcategory_id = 'NEG-AUTO-30'`);
    ok(perfil.ask.pq === 'flota' && perfil.ask.veh === 'no', 'el perfil 30: forma «flota» y sin el vehículo personal');
    const pl = (await q(`select key, questions from service_templates where subcategory_id = 'NEG-AUTO-30' and key in ('servicio_en_el_local_de_la_empresa', 'plan_de_mantenimiento_de_flota')`)).rows;
    ok(pl.length === 2 && pl.every((x) => x.questions.length === 0), 'las plantillas del 30 ya no preguntan dónde ni cuántos');
    ok(SC.flotaDe({ n: '12', tipos: ['v', 'c', 'c'], cada: 'mes' })?.tipos.join() === 'c,v' && SC.clasesFlota(SC.flotaDe({ n: 3, tipos: ['v'], cada: 'una' })).join() === 's', 'la regla común: sin repetidos y la van cuenta como SUV');

    parte('1. Candidatos por clases');
    const ids = async (flota) => (await S.candidatosPq(ana, FICHA, sF, null, { flota })).map((x) => x.id);
    const cv = await ids({ n: 5, tipos: ['c', 'v'], cada: 'mes' });
    ok([A, Bd, Ct].every((b) => cv.includes(b)) && !cv.includes(FICHA), `carros y vans: A, B y C (la ficha solo carros no sale) (${cv.join(', ')})`);
    const dd = await ids({ n: 5, tipos: ['d'], cada: 'mes' });
    ok(dd.includes(Bd) && dd.includes(Ct) && !dd.includes(A), 'diésel: B y C, no A');
    ok((await ids({ n: 0, tipos: ['c'], cada: 'mes' })).length === 0 && (await ids(null)).length === 0, 'sin flota válida, ningún candidato');

    parte('2. Pedir para una flota');
    const base = { negocio: FICHA, svc: sF, nota: 'Mantenimiento de frenos para la flota de la empresa.', fotos: [], resp: [] };
    const pedir = (x) => S.pedirPq(ana, { ...base, clave: UUID(), ...x });
    for (const [fl, que] of [[{ n: 0, tipos: ['c'], cada: 'mes' }, 'n = 0'], [{ n: 201, tipos: ['c'], cada: 'mes' }, 'n = 201'], [{ n: 2.5, tipos: ['c'], cada: 'mes' }, 'n = 2.5'],
      [{ n: 5, tipos: ['x'], cada: 'mes' }, 'un tipo fuera de la lista'], [{ n: 5, tipos: [], cada: 'mes' }, 'sin tipos'], [{ n: 5, tipos: ['c'], cada: 'diario' }, 'cada fuera de la lista'], [null, 'sin flota']]) {
      const r = await pedir({ negocios: [Bd], flota: fl });
      ok(!r.ok && /vehículos/.test(r.msg.es), `${que}: se rechaza`);
    }
    const rA = await pedir({ negocios: [A], flota: { n: 8, tipos: ['d'], cada: 'tri' } });
    ok(!rA.ok, 'elegir a quien no atiende todas las clases se rechaza');
    const r1 = await pedir({ negocios: [Bd, Ct], flota: { n: 8, tipos: ['d', 'c'], cada: 'tri' } });
    ok(r1.ok, `entra (${r1.ok ? r1.numero : r1.msg.es})`);
    const f1 = r1.ok ? await v1(`select id::text, mode, vehicle_id, form, address_geom from service_requests where number = $1`, [r1.numero]) : null;
    ok(f1 && f1.mode === 'pq' && f1.vehicle_id == null && f1.form.veh == null && f1.address_geom == null, 'cotización «al taller», sin el vehículo personal');
    ok(f1 && f1.form.flota?.n === 8 && f1.form.flota.tipos.join() === 'c,d' && f1.form.flota.cada === 'tri' && Object.keys(f1.form.flota).length === 3, 'form.flota tal como la validó el servidor');
    const vista = r1.ok ? await S.solicitudPanel(Bd, r1.numero) : null;
    ok(vista && vista.form.flota?.n === 8, 'el panel ve la flota');

    parte('3. Mandar otra vez respeta las clases');
    await q(`update service_requests set status = 'expired', respond_by = now() - interval '1 minute' where id = $1::bigint`, [f1.id]);
    await q(`update request_targets set status = 'expired' where request_id = $1::bigint`, [f1.id]);
    await q(`update businesses set category_attrs = jsonb_set(category_attrs, '{veh}', '["c"]'::jsonb) where id = $1`, [Bd]);
    const re = await S.solicitudCliente(ana, r1.numero, 'reenviar');
    const T = (await q(`select business_id as b, status from request_targets where request_id = $1::bigint order by business_id`, [f1.id])).rows;
    ok(re.ok && T.find((x) => x.b === Ct)?.status === 'sent' && T.find((x) => x.b === Bd)?.status === 'expired', `solo vuelve a quien sigue atendiendo diésel (${T.map((x) => `${x.b}:${x.status}`).join(', ')})`);
    await q(`update service_requests set status = 'expired' where id = $1::bigint`, [f1.id]);
    await q(`update request_targets set status = 'expired' where request_id = $1::bigint`, [f1.id]);
    await q(`update businesses set category_attrs = jsonb_set(category_attrs, '{veh}', '["c"]'::jsonb) where id = $1`, [Ct]);
    const re2 = await S.solicitudCliente(ana, r1.numero, 'reenviar');
    ok(!re2.ok, 'si ya nadie atiende esas clases, no se manda');

    parte('4. Reservar un servicio fijo del 30 sin vehículo personal');
    const fijo = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, subcategory_id, sell, status) values ($1, 'svc', $2::jsonb, 9900, 'fijo', 60, '{"w":"deja"}'::jsonb, 'NEG-AUTO-30', true, 'live') returning id::text as id`, [A, bi('Prueba inspección de flota')])).id;
    ok((await CS.askServicio(A, fijo, C))?.ask.veh === 'no', 'el fijo y el diagnóstico del 30 no ligan el vehículo personal (decisión del encargo B)');
    void sF2;
  } finally {
    await C.query('rollback').catch(() => undefined);
    await C.end();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
