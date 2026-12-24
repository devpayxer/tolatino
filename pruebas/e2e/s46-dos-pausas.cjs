// S-46 · Dos pausas a la vez sobre lo mismo, con los archivos REALES (lib/pausas.ts, lib/ayuda-estafa.ts, Negocios 360° y Colas), sin servidor:
//   · La revisión de «Posible estafa» se anota aunque el lugar o el anuncio ya estuviera fuera por otra razón, y manda. Al levantar una, la otra sigue.
//   · Con la revisión abierta, 360° no la levanta; lo que se pausa u oculta en ese tiempo queda debajo. Dos revisiones: sigue hasta que terminen las dos.
//   · La pausa de la ciudad que se quita (o llega) durante la revisión se respeta al levantarla.
//   · Sancionar cancela lo pendiente aunque hubiera otra pausa; al reanudar después desde 360°, la de antes sigue.
//   · Una vacante oculta por otra cosa puede pasar a seguridad sin volver a mostrarse.
// Siembra lo suyo y al final lo deja fuera de la vista. Uso: node pruebas/e2e/s46-dos-pausas.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs'), { telNuevo } = require('../lib/telefono-libre.cjs');
const { Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const J = JSON.stringify, ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + J(d).slice(0, 600)}`); } };
const RUN = randomBytes(4).toString('hex');
(async () => {
  const P = new Pool({ connectionString: ENT.DBURL, max: 4 }), q = async (t, p) => (await P.query(t, p)).rows, v1 = async (t, p) => (await q(t, p))[0], negocios = [];
  const tx = async (f) => { const c = await P.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
  let SES = null, ciudadAntes = null;
  const auditar = (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, J(a.before ?? null), J(a.after ?? null), a.reason ?? null]);
  const cortes = [], avisos = [], JOBS = { cortarSolicitudes: async (c, b, v) => { cortes.push([b, v]); return ['91', '92']; }, avisarSolicitud: async (id, paso) => { avisos.push([id, paso]); } };
  const L = (f) => cargarApp(`apps/web/${f}.ts`, { 'apps/web/lib/db.ts': { db: () => ({ connect: () => P.connect(), query: (t, p) => P.query(t, p) }), tx, txAuditada: async (al, f2) => tx(async (c) => { const r = await f2(c); if (r?.ok && al) await al(c, r); return r; }) },
    'apps/web/lib/jobs.ts': JOBS, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin.ts': { staff: async () => SES, requerir: async () => SES, auditar } });
  try {
    const persona = async (n) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Prueba', 'hzl', now(), true) returning id::text`, [await telNuevo(v1), n])).id;
    const EQ = await persona('Equipo'), DU = await persona('Dueña'), CL = await persona('Cliente');
    SES = { id: EQ, cities: [], roles: ['admin'], puede: () => true };
    const E = L('lib/ayuda-estafa'), NEG = L('app/admin/acciones-negocios');
    let k = 0;
    const negocio = async (cat) => { const b = `s46p-${RUN}-${++k}`; negocios.push(b); await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id) values ($1, 'hzl', $2, $1, 'active', '{svc}', $3::uuid)`, [b, cat, DU]); return b; };
    const item = async (b, cat) => {
      const i = (await v1(`insert into items (business_id, name, price_cents, sell, status, module, svc_kind) values ($1, '{"es":"Casa","en":"House"}', 90000, true, 'live', 'svc', $2) returning id::text`, [b, cat === 'NEG-INMUEBLE' ? 'renta' : null])).id;
      if (cat === 'NEG-INMUEBLE') await q(`insert into property_listings (item_id, business_id, city_id, kind, rent_cents, addr_line, zip, status) values ($1::bigint, $2, 'hzl', 'apto', 90000, '742 Calle Prueba', '18201', 'available')`, [i, b]);
      return i;
    };
    let n = 0; const num = (l) => `${l}-${700000000 + Number.parseInt(RUN.slice(0, 5), 16) * 100 + ++n}`;
    const ayuda = async (b, kind, it, reason) => {
      const o = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) values ($1, $2, 'hzl', $3, $4::uuid, 'done', now() - interval '2 days', $5::jsonb, 0, 0, 'none', gen_random_uuid(), true) returning id::text`,
        [num(kind === 'visit' ? 'D' : 'I'), kind, b, CL, J({ k: 'clase', rubro: kind === 'visit' ? 'inm' : 'fe', item_id: it, what: 'visita' })])).id;
      return v1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, body, status) values ($1, $2::bigint, $3, 'hzl', $4::uuid, $5, 'Prueba de dos pausas', 'escalated') returning id::text, number, business_id, city_id, user_id::text`, [num('H'), o, b, CL, reason]);
    };
    const pausar = (h) => tx((c) => E.pausarPorAyuda(c, h, { kind: 'user', id: h.user_id })), reanudar = (h) => tx((c) => E.reanudarPausa(c, h.id, EQ, 'No era una estafa')).then((x) => (x?.volvio ? x.nombre : null)), resuelve = (h) => q(`update help_requests set status = 'resolved' where id = $1::bigint`, [h.id]);
    const svc = async (b) => (await v1(`select modules_off->'svc'->>'reason' as r from businesses where id = $1`, [b])).r, art = (i) => v1(`select status as st, hidden_reason as r, hidden_cause as k, hidden_prev as p from items where id = $1::bigint`, [i]);
    const REV = /^Pausa por revisión de To'Latino/;

    console.log('1 · Un lugar que ya estaba en pausa');
    const b1 = await negocio('NEG-FE'); let r = await NEG.moduloPausar(b1, 'svc', true, 'Grupos que no abrieron'); ok(r.ok && (await svc(b1)) === 'Grupos que no abrieron', 'en pausa por otra razón', r);
    const h1 = await ayuda(b1, 'enrollment', null, 'cobro'), h2 = await ayuda(b1, 'enrollment', null, 'cobro');
    ok(await pausar(h1) && REV.test(await svc(b1)) && (await v1(`select paused_kind as k from help_requests where id = $1::bigint`, [h1.id])).k === 'svc', 'la revisión se anota y manda', await svc(b1));
    await pausar(h2);
    r = await NEG.moduloPausar(b1, 'svc', false, 'Ya abrieron los grupos'); ok(!r.ok && /revisión/.test(r.mensaje) && REV.test(await svc(b1)), '360° no levanta la revisión', r);
    ok((await reanudar(h1)) === null && REV.test(await svc(b1)), 'con otra revisión abierta, sigue');
    ok((await reanudar(h2)) === null && (await svc(b1)) === 'Grupos que no abrieron', 'al terminar las dos, la pausa de antes sigue', await svc(b1));
    r = await NEG.moduloPausar(b1, 'svc', false, 'Ya abrieron los grupos'); ok(r.ok && (await svc(b1)) === null, 'y al levantar esa, vuelve', r);

    console.log('2 · La pausa que llega durante la revisión, y la de la ciudad');
    const h3 = await ayuda(b1, 'enrollment', null, 'cobro'); await pausar(h3);
    r = await NEG.moduloPausar(b1, 'svc', true, 'Pausa del equipo'); ok(r.ok && /Anotado/.test(r.mensaje) && REV.test(await svc(b1)), 'la del equipo queda debajo', r);
    r = await NEG.moduloPausar(b1, 'svc', true, 'Pausa del equipo'); ok(!r.ok, 'dos veces, no', r);
    ok((await reanudar(h3)) === null && (await svc(b1)) === 'Pausa del equipo', 'y sigue al terminar la revisión', await svc(b1));
    await NEG.moduloPausar(b1, 'svc', false, 'Listo');
    ciudadAntes = (await v1(`select off_cities as c from module_types where key = 'svc'`)).c;
    const ciudad = (si) => q(`update module_types set off_cities = case when $1::boolean then array_append(array_remove(off_cities, 'hzl'), 'hzl') else array_remove(off_cities, 'hzl') end where key = 'svc'`, [si]);
    const CIU = { reason: 'Apagado en la ciudad', by: 'x', ciudad: true };
    await q(`update businesses set modules_off = jsonb_build_object('svc', $2::jsonb) where id = $1`, [b1, J(CIU)]);
    const h4 = await ayuda(b1, 'enrollment', null, 'cobro'); await pausar(h4); // la ciudad está encendida: se encendió durante la revisión
    ok((await reanudar(h4)) && (await svc(b1)) === null, 'la ciudad se encendió mientras tanto: vuelve', await svc(b1));
    const h5 = await ayuda(b1, 'enrollment', null, 'cobro'); await pausar(h5); await ciudad(true);
    ok((await reanudar(h5)) === null && /ciudad/.test(await svc(b1)), 'la ciudad se apagó mientras tanto: sigue apagado', await svc(b1));
    await q(`update module_types set off_cities = $1 where key = 'svc'`, [ciudadAntes]); ciudadAntes = null; await q(`update businesses set modules_off = '{}' where id = $1`, [b1]);

    // Dos pausas debajo de la misma revisión: la de una cola no se pierde. Una revisión ya cerrada no sostiene nada.
    const Z = L('lib/pausas'), h10 = await ayuda(b1, 'enrollment', null, 'cobro'); await NEG.moduloPausar(b1, 'svc', true, 'Primera'); await pausar(h10);
    r = await tx((c) => Z.moduloDebajo(c, b1, 'svc', 'Segunda, de una cola', EQ, true)); ok(r === 'anotada', 'una cola puede sumar la suya', r);
    const rastro = async () => (await v1(`select count(*)::int as n from audit_entries where action = 'ayuda.estafa.reanudar' and target_id = $1`, [b1])).n, r0 = await rastro();
    await reanudar(h10); const s1 = await svc(b1); ok((await rastro()) === r0 + 1, 'levantarla deja rastro aunque siga en pausa por otra');
    await NEG.moduloPausar(b1, 'svc', false, 'Listo'); const s2 = await svc(b1); await NEG.moduloPausar(b1, 'svc', false, 'Listo'); ok(s1 === 'Segunda, de una cola' && s2 === 'Primera' && (await svc(b1)) === null, 'salen una por una', { s1, s2 });
    const h11 = await ayuda(b1, 'enrollment', null, 'cobro'); await pausar(h11); await resuelve(h11);
    r = await NEG.moduloPausar(b1, 'svc', true, 'Pausa normal'); ok(r.ok && (await svc(b1)) === 'Pausa normal', 'una revisión ya cerrada no recibe pausas debajo', { r, m: await svc(b1) }); await NEG.moduloPausar(b1, 'svc', false, 'Listo');

    console.log('3 · Sancionar con otra pausa debajo');
    const insc = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) values ($1, 'enrollment', 'hzl', $2, $3::uuid, 'confirmed', now() + interval '9 days', $4::jsonb || jsonb_build_object('starts_on', (current_date + 9)::text), 0, 0, 'none', gen_random_uuid(), true) returning id::text`,
      [num('I'), b1, CL, J({ k: 'clase', rubro: 'fe', g1: false, no: [], for: 'yo', dows: [], fecha: true, group: { es: 'Tarde', en: 'Afternoon' }, svc: { es: 'Bendición', en: 'Blessing' }, plan_n: 0, mat_app: 0, mat_cents: 0, price_cents: 0 })])).id;
    await NEG.moduloPausar(b1, 'svc', true, 'Plantones'); const h6 = await ayuda(b1, 'enrollment', null, 'cobro'); await pausar(h6);
    await tx((c) => E.sancionarPorAyuda(c, h6.id, EQ, 'Pidieron dinero por la ayuda')); await resuelve(h6);
    ok(/^Retirado por To'Latino/.test(await svc(b1)) && (await v1(`select status as s from operations where id = $1::bigint`, [insc])).s === 'cancelled', 'retira y cancela lo pendiente', await svc(b1));
    ok(E.pausaPorEstafa(await svc(b1)) && !E.pausaPorEstafa('Plantones'), 'se reconoce como estafa');
    r = await NEG.moduloPausar(b1, 'svc', false, 'Se aclaró con ellos'); ok(r.ok && /sigue otra/.test(r.mensaje) && (await svc(b1)) === 'Plantones', 'reanudar desde 360° deja la de antes', r);
    const h7 = await ayuda(b1, 'enrollment', null, 'cobro'); await pausar(h7); await reanudar(h7); await NEG.moduloPausar(b1, 'svc', false, 'Listo');
    ok((await svc(b1)) === null, 'una sanción ya resuelta no sostiene una revisión nueva', await svc(b1));

    console.log('4 · Un anuncio que ya estaba oculto');
    const b2 = await negocio('NEG-INMUEBLE'), i1 = await item(b2, 'NEG-INMUEBLE');
    r = await NEG.propiedadOcultar(b2, i1, true, 'Fotos de otra casa', false, 'otra'); ok(r.ok && (await art(i1)).st === 'hidden', 'oculto por otra razón', r);
    const h8 = await ayuda(b2, 'visit', i1, 'ver'); ok(await pausar(h8) && REV.test((await art(i1)).r) && (await art(i1)).p?.reason === 'Fotos de otra casa', 'la revisión se anota y guarda la otra', await art(i1));
    r = await NEG.propiedadOcultar(b2, i1, false, 'Ya cambió las fotos'); ok(!r.ok && /revisión/.test(r.mensaje), '360° no la vuelve a mostrar', r);
    await reanudar(h8); let z = await art(i1); ok(z.st === 'hidden' && z.r === 'Fotos de otra casa' && z.k === 'otra' && !z.p, 'al terminar sigue oculto por la otra', z);
    r = await NEG.propiedadOcultar(b2, i1, false, 'Ya cambió las fotos'); ok(r.ok && (await art(i1)).st === 'live', 'y al levantar esa, se ve', r);
    const h9 = await ayuda(b2, 'visit', i1, 'ver'); await pausar(h9); r = await NEG.propiedadOcultar(b2, i1, true, 'Dirección falsa', false, 'seguridad'); ok(r.ok && /Anotado/.test(r.mensaje), 'ocultarlo durante la revisión queda anotado', r);
    r = await NEG.propiedadOcultar(b2, i1, true, 'Dirección falsa', false, 'seguridad'); ok(!r.ok, 'dos veces, no', r);
    await reanudar(h9); z = await art(i1); ok(z.st === 'hidden' && z.r === 'Dirección falsa' && z.k === 'seguridad', 'y sigue oculto al terminar', z); await NEG.propiedadOcultar(b2, i1, false, 'Se corrigió');
    const h0 = await ayuda(b2, 'visit', i1, 'ver'); await pausar(h0); ok(await reanudar(h0) && (await art(i1)).st === 'live', 'sin otra pausa, vuelve a verse');
    await NEG.propiedadOcultar(b2, i1, true, 'Fotos', false, 'otra'); const hs = await ayuda(b2, 'visit', i1, 'ver'); await pausar(hs); await tx((c) => E.sancionarPorAyuda(c, hs.id, EQ, 'Cobraba por ver')); await resuelve(hs);
    r = await NEG.propiedadOcultar(b2, i1, false, 'Se aclaró'); z = await art(i1); ok(r.ok && /sigue oculto por otra/.test(r.mensaje) && z.st === 'hidden' && z.r === 'Fotos', 'sancionado y levantado: queda la de antes', { r, z });

    const i2 = await item(b2, 'NEG-INMUEBLE'), hz = await ayuda(b2, 'visit', i2, 'ver'); await NEG.propiedadOcultar(b2, i2, true, 'Primera', false, 'otra'); await pausar(hz);
    r = await tx((c) => Z.articuloDebajo(c, b2, i2, 'Segunda', EQ, 'otra', true)); await reanudar(hz); z = await art(i2); ok(r === 'anotada' && z.r === 'Segunda' && z.p?.reason === 'Primera', 'un anuncio también guarda las dos', { r, z });
    // Reanudar y ocultar a la vez sobre el mismo anuncio: ninguna de las dos se cae.
    const i3 = await item(b2, 'NEG-INMUEBLE'), hy = []; for (let j = 0; j < 6; j++) { const h = await ayuda(b2, 'visit', i3, 'ver'); await pausar(h); hy.push(await Promise.allSettled([reanudar(h), NEG.propiedadOcultar(b2, i3, true, 'A la vez', false, 'otra')])); await NEG.propiedadOcultar(b2, i3, false, 'Listo'); }
    ok(hy.flat().every((x) => x.status === 'fulfilled'), 'reanudar y ocultar a la vez no se cruzan', hy.flat().filter((x) => x.status !== 'fulfilled').map((x) => String(x.reason)));

    console.log('5 · Una vacante');
    const job = (await v1(`insert into job_postings (business_id, city_id, title, pay_from_cents, days, start_min, end_min, status) values ($1, 'hzl', '{"es":"Cajera","en":"Cashier"}', 1500, '{1,2}', 540, 1020, 'live') returning id::text`, [b2]).catch(async (e) => { throw new Error('vacante: ' + e.message); })).id;
    r = await NEG.vacanteOcultar(b2, job, true, 'Texto repetido', 'otra'); ok(r.ok && !cortes.length, 'por otra cosa: sus solicitudes siguen', r);
    r = await NEG.vacanteOcultar(b2, job, true, 'Pide dinero para aplicar', 'seguridad'); ok(r.ok && J(cortes) === J([[b2, job]]) && J(avisos) === J([['91', 'cut'], ['92', 'cut']]), 'pasa a seguridad: se cierran las de esa vacante y se avisa a cada persona', { r, cortes, avisos });
    r = await NEG.vacanteOcultar(b2, job, true, 'Pide dinero para aplicar', 'seguridad'); ok(!r.ok && cortes.length === 1, 'dos veces, no', r);
    const N0 = cortes.length; await L('lib/frenar-negocio').barrerFrenados(); ok(cortes.slice(N0).some((x) => x[0] === b2 && x[1] === job), 'el barrido la repasa');
  } catch (e) { fallas++; console.log(`  ✗ excepción: ${e.stack}`); }
  finally {
    if (ciudadAntes) await q(`update module_types set off_cities = $1 where key = 'svc'`, [ciudadAntes]).catch(() => undefined);
    await q(`update help_requests set status = 'resolved' where business_id = any($1)`, [negocios]).catch(() => undefined);
    await q(`update operations set status = 'cancelled', cancelled_at = now() where business_id = any($1) and status in ('pending', 'confirmed')`, [negocios]).catch(() => undefined);
    await q(`update businesses set status = 'hidden' where id = any($1)`, [negocios]).catch(() => undefined);
    await P.end();
  }
  console.log(`${fallas ? '✗' : '✓'} s46-dos-pausas: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
