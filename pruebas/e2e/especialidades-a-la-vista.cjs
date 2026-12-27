// 24 dic (S-106; permisos) · Las especialidades a la vista de un negocio (subcategorias_a_la_vista, 1207), con el SERVIDOR real y todo en una transacción que se deshace:
//   1. sin control salen todas y en su orden; con control, las que su control permite: sin licencia, con licencia, vencida, y abogado con cualquier licencia;
//   2. cada lector público, uno por uno: ficha, tarjeta y lista de la categoría (con su filtro y sus conteos), mapa, Buscar (el texto y encontrarlo), directorio, comunidad, Guardados, empleos,
//      reseñas, reclamos y El Compa; el negocio sigue saliendo por las demás. El panel, el equipo y la copia de los datos ven todas;
//   3. lo de antes del control sigue mientras dure su plazo; la especialidad que se agrega después, desde ese día; fusionar no cambia la fecha;
//   4. un negocio con TODAS en control sale sin especialidad, con su línea bien escrita;
//   5. la regla dice lo mismo que articulo_permitido, negocio a negocio; una lista de 2,000 no se nota; otra categoría (Comida).
//   6. sus etiquetas (filter_values): sale la que tiene por otra vía, no la que solo le da una especialidad que no está a la vista: tarjeta, ficha, relacionados, filtro y conteos.
// Guardián: especialidadesALaVista.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/especialidades-a-la-vista.cjs (solo la base; no hace falta el servidor)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m, d) => { if (!c) throw new Error(`ASSERT ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); console.log('  ✓', m); };
const NEG = 'laser-piel-hazleton', LASER = 'NEG-BELL-22', TATU = 'NEG-BELL-35', LIBRE = 'NEG-BELL-24', KIND = 'pa_prueba_corporal';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0;
  const conSp = async (f) => { const s = `ev_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const deshecho = async (f) => { const s = `ed_${++n}`; await C.query(`savepoint ${s}`); try { return await f(); } finally { await C.query(`rollback to savepoint ${s}`); } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0];
  const DB = { db: () => ({ query: (t, p) => C.query(t, p), connect: async () => ({ release() {}, query: (t, p) => C.query(t, p) }) }), tx: (f) => conSp(() => f(C)) };
  const YA = new Map(), L = (f) => { if (!YA.has(f)) YA.set(f, cargarApp(`apps/web/lib/${f}.ts`, { 'apps/web/lib/db.ts': DB })); return YA.get(f); };
  try {
    await C.query('begin');
    const nom = Object.fromEntries((await q(`select id, name->>'es' as n from subcategories where category_id in ('NEG-BELL', 'NEG-FOOD')`)).rows.map((x) => [x.id, x.n]));
    const vista = async (id = NEG) => (await v1(`select subcategorias_a_la_vista($1) as v`, [id])).v, pon = (subs, id = NEG) => q(`update businesses set subcategory_ids = $2 where id = $1`, [id, subs]);
    const yo = (await v1(`select id::text from users order by users.created_at, users.id limit 1`)).id;
    // Belleza encendida desde ahora; el negocio nace después, con una libre, una de abogado y una que pide permiso (en ese orden: la principal es la de abogado).
    await q(`delete from subcategory_controls where subcategory_id = any($1)`, [[LASER, TATU, LIBRE]]);
    await q(`update categories set catalog_on = true where id = 'NEG-BELL'`);
    const orden = [LASER, LIBRE, TATU]; await pon(orden); await q(`update businesses set subcategory_since = '{}' where id = $1`, [NEG]);
    ok((await vista()).join() === orden.join(), 'sin control salen todas, en su orden');
    await q(`insert into subcategory_controls (subcategory_id, control, reason) values ($1, 'abogado', '{"es":"Lo revisa un abogado","en":"A lawyer reviews it"}')`, [LASER]);
    await q(`insert into subcategory_controls (subcategory_id, control, license_need) values ($1, 'permiso', 'permiso_arte_corporal')`, [TATU]);
    // La fecha de quien nació después del control (en la transacción now() no avanza: se le suma un minuto).
    const despues = (id = NEG) => q(`update businesses set created_at = now() + interval '1 minute', subcategory_ids = subcategory_ids where id = $1`, [id]), antes = (id = NEG) => q(`update businesses set created_at = now() - interval '90 days' where id = $1`, [id]);
    await C.query('savepoint base');
    // subcategory_since de NEG: lo que se puso arriba cuenta desde now(), que no es antes del control; con created_at posterior da igual.
    await despues();
    console.log('1 · La regla');
    ok((await vista()).join() === LIBRE, 'sin licencia, solo la que no tiene control');
    await q(`insert into license_kinds select (jsonb_populate_record(k, jsonb_build_object('key', $1::text, 'category_id', 'NEG-BELL', 'local_issuer', false))).* from license_kinds k where not k.alcohol order by k.key limit 1`, [KIND]);
    await q(`delete from license_rules where license_class = 'permiso_arte_corporal'`); await q(`insert into license_rules (license_class, scope, kind) values ('permiso_arte_corporal', 'PA', $1)`, [KIND]);
    const lic = (await v1(`insert into licenses (business_id, kind, title, number, status, checked_at, expires_on, city_id) select id, $2, '{"es":"Prueba","en":"Test"}', 'P-1', 'valid', now(), current_date + 200, city_id from businesses where id = $1 returning id::text`, [NEG, KIND])).id;
    ok((await vista()).join() === [LIBRE, TATU].join(), 'con la licencia vigente sale la que pide permiso; la de abogado no la cumple ninguna');
    await deshecho(async () => { await q(`update licenses set status = 'review' where id = $1`, [lic]); ok((await vista()).join() === LIBRE, 'en revisión todavía no'); });
    await deshecho(async () => { await q(`update licenses set checked_at = now() + interval '10 seconds', expires_on = fecha_en_ciudad(city_id, now()) - 1 where id = $1`, [lic]); ok((await vista()).join() === LIBRE, 'vencida ayer, hoy ya no sale, sin que nadie la toque'); });

    console.log('2 · Cada lector');
    const c = await v1(`select c.id, st_y(c.center::geometry) as lat, st_x(c.center::geometry) as lng from businesses b join cities c on c.id = b.city_id where b.id = $1`, [NEG]), P = { ciudad: c.id, lat: Number(c.lat), lng: Number(c.lng), rad: 60 };
    await q(`update businesses set name = 'Zafiro Prueba', about = '{}', category_attrs = category_attrs - 'tarjeta' where id = $1`, [NEG]); await q(`update business_stats_cache set plan = 'pro' where business_id = $1`, [NEG]);
    await q(`insert into favorites (user_id, kind, target_id) values ($1, 'business', $2) on conflict do nothing`, [yo, NEG]);
    const B = L('buscar'), CAT = L('categoria'), CV = L('categoria-vista');
    const pal = async (t) => (await B.negocios(await B.entender(t), { punto: P, cat: 'NEG-BELL', limite: 50 })).items.find((x) => x.id === NEG);
    const total = async (sub) => (await CAT.resultados({ punto: P, cat: 'NEG-BELL', sub: sub ? { subs: [sub] } : null, filtros: [], orden: 'near', pagina: 0, porPagina: 12 })).total, hallar = async (sub) => { for (let p = 0; p < 20; p++) { const r = await CAT.resultados({ punto: P, cat: 'NEG-BELL', sub: sub ? { subs: [sub] } : null, filtros: [], orden: 'near', pagina: p, porPagina: 12 }); const x = r.items.find((y) => y.id === NEG); if (x) return x; if (p + 1 >= r.paginas) return null; } return null; };
    const mapa = async (sub) => (await L('mapa').negociosMapa({ ...P, c: { name: 'x' } }, { cat: 'NEG-BELL', sub: sub ? { subs: [sub] } : null, filtros: [], f: 'all' }, 'es'));
    const job = (await v1(`select j.id::text, j.business_id as b from job_postings j where vacante_en_vivo(j) limit 1`));
    const cuenta = async () => ({ lista: await total(LASER), cifra: (await CV.contarSubs(P, 'NEG-BELL', null, [])).get(LASER) ?? 0, col: (await CV.contar(P, 'NEG-BELL', null, [], [CV.deSubs([LASER])])).n[0] });
    const con = await cuenta(); await q(`delete from subcategory_controls where subcategory_id = $1`, [LASER]);
    const B2 = cargarApp('apps/web/lib/buscar.ts', { 'apps/web/lib/db.ts': DB }), libre = await cuenta(); ok(!!(await B2.negocios(await B2.entender(nom[LASER]), { punto: P, cat: 'NEG-BELL', limite: 50 })).items.find((x) => x.id === NEG), 'sin control, Buscar lo encuentra por ella');
    const otros = Number((await v1(`select count(*)::int as n from businesses where city_id = $1 and status = 'active' and subcategory_ids && array[$2]`, [P.ciudad, LASER])).n);
    ok(libre.lista === otros && libre.cifra === otros && libre.col === otros, 'sin control, la lista y sus conteos cuentan a todos', { libre, otros });
    await q(`insert into subcategory_controls (subcategory_id, control, reason) values ($1, 'abogado', '{"es":"Lo revisa un abogado","en":"A lawyer reviews it"}')`, [LASER]);
    ok(con.lista < libre.lista && con.cifra === con.lista && con.col === con.lista, 'con control, el filtro y sus dos conteos dicen el mismo número, sin él', { con, libre });
    const B3 = cargarApp('apps/web/lib/buscar.ts', { 'apps/web/lib/db.ts': DB }); ok(((await B3.sugerirCatalogo(await B3.entender(nom[LASER]), P.ciudad, 'NEG-BELL')).subs.find((s) => s.id === LASER)?.n ?? 0) === con.lista, 'la sugerencia de Buscar cuenta los mismos');
    ok(!(await pal(nom[LASER])) && !(await hallar(LASER)) && !(await mapa(LASER)).pins?.some((x) => x.id === NEG), 'no se encuentra por ella: ni en Buscar, ni con el filtro, ni en el mapa');
    const enB = await pal(nom[LIBRE]), enL = await hallar(null), enS = await hallar(LIBRE); ok(enB && enL && enS && [enB, enL, enS].every((x) => x.subs.join() === [LIBRE, TATU].join()), 'sigue saliendo por las demás, y la tarjeta lleva solo las que están a la vista');
    ok(!!(await pal('zafiro')) && !!(await pal(nom[TATU])), 'y por su nombre, y por la que su licencia cumple');
    const sin = (r, que, hay = nom[LIBRE]) => { const t = JSON.stringify(r ?? null).toUpperCase(); ok(r && !t.includes(nom[LASER].toUpperCase()) && !t.includes(LASER) && t.includes(hay.toUpperCase()), que, t.slice(0, 300)); };
    const F = await L('ficha').ficha(NEG, 'es', P); ok(F.subsLinea === [nom[LIBRE], nom[TATU]].join(' · '), 'la ficha (y su título, su descripción y sus datos para buscadores)', F.subsLinea);
    const m = await mapa(null); sin((m.pins ?? m.items ?? Object.values(m).find(Array.isArray)).find((x) => x.id === NEG), 'el mapa');
    sin(await L('reclamos').recuperar(NEG, null, 'es'), 'reclamar el negocio'); sin(await L('resenas').paraEscribir(NEG, yo, null), 'escribir una reseña');
    ok((await L('resenas').paraEscribir(NEG, yo, null, 'en')).negocio.meta !== (await L('resenas').paraEscribir(NEG, yo, null)).negocio.meta, 'en inglés, sus especialidades salen en inglés (BEL-35)');
    sin((await L('mi-cuenta').misGuardados(yo)).negocios.find((x) => x.id === NEG), 'Guardados');
    sin((await L('comunidad').negociosParaRecomendar(P.ciudad, 'zafiro')).find((x) => x.id === NEG), 'recomendarlo en la comunidad'); ok(!(await L('comunidad').negociosParaRecomendar(P.ciudad, nom[LASER])).some((x) => x.id === NEG), 'y ahí tampoco se encuentra por ella');
    await q(`update businesses set modules_on = array_append(modules_on, 'jobs'), modules_off = coalesce(modules_off, '{}') - 'jobs' where id = $1`, [NEG]); await q(`update job_postings set business_id = $1 where id = $2`, [NEG, job.id]); { const j = await L('jobs').vacanteDetalle(NEG, job.id, null); ok(j && !j.subs.includes(nom[LASER]), 'la vacante', j?.subs); }
    const uno = (await v1(`select c.id::text as id from com_posts c where c.kind <> 'encuesta' order by c.id limit 1`)); await q(`update com_posts set business_id = $1 where id = $2`, [NEG, uno.id]);
    const CO = L('comunidad'), T = cargarApp('apps/web/lib/visible-publico.ts', {}), prim = (await v1(`select sc.name->>'es' as n from com_posts p ${CO.JOINS} where p.id = $1`, [uno.id])).n; ok(prim === nom[LIBRE], 'la publicación y el comentario que lo recomiendan llevan su primera especialidad a la vista', prim);
    ok((await v1(`select ${T.TIENE_SUB_A_LA_VISTA('b', '$2')} as v from businesses b where b.id = $1`, [NEG, [LASER]])).v === false, 'TIENE_SUB_A_LA_VISTA dice que no');
    const E = await L('admin-especialidades').opcionesEspecialidades(NEG, 'NEG-BELL'); ok(E.actuales.join() === orden.join(), 'el equipo ve todas las elegidas');
    ok((await L('permisos-negocio').permisosDe(NEG)).permisos.some((p) => p.clase === 'permiso_arte_corporal'), 'y el dueño, en Tus licencias, la que pide permiso');

    console.log('3 · Lo de antes del control');
    await deshecho(async () => {
      await q(`update businesses set subcategory_ids = '{}' where id = $1`, [NEG]); // vuelve a nacer, hace 90 días, con las tres
      await C.query(`alter table businesses disable trigger businesses_subcategory_since`); await q(`update businesses set subcategory_ids = $2, subcategory_since = '{}' where id = $1`, [NEG, orden]); await C.query(`alter table businesses enable trigger businesses_subcategory_since`);
      await antes(); await q(`delete from licenses where id = $1`, [lic]);
      ok((await vista()).join() === orden.join(), 'el negocio de antes las conserva todas, sin plazo dicho');
      await q(`update subcategory_controls set control_grace_until = now() - interval '1 day' where subcategory_id = $1`, [LASER]); ok((await vista()).join() === [LIBRE, TATU].join(), 'al terminar su plazo, esa deja de salir');
      await q(`update subcategory_controls set control_grace_until = null where subcategory_id = $1`, [LASER]);
      await pon([LIBRE]); await pon([LIBRE, TATU]); ok((await vista()).join() === LIBRE, 'la que se quita y se agrega hoy cuenta desde hoy: pide su licencia');
      await q(`update businesses set subcategory_since = '{}' where id = $1`, [NEG]); ok((await vista()).join() === LIBRE, 'la fecha la pone la base: no se borra a mano');
      const F2 = 'NEG-BELL-25'; await q(`update subcategories set status = 'on' where id = $1`, [F2]); await pon([LIBRE]);
      await q(`select set_config('tolatino.solo_doc', 'on', true)`); await pon([F2]); ok(!(await v1(`select subcategory_since ? $2 as x from businesses where id = $1`, [NEG, F2])).x, 'fusionar en otra hereda la fecha de la que sustituye'); await q(`select set_config('tolatino.solo_doc', '', true)`);
    });

    console.log('4 · Todas en control');
    await pon([LASER, TATU]); await q(`delete from licenses where id = $1`, [lic]);
    ok((await vista()).length === 0, 'sin ninguna a la vista');
    const F4 = await L('ficha').ficha(NEG, 'es', P), x4 = await hallar(null); ok(F4.subsLinea === '' && x4.subs.length === 0 && !!(await pal('zafiro')), 'el negocio sigue saliendo, por su nombre y en su categoría, sin especialidad');
    ok(!/^ ·|· *$|undefined|null/.test(L('tarjeta').metaTarjeta('NEG-BELL', true, [], 0.4, null, false, 'es')), 'y su línea no deja un punto suelto');

    console.log('5 · La misma regla que los artículos, y rápida');
    const dif = await q(`select b.id, u.id as sub from businesses b cross join lateral unnest(b.subcategory_ids) u(id) cross join lateral (select subcategorias_a_la_vista(b.id) as v) z
      where (u.id = any(z.v)) is distinct from articulo_permitido(b.id, null, u.id, coalesce((b.subcategory_since->>u.id)::timestamptz, b.created_at))`); ok(!dif.rows.length, 'negocio a negocio, subcategorias_a_la_vista y articulo_permitido dicen lo mismo', dif.rows.slice(0, 3));
    await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, created_at) select 'prueba-ev-' || g, $1, 'NEG-BELL', case when g % 2 = 0 then array['${LASER}', '${LIBRE}'] else array['${TATU}'] end, 'Prueba ' || g, 'active', (select origin from businesses limit 1), now() + interval '1 minute' from generate_series(1, 2000) g`, [P.ciudad]);
    // La mejor de tres: mide la consulta, no lo cargada que esté la máquina.
    let r5, ms = Infinity; for (let i = 0; i < 3; i++) { const t0 = Date.now(); r5 = await v1(`select count(*)::int as n from businesses b where b.city_id = $1 and ${T.TIENE_SUB_A_LA_VISTA('b', '$2')}`, [P.ciudad, [LASER, TATU]]); ms = Math.min(ms, Date.now() - t0); } ok(r5.n < 2000 && ms < 1500, `2,000 negocios con control en ${ms} ms`, r5);
    const FO = 'NEG-FOOD-06', comida = (await v1(`select id from businesses where category_id = 'NEG-FOOD' and status = 'active' order by id limit 1`)).id;
    await q(`delete from subcategory_controls where subcategory_id = $1`, [FO]); await q(`update categories set catalog_on = true where id = 'NEG-FOOD'`); await q(`insert into subcategory_controls (subcategory_id, control, license_need) values ($1, 'permiso', 'permiso_arte_corporal')`, [FO]);
    await pon([FO], comida); await q(`update businesses set operation = 'local' where id = $1`, [comida]).catch(() => {}); await despues(comida);
    const lug = async () => (await v1(`select ${CAT.LUGAR_SQL('b')} as l from businesses b where b.id = $1`, [comida])).l; ok((await vista(comida)).length === 0 && (await lug()) !== 'truck' && (await lug()) !== 'restaurante', 'Comida: igual; el tipo de lugar que salía de ella no se dice, ni otro en su lugar', await lug());
    console.log('6 · Sus etiquetas');
    const guardadas = async (id) => (await v1(`select filter_values as f from businesses where id = $1`, [id])).f, filtros = async (id) => (await v1(`select ${T.FILTROS_A_LA_VISTA('b')} as f from businesses b where b.id = $1`, [id])).f;
    const conF = async (id, k) => (await v1(`select ${T.CON_FILTRO('b', '@>', 'array[$2]')} as v from businesses b where b.id = $1`, [id, k])).v;
    const busca = async (id, cat, fs) => { for (let p = 0; p < 20; p++) { const r = await CAT.resultados({ punto: P, cat, sub: null, filtros: fs, orden: 'near', pagina: p, porPagina: 12 }); const x = r.items.find((y) => y.id === id); if (x) return x; if (p + 1 >= r.paginas) return null; } return null; };
    // Belleza: «a domicilio» por la especialidad o por su zona.
    const BA = 'barberia-el-primo', cuantos = async (cat, k) => ({ lista: (await CAT.resultados({ punto: P, cat, sub: null, filtros: [k], orden: 'near', pagina: 0, porPagina: 12 })).total, col: (await CV.contar(P, cat, null, [], [CV.etiqueta(k)])).n[0], cifra: (await CAT.cifras(P, cat, k)).con });
    await q(`update businesses set service_radius_mi = null where id = $1`, [BA]); await pon(['NEG-BELL-40', 'NEG-BELL-24'], BA); await despues(BA);
    ok((await guardadas(BA)).includes('domicilio') && !(await filtros(BA)).includes('domicilio') && !(await conF(BA, 'domicilio')), 'Belleza: «a domicilio» no sale si solo la da esa especialidad; en la columna (el panel) sigue');
    ok((await guardadas(BA)).filter((k) => k !== 'domicilio').join() === (await filtros(BA)).join(), 'las demás salen iguales y en su orden');
    const b1 = await busca(BA, 'NEG-BELL', []), n1 = await cuantos('NEG-BELL', 'domicilio'); ok(b1 && !b1.tags.includes('domicilio') && !(await busca(BA, 'NEG-BELL', ['domicilio'])), 'ni en su tarjeta ni con el filtro');
    const aDom = async () => { const E = await B3.entender('barberia el primo'); return (await B3.negocios({ ...E, intenciones: [{ k: 'casa' }] }, { punto: P, cat: 'NEG-BELL', limite: 50 })).items.some((x) => x.id === BA); };
    ok(!(await aDom()), 'ni en Buscar con «a domicilio»');
    await q(`update businesses set service_radius_mi = 10 where id = $1`, [BA]); const n2 = await cuantos('NEG-BELL', 'domicilio');
    ok((await filtros(BA)).includes('domicilio') && (await aDom()) && !!(await busca(BA, 'NEG-BELL', ['domicilio'])), 'con su propia zona a domicilio, sí');
    ok(n2.lista === n1.lista + 1 && n2.col === n1.col + 1 && n2.cifra === n1.cifra + 1 && n1.lista === n1.col, 'y la lista y sus conteos cambian a la vez', { n1, n2 });
    await deshecho(async () => { await antes(BA); await q(`update businesses set subcategory_since = '{}', service_radius_mi = null where id = $1`, [BA]); await C.query(`alter table businesses disable trigger businesses_subcategory_since`); await q(`update businesses set subcategory_since = '{}' where id = $1`, [BA]); await C.query(`alter table businesses enable trigger businesses_subcategory_since`); await q(`update subcategory_controls set control_at = now(), control_grace_until = null where subcategory_id = 'NEG-BELL-40'`); ok((await filtros(BA)).includes('domicilio'), 'la de antes del control sigue, como su especialidad'); });
    // Comida: «catering», y su licencia.
    const FB = 'antojitos-la-guera'; await q(`delete from licenses where business_id = $1`, [FB]); await pon(['NEG-FOOD-05', 'NEG-FOOD-09'], FB); await despues(FB);
    ok((await guardadas(FB)).includes('catering') && !(await filtros(FB)).includes('catering') && !(await busca(FB, 'NEG-FOOD', ['catering'])), 'Comida: «catering» no sale sin su licencia');
    const OT = (await v1(`select id from businesses where category_id = 'NEG-FOOD' and status = 'active' and is_demo and id <> $1 order by id limit 1` /* de la semilla: el que deja otra prueba (alc9al13) no tiene ficha */, [FB])).id; await q(`delete from business_links where a_id = any($1) and b_id = any($1)`, [[FB, OT]]);
    await q(`insert into business_links (a_id, b_id, kind, status) values ($1, $2, (select kind from business_links limit 1), 'ok')`, [OT, FB]);
    const chips = async () => /"chips":\[[^\]]*Catering/.test(JSON.stringify(await L('ficha').ficha(OT, 'es', P))); ok(JSON.stringify(await L('ficha').ficha(OT, 'es', P)).includes(`"${FB}"`) && !(await chips()), 'ni en la ficha de un negocio relacionado');
    await q(`delete from license_rules where license_class = 'alimentos'`); await q(`insert into license_rules (license_class, scope, kind) values ('alimentos', 'PA', $1)`, [KIND]);
    const lf = (await v1(`insert into licenses (business_id, kind, title, number, status, checked_at, expires_on, city_id) select id, $2, '{"es":"Prueba","en":"Test"}', 'P-2', 'valid', now(), current_date + 300, city_id from businesses where id = $1 returning id::text`, [FB, KIND])).id;
    ok((await filtros(FB)).includes('catering') && (await chips()) && !!(await busca(FB, 'NEG-FOOD', ['catering'])), 'con su licencia vigente, sí, sin tocar la fila');
    await q(`update licenses set checked_at = now() + interval '10 seconds', expires_on = fecha_en_ciudad(city_id, now()) - 1 where id = $1`, [lf]); ok(!(await filtros(FB)).includes('catering'), 'y vencida, tampoco, sin tocar la fila');
    // Los motores: Autos, Iglesias y Bienes Raíces.
    ok(Number((await v1(`select count(*)::int as n from subcategories where (id, name->>'es') in (('NEG-DEALER-05', 'Sin crédito'), ('NEG-FE-32', 'Repatriación de restos'), ('NEG-INMUEBLE-21', 'Programas para primer comprador'), ('NEG-INMUEBLE-24', 'Ayuda con el enganche'))`)).n) === 4, 'las especialidades de los motores son las que lee filtros_a_la_vista');
    const control = async (id) => { await q(`update categories set catalog_on = true where id = (select category_id from subcategories where id = $1)`, [id]); await q(`delete from subcategory_controls where subcategory_id = $1`, [id]); await q(`insert into subcategory_controls (subcategory_id, control, reason) values ($1, 'abogado', '{"es":"Lo revisa un abogado","en":"A lawyer reviews it"}')`, [id]); };
    for (const x of ['NEG-DEALER-05', 'NEG-FE-32', 'NEG-INMUEBLE-21']) await control(x);
    const DE = 'primer-carro-financiamiento', FU = 'funeraria-la-paz', RE = 'realty-bilingue-hzl';
    await pon(['NEG-DEALER-05', 'NEG-DEALER-07'], DE); await despues(DE); await q(`update dealer_settings set no_credit = false, kind_override = null where business_id = $1`, [DE]);
    ok((await guardadas(DE)).includes('sincredito') && !(await filtros(DE)).includes('sincredito') && !(await L('autos-publico').autosPublica(DE)).noCredit, 'Autos: «sin crédito» no sale en sus etiquetas ni en su ficha');
    await q(`update dealer_settings set no_credit = true where business_id = $1`, [DE]); ok((await filtros(DE)).includes('sincredito') && (await L('autos-publico').autosPublica(DE)).noCredit, 'si lo dice su herramienta, sí');
    // Lo que sale del TIPO, que también lo da una especialidad: «compre aquí, pague aquí», hipoteca y derechos.
    const pone = (id, L) => q(`update businesses set filter_values = $2 where id = $1`, [id, L]);
    for (const x of ['NEG-DEALER-04', 'NEG-INMUEBLE-22', 'NEG-INMUEBLE-30']) await control(x);
    await pon(['NEG-DEALER-04'], DE); await despues(DE); await pone(DE, ['itin', 'sincredito', 'enganche', 'reporta', 'tradein']);
    await q(`update dealer_settings set no_credit = false, itin = false where business_id = $1`, [DE]); ok((await filtros(DE)).filter((k) => k !== 'y10').join() === 'itin,tradein', 'Autos: lo que da el tipo «compre aquí, pague aquí» no sale');
    await q(`update dealer_settings set itin = true, itin_down_cents = 100000 where business_id = $1`, [DE]); ok((await filtros(DE)).filter((k) => k !== 'y10').join() === 'itin,enganche,tradein', '«enganche bajo» se queda si lo dice su financiamiento con ITIN');
    await pon(['NEG-DEALER-04', 'NEG-DEALER-07'], DE); await q(`delete from subcategory_controls where subcategory_id = 'NEG-DEALER-04'`); await despues(DE); ok((await filtros(DE)).filter((k) => k !== 'y10').join() === 'itin,sincredito,enganche,reporta,tradein', 'sin control, todas');
    await q(`update inm_settings set kind_override = null where business_id = $1`, [RE]); await q(`update items set status = 'hidden' where business_id = $1 and svc_kind = 'venta'`, [RE]);
    await pon(['NEG-INMUEBLE-22'], RE); await despues(RE); await pone(RE, ['comprar', 'itin', 'gratis']); ok((await filtros(RE)).filter((k) => k !== 'y10').join() === 'itin,gratis', 'Bienes Raíces: «comprar» no sale si solo lo da la hipoteca');
    await pon(['NEG-INMUEBLE-22', 'NEG-INMUEBLE-05'], RE); await despues(RE); ok((await filtros(RE)).filter((k) => k !== 'y10').join() === 'comprar,itin,gratis', 'si además vende casas, sí');
    await pon(['NEG-INMUEBLE-30'], RE); await despues(RE); ok((await filtros(RE)).filter((k) => k !== 'y10').join() === 'comprar,itin', '«gratis» de derechos del inquilino tampoco'); await pon(['NEG-INMUEBLE-21'], RE); await pone(RE, ['primera']);
    const ver = async (id) => (await filtros(id)).filter((k) => k !== 'y10').join(); for (const x of ['NEG-DEALER-07', 'NEG-DEALER-04', 'NEG-INMUEBLE-16', 'NEG-DEPORTE-01']) await control(x);
    await pon(['NEG-DEALER-04', 'NEG-DEALER-05'], DE); await q(`delete from subcategory_controls where subcategory_id = 'NEG-DEALER-05'`); await despues(DE); await pone(DE, ['sincredito']);
    await q(`update dealer_settings set no_credit = false, kind_override = 'lot' where business_id = $1`, [DE]); ok((await ver(DE)) === 'sincredito', 'Autos: «sin crédito» se queda si su especialidad está a la vista, aunque se le fuerce otro tipo'); await q(`update dealer_settings set kind_override = null where business_id = $1`, [DE]);
    const unoDe = async (cat) => (await v1(`select id from businesses where category_id = $1 and status = 'active' order by id limit 1`, [cat])).id, CU = 'cuartos-dona-mary', DP = await unoDe('NEG-DEPORTE'), NO = await unoDe('NEG-NOCHE');
    await q(`update items set status = 'hidden' where business_id = $1 and svc_kind = 'renta'`, [CU]); await q(`update inm_settings set kind_override = null where business_id = $1`, [CU]); await q(`delete from subcategory_controls where subcategory_id = 'NEG-INMUEBLE-25'`); /* los avalúos piden licencia desde 1048: aquí es la que está a la vista */ await pon(['NEG-INMUEBLE-16', 'NEG-INMUEBLE-25'], CU); await despues(CU); await pone(CU, ['sinssn', 'itin']);
    ok((await ver(CU)) === 'itin', 'Bienes Raíces: «sin seguro social» que solo da el tipo no sale; «ITIN», de su herramienta, sí');
    await q(`update items set status = 'live' where business_id = $1 and svc_kind = 'renta'`, [CU]); await q(`update property_listings set ssn_required = false, status = 'available' where business_id = $1`, [CU]); ok((await ver(CU)) === 'sinssn,itin', 'con un cuarto publicado que no lo pide, sí');
    await q(`update insc_settings set kind_override = null where business_id = $1`, [DP]); await pon(['NEG-DEPORTE-01', 'NEG-DEPORTE-24'], DP); await despues(DP); await pone(DP, ['sincontrato', 'ligas']); ok((await ver(DP)) === 'ligas', 'Deporte: «sin contrato» no sale si solo lo da la membresía');
    const tn = async (t) => (await v1(`select id from subcategories where category_id = 'NEG-NOCHE' and business_type = $1 and status = 'on' order by id limit 1`, [t])).id, club = await tn('club'), dj = await tn('dj');
    await q(`set session_replication_role = replica`); await control(club); await q(`set session_replication_role = origin`); // Noche no se enciende todavía (regla de edad): aquí solo se mira la cuenta
    await q(`update noche_settings set kind_override = null where business_id = $1`, [NO]); await pon([club, dj], NO); await despues(NO); const antesN = (await v1(`select tipo_negocio('NEG-NOCHE', $1) as t`, [[club, dj]])).t; await pone(NO, ['cover', 'e21', 'salsa']);
    ok((await ver(NO)) === (antesN === 'dj' ? 'cover,e21,salsa' : 'salsa'), `Noche: lo de la puerta no sale si solo queda quien trabaja por fecha (${antesN})`);
    await despues(FU); await q(`update items set status = 'hidden' where business_id = $1 and name->>'es' ~* '^repatriaci'`, [FU]);
    const hf = await L('fe').herramientaFe(FU); ok(!(await filtros(FU)).includes('repatria') && hf.repatria && !hf.repatriaVista && !(await L('fe-publico').fePublica(FU)).repatria, 'Iglesias: la repatriación no sale en sus etiquetas ni en su ficha; en su panel sí');
    await L('fe').recalcularFiltrosFe({ query: (a, b) => C.query(a, b) }, FU); ok(!/repatria/i.test((await v1(`select category_attrs->'tarjeta' as t from businesses where id = $1`, [FU])).t?.eta?.es ?? ''), 'ni en la línea de su tarjeta');
    await despues(RE); ok((await guardadas(RE)).includes('primera') && !(await filtros(RE)).includes('primera'), 'Bienes Raíces: «primera casa», igual');
    const t6 = Date.now(), n6 = (await v1(`select count(*)::int as n from businesses b where b.city_id = $1 and b.category_id = 'NEG-BELL' and cardinality(${T.FILTROS_A_LA_VISTA('b')}) >= 0`, [P.ciudad])).n, ms6 = Date.now() - t6; ok(n6 >= 2000 && ms6 < 4000, `las etiquetas de ${n6} negocios, casi todos con control, en ${ms6} ms`);
    console.log('\n✓ especialidades-a-la-vista');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
