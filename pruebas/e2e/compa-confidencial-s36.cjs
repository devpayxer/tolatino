// Seguridad · S-36 · Un negocio confidencial y El Compa en Mensajes, y lo que dice cada aviso, por las funciones REALES del servidor (lib/compa/*, lib/mensajes.ts, lib/novedades.ts,
// lib/hoy.ts, lib/canales/barrido.ts, lib/avisos.ts) contra la base local. Ocho negocios: Doctores; Profesionales confidencial, no confidencial, mixto y sin subcategoría; dos iglesias
// (una sin subcategoría); y uno de Belleza (una categoría normal, que no cambia). Reglas:
//   1. La base dice qué negocio es confidencial (negocio_delicado, 0805); lo que falta cuenta como confidencial.
//   2. En uno confidencial El Compa no lee, no contesta y no sugiere (respuesta automática, espera, hilo en cola, borrador, WhatsApp y SMS, «Pruébalo»), y el panel dice por qué.
//   3. La respuesta fija de fuera de horario sigue saliendo.   4. Doctores: avisos neutros y privados.   5. Profesionales: el nombre sí, el texto no.
//   6. Las demás categorías: el mismo aviso de siempre, letra por letra, y El Compa como siempre.
// Todo va dentro de una transacción que se deshace: no deja nada. Uso: node pruebas/e2e/compa-confidencial-s36.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomBytes } = require('crypto'), { AsyncLocalStorage } = require('async_hooks');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(3).toString('hex'), TXT = 'Quiero saber el horario de mi caso', TIT = `Titular ${RUN}`;

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  const dentro = new AsyncLocalStorage(); let fila = Promise.resolve(), n = 0;
  // Una transacción de la app = un savepoint de la de esta prueba, de una en una; al cerrar se quita quién pide, como al terminar una de verdad.
  const una = async (f) => {
    const s = `s${++n}`; await C.query(`savepoint ${s}`);
    try { const r = await dentro.run(true, () => f(C)); await C.query(`select set_config('tolatino.acceso', '', true), set_config('tolatino.acceso_firma', '', true)`); await C.query(`release savepoint ${s}`); return r; }
    catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; }
  };
  const tx = (f) => { if (dentro.getStore()) return una(f); const p = fila.then(() => una(f)); fila = p.catch(() => undefined); return p; };
  const pool = { query: (t, p) => (dentro.getStore() ? C.query(t, p) : tx((c) => c.query(t, p))), connect: async () => { throw new Error('sin connect en esta prueba'); } };
  const D = { db: () => pool, tx, enTx: (cx, f) => (cx ? f(cx) : tx(f)), txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const FORMA = await import(require('url').pathToFileURL(path.join(ENT.RAIZ, 'scripts/ayuda/forma.mjs')).href);
  const cache = {}, app = (f) => (cache[f] ??= cargarApp(f, { 'apps/web/lib/db.ts': D, '../../../../scripts/ayuda/forma.mjs': FORMA }));
  const q = async (t, p) => (await C.query(t, p)).rows, v1 = async (t, p) => (await q(t, p))[0];
  const sembrar = async (f) => { await C.query('set local session_replication_role = replica'); const r = await f(); await C.query('set local session_replication_role = origin'); return r; };
  try {
    await C.query('begin');
    const { telNuevo } = require('../lib/telefono-libre.cjs');
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test, lang) values ($1, $2, 'Zeta', 'hzl', now(), true, 'es') returning id::text`, [await telNuevo(v1), nom])).id;
    const N = {};
    let cliente, dueno;
    const negocio = async (k, cat, subs) => {
      const id = `s36-${RUN}-${k}`, name = `Oficina ${k} ${RUN}`;
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id, subcategory_ids, chat_auto_reply) values ($1, 'hzl', $2, $3, 'active', '{svc,citas,nov}', $4::uuid, $5::text[], true)`, [id, cat, name, dueno, subs]);
      await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'owner', 'Dueña', 'active', '{all}')`, [id, dueno]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]);
      await q(`insert into compa_business_settings (business_id, city_id, enabled, "when", channels) values ($1, 'hzl', true, 'always', '{app,whatsapp,sms}')`, [id]);
      N[k] = { k, id, name, cat };
    };
    await sembrar(async () => {
      cliente = await persona('Clienta'); dueno = await persona('Dueno');
      await negocio('salud', 'NEG-SALUD', ['NEG-SALUD-01']);
      await negocio('proconf', 'NEG-PRO', ['NEG-PRO-01']);
      await negocio('prono', 'NEG-PRO', ['NEG-PRO-40', 'NEG-PRO-48']);
      await negocio('promixto', 'NEG-PRO', ['NEG-PRO-40', 'NEG-PRO-20']);
      await negocio('prosin', 'NEG-PRO', []);
      await negocio('igdel', 'NEG-FE', ['NEG-FE-05', 'NEG-FE-27']);
      await negocio('igno', 'NEG-FE', []);
      await negocio('normal', 'NEG-BELL', ['NEG-BELL-01']);
      await q(`update feature_flags set enabled = true where key in ('compa.use.auto_reply', 'compa.use.owner', 'compa.channel.app', 'compa.channel.whatsapp', 'compa.channel.sms')`);
      await q(`update compa_pauses set lifted_at = now() where lifted_at is null`);
    });
    const CONF = ['salud', 'proconf', 'promixto', 'prosin', 'igdel', 'igno'], LIBRE = ['prono', 'normal'];
    // El caso de cada uno (frenoMensajes); «profesionales» no contesta solo, pero sí propone un borrador.
    const CASO = { salud: 'salud', proconf: 'abogados', prosin: 'abogados', promixto: 'reservado', igdel: 'reservado', igno: 'reservado', prono: 'profesionales', normal: null };
    const M = app('apps/web/lib/mensajes.ts'), K = app('apps/web/lib/compa/conversacion.ts'), R = app('apps/web/lib/compa/respuesta-auto.ts'), I = app('apps/web/lib/compa/interruptores.ts');
    const hiloDe = async (b) => (await v1(`select id::text from chat_threads where user_id = $1::uuid and business_id = $2`, [cliente, b]))?.id ?? null;
    const aviso = (u, b, desde) => v1(`select n.tpl, n.title, n.body, n.href, t.push, t.push_private as priv, t.sms_mode, t.pref, t.biz_pref, t.app from notifications n join notif_templates t on t.key = n.tpl
      where n.user_id = $1::uuid and n.id > $2::bigint and n.href like '%' || $3 || '%' order by n.id desc limit 1`, [u, desde, b]);
    const tope = async () => (await v1(`select coalesce(max(id), 0)::text as x from notifications`)).x;
    const cuantos = async (t, p) => (await v1(`select count(*)::int as n from ${t}`, p)).n;
    const DEL_NEG = `compa_messages m join compa_conversations c on c.id = m.conversation_id where c.business_id = $1`;

    console.log('1 · La base dice qué negocio es confidencial');
    const hay = !!(await v1(`select 1 as x from pg_proc where proname = 'negocio_delicado'`));
    ok(hay, 'la base tiene negocio_delicado');
    if (hay) {
      for (const k of [...CONF, ...LIBRE]) ok((await v1(`select negocio_delicado($1) as x`, [N[k].id])).x === CONF.includes(k), `${k}: ${CONF.includes(k) ? 'confidencial' : 'no'}`);
      ok((await v1(`select negocio_delicado($1) as x`, [`no-existe-${RUN}`])).x === true, 'un negocio que no se encuentra cuenta como confidencial');
      ok((await cuantos(`subcategories where category_id in ('NEG-SALUD', 'NEG-FE') and delicada is distinct from true`)) === 0, 'todas las de Doctores e Iglesias, sí');
      ok((await cuantos(`subcategories where created_by is null and (delicada is null or compa_lee is null)`)) === 0, 'todas las del catálogo tienen su valor');
      // La que crea el equipo nace sin valor hasta que alguien lo decide (0805) y, mientras, cuenta como confidencial.
      ok((await cuantos(`subcategories where delicada is null and not subcategoria_delicada(id)`)) === 0, 'una sin valor cuenta como confidencial');
      for (const k of [...CONF, ...LIBRE]) ok((await v1(`select negocio_compa_lee($1) as x`, [N[k].id])).x === !CONF.includes(k), `${k}: El Compa ${CONF.includes(k) ? 'no puede' : 'puede'} leer`);
      ok((await v1(`select negocio_compa_lee($1) as x`, [`no-existe-${RUN}`])).x === false, 'un negocio que no se encuentra: El Compa no puede');
      const no = (await v1(`select array_agg(id order by id) as l from subcategories where category_id = 'NEG-PRO' and delicada is false`)).l;
      ok(no.length === 19 && !no.some((x) => ['NEG-PRO-49', 'NEG-PRO-50', 'NEG-PRO-52', 'NEG-PRO-55'].includes(x) || Number(x.slice(8)) <= 37), 'Profesionales: 19 no lo son; las demás, sí', no);
      // 0828 · ITIN y sin crédito al financiar, empeño, láser y control de peso; el resto de la estética de salón y de los dealers, no.
      const CINCO = ['NEG-BELL-22', 'NEG-BELL-36', 'NEG-DEALER-06', 'NEG-INMUEBLE-22', 'NEG-TIENDA-19'];
      const otras = (await v1(`select array_agg(id order by id) as l from subcategories where category_id in ('NEG-BELL', 'NEG-DEALER', 'NEG-TIENDA') and delicada`)).l;
      ok((await cuantos(`subcategories where id = any($1) and delicada and compa_lee is false`, [CINCO])) === 5 && JSON.stringify(otras) === JSON.stringify(CINCO.filter((x) => !x.startsWith('NEG-INMUEBLE'))), 'ITIN y sin crédito, empeño, láser y control de peso: sí; el resto de Belleza, Dealers y Tiendas, no', otras);
      await C.query('savepoint falta'); await q(`update subcategories set delicada = null where id = 'NEG-PRO-48'`);
      ok((await v1(`select negocio_delicado($1) as x`, [N.prono.id])).x === true, 'si falta el dato de una subcategoría, cuenta como confidencial');
      ok((await v1(`select subcategoria_delicada('NEG-PRO-48') as a, subcategoria_delicada('NO-EXISTE') as b, subcategoria_delicada('NEG-FE-27') as c, subcategoria_delicada('NEG-BELL-01') as d`)).a === true, 'y por subcategoría, lo mismo');
      await C.query('rollback to savepoint falta');
      // Los dos datos van aparte: cada uno se decide sin mover el otro, y sin valor vale lo más reservado.
      const dos = async (id) => v1(`select negocio_delicado($1) as d, negocio_compa_lee($1) as c`, [id]);
      await q(`update subcategories set compa_lee = null where id = 'NEG-PRO-48'`);
      let x2 = await dos(N.prono.id); ok(x2.d === false && x2.c === false, 'sin decidir si El Compa lee: no lee, y sigue sin ser delicado', x2);
      ok((await v1(`select subcategoria_compa_lee('NEG-PRO-48') as x`)).x === false && (await v1(`select subcategoria_compa_lee('NO-EXISTE') as x`)).x === false && (await v1(`select subcategoria_compa_lee('NEG-BELL-01') as x`)).x === true, 'y por subcategoría, lo mismo');
      await C.query('rollback to savepoint falta');
      await q(`update subcategories set delicada = true where id = 'NEG-BELL-01'`);
      x2 = await dos(N.normal.id); ok(x2.d === true && x2.c === true, 'una delicada donde El Compa sí puede leer', x2);
      await C.query('rollback to savepoint falta');
    }

    console.log('2 · El Compa en Mensajes');
    for (const k of [...CONF, ...LIBRE]) {
      const b = N[k].id, conf = CONF.includes(k), caso = CASO[k], solo = caso === null,
        // 1261 · lo confidencial es una secundaria: en lo de todo el negocio manda la principal (profesionales); en un chat sin servicio conocido, «chat».
        ajuste = k === 'promixto' ? 'profesionales' : caso, chat = k === 'promixto' ? 'chat' : caso, dice = (m, c = ajuste) => m.es === I.TXT_FRENO[c].es && m.en === I.TXT_FRENO[c].en, t0 = await tope();
      ok((await I.frenoMensajes(b)) === caso && (await I.frenoMensajes(b, true)) === (conf ? caso : null), `${k}: el freno dice «${caso}»${conf ? ', también para el borrador' : ''}`);
      ok((await R.compaCuando(b, null, cliente)) === (solo ? 'ahora' : null), `${k}: ${!solo ? 'no contesta' : 'contesta como siempre'}`);
      await q(`update compa_business_settings set "when" = 'no_reply_10m' where business_id = $1`, [b]);
      ok((await R.compaCuando(b, null, cliente)) === (solo ? 'espera' : null), `${k}: ${!solo ? 'tampoco espera' : 'espera como siempre'}`);
      await q(`update compa_business_settings set "when" = 'always' where business_id = $1`, [b]);
      const e = await M.enviarCliente(cliente, b, TXT);
      ok(e.ok === true && !!e.compa === solo, `${k}: el mensaje llega${!solo ? ' y El Compa no lo toma' : ' y lo toma El Compa'}`, e);
      N[k].avN = await aviso(dueno, b, t0);
      const h = N[k].hilo = await hiloDe(b), fija = () => cuantos(`chat_messages where thread_id = $1::bigint and sender = 'auto' and not compa`, [h]);
      if (!solo) ok((await fija()) === 1, `${k}: sale la respuesta fija de fuera de horario`, await fija());
      // El hilo que ya estaba en cola cuando el negocio pasó a ser confidencial: cae en lo de antes.
      await sembrar(() => q(`delete from chat_messages where thread_id = $1::bigint and sender = 'auto'`, [h]));
      await q(`update chat_threads set compa_pending_until = now() - interval '1 second', compa_wait_until = null where id = $1::bigint`, [h]);
      const c0 = await cuantos('compa_conversations where business_id = $1', [b]), tu = await K.turnoAuto(h), c1 = await cuantos('compa_conversations where business_id = $1', [b]);
      const cm = await cuantos('chat_messages where thread_id = $1::bigint and compa', [h]), espera = (await v1(`select compa_pending_until as x from chat_threads where id = $1::bigint`, [h])).x;
      if (!solo) ok(/^como_antes/.test(tu.que) && c1 === c0 && cm === 0 && (await fija()) === 1 && !espera, `${k}: el hilo en cola cae en lo de antes, sin que El Compa guarde ni conteste nada`, { tu, c0, c1, cm });
      else ok(cm === 1 && c1 === c0 + 1, `${k}: el hilo en cola lo contesta El Compa`, { tu, cm });
      const d0 = await cuantos(DEL_NEG, [b]), bo = await K.borradorNegocio({ userId: dueno }, { negocio: b, hilo: h, lang: 'es' }), d1 = await cuantos(DEL_NEG, [b]);
      ok(conf ? !bo.ok && dice(bo.msg, chat) && d1 === d0 : bo.ok, `${k}: «Sugerir respuesta» ${conf ? 'dice que no y no guarda nada' : 'escribe un borrador'}`, bo);
      ok((await R.sugerirDisponible(b)) === !conf && (await R.sugerirDisponible(b, h)) === !conf, `${k}: el botón ${conf ? 'no ' : ''}sale`);
      for (const canal of ['whatsapp', 'sms']) {
        const a = await K.respuestaAutoCanal({ negocio: { id: b, nombre: N[k].name, ciudad: 'hzl' }, canal, contacto: { hash: require("crypto").createHash("sha256").update(`${RUN}-${k}-${canal}`).digest("hex"), enc: 'eA==' }, texto: TXT, lang: 'es', numero: '+15705550100' });
        const g = await cuantos('compa_conversations where business_id = $1 and channel = $2', [b, canal]);
        ok(!solo ? a === null && g === 0 : !!a && g === 1, `${k}: por ${canal} ${!solo ? 'nada, y nada queda guardado' : 'contesta'}`, a);
      }
      const pr = await K.probarAuto({ userId: dueno }, { negocio: b, texto: '¿A qué hora abren?', lang: 'es' });
      ok(pr.ok === solo && (solo || dice(pr.msg)), `${k}: «Pruébalo como cliente» ${!solo ? 'dice que no' : 'contesta'}`, pr);
      const gu = await R.guardarAuto(dueno, b, { enabled: true });
      ok(gu.ok === solo && (solo || dice(gu.msg)), `${k}: encenderlo ${!solo ? 'no se puede, y dice por qué' : 'se puede'}`, gu);
      const aj = await R.ajustesAuto(b, ['all']), es = await R.estadoAutoMensajes(b), ad = (await R.autoNegocios(b))[0];
      ok(aj.on === solo && aj.caso === ajuste && es.on === solo && es.caso === ajuste, `${k}: el panel ${!solo ? 'lo ve apagado y sabe por qué' : 'lo ve encendido'}`, { on: aj.on, caso: aj.caso, es });
      ok(ad.enabled === solo && ad.caso === ajuste, `${k}: el Super Admin lo ve ${!solo ? 'apagado' : 'encendido'}`, ad);
    }

    ok(/confidencial/.test(I.TXT_FRENO.reservado.es) && /confidential/.test(I.TXT_FRENO.reservado.en), 'el texto de «reservado» dice que es confidencial');
    const sinBase = cargarApp('apps/web/lib/compa/interruptores.ts', { 'apps/web/lib/db.ts': { ...D, db: () => ({ query: async () => { throw new Error('la base no contesta'); } }) }, '../../../../scripts/ayuda/forma.mjs': FORMA });
    for (const [que, X, id] of [['un negocio que no aparece', I, `no-existe-${RUN}`], ['si la base falla', sinBase, N.normal.id]])
      ok((await X.frenoMensajes(id)) === 'reservado' && (await X.frenoMensajes(id, true)) === 'reservado' && (await X.disponible({ uso: 'auto_reply', canal: 'app', ciudad: 'hzl', negocio: id })).ok === false, `${que}: El Compa no entra, ni para un borrador`);

    console.log('2b · La respuesta fija de una iglesia lleva su horario de misas o cultos');
    const fijaDe = async (k, lang) => { await q(`delete from chat_messages where thread_id = $1::bigint and sender = 'auto'`, [N[k].hilo]); await M.ponerRespuestaFija(C, N[k].hilo, N[k].name, lang); return (await v1(`select body from chat_messages where thread_id = $1::bigint and sender = 'auto' order by id desc limit 1`, [N[k].hilo])).body; };
    const pone = (k, dow, min, es, en, kind) => sembrar(() => q(`insert into worship_times (business_id, city_id, dow, start_min, label, kind) values ($1, 'hzl', $2, $3, $4::jsonb, $5)`, [N[k].id, dow, min, JSON.stringify({ es, en }), kind]));
    ok((await fijaDe('igdel', 'es')) === `Gracias por escribir a ${N.igdel.name}. Ahora estamos cerrados; te contestamos cuando abramos.`, 'sin horario puesto, la de siempre');
    for (const k of ['igdel', 'normal']) { await pone(k, 0, 600, 'Culto', 'Service', 'culto'); await pone(k, 0, 1080, 'Culto', 'Service', 'culto'); await pone(k, 3, 1170, 'Misa', 'Mass', 'misa'); await pone(k, 4, 1140, 'Recuperación', 'Recovery', 'grupo'); }
    const fe = await fijaDe('igdel', 'es'), feEn = await fijaDe('igdel', 'en');
    ok(fe === `Gracias por escribir a ${N.igdel.name}. Ahora estamos cerrados; te contestamos cuando abramos. Nuestro horario de siempre: Culto: los domingos a las 10 AM y a las 6 PM. Misa: los miércoles a las 7:30 PM.`, 'con horario: misas y cultos, sin los grupos', fe);
    ok(feEn === `Thanks for writing to ${N.igdel.name}. We are closed now; we will reply when we open. Our usual schedule: Service: Sundays at 10 AM and 6 PM. Mass: Wednesdays at 7:30 PM.`, 'y en inglés', feEn);
    ok((await fijaDe('normal', 'es')) === `Gracias por escribir a ${N.normal.name}. Ahora estamos cerrados; te contestamos cuando abramos.`, 'otra categoría no cambia');
    ok(app('apps/web/lib/fe-horario.ts').textoHorarioFe(Array.from({ length: 40 }, (_, i) => ({ dow: i % 7, min: i * 30, label: { es: `Culto número ${i}`, en: '' } })), 'es').length < 700, 'un horario muy largo cabe en el mensaje');

    console.log('3 · Lo que dice cada aviso');
    const A = app('apps/web/lib/avisos.ts'), NV = app('apps/web/lib/novedades.ts'), CB = app('apps/web/lib/canales/barrido.ts'), HO = app('apps/web/lib/hoy.ts'), { cargaDe } = app('apps/web/lib/push/cola.ts');
    const mira = (que, k, x, normal) => {
      const t = x && `${x.title} | ${x.body}`;
      if (k === 'normal') return ok(t === normal, `${k} · ${que}: el aviso de siempre, igual`, x);
      if (k === 'salud' || k.startsWith('ig')) return ok(!!x && !/Oficina|Clienta|horario de mi caso|Titular|Foto|\{/.test(t) && x.priv === true && /^(sal_|biz_sal_)/.test(x.tpl) && x.title.length > 10
        && !cargaDe({ title: x.title, body: x.body, priv: x.priv, lang: 'es' }).includes(x.title), `${k} · ${que}: neutro y privado («${t}»)`, x);
      return ok(!!x && !/horario de mi caso|Titular|Foto|\{/.test(t), `${k} · ${que}: sin el texto («${t}»)`, x);
    };
    for (const k of ['salud', 'proconf', 'prono', 'igdel', 'igno', 'normal']) {
      const b = N[k];
      mira('un cliente escribe', k, b.avN, `Un cliente te escribió | Clienta Z te escribió en To’Latino: «${TXT}». Contesta en Mensajes.`);
      ok(b.avN?.sms_mode === 'sin_push' && b.avN?.biz_pref === 'mensajes' && b.avN?.app === 'negocio', `${k}: sigue el interruptor «mensajes» del negocio y su SMS de respaldo`, b.avN);
      let t0 = await tope();
      await M.enviarNegocio(b.id, b.name, dueno, b.hilo, 'Traiga su expediente Titular');
      const mu = await aviso(cliente, b.id, t0);
      mira('el negocio contesta', k, mu, `Mensaje de ${b.name} | ${b.name}: Traiga su expediente Titular`);
      if (k.startsWith('pro')) ok(!!mu?.title.includes(b.name), `${k}: dice el nombre de la oficina`);
      ok(mu?.href === `/cuenta/mensajes/${b.id}?de=msj`, `${k}: abre su conversación`);
      const foto = async (de) => {
        const m = (await v1(`select gen_random_uuid()::text as x`)).x;
        await sembrar(() => q(`insert into chat_messages (thread_id, sender, sender_user_id, body, media_id) values ($1::bigint, $2, $3::uuid, '', $4::uuid)`, [b.hilo, de, de === 'user' ? cliente : dueno, m]));
        const t = await tope(); await M.avisarFotoAprobada(m, dueno); return aviso(de === 'user' ? dueno : cliente, b.id, t);
      };
      mira('su foto aprobada', k, await foto('user'), 'Un cliente te escribió | Clienta Z te escribió en To’Latino: «Foto · Photo». Contesta en Mensajes.');
      mira('la foto del negocio aprobada', k, await foto('business'), `Mensaje de ${b.name} | ${b.name}: Foto · Photo`);
      t0 = await tope();
      await A.avisar(dueno, 'compa_te_paso', { cliente: 'Clienta Z', texto: TXT }, { href: `/panel/${b.id}/mensajes`, ref: ['chat', b.hilo], deNegocio: b.id, negocio: b.id }); // con su negocio, como lo manda lib/compa/conversacion.ts
      mira('El Compa te pasó un mensaje', k, await aviso(dueno, b.id, t0), `El Compa te pasó un mensaje de Clienta Z | Clienta Z escribió «${TXT}». Eso lo decides tú: contéstale en Mensajes.`);
      // Seguidores: una novedad, una oferta (una al día) y Hoy en el barrio.
      const [p1, p2] = await sembrar(async () => {
        await q(`insert into follows (follower_user_id, target_kind, target_id) values ($1::uuid, 'business', $2)`, [cliente, b.id]);
        const post = async (kind) => (await v1(`insert into business_posts (business_id, city_id, kind, title, status, publish_at, ends_at, hoy_avisado_at, price_now_cents, price_was_cents) values ($1, 'hzl', $2, $3, 'live', now() - interval '1 minute', now() + interval '5 hours', now(), 500, 900) returning id::text`, [b.id, kind, TIT])).id;
        await q(`delete from notifications where user_id = $1::uuid and tpl ~ 'oferta'`, [cliente]);
        return [await post('novedad'), await post('oferta')];
      });
      t0 = await tope(); await NV.avisarSeguidores(b.id, p1, dueno);
      const no = await aviso(cliente, b.id, t0);
      mira('una novedad a sus seguidores', k, no, `Novedad de ${b.name} | ${b.name}: ${TIT}`);
      ok(no?.push === false && no?.pref === 'hoy', `${k}: la novedad sigue «Lo que traen hoy», solo en la campana`, no);
      t0 = await tope(); const o1 = await NV.avisarSeguidores(b.id, p2, dueno), of = await aviso(cliente, b.id, t0);
      mira('una oferta a sus seguidores', k, of, `Oferta de ${b.name} | ${b.name}: ${TIT}`);
      ok(of?.push === false && of?.pref === 'of', `${k}: la oferta sigue «Ofertas»`, of);
      await sembrar(() => q(`update business_posts set followers_notified_at = null where business_id = $1`, [b.id]));
      const o2 = await NV.avisarSeguidores(b.id, p2, dueno);
      ok(o1.ok && o1.n === 1 && o2.ok && o2.n === 0, `${k}: una oferta al día por persona`, { o1, o2 });
      await sembrar(async () => { await q(`update business_posts set hoy_avisado_at = now() where hoy_avisado_at is null`); await q(`update business_posts set hoy_avisado_at = null where id = $1::bigint`, [p1]); });
      t0 = await tope(); await HO.avisarHoyGuardados();
      mira('Hoy en un negocio que sigues', k, await aviso(cliente, b.id, t0), `Hoy en un negocio que sigues | ${b.name}: ${TIT}. Sale en Hoy en el barrio 24 horas.`);
      // Lo que buscó y lo que recomendó.
      await sembrar(async () => {
        await q(`update search_alerts set notified_at = now() where notified_at is null`);
        await q(`insert into search_alerts (user_id, city_id, kind, query, created_at) values ($1::uuid, 'hzl', 'busqueda', $2, now() - interval '1 day')`, [cliente, b.name]);
        await q(`insert into recommendations (by_user_id, business_id, city_id, status, is_mine, business_name) values ($1::uuid, $2, 'hzl', 'joined', false, $3)`, [cliente, b.id, b.name]);
      });
      t0 = await tope(); await CB.busquedas();
      mira('ya hay lo que buscaste', k, await aviso(cliente, b.id, t0), `Ya hay ${b.name.slice(0, 40)} en Hazleton | Te avisamos: ${b.name} ya está en To'Latino (Hazleton).`);
      t0 = await tope(); await CB.recomendados();
      mira('el que recomendaste ya está', k, await aviso(cliente, b.id, t0), `${b.name} ya está en To'Latino | ${b.name}, que recomendaste, ya tiene su página en To'Latino. Gracias por traerlo.`);
    }
    const t9 = await tope();
    await A.avisar(cliente, 'msg_user', { negocio: 'Oficina X', texto: TXT }, { href: `/cuenta/mensajes/${N.normal.id}` });
    ok(/^sal_/.test((await aviso(cliente, N.normal.id, t9))?.tpl ?? ''), 'sin saber de qué negocio es, sale el neutro');
  } catch (e) { fallas++; console.log(`  ✗ se cortó: ${e.stack}`); }
  finally { await C.query('rollback').catch(() => undefined); await C.end(); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} FALLAS` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
