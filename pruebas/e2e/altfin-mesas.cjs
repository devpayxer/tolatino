// 9t (28 nov, LAUNCH «Queda sin aviso…: la mesa de restaurante que vence») · Una solicitud de mesa que nadie contesta se cerraba en silencio. Dos casos, el código REAL
// (reservas › vencerMesas): (1) el restaurante no contestó la solicitud a tiempo → «rsv_exp» al cliente y «biz_rsv_exp» al restaurante; (2) el cliente no contestó la otra hora
// que le propusieron → «rsv_alt_fin» y «biz_rsv_alt_fin». UNA vez cada uno (solo la pasada que la cierra avisa, aunque corran tres a la vez); la que todavía está a tiempo no
// se toca; el cambio que pidió el cliente (otra familia) sigue con su aviso de siempre. Una mesa no cobra ni retiene nada: no hay dinero y el aviso no promete ni niega nada.
// Precondiciones propias (corre dos veces seguidas): su negocio, su cliente y sus mesas; el barrido va filtrado por SU negocio y SU número.
// Uso: node pruebas/e2e/altfin-mesas.cjs   (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok) y el total al final.
const A = require('../lib/alt-fin.cjs');
const { db, q1, n1, ok, avisados } = A;
const opciones = []; // las opciones con que se mandó cada aviso al cliente (href, sinSms)
const viejos = []; // los avisos de la otra familia (el cambio que pidió el cliente), por avisarMesa
const avisos = { ...A.avisos, avisarMesa: async (num, t) => { viejos.push([num, t]); }, avisar: async (u, t, v, o) => { avisados.push(['u', u, t, v]); opciones.push([t, o]); return true; } };
const R = A.modulo('apps/web/lib/reservas.ts', { './avisos': avisos });
const TPL = ['rsv_exp', 'rsv_alt_fin', 'biz_rsv_exp', 'biz_rsv_alt_fin'];
const primero = (av, t) => { const a = av.filter((x) => x[2] === t)[0]; return a ? a[3] : {}; };

(async () => {
  try {
    const u = await A.usuario('AltFinMesa');
    console.log('Mesas: la solicitud que vence sin respuesta avisa a los dos');
    const B = await A.negocio('af-me', 'NEG-FOOD', 'Prueba altfin mesas');
    const mesa = async (status, { vence, sms = true } = {}) => {
      const nu = A.num('R');
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, pay_mode, respond_by, client_key, is_test)
          values ($1, 'table', 'hzl', $2, $3, $4, now() + interval '3 days', 90, 4, $5::jsonb, 'none', $6::timestamptz, gen_random_uuid(), true) returning id::text`,
        [nu, B, u, status, JSON.stringify({ sms }), vence])).id;
      return { num: nu, op };
    };
    const propuesta = async (m, haceMin) => {
      const id = await A.propuesta(m.op, u, new Date(Date.now() + 3600e3), { at: '19:30' });
      await db.query(`update change_proposals set created_at = now() - make_interval(mins => $2::int) where id = $1::bigint`, [id, haceMin]);
    };
    const desde = (n0, t) => avisados.slice(n0).filter((a) => a[2] === t);
    const pasadas = (m) => R.vencerMesas({ negocio: B, numero: m.num });
    const estado = async (m) => (await q1(`select status as st from operations where id = $1::bigint`, [m.op])).st;
    const sinOtros = (n0, quedan) => avisados.slice(n0).every((a) => quedan.includes(a[2]));

    // ── (1) El restaurante no contestó la solicitud ──
    console.log(' · solicitud sin respuesta del restaurante');
    const X = await mesa('pending', { vence: new Date(Date.now() - 60e3) }), Y = await mesa('pending', { vence: new Date(Date.now() + 3600e3) });
    let n0 = avisados.length;
    await pasadas(X);
    ok((await estado(X)) === 'expired', 'la solicitud vence (expired)');
    let c = desde(n0, 'rsv_exp'), n = desde(n0, 'biz_rsv_exp');
    ok(c.length === 1 && c[0][0] === 'u' && c[0][1] === u, `un aviso «rsv_exp» al cliente (${c.length})`);
    ok(n.length === 1 && n[0][0] === 'b' && n[0][1] === B, `un aviso «biz_rsv_exp» al restaurante (${n.length})`);
    ok(c[0] && c[0][3].negocio && c[0][3].num === X.num && c[0][3].hora && c[0][3].dia && c[0][3].dia.es && c[0][3].dia.en, 'el aviso al cliente lleva negocio, número, día (ES/EN) y hora');
    ok(n[0] && n[0][3].cliente && n[0][3].num === X.num && n[0][3].dia.en && n[0][3].hora, 'el aviso al restaurante lleva cliente, número, día (ES/EN) y hora');
    ok(sinOtros(n0, TPL) && desde(n0, 'rsv_alt_fin').length === 0 && desde(n0, 'biz_rsv_alt_fin').length === 0, 'ningún aviso de la otra familia («otra hora») en este caso');
    const o1 = (opciones.find((o) => o[0] === 'rsv_exp') || [0, {}])[1];
    ok(o1.href === `/reserva/${X.num}` && o1.sinSms === false, `el aviso lleva su pantalla y respeta el SMS del cliente (${o1.href}, sinSms ${o1.sinSms})`);
    ok((await n1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'expired'`, [X.op])) === 1, 'la línea de tiempo anota «Nadie contestó a tiempo» una vez');
    ok((await n1(`select count(*)::int as n from payments where operation_id = $1::bigint`, [X.op])) === 0, 'una mesa no tiene cobro ni retención: no hay dinero que soltar');
    await pasadas(X); await pasadas(X);
    ok(desde(n0, 'rsv_exp').length === 1 && desde(n0, 'biz_rsv_exp').length === 1, 'otras dos pasadas: ni un aviso más a ninguna de las dos partes');
    ok(avisados.slice(n0).every((a) => a[1] === u || a[1] === B), 'ningún aviso a nadie más');
    n0 = avisados.length;
    await pasadas(Y);
    ok((await estado(Y)) === 'pending' && avisados.length === n0, 'la que todavía está a tiempo no se toca ni avisa');

    // ── Tres pasadas a la vez: una sola gana ──
    const W = await mesa('pending', { vence: new Date(Date.now() - 60e3) });
    n0 = avisados.length;
    await Promise.all([pasadas(W), pasadas(W), pasadas(W)]);
    ok(desde(n0, 'rsv_exp').length === 1 && desde(n0, 'biz_rsv_exp').length === 1, `tres pasadas a la vez: un aviso a cada parte (${desde(n0, 'rsv_exp').length} y ${desde(n0, 'biz_rsv_exp').length})`);

    // ── Sin «Avísame por SMS»: llega a la app, sin SMS ──
    const S = await mesa('pending', { vence: new Date(Date.now() - 60e3), sms: false });
    await pasadas(S);
    const oS = opciones.filter((o) => o[1] && o[1].href === `/reserva/${S.num}`)[0];
    ok(oS && oS[1].sinSms === true, 'si el cliente apagó el SMS de esa reservación, el aviso sale sin SMS');

    // ── (2) El cliente no contestó la otra hora ──
    console.log(' · otra hora que el cliente no contestó');
    const X2 = await mesa('change_proposed', { vence: null }), Y2 = await mesa('change_proposed', { vence: null });
    await propuesta(X2, 20); await propuesta(Y2, 5);
    n0 = avisados.length;
    await pasadas(X2);
    ok((await estado(X2)) === 'expired', 'la solicitud con otra hora vence (expired)');
    ok((await q1(`select status as st from change_proposals where operation_id = $1::bigint`, [X2.op])).st === 'expired', 'la otra hora propuesta vence');
    c = desde(n0, 'rsv_alt_fin'); n = desde(n0, 'biz_rsv_alt_fin');
    ok(c.length === 1 && c[0][0] === 'u' && c[0][1] === u, `un aviso «rsv_alt_fin» al cliente (${c.length})`);
    ok(n.length === 1 && n[0][0] === 'b' && n[0][1] === B, `un aviso «biz_rsv_alt_fin» al restaurante (${n.length})`);
    ok(c[0] && c[0][3].negocio && c[0][3].dia.es && c[0][3].dia.en, 'el aviso al cliente lleva el negocio y el día (ES/EN)');
    ok(n[0] && n[0][3].cliente && n[0][3].num === X2.num && n[0][3].dia.en, 'el aviso al restaurante lleva el cliente, el número y el día (ES/EN)');
    ok(sinOtros(n0, TPL) && desde(n0, 'rsv_exp').length === 0 && desde(n0, 'biz_rsv_exp').length === 0, 'ningún aviso de «sin respuesta» del restaurante en este caso');
    await pasadas(X2); await pasadas(X2);
    ok(desde(n0, 'rsv_alt_fin').length === 1 && desde(n0, 'biz_rsv_alt_fin').length === 1, 'otras dos pasadas: ni un aviso más a ninguna de las dos partes');
    ok((await n1(`select count(*)::int as n from payments where operation_id = $1::bigint`, [X2.op])) === 0, 'sin cobro ni retención');
    n0 = avisados.length;
    await pasadas(Y2);
    ok((await estado(Y2)) === 'change_proposed' && avisados.length === n0, 'la otra hora que todavía está a tiempo no se toca ni avisa');

    // ── Lo de otra familia no cambia: el cambio que pidió el cliente y el restaurante no contestó ──
    const K = await mesa('confirmed', { vence: null });
    await db.query(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by) values ($1::bigint, 'time', '{"at":"20:00"}'::jsonb, $2, 'customer', now() - interval '1 minute')`, [K.op, u]);
    n0 = avisados.length;
    await pasadas(K);
    ok((await estado(K)) === 'confirmed' && TPL.every((t) => desde(n0, t).length === 0), 'el cambio de una reservación confirmada que no se contestó: sigue confirmada y no manda estos avisos');
    ok(viejos.length === 1 && viejos[0][0] === K.num && viejos[0][1] === 'rsv_chg_no', 'y sigue mandando el suyo de siempre («rsv_chg_no»), una vez');

    // ── Las plantillas ──
    console.log(' · plantillas');
    const T = (await db.query(`select key, sms, sms_mode, biz_pref, app, title, body from notif_templates where key = any($1)`, [TPL])).rows;
    ok(T.length === 4, 'las cuatro plantillas existen');
    for (const t of T) {
      const v = primero(avisados, t.key);
      ok(['es', 'en'].every((l) => t.title[l] && t.body[l]), `«${t.key}»: título y cuerpo en español e inglés`);
      const llena = (s, l) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] == null ? `{${k}}` : typeof v[k] === 'object' ? v[k][l] : String(v[k])));
      ok(['es', 'en'].every((l) => !/\{\w+\}/.test(llena(t.body[l], l)) && !/\{\w+\}/.test(llena(t.title[l], l))), `«${t.key}»: con lo que manda el código no queda ninguna {variable} sin llenar`);
      ok(!/\p{Extended_Pictographic}/u.test(JSON.stringify([t.title, t.body])), `«${t.key}»: sin emoji`);
      if (t.key.startsWith('biz_')) ok(t.sms === false && t.sms_mode === 'nunca' && t.biz_pref === 'reservas' && t.app === 'negocio', `«${t.key}»: al restaurante sin SMS, grupo «reservas», app del negocio`);
      else {
        ok(t.sms === true && t.sms_mode === 'sin_push' && t.app === 'cliente', `«${t.key}»: al cliente, SMS solo si no hay push`);
        ok(/cobr/i.test(t.body.es) && /charged/i.test(t.body.en), `«${t.key}»: dice que no se cobró nada (una mesa no cobra), en los dos idiomas`);
      }
    }
  } catch (e) { A.fallo(e); }
  await A.cerrar('altfin-mesas');
})();
