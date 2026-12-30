// 24 dic (Seguridad · S-58, segunda parte) · Un dealer publica con su licencia al día. Con los archivos reales del servidor y el rol de la app en la base.
//   1. Sin licencia, en revisión, verificada, el día que vence y el siguiente: ficha, Buscar, El Compa, novedad y tarjeta dicen lo mismo; nada se borra y vuelve solo.
//   2. Vencida: no entra una solicitud nueva por la puerta, ni se confirma ni se cambia de hora la que esperaba, ni entra una oferta; lo confirmado sigue y se avisa una vez a cada parte.
//   3. La renovación enviada a tiempo: 10 días más sin sello; repetirla no los alarga; el equipo decide y se acaban; tarde, no hay; con otro número, 10 desde hoy; la app no los escribe.
//   4. Otro estado sin su regla, el que cambió de categoría y la propiedad cuya subcategoría pide licencia.
// Uso: node pruebas/e2e/anuncio-licencia.cjs. Al revés: alrevesAnuncioLicencia.
require('../lib/entorno.cjs');
const ENT = require('../lib/entorno.cjs'), { execSync } = require('child_process');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto');
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v) => db.query(s, v), q1 = async (s, v) => (await db.query(s, v)).rows[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
const dueno = (s) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: s }).toString().trim(); // lo que hace el tiempo (mover fechas), no la app
let bien = 0, mal = 0; const ok = (c, m, d) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}${c || d === undefined ? '' : ` → ${JSON.stringify(d).slice(0, 400)}`}`); };
process.on('beforeExit', () => { console.error('✗ anuncio-licencia no terminó'); process.exit(1); });
let actor = null;
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };

(async () => {
  const U = []; for (const t of telefonosLibres('570555', 5)) U.push((await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Anu', $2, 'hzl', 'es', true) returning id::text`, [`+1${t}`, RUN])).id);
  const [due, c1, c2, c3, c4] = U;
  const HOY = (await q1(`select fecha_en_ciudad('hzl', now())::text d`)).d, dia = (n) => new Date(Date.parse(`${HOY}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const negocio = async (n, cat, subs) => { const id = `anu-${RUN}-${n}`;
    await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, operation, address, geo, filter_values, modules_on, category_attrs, owner_user_id)
      select $1, city_id, $2, $3::text[], $4, 'active', 'self', 'local', address, geo, '{}', array['svc','citas'], '{}'::jsonb, $5::uuid from businesses where id = 'barberia-el-primo'`, [id, cat, subs, `Anu ${n} ${RUN}`, due]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]);
    await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'owner', 'Anu', 'active')`, [id, due]);
    await q(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["08:00","20:00"]]'::jsonb from generate_series(0, 6) d`, [id]); return id; };
  const A = cargarApp('apps/web/lib/autos.ts', STUBS), AP = cargarApp('apps/web/lib/autos-publico.ts', STUBS), B = cargarApp('apps/web/lib/inventario-buscar.ts', STUBS), V = cargarApp('apps/web/lib/visitas-inm.ts', STUBS),
    L = cargarApp('apps/web/lib/licencias.ts', STUBS), X = cargarApp('apps/web/lib/compa/contexto-negocio.ts', STUBS);
  const N = await negocio('lote', 'NEG-DEALER', ['NEG-DEALER-01']);
  const CARRO = { vin: '', year: 1975, make: 'Zorzal', model: RUN, trim: '', body: 'carro', miles: 50000, hours: null, trans: 'auto', fuel: 'gas', drive: 'fwd', title: 'limpio', history: false, historySrc: '', inspeccion: false,
    warranty: 'como_esta', wMonths: null, wMiles: null, street: true, cdl: false, price: 900000, desc: { es: 'Uno', en: 'One' }, fotos: [] };
  const g = await D.tx((c) => A.guardarCarro(c, N, 'new', CARRO, due)); if (!g.ok) throw new Error(JSON.stringify(g));
  const it = g.id; await D.tx((c) => A.asegurarFila(c, N, due)); await q(`update dealer_settings set lot_total = 12 where business_id = $1`, [N]);
  const nov = (await q1(`select novedad_permitida($1::bigint) v`, [it])).v; ok(nov === false, 'la novedad de un carro sin licencia no sale');
  // Lo que ve la gente, por todas las puertas de lectura: [ficha, Buscar, novedad, en la base]
  const sale = async () => { const f = await AP.autosPublica(N), b = await B.buscarCarros('hzl', { desde: null, millas: null, max: null, marca: `zorzal ${RUN}` }, null);
    return [f.carros.length, b.filas.length, (await q1(`select novedad_permitida($1::bigint) v`, [it])).v ? 1 : 0].join('') + (f.lot > 0 ? '·lote' : ''); };
  const SI = '111·lote', NO = '000', est = async () => (await A.herramientaAutos(N)).anuncio.est, sello = async () => (await AP.autosPublica(N)).sellos.length;
  const tarjeta = async () => { await A.barrerAutos(); return (await q1(`select category_attrs->'tarjeta'->'eta'->>'es' t from businesses where id = $1`, [N])).t; };

  console.log('1 · La licencia y el anuncio');
  ok(await sale() === NO && await est() === 'falta' && !(await tarjeta()), 'sin licencia: no sale por ninguna puerta y el panel dice qué falta', [await sale(), await est()]);
  const lic = (await q1(`insert into licenses (business_id, city_id, kind, title, status, source, number) values ($1, 'hzl', 'pa_dealer', '{"es":"Dealer","en":"Dealer"}', 'review', 'panel', 'VD-1') returning id::text`, [N])).id;
  ok(await sale() === NO && await est() === 'revision', 'en revisión: tampoco', await est());
  const decide = (st, vence = null) => q(`update licenses set status = $2, expires_on = case when $2 = 'valid' then coalesce($3::date, expires_on) else expires_on end, checked_at = clock_timestamp(), verified_at = case when $2 = 'valid' then now() else verified_at end where id = $1::bigint`, [lic, st, vence]);
  const vence = (n) => decide('valid', dia(n)), fila = () => q1(`select status, gracia_hasta::text g from licenses where id = $1::bigint`, [lic]);
  await vence(0); ok(await sale() === SI && await est() === 'ok' && await sello() === 1 && /^1 carro en el lote/.test(await tarjeta()), 'verificada y en su último día: sale en todas, con su sello y su tarjeta', [await sale(), await est(), await tarjeta()]);
  const compa = async () => JSON.stringify(await X.contextoNegocio(N, 'es', ['menu'], null)).includes('Zorzal'); ok(await compa(), 'y El Compa lo ofrece');
  await vence(-1); ok(await sale() === NO && await est() === 'vencida' && await sello() === 0 && !(await tarjeta()), 'al día siguiente: en pausa en todas, sin sello', [await sale(), await est(), await tarjeta()]);
  { const f = await AP.autosPublica(N), h = AP.hoyAutos({ ...f, pro: true }, true, ''); ok(f.pausa && !AP.vende(f) && !/prueba de manejo/i.test(JSON.stringify(h)), 'la ficha no ofrece la prueba de manejo', h); }
  ok((await q1(`select v.status || i.status as s from vehicle_listings v join items i on i.id = v.item_id where i.id = $1::bigint and i.removed_at is null`, [it])).s === 'lotlive', 'y nada se borró ni cambió de estado');
  ok(!(await compa()), 'El Compa tampoco lo ofrece');
  await vence(200); ok(await sale() === SI && await est() === 'ok' && !(await AP.autosPublica(N)).pausa, 'renovada: vuelve sola');

  console.log('2 · Las solicitudes');
  const grupo = async (n, h) => (await q1(`insert into class_groups (business_id, city_id, label, starts_on, ends_on, dows, start_min, dur_min, seats_total, purpose) values ($1, 'hzl', '{"es":"Prueba","en":"Test"}', $2::date, $2::date, '{}', $3, 30, 5, 'prueba') returning id::text`, [N, dia(n), h])).id;
  const h1 = await grupo(3, 600), h2 = await grupo(3, 660), pide = (u, h = h1) => V.pedirVisita(u, N, { item: it, hora: h, que: 'prueba', visto: VC.vistoDe(copia), licencia: true, clave: crypto.randomUUID() }, 'local');
  const st = async (n) => (await q1(`select status s from operations where number = $1`, [n])).s, avisos = async (u, t) => (await q1(`select count(*)::int n from notifications where user_id = $1::uuid and tpl = $2`, [u, t])).n;
  const VC = cargarApp('apps/web/lib/visitas-inm-comun.ts', STUBS), { copia } = (await V.bookingVisita(N, it, c1)).item; // lo que enseñó la pantalla
  const r1 = await pide(c1), r2 = await pide(c2), r3 = await pide(c3); ok(r1.ok && r2.ok && r3.ok, 'con la licencia al día entran', [r1, r2, r3]);
  let r = await V.responderVisita(N, r1.numero, 'confirmar', due); ok(r.ok, 'y se confirman', r);
  r = await V.responderVisita(N, r3.numero, 'otra', due, h2); ok(r.ok, 'o se propone otra hora', r);
  await vence(-1);
  r = await pide(c4); ok(!r.ok && !(await V.bookingVisita(N, it, c4)), 'vencida: no entra una nueva, ni pidiéndola a mano', r);
  r = await V.responderVisita(N, r2.numero, 'confirmar', due); ok(!r.ok && /licencia/.test(r.msg.es) && /license/.test(r.msg.en) && await st(r2.numero) === 'pending', 'la que esperaba no se confirma, y dice por qué', r);
  r = await V.responderVisita(N, r2.numero, 'otra', due, h2); ok(!r.ok && /licencia/.test(r.msg.es), 'ni se le propone otra hora', r);
  r = await V.decidirOtraHora(c3, r3.numero, true); ok(!r.ok && /licencia/.test(r.msg.es) && await st(r3.numero) === 'change_proposed', 'ni se acepta la propuesta', r);
  await V.avisarSinLicencia(); await V.avisarSinLicencia();
  ok(await st(r1.numero) === 'confirmed' && await avisos(c1, 'vis_lic_vencida') === 1 && await avisos(due, 'biz_vis_lic') === 1, 'la confirmada sigue en pie y se avisa una vez a cada parte', [await st(r1.numero), await avisos(c1, 'vis_lic_vencida'), await avisos(due, 'biz_vis_lic')]);
  { const rx = await V.pedirVisita(c4, N, { item: it, hora: h2, licencia: true, clave: crypto.randomUUID() }, 'local').catch((e) => ({ ok: false, e: String(e) })); ok(!rx.ok, 'tampoco por otra hora'); }
  ok(await avisos(c2, 'vis_lic_vencida') === 0, 'a quien no tiene nada confirmado no se le escribe');
  r = await V.responderVisita(N, r2.numero, 'nopuede', due); ok(r.ok, 'decir que no, siempre se puede', r);
  { await vence(200); const r5 = await pide(c2, h2); await vence(-1); await q(`update operations set respond_by = now() - interval '1 minute' where number = $1`, [r5.numero]); await V.barrerVisitas({ numero: r5.numero });
    ok(r5.ok && await st(r5.numero) === 'expired' && await avisos(c2, 'vis_lic_fin') === 1 && await avisos(c2, 'vis_exp') === 0, 'la que vence dice por qué: no podía confirmar', [r5, await st(r5.numero), await avisos(c2, 'vis_lic_fin')]); }
  await vence(200); await V.avisarSinLicencia(); await V.avisarSinLicencia(); ok(await avisos(c1, 'vis_lic_renovada') === 1, 'al renovar, un aviso al cliente');
  r = await V.decidirOtraHora(c3, r3.numero, true); ok(r.ok && await st(r3.numero) === 'confirmed', 'y la que esperaba se puede aceptar', r);
  { const E = await negocio('efectivo', 'NEG-DEALER', ['NEG-DEALER-01']); await q(`insert into dealer_settings (business_id, city_id, kind_override) values ($1, 'hzl', 'cash')`, [E]);
    const s = (await q1(`insert into items (business_id, module, name, price_cents, sell, status, duration_min) values ($1, 'svc', '{"es":"Compramos tu carro","en":"We buy your car"}', 0, true, 'live', 30) returning id::text`, [E])).id;
    const antes = await V.bookingVisita(E, s, c1); await q(`insert into licenses (business_id, city_id, kind, title, status, source, number, expires_on, checked_at, verified_at) values ($1, 'hzl', 'pa_dealer', '{"es":"D","en":"D"}', 'valid', 'panel', 'VD-2', $2::date, now(), now())`, [E, dia(90)]);
    ok(!antes && (await V.bookingVisita(E, s, c1))?.item.que === 'oferta', 'quien compra carros recibe ofertas solo con su licencia'); }

  console.log('3 · La renovación enviada a tiempo');
  const renueva = (t = 'REN-2026-1') => q(`update licenses set renovada_at = clock_timestamp(), renovacion_num = $2, updated_at = now() where id = $1::bigint`, [lic, t]), en = async (n) => (await q1(`select anuncio_permitido($1, 'auto', (($2::date + time '12:00') at time zone 'America/New_York')) v`, [N, dia(n)])).v;
  await vence(5); await renueva(null); ok((await fila()).g === null, '«Ya la renové» sin el número de trámite no da ningún día', await fila());
  { const num = (await q1(`select number n from licenses where id = $1::bigint`, [lic])).n; await renueva(`#${num.toLowerCase()}`); ok((await fila()).g === null, 'el número de la misma licencia no sirve de trámite', await fila()); }
  { let mal = 0; for (const t of ['ab', 'sin numero', 'x'.repeat(41) + '1', '<b>1</b>']) await renueva(t).catch(() => { mal++; }); ok(mal === 4, 'la base no guarda un trámite que no lo parece', mal); }
  // La misma regla por la acción del panel.
  { const PN = cargarApp('apps/web/app/panel/acciones.ts', { ...STUBS, 'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, usuarioActual: async () => null, yo: async () => ({ id: due }) },
      'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: N, city_id: 'hzl', category_id: 'NEG-DEALER' }, yo: { id: due }, partes: ['all'], kind: 'owner' }) } });
    const t = async () => (await q1(`select renovacion_num t from licenses where id = $1::bigint`, [lic])).t, num = (await q1(`select number n from licenses where id = $1::bigint`, [lic])).n;
    await vence(200); await vence(5); let r7 = await PN.licenciaRenovada(N, lic); ok(r7.ok && (await fila()).g === null, 'el panel: sin trámite se manda y no da días', [r7, await fila()]);
    ok(!(await PN.licenciaRenovada(N, lic, 'sin numero')).ok && !(await PN.licenciaRenovada(N, lic, `# ${num}`)).ok && (await fila()).g === null, 'el panel: ni un texto sin número ni el de la misma licencia');
    r7 = await PN.licenciaRenovada(N, lic, ' REN-55 '); ok(r7.ok && await t() === 'REN-55' && (await fila()).g === dia(15), 'el panel: con el trámite, hasta 10 días después', [r7, await t(), await fila()]);
    ok((await L.licenciasDe(N)).every((x) => !('tramite' in x)) && (await L.licenciasPanel(N)).some((x) => x.tramite === 'REN-55') && (await L.licenciasTodas(N)).some((x) => x.tramite === 'REN-55'), 'el trámite lo ven su panel y el equipo, no la página pública');
    await vence(200); await vence(5); }
  await renueva(); ok((await fila()).g === dia(15), 'sale hasta 10 días después de vencer', await fila());
  ok(await en(5) && await en(15) && !(await en(16)), 'el día 10 todavía sale; el 11, no');
  await renueva(); await renueva(); ok((await fila()).g === dia(15), 'mandarla otra vez no alarga nada');
  await decide('valid'); ok((await fila()).g === null && await sale() === SI, 'el equipo verifica la de hoy sin fecha nueva: sale hasta su fecha y sin días de más', await fila());
  await q(`update licenses set recomprobar = true where id = $1::bigint`, [lic]); await renueva(); ok((await fila()).g === null, 'la que solo se vuelve a comprobar no tiene renovación'); await q(`update licenses set recomprobar = false where id = $1::bigint`, [lic]);
  await renueva(); ok((await fila()).g === dia(15), 'con el trámite, otra vez');
  await q(`update licenses set gracia_hasta = $2::date where id = $1::bigint`, [lic, dia(300)]); ok((await fila()).g === dia(15), 'la app no los puede escribir');
  // El tiempo pasa: la licencia venció ayer y la renovación ya estaba enviada.
  dueno(`alter table licenses disable trigger user; update licenses set expires_on = '${dia(-1)}', gracia_hasta = '${dia(9)}' where id = ${lic}; alter table licenses enable trigger user;`);
  ok(await sale() === SI && await est() === 'gracia' && await sello() === 0, 'vencida con la renovación a tiempo: sigue publicada y sin el sello', [await sale(), await est(), await sello()]);
  ok(!(await q1(`select permiso_vigente($1, 'dealer_autos') v`, [N])).v, 'y para todo lo demás, no vale');
  await L.barrerLicenciasFecha(); ok(await avisos(due, 'biz_licencia_gracia') === 1 && await avisos(due, 'biz_licencia_vencida') === 0, 'el aviso dice hasta cuándo sale, no que ya se quitó', [await avisos(due, 'biz_licencia_gracia'), await avisos(due, 'biz_licencia_vencida')]);
  await q(`update licenses set status = 'review' where id = $1::bigint`, [lic]); ok(await est() === 'gracia', 'tocarla otra vez ya vencida no la quita ni la alarga'); ok((await fila()).g === dia(9), 'el mismo día');
  { const m = await q1(`select count(*) filter (where permiso_para_anunciar(id, 'dealer_autos') is distinct from (permiso_vigente(id, 'dealer_autos') or id = $1))::int mal, count(*) filter (where permiso_vigente(id, 'dealer_autos'))::int si from businesses`, [N]); ok(m.mal === 0 && m.si > 5, 'en todos los negocios dice lo mismo que permiso_vigente (este, por los 10 días)', m); }
  await decide('not_found'); ok(await sale() === NO && (await fila()).g === null, 'el equipo dice que no: en pausa ese día', await fila());
  await vence(-1); await q(`update licenses set status = 'review', renovada_at = clock_timestamp(), renovacion_num = 'REN-2' where id = $1::bigint`, [lic]); ok((await fila()).g === null && await sale() === NO, 'enviada después de vencer: en pausa hasta verificarla', await fila());
  await vence(100); ok((await q1(`select renovacion_num t from licenses where id = $1::bigint`, [lic])).t === null, 'con la fecha nueva, el trámite usado se borra');
  await q(`update licenses set number = 'VD-9', expires_on = null, status = 'review' where id = $1::bigint`, [lic]); ok((await fila()).g === dia(10) && await sale() === SI && await sello() === 0, 'con un número nuevo: 10 días desde hoy, sin sello', await fila());
  await q(`update licenses set number = 'VD-10' where id = $1::bigint`, [lic]); ok((await fila()).g === dia(10), 'otro número más no suma días', await fila());
  await q(`update licenses set status = 'withdrawn' where id = $1::bigint`, [lic]);
  const l2 = (await q1(`insert into licenses (business_id, city_id, kind, title, status, source, number, gracia_hasta) values ($1, 'hzl', 'pa_dealer', '{"es":"D","en":"D"}', 'review', 'panel', 'VD-3', $2::date) returning id::text, gracia_hasta::text g`, [N, dia(50)]));
  ok(l2.g === null && await sale() === NO, 'quitarla y agregarla otra vez: empieza de cero', l2);
  await q(`update licenses set status = 'valid', expires_on = $2::date, checked_at = clock_timestamp(), verified_at = now() where id = $1::bigint`, [l2.id, dia(90)]); ok(await sale() === SI, 'verificada: vuelve');

  console.log('4 · Otros casos');
  ok(!(await q1(`select permiso_para_anunciar($1, 'clase_sin_regla') v`, [N])).v, 'lo que no tiene regla en ese estado no se cumple');
  dueno(`update licenses set state = 'TX' where id = ${l2.id}`); ok(await sale() === NO, 'una licencia de otro estado no sirve aquí'); dueno(`update licenses set state = null where id = ${l2.id}`);
  await q(`update licenses set status = 'expired', checked_at = clock_timestamp() where id = $1::bigint`, [l2.id]); await q(`update businesses set category_id = 'NEG-AUTO' where id = $1`, [N]);
  ok((await B.buscarCarros('hzl', { desde: null, millas: null, max: null, marca: `zorzal ${RUN}` }, null)).filas.length === 0, 'cambiar de categoría no los devuelve a Buscar');
  ok((await q1(`select anuncio_permitido('rentas-hazleton-latino', 'inm') v`)).v, 'una propiedad cuya subcategoría no pide licencia sale como siempre');
  { const sub = 'NEG-INMUEBLE-01', I = await negocio('casas', 'NEG-INMUEBLE', [sub]), P = async () => (await q1(`select anuncio_permitido($1, 'inm') v`, [I])).v;
    const vis = dueno(`begin; delete from subcategory_controls where subcategory_id in ('${sub}', 'NEG-INMUEBLE-22'); insert into license_rules (license_class, scope, kind) values ('corredor_inmuebles', 'PA', 'pa_corredor') on conflict do nothing; update categories set catalog_on = true where id = 'NEG-INMUEBLE'; insert into subcategory_controls (subcategory_id, control, license_need) values ('${sub}', 'permiso', 'corredor_inmuebles'), ('NEG-INMUEBLE-22', 'permiso', 'prestamista_hipotecario') on conflict (subcategory_id) do update set control = 'permiso', license_need = excluded.license_need;
      select 't viejo' where anuncio_permitido('${I}', 'inm'); update businesses set created_at = now() + interval '1 second' where id = '${I}'; select anuncio_permitido('${I}', 'inm'); insert into licenses (business_id, city_id, kind, title, status, source, number, expires_on, checked_at, verified_at) values ('${I}', 'hzl', 'pa_corredor', '{"es":"C","en":"C"}', 'valid', 'panel', 'RB-1', '${dia(1)}', now(), now()); select anuncio_permitido('${I}', 'inm'), anuncio_permitido('${I}', 'inm', now() + interval '3 days'); update businesses set subcategory_ids = array['${sub}', 'NEG-INMUEBLE-22'] where id = '${I}'; select anuncio_permitido('${I}', 'inm'); rollback;`).split('\n').filter((x) => /^[tf]/.test(x)).join(' ');
    ok(vis === 't viejo f t|f t' && await P(), 'donde la subcategoría la pide: quien ya estaba sigue; el nuevo, sin ella no, con ella sí, y al vencer deja de salir; la de hipoteca que le falte no las oculta', vis); }

  // Deja la base como estaba para las demás: ocultos y con su derivado del día (autos4ic cuenta los que faltan).
  await q(`update businesses set status = 'hidden' where id like $1`, [`anu-${RUN}-%`]); await q(`update dealer_settings set derived_on = $2::date where business_id like $1`, [`anu-${RUN}-%`, HOY]);
  console.log(`\nanuncio-licencia: ${bien} bien · ${mal} mal`);
  process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
