// 9t (28 nov, LAUNCH «Los avisos de “venció sin respuesta” de los demás barridos no tienen una prueba que cuente “una sola vez”») · El evento privado, el código REAL
// (evento-privado › vencerEvp), en sus dos casos: (1) el restaurante no contestó la solicitud a tiempo; (2) la propuesta del restaurante venció sin que el cliente la aceptara.
// En los dos: «evp_vence» al cliente y «evp_biz_vence» al restaurante, UNA vez cada uno (solo la pasada que la cierra avisa, aunque corran tres a la vez); la que todavía
// está a tiempo no se toca ni avisa. Sin depósito que soltar (este se cobra al aceptar). Los avisos se anotan en memoria, no se mandan.
// Precondiciones propias (corre dos veces seguidas): su negocio, su cliente y sus solicitudes; el barrido va filtrado por SU negocio y SU número.
// Uso: node pruebas/e2e/altfin-evp.cjs   (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok) y el total al final.
const A = require('../lib/alt-fin.cjs'), { cargar } = require('../lib/ts-servidor.cjs');
const { db, q1, n1, ok, avisados } = A;
const R = A.modulo('apps/web/lib/evento-privado.ts', { './monto-visto': cargar('apps/web/lib/monto-visto.ts'), './config': { valor: async () => '60', cfgSql: () => '48', valores: async () => ({ evp_responder_h: 24, evp_propuesta_h: 48 }) }, './mensajes': {} });
const TPL = ['evp_vence', 'evp_biz_vence'];

(async () => {
  try {
    const u = await A.usuario('AltFinEvp');
    const B = await A.negocio('af-ev', 'NEG-FOOD', 'Prueba altfin evento privado');
    const evp = async (status, { vence = null } = {}) => {
      const nu = 'EP-' + String(9000000000 + Math.floor(Math.random() * 99999999));
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, pay_mode, respond_by, client_key, is_test)
          values ($1, 'private_event', 'hzl', $2, $3, $4, now() + interval '20 days', 180, 12, '{}'::jsonb, 'app', $5::timestamptz, gen_random_uuid(), true) returning id::text`, [nu, B, u, status, status === 'pending' ? vence : null])).id;
      if (status === 'change_proposed') {
        await db.query(`insert into private_event_quotes (operation_id, business_id, city_id, version, kind, starts_at, duration_min, party_size, lines, subtotal_cents, tax_bp, tax_cents, total_cents, deposit_pct, deposit_cents, cancel_h, valid_until)
          values ($1::bigint, $2, 'hzl', 1, 'quote', now() + interval '20 days', 180, 12, '[{"l":{"es":"Menu","en":"Menu"},"q":12,"unit":2500,"k":"menu"}]'::jsonb, 30000, 0, 0, 30000, 25, 7500, 72, now())`, [op, B]);
        // La base fija el plazo al mandarla (el trigger de la propuesta): se mueve después, sin los triggers, solo en la prueba.
        const k = await db.connect();
        try { await k.query(`set session_replication_role = replica`); await k.query(`update private_event_quotes set valid_until = $2::timestamptz where operation_id = $1::bigint`, [op, vence]); }
        finally { await k.query(`set session_replication_role = default`).catch(() => undefined); k.release(); }
      }
      return { num: nu, op };
    };
    const desde = (n0, t) => avisados.slice(n0).filter((a) => a[2] === t);
    const pasadas = (m) => R.vencerEvp({ negocio: B, numero: m.num });
    const estado = async (m) => (await q1(`select status as st, status_detail as d from operations where id = $1::bigint`, [m.op]));
    const pasado = new Date(Date.now() - 60e3), futuro = new Date(Date.now() + 3600e3);

    const caso = async (nombre, status, detalle, textoCli, textoNeg) => {
      console.log(` · ${nombre}`);
      const X = await evp(status, { vence: pasado }), Y = await evp(status, { vence: futuro }), W = await evp(status, { vence: pasado });
      let n0 = avisados.length;
      await pasadas(X);
      const e = await estado(X);
      ok(e.st === 'expired' && e.d === detalle, `la solicitud vence (expired, ${e.d})`);
      const c = desde(n0, 'evp_vence'), n = desde(n0, 'evp_biz_vence');
      ok(c.length === 1 && c[0][0] === 'u' && c[0][1] === u, `un aviso «evp_vence» al cliente (${c.length})`);
      ok(n.length === 1 && n[0][0] === 'b' && n[0][1] === B, `un aviso «evp_biz_vence» al restaurante (${n.length})`);
      ok(c[0] && c[0][3].que.es === textoCli.es && c[0][3].que.en === textoCli.en && c[0][3].negocio, 'el aviso al cliente dice qué pasó (ES/EN) y lleva el negocio');
      ok(n[0] && n[0][3].que.es === textoNeg.es && n[0][3].que.en === textoNeg.en, 'el aviso al restaurante dice qué pasó (ES/EN)');
      ok(avisados.slice(n0).every((a) => TPL.includes(a[2]) && (a[1] === u || a[1] === B)), 'ningún otro aviso ni a nadie más');
      ok((await n1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'expired'`, [X.op])) === 1, 'la línea de tiempo anota «expired» una vez');
      ok((await n1(`select count(*)::int as n from payments where operation_id = $1::bigint`, [X.op])) === 0, 'sin cobro ni retención: no hay dinero que soltar');
      await pasadas(X); await pasadas(X);
      ok(desde(n0, 'evp_vence').length === 1 && desde(n0, 'evp_biz_vence').length === 1, 'otras dos pasadas: ni un aviso más a ninguna de las dos partes');
      n0 = avisados.length;
      await pasadas(Y);
      ok((await estado(Y)).st === status && avisados.length === n0, 'la que todavía está a tiempo no se toca ni avisa');
      n0 = avisados.length;
      await Promise.all([pasadas(W), pasadas(W), pasadas(W)]);
      ok((await estado(W)).st === 'expired' && desde(n0, 'evp_vence').length === 1 && desde(n0, 'evp_biz_vence').length === 1, `tres pasadas a la vez: un aviso a cada parte (${desde(n0, 'evp_vence').length} y ${desde(n0, 'evp_biz_vence').length})`);
      n0 = avisados.length;
      await Promise.all([pasadas(Y), pasadas(Y), pasadas(Y)]);
      ok((await estado(Y)).st === status && avisados.length === n0, 'tres pasadas a la vez sobre la que está a tiempo: ni se toca ni avisa');
    };
    await caso('solicitud sin respuesta del restaurante', 'pending', 'sin_respuesta',
      { es: 'No respondieron a tiempo.', en: 'They did not reply in time.' }, { es: 'No respondiste a tiempo.', en: 'You did not reply in time.' });
    await caso('propuesta vencida sin aceptarse', 'change_proposed', 'propuesta_vencida',
      { es: 'La propuesta venció sin aceptarse.', en: 'The proposal expired without being accepted.' }, { es: 'Tu propuesta venció sin aceptarse.', en: 'Your proposal expired without being accepted.' });

    console.log(' · plantillas');
    const T = (await db.query(`select key, sms, sms_mode, biz_pref, app, title, body from notif_templates where key = any($1)`, [TPL])).rows;
    ok(T.length === 2, 'las dos plantillas existen');
    for (const t of T) {
      const v = avisados.filter((a) => a[2] === t.key)[0][3];
      ok(['es', 'en'].every((l) => t.title[l] && t.body[l]), `«${t.key}»: título y cuerpo en español e inglés`);
      const llena = (s, l) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] == null ? `{${k}}` : typeof v[k] === 'object' ? v[k][l] : String(v[k])));
      ok(['es', 'en'].every((l) => !/\{\w+\}/.test(llena(t.body[l], l)) && !/\{\w+\}/.test(llena(t.title[l], l))), `«${t.key}»: con lo que manda el código no queda ninguna {variable} sin llenar`);
      ok(!/\p{Extended_Pictographic}/u.test(JSON.stringify([t.title, t.body])), `«${t.key}»: sin emoji`);
    }
  } catch (e) { A.fallo(e); }
  await A.cerrar('altfin-evp');
})();
