// 23 dic (Seguridad · S-58) · Una licencia con la fecha pasada no vale en ningún sitio: la función licencia_vale (1234) y las lecturas REALES del servidor (cargarApp), con
// el rol de la app en la base. Sin navegador ni servidor.
//   1. La función: verificada sin fecha (solo la de antes, hasta su plazo: 1235), hoy (vale el día entero), ayer, en revisión, vencida, retirada; en la ciudad del negocio; para la fecha de una cita; de una persona.
//   2. La de licor: manda la fecha de su ficha.
//   3. Niños: la ficha dice vencida, no «verificada», y no recibe solicitudes; la fecha que enseña es hasta cuándo vale, no la próxima revisión.
//   4. El barrido quita la marca «con licencia» de la tarjeta al pasar la fecha, y no la toca si vale.
// Uso: node pruebas/e2e/licencia-vale.cjs. Al revés: alrevesLicenciaVale.
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v) => db.query(s, v), q1 = async (s, v) => (await db.query(s, v)).rows[0];
// Como la app: cada conexión entra con su rol (sin ser dueña de la base), y la base exige de verdad.
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
const dueno = (s) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: s }).toString().trim();
let bien = 0, mal = 0; const ok = (c, m) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
process.on('beforeExit', () => { console.error('✗ licencia-vale no terminó'); process.exit(1); });
const falla = async (f, re) => { try { await f(); return false; } catch (e) { return re.test(String(e.message)); } };
const S = { staff: null, yo: null }, nada = async () => undefined;
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, reason) values ('staff', $1, $2, $3, $4, $5, $6)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.reason ?? null]);
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/admin.ts': { staff: async () => S.staff, auditar, requerir: async () => S.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : nada) }), 'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, usuarioActual: async () => S.yo },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };

(async () => {
  const T = telefonosLibres('570555', 1);
  const U = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Lic', $2, 'hzl', 'es', true) returning id::text`, [`+1${T[0]}`, RUN])).id;
  const negocio = async (n, cat) => { const id = `lic-${RUN}-${n}`; await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin)
      select $1, 'hzl', $3, $2, address, geo, 'active', origin from businesses where city_id = 'hzl' and status = 'active' and address is not null limit 1`, [id, `Lic ${n} ${RUN}`, cat]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]); return id; };
  const HOY = (await q1(`select fecha_en_ciudad('hzl', now())::text d`)).d, dia = (n) => new Date(Date.parse(`${HOY}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const lic = async (biz, kind, st, vence, miembro = null) => (await q1(`insert into licenses (business_id, city_id, kind, title, status, source, number, member_id, expires_on, checked_at, verified_at, next_review)
      values ($1, 'hzl', $2, '{"es":"L","en":"L"}', $3, 'panel', 'X-1', $5::uuid, $4::date, now(), now(), $6::date) returning id::text`, [biz, kind, st, vence, miembro, dia(80)])).id;
  // Una verificada de antes de 1235: sin fecha y con el plazo que le puso la base (aquí, su dueño).
  const vieja = (biz, kind, dias) => dueno(`insert into licenses (business_id, city_id, kind, title, status, source, number, checked_at, verified_at, sin_fecha_hasta) values ('${biz}', 'hzl', '${kind}', '{"es":"L","en":"L"}', 'valid', 'panel', 'V-1', now(), now(), fecha_en_ciudad('hzl', now()) + ${dias}) returning id`);
  // Que pase el tiempo: el equipo es quien pone la fecha (la base no deja moverla sola).
  const fecha = (id, d) => q(`update licenses set expires_on = $2::date, checked_at = now() + interval '1 second' where id = $1::bigint`, [id, d]);
  const vale = async (id, at = null) => (await q1(at ? `select licencia_vale($1::bigint, $2::timestamptz) v` : `select licencia_vale($1::bigint) v`, at ? [id, at] : [id])).v;

  console.log('1 · licencia_vale');
  ok((await q1(`select session_user u`)).u === 'tolatino_app', 'la prueba entra a la base con el rol de la app');
  const P = await negocio('pro', 'NEG-PRO');
  ok(await falla(() => lic(P, 'cpa', 'valid', null), /hasta cuándo vale/), 'verificada sin fecha: la base no se la deja poner a la app');
  ok(await vale(vieja(P, 'cpa', 10)) && !await vale(vieja(P, 'ptin', -1)), 'una de antes, sin fecha: vale hasta su plazo y ni un día más');
  const a = await lic(P, 'abogado', 'valid', HOY);
  ok(await vale(a), 'vence hoy: vale todo el día');
  ok(!await vale(a, `${dia(1)}T17:00:00Z`), 'y no para una cita de mañana');
  await fecha(a, dia(-1)); ok(!await vale(a), 'venció ayer: no vale, aunque siga «valid»');
  await fecha(a, dia(5)); ok(await vale(a) && await vale(a, `${dia(5)}T17:00:00Z`) && !await vale(a, `${dia(6)}T17:00:00Z`), 'renovada: vale hasta su día, ese incluido');
  ok(!await vale(a, `${dia(6)}T06:00:00Z`) && await vale(a, `${dia(6)}T03:00:00Z`), 'el día cambia a la medianoche de su ciudad, no en UTC');
  const x = await lic(P, 'ata', 'review', null);
  for (const st of ['review', 'expired', 'not_found', 'revoked', 'withdrawn']) { await q(`update licenses set status = $2 where id = $1::bigint`, [x, st]); ok(!await vale(x), `«${st}»: no vale`); }
  const M = (await q1(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'staff', 'active', 'Lic') returning id::text`, [P, U])).id;
  const m1 = await lic(P, 'notario', 'valid', dia(-1), M); ok(!await vale(m1), 'la de una persona del equipo, igual'); await fecha(m1, dia(3)); ok(await vale(m1), 'y vale con su fecha al día');
  ok(await vale('999999999999') === false, 'una que no existe: no');

  console.log('2 · la de licor');
  const N = await negocio('noche', 'NEG-NOCHE'), l = vieja(N, 'pa_plcb', 10);
  ok(!await vale(l), 'sin su ficha no vale: no puede vender, así que tampoco da el sello');
  await q(`insert into alcohol_licenses (license_id, business_id, city_id, type_key, expires_on) select $1::bigint, $2, 'hzl', key, $3::date from alcohol_license_types order by key limit 1`, [l, N, dia(3)]);
  ok(!await vale(l), 'con su ficha sin verificar: no vale');
  const E = (await q1(`select user_id::text u from staff_members where status = 'active' and (cardinality(cities) = 0 or 'hzl' = any(cities)) order by user_id limit 1`)).u;
  await cargarApp('apps/web/lib/acceso-db.ts', STUBS).txAcceso({ equipo: E }, (c) => c.query(`update alcohol_licenses set verified_at = now(), verified_by = $2::uuid, verified_how = 'registro_plcb' where license_id = $1::bigint`, [l, E]));
  ok(await vale(l) && await vale(l, `${dia(3)}T17:00:00Z`) && !await vale(l, `${dia(4)}T17:00:00Z`), 'verificada: vale hasta la fecha de su ficha');

  { const LK = (await q1(`select key from license_kinds where local_issuer and not alcohol order by key limit 1`)).key, o = vieja(N, LK, 10); ok(!await vale(o), `la de una autoridad local sin fecha (${LK}): ni con plazo`); await fecha(o, dia(3)); ok(await vale(o), 'con su fecha, sí'); }

  console.log('3 · Niños');
  const K = await negocio('ninos', 'NEG-NINOS'), NI = cargarApp('apps/web/lib/ninos.ts', STUBS);
  await q(`insert into insc_settings (business_id, city_id, rubro, kind_override) values ($1, 'hzl', 'ninos', 'guard')`, [K]).catch((e) => ok(false, `insc_settings: ${e.message}`));
  await q(`insert into care_openings (business_id, city_id, band_min, band_max, label, openings, sort) values ($1, 'hzl', 2, 5, '{"es":"2 a 5","en":"2 to 5"}', 3, 0)`, [K]); // con sus cupos por edad: sin ellos no recibe (puertaInsc)
  const k = await lic(K, 'pa_dhs_childcare', 'valid', dia(4));
  let h = await NI.herramientaNinos(K);
  ok(h.cuidado && h.lic.estado === 'valid' && h.recibe === true && h.lic.vence === dia(4), `al día: verificada, recibe solicitudes y dice hasta cuándo vale (${h.lic.vence})`);
  await q(`select licencias_refrescar($1)`, [K]);
  const marca = async (b) => (await q1(`select b.filter_values @> array['lic'] as f, s.lic_valid as v from businesses b join business_stats_cache s on s.business_id = b.id where b.id = $1`, [b]));
  ok((await marca(K)).f && (await marca(K)).v.includes('pa_dhs_childcare'), 'la tarjeta y el filtro dicen «con licencia»');
  await fecha(k, dia(-1)); h = await NI.herramientaNinos(K);
  ok(h.lic.estado === 'expired' && h.recibe === false, 'pasada la fecha: vencida y ya no recibe solicitudes');

  console.log('4 · el barrido');
  const LI = cargarApp('apps/web/lib/licencias.ts', STUBS);
  const PV = await negocio('vale', 'NEG-PRO'); await lic(PV, 'cpa', 'valid', dia(40)); await q(`select licencias_refrescar($1)`, [PV]);
  await LI.barrerLicencias();
  ok(!(await marca(K)).f && !(await marca(K)).v.length, 'quita la marca de la vencida');
  ok((await marca(PV)).f && (await marca(PV)).v.includes('cpa'), 'no toca la que vale');
  ok((await LI.licenciasDe(K))[0]?.status === 'expired', 'la página de su licencia dice lo mismo: vencida');

  console.log('5 · la tarjeta «¿Puede hacerlo por ley?»');
  const TL = await negocio('ley', 'NEG-PRO'), t1 = await lic(TL, 'abogado', 'valid', dia(20)), ley = async (cant = null) => LI.tarjetaLey(await LI.licenciasDe(TL), cant, 'es'), can = async (k) => (await q1(`select can->>'es' c from license_kinds where key = $1`, [k])).c;
  await q(`update licenses set title = '{"es":"Abogados","en":"Lawyers"}' where id = $1::bigint`, [t1]);
  let y = await ley('No litiga'); ok(y?.titulo === 'Abogados' && y.enlace && y.cant === 'No litiga' && y.texto === await can('abogado'), 'vigente: sale con su título y lo que puede', y);
  await fecha(t1, dia(-1)); ok(await ley() === null, 'vencida: no sale');
  y = await ley('No litiga'); ok(y?.titulo === 'No litiga' && y.enlace === false && y.texto === '', 'vencida y con «lo que no hace»: solo eso, como sin licencia', y);
  const t2 = await lic(TL, 'cpa', 'valid', dia(20)); await q(`update licenses set title = '{"es":"Contadores","en":"CPAs"}' where id = $1::bigint`, [t2]);
  y = await ley(); ok(y?.titulo === 'Contadores' && y.texto === await can('cpa'), 'una vencida y otra vigente: solo la vigente', y);
  await fecha(t2, dia(-1)); await lic(TL, 'ptin', 'review'); ok(await ley() === null, 'en revisión: tampoco sale');

  await q(`update businesses set status = 'closed' where id like $1`, [`lic-${RUN}-%`]).catch(() => dueno(`update businesses set status = 'closed' where id like 'lic-${RUN}-%'`));
  await db.end(); console.log(`\n${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
