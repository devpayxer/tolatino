// 24 dic (permisos) · La inspección del estado y la de emisiones (NEG-AUTO-36) solo se venden con la etiqueta de inspector verificada. Por el servidor de verdad y hasta la base.
//   A · Sin etiqueta: no sale en la ficha ni en Buscar, no se reserva por el servidor, y el panel dice por qué. Lo que se llama parecido («Inspección antes de comprar») sigue igual.
//   B · La declara: pasa a la cola del equipo. La verifican: sale sola. Se la quitan: se oculta sola y la cita que ya estaba sigue.
//   C · La regla es por estado: donde no hay programa no se pide; en un estado sin comprobar, sí. Cambiar de estado no se lleva la etiqueta.
//   E · «No aparece» y la declara otra vez: vuelve a la cola, por las acciones de verdad (panel y Colas). El que la ofrece sin declararla también le llega al equipo.
//   F · Qué cuenta como inspección: el tipo, el nombre (solo o junto a otra cosa) y las opciones; lo que se llama parecido, no. Lo que ya estaba pasa a ser un servicio aparte.
//   G · El público no lee «el estado no tiene programa» como licencia, y el panel dice cuándo todavía no se comprobó su estado.
//   D · Las filas que cumplen el permiso las pone solo la base, a partir de la etiqueta: la app no las puede escribir.
// Precondiciones: la base sembrada y DATABASE_URL; no necesita la app servida. Uso: node pruebas/e2e/inspeccion-estado.cjs
const fs = require('fs'), path = require('path');
const citas = require('../lib/citas-de-verdad.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs'), { RAIZ } = require('../lib/entorno.cjs');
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
    await etiqueta(true); await declara(false); ok(!(await enFicha(insp)), 'si el taller deja de declararla, tampoco sale'); const e1 = await T.v1(`select 'inspector' = any (coalesce(filter_values, '{}')) as si from businesses where id = $1`, [taller]); ok(!e1.si, 'y la etiqueta se va con ella');
    await declara(true); const p2b = await permiso(); ok(p2b?.estado === 'revision' && !(await enFicha(insp)) && (await cola()).includes('open'), 'al declararla otra vez no se da por buena sola: la comprueba el equipo', p2b); await etiqueta(true); ok(await enFicha(insp), 'verificada otra vez, sale');
    // Un taller que la ofrece solo por sus servicios (sin la especialidad de inspección): al quitarlos deja de ofrecerla. Con la especialidad, sigue ofreciéndola y no se retira nada.
    await T.q(`update businesses set subcategory_ids = '{NEG-AUTO-01}' where id = $1`, [taller]);
    await T.q(`update items set removed_at = now() where business_id = $1 and template_id in (select id from service_templates where license_need = 'inspeccion_estado')`, [taller]); await T.q(`update items set removed_at = null where id = any($1::bigint[])`, [[insp, emis]]); ok(!(await enFicha(insp)) && (await permiso())?.estado === 'revision', 'quitar los servicios de inspección y volver a ponerlos tampoco la da por buena'); await T.q(`update businesses set subcategory_ids = '{NEG-AUTO-36}' where id = $1`, [taller]); await etiqueta(true);

    parte('C · Por estado');
    await ciudad(NJ); const p4 = await permiso(); ok(p4?.estado === 'revision' && !(await enFicha(insp)), 'la etiqueta es del estado donde se comprobó: al pasar a otro, se pide otra vez', p4);
    await etiqueta(true); ok(await enFicha(insp), 'verificada en el nuevo estado, sale');
    await etiqueta(false); await declara(false); await ciudad(KS); const p5 = await permiso(); ok(p5?.estado === 'verificada' && p5.sinPrograma === true && await enFicha(insp), 'en un estado sin programa no se pide: sale sin etiqueta', p5);
    ok(!(await cola()).includes('open'), 'y no le deja nada pendiente al equipo');
    await T.q(`update license_rules set status = 'off' where license_class = 'inspeccion_estado' and scope = 'KS'`); reglas.push('KS');
    ok(!(await enFicha(insp)), 'si el equipo apaga esa regla, se vuelve a pedir'); await T.q(`update license_rules set status = 'on' where license_class = 'inspeccion_estado' and scope = 'KS'`); ok(await enFicha(insp), 'y al encenderla, sale otra vez');
    await ciudad('hzl'); const p6 = await permiso(); ok(p6?.estado === 'falta' && !(await enFicha(insp)), 'de vuelta en Pensilvania, la pide', p6);
    // 25 dic · El estado es el de su dirección comprobada (businesses.state), no el de la ciudad en que figura.
    // Desde la 0788 la base no deja que su ciudad y su dirección queden en estados distintos; un negocio de antes sí puede estarlo: así se arma aquí, con esa sola regla apartada dentro de la transacción.
    const deAntes = (que) => T.q(`begin; alter table businesses disable trigger businesses_mismo_estado; update businesses set ${que} where id = '${taller}'; alter table businesses enable trigger businesses_mismo_estado; commit`);
    const estado = (s) => (s ? deAntes(`state = '${s}'`) : T.q(`update businesses set state = null where id = $1`, [taller]));
    await estado('KS'); const pk = await permiso(); ok(pk?.estado === 'verificada' && pk.sinPrograma === true && await enFicha(insp), 'su dirección está en un estado sin programa: sale sin etiqueta aunque su ciudad la pida', pk);
    await estado(null); await ciudad(KS); await estado('PA'); const pp = await permiso(); ok(pp?.estado === 'falta' && !(await enFicha(insp)), 'y al revés: su ciudad no la pide y su dirección sí', pp);
    await estado(null); await ciudad('hzl'); await declara(true); await etiqueta(true); const antesEst = await enFicha(insp); await estado('NJ'); const pn = await permiso(); ok(antesEst && pn?.estado === 'revision' && !(await enFicha(insp)), 'verificada, su dirección pasa a otro estado: se pide otra vez', pn);
    await etiqueta(true); ok(await enFicha(insp), 'verificada en ese estado, sale'); await etiqueta(false); await declara(false); await estado(null); ok((await permiso())?.estado === 'falta' && !(await enFicha(insp)), 'y de vuelta, la pide');

    parte('E · «No aparece», y la declara otra vez');
    const jefa = await T.persona('Eva'), staff = { id: jefa, nombre: 'Eva Equipo', rol: 'super', cities: [], colas: ['lic'], puede: () => true, puedeEn: () => true, ve: () => true, ciudadOk: () => true };
    const comun = { 'apps/web/lib/db.ts': T.DB, 'next/cache': { revalidatePath() {} }, 'next/headers': { cookies: async () => ({ get: () => undefined }), headers: async () => new Map([['host', 'pruebas.local']]) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } };
    const PA = cargarApp('apps/web/app/panel/acciones-oficios.ts', { ...comun, 'apps/web/lib/panel.ts': { accesoPanel: async (id) => ({ negocio: { id, city_id: 'hzl' }, yo: { id: T.duena }, partes: ['all'] }) }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: T.duena }) } });
    const AD = cargarApp('apps/web/app/admin/acciones-colas.ts', { ...comun, 'apps/web/lib/admin.ts': new Proxy(T.L('admin'), { get: (o, p) => (p === 'staff' ? async () => staff : o[p]) }) });
    const COLAS = T.L('admin-colas'), abierto = async (kind) => (await T.v1(`select q.id::text from queue_items q left join licenses l on q.subject_kind = 'license' and l.id::text = q.subject_id where q.queue = 'lic' and q.status = 'open' and q.subject_kind = $2 and coalesce(l.business_id, q.subject_id) = $1`, [taller, kind]))?.id ?? null;
    const c0 = await abierto('business'); ok(!!c0, 'la ofrece y no la ha declarado: le llega al equipo');
    const d1 = await PA.especialidadDeclarar(taller, 'inspector_pa', true), q1 = await abierto('license'); ok(d1.ok && !!q1 && !(await abierto('business')), 'la declara: ese caso se cierra solo y sale el de verificarla', d1);
    const n1 = await AD.decidirLicencia(q1, 'not_found', 'No sale en el registro del estado', { visto: (await COLAS.caso(staff, q1))?.licencia?.visto }), p7 = await permiso(); ok(n1.ok && p7?.estado !== 'verificada' && !(await abierto('license')), 'el equipo: «No aparece»', { n1, p7 });
    await T.q(`update businesses set updated_at = now(), filter_values = filter_values where id = $1`, [taller]); await T.servicio(taller, 'Inspección estatal de moto', 4000, { k: 'insp', dur: 20, a: { w: 'espera' } }); ok(!(await abierto('license')) && !(await abierto('business')), 'no vuelve sola a la cola');
    const d2 = await PA.especialidadDeclarar(taller, 'inspector_pa', true), q2 = await abierto('license'), p8 = await permiso(); ok(d2.ok && !!q2 && p8?.estado === 'revision', 'la declara otra vez: vuelve a la cola y su panel dice que está en revisión', { d2, p8 });
    ok((await PA.especialidadDeclarar(taller, 'inspector_pa', true)).ok && (await abierto('license')) === q2, 'tocarlo dos veces no la repite');
    await PA.especialidadDeclarar(taller, 'inspector_pa', false); const c1 = await abierto('business'); ok(!!c1 && !(await abierto('license')), 'la quita y la sigue ofreciendo: el equipo lo ve');
    const mal2 = await AD.decidirLicencia(c1, 'not_found', 'prueba de otra cola'); ok(!mal2.ok, 'ese caso no se decide como una licencia', mal2);
    const vista = await COLAS.caso(staff, c1).catch((e) => ({ tiro: e.message })); ok(vista?.inspSin?.servicios?.length >= 2, 'Colas abre el caso y dice qué servicios no salen', vista?.tiro ?? vista?.inspSin);
    const a1 = await AD.inspeccionAvisada(c1, 'Le explicamos cómo declararla'); await T.q(`update businesses set status = 'paused' where id = $1`, [taller]).catch(() => undefined); await T.q(`update businesses set status = 'active' where id = $1`, [taller]);
    ok(a1.ok && !(await abierto('business')) && !(await enFicha(insp)), 'cerrado por el equipo no vuelve solo, y la inspección sigue sin salir', a1);

    parte('H · La fecha de volver a comprobarla (ninguna licencia queda sin fecha)');
    const AN = cargarApp('apps/web/app/admin/acciones-negocios.ts', { ...comun, 'apps/web/lib/admin.ts': new Proxy(T.L('admin'), { get: (o, p) => (p === 'staff' ? async () => staff : o[p]) }) }), LI = T.L('licencias');
    const verifica = () => AN.especialidadVerificar(taller, 'inspector_pa', true, 'Está en el registro oficial').catch((e) => ({ ok: false, tiro: e.message }));
    const lic = (kind = 'inspector_estatal') => T.v1(`select status as st, recomprobar as re, expires_on = (fecha_en_ciudad(city_id, now()) + interval '12 months')::date as doce, licencia_vale(id) as vale from licenses where business_id = $1 and kind = $2 and status <> 'withdrawn' order by id desc limit 1`, [taller, kind]);
    const vence = (d, kind = 'inspector_estatal') => T.q(`update licenses set status = 'valid', checked_at = now(), expires_on = fecha_en_ciudad(city_id, now()) + $2::int, next_review = fecha_en_ciudad(city_id, now()) + $2::int where business_id = $1 and kind = $3 and status = 'valid'`, [taller, d, kind]);
    const conEtiqueta = async () => (await T.v1(`select 'inspector' = any (coalesce(filter_values, '{}')) as si from businesses where id = $1`, [taller])).si, toca = async () => { await T.q(`update businesses set status = 'suspended' where id = $1`, [taller]); await T.q(`update businesses set status = 'active' where id = $1`, [taller]); };
    await declara(true); const g1 = await verifica(), l1 = await lic(); ok(g1.ok && l1.st === 'valid' && l1.re && l1.doce && l1.vale && await enFicha(insp), 'el equipo la verifica: vale 12 meses y sale', { g1, l1 });
    const g1b = await verifica(); ok(!g1b.ok, 'recién verificada, no se verifica otra vez', g1b);
    await vence(-1); await toca(); ok(!(await enFicha(insp)) && (await lic()).vale === false, 'al pasar su fecha deja de salir, y no se renueva sola al tocar el negocio', await lic());
    const g2 = await verifica(), l2 = await lic(); ok(g2.ok && l2.doce && l2.vale && await enFicha(insp), 'el equipo la comprueba otra vez: 12 meses más y vuelve a salir', { g2, l2 });
    await vence(-5); await LI.barrerLicencias(); const pG = await permiso(); ok(!(await conEtiqueta()) && pG?.estado === 'revision' && !!(await abierto('license')), 'si nadie la comprobó, se quita la etiqueta y queda en la cola del equipo', pG);
    await verifica(); await vence(5); await LI.barrerLicencias(); const q3 = await abierto('license'); ok(!!q3 && await enFicha(insp), 'días antes de su fecha vuelve a la cola, y mientras sigue saliendo');
    const n3 = await AD.decidirLicencia(q3, 'not_found', 'Ya no sale en el registro', { visto: (await COLAS.caso(staff, q3))?.licencia?.visto }); await toca(); ok(n3.ok && !(await conEtiqueta()) && (await lic()).st === 'not_found' && !(await enFicha(insp)) && !(await abierto('license')), '«No aparece» al volver a comprobarla: se quita la etiqueta y deja de salir', { n3, l: await lic() });
    await ciudad(KS); await vence(20, 'inspeccion_sin_programa'); await LI.barrerLicencias(); const l4 = await lic('inspeccion_sin_programa'); ok(l4?.doce && l4.vale && await enFicha(insp) && !(await abierto('license')), 'en un estado sin programa la fecha se renueva sola, sin pedirle nada a nadie', l4);
    await ciudad('hzl'); await declara(false);

    parte('F · Qué cuenta como inspección');
    const SI = ['Cambio de aceite + inspección estatal|Oil change + state inspection', 'Paquete: inspección estatal y aceite|', 'Inspección anual|Annual inspection', 'Inspección y sticker|', '|Inspection + emissions', 'Servicio de inspección estatal|', 'Inspección estatal DOT|', 'Inspección estatal (incluye emisiones para flotas)|', 'Cambio de aceite y prueba de emisiones|', 'Emisiones|Emissions', '|Smog check', 'Inspección de seguridad y emisiones|'];
    const NO = ['Inspección antes de comprar|Pre-purchase inspection', 'Inspección de frenos|Brake inspection', 'Inspección de 21 puntos|21-point inspection', 'Revisión del estado de los frenos|Brake condition check', 'Reparación para pasar la inspección estatal|Repairs to pass state inspection', 'Inspección anual de camión (DOT)|Annual DOT truck inspection', 'Inspección general (no es la inspección estatal)|General inspection (not the state inspection)', 'Reparación del sistema de emisiones|Emissions system repair', 'Inspección periódica de flota|Fleet inspection', 'Cambio de aceite|Oil change'];
    const dice = async (l, k) => (await T.q(`select x from unnest($1::text[]) x where es_inspeccion_estado('fijo', split_part(x, '|', 1), split_part(x, '|', 2)) = $2`, [l, k])).rows.map((x) => x.x);
    const f1 = await dice(SI, false), f2 = await dice(NO, true); ok(!f1.length && !f2.length, 'los nombres que la dicen cuentan, también en un paquete; los que se le parecen, no', { f1, f2 });
    const choca = (await T.q(`select t.name->>'es' as n from service_templates t where t.subcategory_id like 'NEG-AUTO%' and t.license_need is distinct from 'inspeccion_estado' and inspeccion_en_servicio(t.svc_kind, t.name, t.opts)`)).rows.map((x) => x.n); ok(!choca.length, 'ningún otro servicio sugerido de Auto cuenta como inspección', choca);
    const tplDe = async (id) => (await T.v1(`select t.license_need as p from items i left join service_templates t on t.id = i.template_id where i.id = $1::bigint`, [id]))?.p ?? null;
    const paq = await T.servicio(taller, 'Paquete: aceite + inspección estatal', 9900, { a: { w: 'espera' } }), raro = await T.servicio(taller, 'Revisión de rutina', 5000, { k: 'insp', a: { w: 'espera' } }), conOpc = await T.servicio(taller, 'Mantenimiento', 8000, { a: { w: 'espera' }, opts: [{ t: { es: '¿Qué incluye?', en: 'What is included?' }, o: [{ n: { es: 'Solo aceite', en: 'Oil only' }, p: 0, m: 0 }, { n: { es: 'Aceite e inspección estatal', en: 'Oil and state inspection' }, p: 3000, m: 20 }] }] });
    for (const [id, q] of [[paq, 'el paquete que la incluye'], [raro, 'el guardado con el tipo «inspección», con cualquier nombre'], [conOpc, 'el que la ofrece en una opción']]) ok((await tplDe(id)) === 'inspeccion_estado' && !(await enFicha(id)) && !(await pedir(id, 9900)).ok, `${q}: pide la etiqueta, no sale y no se reserva`);
    const otroTpl = await T.v1(`select id::text, subcategory_id as sub, name from service_templates where subcategory_id = 'NEG-AUTO-01' and control = 'normal' and svc_kind = 'fijo' and status = 'on' order by service_templates.sort, service_templates.id limit 1`) ?? await T.v1(`select id::text, subcategory_id as sub, name from service_templates where subcategory_id like 'NEG-AUTO%' and control = 'normal' and svc_kind = 'fijo' and status = 'on' order by service_templates.sort, service_templates.id limit 1`);
    // Lo que ya estaba guardado de antes: se escribe con los disparadores de la regla quitados y se corre otra vez la migración, dentro de una transacción que no se queda.
    const cx = await T.DB.db().connect(); try { await cx.query('begin');
      await cx.query('drop trigger inspeccion_ligar_nuevo on items; drop trigger inspeccion_ligar_cambio on items');
      const nace = async (name, tpl, attrs = {}) => (await cx.query(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status, template_id, subcategory_id) values ($1, 'svc', $2::jsonb, 6000, 'fijo', 45, $3::jsonb, true, 'live', $4::bigint, case when $4::bigint is null then null else $5 end) returning id::text`, [taller, JSON.stringify({ es: name, en: '' }), JSON.stringify(attrs), tpl, otroTpl.sub])).rows[0].id;
      const viejo = await nace('Inspección estatal y luces', otroTpl.id), conX = await nace('Aceite sintético', null, { w: 'espera', x: [{ n: { es: 'Filtro', en: 'Filter' }, p: 1000, m: 5 }, { n: { es: 'Inspección estatal', en: 'State inspection' }, p: 3500, m: 20 }] });
      const sql = fs.readFileSync(path.join(RAIZ, 'packages/db/migrations/0792_inspeccion_con_etiqueta.sql'), 'utf8').replace(/^\s*(begin|commit);\s*$/gm, ''); const otra = async () => { await cx.query(sql); return (await cx.query(`select i.id::text, i.name->>'es' as n, i.sell, i.price_cents as p, i.removed_at is null as viva, t.license_need as pide, i.svc_attrs->'x' as x from items i left join service_templates t on t.id = i.template_id where i.business_id = $1 and i.id >= $2::bigint order by i.id`, [taller, viejo])).rows; };
      const m1 = await otra(), m2 = await otra(), V = m1.filter((x) => x.viva && x.pide === 'inspeccion_estado');
      ok(m1.find((x) => x.id === viejo)?.viva === false && V.some((x) => x.n === 'Inspección estatal y luces' && x.p === 6000 && x.sell), 'la que vino de otro sugerido queda como servicio aparte, ligada a la regla', m1);
      ok(m1.find((x) => x.id === conX)?.x.length === 1 && V.some((x) => x.n === 'Inspección estatal' && x.p === 3500 && !x.sell), 'la que iba como extra también, sin publicar, y el servicio sigue sin ella', m1);
      ok(JSON.stringify(m1) === JSON.stringify(m2), 'correr la migración otra vez no cambia nada', { a: m1.length, b: m2.length });
    } finally { await cx.query('rollback'); cx.release(); }

    parte('G · Lo que se dice');
    await ciudad(KS); const PUB = T.L('licencias'), pub = [...(await PUB.licenciasDe(taller)), ...((await PUB.licenciaPagina(taller, 'es'))?.licencias ?? [])]; ok(!pub.some((x) => x.kind === 'inspeccion_sin_programa' || /sin programa|no tiene programa/i.test(JSON.stringify(x))), 'la página pública de licencias no enseña «el estado no tiene programa»', pub);
    await ciudad(NJ); const p9 = await permiso(); await ciudad('hzl'); const p10 = await permiso(); ok(p9?.sinComprobar === true && p9.estado === 'falta' && !p10?.sinComprobar && p10?.estado === 'falta', 'el panel sabe cuándo el estado todavía no se comprobó, y Pensilvania sí', { p9, p10 });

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
