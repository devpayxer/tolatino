// 24 dic (AUT-19) · «No llegó» en un taller: el cliente no trajo el carro. Con el servidor real y en pantalla:
//   1. Se pregunta antes de marcar; el aviso dice hasta cuándo puede contestar y el depósito queda detenido.   2. «Me equivoqué» lo devuelve a como estaba, y se puede volver a marcar.
//   3. «Sí fui» → el taller le da la razón o calla: vuelve todo, una sola vez.   4. Antes de la hora, a domicilio, en una urgencia, en Hogar o con el carro ya recibido: no.
//   5. Pasada la cita: «Sí, se hizo», «No llegó» y «No se hizo»; con el sí del cliente o con «No se hizo», decide el equipo y «No llegó» ya no vale.   6. Dos toques a la vez: uno.
const { chromium } = require('playwright');
const { detalleOPagina } = require('../lib/detalle.cjs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, bien, malo, accion, idDe, cita, op, est, pago, salio, aviso, avisos, eventos, barrido, B, deOp } = X;
(async () => {
  const br = await chromium.launch();
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), c = Ana.p, d = Dora.p, D = detalleOPagina(d);
    const T = X.negocio('NEG-AUTO', 'tnl', Dora), H = X.negocio('NEG-HOGAR', 'hnl', Dora), Z = X.negocio('NEG-BELL', 'bnl', Dora);
    await d.goto(B + `/panel/${T.id}/hoy`); await c.goto(B + '/');
    const PASO = idDe('citaResponder', 'acciones-citas'), NEG = idDe('citaAyudaResponder', 'acciones-citas'), PEDIR = idDe('ayudaCitaPedir', 'ayuda/acciones'), YO = idDe('citaAccion', 'cita/[num]');
    const paso = (num, p, n = T) => accion(d, PASO, [n.id, num, p, null, null]), pide = (num) => accion(c, PEDIR, [num, { reason: 'sifui', wants: 'rev', body: '', amount: null, fotos: [] }]);
    const boton = (n) => D.getByRole('button', { name: n, exact: true }), panel = (x) => d.goto(B + `/panel/${T.id}/hoy?det=cita:${x}`), taller = (at = -40, o = {}) => cita(T.id, Ana, 'auto', at, { dep: 2000, ...o });
    const ve = async (x) => { await c.goto(B + `/cita/${x}`); await c.locator('h1').first().waitFor(); return (await c.locator('body').innerText()).replace(/\s+/g, ' '); };
    const foto = async (p, n) => { if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/${n}.png`, fullPage: true }); };

    console.log('1 · Se pregunta antes, y el depósito queda detenido');
    const a = taller(); await panel(a); await boton('No llegó').waitFor({ timeout: 20000 }); await foto(d, 'taller-no-llego-1');
    ok(await boton('Recibí el carro').count() === 1, 'el taller ve «Recibí el carro» y «No llegó»'); await boton('No llegó').click(); await boton('Sí, no llegó').waitFor(); await foto(d, 'taller-no-llego-2');
    ok(est(a) === 'confirmed||' && await boton('Recibí el carro').count() === 0 && /depósito de \$20 está en revisión/.test((await d.locator('body').innerText()).replace(/\s+/g, ' ')), 'el primer toque solo pregunta, y con la pregunta no hay otro paso');
    await boton('Volver').click(); await boton('Recibí el carro').waitFor(); await boton('No llegó').click(); await boton('Sí, no llegó').click(); await boton('Me equivoqué: sí llegó').waitFor({ timeout: 20000 }); await foto(d, 'taller-no-llego-3');
    ok(est(a) === 'done|noshow|' && pago(a) === 'captured|0' && salio(a) === '0|0' && /Si sí fuiste, dilo en tu cita antes de las .* tu depósito de \$20 queda detenido/.test(aviso(a, 'cita_noshow')), 'queda marcada, el dinero no se mueve y el aviso dice hasta cuándo contesta');
    let t = await ve(a); await foto(c, 'taller-no-llego-cliente'); ok(/Marcaron que no llegaste/.test(t) && /está detenido/.test(t) && /¿Sí fuiste\?/.test(t) && !/se lo queda el negocio/.test(t), 'Tu cita lo dice y ofrece «Sí fui»');

    console.log('2 · «Me equivoqué»');
    await boton('Me equivoqué: sí llegó').click(); await boton('Recibí el carro').waitFor({ timeout: 20000 }); ok(est(a) === 'confirmed||' && op(a, `details ? 'nl'`) === 'f' && avisos(a, 'cita_noshow_fix') === 1 && pago(a) === 'captured|0', 'vuelve a como estaba y se le avisa');
    bien(await paso(a, 'recibido'), 'recibido'); malo(await paso(a, 'nollego'), /ya cambió/, 'con el carro en el taller, ya no');

    console.log('3 · «Sí fui»');
    let x = taller(); bien(await paso(x, 'nollego'), 'no llegó'); bien(await pide(x), 'sí fui'); malo(await paso(x, 'deshacer'), /ya contestó/, 'si ya contestó, se le contesta'); bien(await accion(d, NEG, [T.id, x, 'ok', 'Sí trajo el carro.', null, require('crypto').randomUUID()]), 'le da la razón'); ok(pago(x) === 'refunded|2000' && salio(x) === '1|2000', 'le da la razón: vuelven los $20, una vez');
    x = taller(); bien(await paso(x, 'nollego'), 'no llegó'); bien(await pide(x), 'sí fui'); sql(`update help_requests set respond_by = now() - interval '1 minute', created_at = created_at - interval '3 days' where operation_id = ${deOp(x)}`);
    await barrido('citasSiFui', 'ayudas'); await barrido('citasSiFui', 'ayudas'); ok(pago(x) === 'refunded|2000' && salio(x) === '1|2000' && avisos(x, 'cita_sifui_ok') === 1, 'el taller calla: vuelven los $20, una vez en dos barridos');
    x = taller(); bien(await paso(x, 'nollego'), 'no llegó'); bien(await pide(x), 'sí fui'); bien(await accion(d, NEG, [T.id, x, 'no', 'Lo esperamos toda la tarde.', null, require('crypto').randomUUID()]), 'insiste'); await panel(x); // lo que contestó se lee: no «No respondiste»
    const dijo = d.getByText('Dijiste que no llegó: “Lo esperamos toda la tarde.” · To’Latino lo revisa en 48 h.'); await dijo.waitFor({ timeout: 20000 }); await foto(d, 'taller-no-llego-5'); ok(await d.getByText('No respondiste en').count() === 0 && pago(x) === 'captured|0', 'si insiste, el panel dice lo que contestó y que lo revisa To’Latino');

    console.log('4 · Cuándo no');
    malo(await paso(taller(60), 'nollego'), /Todavía no es la hora/, 'antes de su hora'); malo(await paso(taller(-2), 'nollego'), /Espera hasta/, 'antes de la tolerancia que se le dijo'); ok(true, 'la hora la decide el servidor');
    malo(await paso(taller(-40, { dom: true }), 'nollego'), /cuando la entregas/, 'a domicilio es «No había nadie»'); malo(await paso(taller(-40, { det: { emer: { num: 'E-0' } } }), 'nollego'), /cuando la entregas/, 'ni en una urgencia'); malo(await paso(cita(H.id, Ana, 'hogar', -40, { dep: 2000 }), 'nollego', H), /cuando la entregas/, 'ni en Hogar');

    console.log('5 · Pasada la cita');
    x = taller(-180); await panel(x); await boton('Sí, se hizo').waitFor({ timeout: 20000 }); await foto(d, 'taller-no-llego-4'); ok(await boton('No llegó').count() === 1 && await boton('No se hizo').count() === 1, 'las tres respuestas');
    await boton('No llegó').click(); await boton('Sí, no llegó').click(); await boton('Me equivoqué: sí llegó').waitFor({ timeout: 20000 }); ok(est(x) === 'done|noshow|' && pago(x) === 'captured|0', '«No llegó» desde la pregunta');
    x = taller(-180); bien(await accion(c, YO, [x, 'sehizo', null, 0]), 'el cliente dice que sí'); malo(await paso(x, 'nollego'), /El cliente dice que sí se hizo/, 'con su sí, no'); await panel(x); await boton('No se hizo').waitFor({ timeout: 20000 }); ok(await boton('No llegó').count() === 0, 'ni se ofrece');
    bien(await paso(x, 'nosehizo'), 'no se hizo'); malo(await paso(x, 'nollego'), /la revisa el equipo/, 'y después de «No se hizo» tampoco: decide el equipo'); ok(est(x) === 'confirmed||' && pago(x) === 'captured|0', 'el depósito no se mueve');
    x = taller(-180); bien(await paso(x, 'nosehizo'), 'no se hizo'); malo(await paso(x, 'nollego'), /la revisa el equipo/, 'lo mismo si el cliente no ha dicho nada');
    for (const [n, rubro, casa] of [[T, 'auto', 'el taller'], [Z, '', 'Belleza']]) {
      x = cita(n.id, Ana, rubro, -180, { dep: 2000 }); sql(`update operations set details = jsonb_set(details, '{sm}', jsonb_build_object('eq', now(), 'ep', '')) where number = '${x}'`);
      malo(await paso(x, 'nollego', n), /la revisa el equipo/, `nadie contestó y ya la tiene el equipo (${casa}): no`); ok(est(x) === 'confirmed||' && pago(x) === 'captured|0', 'y sigue en sus manos');
      await d.goto(B + `/panel/${n.id}/hoy?det=cita:${x}`); await D.getByText(/la revisa el equipo de To'Latino/).first().waitFor({ timeout: 20000 }); ok(await boton('No llegó').count() === 0, 'ni el panel lo ofrece');
    }

    console.log('6 · A la vez');
    x = taller(); const R = await Promise.all([paso(x, 'nollego'), paso(x, 'nollego'), paso(x, 'recibido')]); ok(R.filter((r) => r?.ok).length === 1 && eventos(x, 'noshow') + eventos(x, 'received') === 1, 'dos toques y «Recibí el carro»: gana uno');
    console.log('taller-no-llego ✓');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
