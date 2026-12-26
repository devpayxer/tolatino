// 25 dic (dinero) · Lo que DICE la pantalla de algo ya aceptado, enviado o entregado, según lo que de verdad pasó con el cobro: «Pagaste» o «Se cobraron» solo con el cobro hecho;
// con un «no» del banco, que no se cobró; con el banco callado, que todavía no confirma; con una parte cobrada, la parte. En la página y en el panel, en español en el teléfono y en
// inglés en la computadora. Un envío con tarjeta nunca dice «Pagas en la caja».
// Uso: node pruebas/e2e/cobro-en-pantalla.cjs (la app y la base de pruebas arriba). Capturas en $PRUEBAS_SALIDA/cap/.
const crypto = require('crypto'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ENT = require('../lib/entorno.cjs'), { q, q1, lib, M, cancela, cuenta } = require('../lib/motores-dinero.cjs');
const { ok, corre } = cuenta(), CAP = path.join(ENT.S, 'cap'); fs.mkdirSync(CAP, { recursive: true });
const MER = lib('mercado'), VI = lib('viajes');
const bien = (r, que) => { if (!r?.ok) throw new Error(`${que} ${JSON.stringify(r).slice(0, 300)}`); return r; };
const pide = async (m, l4 = '4242') => { const x = await M[m](); bien(await x.toca(await x.C.tarjeta(l4), await x.llave()), m); x.num ??= (await x.C.pagos())[0].num; return x; };
const muere = async (x) => cancela((await x.C.pagos())[0].pi);
const MAL = /(?<!\p{L})(?:Pagaste|Se cobraron|Cobrado \$|You paid|was charged\.|\$[\d.,]+ charged)/u, RET = /(?<!\p{L})(?:retenid[oa]s?|RETENID[OA]|HELD|held)(?!\p{L})/u, NADA = /no se te cobró nada|you were not charged anything/i;
const DUDA = [/Tu banco todavía no confirma el cobro de \$/, /Your bank has not confirmed the \$[\d.,]+ charge yet/], NO = [/No se pudo cobrar tu tarjeta y no se te cobró nada/, /Your card could not be charged and you were not charged anything/];
const PNO = [/no se cobró/i, /not charged/i], PDUDA = [/cobro sin confirmar/i, /charge not confirmed/i];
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
  } finally { await b.close(); }
});
