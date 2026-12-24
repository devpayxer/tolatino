// Seguridad · S-47 · Un video está en su dirección pública mientras se ve en la página. Con videos NEUTROS (bytes al azar o el patrón de ffmpeg) y el código real
// de la app (pruebas/lib/ts-servidor.cjs › cargarApp) contra la base y el almacén de la corrida; «anónimo» es pedirle el archivo al almacén, que es lo que sirve
// nginx. Las reglas V1–V11 y V20–V28 del encargo, una por una.
// Uso: node pruebas/e2e/video-oculto.cjs. Guardián videoEnSuSitio; al revés: alrevesVideoOculto.
const ENT = require('../lib/entorno.cjs');
require('../lib/base-rota.cjs').devolver();
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre, delAlmacen } = require('../lib/negocio-nuevo.cjs');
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
const MR = cargar('apps/web/lib/medios.ts'), CORTE = { copiar: null, borrar: null, borrados: [], sinEtag: false };
// El almacén real, con un corte a pedido y un almacén que no conserva el ETag al copiar.
const MED = { ...MR, copiarObjeto: async (...a) => { if (CORTE.copiar) throw new Error('corte a propósito'); return MR.copiarObjeto(...a); },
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
const VER = app('apps/web/app/api/medios/video/[id]/[archivo]/route.ts'), SUBIR = app('apps/web/app/api/negocio/video/route.ts');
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

(async () => {
  let svc = null;
  try {
    const suf = crypto.randomBytes(4).toString('hex'), duena = await cuenta('Dueña'), otra = await cuenta('Otra'), eq = await cuenta('Equipo'), con = await cuenta('Con'), sin = await cuenta('Sin');
    let k = 0;
    const negocio = async (o = {}) => { const id = `vid-${suf}-${++k}`; await clonar('businesses', `status = 'active' and city_id = 'hzl'`, { id, name: `Neutro ${suf} ${k}`, slug: id, logo_url: null, phone: null, owner_user_id: duena, ...o });
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]);
      const d = o.owner_user_id === undefined ? duena : o.owner_user_id; if (d) await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'owner', 'Neutra', 'active', '{all}')`, [id, d]);
      return id; };
    /* Un video ya subido: su original en privado/v/ (o, «de antes», sus archivos en v/), con su fila. */
    const video = async (b, status = 'revision', o = {}) => {
      const uuid = o.uuid ?? crypto.randomUUID(), mp4 = o.mp4 ?? crypto.randomBytes(300_000 + crypto.randomInt(5000)), jpg = crypto.randomBytes(9000), pre = o.antes ? 'v/' : 'privado/v/';
      USADAS.add(uuid);
      if (!o.uuid) { await MR.guardarObjeto(`${pre}${uuid}.mp4`, mp4, 'video/mp4'); await MR.guardarObjeto(`${pre}${uuid}.jpg`, jpg, 'image/jpeg'); }
      const id = (await q1(`insert into business_videos (business_id, city_id, url, poster_url, seconds, width, height, bytes, status, uploaded_by, reviewed_by, reviewed_at, sha_mp4, sha_portada, privado_at, copia_publica_at, publico_at, oculto_at, oculto_motivo, reject_reason)
        values ($1, 'hzl', $2, $3, 12, 320, 240, $4, $5, $6, null, case when $5 in ('aprobado', 'rechazado', 'oculto') then now() end, $7, $8, case when $9 then null else now() end, case when $9 then now() end, case when $9 and $5 = 'aprobado' then now() end, case when $5 = 'oculto' then now() end, case when $5 = 'oculto' then 'x' end, case when $5 = 'rechazado' then 'Se ve mal: borroso, oscuro o de lado.' end) returning id::text`,
        [b, `/medios/v/${uuid}.mp4`, `/medios/v/${uuid}.jpg`, mp4.length, status, o.subio ?? duena, o.antes ? null : sha(mp4), o.antes ? null : sha(jpg), !!o.antes])).id;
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
    const admin = staffDe(eq, ['neg:ver', 'neg:retirar', 'cola'], [], 'admin');
    const decidir = (v, a, m = '') => como(admin, () => AC.decidirVideo(v.caso, a, m));

    const pedir = async (v, ext = 'mp4', { yo = null, st = null, h: cab = {}, id } = {}) => { SESION.yo = yo ? await q1(`select * from users where id = $1`, [yo]) : null; SESION.staff = st; try { return await VER.GET(new NextRequest(`http://x/api/medios/video/${id ?? v.id}/${ext}`, { headers: cab }), { params: Promise.resolve({ id: id ?? v.id, archivo: ext }) }); } finally { SESION.yo = null; SESION.staff = null; } };

    console.log('V1 · Recién subido');
    const salud = () => { try { return JSON.parse(execSync(`curl -s -m 3 127.0.0.1:${ENT.P.video}/salud`).toString()).ok === true; } catch { return false; } };
    if (!salud()) { svc = spawn('python3', ['-I', ENT.RAIZ + '/services/video/app.py'], { env: { ...process.env, PUERTO: String(ENT.P.video) }, stdio: 'ignore' }); for (let i = 0; i < 40 && !salud(); i++) await new Promise((r) => setTimeout(r, 500)); }
    const B1 = await negocio(), F = path.join(ENT.S, `vid-${suf}.mp4`);
    execSync(`ffmpeg -loglevel error -y -f lavfi -i testsrc=size=320x240:rate=15 -vf noise=alls=20:all_seed=${crypto.randomInt(1e9)} -t 4 -pix_fmt yuv420p -c:v libx264 ${F}`);
    const entrada = fs.readFileSync(F); fs.unlinkSync(F);
    SESION.yo = await q1(`select * from users where id = $1`, [duena]);
    const fd = new FormData(); fd.append('video', new Blob([entrada], { type: 'video/mp4' }), 'x.mp4');
    const rs = await SUBIR.POST(new NextRequest(`http://x/api/negocio/video?negocio=${B1}`, { method: 'POST', body: fd })), tj = await rs.text();
    ok(rs.status === 200 && JSON.parse(tj).ok, `la subida entra (${rs.status} ${tj.slice(0, 120)})`);
    ok(!/medios|\/v\/|src|poster|\.mp4|\.jpg/.test(tj), 'la respuesta no trae ninguna dirección');
    const f1 = await q1(`select *, id::text as id from business_videos where business_id = $1`, [B1]), u1 = VA.uuidDeVideo(f1.url), v1 = { id: f1.id, uuid: u1, b: B1, mp4: await hay(`privado/v/${u1}.mp4`), jpg: await hay(`privado/v/${u1}.jpg`) }; USADAS.add(u1);
    v1.caso = (await q1(`select id::text from queue_items where subject_kind = 'business_video' and subject_id = $1`, [v1.id])).id;
    ok((await publico(v1)) === '404,404' && !!v1.mp4 && !!v1.jpg, 'las dos direcciones públicas dan 404 y su original está en su sitio privado');
    ok(f1.sha_origen === sha(entrada) && f1.sha_mp4 === sha(v1.mp4) && f1.sha_portada === sha(v1.jpg) && !!f1.privado_at && !f1.publico_at, 'la fila guarda las tres huellas');

    console.log('V2 · V11 · No aprobado, quitado, reemplazado');
    AVISOS.length = 0;
    ok((await decidir(v1, 'rechazar', 'Tiene desnudez o contenido sexual.')).ok && await fuera(v1), 'no aprobado: 404 en las dos y su original intacto');
    const p11 = await VN.videoPanel(B1), a11 = AVISOS.find((x) => x.tpl === 'biz_video_no');
    ok(/no cumple las reglas de To'Latino/i.test(p11.rechazado?.motivo.es ?? '') && !/desnudez/i.test(JSON.stringify(p11)), `el panel dice «${p11.rechazado?.motivo.es}»`);
    ok(/no cumple las reglas de To'Latino/i.test(JSON.stringify(a11?.v)) && !/desnudez/i.test(JSON.stringify(a11?.v)), 'el aviso dice lo mismo');
    ok((await fila(v1)).motivo_codigo === 'desnudez' && /desnudez/.test((await fila(v1)).reject_reason), 'el motivo de verdad queda para el equipo');
    ok(!/src|poster|medios/.test(JSON.stringify(p11)), 'del no aprobado, el panel no trae ninguna dirección');
    const B2 = await negocio(), v2 = await video(B2);
    await decidir(v2, 'rechazar', 'Tiene música de otros artistas.'); ok((await VN.videoPanel(B2)).rechazado?.motivo.es === 'Tiene música de otros artistas.', 'otro motivo se dice tal cual');
    const v2b = await video(B2); ok((await decidir(v2b, 'aprobar')).ok && await puesto(v2b), 'se aprueba uno');
    ok((await AP.videoQuitar(B2)).ok && await fuera(v2b) && !(await enPagina(B2)), 'quitado por el dueño: 404 y su original intacto');

    console.log('V3 · V4 · Aprobar');
    const B3 = await negocio(), v3 = await video(B3);
    const nada3 = await enPagina(B3); ok(!nada3 && !JSON.stringify([...(await VN.videosVivos([B3]))]).includes(v3.uuid), 'en revisión, la página no trae su portada ni sus datos');
    CORTE.copiar = true; const r3 = await decidir(v3, 'aprobar'); CORTE.copiar = null;
    ok(r3.ok && /en cuanto esté listo/.test(r3.mensaje) && (await fila(v3)).status === 'aprobado' && !(await enPagina(B3)) && await fuera(v3), 'la copia falla: queda aprobado y no se muestra');
    await q(`update business_videos set conciliar_desde = now() where id = $1`, [v3.id]); await VA.barrerVideos();
    ok(await puesto(v3) && (await enPagina(B3))?.src === `/medios/v/${v3.uuid}.mp4`, 'la vuelta siguiente lo pone: 200 con los mismos bytes, y la página lo muestra');
    const html = async (b) => { const r = await fetch(`${ENT.B}/n/${b}`); return { s: r.status, t: await r.text() }; };
    let h = await html(B3); ok(h.s === 200 && h.t.includes(v3.uuid), 'la página servida trae el video');

    console.log('V5 · Aprobar otro');
    const v5 = await video(B3); ok(await puesto(v3) && await fuera(v5) && (await enPagina(B3))?.src.includes(v3.uuid), 'el nuevo en revisión no toca al aprobado');
    CORTE.copiar = true; await decidir(v5, 'aprobar'); CORTE.copiar = null;
    ok(await puesto(v3) && (await enPagina(B3))?.src.includes(v3.uuid), 'aprobado sin su copia: sigue el de antes');
    ok((await VA.conciliarVideo(v5.id)) === 'puesto' && await puesto(v5) && await fuera(v3) && (await fila(v3)).status === 'reemplazado' && (await enPagina(B3))?.src.includes(v5.uuid), 'con su copia puesta, sale el nuevo y el de antes queda reemplazado con 404');

    console.log('V6 · El estado del negocio');
    for (const st of ['hidden', 'suspended', 'closed']) {
      ok((await como(admin, () => AN.cambiarEstado(B3, st, 'motivo de prueba', 'otra'))).ok && await fuera(v5) && !(await enPagina(B3)), `${st}: sale`);
      if (st === 'hidden') { h = await html(B3); ok(!h.t.includes(v5.uuid), 'la página servida no trae su portada ni su dirección'); }
      ok((await como(admin, () => AN.restaurar(B3, 'motivo de prueba'))).ok && await puesto(v5) && !!(await enPagina(B3)), 'restaurado: vuelve');
    }
    const B6 = await negocio(), v6 = await video(B6); await decidir(v6, 'aprobar'); const NC = app('apps/web/lib/negocio-cambios.ts');
    const fu = await D.tx((c) => NC.aplicarFusion(c, { queda: B3, dup: B6, aprobo: eq, motivo: 'prueba' })); await VA.conciliarNegocio(B6);
    ok(fu.ok && await fuera(v6), 'fusionado: el del que se cierra sale');

    console.log('V7 · El plan');
    const plan = (p) => q(`update business_stats_cache set plan = $2 where business_id = $1`, [B3, p]);
    await plan('free'); ok(!(await enPagina(B3)), 'sin Pro no se muestra ni un momento'); await VA.barrerVideos(); ok(await fuera(v5), 'y el barrido lo saca');
    const p7 = (await VN.videoPanel(B3)).aprobado, g7 = await pedir(v5, 'mp4', { yo: duena }); ok(p7?.src === `/api/medios/video/${v5.id}/mp4` && g7.status === 200 && Buffer.from(await g7.arrayBuffer()).equals(v5.mp4) && await VN.tieneVideoAprobado(B3), 'sin Pro, el dueño sigue viendo su video guardado en su panel, por la ruta privada');
    ok(!(await VN.tieneVideoAprobado(B2)) && await VN.tieneVideoAprobado(B3), 'el aviso antes de bajar de Pro sale solo a quien tiene un video aprobado');
    await plan('pro'); await VA.barrerVideos(); ok(await puesto(v5) && !!(await enPagina(B3)), 'vuelve a Pro: vuelve');
    const antes7 = (await fila(v5)).publico_at; CORTE.borrados.length = 0; await q(`update business_stats_cache set reviews_count = reviews_count where business_id = $1`, [B3]).catch(() => {}); await VA.barrerVideos();
    ok(String((await fila(v5)).publico_at) === String(antes7) && !CORTE.borrados.some((x) => x.includes(v5.uuid)), 'lo que no cambia el plan no mueve nada');

    console.log('V8 · Quien lo subió cierra su cuenta');
    const B8 = await negocio(), v8 = await video(B8, 'revision', { subio: otra }); await decidir(v8, 'aprobar');
    await q(`update users set status = 'deleted' where id = $1`, [otra]); await VA.barrerVideos(); ok(await puesto(v8) && !!(await enPagina(B8)), 'el video del negocio sigue');

    console.log('V9 · V10 · El equipo lo oculta y lo restaura');
    AVISOS.length = 0; AUD.length = 0;
    ok((await como(admin, () => AN.videoOcultar(B8, v8.id, true, 'Tiene violencia gráfica.'))).ok && await fuera(v8) && !(await enPagina(B8)), 'oculto: sale de la página y de su dirección');
    ok(AUD.some((x) => x.action === 'negocio.video.ocultar') && /no cumple las reglas/i.test(JSON.stringify(AVISOS.find((x) => x.tpl === 'biz_video_oculto')?.v)) && /no cumple las reglas/i.test((await VN.videoPanel(B8)).oculto?.motivo.es ?? ''), 'con su auditoría, su aviso y su motivo en el panel');
    for (const oc of [true, false]) { const x = oc ? v5 : v8, bb = oc ? B3 : B8, st0 = (await fila(x)).status, a0 = AUD.length; for (const m of ['', '   ', undefined]) { const r = await como(admin, () => AN.videoOcultar(bb, x.id, oc, m)); if (r.ok || !/motivo/i.test(r.mensaje)) ok(false, `${oc ? 'ocultar' : 'restaurar'} sin motivo entró`); } ok((await fila(x)).status === st0 && AUD.length === a0, `${oc ? 'ocultar' : 'restaurar'} sin motivo no hace nada`); }
    ok(!(await AP.videoQuitar(B8)).ok && (await fila(v8)).status === 'oculto', 'el dueño no lo restaura ni lo cambia');
    ok(!(await como(staffDe(eq, ['neg:ver']), () => AN.videoOcultar(B8, v8.id, false, 'motivo de prueba'))).ok, 'sin el permiso, el equipo tampoco');
    const v8b = await video(B8); await decidir(v8b, 'aprobar'); const r9 = await como(admin, () => AN.videoOcultar(B8, v8.id, false, 'motivo de prueba'));
    ok(!r9.ok && /otro video aprobado/.test(r9.mensaje) && await puesto(v8b) && await fuera(v8), `con otro aprobado puesto se niega: «${r9.mensaje}»`);
    await como(admin, () => AN.videoOcultar(B8, v8b.id, true, 'motivo de prueba')); ok((await como(admin, () => AN.videoOcultar(B8, v8.id, false, 'motivo de prueba'))).ok && await puesto(v8) && AVISOS.some((x) => x.tpl === 'biz_video_vuelve'), 'sin otro, vuelve y avisa');
    const a9 = await q(`select action, reason from audit_entries where target_id = $1 and action in ('negocio.video.ocultar', 'negocio.video.restaurar') order by id`, [B8]); ok(a9.filter((x) => x.action === 'negocio.video.ocultar').length === 2 && a9.filter((x) => x.action === 'negocio.video.restaurar').length === 1 && a9.every((x) => (x.reason ?? '').length >= 3), 'un renglón en la auditoría por cada vez, con su motivo');

    console.log('V20 · V21 · Quién lo ve antes de publicarse');
    const B20 = await negocio(), r20 = await video(B20);
    const miembro = (b, u, acc) => q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'staff', 'Neutra', 'active', $3)`, [b, u, acc]);
    await miembro(B20, con, ['page']); await miembro(B20, sin, ['ord']);
    const cuatro = async (r) => { const c = [...r.headers].map((x) => x.join(':')).sort().join('|'); return r.status === 404 && (await r.arrayBuffer()).byteLength === 0 ? c : `NO ${r.status}`; };
    const Q = { 'sin sesión': {}, 'otra persona': { yo: eq }, 'el equipo del negocio sin «Tu página»': { yo: sin }, 'To’Latino sin permiso': { yo: eq, st: staffDe(eq, []) }, 'de otra ciudad': { yo: eq, st: staffDe(eq, ['neg:ver'], ['otra']) }, 'su persona': { yo: duena, st: staffDe(duena, ['neg:ver']) } };
    const muda = await cuatro(await pedir(r20, 'mp4', { id: '999999999' }));
    // «su persona»: con el video de otro negocio que subió ella; «su negocio»: del que es dueña sin haberlo subido.
    const B21 = await negocio({ owner_user_id: null }), suPersona = await video(B21, 'revision', { subio: eq }), B22 = await negocio({ owner_user_id: eq }), suNegocio = await video(B22, 'revision', { subio: con });
    for (const [k2, o] of Object.entries(Q)) { const v = k2 === 'su persona' ? suPersona : r20, oo = k2 === 'su persona' ? { yo: con, st: staffDe(eq, ['neg:ver']) } : o; const x = [await cuatro(await pedir(v, 'mp4', oo)), await cuatro(await pedir(v, 'jpg', { ...oo, h: { range: 'bytes=0-1' } }))]; ok(muda.startsWith('cache-control:private, no-store') && x.every((y) => y === muda), `${k2}: el mismo 404${x.every((y) => y === muda) ? '' : ` (${x})`}`); }
    ok((await cuatro(await pedir(suNegocio, 'mp4', { yo: con, st: staffDe(eq, ['neg:ver']) }))) === muda, 'su negocio: el mismo 404');
    const da = async (r, b) => r.status === 200 && r.headers.get('cache-control') === 'private, no-store' && Buffer.from(await r.arrayBuffer()).equals(b);
    ok(await da(await pedir(r20, 'mp4', { yo: duena }), r20.mp4) && await da(await pedir(r20, 'jpg', { yo: con }), r20.jpg), 'en revisión: el dueño y su equipo con «Tu página»');
    AUD.length = 0; const ST = { yo: eq, st: staffDe(eq, ['neg:ver'], ['hzl']) };
    ok(await da(await pedir(r20, 'mp4', ST), r20.mp4) && await da(await pedir(r20, 'jpg', { yo: eq, st: staffDe(eq, ['cola']) }), r20.jpg), 'To’Latino con «Negocios › ver» o la cola «Medios»');
    await Promise.all([1, 2, 3, 4].map((i) => pedir(r20, 'mp4', { ...ST, h: { range: `bytes=${i}-${i + 9}` } }).then((r) => r.arrayBuffer())));
    ok((await q1(`select count(*)::int as n from audit_entries where action = 'negocio.video.ver' and after->>'video' = $1`, [r20.id])).n === 1, 'V23 · la auditoría: un renglón por persona, video y hora, aunque pida muchos trozos');
    await decidir(r20, 'aprobar'); ok(await da(await pedir(r20, 'mp4', { yo: duena }), r20.mp4), 'aprobado: el dueño');
    await como(admin, () => AN.videoOcultar(B20, r20.id, true, 'motivo de prueba'));
    ok((await cuatro(await pedir(r20, 'mp4', { yo: duena }))) === muda && await da(await pedir(r20, 'mp4', ST), r20.mp4), 'oculto: el dueño no; To’Latino sí');
    ok((await cuatro(await pedir(v2, 'mp4', { yo: duena }))) === muda && (await cuatro(await pedir(v2, 'mp4', ST))) === muda, 'no aprobado: nadie por aquí');
    const mal = [await pedir(r20, 'webm', ST), await pedir(r20, 'mp4', { ...ST, id: '1 or 1=1' }), await pedir(r20, 'mp4', { ...ST, id: '-1' })]; ok((await Promise.all(mal.map(cuatro))).every((x) => x === muda), 'una dirección que no es de un video: el mismo 404');

    console.log('V22 · Por partes');
    const L = r20.mp4.length, parte = async (range, mas = {}) => { const r = await pedir(r20, 'mp4', { ...ST, h: { range, ...mas } }); return { s: r.status, cr: r.headers.get('content-range'), cc: r.headers.get('cache-control'), e: r.headers.get('etag'), b: Buffer.from(await r.arrayBuffer()) }; };
    const M = Math.floor(L / 2);
    for (const [rg, d, hs] of [['bytes=0-1', 0, 1], [`bytes=${M}-${M + 999}`, M, M + 999], ['bytes=-500', L - 500, L - 1], ['bytes=500-', 500, L - 1], [`bytes=${L - 3}-${L + 50}`, L - 3, L - 1]]) { const p = await parte(rg); ok(p.s === 206 && p.cr === `bytes ${d}-${hs}/${L}` && p.cc === 'private, no-store' && p.b.equals(r20.mp4.subarray(d, hs + 1)), `${rg} → 206 ${p.cr}`); }
    const f22 = await parte(`bytes=${L}-`); ok(f22.s === 416 && f22.cr === `bytes */${L}` && f22.b.length === 0 && f22.cc === 'private, no-store', 'fuera del archivo → 416');
    const dos = await parte('bytes=0-1,5-9'), ir = await parte('bytes=0-1', { 'if-range': '"otra"' }), ig = await parte('bytes=0-1', { 'if-range': dos.e });
    ok(dos.s === 200 && dos.b.length === L && ir.s === 200 && ir.b.length === L && ig.s === 206, 'varios trozos o If-Range de otra versión → entero; el mismo If-Range → 206');

    console.log('V24 · 200 MB');
    const B24 = await negocio(), v24 = await video(B24), G = path.join(ENT.S, `vid-${suf}-200.bin`), fdw = fs.openSync(G, 'w'), H = crypto.createHash('sha256');
    for (let i = 0; i < 200; i++) { const t = crypto.randomBytes(1 << 20); H.update(t); fs.writeSync(fdw, t); } fs.closeSync(fdw); const h24 = H.digest('hex');
    await MR.guardarArchivo(`privado/v/${v24.uuid}.mp4`, G, 'video/mp4', h24); fs.unlinkSync(G); await q(`update business_videos set sha_mp4 = null, privado_at = null where id = $1`, [v24.id]);
    const pico = async (f) => { global.gc?.(); fs.writeFileSync('/proc/self/clear_refs', '5'); const b = process.memoryUsage().rss; await f(); return (Number(/VmHWM:\s+(\d+)/.exec(fs.readFileSync('/proc/self/status', 'utf8'))[1]) * 1024 - b) / 1048576; };
    const pp = await pico(async () => { await decidir(v24, 'aprobar'); }); ok(!!(await enPagina(B24)) && (await fila(v24)).sha_mp4 === h24, 'aprobado, comprobado y puesto');
    const pv = await pico(async () => { const r = await pedir(v24, 'mp4', { yo: duena }), x = crypto.createHash('sha256'); for await (const t of r.body) x.update(t); if (x.digest('hex') !== h24) throw new Error('bytes distintos'); });
    const TOPE = 40; ok(pp < TOPE && pv < TOPE, `poner 200 MB (con su huella) suma ${pp.toFixed(1)} MB y verlos ${pv.toFixed(1)} MB (tope ${TOPE})`);

    console.log('V25 · V26 · Lo que ya estaba y lo que no tiene fila');
    const B25 = await negocio(), B25b = await negocio(), viejo = await video(B25, 'aprobado', { antes: true }), vRech = await video(B25b, 'rechazado', { antes: true }), vRev = await video(B25b, 'revision', { antes: true });
    ok((await enPagina(B25))?.src.includes(viejo.uuid), 'el aprobado de antes se ve desde el primer momento');
    CORTE.borrar = `v/${vRech.uuid}.jpg`; await VA.barrerVideos().catch(() => {}); CORTE.borrar = null;
    ok(await original(vRech) && (await publico(vRech)) === '404,200', 'cortado a mitad de sacar: su original ya está entero');
    await q(`update business_videos set conciliar_desde = now() where id = any ($1::bigint[])`, [[viejo.id, vRech.id, vRev.id]]); await VA.barrerVideos();
    ok(await puesto(viejo) && !!(await enPagina(B25)) && await fuera(vRech) && await fuera(vRev), 'la vuelta siguiente termina: lo aprobado sigue puesto y copiado; lo demás sale con su original igual');
    const foto = () => q(`select id::text, status, publico_at, copia_publica_at, privado_at from business_videos where id = any ($1::bigint[]) order by business_videos.id`, [CON.map((x) => x.id)]); const a25 = JSON.stringify(await foto()); await VA.barrerVideos(); ok(JSON.stringify(await foto()) === a25, 'dos vueltas dan lo mismo');
    // Un almacén que no conserva el ETag al copiar: se comparan las huellas.
    const B25c = await negocio(), v25c = await video(B25c); CORTE.sinEtag = true; await decidir(v25c, 'aprobar'); CORTE.sinEtag = false; ok(await puesto(v25c) && !!(await enPagina(B25c)), 'con ETag distintos, vale la huella');
    const h26 = crypto.randomUUID(), p26 = crypto.randomUUID(); USADAS.add(h26); USADAS.add(p26); await MR.guardarObjeto(`v/${h26}.mp4`, crypto.randomBytes(500), 'video/mp4'); await MR.guardarObjeto(`privado/v/${p26}.mp4`, crypto.randomBytes(500), 'video/mp4');
    const pasada = async () => { await qs(`update video_pasadas set termino_at = coalesce(termino_at, now()), empezo_at = now() - interval '2 hours', aviso_at = coalesce(aviso_at, now())`); AVISOS.length = 0; await VA.barrerVideos({ ahora: Date.now() + 2 * 3600_000, presupuestoMs: 60_000 }); };
    // Uno en v/ cuya fila dice que no hay copia: la revisión del almacén lo encuentra y sale.
    await MR.guardarObjeto(`v/${vRech.uuid}.mp4`, vRech.mp4, 'video/mp4');
    await pasada(); const se = await qs(`select clave from video_sin_explicar where resuelto_at is null and clave = any ($1::text[])`, [[`v/${h26}.mp4`, `privado/v/${p26}.mp4`]]);
    ok(se.length === 2 && !!(await hay(`v/${h26}.mp4`)) && !!(await hay(`privado/v/${p26}.mp4`)) && AVISOS.some((x) => x.tpl === 'almacen_sin_explicar'), 'sin fila: no se borra, queda «sin explicar» y se avisa');
    ok(await fuera(vRech) && await puesto(viejo), 'lo que tiene fila y no se ve sale; lo que se ve sigue');

    console.log('V27 · El borde');
    const enBorde = async (v) => (await q(`select path from edge_purges where path = any ($1::text[])`, [[`/medios/v/${v.uuid}.mp4`, `/medios/v/${v.uuid}.jpg`]])).length;
    ok((await enBorde(v5)) === 2 && (await enBorde(viejo)) === 0, 'poner y sacar anotan las dos direcciones; lo que no se movió, no');

    console.log('V28 · Dos filas con la misma dirección');
    const B28 = await negocio(), v28 = await video(B28); await decidir(v28, 'aprobar');
    const B28b = await negocio(), g28 = await video(B28b, 'aprobado', { uuid: v28.uuid, mp4: v28.mp4 }); g28.jpg = v28.jpg; await VA.conciliarVideo(g28.id);
    ok(!!(await enPagina(B28b)) && !!(await enPagina(B28)), 'las dos páginas lo muestran');
    await como(admin, () => AN.cambiarEstado(B28, 'hidden', 'motivo de prueba', 'otra')); ok(await puesto(v28) && !!(await enPagina(B28b)), 'una deja de verse: sigue por la otra'); await VA.conciliarVideo(v28.id); const f28 = await fila(v28); ok(!f28.publico_at && !f28.copia_publica_at && await puesto(v28), 'la que ya no se ve deja de estar puesta; el archivo sigue por la otra');
    await como(admin, () => AN.cambiarEstado(B28b, 'hidden', 'motivo de prueba', 'otra')); ok(await fuera(v28), 'ninguna se ve: sale');

    console.log('Al final · Dos a la vez y el original');
    const B30 = await negocio(), v30 = await video(B30); await q(`update business_videos set status = 'aprobado', reviewed_at = now() where id = $1`, [v30.id]);
    const R30 = await Promise.all([1, 2, 3, 4].map(() => VA.conciliarVideo(v30.id))); ok(await puesto(v30) && R30.filter((x) => x === 'puesto').length === 1, `cuatro a la vez: una lo pone (${R30})`);
    ok(!CORTE.borrados.some((x) => x.startsWith('privado/')) && (await MR.borrarObjeto(`privado/v/${v30.uuid}.mp4`)) === 'retenida' && await original(v30), 'nadie pidió borrar un original, y pedirlo no lo borra');
    // Con la copia y el original distintos y sin la huella que lo aclare: sale igual, y las dos quedan guardadas en lo privado.
    await MR.guardarObjeto(`privado/v/${v30.uuid}.mp4`, crypto.randomBytes(1000), 'video/mp4'); await q(`update business_videos set status = 'quitado', ended_at = now() where id = $1`, [v30.id]);
    const aparte = `privado/v/${v30.uuid}.${sha(v30.mp4).slice(0, 16)}.mp4`;
    ok((await VA.conciliarVideo(v30.id)) === 'sacado' && (await publico(v30)) === '404,404' && !!(await hay(aparte))?.equals(v30.mp4) && (await hay(`privado/v/${v30.uuid}.mp4`))?.length === 1000, 'si el original no es el de su huella, sale y se guardan los dos');

    console.log('Al final · Nada se queda a la vista aunque falte algo');
    // Uno de antes, rechazado, que perdió su portada; uno en revisión igual; y uno al que le falta su original: los tres salen con lo que tienen guardado.
    const B31 = await negocio(), r31 = await video(B31, 'rechazado', { antes: true }), e31 = await video(B31, 'revision', { antes: true }), s31 = await video(await negocio(), 'quitado'), n31 = await video(await negocio(), 'quitado', { antes: true });
    for (const v of [r31, e31]) await MR.borrarObjeto(`v/${v.uuid}.jpg`);
    for (const e of ['mp4', 'jpg']) await MR.borrarObjeto(`v/${n31.uuid}.${e}`);
    s31.uuid = crypto.randomUUID(); USADAS.add(s31.uuid); await MR.guardarObjeto(`v/${s31.uuid}.mp4`, s31.mp4, 'video/mp4'); await MR.guardarObjeto(`v/${s31.uuid}.jpg`, s31.jpg, 'image/jpeg');
    await q(`update business_videos set url = $2, poster_url = $3, copia_publica_at = now() where id = $1`, [s31.id, `/medios/v/${s31.uuid}.mp4`, `/medios/v/${s31.uuid}.jpg`]);
    const m31 = async (v) => (await hay(`privado/v/${v.uuid}.mp4`))?.equals(v.mp4) === true;
    for (const v of [r31, e31, s31, n31]) await VA.conciliarVideo(v.id);
    for (const [v, m] of [[r31, 'rechazado sin portada'], [e31, 'en revisión sin portada'], [s31, 'sin su original']]) ok((await publico(v)) === '404,404' && await m31(v), `${m}: sale y queda guardado`);
    const otraVuelta = [await VA.conciliarVideo(r31.id), await VA.conciliarVideo(e31.id), await VA.conciliarVideo(n31.id)];
    const espera = new Set((await q(`select id::text from videos_por_conciliar(1000)`)).map((x) => x.id));
    ok(otraVuelta.join() === 'en_su_sitio,sin_copia,en_su_sitio' && !espera.has(r31.id) && !espera.has(n31.id) && espera.has(e31.id), `lo que ya terminó no se busca más; lo que está en revisión sí (${otraVuelta})`);
  } catch (e) { fallas++; console.log('  ✗ se detuvo:', e.stack || e); } finally {
    CORTE.copiar = CORTE.borrar = null; CORTE.sinEtag = false;
    await q(`update business_videos set status = 'quitado', ended_at = now() where business_id like 'vid-%' and status in ('aprobado', 'revision')`).catch(() => {});
    await q(`update queue_items set status = 'decided', decision = 'quitado', decided_at = now() where subject_kind = 'business_video' and business_id like 'vid-%' and status = 'open'`).catch(() => {});
    await q(`update businesses set status = 'closed' where id like 'vid-%' and status not in ('closed', 'merged')`).catch(() => {});
    await VA.barrerVideos().catch(() => {});
    for (const u of USADAS) for (const e of ['mp4', 'jpg']) await MR.borrarObjeto(`v/${u}.${e}`).catch(() => {});
    await q(`update edge_purges set state = 'hecha', done_at = now(), abiertos = 0 where state = 'pendiente' and path like '/medios/v/%'`).catch(() => {});
    svc?.kill();
    await D.db().end().catch(() => {});
  }
  console.log(fallas ? `\n✗ ${fallas} de ${n}` : `\nOK (${n} comprobaciones)`);
  process.exit(fallas ? 1 : 0);
})();
