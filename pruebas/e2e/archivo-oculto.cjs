// Seguridad · S-84 · Un archivo está en su dirección pública mientras algo visible lo usa. Con fotos NEUTRAS (un color liso) y el código real de la app
// (pruebas/lib/ts-servidor.cjs › cargarApp) contra la base y el almacén de la corrida; «sin sesión» es pedirle el archivo al almacén, que es lo que sirve nginx.
//   1 · Cada fila del mapa: esconder → la maestra y cada variante dejan de estar, con su copia igual; volver a mostrar → vuelven.
//   2 · Lo que no se mueve: agotado, pausado, terminado, una dirección que algo visible comparte, una subida sin guardar todavía, un tipo sin mapear.
//   3 · Nunca vuelve lo retenido, lo rechazado ni lo oculto por la revisión.
//   4 · Una caída entre la copia y el borrado; dos a la vez; una copia que no es igual no deja salir nada.
//   5 · Después de mover: retener la conserva, la purga saca la copia, y el barrido de huérfanas la guarda mientras su fila viva.
//   6 · Un negocio con 500 fotos: una fila en la cola, por tandas y con su cursor; lo que se vuelve a pedir manda; lo que sale, primero.
//   9 · Quien la lee (pedido, apartado, renta, cita, perfil, tabla, mensajes) ve un hueco mientras no se ve, con la misma condición; el dueño, la suya.
//  10 · Un ancho sin anotar, una variante sin su original, y una sola fila en la cola por dueño que se vuelve a abrir.
//   7 · La ruta: sin sesión, otra persona, quien la subió, el equipo del negocio con y sin esa parte, y el de To'Latino con y sin permiso o ciudad.
//   8 · Lo que ya estaba quitado sale con el barrido de huérfanas; un archivo recién subido, no.
// Uso: node pruebas/e2e/archivo-oculto.cjs. Guardián loOcultoNoQuedaAbierto; al revés: alrevesArchivoOculto.
const ENT = require('../lib/entorno.cjs');
require('../lib/base-rota.cjs').devolver();
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre, delAlmacen } = require('../lib/negocio-nuevo.cjs');
const crypto = require('crypto'), path = require('path');
const sharp = require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.MEDIOS_S3_URL = process.env.MEDIOS_S3_URL || `http://127.0.0.1:${process.env.PRUEBAS_S3_PUERTO || 3900}`;
for (const k of ['DB_ACCESO_LLAVE', 'DATOS_SECRET', 'AUTH_SECRET']) if (!process.env[k]) { try { const v = ENT.sec(k); if (v) process.env[k] = v; } catch { /* el lector real lo dice */ } }

let n = 0, fallas = 0;
const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const D = cargar('apps/web/lib/db.ts');
const q = async (s, v = []) => (await D.db().query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const SESION = { staff: null, yo: null };
const MR = cargar('apps/web/lib/medios.ts'), CORTE = { antesDeBorrar: null, daniar: false };
// El almacén real, con un corte a pedido (una caída entre la copia y el borrado) y una copia que llega distinta.
const MED = { ...MR, borrarObjeto: async (k) => { if (CORTE.alBorrar) { const f = CORTE.alBorrar; CORTE.alBorrar = null; await f(); } if (CORTE.antesDeBorrar) { CORTE.antesDeBorrar = null; throw new Error('corte a propósito'); } return MR.borrarObjeto(k); },
  guardarObjeto: async (k, b, t) => MR.guardarObjeto(k, CORTE.daniar && k.startsWith('privado/rev/') ? Buffer.concat([b, Buffer.from('x')]) : b, t) };
const STUBS = {
  'apps/web/lib/db.ts': D, 'apps/web/lib/medios.ts': MED,
  'apps/web/lib/admin.ts': { staff: async () => SESION.staff, requerir: async () => SESION.staff, auditar: (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id) values ('staff', $1, $2, $3, $4, $5)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null]) },
  'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : async () => undefined) }),
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, yo: async () => SESION.yo },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const app = (f) => cargarApp(f, STUBS);
const AP = app('apps/web/lib/archivo-publico.ts'), AH = app('apps/web/lib/almacen-huerfanas.ts'), RL = app('apps/web/lib/retencion-legal.ts'), CI = cargar('apps/web/lib/cifrado.ts'), PG = app('apps/web/lib/datos/purgar.ts');
const { NextRequest } = require(require.resolve('next/server', { paths: [path.join(ENT.RAIZ, 'apps/web')] })), RUTA = app('apps/web/app/api/medios/fuera/[clave]/route.ts');
const S = { sistema: 'barrido' }, ACC = app('apps/web/lib/acceso-db.ts'), qs = async (s, v = []) => (await ACC.qAcceso(S, s, v)).rows;
const lisa = () => { const [r, g, b] = crypto.randomBytes(3); return sharp({ create: { width: 400, height: 250 + crypto.randomInt(200), channels: 3, background: { r, g, b } } }).jpeg({ quality: 90 }).toBuffer(); };
const hay = async (k) => { try { return await MR.leerObjeto(k); } catch (e) { if (/404/.test(String(e.message))) return null; throw e; } };
const ANCHOS = [320, 400], claves = (u) => [`n/${u}.jpg`, ...ANCHOS.map((w) => `n/${u}.w${w}.webp`)];
const TODO = { claves: new Set(), media: new Set() };
/* Una foto ya subida (hace 2 h, salvo que se diga), con su maestra y sus variantes. */
const foto = async (kind, owner, o = {}) => {
  const id = crypto.randomUUID(), b = o.datos ?? await lisa(), url = o.url ?? `/medios/n/${id}.jpg`;
  if (!o.url) { await MR.guardarObjeto(`n/${id}.jpg`, b, 'image/jpeg'); if (!o.soloMaestra) for (const w of ANCHOS) await MR.guardarObjeto(`n/${id}.w${w}.webp`, await sharp(b).resize(w).webp().toBuffer(), 'image/webp'); for (const k of [...claves(id), `privado/rev/${id}.jpg`]) TODO.claves.add(k); }
  await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, var_widths, var_bytes, var_at, created_at) values ($1, $2, $3, $4, 400, 300, $5, $6, $7, $8, $9, '{1000,1000}', now(), now() - make_interval(mins => $10))`,
    [id, kind, String(owner), url, o.subio ?? null, o.status ?? 'visible', b.length, crypto.createHash('sha256').update(b).digest('hex'), ANCHOS, o.hace ?? 120]);
  TODO.media.add(id);
  return { id, url, datos: b };
};
const publico = async (u) => { const r = []; for (const k of claves(u)) r.push((await delAlmacen(`/${k}`)).s); return r; };
const fuera = async (f) => { const c = await hay(`privado/rev/${f.id}.jpg`); return (await publico(f.id)).every((s) => s === 404) && !!c && c.equals(f.datos); };
const dentro = async (f) => { const m = await hay(`n/${f.id}.jpg`); return (await publico(f.id)).every((s) => s === 200) && !!m && m.equals(f.datos); };
/* La cola, solo la de esta prueba: lo que otra dejó pendiente se aparta y se devuelve al final. */
const barrer = async (o) => { await qs(`update archivos_por_conciliar set proxima = now() where estado = 'pendiente' and proxima > now() and proxima < now() + interval '1 day'`); return AP.barrerArchivos(o); };
/* Una fila nueva a partir de otra de la semilla, con sus cambios (sin las columnas que la base genera). */
const clonar = async (tabla, donde, cambios) => {
  const cols = (await q(`select column_name as c from information_schema.columns where table_schema = 'public' and table_name = $1 and is_generated = 'NEVER' and not (is_identity = 'YES')`, [tabla])).map((x) => `"${x.c}"`).join(', ');
  return (await q1(`insert into ${tabla} (${cols}) select ${cols} from jsonb_populate_record(null::${tabla}, (select to_jsonb(t) from ${tabla} t where ${donde} limit 1) || $1::jsonb) returning id::text`, [JSON.stringify(cambios)])).id;
};
/* El negocio de la prueba no es organizador verificado: sin una persona que lo aprobara, la base no deja publicar la copia. */
const EVENTO_VIVO = `status = 'live' and approved_by is not null`;
const staffDe = (id, permisos, cities = []) => ({ id, role: 'x', roleName: 'x', cities, ciudadesRol: cities, ciudadVista: null, colas: [], puede: (s, a) => permisos.includes(`${s}:${a}`) });
const cuenta = async (nombre, o = {}) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test, photo_url) values ($1, now(), $2, 'Neutra', 'hzl', 'es', true, $3) returning id::text`, [`+1${telLibre()}`, nombre, o.foto ?? null])).id;

(async () => {
  let DESDE = null;
  try {
    DESDE = (await q1(`select clock_timestamp()::text as t`)).t;
    await qs(`update archivos_por_conciliar set proxima = now() + interval '30 days' where estado = 'pendiente'`);
    const suf = crypto.randomBytes(4).toString('hex'), duena = await cuenta('Dueña'), otra = await cuenta('Otra');
    let k = 0;
    const negocio = async () => { const id = `s84-${suf}-${++k}`; await clonar('businesses', `status = 'active' and city_id = 'hzl'`, { id, name: `Neutro ${suf} ${k}`, slug: id, logo_url: null, phone: null, owner_user_id: null }); return id; };
    const articulo = (b, fotos, o = {}) => clonar('items', `status = 'live' and removed_at is null and restricted is null and alcohol_class is null and template_id is null`, { business_id: b, photos: fotos, section_id: null, group_ids: [], ...o });
    const B = await negocio();

    console.log('1 · Cada fila del mapa');
    const probar = async (que, f, esconder, volver) => {
      await barrer(); ok(await dentro(f), `${que}: se ve y está en su dirección`);
      await esconder(); await barrer(); ok(await fuera(f), `${que}: escondido, 404 en la maestra y en cada variante, y su copia igual`);
      ok((await q1(`select rev_llave from media where id = $1`, [f.id])).rev_llave === null, `${que}: no queda marcada como de la revisión`);
      await volver(); await barrer(); ok(await dentro(f), `${que}: al volver a verse, vuelve con sus variantes`);
    };
    const est = (t, id, c, a, b) => [() => q(`update ${t} set ${c} = ${a} where id::text = $1`, [id]), () => q(`update ${t} set ${c} = ${b} where id::text = $1`, [id])];
    const fB = await foto('business', B); for (const s of ['suspended', 'hidden', 'closed']) await probar(`negocio (${s})`, fB, ...est('businesses', B, 'status', `'${s}'`, `'active'`));
    const fL = await foto('user', duena); await q(`update businesses set logo_url = $2 where id = $1`, [B, fL.url]); await probar('logo', fL, ...est('businesses', B, 'status', `'suspended'`, `'active'`));
    const fI = await foto('user', duena), I = await articulo(B, [fI.url]); await probar('artículo escondido', fI, ...est('items', I, 'status', `'hidden'`, `'live'`)); await probar('artículo quitado', fI, ...est('items', I, 'removed_at', 'now()', 'null'));
    await probar('artículo de un negocio suspendido', fI, ...est('businesses', B, 'status', `'suspended'`, `'active'`));
    const fM = await foto('member', 'x'), M = (await q1(`insert into business_members (business_id, kind, display_name, status, photo_url, show_on_page) values ($1, 'staff', 'Neutra', 'active', $2, true) returning id::text`, [B, fM.url])).id; await q(`update media set owner_id = $2 where id = $1`, [fM.id, M]);
    await probar('persona del equipo', fM, ...est('business_members', M, 'hidden_by_admin', 'now()', 'null'));
    const R = await clonar('reviews', `status = 'visible'`, { business_id: B, operation_id: null, user_id: otra }), fR = await foto('review', R); await probar('reseña', fR, ...est('reviews', R, 'status', `'hidden'`, `'visible'`));
    const P = await clonar('business_posts', `status = 'live' and link_kind = 'none'`, { business_id: B, pinned: false, coupon_code: null, item_id: null }), fP = await foto('post', P); await probar('novedad', fP, ...est('business_posts', P, 'hidden_at', 'now()', 'null'));
    const E = await clonar('events', EVENTO_VIVO, { business_id: B, slug: `s84-${suf}`, number: null }), fE = await foto('event', E); await probar('evento', fE, () => q(`update events set hidden_at = now(), hidden_reason = 'prueba' where id::text = $1`, [E]), () => q(`update events set hidden_at = null, hidden_reason = null where id::text = $1`, [E]));
    const C = await clonar('com_posts', `status = 'visible' and author_kind = 'user'`, { author_user_id: otra }), fC = await foto('com_post', C, { subio: otra }); await probar('publicación', fC, () => q(`update com_posts set status = 'hidden', hidden_by = 'admin', hidden_reason = 'prueba', hidden_at = now() where id::text = $1`, [C]), () => q(`update com_posts set status = 'visible', hidden_by = null, hidden_reason = null, hidden_at = null where id::text = $1`, [C]));
    const fU = await foto('user', otra, { subio: otra }); await q(`update users set photo_url = $2 where id = $1`, [otra, fU.url]); await probar('foto de la cuenta', fU, ...est('users', otra, 'status', `'banned'`, `'active'`));
    const fQ = await foto('business', B); await q(`update media set status = 'removed', removed_reason = 'autor', removed_at = now() where id = $1`, [fQ.id]); await barrer(); ok(await fuera(fQ), 'una foto quitada por su dueño: sale, con su copia');

    console.log('2 · Lo que no se mueve');
    const cola = async (t, d) => (await qs(`select count(*)::int as n from archivos_por_conciliar where tipo = $1 and dueno = $2 and estado = 'pendiente'`, [t, d]))[0].n;
    await q(`update items set sold_out = true, sold_out_at = now(), sell = false where id = $1::bigint`, [I]); ok(await cola('item', I) === 0, 'agotado: ni entra en la cola'); await barrer(); ok(await dentro(fI), 'agotado: sigue');
    await q(`update businesses set updated_at = now(), temp_closed_until = now() + interval '3 days' where id = $1`, [B]).catch(() => q(`update businesses set updated_at = now() where id = $1`, [B])); ok(await cola('negocio', B) === 0, 'una escritura corriente del negocio: ni entra en la cola');
    await q(`update events set status = 'paused' where id = $1::bigint`, [E]); await q(`update business_posts set status = 'stopped' where id = $1::bigint`, [P]); await barrer(); ok(await dentro(fE) && await dentro(fP), 'evento en pausa y novedad terminada: siguen');
    const fS = await foto('business', B), B2 = await negocio(), cS = await foto('business', B2, { url: fS.url }); await q(`update media set status = 'removed', removed_reason = 'autor', removed_at = now() where id = $1`, [fS.id]); await barrer(); ok(await dentro(fS), 'la dirección que otra foto visible comparte: sigue');
    await q(`update businesses set status = 'suspended' where id = $1`, [B2]); await barrer(); ok(await fuera(fS), 'y cuando esa tampoco se ve: sale'); await q(`update businesses set status = 'active' where id = $1`, [B2]); await barrer(); ok(await dentro(fS) && !!cS, 'y vuelve con ella');
    const fN = await foto('user', otra, { hace: 5, subio: otra }), uso = async (f) => (await q1(`select archivo_en_uso($1) as u`, [`n/${f.id}.jpg`])).u; ok(await uso(fN) === 'no_tocar' && await AP.conciliar(`n/${fN.id}.jpg`) === 'no_tocar' && await dentro(fN), 'una subida que todavía no se guardó: sigue');
    const fT = await foto('category', 'NEG-FOOD'), sinMapa = (await q1(`select archivo_se_ve('tipo_que_no_existe', '1') as a, archivo_se_ve('item', '999999999') as b`)); ok(await uso(fT) === 'en_uso' && sinMapa.a && sinMapa.b, 'la portada de una categoría, un tipo sin regla y una fila que no está: en uso');

    console.log('3 · Lo que no vuelve');
    const fX = await foto('business', B2), fY = await foto('business', B2), fZ = await foto('business', B2);
    await q(`update businesses set status = 'suspended' where id = $1`, [B2]); await barrer(); ok(await fuera(fX) && await fuera(fY) && await fuera(fZ), 'las tres salieron');
    const shaDe = (f) => crypto.createHash('sha256').update(f.datos).digest('hex');
    await q(`insert into photo_reviews (media_id, sha256, capa, decision, motivo) values ($1, $2, 'c2', 'rechazar', 'desnudez')`, [fX.id, shaDe(fX)]);
    await q(`update media set status = 'review', rev_llave = $2, rev_capa = 'c3', rev_motivo = 'reportes', rev_at = now() where id = $1`, [fY.id, `privado/rev/${fY.id}.jpg`]);
    await q(`insert into photo_reviews (media_id, sha256, capa, decision, motivo) values ($1, $2, 'c2', 'rechazar', 'menores')`, [fZ.id, shaDe(fZ)]);
    await q(`update businesses set status = 'active' where id = $1`, [B2]); await barrer();
    for (const [que, f] of [['rechazada', fX], ['oculta por la revisión', fY], ['retenida', fZ]]) ok(await fuera(f), `${que}: su negocio vuelve, ella no`);

    console.log('5 · Después de mover');
    ok(await RL.conservar.length >= 0 && (await ACC.txAcceso({ sistema: 'retencion' }, (c) => RL.conservar(c, fZ.id))) === 'hecha', 'retener una que ya no está en su dirección: queda conservada');
    const rZ = await q1(`select id::text, copia_sha256 as s from retencion_legal where media_id = $1`, [fZ.id]), aparte = rZ && await hay(`privado/legal/${rZ.id}.jpg`);
    ok(rZ?.s === shaDe(fZ) && !!aparte && CI.descifrarAparte(aparte, rZ.id)?.equals(fZ.datos), 'y su copia aparte es la misma foto');
    const pu = await cuenta('Purgada'), fG = await foto('business', B2, { subio: pu }); await q(`update businesses set status = 'suspended' where id = $1`, [B2]); await barrer(); ok(await fuera(fG), 'otra salió');
    const huerfanas = async (pre) => { await q(`update media_orphan_passes set finished_at = now() where finished_at is null`); await q(`update media_orphan_passes set started_at = started_at - interval '2 hours' where started_at > now() - interval '1 hour'`); let r; do { r = await AH.barrerHuerfanas({ prefijos: pre, ahora: Date.now() + 3 * 3600e3, tope: 5000, margenMin: 60 }); } while (r.pasada && !r.termino); return r; };
    await huerfanas(['privado/rev/']); ok(!!(await hay(`privado/rev/${fG.id}.jpg`)), 'el barrido de huérfanas guarda la copia mientras su fila vive');
    ok((await q1(`select state, reason from media_orphans where key = $1`, [`privado/rev/${fG.id}.jpg`]))?.reason === 'revision_sin_publicar', 'y no la cuenta como algo por explicar');
    await q(`update media set purged_at = now(), status = 'removed', url = 'borrada' where id = $1`, [fG.id]); await huerfanas(['privado/rev/']); ok(!(await hay(`privado/rev/${fG.id}.jpg`)), 'purgada su fila, la copia también sale');
    void PG;

    console.log('4 · Caídas y carreras');
    const B3 = await negocio(), fA = await foto('business', B3); await q(`update businesses set status = 'suspended' where id = $1`, [B3]);
    CORTE.antesDeBorrar = true; await barrer().catch(() => undefined); ok(await dentro(fA) && (await hay(`privado/rev/${fA.id}.jpg`))?.equals(fA.datos), 'una caída entre la copia y el borrado: no se pierde nada');
    ok(await cola('negocio', B3) === 1, 'y su fila sigue en la cola'); await barrer(); ok(await fuera(fA), 'la vuelta siguiente termina');
    await q(`update businesses set status = 'active' where id = $1`, [B3]); const dos = await Promise.all([AP.conciliar(`n/${fA.id}.jpg`), AP.conciliar(`n/${fA.id}.jpg`)]); await barrer(); ok(await dentro(fA) && dos.includes('vuelve'), `dos a la vez: ${dos.join(' y ')}, y queda bien`);
    const fD = await foto('business', B3); await q(`update businesses set status = 'suspended' where id = $1`, [B3]); CORTE.daniar = true; const dan = await AP.conciliar(`n/${fD.id}.jpg`); CORTE.daniar = false; ok(dan === 'sin_copia' && await dentro(fD), 'si la copia no es la misma, no sale nada');
    // La maestra se fue y las variantes no: la vuelta siguiente las saca. Y si vuelve a verse mientras se movía, vuelve.
    await barrer(); await MR.guardarObjeto(`n/${fD.id}.w320.webp`, Buffer.from('x'), 'image/webp'); ok(await AP.conciliar(`n/${fD.id}.jpg`) === 'sale' && await fuera(fD), 'una variante que quedó suelta también sale');
    await Promise.all([AP.conciliar(`n/${fD.id}.jpg`), q(`update businesses set status = 'active' where id = $1`, [B3])]); await barrer(); ok(await dentro(fD) && await dentro(fA), 'mostrar y mover a la vez: queda en su dirección');

    console.log('6 · Un negocio con 500 fotos');
    const B5 = await negocio(), una = await lisa(), ids = []; for (let i = 0; i < 500; i += 50) ids.push(...(await Promise.all(Array.from({ length: 50 }, () => foto('user', duena, { datos: una, soloMaestra: true })))));
    for (let i = 0; i < 500; i += 10) await articulo(B5, ids.slice(i, i + 10).map((f) => f.url)); await barrer({ presupuestoMs: 120_000 });
    await q(`update businesses set status = 'suspended' where id = $1`, [B5]); ok((await qs(`select count(*)::int as n from archivos_por_conciliar where estado = 'pendiente' and proxima < now() + interval '1 day'`))[0].n === 1, 'una sola fila en la cola');
    const t1 = await barrer({ presupuestoMs: 1500 }), a1 = (await qs(`select cursor, vistos from archivos_por_conciliar where tipo = 'negocio' and dueno = $1 and estado = 'pendiente'`, [B5]))[0];
    ok(t1.vistos > 0 && t1.vistos < 500 && !!a1?.cursor && a1.vistos === t1.vistos, `una vuelta corta avanza y guarda su cursor (${t1.vistos})`);
    await q(`update businesses set status = 'active' where id = $1`, [B3]); await q(`update businesses set status = 'hidden' where id = $1`, [B3]); await q(`update businesses set status = 'active' where id = $1`, [B3]);
    const pr = (await qs(`select tipo, dueno from archivos_por_conciliar where estado = 'pendiente' and proxima <= now() order by sentido, proxima, id limit 1`))[0]; ok(pr?.dueno === B5, 'lo que sale va antes que lo que vuelve');
    let s5 = t1.salieron; for (let i = 0; i < 40 && await cola('negocio', B5); i++) s5 += (await barrer({ presupuestoMs: 20_000 })).salieron;
    const quedan = (await Promise.all(ids.map((f) => MR.infoObjeto(`n/${f.id}.jpg`)))).filter(Boolean).length; ok(quedan === 0 && s5 === 500, `las 500 salieron, cada una una vez (${s5})`);

    console.log('7 · La ruta');
    const pedir = async (clave, yo, staff = null) => { SESION.yo = yo ? { id: yo } : null; SESION.staff = staff; const r = await RUTA.GET(new NextRequest(`http://local/api/medios/fuera/${clave}`), { params: Promise.resolve({ clave }) }); return { s: r.status, cc: r.headers.get('cache-control'), b: Buffer.from(await r.arrayBuffer()) }; };
    const B7 = await negocio(), sube = await cuenta('Sube'), due7 = await cuenta('Dueño'), cat7 = await cuenta('Catálogo'), msg7 = await cuenta('Mensajes'), eq = await cuenta('Equipo');
    for (const [u, kind, acc] of [[due7, 'owner', ['all']], [cat7, 'staff', ['cat']], [msg7, 'staff', ['msg']]]) await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, $3, 'Neutra', 'active', $4)`, [B7, u, kind, acc]);
    const f7 = await foto('user', sube, { subio: sube }); await articulo(B7, [f7.url]); await q(`update businesses set status = 'suspended' where id = $1`, [B7]); await barrer(); ok(await fuera(f7), 'no está en su dirección');
    const M7 = `${f7.id}.jpg`, V7 = `${f7.id}.w320.webp`, da = (r) => r.s === 200 && r.b.equals(f7.datos) && r.cc === 'private, no-store', nada = (r) => r.s === 404 && r.b.length === 0 && r.cc === 'private, no-store';
    ok(nada(await pedir(M7, null)), 'sin sesión: 404'); ok(nada(await pedir(M7, otra)) && nada(await pedir(M7, msg7)), 'otra persona, o alguien del negocio sin esa parte: el mismo 404');
    ok(da(await pedir(M7, sube)) && da(await pedir(M7, due7)) && da(await pedir(M7, cat7)) && da(await pedir(V7, due7)), 'quien la subió, el dueño y quien lleva el catálogo: la ven (también por la dirección de una variante), sin guardarse');
    ok(nada(await pedir(M7, eq, staffDe(eq, ['tx:ver']))) && nada(await pedir(M7, eq, staffDe(eq, ['neg:ver'], ['rdg']))), "el equipo de To'Latino sin el permiso, o de otra ciudad: 404");
    const aud = async () => (await q1(`select count(*)::int as n from audit_entries where action = 'fotos.fuera.ver' and target_id = $1`, [f7.id])).n, a0 = await aud();
    ok(da(await pedir(M7, eq, staffDe(eq, ['neg:ver'], ['hzl']))) && await aud() === a0 + 1, 'con el permiso y su ciudad: la ve, y queda en la auditoría');
    await q(`update users set merged_into = $2 where id = $1`, [sube, eq]); ok(nada(await pedir(M7, eq, staffDe(eq, ['neg:ver'], ['hzl']))), 'ni el equipo si es de su persona'); await q(`update users set merged_into = null where id = $1`, [sube]);
    await q(`update business_members set panel_off_at = now(), panel_off_by = $3, panel_off_reason = 'Una prueba' where business_id = $1 and user_id = $2`, [B7, cat7, eq]); ok(nada(await pedir(M7, cat7)), 'a quien se le quitó el panel: 404');
    for (const malo of [`${crypto.randomUUID()}.jpg`, `${f7.id}`, `${f7.id}.png`, `../rev/${f7.id}.jpg`]) ok(nada(await pedir(malo, due7)), `una dirección que no es: ${malo.slice(-12)}`);
    ok(nada(await pedir(`${fY.id}.jpg`, eq, staffDe(eq, ['neg:ver', 'cont:ver']))) && nada(await pedir(`${fZ.id}.jpg`, eq, staffDe(eq, ['neg:ver', 'cont:ver']))), 'lo de la revisión y lo retenido: 404 también para el equipo');
    await q(`update media set status = 'removed', removed_reason = 'admin', removed_at = now() where id = $1`, [f7.id]); ok(nada(await pedir(M7, sube)) && nada(await pedir(M7, due7)) && da(await pedir(M7, eq, staffDe(eq, ['neg:ver'], ['hzl']))), 'quitada por el equipo: solo el equipo');

    console.log('8 · Lo que ya estaba quitado');
    const f8 = await foto('business', B); await q(`update media set status = 'removed', removed_reason = 'autor', removed_at = now() where id = $1`, [f8.id]); await qs(`update archivos_por_conciliar set estado = 'hecha', hecha_at = now() where tipo = 'foto' and dueno = $1 and estado = 'pendiente'`, [f8.id]);
    const f9 = await foto('user', otra, { hace: 5, subio: otra }); await huerfanas(['n/']); ok(await fuera(f8), 'el barrido de huérfanas la saca, con su copia'); ok(await dentro(f9) && await dentro(fB), 'la recién subida y la que se ve siguen');
    const h2 = await huerfanas(['n/']); ok(h2.fallidos === 0 && await fuera(f8), 'repetirlo no cambia nada');
    let borra = ''; try { await qs(`delete from archivos_por_conciliar where tipo = 'negocio'`); } catch (e) { borra = e.message; } ok(/no se borra|permission denied/.test(borra), 'la cola no se borra');

    console.log('9 · Quien la lee');
    const FV = cargar('apps/web/lib/foto-se-ve.ts'), B9 = await negocio(), g9 = await foto('user', duena), l9 = await foto('user', duena), n9 = await foto('business', B9), I9 = await articulo(B9, [g9.url]), u9 = await cuenta('Lee'), a9 = await foto('user', u9, { subio: u9 });
    await q(`update businesses set logo_url = $2 where id = $1`, [B9, l9.url]); await q(`update users set photo_url = $2 where id = $1`, [u9, a9.url]);
    const E9 = await clonar('events', EVENTO_VIVO, { business_id: B9, slug: `s84-9-${suf}`, number: null }), e9 = await foto('event', E9);
    const m9 = (await q1(`insert into business_members (business_id, kind, display_name, status, photo_url, show_on_page) values ($1, 'staff', 'Neutra', 'active', $2, true) returning id::text`, [B9, l9.url])).id;
    const lee = async () => q1(`select (select ${FV.FOTO_ITEM('i')} from items i where i.id = $1::bigint) as item, ${FV.LOGO_NEG('b')} as logo, ${FV.FOTO_NEG('b')} as neg, ${FV.CARA_NEG('b')} as cara, (select ${FV.FOTO_CUENTA('u')} from users u where u.id = $3::uuid) as cuenta, (select ${FV.FOTO_EVENTO('e')} from events e where e.id = $4::bigint) as ev, (select ${FV.FOTO_PERSONA('m')} from business_members m where m.id = $5::uuid) as per from businesses b where b.id = $2`, [I9, B9, u9, E9, m9]);
    let v9 = await lee(); ok(v9.item === g9.url && v9.logo === l9.url && v9.neg === n9.url && v9.cara === l9.url && v9.cuenta === a9.url && v9.ev === e9.url && v9.per === l9.url, 'lo que se ve trae su foto');
    // Un pedido, un apartado y una renta de la semilla, puestos en este artículo y este negocio (y devueltos).
    const PE = app('apps/web/lib/pedir.ts'), AT = app('apps/web/lib/apartados.ts'), RE = app('apps/web/lib/rentas.ts'), VE = app('apps/web/lib/vecinos.ts');
    const conFoto = async (x, leer, que, panel) => {
      if (!x) { ok(false, `${que}: no hay uno en la semilla`); return; }
      await q(`update items set photos = $2 where id = $1::bigint`, [x.item, [g9.url]]);
      try {
        ok(JSON.stringify(await leer(x)).includes(g9.url), `${que}: con el artículo a la vista, trae su foto`);
        await q(`update items set status = 'hidden' where id = $1::bigint`, [x.item]); ok(!JSON.stringify(await leer(x)).includes(g9.url), `${que}: escondido, un hueco`);
        if (panel) ok(JSON.stringify(await panel(x)).includes(g9.url), `${que}: el panel del negocio la sigue trayendo`);
      } finally { await q(`update items set photos = $2, status = $3 where id = $1::bigint`, [x.item, x.photos, x.status]); }
    };
    // Un pedido, un apartado y una renta de esta prueba, de la misma persona, con el artículo de este negocio: el último de la base puede ser de otra prueba y no abrirse.
    const nueva = async (kind) => {
      const num = `${{ order: '', hold: 'A-', rental: 'T-' }[kind]}${crypto.randomInt(6e8, 7e8)}`, id = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, total_cents, pay_mode, sent_at, confirmed_at, scheduled_at, client_key, is_test)
        values ($1, $2, 'hzl', $3, $4, 'confirmed', '{}', 1000, 'local', now(), now(), now() + interval '1 day', $5, true) returning id::text`, [num, kind, B9, u9, crypto.randomUUID()])).id;
      return { id, num, uid: u9, biz: B9, item: I9, photos: [g9.url], status: 'live' };
    };
    const pd = await nueva('order'); await q(`update operations set mode = 'pickup' where id = $1::bigint`, [pd.id]); await q(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, $2::bigint, '{"es":"Neutro","en":"Neutral"}', 1, 1000, 1000)`, [pd.id, I9]);
    await conFoto(pd, (x) => PE.pedidoDe(x.uid, x.num, 'es'), 'el pedido');
    const ap = await nueva('hold'); await q(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, $2::bigint, '{"es":"Neutro","en":"Neutral"}', 1, 1000, 1000)`, [ap.id, I9]);
    await conFoto(ap, (x) => AT.apartadoVista(x.uid, x.num), 'el apartado', (x) => AT.apartadoPanel(x.biz, x.num));
    const re = await nueva('rental'); await q(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, status, payment_method, out_at) values ($1::bigint, $2, $3, 'hzl', $4::bigint, '{"es":"Neutro","en":"Neutral"}', 1000, 0, 1, 1000, current_date, current_date + 1, now() + interval '1 day', 'out', 'pm_neutro123', now())`, [re.id, B9, u9, I9]);
    await conFoto(re, (x) => RE.rentaVista(x.uid, x.num), 'la renta', (x) => RE.rentaPanel(x.biz, x.num)); ok(!/fotoPanel/.test(JSON.stringify([await RE.rentaVista(u9, re.num), await AT.apartadoVista(u9, ap.num)])), 'y al cliente no le llega la del panel');
    await q(`update rentals set status = 'back', back_at = now() where operation_id = $1::bigint`, [re.id]); await q(`update operations set status = 'done', done_at = now() where id = any ($1::bigint[])`, [[pd.id, ap.id, re.id]]);
    // Los perfiles: el vecino, lo mismo con su cuenta expulsada.
    await q(`insert into community_profiles (user_id, adult, welcome_at) values ($1, true, now()) on conflict (user_id) do update set adult = true, welcome_at = now()`, [u9]);
    const perfil = async () => JSON.stringify(await VE.perfilVecino(otra, u9));
    ok((await perfil()).includes(a9.url), `el perfil de un vecino trae su foto (${(await perfil()).slice(0, 160)})`);
    await q(`update businesses set status = 'closed' where id = $1`, [B9]); await q(`update users set status = 'banned' where id = $1`, [u9]); v9 = await lee();
    ok(Object.values(v9).every((x) => x === null), `cerrado el negocio y expulsada la cuenta: huecos en todo (${JSON.stringify(v9)})`); ok(!(await perfil()).includes(a9.url), 'y en su perfil');
    await barrer(); ok(await fuera(g9) && await fuera(l9) && await fuera(a9) && await fuera(e9), 'y es la misma condición: sus archivos salieron');
    await q(`update users set status = 'active' where id = $1`, [u9]); await q(`update businesses set status = 'active' where id = $1`, [B9]); await barrer(); v9 = await lee(); ok(v9.item === g9.url && v9.cuenta === a9.url && await dentro(g9) && await dentro(a9), 'al volver a verse, la foto y su archivo');

    console.log('10 · Anchos, sobras y una fila por dueño');
    const sinAncho = async (f, w) => { await q(`update media set w = null, var_widths = null, var_bytes = null, var_at = null where id = $1`, [f.id]); await MR.guardarObjeto(`n/${f.id}.w${w}.webp`, Buffer.from('x'), 'image/webp'); TODO.claves.add(`n/${f.id}.w${w}.webp`); };
    const w1 = await foto('business', B9, { datos: await sharp({ create: { width: 437, height: 300, channels: 3, background: { r: 9, g: 90, b: 40 } } }).jpeg().toBuffer(), soloMaestra: true }); await sinAncho(w1, 437);
    const w2 = await foto('business', B9); await MR.guardarObjeto(`n/${w2.id}.w555.webp`, Buffer.from('x'), 'image/webp'); TODO.claves.add(`n/${w2.id}.w555.webp`);
    const w3 = await foto('business', B9); await MR.borrarObjeto(`n/${w3.id}.jpg`);
    await q(`update businesses set status = 'closed' where id = $1`, [B9]);
    const c1 = await AP.conciliar(`n/${w1.id}.jpg`), q1a = !!(await hay(`n/${w1.id}.w437.webp`)); ok(c1 === 'sale' && !q1a && await fuera(w1), `sin ancho anotado: la variante del ancho real también sale (${c1}, ${q1a}, ${await publico(w1.id)})`);
    ok(await AP.conciliar(`n/${w2.id}.jpg`, `n/${w2.id}.w555.webp`) === 'sale' && !(await hay(`n/${w2.id}.w555.webp`)), 'la clave por la que preguntó el barrido sale');
    const w4 = await foto('business', B9); await AP.conciliar(`n/${w4.id}.jpg`, `n/${w3.id}.w320.webp`); ok(!!(await hay(`n/${w3.id}.w320.webp`)), 'y la de otra foto, no');
    const rastro = async () => (await q1(`select count(*)::int as n from audit_entries where action = 'foto.sin_original' and target_id = $1`, [w3.id])).n;
    await barrer({ presupuestoMs: 60_000 }); ok((await publico(w3.id)).every((s) => s === 404) && await rastro() === 1 && await cola('negocio', B9) === 0, 'sin maestra ni copia: salen sus variantes, queda anotado y la fila se cierra');
    ok(await AP.conciliar(`n/${w3.id}.jpg`) === 'ya_fuera' && await rastro() === 1, 'y no se repite');
    const filas = async () => qs(`select id::text, estado, gen, sentido from archivos_por_conciliar where tipo = 'negocio' and dueno = $1`, [B9]), f0 = await filas();
    await q(`update businesses set status = 'active' where id = $1`, [B9]); const f1 = await filas(); ok(f0.length === 1 && f0[0].estado === 'hecha' && f1.length === 1 && f1[0].id === f0[0].id && f1[0].estado === 'pendiente' && f1[0].gen === f0[0].gen + 1, 'una fila por dueño: volver a pedirla la abre');
    // Se vuelve a pedir justo mientras se borra: lo pedido no se pierde.
    await barrer({ presupuestoMs: 60_000 }); await q(`update businesses set status = 'closed' where id = $1`, [B9]); CORTE.alBorrar = () => q(`update businesses set status = 'active' where id = $1`, [B9]);
    const g0 = (await filas())[0].gen; await barrer({ presupuestoMs: 60_000 }); const f3 = await filas(); ok(!CORTE.alBorrar && f3.length === 1 && f3[0].gen > g0 && f3[0].estado === 'hecha' && await dentro(g9) && !!(await hay(`n/${w1.id}.jpg`)), `pedida otra vez a mitad de un trabajo: se hace lo último (${!CORTE.alBorrar}, ${g0} → ${JSON.stringify(f3)}, ${await publico(g9.id)}, ${await publico(w1.id)})`);
  } catch (e) { fallas++; console.log('  ✗ se detuvo:', e.stack || e); } finally {
    // Lo de esta prueba no se queda a la vista; lo que otra dejó en la cola vuelve a su hora.
    await q(`update media set status = 'removed', removed_reason = 'autor', removed_at = now() where id = any ($1::uuid[]) and status = 'visible'`, [[...TODO.media]]).catch(() => {});
    await q(`update businesses set status = 'closed' where id like 's84-%' and status <> 'closed'`).catch(() => {});
    await qs(`update archivos_por_conciliar set estado = 'hecha', hecha_at = now() where estado = 'pendiente' and proxima < now() + interval '1 day'`).catch(() => {});
    await qs(`update archivos_por_conciliar set proxima = now() where estado = 'pendiente' and proxima > now() + interval '1 day'`).catch(() => {});
    // Las direcciones que esta prueba le pidió soltar al borde (también las que su barrido encontró sin uso): sus archivos ya no están; no se quedan delante de las de otra prueba.
    await q(`update edge_purges set state = 'hecha', done_at = now(), abiertos = 0 where state = 'pendiente' and reason = 'ocultar' and created_at >= $1::timestamptz`, [DESDE]).catch(() => {});
    for (const x of TODO.claves) await MR.borrarObjeto(x).catch(() => {});
    await D.db().end().catch(() => {});
  }
  console.log(fallas ? `\n✗ ${fallas} de ${n}` : `\nOK (${n} comprobaciones)`);
  process.exit(fallas ? 1 : 0);
})();
