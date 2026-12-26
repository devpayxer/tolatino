// 24 dic · El aviso fijo del 911 y el 988 por WhatsApp y SMS (1230), con el código REAL (cargarApp de lib/compa/canales.ts) y el rol de la app en la base.
// Sin navegador ni servidor; los números son del simulador: nada sale. El modelo es un espía.
//   1. Consultorio, abogado e impuestos: el primer escrito recibe el aviso; el segundo no; no va al modelo y no lo dice El Compa. El restaurante, no.
//   2. No depende de lo que dice: una crisis, una foto y una hora de cita reciben lo mismo, y el idioma sale de la cuenta (sin cuenta, los dos).
//   3. Se repite si pasan los días sin escribir; si escribe seguido, no. 4. Nunca a quien pidió no recibir mensajes.
//   5. Dos a la vez: uno. Lo que no salió (canal apagado) lo recibe el siguiente. 6. El texto no pierde el 911 ni el 988.
// Uso: node pruebas/e2e/aviso-fijo-canales.cjs. Al revés: alrevesAvisoFijoCanales.
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const { execFileSync } = require('child_process');
const crypto = require('crypto'), path = require('path');
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q1 = async (s, v) => (await db.query(s, v)).rows[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
const dueno = (s) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: s }).toString().trim();
let bien = 0, mal = 0; const ok = (c, m) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
process.on('beforeExit', () => { console.error('✗ aviso-fijo-canales no terminó'); process.exit(1); });
const FL = dueno(`select key from feature_flags where key like 'compa.%' and not enabled`).split('\n').filter(Boolean);
const flag = (k, on) => dueno(`update feature_flags set enabled = ${on} where key = '${k}'`);
let RETIRA = () => undefined;
process.on('exit', () => { try { RETIRA(); dueno(`update businesses set status = 'hidden' where id like 'afc-${RUN}-%'`); dueno(`update feature_flags set enabled = true where key like 'compa.channel.%'`); if (FL.length) dueno(`update feature_flags set enabled = false where key in (${FL.map((k) => `'${k}'`).join(',')})`); } catch { /* la base ya no está */ } });
const espia = { n: 0 }, nada = async () => undefined, M = cargarApp('apps/web/lib/compa/modelo.ts', {});
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/avisos.ts': new Proxy({}, { get: (_o, k) => (k === 'then' ? undefined : nada) }),
  'apps/web/lib/compa/modelo.ts': { ...M, modelo: async () => { espia.n++; return null; } }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };

(async () => {
  STUBS['../../../../scripts/ayuda/forma.mjs'] = await import(path.join(ENT.RAIZ, 'scripts/ayuda/forma.mjs'));
  if (FL.length) dueno(`update feature_flags set enabled = true where key like 'compa.%'`);
  const K = cargarApp('apps/web/lib/compa/canales.ts', STUBS);
  const T = telefonosLibres('570555', 12);
  const ADM = dueno(`select user_id from staff_members where status = 'active' and role = 'admin' order by user_id limit 1`);
  RETIRA = () => dueno(`update compa_channel_numbers set status = 'retired', retired_at = now(), retired_by = '${ADM}', retire_reason = 'prueba aviso fijo' where reason = 'prueba aviso fijo' and status = 'active'`);
  RETIRA();    // los de otra corrida que se cortó; los de esta, al salir
  let nn = 0; const base = Number(`0x${RUN}`) % 900000;
  const negocio = async (n, cat, subs) => { const id = `afc-${RUN}-${n}`;
    dueno(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin, subcategory_ids) select '${id}', 'hzl', '${cat}', 'Clínica de Prueba ${RUN} ${n}', address, geo, 'active', origin, '{${subs}}' from businesses where city_id = 'hzl' and status = 'active' and address is not null limit 1`);
    const num = {}; for (const canal of ['sms', 'whatsapp']) { const a = canal === 'sms' ? `+1570555${String(1000 + ((base + nn++) % 9000))}` : `9${RUN.replace(/[a-f]/g, (c) => c.charCodeAt(0) % 10)}${Date.now()}${nn++}`.slice(0, 20);
      dueno(`insert into compa_channel_numbers (channel, provider, address, business_id, city_id, reason, added_by) values ('${canal}', 'sim', '${a}', '${id}', 'hzl', 'prueba aviso fijo', '${ADM}')`); num[canal] = a; }
    return { id, num }; };
  const med = await negocio('med', 'NEG-SALUD', ''), abo = await negocio('abo', 'NEG-PRO', 'NEG-PRO-01'), imp = await negocio('imp', 'NEG-PRO', 'NEG-PRO-20'), imp2 = await negocio('imp2', 'NEG-PRO', 'NEG-PRO-20'), rest = await negocio('rest', 'NEG-FOOD', '');
  const entra = async (b, tel, texto, { canal = 'sms', media = false, hora = null } = {}) => (await K.recibir({ proveedor: 'sim', canal, id: `afc-${crypto.randomUUID()}`, de: `+1${tel}`, para: b.num[canal], texto, media, hora })).id;
  const salio = (id) => dueno(`select coalesce(string_agg(kind || '|' || status || '|' || coalesce(body, ''), E'\\n' order by id), '') from compa_outbound where inbound_id = ${id}`).split('\n').filter(Boolean).map((l) => { const [k, s, ...t] = l.split('|'); return { k, s, t: t.join('|') }; });
  const escribe = async (b, tel, texto, o) => { const id = await entra(b, tel, texto, o), r = await K.procesar(id); return { id, r, out: salio(id) }; };
  const F = JSON.parse(dueno(`select body from notif_templates where key = 'canal_aviso_fijo'`)), DOS = `${F.es} ${F.en}`;

  // El tope de números por minuto es de toda la plataforma: si otra prueba (avi9l) acaba de llenarlo, se espera a que pase su minuto.
  for (let i = 0; i < 70 && Number(dueno(`select count(distinct from_hash) from compa_inbound where received_at > now() - interval '1 minute'`)) > 20; i++) await new Promise((r) => setTimeout(r, 1000));
  console.log('1 · El primer escrito a cada negocio');
  let x;
  for (const [b, q] of [[med, 'consultorio'], [abo, 'abogado'], [imp, 'impuestos']]) for (const canal of ['sms', 'whatsapp']) {
    const tel = canal === 'sms' ? T[0] : T[1]; x = await escribe(b, tel, 'Hola, quiero una cita', { canal });
    ok(x.r === 'fija' && x.out.length === 1 && x.out[0].k === 'aviso' && x.out[0].s === 'simulado' && x.out[0].t === DOS, `${q} por ${canal}: sale el aviso, tal cual (${JSON.stringify(x.out)})`);
    x = await escribe(b, tel, '¿Me oyen?', { canal }); ok(x.r === 'auto_nada' && !x.out.length, `${q} por ${canal}: el segundo escrito no recibe nada`);
  }
  x = await escribe(rest, T[0], 'Hola'); ok(!x.out.some((o) => o.k === 'aviso'), 'el restaurante no lo manda');
  ok(espia.n === 0 && !/Compa/.test(DOS) && !DOS.includes('Clínica'), 'no toca el modelo, no habla El Compa y no nombra al negocio');
  ok(DOS.length <= 480, `los dos idiomas caben en un SMS sin cortarse (${DOS.length})`);

  console.log('2 · No depende de lo que dice');
  x = await escribe(med, T[2], 'me quiero quitar la vida'); ok(x.r === 'fija' && x.out[0]?.t === DOS, 'una crisis: el mismo texto');
  x = await escribe(med, T[2], 'me quiero quitar la vida'); ok(x.r === 'auto_nada' && !x.out.length, 'y al repetirla, nada: no se lee');
  x = await escribe(med, T[3], '', { media: true }); ok(x.r === 'fija' && x.out[0]?.t === DOS, 'solo una foto: el mismo texto');
  for (const [tel, lang, txt] of [[T[4], 'en', 'Hola, ¿tienen cita mañana?'], [T[5], 'es', 'Hi, do you have an appointment tomorrow?']]) {
    await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Aviso', $2, 'hzl', $3, true) returning id`, [`+1${tel}`, RUN, lang]);
    x = await escribe(med, tel, txt); ok(x.out[0]?.t === F[lang], `con cuenta en «${lang}»: solo ese idioma, escriba en el que escriba`);
  }

  console.log('3 · Se repite si pasan los días sin escribir');
  const H = (id) => `(select from_hash from compa_inbound where id = ${id})`;
  const atras = (id, dias) => dueno(`set session_replication_role = replica; update compa_inbound set received_at = received_at - interval '${dias} days' where business_id = '${med.id}' and from_hash = ${H(id)}; update compa_outbound set created_at = created_at - interval '${dias} days' where business_id = '${med.id}' and to_hash = ${H(id)}`);
  x = await escribe(med, T[6], 'uno'); ok(x.r === 'fija', 'el primero lo recibe');
  atras(x.id, 20); x = await escribe(med, T[6], 'dos'); ok(x.r === 'auto_nada', 'a los 20 días, no');
  atras(x.id, 20); x = await escribe(med, T[6], 'tres'); ok(x.r === 'auto_nada', 'a los 40 del aviso pero 20 del último escrito, tampoco');
  atras(x.id, 31); x = await escribe(med, T[6], 'cuatro'); ok(x.r === 'fija' && x.out.length === 1, 'tras 31 días sin escribir, otra vez');

  console.log('4 · Nunca a quien pidió no recibir mensajes');
  x = await escribe(med, T[7], 'STOP'); ok(x.r === 'baja', 'STOP de primero'); x = await escribe(med, T[7], 'hola'); ok(!x.out.length, 'después de STOP, nada');
  x = await escribe(med, T[7], 'hola', { canal: 'whatsapp' }); ok(!x.out.length, 'ni por el otro canal del mismo negocio');
  await escribe(med, T[7], 'START', { hora: new Date() }); /* S-78 · un START sin su hora no quita la baja */ x = await escribe(med, T[7], 'hola'); ok(x.r === 'fija' && x.out.length === 1, 'si vuelve con START, sí');
  { const id = await entra(rest, T[8], 'hola'), h = dueno(`select from_hash from compa_inbound where id = ${id}`); dueno(`insert into compa_canal_consent (phone_hash, channel, business_id, action, via) values ('${h}', 'sms', null, 'stop', 'simulador')`);
    x = await escribe(abo, T[8], 'hola'); ok(!x.out.length, 'el STOP a To’Latino también vale aquí'); }

  console.log('5 · A la vez, y lo que no salió');
  { const a = await entra(abo, T[9], 'uno'), b = await entra(abo, T[9], 'dos'), c = await entra(abo, T[9], 'tres'); await Promise.all([K.procesar(c), K.procesar(b), K.procesar(a)]);
    ok(salio(a).length === 1 && !salio(b).length && !salio(c).length, `tres a la vez: un solo aviso (${[a, b, c].map((i) => salio(i).length)})`); }
  flag('compa.channel.sms', false); x = await escribe(abo, T[10], 'uno'); ok(x.out[0]?.s === 'apagado', 'con el canal apagado no sale'); flag('compa.channel.sms', true);
  x = await escribe(abo, T[10], 'dos'); ok(x.r === 'fija' && x.out[0]?.s === 'simulado', 'y el siguiente escrito lo recibe');
  dueno(`update businesses set status = 'hidden' where id = '${imp.id}'`); x = await escribe(imp, T[11], 'hola'); ok(!x.out.length, 'un negocio oculto no manda nada');

  { const a = await entra(abo, T[11], 'uno'); dueno(`update compa_inbound set estado = 'procesando', attempts = 3 where id = ${a}`); x = await escribe(abo, T[11], 'dos'); ok(!x.out.length, 'con uno a medias, se le espera');
    dueno(`set session_replication_role = replica; update compa_inbound set received_at = received_at - interval '11 minutes' where from_hash = (select from_hash from compa_inbound where id = ${a})`); x = await escribe(abo, T[11], 'tres'); ok(x.r === 'fija' && x.out.length === 1, 'si se quedó atascado, a los 11 minutos ya no'); }
  x = await escribe(imp2, T[11], '¡Ayuda!'); ok(x.r === 'ayuda' && x.out.map((o) => o.k).join() === 'ayuda,aviso', `«ayuda» de primero: cómo funciona, y también el aviso (${x.out.map((o) => o.k)})`);
  x = await escribe(imp2, T[11], 'hola'); ok(!x.out.length, 'y no se repite con el siguiente');

  console.log('6 · El texto');
  for (const [l, t] of [['es', 'Llama al 911 si es una emergencia.'], ['en', 'In crisis, call or text 988.']]) { let e = ''; try { await db.query(`update notif_templates set body = jsonb_set(body, array[$1], to_jsonb($2::text)) where key = 'canal_aviso_fijo'`, [l, t]); } catch (z) { e = String(z.message); }
    ok(/notif_templates_aviso_fijo/.test(e), `la base no lo deja sin uno de los dos números (${l})`); }
  console.log('7 · Un número real de un negocio no se conecta todavía');
  const E0 = cargar('apps/web/lib/entorno.ts'), P0 = cargarApp('apps/web/lib/compa/canales-proveedor.ts', {}), S = { id: ADM }, nuevo = () => String(Date.now()) + String(nn++);
  const conecta = (st, prov, neg) => cargarApp('apps/web/lib/compa/canales.ts', { ...STUBS, ...st }).agregarNumero(S, { canal: 'whatsapp', proveedor: prov, numero: nuevo(), negocio: neg }, 'prueba aviso fijo');
  const PROD = { 'apps/web/lib/entorno.ts': { ...E0, ENTORNO: 'produccion' } }, LLAVES = { 'apps/web/lib/compa/canales-proveedor.ts': { ...P0, hayLlaves: () => true } }, SIN = { 'apps/web/lib/compa/canales-proveedor.ts': { ...P0, hayLlaves: () => false } };
  for (const [st, q] of [[{ ...PROD, ...SIN }, 'en producción'], [LLAVES, 'en el sandbox con las llaves puestas']]) for (const b of [med, rest]) { const r = await conecta(st, 'whatsapp', b.id);
    ok(!r.ok && /Todavía no se conectan números de negocios/.test(r.msg) && dueno(`select count(*) from compa_channel_numbers where business_id = '${b.id}' and provider = 'whatsapp'`) === '0', `${q}, ${b === med ? 'un consultorio' : 'un restaurante'}: no, y dice por qué`); }
  { const a = await conecta({ ...PROD, ...SIN }, 'whatsapp', ''), z = await conecta(SIN, 'whatsapp', rest.id); ok(a.ok && z.ok, `el de To’Latino, sí; y en el sandbox sin llaves se sigue probando (${a.msg} ${z.msg})`); }
  console.log(`\naviso-fijo-canales: ${bien} bien · ${mal} mal`);
  process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
