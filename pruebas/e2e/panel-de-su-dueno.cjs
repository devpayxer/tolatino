// Lo terminado es de quien tenía el negocio cuando terminó: el panel (listas, detalles, fotos, mensajes, solicitudes de empleo y el archivo de datos) con un negocio que cambia de dueño por el camino real
// (negocio-cambios › ponerDueno). De cada clase, una terminada antes, una viva y una que termina después. Archivos REALES contra la base, con el rol de la app.
// Uso: node pruebas/e2e/panel-de-su-dueno.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('paneldu', 'Local que cambia'), { B, DU, q, q1, persona, crypto } = K, { cargarApp } = require('../lib/ts-servidor.cjs');
  const DBL = K.L('db'), D0 = DBL.db();
  const hex = () => crypto.randomBytes(4).toString('hex'), seq = (() => { let n = 9e8 + Math.floor(Math.random() * 9e7); return () => String(++n); })();
  const al = (abc, n) => Array.from({ length: n }, () => abc[crypto.randomInt(abc.length)]).join(''), codigo = () => `TL-${al('ABCDEFGHJKMNPQRSTUVWXYZ', 3)}-${al('23456789', 4)}`;
  // Nace sin disparadores: cada motor tiene sus reglas y sus pruebas; aquí importa quién la lee después.
  const nace = async (sql, v = []) => { const c = await K.db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); const r = (await c.query(sql, v)).rows[0]; await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw new Error(`${e.message} · ${sql.slice(0, 160)}`); } finally { c.release(); } };
  try {
    await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, DU]);
    const ana = await persona('Zoraida'), beto = await persona('Evaristo');
    const cat = (k) => q(`update businesses set category_id = $2 where id = $1`, [B, k]);
    const plato = await K.plato('Arroz', 'Rice', 1200), SVC = { svc: { es: 'Servicio', en: 'Service' } }, LUGAR = { zip: '18201', street: '9 Oak St', city: 'Hazleton', mi: 1 };
    const DET = { appointment: { ...SVC, rubro: 'belleza' }, table: { area: 'salon' }, visit: { what: 'visita', item: { es: 'Casa', en: 'House' }, item_id: plato, dia: '2026-12-01', min: 600 }, night: { ...SVC, k: 'mesa', item: plato, arrive: 600 },
      party: { ...SVC, svcId: plato, k: 'fijo', g: 20, qty: 1, donde: { k: 'casa', t: LUGAR, mi: 1 }, terms: { cancel: 30 } }, trip: { ...SVC, svcId: plato, k: 'cotiza', adults: 2, kids: 0, quote: true, pickup: { t: LUGAR }, drop: LUGAR }, enrollment: { ...SVC, svcId: plato, item: plato, k: 'clase' }, private_event: { ...SVC } };
    const PRE = { order: '', appointment: 'C-', table: 'R-', visit: 'D-', night: 'N-', party: 'F-', trip: 'V-', enrollment: 'I-', private_event: 'EP-', hold: 'A-', market_order: 'M-', shipment: 'E-', rental: 'T-' };
    /* cu: «antes» (terminada hace 2 días), «viva» o «hoy» (termina ahora). */
    const op = async (kind, cu, o = {}) => { const viva = cu === 'viva', fin = cu === 'antes' ? "now() - interval '2 hours'" : 'now()', num = (o.pre ?? PRE[kind]) + seq();
      const r = await nace(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, details, customer_note, subtotal_cents, total_cents, pay_mode, client_key, is_test, sent_at, confirmed_at, done_at, scheduled_at, party_size, duration_min, night_date, mayoreo, mayoreo_bp)
        values ($1, $2, 'hzl', $3, $4::uuid, $5, $6, $7, $8, $9::jsonb, 'zznota', 2000, 2000, 'none', gen_random_uuid(), true, now() - interval '3 hours', now() - interval '3 hours', ${viva ? 'null' : fin}, now() ${viva ? '+' : '-'} interval '3 hours', 2, 30, (now() at time zone 'America/New_York')::date, $10, case when $10 then 500 end) returning id::text, number as num`,
        [num, kind, B, ana, viva ? 'confirmed' : 'done', o.det ?? null, viva ? o.stage ?? 'accepted' : 'picked_up', o.mode ?? 'pickup', JSON.stringify({ ...(DET[kind] ?? {}), ...o.d }), !!o.mayoreo]);
      if (o.mas) await o.mas(r, viva, cu); return r; };
    const encargo = (clase, mayoreo) => async (r) => { await nace(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until, modo, clase, mayoreo) values ($1::bigint, $2, 'hzl', (now() at time zone 'America/New_York')::date, now(), now(), 'pickup', $3, $4)`, [r.id, B, clase, mayoreo]); };
    const HOY = (await q1(`select (now() at time zone 'America/New_York')::date::text as d`)).d, L = K.L, tiene = (x, n) => JSON.stringify(x ?? null).includes(`"${n}"`);
    /* Cada clase: cómo nace, su categoría, sus listas y su detalle. */
    const C = {
      'un pedido': { c: 'NEG-FOOD', n: (w) => op('order', w), l: async () => [await L('pedidos').pedidosLista(B, 'all', '', null), await L('pedidos').pedidosHoy(B, { h: 'hechos' }), await L('pedidos').pedidosHoy(B, { h: 'cocina' })], d: (x) => L('pedidos').pedidoNegocio(B, x) },
      'un pedido para otro día': { c: 'NEG-FOOD', n: (w) => op('order', w, { mas: encargo('encargo', false) }), l: async () => [await L('encargos-panel').agendaEncargos(B, HOY)], d: (x) => L('pedidos').pedidoNegocio(B, x) },
      'un pedido por mayor': { c: 'NEG-MERC', n: (w) => op('market_order', w, { mayoreo: true, mas: encargo('encargo', true) }), l: async () => [await L('mayoreo').mayoreoPanel(B, false)], d: (x) => L('mayoreo').vistaMayoreo(x, { negocio: B }) },
      'un mandado del mercado': { c: 'NEG-MERC', n: (w) => op('market_order', w, { det: w === 'viva' ? 'preparando' : null }), l: async () => [await L('mercado').mercadoHoy(B)], d: (x) => L('mercado').vistaMercado(x, { negocio: B }) },
      'una cita': { c: 'NEG-BELL', n: (w) => op('appointment', w), l: async () => [await L('citas-panel').citasLista(B, 'all', '', null)], d: (x) => L('citas-panel').citaPanel(B, x, DU) },
      'una mesa': { c: 'NEG-FOOD', n: (w) => op('table', w), l: async () => [await L('reservas').mesasPanel(B, 'es', { estado: 'all' })], d: (x) => L('reservas').mesaDetalle(B, x) },
      'una visita a una propiedad': { c: 'NEG-INMUEBLE', n: (w) => op('visit', w), l: async () => [await L('visitas-inm').visPanel(B)], d: (x) => L('visitas-inm').visDetalle(B, x, DU) },
      'una mesa de la noche': { c: 'NEG-NOCHE', n: (w) => op('night', w), d: (x) => L('noche-reservas').nochePanel(B, x) },
      'una fiesta': { c: 'NEG-FIESTA', n: (w) => op('party', w), d: (x) => L('fiestas-reservas').fiestaPanel(B, x) },
      'un viaje': { c: 'NEG-TRANS', n: (w) => op('trip', w), d: (x) => L('viajes').viajePanel(B, x) },
      'una inscripción': { c: 'NEG-EDU', n: (w) => op('enrollment', w), d: (x) => L('inscripciones').inscDetalle(B, x, DU) },
      'un evento privado': { c: 'NEG-FOOD', n: (w) => op('private_event', w), d: (x) => L('evento-privado').evpPanel(B, x) },
      'un apartado': { c: 'NEG-TIENDA', n: (w) => op('hold', w, { d: { dia: HOY, hora: 600, como: 'local' } }), l: async () => [await L('apartados').apartadosNegocio(B)], d: (x) => L('apartados').apartadoPanel(B, x) },
      'una renta': { c: 'NEG-TIENDA', n: (w) => op('rental', w, { mas: (r, viva, cu) => nace(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method, status, out_at, back_at)
          values ($1::bigint, $2, $3::uuid, 'hzl', $4::bigint, '{"es":"Taladro","en":"Drill"}', 1000, 500, 1, 1000, current_date, current_date + 1, now() + interval '1 day', 'pm_sim_visa_4242', $5, now(), ${viva ? 'null' : cu === 'antes' ? "now() - interval '2 hours'" : 'now()'})`, [r.id, B, ana, plato, viva ? 'out' : 'back']) }), l: async () => [await L('rentas').rentasNegocio(B)], d: (x) => L('rentas').rentaPanel(B, x) },
      'un envío': { c: 'NEG-TIENDA', n: (w) => op('shipment', w, { mas: async (r) => { await nace(`insert into shipments (operation_id, city_id, service, requested_by, business_id, type, what, category, size, when_mode, payer, address_by, prohibited_list_id, prohibited_accepted_at) values ($1::bigint, 'hzl', 'envio', $2::uuid, $3, 'deliver', 'Caja', 'otro', 'box', 'asap', 'business', 'requester', 1, now())`, [r.id, DU, B]);
          await nace(`insert into shipment_parties (operation_id, city_id, role, name, phone_enc, phone_hash, phone_last2) values ($1::bigint, 'hzl', 'counterpart', 'Zoraida Prueba', decode(repeat('ab', 30), 'hex'), repeat('a', 64), '11')`, [r.id]); } }), l: async () => [await L('envios-buscar').enviosPanel(B)], d: (x) => L('reparto-envios').envioDelNegocio(B, x) },
    };
    const mira = async (k, x) => { await cat(C[k].c); const o = {}; if (C[k].l) { const M = await C[k].l(); o.lista = M.some((y) => tiene(y, x.num)); } o.detalle = !!(await C[k].d(x.num)); return o; };
    const si = (o) => Object.values(o).every(Boolean), nada = (o) => !Object.values(o).some(Boolean);

    console.log('Con su dueño');
    for (const k of Object.keys(C)) try { C[k].antes = await C[k].n('antes'); C[k].viva = await C[k].n('viva'); const a = await mira(k, C[k].antes), b = await mira(k, C[k].viva); ok(si(a) && si(b), `${k}: ve la terminada y la viva`, { a, b }); } catch (e) { console.log('ERR', k, String(e.stack).slice(0, 420)); delete C[k]; }

    // Lo que no es una operación, o cuelga de una.
    const unHilo = async (u, ult, sinLeer = 0, ultimo = 'business') => (await nace(`insert into chat_threads (user_id, business_id, city_id, last_at, last_from, last_text, biz_unread, created_at) values ($1::uuid, $2, 'hzl', now() - $3::interval, $5, 'zzhola', $4, now() - interval '5 days') returning id::text`, [u, B, ult, sinLeer, ultimo])).id;
    const caro = await persona('Carola'), dora = await persona('Dorotea'), hCerrado = await unHilo(caro, '2 hours'), hVivo = await unHilo(ana, '2 hours'), hSinLeer = await unHilo(dora, '2 hours', 1, 'user'), hEspera = await unHilo(await persona('Espera'), '2 hours', 0, 'user'), hEsperaFija = await unHilo(await persona('Esperafija'), '2 hours', 0, 'auto'), hViejo = await unHilo(await persona('Viejo'), '40 days', 0, 'user');
    const empleo = async (st) => (await nace(`insert into job_postings (business_id, city_id, title, pay_from_cents, days, start_min, end_min, status, filled_at) values ($1, 'hzl', '{"es":"Cocina","en":"Cook"}', 1500, '{1,2}', 480, 960, $2, ${st === 'filled' ? "now() - interval '2 hours'" : 'null'}) returning id::text`, [B, st])).id;
    const solicita = async (job, st, n) => (await nace(`insert into job_applications (number, job_id, business_id, city_id, user_id, name, experience, days, status, created_at, answered_at) values ($1, $2::bigint, $3, 'hzl', gen_random_uuid(), $4, 1, '{1}', $5, now() - interval '1 day', ${['sent', 'seen'].includes(st) ? 'null' : "now() - interval '2 hours'"}) returning id::text`, [`J-${seq()}`, job, B, n, st])).id;
    const jA = await empleo('live'), jC = await empleo('filled'); await solicita(jA, 'sent', 'Zulma Viva'); await solicita(jA, 'not_selected', 'Zenaida Cerrada'); await solicita(jC, 'interview', 'Zacarias Cubierta');
    const fotoDe = async (kind, id, url) => { const f = crypto.randomUUID(); await nace(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values ($1::uuid, $2, $3, $4, $5::uuid, 'visible', true)`, [f, kind, id, url ?? `/api/medios/privada/${f}`, ana]); return f; };
    const fA = await fotoDe('appointment', C['una cita'].antes.id), fV = await fotoDe('appointment', C['una cita'].viva.id);
    const mesaQr = async (estado) => (await nace(`with m as (insert into salon_mesas (business_id, city_id, nombre, codigo) values ($1, 'hzl', $2, mesa_codigo()) returning id) insert into mesa_cuentas (mesa_id, business_id, city_id, estado, cerrada_at, created_at) select id, $1, 'hzl', $3, ${estado === 'abierta' ? 'null' : "now() - interval '2 hours'"}, now() - interval '3 hours' from m returning id::text`, [B, `M${hex()}`, estado])).id;
    const qA = await mesaQr('pagada'), qV = await mesaQr('abierta');
    const pastel = (await nace(`insert into medida_pasteles (business_id, city_id, nombre, desde_cents, tax_class, porc_min, porc_max, lead_days, cap_dia) values ($1, 'hzl', '{"es":"Pastel","en":"Cake"}', 4500, 'comida_preparada', 10, 40, 2, 3) returning id::text`, [B])).id;
    const medida = async (st) => (await nace(`insert into medidas (pastel_id, business_id, city_id, user_id, nombre, porciones, modo, fecha, para, corte, respond_by, estado, cerrada_at) values ($1::bigint, $2, 'hzl', $3::uuid, '{"es":"Pastel","en":"Cake"}', 12, 'pickup', current_date + 9, now() + interval '9 days', now() + interval '7 days', now() + interval '1 day', $4, ${st === 'pidiendo' ? 'null' : "now() - interval '2 hours'"}) returning id::text`, [pastel, B, ana, st])).id;
    const mA = await medida('retirada'), mV = await medida('pidiendo');
    const evento = async (fin) => { const e = (await nace(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, venue_mode) values ($1, 'hzl', $2, 'musica', '{"es":"Noche","en":"Night"}', current_date, 600, 700, 'rsvp', 'live', now(), 'own') returning id::text`, [`zz-${hex()}`, B])).id;
      const f = (await nace(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date) values ($1::bigint, 'hzl', now() + $2::interval - interval '1 hour', now() + $2::interval, now() + $2::interval - interval '2 hours', current_date) returning id::text`, [e, fin])).id;
      await nace(`insert into rsvps (event_date_id, event_id, city_id, user_id, party, status, hold_until, door_code) values ($1::bigint, $2::bigint, 'hzl', $3::uuid, 2, 'going', now(), $4)`, [f, e, ana, hex().toUpperCase().replace(/[01]/g, 'Z').slice(0, 6)]); await nace(`insert into waitlist (event_date_id, event_id, city_id, user_id, party) values ($1::bigint, $2::bigint, 'hzl', $3::uuid, 2)`, [f, e, ana]); 
      const m = (await nace(`insert into event_tables (event_id, city_id, cfg_key, zone, seats, min_spend_cents, deposit_cents, quantity) values ($1::bigint, 'hzl', 'm1', '{"es":"Mesa","en":"Table"}', 4, 0, 1000, 3) returning id::text`, [e])).id, o = await op('tickets', 'viva', { pre: 'B-', d: { event_id: e, comp_name: 'Zzinvitada' } });
      await nace(`insert into tickets (code, event_id, event_date_id, city_id, table_id, operation_id, price_cents, status) values ($1, $2::bigint, $3::bigint, 'hzl', $4::bigint, $5::bigint, 0, 'valid')`, [codigo(), e, f, m, o.id]); return { e, f }; };
    const eA = await evento('-2 hours'), eV = await evento('2 days');
    const sueltas = async (u) => { const M = L('mensajes'), J = L('jobs'), F = L('fotos-privadas'), E = L('evt-publico'), W = L('espera'), H = (await M.hilosNegocio(B)).hilos.map((x) => x.id);
      await q(`update events set entry = 'tickets' where business_id = $1`, [B]); const vac = async (j) => JSON.stringify((await J.vacantePanel(B, j))?.solicitudes ?? []), espera = async (x) => ((await W.esperaPanel(B, x.e))?.filas.length ?? 0) > 0, mesas = async (x) => JSON.stringify(await L('boletos').ventasPanel(B, x.e, null, true)).includes('Zoraida'), cortes = async (x) => JSON.stringify(await L('boletos-despues').despuesPanel(B, x.e, true)).includes('Zzinvitada');
      const o = { hiloCerrado: H.includes(hCerrado) || !!(await M.conversacionNegocio(B, hCerrado)), solCerrada: (await vac(jA)).includes('Cerrada'), solCubierta: (await vac(jC)).includes('Cubierta'), fotoCita: (await F.permisoFotoPrivada(D0, fA, { userId: u })).ok, mesaQr: !!(await L('mesa-qr-panel').cuentaDelNegocio(B, qA)), pastel: !!(await L('medida-panel').medidaPanel(B, mA)), rsvp: (await E.ultimosRsvp(eA.e, 20, B)).length > 0, espera: await espera(eA), mesaEvento: await mesas(eA), cortesia: await cortes(eA) };
      const v = { hiloVivo: H.includes(hVivo) && !!(await M.conversacionNegocio(B, hVivo)), hiloSinLeer: H.includes(hSinLeer), solViva: (await vac(jA)).includes('Viva'), fotoViva: (await F.permisoFotoPrivada(D0, fV, { userId: u })).ok, mesaAbierta: !!(await L('mesa-qr-panel').cuentaDelNegocio(B, qV)), pastelVivo: !!(await L('medida-panel').medidaPanel(B, mV)), rsvpVivo: (await E.ultimosRsvp(eV.e, 20, B)).length > 0, esperaViva: await espera(eV), mesaEventoViva: await mesas(eV), cortesiaViva: await cortes(eV) };
      return { o, v }; };
    await cat('NEG-FOOD'); await q(`update chat_threads set biz_unread = 1 where id = $1::bigint`, [hSinLeer]);
    { const s = await sueltas(DU); ok(si(s.o) && si(s.v), 'mensajes, empleos, fotos, mesas, pasteles y eventos: lo ve todo', s); }

    console.log('Cambia de dueño');
    const NU = await persona('Nueva'); await DBL.tx((c) => L('negocio-cambios').ponerDueno(c, B, NU, 'transfer', null)); await new Promise((r) => setTimeout(r, 50));
    for (const k of Object.keys(C)) { const a = await mira(k, C[k].antes), b = await mira(k, C[k].viva); ok(nada(a), `${k}: la terminada de antes no le sale`, a); ok(si(b), `${k}: la viva sí, para atenderla`, b); }
    { await cat('NEG-FOOD'); await q(`update chat_threads set biz_unread = 1 where id = $1::bigint`, [hSinLeer]); const s = await sueltas(NU);
      for (const [k, v] of Object.entries(s.o)) ok(!v, `lo cerrado de antes no le sale · ${k}`); for (const [k, v] of Object.entries(s.v)) ok(v, `lo que sigue vivo, sí · ${k}`); }
    { const X = L('datos/exportar').datosDeNegocio(B), lee = async (n) => { const x = X.find((y) => y.nombre === n), c = await K.db.connect(); try { return (await c.query(x.sql, x.args)).rows; } finally { c.release(); } }, O = await lee('operaciones'), f = (x) => O.find((y) => y.numero === x.num), a = f(C['una cita'].antes), v = f(C['una cita'].viva);
      ok(a && !a.cliente && !a.nota_del_cliente && v?.cliente, 'su archivo: la de antes cuenta, sin el nombre; la viva lo lleva', { a: a?.cliente, v: v?.cliente }); }

    console.log('Lo que llega por otro lado');
    { const M = L('mensajes'), v = async (h) => (await M.hilosNegocio(B)).hilos.some((x) => x.id === h);
      ok((await v(hEspera)) && (await v(hEsperaFija)) && !(await v(hViejo)) && !!(await M.conversacionNegocio(B, hEspera)), 'a quien nadie le contestó, sí lo ve, hasta 30 días');
      const viejo = C['un pedido'].antes, vivo = C['un pedido'].viva, hoyP = await op('order', 'hoy'), fila = () => q1(`select last_at, blocked_at, assigned_user_id as a, phone_shared_at as tel from chat_threads where id = $1::bigint`, [hCerrado]), f0 = JSON.stringify(await fila());
      ok(!(await M.puedeEscribirle(B, viejo.num)) && !(await M.abrirHiloDe(B, viejo.num)).ok && (await M.puedeEscribirle(B, vivo.num)) && (await M.puedeEscribirle(B, hoyP.num)), 'por algo de antes no le escribe; por lo que sigue o lo suyo, sí');
      await q(`update businesses set phone = '+15705550199' where id = $1`, [B]); const R = [await M.enviarNegocio(B, 'Prueba', NU, hCerrado, 'hola de nuevo'), await M.compartirTelefono(B, NU, hCerrado), await M.asignarHilo(B, hCerrado, NU), await M.bloquearHilo(B, NU, hCerrado, true)];
      ok(R.every((x) => !x.ok) && JSON.stringify(await fila()) === f0 && (await M.conversacionNegocio(B, hCerrado)) === null, 'ni contesta, comparte, asigna o bloquea una conversación de antes: no se le abre', R);
      const r = await M.enviarNegocio(B, 'Prueba', NU, hEspera, 'Ya te contesto'); ok(r.ok, 'y a quien esperaba respuesta se la da', r);
      // La consulta de Profesionales, con su misma regla.
      await cat('NEG-PRO'); const pa = await op('appointment', 'antes', { d: { rubro: 'pro' } }), ph = await op('appointment', 'hoy', { d: { rubro: 'pro' } }); ok(!(await M.puedeEscribir({ negocio: B }, B, pa.num)) && (await M.puedeEscribir({ negocio: B }, B, ph.num)), 'tampoco por una consulta de antes'); await cat('NEG-FOOD'); }
    { const AL = L('alergia-pedido'), PE = L('pedidos'), pone = async (o) => { await nace(`insert into operation_allergies (operation_id, city_id, user_id, alergenos, nota) values ($1::bigint, 'hzl', $2::uuid, '{mani}', 'zzalergia')`, [o.id, ana]);
        await nace(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, held_at, captured_at, simulated) values ($1::bigint, $2::uuid, $3, 'hzl', 'full', 'card', $4, 2000, 2000, 0, 'captured', now(), now(), true)`, [o.id, ana, B, `pi_sim_pd_${hex()}${seq()}`]); };
      const a = C['un pedido'].antes, v = C['un pedido'].viva; await pone(a); await pone(v); const r = async (o) => [!!(await AL.peticionDe(o.id, { negocio: B, persona: NU })), !!(await PE.quedaDelPedido(B, o.num))].join(), x = [await r(a), await r(v)];
      ok(x[0] === 'false,false' && x[1] === 'true,true', 'ni la alergia ni el dinero de un pedido de antes; de uno que sigue, sí', x); }
    { const t = await op('appointment', 'hoy'); await nace(`update operations set status = 'expired', status_detail = 'sinmarcar', done_at = null, answered_at = now() - interval '3 hours', scheduled_at = now() + interval '1 second' where id = $1::bigint`, [t.id]);
      const u = await op('appointment', 'hoy'); await nace(`update operations set status = 'expired', status_detail = 'sinmarcar', done_at = null, answered_at = now() - interval '3 hours', scheduled_at = now() - interval '1 hour' where id = $1::bigint`, [u.id]); await cat('NEG-BELL');
      ok(!!(await L('citas-panel').citaPanel(B, t.num, NU)) && !(await L('citas-panel').citaPanel(B, u.num, NU)), 'una cita que nadie marcó es de quien la tenía a su hora'); await cat('NEG-FOOD'); }
    { const sol = async (o, modo, rubro, veh) => { const n = `${modo === 'em' ? 'E' : 'P'}-${seq()}`, s = await nace(`insert into service_requests (number, mode, rubro, category_id, city_id, user_id, form, respond_by, status, operation_id, accepted_business_id) values ($1, $2, $3, $4, 'hzl', $5::uuid, $6::jsonb, now() - interval '2 days', $7, $8::bigint, $9) returning id::text`,
          [n, modo, rubro, rubro === 'auto' ? 'NEG-AUTO' : 'NEG-HOGAR', ana, JSON.stringify({ svc: SVC.svc, nota: 'zznota', veh: { t: 'Honda zzveh' } }), modo === 'em' ? 'taken' : 'used', o.id, modo === 'em' ? B : null]);
        await nace(`insert into request_targets (request_id, business_id, status, reply, answered_at, notified_at) values ($1::bigint, $2, $3, '{}', now() - interval '2 days', now() - interval '2 days')`, [s.id, B, modo === 'em' ? 'taken' : 'used']); return n; };
      const det = { d: { rubro: 'auto' } }, aO = await op('appointment', 'antes', det), vO = await op('appointment', 'viva', det), hO = await op('appointment', 'hoy', det), S = L('solicitudes'), ve = (x) => /zznota|zzveh|Zoraida/.test(JSON.stringify(x ?? null));
      const p = [], e = []; for (const o of [aO, vO, hO]) { p.push(await sol(o, 'pre', 'auto')); e.push(await sol(o, 'em', 'auto')); }
      const R = (await S.solicitudesRespondidas(B)).filas, P = [], E = []; for (const n of p) P.push([ve(await S.solicitudPanel(B, n)), ve(R.find((x) => x.numero === n))].join()); for (const n of e) E.push(ve(await S.emergenciasPanel(B, n)));
      ok(P[0] === 'false,false' && P[1] === 'true,true' && P[2] === 'true,true' && E.join() === 'false,true,true', 'la solicitud de un trabajo de antes no dice de quién es; la de uno que sigue o suyo, sí', { P, E }); }

    console.log('Lo que termina quien llega');
    for (const k of Object.keys(C)) { const x = await C[k].n('hoy'); const o = await mira(k, x); ok(si(o), `${k}: lo suyo, como siempre`, o); }

    console.log('Un trabajo de antes con garantía vigente');
    { await cat('NEG-HOGAR'); const GA = L('garantia-reclamo'), CP = L('citas-panel'), hogar = (meses, dias) => op('appointment', 'antes', { d: { rubro: 'hogar', casa: { tenure: 'own' } }, mas: async (r) => { await nace(`update operations set done_at = now() - make_interval(days => $2), customer_note = 'zznota' where id = $1::bigint`, [r.id, dias]); if (meses) await nace(`insert into operation_warranties (operation_id, business_id, city_id, subcategory_id, months, covers, excludes) select o.id, o.business_id, 'hzl', (select id from subcategories limit 1), $2, '{}', '{}' from operations o where o.id = $1::bigint`, [r.id, meses]); } });
      const con = await hogar(6, 20), venc = await hogar(1, 60), sin = await hogar(0, 20), g = await GA.garantiaDeAntes(B, con.num), claves = Object.keys(g ?? {}).sort().join();
      ok(g?.numero === con.num && g.meses === 6 && g.svc.es === 'Servicio' && g.hasta > g.hecho && claves === 'cubre,hasta,hecho,meses,noCubre,numero,svc', 'dice qué se hizo, cuándo y hasta cuándo cubre, y nada más', g);
      ok((await CP.citaPanel(B, con.num, NU)) === null && !(await GA.garantiaDeAntes(B, venc.num)) && !(await GA.garantiaDeAntes(B, sin.num)) && !(await GA.garantiaDeAntes('barberia-0', con.num)), 'el resto del detalle, no; ni con la garantía vencida, ni sin ella, ni a otro negocio');
      const F = (await CP.citasLista(B, 'all', '', null)).filas, f = F.find((x) => x.numero === con.num); ok(f && f.who === 'Cliente' && !f.con && !f.dep && !F.some((x) => [venc.num, sin.num].includes(x.numero)), 'sale en la lista, sin decir quién', f);
      ok((await CP.citasLista(B, 'all', con.num, null)).filas.length === 1 && !(await CP.citasLista(B, 'all', 'Zoraida', null)).filas.some((x) => x.numero === con.num), 'se busca por su número, no por el nombre');
      const mia = await op('appointment', 'hoy', { d: { rubro: 'hogar' } }); ok((await GA.garantiaDeAntes(B, mia.num)) === null && !!(await CP.citaPanel(B, mia.num, NU)), 'lo suyo se abre como siempre'); await cat('NEG-FOOD'); }

    console.log('Lo que se queda con el negocio');
    { await cat('NEG-SALUD'); const s = await op('appointment', 'antes', { d: { rubro: 'salud' } }); ok(!!(await L('citas-panel').citaPanel(B, s.num, NU)), 'la cita de un consultorio: su historia sigue ahí'); await cat('NEG-FOOD'); }
    { const r = await C['una renta'].n('antes'); await nace(`update rentals set damage_status = 'asked', damage_cents = 100, damage_asked_at = now() where operation_id = $1::bigint`, [r.id]); ok(!!(await L('rentas').rentaPanel(B, r.num)), 'una renta devuelta con un daño por decidir'); }
    { const t = (await q1(`select antes_del_dueno($1, now() - interval '1 hour') as a, antes_del_dueno($1, now()) as b, antes_del_dueno($1, null) as c`, [B])); ok(t.a === true && t.b === false && t.c === false, 'la regla: por el momento en que terminó, y sin fecha no se esconde', t); }
  } catch (e) { fallas++; console.log('✗ se cortó:', e); }
  await K.fin(fallas); console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
