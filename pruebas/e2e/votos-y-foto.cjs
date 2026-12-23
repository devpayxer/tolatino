// 23 dic (Confianza · piezas 3 y 5) · Dos reglas con las acciones REALES del servidor (cargarApp) y el rol de la app en la base; la sesión, los avisos y la caché
// de Next son dobles. Sin navegador ni servidor. Crea sus propios datos.
//   1. La única foto: el equipo la quita (ficha 360 o «Medios marcados»); al quedar en cero sale UN aviso al dueño con el motivo, también con dos quitas a la vez.
//   2. Comentarios: solo voto a favor y quitarlo; el voto en contra lo rechazan la acción, el servidor y la base, sin tocar nada; la 1232 quita los que había.
// Uso: node pruebas/e2e/votos-y-foto.cjs. Al revés (textos): alrevesVotosFoto.
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v) => db.query(s, v), q1 = async (s, v) => (await db.query(s, v)).rows[0];
// Como la app: cada conexión entra con su rol (sin ser dueña de la base).
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
const dueno = (s) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: s }).toString().trim();
let bien = 0, mal = 0; const ok = (c, m) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
process.on('beforeExit', () => { console.error('✗ votos-y-foto no terminó'); process.exit(1); });
const falla = async (f, re) => { try { await f(); return false; } catch (e) { return re.test(String(e.message)); } };
const S = { staff: null, yo: null }, avisos = [], nada = async () => undefined;
const AVISOS = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : async (...a) => { avisos.push([String(k), ...a]); return true; }) });
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, reason) values ('staff', $1, $2, $3, $4, $5, $6)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.reason ?? null]);
const BASE = { 'apps/web/lib/db.ts': D, 'apps/web/lib/admin.ts': { staff: async () => S.staff, auditar, requerir: async () => S.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/avisos.ts': AVISOS, 'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, usuarioActual: async () => S.yo, yo: async () => S.yo },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };
const equipo = (id) => ({ id, role: 'admin', roleName: 'Admin', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['medios'], puede: () => true });
const sinFotos = (negocio) => avisos.filter((a) => a[0] === 'avisarNegocio' && a[1] === negocio && a[2] === 'biz_sin_fotos');

(async () => {
  const T = telefonosLibres('570555', 4), gente = [];
  for (const n of ['Equipo', 'Vecina', 'Autor', 'Otro']) gente.push((await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, $3, 'hzl', 'es', true) returning id::text`, [`+1${T.shift()}`, n, `Foto ${RUN}`])).id);
  const [E, V, A, O] = gente;
  ok((await q1(`select session_user u`)).u === 'tolatino_app', 'la prueba entra a la base con el rol de la app');
  const AN = cargarApp('apps/web/app/admin/acciones-negocios.ts', BASE), AC = cargarApp('apps/web/app/admin/acciones-colas.ts', BASE);
  const negocio = async (n, fotos) => { const id = `foto-${RUN}-${n}`; await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin)
      select $1, 'hzl', category_id, $2, address, geo, 'active', origin from businesses where city_id = 'hzl' and status = 'active' and address is not null limit 1`, [id, `Foto ${n} ${RUN}`]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'free') on conflict (business_id) do nothing`, [id]);
    const ids = []; for (let i = 0; i < fotos; i++) ids.push((await q1(`insert into media (owner_kind, owner_id, url, sort) values ('business', $1, $2, $3) returning id::text`, [id, `https://images.pexels.com/photos/${i + 1}/x.jpg`, i])).id);
    return { id, fotos: ids }; };
  const visibles = async (id) => +(await q1(`select count(*) n from media where owner_kind = 'business' and owner_id = $1 and status = 'visible'`, [id])).n;
  const caso = async (n, i) => { await q(`insert into photo_reports (media_id, reporter_user_id, reason) values ($1, $2, 'inapropiado')`, [n.fotos[i], V]);
    return (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('medios', 'media', $1, $2, 'hzl') returning id::text`, [n.fotos[i], n.id])).id; };
  S.staff = equipo(E);

  console.log('1 · la única foto');
  const U = await negocio('unica', 1);
  const r1 = await AN.foto(U.id, U.fotos[0], true, 'Muestra datos personales.');
  ok(r1.ok && await visibles(U.id) === 0, `la ficha 360 quita la única foto (${r1.mensaje})`);
  const a1 = sinFotos(U.id);
  ok(a1.length === 1 && a1[0][3].motivo === 'Muestra datos personales' && a1[0][4].href === `/panel/${U.id}/pagina/fotos`, `un aviso al dueño, con el motivo y el enlace a sus fotos (${a1.length})`);
  ok(+(await q1(`select photo_count n from business_stats_cache where business_id = $1`, [U.id])).n === 0, 'la cuenta de fotos queda en cero');
  ok(!(await AN.foto(U.id, U.fotos[0], true, 'otra vez')).ok && sinFotos(U.id).length === 1, 'quitar la ya quitada no avisa otra vez');
  const P = await negocio('quedan', 2);
  ok((await AN.foto(P.id, P.fotos[0], true, 'No es de este negocio')).ok && sinFotos(P.id).length === 0, 'si queda otra foto, no hay aviso');
  const M = await negocio('medios', 1), cm = await caso(M, 0);
  const r2 = await AC.decidirMedios(cm, 'quitar', 'Contenido inapropiado');
  ok(r2.ok && await visibles(M.id) === 0 && sinFotos(M.id).length === 1, `«Medios marcados» quita la única y avisa una vez (${r2.mensaje})`);
  for (let i = 0; i < 4; i++) {
    const X = await negocio(`a-la-vez-${i}`, 2), c = await caso(X, 1);
    const [x, y] = await Promise.all([AN.foto(X.id, X.fotos[0], true, 'Es publicidad'), AC.decidirMedios(c, 'quitar', 'Es publicidad')]);
    ok(x.ok && y.ok && await visibles(X.id) === 0 && sinFotos(X.id).length === 1, `dos quitas a la vez = un solo aviso (vuelta ${i + 1}: ${sinFotos(X.id).length})`);
  }
  const Y = await negocio('misma', 1), cy = await caso(Y, 0);
  await Promise.all([AN.foto(Y.id, Y.fotos[0], true, 'Es publicidad'), AC.decidirMedios(cy, 'quitar', 'Es publicidad')]);
  ok(await visibles(Y.id) === 0 && sinFotos(Y.id).length === 1, `la misma foto por los dos lados a la vez = un solo aviso (${sinFotos(Y.id).length})`);
  const t = await q1(`select title, body, app from notif_templates where key = 'biz_sin_fotos'`);
  ok(t && t.app === 'negocio' && t.body.es.includes('{motivo}') && t.body.en.includes('{negocio}'), 'la plantilla del aviso existe en ES y EN');

  console.log('2 · comentarios: solo a favor');
  const post = (await q1(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body, lang) values ('hzl', 'user', $1, 'pregunta', 'otro', $2, 'es') returning id::text`, [A, `Pregunta ${RUN}`])).id;
  const cmt = (await q1(`insert into com_comments (post_id, author_user_id, body, lang) values ($1, $2, $3, 'es') returning id::text`, [post, A, `Respuesta ${RUN}`])).id;
  const cifras = async () => { const x = await q1(`select up_n, down_n, score, (select count(*) from com_votes where target_kind = 'comment' and target_id = $1)::int votos from com_comments where id = $1`, [cmt]); return `${x.up_n}/${x.down_n}/${x.score}/${x.votos}`; };
  const llamadas = [];
  const sinUsar = Object.fromEntries(['topes', 'vecinos', 'mensajes-vecinos', 'moderacion', 'puntos', 'tabla', 'cupones', 'monedas'].map((m) => [`apps/web/lib/${m}.ts`, {}]));
  const AX = cargarApp('apps/web/app/(app)/comunidad/acciones.ts', { ...BASE, ...sinUsar, 'apps/web/lib/comunidad.ts': { enComunidad: async () => ({ ok: true }) }, 'apps/web/lib/ubicacion.ts': { ubicacion: async () => ({ c: { id: 'hzl' } }) },
    'apps/web/lib/comunidad-hilo.ts': { votar: async (...a) => { llamadas.push(a); return { ok: true }; } } });
  S.yo = { id: V };
  for (const v of [-1, 0, 2, '1', null, undefined]) ok((await AX.comVotarCm(cmt, v)).ok === false, `la acción rechaza el voto ${String(v)}`);
  ok(llamadas.length === 0, 'lo rechazado no llega al servidor de la Comunidad');
  ok((await AX.comVotarCm(cmt, 1)).ok && llamadas.length === 1 && llamadas[0][1] === 'comment' && llamadas[0][3] === 1, 'a favor sí');
  const H = cargarApp('apps/web/lib/comunidad-hilo.ts', BASE);
  const a = await H.votar(V, 'comment', cmt, 1, null, 'hzl');
  ok(a.ok && a.miVoto === 1 && await cifras() === '1/0/1/1', `«Me gusta» cuenta (${await cifras()})`);
  ok((await H.votar(V, 'comment', cmt, -1, null, 'hzl')).ok === false && await cifras() === '1/0/1/1', 'el servidor rechaza el voto en contra sin tocar el que había');
  const b = await H.votar(V, 'comment', cmt, 1, null, 'hzl');
  ok(b.ok && b.miVoto === 0 && await cifras() === '0/0/0/0', 'el mismo toque lo quita');
  ok(await falla(() => q(`select com_votar('comment', $1::bigint, $2, -1::smallint, null)`, [cmt, V]), /com_votes_comentario_a_favor/) && await cifras() === '0/0/0/0', 'la base rechaza el voto en contra');
  ok((await H.votar(V, 'post', post, -1, null, 'hzl')).ok && +(await q1(`select down_n from com_posts where id = $1`, [post])).down_n === 1, 'en la publicación el voto en contra sigue');
  // Los que había antes de la 1232: se siembran sin la regla y se vuelve a pasar la migración.
  dueno(`alter table com_votes drop constraint com_votes_comentario_a_favor; insert into com_votes (target_kind, target_id, user_id, v) values ('comment', ${cmt}, '${V}', -1), ('comment', ${cmt}, '${O}', 1);`);
  ok(await cifras() === '1/1/0/2', 'antes: un voto en contra contando');
  dueno(fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/migrations/1232_comentarios_solo_a_favor.sql'), 'utf8'));
  ok(await cifras() === '1/0/1/1' && +(await q1(`select down_n from com_posts where id = $1`, [post])).down_n === 1, `la 1232 los quita y recalcula; los de publicaciones quedan (${await cifras()})`);
  const c = await H.votar(V, 'comment', cmt, 1, null, 'hzl');
  ok(c.ok && c.miVoto === 1 && await cifras() === '2/0/2/2', 'quien tenía uno en contra puede dar su «Me gusta» y cuenta');
  console.log(`\n${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗ se cayó:', e.stack); process.exit(1); });
