// Seguridad · S-149 · Lo que un aviso del negocio dice del dinero depende de lo que lleva cada quien (mismo criterio que el panel): el dueño y quien lleva Cobros leen los montos; quien solo lleva «Hoy y pedidos»
//   lee qué pasó y qué le toca hacer. El total y lo que se cobra en el local los lee todo el que atiende. Todas las plantillas que se reparten, en los dos idiomas, y avisos de verdad.
// Funciones reales (lib/avisos, lib/mesa-garantia, lib/citas-flujo), datos propios, vale dos veces seguidas. Uso: node pruebas/e2e/aviso-dinero-sin-cobros.cjs. Guardián avisoDineroSinCobros.
const crypto = require('crypto');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const P = panelAcciones(), { q1, db } = P;
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x).slice(0, 900))); };
const MONTO = /\$\s?\d/, COMO_VA = /\bbanco\b|\bbank\b|retenci[oó]n|retenid[oa]|\bthe (?:\S+ )?hold\b|disput|no est[aá] de acuerdo|disagree|no se pudo cobrar|could not be charged/i, POR_VER = new Set(['biz_env_nadie_retenido', 'biz_env_nadie_vuelta_retenido', 'biz_merc_abierto', 'biz_merc_mas_venc']), HUECO = /\{\w+\}|undefined|null|\[object/;
const DICE = { es: /el pago no está confirmado\. Avísale a quien lleva los cobros\./, en: /the payment is not confirmed\. Tell whoever handles payments\./ };
(async () => {
  try {
    const u = {}; for (const k of ['duena', 'caja', 'hoy', 'hoyen', 'silla', 'cliente']) u[k] = await P.persona(k);
    await db.query(`update users set lang = 'en' where id = $1::uuid`, [u.hoyen]);
    const N = (await P.negocio('NEG-BELL', u.duena, 'Salón Dinero')).id;
    await P.equipoCon(N, u.caja, ['ord', 'pay'], 'caja'); for (const k of ['hoy', 'hoyen']) await P.equipoCon(N, u[k], ['ord'], k);
    const quien = Object.fromEntries(Object.entries(u).map(([k, v]) => [v, k]));
    const leido = async (tpl, ref) => Object.fromEntries((await db.query(`select user_id::text as u, title || ' · ' || body as t from notifications where tpl = $1 and ref_id = $2 order by id`, [tpl, ref])).rows.map((x) => [quien[x.u] ?? '?', x.t]));
    const AV = P.accion('lib/avisos'), { DE_EQUIPO, LLAVES_DINERO, soloCobros, paraTodos, sinMontos } = P.accion('lib/aviso-dinero');

    // 1 · Todas las plantillas que se reparten a quien lleva «Hoy y pedidos»
    const T = (await db.query(`select key, title::text || body::text as t from notif_templates where app = 'negocio' and biz_parte = 'ord' order by key`)).rows;
    const malos = { monto: [], hueco: [], dueno: [], fijo: [], como: [], pasa: [] }; let conDinero = 0;
    for (const x of T) {
      const llaves = [...new Set([...x.t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))], v = {};
      for (const k of llaves) v[k] = LLAVES_DINERO.includes(k) ? soloCobros({ es: ' Se devolvieron $12.34.', en: ' $12.34 was refunded.' }) : 'algo';
      const ref = `${N}-${x.key}`; await AV.avisarNegocio(N, x.key, v, { ref: ['x', ref] });
      const r = { ...(DE_EQUIPO[x.key] ? await leido(DE_EQUIPO[x.key], ref) : {}), ...(await leido(x.key, ref)) }, hay = llaves.some((k) => LLAVES_DINERO.includes(k)); if (hay) conDinero++;
      for (const k of ['hoy', 'hoyen']) { if (r[k] && MONTO.test(r[k])) malos.monto.push(x.key); if (r[k] && HUECO.test(r[k])) malos.hueco.push(x.key); }
      if (x.key in DE_EQUIPO && (!r.duena || !r.caja || !!r.hoy !== !!DE_EQUIPO[x.key] || !!r.hoyen !== !!DE_EQUIPO[x.key])) malos.pasa.push(x.key);
      if (!POR_VER.has(x.key) && COMO_VA.test(`${r.hoy ?? ''} ${r.hoyen ?? ''}`)) malos.como.push(x.key);
      if (hay && !x.key.endsWith('_eq') && (!MONTO.test(r.duena ?? '') || (r.caja && !MONTO.test(r.caja)))) malos.dueno.push(x.key);
      if (/\$\d|comisi[oó]n|\bfee\b|la tarjeta|the card|Stripe/i.test(x.t)) malos.fijo.push(x.key);
    }
    ok(T.length > 60 && conDinero > 20, `se miraron todas las que se reparten (${T.length}, ${conDinero} hablan de dinero)`);
    ok(!malos.monto.length, 'a quien no lleva Cobros no le llega ningún monto', malos.monto); ok(!malos.hueco.length, 'y su texto sale entero, sin huecos', malos.hueco);
    ok(!malos.dueno.length, 'al dueño y a quien lleva Cobros sí les llega', malos.dueno); ok(!malos.fijo.length, 'ninguna lleva el dinero escrito dentro del texto', malos.fijo);

    ok(!malos.como.length, 'a quien no lleva Cobros ningún texto fijo le cuenta cómo va el cobro', malos.como);
    ok(!malos.pasa.length, 'los siete que lo cuentan salen al dueño y a quien lleva Cobros; al resto, su versión, o nada si no tiene qué hacer', malos.pasa);

    // 2 · Lo que sí lee todo el que atiende, y la red
    { const ref = `${N}-todos`; await AV.avisarNegocio(N, 'biz_est_callo', { cliente: 'Rosa', num: 'C-1', que: 'algo', dinero: paraTodos({ es: ' Te paga $40.00 por la visita.', en: ' They pay you $40.00 for the visit.' }) }, { ref: ['x', ref] }); const r = await leido('biz_est_callo', ref);
      ok(/\$40\.00/.test(r.hoy) && /\$40\.00/.test(r.hoyen) && /\$40\.00/.test(r.duena), 'lo que se cobra en el local lo lee quien atiende', r); }
    { const ref = `${N}-red`; await AV.avisarNegocio(N, 'biz_renta', { cliente: 'Rosa', articulo: 'Mesa de $5', que: { es: 'se cobraron $33.10 por los días tarde', en: '$33.10 was charged for the late days' } }, { ref: ['x', ref] }); const r = await leido('biz_renta', ref);
      ok(!/33/.test(r.hoy + r.hoyen) && /33\.10/.test(r.duena) && /33\.10/.test(r.caja) && /Mesa de \$5/.test(r.hoy), 'un aviso guardado de antes, sin su otra versión, sale sin el monto; lo que escribió una persona no se toca', r); }
    ok(sinMontos({ total: '$9.00' }).total === '$9.00', 'el total lo lee todo el que atiende');

    // 3 · Avisos de verdad: la garantía de una mesa y la cita sin depósito
    const op = async (kind, extra = '') => { const num = `${kind === 'table' ? 'R' : 'C'}-${crypto.randomInt(1e8, 1e9)}`; const r = await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, pay_mode, details, scheduled_at, client_key, party_size) values ($1, $2, 'hzl', $3, $4::uuid, 'confirmed', 'app', '{"svc":{"es":"Corte","en":"Cut"},"dep":2500}'::jsonb, now() + interval '2 days', gen_random_uuid(), $5) returning id::text`, [num, kind, N, u.cliente, kind === 'table' ? 2 : null]); return { num, id: r.id }; };
    const G = P.accion('lib/mesa-garantia');
    for (const [st, tpl] of [['charged', 'biz_mesa_gar_cobrada'], ['failed', 'biz_mesa_gar_nopaso'], ['disputed', 'biz_mesa_gar_disputa']]) {
      const o = await op('table');
      // Por el mismo camino que en la base: nace activa, se debe, se cobra o no pasa. El aviso que se manda es el del último paso.
      await db.query(`insert into reservation_guarantees (operation_id, city_id, business_id, user_id, per_person_cents, party_size, amount_cents, cancel_free_h, free_until, pm, terms) values ($1::bigint, 'hzl', $2, $3::uuid, 1000, 2, 2000, 24, now(), 'pm_s149', '{}')`, [o.id, N, u.cliente]);
      const paso = (x) => db.query(`update reservation_guarantees set ${x} where operation_id = $1::bigint`, [o.id]);
      await paso(`status = 'due', cause = 'noshow', reason = 'no_llego', due_at = now() - interval '1 minute'`); await paso('notice_owed = null');
      if (st !== 'disputed') await paso(`status = 'charging'`);
      if (st === 'charged') await db.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated, payment_method) values ($1::bigint, $2::uuid, $3, 'hzl', 'full', 'card', $4, 2000, 2000, 0, 'captured', 'visa', '4242', now(), true, 'pm_s149')`, [o.id, u.cliente, N, `pi_sim_s149_${o.id}`]);
      await paso(`status = '${st}'${st === 'charged' ? ', payment_id = (select id from payments p where p.operation_id = reservation_guarantees.operation_id)' : ''}`);
      await G.avisarGarantia(o.id); const r = await leido(tpl, o.num), e = await leido('biz_mesa_gar_disputa_eq', o.num);
      ok(/\$20/.test(r.duena ?? '') && /\$20/.test(r.caja ?? '') && !r.hoy && !r.hoyen && !e.duena && !e.caja && (st === 'disputed' ? DICE.es.test(e.hoy) && /quita el cargo/.test(e.hoy) && DICE.en.test(e.hoyen) && /remove the charge/.test(e.hoyen) && !MONTO.test(e.hoy + e.hoyen) && !HUECO.test(e.hoy + e.hoyen) : !Object.keys(e).length), `garantía de una mesa (${tpl}): cómo va el cobro, solo para quien lleva Cobros; al resto, ${st === 'disputed' ? 'a quién avisarle y qué hacer' : 'nada'}`, { r, e });
    }
    { const o = await op('appointment'), CI = P.accion('lib/citas-flujo'); await CI.AVISOS.negocio(o.num, 'biz_cita_dep_no', { dep: soloCobros('$25.00', { es: 'la cita', en: 'booking' }), sigue: 'Sigue confirmada.' }); const r = await leido('biz_cita_dep_no', o.num), e = await leido('biz_cita_dep_no_eq', o.num);
      ok(/\$25\.00/.test(r.duena ?? '') && /\$25\.00/.test(r.caja ?? '') && !r.hoy && !r.hoyen && !e.duena && DICE.es.test(e.hoy) && /Sigue confirmada\./.test(e.hoy) && DICE.en.test(e.hoyen) && !MONTO.test(e.hoy + e.hoyen) && !HUECO.test(e.hoy + e.hoyen), 'la cita que quedó sin depósito: al equipo, que el pago no está confirmado y a quién avisarle, en los dos idiomas', { r, e }); }
    // La silla rentada: ese depósito es suyo. Lee que no se cobró (sin el monto, como hasta hoy), lleve la parte que lleve; el resto del equipo, su versión.
    for (const s of ['silla', 'hoy']) { const ref = `${N}-silla-${s}`; await AV.avisarNegocio(N, 'biz_cita_dep_no', { cliente: 'Rosa', servicio: 'Corte', dia: '3/1', hora: '10:00 AM', dep: soloCobros('$25.00', { es: 'la cita', en: 'booking' }), sigue: 'Sigue confirmada.' }, { ref: ['x', ref], tambien: u[s] });
      const r = await leido('biz_cita_dep_no', ref), e = await leido('biz_cita_dep_no_eq', ref);
      ok(/el depósito de la cita no se pudo cobrar/.test(r[s] ?? '') && !MONTO.test(r[s]) && !e[s] && DICE.en.test(e.hoyen ?? ''), `quien renta la silla (${s === 'silla' ? 'sin' : 'con'} «Hoy y pedidos») lee qué pasó con su depósito`, { r, e }); }
  } catch (e) { malas++; console.log('  ✗ se cayó:', String(e?.stack ?? e).slice(0, 900)); }
  finally { await P.cerrarSesiones().catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(malas ? `✗ aviso-dinero-sin-cobros: ${malas} fallo(s)` : 'OK aviso-dinero-sin-cobros'); process.exit(malas ? 1 : 0);
})();
