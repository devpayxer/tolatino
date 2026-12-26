// 5 dic (9w-11s) · Lo común de las pruebas del servidor de la app de quien pide un Mandao (pruebas/e2e/mdo9w11s.cjs y pruebas/alreves/alrevesMandaoCliente.cjs):
// sobre lo que arma pruebas/lib/envios-prueba.cjs › preparar() (UNA transacción que se deshace al final), los archivos REALES de 9w-11s
// (apps/web/lib/mandao-cliente.ts, mandao-gente.ts, mandao-avisos.ts) con reparto-envios.ts, reparto-tarifas.ts y repartidor-dinero.ts reales. Lo único de
// mentira: Stripe (PAS: retiene y cobra en el simulador; una tarjeta «pm_sim_rechaza_…» la rechaza), la ruta (la mide un OSRM de mentira en línea recta
// × 1.25, así «muy lejos» se puede probar), el geocodificador (puntoFinal: el pin, o el punto de la calle en LUGARES) y el proveedor de SMS (SMS anota lo
// que saldría). El despacho es el real de X (X.D). La captura del cobro del tramo al «Recogí» es la real (9w-12c: mandao-barrido.ts › capturarAlRecoger,
// capturar()). 9w-12c: la tarjeta es una GUARDADA de quien pide (payment_methods; pmDe la hace suya: el id de Stripe es único), los avisos se anotan
// (AVISOS) y el barrido del Mandao (MB) es el real.
const { randomUUID } = require('crypto');
const { modosDelSandbox } = require('./pasarela-mentira.cjs');
const { cargar } = require('./ts-servidor.cjs');
const { candadoCon } = require('./candado-tramo.cjs');

const normalizar = (x) => { const d = String(x ?? '').replace(/\D/g, ''); const t = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(t) ? `+1${t}` : null; };
const metros = (a, b) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
};
// Un punto a ~12 mi de Hazleton (la tarifa de pruebas llega hasta 8 mi).
const LEJOS = { lat: 41.06, lng: -75.82 };

async function montarMandao(X) {
  // El dinero del repartidor (9w-2) encendido SOLO dentro de la transacción (se deshace al cerrar).
  await X.suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'repartidor.dinero'`);
  const PAGOS = [], SMS = [], AVISOS = [], BORRADAS = [];
  // 9w-12k1 · Cada vez que algo suelta lo retenido de un tramo por el candado (soltarTramoConCandado): { tramo, espera } (pruebas/lib/candado-tramo.cjs).
  const CANDADOS = [];
  // H.alRetener(o): lo que pasa MIENTRAS Stripe retiene (el cobro ya nació en la base): un caso al revés mete ahí el toque de otra persona; si devuelve
  // algo, esa es la respuesta de Stripe (p. ej. un rechazo). H.medios: el almacén de fotos «listo» (la purga de las fotos sin Mandao borra; BORRADAS anota).
  // H.smsEstado (9w-12j1): lo que contesta el proveedor de SMS de mentira (por defecto «pendiente»; «fallo» = no le llegó).
  const H = { alRetener: null, medios: false, antesDeTras: null, smsEstado: null };
  const PAS = {
    modo: () => 'simulador', ...modosDelSandbox(),
    cliente: async () => null,
    retenerPlataforma: async (o) => {
      PAGOS.push({ que: 'retener', ...o });
      if (H.alRetener) { const y = await H.alRetener(o); if (y) return y; }
      if (/^pm_sim_rechaza/.test(o.pm)) return { ok: false, codigo: 'card_declined', mensaje: { es: 'Tu banco rechazó la tarjeta.', en: 'Your bank declined the card.' } };
      return { ok: true, estado: 'retenido', pi: `pi_sim_${o.idem}` };
    },
    capturarPlataforma: async (pi, monto) => { PAGOS.push({ que: 'capturar', pi, monto }); return { ok: true, cobrado: monto }; },
  };
  const T = cargar('apps/web/lib/reparto-tarifas.ts', { './db': X.B, './admin': { auditar: async () => {} },
    './ruta-servidor': { rutaServidor: async (a, b) => { const m = Math.round(metros(a, b) * 1.25); return { metros: m, viajeMetros: m, viajeSegundos: Math.round(m / 13) }; }, puntoValido: () => true },
    './ruta': { puntoDelRepartidor: async () => null } });
  let M = null;
  // El geocodificador: el pin (si vino) o el punto de la calle escrita; lo demás, «no la encontramos». Como el de verdad (direcciones.ts › puntoFinal), un
  // pin a más de 250 m de la calle que ubicó no vale (9w-12h2: la dirección del link también pasa por aquí).
  const LUGARES = { '120 N Wyoming St': X.P.norte, '300 S Church St': X.P.sur, '45 W Broad St': X.P.oeste, '9 Lejos Rd': LEJOS };
  const puntoFinal = async (_d, calle, _zip, pin) => {
    const ref = LUGARES[calle];
    if (pin) return ref && metros(pin, ref) > 250 ? { error: true } : { error: false, lat: pin.lat, lng: pin.lng };
    return ref ? { error: false, lat: ref.lat, lng: ref.lng } : { error: true };
  };
  const PU = cargar('apps/web/lib/llamada-puente.ts', { './db': X.B, './cifrado': X.CIF });
  const E = cargar('apps/web/lib/reparto-envios.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': X.B }), './db': X.B, './cifrado': X.CIF, './cuenta': { normalizarTelefono: normalizar }, './reparto-tarifas': T, './admin': {}, './ruta-servidor': {},
    './direcciones': { puntoFinal },
    // H.antesDeTras(op): lo que pasa entre el precio del link y la retención (9w-12h2: el tope de «la pone la otra persona» que el precio pasó).
    './mandao-cliente': { __esModule: true, trasLaDireccion: async (op) => { if (H.antesDeTras) await H.antesDeTras(op); return M.trasLaDireccion(op); } } });
  const RD = cargar('apps/web/lib/repartidor-dinero.ts', { './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': X.B, './admin': { auditar: async () => {} }, './cobro-fuera': { SIN_RESPUESTA: new Set(['sin_respuesta']) },
    './pagos/pasarela': { pasarela: PAS }, './pagos/verificacion': { pideVerificar: () => null },
    './cobros': { soltarSuelta: async (pi) => { PAGOS.push({ que: 'soltar', pi }); return { e: 'liberada' }; }, capturaSinRespuesta: () => false, HORAS_LLAVE_STRIPE: 24, llaveDe: (a) => a },
    './dinero-alertas': { alertarOtroMonto: async () => {} }, './avisos': { avisar: async () => true },
    // 9w-12k1 · Lo retenido de un tramo se suelta SOLO por soltarTramoConCandado (el real, pruebas/lib/candado-tramo.cjs), con ESTE repartidor-dinero.ts.
    './repartidor-ofertas': candadoCon(X.B, () => RD, CANDADOS) });
  const CANDADO = candadoCon(X.B, () => RD, CANDADOS);
  const G = cargar('apps/web/lib/mandao-gente.ts', { './db': X.B, './cifrado': X.CIF, './cuenta': { normalizarTelefono: normalizar }, './ruta-servidor': {}, './llamada-puente': PU,
    './direcciones': { puntoFinal: async (_d, calle, _zip, pin) => { const p = pin ?? LUGARES[calle]; return p ? { lat: p.lat, lng: p.lng, error: null } : { lat: null, lng: null, error: 'no' }; } } });
  // S-78 · La baja, la de verdad; su tope al día (números distintos por persona) no cuenta aquí: lo prueba avisos-por-su-puerta.
  const BAJA = cargar('apps/web/lib/sms/baja.ts', { '../db': X.B, '../cifrado': X.CIF, '../topes': { cuentaTope: async () => 1, sumarTope: async () => 1 } });
  const AV = cargar('apps/web/lib/mandao-avisos.ts', { './sms/baja': BAJA, './db': X.B, './cifrado': X.CIF, './llamada-puente': PU, // 9w-12j1 · El SMS del link de un Mandao (origen mandao:<operación>) también queda en sms_outbox con el estado que contestó el proveedor de mentira: el
    // seguimiento dice lo que de verdad pasó con él (linkSms).
    './sms': { enviarSms: async (x) => {
      SMS.push(x);
      // Revisión de 9w-12l1 · H.smsEstado también puede ser una función del SMS (p. ej. que falle solo el de quien entrega).
      const estado = (typeof H.smsEstado === 'function' ? H.smsEstado(x) : H.smsEstado) ?? 'pendiente';
      // 9w-12l1 · También el de quien entrega (mandao-origen:<operación>), como el real.
      if (/^mandao(?:-origen)?:\d+$/.test(String(x.origen?.id ?? ''))) {
        // Nace «pendiente» (o «sin_proveedor») y avanza por los pasos que deja sms_outbox_antes (0142), como el real.
        const id = (await X.suelta(`insert into sms_outbox (city_id, to_hash, to_last4, tpl, origin_kind, origin_id, chars, provider, status, max_attempts, is_test)
          values ($1, encode(sha256(convert_to($2, 'UTF8')), 'hex'), right($2, 4), $3, $4, $5, 10, 'sim', $6, 1, true) returning id::text`,
          [x.ciudad ?? null, x.tel, x.tpl ?? null, x.origen.kind, x.origen.id, estado === 'sin_proveedor' ? 'sin_proveedor' : 'pendiente'])).rows[0].id;
        const pasos = { enviado: ['enviado'], entregado: ['enviado', 'entregado'], fallo: ['fallo'], vencido: ['vencido'], reintento: ['reintento'] }[estado] ?? [];
        for (const e of pasos) await X.suelta(`update sms_outbox set status = $2, next_at = case when $2 = 'reintento' then now() + interval '5 minutes' end where id = $1::bigint`, [id, e]);
      }
      return { id: String(SMS.length), estado };
    } } });
  M = cargar('apps/web/lib/mandao-cliente.ts', { './db': X.B, './mandao-gente': G, './repartidor-dinero': RD, './reparto-envios': E, './reparto-tarifas': T, './ruta-servidor': {},
    './pagos/pasarela': { pasarela: PAS }, './repartidor-ofertas': { ...X.D, soltarTramoConCandado: CANDADO.soltarTramoConCandado }, './mandao-avisos': AV,
    './avisos': { avisar: async (...a) => { AVISOS.push(a); return true; } } });
  // 9w-12l1 · El despacho de verdad (X.D) avisa «nadie lo tomó» a la otra persona con ESTE mandao-cliente (sus SMS caen en SMS).
  if (X.NADIE) X.NADIE.f = (leg) => M.avisarNadieALaOtra(leg);
  if (X.NADIE) X.NADIE.idas = () => M.avisarIdasCorridas();
  // 9w-12j1 · Las alertas de dinero del barrido del Mandao (retenciones por vencer) se anotan en ALERTAS (una por sujeto, como money_alerts); CERRADAS, las
  // que se cierran solas.
  const ALERTAS = [], CERRADAS = [];
  const DA = { alertar: async (kind, sujeto, x) => { if (ALERTAS.some((a) => a.kind === kind && a.sujeto === sujeto)) return false; ALERTAS.push({ kind, sujeto, x }); return true; },
    alertarOReabrir: async (kind, sujeto, x) => { ALERTAS.push({ kind, sujeto, x }); return true; }, alertarOtroMonto: async () => {},
    cerrarAlertaSola: async (kind, sujeto, nota) => { CERRADAS.push({ kind, sujeto, nota }); return true; } };
  const MB = cargar('apps/web/lib/mandao-barrido.ts', { './foto-libre': { conFotoLibre: async (_id, f) => { await f(); return true; }, fotoSeQueda: async () => false }, './db': X.B, './fotos-privadas': { borrarConVariantes: async (url) => { BORRADAS.push(url); } }, './medios': { mediosListos: () => !!H.medios },
    './barrido-uno': cargar('apps/web/lib/barrido-uno.ts', { './db': X.B }), './mandao-cliente': M, './repartidor-dinero': RD, './dinero-alertas': DA, './repartidor-ofertas': CANDADO,
    './avisos': { avisar: async (...a) => { AVISOS.push(a); return true; } } });

  // Una dirección guardada de la persona (user_addresses), en ese punto.
  const casa = async (u, p = X.P.centro, calle = '118 E Broad St') => (await X.v1(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality)
    values ($1::uuid, 'casa', $2, '', '18201', 'hzl', not exists (select 1 from user_addresses x where x.user_id = $1::uuid and x.is_default and x.removed_at is null), st_setsrid(st_makepoint($3, $4), 4326)::geography, 'numero') returning id::text`, [u, calle, p.lng, p.lat])).id;
  let n = 1000 + Math.floor(Math.random() * 7000);
  // Un contacto de «tu gente» (teléfono 570-555 nuevo; con la calle de LUGARES o sin dirección).
  const contacto = async (u, nombre, calle = '120 N Wyoming St') => {
    const r = await M.agregarContacto(u, { nombre, telefono: X.telOtra(n++), ciudad: 'hzl', lugar: calle ? { calle, zip: '18201' } : null });
    if (!r.ok) throw new Error(`agregar contacto: ${r.msg.es}`);
    return r.id;
  };
  // La tarjeta guardada de cada persona (el id de Stripe es único en payment_methods: el mismo «pm_sim_…» con lo de la persona detrás).
  const pmDe = (u, pm) => `${pm}_${String(u).replace(/-/g, '').slice(0, 10)}`;
  const guardarTarjeta = async (u, pm) => X.suelta(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated)
    values ($1::uuid, $2, 'visa', '4242', '12/30', false, 'active', true) on conflict (stripe_pm_id) do nothing`, [u, pm]);
  for (const u of [X.pide, X.otroUsuario]) for (const pm of ['pm_sim_visa_4242', 'pm_sim_rechaza_0002']) await guardarTarjeta(u, pmDe(u, pm));
  // Pedir con lo que el servidor cotizó (el camino de la pantalla: cotizar, enseñar, pagar). `o` cambia lo que el caso necesite.
  const base = (u, para, dir, o = {}) => ({ ciudad: 'hzl', tipo: 'fetch', vuelta: false, miDireccion: dir, para, direccion: 'guardada', que: 'Llaves de la casa', categoria: 'llaves', tamano: 'envelope',
    cuando: 'asap', ventana: null, acepto: true, lista: X.lista, propinaCents: 0, pm: 'pm_sim_visa_4242', repetir: false, clave: randomUUID(), ...o, pm: pmDe(u, o.pm ?? 'pm_sim_visa_4242') });
  const pedir = async (u, b) => {
    await guardarTarjeta(u, b.pm);
    const c = await M.cotizarMandao(u, b);
    if (!c.ok) return { cot: c, r: c };
    const r = await M.pedirMandao(u, { ...b, cotizaciones: c.cot.tramos.map((t) => t.cotizacion), totalVistoCents: c.cot.totalConPropinaCents, topeVistoCents: c.cot.topeCents });
    return { cot: c, r };
  };
  const op = async (numero) => (await X.v1(`select id::text from operations where number = $1`, [numero])).id;
  const legs = async (numero) => (await X.suelta(`select l.id::text, l.seq, l.status, l.quote_id::text as q from delivery_legs l join operations o on o.id = l.operation_id where o.number = $1 order by l.seq`, [numero])).rows;
  const cobros = async (numero) => (await X.suelta(`select c.id::text, c.kind, c.status, c.amount_cents as monto, c.driver_user::text as drv, c.after_delivery as despues
    from leg_charges c join operations o on o.id = c.operation_id where o.number = $1 order by c.id`, [numero])).rows;
  // La captura del tramo al «Recogí» (9w-12c): la real, la que llama repTramoPaso (capturarAlRecoger; el tramo ya «picked_up»).
  const capturar = async (leg) => {
    if (!(await MB.capturarAlRecoger(leg))) throw new Error(`capturar: el tramo ${leg} no tiene cobro retenido para cobrar al recoger`);
  };
  // Cambiar la tarifa vigente de Hazleton (una fila nueva, como la pone el Super Admin: con quién y por qué), con el cargo del Mandao + 100.
  const cambiarTarifa = async () => {
    const cols = (await X.suelta(`select column_name as c from information_schema.columns where table_name = 'delivery_rates' and is_identity = 'NO' and is_generated = 'NEVER'
      and column_name not in ('effective_from', 'created_by', 'reason', 'created_at') order by ordinal_position`)).rows.map((x) => x.c);
    const sel = cols.map((c) => (c === 'mandao_fee_cents' ? 'least(mandao_fee_cents + 100, 2000)' : c)).join(', ');
    return (await X.v1(`insert into delivery_rates (${cols.join(', ')}, created_by, reason) select ${sel}, $1::uuid, 'Prueba: cambia la tarifa' from delivery_rates where id = (reparto_tarifa_vigente('hzl')).id returning id::text`, [X.admin])).id;
  };
  // El token del link que salió por SMS (el texto lleva …/envio/<token>).
  const tokenDelSms = () => { const t = /\/envio\/([A-Za-z0-9_-]{22})/.exec(SMS[SMS.length - 1]?.texto ?? ''); return t ? t[1] : null; };
  return { M, G, E, T, RD, AV, MB, PU, PAS, H, CANDADOS, PAGOS, SMS, AVISOS, BORRADAS, ALERTAS, CERRADAS, pmDe, guardarTarjeta, LEJOS, LUGARES, casa, contacto, base, pedir, op, legs, cobros, capturar, cambiarTarifa, tokenDelSms };
}

module.exports = { montarMandao, LEJOS };
