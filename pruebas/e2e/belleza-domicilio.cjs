// 24 dic · BEL-4 (docs/diseno/plan/belleza-cierre.md, Pieza C) · Belleza a domicilio pide la dirección. Una comprobación por regla, con las cuentas de verdad contra la base: sin dirección, con la de
//   otra persona o fuera de la zona no nace; sin su radio no se reserva en línea; «ambos» en el local sigue igual; el negocio ve millas, luego la dirección y luego nada (y nunca en la vista
//   del equipo); ningún aviso la lleva; al cambiar la hora se conserva; la hora es exacta, sin franja.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/belleza-domicilio.cjs
const X = require('../lib/citas-negocio-base.cjs'), { sql, primero, deOp } = X, { cargarApp } = require('../lib/ts-servidor.cjs'), { telLibre } = require('../lib/negocio-nuevo.cjs');
const app = (f, stubs) => cargarApp(`apps/web/lib/${f}.ts`, stubs);
let mal = 0;
const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) mal++; };
const clave = () => crypto.randomUUID();
const persona = (nom) => ({ id: primero(sql(`insert into users (phone, first_name, phone_verified_at, home_city_id, is_test) values ('+1${telLibre()}', '${nom}', now(), 'hzl', true) returning id`)) });
const CASA = '9417 Prueba Bel Ln', LEJOS = '88 Prueba Lejos Rd', REF = 'Timbre de prueba verde';
const LAT = 40.9584, LNG = -75.9746;
const dir = (u, calle, lat, lng) => primero(sql(`insert into user_addresses (user_id, label, street, zip, city_id, geo) values ('${u.id}', 'otra', '${calle}', '18201', 'hzl', st_setsrid(st_point(${lng}, ${lat}), 4326)::geography) returning id`));
const cuantas = (n) => sql(`select count(*) from operations where business_id = '${n}'`);
const guardado = (num) => sql(`select coalesce(address_text, '-') || '|' || coalesce(address_ref, '-') || '|' || (address_geom is not null) || '|' || coalesce(details->>'dom', '-') from operations where number = '${num}'`);
const hora = (num) => sql(`select to_char(scheduled_at at time zone '${X.TZ}', 'HH24:MI') from operations where number = '${num}'`);
const punto = (n) => sql(`update businesses set geo = st_setsrid(st_point(${LNG}, ${LAT}), 4326)::geography where id = '${n}'`);
const texto = (r) => r?.msg?.es ?? JSON.stringify(r);

(async () => {
  const CI = app('citas'), CF = app('citas-flujo'), CP = app('citas-panel'), LA = app('lugar-auto'), CN = app('citas-negocio');
  const LE = app('lugar-auto', { 'apps/web/lib/vista-equipo.ts': { soloLectura: () => true } });
  const cli = persona('Rosa'), otra = persona('Mia'), due = persona('Dora');
  const cerca = dir(cli, CASA, LAT + 0.02, LNG), lejos = dir(cli, LEJOS, LAT + 0.6, LNG), ajena = dir(otra, '55 Prueba Ajena Ave', LAT + 0.01, LNG);
  const crea = (k, modo, radio) => { const N = X.negocio('NEG-BELL', k, due); sql(`update businesses set operation = '${modo}', service_radius_mi = ${radio ?? 'null'} where id = '${N.id}'`); punto(N.id);
    sql(`insert into booking_policies (business_id, deposit_cents, auto_approve) values ('${N.id}', 0, false) on conflict (business_id) do update set auto_approve = false, deposit_cents = 0`); return { id: N.id, S: X.servicio(N.id, null, 6000), dueno: N.dueno }; };
  const pide = (n, o, u = cli) => CI.enviarCita(u.id, n.id, { svc: n.S, opts: {}, adds: [], con: 'any', i: 5, m: 600, para: 'me', clave: clave(), ...o }, 'local');
  const noNace = async (n, o, re, m, u) => { const antes = cuantas(n.id), r = await pide(n, o, u); ok(!r.ok && r.lugar === true && re.test(texto(r)) && !!r.msg.en && cuantas(n.id) === antes, `${m} («${texto(r)}»)`); };
  try {
    const casa = crea('dom', 'casa', 10), ambos = crea('amb', 'ambos', 10), sin = crea('sin', 'casa', null), asin = crea('asin', 'ambos', null), local = crea('loc', 'local', 10);

    console.log('1 · Sin una dirección que valga no nace');
    await noNace(casa, {}, /Falta la dirección/, 'una página abierta de antes, sin dirección');
    await noNace(casa, { donde: 'local' }, /Falta la dirección/, 'aunque diga «en el local», quien solo va a domicilio la pide');
    await noNace(casa, { donde: 'dom', lugar: { dir: ajena } }, /no existe/, 'la dirección de otra persona no vale');
    await noNace(casa, { donde: 'dom', lugar: { dir: lejos } }, /fuera de la zona/, 'fuera de su zona no nace');
    await noNace(casa, { donde: 'dom', lugar: { street: '1 Calle Que No Existe', zip: '18201' } }, /no existe/, 'una calle que no se ubica no vale');
    await noNace(ambos, { donde: 'dom' }, /Falta la dirección/, '«ambos», a domicilio y sin dirección');
    await noNace(local, { donde: 'dom', lugar: { dir: cerca } }, /a domicilio en línea/, 'quien solo atiende en su local no recibe una a domicilio');

    console.log('2 · Sin su propio radio no se reserva a domicilio en línea');
    let p = await CI.citasPublica(sin.id, cli.id); ok(p.can === false && p.off === 'radio' && p.dom === null, 'solo a domicilio y sin radio: la ficha no ofrece reservar');
    await noNace(sin, { donde: 'dom', lugar: { dir: cerca } }, /no recibe reservas a domicilio/, 'y el servidor tampoco la toma, aunque quede a 1 milla');
    p = await CI.citasPublica(asin.id, cli.id); ok(p.can === true && p.dom === null, '«ambos» sin radio: solo queda «En el local»');
    await noNace(asin, { donde: 'dom', lugar: { dir: cerca } }, /no recibe reservas a domicilio/, 'y a domicilio, no');
    let r = await pide(asin, { donde: 'local' }); ok(r.ok && guardado(r.numero) === '-|-|false|-', 'en su local sí');
    sql(`update businesses set geo = null, service_radius_mi = 10 where id = '${sin.id}'`); p = await CI.citasPublica(sin.id, null); ok(p.off === 'radio', 'con radio y sin su punto en el mapa, tampoco'); punto(sin.id);
    p = await CI.citasPublica(sin.id, null); ok(p.can === true && p.dom === 'solo', 'con los dos, ya recibe');
    p = await CI.citasPublica(ambos.id, null); ok(p.dom === 'elige', '«ambos»: la clienta elige'); p = await CI.citasPublica(local.id, null); ok(p.can && p.dom === null, 'solo local: no pregunta nada');

    console.log('3 · Zona al elegir: la misma regla');
    const z = async (n, l) => LA.zonaLugar(app('db').db(), cli.id, LA.entradaLugar(l), n.id);
    ok((await z(casa, { dir: cerca })).ok === true, 'la suya, dentro'); const fu = await z(casa, { dir: lejos }); ok(!fu.ok && fu.fuera === true, 'la de lejos, fuera');
    ok(!(await z(asin, { dir: cerca })).ok && !(await z(local, { dir: cerca })).ok, 'de quien no puede ir no se dice nada');

    console.log('4 · «Ambos» en el local sigue igual');
    r = await pide(ambos, { donde: 'local', i: 4 }); ok(r.ok && guardado(r.numero) === '-|-|false|-', 'sin dirección y sin marca de domicilio');
    let v = await CI.citaVista(cli.id, r.numero); ok(v.dom === false && v.lugar === null && v.negocio.direccion === '412 N Wyoming St', 'y ve la dirección del local');
    r = await pide(ambos, { i: 6, m: 660 }); ok(r.ok && guardado(r.numero) === '-|-|false|-', 'una página de antes, que decía el local, reserva en el local');

    console.log('5 · A domicilio: lo que ve cada quien');
    r = await pide(casa, { donde: 'dom', lugar: { dir: cerca, ref: REF }, m: 630 }); ok(r.ok && r.st === 'pend', `nace (${r.ok ? r.numero : texto(r)})`);
    const num = r.numero, opId = deOp(num), id = sql(`select id from operations where number = '${num}'`);
    ok(guardado(num) === `${CASA}, 18201|${REF}|true|true`, 'guarda dónde es'); ok(!sql(`select details::text from operations where id = ${opId}`).includes(CASA), 'la dirección no va en los detalles');
    ok(hora(num) === '10:30' && sql(`select details ? 'win' from operations where id = ${opId}`) === 'f', 'a la hora exacta, sin franja');
    v = await CI.citaVista(cli.id, num); ok(v.dom === true && v.lugar?.texto === `${CASA}, 18201` && v.lugar.ref === REF && v.negocio.direccion === null, 'la clienta ve la suya'); ok((await CI.citaVista(otra.id, num)) === null, 'otra persona, nada');
    const panel = () => CP.citaPanel(casa.id, num, due.id), limpio = (x) => { const t = JSON.stringify(x); return !t.includes(CASA) && !t.includes(REF); };
    let P = await panel(); ok(P.dom === true && P.casaDom?.exacto === false && P.casaDom.millas > 0.5 && P.casaDom.millas < 3 && limpio(P), `mientras espera, solo las millas (${P.casaDom?.millas})`);
    ok(limpio(await CP.citasVivas(casa.id)), 'la lista tampoco la lleva');
    await CI.avisarCitaNueva(num, 'Rosa');
    ok((await LA.direccionCita(app('db').db(), { negocio: ambos.id, opId: id })) === null, 'otro negocio no ve nada');

    console.log('6 · Al cambiar la hora se conserva su lugar');
    r = await pide(casa, { cambiar: num, conNota: true, nota: '', con: casa.dueno, m: 690, donde: 'local' }); ok(r.ok && hora(num) === '11:30' && guardado(num) === `${CASA}, 18201|${REF}|true|true`, `la solicitud cambia de hora y no de lugar (${r.ok ? hora(num) : texto(r)})`);
    let c = await CF.citaPaso(casa.id, num, 'confirmar', due.id); ok(c.ok, `el negocio confirma${c.ok ? '' : ': ' + texto(c)}`);
    P = await panel(); ok(P.casaDom?.exacto === true && P.casaDom.dir === `${CASA}, 18201` && P.casaDom.ref === REF, 'confirmada, ve la dirección completa y la referencia');
    // Solo quien va y el dueño; y con el negocio suspendido, nadie.
    const comp = persona('Otra'); sql(`insert into business_members (business_id, user_id, kind, display_name, status, accepts_bookings) values ('${casa.id}', '${comp.id}', 'employee', 'Otra', 'active', true)`);
    const deOtra = () => CP.citaPanel(casa.id, num, comp.id); P = await deOtra(); ok(P.casaDom?.exacto === false && P.casaDom.millas > 0.5 && limpio(P), 'otra persona del equipo ve las millas y no la dirección');
    const era = sql(`select member_id from operations where id = ${id}`), pone = (m) => sql(`update operations set member_id = ${m} where id = ${id}`);
    pone(`(select id from business_members where business_id = '${casa.id}' and user_id = '${comp.id}')`); P = await deOtra(); ok(P.casaDom?.exacto === true, 'si la cita es suya, sí'); pone(era ? `'${era}'` : 'null'); P = await deOtra(); ok(limpio(P), 'y al pasarla a otra persona, deja de verla');
    sql(`update businesses set status = 'suspended' where id = '${casa.id}'`); P = await panel(); ok(!P || limpio(P), 'con el negocio suspendido, nadie la ve'); sql(`update businesses set status = 'active' where id = '${casa.id}'`);
    const E = await LE.direccionCita(app('db').db(), { negocio: casa.id, opId: id }); ok(E?.exacto === false && !JSON.stringify(E).includes(CASA), 'la vista de solo lectura del equipo, nunca');
    r = await pide(casa, { cambiar: num, conNota: true, nota: '', con: casa.dueno, i: 7, m: 720 }); ok(r.ok && r.cambio === 'pend', 'confirmada, pide otra hora');
    c = await CF.citaCambio(casa.id, num, 'aceptar', due.id); ok(c.ok && hora(num) === '12:00' && guardado(num) === `${CASA}, 18201|${REF}|true|true`, 'al aceptarla el negocio, el lugar es el mismo');
    const S = await CN.salidasNegocio(casa.id, num, true); ok(S && S.camino === null, 'no ofrece «Voy en camino» (es de Hogar y Auto)');
    const H = await CN.horasNegocio(casa.id, num, 8); ok(H && 'sl' in H && H.sl.some((h) => h.m % 120 !== 0), 'para proponer otra hora, horas exactas y no franjas');

    console.log('7 · Terminada, cancelada o vencida: nada');
    const estado = (s, d) => sql(`update operations set status = '${s}', status_detail = ${d ? `'${d}'` : 'null'} where id = ${id}`);
    for (const [s, d, m] of [['done', null, 'terminada'], ['done', 'noshow', 'no había nadie'], ['cancelled', null, 'cancelada'], ['expired', null, 'vencida'], ['declined', null, 'no pudo']]) { estado(s, d); P = await panel(); ok(P.casaDom === null && P.dom === true && limpio(P), m); }
    estado('confirmed');

    console.log('8 · Si nadie llega, la clienta lo marca al pasar la hora');
    v = await CI.citaVista(cli.id, num); ok(v.noLlego?.puede === false && v.pedirAyuda.puede === false && v.pedirAyuda.desde === null, 'antes no, y no ofrece «No me atendieron», que es del local');
    const antes = sql(`select scheduled_at from operations where id = ${id}`); sql(`update operations set scheduled_at = now() - interval '5 hours' where id = ${id}`);
    v = await CI.citaVista(cli.id, num); ok(v.noLlego?.puede === true && v.cancelar.razon === 'no_llego', 'pasada, sí, y sin costo'); sql(`update operations set scheduled_at = '${antes}' where id = ${id}`);

    console.log('9 · Los avisos dicen «a domicilio» y ninguno lleva la dirección');
    await CF.AVISOS.cliente(num, 'cita_rec', { cuando: { es: 'mañana', en: 'tomorrow' } });
    const A = sql(`select coalesce(string_agg(n::text, ' ~ '), '') from notifications n where ref_id = '${num}'`), n = sql(`select count(*) from notifications where ref_id = '${num}'`);
    ok(Number(n) >= 4, `salieron avisos (${n})`); ok(!A.includes(CASA) && !A.includes('Prueba Bel') && !A.includes(REF) && !A.includes('9417'), 'ninguno la lleva');
    ok(!sql(`select coalesce(string_agg(x::text, ' '), '') from operation_events x where operation_id = ${id}`).includes('9417'), 'tampoco el historial');
    for (const t of ['biz_cita', 'cita_ok', 'cita_rec']) ok(/a domicilio/.test(X.aviso(num, t)), `${t}: «${X.aviso(num, t)}»`);
  } catch (e) { mal++; console.error(e); }
  finally {
    for (const x of [cli, otra]) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${x.id}' and status in ('pending', 'change_proposed', 'confirmed')`);
    X.limpiar();
  }
  console.log(mal ? `BELLEZA-DOMICILIO MAL (${mal})` : 'BELLEZA-DOMICILIO OK'); process.exit(mal ? 1 : 0);
})();
