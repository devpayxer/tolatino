// 23 dic · El Compa no entra en los mensajes entre un consultorio y su paciente (Doctores y Medicina), con el código REAL del servidor (cargarApp) y el rol de
// la app en la base. Sin navegador ni servidor. El modelo es un espía: cuenta cada vez que alguien va a hablar con el proveedor de IA.
//   1. Un restaurante Pro con todo encendido: contesta, redacta el borrador y se prueba; el espía lo ve (así se sabe que mira de verdad).
//   2. Un consultorio Pro IGUAL (con las respuestas encendidas en la base, como si viniera de otra categoría): nada de eso, y el espía no ve ninguna llamada.
//   3. El hilo que ya esperaba a El Compa se suelta y no queda nada escrito en su nombre. Por WhatsApp o SMS tampoco (el interruptor es el mismo).
//   4. No se puede encender; el panel y el Super Admin lo dicen.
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
process.on('exit', () => { if (FL.length) try { dueno(`update feature_flags set enabled = false where key in (${FL.map((k) => `'${k}'`).join(',')})`); } catch { /* la base ya no está */ } });
const nada = async () => undefined, espia = { n: 0 }, M = cargarApp('apps/web/lib/compa/modelo.ts', {});
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/avisos.ts': new Proxy({}, { get: () => nada }),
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
  const negocio = async (n, cat) => { const id = `cps-${RUN}-${n}`;
    await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin) select $1, 'hzl', $3, $2, address, geo, 'active', origin from businesses where city_id = 'hzl' and status = 'active' and address is not null limit 1`, [id, `Cps ${n} ${RUN}`, cat]);
    dueno(`insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do update set plan = 'pro';
      insert into compa_business_settings (business_id, city_id, enabled, "when") values ('${id}', 'hzl', true, 'always');`);
    const h = dueno(`insert into chat_threads (business_id, user_id, city_id) values ('${id}', '${P}', 'hzl') returning id`);
    dueno(`insert into chat_messages (thread_id, sender, sender_user_id, body) values (${h}, 'user', '${P}', '${TXT}')`);
    return { id, h }; };
  const rest = await negocio('rest', 'NEG-FOOD'), med = await negocio('med', 'NEG-SALUD');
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
  ok(!(await C.crisisEnHilo(med.id, med.h, CR)) && (await C.crisisEnHilo(rest.id, rest.h, CR)), 'una crisis: El Compa no entra en el hilo del consultorio; en el del restaurante, sí');
  ok((await I.disponible({ uso: 'owner', canal: 'app', ciudad: 'hzl', negocio: med.id })).ok, 'el asistente del panel del consultorio sigue');

  console.log('4 · Encenderlo, el panel y el Super Admin');
  const g = await R.guardarAuto(OW, med.id, { enabled: true });
  ok(!g.ok && /Doctores y Medicina/.test(g.msg.es), 'encenderlo se rechaza');
  const a = await R.ajustesAuto(med.id, ['all']), a2 = await R.ajustesAuto(rest.id, ['all']);
  ok(a.salud && !a.enabled && !a.on && !a2.salud && a2.enabled, 'el panel del consultorio lo sabe y no lo da por encendido');
  const e = await R.estadoAutoMensajes(med.id); ok(e.salud && !e.on, 'Mensajes del consultorio no enseña la fila');
  const n = (await R.autoNegocios(med.id))[0], n2 = (await R.autoNegocios(rest.id))[0]; ok(n.salud && !n2.salud, 'el Super Admin ve que ahí está apagado');

  dueno(`update businesses set status = 'hidden' where id in ('${rest.id}', '${med.id}')`);
  console.log(`${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
