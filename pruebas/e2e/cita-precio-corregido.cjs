// 24 dic (cierre de Belleza) · Con el servidor real:
//   1. El negocio corrige el precio final que puso al cerrar: hasta 24 horas, con aviso, sin mover dinero; nunca por debajo del depósito, nunca encima de otro cambio, y no sube si la persona pidió ayuda.
//   2. «Buscar otra» cierra la solicitud vieja y suelta su retención.   3. Pedir ayuda dice cuánto puede volver a la tarjeta.   4. En el panel, «No llegó» se confirma y se deshace.
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { detalleOPagina: detalle } = require('../lib/detalle.cjs');
const { sql, ok, bien, malo, accion, idDe, cita, op, est, pago, cobros, aviso, avisos, eventos, B } = X;
const CAP = process.env.CAP_DIR;

(async () => {
  const br = await chromium.launch();
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), Otra = await X.persona(br, 'Otra'), c = Ana.p, d = Dora.p;
    const Z = X.negocio('NEG-BELL', 'pbell', Dora);
    await d.goto(B + `/panel/${Z.id}/hoy`); await c.goto(B + '/'); await Otra.p.goto(B + '/');
    const PASO = idDe('citaResponder', 'acciones-citas'), FIX = idDe('citaCorregirFinal', 'acciones-citas');
    const cierra = async (o = {}, final = 9500) => { const n = cita(Z.id, Ana, '', -60, { dep: 1500, paso: 'live', det: { desde: true }, total: 8000, ...o }); bien(await accion(d, PASO, [Z.id, n, 'terminada', null, final == null ? null : { pago: 'cash', final }]), 'terminada'); return n; };
    const fija = (n, final, visto, quien = d) => accion(quien, FIX, [Z.id, n, final, visto]);
    const foto = async (p, n) => { if (CAP) await p.screenshot({ path: `${CAP}/${n}.png`, fullPage: true }); };

    console.log('1 · Corregir el precio final');
    const a = await cierra(), antes = cobros(a); ok(op(a, 'total_cents') === '9500', 'cerrada en $95');
    malo(await fija(a, 9000, 9500, Otra.p), /acceso/, 'solo quien tiene el panel'); malo(await fija(a, 1000, 9500), /menos que el depósito/, 'nunca menos que el depósito'); malo(await fija(a, 90.5, 9500), /Revisa/, 'solo un monto entero en centavos'); malo(await fija(a, null, 9500), /Escribe el precio/, 'ni vacío');
    const [r1, r2] = await Promise.all([fija(a, 9000, 9500), fija(a, 9200, 9500)]);
    ok([r1, r2].filter((r) => r?.ok).length === 1 && ['9000', '9200'].includes(op(a, 'total_cents')) && avisos(a, 'cita_precio_fix') === 1 && eventos(a, 'price_fixed') === 1, 'dos a la vez: uno, y un solo aviso');
    const hoy = op(a, 'total_cents'); malo(await fija(a, 9300, 9500), /ya cambió/, 'no pisa un cambio que no vio');
    ok(/decía \$95 y ahora dice \$9[02]\. No se cobró ni se devolvió nada/.test(aviso(a, 'cita_precio_fix')) && cobros(a) === antes, 'el aviso trae los dos números y el dinero de la app no se mueve');
    sql(`insert into help_requests (number, operation_id, user_id, business_id, city_id, reason, wants, body, status, respond_by) select 'H-' || o.id || 'x', o.id, o.user_id, o.business_id, o.city_id, 'cobro', 'devolver', 'Me cobraron de más por el corte.', 'open', now() + interval '1 day' from operations o where o.number = '${a}'`);
    malo(await fija(a, Number(hoy) + 1000, Number(hoy)), /ya no puede subir/, 'con una ayuda pedida no sube'); bien(await fija(a, 8500, Number(hoy)), 'pero sí baja'); ok(op(a, 'total_cents') === '8500', 'baja a $85');
    const b = await cierra({ det: {} }, null); malo(await fija(b, 7000, 8000), /Ya no se puede/, 'con precio fijo no hay nada que corregir');
    const e = await cierra(); sql(`update operations set done_at = now() - interval '25 hours' where number = '${e}'`); malo(await fija(e, 9000, 9500), /Ya no se puede/, 'pasadas 24 horas, tampoco');
    const g = await cierra(); await d.goto(B + `/panel/${Z.id}/hoy?det=cita:${g}`); await detalle(d).getByRole('button', { name: 'Corregir el precio final' }).click(); await detalle(d).locator('input[inputmode="decimal"]').last().fill('88'); await foto(d, 'precio-corregir');
    await detalle(d).getByRole('button', { name: 'Guardar y avisarle' }).click(); await d.waitForTimeout(1500); ok(op(g, 'total_cents') === '8800', 'desde el panel queda en $88');

    console.log('2 · «Buscar otra»');
    const h = cita(Z.id, Ana, '', { d: 2, h: 11 }, { dep: 1500, pago: 'held', status: 'change_proposed' });
    sql(`insert into change_proposals (operation_id, kind, side, status, proposed, respond_by) select id, 'time', 'business', 'open', jsonb_build_object('ymd', to_char((now() + interval '3 days') at time zone 'America/New_York', 'YYYY-MM-DD'), 'm', 720), now() + interval '20 hours' from operations where number = '${h}'`);
    await c.goto(B + `/cita/${h}`); await c.getByRole('button', { name: 'Buscar otra' }).click(); await c.waitForURL((u) => !u.pathname.startsWith('/cita/'), { timeout: 15000 });
    ok(!/^(pending|change_proposed|confirmed)/.test(est(h)) && /^released/.test(pago(h)), `la solicitud vieja quedó cerrada y su retención suelta (${est(h)})`);

    console.log('3 · Cuánto puede volver');
    await c.goto(B + `/cita/${g}/ayuda?de=compa`); await c.getByText("Cobraron más del precio publicado").first().click(); const t = await c.locator('body').innerText(); ok(/pueden volver hasta \$15, lo que pagaste en la app/.test(t), 'pedir ayuda dice que pueden volver hasta $15'); await foto(c, 'ayuda-cuanto');

    console.log('4 · «No llegó» en el panel');
    const n = cita(Z.id, Ana, '', -40, { dep: 1500 }); await d.goto(B + `/panel/${Z.id}/hoy?det=cita:${n}`);
    await detalle(d).getByRole('button', { name: 'No llegó', exact: true }).first().click(); await detalle(d).getByRole('button', { name: 'Sí, no llegó' }).waitFor(); ok(est(n) === 'confirmed||' && /depósito de \$15 está en revisión/.test(await d.locator('body').innerText()), 'el primer toque solo pregunta'); await foto(d, 'nollego-confirma');
    await detalle(d).getByRole('button', { name: 'Sí, no llegó' }).click(); await detalle(d).getByRole('button', { name: 'Me equivoqué: sí llegó' }).waitFor({ timeout: 15000 }); ok(est(n) === 'done|noshow|' && /Hasta entonces el depósito de \$15 está en revisión: si tiene razón, se le devuelve desde tu cuenta/.test(await d.locator('body').innerText()), 'marcada: dice que el depósito está detenido'); await foto(d, 'nollego-detenido');
    await detalle(d).getByRole('button', { name: 'Me equivoqué: sí llegó' }).click(); await detalle(d).getByRole('button', { name: 'Llegó · en atención' }).first().waitFor({ timeout: 15000 }); ok(est(n) === 'confirmed||', 'y se deshace');
    bien(await accion(d, PASO, [Z.id, n, 'nollego', null, null]), 'no llegó'); await c.goto(B + `/cita/${n}`); await c.getByText('¿Sí fuiste?').waitFor(); await foto(c, 'clienta-sifui'); await c.getByRole('button', { name: 'Sí fui' }).click(); await c.waitForURL(/ayuda/); await c.getByText('Ayuda con la cita').first().waitFor(); ok((await c.locator('[data-razones]').count()) === 0, '«Sí fui» va directo a decirlo'); await foto(c, 'clienta-sifui-envia');
    bien(await accion(c, idDe('ayudaCitaPedir', 'ayuda/acciones'), [n, { reason: 'sifui', wants: 'rev', body: '', amount: null, fotos: [] }]), 'sí fui');
    await d.goto(B + `/panel/${Z.id}/hoy?det=cita:${n}`); await detalle(d).getByRole('button', { name: 'No, no llegó' }).click(); const pt = await d.locator('body').innerText();
    ok(/dice que sí fue/.test(pt) && /si nadie muestra nada, el depósito de \$15 vuelve a Ana/.test(pt) && !/Proponer otra cosa|Me equivoqué/.test(pt), 'el panel le pide contestar y dice qué pasa con cada respuesta'); await foto(d, 'panel-contesta');
    console.log('cita-precio-corregido ✓');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
