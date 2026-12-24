// 23 dic (Hogar H-3 · docs/diseno/plan/hogar-3.md) · Confianza, garantía y «No me siento seguro»: la base y el SERVIDOR real, en una transacción que se deshace.
//   1. Declarar nunca verifica: con todo declarado, ninguna clase sale «verificada», permiso_vigente sigue en no y el filtro lic no aparece. Lo verificado sale del equipo.
//   2. Lo vencido deja de declararse ese día (con la fecha de la ciudad); lo que retiró el equipo no se vuelve a declarar; un estado ajeno no cuenta; nada público lleva número.
//   3. La garantía: la de la subcategoría manda; la cita se queda con la de cuando se reservó, no se puede cambiar, y un fallo no impide guardar la cita; la visita de regreso no la estrena.
//   4. Los filtros de Hogar los pone la base: marcarlos a mano no los deja.
//   5. Seguridad: solo las dos partes, solo en su ventana; dos toques = un caso, con prioridad alta y SIN el negocio.
// Uso: node pruebas/e2e/hogar-confianza.cjs (con la base de pruebas/servir/base.sh)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargar } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0;
  const conSp = async (f) => { const s = `hq_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0], cod = async (t, p) => { try { await q(t, p); return 'pasó'; } catch (e) { return e.constraint || e.code; } };
  const DB = { db: () => ({ query: q }), tx: (f) => conSp(() => f(C)) };
  try {
    await C.query('begin');
    const comun = cargar('apps/web/lib/confianza-comun.ts'), K = cargar('apps/web/lib/confianza.ts', { './db': DB, './confianza-comun': comun });
    const NEG = 'plomeria-rodriguez', SUB = 'NEG-HOGAR-02', RRP = 'NEG-HOGAR-01';
    const [A, B, D] = (await q(`select id::text from users u where not exists (select 1 from business_members m where m.user_id = u.id) order by u.created_at, u.id limit 3`)).rows.map((x) => x.id);
    await q(`update businesses set subcategory_ids = array['${SUB}', '${RRP}'], filter_values = array['lic', 'seguro', 'garantia', 'res24'] where id = $1`, [NEG]);
    const fv = async () => (await v1(`select filter_values as f from businesses where id = $1`, [NEG])).f;
    const est = async (clase, sub = null) => (await K.confianzaDe([NEG], sub)).get(NEG)?.find((x) => x.clase === clase)?.estado;

    // 4 · A mano no se quedan.
    let f = await fv();
    ok(!['lic', 'seguro', 'garantia'].some((x) => f.includes(x)) && f.includes('res24'), 'lic, seguro y garantía puestos a mano salen; lo demás se queda');

    // 1 · Todo declarado.
    const clases = (await K.confianzaDe([NEG])).get(NEG);
    ok(clases.length >= 4 && clases.every((x) => x.estado === 'sin'), `sin declarar nada, las ${clases.length} clases dicen «sin»`);
    for (const x of clases) { const r = await K.declarar(DB.db(), NEG, A, { clase: x.clase, numero: 'SECRETO-77', monto: x.tipo === 'seguro' ? 100000000 : null, vence: null }); if ('no' in r) throw new Error(x.clase + r.no); }
    const pub = (await K.confianzaDe([NEG])).get(NEG);
    ok(pub.every((x) => x.estado === 'declarada'), 'con todo declarado, todas dicen «declarada» y ninguna «verificada»');
    ok(!/SECRETO|100000000/.test(JSON.stringify(pub)) && Object.keys(pub[0]).sort().join() === 'clase,estado,t,tipo', 'lo público no lleva número, monto ni fecha');
    ok(!(await v1(`select bool_or(permiso_vigente($1, k.key)) as p from trust_classes k`, [NEG])).p, 'ninguna declaración abre un permiso');
    f = await fv();
    ok(f.includes('seguro') && !f.includes('lic'), 'el filtro del seguro declarado aparece solo; el de licencia verificada no');
    ok((await K.declaran(DB.db(), [NEG, 'no-existe'], 'seguro_responsabilidad')).has(NEG), 'declaran() lo dice para varios negocios de una vez');
    // Lo verificado lo pone el equipo (licenses), con la regla de su estado.
    await q(`insert into licenses (business_id, kind, city_id, title, number, status, checked_at, expires_on) select id, 'pa_hic', city_id, '{}', 'PA123', 'valid', now(), current_date + 60 from businesses where id = $1`, [NEG]);
    ok(await est('registro_contratista') === 'verificada' && (await fv()).includes('lic'), 'con el registro comprobado por el equipo: «verificada» y su filtro');
    await q(`update licenses set status = 'expired' where business_id = $1 and kind = 'pa_hic'`, [NEG]).catch(() => q(`update licenses set status = 'review' where business_id = $1 and kind = 'pa_hic'`, [NEG]));
    ok(await est('registro_contratista') === 'declarada' && !(await fv()).includes('lic'), 'si deja de valer, vuelve a «declarada» y pierde el filtro');
    ok(await cod(`insert into trust_classes (key, tipo, name) values ('x_y', 'otro', '{"es":"a","en":"b"}')`) === 'trust_classes_tipo_check', 'una clase nueva solo de los tipos conocidos');

    // 2 · Fechas, retiro del equipo, estado y subcategoría.
    const hoy = (await v1(`select fecha_en_ciudad(city_id, now())::text as h from businesses where id = $1`, [NEG])).h;
    const S = 'seguro_responsabilidad';
    ok(!('no' in await K.declarar(DB.db(), NEG, A, { clase: S, vence: hoy })) && await est(S) === 'declarada', 'el último día todavía cuenta');
    await q(`update business_declarations set expires_on = $2::date - 1 where business_id = $1 and class = '${S}'`, [NEG, hoy]);
    ok(await est(S) === 'sin' && !(await fv()).includes('seguro'), 'al día siguiente dice «sin» y pierde el filtro');
    ok((await K.declarar(DB.db(), NEG, A, { clase: S, vence: '2020-01-01' })).no === 'fecha' && (await K.declarar(DB.db(), NEG, A, { clase: S, vence: '2027-02-30' })).no === 'fecha', 'una fecha pasada o imposible no entra');
    ok((await K.declarar(DB.db(), NEG, A, { clase: S, numero: '<b>' })).no === 'numero' && (await K.declarar(DB.db(), NEG, A, { clase: S, monto: -5 })).no === 'monto', 'ni un número raro ni un monto imposible');
    ok((await K.declarar(DB.db(), NEG, A, { clase: 'usdot' })).no === 'clase', 'ni una clase que no pide ninguna de sus subcategorías');
    await q(`update business_declarations set state = 'NJ' where business_id = $1 and class = 'licencia_plomeria'`, [NEG]);
    ok(await est('licencia_plomeria') === 'sin', 'lo declarado para otro estado no cuenta aquí');
    await q(`update business_declarations set status = 'removed', removed_by = $2, removed_reason = 'No es de este negocio' where business_id = $1 and class = '${S}'`, [NEG, B]);
    ok(await est(S) === 'sin' && (await K.declarar(DB.db(), NEG, A, { clase: S })).no === 'retirada' && !(await K.dejarDeDeclarar(DB.db(), NEG, S)), 'lo que retiró el equipo no se vuelve a declarar ni se puede quitar para empezar de cero');
    ok(await cod(`insert into business_declarations (business_id, city_id, class, state, declared_by) select id, city_id, '${S}', 'PA', $2 from businesses where id = $1`, [NEG, A]) === 'business_declarations_una', 'ni escribiéndolo directo en la base');

    // 3 · Garantía.
    const G = (sub, meses, cubre = ['mano_obra'], noCubre = []) => K.ponerGarantia(DB.db(), NEG, A, { sub, meses, cubre, noCubre });
    ok(await K.garantiaHoy(NEG, SUB) === null, 'sin escribirla, no hay garantía que mostrar (no es «sin garantía»)');
    ok((await G(null, 6, [])).no === 'garantia' && (await G(null, 7)).no === 'garantia' && (await G('NEG-HOGAR-47', 6)).no === 'sub', 'una garantía dice qué cubre, dura lo de la lista y es de una subcategoría suya');
    await G(null, 6, ['mano_obra', 'inventada'], ['mal_uso']); await G(SUB, 12, ['mano_obra', 'materiales']);
    ok((await K.garantiaHoy(NEG, SUB)).meses === 12 && (await K.garantiaHoy(NEG, RRP)).meses === 6 && (await K.garantiaHoy(NEG, RRP)).cubre.join() === 'mano_obra', 'la de la subcategoría manda; las demás usan la general; lo que no está en la lista no entra');
    ok((await fv()).includes('garantia'), 'el filtro de garantía aparece solo');
    const it = (await v1(`select i.id::text as id from items i where i.business_id = $1 and i.svc_kind is not null order by i.id limit 1`, [NEG])).id;
    await q(`update items set subcategory_id = '${SUB}' where id = $1::bigint`, [it]);
    let num = 990000;
    const cita = async (det, o = {}) => (await v1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, pay_mode, details, client_key, is_test) select 'C-' || $2, 'appointment', city_id, id, $3, $4, $5, $6, $7, 60, 'local', $8::jsonb, gen_random_uuid(), true from businesses where id = $1 returning id::text, number`,
      [NEG, ++num, o.user ?? A, o.mid ?? null, o.st ?? 'confirmed', o.det ?? null, o.at ?? new Date(Date.now() + 5 * 864e5), JSON.stringify({ rubro: 'hogar', svcId: it, ...det })]));
    const c1 = await cita({});
    await G(SUB, 0);
    ok((await K.garantiaDeCita(c1.id)).meses === 12 && (await K.garantiaHoy(NEG, SUB)).meses === 0, 'la cita se queda con sus 12 meses aunque el negocio pase a «sin garantía»');
    ok(await K.garantiaDeCita((await cita({})).id) === null, 'y la que se reserva después ya no la lleva');
    await G(SUB, 12);
    ok(await K.garantiaDeCita((await cita({ warr: 'H-1' })).id) === null, 'una visita de regreso sin cargo no estrena garantía');
    ok((await K.garantiaDeCita((await cita({ svcId: 'basura' })).id)).meses === 6, 'sin saber qué servicio es, vale la general');
    await q(`alter table operation_warranties add constraint hq_falla check (false) not valid`);
    const rota = await cita({});
    ok(rota.id && await K.garantiaDeCita(rota.id) === null, 'si copiar la garantía falla, la cita se guarda igual');
    await q(`alter table operation_warranties drop constraint hq_falla`);
    ok(await cod(`update operation_warranties set months = 1 where operation_id = $1`, [c1.id]) !== 'pasó' && await cod(`delete from operation_warranties where operation_id = $1`, [c1.id]) !== 'pasó', 'la garantía de una cita no se cambia ni se borra');
    ok((await v1(`select count(*)::int as n from work_warranties where business_id = $1 and status = 'withdrawn'`, [NEG])).n >= 2, 'las anteriores quedan guardadas, retiradas');

    // 5 · Seguridad.
    let abiertos = 0; const vistos = new Map(), pedidos = [];
    const soporte = { abrirCaso: async (y, x, o) => { pedidos.push({ y, x, o }); if (vistos.has(x.clave)) return { ok: true, numero: vistos.get(x.clave) }; abiertos++; const num2 = `TK-99${1000 + abiertos}`;
      await q(`insert into support_cases (number, user_id, city_id, topic, priority, sla_due_at, client_key) values ($1, $2, 'hzl', $3, $4, now() + interval '1 hour', $5)`, [num2, y.userId, x.tema, o.prioridad, x.clave]); vistos.set(x.clave, num2); return { ok: true, numero: num2 }; } };
    const Z = cargar('apps/web/lib/seguridad-cita.ts', { 'next/server': { after: () => {} }, './db': DB, './soporte': soporte, './confianza-comun': comun });
    const mid = (await v1(`insert into business_members (business_id, user_id, display_name, kind, status) values ($1, $2, 'Prueba', 'staff', 'active') returning id`, [NEG, B])).id;
    const lejos = await cita({}, { mid }), viva = await cita({}, { mid, det: 'road', at: new Date() });
    ok(!(await Z.seguridadDe(A, lejos.number)).puede && !(await Z.reportarSeguridad(A, lejos.number)).ok && !abiertos, 'cinco días antes no sale ni se puede mandar');
    ok((await Z.seguridadDe(A, viva.number)).puede && (await Z.seguridadDe(B, viva.number)).puede && !(await Z.seguridadDe(D, viva.number)).puede && !(await Z.reportarSeguridad(D, viva.number)).ok, 'en camino, la ven quien pidió y quien atiende; nadie más');
    const r1 = await Z.reportarSeguridad(A, viva.number), r2 = await Z.reportarSeguridad(A, viva.number);
    ok(r1.ok && r2.caso === r1.caso && abiertos === 1, 'dos toques, un solo caso');
    ok(pedidos[0].y.negocio === null && pedidos[0].o.prioridad === 'alta' && pedidos[0].x.tema === 'seguridad', 'el caso va con prioridad alta y sin el negocio');
    ok((await Z.seguridadDe(B, viva.number)).caso === null, 'a quien atiende no se le dice que la otra persona lo tocó');
    const r3 = await Z.reportarSeguridad(B, viva.number);
    ok(r3.ok && r3.caso !== r1.caso, 'quien atiende tiene su propio caso');
    await q(`update operations set status = 'done', done_at = now() - interval '23 hours' where id = $1::bigint`, [lejos.id]);
    ok((await Z.seguridadDe(A, lejos.number)).puede, '23 horas después de terminar todavía se puede');
    await q(`update operations set done_at = now() - interval '25 hours' where id = $1::bigint`, [lejos.id]);
    ok(!(await Z.seguridadDe(A, lejos.number)).puede, 'a las 25 horas, ya no');
    console.log('HOGAR-CONFIANZA: TODO VERDE');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
