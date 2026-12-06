// 5 dic (9w-11s) · El servidor de la app de quien pide un Mandao (diseño R-002), de punta a punta, con los archivos REALES (apps/web/lib/mandao-cliente.ts,
// mandao-gente.ts, mandao-avisos.ts, reparto-envios.ts, reparto-tarifas.ts, repartidor-dinero.ts; pruebas/lib/mandao-prueba.cjs) en UNA transacción que se
// deshace al final (pruebas/lib/envios-prueba.cjs). Stripe, la ruta, el geocodificador y el proveedor de SMS son de mentira (mandao-prueba.cjs).
//   1. «Tu gente»: agregar (teléfono 570-555, dirección ubicada por el servidor), el mismo teléfono otra vez es la misma persona, sale «••NN» y nunca el
//      número, quitar (estado; una vez).
//   2. Pedir «Que me traigan algo» ahora con propina: el precio del servidor, la retención del tramo y de la propina, buscando repartidor; «Tus Mandaos» en curso.
//   3. Recorrerlo con un independiente (la captura al «Recogí» la simula la prueba: 9w-12), calificar con más propina: las dos propinas al repartidor,
//      la calificación una vez; «anteriores» por cursor.
//   4. Cancelar: gratis buscando; con el repartidor en camino, con el cargo de la tarifa (entero al repartidor) y solo si la persona lo vio.
//   5. Programado con «Repetir cada semana» y quitarlo; «que la ponga ella»: el SMS con su link (plantilla mandao_link), ella pone su dirección y el
//      servidor cotiza y retiene con la tarjeta del Mandao.
//   6. (9w-12c) La tarjeta guardada; el detalle para el repartidor (lo ve solo el suyo); el total con propina del servidor; la foto de lo que mandas atada
//      a su operación y la que ningún Mandao tomó, purgada; «cada semana» del barrido (fuera de sesión, una vez, el precio que sube, la tarjeta que ya
//      no está); la cancelación a medias (cobrada, sin cargo y la que el banco rechaza).
// Uso: DATABASE_URL=… node pruebas/e2e/mdo9w11s.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { v1, pide, otroUsuario, indep, uIndep, otroRep, uOtroRep, recorrer, asignar, P } = X;
    const K = await montarMandao(X);
    const { M, E, PAGOS, SMS, casa, contacto, base, pedir, legs, cobros, capturar } = K;
    const dir = await casa(pide);
    // 9w-12l1 (B-1) · Cada Mandao manda SU link por SMS (antes solo con «la pone la otra persona»): esta prueba pide varios Mandaos a las mismas personas
    // en el día y no prueba los topes de SMS (son de mdo9w12h2 y mdo9w12l1): se suben a su máximo de Configuración.
    await X.suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);

    console.log('\n1. Tu gente');
    const rosa = await contacto(pide, 'Rosa Gómez');
    const tel = X.telOtra(9001);
    const a1 = await M.agregarContacto(pide, { nombre: 'Tía Carmen', comoLeDices: 'Tía', telefono: tel, ciudad: 'hzl', lugar: { calle: '300 S Church St', zip: '18201' } });
    const a2 = await M.agregarContacto(pide, { nombre: 'Carmen otra vez', telefono: tel, ciudad: 'hzl' });
    ok(a1.ok && a2.ok && a2.yaEstaba && a2.id === a1.id, 'el mismo teléfono otra vez es la misma persona (no se duplica)');
    const g = await M.tuGente(pide);
    const carmen = g.find((c) => c.id === a1.id);
    ok(g.length === 2 && carmen?.tel === `••${tel.slice(-2)}` && carmen.comoLeDices === 'Tía' && carmen.iniciales === 'TC' && carmen.direccion?.calle === '300 S Church St', `la lista: «••${tel.slice(-2)}», «Tía», TC y su dirección`);
    ok(!/555/.test(JSON.stringify(g)), 'ningún teléfono sale de «tu gente» (solo los dos últimos)');
    ok((await M.tuGente(otroUsuario)).length === 0, 'la lista es privada de quien la guardó');
    const sinDir = await M.agregarContacto(pide, { nombre: 'Nadie Aquí', telefono: X.telOtra(9002), ciudad: 'hzl', lugar: { calle: '1 Calle Que No Existe', zip: '18201' } });
    ok(!sinDir.ok && /No encontramos esa dirección/.test(sinDir.msg.es), 'una dirección que el servidor no ubica no se guarda');
    ok((await M.quitarContacto(pide, a1.id)).ok, 'quitar');
    ok(!(await M.quitarContacto(pide, a1.id)).ok && (await M.tuGente(pide)).length === 1, 'quitar otra vez no hace nada y ya no sale en la lista');
    ok((await v1(`select status from mandao_contacts where id = $1::bigint`, [a1.id])).status === 'removed', 'la fila sigue (estado «removed»: nada se borra)');

    console.log('\n2. Pedir «Que me traigan algo» ahora, con $3 de propina');
    const b1 = base(pide, rosa, dir, { propinaCents: 300 });
    const { cot, r: m1 } = await pedir(pide, b1);
    ok(cot.ok && cot.cot.tramos.length === 1 && cot.cot.tramos[0].precioCents > 0 && cot.cot.maxMillas === 8, `la cotización del servidor: ${cot.ok ? `$${cot.cot.totalCents / 100}, ${cot.cot.tramos[0].millas} mi, hasta ${cot.cot.maxMillas} mi` : cot.msg.es}`);
    ok(m1.ok && m1.estado === 'buscando' && m1.totalCents === cot.cot.totalCents + 300, `pedido y pagado: ${m1.ok ? `${m1.numero}, ${m1.estado}, $${m1.totalCents / 100}` : m1.msg.es}`);
    const c1 = await cobros(m1.numero);
    ok(c1.length === 2 && c1.every((c) => c.status === 'held') && c1.find((c) => c.kind === 'tip')?.monto === 300, 'retenidos el tramo y la propina (en la tarjeta del Mandao)');
    const [l1] = await legs(m1.numero);
    ok(['searching', 'offered'].includes(l1.status) && l1.q, `el tramo tiene su cotización atada y busca repartidor (${l1.status})`);
    ok((await v1(`select m.seen_cents, m.tip_cents from mandao_orders m join operations o on o.id = m.operation_id where o.number = $1`, [m1.numero])).seen_cents === m1.totalCents, 'mandao_orders guarda el total que la persona vio');
    const otra = await M.pedirMandao(pide, { ...b1, cotizaciones: cot.cot.tramos.map((t) => t.cotizacion), totalVistoCents: m1.totalCents });
    ok(otra.ok && otra.numero === m1.numero && PAGOS.filter((p) => p.que === 'retener').length === 2, 'el mismo toque otra vez (misma clave): el mismo Mandao, sin cobrar dos veces');
    const tm = await M.tusMandaos(pide);
    ok(tm.enCurso.some((f) => f.numero === m1.numero && f.estado === 'buscando' && f.persona.primero === 'Rosa' && f.totalCents === m1.totalCents), '«Tus Mandaos»: en curso, a Rosa, con lo pagado');
    const s1 = await M.seguimientoMandao(pide, m1.numero);
    ok(s1?.estado === 'buscando' && s1.pagado.propinaCents === 300 && !/555/.test(JSON.stringify(s1)), 'el seguimiento: buscando, con su propina y sin teléfonos');

    console.log('\n3. Entregado por un independiente; calificar con $5 más de propina');
    ok((await K.MB.capturarAlRecoger(l1.id)) === 0, 'sin «Recogí» todavía no se cobra nada (capturarAlRecoger)');
    const pasos = await recorrer(l1.id, indep, uIndep);
    ok(pasos.at(-1) === 'delivered', `recorrido: ${pasos.join(' → ')}`);
    await capturar(l1.id, uIndep);
    const cap = (await cobros(m1.numero)).find((c) => c.kind === 'leg');
    ok(cap?.status === 'captured' && cap.drv === uIndep && (await K.MB.capturarAlRecoger(l1.id)) === 0, 'al «Recogí»: el tramo cobrado al repartidor que lo llevó, una vez (9w-12c)');
    ok(PAGOS.filter((p) => p.que === 'retener' && p.meta?.leg === l1.id).every((p) => p.guardar && !p.fuera), 'al pedir, la retención deja la tarjeta lista para después (guardar, con la persona)');
    ok((await M.calificarMandao(pide, m1.numero, { estrellas: 5, nota: 'Muy amable', propinaCents: 500, llave: X.randomUUID() })).ok, 'calificar 5 estrellas con nota y $5');
    const c2 = await cobros(m1.numero);
    const tips = c2.filter((c) => c.kind === 'tip');
    ok(tips.length === 2 && tips.every((c) => c.status === 'captured' && c.drv === uIndep) && tips.some((c) => c.despues && c.monto === 500), 'las dos propinas (la de al pedir y la de después) cobradas, 100 % al repartidor que lo llevó');
    const cal = await v1(`select stars, note, rated_driver::text as drv from mandao_orders m join operations o on o.id = m.operation_id where o.number = $1`, [m1.numero]);
    ok(cal.stars === 5 && cal.note === 'Muy amable' && cal.drv === uIndep, 'la calificación queda con su repartidor');
    const libro = await v1(`select count(*)::int as n from driver_ledger where user_id = $1::uuid`, [uIndep]);
    ok(libro.n >= 3, `en el libro del repartidor: ${libro.n} asientos (viaje y dos propinas)`);
    ok(!(await M.calificarMandao(pide, m1.numero, { estrellas: 1, propinaCents: 0, llave: X.randomUUID() })).ok, 'calificar otra vez, no');
    const ant = await M.mandaosAnteriores(pide, null);
    ok(ant.filas.some((f) => f.numero === m1.numero && f.estado === 'entregado'), '«anteriores»: entregado');

    console.log('\n4. Cancelar');
    const { r: m2 } = await pedir(pide, base(pide, rosa, dir));
    const x2 = m2.ok ? await M.cancelarMandao(pide, m2.numero, 0, X.randomUUID()) : m2;
    ok(x2.ok && x2.cargoCents === 0, 'buscando repartidor: cancelar es gratis');
    ok((await legs(m2.numero)).every((l) => l.status === 'cancelled') && (await cobros(m2.numero)).every((c) => c.status === 'released'), 'el tramo cancelado y lo retenido soltado');
    const { r: m3 } = await pedir(pide, base(pide, rosa, dir));
    const [l3] = await legs(m3.numero);
    const as3 = await asignar(l3.id, otroRep);
    ok(as3.ok, 'un repartidor aceptó (va en camino)');
    // 9w-12i2 (B5) · Los primeros minutos tras aceptar cancelar es gratis (mdo9w12i2 lo prueba): pasados, con el repartidor en la recogida, cuesta.
    await X.atrasar(`update delivery_legs set accepted_at = now() - interval '5 minutes' where id = $1::bigint`, [l3.id]);
    await X.punto(uOtroRep, P.norte);
    const gratis = await M.cancelarMandao(pide, m3.numero, 0, X.randomUUID());
    ok(!gratis.ok && gratis.cargoCents === 300 && /\$3,/.test(gratis.msg.es), `con el repartidor en camino no es gratis: «${gratis.ok ? '' : gratis.msg.es}»`);
    const x3 = await M.cancelarMandao(pide, m3.numero, 300, X.randomUUID());
    ok(x3.ok && x3.cargoCents === 300, 'cancelar viendo el cargo de $3');
    const c3 = await cobros(m3.numero);
    ok(c3.some((c) => c.kind === 'cancel' && c.status === 'captured' && c.monto === 300 && c.drv === uOtroRep) && c3.find((c) => c.kind === 'leg').status === 'released', 'el cargo de cancelar, cobrado y entero al repartidor; el viaje, soltado');
    ok((await M.seguimientoMandao(pide, m3.numero))?.pagado.cancelacionCents === 300, 'el seguimiento dice lo que se cobró por cancelar');

    console.log('\n5. Programado y cada semana; la dirección la pone ella');
    const manana = (await v1(`select ((current_date + 2) + time '10:00') at time zone ci.timezone as d from cities ci where ci.id = 'hzl'`)).d;
    const ventana = { desde: new Date(manana).toISOString(), hasta: new Date(new Date(manana).getTime() + 3600_000).toISOString() };
    const { r: m4 } = await pedir(pide, base(pide, rosa, dir, { cuando: 'later', ventana, repetir: true }));
    ok(m4.ok && m4.estado === 'programado' && m4.cadaSemana, `programado y «cada semana»: ${m4.ok ? m4.cadaSemana : m4.msg.es}`);
    const cs = (await M.tusMandaos(pide)).cadaSemana;
    ok(cs.some((c) => c.id === m4.cadaSemana && c.estado === 'active'), '«Tus Mandaos»: cada semana');
    ok((await M.quitarCadaSemana(pide, m4.cadaSemana)).ok && !(await M.tusMandaos(pide)).cadaSemana.some((c) => c.id === m4.cadaSemana), 'quitar «cada semana»');
    const nora = await contacto(pide, 'Nora Ruiz', null);
    const sms5 = SMS.length;   // 9w-12l1 · los Mandaos de arriba ya mandaron su link (cada Mandao manda el suyo)
    const { cot: c5, r: m5 } = await pedir(pide, base(pide, nora, dir, { direccion: 'laPone' }));
    ok(c5.ok && c5.cot.sinPrecio && m5.ok && m5.estado === 'esperando' && m5.totalCents === 0, 'sin dirección todavía: sin precio, esperando a Nora');
    ok(SMS.length === sms5 + 1 && SMS[sms5].tpl === 'mandao_link' && /^\+1570555\d{4}$/.test(SMS[sms5].tel) && /Míralo aquí: https?:\/\/[^ ]+\/envio\/[A-Za-z0-9_-]{22}/.test(SMS[sms5].texto), 'salió su SMS con el link (plantilla mandao_link, al teléfono de Nora)');
    ok((await cobros(m5.numero)).length === 0, 'nada retenido hasta que ponga su dirección');
    const tok = K.tokenDelSms(), dev = 'dispositivo-de-nora-9w11s';
    const v5 = await K.E.verLink(tok, dev);
    ok(v5.ok && v5.envio.puedoActuar, 'Nora abre su link (sin cuenta)');
    const ac = await K.E.actuarLink(tok, dev, { lugar: X.lugar(P.oeste, '45 W Broad St') });
    ok(ac.ok, `Nora pone su dirección: ${ac.ok ? 'guardada' : ac.msg.es}`);
    const [l5] = await legs(m5.numero);
    const c5b = await cobros(m5.numero);
    ok(l5.q && ['searching', 'offered'].includes(l5.status) && c5b.length === 1 && c5b[0].status === 'held', `con precio, retenido con la tarjeta del Mandao y buscando (${l5.status})`);
    ok((await v1(`select user_id from shipment_parties where operation_id = $1::bigint and role = 'counterpart'`, [await K.op(m5.numero)])).user_id === null, 'el link no ligó a Nora con ninguna cuenta');
    // 9w-12c · La acción única del link no se gasta a medias: con la dirección Y la hora por poner, solo una no la gasta.
    const lia = await contacto(pide, 'Lía Torres', null);
    const { r: m11 } = await pedir(pide, base(pide, lia, dir, { direccion: 'laPone', cuando: 'counterpart' }));
    const tok11 = K.tokenDelSms(), dev11 = 'dispositivo-de-lia-9w12c-xx';
    ok(m11.ok && (await K.E.verLink(tok11, dev11)).ok, `Lía abre su link (dirección y hora por poner): ${m11.ok ? m11.numero : m11.msg.es}`);
    const soloDir = await K.E.actuarLink(tok11, dev11, { lugar: X.lugar(P.oeste, '45 W Broad St') });
    const sinGastar = await v1(`select acted_at is null as libre from shipment_links where operation_id = $1::bigint and role = 'counterpart' and revoked_at is null`, [await K.op(m11.numero)]);
    ok(!soloDir.ok && /hora/.test(soloDir.msg.es) && sinGastar?.libre, `solo la dirección no la gasta: «${soloDir.ok ? '' : soloDir.msg.es}»`);
    const am = await v1(`select ((current_date + 1) + time '15:00') at time zone ci.timezone as d from cities ci where ci.id = 'hzl'`);
    const las2 = await K.E.actuarLink(tok11, dev11, { lugar: X.lugar(P.oeste, '45 W Broad St'), ventana: { desde: new Date(am.d).toISOString(), hasta: new Date(new Date(am.d).getTime() + 3600_000).toISOString() } });
    ok(las2.ok, `con la dirección y la hora, sí (una vez): ${las2.ok ? 'guardadas' : las2.msg.es}`);

    console.log('\n6. 9w-12c: tarjeta guardada, detalle, foto, cada semana y la cancelación a medias');
    const { AVISOS, BORRADAS, MB, H, pmDe } = K;
    const ultimoAviso = (tpl) => AVISOS.filter((a) => a[1] === tpl).at(-1);
    const sinT = await M.pedirMandao(pide, { ...base(pide, rosa, dir), pm: 'pm_sim_visa_4242_nuncaguardada', cotizaciones: cot.cot.tramos.map((t) => t.cotizacion), totalVistoCents: 1 });
    const ajenaT = await M.pedirMandao(pide, { ...base(pide, rosa, dir), pm: pmDe(otroUsuario, 'pm_sim_visa_4242'), cotizaciones: cot.cot.tramos.map((t) => t.cotizacion), totalVistoCents: 1 });
    ok(!sinT.ok && !ajenaT.ok && /tarjetas guardadas/.test(sinT.msg.es) && /tarjetas guardadas/.test(ajenaT.msg.es), 'solo con una tarjeta guardada de la persona (ni una sin guardar ni la de otra)');
    const larga = (await pedir(pide, base(pide, rosa, dir, { nota: 'x'.repeat(201) }))).r;
    ok(!larga.ok && /200 letras/.test(larga.msg.es), 'el detalle para el repartidor va hasta 200 letras');
    const NOTA = 'Toca el timbre dos veces';
    const { cot: c6, r: m6 } = await pedir(pide, base(pide, rosa, dir, { nota: `  ${NOTA}\n`, propinaCents: 200 }));
    ok(c6.ok && c6.cot.totalConPropinaCents === c6.cot.totalCents + 200 && m6.ok && m6.totalCents === c6.cot.totalConPropinaCents, `el total con propina lo da el servidor: $${c6.ok ? c6.cot.totalConPropinaCents / 100 : '?'}`);
    const o6 = await v1(`select m.driver_note from mandao_orders m join operations o on o.id = m.operation_id where o.number = $1`, [m6.numero]);
    ok(o6?.driver_note === NOTA && (await M.seguimientoMandao(pide, m6.numero))?.nota === NOTA, 'el detalle queda limpio en el Mandao y en su seguimiento');
    const [l6] = await legs(m6.numero);
    ok((await asignar(l6.id, otroRep)).ok, 'un repartidor aceptó el Mandao con detalle');
    const t6 = await E.tramoDelRepartidor(uOtroRep, l6.id), t6otro = await E.tramoDelRepartidor(uIndep, l6.id);
    ok(t6?.nota === NOTA && !t6otro?.nota, 'el detalle lo ve el repartidor del tramo (y nadie más)');
    // 9w-12i2 (B5) · Recién aceptado, cancelar es gratis los primeros minutos: con el cargo que dice el servidor ahora.
    const cargo6 = (await M.seguimientoMandao(pide, m6.numero)).cancelar.cargoCents;
    ok(cargo6 === 0 && (await M.cancelarMandao(pide, m6.numero, cargo6, X.randomUUID())).ok && !(await E.tramoDelRepartidor(uOtroRep, l6.id))?.nota, 'cancelado (gratis: recién aceptado), el repartidor ya no ve el detalle');

    // La foto de lo que mandas: atada a su operación al pedir; la que ningún Mandao tomó sale del almacén a las 24 horas.
    const f1 = await X.foto(pide, { op: 'mandao' }), f2 = await X.foto(pide, { op: 'mandao', antes: '25 hours' }), f3 = await X.foto(pide, { op: 'mandao', antes: '2 hours' });
    const { r: m10 } = await pedir(pide, base(pide, rosa, dir, { tipo: 'send', fotoId: f1, que: 'Un regalo', categoria: 'regalo', tamano: 'bag' }));
    ok(m10.ok && (await v1(`select owner_id from media where id = $1::uuid`, [f1])).owner_id === await K.op(m10.numero), `la foto de lo que mandas queda de su operación (${m10.ok ? m10.numero : m10.msg.es})`);
    H.medios = true; const nP = await MB.purgarFotosSinMandao(); H.medios = false;
    const p2 = await v1(`select url, purged_at is not null as fuera, status, removed_reason from media where id = $1::uuid`, [f2]);
    const p13 = await v1(`select count(*)::int as n from media where id = any($1::uuid[]) and purged_at is null`, [[f1, f3]]);
    ok(nP >= 1 && p2.fuera && p2.status === 'removed' && p2.removed_reason === 'sin_mandao' && BORRADAS.includes(p2.url) && p13.n === 2, 'la foto que ningún Mandao tomó, purgada a las 24 horas (la del Mandao y la reciente, no)');

    // «Cada semana»: el barrido pide el de la semana, fuera de sesión, una vez.
    const v7 = await v1(`select ((current_date + 2) + time '15:00') at time zone ci.timezone as d from cities ci where ci.id = 'hzl'`);
    const ven7 = { desde: new Date(v7.d).toISOString(), hasta: new Date(new Date(v7.d).getTime() + 3600_000).toISOString() };
    const { r: mw } = await pedir(pide, base(pide, rosa, dir, { cuando: 'later', ventana: ven7, repetir: true, propinaCents: 200, nota: NOTA, pm: 'pm_sim_visa_5555' }));
    const rec = mw.ok ? mw.cadaSemana : null;
    ok(!!rec, `un «cada semana» con propina y detalle: ${mw.ok ? rec : mw.msg.es}`);
    const toca = () => X.atrasar(`update mandao_recurrences r set next_on = ((now() + interval '3 hours') at time zone ci.timezone)::date,
        window_start = date_trunc('minute', (now() + interval '3 hours') at time zone ci.timezone)::time, window_end = date_trunc('minute', (now() + interval '4 hours') at time zone ci.timezone)::time,
        weekday = extract(dow from (now() + interval '3 hours') at time zone ci.timezone)::smallint from cities ci where ci.id = r.city_id and r.id = $1::bigint`, [rec]);
    const proxima = async () => (await v1(`select next_on::text as d, status from mandao_recurrences where id = $1::bigint`, [rec]));
    await toca();
    const antes = await proxima();
    const nR = PAGOS.length;
    const sw = await M.pedirCadaSemana(rec);
    const ow = await v1(`select o.number, o.status, m.tip_cents, m.driver_note, m.pm from shipments s join operations o on o.id = s.operation_id join mandao_orders m on m.operation_id = s.operation_id where s.recurrence_id = $1::bigint`, [rec]);
    const despues = await proxima();
    ok(sw === 'pedido' && ow?.status === 'confirmed' && ow.tip_cents === 200 && ow.driver_note === NOTA && ow.pm === pmDe(pide, 'pm_sim_visa_5555'), `la semana sale: «${sw}», ${ow?.number ?? '-'} con la propina, el detalle y la tarjeta`);
    const cw = ow ? await cobros(ow.number) : [];
    const rw = PAGOS.slice(nR).filter((p) => p.que === 'retener');
    ok(cw.length === 2 && cw.every((c) => c.status === 'held') && rw.length === 2 && rw.every((p) => p.fuera && !p.guardar), 'retenido fuera de sesión (la persona no está), tramo y propina');
    ok((new Date(despues.d) - new Date(antes.d)) / 86_400_000 === 7 && (await M.pedirCadaSemana(rec)) === 'nada', `la próxima pasa a ${despues.d} (una semana) y otra vuelta del barrido no pide otro`);
    ok((await v1(`select count(*)::int as n from shipments where recurrence_id = $1::bigint`, [rec])).n === 1, 'un solo Mandao para esa semana');
    // El precio de hoy sube: esa semana no sale, se avisa y el «cada semana» sigue.
    // (la persona de esa plantilla ahora queda más lejos: el precio de hoy pasa del que pagó)
    await X.atrasar(`update shipment_parties p set geo = st_setsrid(st_makepoint(st_x(p.geo::geometry), st_y(p.geo::geometry) + 0.04), 4326)::geography
      from mandao_recurrences r where r.id = $1::bigint and p.operation_id = r.source_operation_id and p.role = 'counterpart'`, [rec]);
    await toca();
    const sp = await M.pedirCadaSemana(rec), ap = ultimoAviso('mandao_semana_no');
    ok(sp === 'saltado' && (await proxima()).status === 'active' && /precio de hoy/.test(ap?.[2]?.motivo?.es ?? '') && /today's price/.test(ap?.[2]?.motivo?.en ?? ''), `con el precio más alto que lo pagado no sale y se avisa: «${ap?.[2]?.motivo?.es ?? '-'}»`);
    ok((await v1(`select count(*)::int as n from shipments where recurrence_id = $1::bigint`, [rec])).n === 1, 'sin Mandao ni cobro esa semana');
    // La tarjeta ya no está guardada: el «cada semana» termina y se dice por qué.
    await X.suelta(`update payment_methods set status = 'removed' where stripe_pm_id = $1`, [pmDe(pide, 'pm_sim_visa_5555')]);
    await toca();
    const st = await M.pedirCadaSemana(rec), at = ultimoAviso('mandao_semana_no');
    ok(st === 'terminado' && (await proxima()).status === 'ended' && /tarjeta/.test(at?.[2]?.motivo?.es ?? ''), `sin la tarjeta guardada termina: «${at?.[2]?.motivo?.es ?? '-'}»`);

    // La cuenta suspendida no pide esa semana; la borrada termina su «cada semana» sin avisar.
    const { r: mw2 } = await pedir(pide, base(pide, rosa, dir, { cuando: 'later', ventana: ven7, repetir: true }));
    const rec2 = mw2.ok ? mw2.cadaSemana : null;
    const toca2 = () => X.atrasar(`update mandao_recurrences r set next_on = ((now() + interval '3 hours') at time zone ci.timezone)::date,
        window_start = date_trunc('minute', (now() + interval '3 hours') at time zone ci.timezone)::time, window_end = date_trunc('minute', (now() + interval '4 hours') at time zone ci.timezone)::time,
        weekday = extract(dow from (now() + interval '3 hours') at time zone ci.timezone)::smallint from cities ci where ci.id = r.city_id and r.id = $1::bigint`, [rec2]);
    await toca2();
    await X.atrasar(`update users set status = 'suspended', status_until = now() + interval '3 days' where id = $1::uuid`, [pide]);
    const ss = await M.pedirCadaSemana(rec2);
    ok(ss === 'saltado' && /suspendida/.test(ultimoAviso('mandao_semana_no')?.[2]?.motivo?.es ?? ''), `con la cuenta suspendida esa semana no sale («${ss}»)`);
    await toca2();
    const nAv = AVISOS.length;
    await X.atrasar(`update users set status = 'deleted_pending', status_until = null where id = $1::uuid`, [pide]);
    const sd = await M.pedirCadaSemana(rec2);
    await X.atrasar(`update users set status = 'active', status_until = null where id = $1::uuid`, [pide]);
    ok(sd === 'terminado' && (await v1(`select status from mandao_recurrences where id = $1::bigint`, [rec2])).status === 'ended' && AVISOS.length === nAv
      && (await v1(`select count(*)::int as n from shipments where recurrence_id = $1::bigint`, [rec2])).n === 0, `con la cuenta borrada el «cada semana» termina, sin pedir ni avisar («${sd}»)`);

    // La cancelación a medias: el banco no contestó al cobrar la cancelación.
    const sinRespuesta = async (o) => (o.meta?.kind === 'cancel' ? { ok: false, codigo: 'sin_respuesta', mensaje: { es: 'Stripe no contestó.', en: 'Stripe did not answer.' } } : null);
    let nMedias = 0;
    const aMedias = async () => {
      // 9w-12l1 · Cada Mandao manda su link por SMS: cada uno a otra persona (al mismo número, el tope de Configuración es de 10 links al día).
      const { r } = await pedir(pide, base(pide, await contacto(pide, `Rosa Medias ${++nMedias}`), dir));
      const [l] = await legs(r.numero);
      const as = await asignar(l.id, otroRep);
      if (!as.ok) throw new Error(`asignar: ${as.msg?.es}`);
      // 9w-12i2 (B5) · Pasados los minutos gratis tras aceptar (el repartidor ya está en la recogida): cancelar cuesta.
      await X.atrasar(`update delivery_legs set accepted_at = now() - interval '5 minutes' where id = $1::bigint`, [l.id]);
      H.alRetener = sinRespuesta;
      const x = await M.cancelarMandao(pide, r.numero, 300, X.randomUUID());
      H.alRetener = null;
      const k = (await cobros(r.numero)).find((c) => c.kind === 'cancel');
      return { numero: r.numero, l, x, k };
    };
    const A = await aMedias();
    ok(!A.x.ok && A.k?.status === 'pending', `sin respuesta del banco la cancelación queda a medias (${A.k?.status ?? JSON.stringify(A.x)})`);
    await MB.barrerMandao();
    ok((await cobros(A.numero)).find((c) => c.kind === 'cancel')?.status === 'pending', 'el barrido no la toca antes de 2 minutos');
    await X.atrasar(`update leg_charges set updated_at = updated_at - interval '3 minutes' where id = $1::bigint`, [A.k.id]);
    await MB.barrerMandao();
    const cA = await cobros(A.numero), aA = ultimoAviso('mandao_cancelado');
    ok(cA.find((c) => c.kind === 'cancel')?.status === 'captured' && cA.find((c) => c.kind === 'leg')?.status === 'released' && (await legs(A.numero)).every((l) => l.status === 'cancelled'),
      'el barrido la termina con la misma llave: el cargo cobrado al repartidor en camino y el Mandao cancelado');
    ok(aA?.[2]?.numero === A.numero && /Se cobró \$3/.test(aA[2].cargo.es) && aA[3]?.href === `/mandao?n=${A.numero}`, `y se avisa: «${aA?.[2]?.cargo?.es ?? '-'}»`);
    // Pasaron 15 minutos sin que el banco conteste: ya no toca cargo; se cancela sin cobrar.
    const B = await aMedias();
    await X.atrasar(`update leg_charges set created_at = created_at - interval '20 minutes', updated_at = updated_at - interval '20 minutes' where id = $1::bigint`, [B.k.id]);
    const fB = await M.terminarCancelacion(B.k.id), cB = await cobros(B.numero);
    ok(fB === 'gratis' && cB.every((c) => c.status === 'released') && (await legs(B.numero)).every((l) => l.status === 'cancelled') && /No se te cobró/.test(ultimoAviso('mandao_cancelado')?.[2]?.cargo?.es ?? ''),
      `a los 15 minutos termina sin cargo y suelta todo («${fB}»)`);
    // El banco rechaza la cancelación al reintentarla: el Mandao sigue, se avisa y la persona puede cancelar otra vez (otra llave).
    const C9 = await aMedias();
    H.alRetener = async (o) => (o.meta?.kind === 'cancel' ? { ok: false, codigo: 'card_declined', mensaje: { es: 'Tu banco rechazó la tarjeta.', en: 'Your bank declined the card.' } } : null);
    const fC = await M.terminarCancelacion(C9.k.id);
    H.alRetener = null;
    ok(fC === 'sigue' && (await legs(C9.numero)).every((l) => l.status === 'accepted') && ultimoAviso('mandao_cancelacion_no')?.[2]?.numero === C9.numero, `con el rechazo el Mandao sigue y se le dice («${fC}»)`);
    const x9 = await M.cancelarMandao(pide, C9.numero, 300, X.randomUUID());
    ok(x9.ok && (await cobros(C9.numero)).some((c) => c.kind === 'cancel' && c.status === 'captured'), 'cancelar otra vez cobra con su llave nueva');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${fallas ? '✗' : '✓'} mdo9w11s: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
