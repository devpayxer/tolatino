// PR-2a de Profesionales, G (24 dic) · La tarifa del gobierno, siempre a la vista: con su cantidad, o diciendo que va aparte. Por las pantallas y las acciones reales, teléfono y computadora, ES y EN.
// 1. la ficha y la reserva. 2. si cambia mientras miras, no se reserva. 3. el total por escrito y la cita, para el cliente y la oficina. 4. el editor. 5. el aviso del panel no cuenta lo que la oficina ocultó.
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs'); // su ok() escribe cada ✓
const { sql, ok, bien, malo, accion, idDe, op, B, ENT } = X, CAP = ENT.S + '/cap/', { randomUUID } = require('crypto');
(async () => {
  const br = await chromium.launch(), err = [], antes = sql(`select catalog_on from categories where id = 'NEG-PRO'`);
  try {
    sql(`update categories set catalog_on = true where id = 'NEG-PRO'`);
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

    console.log('── 1 · La ficha y la reserva');
    await a.goto(B + `/n/${N.id}?tab=svc`); await ve(a, 'Del catalogo GO'); ok(await hay(a, /MÁS LA TARIFA DEL GOBIERNO/) >= 3, 'los tres que la llevan lo dicen en la lista, también el del catálogo que nadie marcó'); await a.screenshot({ path: CAP + 'pgo-ficha-m.png', fullPage: true });
    await a.getByText('Del catalogo GO', { exact: true }).filter({ visible: true }).first().click(); await ve(a, /no incluye la tarifa del gobierno/); await a.screenshot({ path: CAP + 'pgo-hoja-m.png' }); ok(!(await hay(a, /^TOTAL$/)) && await hay(a, 'SIN LA TARIFA DEL GOBIERNO') >= 1, 'y al abrirlo, sin llamar «total» a ese precio');
    await a.goto(B + `/n/${N.id}?tab=svc`); await a.getByText('Sin tarifa GO', { exact: true }).filter({ visible: true }).first().click(); await ve(a, /PRECIO FIJO/); ok(!(await hay(a, /no incluye la tarifa del gobierno/)), 'el que no la lleva no lo dice');
    const d = await (await br.newContext({ viewport: { width: 1360, height: 900 }, storageState: await a.context().storageState() })).newPage(); d.on('pageerror', (e) => err.push(e.message));
    await d.goto(B + `/n/${N.id}/tramite?s=${T}`); await ve(d, 'Gobierno, aparte, a la agencia'); await ve(d, 'Te dicen cuánto antes de empezar.'); await d.screenshot({ path: CAP + 'pgo-reserva-d.png', fullPage: true }); ok(true, 'computadora: la reserva lo dice antes de enviar'); await d.goto(B + `/n/${N.id}?tab=svc`); await ve(d, 'Del catalogo GO'); ok(!(await hay(d, /El precio dice el total/)) && await hay(d, /Desde \$100 \+ gobierno/) >= 1, 'y la columna no dice que ese precio es el total');
    await d.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await d.goto(B + `/n/${N.id}/tramite?s=${T}`); await ve(d, 'They tell you how much before starting.'); ok(true, 'y en inglés');

    console.log('── 2 · Cambió mientras miraba');
    malo(await pide(T, { fee: 30000, gov: 0, gx: false, una: false }), /El precio cambió/, 'vio que no llevaba: no'); malo(await pide(S, { fee: 15000, gov: 0, gx: true, una: false }), /El precio cambió/, 'vio que llevaba y ya no: no');
    const v = { fee: 30000, gov: 0, gx: true, una: false }; bien(await accion(D, GOV, [N.id, String(T), 41000]), 'la oficina pone cuánto es'); malo(await pide(T, v), /El precio cambió/, 'ya tiene cantidad: se le enseña antes');
    await a.goto(B + `/n/${N.id}?tab=svc`); await ve(a, /\$710/); ok(await hay(a, /HONORARIO \$300 \+ GOBIERNO \$410/) >= 1, 'con la cantidad, la ficha dice el total'); bien(await accion(D, GOV, [N.id, String(T), 0]), 'y la quita');
    bien(await pide(S, { fee: 15000, gov: 0, una: false }), 'la app anterior, que no manda si la lleva, sigue reservando');

    console.log('── 3 · El total por escrito');
    const r = await pide(T, v); bien(r, 'reserva'); const n = r.numero; ok(op(n, `details->>'gx'`) === 'true', 'la cita guarda que la lleva');
    sql(`update operations set status = 'confirmed', confirmed_at = now(), scheduled_at = now() - interval '2 hours' where number = '${n}'`); bien(await accion(D, PASO, [N.id, n, 'consulta']), 'pasó la consulta');
    await D.goto(B + `/panel/${N.id}/hoy?cita=${n}`); await D.screenshot({ path: CAP + 'pgo-panel-m.png', fullPage: true });
    bien(await accion(D, TOT, [N.id, n, { fee: 30000, gov: 0, hours: null, extras: [], motivo: null }]), 'manda el total sin la tarifa');
    await a.goto(B + `/cita/${n}`); await ve(a, /No está en este total/); await a.screenshot({ path: CAP + 'pgo-total-m.png', fullPage: true }); ok(true, 'el cliente lee que no está en el total, antes de aceptar');
    bien(await accion(D, TOT, [N.id, n, { fee: 30000, gov: 41000, hours: null, extras: [], motivo: null }]), 'otra versión con la tarifa'); await a.goto(B + `/cita/${n}`); await ve(a, /\$710/); ok(!(await hay(a, /No está en este total/)), 'con la cantidad, ya no lo dice');
    bien(await accion(D, GOV, [N.id, String(T), 41000]), 'con cantidad'); const r2 = await pide(T, { fee: 30000, gov: 41000, gx: false, una: false }); bien(r2, 'reserva con la cantidad'); const n2 = r2.numero; await a.goto(B + `/cita/${n2}`); await ve(a, 'Para el gobierno'); ok(await hay(a, '$300') >= 1 && await hay(a, '$410') >= 1, 'antes del total, lo de la oficina y lo del gobierno van separados');
    sql(`update operations set status = 'confirmed', confirmed_at = now(), scheduled_at = now() - interval '2 hours' where number = '${n2}'`); bien(await accion(D, PASO, [N.id, n2, 'consulta']), 'pasó'); bien(await accion(D, TOT, [N.id, n2, { fee: 30000, gov: 0, hours: null, extras: [], motivo: null }]), 'total sin ella'); await a.goto(B + `/cita/${n2}`); await ve(a, /No está en este total/); ok(true, 'nació con cantidad y el total la dejó fuera: se dice'); bien(await accion(D, GOV, [N.id, String(T), 0]), 'y la quita');
    sql(`update items set is_free = true, price_cents = 0 where id = ${T}`); malo(await accion(D, GOV, [N.id, String(T), 41000]), /honorario fijo/, 'a uno gratis no se le pone cantidad: seguiría siendo gratis sin serlo'); ok(sql(`select is_free from items where id = ${T}`) === 't', 'y sigue gratis'); sql(`update items set is_free = false, price_cents = 30000 where id = ${T}`);

    console.log('── 4 · El editor de la oficina');
    const abre = async (n) => { await D.goto(B + `/panel/${N.id}/vendes/servicios`); await ve(D, n); await D.getByText(n, { exact: true }).filter({ visible: true }).first().click(); await ve(D, /¿LLEVA TARIFA DEL GOBIERNO\?/); }, chip = (n) => D.getByRole('button', { name: n, exact: true }).filter({ visible: true });
    await abre('Del catalogo GO'); ok(!(await chip('No lleva').count()) && await hay(D, /siempre la lleva/) === 1, 'la del catálogo no se quita'); await D.screenshot({ path: CAP + 'pgo-editor-m.png', fullPage: true });
    await abre('Sin tarifa GO'); await chip('Sí, va aparte').click(); await chip('Guardar').first().click(); for (let k = 0; k < 40 && sql(`select svc_attrs->>'gx' from items where id = ${S}`) !== 'true'; k++) await D.waitForTimeout(250); ok(sql(`select svc_attrs->>'gx' from items where id = ${S}`) === 'true', 'la oficina la marca en uno suyo');
    await a.goto(B + `/n/${N.id}?tab=svc`); await ve(a, 'Sin tarifa GO'); ok(await hay(a, /MÁS LA TARIFA DEL GOBIERNO/) >= 4, 'y su página ya lo dice');

    console.log('── 5 · El aviso del panel');
    sql(`update items set sell = false, svc_attrs = svc_attrs || '{"alta":true}' where id in (${G}, ${C})`); sql(`update items set sell = false where id = ${S}`);
    await D.goto(B + `/panel/${N.id}`); await ve(D, /tus 2 servicios guardados/); ok(true, 'cuenta los dos del alta, no el que ocultó');
    bien(await accion(D, VIS, [N.id, String(G), true]), 'pone uno'); bien(await accion(D, VIS, [N.id, String(G), false]), 'y lo oculta'); await D.goto(B + `/panel/${N.id}`); await ve(D, /servicio.* guardado/); ok(!(await hay(D, /tus 2 servicios guardados/)) && sql(`select svc_attrs ? 'alta' from items where id = ${G}`) === 'f', 'lo que ocultó a propósito ya no se le recuerda');
    ok(sql(`select svc_attrs->>'gx' from items where id = ${G}`) === 'true', 'y conserva su tarifa del gobierno');
    ok(!err.length, 'sin errores en el navegador ' + err.join(' | '));
    console.log('OK pro-gobierno');
  } finally { sql(`update categories set catalog_on = ${antes === 't'} where id = 'NEG-PRO'`); await br.close(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
