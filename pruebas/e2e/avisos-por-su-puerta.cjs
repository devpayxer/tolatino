// 23 dic · Seguridad · S-78 · Por dónde y con qué sale cada aviso, con las funciones reales del servidor (pruebas/lib/ts-servidor.cjs) y la base local.
// Todo corre dentro de UNA transacción que se deshace al final. Los proveedores (Apple, Google, navegador) son dobles que anotan lo que reciben.
//   1. la etiqueta de cada push;   2. STOP y START;   3. la Comunidad «al teléfono»;   4. «Me sirvió» y el seguidor nuevo con bloqueos y silencios.
// Con PUERTA_REF=<commit> corre el código de ese commit (para ver el antes).
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
process.env.DATABASE_URL = ENT.DBURL; process.env.AUTH_SECRET = process.env.AUTH_SECRET || ENT.AUTH_SECRET || 'solo-pruebas-solo-pruebas-solo-pruebas';
const { Client } = require(require.resolve('pg', { paths: [require('path').join(ENT.RAIZ, 'apps/web')] }));
const O = process.env.PUERTA_REF ? { ref: process.env.PUERTA_REF } : {};
let malos = 0; const ok = (c, m) => { console.log(`  ${c ? '✓' : '✗'}`, m); if (!c) malos++; };

(async () => {
  const cli = new Client({ connectionString: ENT.DBURL }); await cli.connect();
  let n = 0, rota = false;
  const q = (t, v) => (rota && /compa_canal_consent/.test(typeof t === 'string' ? t : t.text) ? Promise.reject(new Error('la base no contesta')) : cli.query(typeof t === 'string' ? t.replace("cfg_int('com_resumen_hora')", '0') : t, v)); // el resumen, a cualquier hora
  const cx = () => { const pila = []; return { release() {}, query: (t, v) => {
    if (/^begin/.test(t)) { pila.push(`ap${++n}`); return cli.query(`savepoint ${pila.at(-1)}`); }
    if (t === 'commit') return cli.query(`release savepoint ${pila.pop()}`);
    if (t === 'rollback') return pila.length ? cli.query(`rollback to savepoint ${pila.pop()}`) : Promise.resolve();
    return q(t, v); } }; };
  const pool = { query: q, connect: async () => cx() };
  const tx = async (fn) => { const c = cx(); await c.query('begin'); try { const r = await fn(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const DB = { db: () => pool, tx, enTx: (c, fn) => (c ? fn(c) : tx(fn)), txAuditada: (_g, fn) => tx(fn) };
  const salio = [], P = 'apps/web/lib/push/', bien = { result: 'enviado', id: 'x', status: 200 };
  const LL = { PROD: false, URL_APNS: () => '', URL_FCM: () => '', URL_FCM_OAUTH: () => '', HOSTS_WEB_EXTRA: () => [], llaveVapid: () => ({}), llavesTienda: async () => ({ apns: {}, fcm: { project_id: 'p' } }),
    canalesEncendidos: async () => new Set(['apns', 'fcm', 'webpush']), fcmListo: async () => true };
  const APNS = { ...cargarApp(`${P}apns.ts`, {}, O), enviarApns: async (_u, _c, x) => { salio.push({ por: 'apns', x }); return bien; } };
  const FCM = { ...cargarApp(`${P}fcm.ts`, {}, O), tokenAcceso: async () => 'a', enviarFcm: async (_u, _p, _a, x) => { salio.push({ por: 'fcm', x }); return bien; } };
  const WEB = { ...cargarApp(`${P}webpush.ts`, {}, O), enviarWebPush: async (_d, carga, o) => { salio.push({ por: 'web', x: { carga, tema: o.tema } }); return bien; } };
  const app = (rel) => cargarApp(rel, { 'apps/web/lib/db.ts': DB, [`${P}llaves.ts`]: LL, [`${P}apns.ts`]: APNS, [`${P}fcm.ts`]: FCM, [`${P}webpush.ts`]: WEB,
    'apps/web/lib/compa/ayuda-indice.ts': {}, 'next/headers': { cookies: async () => ({ get: () => undefined }), headers: async () => new Map() }, 'next/cache': { unstable_cache: (f) => f, revalidateTag() {}, revalidatePath() {} } }, O);
  const q1 = async (t, v) => Object.values((await cli.query(t, v)).rows[0] ?? {})[0];
  await cli.query('begin');
  try {
    const A = app('apps/web/lib/avisos.ts'), C = app(`${P}cola.ts`), S = app('apps/web/lib/sms/index.ts'), F = app('apps/web/lib/cifrado.ts');
    const persona = async (tel = `+1${telLibre()}`) => ({ tel, id: await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test, notif_prefs) values ($1, now(), 'Nora', 'Quintana', 'hzl', true, '{"quiet": false}') returning id::text`, [tel]) });
    const telefono = async (uid, prov) => q1(`insert into push_tokens (user_id, city_id, app, platform, provider, token_enc, token_hash, webpush_keys_enc) values ($1, 'hzl', $2, $3, $4, $5, md5(random()::text) || md5(random()::text), $6) returning id::text`,
      [uid, prov === 'webpush' ? 'web' : 'cliente', { apns: 'ios', fcm: 'android', webpush: 'web' }[prov], prov, F.cifrar('token-de-prueba-largo'), prov === 'webpush' ? F.cifrar('{"p256dh":"k","auth":"a"}') : null]);
    await cli.query(`update push_outbox set status = 'fallo' where status = 'pendiente'`);

    console.log('1 · La etiqueta');
    const u = await persona(), w = await persona();
    for (const x of [u, w]) for (const p of ['apns', 'fcm', 'webpush']) await telefono(x.id, p);
    const negocio = (delicado) => q1(`select b.id from businesses b where negocio_delicado(b.id) = $1 and b.city_id = 'hzl' and b.category_id not in ('NEG-SALUD', 'NEG-FE') order by b.id limit 1`, [delicado]);
    const normal = await negocio(false), reservado = await negocio(true);
    const orden = (biz) => q1(`select number from operations where business_id = $1 limit 1`, [biz]);
    const deNumero = async (biz) => (await orden(biz)) ?? (async () => { const o = await q1(`select id::text from operations where business_id is not null limit 1`); await cli.query(`set local session_replication_role = replica`); await cli.query(`update operations set business_id = $2 where id = $1::bigint`, [o, biz]); await cli.query(`set local session_replication_role = origin`); return q1(`select number from operations where id = $1::bigint`, [o]); })();
    const numN = await deNumero(normal), numR = await deNumero(reservado);
    ok(!!normal && !!reservado && !!numN && !!numR && numN !== numR, 'hay un pedido de un negocio y otro de uno delicado');
    const push = async (uid, tpl, kind, ref) => {
      const id = await q1(`insert into notifications (user_id, city_id, tpl, title, body, href, ref_kind, ref_id, sms_status, push_status) values ($1, 'hzl', $2, 'Un título', 'Un texto', '/x', $3, $4, 'no', 'pendiente') returning id::text`, [uid, tpl, kind, ref]);
      const de = salio.length; await C.encolar([id]); await C.enviarPendientes();
      for (let i = 0; i < 40 && salio.length < de + 3; i++) await new Promise((r) => setTimeout(r, 50));
      const L = salio.slice(de), por = (p) => L.find((x) => x.por === p)?.x;
      const web = por('web') ? JSON.parse(por('web').carga) : {};
      return { id, L, todo: JSON.stringify(L), tag: web.tag, url: web.u, colapso: por('apns')?.colapso, hilo: por('apns') && JSON.parse(por('apns').cuerpo).aps['thread-id'], fcm: JSON.stringify(por('fcm') ?? {}), tema: por('web')?.tema };
    };
    const priv = await q1(`select key from notif_templates where push_private and push and app = 'cliente' and grp <> 'community' order by key limit 1`) ?? await q1(`select key from notif_templates where push_private and push order by key limit 1`);
    const claro = await q1(`select key from notif_templates where not push_private and push and app is not distinct from (select app from notif_templates where key = $1) and key like 'ord%' order by key limit 1`, [priv]) ?? 'order_ready';
    const OPACA = /^t[a-f0-9]{40}$/;
    const n1 = await push(u.id, claro, 'order', numN);
    ok(n1.L.length === 3 && n1.tag === `order:${numN}` && n1.colapso === n1.tag, `un pedido normal agrupa por su pedido (${claro})`);
    for (const [k, r] of [['support', '4512'], ['appointment', '88'], ['order', numN]]) {
      const x = await push(u.id, priv, k, r);
      ok(x.L.length === 3 && OPACA.test(x.tag) && x.colapso === x.tag && x.hilo === x.tag && x.fcm.includes(x.tag) && !x.todo.includes(k) && !x.todo.includes(`:${r}`), `privado (${priv}, ${k}): etiqueta opaca en los tres proveedores`);
      ok(x.url === `/app/aviso/${x.id}?v=push`, 'y lleva la misma dirección neutra de siempre');
      ok(x.tema !== WEB.temaDe(`${k}:${r}`), 'el tema del navegador no se puede adivinar');
    }
    const a1 = await push(u.id, priv, 'support', '4512'), a2 = await push(u.id, priv, 'support', '4512'), a3 = await push(u.id, priv, 'support', '4513'), b1 = await push(w.id, priv, 'support', '4512');
    ok(!!a1.tag && a1.tag === a2.tag, 'la misma cosa agrupa'); ok(a1.tag !== a3.tag && a1.tag !== b1.tag, 'otra cosa u otra persona, otra etiqueta');
    const d1 = await push(u.id, claro, 'order', numR); ok(OPACA.test(d1.tag ?? ''), 'un pedido de un negocio delicado, opaca aunque la plantilla no sea privada');
    const d2 = await push(u.id, claro, 'appointment', '88'); ok(OPACA.test(d2.tag ?? ''), 'lo que no es una operación que la base conozca, opaca');

    const AY = app('apps/web/lib/ayuda-cita.ts');
    for (const [biz, tpl, que] of [[normal, 'help_reply', 'un negocio normal: con su nombre'], [reservado, null, 'uno delicado: sin su nombre']]) {
      const z = await persona(), num = `P-${900000 + ++n}`, cat = await q1('select category_id from businesses where id = $1', [biz]);
      const op = await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, total_cents, pay_mode, sent_at, confirmed_at, scheduled_at, client_key, is_test, service_fee_cents, small_order_fee_cents) values ($1, 'appointment', 'hzl', $2, $3, 'confirmed', 5000, 'none', now(), now(), now() + interval '3 days', gen_random_uuid(), true, 0, 0) returning id::text`, [num, biz, z.id]);
      await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason) values ($1, $2::bigint, $3, 'hzl', $4, 'otro') returning id`, [`AY-${n}`, op, biz, z.id]);
      await AY.avisarAyudaCita(num, 'help_reply');
      const x = (await cli.query(`select tpl, title || ' ' || body as t from notifications where user_id = $1`, [z.id])).rows, nom = await q1('select name from businesses where id = $1', [biz]);
      ok(x.length === 1 && (tpl ? x[0].tpl === tpl && x[0].t.includes(nom) : ['sal_help_reply', 'fe_help_reply'].includes(x[0].tpl) && !x[0].t.includes(nom)), `la respuesta a una ayuda, ${que} (${cat}: ${x[0]?.tpl})`);
    }

    console.log('2 · STOP y START');
    const t1 = `+1${telLibre()}`, h = F.huella(t1);
    const dice = (accion, biz = null, hash = h) => cli.query(`insert into compa_canal_consent (phone_hash, channel, business_id, action, via) values ($1, 'sms', $2, $3, 'mensaje')`, [hash, biz, accion]);
    const fila = async (id) => (await cli.query(`select status, error_code, attempts from sms_outbox where id = $1::bigint`, [id])).rows[0];
    const manda = (origen = { kind: 'telefono', id: 'x' }, tel = t1) => S.enviarSms({ tel, texto: 'Hola', tpl: null, origen, ciudad: 'hzl' });
    ok(['enviado', 'entregado'].includes((await manda())?.estado), 'sin STOP, sale');
    await dice('stop');
    const r1 = await manda(); const f1 = r1?.id ? await fila(r1.id) : null;
    ok(r1?.estado === 'baja' && f1?.status === 'fallo' && f1.error_code === 'baja' && f1.attempts === 0, 'con STOP no sale: ni un intento');
    for (const k of ['aviso', 'compa', 'prueba']) ok((await manda({ kind: k, id: '1' }))?.estado === 'baja', `tampoco el de «${k}»`);
    ok((await manda({ kind: 'codigo', id: 'reclamo' }))?.estado === 'baja' && (await manda({ kind: 'codigo' }))?.estado === 'baja', 'tampoco el código de un reclamo ni uno sin nombre');
    const SC = app('apps/web/lib/sms/codigo.ts');
    ok(['enviado', 'entregado'].includes((await SC.smsCodigo(t1, '123456', 5, 'es', 'cuenta'))?.estado), 'el código que la persona pide para entrar, sí');
    ok((await SC.smsCodigo(t1, '123456', 5, 'es', 'reclamo'))?.estado === 'baja', 'el del reclamo de un negocio, no');
    await dice('start'); ok(['enviado', 'entregado'].includes((await manda())?.estado), 'START la quita');
    await dice('stop', normal); ok((await manda())?.estado === 'baja', 'un STOP al número de un negocio también cuenta');
    await dice('start', reservado); ok((await manda())?.estado === 'baja', 'el START a otro negocio no la quita');
    await dice('start', normal); ok(['enviado', 'entregado'].includes((await manda())?.estado), 'el START a ese número, sí');
    // Lo que ya esperaba en la cola.
    const pend = async (o) => q1(`insert into sms_outbox (city_id, to_hash, to_enc, to_last4, origin_kind, origin_id, body_enc, chars, provider, status, max_attempts, is_test) values ('hzl', $1, $2, $3, $4, $5, $6, 4, 'sim', 'pendiente', 3, true) returning id::text`, [h, F.cifrar(t1), t1.slice(-4), o[0], o[1], F.cifrar('Hola')]);
    const c1 = await pend(['telefono', 'x']), c2 = await pend(['codigo', S.CODIGO_PROPIO ?? 'codigo_propio']); await dice('stop');
    ok((await S.intentar(c1)) === 'baja' && (await fila(c1)).attempts === 0, 'lo que esperaba en la cola tampoco sale'); ok(['enviado', 'entregado'].includes(await S.intentar(c2)), 'el código propio que esperaba, sí');
    // La base no contesta: no sale y no se gasta.
    await dice('start'); const c3 = await pend(['telefono', 'x']), antes = await q1(`select count(*)::int from sms_outbox`); rota = true;
    ok((await manda()) === null && (await S.intentar(c3)) === 'pendiente', 'si la baja no se puede leer, no sale'); ok(['enviado', 'entregado'].includes((await SC.smsCodigo(t1, '123456', 5, 'es', 'cuenta'))?.estado), 'salvo el código propio'); rota = false;
    ok((await fila(c3)).status === 'pendiente' && (await q1(`select count(*)::int from sms_outbox`)) === antes + 1, 'y lo que esperaba sigue esperando');
    // El aviso de una cuenta dice «baja» y queda en la campana.
    const v = await persona(t1); await dice('stop', normal);
    const smsTpl = await q1(`select key from notif_templates where sms and not sms_promo and grp = 'tx' and pref is null and sms_mode = 'sin_push' order by key limit 1`);
    await A.avisar(v.id, smsTpl, {}, {}); ok((await q1(`select sms_status from notifications where user_id = $1 order by id desc limit 1`, [v.id])) === 'baja', `el aviso queda en la campana y dice «baja» (${smsTpl})`);
    // STOP y START que entran por la puerta de verdad, también a un número que no está en la lista.
    const K = app('apps/web/lib/compa/canales.ts'), t2 = `+1${telLibre()}`; let m = 0;
    const entra = async (texto) => { const e = await K.recibir({ proveedor: 'sim', canal: 'sms', id: `ap-${Date.now()}-${++m}`, de: t2, para: '+15705550100', texto, media: false, hora: new Date() }); return K.procesar(e.id); };
    ok((await entra('STOP')) === 'baja' && (await manda(undefined, t2))?.estado === 'baja', 'un STOP a un número fuera de la lista se anota');
    ok((await entra('START')) === 'alta' && ['enviado', 'entregado'].includes((await manda(undefined, t2))?.estado), 'y su START la quita');

    console.log('3 · La Comunidad «al teléfono»');
    const g = await persona(); await telefono(g.id, 'apns');
    const estado = (tpl) => q1(`select push_status from notifications where user_id = $1 and tpl = $2 order by id desc limit 1`, [g.id, tpl]);
    for (const [v1, espera] of [['true', (s) => ['pendiente', 'enviado', 'pruebas'].includes(s)], ['false', (s) => s === 'apagado']]) {
      await cli.query(`update users set notif_prefs = notif_prefs || $2::jsonb where id = $1`, [g.id, `{"compush": ${v1}}`]);
      for (const t of ['com_poll_closed', 'gam_top3']) { await A.avisarMuchos([g.id], t, { es: {}, en: {} }, { href: '/comunidad' }); ok(espera(await estado(t)), `${t} con «al teléfono» ${v1 === 'true' ? 'encendido' : 'apagado'}: ${await estado(t)}`); }
    }
    await cli.query(`insert into notifications (user_id, city_id, tpl, title, body, sms_status, push_status, held_digest) values ($1, 'hzl', 'com_comment', 'T', 'B', 'no', 'no', true)`, [g.id]);
    await A.resumenComunidad(); ok((await estado('com_resumen')) === 'apagado', 'el resumen del día queda en la campana, no al teléfono');

    console.log('4 · «Me sirvió» y el seguidor nuevo');
    const V = app('apps/web/lib/vecinos.ts'), H = app('apps/web/lib/comunidad-hilo.ts');
    const vecino = async () => { const x = await persona(); await cli.query(`insert into community_profiles (user_id, adult, welcome_at, rules_ok_at) values ($1, true, now(), now()) on conflict (user_id) do update set adult = true, welcome_at = now(), rules_ok_at = now()`, [x.id]); return x; };
    const traba = (de, a, kind) => cli.query(`insert into user_blocks (user_id, target_user_id, kind) values ($1, $2, $3)`, [de, a, kind]);
    const cuantos = (uid, tpl) => q1(`select count(*)::int from notifications where user_id = $1 and tpl = $2`, [uid, tpl]);
    for (const [que, quien, espera] of [['sin nada de por medio', null, 1], ['quien recibe silenció', 'para', 0], ['quien lo provoca silenció', 'actor', 0]]) {
      const actor = await vecino(), para = await vecino();
      const post = await q1(`insert into com_posts (author_kind, author_user_id, city_id, kind, topic, body, status, publish_at) values ('user', $1, 'hzl', 'pregunta', 'comida', 'Alguien conoce un buen plomero', 'visible', now() - interval '1 minute') returning id::text`, [actor.id]);
      const com = await q1(`insert into com_comments (post_id, author_user_id, body, status) values ($1::bigint, $2, 'Yo conozco uno bueno', 'visible') returning id::text`, [post, para.id]);
      const callar = () => (quien === 'para' ? traba(para.id, actor.id, 'mute') : quien === 'actor' ? traba(actor.id, para.id, 'mute') : null);
      if (quien !== 'actor') await callar();
      const ms = quien === 'actor' ? { ok: true } : await H.meSirvio(actor.id, post, com);
      if (quien !== 'actor') ok(ms.ok && (await cuantos(para.id, 'com_best')) === espera, `«Me sirvió», ${que}: ${espera ? 'avisa' : 'no avisa'}`);
      if (quien === 'actor') await callar();
      const sg = await V.seguir(actor.id, para.id); ok(sg.ok && (await cuantos(para.id, 'com_follow')) === espera, `seguidor nuevo, ${que}: ${espera ? 'avisa' : 'no avisa'}`);
      if (quien === 'actor') { await app('apps/web/lib/avisos-comunidad.ts').avisarCom(para.id, 'com_best', actor.id, { nombre: { es: 'N', en: 'N' }, grupo: null, texto: 'x', href: '/x', ref: ['com_comment', com] }); ok((await cuantos(para.id, 'com_best')) === 0, `«Me sirvió», ${que}: no avisa`); }
    }
  } catch (e) { malos++; console.log('  ✗ se cortó:', e?.stack ?? e); }
  finally { rota = false; await cli.query('rollback').catch(() => {}); await cli.end(); }
  console.log(malos ? `\n✗ ${malos} fallo(s)` : '\n✓ todo bien'); process.exit(malos ? 1 : 0);
})();
