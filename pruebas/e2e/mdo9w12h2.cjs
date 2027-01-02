// 5 dic (9w-12h2) · El Mandao y su link: seguridad y estados, de punta a punta, con los archivos REALES (apps/web/lib/mandao-cliente.ts, mandao-gente.ts,
// mandao-avisos.ts, reparto-envios.ts, llamada-puente.ts, topes.ts, mandao-vista.ts; pruebas/lib/mandao-prueba.cjs) en UNA transacción que se deshace al
// final (pruebas/lib/envios-prueba.cjs). Stripe, la ruta, el geocodificador y el proveedor de SMS son de mentira (mandao-prueba.cjs).
//   1. (M1) El SMS del link: solo a EE. UU. (tu gente y un contacto viejo de fuera), el nombre de quien manda sin texto libre, el tope por número al día y
//      a la semana y por persona al día (la app antes de crear o reenviar; la base al nacer el link).
//   2. (M2) La dirección del link pasa por el ubicador: un pin lejos de la calle no se guarda (y el link no se gasta); cerca, se guarda el punto ubicado.
//   3. (M3) La hora del link no pasa de 6 días desde que se pidió (la app, el link que lo enseña y la base).
//   4. (M4) «La pone la otra persona»: el tope a la vista («como máximo»), guardado y sin editar; una dirección que lo pasa no se guarda; si el precio lo
//      pasa después, no se retiene nada (se cancela sin cargo y se le dice).
//   5. (M6) Sin la hora, el link no cotiza nada; el tope por minuto de cotizar.
//   6. Cada estado con su nombre: «Va de vuelta», «Devuelto», «Nadie lo tomó» (y si lo retenido ya se soltó).
// Uso: DATABASE_URL=… node pruebas/e2e/mdo9w12h2.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();
const msg = (r) => (r && !r.ok ? r.msg.es : 'ok');

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { v1, suelta, falla, atrasar, pide, otroUsuario, P } = X;
    const K = await montarMandao(X);
    const { M, E, AV, H, SMS, AVISOS, casa, contacto, base, pedir, legs, cobros, op } = K;
    const dir = await casa(pide);
    const cfg = (k, v) => suelta(`insert into platform_config (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value`, [k, JSON.stringify(v)]);
    const nacio = async (clave) => (await v1(`select count(*)::int as n from operations where client_key = $1::uuid`, [clave])).n;
    const links = async (numero) => (await v1(`select count(*)::int as n from shipment_links k join operations o on o.id = k.operation_id where o.number = $1 and k.role = 'counterpart'`, [numero])).n;
    const libre = async (numero) => (await v1(`select acted_at is null as l from shipment_links k join operations o on o.id = k.operation_id where o.number = $1 and k.role = 'counterpart' and k.revoked_at is null`, [numero]))?.l;
    const cotizaciones = async () => (await v1(`select count(*)::int as n from delivery_quotes`)).n;
    let nDev = 0;
    const abrirLink = async (tok = K.tokenDelSms()) => { const dev = `dispositivo-9w12h2-${String(++nDev).padStart(4, '0')}`; const v = await E.verLink(tok, dev); return { tok, dev, v }; };

    console.log('\n1. (M1) El SMS del link: solo EE. UU., con tope y sin texto libre');
    const pr = await M.agregarContacto(pide, { nombre: 'Primo Boricua', telefono: '(787) 555-1234', ciudad: 'hzl' });
    const rd = await M.agregarContacto(pide, { nombre: 'Tío Quisqueya', telefono: '809-555-1234', ciudad: 'hzl' });
    const ca = await M.agregarContacto(pide, { nombre: 'Amigo Toronto', telefono: '416 555 1234', ciudad: 'hzl' });
    ok(!pr.ok && !rd.ok && !ca.ok && /EE\. UU\./.test(msg(pr)), `«tu gente» no acepta Puerto Rico, República Dominicana ni Canadá: «${msg(pr)}»`);
    const us = await M.agregarContacto(pide, { nombre: 'Prima Allentown', telefono: '(610) 555-0199', ciudad: 'hzl' });
    ok(us.ok, 'control: un teléfono de Pensilvania, sí');
    // Un contacto de antes (fuera de EE. UU., guardado antes de 9w-12h2): el Mandao que manda link no se pide y no sale SMS.
    const viejo = (await v1(`insert into mandao_contacts (user_id, city_id, name, phone_enc, phone_hash, phone_last2) values ($1::uuid, 'hzl', 'Contacto Viejo', $2, $3, '34') returning id::text`,
      [pide, X.CIF.cifrar('+17875551234'), X.CIF.huella('+17875551234')])).id;
    const bV = base(pide, viejo, dir, { direccion: 'laPone' }), sms0 = SMS.length;
    const { r: rV } = await pedir(pide, bV);
    ok(!rV.ok && /EE\. UU\./.test(msg(rV)) && await nacio(bV.clave) === 0 && SMS.length === sms0, `un contacto viejo de fuera: no se crea, no se cobra y no sale SMS («${msg(rV)}»)`);
    // El nombre de quien manda: solo su primer nombre, de letras.
    ok(AV.nombreParaSms('Banco Chase. Verifica tu cuenta en http://x.co') === 'Banco' && AV.nombreParaSms('  maría josé ') === 'María' && AV.nombreParaSms('5705551234') === 'Alguien'
      && AV.nombreParaSms('ANAAAAAAAAAAAAAAAAAAAAAAA').length === 15, 'el nombre del SMS: primer nombre, solo letras, hasta 15 (sin frases, números ni enlaces)');
    await suelta(`update users set first_name = $2 where id = $1::uuid`, [pide, 'Chase Bank: 5705550000 x.co']);
    const ana = await contacto(pide, 'Ana Tope', null);
    const { r: a1 } = await pedir(pide, base(pide, ana, dir, { direccion: 'laPone' }));
    const t1 = SMS.at(-1)?.texto ?? '';
    ok(a1.ok && /^Chase te manda un Mandao por To'Latino\. Míralo aquí: https?:\/\/\S+\/envio\/[A-Za-z0-9_-]{22}/.test(t1) && !/Bank|5705550000|x\.co/.test(t1), `el SMS lleva solo «Chase»: «${t1.split('\n')[0].slice(0, 70)}…»`);
    // El tope por número al día (3 de fábrica): pedir (1) + reenviar (2, 3); el cuarto no sale.
    const re2 = await M.mandarLink(pide, a1.numero), re3 = await M.mandarLink(pide, a1.numero), sms3 = SMS.length;
    const re4 = await M.mandarLink(pide, a1.numero);
    ok(re2.ok && re3.ok && !re4.ok && /hoy/.test(msg(re4)) && SMS.length === sms3 && await links(a1.numero) === 3, `el cuarto link del día al mismo número no sale: «${msg(re4)}»`);
    const bA = base(pide, ana, dir, { direccion: 'laPone' });
    const { r: a2 } = await pedir(pide, bA);
    ok(!a2.ok && /hoy/.test(msg(a2)) && await nacio(bA.clave) === 0, `ni un Mandao nuevo a ese número (no se crea ni se cobra): «${msg(a2)}»`);
    const sql4 = await falla(`insert into shipment_links (operation_id, city_id, role, party_id, token_hash, created_by, expires_at)
      select s.operation_id, s.city_id, 'counterpart', p.id, repeat('a', 64), s.requested_by, now() + interval '7 days' from shipments s join shipment_parties p on p.operation_id = s.operation_id and p.role = 'counterpart'
       where s.operation_id = $1::bigint`, [await op(a1.numero)]);
    ok(/mandao: tope de links \(destino_dia\)/.test(sql4 ?? ''), `la base tampoco lo deja nacer: «${sql4}»`);
    const sql5 = await falla(`insert into shipment_links (operation_id, city_id, role, party_id, token_hash, created_by, expires_at)
      select s.operation_id, s.city_id, 'counterpart', p.id, repeat('b', 64), $2::uuid, now() + interval '7 days' from shipments s join shipment_parties p on p.operation_id = s.operation_id and p.role = 'counterpart'
       where s.operation_id = $1::bigint`, [await op(a1.numero), otroUsuario]);
    ok(/lo manda quien pidió el Mandao/.test(sql5 ?? ''), 'el link de la otra persona solo lo crea quien pidió el Mandao');
    // A la semana: los tres de hoy pasan a hace 2 días (el tope del día se libera) y el de la semana se baja a 3.
    await atrasar(`update shipment_links set created_at = created_at - interval '2 days', expires_at = expires_at - interval '2 days' where operation_id = $1::bigint`, [await op(a1.numero)]);
    await cfg('mandao_sms_destino_semana', 3);
    const re5 = await M.mandarLink(pide, a1.numero);
    ok(!re5.ok && /semana/.test(msg(re5)), `el tope de la semana (Configuración): «${msg(re5)}»`);
    await cfg('mandao_sms_destino_semana', 7);
    ok((await M.mandarLink(pide, a1.numero)).ok, 'control: con el tope de fábrica (7), sí');
    // Por persona al día (Configuración): a otro número.
    await cfg('mandao_sms_persona_dia', 1);   // hoy ya salió 1 (el de control; los otros 3 pasaron a hace 2 días)
    const beto = await contacto(pide, 'Beto Tope', null);
    const bB = base(pide, beto, dir, { direccion: 'laPone' });
    const { r: b1 } = await pedir(pide, bB);
    ok(!b1.ok && /Ya mandaste muchos links hoy/.test(msg(b1)) && await nacio(bB.clave) === 0, `el tope por persona (a otro número): «${msg(b1)}»`);
    await cfg('mandao_sms_persona_dia', 10);
    await suelta(`update users set first_name = 'Marta' where id = $1::uuid`, [pide]);

    console.log('\n2. (M2) La dirección del link, ubicada por el servidor');
    const cris = await contacto(pide, 'Cris Pin', null);
    const { r: c1 } = await pedir(pide, base(pide, cris, dir, { direccion: 'laPone' }));
    const L2 = await abrirLink();
    ok(c1.ok && L2.v.ok, `Cris abre su link: ${c1.ok ? c1.numero : msg(c1)}`);
    const q0 = await cotizaciones();
    const lejos = await E.actuarLink(L2.tok, L2.dev, { lugar: X.lugar(P.centro, '45 W Broad St') });
    ok(!lejos.ok && /No encontramos esa dirección/.test(msg(lejos)) && await libre(c1.numero) && await cotizaciones() === q0, `un pin a ~2 km de la calle escrita no se guarda, no cotiza y no gasta el link: «${msg(lejos)}»`);
    const cerca = { lat: P.oeste.lat + 0.0009, lng: P.oeste.lng };   // ~100 m
    const bien = await E.actuarLink(L2.tok, L2.dev, { lugar: X.lugar(cerca, '45 W Broad St') });
    const g2 = await v1(`select st_distance(p.geo, st_setsrid(st_makepoint($2, $3), 4326)::geography) as d from shipment_parties p where p.operation_id = $1::bigint and p.role = 'counterpart'`, [await op(c1.numero), cerca.lng, cerca.lat]);
    ok(bien.ok && Number(g2.d) < 1, `el pin cerca de la calle (~100 m), sí: se guarda el punto ubicado (a ${Number(g2?.d ?? -1).toFixed(2)} m del pin)`);

    console.log('\n3. (M3) La hora del link, hasta 6 días desde que se pidió');
    const dani = await contacto(pide, 'Dani Hora', '300 S Church St');
    const { r: d1 } = await pedir(pide, base(pide, dani, dir, { cuando: 'counterpart' }));
    const L3 = await abrirLink();
    ok(d1.ok && L3.v.ok && L3.v.envio.ventanaHasta, `Dani abre su link (escoge la hora): ${d1.ok ? d1.numero : msg(d1)}`);
    const cr = await v1(`select created_at from shipments where operation_id = $1::bigint`, [await op(d1.numero)]);
    ok(Math.abs(new Date(L3.v.envio.ventanaHasta).getTime() - (new Date(cr.created_at).getTime() + 6 * 86_400_000)) < 2000, `el link dice hasta cuándo (6 días desde que se pidió: ${L3.v.envio.ventanaHasta})`);
    const d8 = new Date(Date.now() + 8 * 86_400_000);
    const r8 = await E.actuarLink(L3.tok, L3.dev, { ventana: { desde: d8.toISOString(), hasta: new Date(d8.getTime() + 3600_000).toISOString() } });
    ok(!r8.ok && /muy lejos/.test(msg(r8)) && await libre(d1.numero), `una hora a 8 días no se guarda y no gasta el link: «${msg(r8)}»`);
    const db8 = await falla(`update shipments set window_start = now() + interval '8 days', window_end = now() + interval '8 days 1 hour' where operation_id = $1::bigint`, [await op(d1.numero)]);
    ok(/envio: la ventana va hasta 6 días/.test(db8 ?? ''), `la base tampoco: «${db8}»`);
    const am = await v1(`select ((current_date + 1) + time '15:00') at time zone ci.timezone as d from cities ci where ci.id = 'hzl'`);
    const r1d = await E.actuarLink(L3.tok, L3.dev, { ventana: { desde: new Date(am.d).toISOString(), hasta: new Date(new Date(am.d).getTime() + 3600_000).toISOString() } });
    ok(r1d.ok, `control: mañana a las 3, sí (${msg(r1d)})`);
    const bL = base(pide, dani, dir, { cuando: 'later', ventana: { desde: new Date(Date.now() + 7 * 86_400_000).toISOString(), hasta: new Date(Date.now() + 7 * 86_400_000 + 3600_000).toISOString() } });
    const { r: rL } = await pedir(pide, bL);
    ok(!rL.ok && /6 días/.test(msg(rL)) && await nacio(bL.clave) === 0, `y quien pide tampoco programa a 7 días: «${msg(rL)}»`);

    console.log('\n4. (M4) «La pone la otra persona», con tope a la vista');
    const tope1 = Number((await v1(`select mandao_tope_tramo('hzl') as t`)).t);
    const eva = await contacto(pide, 'Eva Tope', null);
    const bE = base(pide, eva, dir, { direccion: 'laPone', propinaCents: 300 });
    const cE = await M.cotizarMandao(pide, bE);
    ok(cE.ok && cE.cot.sinPrecio && cE.cot.topeCents === tope1 && cE.cot.topeConPropinaCents === tope1 + 300 && cE.cot.totalConPropinaCents === 300, `el tope del servidor: ${tope1} ¢ (con propina ${cE.ok ? cE.cot.topeConPropinaCents : '—'})`);
    const cEv = await M.cotizarMandao(pide, { ...bE, vuelta: true });
    ok(cEv.ok && cEv.cot.topeCents === 2 * tope1, 'con vuelta, el tope de los dos tramos');
    const V = cargar('apps/web/lib/mandao-vista.ts', { './dinero-comun': cargar('apps/web/lib/dinero-comun.ts'), './zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }) });
    const vc = V.vistaCot(cE.cot);
    ok(vc.tope?.cents === tope1 && vc.lineas.some((l) => l.k === 'tope' && l.cents === tope1 && /como máximo/.test(l.es)) && vc.lineas.some((l) => l.k === 'total' && l.cents === tope1 + 300 && /como máximo/.test(l.es)),
      'la pantalla enseña «Viaje · como máximo» y «Total · como máximo» (las cifras del servidor)');
    await K.guardarTarjeta(pide, bE.pm);
    const mal = await M.pedirMandao(pide, { ...bE, cotizaciones: [], totalVistoCents: 300, topeVistoCents: tope1 - 1 });
    ok(!mal.ok && mal.recotizar?.topeCents === tope1 && await nacio(bE.clave) === 0, `con otro tope (o sin verlo) no se pide: lo ve otra vez («${msg(mal)}»)`);
    const sinVer = await M.pedirMandao(pide, { ...bE, cotizaciones: [], totalVistoCents: 300 });
    ok(!sinVer.ok && sinVer.recotizar && await nacio(bE.clave) === 0, 'sin el tope que vio, tampoco');
    const e1 = await M.pedirMandao(pide, { ...bE, cotizaciones: [], totalVistoCents: 300, topeVistoCents: tope1 });
    const tokE1 = K.tokenDelSms();   // 9w-12l1 · el link de Eva (el Mandao con precio de abajo también manda el suyo)
    const mo = await v1(`select cap_cents, seen_cents from mandao_orders where operation_id = $1::bigint`, [e1.ok ? await op(e1.numero) : 0]);
    ok(e1.ok && mo?.cap_cents === tope1 && mo.seen_cents === 300, `pedido: el tope que vio queda en mandao_orders.cap_cents (${mo?.cap_cents})`);
    const ed = await falla(`update mandao_orders set cap_cents = cap_cents + 100 where operation_id = $1::bigint`, [await op(e1.numero)]);
    ok(/lo pagado no se edita/.test(ed ?? ''), `el tope no se edita: «${ed}»`);
    const { r: n1 } = await pedir(pide, base(pide, await contacto(pide, 'Nico Precio'), dir));
    ok(n1.ok && (await v1(`select cap_cents from mandao_orders where operation_id = $1::bigint`, [await op(n1.numero)])).cap_cents === null, 'con precio cerrado no hay tope (null)');
    const capMal = await falla(`insert into mandao_orders (operation_id, city_id, user_id, pm, customer, tip_cents, seen_cents, cap_cents)
      select o.id, 'hzl', $2::uuid, 'pm_x', null, 0, 0, 500 from operations o where o.number = $1`, [n1.numero, pide]);
    ok(/tope es de la dirección que pone la otra persona|nada se borra|duplicate|ya/.test(capMal ?? ''), `la base no pone un tope en un Mandao con precio: «${String(capMal).slice(0, 80)}»`);
    // Una dirección con la que el viaje pasa del tope no se guarda (el tope, bajado aquí sin el trigger, como si la tarifa hubiera subido mucho).
    const L4 = await abrirLink(tokE1);
    await atrasar(`update mandao_orders set cap_cents = 100 where operation_id = $1::bigint`, [await op(e1.numero)]);
    const sobre = await E.actuarLink(L4.tok, L4.dev, { lugar: X.lugar(P.oeste, '45 W Broad St') });
    ok(!sobre.ok && /cuesta más/.test(msg(sobre)) && await libre(e1.numero) && (await cobros(e1.numero)).length === 0, `por el link, una dirección que pasa del tope no se guarda ni se cobra: «${msg(sobre)}»`);
    // Si el precio lo pasa DESPUÉS del link (entre su precio y la retención), no se retiene nada: se cancela sin cargo y se le dice.
    await atrasar(`update mandao_orders set cap_cents = $2 where operation_id = $1::bigint`, [await op(e1.numero), tope1]);
    H.antesDeTras = async (o) => { await atrasar(`update mandao_orders set cap_cents = 1 where operation_id = $1::bigint`, [o]); };
    const tras = await E.actuarLink(L4.tok, L4.dev, { lugar: X.lugar(P.oeste, '45 W Broad St') });
    H.antesDeTras = null;
    const le = await legs(e1.numero), av = AVISOS.filter((a) => a[1] === 'mandao_cancelado').at(-1);
    ok(tras.ok && le.every((l) => l.status === 'cancelled') && (await cobros(e1.numero)).every((c) => c.status !== 'held' && c.status !== 'captured')
      && av?.[2]?.numero === e1.numero && /No se te cobró nada/.test(av[2].cargo.es), `el precio pasó del tope: cancelado sin cargo y avisado («${av?.[2]?.cargo?.es ?? '—'}»)`);
    // Control: con el tope de verdad, se guarda y se retiene lo que costó (nunca más que el tope).
    const fer = await contacto(pide, 'Fer Control', null);
    const { r: f1 } = await pedir(pide, base(pide, fer, dir, { direccion: 'laPone' }));
    const L5 = await abrirLink();
    const fOk = await E.actuarLink(L5.tok, L5.dev, { lugar: X.lugar(P.oeste, '45 W Broad St') });
    const cf = (await cobros(f1.numero)).filter((c) => c.kind === 'leg');
    ok(fOk.ok && cf.length === 1 && cf[0].status === 'held' && cf[0].monto <= tope1, `control: dentro del tope se retiene ${cf[0]?.monto} ¢ (≤ ${tope1})`);

    console.log('\n5. (M6) Cotizar con tope');
    const gil = await contacto(pide, 'Gil Hora', null);
    const { r: g1 } = await pedir(pide, base(pide, gil, dir, { direccion: 'laPone', cuando: 'counterpart' }));
    const L6 = await abrirLink();
    const q6 = await cotizaciones();
    const sinHora = await E.actuarLink(L6.tok, L6.dev, { lugar: X.lugar(P.oeste, '45 W Broad St') });
    ok(g1.ok && !sinHora.ok && /hora/.test(msg(sinHora)) && await cotizaciones() === q6 && await libre(g1.numero), `sin la hora no se cotiza nada (${await cotizaciones() - q6} cotizaciones nuevas): «${msg(sinHora)}»`);
    const sinDir = await E.actuarLink(L6.tok, L6.dev, { ventana: { desde: new Date(am.d).toISOString(), hasta: new Date(new Date(am.d).getTime() + 3600_000).toISOString() } });
    ok(!sinDir.ok && /dirección/.test(msg(sinDir)) && await libre(g1.numero), `sin la dirección, tampoco: «${msg(sinDir)}»`);
    const TP = cargar('apps/web/lib/topes.ts', { './db': X.B, './cifrado': X.CIF });
    await TP.sumarTope('mandao_cotizar', pide, { n: 30 });
    ok(!(await TP.dentroDelTope('mandao_cotizar', pide, 30)) && await TP.dentroDelTope('mandao_cotizar', otroUsuario, 30), 'el precio 31 del minuto no sale (y el de otra persona, sí)');

    console.log('\n6. Cada estado con su nombre');
    const hugo = await contacto(pide, 'Hugo Estado');
    const { r: h1 } = await pedir(pide, base(pide, hugo, dir));
    const [lh] = await legs(h1.numero);
    const estado = async () => (await M.seguimientoMandao(pide, h1.numero));
    const fila = async () => (await M.tusMandaos(pide)).enCurso.concat((await M.tusMandaos(pide)).anteriores).find((f) => f.numero === h1.numero);
    // Revisión de 9w-12h2 · «Tu código» (quien pide es quien recibe) se enseña mientras hay entrega por delante; de vuelta, devuelto o sin repartidor, no.
    const s0 = await estado();
    ok(/^\d{4,}$/.test(s0.codigo?.tuyo ?? '') && V.vistaSeg(s0, null, { mandao: [], llamar: false }).codigo?.mio === true, `control: con la entrega por delante (${s0.estado}), «Tu código» se enseña`);
    await atrasar(`update delivery_legs set status = 'returning', driver_id = $2::bigint where id = $1::bigint`, [lh.id, X.indep]);
    const s1 = await estado();
    ok(s1.codigo === null, 'va de vuelta: ya no se enseña «Tu código»');
    ok(s1.estado === 'volviendo' && (await fila()).estado === 'volviendo' && V.faseDe(s1.estado) === 'volviendo', `va de vuelta: «${s1.estado}» (antes «en_camino»)`);
    await atrasar(`update delivery_legs set status = 'returned' where id = $1::bigint`, [lh.id]);
    const s2 = await estado();
    ok(s2.codigo === null, 'devuelto: sin «Tu código»');
    ok(s2.estado === 'devuelto' && V.faseDe(s2.estado) === 'devuelto', `devuelto: fase «${V.faseDe(s2.estado)}» (antes «entregado»)`);
    await atrasar(`update delivery_legs set status = 'no_driver', driver_id = null where id = $1::bigint`, [lh.id]);
    const s3 = await estado();
    ok(s3.estado === 'sin_repartidor' && s3.retenido === true && V.faseDe(s3.estado) === 'sin_repartidor', 'nadie lo tomó, con lo retenido todavía sin soltar: retenido');
    await atrasar(`update leg_charges set status = 'released' where leg_id = $1::bigint and status in ('held', 'pending')`, [lh.id]);
    ok((await estado()).retenido === false, 'ya soltado: no retenido');
    ok(s3.codigo === null && V.vistaSeg(s3, null, { mandao: [], llamar: false }).codigo === null, 'nadie lo tomó: no se enseña «Tu código» (no hay repartidor a quien dárselo)');
    const vs = V.vistaSeg(await estado(), null, { mandao: [], llamar: false });
    ok(vs.fase === 'sin_repartidor' && vs.retenido === false, 'la vista lleva la fase y si queda algo retenido');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${fallas ? '✗' : '✓'} mdo9w12h2: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
