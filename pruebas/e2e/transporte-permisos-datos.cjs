// 23 dic (Transporte, mandato TR-0; Seguridad · S-37 y S-38) · Con el SERVIDOR real y todo en una transacción que se deshace:
//   1. qué permiso pide cada servicio sale de lo que vende y de a dónde va: publicar, la ficha y reservar dicen lo mismo, por la acción directa;
//   2. con la licencia que toca pasa; cambiar el tipo del negocio o sus subcategorías no abre nada; sin saber a dónde va, se piden todas;
//   3. la licencia vale en la FECHA del viaje (el día en que vence, sí); en revisión se llama;
//   4. la otra hora que propone el negocio: futura, dentro de la semana y con su licencia vigente ese día; la mudanza, con su recogida y su destino;
//   5. los datos personales de un viaje salen al plazo de Configuración, termine como termine o aunque nunca se cierre; con una ayuda o una disputa abierta, esperan; las fotos, del
//      almacén y de la fila; otra pasada no hace nada; lo que no cumple el plazo no se toca.
// Guardianes: permisoDelViaje y datosDelViaje.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/transporte-permisos-datos.cjs (solo la base; no hace falta el servidor)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m, d) => { if (!c) throw new Error(`ASSERT ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); console.log('  ✓', m); };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0;
  const conSp = async (f) => { const s = `tp_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const deshecho = async (f) => { const s = `tz_${++n}`; await C.query(`savepoint ${s}`); try { return await f(); } finally { await C.query(`rollback to savepoint ${s}`); } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { const P = []; return { release() {}, query: async (t, p) => { const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (k === 'begin') { const s = `tc_${++n}`; P.push(s); return C.query(`savepoint ${s}`); } if (k === 'commit') return C.query(`release savepoint ${P.pop()}`); if (k === 'rollback') return P.length ? C.query(`rollback to savepoint ${P.pop()}`) : { rows: [] };
    return C.query(t, p); } }; };
  // Las consultas que el servidor lanza a la vez pasan de una en una: aquí hay una sola conexión.
  let cola = Promise.resolve(); const enFila = (t, p) => { const r = cola.then(() => C.query(t, p)); cola = r.catch(() => undefined); return r; };
  const DB = { db: () => ({ query: enFila, connect: async () => conexion() }), tx: (f) => conSp(() => f(C)), txAuditada: (al, f) => conSp(async () => { const r = await f(C); if (r.ok && al) await al(C, r); return r; }) };
  const borradas = []; let fallaAlmacen = false;
  const FP = { ...cargarApp('apps/web/lib/fotos-privadas.ts', { 'apps/web/lib/db.ts': DB }), borrarConVariantes: async (k) => { if (fallaAlmacen) throw new Error('almacén caído'); borradas.push(k); } };
  const st = { 'apps/web/lib/db.ts': DB, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/avisos.ts': { avisar: async () => true, avisarNegocio: async () => true, avisarMuchos: async () => undefined },
    'apps/web/lib/medios.ts': { mediosListos: () => true }, 'apps/web/lib/fotos-privadas.ts': FP, 'apps/web/lib/fotos-variantes.ts': { anchoDeMaestra: async () => 1200 } };
  const YA = new Map(), L = (f) => { if (!YA.has(f)) YA.set(f, cargarApp(`apps/web/lib/${f}.ts`, st)); return YA.get(f); };
  try {
    await C.query('begin');
    const [yo, otro] = (await q(`select u.id::text from users u where u.status = 'active' order by u.created_at, u.id limit 2`)).rows.map((x) => x.id);
    const TX = 'taxi-latino-hzl', RP = 'rapidito-same-day', VN = 'van-express-nyc', MU = 'mudanzas-el-primo', VJ = L('viajes'), TP = L('trans-publico'), P = L('viaje-purga');
    const acc = async (b) => cargarApp('apps/web/app/panel/acciones-servicios.ts', { ...st, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: b, city_id: 'hzl' }, yo: { id: yo }, partes: ['all'] }) },
      'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: yo }) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
    // El negocio, listo para reservar en línea y sin cuenta de cobro: lo que se mira aquí es el permiso.
    for (const b of [TX, RP, VN, MU]) { await q(`update businesses set modules_on = array(select distinct unnest(modules_on || '{svc,citas}'::text[])), modules_off = '{}'::jsonb where id = $1`, [b]); await q(`update business_stats_cache set plan = 'pro' where business_id = $1`, [b]); }
    const dir = async (zip) => (await v1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '12 Prueba St', $2, 'hzl') returning id::text`, [yo, zip])).id;
    const CASA = await dir('18201'), dia = async (d) => (await v1(`select ((now() at time zone 'America/New_York')::date + $1::int)::text as d`, [d])).d, D2 = await dia(2), D3 = await dia(3);
    const D90 = (await v1(`select (current_date + 90)::text as d`)).d; // una licencia sin fecha no cuenta como vigente (1239)
    const lic = (b, kind, vence = D90, est = 'valid') => q(`insert into licenses (business_id, kind, title, number, status, checked_at, city_id, expires_on) values ($1, $2, '{"es":"Prueba","en":"Test"}', 'X-1', $4, now(), 'hzl', $3::date)`, [b, kind, vence, est]);
    const sinLic = (b) => q(`delete from licenses where business_id = $1`, [b]);
    const sec = async (b) => (await v1(`select id::text from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by item_sections.id limit 1`, [b])).id;
    const sv = async (b, k, a, extra = {}) => (await acc(b)).servicioGuardar(b, extra.id ?? 'new', { name: 'Prueba TR', en: 'Test TR', desc: '', descEn: '', sec: await sec(b), newSec: '', price: 40, desde: false, dur: 60, buf: 0, foto: null, visible: true, extra: false, hacen: {}, opts: [], k, a: { pax: 4, ...a }, ...extra });
    const visto = async (b, id) => { const x = await TP.transPublico(b); return { s: x.servicios.find((z) => z.id === id)?.permiso, booking: x.booking }; };
    const pide = (b, id, day, o = {}) => VJ.reservarViaje(yo, b, { visto: { total: 9999999 }, svc: id, day, m: 600, adults: 1, pickup: CASA, clave: randomUUID(), ...o }, 'pruebas');
    const pasa = (r) => r.ok || r.tarjeta === true, SINLIC = /no tiene en To’Latino la licencia/;
    // Oculto se guarda siempre; se pone a la vista en la base para mirar la reserva por la acción directa.
    const oculto = async (b, k, a, extra) => { const r = await sv(b, k, a, { ...extra, visible: false }); if (!r.ok) throw new Error(JSON.stringify(r)); await q(`update items set sell = true where id = $1`, [r.id]); return r.id; };

    console.log('1 · Lo que vende decide el permiso');
    await deshecho(async () => {
      await sinLic(RP); const r = await sv(RP, 'priv', { st: 'PA' });
      ok(!r.ok && /hace falta/.test(r.mensaje.es) && !(await q(`select 1 from items where business_id = $1 and name->>'es' = 'Prueba TR'`, [RP])).rowCount, 'una mensajería no publica un viaje de pasajeros sin su licencia, y no queda nada escrito', r);
      const id = await oculto(RP, 'priv', { st: 'PA' }); await q(`update items set sell = false where id = $1`, [id]); const v = await (await acc(RP)).servicioVisible(RP, id, true); ok(!v.ok && !(await v1(`select sell from items where id = $1`, [id])).sell, 'tampoco con el interruptor de mostrar', v);
      await q(`update items set sell = true where id = $1`, [id]); ok((await visto(RP, id)).s === 'no', 'la ficha dice que ese se reserva llamando');
      const x = await pide(RP, id, D2); ok(!x.ok && SINLIC.test(x.msg.es), 'y reservarlo directo no pasa', x);
      await lic(RP, 'pa_puc'); ok((await visto(RP, id)).s === 'ok' && pasa(await pide(RP, id, D2)), 'con la licencia de pasajeros, se ve y se reserva');
      ok((await (await acc(RP)).servicioVisible(RP, id, true)).ok && (await sv(RP, 'priv', { st: 'PA' })).ok, 'y se publica');
    });
    await deshecho(async () => {
      const ESC = 'NEG-TRANS-08'; await q(`update businesses set subcategory_ids = subcategory_ids || $2::text where id = $1`, [TX, ESC]);
      const r = await sv(TX, 'priv', { st: 'PA' }, { sub: ESC }); ok(!r.ok, 'un taxi no publica transporte escolar con la licencia de taxi', r);
      const id = await oculto(TX, 'priv', { st: 'PA' }, { sub: ESC }), x = await pide(TX, id, D2); ok(!x.ok && SINLIC.test(x.msg.es) && (await visto(TX, id)).s === 'no', 'ni se ve ni se reserva', x);
      await lic(TX, 'act_menores'); ok((await visto(TX, id)).s === 'ok' && pasa(await pide(TX, id, D2)), 'con lo suyo, sí');
      const o = await sv(TX, 'priv', { st: 'PA' }, { sub: 'NEG-TRANS-17' }); ok(!o.ok && /uno de los servicios de tu negocio/.test(o.mensaje.es), 'una subcategoría que no es suya no se guarda', o);
    });
    await deshecho(async () => {
      await sinLic(VN); await lic(VN, 'pa_puc'); const PASA = 'NEG-TRANS-05';
      const r = await sv(VN, 'priv', { st: 'NY' }, { sub: PASA }); ok(!r.ok, 'una van con licencia solo estatal no publica un viaje a otro estado', r);
      const id = await oculto(VN, 'priv', { st: 'NY' }, { sub: PASA }), en = await oculto(VN, 'priv', { st: 'PA' }, { sub: PASA });
      ok(!(await pide(VN, id, D2)).ok && pasa(await pide(VN, en, D2)), 'a otro estado no se reserva; dentro del suyo, sí');
      const NJ = await dir('07501'), x = await pide(VN, en, D2, { pickup: NJ }); ok(!x.ok, 'el de dentro del estado, recogiendo en otro estado, tampoco', x);
      await lic(VN, 'fmcsa_mc'); ok(pasa(await pide(VN, id, D2)) && (await sv(VN, 'priv', { st: 'NY' }, { sub: PASA })).ok, 'con la autoridad interestatal, se publica y se reserva');
    });

    console.log('2 · Cambiar de tipo no abre nada');
    await deshecho(async () => {
      await sinLic(TX); const id = await oculto(TX, 'priv', { st: 'PA' });
      await q(`insert into trans_settings (business_id, kind_override) values ($1, 'courier') on conflict (business_id) do update set kind_override = 'courier'`, [TX]); ok(!(await pide(TX, id, D2)).ok, 'con otro tipo puesto por el equipo');
      await q(`update businesses set subcategory_ids = '{NEG-TRANS-13}' where id = $1`, [TX]); ok(!(await pide(TX, id, D2)).ok && (await visto(TX, id)).s === 'no', 'ni con las subcategorías de una mensajería');
      await q(`update businesses set subcategory_ids = '{NEG-TRANS-23}' where id = $1`, [TX]); ok(!(await pide(TX, id, D2)).ok, 'ni con las de una grúa');
      await lic(TX, 'pa_puc'); const sinSt = await oculto(TX, 'priv', {}); ok(!(await pide(TX, sinSt, D2)).ok, 'sin decir a dónde va, se piden todas'); await lic(TX, 'fmcsa_mc'); ok(pasa(await pide(TX, sinSt, D2)), 'y con todas, pasa');
    });

    console.log('2b · Lo que ya se pedía se sigue pidiendo hasta que el equipo revisa el cambio (S-56)');
    const ESCO = 'NEG-TRANS-08', permisos = new Set(['editar', 'encender']), rastro = [];
    const AN = cargarApp('apps/web/app/admin/acciones-negocios.ts', { ...st, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/su-persona.ts': { esSuNegocio: async () => false, esSuPersona: async () => false }, 'apps/web/lib/admin.ts': { staff: async () => ({ id: yo, role: 'admin', cities: [], puede: (_m, a) => permisos.has(a) }), auditar: async (_c, e) => { rastro.push(e); } } });
    const clases = async (id) => (await v1(`select array(select k from viaje_clases($1::bigint) k order by k) as k`, [id])).k.join(','), porRev = async (id) => (await v1(`select viaje_por_revisar($1::bigint) as r`, [id])).r;
    for (const [que, monta, cambia] of [
      ['el negocio deja de ser escolar', (id) => q(`update items set subcategory_id = null where id = $1`, [id]).then(() => q(`update items set kinds_before = '{}' where id = $1`, [id])), () => q(`update businesses set subcategory_ids = '{NEG-TRANS-01}' where id = $1`, [TX])],
      ['el servicio escolar, con su negocio fuera de lo escolar', async () => undefined, () => q(`update businesses set subcategory_ids = '{NEG-TRANS-01}' where id = $1`, [TX])],
      ['el servicio elige su tipo', (id) => q(`update items set subcategory_id = null where id = $1`, [id]).then(() => q(`update items set kinds_before = '{}' where id = $1`, [id])), (id) => q(`update items set subcategory_id = 'NEG-TRANS-01' where id = $1`, [id])],
      ['el equipo quita el tipo forzado', async (id) => { await q(`update businesses set subcategory_ids = '{NEG-TRANS-01}' where id = $1`, [TX]); await q(`insert into trans_settings (business_id, kind_override) values ($1, 'escolar') on conflict (business_id) do update set kind_override = 'escolar'`, [TX]); await q(`update items set subcategory_id = null, kinds_before = '{}' where id = $1`, [id]); await q(`update items set kinds_before = '{}' where id = $1`, [id]); }, () => q(`update trans_settings set kind_override = null where business_id = $1`, [TX])],
      ['el negocio se va de la categoría y vuelve', async () => undefined, async () => { await q(`update businesses set category_id = 'NEG-HOGAR', subcategory_ids = '{}' where id = $1`, [TX]); await q(`update businesses set category_id = 'NEG-TRANS', subcategory_ids = '{NEG-TRANS-01}' where id = $1`, [TX]); }],
    ]) await deshecho(async () => {
      await sinLic(TX); await lic(TX, 'pa_puc'); await q(`update businesses set subcategory_ids = array['NEG-TRANS-01', $2] where id = $1`, [TX, ESCO]); const id = await oculto(TX, 'priv', { st: 'PA' }, { sub: ESCO }); await monta(id);
      ok(/transporte_escolar/.test(await clases(id)) && !(await pide(TX, id, D2)).ok, `${que}: antes pide lo escolar`); await cambia(id);
      ok(/transporte_escolar/.test(await clases(id)) && !(await pide(TX, id, D2)).ok && (await visto(TX, id)).s === 'no' && await porRev(id), 'y después también: ni se ve ni se reserva, y queda por revisar');
      const m = await (await acc(TX)).servicioVisible(TX, id, true); ok(!m.ok || !(await v1(`select sell from items where id = $1`, [id])).sell, 'el dueño no lo pone a la vista', m); ok(/cambió de tipo/.test(JSON.stringify(await L('viaje-permiso').faltaPermiso(C, id))), 'y le dice qué hacer');
      await deshecho(async () => { await lic(TX, 'act_menores'); ok(pasa(await pide(TX, id, D2)) && !(await porRev(id)), 'con el permiso de antes, pasa sin que nadie lo revise'); });
      permisos.delete('encender'); ok(!(await AN.tipoServicioRevisado(TX, id, ['transporte_escolar'], 'Prueba')).ok, 'el equipo sin cat:encender no lo da por revisado'); permisos.add('encender'); ok(!(await AN.tipoServicioRevisado(TX, id, ['transporte_escolar'], ' ')).ok && !(await AN.tipoServicioRevisado(RP, id, ['transporte_escolar'], 'Prueba')).ok && !rastro.length, 'ni sin motivo, ni desde otro negocio');
      ok(!(await AN.tipoServicioRevisado(TX, id, [], 'Prueba')).ok && !(await AN.tipoServicioRevisado(TX, id, ['otra'], 'Prueba')).ok && !rastro.length, 'ni con una pantalla vieja');
      const r = await AN.tipoServicioRevisado(TX, id, ['transporte_escolar'], 'Ya no lleva escolares'); ok(r.ok && (await clases(id)) === 'pasajeros_en_el_estado' && pasa(await pide(TX, id, D2)) && rastro.at(-1)?.action === 'negocio.servicio.tipo_revisado' && rastro.at(-1).reason === 'Ya no lleva escolares', 'revisado: pide lo de hoy, con su auditoría', r);
      ok(!(await AN.tipoServicioRevisado(TX, id, ['transporte_escolar'], 'Otra vez')).ok, 'y no se revisa dos veces'); rastro.length = 0;
    });
    await deshecho(async () => { const id = await oculto(TX, 'priv', { st: 'PA' }, { sub: 'NEG-TRANS-01' }), a = await clases(id); await q(`update businesses set subcategory_ids = subcategory_ids || '{NEG-TRANS-03}'::text[] where id = $1`, [TX]); ok((await clases(id)) === a && !(await porRev(id)), 'sumar otra especialidad no cambia nada ni pide revisión'); });

    // Lo que no es un cambio de tipo no pide de más.
    await deshecho(async () => {
      await sinLic(TX); await lic(TX, 'pa_puc'); await q(`update businesses set subcategory_ids = array['NEG-TRANS-01', $2] where id = $1`, [TX, ESCO]); await q(`update items set kinds_before = '{}' where business_id = $1`, [TX]);
      const r = await sv(TX, 'priv', { st: 'PA' }, { sub: 'NEG-TRANS-01' }); ok(r.ok && !(await porRev(r.id)) && (await clases(r.id)) === 'pasajeros_en_el_estado' && (await v1(`select sell from items where id = $1`, [r.id])).sell, 'un servicio nuevo nace con su tipo: se muestra con su permiso', r);
      ok(!(await sv(TX, 'priv', { st: 'PA' }, { sub: 'NEG-TRANS-23' })).ok, 'y no con uno que su negocio no tiene');
      const id = await oculto(TX, 'priv', { st: 'PA' }, { sub: 'NEG-TRANS-01' }), tipo = (await v1(`select business_type as t from subcategories where id = 'NEG-TRANS-01'`)).t;
      await q(`update businesses set subcategory_ids = array['NEG-TRANS-07', $2] where id = $1`, [TX, ESCO]); await C.query(`set local tolatino.catalogo_mueve = 'on'`); await q(`update items set subcategory_id = 'NEG-TRANS-07' where id = $1`, [id]); await C.query(`set local tolatino.catalogo_mueve = 'off'`);
      ok((await v1(`select kinds_before as k from items where id = $1`, [id])).k.join() === tipo && !(await porRev(id)), 'al fusionar cuenta el tipo que tenía, no los de sus hermanas'); });
    await deshecho(async () => { await sinLic(TX); await q(`update businesses set subcategory_ids = '{}' where id = $1`, [TX]); const id = await oculto(TX, 'asiento', { st: 'PA', sal: [8], asi: 10, seats: 10, to: { es: 'Scranton', en: 'Scranton' } }); await q(`update items set kinds_before = '{}' where id = $1`, [id]); const a = await clases(id);
      await q(`update businesses set subcategory_ids = array[$2] where id = $1`, [TX, ESCO]); ok(a.length > 0 && ((d) => a.split(',').every((k) => d.includes(k)))((await clases(id)).split(',')), 'lo que pedía sin especialidad también se conserva', a); });

    console.log('3 · Vale en la fecha del viaje');
    const vence = (b, k, d) => q(`update licenses set expires_on = $3::date, status = 'valid', checked_at = clock_timestamp() where business_id = $1 and kind = $2`, [b, k, d]);
    await deshecho(async () => {
      const id = await oculto(TX, 'priv', { st: 'PA' }), A = await dia(-1);
      await vence(TX, 'pa_puc', A); ok(!(await pide(TX, id, D2)).ok && (await visto(TX, id)).s === 'no' && !(await TP.transPublico(TX)).lic.length, 'vencida ayer: ni se reserva ni se enseña');
      await vence(TX, 'pa_puc', D2); ok(pasa(await pide(TX, id, D2)) && !(await pide(TX, id, D3)).ok, 'el día en que vence, sí; el siguiente, no');
      const bk = await VJ.bookingViaje(TX, id, yo), hay = (d) => bk.dias.find((z) => z.ymd === d).salidas.some((z) => z.libre); ok(hay(D2) && !hay(D3) && bk.booking, 'y el calendario ofrece hasta ese día');
      await q(`update licenses set status = 'review' where business_id = $1 and kind = 'pa_puc'`, [TX]); const x = await pide(TX, id, D2); ok(!x.ok && /en revisión/.test(x.msg.es) && (await visto(TX, id)).s === 'review', 'en revisión se reserva llamando', x);
    });

    console.log('4 · La otra hora y la mudanza');
    await deshecho(async () => {
      const id = await oculto(TX, 'priv', { st: 'PA' }); await q(`update businesses set stripe_account_id = null where id = $1`, [TX]).catch(() => undefined);
      const num = `V-${900000 + Math.floor(Math.random() * 90000)}`;
      await q(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, party_size, subtotal_cents, total_cents, pay_mode, respond_by, client_key, is_test)
               values ($1, 'trip', 'hzl', $2, $3, 'pending', now() + interval '2 days', 60, $4::jsonb, 1, 4000, 4000, 'local', now() + interval '1 day', $5, true)`, [num, TX, otro, JSON.stringify({ svc: { es: 'Prueba', en: 'Test' }, svcId: id, k: 'priv', adults: 1, kids: 0, pickup: null }), randomUUID()]);
      const alt = (day) => VJ.responderViaje(TX, num, 'otra', yo, { day, m: 600 });
      for (const [d, t] of [[-3, 'pasada'], [40, 'de dentro de 40 días']]) { const r = await alt(await dia(d)); ok(!r.ok && /haya pasado/.test(r.msg?.es ?? r.mensaje?.es ?? ''), `una hora ${t} no se propone`, r); }
      await vence(TX, 'pa_puc', D2); const r = await alt(D3); ok(!r.ok && /no está vigente/.test(r.msg?.es ?? r.mensaje?.es ?? ''), 'ni una después de que vence la licencia', r); const b = await alt(D2); ok(b.ok, 'el día en que todavía vale, sí', b);
    });
    await deshecho(async () => {
      const PV = L('viaje-permiso'), it = (await v1(`select id::text from items where business_id = $1 and svc_kind = 'cotiza' order by items.id limit 1`, [MU])).id, p = (destino, recogida = CASA) => PV.permisoViaje(C, it, { ymd: D2, m: 600, recogida, destino });
      for (const t of ['45 Main St, Hazleton, PA 18201', '12345 Main St, Hazleton, PA · 2.º piso', '45 Main St, Hazleton, Pensilvania', '45 Main St 18201, puerta azul']) ok(await PV.estadoEscrito(C, t) === 'PA' && await p(t) === 'ok', `una mudanza dentro del estado, con su licencia estatal: «${t}»`);
      for (const [t, e] of [['350 5th Ave, New York, New York', 'NY'], ['12 Broad St, Newark, NJ.', 'NJ'], ['123 Broadway, New York, NY 10032, USA', 'NY'], ['1 F St NE, Washington, DC', 'DC'], ['9 Rosa St, Paterson, Nueva Jersey', 'NJ'], ['45 Main St, Hazleton', null], ['Calle 5, La Vega, República Dominicana', null], ['45 Main St, Hazleton, PA 07501', null], ['Calle X 00000', null]]) ok(await PV.estadoEscrito(C, t) === e && await p(t) !== 'ok', `«${t}» → ${e ?? 'no se reconoce'}: no basta la estatal`);
      const FO = (await v1(`insert into media (owner_kind, owner_id, url, w, status, uploaded_by) values ('user', $1::text, '/medios/n/prueba/x.jpg', 800, 'visible', $1::text::uuid) returning id::text`, [yo])).id, mud = (drop) => VJ.reservarViaje(yo, MU, { visto: { total: 0 }, svc: it, day: D2, m: 600, adults: 1, pickup: CASA, fotos: [FO], drop, clave: randomUUID() }, 'pruebas');
      let r = await mud('45 Main St, Hazleton'); ok(!r.ok && /la ciudad y el estado/.test(r.msg.es), 'sin el estado, se pide', r); r = await mud('12 Broad St, Newark, NJ.'); ok(!r.ok && SINLIC.test(r.msg.es), 'a otro estado, no se reserva', r);
      r = await mud('45 Main St, Hazleton, PA'); ok(r.ok, 'dentro del estado, sí', r);
      { const EN = L('envios'), num = r.numero, oculta = (s) => q(`update items set status = $2 where id = $1`, [it, s]), manda = () => EN.mandarPrecio(MU, num, 60000, 'Camión y dos personas', yo);
        await oculta('hidden'); let z = await manda(); ok(!z.ok && /no está a la vista/.test(z.msg.es), 'S-46 · si el equipo ocultó el servicio, no se manda precio', z);
        await oculta('live'); z = await manda(); ok(z.ok, 'S-46 · a la vista, sí', z); await oculta('hidden');
        z = await EN.aceptarPrecio(yo, num, 1, null, null, randomUUID()); ok(!z.ok && /ya no se ofrece/.test(z.msg.es) && (await v1(`select status as s from operations where number = $1`, [num])).s === 'pending', 'S-46 · y si lo ocultan después, el precio no se acepta', z); await oculta('live'); }
      ok(await p('45 Main St, PA 18201', randomUUID()) !== 'ok', 'desde una dirección que no está, no');
      await lic(MU, 'fmcsa_mc'); ok(await p('123 Broadway, New York, NY 10032') === 'ok', 'con la autoridad interestatal, sí');
    });

    await deshecho(async () => {
      await sinLic(MU); const it = (await v1(`select id::text from items where business_id = $1 and svc_kind = 'cotiza' order by items.id limit 1`, [MU])).id, vp = async (a = null) => (await v1(`select viaje_permiso($1, now(), null, $2) as p`, [it, a])).p;
      for (const s of ['NEG-TRANS-23', 'NEG-TRANS-25']) await deshecho(async () => { await q(`update businesses set subcategory_ids = array[$2] where id = $1`, [MU, s]); await C.query(`set local session_replication_role = replica`); await q(`update items set subcategory_id = $2 where id = $1`, [it, s]); await C.query(`set local session_replication_role = origin`);
        ok(await vp() === 'no', 'una mudanza que pasa a otro tipo sigue pidiendo lo suyo (S-56)'); await q(`update items set kinds_before = '{}' where id = $1`, [it]); // y uno que nació así:
        ok(await vp() === 'llama' && await vp('NJ') === 'llama', `un precio cerrado como ${s === 'NEG-TRANS-23' ? 'grúa' : 'renta'}: se ve y se pide llamando, nunca en la app`); });
    });
    await deshecho(async () => {
      const id = await oculto(TX, 'priv', { st: 'PA' }), nuevo = async () => { const n = `V-${700000 + Math.floor(Math.random() * 90000)}`; await q(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, party_size, subtotal_cents, total_cents, pay_mode, respond_by, client_key, is_test)
               values ($1, 'trip', 'hzl', $2, $3, 'pending', now() + interval '2 days', 60, $4::jsonb, 1, 0, 0, 'local', now() + interval '1 day', $5, true)`, [n, TX, otro, JSON.stringify({ svc: { es: 'Prueba', en: 'Test' }, svcId: id, k: 'priv', adults: 1, kids: 0, pickup: null }), randomUUID()]); return n; };
      const est = async (n) => (await v1(`select status from operations where number = $1`, [n])).status, a = await nuevo(), b = await nuevo(), c = await nuevo(); ok((await VJ.responderViaje(TX, c, 'otra', yo, { day: D3, m: 600 })).ok, 'propuesta con la licencia vigente');
      await q(`update licenses set status = 'expired' where business_id = $1 and kind = 'pa_puc'`, [TX]);
      const r = await VJ.responderViaje(TX, a, 'confirmar', yo); ok(!r.ok && /no está vigente/.test(r.msg.es) && await est(a) === 'pending', 'confirmar cuando la licencia ya no vale, no', r); ok((await VJ.responderViaje(TX, b, 'nopuedo', yo)).ok, '«No hay cupo» sigue');
      const s = await VJ.viajeCliente(otro, c, 'aceptar'); ok(!s.ok && /No me sirve/.test(s.msg.es) && await est(c) === 'change_proposed', 'ni aceptar la otra hora', s); ok((await VJ.viajeCliente(otro, c, 'nogracias')).ok, '«No me sirve» sigue');
    });

    console.log('5 · Los datos personales salen a su plazo');
    await deshecho(async () => {
      const dias = Number((await v1(`select cfg_int('sp_notas_purga_dias') as v`)).v), viejo = `now() - make_interval(days => ${dias + 1})`, nuevo = `now() - make_interval(days => ${dias - 1})`; let i = 0;
      const op = async (est, fecha, fin, sched = fecha) => { const num = `V-${800000 + (++i) + Math.floor(Math.random() * 9000) * 10}`; return (await v1(
        `insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, customer_note, details, party_size, subtotal_cents, total_cents, pay_mode, client_key, is_test, done_at, cancelled_at, updated_at)
         values ($1, 'trip', 'hzl', $2, $3, $4, ${sched}, 60, 'el timbre no sirve', $5::jsonb, 1, 100, 100, 'local', $6, true, ${est === 'done' ? fin : 'null'}, ${est === 'cancelled' ? fin : 'null'}, ${fin}) returning id::text`,
        [num, MU, yo, est, JSON.stringify({ svc: { es: 'P', en: 'T' }, k: 'cotiza', drop: '9 Otra St', prov: 'Santiago', pickup: { id: CASA, t: '12 Prueba St' } }), randomUUID()])).id; };
      const foto = async (o, url) => (await v1(`insert into media (owner_kind, owner_id, url, w, status, uploaded_by) values ('trip', $1, $2, 800, 'visible', $3) returning id::text`, [o, url, yo])).id;
      const q0 = async (o) => { const x = await v1(`select details ? 'pickup' as p, details ? 'drop' as d, details ? 'prov' as v, customer_note as n, details ? 'svc' as s from operations where id = $1`, [o]); return x.p || x.d || x.v || x.n !== null ? 'queda' : x.s ? 'limpio' : 'roto'; };
      const T = {}; for (const e of ['done', 'cancelled', 'expired', 'declined']) T[e] = await op(e, viejo, viejo);
      T.sinCerrar = await op('confirmed', viejo, viejo); T.reciente = await op('done', nuevo, nuevo); T.canceladoAntes = await op('cancelled', viejo, viejo, `now() + interval '3 days'`); T.cerradoHoy = await op('done', viejo, 'now()'); T.ayuda = await op('done', viejo, viejo); T.disputa = await op('done', viejo, viejo); T.cajaEnCamino = await op('confirmed', viejo, viejo); T.cajaOlvidada = await op('confirmed', `now() - interval '181 days'`, viejo);
      await q(`update operations set details = details || '{"k":"caja"}' where id = any ($1::bigint[])`, [[T.cajaEnCamino, T.cajaOlvidada]]);
      const u1 = `/medios/n/prueba/${randomUUID()}.jpg`, f1 = await foto(T.done, u1), f2 = await foto(T.ayuda, `/medios/n/prueba/${randomUUID()}.jpg`), uc = `/medios/n/prueba/${randomUUID()}.jpg`, f3 = await foto(T.cancelled, uc); await foto(T.reciente, uc);
      await q(`set local session_replication_role = replica`); await q(`insert into help_requests (operation_id, business_id, city_id, user_id, number, reason, wants, body, status) values ($1, $2, 'hzl', $3, 'AY-TR0', 'otro', 'devolver', 'prueba', 'escalated')`, [T.ayuda, MU, yo]);
      await q(`insert into disputes (stripe_dispute_id, operation_id, amount_cents, reason, status) values ('dp_prueba_tr', $1, 100, 'general', 'needs_response')`, [T.disputa]); await q(`set local session_replication_role = origin`);
      for (const e of ['cajaEnCamino', 'cajaOlvidada', 'ayuda', 'cancelled', 'reciente']) await q(`insert into op_private (operation_id, reason, note_enc) values ($1::bigint, 'destinatario', decode(repeat('ab', 64), 'hex'))`, [T[e]]);
      const des = async (e) => (await v1(`select note_enc is null as x from op_private where operation_id = $1::bigint`, [T[e]])).x ? 'limpio' : 'queda'; await L('citas-flujo').vencerCitas({});
      ok(await des('cajaOlvidada') === 'limpio' && await des('cancelled') === 'limpio' && await des('cajaEnCamino') === 'queda' && await des('ayuda') === 'queda' && await des('reciente') === 'queda', 'el destinatario de una caja sale con la misma regla: también el de la que nunca se cerró, nunca el de la que sigue en camino o en un reclamo');
      fallaAlmacen = true; let err = null; try { await P.purgarViajes(); } catch (e) { err = e; } fallaAlmacen = false;
      ok(err && await q0(T.done) === 'queda' && await q0(T.expired) === 'limpio', 'si el almacén falla, ese viaje queda entero para la vuelta siguiente y los demás siguen', String(err));
      await P.purgarViajes();
      for (const e of ['done', 'cancelled', 'expired', 'declined', 'sinCerrar', 'cajaOlvidada']) ok(await q0(T[e]) === 'limpio', `${e}: sin direcciones ni nota; lo demás sigue`);
      for (const e of ['reciente', 'cerradoHoy', 'canceladoAntes', 'ayuda', 'disputa', 'cajaEnCamino']) ok(await q0(T[e]) === 'queda', `${e}: todavía no se toca`);
      const M = async (f) => v1(`select status, url, purged_at is not null as p from media where id = $1`, [f]); ok((await M(f1)).url === 'borrada' && (await M(f1)).p && borradas.includes(u1.slice(8)), 'la foto sale del almacén y de su fila');
      ok((await M(f3)).url === 'borrada' && !borradas.includes(uc.slice(8)), 'si otra fila usa la misma foto, el archivo se queda'); ok(!(await M(f2)).p, 'la del viaje con ayuda abierta sigue');
      ok((await q(`select 1 from audit_entries where action = 'viaje.datos.purga' and target_id = any ($1::text[])`, [Object.values(T)])).rowCount === 6, 'un renglón en la auditoría por cada viaje, sin sus datos');
      ok(await P.purgarViajes() === 0, 'otra pasada no hace nada');
      await q(`update help_requests set status = 'resolved', resolved_at = now() where operation_id = $1`, [T.ayuda]); await q(`update disputes set status = 'won' where operation_id = $1`, [T.disputa]);
      await P.purgarViajes(); ok(await q0(T.ayuda) === 'limpio' && await q0(T.disputa) === 'limpio' && (await M(f2)).p, 'al cerrarse la ayuda y la disputa, salen');
    });
    console.log('TRANSPORTE-PERMISOS-DATOS en verde');
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
