// Seguridad · S-47 · Lo retenido por protección de menores se conserva aparte y lo ve solo un Admin. Todo con fotos NEUTRAS (un color liso generado aquí)
// marcadas con ese motivo; el código de la app es el real (pruebas/lib/ts-servidor.cjs › cargarApp), contra la base, el almacén y las rutas de la corrida.
//   1 · Entra sola: la subida rechazada deja su retención, su copia aparte y los datos cifrados; quien la subió lee el texto de cualquier foto rechazada.
//   2 · Las rutas: el 404 de siempre para quien la subió, soporte, lectura y, por las rutas de siempre, el Admin; la suya, solo el Admin y con auditoría.
//   3 · Nadie más lee la tabla (persona, negocio, equipo que no es Admin), ni confirma ni levanta; no se borra; no vuelve a visible.
//   4 · La misma foto otra vez, desde otra cuenta: rechazada y con su propia retención, en el mismo caso.
//   5 · Apelar: se recibe como cualquier otra y espera el caso del Admin, sin salir en la cola general; una ya abierta, igual.
//   6 · El almacén: borrar o escribir por la vía general no toca la copia; el barrido de huérfanas no la recorre.
//   7 · A mano: desde Colas, con otra foto que comparte el archivo; lo público sale.
//   8 · La purga de la cuenta: la corrida termina, su copia y los datos siguen; sin copia, espera al barrido; una cuenta fusionada, igual.
//   9 · Confirmar y levantar: solo un Admin; al levantar sale la copia, se vacían los datos y ese contenido no vuelve a retenerse solo.
//   7b · Las subidas privadas, por su huella. 8b · Retener y purgar a la vez, en los dos órdenes. 8c · El barrido abre cada copia.
// Uso: node pruebas/e2e/retenido-se-conserva.cjs (RETENIDO_SIN_APP=1: sin lo que va por HTTP). Guardián retenidoSeConserva; al revés: alrevesRetenido.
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
const SESION = { staff: null, yo: null }, AVISOS = [];
const STUBS = {
  'apps/web/lib/db.ts': D,
  'apps/web/lib/admin.ts': { staff: async () => SESION.staff, requerir: async () => SESION.staff, auditar: (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)`,
    [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]) },
  'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => async (...a) => { if (k === 'avisar') AVISOS.push(a); return undefined; } }),
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, yo: async () => SESION.yo },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const app = (f) => cargarApp(f, STUBS);
const MED = cargar('apps/web/lib/medios.ts');
const FR = app('apps/web/lib/fotos-revision.ts'), RL = app('apps/web/lib/retencion-legal.ts'), AP = app('apps/web/lib/apelaciones.ts'), PG = app('apps/web/lib/datos/purgar.ts'), AC = app('apps/web/app/admin/acciones-colas.ts'), CO = app('apps/web/lib/admin-colas.ts'), CI = cargar('apps/web/lib/cifrado.ts');
const RUTA = (r) => app(`apps/web/app/api/${r}/route.ts`), { NextRequest } = require(require.resolve('next/server', { paths: [path.join(ENT.RAIZ, 'apps/web')] }));
// Sin una app que lleve este código (RETENIDO_SIN_APP=1) lo que va por HTTP se omite y se dice; las rutas nuevas corren aquí mismo, con su código real.
const APP = process.env.RETENIDO_SIN_APP !== '1';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const lisa = () => { const [r, g, b] = crypto.randomBytes(3); const w = 300 + crypto.randomInt(200), h = 200 + crypto.randomInt(200); return sharp({ create: { width: w, height: h, channels: 3, background: { r, g, b } } }).jpeg({ quality: 90 }).toBuffer(); };
const hay = async (k) => { try { return await MED.leerObjeto(k); } catch (e) { if (/404/.test(String(e.message))) return null; throw e; } };
/* La copia aparte, abierta con la llave de la app; null si no está o no abre. */
const abierta = async (id) => { const b = await hay(`privado/legal/${id}.jpg`); return b && CI.descifrarAparte(b, id); };
const subir = async (r, uid, datos, extra = {}) => { SESION.yo = { id: uid }; const f = new FormData(); for (const [k, v] of Object.entries(extra)) f.append(k, v); f.append('foto', new Blob([datos], { type: 'image/jpeg' }), 'a.jpg'); const x = await RUTA(r).POST(new NextRequest(`http://local/api/${r}`, { method: 'POST', body: f })); const t = await x.text(); return { s: x.status, j: JSON.parse(t), t: JSON.stringify([x.status, [...x.headers], t]) }; };
const pausa = (ms) => new Promise((s) => setTimeout(s, ms));
/* Toma un candado, arranca lo que lo espera y lo suelta: el orden de dos cosas a la vez, siempre el mismo. */
const conCandado = async (llave, hacer) => { const c = await D.db().connect(); try { await c.query('begin'); await c.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [llave]); return await hacer(async () => { await c.query('commit'); }); } finally { await c.query('rollback').catch(() => {}); c.release(); } };
const viva = (media) => q1(`select id::text, estado, origen, copiada_at is not null as copiada, copia_sha256, datos_cifrados is not null as datos, quien_subio::text as quien, sha256 from retencion_legal where media_id = $1 order by puesta_at desc limit 1`, [media]);
const casosDe = async (s) => (await q(`select q.id::text, q.status from queue_items q join retencion_legal r on r.id::text = q.subject_id where q.subject_kind = 'retencion_legal' and r.sha256 = $1`, [s]));
/* La subida que el modelo rechazó: el veredicto lo pone la prueba; lo demás es el código de la app. */
const SIN_LUGAR = { destino: null, envio: null, orden: null, total: null };
const rechazada = async (uid, datos, motivo = 'menores', de = SIN_LUGAR) => {
  const id = crypto.randomUUID();
  await FR.guardarNoPublicada({ r: { id, d: { estado: 'rechazada', capa: 'c2', motivo }, c2: null, modeloC1: null }, datos, ancho: 300, alto: 200, sha: sha(datos), userId: uid, sinC2: false, de });
  return id;
};
const publicada = async (uid, datos, url = null) => {
  const id = crypto.randomUUID(), u = url ?? `/medios/n/${id}.jpg`;
  if (!url) await MED.guardarObjeto(`n/${id}.jpg`, datos, 'image/jpeg');
  await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256) values ($1, 'user', $2::text, $3, 300, 200, $2::uuid, 'visible', $4, $5)`, [id, uid, u, datos.length, sha(datos)]);
  return id;
};
const cuenta = async (nombre) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test, created_at) values ($1, now(), $2, 'Neutra', 'hzl', 'es', true, now() - interval '30 days') returning id::text`, [`+1${telLibre()}`, nombre])).id;
/* Como el rol de la app (la SESIÓN entera, no solo el rol: la base mira session_user), con quién pide declarado y firmado; todo se deshace. */
const como = async (texto, s, v = []) => {
  const c = await D.db().connect();
  try { await c.query('begin'); await c.query('set local session authorization tolatino_app'); await declarar(c, texto); return (await c.query(s, v)).rows; } finally { await c.query('rollback').catch(() => {}); c.release(); }
};
const staffDe = (id, role) => ({ id, role, roleName: role, cities: [], ciudadesRol: [], ciudadVista: null, colas: ['medios', 'apel'], puede: () => true });

(async () => {
  const b = APP ? await chromium.launch() : null;
  try {
    equipo('5705550188', '5705550693', '5705550694');
    const uid = async (t) => (await q1(`select id::text from users where phone = $1`, [`+1${t}`])).id;
    const ADM = await uid('5705550188'), ADM2 = await uid('5705550199'), LEC = await uid('5705550693'), SOP = await uid('5705550694');
    const sesion = async (tel, o) => { const ctx = await b.newContext(); const p = await ctx.newPage(); await entrarComo(p, tel, o); return (ruta) => ctx.request.get(ENT.B + ruta); };
    const TA0 = telLibre(), pideA = APP ? await sesion(TA0, { nombre: 'Yolotzin', apellido: 'Neutra' }) : null, A = APP ? await uid(TA0) : await cuenta('Yolotzin'), TA = (await q1(`select phone from users where id = $1`, [A])).phone.slice(-10);
    await q(`update users set email = coalesce(email, $2) where id = $1`, [A, `neutra-${crypto.randomBytes(4).toString('hex')}@example.com`]);

    console.log('1 · Entra sola');
    const f1 = await lisa(), m1 = await rechazada(A, f1), r1 = await viva(m1);
    ok(r1 && r1.estado === 'sin_confirmar' && r1.origen === 'modelo' && r1.quien === A, 'la retención, sin confirmar, con quien la subió');
    const copia1 = r1 && await hay(`privado/legal/${r1.id}.jpg`);
    ok(r1?.copiada && r1.copia_sha256 === sha(f1) && !!copia1 && copia1[0] === 1 && copia1.indexOf(f1.subarray(0, 24)) < 0 && CI.descifrarAparte(copia1, r1.id)?.equals(f1), 'su copia aparte va cifrada, con su versión, y abre igual a la subida');
    ok(CI.descifrarAparte(copia1, crypto.randomUUID()) === null && CI.descifrarAparte(Buffer.concat([Buffer.from([9]), copia1.subarray(1)]), r1.id) === null && CI.descifrarAparte(Buffer.concat([copia1.subarray(0, -1), Buffer.from([copia1.at(-1) ^ 1])]), r1.id) === null, 'con otro id, otra versión o un byte cambiado no abre');
    const dc = JSON.parse(String(CI.descifrarAparte((await q1(`select datos_cifrados as d from retencion_legal where id = $1`, [r1.id])).d, `datos:${r1.id}`)));
    ok(dc.cuenta === A && dc.telefono?.endsWith(TA), 'los datos abren con su llave');
    ok(r1?.datos && !(await q1(`select position(convert_to($2, 'UTF8') in datos_cifrados) > 0 as v from retencion_legal where id = $1`, [r1.id, TA])).v, 'los datos de la cuenta, cifrados');
    const g1 = await rechazada(A, await lisa(), 'desnudez'), fila = (id) => q1(`select status, removed_reason, rev_motivo, removed_note from media where id = $1`, [id]);
    const x1 = await fila(m1);
    ok(x1.status === 'removed' && x1.rev_motivo === 'reglas' && !/menor/i.test(x1.removed_note), 'la fila que lee quien la subió no dice el motivo');
    ok(!(await viva(g1)), 'otra rechazada por otro motivo no se retiene');
    const av = AVISOS.find((a) => a[1] === 'foto_rechazada' && a[3]?.ref?.[1] === m1);
    ok(av && !/menor|minor/i.test(JSON.stringify(av)), 'el aviso es el de cualquier foto rechazada');
    ok((await casosDe(sha(f1))).filter((x) => x.status === 'open').length === 1, 'un caso abierto para el Admin');

    console.log('2 · Las rutas');
    const LEG = async (id) => { const x = await RUTA('medios/legal/[id]').GET(new NextRequest(`http://local/api/medios/legal/${id}`), { params: Promise.resolve({ id }) }); return { s: x.status, b: Buffer.from(await x.arrayBuffer()) }; };
    for (const [k, s] of [['nadie', null], ['soporte', staffDe(SOP, 'soporte')], ['lectura', staffDe(LEC, 'lectura')]]) { SESION.staff = s; ok((await LEG(r1.id)).s === 404, `su ruta: 404 para ${k}`); }
    SESION.staff = staffDe(ADM, 'admin');
    const l0 = await LEG(r1.id);
    ok(l0.s === 200 && l0.b.equals(f1), 'su ruta: el Admin la recibe abierta y comprobada');
    const suya = await cuenta('Propia'), fs1 = await lisa(), ms1 = await rechazada(A, fs1), ms2 = await rechazada(suya, fs1);
    await q(`update users set merged_into = $2 where id = $1`, [suya, ADM]);
    ok((await LEG((await viva(ms1)).id)).s === 404 && (await LEG((await viva(ms2)).id)).s === 404, 'ni el Admin si una de las cuentas que la subieron es de su persona');
    await q(`update users set merged_into = null where id = $1`, [suya]);
    if (APP) {
      const pideAdm = await sesion('5705550188'), pideLec = await sesion('5705550693'), pideSop = await sesion('5705550694');
      const PEDIR = { 'quien la subió': pideA, 'lectura': pideLec, 'soporte': pideSop, 'Admin': pideAdm };
      const pinta = async (r) => { const x = await pideA(r); const h = { ...x.headers() }; for (const k of ['date', 'x-request-id', 'cf-ray']) delete h[k]; return JSON.stringify([x.status(), (await x.body()).toString('base64'), h]); };
      ok(await pinta(`/api/medios/revision/${g1}`) === await pinta(`/api/medios/revision/${m1}`) && (await pideA(`/api/medios/revision/${g1}`)).status() === 404, 'la dirección contesta igual para las dos rechazadas: estado, cuerpo y cabeceras');
      const ver = async (id) => (await (await pideA(`/cuenta/moderacion?k=media&id=${id}`)).text()), vg = await ver(g1), vm = await ver(m1);
      ok([vg, vm].every((x) => x.includes('Subida desde tu cuenta') && !x.includes('/api/medios/revision/')), 'la pantalla de las dos: cuándo y dónde, sin la imagen');
      for (const [k, pide] of Object.entries(PEDIR)) for (const ruta of ['medios/revision', 'medios/privada', 'mensajes/foto', 'ayuda/foto', 'entrega/foto']) {
        const r = await pide(`/api/${ruta}/${m1}`); ok(r.status() === 404 && (await r.body()).length < 200, `${ruta}: 404 para ${k}`);
      }
      for (const k of ['quien la subió', 'lectura', 'soporte']) ok((await PEDIR[k](`/api/medios/legal/${r1.id}`)).status() === 404, `la suya: 404 para ${k}`);
      const auds = async () => (await q1(`select count(*)::int as n from audit_entries where action = 'fotos.caso.ver' and target_id = $1`, [r1.id])).n, a0 = await auds();
      const rl = await pideAdm(`/api/medios/legal/${r1.id}`);
      ok(rl.status() === 200 && /no-store/.test(rl.headers()['cache-control'] ?? '') && sha(await rl.body()) === sha(f1), 'la suya: el Admin la abre, sin guardarse');
      ok(await auds() === a0 + 1, 'y queda en la auditoría');
    } else console.log('  (sin app: 2 · por HTTP, omitida)');
    // Aquí mismo, con el código real de la ruta: las dos, y una que no existe.
    const REV = async (id, cab = {}) => { const x = await RUTA('medios/revision/[id]').GET(new NextRequest(`http://local/api/medios/revision/${id}`, { headers: cab }), { params: Promise.resolve({ id }) }); return { s: x.status, t: JSON.stringify([x.status, [...x.headers], Buffer.from(await x.arrayBuffer()).toString('base64')]) }; };
    SESION.yo = { id: A }; SESION.staff = null;
    const v0 = await REV(crypto.randomUUID()), vN = await REV(g1), vR = await REV(m1);
    ok(v0.s === 404 && vN.t === v0.t && vR.t === v0.t && (await REV(g1, { 'if-none-match': '"x"' })).t === v0.t && (await REV(m1, { 'if-none-match': '"x"' })).t === v0.t, 'la ruta: las dos contestan igual que una que no existe');
    const enRev = async (datos) => { const id = crypto.randomUUID(); await MED.guardarObjeto(`privado/rev/${id}.jpg`, datos, 'image/jpeg'); await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, rev_at, rev_capa, rev_motivo, rev_llave, rev_siguiente) values ($1, 'user', $2::text, $3, 300, 200, $2::uuid, 'review', $4, $5, now(), 'c2', 'no_segura', $6, now() + interval '1 hour')`, [id, A, `/medios/n/${id}.jpg`, datos.length, sha(datos), `privado/rev/${id}.jpg`]); return id; };
    const fN = await lisa(), fR = await lisa(), fL = await lisa(), eN = await enRev(fN), eR = await enRev(fR), eL = await enRev(fL);
    ok((await REV(eN)).s === 200 && (await REV(eR)).s === 200 && !!(await AP.avisoDe(A, 'media', eN)).foto, 'una que sigue en revisión, sí la ve');
    await rechazada(A, fN, 'desnudez'); await rechazada(A, fR);
    ok((await REV(eN)).t === v0.t && (await REV(eR)).t === v0.t && (await AP.avisoDe(A, 'media', eN)).foto === null && (await AP.avisoDe(A, 'media', eR)).foto === null && (await REV(eL)).s === 200, 'y si su contenido se rechaza en otra subida, las dos dejan de verse igual');
    await q(`update media set rev_siguiente = null, status = 'removed', removed_reason = 'revision', removed_at = now() where id = any($1::uuid[])`, [[eN, eR, eL]]);
    // El equipo, con la apelación abierta, sigue viendo la rechazada; nunca la de su persona.
    const gA = await rechazada(A, await lisa(), 'desnudez'); await AP.apelar(A, 'media', gA, 'Es una prueba con un color liso, nada más.');
    SESION.yo = { id: SOP }; SESION.staff = staffDe(SOP, 'soporte');
    ok((await REV(gA)).s === 200 && (await REV(g1)).s === 404 && (await REV(m1)).s === 404, 'el equipo la ve con su apelación abierta, y solo esa');
    await q(`update users set merged_into = $2 where id = $1`, [A, SOP]); const vS = await REV(gA); await q(`update users set merged_into = null where id = $1`, [A]);
    ok(vS.s === 404, 'ni el equipo si es de su persona');
    SESION.yo = null; SESION.staff = staffDe(ADM, 'admin');

    console.log('2b · Mis datos y avisos: las dos iguales');
    const EX = app('apps/web/lib/datos/exportar.ts');
    const zip = await D.tx(async (c) => { await declarar(c, 'sistema:exportar'); const out = {}; const Q = await EX.datosDeCuenta(A, c); for (const x of await EX.vistaPrevia(Q, c, 200)) out[x.k] = x.filas; return out; });
    const fN2 = zip.fotos.find((x) => x.id === g1), fR2 = zip.fotos.find((x) => x.id === m1), igual = (x) => JSON.stringify(Object.entries(x).map(([k, v]) => [k, ['id', 'url', 'w', 'h', 'bytes', 'sha256', 'created_at', 'removed_at', 'rev_at'].includes(k) ? typeof v : v]));
    ok(fN2 && fR2 && igual(fN2) === igual(fR2) && !('rev_llave' in fR2) && !/menor|retenid|retencion/i.test(JSON.stringify(zip)), 'Mis datos: las mismas columnas y valores, sin la llave ni una marca');
    const avisoDeFoto = (id) => { const a = AVISOS.find((x) => x[1] === 'foto_rechazada' && x[3]?.ref?.[1] === id); return a && JSON.stringify(a).split(id).join('ID'); };
    ok(avisoDeFoto(g1) && avisoDeFoto(g1) === avisoDeFoto(m1) && !/medios\//.test(avisoDeFoto(m1)), 'el aviso: el mismo, sin imagen');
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
    const avN = await AP.avisoDe(A, 'media', g1), avR = await AP.avisoDe(A, 'media', m1), forma = (x) => ({ ...x, id: 0, at: 0, vence: new Date(x.vence) - new Date(x.at), donde: { ...x.donde, subida: 0 } });
    ok(avR?.puedeApelar === true && JSON.stringify(forma(avN)) === JSON.stringify(forma(avR)), 'su aviso es el de otra rechazada: mismo motivo, mismo plazo, se puede apelar');
    ok(avN.foto === null && avR.foto === null && avR.donde?.lugar.es === 'Subida desde tu cuenta' && avR.donde.de === 1, 'ninguna lleva su foto; las dos dicen dónde y cuándo');
    const lis = (await AP.misAvisos(A)).items.filter((x) => x.fotoRev?.estado === 'rechazada');
    ok(lis.length >= 2 && lis.every((x) => x.foto === null && x.donde), 'en la lista, tampoco');
    const juntas = []; for (let i = 1; i <= 3; i++) { const id = await rechazada(A, await lisa(), i === 2 ? 'menores' : 'desnudez'); await q(`update media set owner_kind = 'review', owner_id = '999999999', sort = $2 where id = $1`, [id, i]); juntas.push(id); }
    const dj = await Promise.all(juntas.map(async (id) => (await AP.avisoDe(A, 'media', id)).donde));
    ok(dj.every((d, i) => d.n === i + 1 && d.de === 3 && d.lugar.es === 'Tu reseña'), 'las que iban juntas: «Foto 1, 2 y 3 de 3»');
    // Las que no llegaron a ponerse en ningún lado: lo que se guardó al subirlas (1126).
    const de25 = { destino: 'com_post', envio: crypto.randomUUID(), orden: 2, total: 5 }, sN = await rechazada(A, await lisa(), 'violencia', de25), sR = await rechazada(A, await lisa(), 'menores', de25);
    const [dN, dR] = await Promise.all([sN, sR].map(async (id) => { const { subida, ...x } = (await AP.avisoDe(A, 'media', id)).donde; return JSON.stringify(x); }));
    ok(dN === dR && dN === JSON.stringify({ lugar: { es: 'Tu publicación de la Comunidad', en: 'Your Community post' }, n: 2, de: 5 }), 'rechazadas al subirlas: su lugar y «Foto 2 de 5», las dos igual');
    const FP = app('apps/web/lib/foto-propia.ts'), raro = { foto_destino: 'constructor', foto_envio: "x'", foto_orden: '7', foto_total: '5' };
    ok(JSON.stringify(FP.deDonde(raro)) === JSON.stringify(SIN_LUGAR) && FP.deDonde({ ...raro, foto_destino: 'review' }).destino === 'review', 'un lugar o un número que no vale se ignora');
    const FD = app('apps/web/lib/fotos-decision.ts'), REGLAS = FD.MOTIVO_TEXTO.reglas;
    const vD = await rechazada(A, await lisa(), 'documento'), mot = async (id) => (await AP.avisoDe(A, 'media', id)).fotoRev.motivo;
    ok((await Promise.all([sN, sR, g1].map(mot))).every((x) => x.es === REGLAS.es && x.en === REGLAS.en) && /documento de identidad/.test((await mot(vD)).es), 'el motivo: los graves, el mismo; los demás, el suyo');
    await q(`update media set rev_motivo = 'violencia', removed_note = 'No se publicó: muestra violencia gráfica.' where id = $1`, [sN]);
    const viejas = await D.tx(async (c) => { await declarar(c, 'sistema:exportar'); return (await EX.vistaPrevia(await EX.datosDeCuenta(A, c), c, 200)).find((x) => x.k === 'fotos').filas; }), vj = viejas.find((x) => x.id === sN);
    ok((await mot(sN)).es === REGLAS.es && vj?.rev_motivo === 'reglas' && !/violencia/.test(JSON.stringify(vj)), 'una fila de antes también, en la pantalla y en Mis datos');
    const deEquipo = await AP.apelacionDeCaso(SOP, (await q1(`select id::text from appeals where target_id = $1`, [gA])).id);
    ok(deEquipo.motivoReal?.es === FD.MOTIVO_TEXTO.desnudez.es && deEquipo.motivo.includes(REGLAS.es), 'el equipo lee los dos: el que recibió y el de la revisión');
    const TXT = 'Es una prueba con un color liso, nada más.';
    // Sin su copia de revisión (rev_llave) también se puede pedir que la miren otra vez.
    const llave1 = (await q1(`select rev_llave as k from media where id = $1`, [m1])).k; await q(`update media set rev_llave = null where id = $1`, [m1]);
    const ap = await AP.apelar(A, 'media', m1, TXT); await q(`update media set rev_llave = $2 where id = $1`, [m1, llave1]); const apN = await AP.apelar(A, 'media', g1, TXT);
    ok(ap.ok === true && apN.ok === true && /^\S+$/.test(ap.numero), 'su apelación se recibe como la otra');
    const colaDe = async (m) => (await q(`select q.id::text, q.status from queue_items q join appeals a on a.id::text = q.subject_id where q.queue = 'apel' and q.subject_kind = 'appeal' and a.target_kind = 'media' and a.target_id = $1 order by q.id`, [m]));
    ok((await colaDe(m1)).length === 0 && (await colaDe(g1)).length === 1, 'no sale en la cola general; la otra, sí');
    ok((await casosDe(sha(f1))).filter((x) => x.status === 'open').length === 1, 'espera en el caso del Admin');
    const CF = app('apps/web/lib/admin-confianza.ts'), lista = async () => (await CF.confianza(staffDe(SOP, 'soporte')));
    ok(!JSON.stringify(await lista()).includes(ap.numero), 'ni en la lista de apelaciones del equipo');
    const f5 = await lisa(), m5 = await rechazada(A, f5, 'desnudez');
    ok((await AP.apelar(A, 'media', m5, 'Es una prueba con un color liso, nada más.')).ok === true, 'una rechazada normal sí se apela');
    const q5 = (await q1(`select q.id::text as id from queue_items q join appeals a on a.id::text = q.subject_id where q.queue = 'apel' and a.target_id = $1 and q.status = 'open'`, [m5]))?.id;
    const h5 = await AC.retenerPorMenores(q5, 'Una prueba con foto neutra'), r5 = await viva(m5);
    ok(h5.ok === true && r5?.origen === 'equipo' && r5.copiada, 'desde Apelaciones: retenida por una persona');
    ok((await q1(`select status from queue_items where id = $1::bigint`, [q5])).status === 'decided' && (await casosDe(sha(f5))).some((x) => x.status === 'open'), 'su caso pasa al del Admin');
    ok((await q1(`select status from appeals where target_id = $1`, [m5])).status === 'open' && (await AP.avisoDe(A, 'media', m5))?.apelacion?.estado === 'open', 'su apelación sigue abierta, como antes');
    const RS5 = app('apps/web/lib/retencion-subida.ts'), hR = await RS5.rechazoPorHuella({ datos: f5, userId: A, ancho: 300, alto: 200, de: SIN_LUGAR, sinC2: false, aLaVista: true }), hN = await rechazada(A, await lisa(), 'desnudez');
    const z5 = await D.tx(async (c) => { await declarar(c, 'sistema:exportar'); return (await EX.vistaPrevia(await EX.datosDeCuenta(A, c), c, 200)).find((x) => x.k === 'fotos').filas; }), fz = (id) => z5.find((x) => x.id === id), dir = (x) => x.url.replace(x.id, 'ID');
    ok(igual(fz(m5)) === igual(fz(hN)) && igual(fz(hR.id)) === igual(fz(hN)) && dir(fz(hR.id)) === dir(fz(hN)) && !['rev_capa', 'rev_sin_c2'].some((k) => k in fz(m5)) && fz(m5).removed_note === `No se publicó: ${REGLAS.es}.`, 'Mis datos: la retenida por el equipo, la que se retiene al subirla y la rechazada, iguales');
    const au5 = await q1(`select target_id, after, reason from audit_entries where action = 'fotos.caso.abrir' order by id desc limit 1`), n5 = await q1(`select puesta_nota from retencion_legal where id = $1`, [r5.id]);
    ok(au5 && au5.target_id === null && au5.reason === null && n5.puesta_nota === 'Una prueba con foto neutra', 'la auditoría no dice qué foto; el porqué queda en el caso');

    console.log('6 · El almacén');
    ok((await MED.borrarObjeto(`privado/legal/${r1.id}.jpg`)) === 'retenida' && !!(await hay(`privado/legal/${r1.id}.jpg`)), 'borrar por la vía general no la toca');
    ok(!!(await lanza(() => MED.guardarObjeto(`privado/legal/${r1.id}.jpg`, f5, 'image/jpeg'))) && (await abierta(r1.id)).equals(f1), 'escribir, tampoco');

    console.log('7 · A mano, con otra que comparte el archivo');
    const f7 = await lisa(), m7 = await publicada(A, f7), m7b = await publicada(B2, f7, `/medios/n/${m7}.jpg`), m7c = await publicada(B2, f7);
    await q(`insert into photo_reviews (media_id, sha256, uploader_id, city_id, capa, decision) values ($1, $3, $2, 'hzl', 'c1', 'publicar')`, [m7c, B2, sha(f7)]);
    const q7 = (await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ('medios', 'media', $1, 'hzl') returning id::text`, [m7])).id;
    const h7 = await AC.retenerPorMenores(q7, 'Una prueba con foto neutra');
    ok(h7.ok === true, `retenida desde Medios${h7.ok ? '' : ': ' + h7.mensaje}`);
    for (const [k, m, u] of [['la reportada', m7, A], ['la que comparte su archivo', m7b, B2], ['la del mismo contenido', m7c, B2]]) { const r = await viva(m); ok((await fila(m)).status === 'removed' && r?.quien === u && r.copiada, `${k}: quitada, retenida y con quien la subió`); }
    ok((await delAlmacen(`/n/${m7}.jpg`)).s === 404 && (await delAlmacen(`/n/${m7c}.jpg`)).s === 404, 'lo público salió');
    ok((await casosDe(sha(f7))).filter((x) => x.status === 'open').length === 1, 'un solo caso');

    ok(!!(await fila(m7)).rev_motivo && (await AP.avisoDe(A, 'media', m7))?.puedeApelar === true, 'quien la subió la ve como cualquier rechazada');

    // Una que ya se veía: para quien la subió y para los demás, como la que quita el equipo.
    if (APP) {
      const neg = (await q1(`select b.id from businesses b where b.city_id = 'hzl' and b.status = 'active' and (select count(*) from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible') >= 2 and not exists (select 1 from business_members x where x.business_id = b.id and x.user_id = $1) order by b.created_at, b.id limit 1`, [ADM])).id;
      const vR7 = await publicada(A, await lisa()), vE7 = await publicada(A, await lisa()), pag = async () => String(await (await pideA(`/n/${neg}/fotos`)).text());
      await q(`update media set owner_kind = 'business', owner_id = $2, sort = -1 where id = any($1::uuid[])`, [[vR7, vE7], neg]);
      const p0 = await pag(); ok(p0.includes(vR7) && p0.includes(vE7), 'dos fotos de un negocio, a la vista');
      const qv = (await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ('medios', 'media', $1, 'hzl') returning id::text`, [vR7])).id, NG = app('apps/web/app/admin/acciones-negocios.ts');
      const aR = await AC.retenerPorMenores(qv, 'Una prueba con foto neutra'), aE = await NG.foto(neg, vE7, true, 'Una prueba con foto neutra'), p1 = await pag();
      SESION.yo = { id: A }; SESION.staff = null; const wR = await REV(vR7), wE = await REV(vE7); SESION.yo = null; SESION.staff = staffDe(ADM, 'admin');
      ok(aR.ok && aE.ok && !p1.includes(vR7) && !p1.includes(vE7) && wR.s === 404 && wR.t === wE.t && (await fila(vR7)).status === (await fila(vE7)).status, `la retenida y la que quita el equipo: fuera de la página y la misma respuesta${aE.ok ? '' : ': ' + aE.mensaje}`);
    } else console.log('  (sin app: la que ya se veía, omitida)');

    console.log('7b · Las subidas privadas, por su huella');
    const S1 = await cuenta('Socorro'), S2 = await cuenta('Tomasa'), f7p = await lisa();
    const p1 = await subir('ayuda/foto', S1, f7p), p2 = await subir('reclamo/documento', S2, f7p), h = p1.j.id && (await q1(`select sha256 from media where id = $1`, [p1.j.id])).sha256;
    ok(p1.s === 200 && p2.s === 200 && /^[0-9a-f]{64}$/.test(h ?? ''), 'una foto normal entra y deja su huella');
    await D.tx(async (c) => { await declarar(c, `equipo:${ADM}`); return app('apps/web/lib/retencion-decidir.ts').retenerFoto(c, ADM, p1.j.id); });
    ok((await viva(p1.j.id))?.copiada && (await viva(p2.j.id))?.copiada && (await viva(p2.j.id)).quien === S2, 'retener una retiene también la de otra subida privada con esa huella');
    const rota = f7p.subarray(0, Math.floor(f7p.length * 0.6)), ult = () => q1(`select m.id::text, m.foto_destino from media m join retencion_legal r on r.media_id = m.id where r.quien_subio = $1 and r.sha256 = $2 and m.uploaded_by is null order by m.created_at desc limit 1`, [S1, h]);
    for (const [r, d] of [['ayuda/foto', 'support'], ['reclamo/documento', 'claim'], ['mensajes/foto', 'chat']]) {
      const x = await subir(r, S1, f7p, d === 'support' ? { foto_destino: d } : {}), y = await subir(r, S1, rota), m = await ult();
      ok(x.s === 415 && x.t === y.t && (await viva(m?.id))?.quien === S1 && m.foto_destino === d, `${r}: otra vez, lo mismo que una foto que no se pudo procesar (${x.s} · ${y.s} ${x.t === y.t ? '' : x.t + y.t}), y queda retenida con su lugar`);
    }
    // Todas las rutas privadas: para quien la sube, después no hay nada que no deje un archivo ilegible. Los permisos de cada ruta los pone la prueba; lo demás es el código real.
    const P1 = await cuenta('Xochitl'), P2 = await cuenta('Nayeli'), OP = await q1(`select id::text, business_id from operations where business_id is not null order by operations.id limit 1`), NEGP = { id: OP.business_id, city_id: 'hzl' }, VENCE = require('../lib/hoy-ciudad.cjs').hoyCiudad('America/New_York', new Date(Date.now() + 90 * 864e5));
    const png = () => sharp({ create: { width: 330, height: 250, channels: 3, background: { r: crypto.randomInt(256), g: crypto.randomInt(256), b: crypto.randomInt(256) } } }).png().toBuffer(), jpg = (b, cal = 82) => sharp(b).jpeg({ quality: cal, mozjpeg: true }).toBuffer();
    // Lo que guarda cada ruta sale con calidad 80, 82 u 85: el libro tiene las tres huellas.
    const base7 = await png(), grave7 = await png(), video = {};
    for (const cal of [80, 82, 85]) { await rechazada(S2, await jpg(base7, cal)); await rechazada(S2, await jpg(grave7, cal), cal === 82 ? 'desnudez' : 'violencia'); }
    const PUERTAS = [[/flag_en_ciudad\('(reparto\.mandao|alcohol\.entrega)'/, [{ on: true }]], [/reparto_etapa_actual/, [{ e: 2 }]], [/from operations o join delivery_drivers d/, [{ id: OP.id }]], [/from driver_profiles p where p\.user_id/, [{ on: true, n: 0 }]],
      [/select 1 from delivery_drivers where id/, [{}]], [/select plan from business_stats_cache/, [{ plan: 'pro' }]]];
    const D2 = cargar('apps/web/lib/db.ts'), pool2 = require('../lib/ts-servidor.cjs').baseDelCodigo(D2).db() /* la del servidor */, con2 = pool2.connect.bind(pool2), hechos = new WeakSet();
    const conPuertas = (o) => { const f = o.query.bind(o); o.query = (s, ...v) => { const g = typeof s === 'string' && PUERTAS.find(([r]) => r.test(s)); return g ? Promise.resolve({ rows: g[1], rowCount: g[1].length }) : f(s, ...v); }; };
    conPuertas(pool2); pool2.connect = async (...a) => { if (a.length) return con2(...a); const c = await con2(); if (!hechos.has(c)) { hechos.add(c); conPuertas(c); } return c; };
    const STUBS2 = { ...STUBS, 'apps/web/lib/ubicacion.ts': { ubicacion: async () => ({ c: { id: 'hzl' } }) }, 'apps/web/lib/db.ts': D2, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ yo: SESION.yo, negocio: NEGP, soloVer: false }) },
      'apps/web/lib/video-negocio.ts': { videoListo: () => true, turnoVideo: async () => async () => {}, carpetaSubida: async () => require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'ret-')), borrarCarpetaSubida: async () => {},
        procesarVideo: async () => (video.portada ? { ok: true, portada: video.portada, mp4: mp4De(video.portada) } : { ok: false, error: 'no_es_video' }) } };
    // El mp4 que saldría de ese archivo: uno de verdad en el disco, con su huella (la ruta lo conserva aparte si está retenido).
    const DM = require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'ret-mp4-')), mp4De = (b) => { const m = Buffer.concat([Buffer.from('mp4 neutro '), b]), ruta = path.join(DM, `${sha(m)}.mp4`); require('fs').writeFileSync(ruta, m); return { ruta, sha256: sha(m) }; };
    const mandar = async (r, campo, qs, extra, datos, portada = null) => {
      video.portada = portada; SESION.yo = { id: P1, home_city_id: 'hzl', city_id: 'hzl' }; const f = new FormData(); for (const [k, v] of Object.entries(extra)) f.append(k, v); f.append(campo, new Blob([datos], { type: 'image/png' }), 'a.png');
      const x = await cargarApp(`apps/web/app/api/${r}/route.ts`, STUBS2).POST(new NextRequest(`http://local/api/${r}${qs}`, { method: 'POST', body: f })); return JSON.stringify([x.status, [...x.headers], await x.text()]);
    };
    const { leerZip } = require('../lib/zip.cjs'), TF = app('apps/web/lib/tope-fotos.ts');
    // Lo que ve la persona: sus avisos (mandados y guardados), Moderación, Mis datos (la vista y el archivo que baja) y lo que cuenta para sus topes.
    const loQueVe = async () => D.tx(async (c) => {
      await declarar(c, 'sistema:exportar'); const Q = await EX.datosDeCuenta(P1, c), z = leerZip((await EX.armarZip(Q, false, c)).zip), R = await FR.reglasFotos();
      return JSON.stringify({ avisos: AVISOS.filter((a) => a[0] === P1), guardados: (await q1(`select count(*)::int as n from notifications where user_id = $1`, [P1])).n, moderacion: await AP.misAvisos(P1), vista: await EX.vistaPrevia(Q, c, 200),
        archivo: (z instanceof Map ? [...z] : Array.isArray(z) ? z.map((x) => [x.nombre ?? x.name, x.datos ?? x.data]) : Object.entries(z)).filter(([k]) => !/LEEME/i.test(k)).map(([k, v]) => [k, sha(Buffer.from(v))]),
        topes: [await FR.topeSubidas(P1, R), ...(await Promise.all(['mandao', 'ayuda', 'entrega'].map((x) => TF.fotosEnLaHora(P1, x))))], suyas: (await q1(`select count(*)::int as n from media where uploaded_by = $1`, [P1])).n });
    });
    await q(`update users set home_city_id = 'hzl' where id = any($1::uuid[])`, [[P1, P2]]);
    const antes7 = await loQueVe(); ok(JSON.parse(antes7).archivo.length > 0, 'su archivo se arma y se abre');
    const deP1 = async () => (await q1(`select count(*)::int as n from retencion_legal where quien_subio = $1 and copiada_at is not null and datos_cifrados is not null`, [P1])).n;
    const mala = base7.subarray(0, Math.floor(base7.length * 0.5));
    for (const [r, campo, qs, extra] of [['ayuda/foto', 'foto', '', {}], ['reclamo/documento', 'foto', '', {}], ['mensajes/foto', 'foto', '', {}], ['mandao/foto', 'foto', '', {}], ['repartidor/foto', 'foto', '?numero=1001', {}],
      ['repartidor/documento', 'documento', '', { tipo: 'license', vence: VENCE }], ['alcohol/ramp', 'constancia', `?negocio=${NEGP.id}&repartidor=1&vence=${VENCE}`, {}], ['negocio/video', 'video', `?negocio=${NEGP.id}`, {}]]) {
      const n0 = await deP1(), x = await mandar(r, campo, qs, extra, base7, base7), v = await loQueVe(), n1 = await deP1();
      const g = await mandar(r, campo, qs, extra, grave7, grave7), vg = await loQueVe(), y = await mandar(r, campo, qs, extra, mala), w = await loQueVe();
      ok(x === y && g === y && /^\[4(00|15),.*Eso no parece un/.test(y) && [v, vg, w].every((z) => z === antes7), `${r}: la retenida, la rechazada por un motivo grave y la ilegible: la misma respuesta y nada en avisos, Moderación, Mis datos, su archivo ni sus topes${x === y && g === y ? '' : ` (${x} · ${g} · ${y})`}`);
      ok(n1 === n0 + 1 && (await deP1()) === n1, `${r}: el equipo tiene su registro (${n0} → ${n1})`);
    }
    // Manda la última decisión: la que una persona aprobó entra; la de un motivo leve, también.
    const bien7 = await png(), leve7 = await png(), mb = await rechazada(S2, await jpg(bien7), 'desnudez'); await rechazada(S2, await jpg(leve7), 'documento');
    await q(`insert into photo_reviews (media_id, sha256, uploader_id, capa, decision, staff_id) select id, sha256, uploaded_by, 'persona', 'publicar', $2 from media where id = $1`, [mb, ADM]);
    ok((await subir('ayuda/foto', P2, bien7)).s === 200 && (await subir('ayuda/foto', P2, leve7)).s === 200, 'la aprobada después y la de un motivo leve sí entran');
    SESION.staff = null; const eB = crypto.randomUUID(), bB = await jpg(bien7); await MED.guardarObjeto(`privado/rev/${eB}.jpg`, bB, 'image/jpeg');
    await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, sha256, rev_at, rev_capa, rev_motivo, rev_llave, rev_siguiente) values ($1, 'user', $2::text, $3, $2::uuid, 'review', $4, now(), 'c2', 'no_segura', $5, now() + interval '1 hour')`, [eB, P2, `/medios/n/${eB}.jpg`, sha(bB), `privado/rev/${eB}.jpg`]);
    SESION.yo = { id: P2 }; ok((await REV(eB)).s === 200 && !!(await AP.avisoDe(P2, 'media', eB)).foto, 'y quien la subió vuelve a ver su miniatura');
    await q(`insert into photo_reviews (media_id, sha256, uploader_id, capa, decision, motivo) values ($1, $2, $3, 'c1', 'rechazar', 'desnudez')`, [eB, sha(bB), P2]);
    ok((await REV(eB)).s === 404 && (await AP.avisoDe(P2, 'media', eB)).foto === null, 'y si la última la rechaza, deja de verla');
    await q(`update media set rev_siguiente = null, status = 'removed', removed_reason = 'revision', removed_at = now() where id = $1`, [eB]);
    // Pasado el tope de una hora: la misma respuesta, sin otra fila.
    const nP = await deP1(), tope7 = await jpg(base7), algunaP = (await q1(`select media_id from retencion_legal where quien_subio = $1 order by puesta_at, id limit 1`, [P1])).media_id;
    await q(`insert into photo_reviews (media_id, sha256, uploader_id, capa, decision, motivo) select $1, $2, $3, 'memoria', 'rechazar', 'menores' from generate_series(1, 30)`, [algunaP, sha(tope7), P1]);
    ok((await mandar('ayuda/foto', 'foto', '', {}, base7)) === (await mandar('ayuda/foto', 'foto', '', {}, mala)) && (await deP1()) === nP && (await loQueVe()) === antes7, 'pasado el tope de una hora: la misma respuesta, sin otra fila');
    // Al levantarla: ni se publica ni avisa. Y su archivo sale con la cuenta.
    SESION.yo = null; SESION.staff = staffDe(ADM, 'admin');
    const kP = await AC.decidirRetencion((await casosDe(sha(tope7))).find((x) => x.status === 'open').id, 'levantar', 'Fue un error del modelo', 'bien');
    ok(kP.ok && (await loQueVe()) === antes7 && (await q1(`select count(*)::int as n from media where sha256 = $1 and uploaded_by is null and status = 'visible'`, [sha(tope7)])).n === 0, 'al levantarla, sigue sin nada a la vista de esa persona');
    await q(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = $1`, [P1]); const pP = await PG.purgarCuenta(P1);
    ok(pP.ok && (await q1(`select count(*)::int as n from media where owner_kind = 'user' and owner_id = $1 and purged_at is null`, [P1])).n === 0, 'y sale con la cuenta');
    await D2.db().end().catch(() => {});
    const mp = crypto.randomUUID(); await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, sha256) values ($1, 'user', $2::text, $3, $2::uuid, 'review', true, $4)`, [mp, S2, `privado/a/${mp}.jpg`, h]);
    await MED.guardarObjeto(`privado/a/${mp}.jpg`, await MED.leerObjeto((await q1(`select rev_llave as k from media where rev_llave is not null and sha256 = $1 limit 1`, [h])).k), 'image/jpeg');
    let err = null; try { await q(`update media set status = 'visible' where id = $1`, [mp]); } catch (e) { err = e; }
    ok(err && (await app('apps/web/lib/retencion-subida.ts').quedoRetenida(err, mp)) === true && (await fila(mp)).status === 'removed' && (await viva(mp))?.copiada, 'una que esperaba y se iba a aprobar: queda rechazada y retenida, sin error');

    console.log('8 · La purga');
    const C = await cuenta('Citlali'), f8 = await lisa(), m8 = await rechazada(C, f8), r8 = await viva(m8);
    const vencer = (id) => q(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = $1`, [id]);
    await vencer(C); const p8 = await PG.purgarCuenta(C);
    ok(p8.ok === true && p8.pendientes === 0, 'la corrida termina');
    ok((await abierta(r8.id))?.equals(f8) && (await viva(m8)).datos, 'su copia y los datos siguen');
    ok(!(await hay(`privado/rev/${m8}.jpg`)), 'su copia de revisión sale como siempre');
    const E = await cuenta('Eréndira'), f9 = await lisa(), m9 = crypto.randomUUID();
    await MED.guardarObjeto(`privado/rev/${m9}.jpg`, f9, 'image/jpeg');
    await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, rev_at, rev_capa, rev_motivo, rev_nota, rev_llave, rev_intentos, removed_reason, removed_note, removed_at)
             values ($1, 'user', $2::text, $3, 300, 200, $2::uuid, 'removed', $4, $5, now(), 'c2', 'reglas', 'No se publicó.', $6, 0, 'revision', 'No se publicó.', now())`, [m9, E, `/medios/n/${m9}.jpg`, f9.length, sha(f9), `privado/rev/${m9}.jpg`]);
    await q(`insert into photo_reviews (media_id, sha256, uploader_id, city_id, capa, decision, motivo) values ($1, $2, $3, 'hzl', 'c2', 'rechazar', 'menores')`, [m9, sha(f9), E]);
    ok((await viva(m9)) && !(await viva(m9)).copiada, 'una retenida que todavía no tiene su copia');
    await vencer(E); const p9 = await PG.purgarCuenta(E);
    ok(!!(await hay(`privado/rev/${m9}.jpg`)) && (await viva(m9)).datos && p9.ok === false, 'la purga guarda sus datos, no toca su archivo y queda por repetir');
    for (let k = 0; k < 10 && !(await viva(m9)).copiada; k++) await RL.barrerRetenciones().catch(() => {}); // lo de otras corridas no cuenta aquí
    ok((await viva(m9)).copiada && (await abierta((await viva(m9)).id))?.equals(f9), 'el barrido hace su copia');
    const p9b = await PG.purgarCuenta(E);
    ok(p9b.ok === true && !(await hay(`privado/rev/${m9}.jpg`)), 'y la purga termina');
    const V = await cuenta('Valeria'), W = await cuenta('Ximena'), fw = await lisa(), mw = await rechazada(W, fw);
    await q(`update users set merged_into = $2 where id = $1`, [W, V]).catch((e) => { throw new Error('fusionar: ' + e.message); });
    await vencer(V); const pv = await PG.purgarCuenta(V);
    ok(pv.ok === true && (await viva(mw)).quien === W && !!(await hay(`privado/legal/${(await viva(mw)).id}.jpg`)), 'una cuenta fusionada: la copia sigue, con quien la subió');

    console.log('8b · A la vez que la purga, en los dos órdenes');
    for (const primero of ['retener', 'purga']) {
      const U = await cuenta('Fidelina'), fx = await lisa(), mx = await publicada(U, fx);
      const qx = (await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ('medios', 'media', $1, 'hzl') returning id::text`, [mx])).id;
      await vencer(U); SESION.staff = staffDe(ADM, 'admin');
      const [h1, pg] = primero === 'retener'
        ? await conCandado(`purga:${U}`, async (soltar) => { const x = AC.retenerPorMenores(qx, 'Una prueba con foto neutra'); await pausa(1500); const y = PG.purgarCuenta(U); await pausa(500); await soltar(); return Promise.all([x, y]); })
        : await conCandado(`retencion:${sha(fx)}`, async (soltar) => { const x = AC.retenerPorMenores(qx, 'Una prueba con foto neutra'); await pausa(1500); const y = await PG.purgarCuenta(U); await soltar(); return [await x, y]; });
      const rx = await viva(mx);
      ok(h1.ok === true && rx?.copiada && (await abierta(rx.id))?.equals(fx), `primero ${primero}: la copia queda${h1.ok ? '' : ': ' + h1.mensaje}`);
      if (!pg.ok) await PG.purgarCuenta(U);
      ok((await q1(`select purged_at is not null as p from media where id = $1`, [mx])).p && !(await hay(`n/${mx}.jpg`)), `primero ${primero}: la cuenta termina de borrarse`);
    }
    for (const primero of ['revisar', 'purga']) {
      const U = await cuenta('Gumersinda'), mx = crypto.randomUUID(), fx = await lisa(), ref = await rechazada(A, fx);
      await MED.guardarObjeto(`privado/rev/${mx}.jpg`, fx, 'image/jpeg');
      await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, rev_at, rev_capa, rev_motivo, rev_nota, rev_llave) values ($1, 'user', $2::text, $3, 300, 200, $2::uuid, 'review', $4, $5, now(), 'c1', 'sin_servicio', 'Espera.', $6)`, [mx, U, `/medios/n/${mx}.jpg`, fx.length, sha(fx), `privado/rev/${mx}.jpg`]);
      await vencer(U);
      if (primero === 'revisar') { await Promise.all([FR.revisarRetenida(mx), pausa(300).then(() => PG.purgarCuenta(U))]); }
      else await conCandado(`retencion:${sha(fx)}`, async (soltar) => { const x = FR.revisarRetenida(mx); await pausa(1500); await PG.purgarCuenta(U); await soltar(); await x; });
      const rx = await viva(mx);
      ok(rx?.copiada && (await abierta(rx.id))?.equals(fx) && !!ref, `la revisión automática, primero ${primero}: la copia queda`);
    }

    console.log('8c · El barrido mira que cada copia siga');
    const r8c = (await viva(m8)).id, llave8 = `privado/legal/${r8c}.jpg`;
    const vista = () => q1(`select vista_at is not null as v, falta_at is not null as f from retencion_legal where id = $1`, [r8c]);
    const barrer = async () => { await q(`update retencion_legal set vista_at = null where id = $1`, [r8c]); for (let k = 0; k < 15 && !(await vista()).v; k++) await RL.barrerRetenciones().catch(() => {}); };
    const buena = await hay(llave8); await barrer();
    ok((await vista()).v && !(await vista()).f, 'está y abre igual');
    await MED.guardarCopiaAparte(r8c, Buffer.concat([buena.subarray(0, -1), Buffer.from([buena.at(-1) ^ 1])])); await barrer();
    ok((await vista()).f && /copia/.test(await lanza(() => RL.barrerRetenciones())), 'si no es la misma, la tarea queda fallida');
    await MED.guardarCopiaAparte(r8c, buena); await barrer();
    ok(!(await vista()).f, 'y se cierra cuando vuelve');

    console.log('9 · Confirmar y levantar');
    const q7L = (await casosDe(sha(f7))).find((x) => x.status === 'open').id;
    const k7 = await AC.decidirRetencion(q7L, 'confirmar', 'Una prueba con foto neutra');
    ok(k7.ok && (await viva(m7)).estado === 'confirmada' && (await viva(m7b)).estado === 'confirmada' && (await viva(m7c)).estado === 'confirmada', 'confirmar vale para todas las de ese contenido');
    ok((await q1(`select status from queue_items where id = $1::bigint`, [q7L])).status === 'decided', 'el caso se cierra');
    const ap7 = await AP.apelar(A, 'media', m7, TXT), q7b = (await casosDe(sha(f7))).find((x) => x.status === 'open')?.id;
    ok(ap7.ok === true && !!q7b, 'una apelación después de confirmar abre otra vez el caso, con la misma respuesta');
    const apel7 = () => q1(`select status, decision_reason from appeals where target_id = $1`, [m7]);
    const mismo = await AC.decidirRetencion(q7b, 'confirmar', 'Una prueba con foto neutra'), q7c = (await casosDe(sha(f7))).find((x) => x.status === 'open')?.id;
    ok(mismo.ok && /otro Admin/.test(mismo.mensaje) && (await apel7()).status === 'open' && !!q7c && q7c !== q7b, 'S-66: la apelación sigue abierta y el caso espera a otro Admin');
    SESION.staff = staffDe(ADM2, 'admin'); const k7b = await AC.decidirRetencion(q7c, 'confirmar', 'Una prueba con foto neutra'), a7 = await apel7(); SESION.staff = staffDe(ADM, 'admin');
    ok(k7b.ok && a7.status === 'upheld' && a7.decision_reason === 'Rompe las reglas del barrio', `confirmar la resuelve con el texto común${k7b.ok ? '' : ': ' + k7b.mensaje}`);
    const q5L = (await casosDe(sha(f5))).find((x) => x.status === 'open').id, l5 = await AC.decidirRetencion(q5L, 'levantar', 'Rompe otra regla', 'regla');
    ok(l5.ok && (await q1(`select status from appeals where target_id = $1`, [m5])).status === 'open' && (await colaDe(m5)).some((x) => x.status === 'open'), 'levantar y sigue quitada: su apelación vuelve a la cola de siempre');
    const l1 = await AC.decidirRetencion(q0, 'levantar', 'Fue un error del modelo', 'bien');
    ok(l1.ok === true, `levantar${l1.ok ? '' : ': ' + l1.mensaje}`);
    const v1 = await viva(m1), v2 = await viva(m2);
    ok(v1.estado === 'levantada' && v2.estado === 'levantada' && !v1.datos && !v2.datos, 'levantadas las de ese contenido, sin sus datos');
    ok(!(await hay(`privado/legal/${v1.id}.jpg`)) && !(await hay(`privado/legal/${v2.id}.jpg`)), 'sus copias aparte salieron');
    ok((await fila(m1)).status === 'visible' && !!(await hay(`n/${m1}.jpg`)), 'está bien: se publica');
    ok((await q1(`select status from appeals where target_id = $1`, [m1])).status === 'lifted', 'y su apelación se resuelve a su favor');
    SESION.staff = staffDe(ADM, 'admin'); ok((await LEG(v1.id)).s === 404, 'su ruta ya no la da');
    ok((await FR.memoria(sha(f1), B2))?.estado === 'aprobada', 'ese contenido entra directo');
    const m10 = await rechazada(A, f1);
    ok((await viva(m10)) === undefined, 'un modelo no lo vuelve a retener solo');
    ok((await q1(`select count(*)::int as n from audit_entries where action in ('fotos.caso.confirmar', 'fotos.caso.levantar') and at > now() - interval '1 hour'`)).n >= 2, 'las dos decisiones quedan en la auditoría');
  } catch (e) { fallas++; console.log('  ✗ se detuvo:', e.stack || e); } finally { await b?.close(); await D.db().end().catch(() => {}); }
  console.log(fallas ? `\n✗ ${fallas} de ${n}` : `\nOK (${n} comprobaciones)`);
  process.exit(fallas ? 1 : 0);
})();
