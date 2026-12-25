// Seguridad · S-47 · Los papeles del repartidor (licencia, seguro, registro) y las constancias RAMP, en la misma protección de menores que las fotos y los videos (1130).
// Con imágenes NEUTRAS (dibujos generados, pruebas/lib/papeles-sinteticos.cjs) marcadas con ese motivo, y el código real de la app (cargarApp) contra la base y
// el almacén de la corrida. Las reglas P1 a P6 del encargo, una por una.
// Uso: node pruebas/e2e/papel-retenido.cjs. Guardián retenidoSeConserva (10); al revés: alrevesRetenido.
const ENT = require('../lib/entorno.cjs');
require('../lib/base-rota.cjs').devolver();
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
const { hoyCiudad } = require('../lib/hoy-ciudad.cjs');
const { papel, escena, achicada, TIPOS, sharp } = require('../lib/papeles-sinteticos.cjs');
const crypto = require('crypto'), path = require('path'), fs = require('fs'), os = require('os');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.MEDIOS_S3_URL = process.env.MEDIOS_S3_URL || `http://127.0.0.1:${process.env.PRUEBAS_S3_PUERTO || 3900}`;
for (const k of ['DB_ACCESO_LLAVE', 'DATOS_SECRET', 'AUTH_SECRET']) if (!process.env[k]) { try { const v = ENT.sec(k); if (v) process.env[k] = v; } catch { /* el lector real lo dice */ } }

let n = 0, fallas = 0;
const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
// La app entra con SU rol (tolatino_app: RLS), como el servidor; la prueba prepara y mira con el dueño.
const { Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
const DUENO = new Pool({ connectionString: ENT.DBURL, max: 3 });
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
const D = cargar('apps/web/lib/db.ts'), MR = cargar('apps/web/lib/medios.ts');
const q = async (s, v = []) => (await DUENO.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const SESION = { staff: null }, AVISOS = [], AUD = [], ALM = { alGuardar: null, alLeer: null, corte: false, guardados: [], copias: 0 };
const MED = { ...MR,
  guardarObjeto: async (k, ...a) => { ALM.guardados.push(k); const r = await MR.guardarObjeto(k, ...a); if (ALM.alGuardar) { const f = ALM.alGuardar; ALM.alGuardar = null; await f(k); } return r; },
  leerObjeto: async (...a) => { const b = await MR.leerObjeto(...a); if (ALM.alLeer) { const f = ALM.alLeer; ALM.alLeer = null; await f(); } return b; },
  guardarCopiaAparte: async (...a) => { ALM.copias++; if (ALM.corte) throw new Error('almacenamiento: corte a propósito'); return MR.guardarCopiaAparte(...a); } };
const STUBS = {
  'apps/web/lib/db.ts': D, 'apps/web/lib/medios.ts': MED,
  'apps/web/lib/admin.ts': { staff: async () => SESION.staff, requerir: async () => SESION.staff, auditar: (c, a) => { AUD.push(a); return c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.after ? JSON.stringify(a.after) : null, a.reason ?? null]); } },
  'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/avisos.ts': { avisarNegocio: async (b, tpl, v) => { AVISOS.push({ b, tpl, v }); }, avisar: async (u, tpl, v) => { AVISOS.push({ u, tpl, v }); return true; }, avisarTelefono: async () => undefined, avisarVarios: async () => undefined },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const app = (f) => cargarApp(f, STUBS);
const AC = app('apps/web/app/admin/acciones-colas.ts'), AR = app('apps/web/app/admin/acciones-reparto.ts'), AM = app('apps/web/app/admin/acciones-ramp.ts');
const PAP = app('apps/web/lib/repartidor-papeles.ts'), RAMP = app('apps/web/lib/alcohol-ramp.ts'), RL = app('apps/web/lib/retencion-legal.ts'), CO = app('apps/web/lib/admin-colas.ts'), RW = app('apps/web/lib/admin-reparto-9w.ts'), P360 = app('apps/web/lib/papeles-admin.ts');
const RE = app('apps/web/lib/alcohol-entrega.ts'), HF = app('apps/web/lib/huella-foto.ts'), PG = app('apps/web/lib/datos/purgar.ts'), CI = cargar('apps/web/lib/cifrado.ts'), ACC = app('apps/web/lib/acceso-db.ts');
const LEGAL = app('apps/web/app/api/medios/legal/[id]/route.ts');
const { NextRequest } = require(require.resolve('next/server', { paths: [path.join(ENT.RAIZ, 'apps/web')] }));
const qs = q, qs1 = async (s, v) => (await qs(s, v))[0];
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const hay = async (k) => { try { return await MR.leerObjeto(k); } catch (e) { if (/404/.test(String(e.message))) return null; throw e; } };
const staffDe = (id, permisos, role = 'x', cities = []) => ({ id, role, roleName: role, name: 'Neutra', cities, ciudadesRol: cities, ciudadVista: null, colas: permisos.includes('cola') ? ['medios'] : [], puede: (s, a) => role === 'admin' || permisos.includes(`${s}:${a}`) || (s === 'colas' && permisos.includes('cola')) });
const como = async (st, f) => { SESION.staff = st; try { return await f(); } finally { SESION.staff = null; } };
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-papel-ret-'));
const archivo = (b) => { const ruta = path.join(DIR, crypto.randomUUID()); fs.writeFileSync(ruta, b); return { ruta, bytes: b.length }; };
const vence = hoyCiudad('America/New_York', new Date(Date.now() + 200 * 864e5));
const NO_ES = 'Eso no parece una foto ni un PDF. Prueba con otro archivo.';
const suf = crypto.randomInt(1e6, 9e6);
const pdf = (x) => Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj\n% ${x}\ntrailer << /Root 1 0 R >>\n%%EOF\n`);

(async () => {
  let bandera = null, permiso = null;
  try {
    bandera = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.independientes'`);
    await q(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.independientes'`);
    const cuenta = async (nombre) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'Neutra', 'hzl', 'es', true) returning id::text`, [`+1${telLibre()}`, nombre])).id;
    const conductor = async (nombre) => { const u = await cuenta(nombre); await q(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', $2)`, [u, `${nombre} Neutra`]); return u; };
    const equipo = async (nombre, rol) => { const u = await cuenta(nombre); await q(`insert into staff_members (user_id, role, cities) values ($1, $2, '{}')`, [u, rol]); await q(`insert into staff_mfa_pruebas (phone) select phone from users where id = $1 on conflict do nothing`, [u]); return u; };
    // Quien revisa los papeles sin ser Admin: el permiso se le da a un rol solo mientras corre la prueba.
    permiso = await q1(`select allowed from role_permissions where role = 'ciudad' and section = 'dlv' and action = 'aprobar'`);
    await q(`update role_permissions set allowed = true where role = 'ciudad' and section = 'dlv' and action = 'aprobar'`);
    const admin = staffDe(await equipo('Admin', 'admin'), ['cola'], 'admin'), revisor = staffDe(await equipo('Revisor', 'ciudad'), ['dlv:ver', 'dlv:aprobar', 'cola'], 'x');
    const duena = await cuenta('Dueña'), choferRamp = await cuenta('Chofer');
    // Un negocio con su repartidor, para las constancias.
    const B = `pre-${suf}`;
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, address, owner_user_id) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{pedidos}', '18 N Wyoming St, Hazleton PA 18201', $3)`, [B, `Neutro ${suf}`, duena]);
    await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'owner', 'Neutra', 'active')`, [B, duena]);
    const dRamp = async (u) => (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, status, online) values ($1, $2, 'Chofer Neutra', $3, 'active', false) returning id::text`, [B, u, `+1${telLibre()}`])).id;
    const drv = await dRamp(choferRamp), drv2 = await dRamp(await cuenta('Chofer dos'));

    /* Las dos clases de papel, con la misma forma. */
    const doc = { nombre: 'documento', clase: 'documento', carpeta: 'privado/docs/', persona: () => conductor('Lena'),
      subir: (u, b, tipo = 'license') => PAP.guardarDocumento(u, { tipo, vence, ...archivo(b) }),
      fila: (id) => q1(`select id::text, status, object_key as clave, reject_code as motivo from driver_documents where id = $1`, [id]),
      cuantas: async (u) => Number((await q1(`select count(*) as n from driver_documents where user_id = $1`, [u])).n),
      enCola: async (id) => (await PAP.documentosPorRevisar(revisor, null, 100)).filas.some((x) => x.id === id),
      enlace: (id) => PAP.enlaceDocumento(revisor.id, id, revisor), revisar: (id, si, r = 'otro_documento') => como(revisor, () => AR.papelRevisar(id, si, si ? null : r, 'Nota de la prueba')), pendiente: 'pending' };
    const ramp = { nombre: 'constancia RAMP', clase: 'constancia', carpeta: 'privado/ramp/', persona: async () => duena,
      subir: (u, b, de) => RAMP.guardarRamp(u, de ? drv2 : drv, vence, archivo(b)),
      fila: (id) => q1(`select id::text, status, object_key as clave, reject_code as motivo from driver_alcohol_certs where id = $1`, [id]),
      cuantas: async () => Number((await q1(`select count(*) as n from driver_alcohol_certs where business_id = $1`, [B])).n),
      enCola: async (id) => (await RAMP.rampParaRevisar(revisor, 'revision', null, 100)).filas.some((x) => x.id === id),
      enlace: (id) => RAMP.enlaceRamp(revisor, id), revisar: (id, si, r = 'otro_documento') => como(revisor, () => AM.rampRevisar(id, si, si ? null : r, 'Nota de la prueba')), pendiente: 'review' };

    /* Una foto retenida como la deja la app: su canónica, con su veredicto y su copia aparte. */
    const canon = (b) => HF.canonica(sharp(b)).toBuffer();
    const FR = app('apps/web/lib/fotos-revision.ts');
    const retenida = async (origen, quien) => {
      const datos = await canon(origen), id = crypto.randomUUID(), s = sha(datos);
      await MR.guardarObjeto(`privado/r/${id}.jpg`, datos, 'image/jpeg');
      await D.tx(async (c) => {
        await ACC.ponerAcceso(c, { sistema: 'barrido' });
        await c.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, removed_reason, removed_at, private, sha256) values ($1, 'user', $2::text, 'privado/borrada', $2::text::uuid, 'removed', 'revision', now(), true, $3)`, [id, quien, s]);
        await FR.anotarVeredicto(c, { mediaId: id, sha: s, uploader: quien, capa: 'persona', decision: 'rechazar', motivo: 'menores', staffId: admin.id });
        await RL.conservar(c, id, { datos, exigir: true });
      });
      return { id, sha: s, datos };
    };
    const retenciones = async (s) => qs(`select r.id::text, r.estado, r.owner_kind, r.owner_id, r.quien_subio::text as quien, r.copiada_at is not null as copiada, r.copia_sha256, r.firma is not null as firmada, r.huellas, m.uploaded_by, m.private, m.status from retencion_legal r join media m on m.id = r.media_id where r.sha256 = $1 order by r.puesta_at, r.id`, [s]);
    const apartado = (clase, id) => qs1(`select r.id::text, r.estado, r.sha256 as sha, r.media_id::text as media from retencion_papeles r where r.clase = $1 and r.papel_id = $2`, [clase, id]);
    const casos = async (sujeto) => qs(`select id::text, status, decision from queue_items where queue = 'medios' and subject_kind = 'retencion_legal' and subject_id = $1 order by queue_items.id`, [sujeto]);
    const decidir = (caso, que, st = admin) => como(st, () => AC.decidirRetencion(caso, que, 'Motivo de prueba', que === 'levantar' ? 'bien' : null));
    const ver = async (id, st) => { const r = await como(st, () => LEGAL.GET(new NextRequest(`http://x/api/medios/legal/${id}`), { params: Promise.resolve({ id }) })); return { s: r.status, cc: r.headers.get('cache-control'), cd: r.headers.get('content-disposition'), tipo: r.headers.get('content-type'), csp: r.headers.get('content-security-policy'), b: Buffer.from(await r.arrayBuffer()) }; };
    let e = suf * 10; const otraEscena = () => escena(++e);

    const F0 = await retenida(await otraEscena(), await cuenta('Vecino'));
    { const [r] = await retenciones(F0.sha); ok(r.copiada && r.firmada, 'lo que se conserva queda con su copia y su firma'); }

    for (const T of [doc, ramp]) {
      const R1 = T === doc ? 'P1' : 'P3 (P1)', R2 = T === doc ? 'P2' : 'P3 (P2)';
      console.log(`${R1} · El mismo archivo ya retenido, como ${T.nombre}`);
      const origen = await otraEscena(), f = await retenida(origen, await cuenta('Vecino')), u = await T.persona(), antes = await T.cuantas(u); ALM.guardados.length = 0;
      const r1 = await T.subir(u, origen);
      if (r1.msg?.es !== NO_ES) console.log('   ', JSON.stringify(r1)); ok(!r1.ok && r1.msg.es === NO_ES, 'no se acepta, con el texto de siempre');
      const texto = await T.subir(u, Buffer.from('esto no es una foto'));
      ok(!texto.ok && !/reten|menor|admin/i.test(JSON.stringify(r1)) && Object.keys(texto).join() === Object.keys(r1).join(), 'sin una pista del motivo');
      ok((await T.cuantas(u)) === antes && !ALM.guardados.some((k) => k.startsWith(T.carpeta)), `nada en ${T.carpeta} ni en su tabla`);
      const L = await retenciones(f.sha), otra = L[1];
      ok((T === doc) === ((await q1(`select retencion_negocios($1::uuid) as n`, [otra.id])).n.length === 0) && (T === doc || (await q1(`select $2 = any(retencion_negocios($1::uuid)) as v`, [otra.id, B])).v), T === doc ? 'su caso no es de ningún negocio' : 'su caso es del negocio que la subió');
      ok(L.length === 2 && otra.quien === u && otra.owner_kind === 'papel' && otra.copiada && otra.private && otra.status === 'removed' && otra.uploaded_by === null, 'queda retenido otra vez, con quien lo subió y su copia aparte');
      const r1b = await T.subir(u, f.datos); ok(!r1b.ok && r1b.msg.es === NO_ES, 'la foto tal como la guarda la app, tampoco entra');

      console.log(`${R1} · Retenido entre medias`);
      const o2 = await otraEscena(), ant2 = await T.cuantas(u); let clave = null;
      ALM.alGuardar = async (k) => { clave = k; await retenida(o2, await cuenta('Vecino')); };
      const r2 = await T.subir(u, o2);
      ok(!r2.ok && r2.msg.es === NO_ES && (await T.cuantas(u)) === ant2 && clave?.startsWith(T.carpeta) && !(await hay(clave)), 'misma respuesta; ni fila ni archivo');
      ok((await retenciones(sha(await canon(o2)))).length === 2, 'y queda retenido con quien lo subió');

      console.log(`${R2} · P6 · La misma imagen, retenida desde una pantalla que la achicó`);
      const o3 = await otraEscena(); await retenida(await achicada(o3, 800, 80), await cuenta('Vecino')); AVISOS.length = 0;
      const sube = await T.subir(u, o3), d3 = sube.ok ? await T.fila(sube.id) : null;
      ok(sube.ok && d3.status === T.pendiente && d3.clave.startsWith(T.carpeta) && !!(await hay(d3.clave)), 'no se rechaza: se guarda como siempre, en revisión');
      const normal = await T.subir(u, await papel(suf % 1000 + (T === doc ? 1 : 2), {}), 'insurance');
      ok(normal.ok && Object.keys(normal).sort().join() === Object.keys(sube).sort().join() && JSON.stringify(normal.aviso ?? null) === JSON.stringify(sube.aviso ?? null) && !AVISOS.length, 'quien la subió recibe la misma respuesta que con cualquier otra, sin avisos');
      if (T === doc) { const mp = await PAP.misPapeles(u), a = mp.documentos.find((x) => x.id === sube.id), b = mp.documentos.find((x) => x.id === normal.id); ok(!!a && !!b && a.estado === b.estado && Object.keys(a).join() === Object.keys(b).join(), 'y en su cuenta lee «en revisión», igual que la otra');
        ok(!!(await PAP.enlaceDocumento(u, sube.id)), 'y puede abrir la suya, como siempre'); }
      const ap = await apartado(T.clase, sube.id), k3 = ap ? await casos(ap.id) : [];
      ok(ap?.estado === 'espera' && k3.length === 1 && k3[0].status === 'open' && !(await apartado(T.clase, normal.id)), 'abre un caso; la normal, no');
      ok(!(await T.enCola(sube.id)) && (await T.enCola(normal.id)), 'no sale en la cola del equipo; la normal, sí');
      if (T === doc) { const n0 = await RW.papelesPorRevisarN(revisor, 5000); await q(`update driver_documents set status = 'replaced' where id = $1`, [normal.id]); ok((await RW.papelesPorRevisarN(revisor, 5000)) === n0 - 1, 'ni en su cuenta');
        ok(!JSON.stringify(await P360.papelesDe(revisor, u)).includes(`"${sube.id}"`), 'ni en su 360°'); }
      ok((await T.enlace(sube.id)) === null && (await T.enlace('999999999')) === null, 'el equipo no la abre: lo mismo que una que no existe');
      const [rv, rx] = [await T.revisar(sube.id, true), await T.revisar('999999999', true)]; ok(!rv.ok && JSON.stringify(rv) === JSON.stringify(rx) && (await T.fila(sube.id)).status === T.pendiente, 'ni la decide: contesta lo mismo que una que no existe');
      // Con el dueño de la base: aquí solo la frena el disparador.
      const directo = async (v) => { const c = await DUENO.connect(); try { await c.query('begin'); await c.query(T === doc ? `update driver_documents set status = '${v}', reviewed_by = $2, reject_code = $3 where id = $1` : `update driver_alcohol_certs set status = '${v}', reviewed_by = $2, reviewed_at = now(), reject_code = $3 where id = $1`, [sube.id, revisor.id, v === 'rejected' ? 'otro_documento' : null]); return 'sí'; } catch (e) { return String(e.message); } finally { await c.query('rollback'); c.release(); } };
      const [dA, dR] = [await directo('approved'), await directo('rejected')], FRENO = /ese papel no existe para esta revisión/; if (!FRENO.test(dA) || !FRENO.test(dR)) console.log('   ', dA, '·', dR);
      ok(FRENO.test(dA) && FRENO.test(dR), 'la base tampoco lo deja: su disparador');

      const verCaso = (st) => como(st, () => CO.caso(st, k3[0].id)).catch(() => null);
      const cA = await verCaso(admin); if (!cA?.legal) console.log('   ', JSON.stringify(cA)?.slice(0, 600)); ok(JSON.stringify(cA).includes('"legal":{') && !JSON.stringify((await verCaso(revisor)) ?? '').includes('"legal":{'), 'el caso lo ve solo un Admin');
      ok(!(await decidir(k3[0].id, 'levantar', revisor)).ok, 'y solo él lo decide');
      const nada = await ver(crypto.randomUUID(), admin), rv2 = await ver(ap.id, revisor); AUD.length = 0; const va = await ver(ap.id, admin);
      ok(rv2.s === 404 && nada.s === 404 && rv2.cc === 'private, no-store', 'su archivo, quien no es Admin: 404');
      ok(va.s === 200 && va.b.equals(await hay(d3.clave)) && va.cc === 'private, no-store' && AUD.filter((x) => x.action === 'fotos.caso.ver').length === 1, 'el Admin lo abre en su caso, y queda en la auditoría');
      const suyo = staffDe(T === doc ? u : duena, ['cola'], 'admin'); await q(`insert into staff_members (user_id, role, cities) values ($1, 'admin', '{}') on conflict do nothing`, [suyo.id]);
      ok((await ver(ap.id, suyo)).s === 404 && !(await decidir(k3[0].id, 'levantar', suyo)).ok, 'si es lo suyo (o de su negocio), ni lo abre ni lo decide'); await q(`update staff_members set status = 'removed' where user_id = $1`, [suyo.id]).catch(() => q(`delete from staff_members where user_id = $1`, [suyo.id]));

      console.log(`P6 · El Admin lo levanta (${T.nombre})`);
      const lv = await decidir(k3[0].id, 'levantar');
      if (!lv.ok) console.log('   ', JSON.stringify(lv)); ok(lv.ok && (await apartado(T.clase, sube.id)).estado === 'levantada' && (await T.fila(sube.id)).status === T.pendiente && (await T.enCola(sube.id)) && !!(await T.enlace(sube.id)), 'sigue su revisión normal: vuelve a la cola del equipo, sin aprobarse');
      const otraVez = await T.subir(u, o3); ok(otraVez.ok && !(await apartado(T.clase, otraVez.id)) && (await T.enCola(otraVez.id)), 'y ese papel ya no abre otro caso');
      ok((await T.revisar(otraVez.id, true)).ok && (await T.fila(otraVez.id)).status === 'approved', 'el equipo lo aprueba como cualquiera');

      console.log(`P6 · El Admin lo confirma (${T.nombre})`);
      const o4 = await otraEscena(); await retenida(await achicada(o4, 700, 75), await cuenta('Vecino'));
      const s4 = await T.subir(u, o4), a4 = await apartado(T.clase, s4.id), k4 = (await casos(a4.id))[0], arch = await hay((await T.fila(s4.id)).clave); AVISOS.length = 0;
      ALM.corte = true; const falla = await decidir(k4.id, 'confirmar').catch(() => ({ ok: false })); ALM.corte = false;
      ok(!falla.ok && (await apartado(T.clase, s4.id)).estado === 'espera' && (await T.fila(s4.id)).status === T.pendiente && (await casos(a4.id))[0].status === 'open', 'si el almacén falla no cambia nada');
      const cf = await Promise.all([decidir(k4.id, 'confirmar'), decidir(k4.id, 'confirmar')]);
      const b4 = await apartado(T.clase, s4.id), f4 = await T.fila(s4.id), L4 = await qs1(`select r.id::text, r.estado, r.copiada_at is not null as copiada, r.firma is not null as firmada, r.quien_subio::text as quien, r.owner_id from retencion_legal r where r.media_id = $1`, [b4.media]);
      ok(cf.filter((x) => x.ok).length === 1 && b4.estado === 'retenida' && L4.estado === 'confirmada' && L4.copiada && L4.firmada && L4.quien === u, 'dos a la vez: uno solo; queda retenido, con su copia aparte y su firma');
      ok(f4.status === 'rejected' && f4.motivo === 'otro_documento' && !/menor|reten/i.test(JSON.stringify(AVISOS)), 'el papel sale rechazado con un motivo de la lista de siempre');
      if (T === doc) ok(AVISOS.filter((x) => x.u === u && x.tpl === 'drv_doc_revisado').length === 1, 'con el aviso de cualquier otro');
      const v4 = await ver(L4.id, admin); ok(v4.s === 200 && sha(v4.b) === sha(arch), 'el Admin ve su copia, igual que el archivo');
      ok(!(await qs(`select 1 from queue_items where status = 'open' and subject_kind = 'retencion_legal' and subject_id in ($1, $2)`, [a4.id, L4.id])).length, 'no queda ningún caso abierto');
      ok((await T.enlace(s4.id)) === null && (T !== doc || (await PAP.enlaceDocumento(u, s4.id)) === null), 'su archivo ya no lo abre nadie más');
      const s4b = await T.subir(u, o4); ok(!s4b.ok && s4b.msg.es === NO_ES, 'y ese contenido ya no entra');
    }

    console.log('P3 · Quien es del negocio de una constancia no abre, no toma ni decide el caso');
    { const o = await otraEscena(), f = await retenida(o, await cuenta('Vecino')), socio = await cuenta('Socio'); await ramp.subir(duena, o);
      await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'staff', 'Socio Neutra', 'active', '{all}')`, [B, socio]);
      await q(`insert into staff_members (user_id, role, cities) values ($1, 'admin', '{}')`, [socio]); await q(`insert into staff_mfa_pruebas (phone) select phone from users where id = $1 on conflict do nothing`, [socio]);
      const suyo = staffDe(socio, ['cola'], 'admin'), L = await retenciones(f.sha), k = (await q(`select q.id::text, q.subject_id as ret from queue_items q where q.status = 'open' and q.subject_kind = 'retencion_legal' and q.subject_id = any ($1::text[])`, [L.map((x) => x.id)]))[0];
      const [a, b] = [await como(suyo, () => CO.caso(suyo, k.id)).catch(() => null), await como(admin, () => CO.caso(admin, k.id))];
      ok(!!b?.legal && !a?.legal, 'el caso no le enseña nada'); ok((await ver(k.ret, suyo)).s === 404 && (await ver(k.ret, admin)).s === 200, 'ni abre su copia');
      ok(!(await como(suyo, () => AC.tomarCaso(k.id))).ok && !(await decidir(k.id, 'confirmar', suyo)).ok && (await decidir(k.id, 'confirmar')).ok, 'ni lo toma ni lo decide; otro Admin, sí');
      await q(`update staff_members set status = 'removed' where user_id = $1`, [socio]).catch(() => q(`delete from staff_members where user_id = $1`, [socio])); }

    console.log('Lo que lee cada quien, igual que con cualquier otro, en cada estado de partida');
    { /* Dos personas iguales: una con un papel que se confirma, otra con uno normal por el mismo paso. Se compara todo lo que leen. */
      const limpio = (x, ids) => JSON.stringify(x).replaceAll(`"id":"${ids[0]}"`, '"id":"ID"').replace(/"(?:creado|created_at|subida|reviewed_at|revisada)":"[^"]*"/g, '"t":"t"').replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'T');
      const leeDoc = async (u, id) => limpio([await PAP.misPapeles(u), !!(await PAP.enlaceDocumento(u, id)), AVISOS.filter((x) => x.u === u).map((x) => [x.tpl, x.v])], [id]);
      const caso = async (clase, id) => (await casos((await apartado(clase, id)).id))[0];
      // por revisar → rechazado
      let [a, b] = [await conductor('Ada'), await conductor('Ada')]; AVISOS.length = 0;
      let o = await otraEscena(); await retenida(await achicada(o, 800, 80), await cuenta('Vecino')); let x = await doc.subir(a, o), y = await doc.subir(b, await papel(suf % 300 + 21, {}));
      ok((await leeDoc(a, x.id)) === (await leeDoc(b, y.id)), 'un documento en revisión');
      await decidir((await caso('documento', x.id)).id, 'confirmar'); await doc.revisar(y.id, false);
      ok((await doc.fila(y.id)).status === 'rejected' && (await leeDoc(a, x.id)) === (await leeDoc(b, y.id)), 'en revisión → no aprobado: su cuenta, su archivo y su aviso');
      // por revisar, y mientras tanto subió otro
      [a, b] = [await conductor('Eda'), await conductor('Eda')]; AVISOS.length = 0; o = await otraEscena(); await retenida(await achicada(o, 800, 80), await cuenta('Vecino')); x = await doc.subir(a, o); y = await doc.subir(b, await papel(suf % 300 + 22, {}));
      const k = await caso('documento', x.id), x2 = await doc.subir(a, await papel(suf % 300 + 23, {})), y2 = await doc.subir(b, await papel(suf % 300 + 24, {})); ok((await doc.fila(x.id)).status === 'replaced' && (await decidir(k.id, 'confirmar')).ok && (await doc.fila(x.id)).status === 'replaced', 'reemplazado mientras esperaba: se retiene igual y su papel no cambia');
      ok((await leeDoc(a, x2.id)) === (await leeDoc(b, y2.id)), 'y lee lo mismo');
      // ya aprobado, y su contenido se retiene después
      [a, b] = [await conductor('Ida'), await conductor('Ida')]; const [ia, ib] = [await papel(suf % 300 + 25, {}), await papel(suf % 300 + 26, {})]; x = await doc.subir(a, ia); y = await doc.subir(b, ib); await doc.revisar(x.id, true); await doc.revisar(y.id, true); AVISOS.length = 0;
      await retenida(ia, await cuenta('Vecino'));
      ok((await doc.enlace(x.id)) === null && (await PAP.enlaceDocumento(a, x.id)) === null && !!(await doc.enlace(y.id)), 'un aprobado cuyo contenido se retiene después: nadie abre su archivo, desde ese momento');
      for (let i = 0; i < 12 && !(await apartado('documento', x.id)); i++) await RL.barrerRetenciones(); const kx = await caso('documento', x.id);
      ok(kx?.status === 'open' && (await doc.fila(x.id)).status === 'approved', 'y el repaso abre su caso, sin cambiarlo todavía'); await RL.barrerRetenciones(); ok((await casos((await apartado('documento', x.id)).id)).length === 1, 'una sola vez');
      ok((await decidir(kx.id, 'confirmar')).ok, 'el Admin lo confirma'); await q(`update driver_documents set status = 'replaced' where id = $1`, [y.id]);
      ok((await doc.fila(x.id)).status === 'replaced' && (await leeDoc(a, x.id)).replace(/,(true|false),/, ',') === (await leeDoc(b, y.id)).replace(/,(true|false),/, ','), 'y sale como uno reemplazado: mismo texto, sin aviso');
      // constancias: el negocio y su repartidor
      const leeRamp = async (u, id) => { const m = (r) => r.filter((z) => z.id === id).map(({ repartidor, usuario, ...z }) => z); return limpio([m(await RE.misRamp(u)), m(await RE.rampDeNegocio(B, { negocio: B })), AVISOS.length], [id]); };
      const par = async () => { const [u1, u2] = [await cuenta('Uma'), await cuenta('Uma')]; return [u1, await dRamp(u1), u2, await dRamp(u2)]; }, sube = (d, img) => RAMP.guardarRamp(duena, d, vence, archivo(img));
      let [u1, d1, u2, d2] = await par(); AVISOS.length = 0; o = await otraEscena(); await retenida(await achicada(o, 800, 80), await cuenta('Vecino')); x = await sube(d1, o); y = await sube(d2, await papel(suf % 300 + 27, {}));
      ok((await leeRamp(u1, x.id)) === (await leeRamp(u2, y.id)), 'una constancia en revisión'); await decidir((await caso('constancia', x.id)).id, 'confirmar'); await ramp.revisar(y.id, false);
      ok((await ramp.fila(y.id)).status === 'rejected' && (await leeRamp(u1, x.id)) === (await leeRamp(u2, y.id)), 'en revisión → rechazada: el negocio y el repartidor');
      [u1, d1, u2, d2] = await par(); AVISOS.length = 0; const [ja, jb] = [await papel(suf % 300 + 28, {}), await papel(suf % 300 + 29, {})]; x = await sube(d1, ja); y = await sube(d2, jb); await ramp.revisar(x.id, true); await ramp.revisar(y.id, true); await retenida(ja, await cuenta('Vecino'));
      for (let i = 0; i < 12 && !(await apartado('constancia', x.id)); i++) await RL.barrerRetenciones(); await decidir((await caso('constancia', x.id)).id, 'confirmar'); await como(revisor, () => AM.rampRevocar(y.id, 'Nota de la prueba'));
      ok((await ramp.fila(x.id)).status === 'withdrawn' && (await ramp.fila(y.id)).status === 'withdrawn' && (await leeRamp(u1, x.id)) === (await leeRamp(u2, y.id)), 'aprobada → revocada: lo mismo'); }

    console.log('P7 · Un documento ya aprobado que se aparta: no recibe viajes nuevos mientras el Admin decide');
    { const TIPOS_D = ['license', 'insurance', 'registration'], TURNO = app('apps/web/app/repartidor/turno.ts'), GAN = app('apps/web/lib/repartidor-ganancias.ts'), ADM = app('apps/web/lib/repartidor-admin.ts'), EXP = app('apps/web/lib/datos/exportar.ts'), DD = D.tx;
      let semilla = suf % 300 + 700;
      // Alguien activo de verdad: los tres documentos aprobados, la verificación al día y su cuenta de pagos.
      const activo = async (nombre) => {
        const u = await conductor(nombre), docs = {}, img = {};
        await q(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Neutra', 'active')`, [u]);
        for (const t of TIPOS_D) { img[t] = await papel(++semilla, {}); const r = await doc.subir(u, img[t], t); docs[t] = r.id; await doc.revisar(r.id, true); }
        await q(`insert into driver_stripe_accounts (user_id, city_id, stripe_account_id, status, payouts_enabled, simulated) values ($1, 'hzl', $2, 'enabled', true, true)`, [u, `acct_sim_${crypto.randomBytes(6).toString('hex')}`]);
        const c = await DUENO.connect();
        try { await c.query('begin'); await c.query('set local session_replication_role = replica');
          const k = (await c.query(`insert into driver_background_consents (user_id, city_id, disclosure_version) select $1, 'hzl', version from driver_background_disclosures order by created_at desc limit 1 returning id::text`, [u])).rows[0].id;
          await c.query(`insert into driver_background_checks (user_id, city_id, consent_id, provider, package, report_ref, status, result, completed_at, renew_due) values ($1, 'hzl', $2, 'simulador', 'basico', 'rep_' || gen_random_uuid(), 'clear', 'clear', now(), hoy_en_ciudad('hzl') + 300)`, [u, k]);
          await c.query('commit'); } finally { c.release(); }
        await q(`select driver_indep_al_dia($1)`, [u]); return { u, docs, img };
      };
      const est = async (u) => { const r = await q1(`select indep_status as s, indep_status_reason as m from driver_profiles where user_id = $1`, [u]); return [r.s, r.m].filter(Boolean).join(' '); };
      const puede = async (u) => (await q1(`select driver_puede_recibir_indep($1) as v`, [u])).v;
      const apartar = async (x, t) => { await retenida(x.img[t], await cuenta('Vecino')); for (let i = 0; i < 12 && !(await apartado('documento', x.docs[t])); i++) await RL.barrerRetenciones(); return (await casos((await apartado('documento', x.docs[t])).id))[0]; };
      const lee = async (u) => ({ papeles: await PAP.misPapeles(u), perfil: (await GAN.miPerfilRep(u)).estado, fuentes: (await TURNO.miTurno(u)).fuentes.map((f) => [f.kind, f.puede, f.estado]) });
      const avisosDe = (u) => AVISOS.filter((x) => x.u === u).map((x) => x.tpl);
      const A = await activo('Noa'); ok((await est(A.u)) === 'active' && (await puede(A.u)), 'control: activo, recibe');
      AVISOS.length = 0; const k = await apartar(A, 'license');
      ok((await est(A.u)) === 'paused papeles:license' && !(await puede(A.u)), 'en el momento en que se aparta deja de recibir');
      ok(avisosDe(A.u).length === 0, 'sin ningún aviso a la persona');
      ok(avisosDe(admin.id).filter((t) => t === 'adm_caso_espera').length === 1 && !avisosDe(revisor.id).length, 'el Admin recibe el suyo; quien no es Admin, no');
      // Lo que lee: lo mismo que cualquiera cuyo documento está en revisión, estando todo lo demás listo.
      const N = await activo('Noa'); await q(`update driver_documents set status = 'replaced', replaced_at = now() where id = $1`, [N.docs.license]);
      const nuevo = await doc.subir(N.u, await papel(++semilla, {}), 'license'); await q(`update driver_profiles set indep_status = 'review', indep_status_reason = null where user_id = $1`, [N.u]);
      const plano = (x, ids) => ids.reduce((t, id, i) => t.replaceAll(`"id":"${id}"`, `"id":"${i}"`), JSON.stringify(x));
      const la = await lee(A.u), ln = await lee(N.u);
      const pa = plano(la, TIPOS_D.map((t) => A.docs[t])), pn = plano(ln, [nuevo.id, N.docs.insurance, N.docs.registration]);
      if (pa !== pn) console.log('   ', pa, '\n   ', pn);
      ok(la.papeles.estado === 'review' && la.perfil === 'review' && la.papeles.documentos.find((x) => x.tipo === 'license').estado === 'pending' && pa === pn, 'lee lo mismo que cualquiera con papeles en revisión');
      const archivo_ = async (u, id) => { const L = (await EXP.datosDeCuenta(u)).filter((z) => ['driver_profiles', 'driver_documents'].includes(z.tabla)), V = await DD(async (c) => { await ACC.ponerAcceso(c, { sistema: 'exportar' }); return EXP.vistaPrevia(L, c, 20); });
        return [V.length, V.flatMap((z) => z.filas).filter((z) => z.kind === undefined || String(z.id) === id).map((z) => [z.indep_status, z.status, z.reviewed_at ?? null])]; };
      const [ea, en] = [await archivo_(A.u, A.docs.license), await archivo_(N.u, nuevo.id)]; if (JSON.stringify(ea) !== JSON.stringify(en)) console.log('   ', JSON.stringify([ea, en]));
      ok(ea[0] === 2 && ea[1].some((z) => z[0] === 'review') && ea[1].some((z) => z[1] === 'pending') && JSON.stringify(ea) === JSON.stringify(en), 'y su archivo de datos dice lo mismo');
      const BL = cargar('apps/web/app/repartidor/alta-bloques.ts'), pinta = (p) => JSON.stringify(BL.bloquesAlta({ E2: (es) => es, es: true, d: { estado: p.estado, papeles: p, pagos: { cuenta: { estado: 'enabled', pagos: true } } }, ir: () => {}, volver: () => {} }));
      ok(/Estamos revisando tus papeles/.test(pinta(la.papeles)) && !/en pausa|reten|menor/i.test(pinta(la.papeles) + pa), 'y su pantalla dice «Estamos revisando tus papeles»');
      ok((await ADM.rep360(revisor, A.u)).indep.motivo.texto.es === 'En pausa por sus papeles' && (await ADM.rep360(admin, A.u)).indep.motivo.texto.es === 'En pausa por sus papeles: licencia de conducir', 'el equipo lee lo de cualquier papel que falta');
      ok(!(await PAP.enlaceDocumento(A.u, A.docs.license)), 'su archivo sigue sin abrirse');
      await PAP.barrerPapeles(); await RL.barrerRetenciones(); ok((await est(A.u)) === 'paused papeles:license' && !avisosDe(A.u).length, 'el barrido no lo reactiva ni le avisa');
      // Subir otro no lo saca de la revisión.
      const otro = await doc.subir(A.u, await papel(++semilla, {}), 'license'); await doc.revisar(otro.id, true);
      ok((await doc.fila(A.docs.license)).status === 'replaced' && (await est(A.u)) === 'paused papeles:license' && !(await puede(A.u)) && (await PAP.misPapeles(A.u)).estado === 'review' && (await PAP.misPapeles(A.u)).documentos.find((x) => x.tipo === 'license').estado === 'pending', 'con otro ya aprobado, sigue esperando al Admin');
      AVISOS.length = 0; const lv = await decidir(k.id, 'levantar');
      ok(lv.ok && (await est(A.u)) === 'active' && (await puede(A.u)) && avisosDe(A.u).join() === 'drv_indep_activo', 'el Admin lo levanta: vuelve a recibir solo, con el aviso de siempre');
      const C = await activo('Noa'), kc = await apartar(C, 'insurance'), pasos = [];
      ok((await decidir(kc.id, 'confirmar')).ok && (await est(C.u)) === 'paused papeles:insurance' && !(await puede(C.u)), 'el Admin lo confirma: en pausa, le falta ese documento');
      const c2 = await doc.subir(C.u, await papel(++semilla, {}), 'insurance'); await doc.revisar(c2.id, true); ok((await est(C.u)) === 'active', 'y al aprobarle otro, vuelve');
      // Uno que todavía no se aprobó no pone en pausa a quien ya recibe.
      const o = await otraEscena(); await retenida(await achicada(o, 800, 80), await cuenta('Vecino')); const r5 = await doc.subir(C.u, o, 'registration');
      ok(!!(await apartado('documento', r5.id)) && (await est(C.u)) === 'active', 'uno por aprobar que espera al Admin no detiene a quien ya recibe'); }

    console.log('P4 · Un papel normal se guarda como siempre');
    { const u = await conductor('Mara'), b = await papel(suf % 500 + 3, {}), r = await doc.subir(u, b), g = await hay((await doc.fila(r.id)).clave);
      const espera = await sharp(b).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
      ok(r.ok && g.equals(espera), 'los mismos bytes: 2000 y calidad 85'); ok(!(await apartado('documento', r.id)) && (await doc.revisar(r.id, true)).ok, 'sin caso, y se aprueba'); }

    console.log('P5 · 200 papeles variados: ninguno se aparta');
    { const vivas = Number((await qs1(`select count(*) as n from retencion_legal where firma is not null and estado <> 'levantada'`)).n), casosFalsos = [];
      const tipos = Array.isArray(TIPOS) ? TIPOS : Object.keys(TIPOS), distintas = new Set();
      for (let i = 0; i < 200; i++) { const f = await HF.firma(sharp(await canon(await papel(5000 + i, { tipo: tipos[i % tipos.length] })))); distintas.add(f); if (f && (await q1(`select retencion_parecida($1) as v`, [f])).v) casosFalsos.push(i); }
      ok(vivas >= 8 && distintas.size === 200 && casosFalsos.length === 0, `200 papeles (${distintas.size} firmas distintas) contra ${vivas} retenidas: ${casosFalsos.length} casos`); }

    console.log('Retener desde la cola');
    { const u = await conductor('Nora'), A1 = pdf(`uno ${suf}`), r = await doc.subir(u, A1); ok(r.ok && !(await apartado('documento', r.id)), 'entra como siempre, sin caso');
      const sin = staffDe(revisor.id, ['dlv:ver'], 'x'); ok(!(await como(sin, () => AR.papelRevisar(r.id, false, 'menores', 'Nota'))).ok, 'retenerlo pide el permiso de revisar');
      const fuera = staffDe(revisor.id, ['dlv:ver', 'dlv:aprobar'], 'x', ['alw']); ok(!(await como(fuera, () => AR.papelRevisar(r.id, false, 'menores', 'Nota'))).ok, 'y su ciudad'); AUD.length = 0;
      const h = await doc.revisar(r.id, false, 'menores'), f = await doc.fila(r.id), a = await apartado('documento', r.id);
      ok(h.ok && f.status === 'rejected' && f.motivo === 'otro_documento' && a?.estado === 'retenida', 'quien lo revisa lo retiene desde su cola');
      ok(AUD.some((x) => x.action === 'fotos.caso.abrir' && x.targetId === null && x.after === null), 'y la auditoría no dice cuál ni por qué');
      const l = await qs1(`select r.id::text, r.estado from retencion_legal r where r.media_id = $1`, [a.media]), k = (await casos(l.id))[0]; ok(l.estado === 'sin_confirmar' && k?.status === 'open', 'lo decide un Admin');
      const v = await ver(l.id, admin); ok(v.s === 200 && v.tipo === 'application/pdf' && /^attachment/.test(v.cd) && /sandbox/.test(v.csp) && v.b.equals(A1), 'que lo recibe con las cabeceras de un documento');
      const o = await conductor('Olga'), r2 = await doc.subir(o, A1), r3 = await doc.subir(o, pdf(`dos ${suf}`)); ok(!r2.ok && r2.msg.es === NO_ES && r3.ok, 'el mismo archivo ya no entra; otro, sí');
      ok((await decidir(k.id, 'levantar')).ok && (await apartado('documento', r.id)).estado === 'levantada' && (await doc.fila(r.id)).status === 'rejected' && (await doc.subir(o, A1)).ok, 'al levantarlo se puede volver a subir'); }

    console.log('Lo que espera no se borra');
    { const u = await conductor('Pía'), o = await otraEscena(); await retenida(await achicada(o, 800, 80), await cuenta('Vecino')); const r = await doc.subir(u, o), c = (await doc.fila(r.id)).clave;
      await q(`update users set status = 'deleted', purged_at = now() where id = $1`, [u]); ok((await q1(`select status from users where id = $1`, [u])).status === 'deleted', 'con su cuenta borrada');
      await PAP.barrerPapeles().catch((x) => console.log('  (barrido)', String(x).slice(0, 200)));
      ok((await doc.fila(r.id)).status === 'pending' && !!(await hay(c)), 'la purga de papeles deja su archivo mientras lo mira un Admin');
      const k = (await casos((await apartado('documento', r.id)).id))[0]; await decidir(k.id, 'levantar'); }

    console.log('La cuenta se borra mientras su papel espera');
    { const abre = (b, id) => { const d = b && CI.descifrarAparte(b, `datos:${id}`); return d ? JSON.parse(d.toString()) : null; };
      const espera = async (clase, id) => qs1(`select id::text, estado, datos_cifrados as datos from retencion_papeles where clase = $1 and papel_id = $2`, [clase, id]);
      const borrarCuenta = async (u) => { await q(`update users set delete_at = now() - interval '1 minute', delete_reason = 'priv' where id = $1`, [u]); const r = await PG.purgarCuenta(u); const x = await q1(`select purged_at is not null as p, phone from users where id = $1`, [u]); return r.ok && x.p; };
      let nb = 0; const negocioDe = async (u) => { const id = `pre-${suf}-${++nb}`; await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, address, owner_user_id) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{pedidos}', '18 N Wyoming St, Hazleton PA 18201', $3)`, [id, `Neutro ${suf} ${nb}`, u]); await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'owner', 'Neutra', 'active')`, [id, u]);
        return (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, status, online) values ($1, $2, 'Chofer Neutra', $3, 'active', false) returning id::text`, [id, await cuenta('Chofer'), `+1${telLibre()}`])).id; };
      for (const T of [doc, ramp]) for (const que of ['confirmar', 'levantar']) {
        const u = T === doc ? await conductor('Tita') : await cuenta('Tita'), d = T === ramp ? await negocioDe(u) : null, tel = (await q1(`select phone from users where id = $1`, [u])).phone;
        const o = await otraEscena(); await retenida(await achicada(o, 800, 80), await cuenta('Vecino'));
        const r = T === doc ? await doc.subir(u, o) : await RAMP.guardarRamp(u, d, vence, archivo(o)), arch = await hay((await T.fila(r.id)).clave);
        if (que === 'levantar') { for (let i = 0; i < 12 && !(await espera(T.clase, r.id)).datos; i++) await RL.barrerRetenciones(); ok(!!abre((await espera(T.clase, r.id)).datos, (await espera(T.clase, r.id)).id), `${T.nombre}: los datos de la cuenta se guardan al apartarlo, cifrados`); }
        ok(await borrarCuenta(u), `${T.nombre}: la cuenta queda purgada de verdad`);
        const e1 = await espera(T.clase, r.id), dt = abre(e1.datos, e1.id); ok(e1.estado === 'espera' && dt?.telefono === tel && dt.cuenta === u, 'sus datos siguen guardados en el caso, que sigue abierto');
        await PAP.barrerPapeles().catch(() => {}); await RAMP.purgarRamp().catch(() => {}); ok(!!(await hay((await T.fila(r.id)).clave)), 'y su archivo');
        const kk = (await casos(e1.id))[0], h = await decidir(kk.id, que), e2 = await espera(T.clase, r.id); if (!h.ok) console.log('   ', JSON.stringify(h));
        if (que === 'confirmar') { const l = await qs1(`select l.id::text, l.datos_cifrados as datos, l.copia_sha256 as sha, l.quien_subio::text as quien from retencion_legal l join retencion_papeles p on p.media_id = l.media_id where p.id = $1`, [e1.id]), dl = abre(l?.datos, l?.id); ok(h.ok && e2.estado === 'retenida' && !e2.datos && dl?.telefono === tel && l.quien === u && l.sha === sha(arch), 'al confirmarlo pasan a su retención, con la copia'); }
        else ok(h.ok && e2.estado === 'levantada' && e2.datos === null, 'al levantarlo se borran'); } }

    console.log('Uno que el Admin levantó');
    for (const T of [doc, ramp]) { const levantado = async () => { const u = T === doc ? await conductor('Vera') : duena, o = await otraEscena(); await retenida(await achicada(o, 800, 80), await cuenta('Vecino')); const r = await T.subir(u, o), a = await apartado(T.clase, r.id); await decidir((await casos(a.id))[0].id, 'levantar'); return { u, o, id: r.id, a: a.id }; };
      const x = await levantado(); ALM.copias = 0; const h = await T.revisar(x.id, false, 'menores').catch((e) => ({ ok: false, e: String(e.message) })), a = await apartado(T.clase, x.id); if (!h.ok) console.log('   ', JSON.stringify(h));
      const l = a.media && await qs1(`select id::text, estado, copiada_at is not null as copiada, huellas from retencion_legal where media_id = $1`, [a.media]), anotadas = (await q1(`select huellas from papel_huellas where clase = $1 and papel_id = $2`, [T.clase, x.id])).huellas;
      ok(h.ok && a.id === x.a && a.estado === 'retenida' && l.estado === 'sin_confirmar' && l.copiada && ALM.copias === 1 && (await T.fila(x.id)).status === 'rejected', `${T.nombre}: quien lo revisa lo puede retener, con una sola copia`);
      ok(anotadas.length >= 2 && anotadas.every((s) => l.huellas.includes(s)), 'con las huellas que se anotaron al llegar'); const s2 = await T.subir(x.u, x.o); ok(!s2.ok && s2.msg.es === NO_ES, 'y el archivo original ya no entra');
      const k = (await casos(l.id))[0]; ok(k?.status === 'open' && (await decidir(k.id, 'levantar')).ok && (await apartado(T.clase, x.id)).estado === 'levantada', 'lo decide un Admin');
      // Su contenido se retiene después de levantarlo.
      const y = await levantado(); ok(!!(await T.enlace(y.id)), 'levantado, el equipo lo abre'); await retenida(y.o, await cuenta('Vecino'));
      ok((await T.enlace(y.id)) === null && !(await T.enCola(y.id)), 'si ese contenido se retiene después, deja de verse'); for (let i = 0; i < 12 && (await apartado(T.clase, y.id)).estado !== 'espera'; i++) await RL.barrerRetenciones();
      const K = await casos(y.a), ab = K.filter((z) => z.status === 'open'); ok((await apartado(T.clase, y.id)).estado === 'espera' && ab.length === 1, 'y vuelve a un Admin, con un caso');
      ok((await decidir(ab[0].id, 'levantar')).ok && !!(await T.enlace(y.id)), 'levantado otra vez, sigue su revisión'); await RL.barrerRetenciones(); ok((await apartado(T.clase, y.id)).estado === 'levantada' && !(await casos(y.a)).some((z) => z.status === 'open'), 'y lo de antes de su decisión no lo aparta de nuevo'); }

    console.log('Otra persona del equipo decidió antes');
    for (const T of [doc, ramp]) { const u = T === doc ? await conductor('Zoe') : duena, r = await T.subir(u, await papel(suf % 300 + (T === doc ? 41 : 42), {})); ALM.copias = 0;
      ALM.alLeer = async () => { await q(T === doc ? `update driver_documents set status = 'rejected', reviewed_by = $2, reject_code = 'ilegible' where id = $1` : `update driver_alcohol_certs set status = 'rejected', reviewed_by = $2, reviewed_at = now(), reject_code = 'ilegible' where id = $1`, [r.id, admin.id]); };
      const h = await T.revisar(r.id, false, 'menores').catch((e) => ({ ok: false, mensaje: String(e.message) })), h2 = await T.revisar(r.id, false, 'menores'); ALM.alLeer = null; if (!/ya se decidió/.test(JSON.stringify(h))) console.log('   ', JSON.stringify(h));
      ok(!h.ok && /ya se decidió/.test(JSON.stringify(h)) && JSON.stringify(h) === JSON.stringify(h2) && ALM.copias === 0 && !(await apartado(T.clase, r.id)), `${T.nombre}: lee que ya se decidió, y no queda ninguna copia`); }

    console.log('El archivo de un papel que espera');
    { // Un documento cuyo contenido se retiene después, en el caso del Admin.
      const [u1, u2] = [await conductor('Sol'), await conductor('Sol')], A = pdf(`tres ${suf}`), r1 = await doc.subir(u1, A), r2 = await doc.subir(u2, A), normal = await doc.subir(await conductor('Sol'), pdf(`cuatro ${suf}`)); await doc.revisar(normal.id, false, 'menores'); const ln = await qs1(`select id::text from retencion_legal where media_id = $1`, [(await apartado('documento', normal.id)).media]);
      ok((await doc.revisar(r1.id, false, 'menores')).ok, 'se retiene uno'); for (let i = 0; i < 12 && !(await apartado('documento', r2.id)); i++) await RL.barrerRetenciones(); const a = await apartado('documento', r2.id), v = await ver(a.id, admin), n0 = await ver(ln.id, admin);
      ok(a.estado === 'espera' && v.s === 200 && v.b.equals(A) && v.tipo === 'application/pdf' && [v.tipo, v.cd, v.csp, v.cc].join() === [n0.tipo, n0.cd, n0.csp, n0.cc].join(), 'el otro sale con su tipo y las mismas cabeceras que cualquiera');
      // Falta su archivo: el caso se decide igual.
      const o = await otraEscena(); await retenida(await achicada(o, 800, 80), await cuenta('Vecino')); const x1 = await doc.subir(u1, o), x2 = await doc.subir(u2, o), ax = await apartado('documento', x1.id); await MR.borrarObjeto((await doc.fila(x1.id)).clave);
      const h = await decidir((await casos(ax.id))[0].id, 'confirmar'); if (!h.ok) console.log('   ', JSON.stringify(h)); const F = async (id) => qs1(`select l.sin_archivo_at is not null as sin, l.copiada_at is not null as copiada, l.estado from retencion_papeles p join retencion_legal l on l.media_id = p.media_id where p.clase = 'documento' and p.papel_id = $1`, [id]), [f1, f2] = [await F(x1.id), await F(x2.id)];
      ok(h.ok && f1?.sin && !f1.copiada && f2?.copiada && !f2.sin && f1.estado === 'confirmada' && f2.estado === 'confirmada' && (await doc.fila(x1.id)).status === 'rejected' && (await doc.fila(x2.id)).status === 'rejected', 'si a uno le falta el archivo, se confirman los dos y queda anotado');
      // La purga vuelve a mirar con la fila tomada.
      for (const T of [doc, ramp]) { const u = T === doc ? await conductor('Sol') : duena, r = await T.subir(u, await papel(suf % 300 + (T === doc ? 43 : 44), {})), clave = (await T.fila(r.id)).clave, tabla = T === doc ? 'driver_documents' : 'driver_alcohol_certs', c = await DUENO.connect();
        await T.revisar(r.id, false); await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(T === doc ? `update driver_documents set updated_at = now() - interval '400 days' where id = $1` : `update driver_alcohol_certs set created_at = now() - interval '800 days', reviewed_at = now() - interval '800 days' where id = $1`, [r.id]); await c.query('commit');
        let barre; try { await c.query('begin'); await c.query(`select 1 from ${tabla} where id = $1 for update`, [r.id]); barre = (T === doc ? PAP.barrerPapeles() : RAMP.purgarRamp()).catch((e) => console.log('  (barrido)', String(e).slice(0, 160)));
          let espera = false; for (let i = 0; i < 100 && !espera; i++) { await new Promise((z) => setTimeout(z, 100)); espera = (await q1(`select exists (select 1 from pg_stat_activity where wait_event_type = 'Lock' and query like '%papel_tomar%') as v`)).v; } ok(espera, `${T.nombre}: la purga espera la fila del papel`);
          await c.query(`insert into retencion_papeles (clase, papel_id, quien_subio, de_quien, city_id, sha256, huellas) values ($1, $2, $3, $3, 'hzl', $4, array[$4::text])`, [T.clase, r.id, u, sha(Buffer.from(`${T.clase}${r.id}`))]); await c.query('commit'); } finally { c.release(); }
        await barre; ok(!!(await hay(clave)) && (await T.fila(r.id)).status !== 'purged', 'y si se apartó entre medias, su archivo se queda');
        await q(`update retencion_papeles set estado = 'levantada', decidida_por = $3, decidida_at = now() where clase = $1 and papel_id = $2`, [T.clase, r.id, admin.id]); await (T === doc ? PAP.barrerPapeles() : RAMP.purgarRamp()).catch(() => {}); ok(!(await hay(clave)), 'levantado, sale en su plazo'); } }

    console.log('Quién toca la tabla');
    { const u = await conductor('Rita'), lee = async (x, tabla = 'retencion_papeles') => { try { return (await ACC.qAcceso(x, `select count(*)::int as n from ${tabla}`)).rows[0].n; } catch { return -1; } };
      ok((await lee({ usuario: u })) <= 0 && (await lee({ negocio: B })) <= 0 && (await lee({ equipo: revisor.id })) <= 0 && (await lee({ equipo: admin.id })) > 0 && (await lee({ sistema: 'barrido' })) > 0, 'solo un Admin y el sistema la leen'); ok((await lee({ usuario: u }, 'papel_huellas')) <= 0 && (await lee({ equipo: revisor.id }, 'papel_huellas')) <= 0, 'ni las huellas');
      const anota = async (quien, id) => { try { await ACC.qAcceso({ usuario: quien }, `select retencion_papel_anotar($3::uuid, 'documento', $1::bigint, array[$2::text], null)`, [id, sha(Buffer.from('x')), quien]); return true; } catch { return false; } };
      const r = await doc.subir(u, await papel(suf % 400 + 9, {})); ok(!(await anota(await cuenta('Vecino'), r.id)) && !(await anota(u, r.id)), 'anotar: solo en la subida y su propio papel');
      const borra = await q(`delete from retencion_papeles where id = (select id from retencion_papeles limit 1)`).then(() => true, () => false); ok(!borra, 'nada se borra'); }

    console.log('La mirada diaria completa la firma');
    { const f = await retenida(await otraEscena(), await cuenta('Vecino'));
      const c = await DUENO.connect();
      try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`update retencion_legal set firma = null, vista_at = null where media_id = $1`, [f.id]); await c.query('commit'); } finally { c.release(); }
      for (let i = 0; i < 12 && !(await retenciones(f.sha))[0].firmada; i++) await RL.barrerRetenciones(); ok((await retenciones(f.sha))[0].firmada, 'la firma se completa desde su copia'); }
  } catch (e) { fallas++; console.log('  ✗ se detuvo:', e.stack || e); } finally {
    if (permiso) await q(`update role_permissions set allowed = $1 where role = 'ciudad' and section = 'dlv' and action = 'aprobar'`, [permiso.allowed]).catch(() => {});
    if (bandera) await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.independientes'`, [bandera.enabled, bandera.scope, bandera.cities]).catch(() => {});
    await q(`update queue_items q set status = 'decided', decision = 'levantada', decided_at = now() where q.subject_kind = 'retencion_legal' and q.status = 'open' and (exists (select 1 from retencion_legal r where r.id::text = q.subject_id and r.owner_kind in ('papel', 'user')) or exists (select 1 from retencion_papeles p where p.id::text = q.subject_id))`).catch(() => {});
    await q(`update businesses set status = 'closed' where id = $1 or id like $1 || '-%'`, [`pre-${suf}`]).catch(() => {});
    fs.rmSync(DIR, { recursive: true, force: true });
    await D.db().end().catch(() => {}); await DUENO.end().catch(() => {});
  }
  console.log(fallas ? `\n✗ ${fallas} de ${n}` : `\nOK (${n} comprobaciones)`);
  process.exit(fallas ? 1 : 0);
})();
