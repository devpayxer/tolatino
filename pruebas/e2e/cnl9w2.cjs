// W2 · «Cancelar con devolución completa» de un Envío de negocio que nadie tomó (LAUNCH «Envío de un negocio que nadie tomó, en el panel», §3.6), LA LIBRERÍA REAL
// (lib/envios-cancelar.ts con el repartidor-dinero.ts real y su pasarela de SIMULADOR) en UNA transacción que se deshace al final. Lo que se comprueba:
//   1. nadie lo tomó con lo solo RETENIDO: se cancela, se suelta lo retenido y no hay devoluciones («No se cobró nada»);
//   2. lo ya CAPTURADO se devuelve completo (el servidor decide el monto), con su llave `dev-env-<llave>-c<cobro>`, quién la pidió y su auditoría (la de
//      cancelar con su llave y la de cada devolución); el cobro queda devuelto;
//   3. la misma llave otra vez no cancela ni devuelve dos veces: contesta lo que pasó;
//   4. lo ya devuelto o en camino no se vuelve a devolver (solo el resto); más de lo cobrado nunca;
//   5. juntos o ninguno: lo que no se deja (otro negocio, interruptor apagado, repartidor en camino, ya entregado, llave rara) no cancela ni devuelve nada;
//   6. la segunda firma (0310): una devolución que pasa del umbral nace «por aprobar» y NO sale a Stripe.
// Uso: PRUEBAS_URL=… node pruebas/e2e/cnl9w2.cjs  (con correr.mjs --servir).
const ENT = require('../lib/entorno.cjs');
const ENV = require('../lib/envios-prueba.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { randomUUID } = require('crypto');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

(async () => {
  console.log('W2 · Cancelar un Envío con devolución completa (la librería real)');
  const X = await ENV.preparar();
  try {
    const { B, E, D, suelta, v1, atrasar, nuevo, tramos, abrir, retener, estado, pide, admin, uIndep, fijo, P, lugar, NEG, OTRO_NEG, SUELTOS } = X;
    const RDM = require('../lib/repartidor-dinero.cjs').montar(B).RD;
    const AV = [];
    const RD = { ...X.RD, ejecutarDevolucionTramo: RDM.ejecutarDevolucionTramo, devolverTramo: RDM.devolverTramo, intencionDevolucionTramo: RDM.intencionDevolucionTramo, devolucionDelNegocio: RDM.devolucionDelNegocio,
      avisarDevolucionPorAprobar: async (...a) => { AV.push(a); } };
    const EC = cargarApp('apps/web/lib/envios-cancelar.ts', { 'apps/web/lib/db.ts': B, 'apps/web/lib/repartidor-ofertas.ts': D, 'apps/web/lib/repartidor-dinero.ts': RD });
    const neg = { userId: pide, negocio: NEG };
    // Quien cancela es persona activa del negocio con la parte «Entrega» del panel (como lo pide accesoPanel(id, "dlv"); intencionDevolucionTramo lo vuelve a mirar).
    await suelta(`insert into business_members (business_id, user_id, kind, display_name, role, status, show_on_page, panel_access, since_year, sort, same_as_business_hours)
      select $1, $2::uuid, 'staff', 'Marta', '{"es":"Prueba","en":"Test"}'::jsonb, 'active', false, '{dlv}', 2020, 9, true
       where not exists (select 1 from business_members m where m.business_id = $1 and m.user_id = $2::uuid)`, [NEG, pide]);
    const S = { id: admin, role: 'admin', cities: [], ciudadesRol: [], puede: () => true };
    const llave = () => randomUUID();

    // Un Envío de negocio buscando repartidor (o «nadie lo tomó») con su cobro (retenido o ya capturado).
    const mk = async (que, o = {}) => {
      const s = await nuevo(neg, { ciudad: 'hzl', tipo: o.tipo ?? 'deliver', paga: 'business', que, miLugar: lugar(P.sur, '310 S Church St') });
      if (!s.ok) throw new Error(`nuevo: ${s.msg?.es}`);
      const [t] = await tramos(s.id); await abrir(s.id, t.id);
      const numero = (await v1(`select number from operations where id = $1::bigint`, [s.id])).number;
      if (o.retener !== false) await retener(t.id);
      return { s, t, numero };
    };
    const capturar = async (cobro) => {
      await atrasar(`update leg_charges set status = 'captured', captured_at = now(), driver_user = $2::uuid where id = $1::bigint and status = 'held'`, [cobro, uIndep]);
      await suelta(`update sim_intents i set status = 'succeeded', captured_cents = c.amount_cents from leg_charges c where c.id = $1::bigint and i.id = c.pi`, [cobro]);
    };
    const cobros = async (leg) => (await suelta(`select id::text, kind, status, amount_cents as monto, refunded_cents as dev from leg_charges where leg_id = $1::bigint order by leg_charges.id`, [leg])).rows;
    const devs = async (cobro) => (await suelta(`select id::text, amount_cents as monto, status, idem_key as idem, created_by::text as quien from leg_charge_refunds r where r.charge_id = $1::bigint order by r.id`, [cobro])).rows;
    const audits = async (accion, id, col = 'target_id') => (await suelta(`select actor_kind, actor_id::text, after, reason from audit_entries where action = $1 and ${col} = $2 order by audit_entries.id`, [accion, id])).rows;
    const nada = async (leg) => ok(await estado(leg) !== 'cancelled', 'no se canceló nada');

    console.log('\n1. Nadie lo tomó, con lo solo retenido');
    const A = await mk('Llaves de la casa');
    await E.moverTramo({ userId: null, papel: 'system' }, A.t.id, 'no_driver');
    ok(await estado(A.t.id) === 'no_driver' && (await cobros(A.t.id)).some((c) => c.status === 'held'), 'el envío quedó en «nadie lo tomó» con su cobro retenido');
    const kA = llave(), rA = await EC.cancelarEnvioConDevolucion(neg, A.numero, kA, true);
    ok(rA.ok && rA.cancelados === 1 && rA.devuelto === null, `cancelado; sin devoluciones (nada capturado): ${JSON.stringify(rA).slice(0, 110)}`);
    ok(await estado(A.t.id) === 'cancelled', 'el tramo quedó cancelado');
    ok(SUELTOS.includes(String(A.t.id)), 'se soltó lo retenido de ese tramo (la misma función del barrido)');
    ok(/No se cobró nada/.test(EC.textoCancelado(rA).es) && /Nothing was charged/.test(EC.textoCancelado(rA).en), 'el texto dice «No se cobró nada», ES y EN');
    const aA = await audits('envio.cancelar_devolucion', NEG);
    ok(aA.length === 1 && aA[0].actor_kind === 'user' && aA[0].actor_id === pide && aA[0].after.llave === kA && aA[0].after.envio === A.numero, 'la auditoría dice quién, el envío y la llave (en la misma transacción)');

    console.log('\n2. Lo ya capturado se devuelve completo');
    const Bq = await mk('Caja de pan');
    const kb = (await cobros(Bq.t.id)).find((c) => c.kind === 'leg'); await capturar(kb.id);
    ok((await cobros(Bq.t.id))[0].status === 'captured', `el viaje ya estaba cobrado (${kb.monto} ¢)`);
    const k1 = llave(), r1 = await EC.cancelarEnvioConDevolucion(neg, Bq.numero, k1, true);
    const d1 = await devs(kb.id);
    ok(r1.ok && await estado(Bq.t.id) === 'cancelled', `cancelado («${EC.textoCancelado(r1).es}»)`);
    ok(d1.length === 1 && d1[0].monto === kb.monto && d1[0].status === 'done' && d1[0].idem === `dev-env-${k1}-c${kb.id}` && d1[0].quien === pide, `una devolución por TODO lo cobrado (${d1[0]?.monto} ¢, ${d1[0]?.status}), con su llave y quién la pidió`);
    ok(r1.devuelto.centavos === kb.monto && r1.devuelto.hechas === 1 && !r1.devuelto.fallidas, 'el servidor dice cuánto se devolvió');
    const cb = (await cobros(Bq.t.id)).find((c) => c.id === kb.id);
    ok(cb.status === 'refunded' && cb.dev === kb.monto, `el cobro quedó devuelto (${cb.status}, ${cb.dev} ¢)`);
    ok(/Se devolvieron \$/.test(EC.textoCancelado(r1).es) && /was refunded/.test(EC.textoCancelado(r1).en), 'el texto dice cuánto se devolvió, ES y EN');
    const aDev = await audits('repartidor.devolver_tramo', kb.id);
    ok((await audits('envio.cancelar_devolucion', NEG)).length === 2 && aDev.length === 1, 'dos auditorías de cancelar y una de la devolución (la de siempre, repartidor.devolver_tramo)');
    ok(aDev[0]?.after.monto === `$${(kb.monto / 100).toFixed(2)}` && aDev[0]?.actor_kind === 'user' && aDev[0]?.actor_id === pide && aDev[0]?.after.negocio === NEG, 'la de la devolución lleva el monto, quién (como «user», no «staff») y el negocio');
    ok(JSON.stringify((await audits('envio.cancelar_devolucion', NEG))[1].after.devoluciones) === JSON.stringify([d1[0].id]), 'la auditoría de cancelar guarda los ids de SUS devoluciones');

    console.log('\n3. La misma llave otra vez');
    const r1b = await EC.cancelarEnvioConDevolucion(neg, Bq.numero, k1, true);
    ok(r1b.ok && r1b.ya === true && (await devs(kb.id)).length === 1 && (await audits('envio.cancelar_devolucion', NEG)).length === 2, 'contesta lo que pasó: sin cancelar ni devolver otra vez');
    const r1c = await EC.cancelarEnvioConDevolucion(neg, Bq.numero, llave(), true);
    ok(!r1c.ok && /ya terminó/.test(r1c.msg.es) && (await devs(kb.id)).length === 1, 'con otra llave: «ya terminó», nada más');

    // Una llave con «_» (comodín de like) no lee devoluciones de otra cancelación: solo las de SU auditoría.
    const Fq = await mk('Sobre');
    const kf = (await cobros(Fq.t.id)).find((c) => c.kind === 'leg'); await capturar(kf.id);
    const kComodin = k1.replace(/[0-9a-f]/g, '_');
    const rF = await EC.cancelarEnvioConDevolucion(neg, Fq.numero, kComodin, true);
    const rF2 = await EC.cancelarEnvioConDevolucion(neg, Fq.numero, kComodin, true);
    ok(rF.ok && rF2.ok && rF2.ya === true && rF2.devuelto?.hechas === 1 && rF2.devuelto?.centavos === kf.monto, `la misma llave con «_» contesta solo lo suyo (${rF2.devuelto?.centavos} ¢ de ${kf.monto}), nunca lo de otra llave`);

    console.log('\n3b. El camino del negocio en repartidor-dinero.ts no se deja usar para otra cosa');
    const Gq = await mk('Caja chica');
    const kg = (await cobros(Gq.t.id)).find((c) => c.kind === 'leg'); await capturar(kg.id);
    const directo = async (q, idem, tr = [String(Gq.t.id)], cobro = kg.id) => B.tx((c) => RDM.devolucionDelNegocio(c, q, cobro, 'Prueba: directo', idem, tr));
    const n1 = await directo(neg, `w2-d1-${Date.now()}`);
    ok(n1 && n1.ok === false && (await devs(kg.id)).length === 0, `un tramo que NO está cancelado: no (${n1?.msg?.es})`);
    await E.moverTramo({ ...neg, papel: 'business' }, Gq.t.id, 'cancelled');
    const n2 = await directo({ userId: pide, negocio: OTRO_NEG }, `w2-d2-${Date.now()}`);
    ok(n2 && n2.ok === false && (await devs(kg.id)).length === 0, `el cobro de un envío de OTRO negocio: no (${n2?.msg?.es})`);
    const n3 = await directo({ userId: uIndep, negocio: NEG }, `w2-d3-${Date.now()}`);
    ok(n3 && n3.ok === false && /acceso/.test(n3.msg?.es ?? '') && (await devs(kg.id)).length === 0, `alguien que no es del negocio: no (${n3?.msg?.es})`);
    const n4 = await B.tx((c) => RDM.intencionDevolucionTramo(c, { devuelveNegocio: NEG, id: pide, tramos: [String(Gq.t.id)] }, kg.id, 1, 'Prueba: monto', `w2-d4-${Date.now()}`));
    ok(n4 && n4.ok === false && (await devs(kg.id)).length === 0, `el negocio con un monto (no «resto»): no (${n4?.msg?.es})`);
    const n6 = await directo(neg, `w2-d6-${Date.now()}`, [String(Bq.t.id)]);
    ok(n6 && n6.ok === false && (await devs(kg.id)).length === 0, `un tramo que quien llama NO dice haber cancelado: no (${n6?.msg?.es})`);
    const n7 = await directo(neg, `w2-d7-${Date.now()}`, []);
    ok(n7 && n7.ok === false && (await devs(kg.id)).length === 0, `sin tramos: no (${n7?.msg?.es})`);
    // El cobro de cancelación («$3 para el repartidor»), capturado y de un tramo ya cancelado: nunca por aquí.
    const kc3 = (await atrasar(`insert into leg_charges (leg_id, kind, city_id, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, transfer_group, idem_key, simulated, status, captured_at, pi, driver_user)
       select c.leg_id, 'cancel', c.city_id, c.operation_id, c.payer_user, c.quote_id, 300, 300, 0, c.transfer_group, 'w2-cancel-' || c.id, true, 'captured', now(), c.pi || '-cancel', $2::uuid from leg_charges c where c.id = $1::bigint returning id::text`, [kg.id, uIndep])).rows[0]?.id;
    const n8 = kc3 ? await directo(neg, `w2-d8-${Date.now()}`, [String(Gq.t.id)], kc3) : null;
    ok(!!kc3 && n8 && n8.ok === false && (await devs(kc3)).length === 0, `el cobro de cancelación de un tramo ya cancelado: no (${!kc3 ? 'no se pudo sembrar el cobro' : n8?.msg?.es ?? 'SE DEVOLVIÓ'})`);
    const n5 = await directo(neg, `w2-d5-${Date.now()}`);
    ok(n5 && !n5.ok && n5.monto === kg.monto && (await devs(kg.id)).length === 1, `ya cancelado y suyo: devuelve lo que falta (${n5?.monto} ¢)`);

    console.log('\n4. Lo ya devuelto o en camino no se vuelve a devolver');
    const Cq = await mk('Vestido');
    const kc = (await cobros(Cq.t.id)).find((c) => c.kind === 'leg'); await capturar(kc.id);
    const parte = await RDM.devolverTramo(S, kc.id, 200, 'Prueba: una parte ya devuelta', `w2-${Date.now()}`);
    ok(parte.ok, 'otra persona ya devolvió una parte (200 ¢)');
    const k2 = llave(), r2 = await EC.cancelarEnvioConDevolucion(neg, Cq.numero, k2, true);
    const d2 = await devs(kc.id), nueva = d2.find((d) => d.idem === `dev-env-${k2}-c${kc.id}`);
    ok(r2.ok && !!nueva && nueva.monto === kc.monto - 200 && d2.length === 2, `solo se devuelve el resto (${nueva?.monto} ¢ de ${kc.monto})`);
    ok((await cobros(Cq.t.id)).find((c) => c.id === kc.id).dev === kc.monto, 'entre las dos, exactamente lo cobrado: ni un centavo más');

    console.log('\n5. Juntos o ninguno: lo que no se deja, no cancela ni devuelve nada');
    const Dq = await mk('Zapatos');
    const kd = (await cobros(Dq.t.id)).find((c) => c.kind === 'leg'); await capturar(kd.id);
    const sinCambio = async (que, r, rx) => { ok(!r.ok && rx.test(r.msg?.es ?? ''), `${que}: «${(r.msg?.es ?? '').slice(0, 70)}»`); ok(await estado(Dq.t.id) === 'searching' && (await devs(kd.id)).length === 0, '  y no se canceló ni se devolvió nada'); };
    await sinCambio('sin el permiso «Cobros» (S-50)', await EC.cancelarEnvioConDevolucion(neg, Dq.numero, llave(), false), /Cobros/);
    await sinCambio('otro negocio', await EC.cancelarEnvioConDevolucion({ userId: pide, negocio: OTRO_NEG }, Dq.numero, llave(), true), /no existe/);
    await sinCambio('un número raro', await EC.cancelarEnvioConDevolucion(neg, "E-1; drop table x", llave()), /no existe/);
    await sinCambio('una llave rara', await EC.cancelarEnvioConDevolucion(neg, Dq.numero, "x'; drop", true), /Vuelve a abrir la confirmación/);
    await suelta(`update feature_flags set enabled = false where key = 'reparto.envios'`);
    await sinCambio('con el interruptor apagado', await EC.cancelarEnvioConDevolucion(neg, Dq.numero, llave(), true), /todavía no está disponible/);
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.envios'`);
    // Con un repartidor en camino: se cancela por «Cancelar · $3», no por aquí.
    const asig = await X.asignar(Dq.t.id, fijo);
    ok(asig.ok && await estado(Dq.t.id) === 'accepted', 'un repartidor del negocio lo aceptó (va en camino)');
    const rE = await EC.cancelarEnvioConDevolucion(neg, Dq.numero, llave(), true);
    ok(!rE.ok && /ya va en camino/.test(rE.msg.es) && await estado(Dq.t.id) === 'accepted' && (await devs(kd.id)).length === 0, `con un repartidor en camino: no (${rE.msg?.es.slice(0, 50)}), y no se devolvió nada`);

    console.log('\n6. La segunda firma: lo grande nace «por aprobar» y no sale a Stripe');
    const Eq = await mk('Mercancía grande');
    const ke = (await cobros(Eq.t.id)).find((c) => c.kind === 'leg'); await capturar(ke.id);
    await atrasar(`update leg_charges set amount_cents = 20000, driver_cents = 15000, platform_cents = 5000 where id = $1::bigint`, [ke.id]);
    const re = await EC.cancelarEnvioConDevolucion(neg, Eq.numero, llave(), true);
    const de = await devs(ke.id);
    ok(re.ok && de.length === 1 && de[0].status === 'awaiting' && de[0].monto === 20000, `lo que pasa de $150 espera a otra persona (${de[0]?.status}, ${de[0]?.monto} ¢)`);
    ok(re.devuelto.porAprobar === 1 && re.devuelto.centavos === 0 && re.devuelto.centavosPorAprobar === 20000, 'la respuesta no promete lo que otra persona todavía tiene que aprobar');
    ok(AV.length === 1 && AV[0][0] === pide, 'el equipo de dinero recibe el aviso de lo que quedó por aprobar, una vez');
    ok(/revisa el equipo/.test(EC.textoCancelado(re).es) && /team reviews/.test(EC.textoCancelado(re).en), 'el texto dice que lo revisa el equipo, ES y EN');
    ok(!(await suelta(`select 1 from leg_charge_refunds where id = $1::bigint and (sent_at is not null or stripe_refund_id is not null)`, [de[0].id])).rowCount, 'nada salió a Stripe');
  } catch (e) { fallas++; console.log('  ✗ EXCEPCIÓN', e.stack || e.message); }
  finally { await X.cerrar(); }
  console.log(`\n${checks} comprobaciones, ${fallas} fallas`);
  process.exit(fallas ? 1 : 0);
})();
