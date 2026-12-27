// PR-2a de Profesionales, D (24 dic; docs/diseno/plan/profesionales-2a.md P1 y P2) · El camino como dato y las citas de una vez, con dinero, permisos y carreras. Por las acciones REALES del servidor y las
// pantallas del cliente, del panel y del Super Admin, en teléfono y computadora, ES y EN. En orden: 1. qué es de una vez. 2. reservar al precio que vio. 3. «Ya se hizo». 4. no pasa por el total.
// 5. «No llegó» / «Sí estuve» y «Sí se hizo». 6. un caso sigue igual. 7. el Super Admin y la base.
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs'); // su ok() escribe cada ✓
const { sql, ok, bien, malo, accion, idDe, cita, op, est, aviso, avisos, deOp, configurar, B, ENT } = X, CAP = ENT.S + '/cap/', { randomUUID } = require('crypto');
// Seguridad · S-99 · «Abrir con motivo», fila por fila y con los botones de verdad, hasta que `listo` diga que ya está.
const conMotivo = async (p, listo, max = 20) => {
  const bot = () => p.getByRole('button', { name: 'Abrir con motivo' }).filter({ visible: true }), si = p.getByRole('button', { name: 'Abrir', exact: true }).filter({ visible: true });
  for (let i = 0; i < max && !(await listo()); i++) {
    const k = await bot().count(); if (!k) break;
    await bot().first().click(); await p.getByText('La persona pidió ayuda y hay que revisar su caso.').filter({ visible: true }).first().click(); await si.first().click();
    let ya = false; for (let j = 0; j < 80 && !ya; j++) { ya = !(await si.count()) && (await bot().count()) === k - 1; if (!ya) await new Promise((r) => setTimeout(r, 250)); }
    if (!ya) throw new Error('ASSERT abrir con motivo no abrió la fila');
  }
  for (let j = 0; j < 40 && !(await listo()); j++) await new Promise((r) => setTimeout(r, 250)); // la última tarda en volver a pintarse
  return listo();
};
(async () => {
  const br = await chromium.launch(), err = [], volver = [], antes = sql(`select catalog_on from categories where id = 'NEG-PRO'`), camino = sql(`select path from subcategory_profiles where subcategory_id = 'NEG-PRO-16'`);
  try {
    sql(`update categories set catalog_on = true where id = 'NEG-PRO'`); volver.push(configurar('ayuda_tope_dia', 50));
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), Otra = await X.persona(br, 'Olga'), Mira = await X.persona(br, 'Mira');
    const N = X.negocio('NEG-PRO', 'zpca', Dora), N2 = X.negocio('NEG-PRO', 'zpca2', Otra); sql(`insert into business_stats_cache (business_id, plan) values ('${N.id}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
    sql(`update businesses set phone = '+15705550187', subcategory_ids = '{NEG-PRO-16}' where id = '${N.id}'`); X.miembro(N.id, 'Mira Sola', { uid: Mira.id, acc: 'cat' });
    const svc = (k, cents, sub, at = {}, n = 'Apostilla CN') => { const i = X.servicio(N.id, k, cents); sql(`update items set name = '{"es":"${n}","en":"Apostille CN"}', subcategory_id = ${sub ? `'${sub}'` : 'null'}, svc_attrs = '${JSON.stringify(at)}' where id = ${i}`); return i; };
    const S = svc('fijo', 6000, 'NEG-PRO-16', { gov: 1500 }), S0 = svc('fijo', 6000, null, {}, 'Sin sub CN'), SC = svc('cotiza', 6000, 'NEG-PRO-16', {}, 'Cotiza CN'), SM = svc('fijo', 6000, 'NEG-PRO-16', { mes: true }, 'Por mes CN'), SK = svc('fijo', 6000, 'NEG-PRO-10', {}, 'De caso CN');
    const a = Ana.p, D = Dora.p; for (const p of [a, D]) p.on('pageerror', (e) => err.push(e.message));
    const ve = (p, t) => p.getByText(t).filter({ visible: true }).first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error('no se ve ' + t + ' en ' + p.url() + ' · dice: ' + (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 900)); });
    const hay = (p, t) => p.getByText(t).filter({ visible: true }).count(), bot = (p, n) => p.getByRole('button', { name: n }).filter({ visible: true });
    await a.goto(B + '/'); await D.goto(B + `/panel/${N.id}/hoy`); await Otra.p.goto(B + `/panel/${N2.id}/hoy`); await Mira.p.goto(B + '/');
    const PEDIR = idDe('pedirTramite', 'tramite/acciones'), PASO = idDe('proPaso', 'acciones-total'), TOT = idDe('totalMandar', 'acciones-total'), CASO = idDe('casoAccion', 'cita/[num]/acciones'), FLU = idDe('citaResponder', 'acciones-citas');
    let hora = 540; const pide = (s, visto, o = {}) => accion(a, PEDIR, [N.id, { svc: String(s), ...(visto ? { visto } : {}), vistoGratis: false, con: 'any', i: 2, m: (hora += 60), modo: 'oficina', sit: null, nota: '', sms: true, clave: randomUUID(), ...o }]);
    const V = { total: 6000, gov: 1500, una: true }, caso = { total: 6000, gov: 0, una: false }, paso = (n, q, p = D, b = N) => accion(p, PASO, [b.id, n, q]), flujo = (n, q) => accion(D, FLU, [N.id, n, q, null, null]), cli = (n, q, x) => accion(a, CASO, [n, q, ...(x ? [x] : [])]);
    const deja = (n) => sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number = '${n}'`), cam = (r) => op(r.numero, `(details->>'camino') || '|' || total_cents`);

    console.log('── 1 · Qué es de una vez');
    for (const [s, n] of [[S0, 'sin subcategoría'], [SC, 'se cotiza'], [SM, 'por mes'], [SK, 'de otra subcategoría']]) { const r = await pide(s, caso); bien(r, n); ok(cam(r) === 'caso|0', `${n}: es un caso`); deja(r.numero); }
    sql(`update categories set catalog_on = false where id = 'NEG-PRO'`); let r = await pide(S, { ...V, una: false }); bien(r, 'apagada'); ok(cam(r) === 'caso|0', 'con la categoría apagada, todo es un caso'); deja(r.numero); sql(`update categories set catalog_on = true where id = 'NEG-PRO'`);

    console.log('── 2 · Reservar al precio que vio');
    malo(await pide(S), /El precio cambió/, 'sin decir el precio que vio: no'); malo(await pide(S, { ...V, total: 5000 }), /el precio ahora es \$60/, 'otro honorario: no'); malo(await pide(S, { ...V, gov: 0 }), /El precio cambió/, 'otra tarifa del gobierno: no');
    malo(await pide(S, { ...V, una: false }), /El precio cambió/, 'la vio como un caso: no'); malo(await pide(SK, { ...caso, una: true }), /El precio cambió/, 'la vio de una vez y es un caso: no');
    { const [total, gov] = sql(`select price_cents || ' ' || coalesce(svc_attrs->>'gov', '0') from items where id = ${SK}`).split(' ').map(Number); malo(await pide(SK, { ...caso, una: false, total, gov: gov + 100 }), /El precio cambió/, 'un caso con otra tarifa del gobierno: no'); malo(await pide(SK, { ...caso, una: false, total: total - 100, gov }), /el precio ahora es/, 'un caso que subió: no'); malo(await pide(S, { ...V, total: 9000 }), /El precio cambió/, 'de una vez y más barato: también lo ve antes, es su acuerdo'); }
    await a.goto(B + `/n/${N.id}?tab=svc`); await a.getByText('Apostilla CN', { exact: true }).filter({ visible: true }).first().click(); await ve(a, /Cita de una vez: ese día se hace/); await a.screenshot({ path: CAP + 'pca-hoja-m.png' });
    const d = await (await a.context().browser().newContext({ viewport: { width: 1360, height: 900 }, storageState: await a.context().storageState() })).newPage(); d.on('pageerror', (e) => err.push(e.message));
    await d.goto(B + `/n/${N.id}/tramite?s=${S}`); await ve(d, '¿CÓMO QUIERES LA CITA?'); ok(!(await hay(d, /total por escrito|TU CONSULTA|QUÉ PASA CON TU TRÁMITE/i)), 'computadora: la reserva no habla de total por escrito ni de tu trámite'); await d.screenshot({ path: CAP + 'pca-reserva-d.png', fullPage: true });
    await a.goto(B + `/n/${N.id}/tramite?s=${S}`); await bot(a, 'Continuar').click(); await a.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /^\s*\d{1,2}:\d{2} (AM|PM)\s*$/ }).filter({ visible: true }).last().click(); await bot(a, 'Continuar').click(); await ve(a, 'Pagas a la oficina.');
    sql(`update items set price_cents = 7000 where id = ${S}`); await bot(a, 'Enviar solicitud').click(); await ve(a, /el precio ahora es \$70 \(viste \$60\)/); await ve(a, '$85'); ok(true, 'cambió mientras miraba: no se reserva y ve el nuevo ($70 + $15)');
    await a.screenshot({ path: CAP + 'pca-reserva-m.png', fullPage: true }); await bot(a, 'Enviar solicitud').click(); await a.waitForURL(/\/cita\/C-/); const u = a.url().match(/C-\d+/)[0]; 
    ok(op(u, `(details->>'camino') || '|' || total_cents || '|' || (details->>'gov')`) === 'una_vez|7000|1500', 'guarda su camino, el honorario y, aparte, lo del gobierno');
    ok(avisos(u, 'biz_pro_una_cita') >= 1 && avisos(u, 'biz_pro_cita') === 0 && !/Apostilla|\{\w+\}/.test(aviso(u, 'biz_pro_una_cita')) && sql(`select string_agg(sms_mode, ',') from notif_templates where key in ('biz_pro_una_cita', 'biz_pro_una_cx')`) === 'sin_push,sin_push', 'la oficina recibe su aviso, sin decir para qué es'); deja(u);

    console.log('── 3 · «Ya se hizo»');
    const DET = { modo: 'oficina', camino: 'una_vez', k: 'fijo', honorario: 6000, gov: 1500, legal: true, svc: { es: 'Apostilla CN', en: 'Apostille CN' }, precio: { es: '$75', en: '$75' } }, una = (at, o = {}) => cita(N.id, Ana, 'pro', at, { total: 6000, ...o, det: DET });
    malo(await paso(una(120), 'hecha'), /Todavía no es la hora/, 'antes de su hora: no');
    let q = una(-60); malo(await paso(q, 'hecha', Otra.p, N2), /no existe/, 'otra oficina: no'); malo(await paso(q, 'hecha', Mira.p), /./, 'quien no lleva las citas: no'); malo(await accion(a, PASO, [N.id, q, 'hecha']), /./, 'el cliente: no'); ok(est(q) === 'confirmed||', 'y sigue igual');
    await D.goto(B + `/panel/${N.id}/hoy?det=cita:${q}`); await bot(D, 'Ya se hizo').first().waitFor(); ok(!(await hay(D, /Pasó la consulta|Mandar el total/)), 'el panel ofrece «Ya se hizo», no el total'); await D.screenshot({ path: CAP + 'pca-panel-m.png' });
    await a.goto(B + `/cita/${q}`); await ve(a, 'Cita confirmada'); ok(!(await hay(a, /total por escrito|Contratado/i)) && (await hay(a, 'Para el gobierno')) > 0, 'Tu cita dice el precio y lo del gobierno, sin total por escrito'); await a.screenshot({ path: CAP + 'pca-cita-m.png', fullPage: true });
    await bot(D, 'No llegó').first().click(); await bot(D, 'Sí, no llegó').first().waitFor(); await bot(D, 'Volver').first().click(); await bot(D, 'Ya se hizo').first().waitFor(); ok(/^confirmed/.test(est(q)), '«No llegó» pregunta antes; con «Volver» no se marca nada');
    await bot(D, 'Ya se hizo').first().click(); for (let i = 0; i < 40 && est(q) !== 'done|done|'; i++) await D.waitForTimeout(250);
    ok(est(q) === 'done|done|' && op(q, 'total_cents') === '6000' && X.cobros(q) === '0|0', 'queda terminada, con su precio y nada cobrado en la app'); ok(avisos(q, 'pro_una_hecha') === 1 && avisos(q, 'pro_terminado') === 0 && !/\{\w+\}|trámite|total/.test(aviso(q, 'pro_una_hecha')), 'el cliente lo sabe, sin «trámite» ni «total»');
    malo(await paso(q, 'hecha'), /ya cambió/, 'dos veces: no'); ok(sql(`select count(*) from written_totals where operation_id = ${deOp(q)}`) === '0', 'sin total por escrito');
    await d.goto(B + `/cita/${q}`); await ve(d, 'Cita terminada'); await ve(d, '¿Cómo te atendieron?'); ok(await hay(d, 'Ayuda con la cita') > 0, 'computadora: terminada, con su reseña y su ayuda'); await d.screenshot({ path: CAP + 'pca-hecha-d.png', fullPage: true });
    await d.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await d.goto(B + `/cita/${q}`); await ve(d, 'Appointment done'); ok(true, 'y en inglés'); await d.goto(B + `/cita/${q}/ayuda`); await ve(d, 'Charged more than the price I saw'); ok(true, 'la Ayuda habla del precio que vio');
    q = una(-60); sql(`insert into help_requests (number, operation_id, user_id, business_id, city_id, reason, status) select 'AY-' || '${q}', id, user_id, business_id, city_id, 'noatendio', 'open' from operations where number = '${q}'`);
    malo(await paso(q, 'hecha'), /no lo atendieron/, 'con «No me atendieron» abierto: no');

    console.log('── 4 · No pasa por el total');
    q = una(-60); for (const z of ['consulta', 'sintotal', 'retirar', 'nopuedo', 'terminado']) malo(await paso(q, z), /de una vez/, `«${z}»: no`);
    malo(await accion(D, TOT, [N.id, q, { fee: 50000, gov: 0, hours: null, extras: [] }]), /./, 'mandar un total: no'); malo(await cli(q, 'cerrar'), /./, 'el cliente no la cierra como un caso'); ok(est(q) === 'confirmed||', 'y sigue confirmada');
    sql(`update operations set status_detail = 'consulted' where number = '${q}'`); malo(await accion(D, TOT, [N.id, q, { fee: 50000, gov: 0, hours: null, extras: [] }]), /./, 'ni aunque la app de antes la hubiera marcado «Pasó la consulta»'); malo(await accion(a, idDe('totalDecidir', 'cita/[num]/acciones'), [q, true, 1, []]), /de una vez/, 'ni el cliente acepta un total en ella');
    { const z = una(-40 * 1440, { paso: 'consulted' }); sql(`insert into operation_events (operation_id, kind, actor, at) values (${deOp(z)}, 'consulted', 'system', now() - interval '40 days')`); await X.barrido('totales'); ok(est(z) === 'confirmed|consulted|' && avisos(z, 'biz_pro_falta') === 0, 'ni el barrido le pide un total'); bien(await paso(z, 'hecha'), 'hecha'); ok(est(z) === 'done|done|', 'y se puede terminar'); }
    sql(`update operations set status_detail = null where number = '${q}'`);

    console.log('── 5 · «No llegó», «Sí estuve» y «Sí se hizo»');
    bien(await flujo(q, 'nollego'), 'no llegó'); ok(est(q) === 'done|noshow|' && avisos(q, 'pro_una_nollego') === 1 && avisos(q, 'pro_nollego') === 0 && !/consulta/.test(aviso(q, 'pro_una_nollego')), 'no llegó: su aviso habla de una cita');
    await a.goto(B + `/cita/${q}`); await ve(a, '¿Sí estuviste en tu cita?'); await a.screenshot({ path: CAP + 'pca-nollego-m.png', fullPage: true }); bien(await cli(q, 'siestuve'), 'sí estuve');
    ok(est(q) === 'done|done|' && op(q, `details->>'disputa'`) === 'true' && avisos(q, 'biz_pro_una_siestuve') >= 1 && avisos(q, 'biz_pro_siestuve') === 0, '«Sí estuve» la termina, con lo que dijo cada uno'); malo(await cli(q, 'siestuve'), /./, 'dos veces: no');
    await a.goto(B + `/cita/${q}`); await ve(a, 'Cita terminada'); ok(!(await hay(a, '¿Cómo te atendieron?')), 'sin acuerdo no se le pide reseña');
    const s = una(-3 * 1440, { status: 'expired', paso: 'sinmarcar' }); sql(`insert into operation_events (operation_id, kind, actor, at) values (${deOp(s)}, 'expired', 'system', now() - interval '1 day')`);
    sql(`update operations set status = 'cancelled' where user_id = '${Ana.id}' and business_id = '${N.id}' and number <> '${s}'`); bien(await paso(s, 'sipaso'), 'sí se hizo'); ok(est(s) === 'done|done|' && avisos(s, 'pro_una_hecha') === 1 && avisos(s, 'pro_reabre') === 0, '«Sí se hizo» la termina: no espera un total');

    console.log('── 6 · Un caso sigue igual');
    q = cita(N.id, Ana, 'pro', -60, { total: 0, det: { ...DET, camino: 'caso' } }); malo(await paso(q, 'hecha'), /ya cambió/, '«Ya se hizo» en un caso: no'); bien(await paso(q, 'consulta'), 'pasó'); ok(est(q) === 'confirmed|consulted|', 'espera su total');
    q = una(-60); sql(`update subcategory_profiles set path = 'caso' where subcategory_id = 'NEG-PRO-16'`); bien(await paso(q, 'hecha'), 'hecha'); ok(est(q) === 'done|done|', 'cambiar el dato no cambia una cita ya reservada'); sql(`update subcategory_profiles set path = '${camino}' where subcategory_id = 'NEG-PRO-16'`);

    console.log('── 7 · Super Admin y la base');
    const no = (x) => { try { sql(x); return false; } catch { return true; } }, otra = sql(`select p.subcategory_id from subcategory_profiles p where p.subcategory_id like 'NEG-AUTO%' limit 1`);
    ok(no(`update subcategory_profiles set path = 'caso' where subcategory_id = '${otra}'`), 'la base no deja poner camino en otra categoría'); ok(no(`update subcategory_profiles set path = 'otro' where subcategory_id = 'NEG-PRO-16'`), 'ni uno que no existe');
    sql(`update subcategory_profiles set path = null where subcategory_id = 'NEG-PRO-10'`); ok(sql(`select path from subcategory_profiles where subcategory_id = 'NEG-PRO-10'`) === 'caso', 'vacío en Profesionales: caso');
    const J = await (await br.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); await X.entrar(J, '5705550199'); await J.goto(`${B}/admin/catalogo?c=NEG-PRO&s=NEG-PRO-16`); await ve(J, 'Cita de una vez'); await J.screenshot({ path: CAP + 'pca-admin-d.png' }); ok(true, 'el catálogo dice el camino');
    const P = (o = {}) => ({ familia: sql(`select family from subcategory_profiles where subcategory_id = 'NEG-PRO-16'`), cta: 'cotizar', kinds: ['fijo', 'walk', 'cotiza'], ask: {}, biz: [], equipo: null, ...o }), GUARDA = idDe('perfilGuardar', 'acciones-catalogo-sub'), guarda = (x, m = 'Prueba de camino', p = J, s = 'NEG-PRO-16') => accion(p, GUARDA, [s, x, m]);
    const perfil = sql(`select to_jsonb(p)::text from subcategory_profiles p where subcategory_id = 'NEG-PRO-16'`), ve16 = () => sql(`select path from subcategory_profiles where subcategory_id = 'NEG-PRO-16'`);
    try {
      malo(await guarda(P({ camino: 'caso' }), ''), /motivo/i, 'cambiar el camino sin motivo: no'); malo(await guarda(P({ camino: 'otro' })), /camino/, 'uno que no existe: no'); malo(await guarda(P({ camino: 'caso' }), 'x y z', a), /./, 'quien no es del equipo: no'); ok(ve16() === 'una_vez', 'y sigue igual');
      bien(await guarda(P({ camino: 'caso' })), 'cambia'); ok(ve16() === 'caso' && /camino/.test(sql(`select coalesce(before::text, '') || after::text from audit_entries order by id desc limit 1`)), 'con motivo cambia y queda en la auditoría');
    } finally { sql(`update subcategory_profiles p set kinds = x.kinds, cta = x.cta, ask = x.ask, biz_fields = x.biz_fields, staff_label = x.staff_label, path = x.path, updated_by = x.updated_by from jsonb_populate_record(null::subcategory_profiles, '${perfil.replace(/'/g, "''")}') x where p.subcategory_id = x.subcategory_id`); }
    // S-99 · Por su número no se encuentra; por el negocio sale reservada, con su dinero; abierta con motivo, la fila de siempre.
    const dice = () => J.locator('body').innerText(); await J.goto(`${B}/admin/transacciones?q=${q}`); await ve(J, 'Nada con esos filtros'); ok(!/cita de una vez/.test(await dice()), 'por su número, sin abrirla, no sale');
    await J.goto(`${B}/admin/transacciones?q=${N.id}`); await ve(J, / · Reservado · (Cobro \d+|Sin cobro en la app)$/); { const A = await dice(); ok(/\$60\.00/.test(A) && !A.includes(q) && !/cita de una vez|Apostilla CN|Ana P/.test(A), 'por el negocio: reservada, con su dinero y sin qué es ni de quién'); }
    ok(await conMotivo(J, async () => (await dice()).includes(q)), 'con motivo se abre');
    await J.goto(`${B}/admin/transacciones?q=${q}`); await ve(J, /cita de una vez · \$60\.00 · hecha/); ok(true, 'Transacciones dice el precio reservado, no «sin total aún»');
    ok(!err.length, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : '')); console.log('OK pro-caminos');
  } finally { sql(`update categories set catalog_on = ${antes === 't' || antes === 'true'} where id = 'NEG-PRO'`); sql(`update subcategory_profiles set path = '${camino}' where subcategory_id = 'NEG-PRO-16'`); volver.forEach((f) => f()); X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
