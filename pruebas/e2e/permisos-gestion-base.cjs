// 22 dic (CA-7a, porción P; plan docs/diseno/plan/ca7a.md, P3 a P6 y comprobaciones 1 a 3; decisiones DG y DH) · Las licencias que se gestionan, en el SERVIDOR real y en una
//   transacción que se deshace (pruebas/lib/ts-servidor.cjs), con un negocio de PA y el mismo fuera de PA:
//   A. P4: lo que pide permiso y va a la casa del cliente lo pide también en SU estado (un pre-estimado, una visita y los candidatos a quienes se les pide precio);
//   B. «Tus licencias»: qué permisos pide lo que vende, cómo está cada uno y qué sugeridos lo piden; sin regla en su estado, lo dice;
//   C. las acciones del panel: agregar (solo la que toca, con el estado de la regla), «ya la renové», quitar; el licor no entra por aquí;
//   D. el Super Admin: verificar con fecha, rechazar con un motivo que ve el negocio, y sus avisos;
//   E. las reglas por estado y el control de una subcategoría entera, con su plazo: solo con cat:encender, con motivo y auditoría;
//   F. los avisos de la licencia con fecha: 30, 7, 1 y vencida, una vez cada uno;
//   G. perfil_fuerza cuenta lo mismo que SERVICIOS_CONTADOS con el control puesto; el alta no marca de fábrica lo que pide permiso.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/permisos-gestion-base.cjs (solo la base; no hace falta el servidor)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const CLASE = 'certificacion_epa_608', KIND = 'pa_prueba_epa', KNJ = 'nj_prueba_epa', HOG = 'plomeria-rodriguez';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0;
  const conSp = async (f) => { const s = `gp_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const deshecho = async (f) => { const s = `gd_${++n}`; await C.query(`savepoint ${s}`); try { return await f(); } finally { await C.query(`rollback to savepoint ${s}`); } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { const P = []; return { release() {}, query: async (t, p) => { const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (k === 'begin') { const s = `gc_${++n}`; P.push(s); return C.query(`savepoint ${s}`); } if (k === 'commit') return C.query(`release savepoint ${P.pop()}`); if (k === 'rollback') return P.length ? C.query(`rollback to savepoint ${P.pop()}`) : { rows: [] };
    return C.query(t, p); } }; };
  const DB = { db: () => ({ query: (t, p) => C.query(t, p), connect: async () => conexion() }), tx: async (f) => { const s = `gt_${++n}`; await C.query(`savepoint ${s}`);
    // Dentro de una transacción, un «rollback» suelto (así se deshacen algunas al rechazar) vuelve al principio de esa, no de la prueba.
    try { return await f({ query: (t, p) => (/^\s*rollback\s*$/i.test(t) ? C.query(`rollback to savepoint ${s}`) : C.query(t, p)) }); } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } } };
  const avisos = [], AV = { avisar: async (u, tpl, v, o) => { avisos.push({ u, tpl, v, o }); if (o?.unaVez) await C.query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`${o.unaVez}:${u}`]); return true; }, avisarNegocio: async (b, tpl, v, o) => { avisos.push({ b, tpl, v, o }); return true; } };
  const st = { 'apps/web/lib/db.ts': DB, 'apps/web/lib/avisos.ts': AV }, YA = new Map(), L = (f) => { if (!YA.has(f)) YA.set(f, cargarApp(`apps/web/lib/${f}.ts`, st)); return YA.get(f); };
  try {
    await C.query('begin');
    const yo = (await v1(`select id::text from users order by users.created_at, users.id limit 1`)).id, cliente = (await v1(`select id::text from users order by users.created_at desc, users.id desc limit 1`)).id;
    const comun = { ...st, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } };
    // Dos licencias de prueba (una de PA y otra de NJ) y la regla de PA; un sugerido de Hogar que pide ese permiso, encendido.
    for (const k of [KIND, KNJ]) await q(`insert into license_kinds select (jsonb_populate_record(k, jsonb_build_object('key', $1::text, 'category_id', 'NEG-HOGAR', 'title', jsonb_build_object('es', 'Prueba ' || $1::text, 'en', 'Test ' || $1::text)))).* from license_kinds k where not k.alcohol order by k.key limit 1`, [k]);
    await q(`insert into license_rules (license_class, scope, kind) values ($1, 'PA', $2)`, [CLASE, KIND]);
    const TP = await v1(`select id::text, subcategory_id as sub, name->>'es' as es from service_templates where control = 'permiso' and license_need = $1 order by service_templates.id limit 1`, [CLASE]);
    await q(`update service_templates set status = 'on' where id = $1`, [TP.id]);
    const it = await v1(`select id::text, name->>'es' as es from items where business_id = $1 and module = 'svc' and sell and status = 'live' and removed_at is null and price_cents > 0 and svc_kind = 'fijo' order by items.id limit 1`, [HOG]);
    await q(`update items set template_id = $2 where id = $1`, [it.id, TP.id]);
    const licencia = (o = {}) => q(`insert into licenses (business_id, kind, title, number, status, checked_at, city_id, expires_on, state)
      select b.id, $2, '{"es":"Prueba","en":"Test"}', 'P-1', $3, now(), b.city_id, $4::date, $5 from businesses b where b.id = $1 returning id::text`, [HOG, o.kind ?? KIND, o.st ?? 'valid', o.vence ?? (o.st && o.st !== 'valid' ? null : '2031-01-01'), o.estado ?? null]).then((r) => r.rows[0].id);
    const aNJ = async () => { await q(`insert into cities select (jsonb_populate_record(c, '{"id":"nj-prueba","state":"NJ","status":"on"}')).* from cities c where c.id = 'hzl'`); await q(`update businesses set city_id = 'nj-prueba' where id = $1`, [HOG]); };

    console.log('A · El estado del cliente (P4)');
    await deshecho(async () => {
      await licencia();
      await q(`update items set svc_kind = 'visita' where id = $1`, [it.id]); // se pide un pre-estimado sin precio cerrado
      const dir = async (estado, zip) => { const a = (await v1(`insert into user_addresses (user_id, street, zip, state, geo, geo_quality) values ($1, 'Calle de prueba 1', $2, $3, (select geo from businesses where id = $4), 'numero') returning id::text`, [cliente, zip, estado, HOG])).id;
        await q(`update user_homes set removed_at = now() where user_id = $1 and removed_at is null`, [cliente]);
        return { dir: a, casa: (await v1(`insert into user_homes (user_id, address_id, is_default) values ($1, $2, true) returning id::text`, [cliente, a])).id }; };
      const E = L('estado-cliente'), S = L('solicitudes'), NO = /estado de tu dirección/;
      const pide = async () => { const r = await S.pedirPre(cliente, { clave: randomUUID(), svc: it.id, negocio: HOG, nota: 'Prueba de un pre-estimado', fotos: [randomUUID()], cuando: 'sem', area: 'bano' }); return r.ok ? 'sí' : r.msg.es; };
      const pa = await dir('PA', '18201');
      ok(await E.atiendeEnDestino(C, it.id, { casa: pa.casa }) && await E.atiendeEnDestino(C, it.id, { dir: pa.dir }) && await E.atiendeEnDestino(C, it.id, { negocio: HOG }) && await E.atiendeEnDestino(C, it.id, { texto: 'Calle 1, 18201' }), 'con la dirección en su mismo estado, la casa, la dirección, el texto y el propio negocio pasan');
      ok(!NO.test(await pide()), 'pedir un pre-estimado desde PA no se detiene por el permiso');
      const nj = await dir('NJ', '07001');
      ok(!(await E.atiendeEnDestino(C, it.id, { casa: nj.casa })) && !(await E.atiendeEnDestino(C, it.id, { dir: nj.dir })), 'en NJ, sin regla allí, no');
      ok(NO.test(await pide()), 'y pedir el pre-estimado desde NJ se rechaza en el servidor, con su porqué');
      ok(!(await E.atiendeEnDestino(C, it.id, { texto: 'Calle sin código' })), 'una dirección cuyo estado no se conoce: cerrado');
      await q(`insert into license_rules (license_class, scope, kind) values ($1, 'NJ', $2)`, [CLASE, KNJ]);
      ok(NO.test(await pide()), 'con regla en NJ pero sin la licencia de NJ, tampoco');
      await licencia({ kind: KNJ, estado: 'NJ' });
      ok(await E.atiendeEnDestino(C, it.id, { casa: nj.casa }) && !NO.test(await pide()), 'con la licencia de los dos estados, sí');
      await q(`update licenses set status = 'review' where business_id = $1 and kind = $2`, [HOG, KIND]);
      ok(!(await E.atiendeEnDestino(C, it.id, { casa: nj.casa })), 'y sin la de su propio estado, no: hacen falta las dos');
      await q(`update licenses set status = 'valid' where business_id = $1 and kind = $2`, [HOG, KIND]);
      // La visita con fecha y hora: el mismo rechazo antes de retener la tarjeta.
      await q(`update items set svc_kind = 'fijo', svc_attrs = '{"w":"dom"}' where id = $1`, [it.id]); await q(`update licenses set status = 'withdrawn' where business_id = $1 and kind = $2`, [HOG, KNJ]);
      const V = L('visitas'), cand = (await q(`select i.id::text from items i where i.business_id = $1 and i.module = 'svc' and i.sell and i.status = 'live' and i.removed_at is null and not i.is_extra and i.price_cents > 0 and i.svc_kind in ('fijo', 'visita') order by i.id`, [HOG])).rows;
      const visita = async (id, h) => { const r = await V.enviarVisita(cliente, HOG, { svc: id, opts: {}, adds: [], z: null, w: null, n: 1, ...h, clave: randomUUID(), nota: 'Prueba de una visita', area: 'bano', acceso: 'casa', landlord: true, piezas: true }, 'pruebas'); return r.ok ? 'sí' : (r.msg ?? r.mensaje).es; };
      const hora = async (id) => { for (let d = 1; d < 10; d++) { const H = await V.horasVisita(HOG, { svc: id, opts: {}, adds: [], z: null, w: null, n: 1 }, d, null), x = Object.values(H ?? {}).find((y) => Array.isArray(y) && y[0]?.m != null)?.find((y) => y.free); if (x) return { i: d, m: x.m }; } return null; };
      await dir('PA', '18201'); let iv = null, h = null, dijo = '';
      for (const x of cand) { await q(`update items set template_id = $2 where id = $1`, [x.id, TP.id]); h = await hora(x.id); if (h) { dijo = await deshecho(() => visita(x.id, h)); if (!/opciones|cantidad|franja/.test(dijo)) { iv = x.id; break; } } }
      ok(iv && !NO.test(dijo), `una visita a PA no se detiene por el permiso (${dijo})`);
      await dir('NJ', '07001'); dijo = await deshecho(() => visita(iv, h)); ok(NO.test(dijo), `y la misma a NJ se rechaza en el servidor (${dijo})`);
    });

    console.log('B · Tus licencias: lo que pide lo que vende');
    const PN = L('permisos-negocio'), permiso = async () => (await PN.permisosDe(HOG)).permisos.find((p) => p.clase === CLASE);
    await deshecho(async () => {
      let P = await PN.permisosDe(HOG), p = P.permisos.find((x) => x.clase === CLASE);
      ok(P.st === 'PA' && p?.estado === 'falta' && p.ocultos === 1 && p.para[0].es === it.es && p.opciones.map((o) => o.kind).join() === KIND && P.sinPermiso.join() === it.id, 'sin licencia: falta, dice para qué servicio, cuántos no salen y qué licencia sirve');
      const l = await licencia({ st: 'review' }); ok((await permiso()).estado === 'revision', 'enviada: en revisión');
      await q(`update licenses set status = 'not_found', biz_reason = 'numero' where id = $1`, [l]); p = await permiso(); ok(p.estado === 'no' && p.lic.motivo === 'numero', 'rechazada: no verificada, con su motivo');
      await q(`update licenses set status = 'valid', checked_at = now() + interval '1 second', expires_on = fecha_en_ciudad(city_id, now()) + 40, biz_reason = null where id = $1`, [l]); P = await PN.permisosDe(HOG); p = P.permisos.find((x) => x.clase === CLASE);
      ok(p.estado === 'verificada' && p.lic.vence && p.ocultos === 0 && !P.sinPermiso.length, 'verificada: con su fecha, y nada oculto');
      await q(`update licenses set checked_at = now() + interval '2 seconds', expires_on = fecha_en_ciudad(city_id, now()) - 1 where id = $1`, [l]); p = await permiso(); ok(p.estado === 'vencida' && p.ocultos === 1, 'pasada la fecha: vencida, aunque la fila siga «valid»');
      ok((await L('licencias').licenciasDe(HOG)).find((x) => x.id === l).status === 'expired', 'y en la lista de licencias también sale vencida');
      await aNJ(); p = await permiso();
      ok(p.estado === 'sin_regla' && p.ocultos === 1 && !p.opciones.length && p.fuera.some((f) => f.estado === 'PA'), 'fuera de PA, sin regla en su estado: lo dice, no ofrece la licencia de PA como suya');
      await q(`insert into license_rules (license_class, scope, kind) values ($1, 'NJ', $2)`, [CLASE, KNJ]); p = await permiso();
      ok(p.estado === 'falta' && p.opciones.map((o) => o.kind).join() === KNJ, 'con la regla de su estado, pide la de su estado');
    });
    await deshecho(async () => {
      await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`); await q(`update items set template_id = null where id = $1`, [it.id]); await q(`update businesses set subcategory_ids = array[$2] where id = $1`, [HOG, TP.sub]);
      let P = await PN.permisosDe(HOG); ok(P.pide[TP.id]?.es && P.permisos.find((x) => x.clase === CLASE)?.podria.some((x) => x.es === TP.es), 'un sugerido que pide permiso lo dice antes de ofrecerlo');
      await licencia(); P = await PN.permisosDe(HOG); ok(!P.pide[TP.id], 'con el permiso vigente deja de pedirlo');
      const A = L('onb/alta-catalogo'), M = L('onb/alta-auto-comun'), D = await A.datosAltaCat('NEG-HOGAR'), sub = D.subs.find((s) => s.id === TP.sub), t = D.tpl.find((x) => x.id === TP.id);
      ok(sub && t?.permiso?.length === 2 && !M.marcadas(D, [sub.es], undefined).includes(TP.id) && M.marcadas(D, [sub.es], [TP.id]).includes(TP.id), 'en el alta sale con su permiso, sin marcar de fábrica, y se puede marcar');
      const T = await A.plantillasCat('NEG-HOGAR', [TP.sub], C); ok(!A.pedidasDe(T, [TP.sub], undefined).includes(TP.id) && A.pedidasDe(T, [TP.sub], [TP.id]).includes(TP.id), 'y el servidor hace lo mismo al publicar');
      await q(`update items set template_id = $2 where id = $1`, [it.id, TP.id]); ok((await A.siguePermiso(HOG))[0]?.ok === true, '«Lo que sigue»: con el permiso, listo');
      await q(`update licenses set status = 'review' where business_id = $1 and kind = $2`, [HOG, KIND]); const s = (await A.siguePermiso(HOG))[0]; ok(s.ok === false && s.que.es && s.que.en && s.href === `/panel/${HOG}/pagina/lic`, 'sin él, dice cuál falta y lleva a Tus licencias');
    });

    console.log('C · Las acciones del panel');
    await deshecho(async () => {
      let ciudad = 'hzl', partes = ['all'];
      const AP = cargarApp('apps/web/app/panel/acciones.ts', { ...comun, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: yo }) },
        'apps/web/lib/panel.ts': { accesoPanel: async (_id, parte) => (partes.includes('all') || !parte || partes.includes(parte) ? { negocio: { id: HOG, city_id: ciudad, category_id: 'NEG-HOGAR' }, yo: { id: yo }, partes, kind: 'owner' } : null) } });
      const lic = async (k) => v1(`select id::text, status, number, state, biz_reason, expires_on::text as vence from licenses where business_id = $1 and kind = $2 and status <> 'withdrawn'`, [HOG, k]), cola = async (id) => Number((await v1(`select count(*)::int as n from queue_items where queue = 'lic' and subject_id = $1 and status = 'open'`, [id])).n);
      ok(!(await AP.licenciaAgregar(HOG, 'pa_plcb_food', null, 'R-1')).ok && !(await AP.licenciaAgregar(HOG, 'md', null, '1')).ok && !(await AP.licenciaAgregar(HOG, 'no_existe', null, '1')).ok, 'ni una de licor, ni una de otra categoría, ni una que no existe');
      ok(!(await AP.licenciaAgregar(HOG, KNJ, null, 'N-1')).ok, 'ni la de otro estado sin una regla que la pida');
      ok(!(await AP.licenciaAgregar(HOG, KIND, null, 'P<1>')).ok, 'el número se valida en el servidor');
      partes = ['cat']; ok(!(await AP.licenciaAgregar(HOG, KIND, null, 'P-1')).ok, 'quien no tiene «Tu página» no la agrega'); partes = ['all'];
      ok((await AP.licenciaAgregar(HOG, KIND, null, 'P-1')).ok, 'la que pide su servicio, sí'); let x = await lic(KIND);
      ok(x.status === 'review' && x.number === 'P-1' && x.state === null && await cola(x.id) === 1, 'queda en revisión, con su número y su caso en la cola');
      await q(`insert into license_rules (license_class, scope, kind) values ($1, 'NJ', $2)`, [CLASE, KNJ]);
      ok((await AP.licenciaAgregar(HOG, KNJ, null, 'N-1')).ok && (await lic(KNJ)).state === 'NJ', 'la de otro estado con regla entra con el estado de la regla, no con lo que diga la pantalla');
      // Ya la renové.
      const venc = (d) => q(`update licenses set status = 'valid', checked_at = checked_at + interval '1 second', expires_on = fecha_en_ciudad(city_id, now()) + $2::int where id = $1`, [x.id, d]);
      await q(`update licenses set checked_at = now() where id = $1`, [x.id]); await q(`update queue_items set status = 'decided', decided_at = now(), decision = 'valid' where subject_id = $1 and queue = 'lic'`, [x.id]);
      await venc(200); ok(!(await AP.licenciaRenovada(HOG, x.id)).ok && await cola(x.id) === 0, 'con mucho tiempo por delante no hay nada que renovar');
      await venc(20); ok((await AP.licenciaRenovada(HOG, x.id)).ok && (await lic(KIND)).status === 'valid' && await cola(x.id) === 1, 'por vencer: abre su caso y sigue vigente mientras se revisa');
      await q(`update queue_items set status = 'decided', decided_at = now(), decision = 'valid' where subject_id = $1 and queue = 'lic'`, [x.id]);
      await venc(-1); ok((await AP.licenciaRenovada(HOG, x.id)).ok && (await lic(KIND)).status === 'review' && await cola(x.id) === 1, 'vencida: vuelve a revisión, no vuelve a valer sola');
      ok((await AP.licenciaQuitar(HOG, KNJ === '' ? '' : (await lic(KNJ)).id)).ok, 'la de un permiso se puede quitar');
      ciudad = 'hzl';
    });

    console.log('D · La cola del Super Admin');
    await deshecho(async () => {
      const aud = [], equipo = (await v1(`select user_id::text as id from staff_members where status = 'active' and role = 'admin' order by user_id limit 1`)).id;
      const s0 = { id: equipo, role: 'admin', roleName: 'Admin', nick: 'equipo', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['lic'], puede: () => true };
      const AC = cargarApp('apps/web/app/admin/acciones-colas.ts', { ...comun, 'apps/web/lib/admin.ts': { ...L('admin'), staff: async () => s0, auditar: async (_c, e) => { aud.push(e); } } });
      // En una sola transacción now() no se mueve: la revisión anterior se pone en el pasado, como será en la vida real.
      const visto = async (id) => (await v1(`select ${L('licencias-comun').VISTO_LIC_SQL('l')} as v from licenses l where l.id = $1`, [id])).v;
      const caso = async (id) => (await q(`update licenses set checked_at = now() - interval '1 day' where id = $1`, [id]), await v1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, assigned_to) select 'lic', 'license', $1, id, city_id, $3 from businesses where id = $2 returning id::text`, [id, HOG, equipo])).id;
      const id = await licencia({ st: 'review' }), lic = async () => v1(`select status, expires_on::text as vence, next_review::text as rev, biz_reason, status_reason from licenses where id = $1`, [id]), us = (iso) => `${iso.slice(5, 7)}/${iso.slice(8)}/${iso.slice(0, 4)}`;
      const f = await v1(`select (fecha_en_ciudad(city_id, now()) + 40)::text as en40, (fecha_en_ciudad(city_id, now()) - 1)::text as ayer from businesses where id = $1`, [HOG]);
      let k = await caso(id), r = await AC.decidirLicencia(k, 'valid', '', { visto: await visto(id), vence: '02/30/2027' }); ok(!r.ok, `un día que no existe no entra (${r.mensaje})`);
      r = await AC.decidirLicencia(k, 'valid', '', { visto: await visto(id), vence: us(f.ayer) }); ok(!r.ok && (await lic()).status === 'review', `ni uno que ya pasó (${r.mensaje})`);
      r = await AC.decidirLicencia(k, 'valid', '', { visto: await visto(id), vence: us(f.en40) }); let x = await lic();
      ok(r.ok && x.status === 'valid' && x.vence === f.en40 && x.rev === f.en40, `verificada con su fecha; la próxima revisión no pasa de ella (${r.mensaje})`);
      ok(avisos.at(-1)?.tpl === 'biz_licencia_ok' && avisos.at(-1).b === HOG && aud.at(-1).after.vence === f.en40, 'el negocio recibe su aviso y queda en la auditoría');
      ok((await v1(`select permiso_vigente($1, $2) as v`, [HOG, CLASE])).v === true, 'y desde ese momento el permiso cuenta');
      const nA = avisos.length; k = await caso(id); r = await AC.decidirLicencia(k, 'valid', '', { visto: await visto(id) }); ok(r.ok && (await lic()).vence === f.en40 && avisos.length === nA, 'revisarla otra vez sin escribir fecha conserva la que tenía y no repite el aviso');
      await q(`update licenses set checked_at = now() + interval '5 seconds', expires_on = $2::date where id = $1`, [id, f.ayer]); k = await caso(id); r = await AC.decidirLicencia(k, 'valid', '', { visto: await visto(id) }); ok(!r.ok, `una con la fecha pasada no se da por buena sin fecha nueva (${r.mensaje})`);
      r = await AC.decidirLicencia(k, 'not_found', 'Busqué en el registro, nota interna', { razon: 'nombre', visto: await visto(id) }); x = await lic();
      ok(r.ok && x.status === 'not_found' && x.biz_reason === 'nombre' && x.status_reason === 'Busqué en el registro, nota interna', 'rechazada: el motivo para el negocio y la nota interna van aparte');
      ok(avisos.at(-1).tpl === 'biz_licencia_no' && /otra persona o negocio/.test(avisos.at(-1).v.motivo.es) && !JSON.stringify(avisos.at(-1)).includes('nota interna'), 'el aviso lleva el motivo de la lista, nunca la nota interna');
      ok(!JSON.stringify(await L('licencias').licenciasDe(HOG)).includes('nota interna'), 'y al panel tampoco llega');
    });

    console.log('D2 · Encender juntos los sugeridos de un permiso (GN)');
    await deshecho(async () => {
      const aud = []; let permisos = ['editar'];
      const AD = cargarApp('apps/web/app/admin/acciones-permisos.ts', { ...comun, 'apps/web/lib/admin.ts': { staff: async () => ({ id: yo, puede: (_m, a) => permisos.includes(a) }), auditar: async (_c, e) => { aud.push(e); } } });
      const T = 'NEG-TRANS', P1 = 'pasajeros_en_el_estado', P2 = 'carga_en_el_estado', de = (w) => v1(`select count(*)::int as n from service_templates t join subcategories s on s.id = t.subcategory_id where s.category_id = '${T}' and ${w}`).then((x) => x.n);
      await q(`update service_templates t set status = 'off' from subcategories s where s.id = t.subcategory_id and s.category_id = $1 and t.control <> 'normal'`, [T]); await q(`update categories set catalog_on = false where id = $1`, [T]);
      const n1 = await de(`license_need = '${P1}'`), otros = `(license_need is distinct from '${P1}') and control <> 'normal' and t.status = 'on'`, fuera = () => v1(`select count(*)::int as n from service_templates t join subcategories s on s.id = t.subcategory_id where s.category_id <> '${T}' and t.status = 'on'`).then((x) => x.n), f0 = await fuera();
      ok(n1 > 5 && !(await AD.grupoEstado(P1, T, true, n1, 'Prueba')).ok, 'editar el catálogo no basta'); permisos = ['editar', 'encender'];
      ok(!(await AD.grupoEstado(P1, T, true, n1, ' ')).ok, 'ni sin motivo'); let r = await AD.grupoEstado(P1, T, true, n1, 'Prueba'); ok(!r.ok && /Primero enciende/.test(r.mensaje), 'ni con la categoría apagada'); await q(`update categories set catalog_on = true where id = $1`, [T]);
      ok(!(await AD.grupoEstado('licor', T, true, 1, 'Prueba')).ok && !(await AD.grupoEstado('inventada', T, true, 1, 'Prueba')).ok && !(await AD.grupoEstado(P1, 'NEG-NADA', true, n1, 'Prueba')).ok, 'ni licor, ni un permiso o una categoría que no existen');
      r = await AD.grupoEstado(P1, T, true, n1 - 1, 'Prueba'); ok(!r.ok && r.mensaje.includes(`ahora son ${n1}`), 'si ya no son los que enseñaba la pantalla, no cambia nada y lo dice');
      await q(`update license_rules set status = 'off' where license_class = $1`, [P1]); ok(!(await AD.grupoEstado(P1, T, true, n1, 'Prueba')).ok, 'ni sin una regla viva'); await q(`update license_rules set status = 'on' where license_class = $1`, [P1]); ok(!aud.length && (await de(`control <> 'normal' and t.status = 'on'`)) === 0, 'nada de eso encendió ni dejó rastro');
      const g = (await L('admin-permisos').permisosAdmin(true)).clases.find((x) => x.clase === P1).grupos.find((x) => x.cat === T); ok(g.off === n1 && g.on === 0 && g.abierta, 'la pantalla enseña los mismos que se encienden');
      // Uno con una forma de cobrar que su subcategoría ya no tiene: se queda apagado y se cuenta.
      const raro = await v1(`select t.id::text, t.subcategory_id as sub, t.svc_kind as k from service_templates t join subcategory_profiles p on p.subcategory_id = t.subcategory_id join subcategories s on s.id = t.subcategory_id where s.category_id = $1 and t.license_need = $2 and cardinality(p.kinds) > 1 and t.svc_kind = any(p.kinds) order by t.id limit 1`, [T, P1]);
      const quedan = await de(`license_need = '${P1}' and t.subcategory_id = '${raro.sub}' and svc_kind = '${raro.k}'`); await q(`update subcategory_profiles set kinds = array_remove(kinds, $2) where subcategory_id = $1`, [raro.sub, raro.k]);
      r = await AD.grupoEstado(P1, T, true, n1, 'Motivo del grupo'); ok(r.ok && r.mensaje.includes(`Encendidos: ${n1 - quedan}.`) && r.mensaje.includes(`Se quedan apagados ${quedan}`), `enciende ${n1 - quedan} de ${n1} y dice los que no (${r.mensaje})`);
      ok((await de(`license_need = '${P1}' and t.status = 'on'`)) === n1 - quedan && (await de(otros)) === 0 && (await fuera()) === f0, 'solo los de ese permiso: ni otro permiso, ni lo que revisa un abogado, ni otra categoría');
      ok(aud.length === 1 && aud[0].action === 'catalogo.permiso.grupo_encender' && aud[0].reason === 'Motivo del grupo' && aud[0].after['cuántos'] === n1 - quedan && aud[0].after.plantillas.split(', ').length === n1 - quedan, 'una línea en la auditoría, con cuántos y cuáles');
      r = await AD.grupoEstado(P1, T, false, n1 - quedan, 'Prueba'); ok(r.ok && (await de(`license_need = '${P1}' and t.status = 'on'`)) === 0 && aud.at(-1).action === 'catalogo.permiso.grupo_apagar', 'y se apagan juntos igual'); ok(!(await AD.grupoEstado(P1, T, false, 0, 'Prueba')).ok && !(await AD.grupoEstado(P2, T, false, 0, 'Prueba')).ok, 'sin nada que apagar, lo dice');
    });

    console.log('E · Las reglas por estado y el control de una subcategoría');
    await deshecho(async () => {
      const aud = []; let permisos = ['editar'];
      const AD = cargarApp('apps/web/app/admin/acciones-permisos.ts', { ...comun, 'apps/web/lib/admin.ts': { staff: async () => ({ id: yo, puede: (_m, a) => permisos.includes(a) }), auditar: async (_c, e) => { aud.push(e); } } });
      const vig = async () => (await v1(`select permiso_vigente($1, $2) as v`, [HOG, CLASE])).v; await licencia(); await C.query('set local role tolatino_app');
      ok(!(await AD.reglaEstado(CLASE, 'PA', KIND, false, 'Prueba')).ok && !(await AD.reglaAgregar(CLASE, 'NJ', KNJ, 'Prueba')).ok && !(await AD.subControl(TP.sub, { control: 'permiso', need: CLASE }, 'Prueba')).ok && await vig(), 'editar el catálogo no basta: hace falta cat:encender');
      permisos = ['editar', 'encender'];
      ok(!(await AD.reglaEstado(CLASE, 'PA', KIND, false, '  ')).ok, 'sin motivo, no');
      for (const [a, que] of [[['licor', 'NJ', KNJ], 'el licor'], [['inventada', 'NJ', KNJ], 'una clase inventada'], [[CLASE, 'ZZ', KNJ], 'un estado que no existe'], [[CLASE, 'NJ', 'no_existe'], 'una licencia que no existe'], [[CLASE, 'NJ', 'pa_plcb'], 'una de licor'], [[CLASE, 'NJ', KIND], 'la de PA para NJ'], [[CLASE, 'US', KIND], 'la de PA como federal'], [[CLASE, 'PA', KIND], 'una que ya está']]) { const r = await AD.reglaAgregar(...a, 'Prueba'); ok(!r.ok, `no se agrega ${que} (${r.mensaje})`); }
      ok(!aud.length, 'nada de eso dejó rastro de cambio');
      let r = await AD.reglaAgregar(CLASE, 'NJ', KNJ, 'Norma de prueba'); ok(r.ok && aud.at(-1).action === 'catalogo.permiso.regla_agregar' && aud.at(-1).reason === 'Norma de prueba', `como la app, agregar una regla con su motivo y su auditoría (${r.mensaje})`);
      r = await AD.reglaEstado(CLASE, 'PA', KIND, false, 'Prueba'); ok(r.ok && !(await vig()), 'apagarla vale en la siguiente consulta: deja de contar'); ok((await AD.reglaEstado(CLASE, 'PA', KIND, true, 'Prueba')).ok && await vig(), 'y encenderla, igual');
      ok((await v1(`select has_table_privilege('tolatino_app', 'license_rules', 'delete') as d`)).d === false, 'la app no puede borrar una regla');
      const PA = await L('admin-permisos').permisosAdmin(true), c = PA.clases.find((x) => x.clase === CLASE);
      ok(c.reglas.length === 2 && c.sugeridos >= 1 && c.negocios === 1 && PA.estados.some((e) => e.st === 'PA') && !PA.kinds.some((k) => k.key.startsWith('pa_plcb')), 'la pantalla recibe las reglas, los estados con ciudades y cuántos negocios lo ofrecen');
      // La subcategoría entera, con su plazo.
      await C.query('reset role');
      const otro = await v1(`select id::text from items where business_id = $1 and module = 'svc' and sell and status = 'live' and removed_at is null and price_cents > 0 and template_id is null order by items.id limit 1`, [HOG]);
      await q(`update licenses set status = 'review' where business_id = $1 and kind = $2`, [HOG, KIND]); await q(`update items set subcategory_id = $2, created_at = now() - interval '5 days' where id = $1`, [otro.id, TP.sub]);
      const pasa = async (cuando) => (await v1(`select articulo_permitido($1, null, $2, ${cuando}) as v`, [HOG, TP.sub])).v, prof = async () => v1(`select control, license_need as need, control_at as at, to_char(control_grace_until at time zone 'America/New_York', 'YYYY-MM-DD HH24:MI') as g from subcategory_controls where subcategory_id = $1`, [TP.sub]).then((x) => x ?? { control: 'normal', need: null, at: null, g: null });
      ok(!(await AD.subControl(TP.sub, { control: 'permiso', need: 'licor' }, 'Prueba')).ok && !(await AD.subControl(TP.sub, { control: 'abogado' }, 'Prueba')).ok && !(await AD.subControl(TP.sub, { control: 'permiso', need: CLASE, gracia: '02/30/2027' }, 'Prueba')).ok && !(await AD.subControl(TP.sub, { control: 'permiso', need: CLASE, gracia: '01/01/2020' }, 'Prueba')).ok, 'ni licor, ni abogado sin su motivo, ni un plazo que no existe o que ya pasó');
      await q(`update categories set catalog_on = false where id = 'NEG-HOGAR'`);
      ok((await AD.subControl(TP.sub, { control: 'permiso', need: CLASE }, 'Prueba')).ok && await pasa(`now() + interval '1 minute'`) && (await prof()).at === null, 'con la categoría apagada se puede dejar puesto y todavía no se pide a nadie');
      const cuantas = async () => { const x = (await L('admin-permisos').permisosAdmin(true)).clases.find((y) => y.clase === CLASE); return `${x.subs}/${x.espera}`; }, e0 = await cuantas(); await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
      ok(e0 === '0/1' && (await cuantas()) === '1/0' && !(await pasa(`now() + interval '1 minute'`)), `Permisos por estado dice cuántas empezarán al encender su categoría (${e0} → ${await cuantas()})`);
      ok((await AD.subControl(TP.sub, { control: 'normal' }, 'Prueba')).ok, 'vuelve a normal');
      ok((await AD.subControl(TP.sub, { control: 'permiso', need: CLASE }, 'Prueba')).ok && await pasa(`now() - interval '5 days'`) && !(await pasa(`now() + interval '1 minute'`)), 'sin plazo: lo ya publicado sigue y lo nuevo pide el permiso');
      const en30 = (await v1(`select to_char((now() at time zone 'America/New_York')::date + 30, 'MM/DD/YYYY') as f, to_char((now() at time zone 'America/New_York')::date + 30, 'YYYY-MM-DD') as iso`)), p0 = await prof();
      ok((await AD.subControl(TP.sub, { control: 'permiso', need: CLASE, gracia: en30.f }, 'Prueba')).ok, 'el plazo se puede poner después'); const p1 = await prof();
      ok(p1.g === `${en30.iso} 23:59` && String(p1.at) === String(p0.at) && aud.at(-1).after.gracia === en30.iso, 'vale hasta el final de ese día y no mueve desde cuándo se pide');
      await q(`update subcategory_controls set control_grace_until = now() - interval '1 minute' where subcategory_id = $1`, [TP.sub]); ok(!(await pasa(`now() - interval '5 days'`)), 'pasado el plazo, lo ya publicado también lo pide');
      ok((await AD.subControl(TP.sub, { control: 'normal' }, 'Prueba')).ok && (await prof()).need === null && await pasa(`now() + interval '1 minute'`), 'y volver a normal lo quita');
    });

    console.log('F · Los avisos de la licencia con fecha');
    await deshecho(async () => {
      const id = await licencia({ vence: '2030-01-01' }), LI = L('licencias');
      for (const [d, tpl] of [[60, null], [30, 'biz_licencia_30'], [7, 'biz_licencia_7'], [1, 'biz_licencia_1'], [-1, 'biz_licencia_vencida'], [-20, null]]) {
        await q(`update licenses set status = 'valid', checked_at = checked_at + interval '1 second', expires_on = fecha_en_ciudad(city_id, now()) + $2::int where id = $1`, [id, d]);
        const a = avisos.length; await LI.barrerLicenciasFecha(); const mios = avisos.slice(a).filter((x) => x.v.negocio && x.o.ref[1] === id), otra = avisos.length; await LI.barrerLicenciasFecha();
        ok(tpl ? mios.length >= 1 && mios.every((x) => x.tpl === tpl) && avisos.length === otra : !mios.length, tpl ? `a ${d} días: ${tpl}, una sola vez` : `a ${d} días: nada`);
        if (tpl) ok(!!(await v1(`select 1 as x from notif_templates where key = $1 and body->>'es' like '%{licencia}%' and body->>'en' like '%{licencia}%'`, [tpl])), 'con su texto en los dos idiomas');
      }
    });

    console.log('G · perfil_fuerza y SERVICIOS_CONTADOS cuentan lo mismo');
    await deshecho(async () => {
      const VP = L('visible-publico'), fuerza = async () => Number((await v1(`select perfil_fuerza($1) as f`, [HOG])).f), cont = async () => { const e = VP.SERVICIOS_CONTADOS; return Number((await v1(`select ${typeof e === 'function' ? e('b') : e} as n from businesses b where b.id = $1`, [HOG])).n); };
      await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
      // Se queda con tres servicios que cuentan, uno con control: la fuerza da sus puntos con tres o más.
      const mas = (await q(`select id::text from items where business_id = $1 and module = 'svc' and sell and status = 'live' and removed_at is null and not is_extra and price_cents > 0 and template_id is null and id <> $2 order by items.id limit 2`, [HOG, it.id])).rows.map((x) => x.id);
      await q(`update items set removed_at = now() where business_id = $1 and module = 'svc' and id <> all($2::bigint[])`, [HOG, [it.id, ...mas]]); await licencia();
      const con = [await cont(), await fuerza()]; await q(`update licenses set status = 'review' where business_id = $1 and kind = $2`, [HOG, KIND]); const sin = [await cont(), await fuerza()];
      ok(con[0] === 3 && sin[0] === 2 && con[1] - sin[1] === 12, `con el permiso cuentan 3 y sin él 2, y la fuerza del perfil baja (${con} → ${sin})`);
    });
    console.log('PERMISOS-GESTION-BASE en verde');
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
})().catch((e) => { console.error(e.stack ?? e); process.exit(1); });
