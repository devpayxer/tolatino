// 24 dic (permisos) · La inspección del estado y la de emisiones (NEG-AUTO-36) solo se venden con la etiqueta de inspector verificada. Por el servidor de verdad y hasta la base.
//   A · Sin etiqueta: no sale en la ficha ni en Buscar, no se reserva por el servidor, y el panel dice por qué. Lo que se llama parecido («Inspección antes de comprar») sigue igual.
//   B · La declara: pasa a la cola del equipo. La verifican: sale sola. Se la quitan: se oculta sola y la cita que ya estaba sigue.
//   C · La regla es por estado: donde no hay programa no se pide; en un estado sin comprobar, sí. Cambiar de estado no se lleva la etiqueta.
//   D · Las filas que cumplen el permiso las pone solo la base, a partir de la etiqueta: la app no las puede escribir.
// Precondiciones: la base sembrada y DATABASE_URL; no necesita la app servida. Uso: node pruebas/e2e/inspeccion-estado.cjs
const citas = require('../lib/citas-de-verdad.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 420)}`); } };
const parte = (t) => console.log(`\n${t}`);
(async () => {
  const T = await citas({ prefijo: 'insp' }), KS = 'prueba-ks', NJ = 'prueba-nj', reglas = [];
  try {
    const VI = T.L('visitas'), OP = T.L('oficios-publico'), PN = T.L('permisos-negocio'), BU = T.L('buscar'), BP = T.L('buscar-platos');
    for (const [id, st] of [[KS, 'KS'], [NJ, 'NJ']]) await T.q(`insert into cities select (jsonb_populate_record(c, jsonb_build_object('id', $1::text, 'name', 'Prueba ' || $2::text, 'state', $2::text, 'status', 'on', 'zips', '{}'::text[]))).* from cities c where c.id = 'hzl' on conflict (id) do update set status = 'on'`, [id, st]);
    const taller = await T.negocio('NEG-AUTO', { auto: true, dep: 0 }, 2), veh = await T.vehiculo(T.ana), nom = `Inspección estatal ${T.RUN}`;
    await T.q(`update businesses set subcategory_ids = '{NEG-AUTO-36}' where id = $1`, [taller]);
    const insp = await T.servicio(taller, nom, 4500, { k: 'insp', dur: 30, a: { w: 'espera' } }), antes = await T.servicio(taller, `Inspección antes de comprar ${T.RUN}`, 9000, { k: 'fijo', a: { w: 'espera' } }), luces = await T.servicio(taller, `Cambio de luces ${T.RUN}`, 2000, { a: { w: 'espera' } });
    const emis = await T.servicio(taller, 'Prueba de emisiones', 4000, { dur: 20, a: { w: 'espera' } });
    const punto = { ciudad: 'hzl', lat: 40.96, lng: -75.97, rad: 25 };
    const enFicha = async (id) => !!(await OP.oficiosPublico(taller, null))?.servicios?.some((s) => String(s.id) === id) || JSON.stringify((await OP.oficiosPublico(taller, null)) ?? {}).includes(`"id":"${id}"`);
    const enBuscar = async (t) => (await BP.platos(await BU.entender(t), { punto })).items.some((x) => x.biz === taller && x.name.es === t);
    let k = 0; const turno = () => { k++; return { i: 1 + Math.floor(k / 6), m: 480 + 90 * (k % 6) }; };
    const pedir = (svc, cents, x = {}) => VI.enviarVisita(T.ana, taller, { svc, opts: {}, adds: [], z: null, w: 'espera', ...turno(), clave: T.uuid(), sms: false, veh, visto: { total: cents, dep: 0 }, ...x }, 'pruebas').catch((e) => ({ ok: false, msg: { es: `tiró: ${e.message}`, en: '' } }));
    const permiso = async (b = taller) => (await PN.permisosDe(b)).permisos.find((p) => p.clase === 'inspeccion_estado') ?? null;
    const etiqueta = (si) => T.q(`update businesses set filter_values = case when $2 then array_append(array_remove(filter_values, 'inspector'), 'inspector') else array_remove(filter_values, 'inspector') end where id = $1`, [taller, si]);
    const declara = (si) => T.q(`update businesses set category_attrs = jsonb_set(coalesce(category_attrs, '{}'), '{declarado}', jsonb_build_object('inspector_pa', $2::boolean)) where id = $1`, [taller, si]);
    const cola = async () => (await T.q(`select q.status from queue_items q join licenses l on l.id::text = q.subject_id and q.subject_kind = 'license' where l.business_id = $1 and l.kind = 'inspector_estatal' order by q.id`, [taller])).rows.map((x) => x.status);
    const ciudad = (c) => T.q(`update businesses set city_id = $2 where id = $1`, [taller, c]);
    const venta = async (id) => await T.v1(`select sell, status, removed_at is null as viva from items where id = $1::bigint`, [id]);

    parte('A · Sin la etiqueta verificada');
    ok(!(await enFicha(insp)) && !(await enFicha(emis)), 'la inspección estatal y la de emisiones no salen en la ficha');
    ok(!(await enBuscar(nom)), 'ni en Buscar');
    const r1 = await pedir(insp, 4500), r1b = await pedir(emis, 4000); ok(!r1.ok && !!r1.msg.es && !!r1.msg.en && !r1b.ok, 'ni se reserva por el servidor, saltándose la pantalla', { r1, r1b });
    ok(await enFicha(antes) && await enFicha(luces) && (await pedir(antes, 9000)).ok, '«Inspección antes de comprar» y los demás servicios siguen a la venta');
    const v = await venta(insp); ok(v.sell && v.status === 'live' && v.viva, 'el servicio no se borra ni se apaga: solo no sale', v);
    const p1 = await permiso(); ok(p1?.estado === 'falta' && p1.ocultos === 2 && p1.para.length === 2, 'el panel dice qué falta y cuántos servicios no salen', p1);

    parte('B · La declara, la verifican y se la quitan');
    await declara(true); const p2 = await permiso(); ok(p2?.estado === 'revision' && !(await enFicha(insp)), 'declarada: en revisión, y todavía no sale', p2);
    ok(JSON.stringify(await cola()) === '["open"]', 'y sale una vez en la cola del equipo', await cola());
    await declara(true); await T.q(`update businesses set updated_at = now() where id = $1`, [taller]); ok((await cola()).length === 1, 'guardar otra vez no la repite', await cola());
    await etiqueta(true); const p3 = await permiso(); ok(p3?.estado === 'verificada' && await enFicha(insp) && await enFicha(emis) && await enBuscar(nom), 'verificada: sale sola en la ficha y en Buscar', p3);
    ok(!(await cola()).includes('open'), 'y la cola queda resuelta', await cola());
    const r2 = await pedir(insp, 4500); ok(r2.ok, 'y se reserva', r2);
    await etiqueta(false); ok(!(await enFicha(insp)) && !(await pedir(insp, 4500)).ok, 'se la quitan: se oculta sola y no se reserva');
    const c = r2.ok ? await T.cita(r2.numero) : null; ok(c?.status === 'confirmed' && c.total === 4500 && (await T.lineas(r2.numero)).length === 1, 'la cita que ya estaba sigue igual', c);
    await etiqueta(true); await declara(false); ok(!(await enFicha(insp)), 'si el taller deja de declararla, tampoco sale'); await declara(true); ok(await enFicha(insp), 'y vuelve al declararla otra vez, con la etiqueta puesta');

    parte('C · Por estado');
    await ciudad(NJ); const p4 = await permiso(); ok(p4?.estado === 'revision' && !(await enFicha(insp)), 'la etiqueta es del estado donde se comprobó: al pasar a otro, se pide otra vez', p4);
    await etiqueta(true); ok(await enFicha(insp), 'verificada en el nuevo estado, sale');
    await etiqueta(false); await declara(false); await ciudad(KS); const p5 = await permiso(); ok(p5?.estado === 'verificada' && p5.sinPrograma === true && await enFicha(insp), 'en un estado sin programa no se pide: sale sin etiqueta', p5);
    ok(!(await cola()).includes('open'), 'y no le deja nada pendiente al equipo');
    await T.q(`update license_rules set status = 'off' where license_class = 'inspeccion_estado' and scope = 'KS'`); reglas.push('KS');
    ok(!(await enFicha(insp)), 'si el equipo apaga esa regla, se vuelve a pedir'); await T.q(`update license_rules set status = 'on' where license_class = 'inspeccion_estado' and scope = 'KS'`); ok(await enFicha(insp), 'y al encenderla, sale otra vez');
    await ciudad('hzl'); const p6 = await permiso(); ok(p6?.estado === 'falta' && !(await enFicha(insp)), 'de vuelta en Pensilvania, la pide', p6);

    parte('D · Solo la base pone la fila');
    const cl = await T.DB.db().connect(), intento = async (s) => { await cl.query('begin'); try { await cl.query('set local role tolatino_app'); await cl.query(s, [taller]); return true; } catch (e) { return e.message; } finally { await cl.query('rollback'); } };
    try {
      const x = await intento(`insert into licenses (business_id, city_id, kind, title, status, source) select id, city_id, 'inspector_estatal', '{"es":"x","en":"x"}', 'valid', 'panel' from businesses where id = $1`); ok(x !== true, 'la app no puede escribir la fila que cumple el permiso', x);
      const y = await intento(`update licenses set status = 'valid' where business_id = $1 and kind = 'inspector_estatal'`); ok(y !== true, 'ni darla por buena', y);
    } finally { cl.release(); }
    const mal = await T.q(`insert into license_rules (license_class, scope, kind) values ('inspeccion_estado', 'US', 'inspeccion_sin_programa')`).then(() => true, (e) => e.message); ok(mal !== true, '«sin programa» no puede valer para todo el país', mal);
    if (mal === true) await T.q(`delete from license_rules where license_class = 'inspeccion_estado' and scope = 'US' and kind = 'inspeccion_sin_programa'`);
    const demo = await T.v1(`select count(*) filter (where 'inspector' = any (b.filter_values))::int as con, count(*) filter (where not 'inspector' = any (b.filter_values))::int as sin from businesses b where b.id not like 'insp-%' and b.category_id = 'NEG-AUTO' and b.status = 'active' and exists (select 1 from items i where i.business_id = b.id and i.svc_kind = 'insp' and i.removed_at is null and i.sell)`);
    ok(demo.con >= 1 && demo.sin >= 1, 'la semilla trae talleres con la etiqueta y sin ella', demo);
  } catch (e) { fallas++; console.log('  ✗ la prueba tiró:', e.stack); } finally {
    for (const s of reglas) await T.q(`update license_rules set status = 'on' where license_class = 'inspeccion_estado' and scope = $1`, [s]).catch(() => undefined);
    // Las ciudades no se borran (su historia es de solo inserción): son siempre las mismas dos y se quedan apagadas.
    await T.q(`update businesses set city_id = 'hzl' where city_id = any ($1)`, [[KS, NJ]]).catch(() => undefined);
    await T.q(`update cities set status = 'off' where id = any ($1)`, [[KS, NJ]]).catch((e) => console.log('  (ciudades)', e.message));
    await T.cerrar();
  }
  console.log(`\n${checks} comprobaciones, ${fallas} fallas`); process.exit(fallas ? 1 : 0);
})();
