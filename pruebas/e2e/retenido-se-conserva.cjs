// Seguridad · S-47 · Lo retenido por protección de menores se conserva aparte y lo ve solo un Admin. Todo con fotos NEUTRAS (un color liso generado aquí)
// marcadas con ese motivo; el código de la app es el real (pruebas/lib/ts-servidor.cjs › cargarApp), contra la base, el almacén y las rutas de la corrida.
//   1 · Entra sola: la subida rechazada deja su retención, su copia aparte y los datos cifrados; quien la subió lee el texto de cualquier foto rechazada.
//   2 · Las rutas: el 404 de siempre para quien la subió, soporte, lectura y, por las rutas de siempre, el Admin; la suya, solo el Admin y con auditoría.
//   3 · Nadie más lee la tabla (persona, negocio, equipo que no es Admin), ni confirma ni levanta; no se borra; no vuelve a visible.
//   4 · La misma foto otra vez, desde otra cuenta: rechazada y con su propia retención, en el mismo caso.
//   5 · Apelar: la respuesta de una foto que ya no admite revisión. Una apelación abierta pasa al caso del Admin.
//   6 · El almacén: borrar o escribir por la vía general no toca la copia; el barrido de huérfanas no la recorre.
//   7 · A mano: desde Colas, con otra foto que comparte el archivo; lo público sale.
//   8 · La purga de la cuenta: la corrida termina, su copia y los datos siguen; sin copia, espera al barrido; una cuenta fusionada, igual.
//   9 · Confirmar y levantar: solo un Admin; al levantar sale la copia, se vacían los datos y ese contenido no vuelve a retenerse solo.
// Uso: node pruebas/e2e/retenido-se-conserva.cjs. Guardián retenidoSeConserva; al revés: alrevesRetenido.
const ENT = require('../lib/entorno.cjs');
require('../lib/base-rota.cjs').devolver();
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { declarar } = require('../lib/acceso-firmado.cjs');
const { entrarComo, telLibre, equipo, delAlmacen } = require('../lib/negocio-nuevo.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto'), path = require('path');
const sharp = require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.MEDIOS_S3_URL = process.env.MEDIOS_S3_URL || `http://127.0.0.1:${process.env.PRUEBAS_S3_PUERTO || 3900}`;
for (const k of ['DB_ACCESO_LLAVE', 'DATOS_SECRET', 'AUTH_SECRET']) if (!process.env[k]) { try { const v = ENT.sec(k); if (v) process.env[k] = v; } catch { /* el lector real lo dice */ } }

let n = 0, fallas = 0;
const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const lanza = async (f) => { try { await f(); return ''; } catch (e) { return String(e.message || e); } };
const D = cargar('apps/web/lib/db.ts');
const q = async (s, v = []) => (await D.db().query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const SESION = { staff: null }, AVISOS = [];
const STUBS = {
  'apps/web/lib/db.ts': D,
  'apps/web/lib/admin.ts': { staff: async () => SESION.staff, requerir: async () => SESION.staff, auditar: (c, a) => c.query(`select audit_log($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)`,
    [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]) },
  'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => async (...a) => { if (k === 'avisar') AVISOS.push(a); return undefined; } }),
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const app = (f) => cargarApp(f, STUBS);
const MED = cargar('apps/web/lib/medios.ts');
const FR = app('apps/web/lib/fotos-revision.ts'), RL = app('apps/web/lib/retencion-legal.ts'), AP = app('apps/web/lib/apelaciones.ts'), PG = app('apps/web/lib/datos/purgar.ts'), AC = app('apps/web/app/admin/acciones-colas.ts'), CO = app('apps/web/lib/admin-colas.ts');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const lisa = () => { const [r, g, b] = crypto.randomBytes(3); const w = 300 + crypto.randomInt(200), h = 200 + crypto.randomInt(200); return sharp({ create: { width: w, height: h, channels: 3, background: { r, g, b } } }).jpeg({ quality: 90 }).toBuffer(); };
const hay = async (k) => { try { return await MED.leerObjeto(k); } catch (e) { if (/404/.test(String(e.message))) return null; throw e; } };
const viva = (media) => q1(`select id::text, estado, origen, copiada_at is not null as copiada, copia_sha256, datos_cifrados is not null as datos, quien_subio::text as quien, sha256 from retencion_legal where media_id = $1 order by puesta_at desc limit 1`, [media]);
const casosDe = async (s) => (await q(`select q.id::text, q.status from queue_items q join retencion_legal r on r.id::text = q.subject_id where q.subject_kind = 'retencion_legal' and r.sha256 = $1`, [s]));
/* La subida que el modelo rechazó: el veredicto lo pone la prueba; lo demás es el código de la app. */
const rechazada = async (uid, datos, motivo = 'menores') => {
  const id = crypto.randomUUID();
  await FR.guardarNoPublicada({ r: { id, d: { estado: 'rechazada', capa: 'c2', motivo }, c2: null, modeloC1: null }, datos, ancho: 300, alto: 200, sha: sha(datos), userId: uid, sinC2: false });
  return id;
};
const publicada = async (uid, datos, url = null) => {
  const id = crypto.randomUUID(), u = url ?? `/medios/n/${id}.jpg`;
  if (!url) await MED.guardarObjeto(`n/${id}.jpg`, datos, 'image/jpeg');
  await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256) values ($1, 'user', $2::text, $3, 300, 200, $2::uuid, 'visible', $4, $5)`, [id, uid, u, datos.length, sha(datos)]);
  return id;
};
const cuenta = async (nombre) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test, created_at) values ($1, now(), $2, 'Neutra', 'hzl', 'es', true, now() - interval '30 days') returning id::text`, [`+1${telLibre()}`, nombre])).id;
/* Como el rol de la app, con quién pide declarado y firmado; todo se deshace. */
const como = async (texto, s, v = []) => {
  const c = await D.db().connect();
  try { await c.query('begin'); await c.query('set local role tolatino_app'); await declarar(c, texto); return (await c.query(s, v)).rows; } finally { await c.query('rollback').catch(() => {}); c.release(); }
};
const staffDe = (id, role) => ({ id, role, roleName: role, cities: [], ciudadesRol: [], ciudadVista: null, colas: ['medios', 'apel'], puede: () => true });

(async () => {
  const b = await chromium.launch();
  try {
    equipo('5705550188', '5705550693', '5705550694');
    const uid = async (t) => (await q1(`select id::text from users where phone = $1`, [`+1${t}`])).id;
    const ADM = await uid('5705550188'), LEC = await uid('5705550693'), SOP = await uid('5705550694');
    const sesion = async (tel, o) => { const ctx = await b.newContext(); const p = await ctx.newPage(); await entrarComo(p, tel, o); return (ruta) => ctx.request.get(ENT.B + ruta); };
    const TA = telLibre(), pideA = await sesion(TA, { nombre: 'Yolotzin', apellido: 'Neutra' }), A = await uid(TA);
    await q(`update users set email = coalesce(email, $2) where id = $1`, [A, `neutra-${crypto.randomBytes(4).toString('hex')}@example.com`]);

    console.log('1 · Entra sola');
    const f1 = await lisa(), m1 = await rechazada(A, f1), r1 = await viva(m1);
    ok(r1 && r1.estado === 'sin_confirmar' && r1.origen === 'modelo' && r1.quien === A, 'la retención, sin confirmar, con quien la subió');
    const copia1 = r1 && await hay(`privado/legal/${r1.id}.jpg`);
    ok(r1?.copiada && r1.copia_sha256 === sha(f1) && !!copia1 && copia1.equals(f1), 'su copia aparte es igual a la subida');
    ok(r1?.datos && !(await q1(`select position(convert_to($2, 'UTF8') in datos_cifrados) > 0 as v from retencion_legal where id = $1`, [r1.id, TA])).v, 'los datos de la cuenta, cifrados');
    const g1 = await rechazada(A, await lisa(), 'desnudez'), fila = (id) => q1(`select status, removed_reason, rev_motivo, removed_note from media where id = $1`, [id]);
    const x1 = await fila(m1);
    ok(x1.status === 'removed' && x1.rev_motivo === 'reglas' && !/menor/i.test(x1.removed_note), 'la fila que lee quien la subió no dice el motivo');
    ok(!(await viva(g1)), 'otra rechazada por otro motivo no se retiene');
    const av = AVISOS.find((a) => a[1] === 'foto_rechazada' && a[3]?.ref?.[1] === m1);
    ok(av && !/menor|minor/i.test(JSON.stringify(av)), 'el aviso es el de cualquier foto rechazada');
    ok((await casosDe(sha(f1))).filter((x) => x.status === 'open').length === 1, 'un caso abierto para el Admin');

    console.log('2 · Las rutas');
    const pideAdm = await sesion('5705550188'), pideLec = await sesion('5705550693'), pideSop = await sesion('5705550694');
    const PEDIR = { 'quien la subió': pideA, 'lectura': pideLec, 'soporte': pideSop, 'Admin': pideAdm };
    ok((await pideA(`/api/medios/revision/${g1}`)).status() === 200, 'quien subió otra rechazada sí la ve (la ruta sirve)');
    for (const [k, pide] of Object.entries(PEDIR)) for (const ruta of ['medios/revision', 'medios/privada', 'mensajes/foto', 'ayuda/foto', 'entrega/foto']) {
      const r = await pide(`/api/${ruta}/${m1}`); ok(r.status() === 404 && (await r.body()).length < 200, `${ruta}: 404 para ${k}`);
    }
    for (const k of ['quien la subió', 'lectura', 'soporte']) ok((await PEDIR[k](`/api/medios/legal/${r1.id}`)).status() === 404, `la suya: 404 para ${k}`);
    const auds = async () => (await q1(`select count(*)::int as n from audit_entries where action = 'fotos.caso.ver' and target_id = $1`, [r1.id])).n, a0 = await auds();
    const rl = await pideAdm(`/api/medios/legal/${r1.id}`);
    ok(rl.status() === 200 && /no-store/.test(rl.headers()['cache-control'] ?? '') && sha(await rl.body()) === sha(f1), 'la suya: el Admin la abre, sin guardarse');
    ok(await auds() === a0 + 1, 'y queda en la auditoría');
    ok((await delAlmacen(`/n/${m1}.jpg`)).s === 404, 'nada en lo público');

    console.log('3 · Nadie más');
    for (const [k, t] of [['quien la subió', `usuario:${A}`], ['lectura', `equipo:${LEC}`], ['soporte', `equipo:${SOP}`], ['nadie declarado', '']]) {
      let R = null; try { R = await como(t, `select id from retencion_legal where id = $1`, [r1.id]); } catch { R = []; }
      ok(R.length === 0, `la tabla: ninguna fila para ${k}`);
    }
    ok((await como(`equipo:${ADM}`, `select id from retencion_legal where id = $1`, [r1.id])).length === 1 && (await como('sistema:prueba', `select id from retencion_legal where id = $1`, [r1.id])).length === 1, 'un Admin y el sistema sí');
    ok((await como(`usuario:${A}`, `select retencion_viva($1) as v`, [m1]))[0].v === true, 'los demás contextos saben solo que está retenida');
    ok(!!(await lanza(() => como(`equipo:${SOP}`, `select * from retencion_confirmar($1, $2)`, [r1.id, SOP]))) && !!(await lanza(() => como(`equipo:${SOP}`, `select * from retencion_levantar($1, $2, 'x')`, [r1.id, SOP]))) && !!(await lanza(() => como(`equipo:${SOP}`, `select * from retencion_levantar($1, $2, 'x')`, [r1.id, ADM]))), 'soporte no confirma ni levanta, tampoco a nombre del Admin');
    ok(/nada se borra/.test(await lanza(() => q(`delete from retencion_legal where id = $1`, [r1.id]))), 'la fila no se borra');
    ok(/retenida/.test(await lanza(() => q(`update media set status = 'visible', removed_reason = null, removed_note = null, removed_at = null where id = $1`, [m1]))), 'no vuelve a visible');
    ok((await D.tx((c) => FR.decidirFotoPorPersona(c, m1, ADM, 'lifted', 'x'))) === false, 'la vía de las apelaciones no la publica');
    SESION.staff = staffDe(SOP, 'soporte');
    const q0 = (await casosDe(sha(f1)))[0].id;
    ok((await CO.caso(SESION.staff, q0)) === null, 'soporte no abre el caso');
    ok((await AC.decidirRetencion(q0, 'levantar', 'Una prueba', 'bien')).ok === false, 'ni lo decide');
    SESION.staff = staffDe(ADM, 'admin');
    ok((await CO.caso(SESION.staff, q0))?.legal?.id === r1.id, 'el Admin sí lo abre');

    console.log('4 · El mismo contenido, otra cuenta');
    const B2 = await cuenta('Belinda');
    const mem = await FR.memoria(sha(f1), B2);
    ok(mem?.estado === 'rechazada', 'se rechaza sin preguntar a ningún modelo');
    const m2 = await rechazada(B2, f1), r2 = await viva(m2);
    ok(r2 && r2.id !== r1.id && r2.quien === B2 && r2.copiada, 'su propia retención, con quien la subió');
    ok((await casosDe(sha(f1))).filter((x) => x.status === 'open').length === 1, 'en el mismo caso');

    console.log('5 · Apelar');
    const ap = await AP.apelar(A, 'media', m1, 'Es una prueba con un color liso, nada más.');
    await q(`update media set rev_at = now() - interval '400 days', removed_at = now() - interval '400 days' where id = $1`, [g1]);
    const vieja = await AP.apelar(A, 'media', g1, 'Es una prueba con un color liso, nada más.');
    ok(ap.ok === false && vieja.ok === false && ap.msg.es === vieja.msg.es && ap.msg.en === vieja.msg.en, 'la misma respuesta que una foto que ya no admite revisión');
    const av1 = await AP.avisoDe(A, 'media', m1);
    ok(!av1 || (av1.puedeApelar === false && !/menor|legal/i.test(JSON.stringify(av1))), 'la pantalla no ofrece apelar ni dice que hay un caso');
    const f5 = await lisa(), m5 = await rechazada(A, f5, 'desnudez');
    ok((await AP.apelar(A, 'media', m5, 'Es una prueba con un color liso, nada más.')).ok === true, 'una rechazada normal sí se apela');
    const q5 = (await q1(`select q.id::text as id from queue_items q join appeals a on a.id::text = q.subject_id where q.queue = 'apel' and a.target_id = $1 and q.status = 'open'`, [m5]))?.id;
    const h5 = await AC.retenerPorMenores(q5, 'Una prueba con foto neutra'), r5 = await viva(m5);
    ok(h5.ok === true && r5?.origen === 'equipo' && r5.copiada, 'desde Apelaciones: retenida por una persona');
    ok((await q1(`select status from queue_items where id = $1::bigint`, [q5])).status === 'decided' && (await casosDe(sha(f5))).some((x) => x.status === 'open'), 'su caso pasa al del Admin');

    console.log('6 · El almacén');
    ok((await MED.borrarObjeto(`privado/legal/${r1.id}.jpg`)) === 'retenida' && !!(await hay(`privado/legal/${r1.id}.jpg`)), 'borrar por la vía general no la toca');
    ok(!!(await lanza(() => MED.guardarObjeto(`privado/legal/${r1.id}.jpg`, f5, 'image/jpeg'))) && (await hay(`privado/legal/${r1.id}.jpg`)).equals(f1), 'escribir, tampoco');

    console.log('7 · A mano, con otra que comparte el archivo');
    const f7 = await lisa(), m7 = await publicada(A, f7), m7b = await publicada(B2, f7, `/medios/n/${m7}.jpg`), m7c = await publicada(B2, f7);
    await q(`insert into photo_reviews (media_id, sha256, uploader_id, city_id, capa, decision) values ($1, $3, $2, 'hzl', 'c1', 'publicar')`, [m7c, B2, sha(f7)]);
    const q7 = (await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ('medios', 'media', $1, 'hzl') returning id::text`, [m7])).id;
    const h7 = await AC.retenerPorMenores(q7, 'Una prueba con foto neutra');
    ok(h7.ok === true, `retenida desde Medios${h7.ok ? '' : ': ' + h7.mensaje}`);
    for (const [k, m, u] of [['la reportada', m7, A], ['la que comparte su archivo', m7b, B2], ['la del mismo contenido', m7c, B2]]) { const r = await viva(m); ok((await fila(m)).status === 'removed' && r?.quien === u && r.copiada, `${k}: quitada, retenida y con quien la subió`); }
    ok((await delAlmacen(`/n/${m7}.jpg`)).s === 404 && (await delAlmacen(`/n/${m7c}.jpg`)).s === 404, 'lo público salió');
    ok((await casosDe(sha(f7))).filter((x) => x.status === 'open').length === 1, 'un solo caso');

    console.log('8 · La purga');
    const C = await cuenta('Citlali'), f8 = await lisa(), m8 = await rechazada(C, f8), r8 = await viva(m8);
    const vencer = (id) => q(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = $1`, [id]);
    await vencer(C); const p8 = await PG.purgarCuenta(C);
    ok(p8.ok === true && p8.pendientes === 0, 'la corrida termina');
    ok((await hay(`privado/legal/${r8.id}.jpg`))?.equals(f8) && (await viva(m8)).datos, 'su copia y los datos siguen');
    ok(!(await hay(`privado/rev/${m8}.jpg`)), 'su copia de revisión sale como siempre');
    const E = await cuenta('Eréndira'), f9 = await lisa(), m9 = crypto.randomUUID();
    await MED.guardarObjeto(`privado/rev/${m9}.jpg`, f9, 'image/jpeg');
    await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, rev_at, rev_capa, rev_motivo, rev_nota, rev_llave, rev_intentos, removed_reason, removed_note, removed_at)
             values ($1, 'user', $2::text, $3, 300, 200, $2::uuid, 'removed', $4, $5, now(), 'c2', 'reglas', 'No se publicó.', $6, 0, 'revision', 'No se publicó.', now())`, [m9, E, `/medios/n/${m9}.jpg`, f9.length, sha(f9), `privado/rev/${m9}.jpg`]);
    await q(`insert into photo_reviews (media_id, sha256, uploader_id, city_id, capa, decision, motivo) values ($1, $2, $3, 'hzl', 'c2', 'rechazar', 'menores')`, [m9, sha(f9), E]);
    ok((await viva(m9)) && !(await viva(m9)).copiada, 'una retenida que todavía no tiene su copia');
    await vencer(E); const p9 = await PG.purgarCuenta(E);
    ok(!!(await hay(`privado/rev/${m9}.jpg`)) && (await viva(m9)).datos && p9.ok === false, 'la purga guarda sus datos, no toca su archivo y queda por repetir');
    for (let k = 0; k < 10 && !(await viva(m9)).copiada; k++) await RL.barrerRetenciones();
    ok((await viva(m9)).copiada && (await hay(`privado/legal/${(await viva(m9)).id}.jpg`))?.equals(f9), 'el barrido hace su copia');
    const p9b = await PG.purgarCuenta(E);
    ok(p9b.ok === true && !(await hay(`privado/rev/${m9}.jpg`)), 'y la purga termina');
    const V = await cuenta('Valeria'), W = await cuenta('Ximena'), fw = await lisa(), mw = await rechazada(W, fw);
    await q(`update users set merged_into = $2 where id = $1`, [W, V]).catch((e) => { throw new Error('fusionar: ' + e.message); });
    await vencer(V); const pv = await PG.purgarCuenta(V);
    ok(pv.ok === true && (await viva(mw)).quien === W && !!(await hay(`privado/legal/${(await viva(mw)).id}.jpg`)), 'una cuenta fusionada: la copia sigue, con quien la subió');

    console.log('9 · Confirmar y levantar');
    const q7L = (await casosDe(sha(f7))).find((x) => x.status === 'open').id;
    const k7 = await AC.decidirRetencion(q7L, 'confirmar', 'Una prueba con foto neutra');
    ok(k7.ok && (await viva(m7)).estado === 'confirmada' && (await viva(m7b)).estado === 'confirmada' && (await viva(m7c)).estado === 'confirmada', 'confirmar vale para todas las de ese contenido');
    ok((await q1(`select status from queue_items where id = $1::bigint`, [q7L])).status === 'decided', 'el caso se cierra');
    const l1 = await AC.decidirRetencion(q0, 'levantar', 'Fue un error del modelo', 'bien');
    ok(l1.ok === true, `levantar${l1.ok ? '' : ': ' + l1.mensaje}`);
    const v1 = await viva(m1), v2 = await viva(m2);
    ok(v1.estado === 'levantada' && v2.estado === 'levantada' && !v1.datos && !v2.datos, 'levantadas las de ese contenido, sin sus datos');
    ok(!(await hay(`privado/legal/${v1.id}.jpg`)) && !(await hay(`privado/legal/${v2.id}.jpg`)), 'sus copias aparte salieron');
    ok((await fila(m1)).status === 'visible' && !!(await hay(`n/${m1}.jpg`)), 'está bien: se publica');
    ok((await pideAdm(`/api/medios/legal/${v1.id}`)).status() === 404, 'su ruta ya no la da');
    ok((await FR.memoria(sha(f1), B2))?.estado === 'aprobada', 'ese contenido entra directo');
    const m10 = await rechazada(A, f1);
    ok((await viva(m10)) === undefined, 'un modelo no lo vuelve a retener solo');
    ok((await q1(`select count(*)::int as n from audit_entries where action in ('fotos.caso.confirmar', 'fotos.caso.levantar') and at > now() - interval '1 hour'`)).n >= 2, 'las dos decisiones quedan en la auditoría');
  } catch (e) { fallas++; console.log('  ✗ se detuvo:', e.stack || e); } finally { await b.close(); await D.db().end().catch(() => {}); }
  console.log(fallas ? `\n✗ ${fallas} de ${n}` : `\nOK (${n} comprobaciones)`);
  process.exit(fallas ? 1 : 0);
})();
