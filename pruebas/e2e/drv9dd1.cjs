// 9dd-1 (BN · plan docs/diseno/plan/doordash-drive.md §2 y §3) · El adaptador de DoorDash Drive (lib/drive-proveedor.ts REAL, por pruebas/lib/ts-servidor.cjs)
// contra el simulador de la API de Drive v2 (scripts/proveedores-sim/sim.cjs), que imita la referencia oficial leída el 11 dic:
//   1. Sin llaves: apagado, nada se llama. El JWT: HS256, dd-ver, aud/iss/kid, 5 min, firmado con el secreto decodificado (base64url).
//   2. «Probar»: sirve (404 de una entrega que no existe), rechazada (otra llave: 401), y el simulador vio la huella del key_id.
//   3. Datos mínimos (BO): a DoorDash va solo la lista blanca (nombre de pila, teléfono, dirección, «N artículos», número del pedido); nada de platos,
//      apellido, correo ni ids de To'Latino, aunque el pedido los traiga.
//   4. Cotizar: tarifa pública ($9.75 hasta 5 mi + $0.75 por milla), −$2.75 con la propina confirmada en la cuenta; sin cobertura y muy lejos: 422 con su
//      motivo; id repetido: 409. La cotización vence a los 5 min (el servidor la da por vencida 30 s antes) y vencida no se acepta.
//   5. Aceptar con la propina; dos veces: 409 (no la misma entrega). Propina: antes de recoger sí, después no (409 con su motivo).
//   6. Cancelar: solo antes del Dasher; después 409 cancel_not_allowed; sin reintento. El Dasher se desasigna: vuelve a «created».
//   7. Reintentos y corta-circuito COMPARTIDO (lib/topes.ts REAL contra la base de la corrida, «doordash»): 500 dos veces y luego bien (3 intentos, con
//      espera); 3 fallos abren el corte 60 s (no se llama); un 429 también.
//   8. Avisos: «Authorization» entero en tiempo constante (sin llave, nada); lectura en lista blanca; repetidos = misma llave; el simulador los manda
//      repetidos y desordenados con su cabecera. Respuestas en lista blanca (un enlace que no es de DoorDash se descarta).
//   9. Candado: en producción el simulador no existe (TOLATINO_DRIVE_SIMULADOR=1 lanza).
// Uso: node pruebas/e2e/drv9dd1.cjs   (DATABASE_URL de la corrida, para el corta-circuito; no necesita el servidor). Guardián driveSimuladorAislado; al revés: alrevesDriveSimulador.
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const SIMPROV = require('../../scripts/proveedores-sim/sim.cjs');
const crypto = require('crypto'), http = require('http');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();
const PUERTO = ENT.P.provDoordash;
process.env.TOLATINO_ENTORNO = 'pruebas';
process.env.DOORDASH_API_BASE = `http://127.0.0.1:${PUERTO}`;
// 9dd-3 · Las llaves del entorno declaran su modo: en pruebas, el sandbox de DoorDash (sin él, el adaptador no las usa).
process.env.DOORDASH_LLAVES_MODO = 'sandbox';
const NOMBRES = ['DOORDASH_DEVELOPER_ID', 'DOORDASH_KEY_ID', 'DOORDASH_SIGNING_SECRET', 'DOORDASH_WEBHOOK_AUTH'];
for (const n of NOMBRES) delete process.env[n];
delete process.env.TOLATINO_DRIVE_SIMULADOR;
const DEV = crypto.randomUUID(), KID = crypto.randomUUID(), SEC = crypto.randomBytes(32).toString('base64url'), OTRA = crypto.randomUUID(), WH = crypto.randomBytes(36).toString('base64url');
const conLlaves = (kid = KID) => { process.env.DOORDASH_DEVELOPER_ID = DEV; process.env.DOORDASH_KEY_ID = kid; process.env.DOORDASH_SIGNING_SECRET = SEC; };
const sha = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const DIR_NEG = { calle: '12 N Wyoming St', apto: null, ciudad: 'Hazleton', estado: 'PA', zip: '18201' };
const pedido = (id, o = {}) => ({
  idEntrega: id, numeroPedido: 'A-1042', negocio: { nombre: 'Taquería El Sol', telefono: '+15705550100', direccion: DIR_NEG, instrucciones: 'Mostrador del fondo' },
  cliente: { nombre: 'María Rodríguez Pérez', telefono: '+15705550123', direccion: { calle: '450 Alter St', apto: 'Apt 2', ciudad: 'Hazleton', estado: 'PA', zip: o.zip ?? '18201' }, instrucciones: 'Tocar el timbre' },
  articulos: 3, subtotalCentavos: 2450, propinaCentavos: 400, sinContacto: false, siNoSeEntrega: 'dispose', recogerEn: null, ...o.extra,
});

(async () => {
  const SIM = await SIMPROV.iniciar({ doordash: PUERTO });
  let limpiar = async () => undefined;
  try {
    const BD = cargar('apps/web/lib/db.ts');
    const TOP = cargar('apps/web/lib/topes.ts', { './db': BD, './cifrado': { huella: (s) => crypto.createHash('sha256').update(String(s)).digest('hex') } });
    const sinCorte = () => BD.db().query("delete from rate_counters where scope in ('corte', 'corte_fallas') and key_hash = 'doordash'");
    const cargarDrive = () => cargar('apps/web/lib/drive-proveedor.ts', { './topes': TOP, './db': BD });
    limpiar = sinCorte; await sinCorte();
    let D = cargarDrive();
    const n0 = () => SIM.llamadas('doordash').length;

    console.log('1 · Sin llaves y el JWT');
    ok(D.modoDrive() === 'apagado', 'sin las tres llaves: apagado');
    let r = await D.cotizarDrive(pedido('tl-hazleton-1042-1'));
    ok(!r.ok && r.codigo === 'sin_llaves' && n0() === 0, 'sin llaves: «sin_llaves» y el simulador no recibió nada');
    ok((await D.probarDoordash()).resultado === 'falta_trio_dd', '«Probar» sin las tres: falta_trio_dd');
    const t = D.firmarJwt(DEV, KID, SEC, 1_800_000_000), [c, b, f] = t.split('.');
    const cab = JSON.parse(Buffer.from(c, 'base64url')), cue = JSON.parse(Buffer.from(b, 'base64url'));
    ok(cab.alg === 'HS256' && cab.typ === 'JWT' && cab['dd-ver'] === 'DD-JWT-V1', 'cabecera { alg: HS256, typ: JWT, dd-ver: DD-JWT-V1 }');
    ok(cue.aud === 'doordash' && cue.iss === DEV && cue.kid === KID && cue.exp - cue.iat === 300, 'cuerpo { aud: doordash, iss: developer_id, kid: key_id }, 5 min de vida');
    ok(f === crypto.createHmac('sha256', Buffer.from(SEC, 'base64url')).update(`${c}.${b}`).digest('base64url'), 'firmado con el signing_secret decodificado de base64url');
    ok(D.firmarJwt(DEV, KID, 'no es base64 !!') === null, 'un secreto que no es base64url no firma');

    console.log('2 · «Probar»');
    conLlaves(); SIM.aceptar('doordash', KID, { secreto: SEC, developer: DEV });
    ok(D.modoDrive() === 'drive', 'con las tres: drive');
    let p = await D.probarDoordash();
    ok(p.ok && p.resultado === 'sirve' && SIM.llamadas('doordash', sha(KID)).at(-1)?.estado === 404, '«Probar»: la entrega que no existe da 404 → «sirve»; el simulador vio la huella del key_id');
    D.reiniciarDrive(); conLlaves(OTRA);
    p = await D.probarDoordash();
    ok(!p.ok && p.resultado === 'rechazada' && SIM.llamadas('doordash', sha(OTRA)).at(-1)?.estado === 401, 'otra llave: 401 → «rechazada»');
    D.reiniciarDrive(); conLlaves();
    ok(!JSON.stringify(SIM.registro).includes(SEC) && !JSON.stringify(SIM.registro).includes(KID), 'el registro del simulador guarda huellas, nunca la llave');

    console.log('3 · Datos mínimos (BO)');
    const id1 = D.idEntrega('Hazleton', 'A-1042', 1);
    ok(id1 === 'tl-hazleton-a-1042-1' && D.idEntrega('Hazleton', 'A-1042', 1, true) === 'tl-q-hazleton-a-1042-1', `el id lo forma el servidor (${id1}; la cotización de prueba, tl-q-…)`);
    const sucio = pedido(id1, { extra: { correo: 'maria@example.com', userId: 'u-123', platos: ['Tacos al pastor'] } });
    sucio.cliente.correo = 'maria@example.com'; sucio.negocio.duenoTelefono = '+15705550999';
    r = await D.cotizarDrive(sucio);
    const llego = SIM.entregasDd.get(id1)?.cuerpo ?? {};
    const PERMITIDAS = ['external_delivery_id', 'locale', 'pickup_address', 'pickup_business_name', 'pickup_phone_number', 'pickup_instructions', 'pickup_reference_tag', 'dropoff_address',
      'dropoff_address_components', 'dropoff_contact_given_name', 'dropoff_phone_number', 'dropoff_instructions', 'dropoff_contact_send_notifications', 'contactless_dropoff',
      'action_if_undeliverable', 'order_value', 'tip', 'items'];
    ok(r.ok && Object.keys(llego).every((k) => PERMITIDAS.includes(k)), `a DoorDash llegó solo la lista blanca (${Object.keys(llego).length} campos)`);
    const txt = JSON.stringify(llego);
    ok(!/maria@|u-123|Tacos|Rodríguez|Pérez|5550999/.test(txt), 'ni correo, ni id de usuario, ni platos, ni apellido, ni otro teléfono');
    ok(llego.dropoff_contact_given_name === 'María' && llego.dropoff_phone_number === '+15705550123' && llego.dropoff_address === '450 Alter St Apt 2, Hazleton, PA 18201', 'del cliente: nombre de pila, teléfono y dirección');
    ok(JSON.stringify(llego.items) === JSON.stringify([{ name: '3 artículos', quantity: 3 }]) && llego.pickup_reference_tag === 'Pedido A-1042', '«3 artículos» y el número del pedido');
    ok(llego.dropoff_contact_send_notifications === false && llego.locale === 'es-US' && llego.action_if_undeliverable === 'dispose' && llego.tip === 400 && llego.order_value === 2450, 'sin SMS de DoorDash, es-US, comida = dispose, propina y subtotal');
    ok(D.cuerpoEntrega({ ...pedido('tl-hazleton-x-1'), cliente: { ...pedido('x').cliente, telefono: '5705550123' } }) === null, 'un teléfono sin +1 no sale');

    console.log('4 · Cotizar: tarifa, cobertura, vencimiento');
    ok(r.dato.estado === 'quote' && r.dato.cargoCentavos === 975 && r.dato.moneda === 'USD', '3 mi: $9.75 (la tarifa base, sin descuento)');
    ok(r.dato.venceEn >= Date.now() + 4 * 60_000 && r.dato.venceEn <= Date.now() + 4.5 * 60_000 && D.cotizacionVigente(r.dato), 'vence a los 5 min de llegar, 30 s antes por margen');
    SIM.zonaDd('18202', { millas: 7.2 }); SIM.zonaDd('18203', { millas: 16 }); SIM.zonaDd('18204', { cobertura: false });
    let q = await D.cotizarDrive(pedido('tl-hazleton-1043-1', { zip: '18202' }));
    ok(q.ok && q.dato.cargoCentavos === 975 + 3 * 75, '7.2 mi: $9.75 + 3 × $0.75 = $12.00');
    q = await D.cotizarDrive(pedido('tl-hazleton-1044-1', { zip: '18203' }));
    ok(!q.ok && q.estado === 422 && q.codigo === 'invalid_delivery_parameters' && q.motivo === 'distance_too_long', '16 mi: 422 distance_too_long');
    q = await D.cotizarDrive(pedido('tl-hazleton-1045-1', { zip: '18204' }));
    ok(!q.ok && q.estado === 422 && q.motivo === 'delivery_address_not_in_coverage', 'sin cobertura: 422 delivery_address_not_in_coverage');
    q = await D.cotizarDrive(pedido(id1));
    ok(!q.ok && q.estado === 409 && q.codigo === 'duplicate_delivery_id', 'el mismo id otra vez: 409 duplicate_delivery_id');
    SIM.aceptar('doordash', KID, { secreto: SEC, developer: DEV, descuentoPropina: true });
    q = await D.cotizarDrive(pedido('tl-hazleton-1046-1'));
    const q2 = await D.cotizarDrive(pedido('tl-hazleton-1047-1', { zip: '18202' }));
    ok(q.ok && q.dato.cargoCentavos === 700 && q2.ok && q2.dato.cargoCentavos === 1200 - 275, 'con la propina confirmada en la cuenta: $7.00 hasta 5 mi y $2.75 menos también pasadas las 5 ($9.25)');
    SIM.aceptar('doordash', KID, { secreto: SEC, developer: DEV });

    console.log('5 · Aceptar y la propina');
    let a = await D.aceptarDrive(id1, { propinaCentavos: 500 });
    ok(a.ok && a.dato.estado === 'created' && a.dato.propinaCentavos === 500 && /^https:\/\/doordash\.com\/drive\/portal\/track\//.test(a.dato.seguimiento ?? '') && !!a.dato.referenciaSoporte, 'aceptada con la propina del pedido: created, seguimiento y referencia de soporte');
    a = await D.aceptarDrive(id1, { propinaCentavos: 500 });
    ok(!a.ok && a.estado === 409 && a.codigo === 'duplicate_delivery_id', 'aceptar dos veces: 409 (no devuelve la misma entrega)');
    const vieja = await D.cotizarDrive(pedido('tl-hazleton-1048-1'));
    SIM.adelantarDd(5 * 60_000 + 1000);
    ok(vieja.ok && !D.cotizacionVigente(vieja.dato, Date.now() + 5 * 60_000), 'a los 5 min la cotización ya no está vigente para el servidor');
    a = await D.aceptarDrive('tl-hazleton-1048-1', { propinaCentavos: 0 });
    ok(!a.ok && a.estado === 400 && a.codigo === 'validation_error', 'aceptar una cotización de más de 5 min: 400 (se recotiza)');
    let m = await D.cambiarPropinaDrive(id1, 650);
    ok(m.ok && m.dato.propinaCentavos === 650, 'antes de recoger, la propina se puede cambiar (PATCH)');
    SIM.avanzarDd(id1, 'picked_up');
    m = await D.cambiarPropinaDrive(id1, 900);
    ok(!m.ok && m.estado === 409 && m.codigo === 'update_not_allowed' && m.motivo === 'delivery_picked_up', 'después de recoger: 409 update_not_allowed (delivery_picked_up)');
    SIM.avanzarDd(id1, 'delivered');
    m = await D.cambiarPropinaDrive(id1, 900);
    ok(!m.ok && m.motivo === 'delivery_completed', 'entregada: 409 (delivery_completed) → no hay propina posterior con Drive');

    console.log('6 · Cancelar y el Dasher que se desasigna');
    const id2 = 'tl-hazleton-1049-1';
    await D.cotizarDrive(pedido(id2)); await D.aceptarDrive(id2, { propinaCentavos: 0 });
    let k = await D.cancelarDrive(id2);
    ok(k.ok && k.dato.estado === 'cancelled' && k.dato.motivoCancelacion === 'cancelled_by_creator', 'antes del Dasher: cancelada (cancelled_by_creator)');
    const id3 = 'tl-hazleton-1050-1';
    await D.cotizarDrive(pedido(id3)); await D.aceptarDrive(id3, { propinaCentavos: 0 });
    SIM.avanzarDd(id3, 'confirmed', { dasher: 'John D.' });
    let l = await D.leerEntregaDrive(id3);
    ok(l.ok && l.dato.estado === 'confirmed' && l.dato.dasher === 'John D.', 'confirmada con el Dasher (nombre e inicial)');
    const nC = n0();
    k = await D.cancelarDrive(id3);
    ok(!k.ok && k.estado === 409 && k.codigo === 'cancel_not_allowed' && k.motivo === 'cancellation_window_closed' && n0() === nC + 1, 'con el Dasher asignado: 409 cancel_not_allowed (cancellation_window_closed), una sola llamada');
    SIM.avanzarDd(id3, 'created');
    l = await D.leerEntregaDrive(id3);
    ok(l.ok && l.dato.estado === 'created' && l.dato.dasher === null, 'el Dasher se desasigna antes de recoger: vuelve a «created» (el único retroceso)');
    l = await D.leerEntregaDrive('tl-hazleton-no-existe-1');
    ok(!l.ok && l.estado === 404 && l.codigo === 'unknown_delivery_id', 'una que no existe: 404 unknown_delivery_id');

    console.log('7 · Reintentos y circuito');
    SIM.fallarDd(2, 500);
    let n1 = n0(), t1 = Date.now();
    l = await D.leerEntregaDrive(id3);
    ok(l.ok && n0() === n1 + 3 && Date.now() - t1 >= 2000, `500 dos veces y luego bien: 3 intentos con espera (${Date.now() - t1} ms)`);
    SIM.fallarDd(3, 500); n1 = n0();
    l = await D.leerEntregaDrive(id3);
    ok(!l.ok && l.estado === 500 && n0() === n1 + 3, '500 tres veces: falla después de 3 intentos (el tope)');
    l = await D.leerEntregaDrive(id3);
    ok(!l.ok && l.codigo === 'circuito' && n0() === n1 + 3, 'el corte queda abierto: la siguiente no llama a DoorDash');
    ok((await BD.db().query("select count(*)::int as n from rate_counters where scope = 'corte' and key_hash = 'doordash'")).rows[0].n === 1, 'el corte vive en la base (rate_counters), compartido entre procesos');
    await sinCorte(); SIM.fallarDd(1, 429); n1 = n0();
    l = await D.leerEntregaDrive(id3);
    ok(!l.ok && l.estado === 429 && n0() === n1 + 1, '429: no se reintenta en el momento');
    l = await D.leerEntregaDrive(id3);
    ok(!l.ok && l.codigo === 'circuito' && n0() === n1 + 1, 'y abre el corte 60 s');
    await sinCorte(); SIM.sinFallosDd();
    l = await D.leerEntregaDrive(id3);
    ok(l.ok, 'cerrado el corte, vuelve a llamar');

    console.log('8 · Avisos (webhooks) y lo que se lee');
    ok(!(await D.autorizacionDrive(WH)), 'sin la clave de los avisos: nada entra');
    process.env.DOORDASH_WEBHOOK_AUTH = WH;
    ok(await D.autorizacionDrive(WH) && !(await D.autorizacionDrive(WH.slice(0, -1))) && !(await D.autorizacionDrive(`Basic ${WH}`)) && !(await D.autorizacionDrive(null)), 'la cabecera entera y exacta: una parecida, con prefijo o vacía, no');
    const av = { created_at: '2026-12-11T18:20:00.123Z', event_name: 'DASHER_PICKED_UP', external_delivery_id: id3, dasher_name: 'John D.', dropoff_phone_number: '+15705550123', tip: 400, extra: 'x' };
    const w = D.leerWebhookDrive(av), w2 = D.leerWebhookDrive({ ...av });
    ok(w && Object.keys(w).sort().join() === 'conocido,creado,evento,idEntrega,llave,motivoCancelacion' && w.conocido && w.llave === w2.llave, 'del aviso solo evento, id, hora y motivo; el repetido tiene la misma llave');
    ok(D.leerWebhookDrive({ ...av, event_name: 'DELIVERY_ATTEMPTED' })?.conocido === false && D.leerWebhookDrive({ ...av, external_delivery_id: 'otro id' }) === null, 'un evento que Drive no tiene (DELIVERY_ATTEMPTED, de Parcel) no es conocido; un id ajeno no se lee');
    const vistos = [];
    const rx = http.createServer((req, res) => { let s = ''; req.on('data', (x) => (s += x)); req.on('end', () => { vistos.push([req.headers.authorization, JSON.parse(s).event_name]); res.end('ok'); }); });
    await new Promise((y) => rx.listen(0, '127.0.0.1', y));
    const est = await SIM.avisarDd(`http://127.0.0.1:${rx.address().port}/api/doordash/webhook`, WH, [{ ...av, event_name: 'DASHER_CONFIRMED' }, av], { repetir: 3, desordenar: true });
    rx.close();
    ok(est.length === 6 && vistos.every(([h]) => h === WH) && vistos[0][1] === 'DASHER_PICKED_UP' && vistos[5][1] === 'DASHER_CONFIRMED', 'el simulador manda cada aviso 3 veces, desordenados, con su «Authorization»');
    const e = D.leerEntrega({ external_delivery_id: id3, delivery_status: 'delivered', fee: 975, tracking_url: 'https://evil.example.com/x', dasher_phone_number: '+15705550000', dropoff_contact_given_name: 'María' });
    ok(e && e.seguimiento === null && !JSON.stringify(e).includes('5550000') && !JSON.stringify(e).includes('María'), 'la respuesta en lista blanca: un enlace que no es de DoorDash se descarta; ni el teléfono del Dasher ni el nombre del cliente');
    ok(D.leerEntrega({ external_delivery_id: id3, delivery_status: 'perdida' }) === null, 'un estado fuera de la lista de la API no se lee');

    console.log('9 · Candado de producción');
    process.env.TOLATINO_ENTORNO = 'produccion'; process.env.TOLATINO_DRIVE_SIMULADOR = '1';
    let lanzo = false; try { cargarDrive(); } catch (x) { lanzo = /CANDADO/.test(String(x?.message)); }
    ok(lanzo, 'producción con TOLATINO_DRIVE_SIMULADOR=1: el módulo no carga (CANDADO)');
    delete process.env.TOLATINO_DRIVE_SIMULADOR; process.env.TOLATINO_ENTORNO = 'pruebas';
    D = cargarDrive();
    ok(typeof D.cotizarDrive === 'function', 'sin la variable, carga');
  } finally {
    for (const n of NOMBRES) delete process.env[n];
    await limpiar().catch(() => undefined);
    await SIM.cerrar();
  }
  console.log(`\ndrv9dd1 ${fallas ? '✗' : '✓'} (${checks} comprobaciones, ${fallas} fallas, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
