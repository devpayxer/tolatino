// 25 dic (Seguridad · S-147) · El aparato que está fuera de la puerta, en el resto del panel. Las acciones y las páginas reales, con sesiones y aparatos reales:
//   1. un evento publicado: solo los textos y las fotos; ni fecha, hora, lugar, entrada, precios, cupo ni edad; y ninguna acción que toque a un cliente o dinero (Eventos, patrocinio y Noche);
//   2. Noche: el dado de baja no marca llegadas ni recibe quién va; el que espera y el de un local sin aparatos registrados siguen igual;
//   3. los teléfonos de la puerta (nombres, aparato y motivo) no le llegan.
// Precondiciones propias (corre dos veces seguidas): su negocio, sus personas, su evento y sus reservas.
// Uso: node pruebas/e2e/puerta-aparato-fuera.cjs   (la base y el servidor de pruebas arriba). PRUEBAS_CAPTURAS=<carpeta> guarda las capturas.
const ENT = require('../lib/entorno.cjs');
const path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const P = panelAcciones(), { q1 } = P, B = ENT.B, CAP = process.env.PRUEBAS_CAPTURAS || '';
const IPH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
process.env.PASSKEY_RP_ID ||= 'localhost'; process.env.PASSKEY_ORIGENES ||= new URL(B).origin; // las acciones corren aquí: las mismas llaves que el servidor de pruebas
let malas = 0; const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
const crudo = async (fn) => { const k = await P.db.connect(); try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
// Una persona en un aparato: su sesión (con la marca y cómo se presentó), desde hace `min` minutos.
const en = async (uid, ua, min = 0) => {
  const dev = crypto.randomUUID(), tk = await P.sesion(uid);
  await crudo((k) => k.query(`update sessions set device = $2, user_agent = $3, created_at = now() - make_interval(mins => $4) where id = (select x.id from sessions x where x.user_id = $1 order by x.created_at desc limit 1)`, [uid, dev, ua, min]));
  return { uid, tk, dev, ua };
};
const usa = (a) => { P.jar.tl_s = a.tk; P.jar.tl_dev = a.dev; };
const NOCHE = `((now() at time zone 'America/New_York') - interval '6 hours')::date`;
(async () => {
  let br, N, N2;
  try {
    const u = {}; for (const k of ['Ana', 'Cli', 'Ber', 'Leo', 'Eva', 'Luz']) u[k] = await P.persona(k);
    const local = async (dueno, n) => { const id = (await P.negocio('NEG-NOCHE', dueno, n)).id;
      await q1(`update businesses set owner_user_id = $2, modules_on = array(select distinct x from unnest(modules_on || array['eventos','svc']) x) where id = $1 returning id`, [id, dueno]);
      await P.db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]); return id; };
    N = await local(u.Ana, 'Sala Prueba Fuera'); N2 = await local(u.Ber, 'Sala Prueba Sin Aparatos');
    const VE = P.accion('app/panel/acciones-eventos'), PT = P.accion('app/panel/acciones-puerta'), AN = P.accion('app/panel/acciones-noche'), EV = P.accion('lib/evt'), AP = P.accion('app/(puerta)/puerta/acciones'), AD = P.accion('lib/puerta-aparatos');
    for (const [k, partes] of [['Leo', '{ord,evt,cat}'], ['Eva', '{ord,evt}'], ['Luz', '{ord,evt}']]) await crudo((c) => c.query(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2, 'staff', $3, $4, 'active')`, [N, u[k], k + ' Prueba', partes]));
    const casa = await en(u.Ana, WIN, 3000), iph = await en(u.Ana, IPH, 50), berta = await en(u.Ber, IPH);
    const [ev, f] = await crudo(async (k) => {
      const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, kind, span_days, min_age, id_required, rsvp_capacity, party_max)
        values ($1, 'hzl', $2, 'noche', '{"es":"Noche de fuera","en":"Outside night"}', (now() at time zone 'America/New_York')::date + 3, 1200, 1320, 'rsvp', 'live', now(), 'single', 1, 21, false, 50, 4) returning id::text`, ['s147-' + crypto.randomBytes(5).toString('hex'), N])).rows[0].id;
      const d = (await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, day_index) values ($1::bigint, 'hzl', now() - interval '10 minutes', now() + interval '4 hours', now() - interval '20 minutes', (now() at time zone 'America/New_York')::date, 0) returning id::text`, [e])).rows[0].id;
      await k.query(`insert into media (owner_kind, owner_id, url, w, h, status, sort, uploaded_by) values ('event', $1, '/media/prueba-s147-' || $1 || '.jpg', 800, 1000, 'visible', 1, $2)`, [e, u.Ana]);
      return [e, d];
    });
    let cod = 5000 + crypto.randomInt(4000);
    const reserva = async (neg, k, st = 'confirmed') => { const num = `N-${crypto.randomInt(1e8, 2 ** 31)}`, code = String(++cod);
      await crudo((c) => c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, night_date, party_size, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, door_code, confirmed_at, sent_at, respond_by)
        values ($1, 'night', 'hzl', $2, $3, $4, ${NOCHE}, 4, jsonb_build_object('k', $5::text, 'item', '0', 'hold', 30, 'cut', 360, 'cover_cents', 0, 'svc', '{"es":"Mesa de prueba","en":"Test table"}'::jsonb,
          'arrive', (extract(epoch from (now() at time zone 'America/New_York') - (${NOCHE} + time '12:00')) / 60)::int), 0, 0, 0, 'app', gen_random_uuid(), true, $6, now(), now(), now() + interval '30 minutes')`, [num, neg, u.Cli, st, k, code])); return { num, code }; };
    const det = (n) => q1(`select details as d from operations where number = $1`, [n]).then((x) => x.d);

    // El iPhone de Ana abre la puerta, lo pierde y lo da de baja desde su computadora. El teléfono nuevo espera.
    usa(iph); const s = await PT.evtPuertaAbrir(N, f, 'Principal'); ok(s.ok, 'Ana abre la puerta en su iPhone', s);
    usa(casa); let r = await PT.evtPuertaRevocar(N, s.sesion, 'Se lo robaron en el taxi'); ok(r.ok, 'y lo da de baja desde su computadora', r);
    const nuevo = await en(u.Ana, IPH);

    console.log('1 · El evento publicado');
    const form = async () => ({ ...(await EV.eventoPanel(N, ev)).d }), fila = () => q1(`select min_age as edad, id_required as id, entry as entrada, rsvp_capacity as cupo, title->>'es' as t, description->>'es' as des, pending from events where id = $1::bigint`, [ev]);
    const d0 = await form();
    for (const [a, q] of [[iph, 'el dado de baja'], [nuevo, 'el que espera']]) {
      usa(a); const antes = await fila();
      for (const [c, n] of [[{ edad: 0, pideId: false }, 'la edad'], [{ cupo: 900 }, 'el cupo'], [{ cupo: 0 }, 'el cupo a «sin límite»'], [{ entrada: 'free' }, 'la entrada'], ...(a !== iph ? [] : [[{ dia: new Date(Date.parse(d0.dia + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10) }, 'el día'], [{ h0: d0.h0 + 60 }, 'la hora'], [{ donde: 'other', lugar: 'Otro sitio', dir: '1 Main St', cp: '18201' }, 'el lugar']])]) {
        r = await VE.evtGuardar(N, ev, { ...d0, ...c, desc: { es: 'No debe quedar', en: '' } }, false); const y = await fila();
        ok(!r.ok && /fuera de la puerta/.test(r.mensaje.es) && /off this business/.test(r.mensaje.en) && JSON.stringify(y) === JSON.stringify(antes), `${q} no cambia ${n}, y no se guarda nada`, [r, y]);
      }
      r = await VE.evtGuardar(N, ev, { ...d0, pideId: true, ...(a === iph ? { personas: 9, contar: !d0.contar } : {}), desc: { es: `Texto nuevo de ${q}`, en: '' } }, false); const y = await fila();
      ok(r.ok && y.des === `Texto nuevo de ${q}` && y.id === false && y.edad === 21 && y.cupo === 50 && !y.pending && (a !== iph || (await form()).personas === d0.personas && (await form()).contar === d0.contar), `${q} sí cambia lo demás, y «pide ID» se queda como estaba`, [r, y]);
    }
    usa(casa); r = await VE.evtGuardar(N, ev, { ...(await form()), cupo: 60 }, false); ok(r.ok && (await fila()).cupo === 60, 'la computadora de siempre cambia el cupo', r);

    // De varios días: el aforo por día hace de cupo en la puerta.
    await crudo((k) => k.query(`update events set kind = 'span', span_days = 2, day_cap = 100 where id = $1::bigint`, [ev])); const dv = await form(), tope = async () => (await q1(`select day_cap as n from events where id = $1::bigint`, [ev])).n;
    usa(iph); r = await VE.evtGuardar(N, ev, { ...dv, dcap: 5000 }, false); ok(dv.dcap === 100 && !r.ok && /fuera de la puerta/.test(r.mensaje.es) && await tope() === 100, 'de varios días, el dado de baja no cambia el aforo por día', r);
    r = await VE.evtGuardar(N, ev, { ...dv, desc: { es: 'Dos noches seguidas', en: '' } }, false); ok(r.ok && await tope() === 100 && (await fila()).des === 'Dos noches seguidas', 'y lo demás sí', r);

    // Más fechas es más gente: ni pasar a varios días o a serie, ni alargarla, ni correrla, ni volver a poner una saltada.
    r = await VE.evtGuardar(N, ev, { ...dv, span: 5 }, false); ok(!r.ok && /la duración/.test(r.mensaje.es) && /the duration/.test(r.mensaje.en), 'de varios días, no se añaden días', r);
    const evS = await crudo(async (k) => { const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, kind, rep, span_days, min_age, id_required, rsvp_capacity, party_max)
        values ($1, 'hzl', $2, 'noche', '{"es":"Noche que se repite","en":"Repeating night"}', (now() at time zone 'America/New_York')::date + 5, 1200, 1320, 'rsvp', 'live', now(), 'single', null, 1, 21, true, 50, 4) returning id::text`, ['s147c-' + crypto.randomBytes(5).toString('hex'), N])).rows[0].id;
      await k.query(`insert into media (owner_kind, owner_id, url, w, h, status, sort, uploaded_by) values ('event', $1, '/media/prueba-s147c-' || $1 || '.jpg', 800, 1000, 'visible', 1, $2)`, [e, u.Ana]); return e; });
    const dS = async () => ({ ...(await EV.eventoPanel(N, evS)).d }), mas = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), u0 = await dS(), dw = new Date(u0.dia + 'T12:00:00Z').getUTCDay(), serie = { k: 'w', days: [dw], n: 4, skip: [] };
    const niega = async (x, m) => { usa(iph); const y = await VE.evtGuardar(N, evS, x, false); ok(!y.ok && /cuántas fechas/.test(y.mensaje.es), m, y); };
    await niega({ ...u0, rep: serie }, 'un evento de un día no pasa a serie'); await niega({ ...u0, span: 3 }, 'ni a varios días');
    await niega({ ...u0, dia: mas(u0.dia, 1) }, 'ni cambia de día');
    // La serie, ya publicada, con su tercera fecha saltada.
    await crudo((k) => k.query(`update events set pending = null, pending_status = null, pending_at = null, kind = 'series', rep = $2::jsonb where id = $1::bigint`, [evS, JSON.stringify(serie)])); await P.db.query(`select evt_sincronizar_fechas($1::bigint)`, [evS]);
    usa(casa); r = await VE.evtSaltar(N, evS, (await q1(`select id::text from event_dates where event_id = $1::bigint and serie_dia = $2::date`, [evS, mas(u0.dia, 14)]))?.id, true); ok(r.ok, 'la computadora de siempre salta una fecha', r);
    const s0 = await dS(), salta = await q1(`select id::text, status as st from event_dates where event_id = $1::bigint and serie_dia = $2::date`, [evS, mas(u0.dia, 14)]), viva = await q1(`select id::text from event_dates where event_id = $1::bigint and serie_dia = $2::date`, [evS, mas(u0.dia, 7)]);
    await niega({ ...s0, rep: { ...s0.rep, n: 12 } }, 'una serie no se alarga'); await niega({ ...s0, rep: { ...s0.rep, days: [dw, (dw + 1) % 7] } }, 'ni suma otro día de la semana'); await niega({ ...s0, dia: mas(s0.dia, 28) }, 'ni se corre para abrir fechas nuevas'); await niega({ ...s0, rep: { ...s0.rep, skip: [] } }, 'ni pierde lo saltado');
    usa(iph); r = await VE.evtSaltar(N, evS, salta?.id, false); ok(salta?.st === 'skipped' && !r.ok, 'ni se vuelve a poner una fecha saltada', [salta, r]);
    r = await VE.evtSaltar(N, evS, viva.id, true); ok(!r.ok && (await q1(`select status as st from event_dates where id = $1::bigint`, [viva.id])).st === 'scheduled', 'ni se salta una fecha', r);
    r = await VE.evtGuardar(N, evS, { ...(await dS()), desc: { es: 'Cada semana, otro DJ', en: '' } }, false); ok(r.ok, 'y lo demás de la serie se guarda', r);
    usa(casa); r = await VE.evtSaltar(N, evS, salta?.id, false); ok(r.ok, 'la computadora de siempre la vuelve a poner', r); r = await VE.evtGuardar(N, evS, { ...(await dS()), rep: { ...(await dS()).rep, n: 5 } }, false); ok(r.ok, 'y alarga la serie', r);

    // Un aumento que To'Latino devolvió o no aprobó (o que esperaba revisión y el negocio ya se publica solo) no sale desde fuera: reenviarlo es como cambiarlo.
    const VI = async () => (await EV.eventoPanel(N, evS)), cuantas = async () => (await q1(`select count(*)::int as n from event_dates where event_id = $1::bigint and status = 'scheduled'`, [evS])).n;
    const deja = async (st, n = 12) => { const v = (await VI()).vivo, x = Object.fromEntries(['dia', 'h0', 'h1', 'puertas', 'donde', 'lugar', 'dir', 'cp', 'edad', 'entrada', 'boletos', 'mesas', 'extras', 'span', 'dh', 'dcap'].map((k) => [k, v[k]]));
      await crudo((k) => k.query(`update events set pending = $2::jsonb, pending_status = $3, pending_at = now(), pending_note = 'Falta algo' where id = $1::bigint`, [evS, JSON.stringify({ ...x, rep: { ...v.rep, n } }), st])); };
    const pend = async () => q1(`select pending_status as st, pending->'rep'->>'n' as n, description->>'es' as des from events where id = $1::bigint`, [evS]);
    for (const st of ['changes', 'rejected']) {
      await deja(st); usa(iph); r = await VE.evtGuardar(N, evS, await dS(), false); let y = await pend(); ok(!r.ok && y.st === st && y.n === '12', `un aumento ${st} no se reenvía desde fuera`, [r, y]);
      r = await VE.evtGuardar(N, evS, { ...(await VI()).vivo, desc: { es: `Texto con ${st}`, en: '' } }, false); y = await pend(); ok(r.ok && y.des === `Texto con ${st}` && y.st === st && y.n === '12', 'lo demás sí, y el aumento devuelto sigue guardado', [r, y]);
    }
    const n0 = await cuantas(); await crudo((k) => k.query(`insert into event_organizers (business_id, city_id, verified_at) values ($1, 'hzl', now()) on conflict (business_id) do update set verified_at = now()`, [N]));
    for (const st of ['rejected', 'review']) { await deja(st); usa(iph); r = await VE.evtGuardar(N, evS, await dS(), false); ok(!r.ok && await cuantas() === n0, `negocio verificado: un aumento ${st} no se publica desde fuera`, [r, n0, await cuantas()]); }
    await deja('rejected'); usa(casa); r = await VE.evtGuardar(N, evS, await dS(), false); ok(r.ok && r.envio === 'cambio_publicado' && await cuantas() > n0, 'la computadora de siempre lo reenvía y se publica', [r, n0, await cuantas()]);
    await crudo((k) => k.query(`update event_organizers set verified_at = null where business_id = $1`, [N])); await deja('rejected', 20);

    // Con boletos: ni cuántos hay, ni otro boleto, ni las mesas, ni el aforo por día. El nombre y el precio, sí.
    const tcfg = [{ id: 't1', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 2000, cap: 100, off: false }], mcfg = [{ id: 'm1', z: { es: 'Balcón', en: 'Balcony' }, seats: 4, min: 12000, dep: 4000, cap: 3 }];
    const evT = await crudo(async (k) => { const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, kind, span_days, min_age, id_required, tickets_cfg, tables_cfg, party_max)
        values ($1, 'hzl', $2, 'noche', '{"es":"Noche con boletos","en":"Ticketed night"}', (now() at time zone 'America/New_York')::date + 4, 1200, 1320, 'tickets', 'live', now(), 'single', 1, 21, true, $3, $4, 4) returning id::text`, ['s147b-' + crypto.randomBytes(5).toString('hex'), N, JSON.stringify(tcfg), JSON.stringify(mcfg)])).rows[0].id;
      await k.query(`insert into media (owner_kind, owner_id, url, w, h, status, sort, uploaded_by) values ('event', $1, '/media/prueba-s147b-' || $1 || '.jpg', 800, 1000, 'visible', 1, $2)`, [e, u.Ana]); return e; });
    const formT = async () => ({ ...(await EV.eventoPanel(N, evT)).d }), cfgT = async () => JSON.stringify(await q1(`select tickets_cfg as t, tables_cfg as m, pending from events where id = $1::bigint`, [evT])), t0 = await formT(), c0 = await cfgT();
    usa(iph);
    for (const [c, n] of [[{ boletos: [{ ...t0.boletos[0], cap: 5000 }] }, 'cuántos boletos hay'], [{ boletos: [...t0.boletos, { ...t0.boletos[0], id: 't2' }] }, 'otro boleto más'], [{ boletos: [{ ...t0.boletos[0], p: 100 }] }, 'el precio de un boleto'], [{ mesas: [{ ...t0.mesas[0], cap: 30 }] }, 'cuántas mesas'], [{ mesas: [{ ...t0.mesas[0], seats: 20 }] }, 'las personas de una mesa']]) {
      r = await VE.evtGuardar(N, evT, { ...t0, ...c }, false); ok(!r.ok && /las cantidades de boletos/.test(r.mensaje.es) && /ticket quantities/.test(r.mensaje.en) && await cfgT() === c0, `con boletos, el dado de baja no cambia ${n}`, r); }
    r = await VE.evtGuardar(N, evT, { ...t0, desc: { es: 'Con DJ invitado', en: '' } }, false); ok(r.ok && await cfgT() === c0, 'y el texto sí', r);
    usa(casa); r = await VE.evtGuardar(N, evT, { ...(await formT()), boletos: [{ ...(await formT()).boletos[0], cap: 137 }] }, false); ok(r.ok && /137/.test(await cfgT()), 'la computadora de siempre cambia la cantidad', r);

    // Lo que toca a un cliente o dinero no se hace desde ahí, y no se mueve nada.
    const PEV = P.accion('app/panel/acciones-patrocinio-evento'), fT = (await crudo((k) => k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, day_index)
      select id, city_id, (start_date + interval '20 hours') at time zone 'America/New_York', (start_date + interval '22 hours') at time zone 'America/New_York', (start_date + interval '19 hours') at time zone 'America/New_York', start_date, 0 from events where id = $1::bigint
      on conflict do nothing returning id::text`, [evT]))).rows[0]?.id ?? (await q1(`select id::text from event_dates where event_id = $1::bigint limit 1`, [evT])).id;
    const foto = async () => JSON.stringify([await q1(`select status, tickets_cfg, line_up from (select e.status, e.tickets_cfg, e.updated_at as line_up from events e where e.id = $1::bigint) z`, [evT]), await q1(`select starts_at, ends_at, status, to_jsonb(d) as x from event_dates d where id = $1::bigint`, [fT]),
      await q1(`select modules_on from businesses where id = $1`, [N]), await q1(`select count(*)::int as n from audit_entries where target_id = $1`, [N]), await q1(`select count(*)::int as n from discount_codes where event_id = $1::bigint`, [evT])]);
    const dMas = mas(t0.dia, 2), cierra = async (L, re, rn, q, antes, fn) => { const z = []; for (const [n, f] of L) { const y = await f(); if (!(y && !y.ok && re.test(y.mensaje?.es ?? '') && rn.test(y.mensaje?.en ?? ''))) z.push([n, y]); }
      ok(!z.length && await fn() === antes, `${q}: ninguna de las ${L.length} acciones, dice desde dónde sí y no cambia nada`, z); };
    const deEventos = [['modulo apagar', () => VE.evtModulo(N, false)], ['modulo encender', () => VE.evtModulo(N, true)], ['codigo', () => VE.evtCodigoCrear(N, evT, { code: 'FUERA10', kind: 'pct', value: 10, usos: 5 })], ['codigo cambiar', () => VE.evtCodigoCambiar(N, '1', false)], ['reenviar', () => VE.evtReenviar(N, 'T-1')],
      ['quitar cortesia', () => VE.evtQuitarCortesia(N, 'T-1')], ['devolver', () => VE.evtDevolver(N, 'T-1', ['x'], crypto.randomUUID())], ['avisar lista', () => VE.evtAvisarLista(N, evT)], ['pausar', () => VE.evtPausar(N, evT, true)], ['reanudar', () => VE.evtPausar(N, evT, false)], ['mover', () => VE.evtMover(N, fT, { dia: dMas, h0: 1200, h1: 1320 })],
      ['cancelar', () => VE.evtCancelar(N, evT, 'event', null, 'otro', 'Prueba desde fuera')], ['avisar', () => VE.evtAvisar(N, evT, 'Aviso que no debe salir')], ['artista', () => VE.evtArtista(N, fT, 'Otro DJ')], ['saltar', () => VE.evtSaltar(N, evT, fT, true)],
      ['patrocinar', () => PEV.pevComprar(N, evT, { dur: 'week', desde: 'hoy', pm: 'x', renovar: false, clave: crypto.randomUUID() })], ['avísame', () => PEV.pevAvisame(N, evT)], ['renovar solo', () => PEV.pevRenovarSolo(N, evT, '1', true)], ['aceptar precio', () => PEV.pevAceptarPrecio(N, evT, '1', 1)], ['terminar', () => PEV.pevTerminar(N, evT, '1')]];
    const REB = [/dado de baja .*Hazlo desde otro aparato tuyo/, /removed .*another device of yours/], RES = [/todavía no está aprobado .*Hazlo desde otro aparato tuyo.* o pide permiso/, /not approved yet .*another device of yours.* or ask for permission/];
    usa(iph); await cierra(deEventos, ...REB, 'Eventos · el dado de baja (el dueño)', await foto(), foto);
    // El dueño en su teléfono nuevo no se queda fuera: con su llave de antes, la usa ahí mismo; sin ella, o si la llave vive solo en el teléfono perdido, sigue.
    const kid = (await crudo((k) => k.query(`insert into passkeys (user_id, city_id, credential_id, public_key, name, rp_id, device_type, backed_up, created_at) values ($1, 'hzl', $2, decode(repeat('ab', 77), 'hex'), 'iPhone de Ana', $3, 'multiDevice', true, now() - interval '30 days') returning id::text`, [u.Ana, crypto.randomBytes(24).toString('base64url'), new URL(B).hostname]))).rows[0].id;
    const llave = (x) => crudo((k) => k.query(`update passkeys set ${x} where id = $1::bigint`, [kid])), CL = [/con tu llave de acceso: entra aquí mismo a To’Latino Puerta/, /with your passkey: open To’Latino Puerta right here/];
    usa(nuevo); await cierra(deEventos, ...CL, 'Eventos · el dueño en su teléfono nuevo, con su llave', await foto(), foto);
    r = await VE.evtGuardar(N, evT, { ...(await formT()), h0: t0.h0 - 60 }, false); ok(!r.ok && /solo se cambian los textos/.test(r.mensaje.es), 'ni cambia la hora en el editor antes de confirmarla', r);
    const sigue = async (q) => { usa(nuevo); const z = [await VE.evtPausar(N, evT, true), await VE.evtPausar(N, evT, false), await VE.evtModulo(N, false), await VE.evtModulo(N, true)]; ok(z.every((y) => y.ok), `${q}: el dueño en su teléfono nuevo sigue ahí mismo`, z); };
    await llave('backed_up = false'); await sigue('la llave vive solo en el teléfono perdido'); await llave(`backed_up = true, created_at = now()`); await sigue('la llave es de después'); await llave(`created_at = now() - interval '30 days', revoked_at = now(), revoked_by = 'user'`); await sigue('sin llave');
    ok((await q1(`select count(*)::int as n from audit_entries where target_id = $1 and actor_id = $2 and action in ('eventos.venta.pausar', 'eventos.venta.reanudar')`, [N, u.Ana])).n >= 6, 'y queda en el historial del negocio');
    // Mandar un borrador enciende el módulo: con el módulo apagado, desde ahí tampoco.
    usa(casa); r = await VE.evtModulo(N, false); ok(r.ok, 'la computadora de siempre apaga Eventos', r);
    const bo = await crudo((k) => k.query(`update events set status = 'draft' where id = $1::bigint returning id`, [evS])), mods = async () => (await q1(`select 'eventos' = any(modules_on) as on from businesses where id = $1`, [N])).on;
    usa(iph); const e1 = await VE.evtEnviar(N, evS), e2 = await VE.evtGuardar(N, evS, await dS(), true); ok(bo.rowCount === 1 && !e1.ok && !e2.ok && /no lo enciende/.test(e1.mensaje.es) && /cannot turn it on/.test(e2.mensaje.en) && await mods() === false, 'el dado de baja no lo enciende mandando un borrador', [e1, e2]);
    await crudo((k) => k.query(`update events set status = 'live' where id = $1::bigint`, [evS]));
    usa(casa); r = await VE.evtModulo(N, true); ok(r.ok && await mods(), 'y lo vuelve a encender', r);
    r = await VE.evtPausar(N, evT, true); ok(r.ok, 'pausa la venta', r); r = await VE.evtPausar(N, evT, false); ok(r.ok, 'la reanuda', r); await crudo((k) => k.query(`update events set tickets_cfg = coalesce(pending->'boletos', tickets_cfg), pending = null, pending_status = null, pending_at = null where id = $1::bigint`, [evT])); r = await VE.evtMover(N, fT, { dia: dMas, h0: 1200, h1: 1320 }); ok(r.ok, 'y mueve la fecha', r);

    console.log('2 · Noche');
    const lista = await reserva(N, 'lista'), mesa = await reserva(N, 'mesa'), pide = await reserva(N, 'mesa', 'pending'), lista2 = await reserva(N2, 'lista');
    usa(iph); const x = [await AN.nocheMarcar(N, lista.num, 'entraron', 1), await AN.nocheMarcar(N, mesa.num, 'llegaron'), await AN.nocheMarcar(N, mesa.num, 'noid'), await AN.nocheDeshacer(N, mesa.num), await AN.nocheAdelantar(N, mesa.num), await AN.nocheAclarar(N, mesa.num, true)];
    ok(x.every((y) => !y.ok && /dado de baja/.test(y.mensaje.es) && /removed/.test(y.mensaje.en)) && (await det(lista.num)).in_n === undefined && (await det(mesa.num)).llego === undefined, 'el dado de baja no marca, no deshace, no adelanta ni aclara una llegada', x);
    const pide2 = await reserva(N, 'mesa', 'pending'), fotoN = async () => JSON.stringify([await q1(`select jsonb_agg(to_jsonb(s)) as s from noche_settings s where business_id = $1`, [N]), await q1(`select jsonb_agg(status order by number) as s from operations where business_id = $1 and kind = 'night'`, [N]), await q1(`select count(*)::int as n from audit_entries where target_id = $1`, [N])]);
    const deNoche = [['cover', () => AN.nocheGuardar(N, { cover: 2500 })], ['edad', () => AN.nocheGuardar(N, { edad: 18 })], ['fila', () => AN.nocheFila(N, 40)], ['programa', () => AN.nocheProgramar(N, { fecha: mas(u0.dia, 1), fijo: false, es: 'DJ de fuera' })], ['quitar programa', () => AN.nocheProgramaQuitar(N, '1')], ['repetir semana', () => AN.nocheRepetirSemana(N)],
      ['confirmar', () => AN.nocheResponder(N, pide2.num, 'confirmar')], ['otra hora', () => AN.nocheResponder(N, pide2.num, 'otra', 1300)], ['no hay mesa', () => AN.nocheResponder(N, pide2.num, 'nohay')], ['cancelar', () => AN.nocheCancelarNeg(N, mesa.num, 'Prueba desde fuera')]];
    await cierra(deNoche, /dado de baja .*Hazlo desde otro aparato tuyo/, /removed .*another device of yours/, 'Noche · el dado de baja', await fotoN(), fotoN);
    usa(nuevo); r = await AN.nocheGuardar(N, { cover: 1500 }); ok(r.ok, 'el dueño en su teléfono nuevo cambia el cover', r); r = await AN.nocheResponder(N, pide2.num, 'nohay'); ok(r.ok, 'y contesta una mesa', r);
    usa(nuevo); r = await AN.nocheMarcar(N, lista.num, 'entraron', 1); ok(r.ok && (await det(lista.num)).in_n === 1, 'el dueño en su teléfono nuevo sí marca: a él no se le cierra', r);
    usa(casa); r = await AN.nocheMarcar(N, mesa.num, 'llegaron'); ok(r.ok, 'la computadora de siempre también', r);
    // Nadie se deja fuera dando de baja el único teléfono que tiene, y es el de la mano.
    const f2 = (await crudo(async (k) => { const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, kind, span_days, min_age, id_required, rsvp_capacity, party_max)
        values ($1, 'hzl', $2, 'noche', '{"es":"Noche de Berta","en":"Berta night"}', (now() at time zone 'America/New_York')::date + 3, 1200, 1320, 'rsvp', 'live', now(), 'single', 1, 21, false, 50, 4) returning id::text`, ['s147d-' + crypto.randomBytes(5).toString('hex'), N2])).rows[0].id;
      return k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, day_index) values ($1::bigint, 'hzl', now() - interval '10 minutes', now() + interval '4 hours', now() - interval '20 minutes', (now() at time zone 'America/New_York')::date, 0) returning id::text`, [e]); })).rows[0].id;
    usa(berta); const sb = await PT.evtPuertaAbrir(N2, f2, 'Principal'), bajas = async () => (await q1(`select count(*)::int as n from door_revoked_devices where business_id = $1`, [N2])).n; r = await PT.evtPuertaRevocar(N2, sb.sesion, 'Me equivoqué');
    ok(sb.ok && !r.ok && /no tienes otro/.test(r.mensaje.es) && /you have no other/.test(r.mensaje.en) && await bajas() === 0 && (await AN.nocheFila(N2, 20)).ok, 'con un solo teléfono, el de la mano no se da de baja, se dice qué hacer y sigue abriendo', [sb, r]);
    usa(berta); r = await AN.nocheMarcar(N2, lista2.num, 'entraron', 2); ok(r.ok && (await det(lista2.num)).in_n === 2, 'y un local que nunca registró aparatos sigue como siempre', r);

    const berta2 = await en(u.Ber, WIN); usa(berta); r = await PT.evtPuertaRevocar(N2, sb.sesion, 'Lo voy a vender'); const bn = await AN.nocheFila(N2, 30); usa(berta2); ok(r.ok && !bn.ok && await bajas() === 1 && (await VE.evtModulo(N2, true)).ok, 'con otro aparato suyo sí se da de baja, queda cerrado, y desde el otro sigue', [r, bn]);

    // Del equipo: con un teléfono dado de baja, entrar desde otro que nadie aprobó es lo mismo que el de baja, hasta que se lo aprueben.
    const cae = async (k) => { const a = await en(u[k], IPH, 50); usa(a); const z = await PT.evtPuertaAbrir(N, f, 'Barra'); if (!z.ok) throw new Error(JSON.stringify(z)); usa(casa); const q = await PT.evtPuertaRevocar(N, z.sesion, 'Lo perdió en el metro'); if (!q.ok) throw new Error(JSON.stringify(q)); return a; };
    await cae('Leo'); await cae('Luz'); const leo = await en(u.Leo, IPH), eva = await en(u.Eva, IPH), m2 = await reserva(N, 'mesa'), l2 = await reserva(N, 'lista'), vale = (y) => y.ok === true;
    usa(leo); await cierra(deEventos.slice(0, 15), ...RES, 'Eventos · el del equipo sin aprobar', await foto(), foto);
    const y = [await AN.nocheMarcar(N, l2.num, 'entraron', 1), await AN.nocheMarcar(N, m2.num, 'llegaron'), await AN.nocheDeshacer(N, m2.num), await AN.nocheAdelantar(N, m2.num), await AN.nocheAclarar(N, m2.num, true)];
    ok(y.every((z) => !z.ok && /todavía no está aprobado/.test(z.mensaje.es) && /not approved yet/.test(z.mensaje.en)) && (await det(l2.num)).in_n === undefined && (await det(m2.num)).llego === undefined, 'del equipo, con uno de baja y otro sin aprobar: no marca nada', y);
    usa(leo); await cierra(deNoche, /todavía no está aprobado .*pide permiso/, /not approved yet .*ask for permission/, 'Noche · el del equipo sin aprobar', await fotoN(), fotoN);
    usa(eva); r = await AN.nocheMarcar(N, l2.num, 'entraron', 1); ok(vale(r), 'del equipo, sin ninguno de baja: marca desde cualquier aparato', r);
    // Quien solo atiende Hoy también puede pedir permiso: si no, se quedaría fuera para siempre.
    await crudo((c) => c.query(`update business_members set panel_access = '{ord}' where business_id = $1 and user_id = $2`, [N, u.Luz])); const luz = await en(u.Luz, IPH);
    usa(luz); ok(!(await AN.nocheMarcar(N, m2.num, 'llegaron')).ok, 'quien solo atiende Hoy, igual: fuera hasta que se lo aprueben'); r = await AP.puertaPedirPermiso(N); ok(vale(r), 'y puede pedirlo', r);
    usa(casa); const T = (await AD.telefonosDe(N)).find((z) => z.que === 'espera' && z.nombre.startsWith('Luz')); ok(T?.otroDeBaja === 'iphone', 'al que lo aprueba le llega que esa persona tiene otro de baja', T);
    ok((await AD.telefonosDe(N)).filter((z) => z.que === 'revocado').every((z) => z.otroDeBaja === null), 'y solo en las peticiones');
    // La ayuda que un cliente pidió por una mesa sí se contesta desde ahí: tiene plazo, y sin respuesta decide el dinero.
    const conAyuda = await reserva(N, 'mesa');
    await crudo((k) => k.query(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, body) select 'H-' || nextval('help_request_number_seq'), id, business_id, city_id, user_id, 'otro', 'No me guardaron la mesa que pedí' from operations where number = $1`, [conAyuda.num]));
    console.log('Lo que manda la página, aunque no se enseñe');
    br = await chromium.launch(); const errores = [];
    const tam = [['telefono', { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }], ['escritorio', { viewport: { width: 1440, height: 900 } }]];
    const abrir = async (a, vp) => { const cx = await br.newContext({ ...vp, userAgent: a.ua, locale: 'es-US', deviceScaleFactor: CAP ? 2 : 1 }); await cx.addCookies([{ name: 'tl_s', value: a.tk, url: B }, { name: 'tl_dev', value: a.dev, url: B }]); const p = await cx.newPage(); p.on('pageerror', (e) => errores.push(e.message.slice(0, 160))); return p; };
    const cap = async (p, n, l) => { if (!CAP) return; if (l) await l.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `${n}.png`) }); };
    const ve = async (p, t) => { const l = p.getByText(t, { exact: false }).first(); await l.waitFor({ timeout: 20000 }); return l; };
    const trae = async (a, ruta) => { const p = await abrir(a, tam[0][1]), h = await (await p.request.get(`${B}/panel/${ruta}`)).text(); await p.context().close(); return h; };
    // El código son cuatro cifras y puede coincidir con otro número de la página (un número de reserva, una hora): donde no debe estar, si aparece se cambia por otro al azar y se mira de nuevo,
    // hasta tres veces. Una fuga sigue al código y sale las tres; una coincidencia, no. Devuelve true si no se manda.
    const sinCodigo = async (r, texto, otraVez) => { for (let v = 0; ; v++) { if (!(await texto()).includes(r.code)) return true; if (v === 3) return false;
      r.code = String(1000 + crypto.randomInt(4000)); await crudo((c) => c.query(`update operations set door_code = $1 where number = $2`, [r.code, r.num])); await otraVez(); } };
    for (const [a, ha, he, q] of [[casa, true, true, 'la computadora de siempre'], [nuevo, true, false, 'el dueño que espera'], [leo, false, false, 'el del equipo con otro sin aprobar'], [eva, true, true, 'el del equipo sin ninguno de baja'], [iph, false, false, 'el dado de baja']]) {
      let h = await trae(a, `${N}/hoy`);
      if (!ha) await sinCodigo(lista, () => h, async () => { h = await trae(a, `${N}/hoy`); });
      const dm = await trae(a, `${N}/hoy?det=noche:${mesa.num}`), dp = await trae(a, `${N}/hoy?det=noche:${pide.num}`), e = await trae(a, `${N}/eventos`);
      ok(h.includes(lista.code) === ha && h.includes(mesa.num) === ha && h.includes(pide.num), `Hoy: ${q} ${ha ? 'recibe' : 'no recibe'} quién va esta noche, y sí lo que espera respuesta`, [h.includes(lista.code), h.includes(mesa.num), h.includes(pide.num)]);
      ok(dm.includes('EN LA PUERTA') === ha && dp.includes('EN LA PUERTA'), `el detalle: ${q} ${ha ? 've' : 'no ve'} una mesa confirmada, y sí una que espera respuesta`, [dm.includes('EN LA PUERTA'), dp.includes('EN LA PUERTA')]);
      ok(e.includes('Se lo robaron en el taxi') === he, `los teléfonos de la puerta ${he ? 'le llegan a' : 'no le llegan a'} ${q}`);
    }

    console.log('Las pantallas');
    for (const [k, vp] of tam) {
      const p = await abrir(iph, vp); await p.goto(`${B}/panel/${N}/hoy`); await cap(p, `noche-hoy-${k}`, await ve(p, 'desde aquí no se ve quién va esta noche')); ok(!(await p.getByText('LA LISTA DE ESTA NOCHE', { exact: false }).count()) && await ve(p, 'Pídele acceso al dueño'), `Hoy dice por qué y a quién pedirle acceso, sin la lista (${k})`);
      await p.goto(`${B}/panel/${N}/hoy?det=noche:${mesa.num}`); await cap(p, `noche-mesa-${k}`, await ve(p, 'desde aquí no se ve quién va esta noche')); ok(!(await p.getByText('Esa reserva no existe').count()), `el detalle lo dice, y no que la reserva no existe (${k})`);
      const uA = `${B}/panel/${N}/hoy?det=noche:${conAyuda.num}`, abreA = async () => { await p.goto(uA); await ve(p, 'No me guardaron la mesa que pedí'); await (await ve(p, 'Tiene razón')).click(); await ve(p, 'Enviar respuesta'); };
      await abreA(); await cap(p, `noche-ayuda-${k}`); // lo que se ve y los datos que viajan
      ok(await sinCodigo(conAyuda, async () => `${await p.content()}\n${await (await p.request.get(uA)).text()}`, abreA), `la ayuda que espera respuesta se contesta, sin el código de la mesa (${k})`);
      await p.goto(`${B}/panel/${N}/eventos`); await cap(p, `eventos-${k}`, await ve(p, 'Pídele acceso al dueño')); ok(!(await p.getByText('TELÉFONOS DE LA PUERTA', { exact: false }).count()), `Eventos no enseña los teléfonos de la puerta (${k})`);
      await p.goto(`${B}/panel/${N}/eventos?det=evt:edit:${ev}`); const nota = await ve(p, 'desde aquí cambias los textos, las fotos y quién se presenta'); await cap(p, `editor-${k}`, nota);
      ok(!(await p.getByText('Gratis · sin lista', { exact: false }).count()) && !(await p.getByText('No · todas las edades', { exact: false }).count()) && await p.getByText('60 personas').count() > 0 && !(await p.getByText('EDAD MÍNIMA').count()) && !(await p.getByText('PUERTAS', { exact: true }).count()), `el editor enseña la entrada, el cupo y la edad sin dejar cambiarlos, y dice por qué (${k})`);
      await p.goto(`${B}/panel/${N}/eventos?det=evt:edit:${evT}`); await ve(p, 'las cantidades de boletos, la duración'); const cu = await ve(p, 'hay 137'); await cap(p, `editor-boletos-${k}`, cu);
      ok(!(await p.getByText('+ Mesa', { exact: true }).count()) && !(await p.locator('input').evaluateAll((L) => L.some((x) => x.value === '137'))), `con boletos, las cantidades se ven y no se tocan (${k})`);
      await p.goto(`${B}/panel/${N}/eventos?det=evt:edit:${evS}`); const du = await ve(p, 'CUÁNDO, DÓNDE Y ENTRADA'); await cap(p, `editor-serie-${k}`, du); ok(!(await p.getByText('Varios días seguidos', { exact: true }).count()) && !(await p.getByText('CUÁNTAS FECHAS', { exact: true }).count()), `la duración y las fechas se ven y no se tocan (${k})`);
      await cap(p, `editor-devuelto-${k}`, await ve(p, 'un cambio que no salió')); ok(!(await p.getByText(/20 fechas/).count()), `con un aumento devuelto, el editor parte de lo publicado (${k})`);
      await p.goto(`${B}/panel/${N}/eventos`); const mo = await ve(p, 'Eventos en To’Latino'); await cap(p, `modulo-${k}`, mo); ok(!(await p.getByRole('switch').count()), `el módulo se ve sin interruptor (${k})`);
      await p.goto(`${B}/panel/${N}/eventos?det=evt:${evT}`); await cap(p, `ficha-${k}`, await ve(p, 'desde aquí no se hace nada que toque a los clientes o al dinero')); ok(!(await p.getByRole('switch').count()) && !(await p.getByText('Cambiar fecha u hora', { exact: true }).count()) && !(await p.getByText('Cancelar evento', { exact: true }).count()), `la ficha no ofrece pausar, mover ni cancelar, y dice por qué (${k})`);
      await p.goto(`${B}/panel/${N}/hoy?det=noche:${pide.num}`); await cap(p, `mesa-pide-${k}`, await ve(p, 'no se cambia nada de la noche ni de una mesa')); ok(!(await p.getByRole('button', { name: 'Confirmar', exact: true }).count()) && !(await p.getByRole('button', { name: 'No hay mesa' }).count()), `una mesa que espera se ve sin confirmarla (${k})`);
      await p.goto(`${B}/panel/${N}/vendes/herramienta`); await cap(p, `herramienta-${k}`, await ve(p, 'no se cambia nada de la noche ni de una mesa')); ok(!(await p.getByText('MÚSICA DE ESTA NOCHE').count()) && !(await p.getByText('EDAD MÍNIMA').count()), `la herramienta de la noche enseña lo que dice la página, sin cambiarlo (${k})`);
      await llave('revoked_at = null, revoked_by = null'); const pn = await abrir(nuevo, vp); await pn.goto(`${B}/panel/${N}/eventos?det=evt:${evT}`); await cap(pn, `dueno-llave-${k}`, await ve(pn, 'confirma que eres tú con tu llave de acceso')); await (await ve(pn, 'Confirmar aquí')).click(); await pn.waitForURL(/\/puerta/, { timeout: 20000 }); ok(true, `el dueño con llave: la ficha lo lleva a confirmarla ahí mismo (${k})`);
      await llave("revoked_at = now(), revoked_by = 'user'"); await pn.goto(`${B}/panel/${N}/eventos?det=evt:${evT}`); const si = await ve(pn, 'Cambiar fecha u hora'); await cap(pn, `dueno-sin-llave-${k}`, si); ok(await pn.getByRole('switch').count() > 0 && await pn.getByText('Cancelar evento', { exact: true }).count() > 0, `el dueño sin llave: pausa, mueve y cancela desde su teléfono nuevo (${k})`); await pn.context().close();
      const pl = await abrir(leo, vp); await pl.goto(`${B}/panel/${N}/hoy`); await cap(pl, `noche-sin-aprobar-${k}`, await ve(pl, 'este todavía no está aprobado')); await (await ve(pl, 'Pedir permiso')).click(); await pl.waitForURL(/\/puerta/, { timeout: 20000 }); ok(true, `del equipo sin aprobar: Hoy dice por qué y lleva a pedir permiso (${k})`);
      const pz = await abrir(luz, vp); await pz.goto(B + '/puerta'); await ve(pz, 'Le pedimos permiso a'); ok(true, `quien solo atiende Hoy ve su petición en la app (${k})`);
      const c = await abrir(casa, vp); await c.goto(`${B}/panel/${N}/eventos`); await cap(c, `aprobar-${k}`, await ve(c, 'tiene otro aparato dado de baja: ')); ok(true, `quien lo aprueba ve que tiene otro de baja (${k})`); await c.goto(`${B}/panel/${N}/eventos?det=evt:edit:${ev}`); await ve(c, 'EDAD MÍNIMA'); { const w = await abrir(casa, vp); await w.goto(`${B}/panel/${N}/eventos?det=evt:${evT}`); await ve(w, 'Cancelar evento'); ok(await w.getByRole('switch').count() > 0 && await w.getByText('Cambiar fecha u hora', { exact: true }).count() > 0, `la ficha de siempre sí ofrece pausar y mover (${k})`); await w.goto(`${B}/panel/${N}/vendes/herramienta`); await ve(w, 'MÚSICA DE ESTA NOCHE'); await w.goto(`${B}/panel/${N}/hoy?det=noche:${pide.num}`); await ve(w, 'No hay mesa'); } ok(await c.getByText('No · todas las edades', { exact: false }).count() > 0 && !(await c.getByText('desde aquí cambias los textos', { exact: false }).count()), `en la computadora de siempre todo se cambia (${k})`);
    }
    // Aprobado, entra.
    usa(casa); r = await PT.evtTelefonoDecidir(N, T.id, true); usa(luz); const fin = await AN.nocheMarcar(N, m2.num, 'llegaron'); ok(r.ok && fin.ok, 'en cuanto se lo aprueban, marca llegadas', [r, fin]);
    ok(!errores.length, 'sin errores de página', errores);
  } catch (e) { malas++; console.log('  ✗', e.stack ?? e.message); }
  finally {
    if (br) await br.close();
    await crudo(async (k) => { for (const n of [N, N2].filter(Boolean)) { await k.query(`update operations set status = 'cancelled', door_code = null where business_id = $1 and kind = 'night'`, [n]); await k.query(`update events set status = 'cancelled' where business_id = $1`, [n]); } }).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await P.db.end();
  }
  console.log(malas ? `${malas} en rojo` : 'todo en verde'); process.exit(malas ? 1 : 0);
})();
