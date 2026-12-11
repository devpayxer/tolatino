// Prueba al revés del bloque 9w-11s (5 dic; el servidor de la app de quien pide un Mandao, diseño R-002). Dos partes:
//   A. El SERVIDOR (apps/web/lib/mandao-cliente.ts, reales: pruebas/lib/mandao-prueba.cjs) y la BASE se niegan, en una transacción que se deshace al final:
//      pagar un precio viejo después de un cambio de tarifa (y un total que no es el del servidor, o la cotización de otra persona); pedir sin «Acepto»;
//      «entre dos» con el mismo origen y destino, la misma persona dos veces o sin la dirección de quien lo entrega; repetir cada semana un Mandao que no
//      está programado; cancelar gratis con el repartidor en camino; calificar dos veces (o antes de que llegue); ver o tocar el Mandao de otra persona;
//      un Mandao muy lejos (al cotizar, al pedir y por el link); el link que deja algo en una cuenta; un cobro en otra operación; el banco que rechaza;
//      «tu gente» con tu propio teléfono, más de 100, editada o borrada; el cobro de la cancelación y el «Recogí» que se cruzan; la propina de después
//      con dos toques o que no pasa.
//   B. Cada guardián nuevo (mandaoPrecioDelServidor, mandaoLejosNoSePide, linkSinSesion, cobroConSuOperacion, cancelacionNoSeCruza, propinaTrasCalificar) caza SU defecto sembrado ([guardián] en la
//      salida) y un control que no debe caer; se restaura siempre y los guardianes quedan limpios.
// Uso: PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/alreves/alrevesMandaoCliente.cjs   (la parte A se salta en la pasada de solo textos)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
const corto = (e) => (e ?? 'pasó').slice(0, 90);
const msg = (r) => (r?.ok ? 'pasó' : r?.msg?.es ?? 'null');

// ── A. El servidor y la base ──
async function base() {
  if (SOLO_TEXTOS) return;
  if (!ENT.DBURL) { ok(false, 'falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); return; }
  console.log(`base: ${ENT.DB}`);
  let X = null;
  try {
    X = await require('../lib/envios-prueba.cjs').preparar();
    const { v1, falla, atrasar, pide, otroUsuario, indep, uIndep, otroRep, uOtroRep, recorrer, asignar, P, lugar, randomUUID } = X;
    const K = await require('../lib/mandao-prueba.cjs').montarMandao(X);
    const { M, E, H, RD, PAGOS, casa, contacto, base: b0, pedir, legs, cobros, capturar, cambiarTarifa, op } = K;
    const dir = await casa(pide), dirOtro = await casa(otroUsuario);
    // 9w-12l1 (B-1) · Cada Mandao manda SU link por SMS (antes solo con «la pone la otra persona»): esta prueba pide varios Mandaos a las mismas personas
    // en el día y no prueba los topes de SMS (son de mdo9w12h2 y mdo9w12l1): se suben a su máximo de Configuración.
    await X.suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    const rosa = await contacto(pide, 'Rosa Gómez');
    const nacio = async (clave) => (await v1(`select count(*)::int as n from operations where client_key = $1::uuid`, [clave])).n;

    console.log('\nA1. Un precio viejo no se paga');
    const b1 = b0(pide, rosa, dir);
    const c1 = await M.cotizarMandao(pide, b1);
    const viejas = c1.cot.tramos.map((t) => t.cotizacion);
    const tarifa = await cambiarTarifa();
    const r1 = await M.pedirMandao(pide, { ...b1, cotizaciones: viejas, totalVistoCents: c1.cot.totalCents });
    const deLaNueva = r1.recotizar ? (await v1(`select count(*)::int as n from delivery_quotes where id = any($1::bigint[]) and rate_id = $2::bigint`, [r1.recotizar.tramos.map((t) => t.cotizacion), tarifa])).n : 0;
    ok(!r1.ok && /El precio cambió/.test(r1.msg.es) && deLaNueva === 1, `pagar el precio de antes del cambio de tarifa: «${msg(r1)}», con el precio de la tarifa nueva ($${(r1.recotizar?.totalCents ?? 0) / 100}; el visto era $${c1.cot.totalCents / 100})`);
    ok(await nacio(b1.clave) === 0 && PAGOS.length === 0, 'no nació nada ni se retuvo nada');
    const nuevas = r1.recotizar.tramos.map((t) => t.cotizacion);
    const menos = await M.pedirMandao(pide, { ...b1, cotizaciones: nuevas, totalVistoCents: r1.recotizar.totalCents - 1 });
    ok(!menos.ok && menos.recotizar, `un total que no es el del servidor (un centavo menos): «${msg(menos)}»`);
    const cOtro = await M.cotizarMandao(otroUsuario, b0(otroUsuario, await contacto(otroUsuario, 'Rosa Otra'), dirOtro));
    const ajena = await M.pedirMandao(pide, { ...b1, cotizaciones: cOtro.cot.tramos.map((t) => t.cotizacion), totalVistoCents: cOtro.cot.totalCents });
    ok(!ajena.ok && ajena.recotizar, `la cotización de otra persona: «${msg(ajena)}»`);
    // En la base: atar una cotización de la tarifa anterior a un tramo, a mano.
    const sinPrecio = await X.nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.centro, '118 E Broad St') });
    const [ls] = await X.tramos(sinPrecio.id);
    const vieja = await falla(`select tramo_atar_cotizacion($1::bigint, $2::bigint)`, [ls.id, viejas[0]]);
    ok(/la tarifa cambió/.test(vieja ?? ''), `la base no ata una cotización de la tarifa anterior: «${corto(vieja)}»`);
    const r1b = await M.pedirMandao(pide, { ...b1, cotizaciones: nuevas, totalVistoCents: r1.recotizar.totalCents });
    ok(r1b.ok, `control: con el precio nuevo, sí (${msg(r1b)})`);

    console.log('\nA2. Sin «Acepto»');
    const b2 = b0(pide, rosa, dir, { acepto: false });
    const r2 = (await pedir(pide, b2)).r;
    ok(!r2.ok && await nacio(b2.clave) === 0, `pedir sin aceptar la lista de lo que no se manda: «${msg(r2)}»`);
    const r2b = (await pedir(pide, b0(pide, rosa, dir, { lista: String(Number(X.lista) + 1000) }))).r;
    ok(!r2b.ok, `ni con una lista que no es la vigente: «${msg(r2b)}»`);

    console.log('\nA3. «Entre dos»: el mismo lugar, la misma persona o sin la dirección de quien lo entrega');
    const vecina = await contacto(pide, 'Vecina Misma Casa');   // la misma calle que Rosa (el mismo punto)
    const sinCasa = await contacto(pide, 'Sin Casa', null);
    const entre = (de, para) => ({ ...b0(pide, para, null), tipo: 'between', de });
    const r3 = await M.cotizarMandao(pide, entre(vecina, rosa));
    ok(!r3.ok && /mismo lugar/.test(r3.msg.es), `el mismo origen y destino: «${msg(r3)}»`);
    const r3b = await M.cotizarMandao(pide, entre(rosa, rosa));
    ok(!r3b.ok && /dos personas distintas/.test(r3b.msg.es), `la misma persona en las dos puntas: «${msg(r3b)}»`);
    const r3c = await M.cotizarMandao(pide, entre(sinCasa, rosa));
    ok(!r3c.ok && /necesita su dirección/.test(r3c.msg.es), `sin la dirección de quien lo entrega: «${msg(r3c)}»`);
    const r3d = await X.nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'between', origen: { nombre: 'Ana Prueba', telefono: X.telOtra(8801), lugar: lugar(P.norte) } });
    ok(!r3d.ok && /mismo lugar/.test(r3d.msg.es), `y en la base, creando el envío directo: «${msg(r3d)}»`);
    ok((await M.cotizarMandao(pide, { ...b0(pide, rosa, dir), miDireccion: await casa(pide, P.norte, '120 N Wyoming St') })).ok === false, '«que me traigan algo» de mi misma casa tampoco');

    console.log('\nA4. «Repetir cada semana» solo de un programado');
    const b4 = b0(pide, rosa, dir, { repetir: true });
    const r4 = (await pedir(pide, b4)).r;
    ok(!r4.ok && /Solo se repite un Mandao programado/.test(r4.msg.es) && await nacio(b4.clave) === 0, `pedir «ahora» con «cada semana»: «${msg(r4)}»`);
    const ahora = (await pedir(pide, b0(pide, rosa, dir))).r;
    const r4b = await M.repetirCadaSemana(pide, ahora.numero);
    ok(!r4b.ok, `repetir después un Mandao «ahora»: «${msg(r4b)}»`);
    const r4c = await falla(`insert into mandao_recurrences (city_id, user_id, source_operation_id, weekday, window_start, window_end, next_on) values ('hzl', $1::uuid, $2::bigint, 3, '10:00', '11:00', current_date + 7)`, [pide, await op(ahora.numero)]);
    ok(!!r4c, `ni en la base: «${corto(r4c)}»`);
    const lejana = new Date(Date.now() + 9 * 86400_000), v9 = { desde: lejana.toISOString(), hasta: new Date(lejana.getTime() + 3600_000).toISOString() };
    const r4d = (await pedir(pide, b0(pide, rosa, dir, { cuando: 'later', ventana: v9 }))).r;
    ok(!r4d.ok && /hasta 6 días/.test(r4d.msg.es), `programar a 9 días (la retención no llega): «${msg(r4d)}»`);

    console.log('\nA5. Cancelar gratis con el repartidor en camino');
    const [la] = await legs(ahora.numero);
    await X.punto(uOtroRep, P.sur);   // acepta desde lejos de la recogida (cerca de ella, pasados los minutos, ya contaría como acercado)
    await asignar(la.id, otroRep);
    // 9w-12i2 (0291, B5) · «En camino» ya no es «aceptó»: recién aceptado, cancelar es gratis (los minutos de mandao_cancelar_gratis_min) y, después,
    // mientras el repartidor no se acerca a la recogida. Control de la gracia (sin cancelar: se pide con el cargo viejo a la vista y el servidor dice
    // que ahora es gratis; la base no deja nacer el cobro) y, para lo que este caso prueba, el camino de verdad fuera de ella: aceptó hace más de los
    // minutos gratis y su punto (posterior a aceptar) ya está en la recogida.
    const r5g = await M.cancelarMandao(pide, ahora.numero, 300, randomUUID());
    const r5gb = await falla(`insert into leg_charges (leg_id, kind, payer_user, quote_id, amount_cents, driver_cents, platform_cents, idem_key) values ($1::bigint, 'cancel', $2::uuid, $3::bigint, 1, 1, 0, 'alreves-cancel-gracia')`, [la.id, pide, la.q]);
    ok(!r5g.ok && r5g.cargoCents === 0 && /cancelar todavía es gratis/.test(r5gb ?? '') && (await legs(ahora.numero))[0].status === 'accepted' && (await cobros(ahora.numero)).every((c) => c.kind !== 'cancel'),
      `control: recién aceptado, cancelar con un cargo no cobra nada («${msg(r5g)}»; en la base: «${corto(r5gb)}»)`);
    await atrasar(`update delivery_legs set accepted_at = now() - interval '5 minutes' where id = $1::bigint`, [la.id]);
    const r5q = await M.cancelarMandao(pide, ahora.numero, 300, randomUUID());
    ok(!r5q.ok && r5q.cargoCents === 0 && (await legs(ahora.numero))[0].status === 'accepted', `control: pasados los minutos, con el repartidor sin acercarse sigue gratis («${msg(r5q)}»)`);
    ok(await X.enElLugar(uOtroRep, la.id, 'pickup'), 'el repartidor va a la recogida (su punto, después de aceptar)');
    const r5 = await M.cancelarMandao(pide, ahora.numero, 0, randomUUID());
    ok(!r5.ok && r5.cargoCents === 300, `«Cancelar» gratis con el repartidor en camino: «${msg(r5)}»`);
    const r5b = await falla(`select tramo_mover($1::bigint, 'cancelled', $2::uuid, 'requester', null, 'Ya no')`, [la.id, pide]);
    ok(/cancelar con el repartidor en camino cobra/.test(r5b ?? ''), `en la base, sin el cobro de la cancelación: «${corto(r5b)}»`);
    const r5c = await E.moverTramo({ userId: pide, papel: 'requester' }, la.id, 'cancelled', { nota: 'Ya no' });
    ok(!r5c.ok && /cancelar tiene un cargo/.test(r5c.msg.es), `ni por el camino de Envíos: «${msg(r5c)}»`);
    const r5d = await M.cancelarMandao(pide, ahora.numero, 500, randomUUID());
    ok(!r5d.ok && r5d.cargoCents === 300 && (await cobros(ahora.numero)).every((c) => c.kind !== 'cancel'), 'con un cargo que no es el del servidor, tampoco (y no se cobra nada)');
    ok((await legs(ahora.numero))[0].status === 'accepted', 'el tramo sigue aceptado');

    console.log('\nA6. Calificar dos veces (o antes de que llegue)');
    const antes = await M.calificarMandao(pide, ahora.numero, { estrellas: 5, propinaCents: 0, llave: randomUUID() });
    ok(!antes.ok && /cuando te lo entreguen/.test(antes.msg.es), `calificar antes de que llegue: «${msg(antes)}»`);
    const antesB = await falla(`update mandao_orders set stars = 5 where operation_id = $1::bigint`, [await op(ahora.numero)]);
    ok(/entregado/.test(antesB ?? ''), `ni en la base: «${corto(antesB)}»`);
    const ent = (await pedir(pide, b0(pide, rosa, dir))).r;
    const [le] = await legs(ent.numero);
    await recorrer(le.id, indep, uIndep);
    await capturar(le.id, uIndep);
    const llave = randomUUID();
    ok((await M.calificarMandao(pide, ent.numero, { estrellas: 4, propinaCents: 200, llave })).ok, 'control: entregado, se califica');
    const dos = await M.calificarMandao(pide, ent.numero, { estrellas: 1, propinaCents: 200, llave: randomUUID() });
    ok(!dos.ok && /Ya calificaste/.test(dos.msg.es), `calificar otra vez: «${msg(dos)}»`);
    const dosB = await falla(`update mandao_orders set stars = 1, rated_at = now() where operation_id = $1::bigint`, [await op(ent.numero)]);
    ok(/ya calificaste/.test(dosB ?? ''), `ni en la base: «${corto(dosB)}»`);
    ok((await cobros(ent.numero)).filter((c) => c.despues).length === 1, 'la propina de después, una sola');
    const tip2 = await falla(`insert into leg_charges (leg_id, kind, payer_user, amount_cents, driver_cents, platform_cents, idem_key, after_delivery) values ($1::bigint, 'tip', $2::uuid, 100, 100, 0, 'alreves-tip-2', true)`, [le.id, pide]);
    ok(!!tip2, `otra propina de después en la base: «${corto(tip2)}»`);
    const tipNo = await falla(`insert into leg_charges (leg_id, kind, payer_user, amount_cents, driver_cents, platform_cents, idem_key, after_delivery) values ($1::bigint, 'tip', $2::uuid, 100, 100, 0, 'alreves-tip-3', true)`, [la.id, pide]);
    ok(/tramo entregado/.test(tipNo ?? ''), `una propina «de después» de un tramo que no se entregó: «${corto(tipNo)}»`);
    const pagado = await falla(`update mandao_orders set seen_cents = 1 where operation_id = $1::bigint`, [await op(ent.numero)]);
    ok(/lo pagado no se edita/.test(pagado ?? ''), `editar lo pagado: «${corto(pagado)}»`);

    console.log('\nA7. El Mandao de otra persona no existe');
    const n = ent.numero;
    ok(await M.seguimientoMandao(otroUsuario, n) === null, 'verlo');
    ok(!(await M.cancelarMandao(otroUsuario, ahora.numero, 300, randomUUID())).ok && (await legs(ahora.numero))[0].status === 'accepted', 'cancelarlo (ni con el cargo)');
    ok(/no existe/.test(msg(await M.calificarMandao(otroUsuario, n, { estrellas: 1, propinaCents: 0, llave: randomUUID() }))), 'calificarlo');
    ok(await M.fotoRecogidaClave(otroUsuario, n, 1) === null && (await M.fotoRecogidaClave(pide, n, 1)) !== null, 'la foto al recoger (la suya, sí)');
    ok(!(await M.linkParaCompartir(otroUsuario, n)).ok && !(await M.mandarLink(otroUsuario, ahora.numero)).ok, 'su link para compartir o reenviarlo');
    ok(!(await M.repetirMandao(otroUsuario, n)).ok && !(await M.repetirCadaSemana(otroUsuario, n)).ok, 'repetirlo');
    const suyos = await M.tusMandaos(otroUsuario);
    ok(![...suyos.enCurso, ...suyos.anteriores].some((f) => [n, ahora.numero].includes(f.numero)) && !(await M.mandaosAnteriores(otroUsuario, null)).filas.some((f) => f.numero === n), 'en sus «Tus Mandaos»');
    ok(!(await M.quitarContacto(otroUsuario, rosa)).ok && (await M.tuGente(pide)).some((c) => c.id === rosa), 'quitar a alguien de «tu gente» de otra persona');
    ok(!(await M.editarContacto(otroUsuario, rosa, { comoLeDices: 'Ajena', lugar: null })).ok && (await M.tuGente(pide)).some((c) => c.id === rosa && c.comoLeDices !== 'Ajena'), 'editar a alguien de «tu gente» de otra persona (QA4b)');
    // QA4b · Una persona QUITADA de tu gente ya no sirve para cotizar ni para pedir (su id sigue existiendo, pero está quitada): «Elige a la persona» y no nace nada.
    const quitada = await contacto(pide, 'Quitada Ya'); ok((await M.quitarContacto(pide, quitada)).ok, 'se quita a «Quitada Ya»');
    const bq = b0(pide, quitada, dir);
    const cq = await M.cotizarMandao(pide, bq);
    ok(!cq.ok && /Elige a la persona/.test(cq.msg.es), `cotizar con una persona quitada: «${msg(cq)}»`);
    const pagos0 = PAGOS.length;
    const pq = await M.pedirMandao(pide, { ...bq, cotizaciones: [], totalVistoCents: 100 });
    ok(!pq.ok && /Elige a la persona/.test(pq.msg.es) && await nacio(bq.clave) === 0 && PAGOS.length === pagos0, `pedir con una persona quitada: «${msg(pq)}», no nació nada ni se retuvo nada`);
    const conAjeno = await M.cotizarMandao(otroUsuario, b0(otroUsuario, rosa, dirOtro));
    ok(!conAjeno.ok && /Elige a la persona/.test(conAjeno.msg.es), `pedir con un contacto de otra persona: «${msg(conAjeno)}»`);
    const dirAjena = await M.cotizarMandao(pide, b0(pide, rosa, dirOtro));
    ok(!dirAjena.ok && /Elige tu dirección/.test(dirAjena.msg.es), `pedir con la dirección guardada de otra persona: «${msg(dirAjena)}»`);
    let raro = 'no lanzó';
    try { const y = await M.mandaosAnteriores(pide, "x' or 1=1 --"); raro = `${y.filas.length} filas`; } catch (e) { raro = `lanzó: ${e.message}`; }
    ok(!/lanzó:/.test(raro), `un cursor inventado no rompe la consulta (${raro})`);

    console.log('\nA8. Muy lejos no se pide');
    const lejos = await contacto(pide, 'Primo Lejos', '9 Lejos Rd');
    ok((await M.tuGente(pide)).find((c) => c.id === lejos)?.lejos === true, '«tu gente» ya avisa que está lejos');
    const r8 = await M.cotizarMandao(pide, b0(pide, lejos, dir));
    ok(!r8.ok && r8.lejos?.max === 8 && r8.lejos.millas > 8, `cotizar: «${msg(r8)}»`);
    const b8 = b0(pide, lejos, dir);
    const r8b = await M.pedirMandao(pide, { ...b8, cotizaciones: nuevas, totalVistoCents: r1.recotizar.totalCents });
    ok(!r8b.ok && r8b.lejos && await nacio(b8.clave) === 0, `pedir con la cotización de otro viaje: «${msg(r8b)}»`);
    const r8c = await M.pedirMandao(pide, { ...b8, cotizaciones: [], totalVistoCents: 0 });
    ok(!r8c.ok && r8c.lejos && await nacio(b8.clave) === 0, `pedir sin cotización: «${msg(r8c)}»`);
    const nora = await contacto(pide, 'Nora Link', null);
    const m8 = (await pedir(pide, b0(pide, nora, dir, { direccion: 'laPone' }))).r;
    const tok = K.tokenDelSms(), dev = 'dispositivo-alreves-9w11s';
    await E.verLink(tok, dev);
    const r8d = await E.actuarLink(tok, dev, { lugar: lugar(K.LEJOS, '9 Lejos Rd') });
    ok(!r8d.ok && /Muy lejos/.test(r8d.msg.es), `por el link, una dirección muy lejos: «${msg(r8d)}»`);
    const k8 = await v1(`select k.acted_at, p.street from shipment_links k join shipment_parties p on p.id = k.party_id where k.operation_id = $1::bigint and k.role = 'counterpart'`, [await op(m8.numero)]);
    ok(k8.acted_at === null && k8.street === null && (await cobros(m8.numero)).length === 0, 'no se guardó, el link sigue sin usar y no se retuvo nada');

    console.log('\nA9. El link no deja nada en una cuenta');
    const gente = (await v1(`select count(*)::int as n from mandao_contacts`)).n, casas = (await v1(`select count(*)::int as n from user_addresses`)).n;
    const r9 = await E.actuarLink(tok, dev, { lugar: lugar(P.oeste, '45 W Broad St') });
    ok(r9.ok, 'control: una dirección cerca, sí');
    const p9 = await v1(`select user_id from shipment_parties where operation_id = $1::bigint and role = 'counterpart'`, [await op(m8.numero)]);
    ok(p9.user_id === null && (await v1(`select count(*)::int as n from mandao_contacts`)).n === gente && (await v1(`select count(*)::int as n from user_addresses`)).n === casas,
      'la otra persona no quedó ligada a una cuenta, ni en «tu gente», ni con una dirección guardada');
    const sinSesion = await E.verLink(tok, 'otro-dispositivo-9w11s-x');
    ok(!sinSesion.ok, 'y el link no abre en otro dispositivo (no hay sesión que lo salve)');

    console.log('\nA10. Cada cobro en su operación; el banco que rechaza');
    const r10 = await falla(`insert into leg_charges (leg_id, kind, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, idem_key) values ($1::bigint, 'cancel', $2::bigint, $3::uuid, $4::bigint, 1, 1, 0, 'alreves-op-otra')`,
      [la.id, await op(ent.numero), pide, la.q]);
    ok(/la operación es la del tramo/.test(r10 ?? ''), `un cobro del tramo en otra operación: «${corto(r10)}»`);
    const b10 = b0(pide, rosa, dir, { pm: 'pm_sim_rechaza_0002' });
    const r10b = (await pedir(pide, b10)).r;
    const o10 = await v1(`select o.status, (select count(*)::int from leg_charges c where c.operation_id = o.id and c.status in ('held', 'pending')) as vivos from operations o where o.client_key = $1::uuid`, [b10.clave]);
    ok(!r10b.ok && o10?.status === 'cancelled' && o10.vivos === 0, `la tarjeta rechazada: «${msg(r10b)}»; el Mandao se canceló y no quedó nada retenido`);

    console.log('\nA11. «Tu gente»');
    const yo = (await v1(`select phone from users where id = $1::uuid`, [pide])).phone;
    const r11 = await M.agregarContacto(pide, { nombre: 'Yo Mismo', telefono: yo, ciudad: 'hzl' });
    ok(!r11.ok && /tu propio teléfono/.test(r11.msg.es), `agregarte a ti: «${msg(r11)}»`);
    const r11b = await falla(`delete from mandao_contacts where id = $1::bigint`, [rosa]);
    ok(/nada se borra/.test(r11b ?? ''), `borrar a alguien: «${corto(r11b)}»`);
    // CI 48621551411: el teléfono de Rosa sale al azar; si ya acababa en 00, «= '00'» no cambiaba nada y el disparador no tenía qué negar (1 de cada 100).
    const r11c = await falla(`update mandao_contacts set phone_last2 = case when phone_last2 = '00' then '01' else '00' end where id = $1::bigint`, [rosa]);
    ok(/la persona no se edita/.test(r11c ?? ''), `cambiarle el teléfono: «${corto(r11c)}»`);
    const yaHay = (await v1(`select count(*)::int as n from mandao_contacts where user_id = $1::uuid and status = 'active'`, [pide])).n;
    await X.suelta(`insert into mandao_contacts (user_id, city_id, name, phone_enc, phone_hash, phone_last2)
      select $1::uuid, 'hzl', 'Relleno ' || g, decode(md5(g::text) || md5(g::text), 'hex'), md5('a' || g) || md5('b' || g), '00' from generate_series(1, $2::int) g`, [pide, 100 - yaHay]);
    const r11d = await M.agregarContacto(pide, { nombre: 'La Ciento Uno', telefono: X.telOtra(8899), ciudad: 'hzl' });
    ok(!r11d.ok && /hasta 100/.test(r11d.msg.es), `la persona 101: «${msg(r11d)}»`);

    console.log('\nA12. El cobro de la cancelación y el «Recogí» no se cruzan (revisión de 9w-11s)');
    const conCancel = async () => (await v1(`select count(*)::int as n from leg_charges c join delivery_legs l on l.id = c.leg_id
      where c.kind = 'cancel' and c.status in ('captured', 'partially_refunded') and l.status <> 'cancelled'`)).n;
    const m12 = (await pedir(pide, b0(pide, rosa, dir))).r;
    const [l12] = await legs(m12.numero);
    await asignar(l12.id, indep);
    await X.enElLugar(uIndep, l12.id, 'pickup');   // 9w-12i1 · la geocerca (0290): su punto fresco en la recogida
    ok((await E.moverTramo({ userId: uIndep, papel: 'driver' }, l12.id, 'at_pickup')).ok, 'control: el repartidor llegó a recoger');
    await E.pruebaTramo(uIndep, l12.id, 'recogida', await X.foto(uIndep, { leg: l12.id }));
    // 9w-12i2 (0291, B5) · En «Llegué a recoger» el cargo toca pasados los minutos gratis desde que aceptó. Control dentro de ellos (no se cobra ni se
    // cancela con el cargo a la vista) y después el caso de siempre, con la aceptación de hace más de esos minutos.
    const r12g = await M.cancelarMandao(pide, m12.numero, 300, randomUUID());
    ok(!r12g.ok && r12g.cargoCents === 0 && (await legs(m12.numero))[0].status === 'at_pickup' && (await cobros(m12.numero)).every((c) => c.kind !== 'cancel'),
      `control: en los minutos gratis, ni en «Llegué a recoger» se cobra («${msg(r12g)}»)`);
    await atrasar(`update delivery_legs set accepted_at = now() - interval '5 minutes' where id = $1::bigint`, [l12.id]);
    let recoge = null;
    H.alRetener = async (o) => { if (o.meta?.kind === 'cancel') { H.alRetener = null; recoge = await E.moverTramo({ userId: uIndep, papel: 'driver' }, l12.id, 'picked_up', { bolsa: { revisados: 3, total: 3 } }); } };
    const r12 = await M.cancelarMandao(pide, m12.numero, 300, randomUUID());
    H.alRetener = null;
    ok(recoge && !recoge.ok && /lo está cancelando/.test(recoge.msg.es), `el cobro nació primero: el «Recogí» de en medio no pasa («${msg(recoge)}»)`);
    ok(r12.ok && r12.cargoCents === 300 && (await legs(m12.numero))[0].status === 'cancelled', `y la cancelación termina: ${msg(r12)}, el tramo cancelado con su cargo`);
    const m12b = (await pedir(pide, b0(pide, rosa, dir))).r;
    const [l12b] = await legs(m12b.numero);
    await asignar(l12b.id, indep);
    await X.enElLugar(uIndep, l12b.id, 'pickup');
    await E.moverTramo({ userId: uIndep, papel: 'driver' }, l12b.id, 'at_pickup');
    await atrasar(`update delivery_legs set accepted_at = now() - interval '5 minutes' where id = $1::bigint`, [l12b.id]);   // fuera de los minutos gratis (0291)
    await E.pruebaTramo(uIndep, l12b.id, 'recogida', await X.foto(uIndep, { leg: l12b.id }));
    ok((await E.moverTramo({ userId: uIndep, papel: 'driver' }, l12b.id, 'picked_up', { bolsa: { revisados: 3, total: 3 } })).ok, 'control: el «Recogí» llegó primero');
    const m12m = await v1(`select pm, customer from mandao_orders where operation_id = $1::bigint`, [await op(m12b.numero)]);
    const r12b = await RD.cobrarAlRepartidor({ tramo: l12b.id, clase: 'cancel', quien: pide, pm: m12m.pm, llave: `mdo-cancel:${l12b.id}`, cotizacion: l12b.q, repartidor: uIndep, cliente: m12m.customer, operacion: await op(m12b.numero) });
    ok(!r12b.ok && (await cobros(m12b.numero)).every((c) => c.kind !== 'cancel'), `el cobro de la cancelación con lo ya recogido (la lectura de antes) no nace: «${msg(r12b)}»`);
    const r12c = await M.cancelarMandao(pide, m12b.numero, 300, randomUUID());
    ok(!r12c.ok && /Ya lo recogieron/.test(r12c.msg.es) && (await legs(m12b.numero))[0].status === 'picked_up', `cancelar después: «${msg(r12c)}»; el Mandao sigue sin cobrar nada`);
    const r12d = await falla(`insert into leg_charges (leg_id, kind, payer_user, quote_id, amount_cents, driver_cents, platform_cents, idem_key) values ($1::bigint, 'cancel', $2::uuid, $3::bigint, 1, 1, 0, 'alreves-cancel-recogido')`, [l12b.id, pide, l12b.q]);
    ok(/la cancelación se cobra con el repartidor en camino/.test(r12d ?? ''), `ni en la base: «${corto(r12d)}»`);
    ok(await conCancel() === 0, 'ninguna cancelación cobrada queda viva en un tramo que no se canceló');
    // El repartidor termina lo que ya recogió (queda libre para el caso siguiente).
    await X.enElLugar(uIndep, l12b.id, 'dropoff');
    await E.moverTramo({ userId: uIndep, papel: 'driver' }, l12b.id, 'at_dropoff');
    await E.codigoTramo(uIndep, l12b.id, (await v1(`select code from delivery_leg_codes where leg_id = $1::bigint`, [l12b.id])).code);
    ok((await E.moverTramo({ userId: uIndep, papel: 'driver' }, l12b.id, 'delivered')).ok, 'control: y lo entrega');

    console.log('\nA13. La propina de después: dos toques, o que no pasa (revisión de 9w-11s)');
    const m13 = (await pedir(pide, b0(pide, rosa, dir))).r;
    const [l13] = await legs(m13.numero);
    await recorrer(l13.id, indep, uIndep);
    await capturar(l13.id, uIndep);
    const [p1, p2] = await Promise.all([1, 2].map(() => M.calificarMandao(pide, m13.numero, { estrellas: 5, propinaCents: 300, llave: randomUUID() })));
    const gano = [p1, p2].filter((r) => r.ok), perdio = [p1, p2].filter((r) => !r.ok);
    const tips13 = (await cobros(m13.numero)).filter((c) => c.despues);
    ok(gano.length === 1 && gano[0].propinaCents === 300 && perdio.length === 1 && /Ya calificaste/.test(perdio[0].msg.es) && tips13.length === 1,
      `dos toques a la vez: uno califica con su propina, el otro «${msg(perdio[0])}» sin cobrar (${tips13.length} propina de después)`);
    const m13b = (await pedir(pide, b0(pide, rosa, dir))).r;
    const [l13b] = await legs(m13b.numero);
    await recorrer(l13b.id, indep, uIndep);
    await capturar(l13b.id, uIndep);
    H.alRetener = async (o) => (o.meta?.kind === 'tip' ? { ok: false, codigo: 'card_declined', mensaje: { es: 'Tu banco rechazó la tarjeta.', en: 'Your bank declined the card.' } } : null);
    const r13 = await M.calificarMandao(pide, m13b.numero, { estrellas: 4, nota: 'Bien', propinaCents: 500, llave: randomUUID() });
    H.alRetener = null;
    const o13 = await v1(`select stars from mandao_orders where operation_id = $1::bigint`, [await op(m13b.numero)]);
    const vivas13 = (await cobros(m13b.numero)).filter((c) => c.despues && !['failed', 'released'].includes(c.status)).length;
    ok(r13.ok && r13.propinaCents === 0 && /quedó guardada/.test(r13.aviso?.es ?? '') && /was saved/.test(r13.aviso?.en ?? '') && o13.stars === 4 && vivas13 === 0,
      `la propina que no pasa: la calificación queda (${o13.stars} estrellas) y se dice «${r13.aviso?.es ?? 'sin aviso'}»; nada cobrado`);
    const r13b = await M.calificarMandao(pide, m13b.numero, { estrellas: 1, propinaCents: 0, llave: randomUUID() });
    ok(!r13b.ok && /Ya calificaste/.test(r13b.msg.es), `y no se califica otra vez: «${msg(r13b)}»`);
  } catch (e) {
    ok(false, `la parte A se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
}

// ── B. Los guardianes ──
const MIG = archivoUltimaFn('tramo_atar_cotizacion'), M77 = 'packages/db/migrations/0277_mandao_cliente.sql', CT = archivoUltimaFn('cotizar_tramo'), LA = archivoUltimaFn('link_actuar');
const MC = 'apps/web/lib/mandao-cliente.ts', LE = 'apps/web/lib/reparto-envios.ts', TA = 'apps/web/lib/reparto-tarifas.ts', RD = 'apps/web/lib/repartidor-dinero.ts';
const PANT = 'apps/web/app/(app)/mandao/alreves-9w11s.tsx', LINK = 'apps/web/app/(publico)/envio/[token]/alreves-9w11s.tsx', LIBX = 'apps/web/lib/alreves-9w11s.ts';
const PROPINA = '  if (nota === false) return no("El detalle para el repartidor va hasta 200 letras.", "The note for the driver goes up to 200 characters.");\n  if (!Number.isInteger(p.totalVistoCents)';
// [guardián, forma, archivo, texto, cambio, debe caer]. Un archivo que no existe (texto '') se crea con el cambio y se quita al terminar.
const casos = [
  ['mandaoPrecioDelServidor', 'la base ata una cotización de la tarifa anterior', MIG, "  if q.rate_id is distinct from (reparto_tarifa_vigente(l.city_id)).id then raise exception 'tramo: la tarifa cambió'; end if;\n", '', true],
  ['mandaoPrecioDelServidor', 'la base ata una cotización vencida', MIG, "  if q.expires_at <= now() then raise exception 'tramo: la cotización venció'; end if;\n", '', true],
  ['mandaoPrecioDelServidor', 'el servidor acepta el total que manda la pantalla', MC, '    if (total !== p.totalVistoCents) return recotizar();\n', '', true],
  ['mandaoPrecioDelServidor', 'una cotización de una tarifa que ya no está', MC, '               and q.rate_id = (reparto_tarifa_vigente($3)).id\n', '', true],
  ['mandaoPrecioDelServidor', 'la cotización de otra persona', MC, "(q.created_by = $2::uuid and q.kind = 'mandao'", "(q.kind = 'mandao'", true],
  ['mandaoPrecioDelServidor', 'crear el Mandao sin atar lo que vio', MC, '    cotizaciones: r.laPone ? null : p.cotizaciones.map(String),', '    cotizaciones: null,', true],
  ['mandaoPrecioDelServidor', 'cancelar con un cargo que la persona no vio', MC, '  if (cargo !== cargoVistoCents) return cambio(cargo);\n', '', true],
  ['mandaoPrecioDelServidor', 'crearEnvio no ata las cotizaciones', LE, '      for (const [i, t] of tramos.entries()) await c.query(`select (tramo_atar_cotizacion($1::bigint, $2::bigint)).id`, [t, o.cotizaciones[i]]);\n', '', true],
  ['mandaoPrecioDelServidor', 'la pantalla calcula con las millas', PANT, '', 'import { cotizarMandao } from "@/lib/mandao-cliente";\nexport const precio = (millas: number) => millas * 150;\nexport const c = cotizarMandao;\n', true],
  ['mandaoPrecioDelServidor', 'otro archivo crea un Mandao', LIBX, '', 'import { crearEnvio } from "./reparto-envios";\nexport const pedir = (userId: string, a: never) => crearEnvio({ userId }, a);\n', true],
  ['mandaoPrecioDelServidor', 'control: la pantalla enseña lo que dice el servidor', PANT, '', 'import { cotizarMandao } from "@/lib/mandao-cliente";\nexport const c = cotizarMandao;\n', false],
  ['mandaoPrecioDelServidor', 'control: una validación más en pedirMandao', MC, PROPINA, PROPINA.replace('\n  if (!Number.isInteger(p.totalVistoCents)', '\n  if (p.que === "") return no("Escribe qué es.", "Write what it is.");\n  if (!Number.isInteger(p.totalVistoCents)'), false],
  ['mandaoLejosNoSePide', 'la base cotiza un viaje muy lejos', CT, "  if viaje > r.max_miles then raise exception 'reparto: muy lejos", "  if false then raise exception 'reparto: muy lejos", true],
  ['mandaoLejosNoSePide', 'el link guarda una dirección muy lejos', LE, '      if (!q.ok) return { ok: false as const, msg: q.msg };\n', '', true],
  ['mandaoLejosNoSePide', '«muy lejos» con otras palabras', TA, 'return no(`Muy lejos: ${mi ?? "?"} mi (hasta ${max ?? "?"} mi).`', 'return no(`Lejos: ${mi ?? "?"} mi (hasta ${max ?? "?"} mi).`', true],
  ['mandaoLejosNoSePide', 'pedir sin una cotización por tramo', MC, '    if (p.cotizaciones.length !== r.tramos.length) return recotizar();\n', '', true],
  ['mandaoLejosNoSePide', 'control: la vista del link', LE, '  if (!k?.id) return no("Este link ya no abre.", "This link no longer opens.");', '  if (!k?.id) return no("Este link ya no abre.", "This link does not open anymore.");', false],
  ['linkSinSesion', 'el link lee la sesión', LE, '  const accion = d.lugar && d.ventana ? "address_time"', '  const s = await sesionActual();\n  const accion = d.lugar && d.ventana ? "address_time"', true],
  ['linkSinSesion', 'verLink recibe un usuario', LE, 'export async function verLink(token: string, dispositivo: string)', 'export async function verLink(token: string, dispositivo: string, userId?: string)', true],
  ['linkSinSesion', 'link_actuar liga a la persona con una cuenta', LA, '  update shipment_links set acted_at = now(), action = p_action where id = k.id returning * into k;', '  update shipment_links set acted_at = now(), action = p_action where id = k.id returning * into k;\n  update shipment_parties set user_id = auth_uid() where id = k.party_id;', true],
  ['linkSinSesion', 'la pantalla del link lee la cuenta', LINK, '', 'import { yo } from "@/lib/cuenta";\nexport async function quien() { return yo(); }\n', true],
  ['linkSinSesion', 'control: la pantalla del link con su dispositivo', LINK, '', 'import { dispositivo } from "@/lib/cuenta";\nexport async function d() { return dispositivo(); }\n', false],
  ['cobroConSuOperacion', 'la base no pone la operación del tramo', M77, '  if new.operation_id is null then new.operation_id := op;', '  if false then new.operation_id := op;', true],
  ['cobroConSuOperacion', 'la cancelación sin su operación', RD, 'cliente: x.cliente, operacion: x.operacion ?? null });', 'cliente: x.cliente });', true],
  ['cobroConSuOperacion', 'control: otro mensaje', M77, "raise exception 'leg_charges: la operación es la del tramo';", "raise exception 'leg_charges: la operación es la de su tramo';", false],
  ['cancelacionNoSeCruza', 'la cancelación de un tramo que no existe, otra vez (9w-12)', archivoUltimaFn('leg_charges_cancelar_tramo'), "  if st is null or st not in ('accepted', 'at_pickup') then", "  if st is not null and st not in ('accepted', 'at_pickup') then", true],
  ['cancelacionNoSeCruza', 'el cobro de la cancelación nace sin el candado del tramo', archivoUltimaFn('leg_charges_cancelar_tramo'), '  select l.status into st from delivery_legs l where l.id = new.leg_id for update;', '  select l.status into st from delivery_legs l where l.id = new.leg_id;', true],
  ['cancelacionNoSeCruza', 'el tramo avanza con la cancelación ya cobrada', M77, "  if exists (select 1 from leg_charges c where c.leg_id = new.id and c.kind = 'cancel' and c.status in ('pending', 'held', 'captured', 'partially_refunded')) then", "  if exists (select 1 from leg_charges c where c.leg_id = new.id and c.kind = 'cancel' and c.status in ('captured', 'partially_refunded')) then", true],
  ['cancelacionNoSeCruza', 'cancelarMandao calla el estado de ahora', MC, '        return y && cargoCancelar(y.opEstado, y.tramos) === null ? yaNo(y.opEstado) : c;', '        return c;', true],
  ['cancelacionNoSeCruza', 'control: otro mensaje', M77, "    raise exception 'tramo: quien lo pidió lo está cancelando';", "    raise exception 'tramo: quien lo pidió ya lo está cancelando';", false],
  ['propinaTrasCalificar', 'la propina se cobra antes de tomar la calificación', MC, '    const n = (await db().query(`update mandao_orders set stars', '    await retenerTramo({ tramo: s.leg!, clase: "tip", quien: userId, pm: s.pm, llave: `x`, propinaCents: propina });\n    const n = (await db().query(`update mandao_orders set stars', true],
  ['propinaTrasCalificar', 'control: otra nota en la calificación', MC, '[s.op, c.estrellas, nota || null])).rowCount;', '[s.op, c.estrellas, nota ? nota : null])).rowCount;', false],
  ['propinaTrasCalificar', 'la propina que no pasa borra la respuesta de la calificación', MC, '  if (!r.ok) return sinPropina(r.msg);', '  if (!r.ok) return r;', true],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nB. Cada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const nuevo = a === '';
    if (nuevo && fs.existsSync(ruta)) { total++; console.log(`  ✗ ${forma}: ${f} ya existe (el caso lo crea)`); continue; }
    const orig = nuevo ? null : fs.readFileSync(ruta, 'utf8');
    if (!nuevo && !orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    const dir = path.dirname(ruta), dirNuevo = nuevo && !fs.existsSync(dir);
    if (dirNuevo) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(ruta, nuevo ? b : orig.replace(a, () => b));
    let r;
    try { r = correr(G); } finally {
      if (nuevo) { fs.unlinkSync(ruta); if (dirNuevo) { let d = dir; while (d !== path.join(R, 'apps/web/app') && fs.readdirSync(d).length === 0) { fs.rmdirSync(d); d = path.dirname(d); } } }
      else fs.writeFileSync(ruta, orig);
    }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}

(async () => {
  const t0 = Date.now();
  await base();
  guardianes();
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (bien !== total || !limpio) process.exit(1);
})();
