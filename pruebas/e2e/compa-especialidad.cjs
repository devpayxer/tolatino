// Seguridad · S-36 · El Compa por especialidad (1261), con el código REAL del servidor (cargarApp), el rol de la app, la base de verdad y transacciones de verdad. Solo la 11 usa el navegador (la app servida). El modelo es
// el simulador con un espía delante: guarda, entera, cada petición que le llega. Un dealer Pro (lo suyo: vender carros) que además tramita algo delicado, su especialidad secundaria.
//   1. Lo delicado es la principal: nada de ese negocio.   2. Es una secundaria: lo que nace de ese servicio, no; lo de otro servicio, sí; sin saber de cuál (tampoco sin especialidad), no.
//   3. Pasa a tratar de lo delicado: se apaga ahí y no se vuelve a encender; antes de llamar al modelo y antes de contestar se vuelve a mirar.   4. Dos cosas a la vez.
//   5. Cambia la principal.   6. WhatsApp y SMS.   7. El panel.   8. Lo que ya existía.   9. Los archivos y el Super Admin, por el servicio.   10. La cuenta que se borra.   11. En la pantalla.
// Uso: node pruebas/e2e/compa-especialidad.cjs. Al revés: alrevesDelicadoReservado y alrevesCompaFueraDeSalud.
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const { execFileSync } = require('child_process');
const crypto = require('crypto'), path = require('path'), fs = require('fs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = async (s, v) => (await db.query(s, v)).rows, q1 = async (s, v) => (await q(s, v))[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
const dueno = (s) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: s, maxBuffer: 1 << 26 }).toString().trim();
let bien = 0, mal = 0; const ok = (c, m, d) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}${c || d === undefined ? '' : ` → ${JSON.stringify(d).slice(0, 400)}`}`); };
process.on('beforeExit', () => { console.error('✗ compa-especialidad no terminó'); process.exit(1); });
const FL = dueno(`select key from feature_flags where key like 'compa.%' and not enabled`).split('\n').filter(Boolean);
process.on('exit', () => { try { dueno(`update compa_business_settings set enabled = false where business_id like 'cpe-${RUN}-%'; update businesses set status = 'hidden' where id like 'cpe-${RUN}-%'`); } catch { /* la base ya no está */ }
  if (FL.length) try { dueno(`update feature_flags set enabled = false where key in (${FL.map((k) => `'${k}'`).join(',')})`); } catch { /* la base ya no está */ } });
const espia = { L: [], al: null }, gancho = { antesDelModelo: null };
const M = cargarApp('apps/web/lib/compa/modelo.ts', {}), SIM = cargarApp('apps/web/lib/compa/modelo-simulador.ts', {}).simulador;
const nada = async () => undefined;
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : nada) }), 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
  'apps/web/lib/traductor.ts': { detectarIdioma: async () => null, idiomaTexto: (a, b) => (b === 'en' ? 'en' : 'es') },
  'apps/web/lib/compa/modelo.ts': { ...M, modelo: async () => ({ ...SIM, responder: async (e) => { espia.L.push(JSON.stringify(e)); if (espia.al) await espia.al(); return SIM.responder(e); } }) } };
const lee9 = (h) => dueno(`select hilo_compa_lee(id, business_id) from chat_threads where id = ${h}`) === 't';
const DEL = 'NEG-DEALER-06', NOR = 'NEG-DEALER-01', NOR2 = 'NEG-DEALER-02';

(async () => {
  STUBS['../../../../scripts/ayuda/forma.mjs'] = await import(path.join(ENT.RAIZ, 'scripts/ayuda/forma.mjs'));
  const T0 = cargarApp('apps/web/lib/compa/tope.ts', STUBS);
  STUBS['apps/web/lib/compa/tope.ts'] = { ...T0, gastar: async (x) => { const r = await T0.gastar(x); if (gancho.antesDelModelo) await gancho.antesDelModelo(); return r; } };
  const app = {}, L = (n) => (app[n] ??= cargarApp(`apps/web/lib/${n}.ts`, STUBS));
  const C = L('compa/conversacion'), R = L('compa/respuesta-auto'), I = L('compa/interruptores');
  const MS = cargarApp('apps/web/lib/mensajes.ts', { ...STUBS, 'apps/web/lib/compa/respuesta-auto.ts': R, 'apps/web/lib/compa/interruptores.ts': I });
  if (FL.length) dueno(`update feature_flags set enabled = true where key like 'compa.%'`);
  ok(dueno(`select string_agg(id || compa_lee, ',' order by id) from subcategories where id in ('${DEL}', '${NOR}', '${NOR2}')`) === `${NOR}true,${NOR2}true,${DEL}false`, 'las especialidades de la prueba son las que se espera');
  const TEL = telefonosLibres('570556', 90); let np = 0;
  const persona = async (n = 'Cliente') => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, $3, 'hzl', 'es', true) returning id::text`, [`+1${TEL[np++]}`, n, RUN])).id;
  const OW = await persona('Duena');
  const negocio = async (n, subs, cat = 'NEG-DEALER') => { const id = `cpe-${RUN}-${n}`;
    await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin, subcategory_ids, owner_user_id) select $1, 'hzl', $3, $2, address, geo, 'active', origin, $4::text[], $5::uuid from businesses where city_id = 'hzl' and status = 'active' and address is not null limit 1`, [id, `Cpe ${n} ${RUN}`, cat, subs, OW]);
    dueno(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ('${id}', '${OW}', 'owner', 'Dueña', 'active', '{all}');
      insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do update set plan = 'pro';
      insert into compa_business_settings (business_id, city_id, enabled, "when", channels) values ('${id}', 'hzl', true, 'always', '{app,whatsapp,sms}');`);
    const it = async (sub) => (await q1(`insert into items (business_id, module, name, price_cents, duration_min, svc_kind, sell, subcategory_id) values ($1, 'svc', '{"es":"Servicio","en":"Service"}', 5000, 30, 'fijo', true, $2) returning id::text`, [id, sub])).id;
    return { id, del: await it(DEL), nor: await it(NOR), sin: await it(null) }; };
  // Una operación como la escribe la app: la fila y, después, sus líneas, en una transacción.
  const opEn = async (c, u, b, item, x = {}) => { const o = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, customer_note, details, total_cents, pay_mode, client_key, is_test)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2::uuid, 'confirmed', $3, $4::jsonb, 777700, 'none', gen_random_uuid(), true) returning id::text, number`, [b, u, x.nota ?? null, JSON.stringify({ svcId: item, svc: { es: x.svc ?? 'Servicio', en: 'Service' } })])).rows[0];
    await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, $2::bigint, '{"es":"Servicio","en":"Service"}', 1, 5000, 5000)`, [o.id, item]); return o; };
  const op = (u, b, item, x) => D.tx((c) => opEn(c, u, b, item, x));
  const hilo = (u, b) => { const r = dueno(`select id || '|' || (compa_reservado_at is not null) || '|' || (compa_origen_at is not null) || '|' || (compa_pending_until is not null) from chat_threads where user_id = '${u}' and business_id = '${b}'`).split('|'); return { id: r[0] || null, res: r[1] === 'true', ori: r[2] === 'true', cola: r[3] === 'true' }; };
  const deCompa = (h) => Number(dueno(`select count(*) from chat_messages where thread_id = ${h} and compa`)), guardado = (h) => Number(dueno(`select count(*) from compa_messages m join compa_conversations c on c.id = m.conversation_id where c.chat_thread_id = ${h}`));
  const pide = async (f) => { const a = espia.L.length, r = await f(); return { r, L: espia.L.slice(a) }; };
  const turno = (h) => { dueno(`update chat_threads set compa_pending_until = now() - interval '1 second' where id = ${h}`); return pide(() => C.turnoAuto(h)); };
  const borra = (b, h) => pide(() => C.borradorNegocio({ userId: OW }, { negocio: b, hilo: h, lang: 'es' }));
  const calla = async (que, u, b, sec) => {
    const h = hilo(u, b.id), t = await turno(h.id), d = await borra(b.id, h.id), v = await MS.conversacionNegocio(b.id, h.id), l = (await MS.hilosNegocio(b.id)).hilos.find((x) => x.id === h.id);
    ok(!t.L.length && !d.L.length && deCompa(h.id) === 0 && guardado(h.id) === 0 && !d.r.ok, `${que}: ni contesta, ni redacta, ni guarda nada, y nada llega al modelo`, { t: t.r, d: d.r, n: t.L.length + d.L.length });
    ok(!espia.L.some((x) => x.includes(sec)), `${que}: su texto no está en ninguna petición`);
    ok(v.sinCompa && l.sinCompa && !(await R.sugerirDisponible(b.id, h.id)) && (await R.lineaEmergencia(b.id, h.id)), `${que}: el panel lo dice, no ofrece el borrador, y el chat del cliente lleva el 911 y el 988`);
  };

  console.log('1 · Lo delicado es la principal');
  const A = await negocio('prin', [DEL, NOR]), a1 = await persona(), oa = await op(a1, A.id, A.nor);
  ok((await I.frenoMensajes(A.id, false, 'ajustes')) === 'reservado', 'no se puede encender');
  let e = await MS.enviarCliente(a1, A.id, 'zzprin abren hoy', oa.number); ok(e.ok && !e.compa, 'el mensaje llega y El Compa no lo toma', e);
  await calla('la principal', a1, A, 'zzprin');

  console.log('2 · Es una secundaria: lo decide el servicio');
  const B = await negocio('sec', [NOR, NOR2, DEL]);
  ok((await I.frenoMensajes(B.id, false, 'ajustes')) === null && (await R.guardarAuto(OW, B.id, { enabled: true })).ok, 'se puede encender');
  const b1 = await persona(), o1 = await op(b1, B.id, B.nor);
  e = await MS.enviarCliente(b1, B.id, 'zzcarro ¿a qué hora abren mañana?', o1.number); ok(e.ok && e.compa === true, 'desde un servicio que no es delicado: lo toma', e);
  let h = hilo(b1, B.id), x = await turno(h.id); ok(!h.res && h.ori && x.L.length === 1 && x.L[0].includes('zzcarro') && deCompa(h.id) === 1, 'y contesta', { h, r: x.r, n: x.L.length });
  x = await borra(B.id, h.id); ok(x.r.ok && x.L.length === 1 && (await R.sugerirDisponible(B.id, h.id)), 'y redacta el borrador', x.r);
  ok((await R.lineaEmergencia(B.id, h.id)) === true, 'la línea del 911 y el 988 sigue saliendo');
  { const v = await MS.conversacionNegocio(B.id, h.id); ok(!v.sinCompa, 'el panel no dice que calle'); }
  const b2 = await persona(), o2 = await op(b2, B.id, B.del);
  e = await MS.enviarCliente(b2, B.id, 'zzitin mi caso', o2.number); ok(e.ok && !e.compa && hilo(b2, B.id).res, 'desde lo delicado: no lo toma, y queda anotado', e); await calla('lo delicado', b2, B, 'zzitin');
  const b3 = await persona(); e = await MS.enviarCliente(b3, B.id, 'zzgeneral una pregunta'); ok(e.ok && !e.compa && !hilo(b3, B.id).res && !hilo(b3, B.id).ori, 'sin saber de qué servicio: no lo toma', e); await calla('una consulta general', b3, B, 'zzgeneral');
  const b4 = await persona(), o4 = await op(b4, B.id, B.sin); e = await MS.enviarCliente(b4, B.id, 'zznula pregunta', o4.number); ok(!e.compa && hilo(b4, B.id).res, 'un servicio sin especialidad: reservado', e); await calla('sin especialidad', b4, B, 'zznula');
  const b5 = await persona(); e = await MS.enviarCliente(b5, B.id, 'zzsrvdel hola', null, null, B.del); ok(!e.compa && hilo(b5, B.id).res, 'desde la ficha de lo delicado, sin operación: reservado', e); await calla('desde su ficha', b5, B, 'zzsrvdel');
  const b6 = await persona(); e = await MS.enviarCliente(b6, B.id, 'zzsrvnor hola, ¿abren mañana?', null, null, B.nor); ok(e.compa === true && hilo(b6, B.id).ori, 'desde la ficha de otro servicio: sí', e);
  await MS.conversacionCliente(b6, B.id, null, B.del); ok(hilo(b6, B.id).res, 'y si después abre el chat desde lo delicado, se apaga aunque no escriba');
  const b7 = await persona(); e = await MS.enviarCliente(b7, B.id, 'zzajeno hola', o1.number, null, A.nor); ok(!e.compa && !hilo(b7, B.id).ori, 'la operación de otra persona o el servicio de otro negocio no cuentan', e);
  // Lo que se escribió antes de saberse de qué servicio nace no se le manda.
  e = await MS.enviarCliente(b3, B.id, 'zzdespues ¿a qué hora abren?', (await op(b3, B.id, B.nor)).number); x = await turno(hilo(b3, B.id).id);
  ok(e.compa === true && x.L.length === 1 && x.L[0].includes('zzdespues') && !x.L[0].includes('zzgeneral'), 'la consulta general que pasa a otro servicio: lee desde ahí, no lo de antes', { e, n: x.L.length });
  { const NB = cargarApp('apps/web/lib/compa/interruptores.ts', { ...STUBS, 'apps/web/lib/db.ts': { ...D, db: () => ({ query: async () => { throw new Error('la base no contesta'); } }) } }); ok((await NB.frenoMensajes(B.id, true, h.id)) === 'reservado' && (await I.frenoMensajes(B.id, false, '999999999')) === 'chat' && (await I.frenoMensajes(B.id, false, 'x')) === 'chat' && (await I.frenoMensajes(A.id, false, h.id)) === 'reservado', 'si la base falla, o el hilo no existe o no es suyo: no entra'); }

  console.log('3 · A mitad de conversación');
  await op(b1, B.id, B.del); h = hilo(b1, B.id); ok(h.res, 'nace una operación delicada: se apaga ahí');
  e = await MS.enviarCliente(b1, B.id, 'zzvuelve el carro', (await op(b1, B.id, B.nor)).number); ok(!e.compa && hilo(b1, B.id).res, 'vuelve al otro servicio: sigue callado', e);
  x = await turno(h.id); ok(!x.L.length && deCompa(h.id) === 1 && !(await borra(B.id, h.id)).r.ok && !espia.L.some((z) => z.includes('zzvuelve')), 'y ni contesta ni redacta', x.r);
  await q(`select 1`); dueno(`update chat_threads set compa_reservado_at = null where id = ${h.id}`); ok(hilo(b1, B.id).res, 'la marca no se quita ni a mano');
  const listo = async (t) => { const u = await persona(), o = await op(u, B.id, B.nor); await MS.enviarCliente(u, B.id, t, o.number); return { u, h: hilo(u, B.id).id }; };
  let y = await listo('zzturno1 ¿a qué hora abren?'); const g0 = Number(dueno(`select count(*) from compa_usage where result = 'off'`));
  gancho.antesDelModelo = async () => { gancho.antesDelModelo = null; await op(y.u, B.id, B.del); };
  x = await turno(y.h); ok(!x.L.length && deCompa(y.h) === 0 && /^como_antes/.test(x.r.que) && !hilo(y.u, B.id).cola, 'se marca con el turno en marcha, antes de llamar: no se llama', { r: x.r, n: x.L.length });
  ok(Number(dueno(`select count(*) from compa_usage where result = 'off'`)) === g0 + 1, 'y el gasto apartado se suelta');
  y = await listo('zzturno2 ¿a qué hora abren?'); espia.al = async () => { espia.al = null; await op(y.u, B.id, B.del); };
  x = await turno(y.h); ok(x.L.length === 1 && deCompa(y.h) === 0 && /^como_antes/.test(x.r.que) && Number(dueno(`select count(*) from compa_messages m join compa_conversations c on c.id = m.conversation_id where c.chat_thread_id = ${y.h} and m.sender = 'compa'`)) === 0, 'se marca mientras el modelo escribe: la respuesta ni sale ni se guarda', { r: x.r, n: deCompa(y.h) });
  y = await listo('zzborr1 ¿a qué hora abren?'); gancho.antesDelModelo = async () => { gancho.antesDelModelo = null; await op(y.u, B.id, B.del); };
  x = await borra(B.id, y.h); ok(!x.L.length && !x.r.ok && x.r.msg.es === I.TXT_FRENO.chat.es, 'el borrador, igual: antes de llamar', x);
  y = await listo('zzborr2 ¿a qué hora abren?'); espia.al = async () => { espia.al = null; await op(y.u, B.id, B.del); };
  x = await borra(B.id, y.h); ok(x.L.length === 1 && !x.r.ok && !x.r.texto && Number(dueno(`select count(*) from compa_messages m join compa_conversations c on c.id = m.conversation_id where c.chat_thread_id = ${y.h} and m.draft`)) === 0, 'y mientras escribe: ni se guarda ni se entrega', x.r);
  y = await listo('me quiero quitar la vida'); await op(y.u, B.id, B.del); x = await turno(y.h); ok(!x.L.length && deCompa(y.h) === 0 && (await R.lineaEmergencia(B.id, y.h)), 'una crisis en un chat apagado: El Compa no escribe; la línea fija del 911 y el 988 está');

  console.log('3b · Por qué puerta entra, y hasta cuándo vale de dónde nace');
  { const sirve = async (h, t) => { const z = await turno(h); return z.L.length === 1 && z.L[0].includes(t); }, dias = (n, s) => dueno(`update operations set ${s} where number = '${n}'`);
    const u = await persona(), o = await op(u, B.id, B.nor); await MS.enviarCliente(u, B.id, 'zzpuerta1 ¿abren mañana?', o.number); const h = hilo(u, B.id).id; ok(await sirve(h, 'zzpuerta1'), 'desde su cita: lee');
    await MS.conversacionCliente(u, B.id, null, null, true); let e = await MS.enviarCliente(u, B.id, 'zzpuerta2 ¿y el sábado?', null, null, null, true); ok(e.compa === true && (await sirve(h, 'zzpuerta2')), 'sigue desde su lista de mensajes: igual');
    await MS.conversacionCliente(u, B.id); ok(!hilo(u, B.id).ori && !hilo(u, B.id).res, 'abre por «Escribir», sin decir de qué: se borra de dónde nacía, al abrir');
    e = await MS.enviarCliente(u, B.id, 'zzpuerta3 lo del itin', null, null, null, true); ok(e.ok && !e.compa && !(await turno(h)).L.length, 'y El Compa no lo lee, aunque su cita siga abierta', e);
    await MS.enviarCliente(u, B.id, 'zzpuerta4 ¿a qué hora es?', o.number); { const z = await turno(h); ok(z.L.length === 1 && z.L[0].includes('zzpuerta4') && !/zzpuerta[123]/.test(z.L[0]), 'vuelve desde su cita: lee desde ahí, no lo de en medio', z.r); }
    e = await MS.enviarCliente(u, B.id, 'zzpuerta5 suelto'); ok(!e.compa && !hilo(u, B.id).ori, 'enviar sin decir la puerta es «Escribir»');
    const caso = async (que, s, si) => { const v = await persona(), c = await op(v, B.id, B.nor); await MS.enviarCliente(v, B.id, 'zzvence ¿abren?', c.number); const k = hilo(v, B.id).id; dias(c.number, s); const r = await MS.enviarCliente(v, B.id, 'zzvence2 ¿abren?', null, null, null, true); const z = await turno(k); ok(!!r.compa === si && (z.L.length === 1) === si, `${que}: ${si ? 'lee' : 'como sin origen'}`, { r, z: z.r }); };
    await caso('la cita se hizo hace 6 días', `status = 'done', done_at = now() - interval '6 days'`, true); await caso('la cita se hizo hace 8 días', `status = 'done', done_at = now() - interval '8 days'`, false);
    await caso('se canceló hace 8 días', `status = 'cancelled', cancelled_at = now() - interval '8 days'`, false); await caso('sigue abierta pero su fecha pasó hace 8 días', `scheduled_at = now() - interval '8 days'`, false); await caso('no se sabe cuándo se cerró', `status = 'done', done_at = null`, false);
    const w = await persona(); await MS.enviarCliente(w, B.id, 'zzficha ¿abren?', null, null, B.nor); dueno(`update chat_threads set compa_origen_srv_at = now() - interval '8 days' where user_id = '${w}'`); ok(!(await MS.enviarCliente(w, B.id, 'zzficha2 ¿abren?', null, null, null, true)).compa, 'desde una ficha, 8 días después: como sin origen'); }

  console.log('4 · Dos cosas a la vez');
  const suelto = async (f) => { const c = new Client({ connectionString: ENT.DBURL }); await c.connect(); try { return await f(c); } finally { await c.end(); } };
  const pasado = (p, ms) => Promise.race([p.then(() => true), new Promise((r) => setTimeout(() => r(false), ms))]);
  const lee = (h) => dueno(`select hilo_compa_lee(id, business_id) from chat_threads where id = ${h}`) === 't';
  await suelto(async (c) => { // La operación delicada está cerrando cuando la persona escribe por primera vez.
    const u = await persona(); await c.query('begin'); await opEn(c, u, B.id, B.del); await c.query('set constraints all immediate');
    const p = MS.enviarCliente(u, B.id, 'zzcarrera1', null, null, B.nor), antes = await pasado(p, 3000); await c.query('commit'); await p; const h = hilo(u, B.id).id, z = await turno(h);
    ok(antes && !lee(h) && !z.L.length && deCompa(h) === 0, 'la conversación nace mientras se cierra la operación: nadie espera y El Compa no la lee', { antes, z: z.r }); });
  await suelto(async (c) => { // Al revés: la conversación está naciendo cuando se cierra la operación.
    const u = await persona(), o = await op(u, B.id, B.nor); await c.query('begin'); await c.query(`insert into chat_threads (business_id, user_id, city_id, operation_id) values ($1, $2::uuid, 'hzl', $3::bigint)`, [B.id, u, o.id]);
    const p = op(u, B.id, B.del), antes = await pasado(p, 3000); await c.query('commit'); await p; ok(antes && !lee(hilo(u, B.id).id), 'la operación se cierra mientras la conversación nace: no la espera, y no se lee', { antes }); });
  await suelto(async (c) => { // Alguien tiene la conversación tomada: la operación no espera; la marca la pone el siguiente mensaje.
    const z = await listo('zzcandado ¿abren?'); await c.query('begin'); await c.query('select 1 from chat_threads where id = $1::bigint for update', [z.h]);
    const p = op(z.u, B.id, B.del), antes = await pasado(p, 3000); await c.query('commit'); await p; const l = lee(z.h); await MS.enviarCliente(z.u, B.id, 'zzcandado sigo', null, null, null, true);
    ok(antes && !l && hilo(z.u, B.id).res, 'con la conversación tomada, la cita entra sin esperar; no se lee, y el siguiente mensaje la deja marcada', { antes, l }); });
  await suelto(async (c) => { // La cita tomada pide la conversación al cerrar; el mensaje tomó la conversación y pide la cita.
    const u = await persona(), o = await op(u, B.id, B.nor), o0 = await op(u, B.id, B.nor); await MS.enviarCliente(u, B.id, 'zzcruce hola', o0.number); await c.query('begin'); await c.query('select 1 from operations where id = $1::bigint for update', [o.id]);
    const p = MS.enviarCliente(u, B.id, 'zzcruce ¿abren?', o.number).then(() => 'bien', (z) => String(z)), libre = await pasado(p, 700);
    const f = await (async () => { await c.query(`update operations set details = details || jsonb_build_object('svcId', $2::text) where id = $1::bigint`, [o.id, B.del]); await c.query('commit'); return 'bien'; })().catch(async (z) => { await c.query('rollback'); return String(z); });
    ok(!libre && f === 'bien' && (await p) === 'bien' && !lee(hilo(u, B.id).id), 'la cita que cambia y el mensaje sobre ella, cruzados: los dos entran, sin trabarse', { libre, f, p: await p }); });
  { const us = await Promise.all(Array.from({ length: 8 }, () => persona()));
    const r = await Promise.allSettled(us.flatMap((u) => [op(u, B.id, B.del), op(u, B.id, B.nor), op(u, B.id, B.del), MS.enviarCliente(u, B.id, 'zzazar hola', null, null, B.nor)]));
    ok(r.every((z) => z.status === 'fulfilled') && us.every((u) => !lee(hilo(u, B.id).id)), 'ocho personas con tres operaciones y su primer mensaje a la vez: ninguna se lee y nada se traba', r.filter((z) => z.status !== 'fulfilled').map((z) => String(z.reason)));
    for (const u of us) await turno(hilo(u, B.id).id); ok(!espia.L.some((z) => z.includes('zzazar')), 'y nada de eso llega al modelo'); }

  console.log('5 · Cambia la principal');
  y = await listo('zzantes ¿a qué hora abren?'); await q(`update businesses set subcategory_ids = $2 where id = $1`, [B.id, [DEL, NOR, NOR2]]);
  x = await turno(y.h); ok(!x.L.length && deCompa(y.h) === 0 && (await I.frenoMensajes(B.id, false, y.h)) === 'reservado', 'lo delicado pasa a ser la principal: nada, tampoco lo que ya esperaba', x.r);
  await MS.enviarCliente(y.u, B.id, 'zzmientras una duda', null, null, null, true); await q(`update businesses set subcategory_ids = $2 where id = $1`, [B.id, [NOR, NOR2, DEL]]);
  await MS.enviarCliente(y.u, B.id, 'zzluego ¿abren mañana?', null, null, null, true); x = await turno(y.h); ok(x.L.length === 1 && x.L[0].includes('zzluego') && !/zzmientras|zzantes/.test(x.L[0]), 'vuelve a ser secundaria: lee desde ahora, no lo escrito mientras tanto', { n: x.L.length, r: x.r });
  await q(`update businesses set subcategory_ids = $2 where id = $1`, [B.id, [NOR, NOR2]]);
  ok((await I.frenoMensajes(B.id, false, h.id)) === 'chat' && (await R.lineaEmergencia(B.id, h.id)) && !(await R.lineaEmergencia(B.id)), 'deja lo delicado: el chat marcado sigue apagado y con su línea fija'); await q(`update businesses set subcategory_ids = $2 where id = $1`, [B.id, [NOR, NOR2, DEL]]);

  console.log('6 · WhatsApp y SMS');
  for (const canal of ['whatsapp', 'sms']) { x = await pide(() => C.respuestaAutoCanal({ negocio: { id: B.id, nombre: 'X', ciudad: 'hzl' }, canal, contacto: { hash: crypto.createHash('sha256').update(RUN + canal).digest('hex'), enc: 'eA==' }, texto: 'zzcanal hola', lang: 'es', numero: '+15705550100' }));
    ok(x.r === null && !x.L.length && (await I.disponible({ uso: 'auto_reply', canal, ciudad: 'hzl', negocio: B.id })).ok === false && (await I.frenoMensajes(B.id)) === 'reservado', `por ${canal}, con una especialidad delicada: callado (sale el aviso fijo)`); }

  console.log('7 · El panel');
  { const p = await R.ajustesAuto(B.id, ['all']), m = await R.estadoAutoMensajes(B.id), pa = await R.ajustesAuto(A.id, ['all']);
    ok(p.on && p.caso === null && p.unos && m.on && m.unos && pa.caso === 'reservado' && !pa.unos && !pa.on, 'sabe que contesta en unos chats y no en otros', { p: { on: p.on, caso: p.caso, unos: p.unos }, m });
    x = await pide(() => C.probarAuto({ userId: OW }, { negocio: B.id, texto: '¿A qué hora abren?', lang: 'es' })); ok(x.r.ok, '«Pruébalo como cliente» funciona', x.r); }
  { const N = await negocio('otro', [NOR]), u = await persona(); await MS.enviarCliente(u, N.id, 'zzotro ¿a qué hora abren?'); x = await turno(hilo(u, N.id).id); ok(x.L.length === 1 && !(await R.ajustesAuto(N.id, ['all'])).unos && !(await R.lineaEmergencia(N.id, hilo(u, N.id).id)), 'un negocio sin nada delicado: como siempre', x.r);
    await op(u, N.id, N.sin); ok(!hilo(u, N.id).res, 'y ahí un servicio sin especialidad no apaga nada'); await op(u, N.id, N.del); ok(hilo(u, N.id).res, 'pero uno delicado, sí'); }

  console.log('8 · Lo que ya existía');
  { const u = await persona(), v = await persona(), s = await persona(), viejo = (p, it) => dueno(`begin; set local session_replication_role = replica; insert into chat_threads (business_id, user_id, city_id) values ('${B.id}', '${p}', 'hzl');
      with o as (insert into operations (number, kind, city_id, business_id, user_id, status, details, pay_mode, client_key, is_test) values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', '${B.id}', '${p}', 'done', '{}', 'none', gen_random_uuid(), true) returning id) insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents) select id, ${it}, '{"es":"x"}', 1, 1, 1 from o; commit;`);
    viejo(u, B.del); viejo(v, B.nor); viejo(s, B.sin); ok(!hilo(u, B.id).res, '(antes del relleno, sin marca)');
    const F = fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/migrations/1261_compa_por_especialidad.sql'), 'utf8'); dueno(F); const m1 = dueno(`select compa_reservado_at from chat_threads where user_id = '${u}'`); dueno(F);
    ok(hilo(u, B.id).res && !hilo(v, B.id).res && !hilo(v, B.id).ori && hilo(s, B.id).res, 'el relleno marca lo delicado y lo que no se sabe, y no da nada por leído'); ok(dueno(`select compa_reservado_at from chat_threads where user_id = '${u}'`) === m1, 'dos veces: nada cambia'); }

  console.log('9 · Los archivos y el Super Admin, por el servicio');
  { const u = await persona('Zoe'), od = await op(u, B.id, B.del, { nota: 'zznotadel', svc: 'zzsvcdel' }), on = await op(u, B.id, B.nor, { nota: 'zznotanor', svc: 'zzsvcnor' }), oa2 = await op(u, A.id, A.nor, { nota: 'zznotaprin', svc: 'zzsvcprin' });
    dueno(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, items, status) select 'H-' || nextval('help_request_number_seq'), o.id, o.business_id, 'hzl', o.user_id, 'ver', 'avisar', 'zzayuda' || right(o.customer_note, 3), jsonb_build_array(jsonb_build_object('n', 'zzcosa' || right(o.customer_note, 3), 'q', 1)), 'open' from operations o where o.number in ('${od.number}', '${on.number}')`);
    const Y = L('datos/exportar'), TX = L('admin-tx'), OP = L('admin-negocio-oper');
    const lee = async (Q) => { const cx = await db.connect(); try { return JSON.stringify(await Y.vistaPrevia(Q.filter((z) => /^operaciones$/.test(z.nombre) || ['operations', 'help_requests'].includes(z.tabla)), cx, 500)); } finally { cx.release(); } };
    // El equipo no ve nada de un negocio con cualquier especialidad delicada; de uno sin ninguna, sí.
    const N9 = await negocio('nueve', [NOR]), ot = await op(u, N9.id, N9.nor, { nota: 'zznotaotro', svc: 'zzsvcotro' }); dueno(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, items, status) select 'H-' || nextval('help_request_number_seq'), o.id, o.business_id, 'hzl', o.user_id, 'ver', 'avisar', 'zzayudaotro', '[{"n":"zzcosaotro","q":1}]', 'open' from operations o where o.number = '${ot.number}'`);
    const nb = await lee(Y.datosDeNegocio(B.id)), na = await lee(Y.datosDeNegocio(A.id)), no = await lee(Y.datosDeNegocio(N9.id)); ok(no.includes('zznotaotro') && !/zznotanor|zznotadel/.test(nb) && !na.includes('zznotaprin'), 'el archivo del negocio: con cualquier especialidad delicada, sin ninguna nota; sin ninguna, con ellas');
    const mio = await lee(await Y.datosDeCuenta(u)), suyo = await lee(Y.paraElEquipo(await Y.datosDeCuenta(u)));
    ok(['zznotadel', 'zznotanor', 'zznotaprin', 'zzayudadel', 'zzcosadel', 'zzayudanor', 'zznotaotro'].every((z) => mio.includes(z)), 'el que pide la persona: todo');
    ok(suyo.includes('zznotaotro') && !/zznotadel|zzsvcdel|zznotanor|zzsvcnor|zznotaprin/.test(suyo), 'el que saca el equipo: nada de ninguno de los dos negocios; lo del otro, sí');
    ok(suyo.includes('zzayudaotro') && suyo.includes('zzcosaotro') && !/zzayuda(del|nor)|zzcosa(del|nor)/.test(suyo), 'y sus ayudas, igual');
    const f = async (n) => JSON.stringify((await TX.listaTx({ id: OW, cities: [], puede: () => true }, { tab: 'all', st: [], q: n, pag: 1, sub: null })).filas); ok((await f(ot.number)).includes('zzsvcotro') && !/zzsvc(nor|del|prin)/.test((await f(on.number)) + (await f(od.number)) + (await f(oa2.number))), 'Transacciones: igual');
    const t = async (b, n) => (await OP.operacion360(b, 'cita', null)).filas.find((z) => z.num === n || (z.reservado && !z.num))?.total; ok((await t(N9.id, ot.number)) === 777700 && (await t(B.id, on.number)) === null && (await t(B.id, od.number)) === null, 'Negocio 360: el monto, igual');
    // Las copias que guarda El Compa.
    const AC = L('compa/admin-compa'), SA = { id: dueno(`select user_id from staff_members where status = 'active' and role = 'admin' order by user_id limit 1`), cities: [], puede: () => true };
    const copia = async (b, x) => { const v = await persona(), c = await op(v, b.id, b.nor); await MS.enviarCliente(v, b.id, `zzcopia${x} ¿abren mañana?`, c.number); const h = hilo(v, b.id).id; await turno(h); const n = dueno(`select number from compa_conversations where chat_thread_id = ${h} order by id desc limit 1`);
      // El hilo se lee solo con un caso abierto de esa conversación (S-73).
      dueno(`insert into support_cases (number, user_id, city_id, topic, compa_conversation_id, summary, sla_due_at) select 'TK-6' || lpad(c.id::text, 4, '0'), c.user_id, c.city_id, 'pago', c.id, 'zz', now() + interval '1 day' from compa_conversations c where c.number = '${n}'`);
      return { v, h, n, abre: () => dueno(`insert into break_glass (staff_id, target_kind, target_id, reason, expires_at) select '${SA.id}', 'compa_conversation', id::text, 'Prueba de lo que se lee', now() + interval '9 minutes' from compa_conversations where number = '${n}'`), ve: async () => { const Q = (await Y.datosDeCuenta(v)).filter((z) => z.tabla === 'compa_messages'), mira = (z) => L('acceso-db').txAcceso({ usuario: v }, async (cx) => JSON.stringify(await Y.vistaPrevia(z, cx, 500))); return { ficha: await AC.fichaConversacion(SA, n), eq: await mira(Y.paraElEquipo(Q)), su: await mira(Q) }; } }; };
    const cb = await copia(B, 'mixto'), cn = await copia(N9, 'normal'), v0 = await cb.ve(), vb = (cb.abre(), await cb.ve()), vn = await cn.ve(), dice = (z) => JSON.stringify(z.ficha.msjs).includes('zzcopia');
    ok(vn.ficha.reservada === false && dice(vn) && vn.eq.includes('zzcopianormal'), 'El Compa en un negocio sin nada delicado: el equipo lee su copia');
    ok(v0.ficha.reservado === true && v0.ficha.msjs.length === 0, 'y sin abrirla con motivo, ni las filas');
    ok(vb.ficha.reservada === true && vb.ficha.msjs.length >= 2 && vb.ficha.msjs.every((z) => z.t === null) && !vb.eq.includes('zzcopia') && vb.su.includes('zzcopiamixto'), 'en uno con una especialidad delicada: ni en la ficha ni en el archivo del equipo; en el de la persona, sí', { f: vb.ficha.msjs, eq: vb.eq.slice(0, 200) });
    await op(cn.v, N9.id, N9.del); { const z = await cn.ve(); ok(z.ficha.reservada && !dice(z) && !z.eq.includes('zzcopia'), 'un chat que quedó reservado: tampoco lo de antes'); }
    ok(dueno(`select operacion_reservada_equipo(-1) || '|' || operacion_compa_lee(-1) || '|' || compa_conversacion_reservada_equipo(-1)`) === 'true|false|true', 'una operación que no aparece: reservada'); }

  console.log('10 · La cuenta que se borra');
  { const u = await persona(), o = await op(u, B.id, B.del); await MS.enviarCliente(u, B.id, 'zzborrada', o.number); const hb = hilo(u, B.id);
    ok(hb.res, 'su conversación está marcada'); dueno(`update users set status = 'deleted', delete_at = now() - interval '1 day' where id = '${u}'`);
    const r = await L('datos/purgar').purgarCuenta(u).then(() => 'bien', (z) => String(z)); ok(r === 'bien', 'la purga corre entera', r);
    ok(!Number(dueno(`select count(*) from chat_messages where thread_id = ${hb.id} and body like '%zzborrada%'`)), 'y lo que escribió no queda');
    const w = await persona(); await MS.enviarCliente(w, B.id, 'zzviva', (await op(w, B.id, B.nor)).number); ok(hilo(w, B.id).ori && !hilo(w, B.id).res, 'a las demás conversaciones no les cambia nada'); }

  console.log('11 · En la pantalla: el clic en «Escribir»');
  { const MAY = 'NEG-DEALER-27', W = await negocio('lote', [MAY, NOR, DEL]);
    dueno(`update items set name = case when id = ${W.del} then '{"es":"Zeta reservado","en":"Zeta"}'::jsonb when id = ${W.nor} then '{"es":"Yota normal","en":"Yota"}'::jsonb else name end where business_id = '${W.id}'; update businesses set phone = null where id = '${W.id}'`);
    const { chromium } = require('playwright'), br = await chromium.launch(), Bu = ENT.B, tel = TEL[np]; const u = await persona('Clic');
    const cx = await br.newContext({ viewport: { width: 390, height: 844 } }), p = await cx.newPage(), api = (r, b) => p.evaluate(async ([r, b]) => (await fetch(r, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [r, b]);
    await p.goto(Bu + '/entrar'); dueno('delete from otp_codes'); const k = await api('/api/cuenta/codigo', { telefono: tel }); await api('/api/cuenta/verificar', { telefono: tel, codigo: k.codigoPrueba });
    const o = await op(u, W.id, W.nor); await MS.enviarCliente(u, W.id, 'zzclic0 mi cita', o.number); ok(hilo(u, W.id).ori, '(tiene una cita normal, y la conversación nace de ella)');
    const manda = async (t) => { await p.getByPlaceholder(/Escribe a/).fill(t); await p.getByRole('button', { name: 'Enviar' }).click(); await p.getByText(t).first().waitFor(); await p.waitForTimeout(1500); };
    await p.goto(`${Bu}/cuenta/mensajes`); await p.getByText('Cpe lote').first().click(); await p.waitForURL(/\/cuenta\/mensajes\/cpe-.*de=msj/); await p.getByPlaceholder(/Escribe a/).waitFor(); ok(hilo(u, W.id).ori, 'desde su lista de mensajes: sigue igual');
    await p.goto(`${Bu}/n/${W.id}`); await p.getByRole('button', { name: 'Contactar' }).click(); await p.getByRole('button', { name: /^Escribir/ }).filter({ hasNotText: 'reseña' }).locator('visible=true').first().click(); await p.waitForURL(/\/cuenta\/mensajes\/cpe-/); await p.getByPlaceholder(/Escribe a/).waitFor();
    ok(!hilo(u, W.id).ori, 'el botón «Escribir» del negocio: borra de dónde nacía'); await manda('zzclic1 lo de mi itin'); let h = hilo(u, W.id); ok(!lee9(h.id) && deCompa(h.id) === 0, 'y lo que escribe ahí no lo lee El Compa', h);
    const hoja = async (t) => { await p.goto(`${Bu}/n/${W.id}`); const f = p.getByText(t).locator('visible=true').first(); await f.scrollIntoViewIfNeeded(); await f.click(); const d = p.getByRole('dialog'); await d.getByRole('button', { name: 'Escribir', exact: true }).click(); await p.waitForURL(/srv=/); await p.getByPlaceholder(/Escribe a/).waitFor(); return new URL(p.url()).searchParams.get('srv'); };
    ok((await hoja('Yota normal')) === W.nor, 'desde la hoja de un servicio, el enlace lleva cuál'); await manda('zzclic2 ¿a qué hora abren?'); h = hilo(u, W.id); ok(h.ori && !h.res && lee9(h.id), 'y si no es delicado, lee', h);
    ok((await hoja('Zeta reservado')) === W.del && hilo(u, W.id).res, 'desde la hoja del delicado: se apaga al abrir'); await manda('zzclic3 mi caso'); ok(!lee9(h.id) && !Number(dueno(`select count(*) from compa_messages m join compa_conversations c on c.id = m.conversation_id where c.chat_thread_id = ${h.id} and m.text ~ 'zzclic[13]'`)), 'y nada de eso queda en El Compa'); await br.close(); }

  console.log(`${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
