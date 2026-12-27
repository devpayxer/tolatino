// 23 dic · Seguridad · S-78 · Por dónde y con qué sale cada aviso, con las funciones reales del servidor (pruebas/lib/ts-servidor.cjs) y la base local.
// Todo corre dentro de UNA transacción que se deshace al final. Los proveedores (Apple, Google, navegador) son dobles que anotan lo que reciben.
//   1. la etiqueta de cada push;   2. STOP y START (su hora, su confirmación, los códigos, quien pide para otro teléfono);   3. la Comunidad «al teléfono»;   4. «Me sirvió» y el seguidor nuevo con bloqueos y silencios.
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
  let n = 0, rota = false, ipx = null; const tarro = {}; // S-94: el código es del aparato que lo pide
  const q = (t, v) => (rota && /compa_canal_consent|sms_en_baja|compa_canal_en_baja/.test(typeof t === 'string' ? t : t.text) ? Promise.reject(new Error('la base no contesta')) : cli.query(typeof t === 'string' ? t.replace("cfg_int('com_resumen_hora')", '0') : t, v)); // el resumen, a cualquier hora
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
  let galletas = null; // con un Map, el mismo aparato de una llamada a otra (el código solo sirve donde se pidió)
  const app = (rel) => cargarApp(rel, { 'apps/web/lib/db.ts': DB, [`${P}llaves.ts`]: LL, [`${P}apns.ts`]: APNS, [`${P}fcm.ts`]: FCM, [`${P}webpush.ts`]: WEB,
    'apps/web/lib/compa/ayuda-indice.ts': {}, 'next/headers': { cookies: async () => ({ get: (n) => (galletas ? galletas.get(n) : tarro[n] ? { value: tarro[n] } : undefined), set: (n, v) => { if (galletas) galletas.set(n, { value: v }); else tarro[n] = v; }, delete: (n) => { if (galletas) galletas.delete(n); else delete tarro[n]; } }), headers: async () => new Map(ipx ? [['x-real-ip', ipx]] : []) }, 'next/cache': { unstable_cache: (f) => f, revalidateTag() {}, revalidatePath() {} } }, O);
  const q1 = async (t, v) => Object.values((await cli.query(t, v)).rows[0] ?? {})[0];
  // El tope al día aguanta peticiones a la vez: ocho conexiones, ocho números distintos (fuera de la transacción; su fila se quita).
  { const clave = `s78-${process.pid}-${Date.now()}`, L = await Promise.all(Array.from({ length: 8 }, async () => { const x = new Client({ connectionString: ENT.DBURL }); await x.connect(); return x; }));
    const v = await Promise.all(L.map((x) => x.query(`select tope_sumar('codigo_baja', $1, 86400) as n`, [clave]).then((r) => r.rows[0].n))); await Promise.all(L.map((x) => x.end()));
    await cli.query(`delete from rate_counters where key_hash = $1`, [clave]); ok(v.sort((a, b) => a - b).join() === '1,2,3,4,5,6,7,8', 'el tope al día: ocho a la vez, ninguno toma el lugar de otro'); }
  // El barrido guarda cada contador lo que dura su ventana: los de un día siguen a las 20 horas y los de una hora a los 40 minutos; uno corto se va.
  { const k = `topes-${process.pid}-${Date.now()}`, D = ['baja_tel', 'baja_mandao', 'codigo_baja', 'codigo_baja_total', 'dmca_ip_dia', 'dmca_dia'], H = ['ramp_subir', 'com_editar', 'dmca_ip_hora', 'dmca_intentos'];
    await cli.query('begin');
    try {
      await cli.query(`insert into rate_counters (scope, key_hash, window_start, n) select s, $1, now() - interval '20 hours', 1 from unnest($2::text[]) s union all select s, $1, now() - interval '40 minutes', 1 from unnest($3::text[]) s union all select 'lista', $1, now() - interval '40 minutes', 1`, [k, D, H]);
      await cli.query('select topes_purgar()');
      const q = (await cli.query(`select scope from rate_counters where key_hash = $1 order by 1`, [k])).rows.map((x) => x.scope).join();
      ok(q === [...D, ...H].sort().join(), 'el barrido no borra un tope antes de que acabe su ventana: ' + q);
    } finally { await cli.query('rollback'); } }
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
    const dice = (accion, biz = null, hash = h) => cli.query(`insert into compa_canal_consent (phone_hash, channel, business_id, action, via, hora) values ($1, 'sms', $2, $3, 'mensaje', clock_timestamp())`, [hash, biz, accion]);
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
    const rr = await manda(), rc = [await SC.smsCodigo(t1, '123456', 5, 'es', 'cuenta'), await SC.smsCodigo(t1, '123456', 5, 'es', 'reclamo')], ri = await S.intentar(c3); rota = false;
    ok(rr?.estado === 'pendiente' && !!rr.id && (await fila(rr.id)).attempts === 0 && ri === 'pendiente', 'si la baja no se puede leer, no sale y queda en la cola');
    ok(rc.every((x) => x === null) && (await q1(`select count(*)::int from sms_outbox`)) === antes + 1, 'un código no espera en la cola: se pide otra vez');
    ok((await fila(c3)).status === 'pendiente' && ['enviado', 'entregado'].includes(await S.intentar(rr.id)), 'cuando se puede leer, lo que esperaba sale');
    // El aviso de una cuenta dice «baja» y queda en la campana.
    const v = await persona(t1); await dice('stop', normal);
    const smsTpl = await q1(`select key from notif_templates where sms and not sms_promo and grp = 'tx' and pref is null and sms_mode = 'sin_push' order by key limit 1`);
    await A.avisar(v.id, smsTpl, {}, {}); ok((await q1(`select sms_status from notifications where user_id = $1 order by id desc limit 1`, [v.id])) === 'baja', `el aviso queda en la campana y dice «baja» (${smsTpl})`);
    // STOP y START que entran por la puerta de verdad, también a un número que no está en la lista.
    const K = app('apps/web/lib/compa/canales.ts'), t2 = `+1${telLibre()}`; let m = 0;
    const entra = async (texto) => { const e = await K.recibir({ proveedor: 'sim', canal: 'sms', id: `ap-${Date.now()}-${++m}`, de: t2, para: '+15705550100', texto, media: false, hora: new Date() }); return K.procesar(e.id); };
    ok((await entra('STOP')) === 'baja' && (await manda(undefined, t2))?.estado === 'baja', 'un STOP a un número fuera de la lista se anota');
    ok((await entra('START')) === 'alta' && ['enviado', 'entregado'].includes((await manda(undefined, t2))?.estado), 'y su START la quita');

    // La hora del mensaje, no el orden en que se procesa.
    const hace = (min) => new Date(Date.now() - min * 60000), t4 = () => `+1${telLibre()}`;
    const llega = async (tel, texto, hora, para = '+15705550100') => K.recibir({ proveedor: 'sim', canal: 'sms', id: `ap-${Date.now()}-${++m}`, de: tel, para, texto, media: false, hora }).then((e) => e.id);
    const baja = async (tel) => (await manda(undefined, tel))?.estado === 'baja';
    { const a = t4(), viejo = await llega(a, 'START', hace(10)); await K.procesar(await llega(a, 'STOP', hace(5))); await K.procesar(viejo); ok(await baja(a), 'un START viejo que se procesa después no quita un STOP posterior');
      await K.procesar(await llega(a, 'START', hace(1))); ok(!(await baja(a)), 'un START posterior, sí'); await K.procesar(await llega(a, 'STOP', hace(3))); ok(!(await baja(a)), 'un STOP viejo que se procesa después no quita ese START');
      const h1 = hace(0); await K.procesar(await llega(a, 'STOP', h1)); await K.procesar(await llega(a, 'START', h1)); ok(await baja(a), 'con la misma hora, gana STOP');
      const b = t4(); await K.procesar(await llega(b, 'STOP', hace(5))); const nA = async () => (await cli.query(`select body from notifications where tpl = 'canal_sin_hora' order by id desc`)).rows, a0 = (await nA()).length; await cli.query(`set local session_replication_role = replica`); await cli.query(`delete from canal_alertas where kind = 'sin_hora'`); await cli.query(`set local session_replication_role = origin`);
      await K.procesar(await llega(b, 'START', null)); ok(await baja(b), 'un START sin hora no la quita');
      const al = await nA(), a1 = al.length; ok(a1 > a0 && al[0].body.includes(b.slice(-4)) && !al[0].body.includes(b.slice(2, 8)) && /START/.test(al[0].body), `y el equipo recibe su alerta, sin el número entero (${al[0]?.body})`);
      const b9 = t4(); await K.procesar(await llega(b9, 'STOP', null)); ok((await baja(b9)) && (await nA()).length === a1 && (await q1(`select count(*)::int from canal_alertas where kind = 'sin_hora'`)) === 1, 'un STOP sin hora vale; una alerta por cada diez minutos');
      const c = t4(); await K.procesar(await llega(c, 'START', new Date(Date.now() + 3600e3))); await K.procesar(await llega(c, 'STOP', new Date(Date.now() + 5))); ok(await baja(c), 'un START con la hora adelantada no tapa el STOP que sigue'); }

    // La confirmación de un STOP: el proveedor «encendido» y el SMS por el simulador.
    const adm = await q1(`select user_id::text from staff_members limit 1`), nuestro = `+1${telLibre()}`;
    await cli.query(`insert into compa_channel_numbers (channel, provider, address, city_id, reason, added_by) select 'sms', 'telnyx', $1, 'hzl', 'prueba S-78', $2::uuid where not exists (select 1 from compa_channel_numbers where address = $1 and status = 'active')`, [nuestro, adm]);
    const KP = { ...cargarApp('apps/web/lib/compa/canales-proveedor.ts', {}, O), hayLlaves: () => true }; let propia = 0;
    const CF = app('apps/web/lib/config.ts'), CFG = { ...CF, valor: async (k) => (k === 'canal_stop_propia' ? propia : CF.valor(k)) };
    const K2 = cargarApp('apps/web/lib/compa/canales.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/compa/canales-proveedor.ts': KP, 'apps/web/lib/config.ts': CFG, 'apps/web/lib/compa/ayuda-indice.ts': {},
      'apps/web/lib/compa/interruptores.ts': { ...app('apps/web/lib/compa/interruptores.ts'), canalEncendido: async () => true }, 'next/headers': { cookies: async () => ({ get: () => undefined, set() {} }), headers: async () => new Map() }, 'next/cache': { unstable_cache: (f) => f, revalidateTag() {}, revalidatePath() {} } }, O);
    const confs = async (tel) => (await cli.query(`select o.status, x.status as sms, x.max_attempts as max from compa_outbound o left join sms_outbox x on x.id = o.sms_id where o.to_hash = $1 and o.kind = 'baja'`, [F.huella(tel)])).rows;
    ok((await q1(`select def::int from config_keys where key = 'canal_stop_propia'`)) === 0, 'de fábrica, la confirmación la manda Telnyx');
    { const a = t4(); ok((await K2.procesar(await llega(a, 'STOP', hace(2), nuestro))) === 'baja' && !(await confs(a)).length, 'con Telnyx, nosotros no mandamos ninguna'); }
    propia = 1; const a = t4(), e1 = await llega(a, 'STOP', hace(2), nuestro); await K2.procesar(e1);
    let cs = await confs(a); ok(cs.length === 1 && cs[0].status !== 'fallo' && ['enviado', 'entregado'].includes(cs[0].sms) && cs[0].max === 1, `con la nuestra, sale una (${JSON.stringify(cs)})`);
    await cli.query(`set local session_replication_role = replica`); await cli.query(`update compa_inbound set estado = 'procesando', attempts = 1, received_at = now() - interval '6 minutes' where id = $1::bigint`, [e1]); await cli.query(`set local session_replication_role = origin`);
    await K2.procesar(e1); ok((await confs(a)).length === 1 && (await q1(`select count(*)::int from compa_canal_consent where inbound_id = $1::bigint`, [e1])) === 1, 'un reintento de la misma entrada no anota ni manda otra');
    await K2.procesar(await llega(a, 'STOP', hace(1), nuestro)); ok((await confs(a)).length === 1, 'un segundo STOP estando ya de baja, tampoco');
    ok((await manda({ kind: 'compa', id: `confirma_stop:${e1}` }, a))?.estado === 'baja' && (await manda({ kind: 'compa', id: 'confirma_stop:999999999' }, a))?.estado === 'baja' && (await manda({ kind: 'telefono', id: `confirma_stop:${e1}` }, a))?.estado === 'baja', 'la excepción no sirve dos veces, ni para otra entrada, ni para otro SMS');
    // Lo que se corta por STOP no es un fallo.
    { const b = t4(); await K2.procesar(await llega(b, 'STOP', hace(2), nuestro)); const antesF = (await S.entregaSms([], null)).kpi, r = await manda(undefined, b), k = (await S.entregaSms([], null));
      ok(r.estado === 'baja' && k.kpi.fallidos === antesF.fallidos && k.kpi.bajas === antesF.bajas + 1 && k.filas.find((x) => x.id === r.id)?.estado === 'baja', 'en la entrega de SMS cuenta como STOP, no como fallido');
      const num = (await cli.query(`select id::text, channel, provider, address, business_id, city_id from compa_channel_numbers where address = $1`, [nuestro])).rows[0];
      ok((await K2.enviar({ inboundId: null, n: num, tel: b, hash: F.huella(b), ciudad: 'hzl', kind: 'respuesta', texto: 'Hola' })) === 'baja', 'una respuesta de El Compa a ese teléfono queda «baja»'); }

    // El código: el propio, con tope al día; el de un número nuevo, no.
    const CU = app('apps/web/lib/cuenta.ts'), PF = app('apps/web/lib/perfil.ts'), pasan = (tel) => cli.query(`update otp_codes set created_at = created_at - interval '3 hours', expires_at = expires_at - interval '3 hours' where phone = $1`, [tel]);
    const codigo = async (f, tel) => { try { await f(); return 'ok'; } catch (e) { return e.codigo ?? String(e.message); } finally { await pasan(tel); } };
    const de1 = t4(); await K.procesar(await llega(de1, 'STOP', hace(2))); const vs = []; for (let i = 0; i < 6; i++) vs.push(await codigo(() => CU.pedirCodigo(de1), de1));
    ok(vs.slice(0, 5).every((x) => x === 'ok') && vs[5] === 'demasiados', `a un teléfono de baja, cinco códigos al día a quien los pide (${vs.join(' ')})`);
    { const veces = async (tel, ip, k) => { ipx = ip; const r = []; for (let i = 0; i < k; i++) r.push(await codigo(() => CU.pedirCodigo(tel), tel)); ipx = null; return r.join(' '); };
      const a = t4(); await K.procesar(await llega(a, 'STOP', hace(2)));
      ok((await veces(a, '203.0.113.7', 7)) === 'ok ok ok ok ok demasiados demasiados', 'un extraño gasta los suyos'); ok((await veces(a, '198.51.100.8', 1)) === 'ok', 'y la persona, desde otro sitio, todavía recibe el suyo');
      ok((await q1(`select cfg_int('codigos_stop_dia')`)) === 12 && (await veces(a, '198.51.100.8', 4)) === 'ok ok ok ok' && (await veces(a, '198.51.100.9', 3)) === 'ok ok demasiados', 'entre todos, doce al día por número (Configuración)');
      // La misma respuesta que el tope por hora, letra por letra.
      const RE = cargarApp('apps/web/app/api/cuenta/_respuesta.ts', { 'apps/web/lib/cuenta.ts': CU, 'next/server': { NextResponse: { json: (j, o) => ({ j, st: o.status }) } } }, O), dice = async (tel) => { try { await CU.pedirCodigo(tel); return null; } catch (e) { return JSON.stringify(RE.respuestaError(e)); } };
      const h0 = t4(); for (let i = 0; i < 5; i++) { await CU.pedirCodigo(h0); await cli.query(`update otp_codes set created_at = created_at - interval '11 minutes', expires_at = expires_at - interval '11 minutes' where phone = $1`, [h0]); }
      const porHora = await dice(h0), porDia = await dice(a); ipx = '198.51.100.9'; const porDia2 = await dice(a); ipx = null;
      ok(!!porHora && /"st":429/.test(porHora) && /espera una hora/.test(porHora) && porHora === porDia2 && (porDia === null || porDia === porHora), `el tope al día contesta igual que el de la hora (${porDia2})`);
}
    const de0 = t4(), v0 = []; for (let i = 0; i < 6; i++) v0.push(await codigo(() => CU.pedirCodigo(de0), de0)); ok(v0.every((x) => x === 'ok'), 'a los demás no les cambia nada');
    const yo = await persona(), U = { id: yo.id, phone: yo.tel, lang: 'es' }, de2 = t4(); await K.procesar(await llega(de2, 'STOP', hace(2)));
    const cn = await PF.codigoTelNuevo(U, de2.slice(2)); ok(cn.ok === false && /START/.test(cn.msg.es) && /START/.test(cn.msg.en) && !(await q1(`select count(*)::int from otp_codes where phone = $1`, [de2])), 'cambiar a un número de baja: no manda el código y lo dice');
    ok((await SC.smsCodigo(de2, '123456', 5, 'es', 'nuevo'))?.estado === 'baja', 'y aunque se pidiera, no sale');
    const B = app('apps/web/lib/sms/baja.ts'); let vt; for (let i = 0; i < 12; i++) vt = await B.mirarBaja('baja_tel', yo.id, i < 11 ? t4() : de2, 10); ok(vt === 'baja' && (await B.mirarBaja('baja_tel', yo.id, t4(), 10)) === 'tope', 'de otros números se dice hasta diez al día; el mismo otra vez no cuenta');
    ok((await B.mirarBaja('baja_mandao', yo.id, t4(), 10)) === 'no', 'y Mandao lleva su propia cuenta');
    ok((await codigo(() => CU.codigoReclamo(de2), de2)) === 'de_baja', 'el reclamo de un negocio a un teléfono de baja lo dice');
    // La alerta al número viejo.
    { galletas = new Map(); const w1 = await persona(); await K.procesar(await llega(w1.tel, 'STOP', hace(2))); const nu = t4(), c = await PF.codigoTelNuevo({ id: w1.id, phone: w1.tel, lang: 'es' }, nu.slice(2));
      const r = await PF.cambiarTelefono({ id: w1.id, phone: w1.tel, lang: 'es' }, nu.slice(2), c.codigoPrueba); const x = (await cli.query(`select sms_status, body from notifications where user_id = $1 and tpl = 'cuenta_tel_cambio'`, [w1.id])).rows;
      ok(r.ok && x.length === 1 && x[0].body.includes(nu.slice(-4)) && x[0].sms_status === 'apagado', 'cambió el teléfono y el viejo está de baja: la alerta queda en la campana'); galletas = null; }
    // Mandao: se dice, con el tope de sus links.
    { const MA = app('apps/web/lib/mandao-avisos.ts'), z = await persona(), r = await MA.avisoDeBaja(z.id, [{ nombre: 'Rosa Gómez', telefono: de2 }]), s = await MA.avisoDeBaja(z.id, [{ nombre: 'Ana', telefono: t4() }]);
      ok(/^Rosa pidió no recibir/.test(r.aviso?.es ?? '') && /START/.test(r.aviso.en) && s.aviso === null, 'Mandao dice que a esa persona no le llega nada, con lo de START');
      let u2; for (let i = 0; i < 12; i++) u2 = await MA.avisoDeBaja(z.id, [{ nombre: 'Ana', telefono: t4() }]); ok('no' in u2 && u2.tope, 'y no sirve para averiguar números en masa'); }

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
