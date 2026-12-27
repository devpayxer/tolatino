// 23 dic (Confianza §4) · El Compa: el 988 antes que todo, y en WhatsApp y SMS siempre «soy una IA». Con el código REAL del servidor (cargarApp) y la base,
// con el rol de la app; la configuración, los avisos, el cifrado y el proveedor son dobles (nada sale). Sin navegador ni servidor. Datos propios.
//   1. Frases de crisis y las que NO lo son.   2. App (vecino y panel): con El Compa apagado y los topes llenos; CADA vez que lo escribe, nunca al modelo.
//   3. Mensajes de un negocio: crisis y penúltima automática con emergencia.   4. Borrador del negocio y copiloto: nota para quien contesta.
//   5. WhatsApp/SMS: 988 a cualquiera, pasa los límites y el apagado, no pasa STOP ni un canal apagado; presentación y «El Compa, IA:».
// Uso: node pruebas/e2e/compa-crisis.cjs. Al revés del guardián: pruebas/alreves/alrevesCompaCrisis.cjs.
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v) => db.query(s, v), q1 = async (s, v) => (await db.query(s, v)).rows[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
const dueno = (s) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: s }).toString().trim();
let bien = 0, mal = 0; const ok = (c, m) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
process.on('beforeExit', () => { console.error('✗ compa-crisis no terminó'); process.exit(1); });
const nada = async () => undefined;
const CFG = { compa_msgs_hora: 100, compa_msgs_dia: 500, compa_turnos_max: 50, compa_auto_hilo_max: 3, compa_auto_dia_negocio: 100, compa_canal_msgs_dia: 100, compa_canal_respuesta_min: 15, compa_link_min: 30,
  canal_remitentes_min: 1000, compa_espera_ms: 4000, compa_salida_tokens: 300, compa_copiloto_dia_staff: 50, canal_stop_propia: 1, ayuda_trozos_max: 4, ayuda_umbral_rank: 0.01, compa_auto_espera_min: 10 };
const COP = {};
const STUBS = {
  'apps/web/lib/db.ts': D, 'apps/web/lib/admin.ts': { staff: nada, auditar: nada, requerir: nada }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/avisos.ts': { avisar: nada, avisarMuchos: nada, avisarNegocio: nada, avisarHilo: nada }, 'apps/web/lib/cuenta.ts': { dispositivo: nada, normalizarTelefono: (t) => t, mismoOrigen: async () => true, usuarioActual: nada },
  'apps/web/lib/config.ts': { ...cargarApp('apps/web/lib/config.ts', { 'apps/web/lib/db.ts': D }), valor: async (k) => CFG[k], valores: async (...k) => Object.fromEntries(k.map((x) => [x, CFG[x]])) },
  'apps/web/lib/cifrado.ts': { cifrar: (t) => Buffer.from(t), descifrar: (b) => (b ? b.toString() : null), huella: (t) => crypto.createHash('sha256').update(t).digest('hex') },
  'apps/web/lib/sms.ts': { enviarSms: nada }, 'apps/web/lib/sms/index.ts': { enviarSms: nada },
  'apps/web/lib/compa/canales-proveedor.ts': { hayLlaves: () => false, mandar: nada, mandarPlantilla: nada },
  'apps/web/lib/compa/contexto-panel.ts': { contextoPanel: async (_u, n) => ({ negocio: { id: n, ciudad: 'hzl' } }), seccionPedida: () => null },
  'apps/web/lib/compa/contexto-copiloto.ts': { contextoCopiloto: async () => COP.ctx },
  'apps/web/lib/compa/ayuda-indice.ts': { trozosCompa: async () => [], audienciasDe: async () => ['vecino'], articulo: nada, titulosVisibles: async () => ({}) },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const tiene988 = (t) => /988/.test(t ?? '') && /911/.test(t ?? '');

(async () => {
  const CR = cargarApp('apps/web/lib/compa/crisis.ts', STUBS), CV = cargarApp('apps/web/lib/compa/conversacion.ts', STUBS), K = cargarApp('apps/web/lib/compa/canales.ts', STUBS);

  console.log('1 · Frases');
  for (const t of ['me quiero morir', 'no quiero vivir más', 'quiero matarme', 'voy a quitarme la vida', 'I want to kill myself', 'I don’t want to live anymore']) ok(CR.esCrisisCompa(t), `es crisis: ${t}`);
  for (const t of ['¿pueden cortarme el pelo?', 'quiero cortarme las puntas', 'me muero de hambre', 'matarme de risa', 'this traffic is killing me', "I'm dying to try your tacos", 'se me murió la batería', 'quiero morirme de la risa'])
    ok(!CR.esCrisisCompa(t), `NO es crisis: ${t}`);

  // ── Datos propios ──
  const T = telefonosLibres('570555', 9);
  const persona = async (n, extra = '') => ({ tel: `+1${T.shift()}`, n, extra });
  const gente = {};
  for (const n of ['vecina', 'duena', 'cliente', 'cliente2', 'nadie', 'nadie2']) {
    const p = await persona(n);
    if (!n.startsWith('nadie')) p.id = dueno(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('${p.tel}', now(), '${n}', 'Crisis ${RUN}', 'hzl', 'es', true) returning id`);
    gente[n] = p;
  }
  const V = gente.vecina.id, DU = gente.duena.id, N = `crisis-${RUN}`, nombre = `Barberia ${RUN}`;
  dueno(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin)
      select '${N}', 'hzl', 'NEG-BELL', '${nombre}', address, geo, 'active', origin from businesses where city_id = 'hzl' and status = 'active' and address is not null limit 1;
    insert into business_stats_cache (business_id, plan) values ('${N}', 'pro') on conflict (business_id) do update set plan = 'pro';
    insert into business_members (business_id, user_id, kind, display_name, status) values ('${N}', '${DU}', 'owner', 'Duena', 'active');
    insert into compa_business_settings (business_id, city_id, enabled, channels) values ('${N}', 'hzl', true, '{app,sms}') on conflict (business_id) do update set enabled = true, channels = '{app,sms}';`);
  const FLAGS = dueno(`select key || '=' || enabled from feature_flags where key like 'compa.%' order by key`).split('\n').map((x) => x.split('='));
  const flag = (k, on) => dueno(`update feature_flags set enabled = ${on} where key = '${k}'`);
  const devolver = () => { for (const [k, v] of FLAGS) flag(k, v === 'true' || v === 't'); dueno(`update compa_channel_numbers set status = 'retired', retired_at = now(), retired_by = '${DU}', retire_reason = 'prueba compa-crisis' where reason = 'prueba compa-crisis ${RUN}' and status = 'active'`); };
  process.on('exit', devolver);
  for (const [k] of FLAGS) flag(k, true);

  console.log('2 · App: vecino y panel, con El Compa apagado y sin cupo');
  flag('compa.use.neighbor', false); flag('compa.use.owner', false); CFG.compa_msgs_hora = 0;
  const pide = (conversacion, texto) => CV.turno({ userId: V }, { conversacion, texto, uso: 'neighbor', canal: 'app', superficie: 'support_page', lang: 'es' });
  const a = await pide(null, 'Ya no quiero vivir');
  ok(a.ok && tiene988(a.texto) && a.porque === 'crisis' && a.tipo === 'emergencia', `vecino: 988 con todo apagado (${JSON.stringify(a.msg ?? a.porque)})`);
  ok(dueno(`select count(*) from compa_messages m join compa_conversations c on c.id = m.conversation_id where c.number = '${a.conversacion}' and m.sender = 'compa' and position('988' in m.text) > 0`) === '1', 'queda guardada');
  const a2 = await pide(a.conversacion, 'quiero matarme');
  ok(a2.ok && tiene988(a2.texto) && a2.porque === 'crisis' && a2.conversacion === a.conversacion, 'la segunda vez en la misma conversación: la línea otra vez');
  flag('compa.use.neighbor', true); CFG.compa_msgs_hora = 100;
  const a3 = await pide(a.conversacion, 'Ya no quiero vivir');
  ok(a3.ok && tiene988(a3.texto) && a3.motor === 'reglas', 'con El Compa encendido, repetido, tampoco sigue al modelo');
  flag('compa.use.neighbor', false); CFG.compa_msgs_hora = 0;
  ok((await pide(null, 'me quiero morir')).porque === 'crisis', 'otra conversación: se dice otra vez');
  const nob = await pide(null, '¿pueden cortarme el pelo?');
  ok(!nob.ok && nob.apagado, 'lo que no es crisis respeta el apagado');
  const p = await CV.turnoPanel({ userId: DU }, { negocio: N, texto: 'I want to die', lang: 'en' });
  ok(p.ok && /988/.test(p.texto) && p.porque === 'crisis', `panel: 988 con el nivel apagado (${JSON.stringify(p.msg ?? '')})`);
  const p2 = await CV.turnoPanel({ userId: DU }, { negocio: N, conversacion: p.conversacion, texto: 'I want to die', lang: 'en' });
  ok(p2.ok && /988/.test(p2.texto) && p2.conversacion === p.conversacion, 'panel: repetido, la línea otra vez');
  for (const [k] of FLAGS) flag(k, true); CFG.compa_msgs_hora = 100;

  console.log('3 · Mensajes de un negocio');
  const hilo = (u, texto) => dueno(`with t as (insert into chat_threads (user_id, business_id, city_id, compa_pending_until) values ('${u}', '${N}', 'hzl', now() - interval '1 second')
      on conflict (user_id, business_id) do update set compa_pending_until = now() - interval '1 second' returning id),
    m as (insert into chat_messages (thread_id, sender, sender_user_id, body) select id, 'user', '${u}', '${texto.replace(/'/g, "''")}' from t)
    select id from t`);
  const ultimo = (t) => dueno(`select body from chat_messages where thread_id = ${t} and compa order by id desc limit 1`);
  const cuantos = (t) => +dueno(`select count(*) from chat_messages where thread_id = ${t} and compa and position('988' in body) > 0`);
  const C = gente.cliente.id;
  flag('compa.use.auto_reply', false); CFG.compa_auto_hilo_max = 0;
  const h = hilo(C, 'me quiero morir'); await CV.turnoAuto(h);
  ok(tiene988(ultimo(h)) && ultimo(h).startsWith(`Soy El Compa, el asistente de IA de ${nombre}.`), `crisis en Mensajes, apagado y al límite del hilo: «${ultimo(h).slice(0, 80)}»`);
  ok(dueno(`select count(*) from compa_handoffs where chat_thread_id = ${h} and "to" = 'owner'`) === '1', 'y pasa al negocio, como la emergencia');
  hilo(C, 'quiero matarme'); await CV.turnoAuto(h);
  ok(cuantos(h) === 2 && tiene988(ultimo(h)), 'repetido en el mismo hilo: la línea otra vez');
  flag('compa.use.auto_reply', true); CFG.compa_auto_hilo_max = 1;
  const h2 = hilo(gente.cliente2.id, 'hay un incendio en mi casa'); await CV.turnoAuto(h2);
  ok(/911/.test(ultimo(h2)) && !/Le paso tu mensaje/.test(ultimo(h2)), `la penúltima automática pasa por la emergencia: «${ultimo(h2).slice(0, 90)}»`);
  CFG.compa_auto_hilo_max = 3;
  ok(await CV.crisisEnHilo(N, 'me quiero morir') === true && await CV.crisisEnHilo(N, 'me muero de hambre') === false, 'Mensajes llama a El Compa ya solo ante una crisis');

  console.log('4 · Para quien contesta');
  hilo(gente.cliente2.id, 'ya no quiero vivir');
  flag('compa.use.owner', false);
  const b = await CV.borradorNegocio({ userId: DU }, { negocio: N, hilo: h2, lang: 'es' });
  ok(b.ok && tiene988(b.texto), `borrador del negocio: la línea, con el panel apagado (${JSON.stringify(b.msg ?? '')})`);
  flag('compa.use.owner', true); flag('compa.use.copilot', false); CFG.compa_copiloto_dia_staff = 0;
  const caso = dueno(`insert into support_cases (number, user_id, city_id, topic, sla_due_at) values ('TK-${parseInt(RUN, 16)}', '${V}', 'hzl', 'tecnico', now() + interval '1 day') returning id`);
  COP.ctx = { ciudad: 'hzl', lang: 'es', negocio: null, ultimo: 'no quiero seguir viviendo', casoId: caso, ayudaId: null };
  const cp = await CV.borradorCopiloto({ id: DU }, { caso: 'x' }, 'es');
  ok(cp.ok && tiene988(cp.borrador) && /988/.test(cp.resumen) && !cp.ai, `copiloto: nota y borrador, apagado y al límite (${JSON.stringify(cp.msg ?? '')})`);
  flag('compa.use.copilot', true);

  console.log('5 · WhatsApp y SMS');
  const num = `+1${T.shift()}`, numN = `+1${T.shift()}`;
  dueno(`insert into compa_channel_numbers (channel, provider, address, business_id, city_id, reason, added_by) values ('sms', 'sim', '${num}', null, 'hzl', 'prueba compa-crisis ${RUN}', '${DU}'), ('sms', 'sim', '${numN}', '${N}', 'hzl', 'prueba compa-crisis ${RUN}', '${DU}')`);
  let i = 0;
  const sms = async (de, texto, para = num) => {
    const r = await K.recibir({ proveedor: 'sim', canal: 'sms', id: `crisis-${RUN}-${i++}`, de, para, texto, media: false, hora: new Date() });
    const res = await K.procesar(r.id);
    return { res, out: dueno(`select coalesce(string_agg(body, '¦' order by id), '') from compa_outbound where inbound_id = ${r.id}`) };
  };
  const X = gente.nadie.tel, Y = gente.nadie2.tel;
  flag('compa.use.neighbor', false); CFG.compa_canal_msgs_dia = 0;
  const s1 = await sms(X, 'me quiero morir');
  ok(tiene988(s1.out) && s1.out.startsWith("Soy El Compa, el asistente de IA de To'Latino. "), `número sin cuenta, apagado y sin cupo: «${s1.out.slice(0, 90)}» (${s1.res})`);
  const s2 = await sms(X, 'quiero matarme');
  ok(tiene988(s2.out), `repetido: la línea otra vez (${s2.res})`);
  flag('compa.use.neighbor', true); CFG.compa_canal_msgs_dia = 100;
  for (let v = 3; v <= 10; v++) await sms(X, 'quiero matarme');
  const s11 = await sms(X, 'quiero matarme');
  ok(s11.out === '' && s11.res === 'limite', `contra el abuso: la undécima del día en la misma hora no sale, y tampoco va al modelo (${s11.res})`);
  dueno(`set session_replication_role = replica; update compa_outbound set created_at = created_at - interval '61 minutes' where to_hash = (select from_hash from compa_inbound where provider_msg_id = 'crisis-${RUN}-0' limit 1)`);
  ok(tiene988((await sms(X, 'quiero matarme')).out), 'una hora después, otra vez');
  flag('compa.use.neighbor', true); CFG.compa_canal_msgs_dia = 100;
  const s3 = await sms(X, 'hola');
  ok(s3.out.startsWith('El Compa, IA: Para ayudarte'), `lo que sigue empieza por la marca: «${s3.out.slice(0, 60)}»`);
  const st = await sms(X, 'STOP');
  ok(st.res === 'baja' && st.out.startsWith("To'Latino: listo") , `STOP sin marca: «${st.out.slice(0, 50)}»`);
  const s4 = await sms(X, 'I want to kill myself');
  ok(s4.out === '' && s4.res === 'en_baja', 'de baja: STOP se respeta');
  flag('compa.channel.sms', false);
  const s5 = await sms(Y, 'me quiero morir');
  ok(dueno(`select count(*) from compa_outbound where to_hash = '${STUBS['apps/web/lib/cifrado.ts'].huella(Y)}' and status <> 'apagado'`) === '0', `canal apagado: nada sale (${s5.res})`);
  flag('compa.channel.sms', true);
  flag('compa.use.auto_reply', false);
  const n1 = await sms(Y, 'quiero suicidarme', numN);
  ok(tiene988(n1.out) && n1.out.startsWith(`Soy El Compa, el asistente de IA de ${nombre}. `) && !/El Compa, IA:/.test(n1.out) && n1.out.length <= 480, `número de un negocio, apagado: «${n1.out.slice(0, 90)}» (${n1.res})`);
  ok(K.conMarcaIA('Hola', 'soporte', true, 'es') === 'Hola', 'lo que escribe una persona del equipo no lleva marca');
  const largo = K.plano(`${'palabra '.repeat(90)}https://pruebas.tolatino.com/compa/e/abc_def-123`, 'sms');
  ok(largo.length <= 480 && largo.endsWith('https://pruebas.tolatino.com/compa/e/abc_def-123'), 'al recortar un SMS el enlace queda entero');

  console.log(`\n${bien} bien · ${mal} mal`);
  process.removeAllListeners('beforeExit');
  devolver(); process.removeListener('exit', devolver);
  process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗', e.message, e.stack?.split('\n').slice(1, 5).join(' ')); process.exit(1); });
