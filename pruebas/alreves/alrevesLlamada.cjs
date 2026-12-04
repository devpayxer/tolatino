// Prueba al revés del bloque 9w-6 (4 dic; decisión AZ; plan repartidor-envios-mandao.md §5.1): la llamada con número oculto (0273, lib/llamada.ts,
// lib/voz-proveedor.ts, lib/llamada-puente.ts). Dos partes:
//   A. La BASE y el servidor se niegan, en una transacción que se deshace al final (pruebas/lib/llamada-prueba.cjs; la base queda como estaba), con el
//      SIMULADOR de Telnyx (eventos firmados por el mismo camino que el webhook): llamar después de entregar (o antes de aceptar); con el intento de otra
//      persona; sin intento; desde un número desconocido (o sin número, o de fuera); la ráfaga; el tope por viaje; el intento vencido; el interruptor
//      apagado; el tope del mes; quien no es parte del tramo; escribir la base a mano; la firma mala, vieja, del futuro, de otra llave o con el cuerpo
//      cambiado; el evento repetido; producción sin llaves (apagado); el puente que no sale (se da por fallida y se cuelga, nunca otro número).
//   B. Cada guardián nuevo (llamadaSoloConTramoActivo, llamadaSinNumeros, llamadaSinGrabar, nuncaAlNumeroReal, llamadaWebhookFirmado) caza SU defecto
//      sembrado ([guardián] en la salida) y un control que no debe caer; se restaura siempre y los guardianes quedan limpios.
// Uso: PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/alreves/alrevesLlamada.cjs   (la parte A se salta en la pasada de solo textos)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { createHash, createPrivateKey, generateKeyPairSync, randomUUID, sign } = require('crypto');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
const corto = (e) => (e ?? 'pasó').slice(0, 90);
const msg = (r) => (r.ok ? 'pasó' : r.msg.es);

// ── A. La base ──
async function base() {
  if (SOLO_TEXTOS) return;
  if (!process.env.DATABASE_URL) { ok(false, 'falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); return; }
  console.log(`base: ${ENT.DB}`);
  let X = null;
  try {
    X = await require('../lib/llamada-prueba.cjs').preparar();
    const { L, V, CIF, suelta, falla, v1, atrasar, config, telDe, mandaoAceptado, envioAceptado, entregar, llamadas, costoMes, ordenes, pide, otroUsuario,
      uIndep, uFijo, uOtroRep, NEG, E, telLibreNuevo, montarLlamada, nuevo, tramos, abrir, P, lugar } = X;
    const telInes = await telDe(uIndep), telPide = await telDe(pide), hInes = CIF.huella(telInes);
    const marcar = (tel, o) => L.simularLlamada(tel, o);
    const desde = () => V.ordenesSimulador().length;
    const conMarca = (q) => falla(`select set_config('tl.llamada', '1', true); ${q}; select set_config('tl.llamada', '0', true)`);
    // Un evento firmado con la llave del simulador, a mano (para la hora vieja o del futuro).
    const LLAVE_SIM = createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), createHash('sha256').update(`tl-voz-simulador:${process.env.AUTH_SECRET.trim()}`).digest()]), format: 'der', type: 'pkcs8' });   // GUARDIAN-OK: el prefijo DER público de una llave Ed25519 (PKCS#8), no un secreto; la semilla sale del AUTH_SECRET de la corrida
    const firmado = (llave, hora, datos) => {
      const cuerpo = Buffer.from(JSON.stringify({ data: { record_type: 'event', id: randomUUID(), event_type: 'call.hangup', payload: { call_control_id: `v3:prueba-${randomUUID()}`, direction: 'incoming' }, ...datos } }), 'utf8');
      return { cuerpo, firma: sign(null, Buffer.concat([Buffer.from(`${hora}|`, 'utf8'), cuerpo]), llave).toString('base64'), hora: String(hora) };
    };
    const ahora = () => Math.floor(Date.now() / 1000);
    // Ninguna persona de esta prueba se queda sin «Llamar» por la ráfaga de la sección anterior.
    const sinRafaga = () => atrasar(`update masked_calls set created_at = now() - interval '11 minutes' where created_at > now() - interval '11 minutes'`);

    console.log('\nA1. Después de entregar (o antes de aceptar) no hay llamada');
    const m1 = await mandaoAceptado();
    ok((await L.pedirLlamada({ userId: uIndep }, m1.leg, 'counterpart')).ok, 'control: con el tramo aceptado, Inés deja su intento');
    await entregar(m1.leg);
    ok((await L.llamadaDisponible({ userId: uIndep }, m1.leg)).length === 0 && (await L.llamadaDisponible({ userId: pide }, m1.leg)).length === 0, 'entregado: sin «Llamar» para nadie');
    let r = await L.pedirLlamada({ userId: uIndep }, m1.leg, 'counterpart');
    ok(!r.ok && /ya no está activo/.test(r.msg.es), `tocar «Llamar» después de entregar (${msg(r)})`);
    let a = desde(), s = await marcar(telInes);
    ok(s?.resultado === 'sin_intento' && !ordenes(a).some((x) => x.accion === 'transfer'), 'el intento de antes de entregar ya no puentea: el mensaje corto');
    ok((await llamadas(m1.leg)).at(-1)?.status === 'blocked' && (await llamadas(m1.leg)).at(-1)?.motivo === 'viaje_terminado', 'queda «bloqueada: viaje_terminado»');
    let e = await falla(`select llamada_intentar($1::bigint, 'driver', 'counterpart', $2::uuid, $3, 'simulador')`, [m1.leg, uIndep, hInes]);
    ok(!!e && /el viaje no está activo/.test(e), `la base sola: llamada_intentar sobre un tramo entregado (${corto(e)})`);
    const sinAceptar = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St'), otra: { nombre: 'Rosa Gómez', telefono: await telLibreNuevo(), lugar: lugar(P.norte) } });
    const [tSin] = await tramos(sinAceptar.id);
    await abrir(sinAceptar.id, tSin.id);
    r = await L.pedirLlamada({ userId: pide }, tSin.id, 'driver');
    ok(!r.ok, `buscando repartidor (nadie aceptó): quien pidió no llama (${msg(r)})`);
    e = await falla(`select llamada_intentar($1::bigint, 'requester', 'driver', $2::uuid, $3, 'simulador')`, [tSin.id, pide, CIF.huella(telPide)]);
    ok(!!e && /el viaje no está activo/.test(e), `la base sola: un tramo buscando repartidor no es activo (${corto(e)})`);

    console.log('\nA2. Con el intento de otra persona, o sin ser parte del tramo');
    await sinRafaga();
    const m2 = await mandaoAceptado();
    ok((await L.pedirLlamada({ userId: uIndep }, m2.leg, 'counterpart')).ok, 'Inés deja su intento');
    a = desde(); s = await marcar(telPide);
    ok(s?.resultado === 'sin_intento' && !ordenes(a).some((x) => x.accion === 'transfer'), 'quien pidió marca con el intento de Inés: no lo toma (mensaje corto)');
    ok((await llamadas(m2.leg)).at(-1)?.status === 'intent', 'el intento de Inés sigue intacto');
    a = desde(); s = await marcar(await telLibreNuevo());
    ok(s?.resultado === 'sin_intento' && !ordenes(a).some((x) => x.accion === 'transfer'), 'un desconocido marca mientras Inés tiene intento: no lo toma');
    s = await marcar(telInes, { segundos: 10 });
    ok(s?.resultado === 'puenteada' && s.estado === 'completed', 'control: Inés marca y sí se puentea');
    r = await L.pedirLlamada({ userId: uOtroRep }, m2.leg, 'counterpart');
    ok(!r.ok && /No puedes llamar/.test(r.msg.es) && (await L.llamadaDisponible({ userId: uOtroRep }, m2.leg)).length === 0, `otro repartidor (no lleva el tramo) no llama (${msg(r)})`);
    r = await L.pedirLlamada({ userId: otroUsuario }, m2.leg, 'driver');
    ok(!r.ok, `otra persona (no pidió este Mandao) no llama (${msg(r)})`);
    r = await L.pedirLlamada({ userId: pide, negocio: NEG }, m2.leg, 'driver');
    ok(r.ok, 'control: quien pidió el Mandao sí llama al repartidor');
    e = await falla(`select llamada_intentar($1::bigint, 'driver', 'counterpart', $2::uuid, $3, 'simulador')`, [m2.leg, uOtroRep, CIF.huella(await telDe(uOtroRep))]);
    ok(!!e && /no es parte de este viaje/.test(e), `la base sola: el «repartidor» que no lleva el tramo (${corto(e)})`);
    e = await falla(`select llamada_intentar($1::bigint, 'requester', 'counterpart', $2::uuid, $3, 'simulador')`, [m2.leg, pide, CIF.huella(telPide)]);
    ok(!!e && /no es parte de este viaje/.test(e), `la base sola: dos que no son el repartidor no se llaman entre sí (${corto(e)})`);
    e = await falla(`select llamada_intentar($1::bigint, 'counterpart', 'driver', null, $2, 'simulador')`, [m2.leg, CIF.huella(await telLibreNuevo())]);
    ok(!!e && /no es parte de este viaje/.test(e), `la base sola: «la otra persona» con otro teléfono (${corto(e)})`);
    const e2 = await envioAceptado();
    const uLupe = await X.usuario('Lupe');
    const mLupe = (await v1(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'staff', 'Lupe Prueba', 'active') returning id::text`, [NEG, uLupe])).id;
    r = await L.pedirLlamada({ userId: uLupe, negocio: NEG }, e2.leg, 'driver');
    ok(r.ok, 'control: alguien activo del negocio del Envío llama a su repartidor');
    await suelta(`update business_members set panel_off_at = now(), panel_off_by = $2::uuid, panel_off_reason = 'prueba 9w-6' where id = $1::uuid`, [mLupe, pide]);
    r = await L.pedirLlamada({ userId: uLupe, negocio: NEG }, e2.leg, 'driver');
    ok(!r.ok, `con su acceso al panel apagado, ya no llama (${msg(r)})`);
    e = await falla(`select llamada_intentar($1::bigint, 'business', 'driver', $2::uuid, $3, 'simulador')`, [e2.leg, uLupe, CIF.huella(await telDe(uLupe))]);
    ok(!!e && /no es parte de este viaje/.test(e), `la base sola: quien ya no tiene el panel del negocio (${corto(e)})`);
    r = await L.pedirLlamada({ userId: otroUsuario, negocio: NEG }, e2.leg, 'driver');
    ok(!r.ok, `quien no es del negocio, aunque diga serlo, no llama (${msg(r)})`);
    r = await L.pedirLlamada({ userId: uFijo }, e2.leg, 'requester');
    ok(!r.ok, `en un Envío no hay «quien pidió» a quien llamar (${msg(r)})`);
    // Los links: el de «Compartir» no llama; el de la otra persona, solo en su dispositivo y solo en SU tramo.
    const lk = await E.nuevoLink({ userId: pide }, m2.numero, 'counterpart');
    await E.verLink(lk.token, 'dispositivo-de-rosa-alreves-01');
    ok((await L.pedirLlamadaDesdeLink(lk.token, 'dispositivo-de-rosa-alreves-01', m2.leg)).ok, 'control: la otra persona, desde su link y su dispositivo, llama');
    ok(!(await L.pedirLlamadaDesdeLink(lk.token, 'otro-dispositivo-alreves-0002', m2.leg)).ok, 'su link en otro dispositivo no llama');
    ok(!(await L.pedirLlamadaDesdeLink(lk.token, 'dispositivo-de-rosa-alreves-01', e2.leg)).ok, 'su link no llama en el tramo de otro envío');
    const sg = await E.nuevoLink({ userId: pide }, m2.numero, 'follow');
    await E.verLink(sg.token, 'dispositivo-que-sigue-0000001');
    ok(!(await L.pedirLlamadaDesdeLink(sg.token, 'dispositivo-que-sigue-0000001', m2.leg)).ok, 'el link de «Compartir» (solo seguir) no llama');
    e = await falla(`select llamada_intentar_link($1::bigint, $2, $3, 'simulador')`, [m2.leg, createHash('sha256').update('token-que-no-existe').digest('hex'), CIF.huella('link:x')]);
    ok(!!e && /el link ya no sirve/.test(e), `la base sola: un link que no existe (${corto(e)})`);
    await entregar(m2.leg); await entregar(e2.leg, uFijo);

    console.log('\nA3. Sin intento, con el intento vencido o reemplazado');
    await sinRafaga();
    const m3 = await mandaoAceptado();
    let n0 = (await llamadas(m3.leg)).length;
    a = desde(); s = await marcar(telInes);
    ok(s?.resultado === 'sin_intento' && ordenes(a).map((x) => x.accion).join(' → ') === 'answer → speak → speak → hangup' && (await llamadas(m3.leg)).length === n0, 'Inés marca sin tocar «Llamar»: el mensaje corto y cuelga; nada se anota en el tramo');
    await L.pedirLlamada({ userId: uIndep }, m3.leg, 'counterpart');
    await atrasar(`update masked_calls set expires_at = now() - interval '1 second' where leg_id = $1::bigint and status = 'intent'`, [m3.leg]);
    a = desde(); s = await marcar(telInes);
    ok(s?.resultado === 'sin_intento' && !ordenes(a).some((x) => x.accion === 'transfer') && (await llamadas(m3.leg)).at(-1)?.status === 'expired', 'el intento vencido no puentea y queda «vencido»');
    await L.pedirLlamada({ userId: uIndep }, m3.leg, 'counterpart');
    await L.pedirLlamada({ userId: uIndep }, m3.leg, 'requester');
    const vivos = (await llamadas(m3.leg)).filter((x) => x.status === 'intent');
    ok(vivos.length === 1 && vivos[0].a === 'requester', 'tocar «Llamar» otra vez reemplaza el intento (uno vivo por teléfono)');
    e = await falla(`select llamada_intentar($1::bigint, 'driver', 'counterpart', $2::uuid, 'no-es-una-huella', 'simulador')`, [m3.leg, uIndep]);
    ok(!!e && /sin el teléfono/.test(e), `la base sola: sin la huella del teléfono (${corto(e)})`);
    e = await falla(`select llamada_intentar($1::bigint, 'driver', 'counterpart', $2::uuid, $3, 'otro')`, [m3.leg, uIndep, hInes]);
    ok(!!e && /sin proveedor/.test(e), `la base sola: con un proveedor que no existe (${corto(e)})`);
    // Un evento de la llamada que ENTRA diciendo «contestada» no la da por contestada (solo la pata que sale o el puente).
    await sinRafaga();
    await L.pedirLlamada({ userId: uIndep }, m3.leg, 'counterpart');
    const ref = `v3:prueba-${randomUUID()}`;
    let ev = V.eventoSimulado('call.initiated', { call_control_id: ref, direction: 'incoming', from: telInes, to: V.numeroVoz() });
    ok(await L.recibirEventoVoz(ev.cuerpo, ev.firma, ev.hora) === 'ok' && (await llamadas(m3.leg)).at(-1)?.status === 'bridging', 'entra la llamada: tomada y puenteando');
    const id3 = (await llamadas(m3.leg)).at(-1).id;
    ev = V.eventoSimulado('call.answered', { call_control_id: ref, direction: 'incoming', client_state: V.estadoCliente({ k: id3 }) });
    await L.recibirEventoVoz(ev.cuerpo, ev.firma, ev.hora);
    ok((await llamadas(m3.leg)).at(-1)?.status === 'bridging', 'la llamada que entra «contestada» no cuenta como contestada por la otra parte');
    ev = V.eventoSimulado('call.hangup', { call_control_id: ref, direction: 'incoming', client_state: V.estadoCliente({ k: id3 }), hangup_cause: 'normal_clearing' });
    await L.recibirEventoVoz(ev.cuerpo, ev.firma, ev.hora);
    ok((await llamadas(m3.leg)).at(-1)?.status === 'missed' && (await llamadas(m3.leg)).at(-1)?.c === 0, 'colgada sin contestar: «no contestó», sin costo');
    ev = V.eventoSimulado('call.answered', { call_control_id: `${ref}-b`, direction: 'outgoing', client_state: V.estadoCliente({ k: id3 }) });
    await L.recibirEventoVoz(ev.cuerpo, ev.firma, ev.hora);
    ok((await llamadas(m3.leg)).at(-1)?.status === 'missed', 'un «contestada» que llega tarde (fuera de orden) se ignora');
    await entregar(m3.leg);

    console.log('\nA4. Un número desconocido, sin número o de fuera');
    for (const [que, tel] of [['desconocido', await telLibreNuevo()], ['de fuera de EE. UU.', '+5215512345678'], ['sin número (privado)', null]]) {
      const c0 = await costoMes();
      a = desde();
      const pl = { call_control_id: `v3:prueba-${randomUUID()}`, direction: 'incoming', to: V.numeroVoz() };
      if (tel) pl.from = tel;
      ev = V.eventoSimulado('call.initiated', pl);
      const rr = await L.recibirEventoVoz(ev.cuerpo, ev.firma, ev.hora);
      ok(rr === 'ok' && ordenes(a).map((x) => x.accion).join() === 'answer' && (await costoMes()).sin_intento === c0.sin_intento + 1, `${que}: To'Latino contesta para el mensaje corto, no puentea, y cuenta en el mes`);
    }

    console.log('\nA5. La ráfaga: «Llamar» muchas veces seguidas');
    await sinRafaga();
    const m5 = await mandaoAceptado();
    let oks = 0;
    for (let i = 0; i < 4; i++) if ((await L.pedirLlamada({ userId: uIndep }, m5.leg, i % 2 ? 'requester' : 'counterpart')).ok) oks++;
    r = await L.pedirLlamada({ userId: uIndep }, m5.leg, 'counterpart');
    ok(oks === 4 && !r.ok && /muchas veces/.test(r.msg.es), `4 seguidos sí; el 5.º en 10 minutos no (${msg(r)})`);
    r = await L.pedirLlamada({ userId: pide }, m5.leg, 'driver');
    ok(r.ok, 'control: la ráfaga de Inés no frena a quien pidió');
    await entregar(m5.leg);
    const m5b = await mandaoAceptado();
    r = await L.pedirLlamada({ userId: uIndep }, m5b.leg, 'counterpart');
    ok(!r.ok && /muchas veces/.test(r.msg.es), 'la ráfaga es por teléfono: tampoco en el viaje siguiente');
    await entregar(m5b.leg);

    console.log('\nA6. El tope por viaje');
    await sinRafaga();
    await config('llamada_max_tramo', 1);
    const m6 = await mandaoAceptado();
    await L.pedirLlamada({ userId: uIndep }, m6.leg, 'counterpart');
    s = await marcar(telInes, { segundos: 5 });
    r = await L.pedirLlamada({ userId: uIndep }, m6.leg, 'requester');
    ok(s?.estado === 'completed' && !r.ok && /Ya hiciste las llamadas/.test(r.msg.es), `con tope 1: la primera sí, la segunda no (${msg(r)})`);
    r = await L.pedirLlamada({ userId: pide }, m6.leg, 'driver');
    ok(r.ok, 'control: el tope es por persona; quien pidió aún puede');
    await config('llamada_max_tramo', 6);
    await entregar(m6.leg);

    console.log('\nA7. El interruptor apagado');
    await sinRafaga();
    const m7 = await mandaoAceptado();
    ok((await L.pedirLlamada({ userId: uIndep }, m7.leg, 'counterpart')).ok, 'Inés deja su intento con el interruptor encendido');
    await suelta(`update feature_flags set enabled = false where key = 'reparto.llamada_oculta'`);
    ok((await L.llamadaDisponible({ userId: uIndep }, m7.leg)).length === 0, 'apagado: sin «Llamar»');
    r = await L.pedirLlamada({ userId: pide }, m7.leg, 'driver');
    ok(!r.ok && /no está disponible/.test(r.msg.es), `apagado: tocar «Llamar» (${msg(r)})`);
    a = desde(); s = await marcar(telInes);
    ok(s?.resultado === 'sin_intento' && !ordenes(a).some((x) => x.accion === 'transfer') && (await llamadas(m7.leg)).at(-1)?.motivo === 'apagada', 'el intento de antes de apagar no puentea («bloqueada: apagada»)');
    await suelta(`update feature_flags set enabled = true where key = 'reparto.llamada_oculta'`);
    await entregar(m7.leg);

    console.log('\nA8. El tope del mes');
    await sinRafaga();
    const m8 = await mandaoAceptado();
    ok((await L.pedirLlamada({ userId: uIndep }, m8.leg, 'counterpart')).ok, 'Inés deja su intento bajo el tope');
    await config('llamada_tope_mes_cents', (await costoMes()).costo);
    ok((await L.llamadaDisponible({ userId: uIndep }, m8.leg)).length === 0, 'tope alcanzado: sin «Llamar»');
    r = await L.pedirLlamada({ userId: pide }, m8.leg, 'driver');
    ok(!r.ok && /no está disponible/.test(r.msg.es), `tope alcanzado: tocar «Llamar» (${msg(r)})`);
    a = desde(); s = await marcar(telInes);
    ok(s?.resultado === 'sin_intento' && (await llamadas(m8.leg)).at(-1)?.motivo === 'tope_mes', 'el intento de antes del tope no puentea («bloqueada: tope_mes»)');
    await config('llamada_tope_mes_cents', 5000);
    await entregar(m8.leg);

    console.log('\nA9. La base sola: nadie escribe las llamadas a mano');
    await sinRafaga();
    const m9 = await mandaoAceptado();
    await L.pedirLlamada({ userId: uIndep }, m9.leg, 'counterpart');
    const id9 = (await llamadas(m9.leg)).at(-1).id;
    const city = (await v1(`select city_id from masked_calls where id = $1::bigint`, [id9])).city_id;
    e = await falla(`insert into masked_calls (city_id, leg_id, operation_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at) values ($1, $2::bigint, $3::bigint, 'driver', $4::uuid, 'counterpart', $5, 'simulador', now() + interval '1 hour')`, [city, m9.leg, m9.op, uIndep, CIF.huella(await telLibreNuevo())]);
    ok(!!e && /la cambian sus funciones/.test(e), `insertar una llamada sin sus funciones (${corto(e)})`);
    e = await falla(`update masked_calls set status = 'expired' where id = $1::bigint`, [id9]);
    ok(!!e && /la cambian sus funciones/.test(e), `mover una llamada sin sus funciones (${corto(e)})`);
    e = await conMarca(`update masked_calls set status = 'completed' where id = ${Number(id9)}`);
    ok(!!e && /paso inválido/.test(e), `de intento a «hecha» de un salto (${corto(e)})`);
    e = await conMarca(`insert into masked_calls (city_id, leg_id, operation_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at, status) values ('${city}', ${Number(m9.leg)}, ${Number(m9.op)}, 'driver', '${uIndep}', 'counterpart', '${'a'.repeat(64)}', 'simulador', now(), 'completed')`);
    ok(!!e && /nace intento/.test(e), `una llamada que nace «hecha» (${corto(e)})`);
    e = await conMarca(`update masked_calls set callee_role = 'requester' where id = ${Number(id9)}`);
    ok(!!e && /no cambian/.test(e), `cambiar a quién se llama (${corto(e)})`);
    e = await conMarca(`update masked_calls set expires_at = now() + interval '1 day' where id = ${Number(id9)}`);
    ok(!!e && /no cambian/.test(e), `alargar el intento (${corto(e)})`);
    e = await conMarca(`update masked_calls set caller_hash = '${'b'.repeat(64)}' where id = ${Number(id9)}`);
    ok(!!e && /solo se vacía/.test(e), `cambiar la huella de quien llama (${corto(e)})`);
    e = await conMarca(`delete from masked_calls where id = ${Number(id9)}`);
    ok(!!e && /nada se borra/.test(e), `borrar una llamada (${corto(e)})`);
    e = await falla(`truncate masked_calls`);
    ok(!!e, `vaciar la tabla (${corto(e)})`);
    const hecha = (await llamadas(m6.leg)).find((x) => x.status === 'completed');
    e = await conMarca(`update masked_calls set cost_cents = 0 where id = ${Number(hecha.id)}`);
    ok(!!e && /no se edita/.test(e), `editar el costo de una llamada hecha (${corto(e)})`);
    e = await falla(`insert into masked_call_costs (month, calls) values (date_trunc('month', now())::date, 99) on conflict (month) do update set calls = 99`);
    ok(!!e && /lo escriben las funciones/.test(e), `escribir lo del mes a mano (${corto(e)})`);
    e = await falla(`update masked_call_events set outcome = 'ignorado' where id = (select max(id) from masked_call_events)`);
    ok(!!e && /solo de inserción/.test(e), `editar un evento del webhook (${corto(e)})`);
    e = await falla(`delete from masked_call_events where id = (select max(id) from masked_call_events)`);
    ok(!!e && /solo de inserción/.test(e), `borrar un evento del webhook (${corto(e)})`);
    ok((await v1(`select llamada_evento($1::bigint, 'contestada', null, null) as r`, [id9])).r === 'ignorado', 'un «contestada» sobre un intento (sin tomar) se ignora');
    const ok9 = !(await falla(`select llamada_destino($1::bigint)`, [id9])) && !(await v1(`select count(*)::int as n from llamada_destino($1::bigint)`, [id9])).n;
    ok(ok9, 'a quién puentear: nada para una llamada que no está tomada');
    await entregar(m9.leg);

    console.log('\nA10. La firma y el evento repetido');
    const base10 = V.eventoSimulado('call.hangup', { call_control_id: `v3:prueba-${randomUUID()}`, direction: 'incoming' });
    const cambiado = Buffer.from(base10.cuerpo.toString('utf8').replace('call.hangup', 'call.bridged'));
    ok(await L.recibirEventoVoz(cambiado, base10.firma, base10.hora) === 'firma', 'el cuerpo cambiado: no entra');
    ok(await L.recibirEventoVoz(base10.cuerpo, null, base10.hora) === 'firma' && await L.recibirEventoVoz(base10.cuerpo, base10.firma, null) === 'firma', 'sin firma o sin hora: no entra');
    ok(await L.recibirEventoVoz(base10.cuerpo, base10.firma, String(Number(base10.hora) + 1)) === 'firma', 'la hora cambiada (va dentro de lo firmado): no entra');
    let f = firmado(LLAVE_SIM, ahora() - 400);
    ok(await L.recibirEventoVoz(f.cuerpo, f.firma, f.hora) === 'firma', 'firmado con la llave buena hace 400 s (repetición): no entra');
    f = firmado(LLAVE_SIM, ahora() + 400);
    ok(await L.recibirEventoVoz(f.cuerpo, f.firma, f.hora) === 'firma', 'firmado con una hora del futuro: no entra');
    const otra = generateKeyPairSync('ed25519');
    f = firmado(otra.privateKey, ahora());
    ok(await L.recibirEventoVoz(f.cuerpo, f.firma, f.hora) === 'firma', 'firmado con otra llave: no entra');
    f = firmado(LLAVE_SIM, ahora());
    ok(await L.recibirEventoVoz(f.cuerpo, f.firma, f.hora) === 'ok', 'control: firmado con la llave buena y a tiempo, entra');
    ok(await L.recibirEventoVoz(f.cuerpo, f.firma, f.hora) === 'repetido', 'el mismo evento otra vez: «repetido»');
    const idEv = JSON.parse(f.cuerpo.toString('utf8')).data.id;
    ok((await v1(`select count(*)::int as n from masked_call_events where event_id = $1`, [idEv])).n === 1, 'y se anotó una sola vez');
    ok(await L.recibirEventoVoz(Buffer.from('{"data":'), null, null) === 'firma', 'basura sin firma: no se lee');
    const fj = firmado(LLAVE_SIM, ahora(), { id: 'no valido con espacios' });
    ok(await L.recibirEventoVoz(fj.cuerpo, fj.firma, fj.hora) === 'json', 'firmado pero fuera de la lista blanca: no se aplica');
    // Con Telnyx real (sus tres llaves): la llave del simulador no vale; la de Telnyx sí.
    const kt = generateKeyPairSync('ed25519');
    const pub = kt.publicKey.export({ format: 'der', type: 'spki' }).subarray(12).toString('base64');
    const T = montarLlamada({ llaves: { TELNYX_API_KEY: 'llave-de-prueba', TELNYX_PUBLIC_KEY: pub, TELNYX_FROM: '+15705550199' } });   // GUARDIAN-OK: llaves de mentira para montar el modo Telnyx (ninguna orden sale en esta prueba)
    ok(T.V.modoVoz() === 'telnyx' && T.V.numeroVoz() === '+15705550199', 'con las tres llaves: Telnyx real y su número');
    f = firmado(LLAVE_SIM, ahora());
    ok(await T.L.recibirEventoVoz(f.cuerpo, f.firma, f.hora) === 'firma', 'con Telnyx real, un evento firmado por el simulador no entra');
    f = firmado(kt.privateKey, ahora());
    ok(await T.L.recibirEventoVoz(f.cuerpo, f.firma, f.hora) === 'ok', 'control: con Telnyx real, el firmado con su llave entra');
    f = firmado(kt.privateKey, ahora() - 400);
    ok(await T.L.recibirEventoVoz(f.cuerpo, f.firma, f.hora) === 'firma', 'con Telnyx real, el viejo no entra');
    ok(T.V.eventoSimulado('call.hangup', {}) === null, 'con Telnyx real, el simulador no firma nada');
    const T2 = montarLlamada({ llaves: { TELNYX_API_KEY: 'llave-de-prueba', TELNYX_PUBLIC_KEY: pub, TELNYX_FROM: '5705550199' } });   // GUARDIAN-OK: llaves de mentira (un número mal escrito)
    ok(T2.V.modoVoz() === 'simulador', 'con un número de To\'Latino mal escrito, no es Telnyx real (en el sandbox, el simulador)');

    console.log('\nA11. Producción sin llaves: apagado, nunca otro número');
    const PR = montarLlamada({ entorno: 'produccion' });
    ok(PR.V.modoVoz() === 'apagado' && PR.V.numeroVoz() === null && PR.V.proveedorVoz() === null, 'producción sin llaves: apagado y sin número');
    const m11 = await mandaoAceptado();
    ok((await PR.L.llamadaDisponible({ userId: uIndep }, m11.leg)).length === 0, 'sin «Llamar»');
    r = await PR.L.pedirLlamada({ userId: uIndep }, m11.leg, 'counterpart');
    ok(!r.ok && /no está disponible/.test(r.msg.es) && !('numero' in r), `tocar «Llamar»: «${msg(r)}», sin ningún número`);
    ok(PR.V.eventoSimulado('call.hangup', {}) === null && await PR.L.simularLlamada(telInes) === null, 'el simulador no existe');
    const ps = V.eventoSimulado('call.hangup', { call_control_id: `v3:prueba-${randomUUID()}`, direction: 'incoming' });
    ok(await PR.L.recibirEventoVoz(ps.cuerpo, ps.firma, ps.hora) === 'firma', 'un evento firmado por el simulador del sandbox no entra');
    ok(await PR.V.comando('v3:prueba-orden-0001', { accion: 'hangup' }, 'x') === false, 'ninguna orden sale');
    const PR2 = montarLlamada({ entorno: 'produccion', llaves: { TELNYX_API_KEY: 'k', TELNYX_PUBLIC_KEY: pub } });   // GUARDIAN-OK: llaves de mentira (sin el número)
    ok(PR2.V.modoVoz() === 'apagado', 'producción con la llave pero sin el número de To\'Latino: apagado');
    await entregar(m11.leg);

    console.log('\nA12. El puente que no sale: fallida y colgada');
    await sinRafaga();
    const { cargar } = require('../lib/ts-servidor.cjs');
    const Vmal = { ...V, comando: async (ll, o, k) => (o.accion === 'transfer' ? false : V.comando(ll, o, k)) };
    const Lmal = cargar('apps/web/lib/llamada.ts', { './db': X.B, './cifrado': X.CIF, './voz-proveedor': Vmal,
      './llamada-puente': cargar('apps/web/lib/llamada-puente.ts', { './db': X.B, './cifrado': X.CIF }), './dinero-alertas': { alertar: async () => true } });
    const m12 = await mandaoAceptado();
    await Lmal.pedirLlamada({ userId: uIndep }, m12.leg, 'counterpart');
    a = desde(); s = await Lmal.simularLlamada(telInes);
    ok((await llamadas(m12.leg)).at(-1)?.status === 'failed' && (await llamadas(m12.leg)).at(-1)?.motivo === 'sin_puente', 'el puente no salió: la llamada queda «fallida (sin_puente)»');
    ok(ordenes(a).map((x) => x.accion).join() === 'hangup', 'y se cuelga: ninguna otra orden (nunca otro número)');
    // Sin el teléfono de la otra parte (el negocio sin teléfono público): no hay «Llamar» al negocio.
    await suelta(`update businesses set phone = null where id = $1`, [NEG]);
    const e12 = await envioAceptado();
    ok(!(await L.llamadaDisponible({ userId: uFijo }, e12.leg)).includes('business') && !(await L.pedirLlamada({ userId: uFijo }, e12.leg, 'business')).ok, 'el negocio sin teléfono público: no hay «Llamar» al negocio');
  } catch (e) {
    ok(false, `se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
}

// ── B. Los guardianes ──
const MIG = 'packages/db/migrations/0273_llamada_oculta.sql', L = 'apps/web/lib/llamada.ts', V = 'apps/web/lib/voz-proveedor.ts', PU = 'apps/web/lib/llamada-puente.ts',
  CP = 'apps/web/lib/compa/canales-proveedor.ts', RT = 'apps/web/app/api/llamada/route.ts', W = 'apps/web/app/api/llamada/telnyx/route.ts', S = 'apps/web/app/api/llamada/simulador/route.ts',
  TE = 'apps/web/lib/repartidor-terminos.ts';
const ANCLA_TE = 'const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });';
const extraTE = (x) => `${ANCLA_TE}\n${x}`;
const FIN_MIG = '\ncommit;\n';
const alFinalMig = (x) => `\n${x}\n\ncommit;\n`;
// [guardián, forma, archivo, texto a cambiar, defecto, debe caer]
const casos = [
  ['llamadaSoloConTramoActivo', 'entregado cuenta como activo', MIG, "select s in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning')", "select s in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning', 'delivered')", true],
  ['llamadaSoloConTramoActivo', 'el interruptor nace encendido', MIG, "('reparto.llamada_oculta', false, true,", "('reparto.llamada_oculta', true, true,", true],
  ['llamadaSoloConTramoActivo', 'una migración lo enciende', MIG, FIN_MIG, alFinalMig("update feature_flags set enabled = true where key = 'reparto.llamada_oculta';"), true],
  ['llamadaSoloConTramoActivo', 'el intento sin mirar el tramo', MIG, "  if not llamada_tramo_activo(l.status) then raise exception 'llamada: el viaje no está activo'; end if;\n", '', true],
  ['llamadaSoloConTramoActivo', 'el intento sin el interruptor', MIG, "  if not flag_en_ciudad('reparto.llamada_oculta', l.city_id) then raise exception 'llamada: apagada'; end if;\n", '', true],
  ['llamadaSoloConTramoActivo', 'cualquier repartidor llama', MIG, "if (p_de = 'driver' and p_user is distinct from l.rep)\n     or (p_de = 'requester'", "if (p_de = 'requester'", true],
  ['llamadaSoloConTramoActivo', 'sin la ráfaga', MIG, "  if n >= coalesce(cfg_int('llamada_rafaga_10min'), 4) then raise exception 'llamada: espera'; end if;\n", '', true],
  ['llamadaSoloConTramoActivo', 'al entrar no vuelve a mirar el tramo', MIG, "when not llamada_tramo_activo(st) then 'viaje_terminado' when", 'when', true],
  ['llamadaSoloConTramoActivo', 'el intento vencido puentea', MIG, "  if k.expires_at < clock_timestamp() then\n    update masked_calls set status = 'expired' where masked_calls.id = k.id;\n    perform set_config('tl.llamada', '0', true);\n    return;\n  end if;\n", '', true],
  ['llamadaSoloConTramoActivo', 'la tabla sin la marca', MIG, "  if current_setting('tl.llamada', true) is distinct from '1' then raise exception 'masked_calls: la cambian sus funciones (llamada_intentar, llamada_tomar, llamada_evento)'; end if;\n", '', true],
  ['llamadaSoloConTramoActivo', 'el botón sin el tope del mes', L, 'and flag_en_ciudad(\'reparto.llamada_oculta\', l.city_id) and llamada_bajo_tope()', 'and flag_en_ciudad(\'reparto.llamada_oculta\', l.city_id)', true],
  ['llamadaSoloConTramoActivo', 'otro archivo pide la llamada', TE, ANCLA_TE, extraTE('export const sembrado = () => `select llamada_intentar($1, $2, $3, $4, $5, $6)`;'), true],
  ['llamadaSoloConTramoActivo', 'el código escribe la tabla', TE, ANCLA_TE, extraTE("export const sembrado = () => `update masked_calls set status = 'expired' where id = $1`;"), true],
  ['llamadaSoloConTramoActivo', 'control: otro archivo lee las llamadas', TE, ANCLA_TE, extraTE('export const sembrado = () => `select status from masked_calls where leg_id = $1`;'), false],
  ['llamadaSinNumeros', 'una columna con el teléfono', MIG, '  caller_hash   text check', '  caller_phone  text,\n  caller_hash   text check', true],
  ['llamadaSinNumeros', 'el evento guarda su cuerpo', MIG, "  outcome     text not null check (outcome in ('aplicado', 'ignorado', 'sin_intento')),", "  payload     jsonb,\n  outcome     text not null check (outcome in ('aplicado', 'ignorado', 'sin_intento')),", true],
  ['llamadaSinNumeros', 'una columna añadida con el número', MIG, FIN_MIG, alFinalMig('alter table masked_calls add column if not exists to_number text;'), true],
  ['llamadaSinNumeros', 'la huella no se vacía', MIG, '       u as (update masked_calls m set caller_hash = null from x where m.id = x.id returning 1)', '       u as (select 1 from x)', true],
  ['llamadaSinNumeros', 'el evento lleva el número', V, '    id: d.id, tipo: d.event_type, llamada,', '    id: d.id, tipo: d.event_type, de, llamada,', true],
  ['llamadaSinNumeros', 'la huella de cualquier dirección', V, 'const de = direccion === "incoming" ? txt((p as { from?: unknown }).from, 20) : "";', 'const de = txt((p as { from?: unknown }).from, 20);', true],
  ['llamadaSinNumeros', 'el simulador anota el número', V, 'aHuella: o.accion === "transfer" ? huella(o.a) : null,', 'aHuella: o.accion === "transfer" ? o.a : null,', true],
  ['llamadaSinNumeros', '«Llamar» devuelve el número del otro', L, '    return { ok: true, numero, vence: r.vence };', '    return { ok: true, numero, vence: r.vence, a: params[1] as string };', true],
  ['llamadaSinNumeros', 'llamada.ts lee el teléfono de la otra persona', L, ANCLA_TE, 'const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });\nexport const sembrado = () => `select phone_hash from shipment_parties where id = $1`;', true],
  ['llamadaSinNumeros', 'el número del puente a un registro', PU, '  const t = r?.tel ?? descifrar(r?.enc);\n', '  const t = r?.tel ?? descifrar(r?.enc);\n  console.log("puente", t);\n', true],
  ['llamadaSinNumeros', 'el Super Admin ve la huella', L, 'm.duration_sec as duracion, m.cost_cents as "costoCents", m.end_reason as motivo', 'm.duration_sec as duracion, m.cost_cents as "costoCents", m.end_reason as motivo, m.caller_hash as huella', true],
  ['llamadaSinNumeros', 'a quién puentear de una llamada sin tomar', MIG, "   where m.id = p_id and m.status = 'bridging'\n$$;", '   where m.id = p_id\n$$;', true],
  ['llamadaSinNumeros', 'la ruta devuelve todo', RT, 'NextResponse.json({ ok: true, numero: r.numero, vence: r.vence })', 'NextResponse.json(r)', true],
  ['llamadaSinNumeros', 'otro archivo pide el número para puentear', TE, ANCLA_TE, extraTE('export const sembrado = () => `select tel, enc from llamada_destino($1)`;'), true],
  ['llamadaSinNumeros', 'control: otro archivo lee la duración', TE, ANCLA_TE, extraTE('export const sembrado = () => `select duration_sec from masked_calls where id = $1`;'), false],
  ['llamadaSinGrabar', 'una orden de grabar', CP, '  | { accion: "hangup" };', '  | { accion: "hangup" }\n  | { accion: "record_start"; estado: string };', true],
  ['llamadaSinGrabar', 'voz-proveedor con sus propias órdenes', V, 'export type Orden = OrdenVoz;', 'export type Orden = OrdenVoz | { accion: "record_start"; estado: string };', true],
  ['llamadaSinGrabar', 'el puente graba', CP, 'timeout_secs: 30, ', 'timeout_secs: 30, record: "record-from-answer", ', true],
  ['llamadaSinGrabar', 'contestar grabando', CP, '  if (o.accion === "answer") c.client_state = o.estado;', '  if (o.accion === "answer") Object.assign(c, { client_state: o.estado, record_channels: "dual" });', true],
  ['llamadaSinGrabar', 'una columna para la grabación', MIG, '  end_reason    text check', '  recording_url text,\n  end_reason    text check', true],
  ['llamadaSinGrabar', 'otro archivo pide transcribir', TE, ANCLA_TE, extraTE('export const sembrado = (id: string) => `/v2/calls/${id}/actions/transcription_start`;'), true],
  ['llamadaSinGrabar', 'control: un Record de TypeScript', TE, ANCLA_TE, extraTE('export const sembrado = (x: Record<string, number>) => x;'), false],
  ['nuncaAlNumeroReal', 'el simulador en producción', V, 'return ENTORNO === "produccion" ? "apagado" : "simulador";', 'return "simulador";', true],
  ['nuncaAlNumeroReal', 'Telnyx sin la llave pública', CP, 'return !!(llaveYa("TELNYX_API_KEY") && llaveYa("TELNYX_PUBLIC_KEY") && numeroSms());', 'return !!(llaveYa("TELNYX_API_KEY") && numeroSms());', true],
  ['nuncaAlNumeroReal', 'el puente muestra otro número', CP, 'Object.assign(c, { to: o.a, from: de, ', 'Object.assign(c, { to: o.a, from: o.estado, ', true],
  ['nuncaAlNumeroReal', 'sin el número de To\'Latino, puentea con otro', CP, '    const de = numeroSms();\n', '    const de = numeroSms() ?? o.a;\n', true],
  ['nuncaAlNumeroReal', 'el simulador muestra el número del otro', V, 'muestra: o.accion === "transfer" ? de : null,', 'muestra: o.accion === "transfer" ? o.a : null,', true],
  ['nuncaAlNumeroReal', 'apagado manda igual', V, '  if (m === "apagado" || !de || ', '  if (!de || ', true],
  ['nuncaAlNumeroReal', '«Llamar» sin proveedor', L, '  if (!prov || !numero) return no("Llamar no está disponible ahora. Escríbele por la app.", "Calling isn\'t available right now. Message them in the app.");\n  if (!UUID.test', '  if (!UUID.test', true],
  ['nuncaAlNumeroReal', 'el puente que no sale queda colgado', L, "      await db().query(`select llamada_evento($1::bigint, 'fallo', null, 'sin_puente')`, [hacer.puentear.id]);\n", '', true],
  ['nuncaAlNumeroReal', 'la llave del simulador en producción', V, '  if (!base || ENTORNO === "produccion") return null;', '  if (!base) return null;', true],
  ['nuncaAlNumeroReal', 'la ruta del simulador siempre', S, '  if (modoVoz() !== "simulador") return new NextResponse("No disponible", { status: 404 });\n', '', true],
  ['nuncaAlNumeroReal', 'otro archivo manda órdenes de voz', TE, ANCLA_TE, `import { ordenVozTelnyx } from "./compa/canales-proveedor";\n${extraTE('export const sembrado = () => ordenVozTelnyx("x", "hangup", {});')}`, true],
  ['nuncaAlNumeroReal', 'una pantalla de la llamada con «tel:»', TE, ANCLA_TE, `import { pedirLlamada } from "./llamada";\n${extraTE('export const sembrado = (t: string) => [pedirLlamada, `tel:${t}`];')}`, true],
  ['nuncaAlNumeroReal', 'control: el número de To\'Latino en el código', TE, ANCLA_TE, `import { numeroVoz } from "./voz-proveedor";\n${extraTE('export const sembrado = () => numeroVoz();')}`, false],
  ['llamadaWebhookFirmado', 'el JSON antes de la firma', L, '  if (!prov || !V.firmaVozValida(cuerpo, firma, hora, Math.floor(Date.now() / 1000))) return "firma";\n  let crudo: unknown;\n  try { crudo = JSON.parse(cuerpo.toString("utf8")); } catch { return "json"; }', '  let crudo: unknown;\n  try { crudo = JSON.parse(cuerpo.toString("utf8")); } catch { return "json"; }\n  if (!prov || !V.firmaVozValida(cuerpo, firma, hora, Math.floor(Date.now() / 1000))) return "firma";', true],
  ['llamadaWebhookFirmado', 'la hora sin ventana', V, '  return ok && Math.abs(ahora - Number(hora)) <= VENTANA_SEG;', '  return ok;', true],
  ['llamadaWebhookFirmado', 'una ventana de una hora', V, 'export const VENTANA_SEG = 300;', 'export const VENTANA_SEG = 3600;', true],
  ['llamadaWebhookFirmado', 'Telnyx real sin su firma', V, '  if (m === "telnyx") return firmaTelnyx(cuerpo, firma, hora, ahora, VENTANA_SEG).ok;\n', '', true],
  ['llamadaWebhookFirmado', 'el evento repetido se vuelve a aplicar', L, '      if ((await c.query(`select 1 from masked_call_events where provider = $1 and event_id = $2`, [prov, e.id])).rowCount) throw new Error("repetido");\n', '', true],
  ['llamadaWebhookFirmado', 'sin el índice único', MIG, 'create unique index if not exists masked_call_events_una_vez', 'create index if not exists masked_call_events_una_vez', true],
  ['llamadaWebhookFirmado', 'el webhook lee el JSON', W, 'const cuerpo = Buffer.from(await req.arrayBuffer());', 'const cuerpo = Buffer.from(JSON.stringify(await req.json()));', true],
  ['llamadaWebhookFirmado', 'otro archivo anota eventos', TE, ANCLA_TE, extraTE("export const sembrado = () => `insert into masked_call_events (provider, event_id, kind, outcome) values ('telnyx', $1, $2, 'aplicado')`;"), true],
  ['llamadaWebhookFirmado', 'control: otro archivo lee los eventos', TE, ANCLA_TE, extraTE('export const sembrado = () => `select outcome from masked_call_events where call_id = $1`;'), false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nB. Cada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    const n = orig.split(a).length - 1;
    if (n !== 1) { total++; console.log(`  ✗ ${forma}: el texto a cambiar está ${n} veces en ${f} (tiene que estar una): ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}

(async () => {
  await base();
  guardianes();
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  if (bien !== total || !limpio) process.exit(1);
})();
