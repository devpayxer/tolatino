// 10 dic (W1 · 9w-10) · El alta del independiente: lo que faltaba de las pantallas aprobadas, de punta a punta con los archivos REALES
// (apps/web/lib/repartidor-papeles.ts, pruebas/lib/papeles-prueba.cjs; una transacción que se deshace al final).
//   1. misPapeles da los días que faltan para renovar (los pone la base: la pantalla no los calcula).
//   2. El aviso de renovación de antecedentes (barrido): a 30 días, a 7 días (una vez cada uno, con su llave), sin aviso a quien ya pidió la nueva,
//      y el de «venció» (quien pasó su fecha queda en pausa por «antecedentes»).
//   3. El botón del simulador: miSimulador da SU invitación solo mientras está por completar y solo en el sandbox; completarla desde ahí deja «clear».
//   4. La calificación a la vista de quien recibe: el mínimo es el mismo de miCalificacion y la consulta no da el promedio con menos de ese mínimo.
// Uso: DATABASE_URL=… node pruebas/e2e/alt9w10.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path');
const ENT = require('../lib/entorno.cjs');
const { preparar } = require('../lib/papeles-prueba.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { PAP, avisos, suelta, v1, atrasar, ana, bea, papelesListos, pedir, verif, estado, repartidor } = X;
    const de = (u, tpl) => avisos.filter((a) => a.u === u && a.tpl === tpl);
    const activa = async (u) => { await papelesListos(u); const p = await pedir(u); await PAP.simCompletarAntecedentes(u, p.inv, 'clear'); return p; };

    console.log('\n1. Los días para renovar los da la base');
    const pa = await activa(ana);
    const m0 = await PAP.misPapeles(ana);
    ok(m0.antecedentes.estado === 'clear' && m0.antecedentes.dias >= 360, `con la verificación recién aprobada faltan ${m0.antecedentes.dias} días (antecedentes_renovar_dias de la base)`);
    await atrasar(`update driver_background_checks set renew_due = hoy_en_ciudad(city_id) + 29 where id = $1::bigint`, [pa.verificacion]);
    ok((await PAP.misPapeles(ana)).antecedentes.dias === 29, 'a 29 días de renovar, misPapeles dice 29');

    console.log('\n2. El aviso de renovación, por tramo y una sola vez');
    ok((await estado(ana)).s === 'active', 'Ana está activa');
    await PAP.barrerPapeles(); await PAP.barrerPapeles();
    const r30 = de(ana, 'drv_bgc_renueva');
    ok(r30.length === 1 && r30[0].unaVez === `bgc-renueva:${pa.verificacion}:30` && typeof r30[0].vars.fecha === 'string' && typeof r30[0].vars.fecha_en === 'string', `a 29 días: un solo aviso de 30 días, con la fecha en ES y en EN (${r30.map((a) => a.unaVez).join(', ')})`);
    ok((await v1(`select aviso_dias from driver_background_checks where id = $1::bigint`, [pa.verificacion])).aviso_dias === 30, 'el tramo avisado queda en la fila (aviso_dias = 30)');
    await atrasar(`update driver_background_checks set renew_due = hoy_en_ciudad(city_id) + 6 where id = $1::bigint`, [pa.verificacion]);
    await PAP.barrerPapeles(); await PAP.barrerPapeles();
    const r7 = de(ana, 'drv_bgc_renueva');
    ok(r7.length === 2 && r7.some((a) => a.unaVez === `bgc-renueva:${pa.verificacion}:7`), `a 6 días: el aviso de 7 días (${r7.map((a) => a.unaVez).join(', ')}) y no se repite`);
    ok((await estado(ana)).s === 'active' && (await PAP.misPapeles(ana)).falta === null, 'sigue activa: la «clear» vale hasta su fecha');
    ok(de(ana, 'drv_bgc_vencida').length === 0, 'todavía no avisa que venció');

    console.log('\n3. Quien ya pidió la nueva no recibe el aviso (la renueva)');
    await activa(bea);
    const vb = (await v1(`select c.id::text as id from driver_background_checks c where c.user_id = $1::uuid order by c.id desc limit 1`, [bea])).id;
    await atrasar(`update driver_background_checks set renew_due = hoy_en_ciudad(city_id) + 20 where id = $1::bigint`, [vb]);
    const nueva = await pedir(bea);
    ok((await verif(nueva.verificacion)).status === 'invited', 'Bea pide la nueva con un consentimiento nuevo (invitada) mientras la «clear» sigue al día');
    await PAP.barrerPapeles();
    ok(de(bea, 'drv_bgc_renueva').length === 0, 'el barrido no le avisa a Bea que renueve: ya está renovando');
    ok((await PAP.misPapeles(bea)).antecedentes.estado === 'invited', 'y su pantalla dice «invitada» (la más nueva), con la página del servicio por completar');

    console.log('\n4. Venció: pausa y aviso, una vez');
    await atrasar(`update driver_background_checks set renew_due = hoy_en_ciudad(city_id) - 1 where id = $1::bigint`, [pa.verificacion]);
    await PAP.barrerPapeles(); await PAP.barrerPapeles();
    ok((await verif(pa.verificacion)).status === 'expired' && (await estado(ana)).s === 'paused', 'pasada su fecha la verificación vence y Ana queda en pausa');
    const rv = de(ana, 'drv_bgc_vencida');
    ok(rv.length === 1 && rv[0].unaVez === `bgc-vencida:${pa.verificacion}`, `un solo aviso de «venció» (${rv.map((a) => a.unaVez).join(', ')})`);
    const ms = await PAP.misPapeles(ana);
    ok(ms.antecedentes.estado === 'expired' && ms.falta?.codigo === 'antecedentes', `su pantalla: venció, y falta «${ms.falta?.es}»`);
    const tpl = await suelta(`select key, title->>'es' as t_es, title->>'en' as t_en, body->>'es' as b_es, body->>'en' as b_en from notif_templates where key in ('drv_bgc_renueva', 'drv_bgc_vencida') order by key`);
    ok(tpl.rows.length === 2 && tpl.rows.every((r) => r.t_es && r.t_en && r.b_es && r.b_en), 'las dos plantillas existen en ES y en EN');

    console.log('\n4b. Renovó pero la nueva venció o se canceló sin completarse: los avisos siguen (el mismo criterio de driver_antecedentes_vigentes)');
    const dan = await repartidor('Dan'); await activa(dan);
    const vd = (await v1(`select c.id::text as id from driver_background_checks c where c.user_id = $1::uuid order by c.id desc limit 1`, [dan])).id;
    await atrasar(`update driver_background_checks set renew_due = hoy_en_ciudad(city_id) + 6 where id = $1::bigint`, [vd]);
    const nd = await pedir(dan);
    await atrasar(`update driver_background_checks set status = 'expired' where id = $1::bigint`, [nd.verificacion]);
    await PAP.barrerPapeles();
    ok(de(dan, 'drv_bgc_renueva').some((a) => a.unaVez === `bgc-renueva:${vd}:7`), 'la invitación nueva venció sin completarse: el aviso de 7 días le llega');
    await atrasar(`update driver_background_checks set status = 'cancelled' where id = $1::bigint`, [nd.verificacion]);
    await atrasar(`update driver_background_checks set renew_due = hoy_en_ciudad(city_id) - 1 where id = $1::bigint`, [vd]);
    await PAP.barrerPapeles(); await PAP.barrerPapeles();
    ok(de(dan, 'drv_bgc_vencida').some((a) => a.unaVez === `bgc-vencida:${vd}`), 'cancelada la nueva sin completarse, al vencer la vieja le llega el de «venció»');

    console.log('\n4c. Una cuenta vetada o borrada no recibe avisos (renovación ni documentos)');
    for (const st of ['banned', 'deleted']) {
      const x = await repartidor('Eva' + st); await activa(x);
      await atrasar(`update driver_background_checks set renew_due = hoy_en_ciudad(city_id) + 6 where user_id = $1::uuid`, [x]);
      await atrasar(`update driver_documents set expires_on = hoy_en_ciudad(city_id) + 6 where user_id = $1::uuid and status = 'approved'`, [x]);
      await atrasar(`update users set status = $2 where id = $1::uuid`, [x, st]);
      await PAP.barrerPapeles(); await PAP.barrerPapeles();
      ok(de(x, 'drv_bgc_renueva').length === 0 && avisos.filter((a) => a.u === x && a.tpl === 'drv_doc_vence').length === 0, `cuenta «${st}»: ni aviso de renovar ni de documento por vencer`);
    }
    const viva = await repartidor('Eva viva'); await activa(viva);
    await atrasar(`update driver_background_checks set renew_due = hoy_en_ciudad(city_id) + 6 where user_id = $1::uuid`, [viva]);
    await atrasar(`update driver_documents set expires_on = hoy_en_ciudad(city_id) + 6 where user_id = $1::uuid and status = 'approved'`, [viva]);
    await PAP.barrerPapeles();
    ok(de(viva, 'drv_bgc_renueva').length === 1 && avisos.filter((a) => a.u === viva && a.tpl === 'drv_doc_vence').length >= 1, 'control: la misma situación con la cuenta activa sí avisa');

    console.log('\n5. El botón del simulador (solo sandbox)');
    const cris = await repartidor('Cris');
    await X.papelesListos(cris);
    ok((await PAP.miSimulador(cris)) === null, 'sin verificación por completar, no hay botón');
    const pc = await pedir(cris);
    ok((await PAP.miSimulador(cris)) === pc.inv, 'con la verificación invitada, la pantalla recibe SU invitación');
    ok((await PAP.miSimulador(ana)) !== pc.inv, 'la de otra persona no es la suya');
    ok(!(await PAP.simCompletarAntecedentes(ana, pc.inv, 'clear')), 'otra persona no puede completarla con esa invitación');
    ok(await PAP.simCompletarAntecedentes(cris, pc.inv, 'consider') && (await verif(pc.verificacion)).status === 'consider', '«Simular: con algo por revisar» deja la verificación en «consider» (la decide una persona de Confianza)');
    ok((await PAP.miSimulador(cris)) === null, 'ya completada, el botón desaparece');
    // En producción (modo apagado) no hay botón ni simulador.
    const { cargar } = require('../lib/ts-servidor.cjs');
    const Pprod = cargar('apps/web/lib/antecedentes-proveedor.ts', { './entorno': { ENTORNO: 'produccion' } });
    ok(Pprod.modoAntecedentes() === 'apagado', 'en producción el proveedor está apagado: miSimulador devuelve null (comprueba modoAntecedentes)');
    const src = fs.readFileSync(path.join(ENT.RAIZ, 'apps/web/lib/repartidor-papeles.ts'), 'utf8');
    ok(/export async function miSimulador[\s\S]*?if \(P\.modoAntecedentes\(\) !== "simulador"/.test(src), 'miSimulador sale primero si el modo no es «simulador»');

    console.log('\n6. La calificación a la vista de quien recibe');
    const env = fs.readFileSync(path.join(ENT.RAIZ, 'apps/web/lib/reparto-envios.ts'), 'utf8'), tramo = fs.readFileSync(path.join(ENT.RAIZ, 'apps/web/lib/repartidor-tramo.ts'), 'utf8');
    const minVis = Number(/export const MIN_CALIF_VISIBLE = (\d+);/.exec(env)?.[1]), minCal = Number(/export const MIN_CALIFICACIONES = (\d+);/.exec(tramo)?.[1]);
    ok(minVis > 0 && minVis === minCal, `el mínimo para enseñar la calificación (${minVis}) es el de miCalificacion (${minCal})`);
    const sql = /const CALIF_SQL = `([^`]*)`/.exec(env)?.[1]?.replace('${MIN_CALIF_VISIBLE}', String(minVis));
    ok(!!sql && !/note/.test(sql), 'la consulta toma solo las estrellas (nunca la nota escrita)');
    const D = (await v1(`select gen_random_uuid()::text as u`)).u;
    const calif = async () => (await v1(`select ${sql.replace(/d\.user_id/g, '$1::uuid')} as c`, [D])).c;
    const poner = async (n, estrellas) => { for (let i = 0; i < n; i++) await atrasar(`insert into mandao_orders (operation_id, city_id, user_id, pm, seen_cents, stars, rated_leg_id, rated_driver, rated_at) values ((select coalesce(max(operation_id), 0) + 1 from mandao_orders), 'hzl', $1::uuid, 'pm_sim_abc', 1000, $2, 1, $3::uuid, now())`, [ana, estrellas, D]); };
    await poner(minVis - 1, 5);
    ok((await calif()) === null, `con ${minVis - 1} calificaciones no se enseña ninguna`);
    await poner(1, 4);
    ok(await calif() === 4.8, `con ${minVis} (cuatro de 5 y una de 4) se enseña el promedio de una decimal: ${await calif()}`);
  } catch (e) {
    ok(false, `se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})();
