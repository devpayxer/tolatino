// 4 dic (9w-6, decisión AZ; plan repartidor-envios-mandao.md §5.1) · La llamada con número oculto de punta a punta, con los archivos REALES
// (apps/web/lib/llamada.ts y voz-proveedor.ts sobre reparto-envios.ts y el despacho; pruebas/lib/llamada-prueba.cjs) y el SIMULADOR de Telnyx (eventos
// firmados por el mismo camino que el webhook de verdad). Todo en UNA transacción que se deshace al final.
//   1. Un Mandao aceptado por Inés: ella ve «Llamar» a quien lo pidió y a la persona que entrega; toca «Llamar» y le sale SOLO el número de To'Latino;
//      marca y el servidor la puentea con la otra persona (al número de ella, mostrando el de To'Latino); 75 s, 2 centavos, sin número guardado.
//   2. La otra persona, desde su link, llama a Inés; quien pidió también (no contesta: «no contestó», sin costo).
//   3. Un número desconocido: el mensaje corto (español, inglés) y cuelga; cuenta en el costo del mes. El mismo número, pasado el límite del día
//      (Configuración, 2), ya no se contesta: se rechaza y no gasta (revisión 4 dic).
//   4. Un Envío del negocio: el repartidor llama al negocio (su teléfono público).
//   5. Entregado: ya no hay «Llamar»; el intento que quedó vivo no puentea. El barrido vence los intentos y vacía las huellas; el costo del mes y su alerta.
// Uso: DATABASE_URL=… node pruebas/e2e/lla9w6.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/llamada-prueba.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { L, V, CIF, ALERTAS, telLibreNuevo, suelta, v1, atrasar, config, telDe, mandaoAceptado, envioAceptado, entregar, llamadas, costoMes, ordenes, pide, uIndep, uFijo, NEG, E } = X;
    const NUM = V.numeroVoz();
    const telInes = await telDe(uIndep), telPide = await telDe(pide);

    console.log('\n1. Inés llama a la persona que entrega');
    const m = await mandaoAceptado();
    const disp = await L.llamadaDisponible({ userId: uIndep }, m.leg);
    ok(JSON.stringify(disp) === JSON.stringify(['requester', 'counterpart']), `Inés ve «Llamar» a quien pidió y a quien entrega (${disp.join(', ')})`);
    ok(JSON.stringify(await L.llamadaDisponible({ userId: pide }, m.leg)) === JSON.stringify(['driver']), 'quien pidió ve «Llamar» al repartidor');
    const i1 = await L.pedirLlamada({ userId: uIndep }, m.leg, 'counterpart');
    ok(i1.ok && i1.numero === NUM && Object.keys(i1).sort().join() === 'numero,ok,pin,vence' && /^\d{2}$/.test(i1.pin), `le sale SOLO el número de To'Latino (${i1.ok ? i1.numero : i1.msg.es}), hasta cuándo vale y el PIN de ese intento (9w-12o1)`);
    let antes = V.ordenesSimulador().length;
    const s1 = await L.simularLlamada(telInes, { contesta: true, segundos: 75 });
    const t1 = ordenes(antes).find((x) => x.accion === 'transfer');
    ok(s1?.resultado === 'puenteada' && s1.estado === 'completed' && s1.segundos === 75 && s1.costoCents === 2, `marca: puenteada, contestada, 75 s, 2 centavos (${JSON.stringify(s1)})`);
    ok(!!t1 && t1.aHuella === CIF.huella(m.tel) && t1.muestra === NUM, 'el puente va al teléfono de la persona que entrega y le muestra el número de To\'Latino (no el de Inés)');
    ok(!ordenes(antes).some((x) => /record/i.test(JSON.stringify(x))), 'ninguna orden de grabar');
    const f1 = (await llamadas(m.leg))[0];
    ok(f1.de === 'driver' && f1.a === 'counterpart' && f1.status === 'completed' && f1.d === 75 && f1.c === 2, 'el registro: quién a quién, duración y costo');
    const evs = (await suelta(`select count(*)::int as n, count(*) filter (where city_id is not null)::int as c from masked_call_events where call_id = $1::bigint`, [f1.id])).rows[0];
    ok(evs.n >= 3 && evs.c === evs.n, `cada evento del proveedor anotado una vez, con la ciudad de la llamada (${evs.n})`);
    const cols = (await suelta(`select column_name from information_schema.columns where table_name in ('masked_calls', 'masked_call_events', 'masked_call_costs')`)).rows.map((x) => x.column_name);
    ok(!cols.some((c) => /phone|tel|numero|number|from|^to$|record|audio/.test(c)), `ninguna columna guarda un número ni una grabación (${cols.length} columnas)`);

    console.log('\n2. La otra persona (desde su link) y quien pidió llaman a Inés');
    const lk = await E.nuevoLink({ userId: pide }, m.numero, 'counterpart');
    await E.verLink(lk.token, 'dispositivo-de-rosa-9w6-0001');
    // 9w-12f (revisión de Opus) · El botón del link sale SOLO donde el servidor deja llamar (tramosParaLlamarDesdeLink, la regla de llamada_intentar_link).
    ok(JSON.stringify(await L.tramosParaLlamarDesdeLink(lk.token, 'dispositivo-de-rosa-9w6-0001')) === JSON.stringify([String(m.leg)]), 'su link (quien entrega): «Llamar» en el tramo activo');
    ok((await L.tramosParaLlamarDesdeLink(lk.token, 'otro-telefono-9w6-00002')).length === 0, 'el mismo link en otro dispositivo: sin «Llamar»');
    const lf = await E.nuevoLink({ userId: pide }, m.numero, 'follow');
    await E.verLink(lf.token, 'dispositivo-de-pepe-9w6-0003');
    ok((await L.tramosParaLlamarDesdeLink(lf.token, 'dispositivo-de-pepe-9w6-0003')).length === 0, 'el link de «Compartir» no tiene «Llamar»');
    ok(!(await L.pedirLlamadaDesdeLink(lf.token, 'dispositivo-de-pepe-9w6-0003', m.leg)).ok, '…y el servidor tampoco lo deja llamar (la pantalla y la base dicen lo mismo)');
    const i2 = await L.pedirLlamadaDesdeLink(lk.token, 'dispositivo-de-rosa-9w6-0001', m.leg);
    ok(i2.ok && i2.numero === NUM, 'desde su link: le sale el número de To\'Latino');
    antes = V.ordenesSimulador().length;
    const s2 = await L.simularLlamada(m.tel, { segundos: 20 });
    const t2 = ordenes(antes).find((x) => x.accion === 'transfer');
    ok(s2?.estado === 'completed' && t2?.aHuella === CIF.huella(telInes), 'marca desde su teléfono: la puentea con Inés');
    ok(!(await L.pedirLlamadaDesdeLink(lk.token, 'otro-telefono-9w6-00002', m.leg)).ok, 'el link en otro dispositivo no llama');
    const i3 = await L.pedirLlamada({ userId: pide }, m.leg, 'driver');
    const s3 = await L.simularLlamada(telPide, { contesta: false });
    ok(i3.ok && s3?.estado === 'missed' && s3.costoCents === 0, `quien pidió llama; Inés no contesta: «no contestó», sin costo (${s3?.estado})`);

    console.log('\n3. Un número desconocido');
    const c0 = await costoMes();
    antes = V.ordenesSimulador().length;
    const desconocido = await telLibreNuevo();
    const s4 = await L.simularLlamada(desconocido);
    const o4 = ordenes(antes).map((x) => x.accion).join(' → ');
    ok(s4?.resultado === 'sin_intento' && o4 === 'answer → speak → speak → hangup', `contesta To'Latino, dice el mensaje corto (español, inglés) y cuelga (${o4})`);
    ok(ordenes(antes).filter((x) => x.accion === 'speak').every((x) => !/\d{4}/.test(x.texto)), 'el mensaje no dice ningún número');
    const c1 = await costoMes();
    ok(c1.sin_intento === c0.sin_intento + 1 && c1.costo > c0.costo, 'cuenta en el costo del mes');
    const s4b = await L.simularLlamada(desconocido);
    antes = V.ordenesSimulador().length;
    const s4c = await L.simularLlamada(desconocido);
    const c2 = await costoMes();
    ok(s4b?.resultado === 'sin_intento' && s4c?.resultado === 'rechazada' && ordenes(antes).map((x) => x.accion).join() === 'reject' && c2.sin_intento === c1.sin_intento + 1,
      `el mismo número otra vez: el mensaje corto; la 3.ª en el día se rechaza sin contestar y no cuenta (${s4b?.resultado}, ${s4c?.resultado})`);

    console.log('\n4. Un Envío: el repartidor llama al negocio');
    const telNeg = await telLibreNuevo();
    await suelta(`update businesses set phone = $2 where id = $1`, [NEG, telNeg]);
    const e = await envioAceptado();
    ok(JSON.stringify(await L.llamadaDisponible({ userId: uFijo }, e.leg)) === JSON.stringify(['business', 'counterpart']), 'Fito ve «Llamar» al negocio y a quien recibe');
    await L.pedirLlamada({ userId: uFijo }, e.leg, 'business');
    antes = V.ordenesSimulador().length;
    const s5 = await L.simularLlamada(await telDe(uFijo), { segundos: 30 });
    ok(s5?.estado === 'completed' && ordenes(antes).find((x) => x.accion === 'transfer')?.aHuella === CIF.huella(telNeg), 'puenteada al teléfono público del negocio');

    console.log('\n5. Entregado: se acabó «Llamar»');
    const viva = await L.pedirLlamada({ userId: uIndep }, m.leg, 'requester');
    ok(viva.ok, 'Inés toca «Llamar» justo antes de entregar');
    await entregar(m.leg);
    ok((await L.llamadaDisponible({ userId: uIndep }, m.leg)).length === 0, 'entregado: ya no aparece «Llamar»');
    ok((await L.tramosParaLlamarDesdeLink(lk.token, 'dispositivo-de-rosa-9w6-0001')).length === 0, 'entregado: el link tampoco tiene «Llamar»');
    const tarde = await L.pedirLlamada({ userId: uIndep }, m.leg, 'requester');
    ok(!tarde.ok && /ya no está activo/.test(tarde.msg.es), `tocar después: «${tarde.ok ? '' : tarde.msg.es}»`);
    antes = V.ordenesSimulador().length;
    const s6 = await L.simularLlamada(telInes);
    ok(s6?.resultado === 'sin_intento' && !ordenes(antes).some((x) => x.accion === 'transfer'), 'el intento que quedó vivo ya no puentea: el mensaje corto');
    ok((await llamadas(m.leg)).at(-1).status === 'blocked' && (await llamadas(m.leg)).at(-1).motivo === 'viaje_terminado', 'queda «bloqueada: el viaje terminó»');
    await L.pedirLlamada({ userId: uFijo }, e.leg, 'counterpart');
    await atrasar(`update masked_calls set expires_at = now() - interval '1 second', created_at = now() - interval '2 days' where leg_id = $1::bigint and status = 'intent'`, [e.leg]);
    await atrasar(`update masked_calls set created_at = now() - interval '2 days' where leg_id = $1::bigint`, [m.leg]);
    const b = await L.barrerLlamadas();
    ok(b.vencidos >= 1 && (await llamadas(e.leg)).at(-1).status === 'expired', `el barrido vence el intento que nadie marcó (${b.vencidos})`);
    ok(b.huellas >= 1 && (await llamadas(m.leg)).every((x) => !x.huella), 'y vacía las huellas de más de un día');
    const cm = await costoMes();
    ok(b.costo === cm.costo && cm.llamadas >= 3, `el costo del mes: ${cm.llamadas} llamadas, ${cm.costo} centavos con el número`);
    await config('llamada_tope_mes_cents', Math.ceil(cm.costo / 0.85));
    await L.barrerLlamadas();
    ok(ALERTAS.length === 1 && ALERTAS[0].kind === 'voz_cost', 'al 80 % del tope: la alerta voz_cost al equipo de dinero');
    await L.barrerLlamadas();
    ok(ALERTAS.length === 1, 'una vez al mes');
    await config('llamada_tope_mes_cents', cm.costo);
    await entregar(e.leg, uFijo);
    const e2 = await envioAceptado();
    ok((await L.llamadaDisponible({ userId: uFijo }, e2.leg)).length === 0 && !(await L.pedirLlamada({ userId: uFijo }, e2.leg, 'business')).ok, 'con el tope del mes alcanzado: sin «Llamar»');
  } catch (e) {
    ok(false, `se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})();
