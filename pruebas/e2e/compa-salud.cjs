// 23 dic · El Compa no entra en los mensajes entre un consultorio y su paciente (Doctores y Medicina), con el código REAL del servidor (cargarApp) y el rol de
// la app en la base. Sin navegador ni servidor. El modelo es un espía: cuenta cada vez que alguien va a hablar con el proveedor de IA.
//   1. Un restaurante Pro con todo encendido: contesta, redacta el borrador y se prueba; el espía lo ve (así se sabe que mira de verdad).
//   2. Un consultorio Pro IGUAL (con las respuestas encendidas en la base, como si viniera de otra categoría): nada de eso, y el espía no ve ninguna llamada.
//   3. El hilo que ya esperaba a El Compa se suelta y no queda nada escrito en su nombre. Por WhatsApp o SMS tampoco (el interruptor es el mismo).
//   4. No se puede encender; el panel y el Super Admin lo dicen.
//   5. (24 dic) Un abogado (por la subcategoría principal o por una adicional): igual que el consultorio. Las doce subcategorías, una por una.
//   6. (24 dic) El resto de Profesionales: no contesta solo por ningún canal ni en una crisis; el borrador que manda una persona, sí.
//   7. (24 dic) El chat del cliente lleva la línea fija del 911 y el 988 en los tres casos, y en el restaurante no.
// Uso: node pruebas/e2e/compa-salud.cjs. Al revés: alrevesCompaFueraDeSalud.
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const { execFileSync } = require('child_process');
const crypto = require('crypto'), path = require('path');
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v) => db.query(s, v), q1 = async (s, v) => (await db.query(s, v)).rows[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
const dueno = (s) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: s }).toString().trim();
let bien = 0, mal = 0; const ok = (c, m) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
process.on('beforeExit', () => { console.error('✗ compa-salud no terminó'); process.exit(1); });
// Los interruptores de El Compa quedan como estaban, pase lo que pase.
const FL = dueno(`select key from feature_flags where key like 'compa.%' and not enabled`).split('\n').filter(Boolean);
// Lo de esta corrida queda apagado y oculto, también si falla a mitad.
process.on('exit', () => { try { dueno(`update compa_business_settings set enabled = false where business_id like 'cps-${RUN}-%'; update businesses set status = 'hidden' where id like 'cps-${RUN}-%'`); } catch { /* la base ya no está */ }
  if (FL.length) try { dueno(`update feature_flags set enabled = false where key in (${FL.map((k) => `'${k}'`).join(',')})`); } catch { /* la base ya no está */ } });
const nada = async () => undefined, espia = { n: 0 }, M = cargarApp('apps/web/lib/compa/modelo.ts', {});
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : nada) }),
  'apps/web/lib/compa/modelo.ts': { ...M, modelo: async () => { espia.n++; return null; } }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };

(async () => {
  STUBS['../../../../scripts/ayuda/forma.mjs'] = await import(path.join(ENT.RAIZ, 'scripts/ayuda/forma.mjs'));
  const app = {}, L = (n) => (app[n] ??= cargarApp(`apps/web/lib/compa/${n}.ts`, STUBS));
  const C = L('conversacion'), R = L('respuesta-auto'), I = L('interruptores');
  if (FL.length) dueno(`update feature_flags set enabled = true where key like 'compa.%'`);
  const T = telefonosLibres('570555', 3);
  const persona = async (t, n) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, $3, 'hzl', 'es', true) returning id::text`, [`+1${t}`, n, RUN])).id;
  const P = await persona(T[0], 'Paciente'), OW = await persona(T[1], 'Duena');
  const TXT = '¿A qué hora abren mañana?';
  const negocio = async (n, cat, subs = []) => { const id = `cps-${RUN}-${n}`;
    await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin, subcategory_ids) select $1, 'hzl', $3, $2, address, geo, 'active', origin, $4::text[] from businesses where city_id = 'hzl' and status = 'active' and address is not null limit 1`, [id, `Cps ${n} ${RUN}`, cat, subs]);
    dueno(`insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do update set plan = 'pro';
      insert into compa_business_settings (business_id, city_id, enabled, "when") values ('${id}', 'hzl', true, 'always');`);
    const h = dueno(`insert into chat_threads (business_id, user_id, city_id) values ('${id}', '${P}', 'hzl') returning id`);
    dueno(`insert into chat_messages (thread_id, sender, sender_user_id, body) values (${h}, 'user', '${P}', '${TXT}')`);
    return { id, h }; };
  const rest = await negocio('rest', 'NEG-FOOD'), med = await negocio('med', 'NEG-SALUD');
  const abo = await negocio('abo', 'NEG-PRO', ['NEG-PRO-06']), adi = await negocio('adi', 'NEG-PRO', ['NEG-PRO-15', 'NEG-PRO-02']), pro = await negocio('pro', 'NEG-PRO', ['NEG-PRO-40', 'NEG-PRO-48']), emp = await negocio('emp', 'NEG-TIENDA', ['NEG-TIENDA-19']);
  const contar = async (f) => { const a = espia.n; const r = await f(); return { r, n: espia.n - a }; };
  const respuestaDirecta = (b, borrador) => C.respuestaAuto({ userId: borrador ? OW : P }, { borrador, convId: 0, ciudad: 'hzl', negocio: { id: b.id, nombre: 'X' }, lang: 'es', ultimo: 'hola, una pregunta', historial: [{ de: 'persona', texto: 'hola' }], ctx: { datos: {}, texto: '' } });
  const espera = (b) => dueno(`update chat_threads set compa_pending_until = now() - interval '1 minute' where id = ${b.h}`);
  const mios = (b) => Number(dueno(`select count(*) from chat_messages where thread_id = ${b.h} and compa`));

  console.log('1 · Un restaurante: El Compa entra, y el espía lo ve');
  ok(await C.debeContestarAuto(rest.id, rest.h, P), 'le toca contestar');
  espera(rest); let x = await contar(() => C.turnoAuto(rest.h));
  ok(x.n === 1 && mios(rest) === 1, `contesta solo y va al modelo (${x.n} llamada, ${JSON.stringify(x.r)})`);
  ok(await R.sugerirDisponible(rest.id), 'se ofrece «Sugerir respuesta»');
  x = await contar(() => C.borradorNegocio({ userId: OW }, { negocio: rest.id, hilo: rest.h, lang: 'es' }));
  ok(x.n === 1, `el borrador va al modelo (${x.n})`);
  x = await contar(() => C.probarAuto({ userId: OW }, { negocio: rest.id, texto: TXT, lang: 'es' }));
  ok(x.n === 1 && x.r.ok, 'la prueba va al modelo');

  console.log('2 · Un consultorio igual: nada');
  ok(!(await C.debeContestarAuto(med.id, med.h, P)) && (await C.cuandoContesta(med.id, med.h, P)) === null, 'no le toca contestar');
  ok(!(await R.sugerirDisponible(med.id)), 'no se ofrece «Sugerir respuesta»');
  x = await contar(() => C.borradorNegocio({ userId: OW }, { negocio: med.id, hilo: med.h, lang: 'es' }));
  ok(x.n === 0 && !x.r.ok && /Doctores y Medicina/.test(x.r.msg.es) && /Doctors and Medicine/.test(x.r.msg.en), 'el borrador pedido a mano se rechaza sin tocar el modelo');
  x = await contar(() => C.probarAuto({ userId: OW }, { negocio: med.id, texto: TXT, lang: 'es' }));
  ok(x.n === 0 && !x.r.ok, 'la prueba se rechaza sin tocar el modelo');
  for (const b of [false, true]) { x = await contar(() => respuestaDirecta(med, b)); ok(x.n === 0 && x.r.off === true, `aunque alguien llame directo al último paso (${b ? 'borrador' : 'respuesta'}), no llega al modelo`); }
  ok(dueno(`select count(*) from compa_conversations where business_id = '${med.id}'`) === '0', 'no queda ninguna conversación de El Compa con el paciente');

  console.log('3 · El hilo que esperaba, y WhatsApp o SMS');
  espera(med); x = await contar(() => C.turnoAuto(med.h));
  ok(x.n === 0 && mios(med) === 0 && dueno(`select compa_pending_until is null from chat_threads where id = ${med.h}`) === 't', `el hilo se suelta sin respuesta de El Compa (${JSON.stringify(x.r)})`);
  for (const canal of ['app', 'whatsapp', 'sms']) { const d = await I.disponible({ uso: 'auto_reply', canal, ciudad: 'hzl', negocio: med.id }), r = await I.disponible({ uso: 'auto_reply', canal, ciudad: 'hzl', negocio: rest.id });
    ok(!d.ok && d.por === 'salud' && r.ok, `por ${canal}: el consultorio no, el restaurante sí`); }
  // La línea del 988 tampoco: en un consultorio El Compa no lee ese hilo. En el restaurante, sí.
  const CR = 'me quiero quitar la vida';
  ok(!(await C.crisisEnHilo(med.id, CR)) && (await C.crisisEnHilo(rest.id, CR)), 'una crisis: El Compa no entra en el hilo del consultorio; en el del restaurante, sí');
  ok((await I.disponible({ uso: 'owner', canal: 'app', ciudad: 'hzl', negocio: med.id })).ok, 'el asistente del panel del consultorio sigue');

  console.log('4 · Encenderlo, el panel y el Super Admin');
  const g = await R.guardarAuto(OW, med.id, { enabled: true });
  ok(!g.ok && /Doctores y Medicina/.test(g.msg.es), 'encenderlo se rechaza');
  const a = await R.ajustesAuto(med.id, ['all']), a2 = await R.ajustesAuto(rest.id, ['all']);
  ok(a.caso === 'salud' && !a.enabled && !a.on && a2.caso === null && a2.enabled, 'el panel del consultorio lo sabe y no lo da por encendido');
  const e = await R.estadoAutoMensajes(med.id); ok(e.caso === 'salud' && !e.on, 'Mensajes del consultorio no enseña la fila');
  const n = (await R.autoNegocios(med.id))[0], n2 = (await R.autoNegocios(rest.id))[0]; ok(n.caso === 'salud' && n2.caso === null, 'el Super Admin ve que ahí está apagado');

  const encendidas = () => dueno(`select count(*) from compa_business_settings where enabled and business_id like 'cps-${RUN}-%'`);
  const sigueSola = async (b, caso, quien) => {
    ok(!(await C.debeContestarAuto(b.id, b.h, P)) && (await C.cuandoContesta(b.id, b.h, P)) === null, `${quien}: no le toca contestar, aunque su fila diga encendido`);
    let y = await contar(() => respuestaDirecta(b, false)); ok(y.n === 0 && y.r.off === true && y.r.porque === caso, `${quien}: llamando directo al último paso, la respuesta no llega al modelo`);
    y = await contar(() => C.probarAuto({ userId: OW }, { negocio: b.id, texto: TXT, lang: 'es' })); ok(y.n === 0 && !y.r.ok && y.r.msg.es === I.TXT_FRENO[caso].es, `${quien}: «Pruébalo» se rechaza con su motivo`);
    espera(b); y = await contar(() => C.turnoAuto(b.h));
    ok(y.n === 0 && mios(b) === 0 && dueno(`select compa_pending_until is null from chat_threads where id = ${b.h}`) === 't', `${quien}: el hilo que esperaba se suelta sin respuesta`);
    for (const canal of ['app', 'whatsapp', 'sms']) { const z = await I.disponible({ uso: 'auto_reply', canal, ciudad: 'hzl', negocio: b.id }); ok(!z.ok && z.por === caso, `${quien}: por ${canal}, no`); }
    ok(!(await C.crisisEnHilo(b.id, CR)), `${quien}: en una crisis El Compa tampoco escribe`);
    const z = await R.guardarAuto(OW, b.id, { enabled: true }); ok(!z.ok && z.msg.es === I.TXT_FRENO[caso].es && !!z.msg.en, `${quien}: encenderlo se rechaza con su motivo`);
    const p1 = await R.ajustesAuto(b.id, ['all']), p2 = await R.estadoAutoMensajes(b.id), p3 = (await R.autoNegocios(b.id))[0];
    ok(p1.caso === caso && !p1.enabled && !p1.on && p2.caso === caso && !p2.on && p3.caso === caso, `${quien}: el panel, Mensajes y el Super Admin saben el caso`);
  };
  console.log('5 · Abogados e inmigración: igual que el consultorio');
  for (const [b, quien] of [[abo, 'abogado (principal)'], [adi, 'notaría con ayuda de inmigración (adicional)']]) {
    ok(!(await R.sugerirDisponible(b.id)), `${quien}: no se ofrece «Sugerir respuesta»`);
    x = await contar(() => C.borradorNegocio({ userId: OW }, { negocio: b.id, hilo: b.h, lang: 'es' })); ok(x.n === 0 && !x.r.ok && /abogados e inmigración/.test(x.r.msg.es) && /legal and immigration/.test(x.r.msg.en), `${quien}: el borrador se rechaza sin tocar el modelo`);
    x = await contar(() => respuestaDirecta(b, true)); ok(x.n === 0 && x.r.off === true, `${quien}: ni llamando directo al último paso`);
    await sigueSola(b, 'abogados', quien);
    ok(dueno(`select count(*) from compa_conversations where business_id = '${b.id}'`) === '0', `${quien}: no queda ninguna conversación de El Compa`);
  }
  const LEY = ['01', '02', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13'], SUBS = dueno(`select id from subcategories where category_id = 'NEG-PRO' order by id`).split('\n'), raro = [], LEE = dueno(`select id from subcategories where category_id = 'NEG-PRO' and compa_lee`).split('\n');
  for (const s of SUBS) { await q(`update businesses set subcategory_ids = $2::text[] where id = $1`, [adi.id, [s]]); if ((await I.frenoMensajes(adi.id)) !== (LEY.includes(s.slice(8)) ? 'abogados' : LEE.includes(s) ? 'profesionales' : 'reservado')) raro.push(s); }
  ok(SUBS.length > 50 && LEY.every((n) => SUBS.includes(`NEG-PRO-${n}`)) && !raro.length, `las ${SUBS.length} subcategorías: doce de ley, las delicadas reservadas, y las ${LEE.length} que quedan solo borrador ${raro.join()}`);

  console.log('5b · Reservado: una casa de empeño, igual que el consultorio');
  ok(!(await R.sugerirDisponible(emp.id)), 'empeño: no se ofrece «Sugerir respuesta»');
  x = await contar(() => C.borradorNegocio({ userId: OW }, { negocio: emp.id, hilo: emp.h, lang: 'es' })); ok(x.n === 0 && !x.r.ok && x.r.msg.es === I.TXT_FRENO.reservado.es && !!x.r.msg.en, 'empeño: el borrador se rechaza sin tocar el modelo');
  x = await contar(() => respuestaDirecta(emp, true)); ok(x.n === 0 && x.r.off === true, 'empeño: ni llamando directo al último paso');
  await sigueSola(emp, 'reservado', 'empeño');
  ok(dueno(`select count(*) from compa_conversations where business_id = '${emp.id}'`) === '0', 'empeño: no queda ninguna conversación de El Compa');

  console.log('6 · El resto de Profesionales: solo el borrador');
  ok(await R.sugerirDisponible(pro.id), 'imprenta: se ofrece «Sugerir respuesta»');
  x = await contar(() => C.borradorNegocio({ userId: OW }, { negocio: pro.id, hilo: pro.h, lang: 'es' })); ok(x.n === 1 && mios(pro) === 0, `imprenta: el borrador va al modelo y no se manda solo (${x.n})`);
  await sigueSola(pro, 'profesionales', 'imprenta');
  dueno(`insert into chat_messages (thread_id, sender, sender_user_id, body) values (${pro.h}, 'user', '${P}', '${CR}')`);
  x = await contar(() => C.borradorNegocio({ userId: OW }, { negocio: pro.id, hilo: pro.h, lang: 'es' })); ok(x.n === 0 && x.r.ok && /988/.test(x.r.texto) && mios(pro) === 0, 'imprenta: en una crisis, el borrador es la línea del 988 y nadie la manda sola');

  console.log('6b · Sin decir a qué se dedica, y lo escrito antes de cambiar');
  await q(`update businesses set subcategory_ids = '{}' where id = $1`, [pro.id]);
  ok((await I.frenoMensajes(pro.id, true)) === 'abogados' && !(await R.sugerirDisponible(pro.id)), 'Profesionales sin subcategoría: ni el borrador');
  x = await contar(() => C.borradorNegocio({ userId: OW }, { negocio: pro.id, hilo: pro.h, lang: 'es' })); ok(x.n === 0 && !x.r.ok, 'y no toca el modelo');
  await q(`update businesses set subcategory_ids = '{NEG-PRO-40}' where id = $1`, [pro.id]);
  x = await contar(() => C.borradorNegocio({ userId: OW }, { negocio: pro.id, hilo: pro.h, lang: 'es' })); ok(x.n === 0 && !x.r.ok, 'al elegirla se permite el borrador, pero lo escrito antes no va al modelo');
  dueno(`insert into chat_messages (thread_id, sender, sender_user_id, body) values (${pro.h}, 'user', '${P}', 'hola, ¿abren mañana?')`);
  x = await contar(() => C.borradorNegocio({ userId: OW }, { negocio: pro.id, hilo: pro.h, lang: 'es' })); ok(x.n === 1 && x.r.ok, 'lo escrito después, sí');
  { const c0 = dueno(`select compa_mensajes_desde from businesses where id = '${pro.id}'`); await q(`update businesses set subcategory_ids = subcategory_ids || '{NEG-PRO-41}' where id = $1`, [pro.id]); ok(dueno(`select compa_mensajes_desde from businesses where id = '${pro.id}'`) === c0, 'sumar otra no corta el historial'); }
  { const d = () => dueno(`select compa_mensajes_desde is not null from businesses where id = '${emp.id}'`);
    await q(`update businesses set subcategory_ids = '{NEG-TIENDA-19,NEG-TIENDA-01}' where id = $1`, [emp.id]); ok(d() === 'f' && (await I.frenoMensajes(emp.id)) === 'reservado', 'empeño que suma otra: sigue reservado y no hay nada que cortar');
    await q(`update businesses set subcategory_ids = '{NEG-TIENDA-01}' where id = $1`, [emp.id]); ok(d() === 't' && (await I.frenoMensajes(emp.id)) === null, 'deja el empeño: El Compa puede entrar, y queda anotado desde cuándo');
    espera(emp); x = await contar(() => C.turnoAuto(emp.h)); ok(x.n === 0 && mios(emp) === 0, 'lo escrito antes no va al modelo');
    await q(`update businesses set subcategory_ids = '{NEG-TIENDA-19}' where id = $1`, [emp.id]); }
  await q(`update businesses set category_id = 'NEG-BELL', subcategory_ids = '{}' where id = $1`, [med.id]); espera(med);
  x = await contar(() => C.turnoAuto(med.h)); ok(x.n === 0 && mios(med) === 0, `el consultorio que pasa a otra categoría: lo que esperaba de antes no va al modelo (${JSON.stringify(x.r)})`);
  await q(`update businesses set category_id = 'NEG-SALUD' where id = $1`, [med.id]);

  console.log('7 · La línea fija del chat del cliente');
  const MS = cargarApp('apps/web/lib/mensajes.ts', { ...STUBS, 'apps/web/lib/compa/respuesta-auto.ts': R });
  for (const [b, si] of [[med, true], [abo, true], [pro, true], [emp, true], [rest, false]]) ok((await MS.conversacionCliente(P, b.id)).emergencia === si, `${b.id.split('-').pop()}: ${si ? 'con' : 'sin'} la línea`);
  { const v = await MS.conversacionCliente(OW, abo.id); ok(v.id === null && v.emergencia === true, 'también antes del primer mensaje'); }
  ok(encendidas() === '6', 'las filas de los negocios no se tocaron: siguen encendidas y aun así no contesta');


  console.log(`${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
