// 23 dic (carril Confianza · COM-10) · Quien reporta a una persona o una conversación recibe el resultado al cerrarse el caso: una vez por persona, sin decir qué
// medida fue, y la persona reportada no recibe nada que diga que la reportaron. Con las acciones REALES del servidor (cargarApp), los avisos reales (la campana) y
// el rol de la app en la base; la sesión y la caché de Next son dobles. Sin navegador ni servidor. Crea lo suyo.
//   1. Persona: sin acción, con sanción, dos que reportan, una cuenta juntada y un reporte del sistema.
//   2. Conversación entre vecinos: ocultar no avisa todavía; con medida de verdad «tomamos medidas»; si no, «cerramos el caso»; todo bien; las dos partes reportan.
//   3. Conversación con un negocio: reporta el negocio y reporta el cliente; el aviso va sin enlace.
// Uso: node pruebas/e2e/reporte-con-resultado.cjs. Al revés del guardián: alrevesReporteConResultado.
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const { Pool } = require(require('path').join(__dirname, '..', '..', 'apps/web/node_modules/pg')), crypto = require('crypto');
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), DUENO = new Pool({ connectionString: ENT.DBURL, max: 2 }), q = (s, v) => DUENO.query(s, v), q1 = async (s, v) => (await q(s, v)).rows[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
let bien = 0, mal = 0; const ok = (c, m) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
process.on('beforeExit', () => { console.error('✗ reporte-con-resultado no terminó'); process.exit(1); });
const S = { staff: null };
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/admin.ts': { staff: async () => S.staff, auditar, requerir: async () => S.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, yo: async () => null, usuarioActual: async () => null }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };

(async () => {
  const T = telefonosLibres('570555', 12);
  const persona = async (n) => { const id = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test, created_at) values ($1, now(), $2, $3, 'hzl', 'es', true, now() - interval '30 days') returning id::text`, [`+1${T.shift()}`, n, `Zurita${RUN}`])).id;
    await q(`insert into community_profiles (user_id) values ($1) on conflict do nothing`, [id]); return id; };
  const E = await persona('Equipo'), X = await persona('Ximena'), A = await persona('Ada'), B = await persona('Beto'), C = await persona('Cora'), Z = await persona('Zoe'), DU = await persona('Duena'), E2 = await persona('Equipo');
  S.staff = { id: E, role: 'admin', roleName: 'Admin', first_name: 'Equipo', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['repUsr', 'chat', 'rep'], puede: () => true };
  const MO = cargarApp('apps/web/lib/moderacion.ts', STUBS), MV = cargarApp('apps/web/lib/mensajes-vecinos.ts', STUBS), ME = cargarApp('apps/web/lib/mensajes.ts', STUBS);
  const CF = cargarApp('apps/web/app/admin/acciones-confianza.ts', STUBS), AC = cargarApp('apps/web/app/admin/acciones-colas.ts', STUBS), US = cargarApp('apps/web/app/admin/acciones-usuarios.ts', STUBS);
  const caso = async (kind, id) => (await q1(`select id::text from queue_items where subject_kind = $1 and subject_id = $2 and status = 'open'`, [kind, id]))?.id;
  // Lo nuevo que recibió una persona desde la última vez que se miró.
  const leidos = new Map(), nuevos = async (u) => { const L = (await q(`select id, tpl, title, body, href from notifications where user_id = $1 and id > $2::bigint order by id`, [u, leidos.get(u) ?? 0])).rows; if (L.length) leidos.set(u, L.at(-1).id); return L; };
  const tpls = async (u) => (await nuevos(u)).map((x) => x.tpl).join(',');
  const MOT = 'MOTIVOINTERNO';

  console.log('1 · Una persona');
  ok((await db.query('select session_user u')).rows[0].u === 'tolatino_app', 'las acciones entran a la base con el rol de la app');
  for (const u of [A, B]) ok((await MO.reportar(u, 'user', X, 'acoso', '', null)).ok, 'reporta a la persona');
  ok((await CF.decidirRepUsr(await caso('user', X), 'sin_accion', MOT)).ok && await tpls(A) === 'rep_rev_no' && await tpls(B) === 'rep_rev_no', 'sin acción: las dos personas que reportaron reciben «no encontramos una falta», una vez');
  ok(await tpls(X) === '', 'la persona reportada no recibe nada');
  for (const u of [A, B, C]) await MO.reportar(u, 'user', X, 'acoso', '', null);
  await q(`insert into content_reports (target_kind, target_id, city_id, reporter_user_id, reason, by_system) values ('user', $1, 'hzl', $2, 'otro', true)`, [X, Z]);
  await q(`update users set merged_into = $2 where id = $1`, [C, A]);
  ok((await CF.decidirRepUsr(await caso('user', X), 'sancionar', MOT, 'adv')).ok, 'con sanción');
  const na = await nuevos(A), nx = await nuevos(X), TODO = (L) => JSON.stringify(L);
  ok(na.length === 1 && na[0].tpl === 'rep_rev_ok' && await tpls(B) === 'rep_rev_ok' && await tpls(C) === '', '«tomamos medidas», una vez por persona (la cuenta juntada no recibe otra)');
  ok(await tpls(Z) === '', 'un reporte del sistema no avisa a nadie');
  ok(!new RegExp(`${MOT}|Ximena|Zurita|dvert|sanci`, 'i').test(TODO(na)) && na[0].href === null, 'no dice a quién, ni qué sanción, ni el motivo del equipo');
  ok(nx.length === 1 && !/report|Ada|Beto|Cora/i.test(nx[0].title + nx[0].body), 'a la persona reportada le llega su sanción; nada dice que la reportaron');
  await q(`update users set merged_into = null where id = $1`, [C]);
  await q(`update sanctions set lifted_at = now() where target_id = $1`, [X]);

  for (const u of [A, B]) await MO.reportar(u, 'user', X, 'acoso', '', null);
  ok((await US.sancionar(X, 'adv', MOT)).ok && (await CF.decidirRepUsr(await caso('user', X), 'sin_accion', MOT)).ok && await tpls(A) === 'rep_rev_fin' && await tpls(B) === 'rep_rev_fin', 'ya la habían sancionado y este caso se cierra sin acción: «cerramos el caso», nunca «no encontramos una falta»');
  await q(`update sanctions set lifted_at = now() where target_id = $1`, [X]);

  console.log('2 · Una conversación entre vecinos');
  const [a, b] = [A, X].sort(), H = (await q1(`insert into dm_threads (a_user_id, b_user_id, city_id, started_by, last_at, last_text, last_from) values ($1, $2, 'hzl', $3, now(), 'hola', $3) returning id::text`, [a, b, X])).id;
  const dm = async (de, t) => (await q1(`insert into dm_messages (thread_id, sender_user_id, city_id, body) values ($1::bigint, $2, 'hzl', $3) returning id::text`, [H, de, t])).id;
  await q(`insert into follows (follower_user_id, target_kind, target_id) values ($1, 'user', $2)`, [A, X]); // solo se le escribe a quien te sigue
  const m1 = await dm(X, 'mensaje feo'), m2 = await dm(X, 'otro mensaje feo'), rep = (u, o) => MV.reportarConversacion(u, o, 'acoso', '');
  await nuevos(X); await rep(A, X);
  let k = await caso('dm_thread', H);
  ok((await AC.chatOcultarMensaje(k, m1, MOT)).ok && await tpls(A) === '', 'ocultar un mensaje todavía no avisa a quien reportó');
  const ox = await nuevos(X);
  ok(ox.length === 1 && !/report|Ada/i.test(ox[0].title + ox[0].body), 'a quien lo escribió le llega el motivo; nada dice que la reportaron');
  ok((await AC.decidirChat(k, 'resuelto', MOT)).ok && await tpls(A) === 'rep_rev_ok' && await tpls(X) === '', 'al cerrar: «tomamos medidas», una sola vez');
  await rep(A, X);
  ok((await AC.decidirChat(await caso('dm_thread', H), 'resuelto', MOT)).ok && await tpls(A) === 'rep_rev_fin', '«Resuelto» sin medida nueva: solo «cerramos el caso» (lo ocultado antes no cuenta)');
  await rep(A, X);
  ok((await AC.decidirChat(await caso('dm_thread', H), 'mantener', MOT)).ok && await tpls(A) === 'rep_rev_no', '«Todo bien»: no encontramos una falta');
  await rep(A, X); await rep(X, A); k = await caso('dm_thread', H);
  await AC.chatOcultarMensaje(k, m2, MOT); await nuevos(X); await AC.decidirChat(k, 'resuelto', MOT);
  ok(await tpls(A) === 'rep_rev_ok' && await tpls(X) === 'rep_rev_fin', 'reportan las dos partes: «medidas» solo a quien le hicieron la falta');
  await rep(A, X); k = await caso('dm_thread', H);
  ok((await US.sancionar(X, 'adv', MOT)).ok && (await AC.decidirChat(k, 'resuelto', MOT)).ok && await tpls(A) === 'rep_rev_ok', 'con una sanción desde Usuarios con el caso abierto: «tomamos medidas»');
  const sx = await nuevos(X);
  ok(sx.length === 1 && !/report|Ada/i.test(sx[0].title + sx[0].body), 'y la persona sancionada no se entera del reporte');
  await rep(A, X); k = await caso('dm_thread', H); S.staff = { ...S.staff, id: E2 };
  ok((await US.sancionar(X, 'adv', MOT)).ok, 'la sanciona otra persona del equipo'); S.staff = { ...S.staff, id: E };
  ok((await AC.decidirChat(k, 'mantener', MOT)).ok && await tpls(A) === 'rep_rev_fin', 'y quien cierra pone «Todo bien»: a quien reportó no se le dice que no hubo una falta'); await nuevos(X);
  await rep(A, X);
  ok(await AC.decidirChat(await caso('dm_thread', H), 'resuelto', MOT).then((r) => r.ok) && await tpls(A) === 'rep_rev_fin', 'una sanción de antes del caso no cuenta en el siguiente');

  console.log('3 · Una conversación con un negocio');
  const N = `rr-${RUN}`;
  await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin, owner_user_id) select $1, 'hzl', category_id, $2, address, geo, 'active', origin, $3 from businesses where city_id = 'hzl' and status = 'active' and address is not null order by id limit 1`, [N, `Resultado ${RUN}`, DU]);
  await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'owner', 'Duena', 'active', '{}')`, [N, DU]);
  const HC = (await q1(`insert into chat_threads (user_id, business_id, city_id) values ($1, $2, 'hzl') returning id::text`, [B, N])).id;
  const cm = async (de, u, t) => (await q1(`insert into chat_messages (thread_id, sender, sender_user_id, body) values ($1::bigint, $2, $3, $4) returning id::text`, [HC, de, u, t])).id;
  const c1 = await cm('user', B, 'mensaje feo'); await cm('business', DU, 'buenas');
  await nuevos(B); await nuevos(DU);
  ok((await ME.reportarChat(DU, HC, 'business', N, 'off', '')).ok, 'reporta el negocio');
  k = await caso('chat_thread', HC); await AC.chatOcultarMensaje(k, c1, MOT); const nb = await nuevos(B);
  ok((await AC.decidirChat(k, 'resuelto', MOT)).ok, 'se cierra');
  const nd = await nuevos(DU);
  ok(nd.length === 1 && nd[0].tpl === 'rep_rev_ok' && nd[0].href === null, 'el aviso llega a la cuenta que reportó, sin enlace');
  ok(await tpls(B) === '' && nb.length === 1 && !/report/i.test(nb[0].title + nb[0].body), 'al cliente solo le llega lo de su mensaje oculto');
  await ME.reportarChat(B, HC, 'user', null, 'spam', ''); await ME.reportarChat(DU, HC, 'business', N, 'otro', ''); k = await caso('chat_thread', HC);
  ok((await AC.decidirChat(k, 'mantener', MOT)).ok && await tpls(B) === 'rep_rev_no' && await tpls(DU) === 'rep_rev_no', 'reportan los dos y está todo bien: cada quien recibe el suyo');
  ok(!(await AC.decidirChat(k, 'mantener', MOT)).ok && await tpls(B) === '' && await tpls(DU) === '', 'un caso ya cerrado no vuelve a avisar');
  await q(`update businesses set status = 'hidden' where id = $1`, [N]);
  console.log(`\n${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗ se cayó:', e.stack); process.exit(1); });
