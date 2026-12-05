// 9w-6 · Lo común de las pruebas de la llamada con número oculto (pruebas/e2e/lla9w6.cjs y pruebas/alreves/alrevesLlamada.cjs), encima de
// pruebas/lib/envios-prueba.cjs (UNA transacción que se deshace al final; los Envíos, el despacho y los repartidores de prueba). Los archivos REALES
// apps/web/lib/llamada.ts y voz-proveedor.ts (transpilados con ts-servidor.cjs), con el SIMULADOR de Telnyx (sin llaves: lo que corre en el sandbox): los
// eventos van firmados con su llave Ed25519 por el mismo camino que el webhook de verdad (recibirEventoVoz) y las órdenes quedan en ordenesSimulador()
// (con la HUELLA del número al que se puenteó y el número que se mostró, nunca un número de nadie). Las alertas del dinero quedan anotadas (no salen).
// «reparto.llamada_oculta» encendido SOLO dentro de la transacción. El secreto de la app (AUTH_SECRET) es uno de prueba si la corrida no trae el suyo.
const { randomBytes } = require('crypto');
const { cargar } = require('./ts-servidor.cjs');
const envios = require('./envios-prueba.cjs');
const telLibre = require('./telefono-libre.cjs');

// Los dos archivos de la llamada (y canales-proveedor.ts, que tiene las llaves y la dirección de Telnyx) sobre la base B, con el entorno `entorno` (produccion = el simulador no existe) y las llaves `llaves` (ninguna = simulador).
function montarLlamada(X, o = {}) {
  const llaves = o.llaves ?? {};
  const doble = { llaveYa: (n) => llaves[n] ?? null, llave: async (n) => llaves[n] ?? null };
  const CP = cargar('apps/web/lib/compa/canales-proveedor.ts', { '../llaves-proveedores': doble });
  const V = cargar('apps/web/lib/voz-proveedor.ts', { './entorno': { ENTORNO: o.entorno ?? 'pruebas' }, './cifrado': X.CIF, './compa/canales-proveedor': CP });
  const ALERTAS = [];
  const L = cargar('apps/web/lib/llamada.ts', { './db': X.B, './cifrado': X.CIF, './voz-proveedor': V,
    './llamada-puente': cargar('apps/web/lib/llamada-puente.ts', { './db': X.B, './cifrado': X.CIF }),
    './dinero-alertas': { alertar: async (kind, sujeto, x) => { if (ALERTAS.some((a) => a.kind === kind && a.sujeto === sujeto)) return false; ALERTAS.push({ kind, sujeto, x }); return true; } } });
  return { V, L, ALERTAS };
}

async function preparar() {
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) process.env.AUTH_SECRET = `prueba-9w6-${randomBytes(24).toString('hex')}`;
  const X = await envios.preparar();
  // Si algo de lo de abajo falla, nadie recibe X para cerrarlo: se cierra aquí (guardián pruebaConfirmaSoloEnSuBase).
  let entregado = false;
  try {
  const { suelta, v1, E, CIF, D, NEG, pide, indep, uIndep, P, lugar, foto, tramos, retener, nuevo } = X;
  await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.llamada_oculta'`);
  const { V, L, ALERTAS } = montarLlamada(X);
  const config = (k, n) => suelta(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, n]);
  const telDe = async (u) => (await v1(`select phone from users where id = $1::uuid`, [u])).phone;
  const normal = (t) => { const d = String(t).replace(/\D/g, ''); return `+1${d.length === 11 ? d.slice(1) : d}`; };
  // Un Mandao «Que me traigan algo» (la otra persona entrega; quien pide recibe en su casa), con el teléfono de la otra persona que se elija, aceptado por
  // Inés (independiente). Devuelve la operación, su tramo y el teléfono de la otra persona (E.164).
  // Un teléfono 570-555 que no es de ninguna cuenta (ni de las de esta transacción): el de la otra persona, o uno «desconocido».
  const telLibreNuevo = () => telLibre.telNuevo((q, p) => v1(q, p));
  const mandaoAceptado = async (o = {}) => {
    const tel = o.tel ?? await telLibreNuevo();
    const m = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St'), otra: { nombre: 'Rosa Gómez', telefono: tel, lugar: lugar(P.norte) } });
    if (!m.ok) throw new Error(`crear: ${m.msg.es}`);
    const [t] = await tramos(m.id);
    const c = await X.abrir(m.id, t.id); if (!c.ok) throw new Error(`abrir: ${c.msg.es}`);
    const a = await X.asignar(t.id, indep); if (!a.ok) throw new Error(`asignar: ${a.msg.es}`);
    return { op: m.id, numero: m.numero, leg: t.id, tel: normal(tel) };
  };
  // Un Envío del negocio (Llevar) aceptado por Fito (fijo del negocio).
  const envioAceptado = async () => {
    const e = await nuevo({ userId: pide, negocio: NEG }, { tipo: 'deliver', paga: 'business' });
    if (!e.ok) throw new Error(`crear: ${e.msg.es}`);
    const [t] = await tramos(e.id);
    const c = await X.abrir(e.id, t.id); if (!c.ok) throw new Error(`abrir: ${c.msg.es}`);
    const a = await X.asignar(t.id, X.fijo); if (!a.ok) throw new Error(`asignar: ${a.msg.es}`);
    return { op: e.id, numero: e.numero, leg: t.id };
  };
  // De «aceptado» a «Entregado», como la app del repartidor.
  const entregar = async (leg, u = uIndep) => {
    const rep = { userId: u, papel: 'driver' };
    for (const [a, o] of [['at_pickup'], ['recogida'], ['picked_up', { bolsa: { revisados: 1, total: 1 } }], ['at_dropoff'], ['codigo'], ['delivered']]) {
      if (a === 'recogida') { const f = await E.pruebaTramo(u, leg, 'recogida', await foto(u, { leg })); if (!f.ok) throw new Error(`foto: ${f.msg.es}`); continue; }
      if (a === 'codigo') { const k = await E.codigoTramo(u, leg, (await v1(`select code from delivery_leg_codes where leg_id = $1::bigint`, [leg])).code); if (!k.ok) throw new Error(`código: ${k.msg.es}`); continue; }
      if (a === 'at_pickup' || a === 'at_dropoff') await X.enElLugar(u, leg, a === 'at_pickup' ? 'pickup' : 'dropoff');   // 9w-12i1 · la geocerca (0290)
      const r = await E.moverTramo(rep, leg, a, o); if (!r.ok) throw new Error(`${a}: ${r.msg.es}`);
    }
  };
  const llamadas = async (leg) => (await suelta(`select id::text, caller_role as de, callee_role as a, status, duration_sec as d, cost_cents as c, end_reason as motivo, caller_hash is not null as huella
    from masked_calls where leg_id = $1::bigint order by masked_calls.id`, [leg])).rows;
  const costoMes = async () => v1(`select llamadas, segundos::int, sin_intento, costo_cents::int as costo from llamada_costo_mes()`);
  // Lo que el simulador recibió desde el punto `antes` (para mirar una llamada).
  const ordenes = (antes) => V.ordenesSimulador().slice(antes);
  entregado = true;
  return { ...X, V, L, ALERTAS, telLibreNuevo, config, telDe, normal, mandaoAceptado, envioAceptado, entregar, llamadas, costoMes, ordenes, montarLlamada: (o) => montarLlamada(X, o) };
  } finally { if (!entregado) await X.cerrar(); }
}

module.exports = { preparar, montarLlamada };
