// 14 dic · Seguridad · S-18 y S-07, con los archivos REALES (lib/repartidor-ofertas.ts, repartidor-dinero.ts; pruebas/lib/envios-prueba.cjs) en UNA
// transacción que se deshace al final.
//   1. (S-18) Un Envío del negocio: Fito (su fijo) lo acepta; el negocio se lo quita (reasignarTramo, sin destino). En las rondas siguientes Fito ya no es
//      candidato (como quien lo soltó): la ronda nueva va a Dora (otra fija del negocio), no a él; el negocio sí se lo puede volver a dar a mano (directa).
//   2. (S-07) Fito, fijo sin alta de independiente: soloFijo dice que sí; no abre cuenta de pagos y el 360° del Super Admin no le muestra saldo; Inés
//      (independiente) sí tiene las dos (control).
// Uso: DATABASE_URL=… node pruebas/e2e/seg14quitado.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
(async () => {
  let X = null;
  try {
    X = await preparar();
    const { E, D, suelta, v1, NEG, pide, fijo, uFijo, uIndep, nuevo, tramos, usuario } = X;
    const negocio = { userId: pide, negocio: NEG };
    const cand = async (leg, fase) => (await suelta(`select user_id::text as u from despacho_candidatos($1::bigint, $2)`, [leg, fase])).rows.map((x) => x.u);
    console.log('\n1. Quitado cuenta como soltado');
    const e = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [e1] = await tramos(e.id);
    await E.cotizarTramos(e.id);
    ok((await D.buscarRepartidor(e1.id)).ok, 'buscar repartidor');
    const of = await v1(`select id::text from delivery_offers where leg_id = $1::bigint and status = 'open'`, [e1.id]);
    const ac = await D.aceptarTramo(uFijo, of.id);
    ok(ac.ok && (await v1(`select driver_id::text as d from delivery_legs where id = $1::bigint`, [e1.id])).d === fijo, 'Fito lo acepta');
    const uDora = await usuario('Dora');
    await v1(`insert into delivery_drivers (business_id, user_id, display_name, status, accepted_at, online) values ($1, $2, 'Dora Prueba', 'active', now(), true) returning id::text`, [NEG, uDora]);
    const q = await D.reasignarTramo(negocio, e1.id, 'Prueba: se lo quitamos', null);
    ok(q.ok, `el negocio se lo quita${q.ok ? '' : ': ' + q.msg.es}`);
    const ev = await v1(`select actor_role, from_status, detail->>'quitado' as q from delivery_leg_events where leg_id = $1::bigint and to_status = 'searching' order by id desc limit 1`, [e1.id]);
    ok(ev.actor_role === 'business' && ev.from_status === 'accepted' && ev.q === uFijo, 'el evento deja a quien lo llevaba (detail.quitado)');
    const nueva = await v1(`select id::text from delivery_offers where leg_id = $1::bigint and status = 'open'`, [e1.id]);
    const destinos = nueva ? (await suelta(`select user_id::text as u from delivery_offer_targets where offer_id = $1::bigint`, [nueva.id])).rows.map((x) => x.u) : [];
    ok(destinos.includes(uDora) && !destinos.includes(uFijo), 'la ronda siguiente va a Dora, no a Fito');
    // Esa oferta se cierra (como el despacho, con su marca) para mirar la ronda del equipo desde «buscando».
    await suelta(`select set_config('tl.despacho', '1', true)`);
    await suelta(`update delivery_offer_targets set outcome = 'cancelled' where offer_id = $1::bigint and outcome is null`, [nueva?.id ?? 0]);
    await suelta(`update delivery_offers set status = 'cancelled' where leg_id = $1::bigint and status = 'open'`, [e1.id]);
    await suelta(`select set_config('tl.despacho', '', true)`);
    if ((await v1(`select status from delivery_legs where id = $1::bigint`, [e1.id])).status === 'offered') await suelta(`select (tramo_mover($1::bigint, 'searching', null, 'system', null, 'Prueba: la oferta se cerró', null, null, null)).id`, [e1.id]);
    ok(!(await cand(e1.id, 'fijo')).includes(uFijo) && (await cand(e1.id, 'fijo')).includes(uDora), 'en la ronda del equipo Fito ya no es candidato; Dora sí');
    ok((await v1(`select despacho_lo_dejo($1::bigint, $2::uuid) as x`, [e1.id, uFijo])).x === true && (await v1(`select despacho_lo_dejo($1::bigint, $2::uuid) as x`, [e1.id, uDora])).x === false, 'despacho_lo_dejo: sí para Fito, no para Dora');
    ok((await cand(e1.id, 'directa')).includes(uFijo), 'control: a mano (directa) el negocio sí se lo puede volver a dar');
    console.log('\n2. El fijo sin alta: sin cobros ni saldo de independiente');
    const RD = cargar('apps/web/lib/repartidor-dinero.ts', { './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': X.B, './admin': { auditar: async () => {} }, './cobro-fuera': { SIN_RESPUESTA: new Set(['sin_respuesta']), VIEJO: { es: 'viejo', en: 'old' } },
      './pagos/pasarela': { pasarela: { cuentaRepartidorCrear: async () => 'acct_sim_x', cuentaEnlace: async () => 'https://ejemplo.test/x' } }, './pagos/verificacion': { pideVerificar: () => null },
      './cobros': { soltarSuelta: async () => ({ e: 'liberada' }), capturaSinRespuesta: () => false, HORAS_LLAVE_STRIPE: 24, llaveDe: (a) => a },
      './dinero-alertas': {}, './avisos': {}, './repartidor-ofertas': {} });
    const staff = { id: X.admin ?? pide, cities: [], puede: () => true };
    ok(await RD.soloFijo(uFijo) === true && await RD.soloFijo(uIndep) === false, 'soloFijo: Fito sí, Inés no');
    const cu = await RD.abrirCuentaRepartidor(uFijo);
    ok(!cu.ok && cu.msg.es === RD.SOLO_INDEP.es, `Fito no abre cuenta de pagos: «${cu.ok ? 'se abrió' : cu.msg.es}»`);
    ok(await RD.saldoRepartidor(staff, uFijo) === null, 'el 360° no muestra saldo de Fito');
    ok(await RD.saldoRepartidor(staff, uIndep) !== null, 'control: el de Inés sí');
  } catch (x) { fallas++; console.error('✗', x.stack ?? x.message); }
  finally { if (X) await X.cerrar().catch((e) => { fallas++; console.error('✗', e.message); }); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ' · FALLA' : ''}`);
  process.exit(fallas ? 1 : 0);
})();
