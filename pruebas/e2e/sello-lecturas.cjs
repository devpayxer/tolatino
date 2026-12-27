// 23 dic (Seguridad · S-54 y S-55) · El sello se da por un solo camino y abrir una ficha o un caso queda anotado. Con las acciones y lecturas REALES del servidor
// (cargarApp) y el rol de la app en la base; la sesión del equipo, los avisos y la caché de Next son dobles. Sin navegador ni servidor.
//   1. S-54: el 360 abre el caso y no da el sello; dos a la vez (el equipo y el equipo, el equipo y el dueño) dejan una solicitud y un caso; sin las tres, con dos
//      de tres, sin Pro o con la solicitud cancelada no hay sello; con las tres sí; quitarlo sigue igual; ni un update ni un insert a mano de la app lo dan.
//   2. S-55: usuario360, casoEquipo y caso() anotan quién y qué; una por apertura, también a la vez; otra persona del equipo suma la suya; quien no puede ver no
//      lee ni anota; si no se puede anotar, no se lee; la app no cambia ni borra; retener_lecturas_meses saca solo lo que ya pasó su tiempo.
// Uso: node pruebas/e2e/sello-lecturas.cjs. Al revés: alrevesConfianza.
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
// Sus negocios se cierran y sus casos salen de las colas, pase lo que pase.
process.on('exit', () => { try { dueno(`update businesses set status = 'closed' where id like 'sello-${RUN}-%'; update queue_items set status = 'decided', decision = 'canceled', reason = 'Prueba', decided_at = now() where business_id like 'sello-${RUN}-%' and status = 'open'`); } catch (e) { console.error('✗ no se pudo limpiar:', e.message); } });
process.on('beforeExit', () => { console.error('✗ sello-lecturas no terminó'); process.exit(1); });
const falla = async (f, re) => { try { await f(); return false; } catch (e) { return re.test(String(e.message)); } };
const S = { staff: null, yo: null }, nada = async () => undefined;
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, reason) values ('staff', $1, $2, $3, $4, $5, $6)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.reason ?? null]);
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/admin.ts': { staff: async () => S.staff, auditar, requerir: async () => S.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : nada) }), 'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, usuarioActual: async () => S.yo },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };
const equipo = (id, puede = () => true, cities = []) => ({ id, role: 'admin', roleName: 'Admin', cities, ciudadesRol: cities, ciudadVista: null, colas: ['sello', 'rep', 'ticket', 'sop'], puede });
const TRES = { existe: true, representa: true, coincide: true };

(async () => {
  const T = telefonosLibres('570555', 5), gente = [];
  for (const n of ['Ada', 'Beto', 'Caro', 'Duena', 'Vecino']) gente.push((await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, $3, 'hzl', 'es', true) returning id::text`, [`+1${T.shift()}`, n, `Sello ${RUN}`])).id);
  const [A, B, C, , V] = gente;
  const AN = cargarApp('apps/web/app/admin/acciones-negocios.ts', STUBS), AC = cargarApp('apps/web/app/admin/acciones-colas.ts', STUBS);
  const negocio = async (n, plan) => { const id = `sello-${RUN}-${n}`; await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin)
      select $1, 'hzl', category_id, $2, address, geo, 'active', origin from businesses where city_id = 'hzl' and status = 'active' and address is not null limit 1`, [id, `Sello ${n} ${RUN}`]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, $2) on conflict (business_id) do update set plan = excluded.plan`, [id, plan]); return id; };
  const sello = async (id) => (await q1(`select verified from business_stats_cache where business_id = $1`, [id])).verified;
  const abiertos = async (id) => +(await q1(`select count(*) n from queue_items where business_id = $1 and queue = 'sello' and status = 'open'`, [id])).n;
  const vivas = async (id) => +(await q1(`select count(*) n from verification_requests where business_id = $1 and status in ('review', 'info')`, [id])).n;

  console.log('1 · S-54, el sello');
  ok((await q1(`select session_user u`)).u === 'tolatino_app', 'la prueba entra a la base con el rol de la app');
  const N = await negocio('uno', 'pro'); S.staff = equipo(A);
  ok(AN.sello === undefined, 'la acción que daba el sello desde el 360 ya no existe');
  const [r1, r2] = await Promise.all([AN.selloRevisar(N), AN.selloRevisar(N)]);
  ok(r1.ok && r2.ok && r1.caso === r2.caso && await abiertos(N) === 1 && await vivas(N) === 1, 'dos personas a la vez: el mismo caso, una sola solicitud');
  ok(await sello(N) === false, 'revisar el sello no lo da');
  for (const [m, t] of [[{}, 'sin ninguna'], [{ existe: true, representa: true }, 'con dos de tres']]) ok(!(await AC.decidirSello(r1.caso, 'aprobar', '', m)).ok && !await sello(N), `${t}: no hay sello`);
  await q(`update business_stats_cache set plan = 'free' where business_id = $1`, [N]);
  ok(!(await AC.decidirSello(r1.caso, 'aprobar', '', TRES)).ok && !await sello(N), 'si ya no es Pro, no hay sello');
  await q(`update businesses set status = 'suspended' where id = $1`, [N]);
  ok(!(await AC.decidirSello(r1.caso, 'aprobar', '', TRES)).ok && !await sello(N), 'un negocio suspendido no recibe el sello');
  await q(`update businesses set status = 'active' where id = $1`, [N]);
  await q(`update business_stats_cache set plan = 'pro' where business_id = $1`, [N]);
  await q(`update verification_requests set status = 'canceled' where business_id = $1`, [N]);
  ok(!(await AC.decidirSello(r1.caso, 'aprobar', '', TRES)).ok && !await sello(N), 'si la solicitud ya no está en revisión, no hay sello');
  await q(`update verification_requests set status = 'review' where business_id = $1`, [N]);
  ok(await falla(() => q(`update business_stats_cache set verified = true where business_id = $1`, [N]), /sello_sin_solicitud/), 'la app no puede darlo con un update a mano');
  ok(await falla(() => q(`update verification_requests set status = 'ok', reviewed_by = $2, decided_at = now() where business_id = $1`, [N, A]), /sello_tres_comprobaciones/), 'ni aprobar la solicitud sin las tres');
  const r3 = await AC.decidirSello(r1.caso, 'aprobar', '', TRES);
  ok(r3.ok && await sello(N) === true && await abiertos(N) === 0, 'con las tres: sello dado y caso cerrado');
  ok(!(await AN.selloRevisar(N)).ok, 'con el sello puesto no se abre otra revisión');
  ok((await AN.selloQuitar(N, 'Cambió de dueño')).ok && await sello(N) === false, 'quitar el sello sigue igual, con su motivo');
  ok(await falla(() => q(`update business_stats_cache set verified = true where business_id = $1`, [N]), /sello_sin_solicitud/), 'una solicitud aprobada antes no vale para volver a darlo');
  const info = await AN.selloRevisar(N); await AC.decidirSello(info.caso, 'info', 'Falta la foto del letrero', {});
  const otra = await AN.selloRevisar(N);
  ok(otra.ok && await vivas(N) === 1 && await abiertos(N) === 1, 'con un dato pedido, se reabre la misma solicitud');
  const F = await negocio('gratis', 'free');
  ok(!(await AN.selloRevisar(F)).ok && await abiertos(F) === 0, 'un negocio Free no entra a revisión');
  ok(await falla(async () => { const id = `sello-${RUN}-ins`; await D.tx(async (c) => { await c.query(`delete from business_stats_cache where business_id = $1`, [F]); await c.query(`insert into business_stats_cache (business_id, plan, verified) values ($1, 'pro', true)`, [F]); }); return id; }, /sello_sin_solicitud|permission denied/), 'ni con un insert que nace verificado');
  S.staff = equipo(B, (s, a) => !(s === 'neg' && a === 'editar'));
  ok(!(await AN.selloRevisar(F)).ok, 'sin permiso de editar negocios no se abre');
  S.staff = equipo(B, () => true, ['alt']);
  ok(!(await AN.selloQuitar(N, 'x motivo')).ok, 'otra ciudad: no');

  console.log('2 · S-55, quién abrió');
  const U = cargarApp('apps/web/lib/admin-usuarios.ts', STUBS), SO = cargarApp('apps/web/lib/soporte-equipo.ts', STUBS), CO = cargarApp('apps/web/lib/admin-colas.ts', STUBS);
  const n = async (k, t, s) => +(await q1(`select count(*) n from staff_reads where kind = $1 and target_id = $2 and ($3::uuid is null or staff_id = $3)`, [k, t, s ?? null])).n;
  const f1 = await U.usuario360(equipo(A), V);
  ok(await n('user', V, A) === 1 && /^Ada/.test(f1.lecturas[0]?.quien ?? ''), 'abrir la ficha de una persona queda anotado y la ficha dice quién');
  await Promise.all([1, 2, 3].map(() => U.usuario360(equipo(A), V)));
  ok(await n('user', V, A) === 1, 'cambiar de pestaña o abrirla tres veces a la vez es la misma apertura');
  await Promise.all([1, 2, 3].map(() => U.usuario360(equipo(C), V)));
  ok(await n('user', V, C) === 1, 'otra persona del equipo suma la suya, una sola aunque llegue a la vez');
  ok(await U.usuario360(equipo(B, () => true, ['alt']), V) === null && await n('user', V, B) === 0, 'de otra ciudad: ni la lee ni queda como leída');
  const num = (await q1(`insert into support_cases (number, user_id, city_id, topic, status, priority, origin) select 'TK-' || (800000 + floor(random() * 99999))::int, $1, 'hzl', (select topic from support_cases limit 1), 'new', 'normal', (select origin from support_cases limit 1) returning number`, [V])).number;
  const k1 = await SO.casoEquipo(equipo(A), num);
  ok(k1 && await n('support_case', num, A) === 1 && k1.lecturas.length === 1, 'abrir un caso de Soporte queda anotado y el caso dice quién');
  ok(await SO.casoEquipo(equipo(B, () => false), num) === null && await n('support_case', num, B) === 0, 'sin permiso de Soporte: ni la lee ni queda');
  const cola = (await q1(`select id::text from queue_items where business_id = $1 and queue = 'sello' and status = 'open'`, [N])).id;
  ok(await CO.caso(equipo(A), cola) && await n('case', cola, A) === 1, 'abrir un caso de una cola queda anotado');
  ok(await falla(() => U.usuario360({ ...equipo(A), id: '00000000-0000-4000-8000-000000000000' }, V), /foreign key|violates/), 'si no se puede anotar, no se lee');
  ok(await falla(() => q(`update staff_reads set at = now() where target_id = $1`, [V]), /solo de inserción|permission denied/), 'la app no cambia una lectura');
  ok(await falla(() => q(`delete from staff_reads where target_id = $1`, [V]), /solo de inserción|permission denied/), 'ni la borra');
  ok(await falla(() => D.tx(async (c) => { await c.query(`select set_config('tl.retencion', 'lecturas', true)`); await c.query(`delete from staff_reads where target_id = $1`, [V]); }), /solo de inserción|permission denied/), 'ni diciendo que es la retención, si es reciente');
  // retener_lecturas_meses con el reloj movido (de fábrica 24 meses): una fila de hace 25 meses, puesta por el dueño de la base.
  dueno(`begin; set local session_replication_role = replica; insert into staff_reads (staff_id, kind, target_id, city_id, at) values ('${A}', 'user', 'vieja-${RUN}', 'hzl', now() - interval '25 months'), ('${A}', 'user', 'joven-${RUN}', 'hzl', now() - interval '23 months'); commit;`);
  await cargarApp('apps/web/lib/datos/retener.ts', STUBS).retenerLecturas();
  ok(await n('user', `vieja-${RUN}`) === 0 && await n('user', `joven-${RUN}`) === 1 && await n('user', V) === 2, 'retener_lecturas_meses: sale la de hace 25 meses; quedan la de 23 y las de hoy');
  console.log(`\n${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗ se cayó:', e.stack); process.exit(1); });
