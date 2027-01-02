// Los mensajes de un negocio que cambia de dueño: quien llega lee desde el cambio y lo último que nadie contestó; lo demás se queda con quien la atendió. El cliente y el equipo de To'Latino la
// leen entera. Por el camino real (negocio-cambios › ponerDueno), archivos REALES contra la base y con el rol de la app.
// Uso: node pruebas/e2e/mensajes-de-su-dueno.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 600)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('msjdu', 'Local de mensajes'), { B, DU, q, q1, persona, crypto } = K, L = K.L;
  Object.assign(K.S, { 'apps/web/lib/compa/ayuda-indice.ts': { trozosCompa: async () => [], audienciasDe: async () => ['negocio'], articulo: async () => null, titulosVisibles: async () => ({}) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
  const nace = async (sql, v = []) => { const c = await K.db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); const r = (await c.query(sql, v)).rows[0]; await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw new Error(`${e.message} · ${sql.slice(0, 160)}`); } finally { c.release(); } };
  try {
    await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, DU]);
    const M = L('mensajes'), TR = L('traduccion'), Q = L('de-quien'), DBL = L('db'), AC = L('acceso-db');
    let min = 600; const hace = () => `${min -= 5} minutes`;
    const hilo = async (u, o = {}) => (await nace(`insert into chat_threads (user_id, business_id, city_id, last_at, last_from, last_text, biz_unread, created_at, context, operation_id) values ($1::uuid, $2, 'hzl', now(), 'user', 'zz', 0, now() - interval '5 days', '{"es":"Pedido #zzviejo","en":"Order #zzviejo"}', $3::bigint) returning id::text`, [u, B, o.op ?? null])).id;
    const escribe = async (h, de, t, x = {}) => { const d = x.ahora ? '0 seconds' : x.dias ? `${x.dias} days` : hace(), f = x.foto ? crypto.randomUUID() : null, quien = de === 'user' ? x.u : null;
      if (f) await nace(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values ($1::uuid, 'chat', 'x', $2, $3::uuid, 'visible', true)`, [f, `privado/m/${f}.webp`, quien]);
      const m = (await nace(`insert into chat_messages (thread_id, sender, sender_user_id, body, media_id, lang, compa, created_at) values ($1::bigint, $2, $3::uuid, $4, $5::uuid, $6, $7, now() - $8::interval) returning id::text`, [h, de, quien, t, f, de === 'user' ? 'es' : null, !!x.compa, d])).id;
      await nace(`update chat_threads set last_at = now() - $2::interval, last_from = $3, last_text = $4, biz_unread = biz_unread + $5 where id = $1::bigint`, [h, d, de, t, x.sin ? 1 : 0]); return { id: m, f }; };
    const pedido = async (u, st) => (await nace(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, sent_at, confirmed_at, done_at, scheduled_at) values ($1, 'order', 'hzl', $2, $3::uuid, $4, 'accepted', 'pickup', '{}', 2000, 2000, 'none', gen_random_uuid(), true, now() - interval '3 hours', now() - interval '3 hours', ${st === 'done' ? "now() - interval '2 hours'" : 'null'}, now() + interval '1 hour') returning id::text, number as num`, [`H-9${Date.now() % 1e7}${Math.floor(Math.random() * 90 + 10)}`, B, u, st]));
    const [ana, beto, caro, dora, eva] = [await persona('Ana'), await persona('Beto'), await persona('Caro'), await persona('Dora'), await persona('Eva')];
    // Ana: habló con el de antes y le contestó; después dejó dos mensajes sin respuesta. Beto: todo contestado, con un pedido en curso. Caro: contestada y nada más. Dora: le contestó El Compa. Eva: sigue hablando después.
    const viejoA = await pedido(ana, 'done'), hA = await hilo(ana, { op: viejoA.id }), a1 = await escribe(hA, 'user', 'zzsecreto uno', { u: ana, foto: true }), a2 = await escribe(hA, 'business', 'zzsecreto dos'), a3 = await escribe(hA, 'user', 'zzespera uno', { u: ana, foto: true }), a4 = await escribe(hA, 'user', 'zzespera dos', { u: ana });
    const vivoB = await pedido(beto, 'confirmed'), hB = await hilo(beto, { op: vivoB.id }); await escribe(hB, 'user', 'zzsecreto tres', { u: beto }); await escribe(hB, 'business', 'zzsecreto cuatro');
    const hC = await hilo(caro), c1 = await escribe(hC, 'user', 'zzsecreto cinco', { u: caro, foto: true }); await escribe(hC, 'business', 'zzsecreto seis');
    await pedido(dora, 'confirmed'); const hD = await hilo(dora); await escribe(hD, 'user', 'zzsecreto siete', { u: dora }); await escribe(hD, 'auto', 'zzsecreto ocho', { compa: true });
    const hE = await hilo(eva); await escribe(hE, 'user', 'zzsecreto nueve', { u: eva }); await escribe(hE, 'business', 'zzsecreto diez');
    // Fe: El Compa le dijo que le pasaba el mensaje al negocio, y nadie le contestó.
    const fe = await persona('Fe'), hF = await hilo(fe); await escribe(hF, 'user', 'zzsecreto once', { u: fe }); await escribe(hF, 'business', 'zzsecreto doce'); await escribe(hF, 'user', 'zzpasa', { u: fe });
    { const m = await escribe(hF, 'auto', 'zzse lo paso', { compa: true }), cv = (await nace(`insert into compa_conversations (number, use, channel, surface, user_id, city_id, lang, business_id, chat_thread_id) values ('CP-' || nextval('compa_conversation_seq'), 'auto_reply', 'app', 'business_chat', $1::uuid, 'hzl', 'es', $2, $3::bigint) returning id::text`, [fe, B, hF])).id;
      await nace(`insert into compa_handoffs (conversation_id, "to", reason, chat_thread_id, chat_message_id) values ($1::bigint, 'owner', 'owner', $2::bigint, $3::bigint) returning id`, [cv, hF, m.id]); }
    await nace(`update chat_threads set phone_shared_at = now() - interval '3 hours' where id = $1::bigint`, [hA]);
    const txt = (x) => (x?.msjs ?? []).map((m) => m.t).join('|'), secreto = (x) => /zzsecreto|zzviejo/.test(JSON.stringify(x ?? null));
    const lee = async (u) => { const R = {}; for (const [k, h] of Object.entries({ A: hA, B: hB, C: hC, D: hD, E: hE })) R[k] = await M.conversacionNegocio(B, h, u); return R; };
    const COMPA = async (h) => { const S = `select string_agg(m.body, '|' order by m.id) as t from chat_messages m where m.thread_id = $1 and m.hidden_at is null and ${L('compa/interruptores').DESDE_COMPA_SQL('m', '$2')}`; return (await AC.qAcceso({ sistema: 'compa-auto' }, S, [h, B])).rows[0].t ?? ''; };
    const traduce = async (u, m) => { const r = await TR.traducir('chat_message', m.id, { userId: u }, 'es'); return r.ok ? 'ok' : r.motivo ?? r.que ?? JSON.stringify(r); };

    console.log('Antes del cambio, todo como siempre');
    { const R = await lee(DU), H = (await M.hilosNegocio(B, 'todas', null, true)).hilos; ok(txt(R.A) === 'zzsecreto uno|zzsecreto dos|zzespera uno|zzespera dos' && Object.values(R).every((x) => x && !x.deAntes) && H.length === 6 && secreto(H), 'quien la atiende lee todo', { A: txt(R.A) });
      ok((await COMPA(hA)).includes('zzsecreto uno') && !(await Q.mensajeDeAntes(B, a1.id)), 'y El Compa y las fotos, igual'); }
    const antes = { tr: await traduce(DU, a1) }, clienteAntes = txt(await M.conversacionCliente(ana, B));

    const NU = await persona('Nueva'); await DBL.tx((c) => L('negocio-cambios').ponerDueno(c, B, NU, 'transfer', null)); await new Promise((r) => setTimeout(r, 60));

    console.log('Quien llega');
    { const R = await lee(NU);
      ok(txt(R.A) === 'zzespera uno|zzespera dos' && R.A.deAntes && R.A.msjs[0].foto === `/api/mensajes/foto/${a3.f}`, 'de quien esperaba respuesta: solo lo que nadie contestó, con su foto, y dice que hay de antes', { A: txt(R.A) });
      ok(R.A.ctx === null && R.B.ctx !== null, 'el pedido ya terminado no se nombra; el que sigue, sí', { A: R.A.ctx, B: R.B.ctx });
      ok(R.B && !R.B.msjs.length && R.B.deAntes && R.D && !R.D.msjs.length && R.D.deAntes && R.C === null && R.E === null, 'con un pedido en curso la conversación se abre, sin lo ya contestado (tampoco por El Compa); contestada y sin nada más, no se abre', R);
      const H = (await M.hilosNegocio(B, 'todas', null, true)).hilos, f = (h) => H.find((x) => x.id === h);
      ok(H.length === 4 && f(hA).last === 'zzespera dos' && f(hA).pregunta === 'zzespera dos' && f(hB).lastFrom === 'system' && /dueño anterior\. · What came before/.test(f(hB).last) && f(hB).pregunta === null && !f(hD).lastCompa && !secreto(f(hA)) && !/zzsecreto/.test(JSON.stringify(H)), 'la lista no enseña lo último de antes', H);
      ok((await M.nuevosNegocio(B, hA, '0', NU)).map((x) => x.t).join('|') === 'zzespera uno|zzespera dos' && !(await M.nuevosNegocio(B, hB, '0', NU)).length && !(await M.nuevosNegocio(B, hC, '0', NU)).length, 'ni pidiendo lo nuevo desde el principio'); }
    { const x = await M.conversacionNegocio(B, hF, NU); ok(txt(x) === 'zzpasa|zzse lo paso' && x.deAntes, 'El Compa dijo que se lo pasaba al negocio: sigue esperando, y quien llega lo ve', txt(x)); }
    ok((await Q.mensajeDeAntes(B, a1.id)) && !(await Q.mensajeDeAntes(B, a3.id)) && (await Q.mensajeDeAntes(B, c1.id)) && (await Q.mensajeDeAntes('barberia-0', a3.id)), 'la foto: la de antes no; la que nadie contestó, sí; otro negocio, no');
    { const t = [antes.tr, await traduce(NU, a1), await traduce(NU, a3), await traduce(NU, c1), await traduce(ana, a1)]; ok(t[0] === t[2] && t[0] === t[4] && t[1] !== t[0] && t[3] === t[1], '«Ver traducción»: lo mismo; la persona, lo suyo como siempre', t); }
    ok((await COMPA(hA)) === 'zzespera uno|zzespera dos' && (await COMPA(hB)) === '', 'El Compa lee lo mismo que quien llega');
    { const AU = L('compa/respuesta-auto'), R = (await AU.ajustesAuto(B, ['all'])).registro; ok(!secreto(R), 'ni sale en lo que contestó El Compa', R); }

    console.log('Toda acción que recibe un número de conversación');
    { const CV = L('compa/conversacion'), otro = await persona('Otra'), no = (r) => !r.ok && /No encontramos esa conversación/.test(r.msg.es), b = (h, n = B) => CV.borradorNegocio({ userId: NU }, { negocio: n, hilo: h, lang: 'es' });
      const fila = () => q1(`select t.*, (select count(*)::int from chat_messages m where m.thread_id = t.id) as n from chat_threads t where id = $1::bigint`, [hC]), f0 = JSON.stringify(await fila()); await q(`update businesses set phone = '+15705550199' where id = $1`, [B]);
      const R = { borrador: await b(hC), reportar: await M.reportarChat(NU, hC, 'business', B, 'otro', ''), contestar: await M.enviarNegocio(B, 'Prueba', NU, hC, 'hola'), telefono: await M.compartirTelefono(B, NU, hC), asignar: await M.asignarHilo(B, hC, NU), bloquear: await M.bloquearHilo(B, NU, hC, true) };
      ok(Object.values(R).every(no) && JSON.stringify(await fila()) === f0 && !(await q1(`select 1 as x from content_reports where target_kind = 'chat' and target_id = $1`, [hC])), 'una de antes: a las seis, no; y no cambia nada', R);
      const O = { borrador: await b(hA, 'barberia-0'), reportar: await M.reportarChat(otro, hA, 'business', 'barberia-0', 'otro', ''), persona: await M.reportarChat(otro, hA, 'user', null, 'otro', ''), contestar: await M.enviarNegocio('barberia-0', 'Prueba', otro, hA, 'hola'), telefono: await M.bloquearHilo('barberia-0', otro, hA, true) };
      ok(Object.values(O).every((r) => !r.ok) && no(O.borrador) && no(O.reportar) && no(O.persona), 'otro negocio y otra persona: no', O);
      const s = await b(hA); ok(!no(s), 'una suya sí la encuentra', s.msg ?? s.ok); const rp = await M.reportarChat(NU, hA, 'business', B, 'otro', ''); ok(rp.ok, 'y la puede reportar', rp); }

    console.log('Después del cambio');
    ok((await M.enviarNegocio(B, 'Prueba', NU, hA, 'zznuevo uno')).ok && txt(await M.conversacionNegocio(B, hA, NU)) === 'zzespera uno|zzespera dos|zznuevo uno', 'contesta, y sigue viendo a qué contestó');
    { const a = (await M.conversacionNegocio(B, hA, NU)).telCompartido, r = await M.compartirTelefono(B, NU, hA), x = await M.conversacionNegocio(B, hA, NU); ok(!a && r.ok && x.telCompartido && /compartió su teléfono/.test(txt(x)), 'puede compartir su teléfono aunque el de antes lo hubiera hecho', { a, r }); }
    { const r = await M.enviarCliente(eva, B, 'zznuevo dos'), x = await M.conversacionNegocio(B, hE, NU); ok(r.ok && /zznuevo dos/.test(txt(x)) && !secreto(x.msjs) && x.deAntes, 'quien vuelve a escribir: se ve desde ahí, no lo de antes', { r, t: txt(x) }); }
    ok(txt(await M.conversacionCliente(ana, B)) === `${clienteAntes}|zznuevo uno|${(await q1(`select body as t from chat_messages where thread_id = $1::bigint order by id desc limit 1`, [hA])).t}` && secreto({ x: txt(await M.conversacionCliente(eva, B)) }), 'el cliente la ve entera');
    { const n = (await AC.qAcceso({ equipo: DU }, `select count(*)::int as n from chat_messages where thread_id = $1::bigint`, [hA])).rows[0].n; ok(n === 6, 'al equipo la base le da todos, como siempre', n); }

    console.log('Si el negocio vuelve a quien lo tenía');
    await DBL.tx((c) => L('negocio-cambios').ponerDueno(c, B, DU, 'transfer', null)); await new Promise((r) => setTimeout(r, 60));
    { const x = await M.conversacionNegocio(B, hA, DU), t = txt(x); ok(/zzsecreto uno\|zzsecreto dos/.test(t) && !/zznuevo uno/.test(t), 'lee lo suyo de antes, y no lo que contestó la otra persona', t); }
  } catch (e) { fallas++; console.log('✗ se cortó:', e); }
  await K.fin(fallas); console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
