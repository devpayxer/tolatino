// PR-2a de Profesionales, F (24 dic; docs/diseno/plan/profesionales-2a.md P4.3 y «Lo que cambió» 10 y 11) · 1. El alta con el catálogo apagado, por la acción REAL de publicar: servicios de verdad, con su
// precio y sin vender; «Publicada» y el panel lo dicen; la oficina pone uno en su página y se puede pedir. 2. Lo guardado al modo viejo pasa una sola vez, sin publicar nada. 3. La Ayuda de un trámite
// contratado, 12 meses; una consulta sola o una cita de una vez, 7 días. 4. El aviso de notario no nombra un estado. Teléfono y computadora, ES y EN.
const { chromium } = require('playwright'), fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs'); // su ok() escribe cada ✓
const { sql, ok, bien, malo, accion, idDe, cita, op, configurar, primero, B, ENT } = X, CAP = ENT.S + '/cap/', { randomUUID } = require('crypto');
(async () => {
  const br = await chromium.launch(), err = [], volver = [], antes = sql(`select catalog_on from categories where id = 'NEG-PRO'`), hechos = [];
  try {
    sql(`update categories set catalog_on = false where id = 'NEG-PRO'`); volver.push(configurar('ayuda_tope_dia', 50));
    const Rosa = await X.persona(br, 'Rosa'), Ana = await X.persona(br, 'Ana'), Olga = await X.persona(br, 'Olga'); for (const p of [Rosa.p, Ana.p]) p.on('pageerror', (e) => err.push(e.message));
    const ve = (p, t) => p.getByText(t).filter({ visible: true }).first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error('no se ve ' + t + ' en ' + p.url() + ' · dice: ' + (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 900)); });
    const filas = (id) => sql(`select (name->>'es') || '|' || svc_kind || '|' || price_cents || '|' || sell || '|' || coalesce(subcategory_id, '-') || '|' || coalesce(svc_attrs->>'mes', '') from items where business_id = '${id}' and module = 'svc' order by sort`).split('\n').filter(Boolean);
    const publica = async (q, nombre, subs, o = {}) => {
      const foto = primero(sql(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', '${q.id}', '/pro-alta-' || gen_random_uuid() || '.jpg', '${q.id}', 'visible') returning id`));
      await q.p.goto(B + '/publica');
      const r = await accion(q.p, idDe('publicar', 'publica/acciones'), [{ v: 2, last: 'H1', reach: 6, started: true, t0: Date.now() - 180000, name: nombre, cat: 'NEG-PRO', subs, own: { lic: ['ptin'], free1: true, video: false }, sel: {}, cust: [], via: 'list', op: 'local',
        addr: '412 N Wyoming St', ref: '', zone: 15, join: null, joinName: '', days: null, tpl: null, cita: false, cover: foto, gallery: [], promo: '', promoOk: false, zip: '18201', ...o }]);
      if (r?.negocio?.id) hechos.push(r.negocio.id); return bien(r, 'publicar').negocio;
    };

    console.log('── 1 · El alta con el catálogo apagado');
    const nom = (id) => sql(`select name->>'es' from subcategories where id = '${id}'`), impuestos = sql(`select v.name->>'es' from subcategorias_vivas v where v.name->>'es' = 'Preparación de impuestos'`);
    const n = await publica(Rosa, `Oficina alta ${X.RUN}`, [nom('NEG-PRO-16'), impuestos], { cust: [{ n: 'Carta de invitación', p: 45, u: 'fijo', dur: 20 }], sel: {} }), F = filas(n.id);
    ok(F.length >= 4 && F.every((f) => f.split('|')[3] === 'false'), `${F.length} servicios de verdad, ninguno sale solo`);
    ok(F.includes(`Impuestos personales|fijo|12000|false|-|`) && F.includes(`Impuestos de negocio|cotiza|25000|false|-|`) && F.includes(`Carta de invitación|fijo|4500|false|-|`), 'con su precio y su forma: fijo, «desde» y lo que escribió');
    ok(F.some((f) => f.startsWith('Consulta|cons|0|')) && sql(`select is_free from items where business_id = '${n.id}' and name->>'es' = 'Consulta'`) === 't', 'la primera consulta gratis queda marcada gratis, como dijo'); ok(F.every((f) => f.split('|')[4] === '-'), 'con varias subcategorías no se adivina la suya');
    ok(sql(`select (category_attrs ? 'items') || '|' || jsonb_array_length(category_attrs->'items_alta') from businesses where id = '${n.id}'`) === `false|${F.length}`, 'lo que dijo queda guardado aparte, sin contarse dos veces');
    ok(n.items === 0 && n.sigue?.some((s) => s.k === 'vender' && !s.ok && s.n === F.length), '«Publicada» dice cuántos le faltan por poner'); ok(sql(`select count(*) from audit_entries where action = 'alta.servicios' and target_id = '${n.id}'`) === '1', 'y queda en la auditoría');
    await Rosa.p.goto(B + '/publica?paso=H1'); await ve(Rosa.p, 'Revisa tus servicios y ponlos en tu página'); await Rosa.p.screenshot({ path: CAP + 'pal-publicada-m.png', fullPage: true });
    const d = await (await br.newContext({ viewport: { width: 1360, height: 900 }, storageState: await Rosa.p.context().storageState() })).newPage(); d.on('pageerror', (e) => err.push(e.message));
    await d.goto(B + `/panel/${n.id}`); const ver = d.getByText(/^Ver las \d+/).filter({ visible: true }); if (await ver.count()) await ver.first().click();
    await ve(d, `Pon en tu página tus ${F.length} servicios guardados`); await d.screenshot({ path: CAP + 'pal-panel-d.png', fullPage: true });
    await d.getByText(`Pon en tu página tus ${F.length} servicios guardados`).filter({ visible: true }).first().click(); await d.waitForURL(/vendes\/servicios/); await ve(d, 'Impuestos personales'); ok(true, 'y desde ahí se llega a ellos');
    await d.screenshot({ path: CAP + 'pal-servicios-d.png', fullPage: true });
    await Ana.p.goto(B + `/n/${n.id}`); ok(!(await Ana.p.getByText('Impuestos personales').filter({ visible: true }).count()), 'la gente no ve ninguno todavía');
    const it = sql(`select id from items where business_id = '${n.id}' and name->>'es' = 'Impuestos personales'`);
    await Olga.p.goto(B + '/'); malo(await accion(Olga.p, idDe('servicioVisible', 'acciones-servicios'), [n.id, it, true]), /./, 'otra persona no los pone'); bien(await accion(d, idDe('servicioVisible', 'acciones-servicios'), [n.id, it, true]), 'ponerlo');
    await Ana.p.goto(B + `/n/${n.id}`); await ve(Ana.p, 'Impuestos personales'); await Ana.p.screenshot({ path: CAP + 'pal-ficha-m.png' }); ok(true, 'puesto en su página, la gente lo ve');
    const a16 = await publica(Olga, `Apostillas alta ${X.RUN}`, [nom('NEG-PRO-16')]); ok(filas(a16.id).length > 0 && filas(a16.id).every((f) => f.split('|')[4] === '-'), 'una oficina que solo apostilla: sin subcategoría, nunca «de una vez» sin querer');
    sql(`update items set sell = true where business_id = '${a16.id}'`); await Olga.p.goto(B + `/panel/${a16.id}`); const c16 = sql(`select count(*) from items where business_id = '${a16.id}' and sell`); ok(Number(c16) >= 3 && !(await Olga.p.getByText(/Agrega 3 o más|servicios guardados/).filter({ visible: true }).count()) && Number(sql(`select perfil_fuerza('${a16.id}')`)) - 12 >= 30, 'y al ponerlos, el panel los cuenta');
    sql(`update items set price_cents = 0, sell = false where id = ${sql(`select min(id) from items where business_id = '${a16.id}' and svc_kind = 'fijo'`)}`); malo(await accion(Olga.p, idDe('servicioVisible', 'acciones-servicios'), [a16.id, sql(`select min(id) from items where business_id = '${a16.id}' and svc_kind = 'fijo'`), true]), /Ponle tu precio/, 'uno sin precio no sale');
    const u20 = await publica(await X.persona(br, 'Tito'), `Solo impuestos ${X.RUN}`, [impuestos]); ok(filas(u20.id).every((f) => f.split('|')[4] === 'NEG-PRO-20'), 'con una sola subcategoría de caso, la suya');

    console.log('── 2 · Lo guardado al modo viejo');
    const pasa = (id) => sql(`select pro_servicios_de_alta('${id}')`), V = X.negocio('NEG-PRO', 'zpal', Ana), pon = (id, j) => sql(`update businesses set subcategory_ids = '{}', category_attrs = '${JSON.stringify({ items: j })}'::jsonb where id = '${id}'`);
    pon(V.id, [{ name: 'Contabilidad mensual', ne: 'Monthly bookkeeping', price: 200, unit: 'mes', dur: 0, desc: '' }, { name: 'Por hora', price: '60', unit: 'hora' }, { name: 'x', price: 5 }, 'roto', { name: 'Consulta', ne: '', price: 50, unit: 'fijo', dur: 9999 }]);
    ok(pasa(V.id) === '3' && filas(V.id).join(';') === 'Contabilidad mensual|fijo|20000|false|-|true;Por hora|hora|0|false|-|;Consulta|cons|5000|false|-|', 'pasa lo que se entiende; un precio que no es un número queda sin precio'); ok(pasa(V.id) === '0' && filas(V.id).length === 3, 'otra vez: nada nuevo');
    const W = X.negocio('NEG-PRO', 'zpal2', Olga); X.servicio(W.id, 'fijo', 1000); pon(W.id, [{ name: 'Viejo', price: 9, unit: 'fijo' }]); ok(pasa(W.id) === '0' && filas(W.id).length === 1, 'quien ya tiene servicios no recibe ninguno');
    const Z = X.negocio('NEG-BELL', 'zpal3', Olga); pon(Z.id, [{ name: 'Corte', price: 9, unit: 'fijo' }]); ok(pasa(Z.id) === '0', 'otra categoría no se toca');

    console.log('── 3 · La Ayuda de un trámite que terminó');
    const PIDE = idDe('ayudaCitaPedir', 'ayuda/acciones'), p = Ana.p, hecho = (dias, paso, det = {}) => { const q = cita(V.id, Ana, 'pro', -60, { status: 'done', paso, det }); sql(`update operations set scheduled_at = now() - interval '${dias} days', done_at = now() - interval '${dias} days', updated_at = now() - interval '${dias} days' where number = '${q}'`); return q; };
    const pide = (q) => accion(p, PIDE, [q, { reason: 'trato', wants: 'avis', body: 'Me llegó una multa por presentarlo tarde.', fotos: [] }]);
    await p.goto(B + '/'); bien(await pide(hecho(330, 'done')), 'a los 11 meses'); ok(true, 'un trámite que terminó hace 11 meses: sí'); bien(await pide(hecho(330, 'sinterminar')), 'sinterminar'); ok(true, 'y uno que la oficina dejó sin terminar: sí');
    const tarde = hecho(400, 'done'); malo(await pide(tarde), /hasta 12 meses después/, 'a los 13 meses: no'); malo(await pide(hecho(10, 'nohire')), /hasta 7 días/, 'solo la consulta, a los 10 días: no'); malo(await pide(hecho(10, 'done', { camino: 'una_vez' })), /hasta 7 días/, 'una cita de una vez, a los 10 días: no');
    await p.goto(B + `/cita/${tarde}/ayuda`); await ve(p, 'La ayuda con un trámite se pide hasta 12 meses después de que terminó.'); await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await p.goto(B + `/cita/${tarde}/ayuda`); await ve(p, 'Help with a case can be asked up to 12 months after it ended.'); ok(true, 'la pantalla dice el plazo, en español y en inglés');
    const viva = hecho(330, 'done'); await p.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]); await p.goto(B + `/cita/${viva}/ayuda`); await ve(p, /Cobró más del total/); await p.screenshot({ path: CAP + 'pal-ayuda-m.png', fullPage: true }); ok(true, 'y a los 11 meses enseña los motivos');
    volver.push(configurar('pro_ayuda_meses', 2)); malo(await pide(viva), /hasta 2 meses/, 'el plazo es el de Configuración');

    console.log('── 4 · El aviso de notario');
    const datos = fs.readFileSync(ENT.RAIZ + '/apps/web/lib/onb/datos.ts', 'utf8'); ok(datos.includes("'Un notario público no puede dar consejo legal ni de inmigración.', 'A notary public cannot give legal or immigration advice.'"), 'vale en todos los estados, sin nombrar uno');
    // PR-2a G · La tarifa del gobierno, siempre a la vista (con su cantidad, o diciendo que va aparte), con la categoría encendida: ficha, reserva, total por escrito, editor, y el aviso del panel sin lo que la oficina ocultó.
    sql(`update categories set catalog_on = true where id = 'NEG-PRO'`);
    {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), a = Ana.p, D = Dora.p; for (const p of [a, D]) p.on('pageerror', (e) => err.push(e.message));
    const N = X.negocio('NEG-PRO', 'zpgo', Dora); sql(`insert into business_stats_cache (business_id, plan) values ('${N.id}', 'pro') on conflict (business_id) do update set plan = 'pro'`); sql(`update businesses set subcategory_ids = '{NEG-PRO-24}' where id = '${N.id}'`);
    const tpl = sql(`select id from service_templates where 'gobierno' = any(marks) and svc_kind = 'fijo' and subcategory_id = 'NEG-PRO-24' order by sort limit 1`);
    const sec = sql(`insert into item_sections (business_id, module, name, sort) values ('${N.id}', 'svc', '{"es":"Tramites GO","en":"Cases GO"}', 0) returning id`).split('\n')[0];
    const svc = (k, cents, n, at = {}, t = null) => { const i = X.servicio(N.id, k, cents); sql(`update items set name = '{"es":"${n}","en":"${n}"}', svc_attrs = '${JSON.stringify(at)}', template_id = ${t ?? 'null'}, subcategory_id = 'NEG-PRO-24', section_id = ${sec} where id = ${i}`); return i; };
    const T = svc('fijo', 30000, 'Del catalogo GO', {}, tpl), G = svc('fijo', 20000, 'Lo dijo GO', { gx: true }), C = svc('cotiza', 10000, 'Cotiza GO', { gx: true }), S = svc('fijo', 15000, 'Sin tarifa GO');
    const ve = (p, t) => p.getByText(t).filter({ visible: true }).first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error('no se ve ' + t + ' en ' + p.url() + ' · dice: ' + (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 900)); });
    const hay = (p, t) => p.getByText(t).filter({ visible: true }).count();
    await a.goto(B + '/'); await D.goto(B + `/panel/${N.id}/hoy`);
    const PEDIR = idDe('pedirTramite', 'tramite/acciones'), PASO = idDe('proPaso', 'acciones-total'), TOT = idDe('totalMandar', 'acciones-total'), GOV = idDe('govGuardar', 'acciones-salud-pro'), VIS = idDe('servicioVisible', 'acciones-servicios');
    let hora = 540; const pide = (s, visto) => accion(a, PEDIR, [N.id, { svc: String(s), visto, vistoGratis: false, con: 'any', i: 2, m: (hora += 60), modo: 'oficina', sit: null, nota: '', sms: true, clave: randomUUID() }]);

    console.log('── 5 · La ficha y la reserva');
    await a.goto(B + `/n/${N.id}?tab=svc`); await ve(a, 'Del catalogo GO'); ok(await hay(a, /MÁS LA TARIFA DEL GOBIERNO/) >= 3, 'los tres que la llevan lo dicen en la lista, también el del catálogo que nadie marcó'); await a.screenshot({ path: CAP + 'pgo-ficha-m.png', fullPage: true });
    await a.getByText('Del catalogo GO', { exact: true }).filter({ visible: true }).first().click(); await ve(a, /no incluye la tarifa del gobierno/); await a.screenshot({ path: CAP + 'pgo-hoja-m.png' }); ok(!(await hay(a, /^TOTAL$/)) && await hay(a, 'SIN LA TARIFA DEL GOBIERNO') >= 1, 'y al abrirlo, sin llamar «total» a ese precio');
    await a.goto(B + `/n/${N.id}?tab=svc`); await a.getByText('Sin tarifa GO', { exact: true }).filter({ visible: true }).first().click(); await ve(a, /PRECIO FIJO/); ok(!(await hay(a, /no incluye la tarifa del gobierno/)), 'el que no la lleva no lo dice');
    const d = await (await br.newContext({ viewport: { width: 1360, height: 900 }, storageState: await a.context().storageState() })).newPage(); d.on('pageerror', (e) => err.push(e.message));
    await d.goto(B + `/n/${N.id}/tramite?s=${T}`); await ve(d, 'Gobierno, aparte, a la agencia'); await ve(d, 'Te dicen cuánto antes de empezar.'); await d.screenshot({ path: CAP + 'pgo-reserva-d.png', fullPage: true }); ok(true, 'computadora: la reserva lo dice antes de enviar'); await d.goto(B + `/n/${N.id}?tab=svc`); await ve(d, 'Del catalogo GO'); ok(!(await hay(d, /El precio dice el total/)) && await hay(d, /Desde \$100 \+ gobierno/) >= 1, 'y la columna no dice que ese precio es el total');
    await d.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await d.goto(B + `/n/${N.id}/tramite?s=${T}`); await ve(d, 'They tell you how much before starting.'); ok(true, 'y en inglés');

    console.log('── 6 · Cambió mientras miraba');
    malo(await pide(T, { fee: 30000, gov: 0, gx: false, una: false }), /El precio cambió/, 'vio que no llevaba: no'); malo(await pide(S, { fee: 15000, gov: 0, gx: true, una: false }), /El precio cambió/, 'vio que llevaba y ya no: no');
    const v = { fee: 30000, gov: 0, gx: true, una: false }; bien(await accion(D, GOV, [N.id, String(T), 41000]), 'la oficina pone cuánto es'); malo(await pide(T, v), /El precio cambió/, 'ya tiene cantidad: se le enseña antes');
    await a.goto(B + `/n/${N.id}?tab=svc`); await ve(a, /\$710/); ok(await hay(a, /HONORARIO \$300 \+ GOBIERNO \$410/) >= 1, 'con la cantidad, la ficha dice el total'); bien(await accion(D, GOV, [N.id, String(T), 0]), 'y la quita');
    bien(await pide(S, { fee: 15000, gov: 0, una: false }), 'la app anterior, que no manda si la lleva, sigue reservando');

    console.log('── 7 · El total por escrito');
    const r = await pide(T, v); bien(r, 'reserva'); const n = r.numero; ok(op(n, `details->>'gx'`) === 'true', 'la cita guarda que la lleva');
    sql(`update operations set status = 'confirmed', confirmed_at = now(), scheduled_at = now() - interval '2 hours' where number = '${n}'`); bien(await accion(D, PASO, [N.id, n, 'consulta']), 'pasó la consulta');
    await D.goto(B + `/panel/${N.id}/hoy?cita=${n}`); await D.screenshot({ path: CAP + 'pgo-panel-m.png', fullPage: true });
    bien(await accion(D, TOT, [N.id, n, { fee: 30000, gov: 0, hours: null, extras: [], motivo: null }]), 'manda el total sin la tarifa');
    await a.goto(B + `/cita/${n}`); await ve(a, /No está en este total/); await a.screenshot({ path: CAP + 'pgo-total-m.png', fullPage: true }); ok(true, 'el cliente lee que no está en el total, antes de aceptar');
    bien(await accion(D, TOT, [N.id, n, { fee: 30000, gov: 41000, hours: null, extras: [], motivo: null }]), 'otra versión con la tarifa'); await a.goto(B + `/cita/${n}`); await ve(a, /\$710/); ok(!(await hay(a, /No está en este total/)), 'con la cantidad, ya no lo dice');
    bien(await accion(D, GOV, [N.id, String(T), 41000]), 'con cantidad'); const r2 = await pide(T, { fee: 30000, gov: 41000, gx: false, una: false }); bien(r2, 'reserva con la cantidad'); const n2 = r2.numero; await a.goto(B + `/cita/${n2}`); await ve(a, 'Para el gobierno'); ok(await hay(a, '$300') >= 1 && await hay(a, '$410') >= 1, 'antes del total, lo de la oficina y lo del gobierno van separados');
    sql(`update operations set status = 'confirmed', confirmed_at = now(), scheduled_at = now() - interval '2 hours' where number = '${n2}'`); bien(await accion(D, PASO, [N.id, n2, 'consulta']), 'pasó'); bien(await accion(D, TOT, [N.id, n2, { fee: 30000, gov: 0, hours: null, extras: [], motivo: null }]), 'total sin ella'); await a.goto(B + `/cita/${n2}`); await ve(a, /No está en este total/); ok(true, 'nació con cantidad y el total la dejó fuera: se dice'); bien(await accion(D, GOV, [N.id, String(T), 0]), 'y la quita');
    sql(`update items set is_free = true, price_cents = 0 where id = ${T}`); malo(await accion(D, GOV, [N.id, String(T), 41000]), /honorario fijo/, 'a uno gratis no se le pone cantidad: seguiría siendo gratis sin serlo'); ok(sql(`select is_free from items where id = ${T}`) === 't', 'y sigue gratis'); sql(`update items set is_free = false, price_cents = 30000 where id = ${T}`);

    const cuerpo = (tpl, num) => sql(`select body from notifications where tpl = '${tpl}' and ref_id = '${num}' order by created_at desc limit 1`);
    ok(/\$300 más la tarifa del gobierno/.test(cuerpo('pro_total', n2)), 'el aviso «te mandaron el total» dice que falta la tarifa'); ok(/\$710\b/.test(cuerpo('pro_total', n)) && !/más la tarifa/.test(cuerpo('pro_total', n)), 'y con la tarifa dentro, no');

    console.log('── 7b · Las preguntas del trámite');
    await a.goto(B + `/n/${N.id}/tramite?s=${T}`); const q1 = a.getByLabel(/¿QUÉ NOMBRE QUIERES USAR PARA TU NEGOCIO\?/).filter({ visible: true }); await q1.first().fill('Panaderia Zpgo'); await a.screenshot({ path: CAP + 'pre-pedir-m.png', fullPage: true });
    const toca = (p, t) => p.getByRole('button', { name: t, exact: true }).filter({ visible: true }).first().click(); await toca(a, 'Continuar'); await a.locator('[role=radio][aria-label$="M"]:not([aria-disabled]):visible').last().click(); await toca(a, 'Continuar'); await toca(a, 'Enviar solicitud'); await a.waitForURL(/\/cita\/C-/); const n3 = a.url().match(/C-\d+/)[0];
    ok(sql(`select (p.answers_enc is not null and o.customer_answers is null and position('Panaderia' in o.details::text) = 0)::text from op_private p join operations o on o.id = p.operation_id where o.number = '${n3}'`) === 'true', 'la pide desde su teléfono y la respuesta queda cifrada');
    await D.goto(B + `/panel/${N.id}/hoy?det=cita:${n3}`); await ve(D, 'Panaderia Zpgo'); await ve(D, /SUS RESPUESTAS · PRIVADAS/); await D.screenshot({ path: CAP + 'pre-panel-m.png', fullPage: true }); ok(true, 'la oficina la lee con su pregunta');
    ok(!sql(`select coalesce(string_agg(body, ' '), '') from notifications where ref_id = '${n3}'`).includes('Panaderia'), 'y ningún aviso la lleva');
    await d.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await d.goto(B + `/n/${N.id}/tramite?s=${T}`); await ve(d, /WHAT NAME DO YOU WANT TO USE/); await d.screenshot({ path: CAP + 'pre-pedir-d.png' }); ok(true, 'computadora, en inglés');
    sql(`update operations set status = 'done', status_detail = 'done', done_at = now() where number = '${n2}'`); sql(`update written_totals set status = 'accepted', accepted_at = now() where operation_id = (select id from operations where number = '${n2}') and version = (select max(version) from written_totals where operation_id = (select id from operations where number = '${n2}'))`);
    await a.goto(B + `/n/${N.id}/resena?pedido=${n2}`); await ve(a, /\$300 más la tarifa del gobierno/); ok(true, 'la reseña dice que ese total no la incluye');
    sql(`insert into reviews (business_id, city_id, user_id, operation_id, src, stars, body, lang, facts) select business_id, city_id, user_id, id, 'cita', 5, 'Muy claros con el tramite, todo por escrito zpgo.', 'es', '{"tot":30000,"hired":true,"sinGob":true}' from operations where number = '${n2}'`);
    await a.goto(B + `/n/${N.id}?tab=rev`); await ve(a, 'todo por escrito zpgo'); await ve(a, /Total por escrito: \$300 más la tarifa del gobierno/); await a.getByText('todo por escrito zpgo').filter({ visible: true }).first().scrollIntoViewIfNeeded(); await a.screenshot({ path: CAP + 'pre-resena-m.png' }); ok(true, 'y publicada, también lo leen los demás');

    console.log('── 7b-2 · La tarifa del gobierno: aparte, ya incluida o no lleva (1188)');
    const r5 = await pide(T, { fee: 30000, gov: 41000, gx: false, una: false }); const conG = r5.ok ? r5 : await pide(T, { fee: 30000, gov: 0, gx: true, una: false }); bien(conG, 'otra consulta'); const n5 = conG.numero, tV = (c) => sql(`select ${c} from written_totals t join operations o on o.id = t.operation_id where o.number = '${n5}' order by t.version desc limit 1`), tot5 = (x) => accion(D, TOT, [N.id, n5, { fee: 71000, gov: 0, hours: null, extras: [], motivo: null, ...x }]);
    sql(`update operations set status = 'confirmed', confirmed_at = now(), scheduled_at = now() - interval '2 hours' where number = '${n5}'`); bien(await accion(D, PASO, [N.id, n5, 'consulta']), 'pasó');
    malo(await tot5({ como: 'gratis' }), /aparte, ya está incluida o no lleva/, 'una marca que no existe no entra'); malo(await tot5({ como: 'incluida', gov: 41000 }), /solo si la tarifa del gobierno va aparte/, 'incluida no se suma'); malo(await tot5({ como: 'no', gobIn: 100 }), /enteros/, 'sin tarifa no hay cantidad'); malo(await tot5({ como: 'incluida', gobIn: 72000 }), /más que tu honorario/, 'ni pasa del honorario');
    await D.goto(B + `/panel/${N.id}/hoy?det=cita:${n5}`); await ve(D, /Y LA TARIFA DEL GOBIERNO/); const bt = (n) => D.getByRole('button', { name: n, exact: true }).filter({ visible: true }).first(), lb = (n) => D.getByLabel(n, { exact: true }).filter({ visible: true }).first();
    await lb('TU HONORARIO').fill('710'); await bt('Ya incluida').click(); await lb('CUÁNTO DE TU HONORARIO ES LA TARIFA · OPCIONAL').fill('410'); await ve(D, /Total por escrito: \$710 .*con la tarifa del gobierno dentro \$410/); await D.getByText('¿Y LA TARIFA DEL GOBIERNO?').filter({ visible: true }).first().scrollIntoViewIfNeeded(); await D.screenshot({ path: CAP + 'gob-panel-m.png' });
    await bt('Mandar el total por escrito').click(); for (let k = 0; k < 40 && tV('t.gov_como') !== 'incluida'; k++) await D.waitForTimeout(250);
    ok(tV(`t.gov_como || '/' || t.gov_cents || '/' || t.gov_in_cents || '/' || t.total_cents`) === 'incluida/0/41000/71000', 'la oficina marca «Ya incluida»: el total no sube');
    ok(/\$710, incluye la tarifa del gobierno \(\$410\)/.test(cuerpo('pro_total', n5)), 'el aviso lo dice');
    await a.goto(B + `/cita/${n5}`); await ve(a, /Ya va dentro del honorario/); ok(!(await hay(a, /No está en este total/)) && !(await hay(a, /lo del gobierno, a la agencia/)), 'y el cliente ya no lee que va aparte'); await a.getByText(/Ya va dentro del honorario/).filter({ visible: true }).first().scrollIntoViewIfNeeded(); await a.screenshot({ path: CAP + 'gob-cita-m.png' });
    await a.getByRole('button', { name: 'Aceptar y contratar' }).filter({ visible: true }).first().click(); await ve(a, /incluye la tarifa del gobierno \(\$410\)/); ok(sql(`select total_cents from operations where number = '${n5}'`) === '71000', 'contratado: paga $710 a la oficina');
    malo(await tot5({ como: 'incluida', gobIn: 41000, motivo: 'gobierno' }), /mismo total/, 'mandar lo mismo no es un cambio'); bien(await tot5({ como: 'no', motivo: 'gobierno' }), 'cambia a «No lleva»'); await a.goto(B + `/cita/${n5}`); await ve(a, /no lleva tarifa del gobierno/); ok(await hay(a, /\$710, incluye la tarifa del gobierno/) >= 1, 've juntos lo que aceptó y lo nuevo');
    let fijo = ''; try { sql(`update written_totals set gov_como = 'aparte' where status = 'sent' and operation_id = (select id from operations where number = '${n5}')`); } catch (e) { fijo = String(e.stderr || e); } ok(/no se cambia/.test(fijo), 'un total mandado tampoco cambia en esto');
    sql(`update operations set status = 'done', status_detail = 'done', done_at = now() where number = '${n5}'`); await a.goto(B + `/n/${N.id}/resena?pedido=${n5}`); await ve(a, /\$710, incluye la tarifa del gobierno \(\$410\)/); ok(true, 'la reseña también');
    sql(`insert into reviews (business_id, city_id, user_id, operation_id, src, stars, body, lang, facts) select business_id, city_id, user_id, id, 'cita', 5, 'Todo incluido como dijeron, zpgo.', 'es', '{"tot":71000,"hired":true,"gobIn":41000}' from operations where number = '${n5}'`); await d.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await d.goto(B + `/n/${N.id}?tab=rev`); await ve(d, /Written total: \$710, includes the government fee \(\$410\)/); ok(true, 'y publicada, en inglés y en computadora'); await d.screenshot({ path: CAP + 'gob-resena-d.png' });

    console.log('── 7c · Las opciones del servicio');
    sql(`update items set svc_opts = '[{"t":{"es":"Para quién","en":"For whom"},"o":[{"n":{"es":"Individual","en":"Single"},"p":0,"m":0},{"n":{"es":"Pareja","en":"Couple"},"p":10000,"m":30}]}]' where id = ${T}`);
    await a.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]); await a.goto(B + `/n/${N.id}?tab=svc&s=${T}`); await ve(a, 'Desde $300'); await a.getByText('Del catalogo GO').filter({ visible: true }).first().click(); await ve(a, /LO ELIGES AL PEDIR/); await ve(a, /Pareja \(\+\$100\)/); await a.waitForTimeout(400); await a.screenshot({ path: CAP + 'opc-hoja-m.png' }); ok(true, 'la ficha dice «Desde» y qué se elige');
    await a.goto(B + `/n/${N.id}/tramite?s=${T}`); await ve(a, /ELIGE: PARA QUIÉN/); await a.getByRole('radio', { name: /Pareja/ }).filter({ visible: true }).first().click(); await a.screenshot({ path: CAP + 'opc-pedir-m.png', fullPage: true }); await toca(a, 'Continuar'); await a.locator('[role=radio][aria-label$="M"]:not([aria-disabled]):visible').last().click(); await toca(a, 'Continuar'); await ve(a, '$400'); await a.screenshot({ path: CAP + 'opc-revisa-m.png', fullPage: true });
    await toca(a, 'Enviar solicitud'); await a.waitForURL(/\/cita\/C-/); const n4 = a.url().match(/C-\d+/)[0]; ok(sql(`select (details->>'honorario') || '/' || duration_min || '/' || (details->'opts'->0->'o'->>'es') from operations where number = '${n4}'`) === `40000/${Number(sql(`select greatest(15, duration_min) from items where id = ${T}`)) + 30}/Pareja`, 'pide «Pareja»: $400 y 30 minutos más'); await ve(a, /Pareja/);
    await D.goto(B + `/panel/${N.id}/hoy?det=cita:${n4}`); await ve(D, /Para quién: Pareja/); await D.screenshot({ path: CAP + 'opc-panel-m.png', fullPage: true }); ok(true, 'la oficina ve qué eligió');
    await d.goto(B + `/n/${N.id}/tramite?s=${T}`); await d.getByRole('radio', { name: /Couple/ }).filter({ visible: true }).first().click(); await ve(d, '$400'); await d.screenshot({ path: CAP + 'opc-pedir-d.png' }); ok(await d.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'computadora, en inglés');
    sql(`update items set svc_opts = svc_opts || '[{"t":{"es":"Entrega","en":"Delivery"},"o":[{"n":{"es":"Normal","en":"Normal"},"p":0,"m":0},{"n":{"es":"Hoy","en":"Today"},"p":5000,"m":0}]}]' where id = ${T}`);
    await d.locator('[role=radio][aria-label$="M"]:not([aria-disabled]):visible').last().click(); await d.getByRole('button', { name: 'Send request', exact: true }).filter({ visible: true }).first().click(); await ve(d, 'Choose this service’s options'); await ve(d, 'Delivery');
    await d.getByRole('radio', { name: /Couple/ }).filter({ visible: true }).first().click(); await d.getByRole('radio', { name: /Today/ }).filter({ visible: true }).first().click(); await ve(d, '$450'); ok(true, 'si la oficina agrega otra opción mientras miraba, se le pide y se puede elegir'); sql(`update items set svc_opts = '[]' where id = ${T}`);

    console.log('── 8 · El editor de la oficina');
    const abre = async (n) => { await D.goto(B + `/panel/${N.id}/vendes/servicios`); await ve(D, n); await D.getByText(n, { exact: true }).filter({ visible: true }).first().click(); await ve(D, /¿LLEVA TARIFA DEL GOBIERNO\?/); }, chip = (n) => D.getByRole('button', { name: n, exact: true }).filter({ visible: true });
    await abre('Del catalogo GO'); ok(!(await chip('No lleva').count()) && await hay(D, /siempre la lleva/) === 1, 'la del catálogo no se quita'); await D.screenshot({ path: CAP + 'pgo-editor-m.png', fullPage: true });
    await abre('Sin tarifa GO'); await chip('Sí, va aparte').click(); await chip('Guardar').first().click(); for (let k = 0; k < 40 && sql(`select svc_attrs->>'gx' from items where id = ${S}`) !== 'true'; k++) await D.waitForTimeout(250); ok(sql(`select svc_attrs->>'gx' from items where id = ${S}`) === 'true', 'la oficina la marca en uno suyo');
    await a.goto(B + `/n/${N.id}?tab=svc`); await ve(a, 'Sin tarifa GO'); ok(await hay(a, /MÁS LA TARIFA DEL GOBIERNO/) >= 4, 'y su página ya lo dice');

    console.log('── 9 · El aviso del panel');
    sql(`update items set sell = false, svc_attrs = svc_attrs || '{"alta":true}' where id in (${G}, ${C})`); sql(`update items set sell = false where id = ${S}`);
    await D.goto(B + `/panel/${N.id}`); await ve(D, /tus 2 servicios guardados/); ok(true, 'cuenta los dos del alta, no el que ocultó');
    bien(await accion(D, VIS, [N.id, String(G), true]), 'pone uno'); bien(await accion(D, VIS, [N.id, String(G), false]), 'y lo oculta'); await D.goto(B + `/panel/${N.id}`); await ve(D, /servicio.* guardado/); ok(!(await hay(D, /tus 2 servicios guardados/)) && sql(`select svc_attrs ? 'alta' from items where id = ${G}`) === 'f', 'lo que ocultó a propósito ya no se le recuerda');
    ok(sql(`select svc_attrs->>'gx' from items where id = ${G}`) === 'true', 'y conserva su tarifa del gobierno');
    }
    ok(!err.length, 'sin errores en el navegador ' + err.slice(0, 2).join(' · '));
    console.log('OK pro-alta');
  } finally { sql(`update categories set catalog_on = ${antes === 't'} where id = 'NEG-PRO'`); for (const v of volver.reverse()) if (typeof v === 'function') v(); for (const h of hechos) sql(`update businesses set status = 'suspended' where id = '${h}'`); X.limpiar?.(); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
