// 23 dic (Br-2) · Vivienda justa en cada texto, sobre la base: la puerta al guardar, la marca de la base entre por donde entre, el repaso (dudoso o que excluye → el caso del negocio; Comunidad →
// su cola), la frase nueva que repasa lo publicado y la decisión de la persona sobre el texto que leyó. Uso: node pruebas/e2e/br2-repaso.cjs (solo la base; todo se deshace)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const NEG = 'rentas-hazleton-latino', OTRO = 'br2-otro';
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect(); await C.query('begin');
  const q = async (s, p) => (await C.query(s, p)).rows, uno = async (s, p) => (await q(s, p))[0];
  try {
    // Todo en la misma transacción que se deshace al final: tx() es un punto de guardado.
    const tx = async (f) => { await C.query('savepoint t'); try { const r = await f(C); await C.query('release savepoint t'); return r; } catch (e) { await C.query('rollback to savepoint t'); throw e; } };
    const marcas = [];
    const T = cargarApp('apps/web/lib/vivienda-textos.ts', { 'apps/web/lib/db.ts': { db: () => C, tx },
      'apps/web/lib/moderacion.ts': { marcar: async (c, m) => { marcas.push(m); await c.query(`insert into mod_flags (target_kind, target_id, rule_key, detail, user_id, city_id) values ($1, $2, $3, $4, $5, $6)`, [m.kind, m.id, m.regla, m.detalle, m.autor, m.ciudad]); return null; } },
      'apps/web/lib/inmuebles.ts': { horasVisita: async () => {}, recalcularFiltrosInm: async () => {} } });
    const due = (await uno(`select author_user_id::text as id from com_posts where author_user_id is not null order by com_posts.id limit 1`)).id;
    await q(`insert into businesses (id, city_id, category_id, name, status) select $1, city_id, 'NEG-HOGAR', 'Br2 otro', 'active' from businesses where id = $2`, [OTRO, NEG]);
    await q(`update queue_items set status = 'decided', decided_at = now() where queue = 'vivienda' and subject_id = $1 and status = 'open'`, [NEG]);
    while ((await T.barrerTextosVivienda()).revisados) ; // lo pendiente de la semilla
    await q(`update queue_items set status = 'decided', decided_at = now() where queue = 'vivienda' and subject_id = $1 and status = 'open'`, [NEG]);
    const abierto = async () => Number((await uno(`select count(*) as n from queue_items where queue = 'vivienda' and subject_kind = 'business' and subject_id = $1 and status = 'open'`, [NEG])).n);
    const repasa = async () => { let n = 0, r; do { r = await T.barrerTextosVivienda(); n += r.revisados; } while (r.revisados); return n; };

    const f = await T.frenoVivienda(NEG, { es: ['Rentamos cuartos. Solo mujeres.'], donde: 'Quiénes somos', actor: due });
    ok(f && /solo mujeres/i.test(f.es) && /fair housing/.test(f.en), 'la puerta dice qué quitar, en los dos idiomas');
    ok(await abierto() === 1 && (await q(`select 1 from audit_entries where action = 'inm.vivienda_justa.frenada' and target_id = $1 and after->>'propiedad' = 'Quiénes somos'`, [NEG])).length === 1, 'y queda en la auditoría y en el caso del negocio');
    ok(!(await T.frenoVivienda(NEG, { es: ['Cuartos con baño, luz incluida'], donde: 'x', actor: due })), 'lo que describe la casa pasa');
    ok(!(await T.frenoVivienda(OTRO, { es: ['Solo mujeres'], donde: 'x', actor: due })), 'un negocio que no es de Bienes Raíces no pasa por esta puerta');
    ok(await T.frenoViviendaCom('Rento cuarto en Hazleton, solo hombres') && !(await T.frenoViviendaCom('Busco cuarto, solo mujeres en la casa por favor')) && !(await T.frenoViviendaCom('Clase de zumba solo mujeres')), 'Comunidad: frena a quien ofrece, no a quien busca ni a lo que no es vivienda');
    await q(`update queue_items set status = 'decided', decided_at = now() where queue = 'vivienda' and subject_id = $1 and status = 'open'`, [NEG]);

    // Por la base, sin pasar por ninguna puerta: la marca llega sola.
    await q(`update businesses set about = '{"es":"Ideal para una pareja joven","en":""}' where id = $1`, [NEG]);
    await q(`update businesses set about = '{"es":"Solo mujeres","en":""}' where id = $1`, [OTRO]);
    const it = (await uno(`insert into items (business_id, module, name, descr, price_cents, svc_kind, sort) values ($1, 'svc', '{"es":"Br2 servicio","en":""}', '{"es":"No aceptamos familias","en":""}', 1000, 'renta', 99) returning id::text`, [NEG])).id;
    ok(!(await q(`select 1 from fair_housing_texts where business_id = $1`, [OTRO])).length, 'los textos de otra categoría no se marcan');
    ok(await repasa() === 2 && await abierto() === 1, 'dos textos cambiados: dos revisados y un solo caso');
    let L = await T.textosPorRevisar(C, NEG);
    ok(L.length === 2 && L[0].fuente === 'item' && L[0].excluye && L[1].fuente === 'about' && !L[1].excluye, 'primero lo que excluye, después lo dudoso');
    ok(await repasa() === 0, 'lo revisado no se repite');

    // La decisión.
    const about = L.find((x) => x.fuente === 'about'), serv = L.find((x) => x.fuente === 'item');
    await q(`update businesses set about = '{"es":"Ideal para una pareja joven y tranquila","en":""}' where id = $1`, [NEG]);
    ok(!(await T.decidirTexto(C, NEG, about.id, 'quitar', 'Prefiere a parejas', due, about.huella)).ok, 'si el negocio cambió el texto, no se decide sobre el que ya no está');
    ok(!(await T.decidirTexto(C, OTRO, serv.id, 'quitar', 'Prefiere', due, serv.huella)).ok, 'el texto de un negocio no se decide desde el caso de otro');
    const d = await T.decidirTexto(C, NEG, serv.id, 'quitar', 'Excluye a familias', due, serv.huella);
    ok(d.ok && d.antes.includes('No aceptamos familias') && (await uno(`select status, hidden_reason as r from items where id = $1`, [it])).status === 'hidden', '«Quitar» oculta el servicio, con su motivo, y devuelve lo que decía');
    await repasa(); L = await T.textosPorRevisar(C, NEG);
    ok(L.length === 1 && L[0].fuente === 'about', 'lo quitado sale de la lista; el texto cambiado sigue esperando');
    const k = await T.decidirTexto(C, NEG, L[0].id, 'queda', 'Describe la casa', due, L[0].huella);
    ok(k.ok && k.quedan === 0, '«Se queda» lo saca de la lista');
    await q(`update businesses set about = about where id = $1`, [NEG]); await repasa();
    ok(!(await T.textosPorRevisar(C, NEG)).length, 'y ese mismo texto no vuelve a la cola');

    // Volver a mostrar lo que se quitó, sin corregirlo, lo devuelve a la cola; retirarlo lo saca.
    await q(`update items set status = 'live' where id = $1`, [it]); await repasa();
    ok((await T.textosPorRevisar(C, NEG)).some((x) => x.fuente === 'item'), 'lo que se vuelve a mostrar con el mismo texto vuelve a la cola');
    await q(`update items set removed_at = now(), sell = false where id = $1`, [it]); await repasa();
    ok((await uno(`select result as r from fair_housing_texts where source = 'item' and source_id = $1`, [it])).r === 'ok', 'y lo retirado ya no cuenta como pendiente');

    // Una frase nueva repasa lo ya publicado.
    await q(`update businesses set about = '{"es":"Zona de abolengo exquisito","en":""}' where id = $1`, [NEG]); await repasa();
    ok(!(await T.textosPorRevisar(C, NEG)).length, 'antes de la frase nueva, pasa');
    await q(`insert into fair_housing_phrases (phrase, lang) values ('abolengo exquisito', 'es')`);
    ok(await repasa() > 2 && (await T.textosPorRevisar(C, NEG)).some((x) => x.fuente === 'about' && x.excluye), 'con la frase nueva se repasa todo y lo publicado aparece');

    // Comunidad.
    const v = (await uno(`select author_user_id::text as id from com_posts where author_user_id is not null limit 1`)).id, ciudad = (await uno(`select city_id as c from businesses where id = $1`, [NEG])).c;
    const com = async (b) => (await uno(`insert into com_posts (city_id, author_kind, author_user_id, kind, body, lang) values ($1, 'user', $2, 'publicacion', $3, 'es') returning id::text`, [ciudad, v, b])).id;
    const p1 = await com('Rento cuarto amueblado, ideal para una persona sola'); await com('Busco cuarto, ideal para una persona sola'); await com('El desfile sale a las 10');
    marcas.length = 0; await repasa();
    ok(marcas.length === 1 && marcas[0].id === p1 && marcas[0].regla === 'vivienda', 'solo la que ofrece un cuarto va a la cola de Comunidad');
    await q(`insert into fair_housing_phrases (phrase, lang) values ('frase cualquiera br2', 'es')`); marcas.length = 0; await repasa();
    ok(!marcas.length, 'y un repaso nuevo no la vuelve a marcar');
    // Cada fuente se lee con su consulta.
    for (const [s, t] of [['post', `insert into business_posts (business_id, city_id, kind, title, body, audience, publish_at, status) values ('${NEG}', '${ciudad}', 'novedad', 'Cuartos', 'Únicamente cristianos', 'all', now(), 'live')`],
      ['section', `insert into item_sections (business_id, module, name, sort) values ('${NEG}', 'svc', '{"es":"Solo solteros","en":""}', 99)`], ['coupon', `insert into coupons (business_id, city_id, title, terms, monthly_stock, valid_days, created_by) values ('${NEG}', '${ciudad}', '{"es":"Un mes gratis","en":""}', '{"es":"No vouchers","en":""}', 5, 30, '${due}')`],
      ['bio', `update business_members set bio = '{"es":"Prefiero rentar a familias cristianas","en":""}', status = 'active' where id = (select id from business_members where business_id = '${NEG}' limit 1)`],
      ['note', `insert into compa_business_settings (business_id, city_id, enabled, topics, owner_note, channels, "when") values ('${NEG}', '${ciudad}', false, '{hours}', '{"es":"No aceptamos Section 8","en":""}', '{app}', 'closed') on conflict (business_id) do update set owner_note = excluded.owner_note`]]) {
      await q(t); await repasa();
      const x = (await T.textosPorRevisar(C, NEG)).find((y) => y.fuente === s);
      ok(x, `${s}: se marca y se lee`);
      const r = await T.decidirTexto(C, NEG, x.id, 'quitar', 'Excluye', due, x.huella); await repasa();
      ok(r.ok && !(await T.textosPorRevisar(C, NEG)).some((y) => y.id === x.id), `${s}: se quita`);
    }
    // Lo de 1046: rol del equipo, un día especial, la respuesta a un comentario y el nombre de otro pago de una propiedad.
    const pub = (await uno(`insert into business_posts (business_id, city_id, kind, title, body, audience, publish_at, status) values ($1, $2, 'novedad', 'Br2 comentada', 'Hola', 'all', now(), 'live') returning id`, [NEG, ciudad])).id;
    for (const [s, t] of [['bio', `update business_members set role = '{"es":"Solo atiende a mujeres solteras, no niños","en":""}', status = 'active' where id = (select id from business_members where business_id = '${NEG}' limit 1)`],
      ['special', `insert into special_hours (business_id, kind, date_from, date_to, closed, label, status) values ('${NEG}', 'own', current_date + 300, current_date + 300, true, '{"es":"Solo cristianos","en":"Solo cristianos"}', 'active')`],
      ['comment', `insert into post_comments (post_id, user_id, body, status) values (${pub}, '${v}', '¿Hay cuartos?', 'visible'); update post_comments set reply = 'Sí, pero no aceptamos niños', reply_at = now() where post_id = ${pub}`]]) {
      await q(t); await repasa(); const x = (await T.textosPorRevisar(C, NEG)).find((y) => y.fuente === s); ok(x, `${s}: se marca y se lee`);
      const r = await T.decidirTexto(C, NEG, x.id, 'quitar', 'Excluye', due, x.huella); await repasa(); ok(r.ok && !(await T.textosPorRevisar(C, NEG)).some((y) => y.id === x.id), `${s}: se quita`);
    }
    const prop = (await uno(`select item_id::text as id from property_listings pl join items i on i.id = pl.item_id where pl.business_id = $1 and i.removed_at is null and i.status = 'live' limit 1`, [NEG])).id;
    await q(`update property_listings set fees = '[{"label":{"es":"Cargo por niños: no se aceptan niños","en":""},"cents":1000}]' where item_id = $1`, [prop]); await repasa();
    ok(Number((await uno(`select count(*) as n from fair_housing_texts where source = 'item' and source_id = $1 and result = 'sure'`, [prop])).n) === 1, 'el nombre de otro pago de una propiedad se lee');
    // Las opciones de un servicio, las de una encuesta y el día de un aviso (1045), cada una sola.
    for (const [que, t] of [['opción de un servicio', `insert into items (business_id, module, name, price_cents, svc_kind, svc_opts, sort) values ('${NEG}', 'svc', '{"es":"Br2 opciones","en":""}', 1000, 'renta', '[{"t":{"es":"Para quién","en":""},"o":[{"n":{"es":"Solo mujeres","en":""},"p":0,"m":0}]}]', 98)`],
      ['encuesta', `insert into business_posts (business_id, city_id, kind, title, body, audience, publish_at, status, poll) values ('${NEG}', '${ciudad}', 'encuesta', '¿Qué buscan?', '', 'all', now(), 'live', '{"Solo solteros","Un cuarto"}')`],
      ['aviso', `insert into business_posts (business_id, city_id, kind, title, body, audience, publish_at, status, aviso) values ('${NEG}', '${ciudad}', 'aviso', 'Horario', '', 'all', now(), 'live', '{"day":"Solo familias cristianas","hrs":"closed","hrsT":""}')`]]) {
      const antes = new Set((await T.textosPorRevisar(C, NEG)).map((x) => x.id));
      await q(t); await repasa();
      ok((await T.textosPorRevisar(C, NEG)).filter((x) => !antes.has(x.id)).length === 1, `${que}: se marca y se lee`);
    }
    // El alta y el equipo.
    ok(/solo mujeres/i.test((await T.frenoViviendaDe('NEG-INMUEBLE', ['Cuartos', 'Solo mujeres']))?.es ?? '') && !(await T.frenoViviendaDe('NEG-HOGAR', ['Solo mujeres'])) && !(await T.frenoViviendaDe('NEG-INMUEBLE', ['Rentas Hazleton', null])), 'el alta y el equipo: solo Bienes Raíces, y dice qué quitar');
    console.log('OK br2-repaso');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
