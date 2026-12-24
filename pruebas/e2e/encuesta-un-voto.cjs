// 24 dic (docs/diseno/plan/carril-confianza.md §5) · En una encuesta cuenta un voto por aparato: la de la Comunidad y la de las Novedades de un negocio, con las funciones REALES del servidor
// (cargarApp) y el rol de la app en la base. Sin navegador ni servidor. Crea sus propios datos.
//   1. Dos cuentas con una sesión del mismo aparato, o la de la petición: la segunda no vota y se le dice, sin decir quién ni qué.   2. Ve los resultados como quien ya votó.
//   3. Dos a la vez: cuenta uno.   4. Otros aparatos siguen votando; los votos de antes no se tocan.   5. No se guarda nada nuevo.
// Uso: node pruebas/e2e/encuesta-un-voto.cjs. Guardián: unVotoPorAparato.
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const { randomUUID, randomBytes } = require('crypto');
const RUN = randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v) => db.query(s, v), q1 = async (s, v) => (await db.query(s, v)).rows[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
let bien = 0, mal = 0; const ok = (c, m, d) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}${c || d === undefined ? '' : ' → ' + JSON.stringify(d)}`); };
process.on('beforeExit', () => { console.error('✗ encuesta-un-voto no terminó'); process.exit(1); });
const nada = async () => undefined, ST = { 'apps/web/lib/db.ts': D, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
  'apps/web/lib/avisos.ts': { avisar: nada, avisarMuchos: nada, avisarNegocio: nada, avisarTelefono: nada }, 'apps/web/lib/cuenta.ts': { dispositivo: async () => null, mismoOrigen: async () => true, usuarioActual: async () => null, yo: async () => null } };
const MSG = /^Ya se votó desde este teléfono\. En una encuesta cuenta un voto por aparato\.$/;

(async () => {
  const T = telefonosLibres('570555', 7), U = [];
  for (const [i, t] of T.entries()) U.push((await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Voto', $2, 'hzl', 'es', true) returning id::text`, [`+1${t}`, `${RUN}${i}`])).id);
  const [AUTOR, A, B, C, E, F, G] = U, tel = randomUUID(), otro = randomUUID();
  const entra = (u, dev) => q(`insert into sessions (user_id, token_hash, device, expires_at) values ($1, $2, $3, now() + interval '1 day')`, [u, randomBytes(32).toString('hex'), dev]);
  await entra(A, tel); await entra(B, tel); await entra(C, otro); await entra(E, null); await entra(F, tel); await entra(G, tel);
  const sesiones = async () => (await q1(`select count(*)::int n from sessions where user_id = any($1::uuid[])`, [U])).n, antes = await sesiones();
  const H = cargarApp('apps/web/lib/comunidad-hilo.ts', ST), CO = cargarApp('apps/web/lib/comunidad.ts', ST), N = cargarApp('apps/web/lib/novedades.ts', ST);
  const enc = async (n) => (await q1(`insert into com_posts (city_id, author_kind, author_user_id, kind, body, poll_options, poll_ends_at) values ('hzl', 'user', $1, 'encuesta', $2, array['Sí','No'], now() + interval '1 day') returning id::text`, [AUTOR, `¿Encuesta ${n} ${RUN}?`])).id;
  const NEG = (await q1(`select b.id from businesses b join business_stats_cache s on s.business_id = b.id where b.status = 'active' and s.plan = 'pro' and 'nov' = any(b.modules_on) and not (b.modules_off ? 'nov') order by b.id limit 1`)).id;
  const nov = async (n) => (await q1(`insert into business_posts (business_id, city_id, kind, title, body, link_kind, poll, status, publish_at) select id, city_id, 'encuesta', $2, '', 'none', array['Sí','No'], 'live', now() from businesses where id = $1 returning id::text`, [NEG, `Encuesta ${n} ${RUN}`])).id;
  const LADOS = [
    { n: 'Comunidad', t: 'com_poll_votes', nueva: enc, vota: (u, p, o, dev = null) => H.votarEncuesta(u, p, o, dev, 'hzl'), lee: async (u, p) => { const e = (await CO.publicacion(p, u)).pub.encuesta; return { ap: e.aparato, mio: e.mio, ver: e.ver, total: e.total, suma: e.opts.reduce((a, o) => a + o.n, 0) }; } },
    { n: 'Novedades', t: 'post_poll_votes', nueva: nov, vota: (u, p, o, dev = null) => N.votarEncuesta(u, p, o, dev), lee: async (u, p) => { const e = (await N.novedadesFicha(NEG, u)).posts.find((x) => x.id === p).poll; return { ap: e.aparato, mio: e.mine, ver: e.mine != null, suma: e.opts.reduce((a, o) => a + o.n, 0), total: e.total }; } }];
  for (const S of LADOS) {
    console.log(S.n);
    const cuantos = async (p) => (await q1(`select count(*)::int n from ${S.t} where post_id = $1::bigint`, [p])).n;
    const p = await S.nueva('uno'); let x = await S.lee(B, p); ok(!x.ap && x.mio === null, 'antes de que nadie vote, puede votar', x);
    let r = await S.vota(A, p, 0); ok(r.ok && await cuantos(p) === 1, 'la primera cuenta del aparato vota', r);
    r = await S.vota(B, p, 1); ok(!r.ok && MSG.test(r.msg.es) && /one vote per device/.test(r.msg.en) && await cuantos(p) === 1, 'la segunda no, y se le dice en ES y EN', r);
    ok(!JSON.stringify(r).includes(A) && !JSON.stringify(r).includes('Voto'), 'sin decir quién votó');
    x = await S.lee(B, p); ok(x.ap && !x.ver && x.mio === null && x.suma === 0, 'y no recibe los conteos: con un solo voto dirían qué votó la otra cuenta', x);
    r = await S.vota(A, p, 1); ok(!r.ok && /^Ya votaste/.test(r.msg.es), 'quien votó oye que ya votó: su voto no se cambia', r); x = await S.lee(A, p); ok(!x.ap && x.mio === 0, 'y lee el suyo', x);
    r = await S.vota(E, p, 1, tel); ok(!r.ok && MSG.test(r.msg.es), 'una cuenta sin sesión de ese aparato, si la petición viene de él, tampoco', r);
    r = await S.vota(C, p, 1, otro); ok(r.ok && await cuantos(p) === 2, 'desde otro aparato sí', r);
    r = await S.vota(E, p, 1); ok(r.ok && await cuantos(p) === 3, 'sin aparato conocido, sí: no se adivina', r);
    for (let i = 0; i < 5; i++) { const z = await S.nueva(`carrera${i}`), R = await Promise.all([A, B, F, G].map((u, j) => S.vota(u, z, j % 2))); ok(R.filter((y) => y.ok).length === 1 && await cuantos(z) === 1, `cuatro cuentas del aparato a la vez: cuenta un voto (vuelta ${i + 1})`, R); }
    // Dos votos guardados antes de esta regla: se quedan, y cada quien lee el suyo.
    const v = await S.nueva('vieja'); await q(`insert into ${S.t} (post_id, user_id, opt) values ($1::bigint, $2, 0), ($1::bigint, $3, 1)`, [v, A, B]);
    r = await S.vota(B, v, 0); x = await S.lee(B, v); ok(await cuantos(v) === 2 && !r.ok && /^Ya votaste/.test(r.msg.es) && x.mio === 1 && !x.ap, 'los votos de antes se quedan y quien votó oye que ya votó', [r, x]);
  }
  ok(await sesiones() === antes, 'votar no guarda ninguna sesión ni aparato nuevo');
  await q(`update business_posts set status = 'stopped' where title like $1`, [`Encuesta % ${RUN}`]); await q(`update com_posts set status = 'deleted', deleted_at = now() where author_user_id = $1`, [AUTOR]);
  await db.end(); console.log(`\n${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗ se cayó:', e.stack); process.exit(1); });
