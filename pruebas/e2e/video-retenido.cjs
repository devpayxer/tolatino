// Seguridad · S-47 · Un video de presentación retenido por protección de menores se conserva aparte y lo ve solo un Admin, como una foto. Con videos NEUTROS
// (bytes al azar o el patrón de ffmpeg) marcados con ese motivo, y el código real de la app (pruebas/lib/ts-servidor.cjs › cargarApp) contra la base, el almacén y
// el servicio de video de la corrida. Las reglas V12–V19 del encargo, y de V20, V21, V23 y V24 lo que toca a un retenido, una por una.
// Uso: node --expose-gc pruebas/e2e/video-retenido.cjs. Guardián retenidoSeConserva; al revés: alrevesRetenido.
const ENT = require('../lib/entorno.cjs');
require('../lib/base-rota.cjs').devolver();
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre, delAlmacen, equipo } = require('../lib/negocio-nuevo.cjs');
const crypto = require('crypto'), path = require('path'), fs = require('fs'), { execSync, spawn } = require('child_process');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.MEDIOS_S3_URL = process.env.MEDIOS_S3_URL || `http://127.0.0.1:${process.env.PRUEBAS_S3_PUERTO || 3900}`;
process.env.VIDEO_URL = process.env.VIDEO_URL || `http://127.0.0.1:${ENT.P.video}`;
for (const k of ['DB_ACCESO_LLAVE', 'DATOS_SECRET', 'AUTH_SECRET']) if (!process.env[k]) { try { const v = ENT.sec(k); if (v) process.env[k] = v; } catch { /* el lector real lo dice */ } }

let n = 0, fallas = 0;
const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const D = cargar('apps/web/lib/db.ts');
const q = async (s, v = []) => (await D.db().query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const SESION = { staff: null, yo: null }, AVISOS = [], AUD = [];
const MR = cargar('apps/web/lib/medios.ts'), CORTE = { copiar: null, borrar: null, borrados: [], sinEtag: false, aparte: false };
// El almacén real, con un corte a pedido y un almacén que no conserva el ETag al copiar.
const MED = { ...MR, guardarCopiaAparteArchivo: async (...a) => { if (CORTE.aparte) throw new Error('almacenamiento: corte a propósito'); return MR.guardarCopiaAparteArchivo(...a); },
  copiarObjeto: async (...a) => { if (CORTE.copiar) throw new Error('corte a propósito'); return MR.copiarObjeto(...a); },
  borrarObjeto: async (k) => { CORTE.borrados.push(k); if (CORTE.borrar === k) { CORTE.borrar = null; throw new Error('corte a propósito'); } return MR.borrarObjeto(k); },
  infoObjeto: async (k) => { const i = await MR.infoObjeto(k); return i && CORTE.sinEtag ? { ...i, etag: `${k}-distinto` } : i; } };
const STUBS = {
  'apps/web/lib/db.ts': D, 'apps/web/lib/medios.ts': MED,
  'apps/web/lib/admin.ts': { staff: async () => SESION.staff, requerir: async () => SESION.staff, auditar: (c, a) => { AUD.push(a); return c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.after ? JSON.stringify(a.after) : null, a.reason ?? null]); } },
  'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/avisos.ts': { avisarNegocio: async (b, tpl, v) => { AVISOS.push({ b, tpl, v }); }, avisar: async (u, tpl, v) => { AVISOS.push({ u, tpl, v }); return true; }, avisarTelefono: async () => undefined, avisarVarios: async () => undefined },
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, yo: async () => SESION.yo },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const app = (f) => cargarApp(f, STUBS);
const VA = app('apps/web/lib/video-archivo.ts'), VN = app('apps/web/lib/video-negocio.ts'), AC = app('apps/web/app/admin/acciones-colas.ts'), AN = app('apps/web/app/admin/acciones-negocios.ts'), AP = app('apps/web/app/panel/acciones.ts');
const { NextRequest } = require(require.resolve('next/server', { paths: [path.join(ENT.RAIZ, 'apps/web')] }));
const RL = app('apps/web/lib/retencion-legal.ts'), RD = app('apps/web/lib/retencion-decidir.ts'), RV = app('apps/web/lib/retencion-video.ts'), PG = app('apps/web/lib/datos/purgar.ts'), CO = app('apps/web/lib/admin-colas.ts'), CI = cargar('apps/web/lib/cifrado.ts');
const LEGAL = app('apps/web/app/api/medios/legal/[id]/route.ts'), VER = app('apps/web/app/api/medios/video/[id]/[archivo]/route.ts'), SUBIR = app('apps/web/app/api/negocio/video/route.ts');
const ACC = app('apps/web/lib/acceso-db.ts'), S = { sistema: 'barrido' }, qs = async (s, v = []) => (await ACC.qAcceso(S, s, v)).rows;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const hay = async (k) => { try { return await MR.leerObjeto(k); } catch (e) { if (/404/.test(String(e.message))) return null; throw e; } };
const USADAS = new Set(), CON = [];
const clonar = async (tabla, donde, cambios) => {
  const cols = (await q(`select column_name as c from information_schema.columns where table_schema = 'public' and table_name = $1 and is_generated = 'NEVER' and not (is_identity = 'YES')`, [tabla])).map((x) => `"${x.c}"`).join(', ');
  return (await q1(`insert into ${tabla} (${cols}) select ${cols} from jsonb_populate_record(null::${tabla}, (select to_jsonb(t) from ${tabla} t where ${donde} limit 1) || $1::jsonb) returning id::text`, [JSON.stringify(cambios)])).id;
};
const cuenta = async (nombre) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'Neutra', 'hzl', 'es', true) returning id::text`, [`+1${telLibre()}`, nombre])).id;
const staffDe = (id, permisos, cities = [], role = 'x') => ({ id, role, roleName: role, name: 'Neutra', cities, ciudadesRol: cities, ciudadVista: null, colas: permisos.includes('cola') ? ['medios'] : [], puede: (s, a) => role === 'admin' || permisos.includes(`${s}:${a}`) || (s === 'colas' && permisos.includes('cola')) });

/* Una portada con detalle (ruido) y una lisa. */
const sharp = require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'));
const dibujo = () => sharp(crypto.randomBytes(64 * 48 * 3), { raw: { width: 64, height: 48, channels: 3 } }).jpeg({ quality: 90 }).toBuffer();
const lisa = () => sharp({ create: { width: 64, height: 48, channels: 3, background: '#000' } }).jpeg().toBuffer();
(async () => {
  let svc = null;
  try {
    const suf = crypto.randomBytes(4).toString('hex'), duena = await cuenta('Dueña'), otra = await cuenta('Otra'), eq = await cuenta('Equipo'), con = await cuenta('Con'), sin = await cuenta('Sin');
    let k = 0;
    const negocio = async (o = {}) => { const id = `vre-${suf}-${++k}`; await clonar('businesses', `status = 'active' and city_id = 'hzl'`, { id, name: `Neutro ${suf} ${k}`, slug: id, logo_url: null, phone: null, owner_user_id: duena, ...o });
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]);
      const d = o.owner_user_id === undefined ? duena : o.owner_user_id; if (d) await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'owner', 'Neutra', 'active', '{all}')`, [id, d]);
      return id; };
    /* Un video ya subido: su original en privado/v/ (o, «de antes», sus archivos en v/), con su fila. */
    const video = async (b, status = 'revision', o = {}) => {
      const uuid = o.uuid ?? crypto.randomUUID(), mp4 = o.mp4 ?? crypto.randomBytes(300_000 + crypto.randomInt(5000)), jpg = o.jpg ?? await dibujo(), pre = o.antes ? 'v/' : 'privado/v/';
      USADAS.add(uuid);
      if (!o.uuid) { await MR.guardarObjeto(`${pre}${uuid}.mp4`, mp4, 'video/mp4'); await MR.guardarObjeto(`${pre}${uuid}.jpg`, jpg, 'image/jpeg'); }
      const id = (await q1(`insert into business_videos (business_id, city_id, url, poster_url, seconds, width, height, bytes, status, uploaded_by, reviewed_by, reviewed_at, sha_mp4, sha_portada, privado_at, copia_publica_at, publico_at, oculto_at, oculto_motivo, reject_reason, sha_origen)
        values ($1, 'hzl', $2, $3, 12, 320, 240, $4, $5, $6, null, case when $5 in ('aprobado', 'rechazado', 'oculto') then now() end, $7, $8, case when $9 then null else now() end, case when $9 then now() end, case when $9 and $5 = 'aprobado' then now() end, case when $5 = 'oculto' then now() end, case when $5 = 'oculto' then 'x' end, case when $5 = 'rechazado' then 'Se ve mal: borroso, oscuro o de lado.' end, $10) returning id::text`,
        [b, `/medios/v/${uuid}.mp4`, `/medios/v/${uuid}.jpg`, mp4.length, status, o.subio ?? duena, o.antes ? null : sha(mp4), o.antes ? null : sha(jpg), !!o.antes, o.origen ?? null])).id;
      const caso = status === 'revision' ? (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, status, reason) values ('medios', 'business_video', $1, $2, 'hzl', 'open', 'Video de presentación') returning id::text`, [id, b])).id : null;
      const x = { id, uuid, mp4, jpg, b, caso }; CON.push(x); return x;
    };
    const publico = async (v) => { const r = []; for (const e of ['mp4', 'jpg']) r.push((await delAlmacen(`/v/${v.uuid}.${e}`)).s); return r.join(); };
    const original = async (v) => { const m = await hay(`privado/v/${v.uuid}.mp4`), j = await hay(`privado/v/${v.uuid}.jpg`); return !!m && !!j && m.equals(v.mp4) && j.equals(v.jpg); };
    const puesto = async (v) => { const m = await delAlmacen(`/v/${v.uuid}.mp4`), j = await delAlmacen(`/v/${v.uuid}.jpg`); return m.s === 200 && j.s === 200 && m.b.equals(v.mp4) && j.b.equals(v.jpg) && await original(v); };
    const fuera = async (v) => (await publico(v)) === '404,404' && await original(v);
    const enPagina = async (b) => (await VN.videosVivos([b])).get(b) ?? null;
    const fila = (v) => q1(`select * from business_videos where id = $1`, [v.id]);
    const como = async (s, f) => { SESION.staff = s; try { return await f(); } finally { SESION.staff = null; } };
    equipo('5705550188'); const deTel = async (x) => (await q1(`select id::text from users where phone = $1`, [`+1${x}`])).id, ANA = await deTel('5705550199'), BETO = await deTel('5705550188');
    const admin = staffDe(ANA, ['neg:ver', 'neg:retirar', 'cola'], [], 'admin');
    const decidir = (v, a, m = '') => como(admin, () => AC.decidirVideo(v.caso, a, m));

    const lector = staffDe(eq, ['neg:ver', 'neg:retirar', 'cola'], [], 'soporte');
    const retener = (v, m = 'Motivo interno de prueba') => como(lector, () => AC.retenerPorMenores(v.caso, m));
    const pedir = async (v, ext = 'mp4', { yo = null, st = null } = {}) => { SESION.yo = yo ? await q1(`select * from users where id = $1`, [yo]) : null; SESION.staff = st; try { return await VER.GET(new NextRequest(`http://x/api/medios/video/${v.id}/${ext}`), { params: Promise.resolve({ id: v.id, archivo: ext }) }); } finally { SESION.yo = null; SESION.staff = null; } };
    const legal = (id, st) => como(st, () => LEGAL.GET(new NextRequest(`http://x/api/medios/legal/${id}`), { params: Promise.resolve({ id }) }));
    const rets = (dueno) => qs(`select r.id::text, r.sha256, r.estado, r.origen, r.huellas, r.video_antes, r.copia_sha256, r.copiada_at is not null as copiada, r.datos_cifrados is not null as datos, r.quien_subio::text as quien, r.fuera_at is not null as fuera, r.owner_id, r.media_id::text as media
      from retencion_legal r where r.owner_kind = 'video' and r.owner_id = $1 order by r.puesta_at desc, r.id`, [dueno]);
    const rv = async (v) => (await rets(v.id))[0];
    const abierta = async (id) => { const b = await hay(`privado/legal/${id}.jpg`); return b && CI.descifrarAparte(b, id); };
    const casoLegal = async (s) => (await qs(`select q.id::text, q.status, q.subject_id as ret from queue_items q join retencion_legal r on r.id::text = q.subject_id where q.subject_kind = 'retencion_legal' and r.sha256 = $1 order by q.id desc`, [s]));
    const hint = async (s, v) => { try { await q(s, v); return 'pasó'; } catch (e) { return e.hint ?? e.message; } };
    const subir = async (b, uid, datos) => { SESION.yo = await q1(`select * from users where id = $1`, [uid]); const f = new FormData(); f.append('video', new Blob([datos], { type: 'video/mp4' }), 'x.mp4');
      try { const r = await SUBIR.POST(new NextRequest(`http://x/api/negocio/video?negocio=${b}`, { method: 'POST', body: f })), t = await r.text(); return { s: r.status, t, todo: JSON.stringify([r.status, [...r.headers], t]) }; } finally { SESION.yo = null; } };
    const patron = (semilla) => { const F = path.join(ENT.S, `vre-${suf}-${semilla}.mp4`); execSync(`ffmpeg -loglevel error -y -f lavfi -i testsrc=size=320x240:rate=15 -vf noise=alls=20:all_seed=${crypto.randomInt(1e9)} -t 4 -pix_fmt yuv420p -c:v libx264 ${F}`); const b = fs.readFileSync(F); fs.unlinkSync(F); return b; };
    const deSubida = async (b) => { const f = await q1(`select *, id::text as id from business_videos where business_id = $1 order by business_videos.id desc limit 1`, [b]), u = VA.uuidDeVideo(f.url); USADAS.add(u);
      return { id: f.id, uuid: u, b, mp4: await hay(`privado/v/${u}.mp4`), jpg: await hay(`privado/v/${u}.jpg`), caso: (await q1(`select id::text from queue_items where subject_kind = 'business_video' and subject_id = $1 and status = 'open'`, [f.id]))?.id }; };
    const cuantos = async (b) => (await q1(`select count(*)::int as n from business_videos where business_id = $1`, [b])).n;
    const propio = async () => { const u = await cuenta('Quien'); return { u, b: await negocio({ owner_user_id: u }) }; };
    const decidirCaso = (caso, que, destino, st = admin) => como(st, () => AC.decidirRetencion(caso, que, 'Motivo de prueba', destino ?? null));

    const barrer = async () => { for (let i = 0; i < 6; i++) await RL.barrerRetenciones().catch(() => {}); }; // lo de otras corridas no cuenta aquí
    const salud = () => { try { return JSON.parse(execSync(`curl -s -m 3 127.0.0.1:${ENT.P.video}/salud`).toString()).ok === true; } catch { return false; } };
    if (!salud()) { svc = spawn('python3', ['-I', ENT.RAIZ + '/services/video/app.py'], { env: { ...process.env, PUERTO: String(ENT.P.video) }, stdio: 'ignore' }); for (let i = 0; i < 40 && !salud(); i++) await new Promise((r) => setTimeout(r, 500)); }

    console.log('V12 · Retener');
    const P1 = await propio(), F1 = patron(40), s1 = await subir(P1.b, P1.u, F1), v1 = await deSubida(P1.b); ok(s1.s === 200 && !!v1.caso, `el video entra (${s1.s} ${s1.t.slice(0, 80)})`);
    CORTE.aparte = true; const m0 = await retener(v1); CORTE.aparte = false;
    ok(!m0.ok && (await fila(v1)).status === 'revision' && !(await rv(v1)) && (await q1(`select status from queue_items where id = $1`, [v1.caso])).status === 'open', 'sin su copia no se confirma: sigue en revisión, sin retención y con su caso abierto');
    AVISOS.length = 0; AUD.length = 0;
    const m1 = await retener(v1), r1 = await rv(v1), f1 = await fila(v1);
    ok(m1.ok && f1.status === 'rechazado' && r1?.estado === 'sin_confirmar' && r1.origen === 'equipo' && r1.quien === P1.u && r1.video_antes === 'revision', `rechazado y con su retención (${JSON.stringify(m1)})`);
    ok([sha(F1), sha(v1.mp4), sha(v1.jpg)].every((x) => r1.huellas.includes(x)), 'la retención guarda sus tres huellas');
    ok(r1.copiada && r1.copia_sha256 === sha(v1.mp4) && (await abierta(r1.id))?.equals(v1.mp4), 'su copia aparte va cifrada y abre igual al original, con el mismo formato que una foto');
    const d1 = JSON.parse(String(CI.descifrarAparte((await qs(`select datos_cifrados as d from retencion_legal where id = $1`, [r1.id]))[0].d, `datos:${r1.id}`)));
    ok(r1.datos && JSON.stringify(d1).includes(P1.u), 'los datos de la cuenta, cifrados');
    ok((await casoLegal(r1.sha256)).filter((x) => x.status === 'open').length === 1 && await fuera(v1) && r1.fuera, 'abre un caso del Admin; las dos direcciones dan 404 y su original sigue en su sitio');
    const p1 = await VN.videoPanel(P1.b), todo1 = JSON.stringify([p1, AVISOS, f1.reject_reason, f1.motivo_codigo, AUD]);
    ok(p1.rechazado?.motivo.es === "no cumple las reglas de To'Latino" && AVISOS.some((x) => x.b === P1.b && x.tpl === 'biz_video_no') && !/menores|retenid|protecci/i.test(todo1), `quien subió lee lo de cualquier video que no cumple las reglas (${JSON.stringify(p1.rechazado)})`);
    const Pd = await propio(), vd = await video(Pd.b, 'revision', { subio: Pd.u }); await como(lector, () => AC.decidirVideo(vd.caso, 'rechazar', 'Tiene desnudez o contenido sexual.')); const pd = await VN.videoPanel(Pd.b);
    ok(JSON.stringify(pd.rechazado?.motivo) === JSON.stringify(p1.rechazado?.motivo), 'igual, letra por letra, que el de otro rechazo grave');

    console.log('V13 · Los demás con ese contenido');
    const B13 = await negocio(), B13b = await negocio(), B13c = await negocio(), B13d = await negocio({ owner_user_id: BETO }), v13 = await video(B13, 'revision', { origen: sha(crypto.randomBytes(9)) }), mp = v13.mp4, h13 = await fila(v13);
    const a13 = await video(B13b, 'revision', { mp4: mp }); await decidir(a13, 'aprobar'); const o13 = await video(B13c, 'oculto', { origen: h13.sha_origen }), j13 = await video(B13d, 'aprobado', { jpg: v13.jpg }); await VA.conciliarVideo(j13.id);
    ok(await puesto(a13) && await puesto(j13), 'dos con ese contenido están publicados');
    ok((await retener(v13)).ok, 'se retiene uno'); const G13 = []; for (const v of [v13, a13, o13, j13]) G13.push({ st: (await fila(v)).status, r: await rv(v), f: await fuera(v), c: (await abierta((await rv(v))?.id))?.equals(v.mp4) });
    ok(G13.every((x) => x.st === 'rechazado' && x.r?.copiada && x.f && x.c) && new Set(G13.map((x) => x.r.sha256)).size === 1, `los cuatro (mismo MP4, mismo archivo y misma portada) quedan retenidos con su copia y fuera (${G13.map((x) => x.st)})`);
    ok((await casoLegal(G13[0].r.sha256)).length === 1, 'en un solo caso');
    const L13 = await lisa(), n1 = await video(await negocio(), 'revision', { jpg: L13 }), n2 = await video(await negocio(), 'revision', { jpg: L13 }); await retener(n1);
    ok((await fila(n1)).status === 'rechazado' && (await fila(n2)).status === 'revision' && !(await rv(n2)), 'una portada lisa no junta videos distintos');

    console.log('V14 · No vuelve');
    for (const st of ['aprobado', 'revision', 'oculto']) ok((await hint(`update business_videos set status = $2, reviewed_at = case when $2 = 'revision' then null else now() end, oculto_at = now(), oculto_motivo = 'x' where id = $1`, [a13.id, st])) === 'foto_retenida', `la base niega volver a «${st}»`);
    ok((await hint(`update business_videos set publico_at = now() where id = $1`, [a13.id])) === 'foto_retenida', 'la base niega anotarlo como publicado');
    ok((await hint(`insert into business_videos (business_id, city_id, url, poster_url, seconds, width, height, bytes, status, uploaded_by, sha_mp4) values ($1, 'hzl', $2, $2, 3, 320, 240, 9, 'revision', $3, $4)`, [B13, `/medios/v/${crypto.randomUUID()}.mp4`, duena, sha(mp)])) === 'foto_retenida', 'la base niega una fila nueva con ese contenido');
    ok(!(await decidir(v13, 'aprobar')).ok && !(await como(admin, () => AN.videoOcultar(B13c, o13.id, false, 'motivo de prueba'))).ok, 'aprobar desde la cola y restaurar desde su 360° contestan que no');
    await como(admin, () => AN.cambiarEstado(B13b, 'hidden', 'motivo de prueba')); await como(admin, () => AN.restaurar(B13b, 'motivo de prueba')); ok(await fuera(a13) && !(await enPagina(B13b)), 'el negocio se reactiva: el video no');
    // Uno que se subió antes de tener sus huellas: se saben después de retener ese contenido.
    const t14 = await video(await negocio(), 'revision', { mp4: mp }).catch((e) => e.hint); ok(t14 === 'foto_retenida', 'ni por una fila armada aparte');
    const sinH = async (st) => { const v = await video(await negocio(), st); await q(`update business_videos set sha_mp4 = $2 where id = $1`, [v.id, sha(mp)]); return v; };
    const x14 = await sinH('revision'), rx = await decidir(x14, 'aprobar'), y14 = await sinH('oculto'), ry = await como(admin, () => AN.videoOcultar(y14.b, y14.id, false, 'motivo de prueba'));
    ok(!rx.ok && /quedó rechazado/.test(rx.mensaje) && (await fila(x14)).status === 'rechazado' && !!(await rv(x14))?.copiada, `aprobar uno cuya huella se supo después: rechazado y retenido (${rx.mensaje})`);
    ok(!ry.ok && /quedó rechazado/.test(ry.mensaje) && (await fila(y14)).status === 'rechazado' && !!(await rv(y14))?.copiada, 'restaurarlo, igual');
    const z14 = await sinH('aprobado'); await barrer(); ok((await fila(z14)).status === 'rechazado' && !!(await rv(z14))?.copiada && await fuera(z14), 'y el barrido hace lo mismo con el que ya se veía');

    console.log('V15 · Barridos, cierre y borrado de la cuenta');
    const sigue = async (v) => { const r = await rv(v); return await original(v) && (await abierta(r.id))?.equals(v.mp4) === true && r.datos; };
    await q(`update business_videos set conciliar_desde = now() where id = any ($1::bigint[])`, [[v1.id, a13.id]]); await VA.barrerVideos(); await barrer(); await como(admin, () => AN.cambiarEstado(B13b, 'closed', 'motivo de prueba'));
    ok(await sigue(a13) && await sigue(v1), 'los barridos y el cierre del negocio no tocan su original ni su copia');
    ok((await MR.borrarObjeto(`privado/legal/${r1.id}.jpg`)) === 'retenida' && (await MR.guardarObjeto(`privado/legal/${r1.id}.jpg`, Buffer.from('x'), 'image/jpeg').then(() => 'pasó', () => 'no')) === 'no' && (await MR.guardarArchivo(`privado/legal/${r1.id}.jpg`, __filename, 'image/jpeg').then(() => 'pasó', () => 'no')) === 'no', 'por la vía general no se borra ni se escribe');
    await q(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = $1`, [P1.u]); const pg = await PG.purgarCuenta(P1.u); ok(pg.ok, `la purga de la cuenta termina (${JSON.stringify(pg).slice(0, 160)})`);
    ok(await sigue(v1) && (await q1(`select status from business_videos where id = $1`, [v1.id])).status === 'rechazado', 'se borró la cuenta de quien lo subió: su original, su copia y los datos siguen');

    console.log('V16 · Se sube otra vez');
    const P16 = await propio(), basura = await subir(P16.b, P16.u, crypto.randomBytes(200_000)), igual = await subir(P16.b, P16.u, F1); ok(basura.s === 415 && igual.todo === basura.todo, `el mismo archivo desde otra cuenta: la respuesta de un archivo que no es un video, letra por letra (${igual.t})`);
    const c16 = async (b) => qs(`select r.id::text, r.quien_subio::text as quien, r.copiada_at is not null as copiada, r.copia_sha256, r.datos_cifrados is not null as datos, r.sha256 from retencion_legal r where r.owner_kind = 'video' and r.owner_id like $1 order by r.puesta_at`, [`negocio/${b}/%`]);
    const e16 = await c16(P16.b); ok(e16.length === 1 && e16[0].quien === P16.u && e16[0].copiada && e16[0].datos && e16[0].sha256 === r1.sha256 && sha(await abierta(e16[0].id)) === e16[0].copia_sha256, 'queda retenido con quien lo subió y su copia aparte, en el mismo contenido');
    const P16b = await propio(), proc = await subir(P16b.b, P16b.u, v1.mp4); ok(proc.todo === basura.todo && (await c16(P16b.b)).length === 1, 'el MP4 procesado, igual');
    const pan = JSON.stringify([await VN.videoPanel(P16.b), await VN.videoPanel(P16b.b), await cuantos(P16.b), AVISOS.filter((x) => x.b === P16.b || x.u === P16.u)]), PV = await propio();
    ok(pan === JSON.stringify([await VN.videoPanel(PV.b), await VN.videoPanel(PV.b), 0, []]), 'en su panel no aparece nada y no hay aviso');
    ok((await q1(`select count(*)::int as n from media where owner_kind = 'video' and uploaded_by is not null`)).n === 0, 'ninguna fila lleva a quien la subió');

    console.log('V17 · Rechazado por un motivo grave, sin retención');
    for (const [i, m] of [[90, 'Tiene desnudez o contenido sexual.'], [150, 'Tiene violencia gráfica.']]) {
      const A = await propio(), F = patron(i); await subir(A.b, A.u, F); const v = await deSubida(A.b); await como(lector, () => AC.decidirVideo(v.caso, 'rechazar', m)); const cod = (await fila(v)).motivo_codigo;
      const B = await propio(), r = await subir(B.b, B.u, F); ok(['desnudez', 'violencia'].includes(cod) && r.todo === basura.todo && (await cuantos(B.b)) === 0 && !(await c16(B.b)).length && !(await rv(v)), `${cod}: la misma respuesta y ninguna retención`);
    }
    const A17 = await propio(), F17 = patron(200); await subir(A17.b, A17.u, F17); await como(lector, async () => AC.decidirVideo((await deSubida(A17.b)).caso, 'rechazar', 'Tiene música de otros artistas.')); const B17 = await propio(); ok((await subir(B17.b, B17.u, F17)).s === 200, 'otro motivo no impide subirlo');

    console.log('V18 · Se retiene mientras otro sube lo mismo');
    const v18 = await deSubida(B17.b), P18 = await propio(); let esperaba = false, sale18 = null;
    await D.tx(async (c) => {
      const h18 = await fila(v18); await RV.candadosVideo(c, [h18.sha_origen, h18.sha_mp4, h18.sha_portada]);
      sale18 = subir(P18.b, P18.u, F17).catch((e) => ({ todo: String(e) })); // pasa la primera mirada y llega a su transacción
      for (let i = 0; i < 240 && !esperaba; i++) { await new Promise((r) => setTimeout(r, 250)); esperaba = (await q1(`select count(*)::int as n from pg_stat_activity where wait_event = 'advisory' and query ilike '%retencion_candados%' and datname = current_database()`)).n > 0; }
      await ACC.ponerAcceso(c, { equipo: eq }); await RV.retenerVideo(c, eq, { video: v18.id });
    });
    const f18 = await sale18; ok(esperaba && f18.todo === basura.todo && (await cuantos(P18.b)) === 0 && (await c16(P18.b))[0]?.copiada === true, 'esperó, lo volvió a mirar, contesta igual y queda retenido');

    console.log('V19 · El Admin levanta o confirma');
    const c1 = (await casoLegal(r1.sha256)).find((x) => x.status === 'open'); ok(!(await decidirCaso(c1.id, 'levantar', 'bien', lector)).ok && (await rv(v1)).estado === 'sin_confirmar', 'quien no es Admin no lo decide');
    const lv = async (B, st, destino, antes = null) => { const F = crypto.randomBytes(200_000), v = await video(B, st === 'aprobado' ? 'revision' : st, { mp4: F }); if (st === 'aprobado') await decidir(v, 'aprobar'); if (v.caso && st === 'revision') await retener(v); else await como(lector, () => AN.videoRetener(B, v.id, 'Motivo de prueba')); const r = await rv(v); if (antes) await antes(); const x = await decidirCaso((await casoLegal(r.sha256)).find((y) => y.status === 'open').id, 'levantar', destino); return { v, r, x }; };
    const e19 = async (v) => (await q(`select id::text from queue_items where subject_kind = 'business_video' and subject_id = $1 and status = 'open'`, [v.id])).length, no19 = async (v) => (await q1(`select video_no_se_acepta(array[$1]) as m`, [sha(v.mp4)])).m;
    const L1 = await lv(await negocio(), 'revision', 'bien'); ok(L1.x.ok && (await fila(L1.v)).status === 'revision' && (await e19(L1.v)) === 1 && (await no19(L1.v)) === null && await fuera(L1.v), `«bien»: vuelve a la cola de revisión, y se puede volver a subir (${JSON.stringify(L1.x)})`);
    ok((await decidir({ caso: (await q1(`select id::text from queue_items where subject_kind = 'business_video' and subject_id = $1 and status = 'open'`, [L1.v.id])).id }, 'aprobar')).ok && await puesto(L1.v), 'y desde ahí una persona lo puede aprobar');
    const L2 = await lv(await negocio(), 'aprobado', 'bien'); ok((await fila(L2.v)).status === 'revision' && await fuera(L2.v) && !(await enPagina(L2.v.b)), 'uno que estaba publicado vuelve a revisión, nunca directo a la página');
    const L2o = await lv(await negocio(), 'oculto', 'bien'); ok((await fila(L2o.v)).status === 'revision', 'uno oculto, igual');
    const B3 = await negocio(), L3 = await lv(B3, 'revision', 'bien', () => video(B3)); ok(L3.x.ok && (await fila(L3.v)).status === 'rechazado' && (await e19(L3.v)) === 0, 'si ya hay otro en revisión, sigue rechazado');
    const L4 = await lv(await negocio(), 'revision', 'regla'); ok(L4.x.ok && (await fila(L4.v)).status === 'rechazado' && (await e19(L4.v)) === 0 && (await no19(L4.v)) !== null, '«regla»: sigue rechazado y no se acepta otra vez');
    await barrer(); for (const [L, m] of [[L1, 'bien'], [L4, 'regla']]) { const r = await rv(L.v); ok(r.estado === 'levantada' && !r.datos && !(await hay(`privado/legal/${r.id}.jpg`)) && await original(L.v), `${m}: salen su copia aparte y los datos; su original se queda`); }
    const Pr = await propio(), Fr = patron(250); await subir(Pr.b, Pr.u, Fr); const vr = await deSubida(Pr.b); await retener(vr); const Pq = await propio(); await subir(Pq.b, Pq.u, Fr); ok(!(await cuantos(Pq.b)), 'retenido: no se acepta'); await decidirCaso((await casoLegal((await rv(vr)).sha256)).find((x) => x.status === 'open').id, 'levantar', 'bien');
    ok((await subir(Pq.b, Pq.u, Fr)).s === 200 && (await cuantos(Pq.b)) === 1, 'levantado con «bien»: la misma subida se acepta');
    const k1 = await decidirCaso(c1.id, 'confirmar'); ok(k1.ok && (await rv(v1)).estado === 'confirmada' && (await hint(`update business_videos set status = 'revision', reviewed_at = null, reject_reason = null where id = $1`, [v1.id])) === 'foto_retenida', `confirmar: queda conservado y no vuelve (${JSON.stringify(k1)})`);

    console.log('Los archivos guardados al lado');
    const vl = await video(await negocio()), otro = crypto.randomBytes(5000), nl = `${sha(otro).slice(0, 16)}.mp4`; await MR.guardarObjeto(`privado/v/${vl.uuid}.${nl}`, otro, 'video/mp4'); await retener(vl); const rl = (await rets(`${vl.id}/${nl}`))[0], r0 = await rv(vl);
    ok(rl?.copiada && rl.sha256 === r0.sha256 && (await abierta(rl.id))?.equals(otro) && (await abierta(r0.id))?.equals(vl.mp4), 'cada archivo guardado al lado de su original se conserva también');
    const cl = await RD.casoLegal(ANA, (await casoLegal(r0.sha256))[0].ret), cual = cl.id === r0.id ? rl.id : r0.id; ok(cl.tipo === 'mp4' && cl.otras.length === 1 && cl.otras[0].id === cual, 'el caso del Admin los ofrece todos');
    // Uno publicado cuyo original no es el de su huella: al sacarlo se guarda el que estaba a la vista, y ese también se conserva.
    const vp = await video(await negocio()); await decidir(vp, 'aprobar'); const cambiado = crypto.randomBytes(7000); await MR.guardarObjeto(`privado/v/${vp.uuid}.mp4`, cambiado, 'video/mp4'); await como(lector, () => AN.videoRetener(vp.b, vp.id, 'Motivo de prueba'));
    const rp = (await rets(`${vp.id}/${sha(vp.mp4).slice(0, 16)}.mp4`))[0]; ok((await publico(vp)) === '404,404' && rp?.copiada && (await abierta(rp.id))?.equals(vp.mp4) && (await abierta((await rv(vp)).id))?.equals(cambiado) && (await rv(vp)).fuera, 'lo que se guardó al sacarlo de lo público, también');
    const u9 = AVISOS.filter((x) => x.b === vp.b).map((x) => x.tpl); ok(u9.includes('biz_video_oculto'), 'el dueño de uno publicado recibe el aviso de uno oculto');
    await q(`update video_pasadas set termino_at = coalesce(termino_at, now()), empezo_at = now() - interval '2 hours', aviso_at = coalesce(aviso_at, now())`); await VA.barrerVideos({ ahora: Date.now() + 2 * 3600_000, presupuestoMs: 60_000 });
    ok(!(await qs(`select 1 from video_sin_explicar where resuelto_at is null and (clave like $1 or clave like $2)`, [`%${vl.uuid}%`, `%${vp.uuid}%`])).length, 'la revisión del almacén los da por explicados');

    console.log('Lo que lee el dueño, según cómo estaba');
    const panel = async (b) => { const p = await VN.videoPanel(b); return JSON.stringify([p.aprobado, p.revision, p.rechazado?.motivo ?? null, p.oculto?.motivo ?? null]); };
    const deUno = async (b, id) => como(lector, () => AN.videoRetener(b, id, 'Motivo de prueba'));
    const A1 = await video(await negocio()), A2 = await video(await negocio()); await decidir(A1, 'aprobar'); await decidir(A2, 'aprobar');
    await deUno(A1.b, A1.id); await como(lector, () => AN.videoOcultar(A2.b, A2.id, true, "Tiene contenido que no se permite en To'Latino."));
    ok((await fila(A1)).status === 'rechazado' && (await fila(A2)).status === 'oculto' && (await panel(A1.b)) === (await panel(A2.b)) && !!(await VN.videoPanel(A1.b)).oculto, `uno publicado: su panel dice lo mismo que con uno oculto (${await panel(A1.b)})`);
    await q(`update business_videos set reviewed_at = now() - interval '40 days', oculto_at = now() - interval '40 days' where id in ($1, $2)`, [A1.id, A2.id]); ok((await panel(A1.b)) === (await panel(A2.b)), 'y pasados 30 días, también');
    const A3 = await video(await negocio(), 'oculto'); await q(`update business_videos set oculto_motivo = 'Tiene música de otros artistas.', motivo_codigo = 'otro' where id = $1`, [A3.id]);
    const a3 = JSON.stringify(await VN.videoPanel(A3.b)), av3 = AVISOS.length; await deUno(A3.b, A3.id); ok((await rv(A3)).copiada && JSON.stringify(await VN.videoPanel(A3.b)) === a3 && !AVISOS.slice(av3).some((x) => x.b === A3.b), 'uno que ya estaba oculto: su panel no cambia y no recibe nada');
    for (const st of ['quitado', 'reemplazado', 'rechazado']) {
      const x = await video(await negocio()); if (st === 'rechazado') await decidir(x, 'rechazar', 'Tiene música de otros artistas.'); else await q(`update business_videos set status = $2, ended_at = now() where id = $1`, [x.id, st]);
      const a = JSON.stringify(await VN.videoPanel(x.b)), n = AVISOS.length, m = await deUno(x.b, x.id), r = await rv(x), f = await fila(x);
      ok(m.ok && f.status === st && r?.copiada && (await abierta(r.id))?.equals(x.mp4) && (await casoLegal(r.sha256)).length === 1 && JSON.stringify(await VN.videoPanel(x.b)) === a && !AVISOS.slice(n).some((y) => y.b === x.b), `uno ${st} también se retiene, y su panel no cambia (${JSON.stringify(m)})`);
      const otra = await deUno(x.b, x.id); ok(JSON.stringify(otra) === JSON.stringify(m) && (await rets(x.id)).length === 1 && (await casoLegal(r.sha256)).length === 1, 'otra vez: lo mismo, sin otra retención ni otro caso');
    }

    console.log('Lo que se retuvo por una foto, y lo que ya no está retenido');
    const foto = async (dueno, h) => { const id = crypto.randomUUID(), u = `/medios/n/${id}.jpg`; await MR.guardarObjeto(`n/${id}.jpg`, h.b, 'image/jpeg'); await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256) values ($1, 'business', $2, $3, 64, 48, $4, 'visible', $5, $6)`, [id, dueno, u, duena, h.b.length, sha(h.b)]);
      const cid = (await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ('medios', 'media', $1, 'hzl') returning id::text`, [id])).id, r = await como(lector, () => AC.retenerPorMenores(cid, 'Motivo interno de prueba')); if (!r.ok) throw new Error(`foto: ${r.mensaje}`); return (await casoLegal(sha(h.b)))[0]; };
    const vf = await video(await negocio()); await decidir(vf, 'aprobar'); await foto(await negocio(), { b: vf.jpg }); await barrer(); ok((await fila(vf)).status === 'rechazado' && (await rv(vf))?.copiada && await fuera(vf), 'un video con la misma imagen que una foto retenida: el barrido lo retiene');
    const vs = await video(await negocio()); ok(!(await ACC.txAcceso(S, (c) => RV.retenerVideo(c, null, { video: vs.id }))).length && (await fila(vs)).status === 'revision' && !(await rv(vs)), 'el sistema no retiene por su cuenta algo que ya no está retenido');
    const cBeto = await foto(await negocio({ owner_user_id: BETO }), { b: await dibujo() });

    console.log('V20 · V21 · V23 · Quién lo ve');
    const cuerpo = async (r) => ({ s: r.status, cc: r.headers.get('cache-control'), b: Buffer.from(await r.arrayBuffer()) }), base404 = await cuerpo(await pedir({ id: '999999999' }));
    for (const [w, o] of [['quien lo subió', { yo: P1.u }], ['anónimo', {}], ['el equipo', { st: lector }], ['un Admin, por la ruta de siempre', { st: admin }]]) for (const e of ['mp4', 'jpg']) { const x = await cuerpo(await pedir(v1, e, o)); ok(x.s === 404 && x.b.equals(base404.b) && x.cc === 'private, no-store', `${w} · ${e}: el 404 de siempre`); }
    const L0 = await cuerpo(await legal(crypto.randomUUID(), admin)); for (const [w, st] of [['sin sesión de equipo', null], ['quien no es Admin', lector]]) { const x = await cuerpo(await legal(r1.id, st)); ok(x.s === 404 && x.b.equals(L0.b) && x.cc === 'private, no-store', `su caso · ${w}: 404`); }
    AUD.length = 0; const xa = await legal(r1.id, admin), ca = await cuerpo(xa); ok(ca.s === 200 && ca.b.equals(v1.mp4) && xa.headers.get('content-type') === 'video/mp4' && ca.cc === 'private, no-store' && AUD.filter((x) => x.action === 'fotos.caso.ver').length === 1, 'el Admin, en su caso: entero, sin guardarse y con un renglón de auditoría');
    const suyo = staffDe(BETO, [], [], 'admin'); ok((await legal((await rv(v13)).id, suyo)).status === 404, 'si es de su negocio, no');
    const c13 = (await casoLegal(G13[0].r.sha256)).find((x) => x.status === 'open'); ok(!(await decidirCaso(c13.id, 'levantar', 'bien', suyo)).ok && (await rv(v13)).estado === 'sin_confirmar', 'ni lo decide');
    const dan = await hay(`privado/legal/${r0.id}.jpg`), mal = Buffer.from(dan); mal[mal.length - 9] ^= 1; const tmp = path.join(ENT.S, `vre-${suf}.bin`); fs.writeFileSync(tmp, mal); await MR.guardarCopiaAparteArchivo(r0.id, tmp); AUD.length = 0;
    ok((await cuerpo(await legal(r0.id, admin))).s === 404 && !AUD.length, 'una copia dañada no sale'); fs.writeFileSync(tmp, dan); await MR.guardarCopiaAparteArchivo(r0.id, tmp); fs.unlinkSync(tmp); ok((await cuerpo(await legal(r0.id, admin))).s === 200, 'la buena, sí');
    const lista = async (st) => JSON.stringify(await como(st, () => CO.caso(st, (c13.id)))).includes('"legal":{'); ok(await lista(admin) && !(await lista(lector).catch(() => false)), 'el caso lo ve solo un Admin');
    for (const [cual, idc] of [['un video', c13.id], ['una foto', cBeto.id]]) {
      const K = await como(suyo, () => CO.caso(suyo, idc)), T = await como(suyo, () => AC.tomarCaso(idc)), K2 = await como(admin, () => CO.caso(admin, idc));
      ok(K?.suyoN === true && K.legal === null && !T.ok && !(await q1(`select assigned_to from queue_items where id = $1`, [idc])).assigned_to, `${cual} de su negocio: el caso no le dice nada y no lo toma`); ok(K2.suyoN === false && !!K2.legal, 'otro Admin, sí');
    }

    console.log('V24 · 200 MB');
    const v24 = await video(await negocio()), G = path.join(ENT.S, `vre-${suf}-200.bin`), fdw = fs.openSync(G, 'w'), H = crypto.createHash('sha256');
    for (let i = 0; i < 200; i++) { const t = crypto.randomBytes(1 << 20); H.update(t); fs.writeSync(fdw, t); } fs.closeSync(fdw); const h24 = H.digest('hex');
    await MR.guardarArchivo(`privado/v/${v24.uuid}.mp4`, G, 'video/mp4', h24); fs.unlinkSync(G); await q(`update business_videos set sha_mp4 = $2 where id = $1`, [v24.id, h24]);
    const pico = async (f) => { global.gc?.(); fs.writeFileSync('/proc/self/clear_refs', '5'); const b = process.memoryUsage().rss; await f(); return (Number(/VmHWM:\s+(\d+)/.exec(fs.readFileSync('/proc/self/status', 'utf8'))[1]) * 1024 - b) / 1048576; };
    let m24 = null; const t0 = Date.now(), pr = await pico(async () => { m24 = await retener(v24); }), seg = (Date.now() - t0) / 1000, r24 = await rv(v24); ok(m24.ok && r24.copia_sha256 === h24, `retener 200 MB tarda ${seg.toFixed(1)} s`);
    const pv = await pico(async () => { const r = await legal(r24.id, admin), x = crypto.createHash('sha256'); for await (const t of r.body) x.update(t); if (x.digest('hex') !== h24) throw new Error('bytes distintos'); });
    const pb = await pico(async () => { await q(`update retencion_legal set vista_at = now() - interval '9 days' where id = $1`, [r24.id]); await barrer(); });
    const TOPE = 60; ok(pr < TOPE && pv < TOPE && pb < TOPE, `retener suma ${pr.toFixed(1)} MB, verlo ${pv.toFixed(1)} MB y comprobar su copia ${pb.toFixed(1)} MB (tope ${TOPE})`);
    ok(!fs.readdirSync(require('os').tmpdir()).some((x) => /^tl-video-/.test(x) && fs.existsSync(path.join(require('os').tmpdir(), x, 'claro'))), 'no queda ningún archivo abierto en el disco');
  } catch (e) { fallas++; console.log('  ✗ se detuvo:', e.stack || e); } finally {
    CORTE.copiar = CORTE.borrar = null; CORTE.aparte = false;
    await q(`update business_videos set status = 'quitado', ended_at = now() where business_id like 'vre-%' and status in ('aprobado', 'revision', 'oculto')`).catch(() => {});
    await q(`update queue_items set status = 'decided', decision = 'quitado', decided_at = now() where subject_kind = 'business_video' and business_id like 'vre-%' and status = 'open'`).catch(() => {});
    await q(`update queue_items q set status = 'decided', decision = 'confirmar', decided_at = now() where q.subject_kind = 'retencion_legal' and q.status = 'open' and exists (select 1 from retencion_legal r where r.id::text = q.subject_id and r.owner_kind = 'video')`).catch(() => {});
    await q(`update business_members set status = 'removed' where business_id like 'vre-%' and user_id = (select id from users where phone = '+15705550188')`).catch((e) => console.log(String(e)));
    await q(`update businesses set owner_user_id = null where id like 'vre-%' and owner_user_id = (select id from users where phone = '+15705550188')`).catch((e) => console.log(String(e)));
    await q(`update businesses set status = 'closed' where id like 'vre-%' and status not in ('closed', 'merged')`).catch(() => {});
    await VA.barrerVideos().catch(() => {});
    await q(`update edge_purges set state = 'hecha', done_at = now(), abiertos = 0 where state = 'pendiente' and path like '/medios/v/%'`).catch(() => {});
    svc?.kill();
    await D.db().end().catch(() => {});
  }
  console.log(fallas ? `\n✗ ${fallas} de ${n}` : `\nOK (${n} comprobaciones)`);
  process.exit(fallas ? 1 : 0);
})();
