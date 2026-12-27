// 5 dic (9w-12k3) · El repartidor se niega a recoger (auditoría de 9w, B-2; plan §3.8) y la foto del viaje con su tope atómico (C-11), de punta a punta contra la
// base de pruebas con los archivos REALES (apps/web/lib/repartidor-tramo.ts, reparto-envios.ts, repartidor-dinero.ts, tope-fotos.ts) en UNA transacción que se
// deshace al final. Stripe es de mentira y los avisos y la cola se anotan. Lo que hace repTramoNegarse (app/repartidor/acciones.ts) es llamar a negarseARecoger.
//   1. «No puedo recogerlo» de un Mandao: sin motivo no; de otro repartidor no; desde «aceptado» (aún no llegó) no; en la recogida sí → el tramo y el envío quedan
//      cancelados con el motivo en su historial, lo retenido se suelta (nada cobrado, nada en el libro), la incidencia abierta y en la cola «entrega» en alta,
//      el aviso a quien pidió dice que no se cobró; un segundo toque no repite nada.
//   2. Un Mandao de ida y vuelta: la vuelta programada se cancela sola y su retención también se suelta.
//   3. El Envío de un negocio: lo mismo, con el aviso al negocio (biz_env_no_recogido, con su plantilla ES/EN) y sin cobro.
//   4. Ya recogido (picked_up): no se puede negar (se dice en palabras; el viaje sigue en pie).
//   5. La foto del viaje (C-11): el tope de 30 por hora se anota dentro del candado: con 29 anotadas entra la 30; la 31 no; las de otra persona no cuentan.
// Uso: DATABASE_URL=… node pruebas/e2e/rep9w12k3.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { v1, suelta, atrasar, pide, NEG, fijo, uFijo, indep, uIndep, otroRep, uOtroRep, asignar, foto, E, nuevo, tramos, abrir, enElLugar } = X;
    const K = await montarMandao(X);
    // 6 dic (9w-12l1: cada Mandao manda su link por SMS a quien recibe): esta prueba no es de topes de SMS y pide varios al mismo contacto en el día.
    await X.suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    const { pedir, legs, base, contacto, capturar } = K;
    const AV = [], COLA = [];
    const RD = cargar('apps/web/lib/repartidor-dinero.ts', { './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': X.B, './admin': { auditar: async () => {} }, './cobro-fuera': { SIN_RESPUESTA: new Set(['sin_respuesta']), VIEJO: { es: 'viejo', en: 'old' } },
      './pagos/pasarela': { pasarela: K.PAS }, './pagos/verificacion': { pideVerificar: () => null },
      './cobros': { soltarSuelta: async () => ({ e: 'liberada' }), capturaSinRespuesta: () => false, HORAS_LLAVE_STRIPE: 24, llaveDe: (a) => a },
      './dinero-alertas': { alertar: async () => true, alertarOReabrir: async () => true, alertarOtroMonto: async () => {}, cerrarAlertaSola: async () => {} }, './avisos': { avisar: async () => true } });
    // «soltarTramoConCandado» real la prueba rep9w12j4; aquí se suelta con la MISMA función de la base de dinero que llama (sinRepartidorDetalle).
    const OF = { SOLTAR_ESPERA_WEB_MS: 5000, soltarTramoConCandado: async (t) => RD.sinRepartidorDetalle(String(t)) };
    const TR = cargar('apps/web/lib/repartidor-tramo.ts', { './db': X.B, './config': { cfgSql: (k) => `cfg_int('${k}')` }, './reparto-envios': E, './repartidor-ofertas': OF,
      './llamada': { llamadaDisponible: async () => ['requester'] },
      './avisos': { avisar: async (u, tpl, v, o) => { if (o?.unaVez && AV.some((a) => a.o?.unaVez === o.unaVez)) return false; AV.push({ u, tpl, v, o }); return true; },
        avisarNegocio: async (n, tpl, v, o) => { if (o?.unaVez && AV.some((a) => a.o?.unaVez === o.unaVez)) return false; AV.push({ n, tpl, v, o }); return true; } },
      './repartidor-admin': { incidenciaACola: async (id, alta) => { COLA.push({ id: String(id), alta }); } } });
    const rep = (u) => ({ userId: u, papel: 'driver' });
    const paso = async (u, leg, a, o) => { try { return await E.moverTramo(rep(u), leg, a, o); } catch (e) { const m = TR.enPalabrasTramo(e); return { ok: false, msg: m ?? { es: `SIN TEXTO: ${e.message}`, en: '' } }; } };
    const dir = await K.casa(pide);
    const rosa = await contacto(pide, 'Rosa Gómez');
    const enRecogida = async (leg, drv, u) => {
      const a = await asignar(leg, drv); if (!a.ok) throw new Error(`asignar: ${a.msg.es}`);
      await enElLugar(u, leg, 'pickup');
      const r = await paso(u, leg, 'at_pickup'); if (!r.ok) throw new Error(`at_pickup: ${r.msg.es}`);
    };
    const cobros = (leg) => v1(`select count(*) filter (where status = 'held')::int as held, count(*) filter (where status in ('captured', 'partially_refunded', 'refunded'))::int as cap,
                                       count(*) filter (where status = 'released')::int as rel from leg_charges where leg_id = $1::bigint`, [leg]);
    const libro = (leg) => v1(`select count(*)::int as n from driver_ledger where leg_id = $1::bigint`, [leg]).catch(() => ({ n: 0 }));

    console.log('\n1. «No puedo recogerlo» de un Mandao');
    const { r: m1 } = await pedir(pide, base(pide, rosa, dir));
    ok(m1.ok, `un Mandao: ${m1.ok ? m1.numero : m1.msg.es}`);
    const [l1] = await legs(m1.numero);
    const a1 = await asignar(l1.id, indep); ok(a1.ok, 'Inés lo acepta');
    const antes = await TR.negarseARecoger(uIndep, l1.id, 'No me quieren dar el paquete');
    ok(!antes.ok && /Solo puedes negarte cuando ya llegaste a la recogida/.test(antes.msg.es) && /You can only refuse once you are at the pickup/.test(antes.msg.en), `aceptado, todavía sin llegar: «${antes.ok ? 'pasó' : antes.msg.es}»`);
    ok((await X.estado(l1.id)) === 'accepted', 'el viaje sigue aceptado (nada cambió)');
    await enElLugar(uIndep, l1.id, 'pickup');
    ok((await paso(uIndep, l1.id, 'at_pickup')).ok, 'llega a la recogida');
    const c0 = await cobros(l1.id);
    ok(c0.held >= 1 && c0.cap === 0, `lo retenido está retenido (${c0.held}) y nada cobrado`);
    const sinMotivo = await TR.negarseARecoger(uIndep, l1.id, '  ');
    ok(!sinMotivo.ok && /Escribe por qué no puedes recogerlo/.test(sinMotivo.msg.es) && /Write why you can't pick it up/.test(sinMotivo.msg.en), `sin motivo: «${sinMotivo.ok ? 'pasó' : sinMotivo.msg.es}»`);
    const ajeno = await TR.negarseARecoger(uOtroRep, l1.id, 'No es mío pero lo niego');
    ok(!ajeno.ok && /Ese viaje no existe/.test(ajeno.msg.es), `otro repartidor no lo niega: «${ajeno.ok ? 'pasó' : ajeno.msg.es}»`);
    const ajeno2 = await TR.negarseARecoger(pide, l1.id, 'Soy quien lo pidió');
    ok(!ajeno2.ok, 'quien lo pidió tampoco lo niega por aquí (no es el repartidor)');
    ok((await X.estado(l1.id)) === 'at_pickup', 'tras los rechazos, el viaje sigue en la recogida');
    AV.length = 0; COLA.length = 0;
    const lib0 = await libro(l1.id);
    const n1 = await TR.negarseARecoger(uIndep, l1.id, '  Es una botella de licor   abierta  ');
    ok(n1.ok, `en la recogida, con motivo: ${n1.ok ? 'pasó' : n1.msg.es}`);
    ok((await X.estado(l1.id)) === 'cancelled', 'el tramo quedó cancelado');
    ok((await v1(`select o.status from operations o join delivery_legs l on l.operation_id = o.id where l.id = $1::bigint`, [l1.id])).status === 'cancelled', 'y el envío (la operación) también');
    const ev = await v1(`select actor_role, note, actor_id::text as a from delivery_leg_events where leg_id = $1::bigint and to_status = 'cancelled'`, [l1.id]);
    ok(ev.actor_role === 'driver' && ev.a === uIndep && ev.note === 'No pudo recogerlo: Es una botella de licor abierta', `el historial dice quién y por qué: «${ev.note}»`);
    const c1 = await cobros(l1.id);
    ok(c1.held === 0 && c1.cap === 0 && c1.rel >= 1, `lo retenido se soltó (${c1.rel}); nada cobrado (${c1.cap}); nada retenido (${c1.held})`);
    ok((await libro(l1.id)).n === lib0.n, 'y nada nuevo en el libro del repartidor (el pago de una cancelación lo decide una persona)');
    const inc = await v1(`select i.id::text, i.kind, i.status, i.city_id, i.note->>'es' as es, i.note->>'en' as en, i.driver_user::text as u from delivery_incidents i join delivery_legs l on l.operation_id = i.operation_id where l.id = $1::bigint and i.status = 'open'`, [l1.id]);
    ok(inc && inc.kind === 'otro' && inc.u === uIndep && /botella de licor abierta/.test(inc.es) && /no se cobró/.test(inc.es) && /did not pick up/.test(inc.en), 'la incidencia abierta lleva el motivo y dice que no se cobró (ES y EN)');
    ok(COLA.length === 1 && COLA[0].id === inc.id && COLA[0].alta === true, 'está en la cola del equipo, en alta');
    const av = AV.filter((a) => a.tpl === 'mandao_cancelado');
    ok(av.length === 1 && av[0].u === pide && /No se te cobró nada/.test(av[0].v.cargo.es) && /not charged/.test(av[0].v.cargo.en) && av[0].v.numero === m1.numero, 'a quien lo pidió le llega «mandao_cancelado»: no se cobró nada');
    const otra = await TR.negarseARecoger(uIndep, l1.id, 'Otra vez');
    ok(!otra.ok && AV.filter((a) => a.tpl === 'mandao_cancelado').length === 1 && COLA.length === 1, `un segundo toque: «${otra.ok ? 'pasó' : otra.msg.es}»; ni otro aviso ni otra cola`);

    console.log('\n2. Ida y vuelta: la vuelta programada también se cancela y se suelta');
    const { r: m2 } = await pedir(pide, base(pide, rosa, dir, { vuelta: true }));
    ok(m2.ok, `un Mandao de ida y vuelta: ${m2.ok ? m2.numero : m2.msg.es}`);
    const [a2, b2] = await legs(m2.numero);
    await enRecogida(a2.id, indep, uIndep);
    const n2 = await TR.negarseARecoger(uIndep, a2.id, 'Está abierto');
    ok(n2.ok, 'la ida: se niega a recoger');
    ok((await X.estado(a2.id)) === 'cancelled' && (await X.estado(b2.id)) === 'cancelled', 'la ida y la vuelta quedaron canceladas');
    const cb = await cobros(b2.id), ca = await cobros(a2.id);
    ok(ca.held === 0 && cb.held === 0 && ca.cap === 0 && cb.cap === 0, `nada retenido ni cobrado en ninguno de los dos (${ca.held}/${cb.held} retenidos, ${ca.cap}/${cb.cap} cobrados)`);
    // Revisión Opus · en la vuelta (tramo 2) no se niega desde aquí: la ida ya se entregó y se cobró (y lo suyo no se suelta).
    const { r: m3 } = await pedir(pide, base(pide, rosa, dir, { vuelta: true }));
    const [a3, b3] = await legs(m3.numero);
    // La vuelta en la recogida sin recorrer la ida entera: solo el estado del tramo, sin los disparadores (dentro de la transacción de la prueba, que se deshace).
    await suelta(`set local session_replication_role = replica`);
    await suelta(`update delivery_legs set status = 'at_pickup', driver_id = $2::bigint, status_at = now() where id = $1::bigint`, [b3.id, indep]);
    await suelta(`set local session_replication_role = origin`);
    const nV = await TR.negarseARecoger(uIndep, b3.id, 'No quiero la vuelta');
    ok(!nV.ok && /vuelta/i.test(nV.msg.es) && (await X.estado(a3.id)) !== 'cancelled', `la vuelta: no se niega desde aquí (${nV.ok ? 'pasó' : nV.msg.es})`);
    await suelta(`set local session_replication_role = replica`);
    await suelta(`update delivery_legs set status = 'scheduled', driver_id = null where id = $1::bigint`, [b3.id]);
    await suelta(`set local session_replication_role = origin`);

    console.log('\n3. El Envío de un negocio: el aviso va al negocio');
    const e1 = await nuevo({ userId: pide, negocio: NEG }, { tipo: 'deliver', paga: 'business' });
    const [f1] = await tramos(e1.id);
    await abrir(e1.id, f1.id);
    await enRecogida(f1.id, fijo, uFijo);
    AV.length = 0; COLA.length = 0;
    const n3 = await TR.negarseARecoger(uFijo, f1.id, 'No es lo que dijeron');
    ok(n3.ok && (await X.estado(f1.id)) === 'cancelled', 'el fijo del negocio se niega a recoger: el tramo cancelado');
    const avn = AV.filter((a) => a.tpl === 'biz_env_no_recogido');
    ok(avn.length === 1 && avn[0].n === NEG && avn[0].o.href === `/panel/${NEG}/hoy` && AV.every((a) => a.tpl !== 'mandao_cancelado'), 'el aviso va al negocio (biz_env_no_recogido), a su panel, y a nadie más');
    const pl = await v1(`select title, body from notif_templates where key = 'biz_env_no_recogido'`);
    ok(/no pudo recoger/.test(pl.body.es) && /No se cobró nada/.test(pl.body.es) && /could not pick up/.test(pl.body.en) && /not charged/.test(pl.body.en) && pl.title.es && pl.title.en, 'la plantilla existe con su texto en español e inglés');
    ok(COLA.length === 1 && COLA[0].alta === true, 'la incidencia llega a la cola del equipo en alta');

    console.log('\n4. Ya recogido no se puede negar');
    const { r: m4 } = await pedir(pide, base(pide, rosa, dir));
    const [a4] = await legs(m4.numero);
    await enRecogida(a4.id, indep, uIndep);
    await E.pruebaTramo(uIndep, a4.id, 'recogida', await foto(uIndep, { leg: a4.id }));
    ok((await paso(uIndep, a4.id, 'picked_up', { bolsa: { revisados: 1, total: 1 } })).ok, 'recoge');
    const tarde = await TR.negarseARecoger(uIndep, a4.id, 'Ya me arrepentí');
    ok(!tarde.ok && /Ya lo recogiste.*ya no puedes negarte/.test(tarde.msg.es), `después de «Recogí»: «${tarde.ok ? 'pasó' : tarde.msg.es}»`);
    ok((await X.estado(a4.id)) === 'picked_up', 'el viaje sigue recogido');
    const dura = await X.B.db().query(`select tramo_mover($1::bigint, 'cancelled', $2::uuid, 'driver', null, 'a la fuerza')`, [a4.id, uIndep]).then(() => null, (e) => e);
    ok(dura && /el repartidor solo se niega al recoger/.test(dura.message) && /Solo puedes negarte a recoger/.test(TR.enPalabrasTramo(dura)?.es ?? ''), 'aun saltándose la app, la base no deja negarse después de recoger (y lo dice en palabras)');
    const ccc = await TR.negarseARecoger(uIndep, 'abc', 'x motivo');
    ok(!ccc.ok && /no existe/.test(ccc.msg.es), 'un viaje que no es un número: no existe');

    console.log('\n5. La foto del viaje: el tope de 30 por hora, dentro del candado (C-11)');
    const TF = cargar('apps/web/lib/tope-fotos.ts', { './db': X.B });
    const anota = (u) => TF.conTopeDeFotos(u, 'entrega', (c) => c.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values (gen_random_uuid(), 'delivery', $2, 'privado/e/x.jpg', $1, 'visible', true)`, [u, String(a4.id)]));
    const ya = (await TF.fotosEnLaHora(uIndep, 'entrega'));
    for (let i = ya; i < 29; i++) ok2(await anota(uIndep));
    function ok2(b) { if (!b) { fallas++; checks++; console.log('  ✗ una foto de las primeras 29 no entró'); } }
    ok((await TF.fotosEnLaHora(uIndep, 'entrega')) === 29, 'con 29 anotadas en la hora');
    ok((await anota(uIndep)) === true, 'la 30 entra');
    ok((await anota(uIndep)) === false, 'la 31 no entra (no se anota nada)');
    ok((await TF.fotosEnLaHora(uIndep, 'entrega')) === 30, 'quedan 30: la que no entró no dejó fila');
    ok((await anota(uOtroRep)) === true, 'las de otra persona no cuentan para esta');
    ok(TF.TOPE_FOTOS.entrega === 30 && TF.TOPE_FOTOS.mandao === 20 && TF.TOPE_FOTOS.ayuda === 20, 'los topes por clase: entrega 30, Mandao 20, ayuda 20');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack ?? e}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${fallas ? '✗' : '✓'} rep9w12k3: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
