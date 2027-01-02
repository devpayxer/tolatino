// 2 ene · De un pedido (o una cita) y un motivo hay UN caso de Soporte abierto: desde la ayuda con El Compa y desde el formulario, otro toque lleva a la persona a ese. Lo nuevo que escribió queda
// ahí, lo ya dicho no se repite; cerrado, se abre otro; dos toques a la vez dan uno. Archivos REALES contra la base y con el rol de la app.
// Uso: node pruebas/e2e/soporte-un-caso.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('sop1', 'Local de Soporte'), { B, q, q1, persona, crypto } = K, L = K.L;
  Object.assign(K.S, { 'apps/web/lib/compa/ayuda-indice.ts': { trozosCompa: async () => [], audienciasDe: async () => ['vecino'], articulo: async () => null, titulosVisibles: async () => ({}) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
  const nace = async (s, v) => { const c = await K.db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); const r = (await c.query(s, v)).rows[0]; await c.query('commit'); return r; } finally { c.release(); } };
  try {
    const S = L('soporte'), P = L('compa/persona'), ana = await persona('Ana'), beto = await persona('Beto'), Q = { userId: ana, negocio: null };
    const op = async (u, kind, st = 'confirmed') => (await nace(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, sent_at, confirmed_at, scheduled_at) values ($1, $2, 'hzl', $3, $4::uuid, $5, $6, '{}', 2000, 2000, 'none', gen_random_uuid(), true, now(), now(), now() + interval '1 day') returning number`, [`${kind === 'order' ? '' : 'C-'}${9e8 + crypto.randomInt(9e7)}`, kind, B, u, st, kind === 'order' ? 'pickup' : null])).number;
    const P1 = await op(ana, 'order'), P2 = await op(ana, 'order'), C1 = await op(ana, 'appointment'), PB = await op(beto, 'order');
    const casos = async (u = ana) => (await q1(`select count(*)::int as n from support_cases where user_id = $1`, [u])).n, msjs = async (num) => (await q(`select m.body from support_messages m join support_cases c on c.id = m.case_id where c.number = $1 and m.sender = 'user' order by m.id`, [num])).map((x) => x.body);
    const conv = async (u, n) => Number((await q1(`insert into compa_conversations (number, use, channel, surface, user_id, city_id, lang, operation_id, business_id) select 'CP-' || nextval('compa_conversation_seq'), 'neighbor', 'app', 'help_sheet', $1::uuid, 'hzl', 'es', o.id, o.business_id from operations o where o.number = $2 returning id::text`, [u, n])).id);
    const toca = async (u, n, motivo, textos, tema) => P.pasarAPersona({ userId: u, conversacionId: await conv(u, n), motivo, textos, lang: 'es', operacion: n, tema });

    const ayer = () => nace(`update support_cases set created_at = created_at - interval '2 days' where user_id = $1::uuid`, [ana]); // el tope de casos del día no es lo que se mira aquí

    console.log('Desde la ayuda, con El Compa');
    const a = await toca(ana, P1, 'money', ['Me cobraron de más']), b = await toca(ana, P1, 'money', ['Me cobraron de más']);
    ok(a.ok && !a.ya && b.ok && b.ya && a.caso === b.caso && (await casos()) === 1 && (await msjs(a.caso)).length === 1, '«Me cobraron de más» dos veces: el mismo caso, sin repetir lo dicho', { a, b });
    const c = await toca(ana, P1, 'money', ['Me cobraron de más', 'Fueron 4 dólares de propina']); ok(c.caso === a.caso && (await msjs(a.caso)).join('|') === 'Me cobraron de más|Fueron 4 dólares de propina', 'lo nuevo que escribió queda en ese caso', await msjs(a.caso));
    ok((await q1(`select count(*)::int as n from compa_handoffs h join support_cases s on s.id = h.support_case_id where s.number = $1`, [a.caso])).n === 3, 'y cada conversación queda ligada a él');
    const d = await Promise.all([1, 2, 3, 4].map(() => toca(ana, P2, 'money', ['Me cobraron de más']))); ok(new Set(d.map((x) => x.caso)).size === 1 && d.filter((x) => !x.ya).length === 1 && d[0].caso !== a.caso, 'otro pedido, otro caso; cuatro toques a la vez, uno solo', d);
    const e = await toca(ana, P1, 'asked_person', ['Quiero hablar con una persona'], 'pedido'), f = await toca(ana, P1, 'asked_person', ['Quiero hablar con una persona'], 'pedido'); ok(e.caso !== a.caso && !e.ya && f.caso === e.caso, 'otro motivo del mismo pedido: su caso, también uno', { e, f });
    const g = await toca(ana, C1, 'asked_person', ['Quiero hablar con una persona'], 'cita'), h = await toca(ana, C1, 'asked_person', ['Quiero hablar con una persona'], 'cita'), g$ = await toca(ana, C1, 'money', ['Me cobraron dos veces']), h$ = await toca(ana, C1, 'money', ['Me cobraron dos veces']); ok(g.caso === h.caso && g$.caso === h$.caso && g.caso !== g$.caso, 'la cita, igual', { g, h, g$, h$ });
    const s1 = await toca(ana, P1, 'safety', ['Me siento en riesgo con esto']), s2 = await toca(ana, P1, 'safety', ['Me siento en riesgo con esto']); ok(s1.ok && s2.ok && s1.caso !== s2.caso, 'seguridad nunca se junta', { s1, s2 });

    console.log('Desde el formulario');
    await ayer(); const form = (x) => S.abrirCaso(Q, { tema: 'pago', operacion: P1, texto: 'El total no es el que vi', ...x });
    const n0 = await casos(), i = await form({ clave: crypto.randomUUID() }); ok(i.ok && i.ya && i.numero === a.caso && (await casos()) === n0 && (await msjs(a.caso)).at(-1) === 'El total no es el que vi', 'con uno abierto de ese pedido y tema: lleva a ese, con su mensaje', i);
    const de = await S.casoVecino(Q, i.numero); ok(de?.num === a.caso && de.msjs.some((m) => /El total/.test(m.body ?? '')), 'y la persona lo abre y lo lee'); const ot = await form({ tema: 'pedido' }); ok(ot.numero === e.caso, 'cada tema, el suyo', ot);
    await q(`update support_cases set status = 'waiting' where number = $1`, [a.caso]); await form({ texto: 'Sigo esperando la respuesta' }); ok((await q1(`select status as s from support_cases where number = $1`, [a.caso])).s === 'in_progress', 'si el equipo esperaba a la persona, vuelve al equipo');
    { const sube = async () => (await nace(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) select i, 'user', $1::text, 'privado/a/' || i || '.webp', ($1::text)::uuid, 'visible', true from (select gen_random_uuid() as i) x returning id::text`, [ana])).id;
      const foto = await sube(), x = { texto: 'Aquí va la foto del recibo', foto, clave: crypto.randomUUID() }, f1 = await form(x), m1 = (await msjs(a.caso)).length, f2 = await form(x), con = async () => (await q1(`select count(*)::int as n from support_messages where photo_media_id = $1::uuid`, [foto])).n;
      ok(f1.ok && f2.ok && f2.numero === a.caso && (await msjs(a.caso)).length === m1 && (await con()) === 1, 'reenviar lo mismo con su foto y su clave: entra una vez y no dice que falta', { f1, f2 });
      const f3 = await form({ ...x, texto: 'Y esto otro que faltaba' }); ok(f3.ok && (await con()) === 1 && (await msjs(a.caso)).at(-1) === 'Y esto otro que faltaba', 'la misma foto con texto nuevo: solo el texto', f3); const mala = await form({ foto: crypto.randomUUID(), texto: 'Con una foto que no existe' }); ok(!mala.ok && /La foto ya no está/.test(mala.msg.es), 'una foto que no es suya, no', mala); }
    { const largo = (p, n) => `${p} ${'palabra '.repeat(120)}`.slice(0, n).trim(), L4 = [largo('uno', 780), largo('dos', 780), largo('tres', 780), 'Lo importante: fueron 40 dólares'], r = await toca(ana, P1, 'money', L4), u = (await msjs(a.caso)).at(-1); ok(r.ok && r.caso === a.caso && u.endsWith('Lo importante: fueron 40 dólares') && u.length <= 2000 && u.length > 1800, 'si escribió mucho, se conserva lo último', { r, n: u.length }); }
    { const est = async () => (await q1(`select status as s from support_cases where number = $1`, [a.caso])).s, n = (await msjs(a.caso)).length; await q(`update support_cases set status = 'waiting' where number = $1`, [a.caso]);
      const w = await toca(ana, P1, 'money', ['Me cobraron de más']), R = L('compa/reglas').LINEAS.yaAbierto; ok(w.ya && w.contestado && (await est()) === 'waiting' && (await msjs(a.caso)).length === n && R(w.caso, w.contestado).es === `Ya te contestaron en tu caso ${a.caso}. Léelo y responde ahí.`, 'el equipo ya contestó y no dice nada nuevo: se lo dice, con su número', w);
      const w2 = await toca(ana, P1, 'money', ['Me cobraron de más', 'No estoy de acuerdo']); ok(w2.ya && !w2.contestado && (await est()) === 'in_progress' && /el equipo lo tiene/.test(R(w2.caso, w2.contestado).es), 'si dice algo nuevo, vuelve al equipo', w2); }
    const urg = await form({ texto: 'Entraron a mi cuenta y pidieron con mi tarjeta' }), u = await q1(`select priority as p from support_cases where number = $1`, [urg.numero]); ok(urg.ok && !urg.ya && u.p === 'alta', 'lo urgente no se queda dentro de uno normal', { urg, u });
    const sin = await S.abrirCaso(Q, { tema: 'pago', texto: 'Un cobro que no reconozco' }); ok(sin.ok && !sin.ya, 'sin pedido elegido, un caso nuevo', sin);
    const otra = await toca(beto, PB, 'money', ['Me cobraron de más']), ajeno = await S.abrirCaso({ userId: beto, negocio: null }, { tema: 'pago', operacion: P1, texto: 'El pedido de otra persona' }); ok(otra.ok && !otra.ya && otra.caso !== a.caso && !ajeno.ok && (await casos(beto)) === 1, 'otra persona: lo suyo, y el pedido ajeno no existe', { otra, ajeno });

    console.log('Cerrado');
    await ayer(); for (const num of [a.caso, urg.numero]) await S.resolverPorVecino(Q, num); const z = await toca(ana, P1, 'money', ['Me cobraron de más']), z2 = await toca(ana, P1, 'money', ['Me cobraron de más']); ok(z.ok && !z.ya && z.caso !== a.caso && z2.caso === z.caso, 'con el caso cerrado se abre otro, y ese es el que sigue', { z, z2 });

    console.log('Los pasos de la hoja, enteros');
    const CV = L('compa/conversacion'), paso = () => CV.paso({ userId: beto }, { numero: PB, paso: 'money', superficie: 'help_sheet', lang: 'es' }), p1 = await paso();
    if (p1.ok) ok(p1.ir === `/soporte?caso=${otra.caso}` && p1.texto.includes(otra.caso) && p1.persona === null && (await casos(beto)) === 1, 'el toque en la hoja lleva al caso abierto', p1); else ok(p1.apagado === true, 'El Compa apagado en esta base: el paso no abre nada', p1);
  } catch (e) { fallas++; console.log('✗ se cortó:', e); }
  await K.fin(fallas); console.log(`${fallas ? '✗' : '✓'} soporte-un-caso: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
