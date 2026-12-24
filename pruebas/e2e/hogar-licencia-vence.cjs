// 24 dic (Hogar H-3) · La licencia que vence con visitas ya confirmadas: el barrido REAL del servidor y la base, en una transacción que se deshace.
//   1. Con la licencia al día no toca nada. Al vencer, marca solo la visita confirmada, futura y sin empezar de un servicio que la pide; avisa una vez.
//   2. No toca: la que ya empezó, la pasada, la pendiente, la de otro servicio, la de otro negocio, ni cuando nunca hubo licencia (una regla nueva).
//   3. Al renovar, quita la marca y avisa que sigue igual; a la que ya se canceló no le cambia nada. Si vuelve a vencer, vuelve a marcar y avisar.
//   4. Un aviso que no quedó se reintenta; marcar no cambia el estado ni el dinero de la cita.
// Uso: node pruebas/e2e/hogar-licencia-vence.cjs (con la base de pruebas/servir/base.sh)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
let bien = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); bien++; console.log('  ✓', m); };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  const q = (t, p) => C.query(t, p), v1 = async (t, p) => (await q(t, p)).rows[0];
  const DB = { db: () => ({ query: q }), tx: (f) => f(C) }, avisos = []; let caido = false, repetidos = 0;
  const avisar = async (uid, tpl, v, o) => { if (caido) return false; if (!(await q(`insert into notif_once (key) values ($1) on conflict do nothing`, [`${o.unaVez}:${uid}`])).rowCount) { repetidos++; return true; } avisos.push({ uid, tpl, v, o }); return true; };
  try {
    await q('begin');
    const M = cargarApp('apps/web/lib/cita-licencia.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': require('../lib/acceso-doble.cjs')(DB), 'apps/web/lib/avisos.ts': { avisar } });
    const NEG = 'plomeria-rodriguez', SUB = 'NEG-HOGAR-02', OTRA = 'NEG-HOGAR-01';
    const [A] = (await q(`select id::text from users u where not exists (select 1 from business_members m where m.user_id = u.id) order by u.created_at, u.id limit 1`)).rows.map((x) => x.id);
    // La subcategoría pide un permiso con regla en el estado del negocio; el servicio se publicó después (lo publicado antes del control está exento: 0570).
    await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
    await q(`insert into subcategory_controls (subcategory_id, control, license_need) values ($1, 'permiso', 'registro_contratista') on conflict (subcategory_id) do update set control = 'permiso', license_need = 'registro_contratista'`, [SUB]);
    await q(`update businesses set subcategory_ids = array[$2, $3] where id = $1`, [NEG, SUB, OTRA]);
    const its = (await q(`select i.id::text from items i where i.business_id = $1 and i.svc_kind is not null and i.subcategory_id is null and i.template_id is null order by i.id limit 2`, [NEG])).rows.map((x) => x.id);
    await q(`update items set subcategory_id = $2, created_at = now() + interval '1 second' where id = $1::bigint`, [its[0], SUB]); await q(`update items set subcategory_id = $2 where id = $1::bigint`, [its[1], OTRA]);
    let num = 991000; const D = 864e5;
    const cita = async (o = {}) => (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, pay_mode, deposit_cents, total_cents, details, client_key, is_test)
      select 'C-' || $2, 'appointment', city_id, id, $3, $4, $5, $6, 60, 'local', 4000, 18500, $7::jsonb, gen_random_uuid(), true from businesses where id = $1 returning id::text`,
      [o.neg ?? NEG, ++num, A, o.st ?? 'confirmed', o.det ?? null, new Date(Date.now() + (o.en ?? 5 * D)), JSON.stringify({ rubro: 'hogar', svcId: o.item ?? its[0], svc: { es: 'Destape de drenaje', en: 'Drain cleaning' } })])).id;
    const de = (id) => v1(`select details->>'lic_vencida' as venc, details->>'lic_renovada' as renov, status, status_detail, deposit_cents::int as dep, total_cents::int as total from operations where id = $1::bigint`, [id]);
    const c1 = await cita(), camino = await cita({ det: 'road', en: 36e5 }), dentro = await cita({ det: 'in', en: 6e5 }), pasada = await cita({ en: -D }), pend = await cita({ st: 'pending' }), otra = await cita({ item: its[1] }), cancel = await cita();
    const mias = [c1, camino, dentro, pasada, pend, otra, cancel];
    const corre = async () => { avisos.length = 0; await M.barrerCitasLicencia(); const s = new Set(mias); return avisos.filter((a) => s.has(a.o.ref[1])); };
    const marcadas = async () => (await q(`select o.id::text from operations o where o.id = any($1::bigint[]) and o.details ? 'lic_vencida' order by o.id`, [mias])).rows.map((x) => x.id).join();

    let a = await corre();
    ok(!(await marcadas()) && !a.length, 'sin haber tenido nunca la licencia no se marca nada: eso no es «venció»');
    const lic = (await v1(`insert into licenses (business_id, kind, title, number, status, city_id, verified_at, checked_at, expires_on) select id, 'pa_hic', '{"es":"Registro","en":"Registration"}', 'X-1', 'valid', city_id, now(), now() - interval '1 hour', fecha_en_ciudad(city_id, now()) from businesses where id = $1 returning id::text`, [NEG])).id;
    a = await corre();
    ok(!(await marcadas()) && !a.length, 'el último día de la licencia todavía vale');
    const equipo = (dias) => q(`update licenses set status = 'valid', expires_on = fecha_en_ciudad(city_id, now()) + $2::int, checked_at = clock_timestamp() where id = $1::bigint`, [lic, dias]);
    await equipo(-1);
    caido = true; await M.barrerCitasLicencia().catch(() => undefined); caido = false;
    ok(await marcadas() === [c1, camino, cancel].join(), 'al vencer marca la confirmada y la que va en camino; no la empezada, la pasada, la pendiente ni la de otro servicio');
    const x1 = await de(c1);
    ok(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x1.venc) && x1.status === 'confirmed' && x1.dep === 4000 && x1.total === 18500, 'la marca es la hora; la cita sigue confirmada y su dinero igual');
    a = await corre();
    ok(a.length === 3 && a.every((y) => y.tpl === 'cita_lic_vencida' && y.uid === A && /^\/cita\/C-/.test(y.o.href)) && a[0].v.svc.en === 'Drain cleaning' && a[0].v.dia.es !== a[0].v.dia.en, 'el aviso que no quedó sale en la siguiente vuelta, ES/EN, al cliente y con su cita');
    repetidos = 0; ok(!(await corre()).length && !repetidos && (await de(c1)).venc === x1.venc, 'otra vuelta no avisa ni cambia la marca');
    const T = (await q(`select title, body from notif_templates where key in ('cita_lic_vencida', 'cita_lic_renovada')`)).rows;
    ok(T.length === 2 && T.every((t) => [t.title, t.body].every((z) => ['es', 'en'].every((l) => (z[l].match(/\{(\w+)\}/g) ?? []).every((k) => ['{negocio}', '{svc}', '{dia}'].includes(k))))), 'las dos plantillas usan solo lo que el barrido les da');

    await q(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user' where id = $1::bigint`, [cancel]);
    await q(`update licenses set number = 'X-2', status = 'review' where id = $1::bigint`, [lic]);
    a = await corre();
    ok(!a.length && await marcadas() === [c1, camino, cancel].join(), 'con la renovación en revisión no cambia nada ni se dice que ya renovó');
    await equipo(365);
    a = await corre();
    ok(await marcadas() === cancel && a.length === 2 && a.every((y) => y.tpl === 'cita_lic_renovada') && !!(await de(c1)).renov, 'al renovar se quita la marca y se avisa que sigue igual; la cancelada no cambia');
    ok(!(await corre()).length, 'y no se repite');
    await q(`select pg_sleep(1.1)`); await equipo(-1);
    a = await corre();
    ok(a.length === 2 && !(await de(c1)).renov && !!(await de(c1)).venc, 'si vuelve a vencer, se marca y se avisa otra vez');
    await q(`update licenses set status = 'withdrawn' where id = $1::bigint`, [lic]);
    ok(!(await corre()).length && !!(await de(c1)).venc, 'si el negocio la quita, la marca sigue: cancelar sin costo no se pierde');
    // Dejó de valer sin que pasara su fecha: la retira el equipo, ya no aparece, o lleva días en revisión.
    const limpias = () => q(`update operations set details = details - 'lic_vencida' - 'lic_renovada' where id = any($1::bigint[])`, [mias]);
    for (const st of ['revoked', 'not_found', 'withdrawn']) { await equipo(200); await limpias(); await q(`update licenses set status = $2 where id = $1::bigint`, [lic, st]); await corre(); ok(!!(await de(c1)).venc, `una licencia comprobada que pasa a «${st}» también marca la cita`); }
    // Junta (1260) · Verificada sin fecha: en su plazo la cita sigue como estaba; pasado el plazo dejó de valer y se marca.
    for (const [dias, marca] of [[3, false], [-1, true]]) { await equipo(200); await limpias(); await q(`update licenses set expires_on = null, sin_fecha_hasta = fecha_en_ciudad(city_id, now()) + $2::int, checked_at = clock_timestamp() where id = $1::bigint`, [lic, dias]);
      const f = await v1(`select expires_on is null and sin_fecha_hasta = fecha_en_ciudad(city_id, now()) + $2::int as x from licenses where id = $1::bigint`, [lic, dias]); await corre(); ok(f.x && !!(await de(c1)).venc === marca, `sin fecha y ${marca ? 'pasado su plazo: marca la cita' : 'en su plazo: no la marca'}`); }
    await limpias(); await q(`update licenses set status = 'review', expires_on = null, updated_at = now() where id = $1::bigint`, [lic]);
    await corre(); ok(!(await de(c1)).venc, 'recién mandada a revisión, todavía no');
    await q(`update licenses set updated_at = now() - interval '4 days' where id = $1::bigint`, [lic]);
    await corre(); ok(!!(await de(c1)).venc, 'a los 4 días en revisión, sí: mandar la renovación la víspera no deja al cliente sin saberlo');
    console.log(`HOGAR-LICENCIA-VENCE: TODO VERDE (${bien})`);
  } finally { await C.query('rollback'); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
