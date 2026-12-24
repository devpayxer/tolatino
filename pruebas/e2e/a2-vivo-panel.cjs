// A-2 · El panel se entera, pieza 1 (docs/diseno/plan/a2-el-panel-se-entera.md, reglas 1 a 3 y 9 en el servidor) · GET /api/panel/vivo contra el servidor real, con
// sesiones reales. Cada parte avisa al entrar y al cambiar · otro negocio no recibe nada · 401 sin sesión, 403 ajeno, 404 con el interruptor apagado · cada quien solo las
// partes de sus permisos, y ni el número de las demás · quien pierde un permiso, el acceso o la sesión con la conexión abierta deja de recibir y se corta, también sin
// cambios · el aviso no lleva datos · un fallo del aviso no tumba el pedido · 30 cambios juntos, pocos envíos · lo que el panel no enseña no avisa.
// Los permisos del panel son por parte («Hoy y pedidos» abre pedidos, citas, mesas…; «Entrega», los envíos): por eso el corte se prueba con «Entrega» y con «Mensajes».
// Datos propios (vale dos veces seguidas); el interruptor queda como estaba. Uso: node pruebas/e2e/a2-vivo-panel.cjs
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
const { Client } = require(require.resolve('pg', { paths: [ENT.RAIZ + '/apps/web'] }));
const B = ENT.B, RUN = crypto.randomBytes(4).toString('hex'), N = `a2v-${RUN}`, OTRO = `a2o-${RUN}`;
const ok = (c, m, x) => { if (!c) throw new Error('ASSERT ' + m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const espera = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await dormir(50); } return !!(await f()); };
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const usuario = async (tel, n) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'A2vivo', 'hzl', 'es', true) returning id::text`, [`+1${tel}`, n])).id;
const abiertas = [];
/* Entra con su código, como cualquiera, y se queda con la galleta de su sesión. */
async function entrar(tel) {
  const dev = `tl_dev=${crypto.randomUUID()}`; // el código solo vale en el aparato que lo pidió (S-94)
  const pide = (u, b) => fetch(B + u, { method: 'POST', headers: { 'content-type': 'application/json', cookie: dev, origin: B, host: new URL(B).host }, body: JSON.stringify(b) });
  await db.query('delete from otp_codes');
  const a = await (await pide('/api/cuenta/codigo', { telefono: tel })).json();
  const r = await pide('/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba });
  const c = r.headers.getSetCookie().map((x) => x.split(';')[0]).join('; ');
  if (!r.ok || !c) throw new Error('no entró ' + tel + ' ' + r.status + ' ' + JSON.stringify(a).slice(0, 200));
  return c;
}
const estado = async (cookie, neg) => { const c = new AbortController(); const r = await fetch(`${B}/api/panel/vivo?negocio=${neg}`, { headers: cookie ? { cookie } : {}, signal: c.signal }); c.abort(); return r.status; };
/* Una pantalla conectada: junta lo que llega, tal cual. */
async function pantalla(cookie, neg) {
  const c = new AbortController(), r = await fetch(`${B}/api/panel/vivo?negocio=${neg}`, { headers: { cookie }, signal: c.signal });
  if (r.status !== 200) throw new Error('no se conectó: ' + r.status);
  const p = { ev: [], crudo: '', fin: false, cerrar: () => c.abort(), de: (t) => p.ev.filter((x) => x.t === t), limpia: () => { p.ev.length = 0; } };
  abiertas.push(p);
  (async () => {
    let b = ''; const d = new TextDecoder();
    try { for await (const x of r.body) { const t = d.decode(x, { stream: true }); p.crudo += t; b += t; let i;
      while ((i = b.indexOf('\n\n')) >= 0) { const m = /^event: (\w+)\ndata: (.*)$/s.exec(b.slice(0, i)); b = b.slice(i + 2); if (m) p.ev.push({ t: m[1], ...JSON.parse(m[2]) }); } } } catch { /* cortada */ }
    p.fin = true;
  })();
  if (!(await espera(() => p.ev.length > 0))) throw new Error('no llegó «listo»');
  return p;
}
let CLI, k = 0;
const HORA = `now() + interval '3 days'`;
/* Una operación pendiente de cualquier clase, con un nombre y un monto que se buscan después en lo que salió. */
const op = async (kind, o = {}, c = db) => (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, party_size, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, respond_by, customer_note)
    values ($1, $2, 'hzl', $3, $4, $5, $6, $7, ${HORA}, $8, $9::jsonb, 987654, 987654, 'local', gen_random_uuid(), true, now() + interval '1 day', $10) returning id::text`,
  [`A2${RUN}${++k}`.toUpperCase(), kind, o.neg ?? N, CLI, o.st ?? 'pending', o.stage ?? null, ['order', 'market_order', 'hold'].includes(kind) ? 'pickup' : null, ['table', 'party', 'night'].includes(kind) ? 4 : null, JSON.stringify(o.det ?? {}), kind === 'visit' || kind === 'enrollment' ? null : 'nota-secreta'])).rows[0].id;
/* Rompe el aviso a propósito dentro de una transacción que siempre se deshace: ¿entra y cambia el pedido? */
async function conAvisoRoto() {
  const c = new Client({ connectionString: ENT.DBURL }); await c.connect();
  try {
    await c.query('begin');
    await c.query(`create or replace function panel_avisar(p_negocio text, p_parte text) returns void language plpgsql as $$ begin raise exception 'aviso roto a propósito'; end $$`);
    const id = await op('order', {}, c); await c.query(`update operations set status = 'confirmed' where id = $1::bigint`, [id]);
    return (await c.query(`select status from operations where id = $1::bigint`, [id])).rows[0]?.status;
  } finally { await c.query('rollback').catch(() => undefined); await c.end(); }
}
const PARTE = { order: 'pedidos', market_order: 'mercado', hold: 'apartados', appointment: 'citas', table: 'mesas', night: 'noche', party: 'fiestas', private_event: 'privados', trip: 'viajes', enrollment: 'inscripciones', visit: 'visitas', rental: 'rentas', shipment: 'envios' };

(async () => {
  const antes = await q1(`select enabled from feature_flags where key = 'panel.en_vivo'`);
  if (!antes) throw new Error('falta el interruptor panel.en_vivo');
  const oye = new Client({ connectionString: ENT.DBURL }); const avisos = [];
  try {
    await db.query(`update feature_flags set enabled = true where key = 'panel.en_vivo'`);
    const TEL = { CLI: telLibre(), DUE: telLibre(), ORD: telLibre(), DLV: telLibre(), MSG: telLibre(), AJE: telLibre() };
    CLI = await usuario(TEL.CLI, 'Zenobia');
    const DUE = await usuario(TEL.DUE, 'Dora'), ORD = await usuario(TEL.ORD, 'Oscar'), DLV = await usuario(TEL.DLV, 'Delia'), MSG = await usuario(TEL.MSG, 'Marta'), AJE = await usuario(TEL.AJE, 'Ana');
    for (const [n, d] of [[N, DUE], [OTRO, AJE]]) {
      await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id, geo, address, phone) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', $3, st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201', '+15705550199')`, [n, `Comida ${n}`, d]);
      await db.query(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2, 'owner', 'Quien manda', '{all}', 'active')`, [n, d]);
    }
    for (const [u, p] of [[ORD, 'ord'], [DLV, 'dlv'], [MSG, 'msg']]) await db.query(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2, 'staff', 'Equipo', $3, 'active')`, [N, u, `{${p}}`]);
    const C = {}; for (const x of ['DUE', 'ORD', 'DLV', 'MSG', 'AJE']) C[x] = await entrar(TEL[x]);
    await oye.connect(); oye.on('notification', (m) => { if (m.payload.startsWith(`${N}|`) || m.payload.startsWith(`${OTRO}|`)) avisos.push(m.payload); }); await oye.query('listen panel');

    // ── Quién se conecta ──
    ok(await estado(null, N) === 401, 'sin sesión: 401');
    ok(await estado(C.AJE, N) === 403 && await estado(C.DUE, OTRO) === 403, 'quien no es de ese negocio: 403 (en los dos sentidos)');
    ok(await estado(C.DUE, 'no-existe-a2') === 403 && await estado(C.DUE, encodeURIComponent("x' or 1=1")) === 403, 'un negocio que no existe o mal escrito: 403, igual');
    const d = await pantalla(C.DUE, N), o = await pantalla(C.ORD, N), e = await pantalla(C.DLV, N), m = await pantalla(C.MSG, N), a = await pantalla(C.AJE, OTRO); // la dueña abre la conexión con la base; las demás llegan después
    ok(d.ev[0].t === 'listo' && d.ev[0].partes.length === 15 && Object.values(d.ev[0].esperan).every((n) => n === 0), 'la dueña: «listo» con todas las partes y nada esperando');
    ok(o.ev[0].partes.includes('citas') && !o.ev[0].partes.includes('envios') && !('envios' in o.ev[0].esperan), '«Hoy y pedidos»: sus partes, sin Envíos ni su número');
    ok(JSON.stringify(e.ev[0]) === JSON.stringify({ t: 'listo', partes: ['envios'], esperan: { envios: 0 } }), '«Entrega»: solo Envíos');
    ok(m.ev[0].partes.length === 0 && Object.keys(m.ev[0].esperan).length === 0, '«Mensajes»: ninguna parte');

    // ── Cada parte avisa al entrar y al cambiar ──
    let esp = 0;
    for (const [kind, parte] of Object.entries(PARTE)) {
      const quien = parte === 'envios' ? e : o; d.limpia(); quien.limpia();
      const id = await op(kind), cuenta = !['rental', 'shipment'].includes(kind); if (cuenta) esp++;
      const entro = await espera(() => d.de('cambio').some((x) => x.partes.includes(parte)) && quien.de('cambio').some((x) => x.partes.includes(parte)));
      const n = d.de('cambio').at(-1)?.esperan[parte]; d.limpia(); quien.limpia();
      await db.query(`update operations set scheduled_at = scheduled_at + interval '1 hour' where id = $1::bigint`, [id]);
      const cambio = await espera(() => d.de('cambio').some((x) => x.partes.includes(parte)) && quien.de('cambio').some((x) => x.partes.includes(parte)));
      ok(entro && cambio && n === (cuenta ? 1 : 0), `${parte}: avisa al entrar y al cambiar la hora${cuenta ? ', y 1 espera respuesta' : ' (no espera respuesta)'}`, { entro, cambio, n });
    }
    ok(e.crudo.includes('envios') && !/pedidos|citas|mesas|mercado/.test(e.crudo), 'con solo «Entrega» no llegó nada de pedidos ni citas, ni su número, en toda la conexión');
    ok(!o.crudo.includes('envios'), 'con «Hoy y pedidos» no llegó nada de Envíos');
    ok(m.ev.length === 1, 'con «Mensajes» no llegó nada más que «listo»');
    ok(a.ev.length === 1, 'el otro negocio no recibió nada');

    // ── Lo que cuelga de una operación ──
    const enc = await op('order'); d.limpia();
    await db.query(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until) values ($1::bigint, $2, 'hzl', current_date + 5, now() + interval '4 days', now() + interval '3 days')`, [enc, N]);
    ok(await espera(() => d.de('cambio').some((x) => x.partes.includes('encargos'))) && d.de('cambio').at(-1).esperan.encargos === 1 && d.de('cambio').at(-1).esperan.pedidos === 1, 'encargos: avisa al entrar; cuenta en Encargos y no en Pedidos');
    await dormir(400); d.limpia();
    // Hoy la base no deja mover la fecha de un encargo; el aviso ya queda puesto para cuando se pueda (aquí se aparta ese freno un instante).
    await D.tx(async (c) => { await c.query('alter table operation_encargos disable trigger operation_encargos_antes'); await c.query('update operation_encargos set fecha = fecha + 1 where operation_id = $1::bigint', [enc]); await c.query('alter table operation_encargos enable trigger operation_encargos_antes'); });
    ok(await espera(() => d.de('cambio').some((x) => x.partes.includes('encargos'))), 'encargos: avisa si cambia la fecha');
    const mesa = await op('table', { st: 'confirmed' }); ok(await espera(() => d.de('cambio').some((x) => x.partes.includes('mesas'))), 'mesas: una ya confirmada también avisa'); await dormir(400); d.limpia();
    await db.query(`insert into change_proposals (operation_id, kind, proposed, side, respond_by) values ($1::bigint, 'time', '{}', 'customer', now() + interval '1 hour')`, [mesa]);
    ok(await espera(() => d.de('cambio').some((x) => x.partes.includes('mesas') && x.esperan.mesas === 2)), 'mesas: el cambio que pide el cliente avisa y espera respuesta');
    d.limpia();
    const sol = (await q1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by) values ($1, 'pre', $2, 'hzl', 'NEG-AUTO', 'auto', '{}', now() + interval '1 day') returning id::text`, [`P-${String(parseInt(RUN, 16)).padStart(10, '0')}`, CLI])).id;
    await db.query(`insert into request_targets (request_id, business_id) values ($1::bigint, $2)`, [sol, N]);
    ok(await espera(() => d.de('cambio').some((x) => x.partes.includes('solicitudes') && x.esperan.solicitudes === 1)), 'solicitudes: avisa al llegar y espera respuesta');
    d.limpia(); await db.query(`update service_requests set status = 'expired' where id = $1::bigint`, [sol]);
    ok(await espera(() => d.de('cambio').some((x) => x.partes.includes('solicitudes') && x.esperan.solicitudes === 0)), 'solicitudes: si la solicitud se cierra por otro lado, avisa y deja de esperar');

    // ── Aceptar baja la cuenta; lo que el panel no enseña no avisa ──
    const ped = await op('order'); ok(await espera(() => d.de('cambio').some((x) => x.esperan.pedidos === 2)), 'otro pedido: ya esperan 2'); await dormir(400); d.limpia(); avisos.length = 0;
    await db.query(`update operations set details = details || '{"avisoCobro":true}', updated_at = now(), pay_status = 'held' where id = $1::bigint`, [ped]);
    await dormir(700); ok(avisos.length === 0 && d.ev.length === 0, 'un cambio que el panel no enseña no avisa');
    await db.query(`update operations set status = 'confirmed', stage = 'accepted' where id = $1::bigint`, [ped]);
    ok(await espera(() => d.de('cambio').some((x) => x.partes.includes('pedidos') && x.esperan.pedidos === 1)), 'aceptar un pedido avisa y baja la cuenta');
    const viejo = await op('order'); ok(await espera(() => d.de('cambio').some((x) => x.esperan.pedidos === 2)), 'y otro más: vuelven a esperar 2'); d.limpia();
    await db.query(`update operations set respond_by = now() - interval '1 second' where id = $1::bigint`, [viejo]);
    ok(await espera(() => d.de('cambio').some((x) => x.esperan.pedidos === 1)), 'lo que ya venció no cuenta como esperando');

    // ── Un fallo del aviso no tumba el pedido ──
    ok(await conAvisoRoto() === 'confirmed', 'con el aviso roto, el pedido entra y cambia igual');
    ok((await q1(`select pg_get_functiondef('panel_avisar(text,text)'::regprocedure) as f`)).f.includes('pg_notify'), 'y el aviso queda como estaba');

    // ── 30 cambios juntos ──
    await dormir(500); d.limpia();
    await Promise.all(Array.from({ length: 30 }, () => op('order')));
    ok(await espera(() => d.de('cambio').at(-1)?.esperan.pedidos === 31), '30 pedidos juntos: la cuenta llega completa');
    await dormir(500); ok(d.de('cambio').length <= 6, `30 pedidos juntos: ${d.de('cambio').length} envíos`);

    // ── Pierde un permiso, el acceso, la sesión ──
    await db.query(`update business_members set panel_access = '{dlv}' where business_id = $1 and user_id = $2`, [N, ORD]); o.limpia(); e.limpia();
    await op('order'); await op('shipment');
    ok(await espera(() => o.ev.some((x) => x.t === 'listo' && x.partes.join() === 'envios')), 'le cambian el permiso con el panel abierto: sale «listo» otra vez, solo con lo nuevo');
    await dormir(400); ok(o.ev.every((x) => x.partes.join() === 'envios' && Object.keys(x.esperan).join() === 'envios'), 'y nada de lo que ya no puede ver, ni su número');
    await db.query(`update business_members set panel_access = '{msg}' where business_id = $1 and user_id = $2`, [N, ORD]); o.limpia();
    ok(await espera(() => o.ev.some((x) => x.t === 'listo' && !x.partes.length && !Object.keys(x.esperan).length), 33000), 'le quitan todo lo que avisa, sin que entre nada: en 30 s o menos se olvida la cuenta (y deja de sonar)');
    await db.query(`update business_members set panel_access = '{dlv}' where business_id = $1 and user_id = $2`, [N, ORD]); ok(await espera(() => o.ev.at(-1)?.partes?.join() === 'envios', 33000), 'y al devolvérselo vuelve');
    await db.query(`update business_members set panel_off_at = now(), panel_off_by = $3, panel_off_reason = 'prueba a2' where business_id = $1 and user_id = $2`, [N, ORD, DUE]); o.limpia(); d.limpia(); e.limpia();
    await op('shipment');
    ok(await espera(() => o.fin) && o.ev.length === 1 && o.ev[0].t === 'cerrada', 'pierde el acceso: al primer cambio recibe «cerrada», sin el cambio, y se corta');
    // A cada una por su conexión y a su paso: se espera también a la de «Entrega». Si su aviso llegaba después de limpiar, abajo parecía un cambio tras cerrar la sesión.
    ok(await espera(() => d.de('cambio').length > 0 && e.de('cambio').length > 0) && !d.fin && !e.fin, 'a las demás les sigue llegando');
    ok(await estado(C.ORD, N) === 403, 'y no se puede volver a conectar: 403');
    e.limpia(); await db.query(`update sessions set signed_out_at = now() where user_id = $1`, [DLV]);
    ok(await espera(() => e.fin, 33000) && e.ev.length === 1 && e.ev[0].t === 'cerrada', 'cierra sesión en otro lado: se corta en 30 s o menos aunque no haya cambios');
    ok(!d.fin && !a.fin, 'las demás conexiones siguen (cada una con su propia sesión)');

    // ── El interruptor ──
    avisos.length = 0; d.limpia();
    await db.query(`update feature_flags set enabled = false where key = 'panel.en_vivo'`);
    ok(await estado(C.DUE, N) === 404, 'interruptor apagado: 404');
    ok(await estado(null, N) === 401, 'interruptor apagado, sin sesión: sigue siendo 401');
    await op('order'); await dormir(600); ok(avisos.length === 0, 'interruptor apagado: la base no avisa');
    ok(await espera(() => d.fin && a.fin && m.fin, 33000) && d.ev.at(-1).t === 'apagada', 'los paneles abiertos reciben «apagada» y se cortan');

    // ── Nada de datos ──
    await db.query(`update feature_flags set enabled = true where key = 'panel.en_vivo'`); await op('order');
    ok(await espera(() => avisos.length > 0) && avisos.every((x) => new RegExp(`^${N}\\|[a-z]+$`).test(x)), 'el aviso de la base es solo «negocio|parte»', avisos.slice(0, 3));
    const CLAVES = new Set(['t', 'partes', 'esperan', 'calla', 'solos']), PARTES = new Set([...Object.values(PARTE), 'encargos', 'solicitudes']);
    const todo = [d, o, e, m, a].map((p) => p.crudo).join('');
    ok(!/A2[0-9A-F]{8}|Zenobia|987654|nota-secreta|570555/i.test(todo), 'en lo que salió no hay nombres, montos, notas ni números');
    const evs = [...todo.matchAll(/^data: (.*)$/gm)].map((x) => JSON.parse(x[1]));
    ok(evs.length > 30 && evs.every((x) => Object.keys(x).every((y) => CLAVES.has(y)) && (x.partes ?? []).every((y) => PARTES.has(y)) && Object.entries({ ...x.esperan, ...x.calla, ...x.solos }).every(([y, n]) => PARTES.has(y) && Number.isInteger(n))), `los ${evs.length} envíos traen solo partes y cuentas`);
    ok(a.ev.every((x) => x.t !== 'cambio'), 'el otro negocio terminó sin recibir un solo cambio');
    console.log('\nEN VERDE');
  } finally {
    for (const p of abiertas) p.cerrar();
    await db.query(`update feature_flags set enabled = $1 where key = 'panel.en_vivo'`, [antes.enabled]).catch(() => undefined);
    // Nada se borra: los negocios de la prueba dejan de estar publicados y lo pendiente se cierra.
    await db.query(`update operations set status = 'expired' where business_id = any($1::text[]) and status = 'pending'`, [[N, OTRO]]).catch(() => undefined);
    await db.query(`update businesses set status = 'hidden' where id = any($1::text[])`, [[N, OTRO]]).catch(() => undefined);
    // Las cuentas de esta prueba salen del rango 555: sus operaciones (números y negocios de mentira) no son para las pruebas que toman «una de cada familia» (compa7d).
    await db.query(`update users set phone = '+1999' || lpad(floor(random() * 10000000)::int::text, 7, '0') where last_name = 'A2vivo' and is_test and phone like '+1570555%'`).catch(() => undefined);
    await oye.end().catch(() => undefined);
  }
  process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
