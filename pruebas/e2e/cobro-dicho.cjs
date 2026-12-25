// 25 dic (dinero) · Lo que se le dice a cada quien de un cobro es lo que pasó, motor por motor:
//   · cobró: se dice, con su monto; · el banco no contesta: nadie dice «se cobró», se dice que todavía no confirma y, cuando se cobra, se avisa a los dos una vez;
//   · la retención ya no se deja cobrar: a la persona, que no se le cobró nada; al negocio, que no se pudo; UNA alerta al equipo; y nada de eso se repite.
// Corre dos veces seguidas. Uso: node pruebas/e2e/cobro-dicho.cjs [motor…]
const crypto = require('crypto'), { q, lib, M, plan, cancela, seguro, avisos, alertas, cuenta } = require('../lib/motores-dinero.cjs');
const { ok, corre } = cuenta(), DICE = (t) => /\bse cobr(ó|aron)(?![a-z])|\$\d+ cobrado/i.test(t.replace(/no se (te |les? )?cobr(ó|aron)/gi, '')), ESPERA = (t) => /todavía no (confirma|está confirmado|se cobró)/.test(t), NUNCA = (t) => /no se te cobró nada|no se pudieron cobrar|no deja cobrar/.test(t);
// Cada uno: cómo se llega al cobro (`haz`), con la tarjeta dicha.
const confirma = (m) => async (l4) => { const x = await M[m](), r = await x.toca(await x.C.tarjeta(l4), await x.llave()); if (!r.ok) throw new Error(`${m}: ${JSON.stringify(r)}`); x.num ??= r.numero;
  x.haz = () => (m === 'viaje' ? lib('viajes').responderViaje(x.b, x.num, 'confirmar', x.du) : x.confirma()); return x; };
const acepta = (m) => async (l4) => { const x = await M[m](), pm = await x.C.tarjeta(l4), k = await x.llave(); x.haz = () => x.toca(pm, k); x.alCobrar = true; return x; };
const CASOS = { viaje: confirma('viaje'), insc: confirma('insc'), fiesta: confirma('fiesta'), noche: confirma('noche'), precio: acepta('precio'), evp: acepta('evp'),
  envio: async (l4) => { const x = await M.envio(), r = await x.toca(await x.C.tarjeta(l4), await x.llave()); if (!r.ok) throw new Error('envio ' + JSON.stringify(r)); await x.paso('tengo'); x.haz = () => x.paso('enviado'); return x; },
  peso: async (l4) => { const pm = `pm_sim_visa_${l4}_${crypto.randomUUID().slice(0, 8)}`, x = await M.peso({ lb: 2, pm }); x.previo = 0; x.haz = () => x.toca(); return x; } };
const barre = async (x) => { await q(`update payments set held_at = now() - interval '6 minutes', updated_at = now() - interval '6 minutes' where business_id = $1 and status = 'held'`, [x.b]);
  for (const [f, n] of [['cobros', 'repararPagos'], ['apartados', 'repararApartados'], ['mercado', 'repararMercado']]) await seguro(lib(f)[n](x.b));
  await q(`update operations set updated_at = now() - interval '29 days' where number = $1`, [x.num]); await lib('cobro-dicho').barrerCobrosPorDecir(); };
const textos = (A, a) => A.filter((y) => !a || y.a === a).map((y) => `${y.title}: ${y.body}`);
const QUE = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CASOS);
corre(async () => {
  for (const m of QUE) { console.log(m);
    { const x = await CASOS[m]('4242'), n0 = (await avisos(x)).length, r = await seguro(x.haz()), A = (await avisos(x)).slice(n0), p = await x.C.pagos(); await barre(x);
      ok(r.ok && p.at(-1).st === 'captured' && textos(A).some(DICE) && !textos(A).some((t) => ESPERA(t) || NUNCA(t)) && (await avisos(x)).length === n0 + A.length, 'se cobró: se dice una vez', { r, p, A: textos(A) }); }
    for (const [l4, que] of [['0404', 'no contesta'], ['0408', 'cobra y su respuesta se pierde']]) {
      const x = await CASOS[m](l4), n0 = (await avisos(x)).length, r = await seguro(x.haz()), A = (await avisos(x)).slice(n0), p = await x.C.pagos();
      ok(r.ok && p.at(-1).st === 'held' && !textos(A).some((t) => DICE(t) || NUNCA(t)) && (textos(A).some(ESPERA) || ESPERA(r.dice?.es ?? r.mensaje?.es ?? '')) && !(await alertas(p)).length, `el banco ${que}: nadie dice que se cobró`, { r, p, A: textos(A) });
      if (l4 === '0404') { await barre(x); ok((await avisos(x)).length === n0 + A.length, 'y mientras no contesta no se repite nada', textos((await avisos(x)).slice(n0 + A.length)));
        await q(`update sim_intents set card = replace(card, '_0404_', '_4242_') where id = $1`, [p.at(-1).pi]); }
      await barre(x); await barre(x); const B = (await avisos(x)).slice(n0 + A.length), pp = await x.C.pagos();
      ok(pp.at(-1).st === 'captured' && textos(B, 'persona').filter((t) => /cobr/i.test(t)).length === 1 && textos(B, 'negocio').filter((t) => /cobr/i.test(t)).length === 1, 'cuando se cobra, a los dos, una vez', { pp, B: textos(B) }); }
    { const x = await CASOS[m]('4242'), n0 = (await avisos(x)).length; if (x.alCobrar) plan.cobrar = cancela; else await cancela((await x.C.pagos())[0].pi);
      const r = await seguro(x.haz()); plan.cobrar = null; await barre(x); await barre(x); const A = (await avisos(x)).slice(n0), p = await x.C.pagos();
      ok(!textos(A).some((t) => DICE(t) || ESPERA(t)) && A.filter((y) => y.a === 'persona' && /^cobro_(no|otra)$/.test(y.tpl)).length === 1 && A.filter((y) => y.tpl === 'biz_cobro_no').length === 1 && (await alertas(p)).length === 1, 'ya no se deja cobrar: a cada quien una vez, y una alerta', { r, p, A: textos(A), al: await alertas(p) }); }
  }
});
