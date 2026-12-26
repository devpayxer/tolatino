// H-1b, pieza 2 (docs/diseno/plan/hogar-1b.md, P2; decisión DE) · El negocio que deja de dar servicio, por las funciones REALES del servidor (lib/negocio-se-fue.ts, lib/rentas.ts,
// lib/solicitudes.ts, lib/avisos.ts y la acción de licencias del 360). Comprobaciones 4 a 8 del plan:
//   4. Suspendido con una cita, un pedido y una reserva de la misma persona: un aviso, y lleva a la página del negocio; con una sola cosa, a esa cosa.
//   5. Dos pasadas a la vez (dos procesos, cada uno con sus conexiones): uno por persona.   6. Si vuelve antes de que salga, ninguno; si vuelve después, la franja se quita.
//   7. Nada cambia de estado ni de dinero, salvo la renta que nadie recogió: se cierra con la función de siempre y su propio aviso.   8. El motivo no aparece en ningún texto.
//   Además: la franja de cada tipo de operación y de un boleto; de quién es; la página del negocio (regla 9); la solicitud y el pre-estimado (regla 5); el dueño que borra su
//   cuenta; un segundo aviso solo por algo nuevo; y la licencia vencida o retirada desde el 360 (regla 8).
// Guarda de verdad (hace falta para las dos pasadas) y al final deja sus negocios ocultos y lo suyo cancelado. Uso: node pruebas/e2e/negocio-se-fue.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(4).toString('hex'), RAZON = `Fraude con tarjetas ${RUN}`, J = JSON.stringify;
// Lo que delataría el motivo, en los dos idiomas.
const DELATA = /fraude|fraud|suspen|sanci|sanction|clos|cerr|motivo|reason|borr|delet|expuls|banned/i;

(async () => {
  const pool = () => new Pool({ connectionString: ENT.DBURL, max: 4 });
  const A = pool(), B = pool(), todas = [A, B], negocios = [], personas = [];
  let S; // el que siembra: sin disparadores, para poner cada cosa en el estado que hace falta
  // Un proceso: sus módulos y sus conexiones. alListar: lo que pasa entre leer la lista del barrido y mandar el primer aviso.
  const proceso = (P, alListar = null) => {
    const db = () => ({ connect: () => P.connect(), query: async (t, p) => { const r = await P.query(t, p); if (alListar && /ido as materialized/.test(t) && /cosas as/.test(t)) await alListar(r.rows); return r; } });
    const tx = async (f) => { const c = await P.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
    const D = { db, tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
    return (f, mas = {}) => cargarApp(f, { 'apps/web/lib/db.ts': D, ...mas });
  };
  const q = async (t, p) => (await A.query(t, p)).rows, v1 = async (t, p) => (await q(t, p))[0];
  const PA = proceso(A), PB = proceso(B), SF = PA('apps/web/lib/negocio-se-fue.ts'), SFB = PB('apps/web/lib/negocio-se-fue.ts');
  // Como en el barrido (lib/barrido.ts): primero se cierra la renta que nadie recogió y después sale el aviso.
  const barrer = async (P, S) => { await P('apps/web/lib/rentas.ts').barrerNoRecogidas(); await S.barrerNegociosIdos(); };
  try {
    S = await A.connect(); await S.query('set session_replication_role = replica');
    const { telNuevo } = require('../lib/telefono-libre.cjs');
    const persona = async (nom) => { const u = (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Prueba', 'hzl', now(), true) returning id::text`, [await telNuevo(v1), nom])).id; personas.push(u); return u; };
    let k = 0;
    const negocio = async (nom, { cat = 'NEG-HOGAR', st = 'active', dueno = null, subs = [] } = {}) => {
      const b = `nsf-${RUN}-${++k}`; negocios.push(b);
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id, subcategory_ids) values ($1, 'hzl', $2, $3, $4, '{svc,citas}', $5::uuid, $6::text[])`, [b, cat, `${nom} ${RUN}`, st, dueno, subs]);
      if (dueno) await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'owner', 'Dueña', 'active', '{all}')`, [b, dueno]);
      return b;
    };
    const estado = (b, st) => q(`update businesses set status = $2, status_reason = $3, status_at = now() where id = $1`, [b, st, st === 'active' ? null : RAZON]);
    const PRE = { appointment: 'C', table: 'R', order: '', market_order: 'M', hold: 'A', party: 'F', trip: 'V', night: 'N', visit: 'D', private_event: 'EP', rental: 'T', enrollment: 'I', tickets: 'B', plan: 'PL' };
    let num = 700000000 + Number.parseInt(RUN.slice(0, 5), 16) * 100;
    const op = async (b, u, kind, { st = 'confirmed', det = {}, antes = '2 days', cuando = '3 days' } = {}) => {
      const numero = `${PRE[kind]}${PRE[kind] ? '-' : ''}${++num}`;
      const o = (await S.query(`insert into operations (number, kind, city_id, business_id, user_id, status, details, total_cents, pay_mode, sent_at, confirmed_at, scheduled_at, client_key, is_test, service_fee_cents, small_order_fee_cents)
        values ($1, $2, 'hzl', $3, $4::uuid, $5, $6::jsonb, 5000, 'none', now() - $7::interval, case when $5 = 'confirmed' then now() - $7::interval end, now() + $9::interval, $8::uuid, true, 0, 0) returning id::text`, [numero, kind, b, u, st, J(det), antes, randomUUID(), cuando])).rows[0];
      return { id: o.id, numero };
    };
    const avisos = (u, tpl = 'negocio_se_fue') => q(`select title, body, href, ref_id from notifications where user_id = $1::uuid and tpl = $2 order by id`, [u, tpl]);
    const foto = async () => J(await q(`select o.number, o.status, o.status_detail, o.pay_status, o.total_cents, o.deposit_cents, o.cancelled_at, o.updated_at, (select count(*) from payments p where p.operation_id = o.id) as pagos, (select count(*) from operation_events e where e.operation_id = o.id) as eventos
      from operations o where o.business_id = any($1::text[]) and o.kind <> 'rental' order by o.id`, [negocios]));
    const mirar = async (que, t) => { const m = DELATA.exec(t.replaceAll(RUN, '')); ok(!t.includes(RAZON) && !m, `${que}: sin el motivo`, m?.[0] ?? t); };

    console.log('4 y 5 · Suspendido: un aviso por persona, con dos pasadas a la vez');
    const ana = await persona('Ana'), luis = await persona('Luis'), otra = await persona('Olga'), muchos = [];
    const n1 = await negocio('Plomería del Valle'), n2 = await negocio('Otra Plomería');
    const cita = await op(n1, ana, 'appointment'), pedido = await op(n1, ana, 'order'), mesa = await op(n1, ana, 'table', { st: 'pending' }), sola = await op(n1, luis, 'appointment'), viva = await op(n2, otra, 'appointment');
    const hecha = await op(n1, otra, 'appointment', { st: 'done' });
    for (let i = 0; i < 12; i++) { const u = await persona(`Vecina ${i}`); muchos.push(u); await op(n1, u, 'appointment'); await op(n1, u, 'order'); }
    await SF.barrerNegociosIdos(); ok((await avisos(ana)).length === 0, 'con el negocio activo no sale nada');
    ok((await SF.franjaSeFue(ana, cita.numero)) === null && (await SF.negocioIdo(ana, n1)) === null, 'ni la franja ni su página');
    const antes = await foto(); await estado(n1, 'suspended');
    await Promise.all([SF.barrerNegociosIdos(), SFB.barrerNegociosIdos()]);
    const a1 = await avisos(ana), l1 = await avisos(luis);
    ok(a1.length === 1 && a1[0].href === `/n/${n1}` && a1[0].ref_id === n1, 'cita, pedido y reserva: un aviso, a la página del negocio', a1);
    ok(l1.length === 1 && l1[0].href === `/cita/${sola.numero}`, 'una sola cosa: un aviso, a esa cosa', l1);
    const c12 = await q(`select user_id, count(*)::int as n from notifications where tpl = 'negocio_se_fue' and user_id = any($1::uuid[]) group by 1`, [muchos]); ok(c12.length === 12 && c12.every((x) => x.n === 1), 'los otros doce: uno cada uno', c12);
    ok((await avisos(otra)).length === 0, 'a quien no tiene nada vivo con él (o lo tiene con otro) no le llega');
    await SF.barrerNegociosIdos(); await SFB.barrerNegociosIdos(); ok((await avisos(ana)).length === 1 && (await avisos(luis)).length === 1, 'las pasadas de después no lo repiten');

    console.log('7 y 8 · Nada cambia y no se dice por qué');
    ok((await foto()) === antes, 'ni el estado, ni el dinero, ni un evento de ninguna operación');
    const T = await v1(`select title, body from notif_templates where key = 'negocio_se_fue'`);
    await mirar('la plantilla', J(T)); await mirar('el aviso que salió', J(a1));
    ok(/Lo que ya te aceptó sigue igual/.test(a1[0].body) && a1[0].body.startsWith(`Plomería del Valle ${RUN} no está recibiendo nada nuevo por ahora.`), 'dice que lo aceptado sigue igual');

    console.log('La franja y la página del negocio');
    const f1 = await SF.franjaSeFue(ana, cita.numero), f2 = await SF.franjaSeFue(ana, mesa.numero);
    ok(f1?.aceptado === true && f1.negocio === `Plomería del Valle ${RUN}` && f2?.aceptado === false, 'sale, y sabe si ya se lo había aceptado', [f1, f2]);
    ok((await SF.franjaSeFue(luis, cita.numero)) === null && (await SF.franjaSeFue(otra, hecha.numero)) === null && (await SF.franjaSeFue(otra, viva.numero)) === null, 'no sale a otra persona, ni en lo terminado, ni con un negocio que sigue');
    const p1 = await SF.negocioIdo(ana, n1);
    ok(p1 && p1.cosas.length === 3 && p1.cosas.every((x) => [cita, pedido, mesa].some((y) => x.href.endsWith(`/${y.numero}`))) && p1.categoria === 'servicios-del-hogar', 'la página del negocio le enseña lo suyo', p1);
    await mirar('la página', J(p1)); ok(J(Object.keys(p1).sort()) === '["categoria","cosas","nombre"]', 'y nada más del negocio');
    ok((await SF.negocioIdo(otra, n1)) === null, 'a quien no tiene nada vivo con él: no existe');
    await estado(n2, 'hidden'); ok((await SF.negocioIdo(otra, n2)) === null && (await SF.franjaSeFue(otra, viva.numero)) === null, 'una página oculta no es un negocio que se fue'); await estado(n2, 'active');
    const n3 = await negocio('Todo Junto'), tipos = Object.keys(PRE).filter((x) => x !== 'tickets' && x !== 'rental'), de = {};
    for (const t of tipos) de[t] = await op(n3, luis, t);
    const fecha = await v1(`select d.id::text, d.event_id::text as ev from event_dates d where d.status = 'scheduled' and d.ends_at > now() + interval '1 hour' and exists (select 1 from ticket_types y where y.event_id = d.event_id) order by d.ends_at limit 1`), pasada = await v1(`select id::text from event_dates where ends_at < now() order by ends_at desc limit 1`);
    const codigo = `TL-NSF-${[...randomBytes(4)].map((x) => 2 + (x % 8)).join('')}`; de.tickets = await op(n3, luis, 'tickets', { det: { event_date_id: fecha.id } });
    await S.query(`insert into tickets (code, event_id, event_date_id, city_id, operation_id, holder_user_id, price_cents, ticket_type_id) values ($1, $2::bigint, $3::bigint, 'hzl', $4::bigint, $5::uuid, 0, (select min(id) from ticket_types where event_id = $2::bigint))`, [codigo, fecha.ev, fecha.id, de.tickets.id, otra]);
    await estado(n3, 'closed'); const faltan = []; for (const [t, o] of Object.entries(de)) if (!(await SF.franjaSeFue(luis, o.numero))) faltan.push(t);
    ok(faltan.length === 0, `sale en ${Object.keys(de).length} tipos de operación`, faltan);
    ok(!!(await SF.franjaSeFue(otra, de.tickets.numero)) && (await SF.franjaSeFue(ana, de.tickets.numero)) === null, 'en un boleto, también a quien lo lleva; a los demás, no');
    if (pasada) { const v = await op(n3, luis, 'tickets', { det: { event_date_id: pasada.id } }); ok((await SF.franjaSeFue(luis, v.numero)) === null, 'un boleto de una fecha que ya pasó: no'); }

    console.log('La franja dice «cancelarlo» solo si esa pantalla deja cancelar');
    const PC = PA('apps/web/lib/puede-cancelar.ts'), si = { puede: true }, no = { puede: false }, no1 = (L) => L.filter(([, r, e]) => r !== e).map(([m]) => m);
    const mal = no1([['cita por contestar', PC.cancelaCita({ st: 'pend', cancelar: no }), true], ['cita confirmada', PC.cancelaCita({ st: 'ok', cancelar: si }), true], ['cita en camino o carro en el taller', PC.cancelaCita({ st: 'ok', cancelar: no }), false],
      ['cita que ya se puede marcar como no llegó', PC.cancelaCita({ st: 'ok', cancelar: si, noLlego: si }), false], ['trámite empezado', PC.cancelaCita({ st: 'ok', cancelar: si, pro: {}, paso: 'hired' }), false], ['otra hora propuesta', PC.cancelaCita({ st: 'alt', cancelar: si }), false],
      ['pedido sin aceptar', PC.cancelaPedido({ status: 'pending' }), true], ['pedido aceptado', PC.cancelaPedido({ status: 'confirmed' }), false], ['encargo a tiempo', PC.cancelaPedido({ status: 'confirmed', encargo: { cancela: si } }), true], ['encargo ya en preparación', PC.cancelaPedido({ status: 'confirmed', encargo: { cancela: no } }), false],
      ['mercado sin aceptar', PC.cancelaMercado({ st: 'pending' }), true], ['mercado aceptado', PC.cancelaMercado({ st: 'confirmed' }), false], ['mesa confirmada', PC.cancelaReserva({ st: 'ok' }), true], ['ya en la mesa', PC.cancelaReserva({ st: 'in' }), false],
      ['inscripción', PC.cancelaInsc({ estado: 'confirmed', detalle: null }), true], ['baja ya pedida', PC.cancelaInsc({ estado: 'confirmed', detalle: 'cancel_req' }), false], ['mesa de la noche', PC.cancelaNoche({ status: 'confirmed', k: 'mesa', inN: 0 }), true], ['mesa que ya entró', PC.cancelaNoche({ status: 'confirmed', k: 'mesa', inN: 4 }), false], ['ya entró por la lista', PC.cancelaNoche({ status: 'confirmed', k: 'lista', inN: 2 }), false],
      ['fiesta', PC.cancelaFiesta({ status: 'confirmed', pasada: false }), true], ['fiesta que ya pasó', PC.cancelaFiesta({ status: 'confirmed', pasada: true }), false], ['viaje', PC.cancelaViaje({ salida: PA('apps/web/lib/viajes-salidas.ts').alCancelarViaje({ status: 'confirmed', detail: null, marcado: false, tot: 0, hours_to: 48, tarde_min: -2880, espera_min: 30, termino: false, gracia: false, se_fue: false, desde: '', det: { k: 'priv' } }) }), true], ['viaje en camino', PC.cancelaViaje({ salida: PA('apps/web/lib/viajes-salidas.ts').alCancelarViaje({ status: 'confirmed', detail: 'camino', marcado: true, tot: 0, hours_to: 48, tarde_min: -2880, espera_min: 30, termino: false, gracia: false, se_fue: false, desde: '', det: { k: 'priv' } }) }), false],
      ['visita', PC.cancelaVisita({ estado: 'confirmed' }), true], ['evento privado', PC.cancelaPrivado({ status: 'confirmed', pasada: false }), true], ['evento privado que ya pasó', PC.cancelaPrivado({ status: 'confirmed', pasada: true }), false],
      ['boletos a tiempo', PC.cancelaBoletos({ estado: 'confirmed', ventanas: { cancelar: true }, boletos: [{ estado: 'valid', envio: null }] }), true], ['boletos fuera de plazo', PC.cancelaBoletos({ estado: 'confirmed', ventanas: { cancelar: false }, boletos: [{ estado: 'valid', envio: null }] }), false],
      ['apartado', PC.cancelaApartado({ st: 'confirmed' }), true], ['envío que ya salió', PC.cancelaApartado({ st: 'confirmed', ship: true, etapa: 'on_the_way' }), false], ['plan ya pagado', PC.cancelaApartado({ st: 'confirmed', plan: { st: 'paid' } }), false]]);
    ok(mal.length === 0, 'cada tipo, a tiempo y fuera de tiempo', mal);

    console.log('6 · Si vuelve');
    const n4 = await negocio('Vuelve Pronto'), rosa = await persona('Rosa'), c4 = await op(n4, rosa, 'appointment');
    await estado(n4, 'suspended'); let vio = false;
    await proceso(A, async (L) => { if (L.some((x) => x.b === n4)) { vio = true; await estado(n4, 'active'); } })('apps/web/lib/negocio-se-fue.ts').barrerNegociosIdos();
    ok(vio && (await avisos(rosa)).length === 0, 'vuelve antes de que el aviso salga: no sale');
    await estado(n1, 'active'); ok((await SF.franjaSeFue(ana, cita.numero)) === null && (await SF.negocioIdo(ana, n1)) === null, 'vuelve después: la franja y la página se quitan solas');
    await estado(n1, 'suspended'); await SF.barrerNegociosIdos(); ok((await avisos(ana)).length === 1, 'se va otra vez con lo mismo de antes: no se repite');
    await estado(n1, 'active'); await op(n1, ana, 'appointment', { antes: '0 seconds' }); await estado(n1, 'suspended'); await SF.barrerNegociosIdos(); ok((await avisos(ana)).length === 2, 'con algo nuevo que le aceptó después de volver: sí');

    console.log('El dueño que borra su cuenta');
    const dora = await persona('Dora'), n5 = await negocio('Sin Dueña', { dueno: dora }), c5 = await op(n5, rosa, 'appointment'), propia = await op(n5, dora, 'appointment');
    await q(`update users set delete_at = now() + interval '30 days' where id = $1::uuid`, [dora]); await SF.barrerNegociosIdos();
    const r5 = await avisos(rosa); ok(r5.length === 1 && r5[0].href === `/cita/${c5.numero}`, 'al cliente le llega', r5); ok((await avisos(dora)).length === 0 && !!propia, 'a la gente del propio negocio, no');
    await mirar('ese aviso', J(r5)); await q(`update users set delete_at = null where id = $1::uuid`, [dora]);

    // Con su cuenta en borrado la página sigue abierta para los demás: quien tiene dos cosas va a ella, y ahí la app le enseña lo suyo (n/[id] pregunta negocioIdo).
    const gil = await persona('Gil'), n5b = await negocio('Sin Dueña Dos', { dueno: dora }), g1 = await op(n5b, gil, 'appointment'), g2 = await op(n5b, gil, 'order');
    await q(`update users set delete_at = now() + interval '30 days' where id = $1::uuid`, [dora]); await SF.barrerNegociosIdos(); const g5 = await avisos(gil), gp = await SF.negocioIdo(gil, n5b);
    ok(g5.length === 1 && g5[0].href === `/n/${n5b}` && gp?.cosas.length === 2 && [g1, g2].every((y) => gp.cosas.some((x) => x.href.endsWith(`/${y.numero}`))), 'con dos cosas: a la página del negocio, que le enseña las dos', [g5, gp]);
    ok((await SF.negocioIdo(luis, n5b)) === null, 'a quien no tiene nada, la página de siempre'); await q(`update users set delete_at = null where id = $1::uuid`, [dora]);

    console.log('Doctores y lo reservado: el aviso es neutro');
    const sal = async (u) => [await avisos(u, 'sal_negocio_se_fue'), await avisos(u)], NEUTRO = 'Quien te atiende no está recibiendo nada nuevo por ahora. Lo que ya te aceptó sigue igual. Detalles en la app.';
    const mar = await persona('Mar'), leo = await persona('Leo'), nie = await persona('Nieves'), ns = await negocio('Consultorio Sol', { cat: 'NEG-SALUD' }), ni = await negocio('Iglesia Paz', { cat: 'NEG-FE' });
    const cs = await op(ns, mar, 'appointment'); await op(ni, leo, 'enrollment', { det: { neutro: true } }); await op(ni, leo, 'enrollment'); const en = await op(ni, nie, 'enrollment'); await estado(ns, 'suspended'); await estado(ni, 'suspended'); await SF.barrerNegociosIdos(); await SFB.barrerNegociosIdos();
    const [s1, s2] = await sal(mar), [l2, l3] = await sal(leo), [e2, e3] = await sal(nie), TS = await v1(`select push_private as p, sms, title, body from notif_templates where key = 'sal_negocio_se_fue'`);
    ok(s1.length === 1 && s2.length === 0 && s1[0].body === NEUTRO && !J([s1[0].title, s1[0].body]).includes('Consultorio') && s1[0].href === `/cita/${cs.numero}`, 'Doctores: un aviso, sin el nombre del consultorio', [s1, s2]);
    ok(l2.length === 1 && l3.length === 0 && !l2[0].body.includes('Iglesia'), 'una inscripción reservada entre otras: neutro también', [l2, l3]); ok(e2.length === 1 && e3.length === 0 && !e2[0].body.includes('Iglesia') && e2[0].href.endsWith(`/${en.numero}`), 'lo demás de una iglesia, neutro también', [e2, e3]);
    const abo = await persona('Abel'), hog = await persona('Hugo'), np = await negocio('Bufete Luna', { cat: 'NEG-PRO', subs: ['NEG-PRO-01'] }), nh = await negocio('Plomería Río'); await op(np, abo, 'appointment'); await op(nh, hog, 'appointment'); await estado(np, 'suspended'); await estado(nh, 'suspended'); await SF.barrerNegociosIdos();
    const [p2, p3] = await sal(abo), [h2, h3] = await sal(hog); ok(p2.length === 1 && p3.length === 0 && !J([p2[0].title, p2[0].body]).includes('Bufete'), 'un negocio delicado que no es de Salud: neutro', [p2, p3]);
    ok(h2.length === 0 && h3.length === 1 && h3[0].body.includes('Plomería'), 'uno que no es delicado, con su nombre', [h2, h3]);
    ok(TS.p === true && TS.sms === false && !/\{/.test(J([TS.title, TS.body]).replace(/\{"(es|en)"/g, '')), 'privado en la pantalla bloqueada, sin SMS y sin variables', TS); await mirar('la versión neutra', J(TS));

    console.log('La mesa y el viaje que ya pasaron sin que nadie los marcara');
    const pia = await persona('Pía'), nm = await negocio('Mesas', { cat: 'NEG-FOOD' }), vieja = await op(nm, pia, 'table', { cuando: '-14 days' }), viaje = await op(nm, pia, 'trip', { cuando: '-14 days' }); await estado(nm, 'suspended'); await SF.barrerNegociosIdos();
    ok((await avisos(pia)).length === 0 && (await SF.franjaSeFue(pia, vieja.numero)) === null && (await SF.franjaSeFue(pia, viaje.numero)) === null && (await SF.negocioIdo(pia, nm)) === null, 'de hace dos semanas: ni aviso, ni franja, ni página');
    const man = await op(nm, pia, 'table', { cuando: '1 day' }), ahora = await op(nm, pia, 'table', { cuando: '-2 hours' }), camino = await op(nm, pia, 'trip', { cuando: '-20 hours' }), nov = await op(nm, pia, 'trip'); await S.query(`update operations set scheduled_at = null where id = $1::bigint`, [nov.id]);
    const pm = await SF.negocioIdo(pia, nm); ok(pm?.cosas.length === 4 && [man, ahora, camino, nov].every((y) => pm.cosas.some((x) => x.href.endsWith(`/${y.numero}`))), 'la de mañana, la de hace un rato, el viaje de anoche y el que no tiene hora: sí', pm);

    console.log('La renta que nadie recogió');
    const n6 = await negocio('Rentas', { cat: 'NEG-TIENDA' }), it = (await v1(`insert into items (business_id, module, name, price_cents, stock_mode, stock_left) values ($1, 'shop', '{"es":"Taladro","en":"Drill"}', 2000, 'qty', 3) returning id::text`, [n6])).id;
    const renta = async (u, st) => { const o = await op(n6, u, 'rental'); await S.query(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, status, payment_method, out_at)
      values ($1::bigint, $2, $3::uuid, 'hzl', $4::bigint, '{"es":"Taladro","en":"Drill"}', 2000, 1000, 1, 2000, current_date, current_date + 1, now() + interval '2 days', $5::text, 'pm_sim_visa_4242', case when $5::text = 'out' then now() end)`, [o.id, n6, u, it, st]); return o; };
    const eva = await persona('Eva'), ivan = await persona('Iván'), rh = await renta(eva, 'held'), ro = await renta(ivan, 'out');
    const rst = (o) => v1(`select r.status as r, o.status as o, (select stock_left from items where id = r.item_id) as s, (select count(*)::int from payments where operation_id = o.id) as p from rentals r join operations o on o.id = r.operation_id where o.id = $1::bigint`, [o.id]);
    await barrer(PA, SF); ok((await rst(rh)).r === 'held', 'con el negocio activo sigue apartada'); await estado(n6, 'suspended');
    ok((await SF.franjaSeFue(eva, rh.numero)) === null, 'mientras se cierra no se le dice que sigue igual');
    await Promise.all([barrer(PA, SF), barrer(PB, SFB)]);
    const h = await rst(rh), o = await rst(ro), e1 = await avisos(eva, 'renta_devuelta');
    ok(h.r === 'cancelled' && h.o === 'cancelled' && h.p === 0 && h.s === 4, 'la apartada se cierra sola, una vez, sin cobrar', h); ok(e1.length === 1 && (await avisos(eva)).length === 0, 'con su propio aviso y nada más', e1); await mirar('ese aviso', J(e1));
    ok(o.r === 'out' && o.o === 'confirmed' && (await avisos(ivan)).length === 1, 'la que ya se llevaron sigue, y le llega el aviso', o);

    console.log('5 del plan · La solicitud y el pre-estimado que esperaban a ese negocio');
    const SOL = PA('apps/web/lib/solicitudes.ts'), sol = async (u, mode, D, st = 'sent') => {
      const numero = `${mode === 'pre' ? 'P' : 'Q'}-${++num}`, r = (await S.query(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, status, respond_by, valid_until) values ($1, $2::text, $3::uuid, 'hzl', 'NEG-HOGAR', case when $2::text = 'pre' then 'hogar' else 'auto' end, '{"svc":{"es":"Fuga","en":"Leak"},"k":"cotiza"}', $4, now() + interval '1 day', now() + interval '5 days') returning id::text`, [numero, mode, u, st])).rows[0].id;
      let i = 0; for (const [b, s, rep] of D) await S.query(`insert into request_targets (request_id, business_id, status, reply, answered_at, sort) values ($1::bigint, $2, $3, $4::jsonb, case when $4::jsonb is not null then now() end, $5)`, [r, b, s, rep ? J(rep) : null, i++]);
      return { id: r, numero };
    };
    const paz = await persona('Paz'), n7 = await negocio('Tuberías', { subs: ['NEG-HOGAR-02'] }), n9 = await negocio('Sin Decir'), pre = await sol(paz, 'pre', [[n7, 'sent']]), rng = await sol(paz, 'pre', [[n7, 'rng', { lo: 10000, hi: 20000 }]], 'answered'), pq = await sol(paz, 'pq', [[n7, 'sent'], [n2, 'sent']]), ven = await sol(paz, 'pre', [[n7, 'expired']], 'expired');
    const fue = async (s) => (await SOL.solicitudVista(paz, s.numero)).destinos.map((d) => d.fue);
    ok(J([await fue(pre), await fue(rng), await fue(pq)]) === '[[false],[false],[false,false]]', 'con el negocio activo, como siempre'); await estado(n7, 'suspended');
    ok(J([await fue(pre), await fue(rng), await fue(pq), await fue(ven)]) === '[[true],[true],[true,false],[true]]', 'ese negocio ya no está disponible; el otro sigue');
    const vp = await SOL.solicitudVista(paz, pre.numero); ok(vp.st === 'sent' && vp.otros.length > 0 && !vp.otros.some((x) => x.id === n7) && vp.categoria === 'servicios-del-hogar', 'ofrece otros negocios y su categoría', vp.otros); await mirar('lo que recibe la pantalla', J([vp.destinos, vp.categoria]));
    // «Lo hacen en tu ciudad» · Un servicio sin subcategoría usa las del negocio que lo vende; si ese negocio tampoco dice ninguna, no se ofrece nadie.
    const suyas = await q(`select id, subcategory_ids as s from businesses where id = any($1::text[])`, [vp.otros.map((x) => x.id)]); ok(suyas.length === vp.otros.length && suyas.every((x) => x.s.includes('NEG-HOGAR-02')), 'los que ofrece hacen ese trabajo', suyas);
    const nada = await sol(paz, 'pre', [[n9, 'sent']]); await estado(n9, 'suspended'); const vn = await SOL.solicitudVista(paz, nada.numero); ok(vn.destinos[0].fue === true && vn.otros.length === 0, 'sin saber qué trabajo es, no ofrece a nadie', vn.otros);
    await S.query(`update service_requests set status = 'cancelled' where id = $1::bigint`, [nada.id]);
    const re = await SOL.solicitudCliente(paz, ven.numero, 'reenviar'); ok(re.ok === false && /Ya no está disponible/.test(re.msg.es) && re.msg.en !== re.msg.es && (await v1(`select status from service_requests where id = $1::bigint`, [ven.id])).status === 'expired', 'no se le vuelve a mandar, y nada cambia', re); await mirar('esa respuesta', J(re));
    await SF.barrerNegociosIdos(); const p7 = await avisos(paz); ok(p7.length === 1 && p7[0].href === `/n/${n7}`, 'quien solo tenía solicitudes: un aviso', p7);

    console.log('Regla 8 · La licencia desde el 360');
    const nora = await persona('Nora'), n8 = await negocio('Con Licencia', { dueno: nora }), jefe = await persona('Equipo');
    const lic = async () => (await v1(`insert into licenses (business_id, kind, title, can, cannot, status, city_id, source, sort) select $1, k.key, k.title, k.can, coalesce(k.cannot, '{}'), 'valid', 'hzl', 'panel', 0 from license_kinds k where not k.alcohol and k.key not in (select kind from licenses where business_id = $1) order by (k.category_id = 'NEG-HOGAR') desc, k.key limit 1 returning id::text`, [n8])).id;
    const ADM = PA('apps/web/lib/admin.ts', { 'next/headers': { cookies: async () => ({ get: () => undefined }), headers: async () => new Map() } }), auditado = [];
    const N = PA('apps/web/app/admin/acciones-negocios.ts', { 'apps/web/lib/admin.ts': { ...ADM, staff: async () => ({ id: jefe, cities: [], puede: () => true }), auditar: async (c, x) => { auditado.push(x); } }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } });
    for (const [que, txt] of [['expired', /ya venció/], ['revoked', /la retiró/]]) {
      const id = await lic(), nota = `Nota interna ${RUN}`, visto = (await v1(`select ${PA('apps/web/lib/licencias-comun.ts', {}).VISTO_LIC_SQL('l')} as v from licenses l where l.id = $1::bigint`, [id])).v, r = await N.licencia(n8, id, que, nota, visto), av = (await avisos(nora, 'biz_licencia_no')).filter((x) => x.ref_id === id);
      ok(r.ok && av.length === 1 && txt.test(av[0].body) && !av[0].body.includes('Nota interna') && av[0].href === `/panel/${n8}/pagina/lic`, `${que === 'expired' ? 'marcada vencida' : 'retirada'}: el negocio recibe su aviso, sin la nota interna`, [r, av]);
      const r2 = await N.licencia(n8, id, que, nota, visto); ok(!r2.ok && (await avisos(nora, 'biz_licencia_no')).filter((x) => x.ref_id === id).length === 1, 'otra vez: no se puede, y no hay otro aviso');
    }
    ok(auditado.length === 2 && !!c4, 'las dos decisiones quedaron en la auditoría');
  } catch (e) { fallas++; console.error('✗', e); } finally {
    if (S) {
      await S.query(`update operations set status = 'cancelled', cancelled_at = now() where business_id = any($1::text[]) and status in ('pending', 'confirmed', 'change_proposed')`, [negocios]).catch((e) => console.error(e.message));
      await S.query(`update rentals set status = 'cancelled' where business_id = any($1::text[]) and status in ('held', 'out')`, [negocios]).catch(() => undefined);
      await S.query(`delete from tickets where operation_id in (select id from operations where business_id = any($1::text[]))`, [negocios]).catch(() => undefined);
      await S.query(`update service_requests set status = 'cancelled' where user_id = any($1::uuid[]) and status in ('sent', 'answered')`, [personas]).catch(() => undefined);
      await S.query(`update businesses set status = 'hidden' where id = any($1::text[])`, [negocios]).catch(() => undefined);
      await S.query('set session_replication_role = origin').catch(() => undefined); S.release();
    }
    await Promise.all(todas.map((p) => p.end()));
  }
  console.log(`\n${fallas ? '✗' : '✓'} negocio-se-fue: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
