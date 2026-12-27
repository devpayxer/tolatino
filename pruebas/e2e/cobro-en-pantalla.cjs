// 25 dic (dinero) · Lo que DICE la pantalla de algo ya aceptado, enviado o entregado, según lo que de verdad pasó con el cobro: «Pagaste» o «Se cobraron» solo con el cobro hecho;
// con un «no» del banco, que no se cobró; con el banco callado, que todavía no confirma; con una parte cobrada, la parte. En la página y en el panel, en español en el teléfono y en
// inglés en la computadora. Un envío con tarjeta nunca dice «Pagas en la caja».
// Uso: node pruebas/e2e/cobro-en-pantalla.cjs (la app y la base de pruebas arriba). Capturas en $PRUEBAS_SALIDA/cap/.
const crypto = require('crypto'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ENT = require('../lib/entorno.cjs'), { q, q1, lib, M, cancela, cuenta, persona } = require('../lib/motores-dinero.cjs');
const { ok, corre } = cuenta(), CAP = path.join(ENT.S, 'cap'); fs.mkdirSync(CAP, { recursive: true });
const MER = lib('mercado'), VI = lib('viajes');
const bien = (r, que) => { if (!r?.ok) throw new Error(`${que} ${JSON.stringify(r).slice(0, 300)}`); return r; };
const pide = async (m, l4 = '4242') => { const x = await M[m](); bien(await x.toca(await x.C.tarjeta(l4), await x.llave()), m); x.num ??= (await x.C.pagos())[0].num; return x; };
const muere = async (x) => cancela((await x.C.pagos())[0].pi);
const MAL = /(?<!\p{L})(?:Pagaste|Se cobraron|Cobrado \$|You paid|was charged\.|\$[\d.,]+ charged)/u, RET = /(?<!\p{L})(?:retenid[oa]s?|RETENID[OA]|HELD|held)(?!\p{L})/u, NADA = /no se te cobró nada|you were not charged anything/i;
const DUDA = [/Tu banco todavía no confirma el cobro de \$/, /Your bank has not confirmed the \$[\d.,]+ charge yet/], NO = [/No se pudo cobrar tu tarjeta y no se te cobró nada/, /Your card could not be charged and you were not charged anything/];
const RETP = /[Rr]etenid[oa]s?|[Hh]eld \$|payment held/ /* «WHAT THEY HELD» es lo que apartó, no el pago */, PNO = [/no se cobró/i, /not charged/i], PDUDA = [/cobro sin confirmar/i, /charge not confirmed/i];
corre(async () => {
  const b = await chromium.launch(), ab = {};
  const pagina = async (u, i) => (ab[u + i] ??= await (async () => { const t = crypto.randomBytes(32).toString('hex'); await q(`insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')`, [crypto.createHash('sha256').update(t).digest('hex'), u]);
    const c = await b.newContext(i ? { viewport: { width: 1280, height: 900 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await c.addCookies([{ name: 'tl_s', value: t, url: ENT.B }, { name: 'tl_lang', value: i ? 'en' : 'es', url: ENT.B }]);
    const p = await c.newPage(); p.setDefaultTimeout(15000); return p; })());
  // Lo que se ve de verdad en la página, con la espera puesta en el número de la operación.
  const mira = async (que, u, ruta, num, dice, nunca) => { for (const i of [0, 1]) { const p = await pagina(u, i); await p.goto(ENT.B + ruta); await p.getByText(num).filter({ visible: true }).first().waitFor().catch(() => 0);
    let t = ''; for (let k = 0; k < 20; k++) { t = await p.evaluate(() => document.body.innerText); if (dice.every((d) => d[i].test(t))) break; await p.waitForTimeout(250); }
    const falta = dice.filter((d) => !d[i].test(t)).map(String), sobra = nunca.map((r) => t.match(r)?.[0]).filter(Boolean), ancho = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await p.screenshot({ path: path.join(CAP, `cobro-${que.replace(/[^a-z0-9]+/gi, '-')}-${i ? 'd-en' : 'm'}.png`), fullPage: true });
    ok(!falta.length && !sobra.length && ancho <= 0, `${que} · ${i ? 'computadora, inglés' : 'teléfono, español'}`, { falta, sobra, ancho, t: falta.length || sobra.length ? t.slice(0, 500) : undefined }); } };
  const caja = (x) => q(`update operations set details = details || '{"k":"caja","boxes":1}'::jsonb where number = $1`, [x.num]);
  try {
    console.log('1 · El viaje');
    for (const [que, l4, dice, panel] of [['viaje sin cobro', '4242', NO, PNO], ['viaje sin saber', '0404', DUDA, PDUDA]]) {
      const x = await pide('viaje', l4); if (l4 === '4242') await muere(x);
      const r = await VI.responderViaje(x.b, x.num, 'confirmar', x.du); if (!r.ok) throw new Error(JSON.stringify(r));
      await mira(`${que} · confirmado`, x.C.id, `/viaje/${x.num}`, x.num, [dice], [MAL, ...(l4 === '4242' ? [] : [NADA])]);
      bien(await VI.pasoViaje(x.b, x.num, 'salio', x.du), 'salio'); bien(await VI.pasoViaje(x.b, x.num, 'llego', x.du), 'llego');
      await mira(`${que} · llegó`, x.C.id, `/viaje/${x.num}`, x.num, [dice, [/LLEGASTE/, /YOU ARRIVED/]], [MAL, ...(l4 === '4242' ? [] : [NADA])]);
      await mira(`${que} · panel`, x.du, `/panel/${x.b}/hoy?det=viaje:${x.num}`, x.num, [panel], [RET]);
      await caja(x); await mira(`${que} · caja entregada`, x.C.id, `/viaje/${x.num}`, x.num, [dice, [/ENTREGADA/, /DELIVERED/]], [MAL]); }
    { const x = await pide('viaje'); bien(await VI.responderViaje(x.b, x.num, 'confirmar', x.du), 'confirmar'); bien(await VI.pasoViaje(x.b, x.num, 'salio', x.du), 'salio'); bien(await VI.pasoViaje(x.b, x.num, 'llego', x.du), 'llego');
      await mira('viaje cobrado · llegó', x.C.id, `/viaje/${x.num}`, x.num, [[/Pagaste \$25/, /You paid \$25/]], [NADA]); }

    console.log('2 · El envío de una tienda');
    { const x = await pide('envio', '0404'); await mira('envío pedido', x.C.id, `/apartado/${x.num}`, x.num, [[/Se retuvieron/, /is held/]], [/Pagas en la caja|Pay at the register/]);
      bien(await x.paso('tengo'), 'tengo'); await mira('envío que preparan', x.C.id, `/apartado/${x.num}`, x.num, [[/Se cobra al enviarlo/, /You are charged then/]], [/Pagas en la caja|Pay at the register/]);
      bien(await x.paso('enviado'), 'enviado'); await mira('envío sin saber · en camino', x.C.id, `/apartado/${x.num}`, x.num, [DUDA], [MAL, NADA, /Pagas en la caja|Pay at the register/]);
      bien(await x.paso('entregado'), 'entregado'); await mira('envío sin saber · entregado', x.C.id, `/apartado/${x.num}`, x.num, [DUDA, [/ENTREGADO/, /DELIVERED/]], [MAL, NADA]); }
    { const x = await pide('envio'); bien(await x.paso('tengo'), 'tengo'); bien(await x.paso('enviado'), 'enviado'); await mira('envío cobrado · en camino', x.C.id, `/apartado/${x.num}`, x.num, [[/Se cobraron \$/, /\$[\d.,]+ was charged\./]], [NADA, DUDA[0], DUDA[1]]); }

    console.log('3 · El mercado');
    { const x = await M.peso({ lb: 2, l4: '0404' }), paso = (p) => MER.pasoMercado(x.b, x.num, p, x.du); bien(await paso('listo'), 'listo'); bien(await paso('entregado'), 'entregado');
      await mira('mercado sin saber · entregado', x.C.id, `/mercado/${x.num}`, x.num, [DUDA], [MAL, NADA]); }
    { const x = await M.peso({ lb: 3 }), op = (await q1(`select id::text as o from operations where number = $1`, [x.num])).o; await x.toca(); const ex = (await x.C.pagos()).find((p) => p.kind === 'extra'); if (!ex) throw new Error('sin la diferencia');
      // Lo primero cobrado y la diferencia no: como queda cuando el banco cancela la segunda retención.
      await q(`update payments set status = 'held', captured_at = null, failure_code = 'canceled' where id = $1`, [ex.id]); await q(`update sim_intents set status = 'canceled', captured_cents = 0 where id = $1`, [ex.pi]);
      await q(`update operations set details = details - 'settled_at', status = 'confirmed', pay_status = 'held' where id = $1::bigint`, [op]);
      await q(`update payments set failure_code = 'red' where id = $1`, [ex.id]); await q(`update sim_intents set status = 'requires_capture' where id = $1`, [ex.pi]); await mira('mercado con una parte · el banco callado', x.C.id, `/mercado/${x.num}`, x.num, [[/Pagaste \$22\. Tu banco todavía no confirma los otros \$8/, /You paid \$22\. Your bank has not confirmed the other \$8/]], [NADA]);
      await q(`update payments set failure_code = 'canceled' where id = $1`, [ex.id]); await q(`update sim_intents set status = 'canceled' where id = $1`, [ex.pi]);
      await mira('mercado con una parte · otra tarjeta', x.C.id, `/mercado/${x.num}`, x.num, [[/Ya se cobraron \$[\d.,]+\. Los \$/, /\$[\d.,]+ was already charged\. The \$/]], [NADA]);
      await q(`update operations set status = 'done', status_detail = 'entregado', done_at = now() where id = $1::bigint`, [op]);
      await mira('mercado con una parte · entregado', x.C.id, `/mercado/${x.num}`, x.num, [[/Los otros \$[\d.,]+ no se pudieron cobrar/, /The other \$[\d.,]+ could not be charged/]], [NADA]); }

    console.log('4 · Los depósitos: fiesta, noche y matrícula');
    for (const [m, pag, det] of [['fiesta', 'fiesta', 'fiesta'], ['noche', 'noche', 'noche'], ['insc', 'insc', 'insc']]) for (const l4 of ['4242', '0404']) {
      const x = await pide(m, l4), que = `${m} ${l4 === '4242' ? 'sin cobro' : 'sin saber'}`; if (l4 === '4242') await muere(x); bien(await x.confirma(), que);
      await mira(que, x.C.id, `/${pag}/${x.num}`, x.num, [l4 === '4242' ? PNO : PDUDA], [/RETENID[OA]|\bHELD\b/, MAL]);
      await mira(`${que} · panel`, x.du, `/panel/${x.b}/hoy?det=${det}:${x.num}`, x.num, [l4 === '4242' ? PNO : PDUDA], [/cobrado en la app|charged in the app/, RET]); }

    console.log('5 · La tarjeta cayó antes de cobrar: lo que se promete y a quién se manda');
    // El banco soltó la retención y ya quedó anotado en su cobro, como lo deja el vigilante.
    const cae = async (x) => { const p = (await x.C.pagos())[0]; await cancela(p.pi); await q(`update payments set failure_code = 'canceled' where id = $1`, [p.id]); };
    const OT = lib('otra-tarjeta'), otra = async (x, visto) => bien(await OT.pagarConOtra(x.C.id, x.num, await x.C.tarjeta('4242'), visto), 'otra tarjeta');
    // El negocio dejó de dar servicio: la página ya no enseña dónde elegir otra tarjeta, y no manda a buscarla.
    const ido = async (x, que, ruta, dice, nunca) => { await q(`update businesses set status = 'suspended' where id = $1`, [x.b]); try { await mira(que, x.C.id, ruta, x.num, dice, [ELIGE[0], ELIGE[1], /cuando elijas otra tarjeta|once you choose another card/, ...nunca]); } finally { await q(`update businesses set status = 'active' where id = $1`, [x.b]); } };
    // Alguien del equipo con solo «Hoy y pedidos»: no cancela ni suelta lo que mueve dinero.
    const solo = async (x) => { const u = (await persona()).id; await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'staff', 'Ana Hoy', 'active', '{ord}')`, [x.b, u]); return u; };
    const AVISA = [/[aA]vísale a quien lleva los cobros/, /[tT]ell whoever handles payments/], ELIGE = [/La tarjeta de antes ya no se deja cobrar: elige otra arriba/, /The earlier card can no longer be charged: choose another one above/];
    const deten = (x, t) => `/panel/${x.b}/hoy?det=${t}:${x.num}`;

    { const x = await pide('envio', '0404'); bien(await x.paso('tengo'), 'tengo'); await mira('tienda por enviar · panel', x.du, deten(x, 'apt'), x.num, [[/Retenido \$[\d.,]+ · se cobra al enviarlo/, /Held \$[\d.,]+ · charged when it ships/], [/Al marcarlo «Enviado» se cobran/, /Marking it “Shipped” charges/]], [PDUDA[0], PDUDA[1]]);
      bien(await x.paso('enviado'), 'enviado'); await mira('tienda en camino sin saber · panel', x.du, deten(x, 'apt'), x.num, [PDUDA, [/En camino\./, /On its way\./]], [/se cobra al enviarlo|charged when it ships/, RETP, MAL]);
      bien(await x.paso('entregado'), 'entregado'); await mira('tienda entregado sin saber · panel', x.du, deten(x, 'apt'), x.num, [PDUDA], [/se cobra al enviarlo|charged when it ships|cobrado en línea|charged online/, MAL]); }
    for (const m of ['envio', 'pagado']) { const x = await pide(m); await cae(x); await mira(`${m} por confirmar, tarjeta caída · panel`, x.du, deten(x, 'apt'), x.num, [PNO], [RETP, /se cobra al enviarlo|charged when it ships/]); }
    { const x = await pide('envio'); bien(await x.paso('tengo'), 'tengo'); await cae(x); const u = await solo(x), NUNCA = [/se cobra al enviarlo|charged when it ships|se cobran \$|charges \$/, /^\s*(?:Enviado|Shipped)\s*$/m, RETP];
      await mira('tienda tarjeta caída · panel', x.du, deten(x, 'apt'), x.num, [[/no lo envíes/, /do not ship it/], [/suelta el apartado\./, /release the hold\./], PNO], NUNCA);
      await mira('tienda tarjeta caída · equipo', u, deten(x, 'apt'), x.num, [[/no lo envíes/, /do not ship it/], AVISA], [...NUNCA, /suelta el apartado|, release the hold/]);
      await mira('tienda tarjeta caída · cliente', x.C.id, `/apartado/${x.num}`, x.num, [ELIGE, [/TOTAL · NO SE COBRÓ/, /TOTAL · NOT CHARGED/]], [/se cobra al enviarlo|you are charged then|charged when it ships/i, MAL]);
      await ido(x, 'tienda ida tarjeta caída · cliente', `/apartado/${x.num}`, [[/Todavía no se envía/, /Not shipped yet/], NO], [MAL]);
      await otra(x, (await x.C.pagos())[0].monto ?? (await q1(`select held_cents as n from payments where operation_id = (select id from operations where number = $1)`, [x.num])).n);
      await mira('tienda otra tarjeta · cliente', x.C.id, `/apartado/${x.num}`, x.num, [[/Se cobra al enviarlo/, /You are charged then/]], [ELIGE[0], ELIGE[1]]);
      await mira('tienda otra tarjeta · panel', x.du, deten(x, 'apt'), x.num, [[/se cobra al enviarlo/, /charged when it ships/]], [/no lo envíes|do not ship it/]); }

    { const x = await pide('pagado'); bien(await x.paso('tengo'), 'tengo'); await cae(x); const DICE = [/se cobra cuando te lo entregan|se cobran cuando te lo entregan|en ese momento se cobra|charged when they hand it over|that is when you are charged/i, MAL];
      await mira('recogida tarjeta caída · cliente', x.C.id, `/apartado/${x.num}`, x.num, [ELIGE, [/TOTAL · NO SE COBRÓ/, /TOTAL · NOT CHARGED/]], DICE);
      await ido(x, 'recogida ida tarjeta caída · cliente', `/apartado/${x.num}`, [NO], DICE);
      await mira('recogida tarjeta caída · panel', x.du, deten(x, 'apt'), x.num, [PNO, [/Guárdalo hasta/, /Keep it until/]], [RETP, /(?:hasta|until) [^\n]*\.\./]);
      await mira('recogida tarjeta caída · lista', x.du, `/panel/${x.b}/hoy`, x.num, [[/NO SE COBRÓ/, /NOT CHARGED/]], []); }
    { const x = await M.peso({ lb: 2 }); await cae(x); const u = await solo(x);
      const rec = async () => { await q(`update operations set details = details || jsonb_build_object('weighed_at', now() - interval '11 minutes') where number = $1`, [x.num]); await MER.vencerMercado({ numero: x.num }); return (await q1(`select details ? 'rec10' as r from operations where number = $1`, [x.num])).r; };
      ok(await rec() === false, 'mercado con la tarjeta caída: no se le recuerda que apruebe');
      await mira('mercado tarjeta caída · cliente', x.C.id, `/mercado/${x.num}`, x.num, [[/Elige otra tarjeta/, /Choose another card/], ELIGE, [/Total real: \$20/, /Real total: \$20/], PNO], [/Se cobra cuando digas|It is charged when you say/, /Se liberan|is released/, RET, MAL]);
      await mira('mercado tarjeta caída · panel', x.du, deten(x, 'merc'), x.num, [[/cancelar el pedido|cancela el pedido/, /cancel the order/], PNO, [/Cancelar pedido/, /Cancel order/]], [RET]);
      await mira('mercado tarjeta caída · equipo', u, deten(x, 'merc'), x.num, [AVISA, [/El pago no está confirmado/, /The payment is not confirmed/]], [...PNO, /cancela el pedido|cancel the order|cancelarlo|or cancel it|Cancelar pedido|Cancel order/, RET]);
      await otra(x, 2200); ok(await rec() === true, 'con otra tarjeta puesta, el recordatorio vuelve');
      await mira('mercado otra tarjeta · cliente', x.C.id, `/mercado/${x.num}`, x.num, [[/Se cobra cuando digas que está bien/, /It is charged when you say it is OK/], [/Retenido/, /Held/]], [ELIGE[0], ELIGE[1]]); }

    // Pesó más de lo aceptado con la tarjeta caída: se compara con lo que aceptó, no con algo retenido que ya no está.
    { const x = await M.peso({ lb: 3 }); await cae(x); await q(`update operations set details = details - 'ok_mas' - 'ok_mas_no' where number = $1`, [x.num]);
      await mira('mercado peso de más, tarjeta caída · panel', x.du, deten(x, 'merc'), x.num, [[/pasa en \$8 lo que el cliente aceptó \(\$22\)/, /is \$8 over what the client agreed to \(\$22\)/], [/primero tiene que poner otra tarjeta/, /they first have to add another card/]], [RET, /Pedir OK por|Ask OK for/]);
      await q(`update operations set details = details || jsonb_build_object('ok_mas', 800, 'ok_mas_no', now()) where number = $1`, [x.num]);
      await mira('mercado sin su OK, tarjeta caída · panel', x.du, deten(x, 'merc'), x.num, [[/Sin su OK para pagar más/, /Without their OK to pay more/]], [RET]); }

    // Y con el OK ya pedido ($50 sobre $22): no se pregunta por más hasta que haya otra tarjeta; con otra, vuelve.
    { const x = await M.peso({ lb: 5 }); await cae(x); const SI = /Está bien, cobrar|Looks good, charge/, MAS = /Se retienen \$28|se retienen \$28|\$28 more is held/;
      await mira('mercado OK por más, tarjeta caída · cliente', x.C.id, `/mercado/${x.num}`, x.num, [ELIGE, [/Primero elige otra tarjeta y después tú dices/, /First choose another card, then you say/], [/Si no la pones antes de las/, /If you do not add it before/], PNO], [SI, MAS, RET, MAL]);
      await mira('mercado OK por más, tarjeta caída · panel', x.du, deten(x, 'merc'), x.num, [[/Pediste su OK por \$28 más, pero su tarjeta/, /You asked their OK for \$28 more, but their card/], PNO], [/tiene 10 minutos para contestar|they have 10 minutes to answer/, /Pedir OK por|Ask OK for/, RET]);
      await otra(x, 2200); await mira('mercado OK por más, otra tarjeta · cliente', x.C.id, `/mercado/${x.num}`, x.num, [[/Está bien, cobrar \$50/, /Looks good, charge \$50/], [/más de lo que retuvimos \(\$22\)/, /heavier than the hold \(\$22\)/]], [ELIGE[0], ELIGE[1], /Primero elige otra tarjeta|First choose another card/]);
      await q(`update payments set failure_code = 'canceled', updated_at = now() - interval '1 hour' where operation_id = (select id from operations where number = $1)`, [x.num]); await q(`update operations set details = details || jsonb_build_object('weighed_at', now() - interval '1 hour') where number = $1`, [x.num]);
      await q(`insert into notif_once (key, at) select 'ret_no:' || p.stripe_payment_intent || ':ya:' || p.user_id::text, now() - interval '1 hour' from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'full' and p.status = 'held' on conflict do nothing`, [x.num]); // se le avisó hace una hora
      await mira('mercado sin otra tarjeta a tiempo · cliente', x.C.id, `/mercado/${x.num}`, x.num, [[/Tu pedido sigue en pie: con otra tarjeta, continúa/, /add another card and it continues/], [/No se cobra más de lo que aceptaste/, /No more than what you agreed to is charged/]], [SI, RET, MAL]); }

    { const x = await pide('fiesta'); await muere(x); bien(await x.confirma(), 'fiesta'); const u = await solo(x);
      await mira('fiesta sin cobro · equipo', u, deten(x, 'fiesta'), x.num, [[/Aquí hay dinero de por medio\. Pídele al dueño/, /There is money involved here\. Ask the owner/]], [...PNO, /dinero que devolver|money to refund/, RET]); }
  } finally { await b.close(); }
});
